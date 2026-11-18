"""OCTO — la moneda única del ecosistema OVC dentro de BRUNO (Fase 1).

Tres saldos por usuario:
- A (dinero real, 100 A = 1 USD): comprado (credit_wallets) + ganado (ledger, retirable). 1 A = 1 centavo.
- B (interacción): se gana con acciones verificables; se gasta en regalos, plantillas y descuento parcial del marketplace. No se convierte a dinero.
- C (views): se gana solo con views válidas; circuito cerrado (regalos, plantillas, funciones). Nunca se convierte en dinero ni en B.

Reglas: toda ganancia nace de un evento del backend con clave idempotente (`idem`, índice único); topes diarios por evento;
ningún saldo queda negativo (débitos condicionales); TODA la configuración vive en OCTO_DEFAULTS (ajustable desde admin sin tocar código).
"""
import logging
import uuid
from datetime import datetime, timezone
from typing import Optional

from pymongo import ASCENDING, DESCENDING
from pymongo.errors import DuplicateKeyError

from utils.database import db
from services.financial import get_money_config, wallet_of, now_iso
from services import ledger as L

logger = logging.getLogger(__name__)
PLATFORM = L.PLATFORM
CURRENCIES = ("A", "B", "C")

# ───────────────────────── configuración única (valores por defecto) ─────────────────────────
OCTO_DEFAULTS = {
    "names": {"A": "Octo A · Dinero real", "B": "Octo B · Interacción", "C": "Octo C · Views"},
    "rates": {"a_per_usd": 100, "b_per_a": 1, "c_per_a": 1},  # equivalencia para precios en las tres monedas (1 A = 1 B = 1 C por defecto)
    # Ganancias: amount por evento; daily_cap = máximo de unidades acreditadas por día (UTC) por esa vía; None = sin tope
    "earn": {
        "video_upload": {"currency": "B", "amount": 10, "daily_cap": 30, "label": "Subir un video"},                 # 3 cobros al día
        "like_received": {"currency": "B", "amount": 1, "daily_cap": 50, "label": "Like en tu video"},
        "comment_received": {"currency": "B", "amount": 2, "daily_cap": 60, "label": "Comentario en tu video"},  # 30 comentarios al día
        "save_received": {"currency": "B", "amount": 3, "daily_cap": 90, "label": "Guardaron tu video o tarjeta"},  # 30 guardados al día
        "marketplace_purchase": {"currency": "B", "amount": 20, "daily_cap": None, "label": "Compra completada en Marketplace"},
        "marketplace_sale": {"currency": "B", "amount": 30, "daily_cap": None, "label": "Venta completada en Marketplace"},
        "product_share": {"currency": "B", "amount": 1, "daily_cap": 10, "label": "Compartir un producto"},
        "referral": {"currency": "B", "amount": 50, "daily_cap": None, "label": "Referido registrado"},
        "view_received": {"currency": "C", "amount": 5, "daily_cap": None, "label": "View válida en tu video"},
        "view_watched": {"currency": "C", "amount": 1, "daily_cap": 100, "label": "Ver un video (view válida)"},
    },
    "transfer": {"daily_caps": {"A": 50000, "B": 5000, "C": 5000}, "min": {"A": 100, "B": 1, "C": 1}},  # A en centavos (50000 = $500/día)
    "marketplace_b_discount_pct": 20,     # % máximo del precio pagable con B
    "views_to_money_enabled": False,      # desde la Fase 1 las views nuevas acreditan C, no dinero
    "referral_claim_days": 7,             # ventana para vincular al referidor tras crear la cuenta
}
KIND_LABEL = {"earn": "Ganancia", "gift_sent": "Regalo enviado", "gift_received": "Regalo recibido", "gift_fee": "Corte de plataforma (regalo)", "transfer_out": "Transferencia enviada", "transfer_in": "Transferencia recibida",
              "template": "Plantilla premium", "marketplace_discount_hold": "Descuento Marketplace (reservado)", "marketplace_discount_burn": "Descuento Marketplace (quemado)", "marketplace_discount_release": "Descuento Marketplace (devuelto)",
              "purchase": "Compra de Octo A", "migration": "Migración de monedas"}


def _deep_merge(base: dict, over: dict) -> dict:
    out = dict(base)
    for k, v in (over or {}).items():
        out[k] = _deep_merge(base[k], v) if isinstance(v, dict) and isinstance(base.get(k), dict) else v
    return out


async def get_config() -> dict:
    doc = await db.money_settings.find_one({"key": "octo"}, {"_id": 0, "key": 0, "updated_at": 0, "updated_by": 0})
    return _deep_merge(OCTO_DEFAULTS, doc or {})


