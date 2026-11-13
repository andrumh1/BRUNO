"""Libro contable inmutable de BRUNO (colección `ledger`).

Reglas:
- Cada ingreso nace de UN evento y entra con `idem_key` única (índice unique). Reprocesar el mismo evento no acredita dos veces.
- Estados: pending → available → withdrawn. Nunca se borra ni se edita historia: reembolsos/contracargos son entradas NEGATIVAS ligadas a la original.
- El balance de un usuario es SIEMPRE la suma de sus entradas (nunca un campo editable).
- `user_id == PLATFORM` son los ingresos propios de BRUNO (fees, ventas propias, suscripciones, fee de retiro).
Importes en unidades menores (centavos). Modelo Stripe: la plataforma cobra y reparte (separate charges & transfers): la transferencia
real al vendedor ocurre al RETIRAR, por el importe exacto del retiro (menos el fee de retiro).
"""
import logging
import os
import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional

import stripe
from pymongo import ASCENDING, DESCENDING
from pymongo.errors import DuplicateKeyError

from utils.database import db
from services.financial import get_money_config

logger = logging.getLogger(__name__)
PLATFORM = "platform"
SOURCES = ("marketplace", "gift", "live_ticket", "views", "subscription", "platform_sale", "coins_sale", "withdrawal_fee", "refund", "chargeback", "adjustment")
SOURCE_LABEL = {"marketplace": "Venta Marketplace", "gift": "Regalo en vivo", "live_ticket": "Entrada a live privado", "views": "Views de video", "subscription": "Suscripción BRUNO",
                "platform_sale": "Venta propia BRUNO", "coins_sale": "Venta de monedas", "withdrawal_fee": "Fee de retiro", "refund": "Reembolso", "chargeback": "Contracargo", "adjustment": "Ajuste"}


def now() -> datetime:
    return datetime.now(timezone.utc)


def now_iso() -> str:
    return now().isoformat()


async def ensure_indexes():
    await db.ledger.create_index([("idem_key", ASCENDING)], unique=True, name="ledger_idem")
    await db.ledger.create_index([("user_id", ASCENDING), ("status", ASCENDING), ("created_at", ASCENDING)], name="ledger_user_status")
    await db.ledger.create_index([("user_id", ASCENDING), ("source", ASCENDING), ("created_at", DESCENDING)], name="ledger_user_source")
    await db.ledger.create_index([("ref.payment_intent", ASCENDING)], name="ledger_pi")
    await db.ledger.create_index([("withdrawal_id", ASCENDING)], name="ledger_withdrawal")
    await db.withdrawals.create_index([("user_id", ASCENDING), ("created_at", DESCENDING)], name="wd_user")
    await db.views_settlement_cursors.create_index([("video_id", ASCENDING)], unique=True, name="views_cursor_video")


# ───────────────────────── cálculo de la división ─────────────────────────
def estimate_stripe_fee(gross_minor: int, cfg: dict) -> int:
    return int(round(gross_minor * float(cfg["stripe_fee_pct"]) / 100)) + int(cfg["stripe_fee_fixed_minor"])


async def stripe_fee_for_payment_intent(payment_intent: Optional[str], gross_minor: int, cfg: dict) -> int:
    """Tarifa REAL de Stripe (balance_transaction.fee) o estimación si aún no está disponible."""
    if payment_intent and not str(payment_intent).startswith("credits:"):
        try:
            pi = stripe.PaymentIntent.retrieve(payment_intent, expand=["latest_charge.balance_transaction"])
            bt = (pi.get("latest_charge") or {}).get("balance_transaction")
            if bt and bt.get("fee") is not None:
                return int(bt["fee"])
        except stripe.error.StripeError as e:
            logger.warning(f"stripe fee lookup failed for {payment_intent}: {e}")
    return estimate_stripe_fee(gross_minor, cfg)


