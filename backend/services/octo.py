"""OCTO — la moneda única del ecosistema OVC dentro de BRUNO (Fase 1).

Tres saldos por usuario (A/B/C son solo la clave interna; el usuario ve Octo Oro / Octo Plata / Octo Bronce):
- A · Octo Oro (dinero real, 100 Oro = 1 USD): comprado (credit_wallets) + ganado (ledger, retirable). 1 Oro = 1 centavo.
- B · Octo Plata (interacción): se gana con acciones verificables; se gasta en regalos, plantillas y descuento parcial del marketplace. No se convierte a dinero.
- C · Octo Bronce (views): se gana solo con views válidas; circuito cerrado (regalos, plantillas, funciones). Nunca se convierte en dinero ni en Plata.

Reglas: toda ganancia nace de un evento del backend con clave idempotente (`idem`, índice único); topes diarios por evento (nº de eventos/día, día UTC);
ningún saldo queda negativo (débitos condicionales); las transferencias se asientan como UN par de partidas ligadas al mismo transfer_id y se aplican
con marcadores idempotentes (o se mueven los dos lados o ninguno; `repair_transfers` completa cualquier par a medias).
TODA la configuración vive en OCTO_DEFAULTS (ajustable desde admin sin tocar código).
"""
import logging
import math
import re
import uuid
from datetime import datetime, timezone, timedelta
from typing import Optional

from pymongo import ASCENDING, DESCENDING
from pymongo.errors import DuplicateKeyError, BulkWriteError

from utils.database import db
from services.financial import wallet_of, now_iso
from services import ledger as L
from services import octo_goals as _G

logger = logging.getLogger(__name__)
PLATFORM = L.PLATFORM
CURRENCIES = ("A", "B", "C")
DAY_RESET = "00:00 UTC"  # los topes diarios y de transferencia se reinician a medianoche UTC