async def ensure_indexes():
    await db.octo_movements.create_index([("idem", ASCENDING)], unique=True, name="octo_idem")
    await db.octo_movements.create_index([("user_id", ASCENDING), ("created_at", DESCENDING)], name="octo_user_time")
    await db.octo_movements.create_index([("user_id", ASCENDING), ("event", ASCENDING), ("day", ASCENDING)], name="octo_user_event_day")
    await db.octo_wallets.create_index([("user_id", ASCENDING)], unique=True, name="octo_wallet_user")


def _day() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


class InsufficientFunds(Exception):
    def __init__(self, currency: str, balance: int, needed: int):
        super().__init__(f"Saldo insuficiente en Octo {currency}")
        self.currency, self.balance, self.needed = currency, balance, needed


# ───────────────────────── saldos ─────────────────────────
async def _octo_wallet(user_id: str) -> dict:
    w = await db.octo_wallets.find_one({"user_id": user_id}, {"_id": 0})
    if not w:
        w = {"user_id": user_id, "B": 0, "C": 0, "created_at": now_iso()}
        await db.octo_wallets.update_one({"user_id": user_id}, {"$setOnInsert": w}, upsert=True)
    return w


async def balances(user_id: str) -> dict:
    """A = comprado/recibido (credit_wallets, gastable, no retirable) + ganado disponible (ledger, gastable y retirable) [+ en espera]."""
    cfg = await get_config()
    cw = await wallet_of(user_id)
    lb = await L.balance(user_id)
    w = await _octo_wallet(user_id)
    purchased = int(cw.get("balance_minor") or 0)
    earned = int(lb["available_minor"])
    pending = int(lb["pending_minor"])
    a_total = purchased + earned
    return {"A": {"amount": a_total, "spendable": a_total, "purchased": purchased, "earned_available": earned, "pending": pending, "withdrawable": earned, "usd": round(a_total / 100, 2), "name": cfg["names"]["A"]},
            "B": {"amount": int(w.get("B") or 0), "name": cfg["names"]["B"]}, "C": {"amount": int(w.get("C") or 0), "name": cfg["names"]["C"]}, "rates": cfg["rates"]}


# ───────────────────────── movimientos (idempotentes) ─────────────────────────
async def _record(*, idem: str, user_id: str, currency: str, amount: int, kind: str, event: Optional[str] = None, ref: Optional[dict] = None, note: str = "") -> Optional[dict]:
    doc = {"id": str(uuid.uuid4()), "idem": idem, "user_id": user_id, "currency": currency, "amount": int(amount), "kind": kind, "event": event, "ref": ref or {}, "note": note, "day": _day(), "created_at": now_iso()}
    try:
        await db.octo_movements.insert_one(dict(doc))
        doc.pop("_id", None)
        return doc
    except DuplicateKeyError:
        return None


async def _inc(user_id: str, currency: str, amount: int):
    await _octo_wallet(user_id)
    await db.octo_wallets.update_one({"user_id": user_id}, {"$inc": {currency: int(amount)}, "$set": {"updated_at": now_iso()}})


async def credited_today(user_id: str, event: str) -> int:
    r = await db.octo_movements.aggregate([{"$match": {"user_id": user_id, "event": event, "day": _day(), "amount": {"$gt": 0}}}, {"$group": {"_id": None, "s": {"$sum": "$amount"}}}]).to_list(1)
    return int(r[0]["s"]) if r else 0


async def earn(user_id: str, event: str, idem: str, ref: Optional[dict] = None, note: str = "") -> dict:
    """Acredita la ganancia del evento (B o C) una sola vez por `idem`, respetando el tope diario. Devuelve {credited, currency, amount, reason}."""
    if not user_id or user_id == PLATFORM:
        return {"credited": 0, "reason": "no_user"}
    cfg = await get_config()
    rule = (cfg["earn"] or {}).get(event)
    if not rule or int(rule.get("amount") or 0) <= 0:
        return {"credited": 0, "reason": "disabled"}
    cur, amount = rule["currency"], int(rule["amount"])
    if await db.octo_movements.find_one({"idem": idem}, {"_id": 0, "id": 1}):
        return {"credited": 0, "currency": cur, "amount": 0, "reason": "duplicate"}
    cap = rule.get("daily_cap")
    if cap is not None:
        remaining = int(cap) - await credited_today(user_id, event)
        if remaining <= 0:
            await _record(idem=idem, user_id=user_id, currency=cur, amount=0, kind="earn", event=event, ref=ref, note=f"{rule.get('label') or event} · tope diario alcanzado")
            return {"credited": 0, "currency": cur, "amount": 0, "reason": "daily_cap"}
        amount = min(amount, remaining)
    mv = await _record(idem=idem, user_id=user_id, currency=cur, amount=amount, kind="earn", event=event, ref=ref, note=note or rule.get("label") or event)
    if not mv:
        return {"credited": 0, "currency": cur, "amount": 0, "reason": "duplicate"}
    await _inc(user_id, cur, amount)
    return {"credited": amount, "currency": cur, "amount": amount, "reason": "ok", "movement_id": mv["id"]}