def split(gross_minor: int, pct: float, stripe_fee_minor: int, cfg: dict) -> dict:
    """Bruto → fee BRUNO (pct) → tarifa Stripe (la absorbe el vendedor por defecto) → neto del vendedor."""
    bruno_fee = int(round(gross_minor * float(pct) / 100))
    seller_pays_stripe = cfg.get("stripe_fee_paid_by", "seller") == "seller"
    seller_stripe = stripe_fee_minor if seller_pays_stripe else 0
    platform_stripe = 0 if seller_pays_stripe else stripe_fee_minor
    return {"gross_minor": gross_minor, "bruno_fee_minor": bruno_fee, "stripe_fee_minor": stripe_fee_minor, "seller_stripe_fee_minor": seller_stripe,
            "seller_net_minor": gross_minor - bruno_fee - seller_stripe, "platform_net_minor": bruno_fee - platform_stripe, "stripe_fee_paid_by": "seller" if seller_pays_stripe else "bruno"}


# ───────────────────────── entradas ─────────────────────────
async def post_entry(*, idem_key: str, user_id: str, source: str, gross_minor: int, stripe_fee_minor: int, bruno_fee_minor: int, net_minor: int, currency: str = "usd",
                     ref: Optional[dict] = None, parent_id: Optional[str] = None, name: str = "", meta: Optional[dict] = None, release_days: Optional[int] = None, fee_pct: Optional[float] = None) -> tuple:
    """Inserta una entrada inmutable. Devuelve (entrada, creada). Si `idem_key` ya existe → (existente, False)."""
    cfg = await get_money_config()
    days = int(cfg["release_days"]) if release_days is None else int(release_days)
    ts = now()
    available_at = ts + timedelta(days=days)
    status = "available" if days <= 0 or net_minor < 0 else "pending"  # las negativas se aplican de inmediato
    doc = {"id": str(uuid.uuid4()), "idem_key": idem_key, "user_id": user_id, "source": source, "currency": currency, "gross_minor": int(gross_minor), "stripe_fee_minor": int(stripe_fee_minor),
           "bruno_fee_minor": int(bruno_fee_minor), "net_minor": int(net_minor), "fee_pct": fee_pct, "status": status, "available_at": available_at.isoformat(), "ref": ref or {}, "parent_id": parent_id,
           "name": name, "meta": meta or {}, "created_at": ts.isoformat(), "withdrawal_id": None, "withdrawn_at": None}
    try:
        await db.ledger.insert_one(dict(doc))
        return doc, True
    except DuplicateKeyError:
        return await db.ledger.find_one({"idem_key": idem_key}, {"_id": 0}), False


async def credit_sale(*, idem_base: str, seller_id: Optional[str], source: str, gross_minor: int, fee_pct: float, payment_intent: Optional[str], currency: str, name: str, ref: dict, stripe_fee_minor: Optional[int] = None) -> dict:
    """Venta con reparto: entrada del vendedor + entrada de la plataforma (fee). Idempotente por `idem_base`."""
    cfg = await get_money_config()
    fee = stripe_fee_minor if stripe_fee_minor is not None else await stripe_fee_for_payment_intent(payment_intent, gross_minor, cfg)
    s = split(gross_minor, fee_pct, fee, cfg)
    out = {"split": s}
    if seller_id:
        out["seller"], out["seller_created"] = await post_entry(idem_key=f"{idem_base}:seller", user_id=seller_id, source=source, gross_minor=gross_minor, stripe_fee_minor=s["seller_stripe_fee_minor"],
                                                                 bruno_fee_minor=s["bruno_fee_minor"], net_minor=s["seller_net_minor"], currency=currency, ref={**ref, "payment_intent": payment_intent}, name=name, fee_pct=fee_pct,
                                                                 meta={"stripe_fee_paid_by": s["stripe_fee_paid_by"], "stripe_fee_total_minor": fee})
    out["platform"], out["platform_created"] = await post_entry(idem_key=f"{idem_base}:platform", user_id=PLATFORM, source=source, gross_minor=gross_minor, stripe_fee_minor=fee - s["seller_stripe_fee_minor"],
                                                                 bruno_fee_minor=s["bruno_fee_minor"], net_minor=s["platform_net_minor"], currency=currency, ref={**ref, "payment_intent": payment_intent, "seller_id": seller_id}, name=name,
                                                                 fee_pct=fee_pct, release_days=0, meta={"stripe_fee_paid_by": s["stripe_fee_paid_by"], "stripe_fee_total_minor": fee})
    return out