# ───────────────────────── configuración única (valores por defecto) ─────────────────────────
OCTO_DEFAULTS = {
    "brand": "Octo",  # nombre del sistema (billetera, encabezados); las tres monedas son Octo Oro / Plata / Bronce
    "names": {"A": "Octo Oro · Dinero real", "B": "Octo Plata · Interacción", "C": "Octo Bronce · Views"},
    "short": {"A": "Octo Oro", "B": "Octo Plata", "C": "Octo Bronce"},
    "unit": {"A": "Oro", "B": "Plata", "C": "Bronce"},
    "rates": {"a_per_usd": 100, "b_per_a": 1, "c_per_a": 1},  # equivalencia para precios en las tres monedas (1 Oro = 1 Plata = 1 Bronce por defecto)
    # Ganancias: amount por evento; max_per_day = nº máximo de eventos acreditados por día (UTC) por esa vía; None = sin tope
    "earn": {
        "video_upload": {"currency": "B", "amount": 10, "max_per_day": 3, "label": "Subir un video"},
        "like_received": {"currency": "B", "amount": 1, "max_per_day": 50, "label": "Like en tu video"},
        "comment_received": {"currency": "B", "amount": 2, "max_per_day": 30, "label": "Comentario en tu video"},
        "save_received": {"currency": "B", "amount": 3, "max_per_day": 30, "label": "Guardaron tu video o tarjeta"},
        "marketplace_purchase": {"currency": "B", "amount": 20, "max_per_day": None, "label": "Compra completada en Marketplace"},
        "marketplace_sale": {"currency": "B", "amount": 30, "max_per_day": None, "label": "Venta completada en Marketplace"},
        "product_share": {"currency": "B", "amount": 1, "max_per_day": 10, "label": "Compartir un producto"},
        "referral": {"currency": "B", "amount": 50, "max_per_day": None, "label": "Referido registrado"},
        "view_received": {"currency": "C", "amount": 5, "max_per_day": None, "label": "View válida en tu video"},
        "view_watched": {"currency": "C", "amount": 1, "max_per_day": 100, "label": "Ver un video (view válida)"},
        "streak": {"currency": "B", "amount": 2, "max_per_day": 1, "label": "Racha diaria (días seguidos con actividad)"},
        "weekly_prize": {"currency": "B", "amount": 300, "max_per_day": None, "label": "Premio del ranking semanal (top 3)"},
    },
    # Racha: desde el día `start_day` seguido con actividad se paga `base` y sube `step` por día hasta `max` (misma moneda que earn.streak); un día sin actividad la reinicia
    "streak": {"enabled": True, "start_day": 2, "base": 2, "step": 1, "max": 10},
    # Regalos personalizados del creador (emoji o imagen, precio en Oro con equivalencia 1:1, el creador elige qué Octo acepta)
    "custom_gifts": {"enabled": True, "max_per_creator": 6, "min_price_minor": 10, "max_price_minor": 100000, "animations": ["float", "burst", "rain", "bounce", "spin"]},
    # Ranking semanal de creadores por Octo recibido (semana ISO UTC). board: "all" (regalos + likes/comentarios/guardados/views) | "gifts" (solo regalos). Premios al top 3 en Plata.
    "weekly_ranking": {"enabled": True, "board": "all", "prizes": [300, 150, 75], "currency": "B"},
    # Recordatorio de racha (campana + push) a quien tiene racha activa y aún no interactuó hoy, a estas horas UTC (la última es «última llamada»)
    "streak_reminders": {"enabled": True, "hours_utc": [22, 23]},
    # Cuenta oficial @bruno: sigue a cada usuario nuevo y le envía este mensaje ({name} = primer nombre). Editable desde /admin/octo sin redesplegar.
    "official_account": {"welcome_enabled": True,
                         "welcome_text": ("¡Hola{name}! Soy BRUNO, la cuenta oficial de la app. 🐙\n\n"
                                          "Bienvenido/a: aquí puedes crear tu tarjeta digital, publicar, hacer lives y ganar Octo interactuando "
                                          "(Plata por interacción, Bronce por views y Oro con dinero real). Mantén tu racha diaria y sube en el ranking semanal.\n\n"
                                          "Si necesitas ayuda, respóndeme por aquí."),
                         "welcome_media": None},  # {type: image|video, url, poster_url, filename, size, duration} adjunto al mensaje
    "transfer": {"daily_caps": {"A": 50000, "B": 5000, "C": 5000}, "min": {"A": 100, "B": 1, "C": 1}},  # A en centavos (50000 = $500/día)
    "marketplace_b_discount_pct": 20,     # % máximo del precio pagable con Octo Plata
    "fee_rounding": "half_up",            # regla ÚNICA de redondeo del corte de plataforma (half_up | floor | ceil); siempre fee + neto = total
    "views_to_money_enabled": False,      # desde la Fase 1 las views nuevas acreditan Bronce, no dinero
    "referral_claim_days": 7,             # ventana para vincular al referidor tras crear la cuenta
    "day_reset": DAY_RESET,
    # Premios en Octo por subir de rango en Puntos (una sola vez por rango). Oro (A) en 0 = «Próximamente»: se activa poco a poco desde /admin/octo.
    "points_rewards": {"enabled": True, "levels": {
        "2": {"currency": "C", "amount": 50}, "3": {"currency": "C", "amount": 150},
        "4": {"currency": "B", "amount": 50}, "5": {"currency": "B", "amount": 150}, "6": {"currency": "A", "amount": 0}}},
    # Activación: comprar, recibir y ganar Octo exige cuenta bancaria confirmada (ver services/octo_goals.py)
    "activation": dict(_G.ACTIVATION_DEFAULTS),
    # Metas diarias con premio y bono creciente por días seguidos completando todas
    "daily_goals": dict(_G.GOALS_DEFAULTS),
}
KIND_LABEL = {"earn": "Ganancia", "gift_sent": "Regalo enviado", "gift_received": "Regalo recibido", "gift_fee": "Corte de plataforma (regalo)", "transfer_out": "Transferencia enviada", "transfer_in": "Transferencia recibida",
              "template": "Plantilla premium", "marketplace_discount_hold": "Descuento Marketplace (reservado)", "marketplace_discount_burn": "Descuento Marketplace (quemado)", "marketplace_discount_release": "Descuento Marketplace (devuelto)",
              "purchase": "Compra de Octo Oro", "daily_goal": "Meta diaria", "migration": "Migración a Octo Oro", "marketplace_pay": "Compra en el MALL", "marketplace_refund": "Reembolso de compra en el MALL", "points_level": "Premio por rango (Puntos)", "competition_prize": "Premio de competencia", "premium_template": "Plantilla premium de tarjeta"}


def _deep_merge(base: dict, over: dict) -> dict:
    out = dict(base)
    for k, v in (over or {}).items():
        out[k] = _deep_merge(base[k], v) if isinstance(v, dict) and isinstance(base.get(k), dict) else v
    return out


async def get_config() -> dict:
    doc = await db.money_settings.find_one({"key": "octo"}, {"_id": 0, "key": 0, "updated_at": 0, "updated_by": 0})
    return _deep_merge(OCTO_DEFAULTS, doc or {})


def short(cur: str, cfg: Optional[dict] = None) -> str:
    return ((cfg or OCTO_DEFAULTS)["short"]).get(cur, f"Octo {cur}")


def unit(cur: str, cfg: Optional[dict] = None) -> str:
    return ((cfg or OCTO_DEFAULTS)["unit"]).get(cur, cur)


def fmt(amount: int, cur: str, cfg: Optional[dict] = None) -> str:
    """«1.500 Oro» (siempre con separador de miles)."""
    n = int(amount or 0)
    s = f"{abs(n):,}".replace(",", ".")
    return f"{'-' if n < 0 else ''}{s} {unit(cur, cfg)}"


def split_cut(total: int, pct: float, cfg: Optional[dict] = None) -> tuple:
    """Corte de plataforma con la regla única de redondeo de la configuración. Devuelve (fee, neto) enteros con fee + neto == total."""
    mode = ((cfg or OCTO_DEFAULTS).get("fee_rounding") or "half_up")
    raw = int(total) * float(pct) / 100.0
    fee = math.floor(raw + 0.5) if mode == "half_up" else (math.ceil(raw) if mode == "ceil" else math.floor(raw))
    fee = max(0, min(int(total), int(fee)))
    return fee, int(total) - fee