async def credit(user_id: str, currency: str, amount: int, idem: str, kind: str, ref: Optional[dict] = None, note: str = "") -> bool:
    """Abono B/C/A (A → saldo comprado/recibido, no retirable). Idempotente."""
    if amount <= 0:
        return False
    if currency == "A":
        if await db.octo_movements.find_one({"idem": idem}, {"_id": 0, "id": 1}):
            return False
        await wallet_of(user_id)
        await db.credit_wallets.update_one({"user_id": user_id}, {"$inc": {"balance_minor": int(amount)}, "$set": {"updated_at": now_iso()}})
        mv = await _record(idem=idem, user_id=user_id, currency="A", amount=amount, kind=kind, ref=ref, note=note)
        return bool(mv)
    mv = await _record(idem=idem, user_id=user_id, currency=currency, amount=amount, kind=kind, ref=ref, note=note)
    if not mv:
        return False
    await _inc(user_id, currency, amount)
    return True


async def spend(user_id: str, currency: str, amount: int, idem: str, kind: str, ref: Optional[dict] = None, note: str = "") -> dict:
    """Débito atómico sin saldo negativo. A: primero lo comprado (credit_wallets), después lo ganado disponible (entrada negativa del ledger).
    Idempotente por `idem` (una segunda llamada no vuelve a descontar). Lanza InsufficientFunds."""
    if amount <= 0:
        raise ValueError("Importe no válido")
    if currency not in CURRENCIES:
        raise ValueError("Moneda no válida")
    if await db.octo_movements.find_one({"idem": idem}, {"_id": 0, "id": 1}):
        return {"spent": 0, "duplicate": True}
    if currency in ("B", "C"):
        w = await _octo_wallet(user_id)
        r = await db.octo_wallets.find_one_and_update({"user_id": user_id, currency: {"$gte": int(amount)}}, {"$inc": {currency: -int(amount)}, "$set": {"updated_at": now_iso()}})
        if not r:
            raise InsufficientFunds(currency, int(w.get(currency) or 0), amount)
        mv = await _record(idem=idem, user_id=user_id, currency=currency, amount=-amount, kind=kind, ref=ref, note=note)
        if not mv:  # carrera: otro proceso ya registró este idem → devolver lo descontado
            await db.octo_wallets.update_one({"user_id": user_id}, {"$inc": {currency: int(amount)}})
            return {"spent": 0, "duplicate": True}
        return {"spent": amount, "duplicate": False, "movement_id": mv["id"], "from_purchased": None}
    # ── A ──
    cw = await wallet_of(user_id)
    r = await db.credit_wallets.find_one_and_update({"user_id": user_id, "balance_minor": {"$gte": int(amount)}}, {"$inc": {"balance_minor": -int(amount)}, "$set": {"updated_at": now_iso()}})
    if r:
        mv = await _record(idem=idem, user_id=user_id, currency="A", amount=-amount, kind=kind, ref=ref, note=note)
        if not mv:
            await db.credit_wallets.update_one({"user_id": user_id}, {"$inc": {"balance_minor": int(amount)}})
            return {"spent": 0, "duplicate": True}
        return {"spent": amount, "duplicate": False, "movement_id": mv["id"], "from_purchased": amount, "from_earned": 0}
    purchased = int(cw.get("balance_minor") or 0)
    lb = await L.balance(user_id)
    if purchased + int(lb["available_minor"]) < amount:
        raise InsufficientFunds("A", purchased + int(lb["available_minor"]), amount)
    from_earned = amount - purchased
    # 1) vaciar lo comprado (condicional al saldo exacto para no cruzarse con otro débito)
    if purchased > 0:
        r = await db.credit_wallets.find_one_and_update({"user_id": user_id, "balance_minor": purchased}, {"$inc": {"balance_minor": -purchased}, "$set": {"updated_at": now_iso()}})
        if not r:
            raise InsufficientFunds("A", purchased + int(lb["available_minor"]), amount)
    # 2) resto desde lo ganado: entrada negativa inmutable (reduce el disponible; nunca negativo porque se comprobó arriba)
    entry, created = await L.post_entry(idem_key=f"octo:{idem}", user_id=user_id, source="octo_spend", gross_minor=-from_earned, stripe_fee_minor=0, bruno_fee_minor=0, net_minor=-from_earned,
                                        ref={**(ref or {}), "octo_kind": kind}, name=note or KIND_LABEL.get(kind, kind), release_days=0)
    if not created:
        if purchased > 0:
            await db.credit_wallets.update_one({"user_id": user_id}, {"$inc": {"balance_minor": purchased}})
        return {"spent": 0, "duplicate": True}
    mv = await _record(idem=idem, user_id=user_id, currency="A", amount=-amount, kind=kind, ref={**(ref or {}), "ledger_entry_id": entry["id"], "from_purchased": purchased, "from_earned": from_earned}, note=note)
    return {"spent": amount, "duplicate": False, "movement_id": (mv or {}).get("id"), "from_purchased": purchased, "from_earned": from_earned}