async def credit_platform_sale(*, idem_key: str, source: str, gross_minor: int, payment_intent: Optional[str], currency: str, name: str, ref: dict, stripe_fee_minor: Optional[int] = None) -> tuple:
    """Venta propia de BRUNO (PIUP, promociones, monedas, suscripciones): 100 % plataforma menos la tarifa de Stripe."""
    cfg = await get_money_config()
    fee = stripe_fee_minor if stripe_fee_minor is not None else await stripe_fee_for_payment_intent(payment_intent, gross_minor, cfg)
    return await post_entry(idem_key=idem_key, user_id=PLATFORM, source=source, gross_minor=gross_minor, stripe_fee_minor=fee, bruno_fee_minor=0, net_minor=gross_minor - fee, currency=currency,
                            ref={**ref, "payment_intent": payment_intent}, name=name, release_days=0)


async def record_refund(*, idem_base: str, payment_intent: str, refund_minor: int, kind: str = "refund", ref: Optional[dict] = None) -> list:
    """Reembolso/contracargo: entradas NEGATIVAS ligadas a las originales del mismo pago, proporcionales al importe devuelto.
    Si el neto del vendedor ya fue retirado, queda saldo negativo a compensar (o reversa de transferencia según configuración)."""
    cfg = await get_money_config()
    originals = await db.ledger.find({"ref.payment_intent": payment_intent, "net_minor": {"$gt": 0}, "source": {"$nin": ["refund", "chargeback"]}, "meta.split_from_withdrawal": {"$exists": False}}, {"_id": 0}).to_list(50)
    created = []
    for o in originals:
        ratio = min(1.0, refund_minor / o["gross_minor"]) if o["gross_minor"] else 1.0
        neg = -int(round(o["net_minor"] * ratio))
        if neg == 0:
            continue
        entry, new = await post_entry(idem_key=f"{idem_base}:{o['id']}", user_id=o["user_id"], source=kind, gross_minor=-int(round(o["gross_minor"] * ratio)), stripe_fee_minor=0,
                                      bruno_fee_minor=-int(round(o["bruno_fee_minor"] * ratio)), net_minor=neg, currency=o["currency"], ref={**(ref or {}), "payment_intent": payment_intent}, parent_id=o["id"],
                                      name=f"{SOURCE_LABEL[kind]} · {o.get('name') or ''}".strip(" ·"), release_days=0, meta={"ratio": round(ratio, 4), "original_status": o["status"]})
        if new:
            created.append(entry)
            if o["status"] == "withdrawn" and o["user_id"] != PLATFORM and cfg.get("refund_policy") == "reverse_transfer" and o.get("withdrawal_id"):
                await _reverse_withdrawal_transfer(o["withdrawal_id"], -neg, entry["id"])
    return created


async def _reverse_withdrawal_transfer(withdrawal_id: str, amount_minor: int, ledger_entry_id: str):
    wd = await db.withdrawals.find_one({"id": withdrawal_id}, {"_id": 0})
    if not wd or not wd.get("transfer_id"):
        return
    try:
        rev = stripe.Transfer.create_reversal(wd["transfer_id"], amount=min(amount_minor, wd["transfer_minor"]), metadata={"ledger_entry": ledger_entry_id}, idempotency_key=f"rev-{ledger_entry_id}")
        await db.ledger.update_one({"id": ledger_entry_id}, {"$set": {"meta.transfer_reversal_id": rev.id}})
    except stripe.error.StripeError as e:
        logger.error(f"transfer reversal failed for {withdrawal_id}: {e}")
        await db.ledger.update_one({"id": ledger_entry_id}, {"$set": {"meta.transfer_reversal_error": str(e)[:200]}})


# ───────────────────────── balances ─────────────────────────
async def release_due(user_id: Optional[str] = None):
    """pending → available cuando llega `available_at` (transición de estado, no edita importes)."""
    q = {"status": "pending", "available_at": {"$lte": now_iso()}}
    if user_id:
        q["user_id"] = user_id
    await db.ledger.update_many(q, {"$set": {"status": "available"}})