async def ensure_indexes():
    await db.octo_movements.create_index([("idem", ASCENDING)], unique=True, name="octo_idem")
    await db.octo_movements.create_index([("user_id", ASCENDING), ("created_at", DESCENDING)], name="octo_user_time")
    await db.octo_movements.create_index([("user_id", ASCENDING), ("event", ASCENDING), ("day", ASCENDING)], name="octo_user_event_day")
    await db.octo_movements.create_index([("ref.transfer_id", ASCENDING)], name="octo_transfer_id", sparse=True)
    await db.octo_wallets.create_index([("user_id", ASCENDING)], unique=True, name="octo_wallet_user")
    await db.octo_streaks.create_index([("user_id", ASCENDING)], unique=True, name="octo_streak_user")
    await db.creator_gifts.create_index([("creator_id", ASCENDING), ("active", ASCENDING)], name="creator_gifts_owner")
    await db.octo_config_log.create_index([("created_at", DESCENDING)], name="octo_config_log_time")
    await _G.ensure_indexes()


def _day() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


class InsufficientFunds(Exception):
    def __init__(self, currency: str, balance: int, needed: int):
        super().__init__(f"Saldo insuficiente en {short(currency)}")
        self.currency, self.balance, self.needed = currency, balance, needed


# ───────────────────────── saldos ─────────────────────────
async def _octo_wallet(user_id: str) -> dict:
    w = await db.octo_wallets.find_one({"user_id": user_id}, {"_id": 0})
    if not w:
        w = {"user_id": user_id, "B": 0, "C": 0, "tx": [], "created_at": now_iso()}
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
    return {"A": {"amount": a_total, "spendable": a_total, "purchased": purchased, "earned_available": earned, "pending": pending, "withdrawable": earned, "usd": round(a_total / 100, 2), "name": cfg["names"]["A"], "short": cfg["short"]["A"], "unit": cfg["unit"]["A"]},
            "B": {"amount": int(w.get("B") or 0), "name": cfg["names"]["B"], "short": cfg["short"]["B"], "unit": cfg["unit"]["B"]},
            "C": {"amount": int(w.get("C") or 0), "name": cfg["names"]["C"], "short": cfg["short"]["C"], "unit": cfg["unit"]["C"]}, "rates": cfg["rates"]}


async def balance_of(user_id: str, currency: str) -> int:
    if currency == "A":
        return int((await wallet_of(user_id)).get("balance_minor") or 0) + int((await L.balance(user_id))["available_minor"])
    return int((await _octo_wallet(user_id)).get(currency) or 0)


# ───────────────────────── movimientos (idempotentes) ─────────────────────────
def _movement(*, idem: str, user_id: str, currency: str, amount: int, kind: str, event: Optional[str] = None, ref: Optional[dict] = None, note: str = "", status: Optional[str] = None) -> dict:
    doc = {"id": str(uuid.uuid4()), "idem": idem, "user_id": user_id, "currency": currency, "amount": int(amount), "kind": kind, "event": event, "ref": ref or {}, "note": note, "day": _day(), "created_at": now_iso()}
    if status:
        doc["status"] = status
    from services.octo_guard import with_seal  # noqa: PLC0415 — libro mayor de solo anexar: cada asiento lleva sello HMAC
    return with_seal(doc)


async def _record(**kw) -> Optional[dict]:
    doc = _movement(**kw)
    try:
        await db.octo_movements.insert_one(dict(doc))
    except DuplicateKeyError:
        return None
    if doc["user_id"] != PLATFORM and doc["kind"] != "migration" and not doc.get("status"):
        await touch_streak(doc["user_id"])  # cualquier movimiento Octo del día cuenta como actividad
    return doc


# ───────────────────────── rachas diarias ─────────────────────────
def _yesterday() -> str:
    return (datetime.now(timezone.utc) - timedelta(days=1)).strftime("%Y-%m-%d")


def streak_bonus(days: int, cfg: dict) -> int:
    st = cfg.get("streak") or {}
    if not st.get("enabled", True) or days < int(st.get("start_day", 2)):
        return 0
    return int(min(int(st.get("max", 10)), int(st.get("base", 2)) + int(st.get("step", 1)) * (days - int(st.get("start_day", 2)))))