# ───────────────────────── precios en las tres monedas ─────────────────────────
def prices_for_minor(minor: int, cfg: dict) -> dict:
    r = cfg["rates"]
    return {"A": int(minor), "B": int(round(minor * float(r.get("b_per_a") or 1))), "C": int(round(minor * float(r.get("c_per_a") or 1)))}


def b_to_minor(b: int, cfg: dict) -> int:
    return int(round(int(b) / float(cfg["rates"].get("b_per_a") or 1)))


# ───────────────────────── transferencias (privadas, sin corte, conservan la moneda) ─────────────────────────
async def transferred_today(user_id: str, currency: str) -> int:
    r = await db.octo_movements.aggregate([{"$match": {"user_id": user_id, "kind": "transfer_out", "currency": currency, "day": _day()}}, {"$group": {"_id": None, "s": {"$sum": "$amount"}}}]).to_list(1)
    return -int(r[0]["s"]) if r else 0


async def transfer(sender: dict, to_username: str, currency: str, amount: int, note: str = "", idem: Optional[str] = None) -> dict:
    from utils import handles as H  # noqa: PLC0415
    cfg = await get_config()
    if currency not in CURRENCIES:
        raise ValueError("Moneda no válida")
    amount = int(amount)
    if amount < int(cfg["transfer"]["min"][currency]):
        raise ValueError(f"El mínimo para transferir Octo {currency} es {cfg['transfer']['min'][currency]}")
    handle = H.normalize_username(to_username or "")
    if not handle:
        raise ValueError("Indica el @usuario exacto del destinatario")
    import re  # noqa: PLC0415
    to = await db.users.find_one({"username": {"$regex": f"^{re.escape(handle)}$", "$options": "i"}}, {"_id": 0, "id": 1, "username": 1, "name": 1})
    if not to:
        raise ValueError("No existe ningún usuario con ese @")
    if to["id"] == sender["id"]:
        raise ValueError("No puedes transferirte a ti mismo")
    cap = int(cfg["transfer"]["daily_caps"][currency])
    used = await transferred_today(sender["id"], currency)
    if used + amount > cap:
        raise ValueError(f"Superas el tope diario de transferencia de Octo {currency} ({cap - used} disponibles hoy)")
    tid = idem or str(uuid.uuid4())
    ref = {"transfer_id": tid, "to_user_id": to["id"], "to_username": to["username"], "from_user_id": sender["id"], "from_username": sender.get("username")}
    out = await spend(sender["id"], currency, amount, idem=f"transfer:{tid}:out", kind="transfer_out", ref=ref, note=f"Transferencia a @{to['username']}" + (f" · {note}" if note else ""))
    if out.get("duplicate"):
        return {"status": "duplicate", "transfer_id": tid}
    await credit(to["id"], currency, amount, idem=f"transfer:{tid}:in", kind="transfer_in", ref=ref, note=f"Transferencia de @{sender.get('username') or sender.get('name')}" + (f" · {note}" if note else ""))
    try:
        from utils.notification_realtime import emit_notification_ws  # noqa: PLC0415
        doc = {"id": str(uuid.uuid4()), "user_id": to["id"], "actor_id": sender["id"], "type": "octo_transfer", "target_id": tid, "target_type": "octo", "url": "/wallet",
               "message": f"@{sender.get('username') or sender.get('name')} te transfirió {amount if currency != 'A' else amount / 100:,} Octo {currency}" + (f": {note}" if note else ""), "is_read": False, "created_at": now_iso()}
        await db.notifications.insert_one(dict(doc))
        await emit_notification_ws(doc)
    except Exception as e:  # noqa: BLE001
        logger.warning(f"transfer notify failed: {e}")
    return {"status": "ok", "transfer_id": tid, "currency": currency, "amount": amount, "to": {"id": to["id"], "username": to["username"], "name": to.get("name")}}