async def balance(user_id: str) -> dict:
    await release_due(user_id)
    pipe = [{"$match": {"user_id": user_id}}, {"$group": {"_id": "$status", "net": {"$sum": "$net_minor"}, "count": {"$sum": 1}}}]
    by = {r["_id"]: r for r in await db.ledger.aggregate(pipe).to_list(10)}
    pos = await db.ledger.aggregate([{"$match": {"user_id": user_id, "net_minor": {"$gt": 0}, "meta.split_from_withdrawal": {"$exists": False}}}, {"$group": {"_id": None, "s": {"$sum": "$net_minor"}}}]).to_list(1)
    neg = await db.ledger.aggregate([{"$match": {"user_id": user_id, "net_minor": {"$lt": 0}}}, {"$group": {"_id": None, "s": {"$sum": "$net_minor"}}}]).to_list(1)
    wd = await db.withdrawals.aggregate([{"$match": {"user_id": user_id, "status": "transferred"}}, {"$group": {"_id": None, "s": {"$sum": "$amount_minor"}}}]).to_list(1)
    return {"pending_minor": int(by.get("pending", {}).get("net", 0)), "available_minor": int(by.get("available", {}).get("net", 0)), "withdrawn_minor": int(wd[0]["s"]) if wd else 0,
            "earned_minor": int(pos[0]["s"]) if pos else 0, "reversed_minor": int(neg[0]["s"]) if neg else 0, "entries": sum(int(v.get("count", 0)) for v in by.values())}


async def platform_liabilities() -> dict:
    """Suma de saldos (disponible + en espera) de TODOS los usuarios: lo que la plataforma debe cubrir en su balance de Stripe."""
    await release_due()
    rows = await db.ledger.aggregate([{"$match": {"user_id": {"$ne": PLATFORM}, "status": {"$in": ["pending", "available"]}}}, {"$group": {"_id": "$status", "net": {"$sum": "$net_minor"}}}]).to_list(5)
    by = {r["_id"]: int(r["net"]) for r in rows}
    return {"pending_minor": by.get("pending", 0), "available_minor": by.get("available", 0), "total_minor": by.get("pending", 0) + by.get("available", 0)}


# ───────────────────────── retiros ─────────────────────────
async def withdraw(user_id: str, account_id: str, amount_minor: Optional[int], currency: str = "usd") -> dict:
    """Consume saldo disponible (FIFO), transfiere a la cuenta conectada el importe exacto (menos fee de retiro) y marca las entradas como retiradas."""
    cfg = await get_money_config()
    lock = await db.withdrawal_locks.find_one_and_update({"user_id": user_id, "locked": {"$ne": True}}, {"$set": {"locked": True, "at": now_iso()}}, upsert=False)
    if lock is None:
        existing = await db.withdrawal_locks.find_one({"user_id": user_id})
        if existing and existing.get("locked"):
            raise ValueError("Ya hay un retiro en curso")
        await db.withdrawal_locks.update_one({"user_id": user_id}, {"$set": {"user_id": user_id, "locked": True, "at": now_iso()}}, upsert=True)
    try:
        bal = await balance(user_id)
        available = bal["available_minor"]
        amount = int(amount_minor) if amount_minor else available
        fee = int(cfg["withdrawal_fee_minor"])
        if amount < int(cfg["min_withdrawal_minor"]):
            raise ValueError(f"El retiro mínimo es {int(cfg['min_withdrawal_minor']) / 100:.2f} {currency.upper()}")
        if amount > available:
            raise ValueError("Saldo disponible insuficiente")
        if amount <= fee:
            raise ValueError("El importe no cubre el fee de retiro")
        wd_id = str(uuid.uuid4())
        entries = await db.ledger.find({"user_id": user_id, "status": "available"}, {"_id": 0}).sort("created_at", 1).to_list(5000)
        taken, acc = [], 0
        for e in entries:
            if acc >= amount:
                break
            taken.append(e)
            acc += e["net_minor"]
        if acc < amount:
            raise ValueError("Saldo disponible insuficiente")
        ids = [e["id"] for e in taken]
        ts = now_iso()
        await db.ledger.update_many({"id": {"$in": ids}, "status": "available"}, {"$set": {"status": "withdrawn", "withdrawal_id": wd_id, "withdrawn_at": ts}})
        remainder = acc - amount
        transfer_minor = amount - fee
        wd = {"id": wd_id, "user_id": user_id, "account_id": account_id, "currency": currency, "amount_minor": amount, "fee_minor": fee, "transfer_minor": transfer_minor, "entry_ids": ids, "status": "processing",
              "transfer_id": None, "created_at": ts, "updated_at": ts}
        await db.withdrawals.insert_one(dict(wd))
        try:
            tr = stripe.Transfer.create(amount=transfer_minor, currency=currency, destination=account_id, transfer_group=f"wd-{wd_id}", metadata={"bruno_user_id": user_id, "withdrawal_id": wd_id}, idempotency_key=f"wd-{wd_id}")
        except stripe.error.StripeError as e:
            # revertir la transición: las entradas vuelven a disponible (no salió dinero)
            await db.ledger.update_many({"withdrawal_id": wd_id}, {"$set": {"status": "available", "withdrawal_id": None, "withdrawn_at": None}})
            await db.withdrawals.update_one({"id": wd_id}, {"$set": {"status": "failed", "error": str(e)[:300], "updated_at": now_iso()}})
            raise ValueError(f"Stripe rechazó la transferencia: {str(getattr(e, 'user_message', None) or e)[:200]}")
        await db.withdrawals.update_one({"id": wd_id}, {"$set": {"status": "transferred", "transfer_id": tr.id, "updated_at": now_iso()}})
        await db.ledger.update_many({"withdrawal_id": wd_id}, {"$set": {"transfer_id": tr.id}})
        if remainder > 0:  # la última entrada se consumió entera; el sobrante renace como entrada nueva disponible (historia intacta)
            last = taken[-1]
            ref = {k: v for k, v in (last.get("ref") or {}).items() if k != "payment_intent"} | {"split_of": last["id"]}
            await post_entry(idem_key=f"split:{last['id']}:{wd_id}", user_id=user_id, source=last["source"], gross_minor=0, stripe_fee_minor=0, bruno_fee_minor=0, net_minor=remainder, currency=currency,
                             ref=ref, parent_id=last["id"], name=f"Resto no retirado · {last.get('name') or ''}".strip(" ·"), release_days=0, meta={"split_from_withdrawal": wd_id})
        if fee:
            await post_entry(idem_key=f"wdfee:{wd_id}", user_id=PLATFORM, source="withdrawal_fee", gross_minor=fee, stripe_fee_minor=0, bruno_fee_minor=fee, net_minor=fee, currency=currency,
                             ref={"withdrawal_id": wd_id, "user_id": user_id, "transfer_id": tr.id}, name="Fee de retiro", release_days=0)
        return {**wd, "status": "transferred", "transfer_id": tr.id}
    finally:
        await db.withdrawal_locks.update_one({"user_id": user_id}, {"$set": {"locked": False}})