async def touch_streak(user_id: str) -> Optional[dict]:
    """Marca actividad de hoy (UTC). Día seguido → racha +1 y, si toca, bono en Plata (idempotente por usuario y día). Un día sin actividad la reinicia."""
    if not user_id or user_id == PLATFORM:
        return None
    today, yday = _day(), _yesterday()
    cur = await db.octo_streaks.find_one({"user_id": user_id}, {"_id": 0})
    if cur and cur.get("last_day") == today:
        return cur
    if cur and cur.get("last_day") == yday:
        days = int(cur.get("current") or 0) + 1
    else:
        days = 1
    r = await db.octo_streaks.find_one_and_update({"user_id": user_id, "last_day": {"$ne": today}}, {"$set": {"user_id": user_id, "last_day": today, "current": days, "updated_at": now_iso()}, "$max": {"best": days}, "$setOnInsert": {"created_at": now_iso()}}, upsert=False)
    if not r and not cur:
        try:
            await db.octo_streaks.insert_one({"user_id": user_id, "last_day": today, "current": 1, "best": 1, "created_at": now_iso(), "updated_at": now_iso()})
        except DuplicateKeyError:
            return await db.octo_streaks.find_one({"user_id": user_id}, {"_id": 0})
    elif not r:
        return await db.octo_streaks.find_one({"user_id": user_id}, {"_id": 0})  # otra petición ya marcó hoy
    cfg = await get_config()
    bonus = streak_bonus(days, cfg) if await _G.is_active(user_id, cfg) else 0
    if bonus > 0:
        rule = cfg["earn"].get("streak") or {}
        mv = await _record(idem=f"streak:{user_id}:{today}", user_id=user_id, currency=rule.get("currency", "B"), amount=bonus, kind="earn", event="streak", ref={"days": days}, note=f"Racha de {days} días seguidos · bono +{bonus}")
        if mv:
            await _inc(user_id, rule.get("currency", "B"), bonus)
    try:
        await _G.evaluate(user_id, cfg)  # meta «entra y mantén tu racha»
    except Exception:  # noqa: BLE001
        logger.exception("daily goals")
    return await db.octo_streaks.find_one({"user_id": user_id}, {"_id": 0})


async def streak_info(user_id: str, cfg: Optional[dict] = None) -> dict:
    cfg = cfg or await get_config()
    st = await db.octo_streaks.find_one({"user_id": user_id}, {"_id": 0}) or {}
    today, yday = _day(), _yesterday()
    alive = st.get("last_day") in (today, yday)
    current = int(st.get("current") or 0) if alive else 0
    today_done = st.get("last_day") == today
    next_days = current + 1
    mv = await db.octo_movements.find_one({"idem": f"streak:{user_id}:{today}"}, {"_id": 0, "amount": 1}) if today_done else None
    return {"current": current, "best": int(st.get("best") or 0), "today_counted": today_done, "today_bonus": int(mv["amount"]) if mv else 0,
            "next_bonus": streak_bonus(next_days, cfg), "next_days": next_days, "config": cfg.get("streak"), "currency": (cfg["earn"].get("streak") or {}).get("currency", "B"), "day_reset": cfg.get("day_reset")}


async def _inc(user_id: str, currency: str, amount: int):
    await _octo_wallet(user_id)
    await db.octo_wallets.update_one({"user_id": user_id}, {"$inc": {currency: int(amount)}, "$set": {"updated_at": now_iso()}})


async def events_today(user_id: str, event: str) -> int:
    """Nº de eventos acreditados hoy (UTC) por esa vía (los registros «tope alcanzado» con 0 no cuentan)."""
    return int(await db.octo_movements.count_documents({"user_id": user_id, "event": event, "day": _day(), "amount": {"$gt": 0}}))


async def earn(user_id: str, event: str, idem: str, ref: Optional[dict] = None, note: str = "") -> dict:
    """Acredita la ganancia del evento (Plata o Bronce) una sola vez por `idem`, respetando el tope diario de eventos. Devuelve {credited, currency, amount, reason}."""
    if not user_id or user_id == PLATFORM:
        return {"credited": 0, "reason": "no_user"}
    cfg = await get_config()
    rule = (cfg["earn"] or {}).get(event)
    if not rule or int(rule.get("amount") or 0) <= 0:
        return {"credited": 0, "reason": "disabled"}
    cur, amount = rule["currency"], int(rule["amount"])
    if await db.octo_movements.find_one({"idem": idem}, {"_id": 0, "id": 1}):
        return {"credited": 0, "currency": cur, "amount": 0, "reason": "duplicate"}
    cap = rule.get("max_per_day")
    if cap is not None and await events_today(user_id, event) >= int(cap):
        await _record(idem=idem, user_id=user_id, currency=cur, amount=0, kind="earn", event=event, ref=ref, note=f"{rule.get('label') or event} · tope diario alcanzado ({int(cap)}/día)")
        return {"credited": 0, "currency": cur, "amount": 0, "reason": "daily_cap"}
    if not await _G.is_active(user_id, cfg):
        # Octo sin activar: la acción cuenta para las metas del día, pero no se acredita hasta confirmar la cuenta bancaria
        await _record(idem=idem, user_id=user_id, currency=cur, amount=0, kind="earn", event=event, ref=ref, note=f"{rule.get('label') or event} · activa tus Octo para cobrarlo")
        return {"credited": 0, "currency": cur, "amount": 0, "reason": "inactive"}
    mv = await _record(idem=idem, user_id=user_id, currency=cur, amount=amount, kind="earn", event=event, ref=ref, note=note or rule.get("label") or event)
    if not mv:
        return {"credited": 0, "currency": cur, "amount": 0, "reason": "duplicate"}
    await _inc(user_id, cur, amount)
    try:
        goals = await _G.evaluate(user_id, cfg)
    except Exception:  # noqa: BLE001 — las metas nunca rompen la ganancia principal
        logger.exception("daily goals")
        goals = []
    return {"credited": amount, "currency": cur, "amount": amount, "reason": "ok", "movement_id": mv["id"], **({"goals": goals} if goals else {})}