# ───────────────────────── historial único ─────────────────────────
def _label_credit_movement(m: dict) -> str:
    return {"purchase": "Compra de Octo A", "gift": "Regalo enviado"}.get(m.get("kind"), m.get("kind") or "Movimiento")


async def history(user_id: str, limit: int = 60, currency: Optional[str] = None) -> list:
    """Un solo historial: movimientos Octo (A/B/C) + compras de A (credit_movements) + ingresos del libro (A) + retiros (A)."""
    items = []
    q = {"user_id": user_id}
    if currency:
        q["currency"] = currency
    for m in await db.octo_movements.find(q, {"_id": 0}).sort("created_at", -1).limit(limit).to_list(limit):
        concept = m.get("note") or KIND_LABEL.get(m.get("kind"), m.get("kind"))
        items.append({"id": m["id"], "currency": m["currency"], "kind": m["kind"], "event": m.get("event"), "concept": concept, "amount": m["amount"], "created_at": m["created_at"], "ref": m.get("ref") or {}, "source": "octo"})
    if currency in (None, "A"):
        for m in await db.credit_movements.find({"user_id": user_id, "kind": "purchase"}, {"_id": 0}).sort("created_at", -1).limit(limit).to_list(limit):
            items.append({"id": m["id"], "currency": "A", "kind": "purchase", "concept": m.get("note") or "Compra de Octo A", "amount": int(m["amount_minor"]), "created_at": m["created_at"], "ref": {"ledger_id": m.get("ledger_id")}, "source": "credit"})
        for m in await db.credit_movements.find({"user_id": user_id, "kind": "gift"}, {"_id": 0}).sort("created_at", -1).limit(limit).to_list(limit):
            items.append({"id": m["id"], "currency": "A", "kind": "gift_sent", "concept": m.get("note") or "Regalo enviado", "amount": int(m["amount_minor"]), "created_at": m["created_at"], "ref": {"live_id": m.get("live_id")}, "source": "credit"})
        for e in await db.ledger.find({"user_id": user_id, "source": {"$ne": "octo_spend"}, "meta.split_from_withdrawal": {"$exists": False}}, {"_id": 0}).sort("created_at", -1).limit(limit).to_list(limit):
            items.append({"id": e["id"], "currency": "A", "kind": f"earn_{e['source']}", "concept": f"{L.SOURCE_LABEL.get(e['source'], e['source'])}" + (f" · {e.get('name')}" if e.get("name") else ""), "amount": int(e["net_minor"]),
                          "created_at": e["created_at"], "status": e.get("status"), "ref": {k: v for k, v in (e.get("ref") or {}).items() if k in ("order_id", "video_id", "gift_id", "live_id")}, "source": "ledger"})
        for w in await db.withdrawals.find({"user_id": user_id, "status": {"$in": ["transferred", "processing"]}}, {"_id": 0}).sort("created_at", -1).limit(limit).to_list(limit):
            items.append({"id": w["id"], "currency": "A", "kind": "withdrawal", "concept": f"Retiro a banco · fee {int(w.get('fee_minor') or 0) / 100:.2f} USD", "amount": -int(w["amount_minor"]), "created_at": w["created_at"], "status": w["status"], "ref": {"transfer_id": w.get("transfer_id")}, "source": "withdrawal"})
    items.sort(key=lambda x: x["created_at"], reverse=True)
    return items[:limit]


# ───────────────────────── migración (coins → Octo A) ─────────────────────────
async def migrate_coins() -> dict:
    """Los saldos de monedas YA son Octo A (1:1, misma colección): la migración solo deja constancia en el historial una vez por usuario con saldo."""
    done = 0
    async for w in db.credit_wallets.find({"balance_minor": {"$gt": 0}}, {"_id": 0, "user_id": 1, "balance_minor": 1}):
        mv = await _record(idem=f"migration:coins:{w['user_id']}", user_id=w["user_id"], currency="A", amount=0, kind="migration", note=f"Tus {int(w['balance_minor'])} monedas ahora son {int(w['balance_minor'])} Octo A (1:1)")
        done += 1 if mv else 0
    await db.money_settings.update_one({"key": "octo_migration"}, {"$set": {"key": "octo_migration", "done_at": now_iso(), "wallets": done}}, upsert=True)
    return {"wallets_noted": done}