# ───────────────────────── views: liquidación diaria por video ─────────────────────────
async def settle_views(date_str: Optional[str] = None) -> dict:
    """Un lote por video y día (idem `views:{video}:{fecha}`). Cursor = último views_count liquidado: solo cuentan views NUEVOS.
    El resto de fracción de centavo se arrastra en el cursor (carry) para no perder ni duplicar."""
    cfg = await get_money_config()
    rate = int(cfg["views_rate_per_1000_minor"])
    date_str = date_str or now().strftime("%Y-%m-%d")
    settled, entries = 0, 0
    q = {"views_count": {"$gt": 0}, "$or": [{"media.type": "video"}, {"post_type": "video"}, {"video_url": {"$nin": [None, ""]}}]}
    async for post in db.posts.find(q, {"_id": 0, "id": 1, "user_id": 1, "views_count": 1, "content": 1}):
        cur = await db.views_settlement_cursors.find_one({"video_id": post["id"]}, {"_id": 0}) or {"video_id": post["id"], "last_counted_views": 0, "carry_micro": 0}
        new_views = int(post.get("views_count") or 0) - int(cur.get("last_counted_views") or 0)
        if new_views <= 0 or not post.get("user_id"):
            continue
        total_micro = int(cur.get("carry_micro") or 0) + new_views * rate  # micro = centavo/1000
        amount = total_micro // 1000
        carry = total_micro % 1000
        if amount > 0:
            _, created = await post_entry(idem_key=f"views:{post['id']}:{date_str}", user_id=post["user_id"], source="views", gross_minor=amount, stripe_fee_minor=0, bruno_fee_minor=0, net_minor=amount,
                                          ref={"video_id": post["id"], "date": date_str, "views": new_views, "from_views": int(cur.get("last_counted_views") or 0), "to_views": int(post["views_count"])},
                                          name=f"Views · {(post.get('content') or 'video')[:40]} · {date_str}", meta={"rate_per_1000_minor": rate})
            if not created:
                continue  # ya liquidado hoy para este video: no mover el cursor dos veces
            entries += 1
        await db.views_settlement_cursors.update_one({"video_id": post["id"]}, {"$set": {"video_id": post["id"], "last_counted_views": int(post["views_count"]), "carry_micro": carry, "last_settled_at": now_iso(), "last_date": date_str}}, upsert=True)
        settled += 1
    return {"date": date_str, "videos_processed": settled, "entries_created": entries, "rate_per_1000_minor": rate}