async def credit(user_id: str, currency: str, amount: int, idem: str, kind: str, ref: Optional[dict] = None, note: str = "", event: Optional[str] = None) -> bool:
    """Abono Plata/Bronce/Oro (Oro → saldo comprado/recibido, no retirable). Idempotente."""
    if amount <= 0:
        return False
    if currency == "A":
        if await db.octo_movements.find_one({"idem": idem}, {"_id": 0, "id": 1}):
            return False
        await wallet_of(user_id)
        await db.credit_wallets.update_one({"user_id": user_id}, {"$inc": {"balance_minor": int(amount)}, "$set": {"updated_at": now_iso()}})
        mv = await _record(idem=idem, user_id=user_id, currency="A", amount=amount, kind=kind, event=event, ref=ref, note=note)
        return bool(mv)
    if await db.octo_movements.find_one({"idem": idem}, {"_id": 0, "id": 1}):
        return False
    mv = await _record(idem=idem, user_id=user_id, currency=currency, amount=amount, kind=kind, event=event, ref=ref, note=note)
    if not mv:
        return False
    await _inc(user_id, currency, amount)
    return True


async def spend(user_id: str, currency: str, amount: int, idem: str, kind: str, ref: Optional[dict] = None, note: str = "") -> dict:
    """Débito atómico sin saldo negativo. Oro: primero lo comprado (credit_wallets), después lo ganado disponible (entrada negativa del ledger).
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
    # ── Oro ──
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
    r = await db.octo_movements.aggregate([{"$match": {"user_id": user_id, "kind": "transfer_out", "currency": currency, "day": _day(), "status": {"$ne": "voided"}}}, {"$group": {"_id": None, "s": {"$sum": "$amount"}}}]).to_list(1)
    return -int(r[0]["s"]) if r else 0


async def resolve_user(username: str) -> Optional[dict]:
    """@ exacto sin distinguir mayúsculas → la cuenta exacta (id). None si no existe."""
    from utils import handles as H  # noqa: PLC0415
    h = H.normalize_username(username or "")
    if not h:
        return None
    return await db.users.find_one({"username": {"$regex": f"^{re.escape(h)}$", "$options": "i"}}, {"_id": 0, "id": 1, "username": 1, "name": 1})


async def _debit_marked(user_id: str, currency: str, amount: int, tag: str, split: Optional[dict] = None):
    """Débito idempotente por `tag` (marcador en la propia billetera, en la MISMA escritura que el $inc). Lanza InsufficientFunds sin tocar nada."""
    if currency in ("B", "C"):
        w = await _octo_wallet(user_id)
        if tag in (w.get("tx") or []):
            return
        r = await db.octo_wallets.find_one_and_update({"user_id": user_id, currency: {"$gte": int(amount)}, "tx": {"$ne": tag}},
                                                      {"$inc": {currency: -int(amount)}, "$push": {"tx": {"$each": [tag], "$slice": -500}}, "$set": {"updated_at": now_iso()}})
        if not r:
            w = await _octo_wallet(user_id)
            if tag in (w.get("tx") or []):
                return
            raise InsufficientFunds(currency, int(w.get(currency) or 0), amount)
        return
    # Oro: reparto fijado al asentar el par (from_purchased / from_earned) para que cualquier reintento aplique exactamente lo mismo
    fp, fe = int((split or {}).get("from_purchased") or 0), int((split or {}).get("from_earned") or 0)
    cw = await wallet_of(user_id)
    purchased_done = tag in (cw.get("tx") or [])
    if fp > 0 and not purchased_done:
        r = await db.credit_wallets.find_one_and_update({"user_id": user_id, "balance_minor": {"$gte": fp}, "tx": {"$ne": tag}},
                                                        {"$inc": {"balance_minor": -fp}, "$push": {"tx": {"$each": [tag], "$slice": -500}}, "$set": {"updated_at": now_iso()}})
        if not r:
            raise InsufficientFunds("A", await balance_of(user_id, "A"), amount)
    if fe > 0:
        if not await db.ledger.find_one({"idem_key": f"octo:{tag}"}, {"_id": 0, "id": 1}):
            if int((await L.balance(user_id))["available_minor"]) < fe:
                if fp > 0 and not purchased_done:  # compensar la parte comprada: nada se movió
                    await db.credit_wallets.update_one({"user_id": user_id}, {"$inc": {"balance_minor": fp}, "$pull": {"tx": tag}})
                raise InsufficientFunds("A", await balance_of(user_id, "A"), amount)
        await L.post_entry(idem_key=f"octo:{tag}", user_id=user_id, source="octo_spend", gross_minor=-fe, stripe_fee_minor=0, bruno_fee_minor=0, net_minor=-fe,
                           ref={"transfer_id": tag.split(":")[0], "octo_kind": "transfer_out"}, name="Transferencia de Octo Oro", release_days=0)


async def _credit_marked(user_id: str, currency: str, amount: int, tag: str):
    """Abono idempotente por `tag` (marcador en la misma escritura que el $inc)."""
    if currency == "A":
        await wallet_of(user_id)
        await db.credit_wallets.update_one({"user_id": user_id, "tx": {"$ne": tag}}, {"$inc": {"balance_minor": int(amount)}, "$push": {"tx": {"$each": [tag], "$slice": -500}}, "$set": {"updated_at": now_iso()}})
        return
    await _octo_wallet(user_id)
    await db.octo_wallets.update_one({"user_id": user_id, "tx": {"$ne": tag}}, {"$inc": {currency: int(amount)}, "$push": {"tx": {"$each": [tag], "$slice": -500}}, "$set": {"updated_at": now_iso()}})


async def _settle_transfer(tid: str) -> dict:
    """Aplica el par (débito → crédito) de forma idempotente. Lanza InsufficientFunds solo si el débito aún no se aplicó y no hay saldo."""
    docs = await db.octo_movements.find({"ref.transfer_id": tid, "kind": {"$in": ["transfer_out", "transfer_in"]}}, {"_id": 0}).to_list(2)
    out = next((d for d in docs if d["kind"] == "transfer_out"), None)
    inn = next((d for d in docs if d["kind"] == "transfer_in"), None)
    if not out or not inn:
        return {"ok": False, "reason": "pair_missing"}
    cur, amount = out["currency"], -int(out["amount"])
    if out.get("status") == "pending":
        await _debit_marked(out["user_id"], cur, amount, tag=f"{tid}:out", split=out.get("ref"))
        await db.octo_movements.update_one({"id": out["id"]}, {"$set": {"status": "applied", "applied_at": now_iso()}})
    if inn.get("status") == "pending":
        await _credit_marked(inn["user_id"], cur, amount, tag=f"{tid}:in")
        await db.octo_movements.update_one({"id": inn["id"]}, {"$set": {"status": "applied", "applied_at": now_iso()}})
    return {"ok": True}


async def repair_transfers(older_than_s: int = 20) -> dict:
    """Completa pares a medias (p. ej. caída entre débito y crédito). Si el débito nunca llegó a aplicarse y ya no hay saldo, el par se anula: nada se movió."""
    cutoff = (datetime.now(timezone.utc) - timedelta(seconds=older_than_s)).isoformat()
    tids = await db.octo_movements.distinct("ref.transfer_id", {"status": "pending", "kind": {"$in": ["transfer_out", "transfer_in"]}, "created_at": {"$lte": cutoff}})
    done, voided = 0, 0
    for tid in tids:
        try:
            r = await _settle_transfer(tid)
            done += 1 if r.get("ok") else 0
        except InsufficientFunds:
            await db.octo_movements.update_many({"ref.transfer_id": tid, "status": "pending"}, {"$set": {"status": "voided", "voided_at": now_iso(), "void_reason": "insufficient_funds"}})
            voided += 1
        except Exception as e:  # noqa: BLE001
            logger.error(f"octo repair_transfers {tid}: {e}")
    return {"checked": len(tids), "completed": done, "voided": voided}


async def transfer(sender: dict, to_username: str, currency: str, amount, note: str = "", idem: Optional[str] = None) -> dict:
    cfg = await get_config()
    if currency not in CURRENCIES:
        raise ValueError("Moneda no válida")
    try:
        amount = int(amount)
    except (TypeError, ValueError):
        raise ValueError("La cantidad debe ser un número entero")
    if amount <= 0:
        raise ValueError("La cantidad debe ser mayor que cero")
    if amount < int(cfg["transfer"]["min"][currency]):
        raise ValueError(f"El mínimo para transferir {short(currency, cfg)} es {fmt(cfg['transfer']['min'][currency], currency, cfg)}")
    if not (to_username or "").strip().lstrip("@"):
        raise ValueError("Indica el @usuario exacto del destinatario")
    to = await resolve_user(to_username)
    if not to:
        raise ValueError("No existe ningún usuario con ese @")
    if to["id"] == sender["id"]:
        raise ValueError("No puedes transferirte a ti mismo")
    if not await _G.is_active(to["id"], cfg):
        raise ValueError("Esta persona aún no activó sus Octo (falta confirmar su cuenta bancaria)")
    cap = int(cfg["transfer"]["daily_caps"][currency])
    used = await transferred_today(sender["id"], currency)
    if used + amount > cap:
        raise ValueError(f"Superas el tope diario de transferencia de {short(currency, cfg)} ({fmt(max(0, cap - used), currency, cfg)} disponibles hoy)")
    bal = await balance_of(sender["id"], currency)
    if bal < amount:
        raise InsufficientFunds(currency, bal, amount)
    from services.octo_guard import check_transfer  # noqa: PLC0415 — ráfagas / montos fuera de patrón: bloquea y deja alerta
    await check_transfer(sender["id"], to["id"], currency, amount)
    tid = idem or str(uuid.uuid4())
    ref = {"transfer_id": tid, "to_user_id": to["id"], "to_username": to["username"], "from_user_id": sender["id"], "from_username": sender.get("username")}
    split = {}
    if currency == "A":
        purchased = int((await wallet_of(sender["id"])).get("balance_minor") or 0)
        split = {"from_purchased": min(purchased, amount), "from_earned": max(0, amount - purchased)}
    out_doc = _movement(idem=f"transfer:{tid}:out", user_id=sender["id"], currency=currency, amount=-amount, kind="transfer_out", ref={**ref, **split}, status="pending",
                        note=f"Transferencia a @{to['username']}" + (f" · {note}" if note else ""))
    in_doc = _movement(idem=f"transfer:{tid}:in", user_id=to["id"], currency=currency, amount=amount, kind="transfer_in", ref=ref, status="pending",
                       note=f"Transferencia de @{sender.get('username') or sender.get('name')}" + (f" · {note}" if note else ""))
    try:  # UN solo asiento con las dos partidas ligadas al mismo transfer_id (idempotente: el idem del par es único)
        await db.octo_movements.insert_many([dict(out_doc), dict(in_doc)], ordered=True)
    except (DuplicateKeyError, BulkWriteError):
        try:
            await _settle_transfer(tid)  # si el intento anterior quedó a medias, se completa; nunca se duplica
        except InsufficientFunds:
            pass
        return {"status": "duplicate", "transfer_id": tid, "currency": currency, "amount": amount, "to": {"id": to["id"], "username": to["username"], "name": to.get("name")}}
    try:
        await _settle_transfer(tid)
    except InsufficientFunds:
        await db.octo_movements.update_many({"ref.transfer_id": tid, "status": "pending"}, {"$set": {"status": "voided", "voided_at": now_iso(), "void_reason": "insufficient_funds"}})  # nada se movió; el par queda anulado, no borrado
        raise
    except Exception as e:  # noqa: BLE001
        logger.error(f"octo transfer {tid} settle error, retrying: {e}")
        try:
            await _settle_transfer(tid)
        except Exception as e2:  # noqa: BLE001
            logger.error(f"octo transfer {tid} left pending for repair: {e2}")
            return {"status": "pending", "transfer_id": tid, "currency": currency, "amount": amount, "to": {"id": to["id"], "username": to["username"], "name": to.get("name")}}
    await touch_streak(sender["id"])
    try:
        from utils.notification_realtime import emit_notification_ws  # noqa: PLC0415
        doc = {"id": str(uuid.uuid4()), "user_id": to["id"], "actor_id": sender["id"], "type": "octo_transfer", "target_id": tid, "target_type": "octo", "url": "/octo",
               "message": f"@{sender.get('username') or sender.get('name')} te transfirió {fmt(amount, currency, cfg)}" + (f": {note}" if note else ""), "is_read": False, "created_at": now_iso()}
        await db.notifications.insert_one(dict(doc))
        await emit_notification_ws(doc)
    except Exception as e:  # noqa: BLE001
        logger.warning(f"transfer notify failed: {e}")
    return {"status": "ok", "transfer_id": tid, "currency": currency, "amount": amount, "to": {"id": to["id"], "username": to["username"], "name": to.get("name")}}


# ───────────────────────── historial único ─────────────────────────
async def history(user_id: str, limit: int = 60, currency: Optional[str] = None) -> list:
    """Un solo historial: movimientos Octo (Oro/Plata/Bronce) + compras de Oro (credit_movements) + ingresos del libro (Oro) + retiros (Oro)."""
    items = []
    q = {"user_id": user_id, "status": {"$nin": ["pending", "voided"]}}
    if currency:
        q["currency"] = currency
    for m in await db.octo_movements.find(q, {"_id": 0}).sort("created_at", -1).limit(limit).to_list(limit):
        concept = m.get("note") or KIND_LABEL.get(m.get("kind"), m.get("kind"))
        items.append({"id": m["id"], "currency": m["currency"], "kind": m["kind"], "event": m.get("event"), "concept": concept, "amount": m["amount"], "created_at": m["created_at"], "ref": m.get("ref") or {}, "source": "octo"})
    if currency in (None, "A"):
        for m in await db.credit_movements.find({"user_id": user_id, "kind": "purchase"}, {"_id": 0}).sort("created_at", -1).limit(limit).to_list(limit):
            items.append({"id": m["id"], "currency": "A", "kind": "purchase", "concept": m.get("note") or "Compra de Octo Oro", "amount": int(m["amount_minor"]), "created_at": m["created_at"], "ref": {"ledger_id": m.get("ledger_id")}, "source": "credit"})
        for m in await db.credit_movements.find({"user_id": user_id, "kind": "gift"}, {"_id": 0}).sort("created_at", -1).limit(limit).to_list(limit):
            items.append({"id": m["id"], "currency": "A", "kind": "gift_sent", "concept": m.get("note") or "Regalo enviado", "amount": int(m["amount_minor"]), "created_at": m["created_at"], "ref": {"live_id": m.get("live_id")}, "source": "credit"})
        for e in await db.ledger.find({"user_id": user_id, "source": {"$ne": "octo_spend"}, "meta.split_from_withdrawal": {"$exists": False}}, {"_id": 0}).sort("created_at", -1).limit(limit).to_list(limit):
            items.append({"id": e["id"], "currency": "A", "kind": f"earn_{e['source']}", "concept": f"{L.SOURCE_LABEL.get(e['source'], e['source'])}" + (f" · {e.get('name')}" if e.get("name") else ""), "amount": int(e["net_minor"]),
                          "created_at": e["created_at"], "status": e.get("status"), "ref": {k: v for k, v in (e.get("ref") or {}).items() if k in ("order_id", "video_id", "gift_id", "live_id")}, "source": "ledger"})
        for w in await db.withdrawals.find({"user_id": user_id, "status": {"$in": ["transferred", "processing"]}}, {"_id": 0}).sort("created_at", -1).limit(limit).to_list(limit):
            items.append({"id": w["id"], "currency": "A", "kind": "withdrawal", "concept": f"Retiro a banco · fee {int(w.get('fee_minor') or 0) / 100:.2f} USD", "amount": -int(w["amount_minor"]), "created_at": w["created_at"], "status": w["status"], "ref": {"transfer_id": w.get("transfer_id")}, "source": "withdrawal"})
    items.sort(key=lambda x: x["created_at"], reverse=True)
    return items[:limit]


# ───────────────────────── migración (saldo anterior → Octo Oro) ─────────────────────────
async def migrate_coins() -> dict:
    """El saldo anterior YA es Octo Oro (1:1, misma colección): la migración solo deja constancia en el historial una vez por usuario con saldo."""
    done = 0
    async for w in db.credit_wallets.find({"balance_minor": {"$gt": 0}}, {"_id": 0, "user_id": 1, "balance_minor": 1}):
        n = int(w["balance_minor"])
        mv = await _record(idem=f"migration:coins:{w['user_id']}", user_id=w["user_id"], currency="A", amount=0, kind="migration", note=f"Tu saldo anterior ({n}) ahora es {fmt(n, 'A')} · 1:1, sin cambios de valor")
        done += 1 if mv else 0
    await db.money_settings.update_one({"key": "octo_migration"}, {"$set": {"key": "octo_migration", "done_at": now_iso(), "wallets": done}}, upsert=True)
    return {"wallets_noted": done}


_RENAMES = (("Octo A", "Octo Oro"), ("Octo B", "Octo Plata"), ("Octo C", "Octo Bronce"))


async def migrate_names() -> dict:
    """Nombres definitivos en todo lo ya guardado y visible (notas del historial, nombres del libro, notificaciones). Idempotente."""
    changed = 0
    async for m in db.octo_movements.find({"$or": [{"note": {"$regex": "Octo [ABC]\\b|monedas"}}]}, {"_id": 0, "id": 1, "note": 1, "kind": 1, "user_id": 1}):
        note = m.get("note") or ""
        if m.get("kind") == "migration":
            n = re.search(r"(\d+)", note)
            note = f"Tu saldo anterior ({n.group(1)}) ahora es {fmt(int(n.group(1)), 'A')} · 1:1, sin cambios de valor" if n else "Tu saldo anterior ahora es Octo Oro · 1:1"
        for a, b in _RENAMES:
            note = re.sub(rf"{a}\b", b, note)
        await db.octo_movements.update_one({"id": m["id"]}, {"$set": {"note": note}})
        changed += 1
    for coll, field in (("ledger", "name"), ("ledger_entries", "name"), ("credit_movements", "note"), ("event_purchases", "name"), ("live_gifts", "name")):
        async for e in db[coll].find({field: {"$regex": "Octo [ABC]\\b|en créditos|monedas"}}, {"_id": 0, "id": 1, field: 1}):
            txt = e.get(field) or ""
            for a, b in _RENAMES:
                txt = re.sub(rf"{a}\b", b, txt)
            txt = re.sub(r"(\d+) USD en créditos", lambda m: f"{int(m.group(1)) * 100:,}".replace(",", ".") + " Octo Oro", txt).replace("monedas", "Octo Oro")
            await db[coll].update_one({"id": e["id"]}, {"$set": {field: txt}})
            changed += 1
    async for n in db.notifications.find({"type": "octo_transfer", "$or": [{"message": {"$regex": "Octo [ABC]\\b"}}, {"url": "/wallet"}]}, {"_id": 0, "id": 1, "message": 1}):
        msg = n.get("message") or ""
        for a, b in _RENAMES:
            msg = re.sub(rf"{a}\b", b, msg)
        await db.notifications.update_one({"id": n["id"]}, {"$set": {"message": msg, "url": "/octo"}})
        changed += 1
    return {"renamed": changed}