# ───────────────────────── conciliación diaria ─────────────────────────
async def reconcile(days: int = 2) -> dict:
    """Compara el ledger con Stripe (cobros, reembolsos, transferencias) y vigila que el balance de la plataforma cubra los saldos de usuarios. Solo reporta."""
    since = int((now() - timedelta(days=days)).timestamp())
    diffs = []
    checked = {"charges": 0, "refunds": 0, "transfers": 0}
    try:
        for bt in stripe.BalanceTransaction.list(created={"gte": since}, limit=100, expand=["data.source"]).auto_paging_iter():
            src = bt.get("source") or {}
            t = bt.get("type")
            if t == "charge" or t == "payment":
                checked["charges"] += 1
                pi = src.get("payment_intent") if isinstance(src, dict) else None
                if not pi:
                    continue
                n = await db.ledger.count_documents({"ref.payment_intent": pi, "net_minor": {"$gt": 0}})
                gross = await db.ledger.find_one({"ref.payment_intent": pi, "user_id": PLATFORM}, {"_id": 0, "gross_minor": 1, "stripe_fee_minor": 1})
                if n == 0:
                    diffs.append({"type": "charge_without_ledger", "payment_intent": pi, "amount_minor": bt.get("amount"), "stripe_id": src.get("id")})
                elif gross and int(gross["gross_minor"]) != int(bt.get("amount") or 0):
                    diffs.append({"type": "charge_amount_mismatch", "payment_intent": pi, "stripe_minor": bt.get("amount"), "ledger_minor": gross["gross_minor"]})
            elif t == "refund" or t == "payment_refund":
                checked["refunds"] += 1
                pi = src.get("payment_intent") if isinstance(src, dict) else None
                if pi and not await db.ledger.find_one({"ref.payment_intent": pi, "source": {"$in": ["refund", "chargeback"]}}, {"_id": 0, "id": 1}):
                    diffs.append({"type": "refund_without_ledger", "payment_intent": pi, "amount_minor": bt.get("amount"), "stripe_id": src.get("id")})
            elif t == "transfer":
                checked["transfers"] += 1
                tid = src.get("id") if isinstance(src, dict) else None
                wd = await db.withdrawals.find_one({"transfer_id": tid}, {"_id": 0, "transfer_minor": 1}) if tid else None
                if not wd:
                    diffs.append({"type": "transfer_without_withdrawal", "transfer_id": tid, "amount_minor": bt.get("amount")})
                elif int(wd["transfer_minor"]) != -int(bt.get("amount") or 0):
                    diffs.append({"type": "transfer_amount_mismatch", "transfer_id": tid, "stripe_minor": -int(bt.get("amount") or 0), "ledger_minor": wd["transfer_minor"]})
        bal = stripe.Balance.retrieve()
        platform_minor = sum(int(b["amount"]) for b in bal.get("available", []) if b["currency"] == "usd") + sum(int(b["amount"]) for b in bal.get("pending", []) if b["currency"] == "usd")
        stripe_error = None
    except stripe.error.StripeError as e:
        platform_minor, stripe_error = None, str(e)[:200]
    liab = await platform_liabilities()
    coverage_ok = platform_minor is None or platform_minor >= liab["total_minor"]
    if platform_minor is not None and not coverage_ok:
        diffs.append({"type": "platform_balance_below_liabilities", "platform_minor": platform_minor, "liabilities_minor": liab["total_minor"]})
    report = {"id": str(uuid.uuid4()), "run_at": now_iso(), "days": days, "checked": checked, "differences": diffs, "platform_balance_minor": platform_minor, "liabilities": liab, "coverage_ok": coverage_ok,
              "stripe_error": stripe_error, "mode": os.environ.get("STRIPE_MODE", "test")}
    await db.reconciliation_reports.insert_one(dict(report))
    return report
