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
from utils.stripe_env import stripe_mode
from utils.email import send_email, withdrawal_html
from services.financial import get_money_config
from services import global_payouts as GP

logger = logging.getLogger(__name__)
PLATFORM = "platform"
SOURCES = ("marketplace", "gift", "live_ticket", "views", "subscription", "platform_sale", "coins_sale", "withdrawal_fee", "refund", "chargeback", "adjustment")
SOURCE_LABEL = {"marketplace": "Venta Marketplace", "gift": "Regalo en vivo", "live_ticket": "Entrada a live privado", "views": "Views de video", "subscription": "Suscripción BRUNO",
                "platform_sale": "Venta propia BRUNO", "coins_sale": "Venta de Octo Oro", "withdrawal_fee": "Fee de retiro", "refund": "Reembolso", "chargeback": "Contracargo", "adjustment": "Ajuste",
                "octo_spend": "Gasto con Octo Oro", "octo_subsidy": "Descuento Octo Plata (Marketplace)"}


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
    await db.withdrawal_receipts.create_index([("withdrawal_id", ASCENDING)], unique=True, name="wdr_withdrawal")
    await db.withdrawal_receipts.create_index([("user_id", ASCENDING), ("created_at", DESCENDING)], name="wdr_user")
    await db.views_settlement_cursors.create_index([("video_id", ASCENDING)], unique=True, name="views_cursor_video")
    await db.balance_alerts.create_index([("user_id", ASCENDING)], unique=True, name="balance_alert_user")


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


def split(gross_minor: int, pct: float, stripe_fee_minor: int, cfg: dict, bruno_fee_minor: Optional[int] = None) -> dict:
    """Bruto → fee BRUNO (pct, o importe exacto ya calculado en la cotización) → tarifa Stripe (la absorbe el vendedor por defecto) → neto del vendedor."""
    bruno_fee = int(bruno_fee_minor) if bruno_fee_minor is not None else int(round(gross_minor * float(pct) / 100))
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


async def credit_sale(*, idem_base: str, seller_id: Optional[str], source: str, gross_minor: int, fee_pct: float, payment_intent: Optional[str], currency: str, name: str, ref: dict, stripe_fee_minor: Optional[int] = None,
                      bruno_fee_minor: Optional[int] = None) -> dict:
    """Venta con reparto: entrada del vendedor + entrada de la plataforma (fee). Idempotente por `idem_base`."""
    cfg = await get_money_config()
    fee = stripe_fee_minor if stripe_fee_minor is not None else await stripe_fee_for_payment_intent(payment_intent, gross_minor, cfg)
    s = split(gross_minor, fee_pct, fee, cfg, bruno_fee_minor=bruno_fee_minor)
    out = {"split": s}
    if seller_id:
        out["seller"], out["seller_created"] = await post_entry(idem_key=f"{idem_base}:seller", user_id=seller_id, source=source, gross_minor=gross_minor, stripe_fee_minor=s["seller_stripe_fee_minor"],
                                                                 bruno_fee_minor=s["bruno_fee_minor"], net_minor=s["seller_net_minor"], currency=currency, ref={**ref, "payment_intent": payment_intent}, name=name, fee_pct=fee_pct,
                                                                 meta={"stripe_fee_paid_by": s["stripe_fee_paid_by"], "stripe_fee_total_minor": fee})
    out["platform"], out["platform_created"] = await post_entry(idem_key=f"{idem_base}:platform", user_id=PLATFORM, source=source, gross_minor=gross_minor, stripe_fee_minor=fee - s["seller_stripe_fee_minor"],
                                                                 bruno_fee_minor=s["bruno_fee_minor"], net_minor=s["platform_net_minor"], currency=currency, ref={**ref, "payment_intent": payment_intent, "seller_id": seller_id}, name=name,
                                                                 fee_pct=fee_pct, release_days=0, meta={"stripe_fee_paid_by": s["stripe_fee_paid_by"], "stripe_fee_total_minor": fee})
    if seller_id and out.get("seller_created"):
        await check_withdraw_ready(seller_id)
    return out


async def credit_platform_sale(*, idem_key: str, source: str, gross_minor: int, payment_intent: Optional[str], currency: str, name: str, ref: dict, stripe_fee_minor: Optional[int] = None) -> tuple:
    """Venta propia de BRUNO (PIUP, promociones, monedas, suscripciones): 100 % plataforma menos la tarifa de Stripe."""
    cfg = await get_money_config()
    fee = stripe_fee_minor if stripe_fee_minor is not None else await stripe_fee_for_payment_intent(payment_intent, gross_minor, cfg)
    return await post_entry(idem_key=idem_key, user_id=PLATFORM, source=source, gross_minor=gross_minor, stripe_fee_minor=fee, bruno_fee_minor=0, net_minor=gross_minor - fee, currency=currency,
                            ref={**ref, "payment_intent": payment_intent}, name=name, release_days=0)


async def record_refund(*, idem_base: str, payment_intent: str, refund_minor: int, kind: str = "refund", ref: Optional[dict] = None, ledger_entry_id: Optional[str] = None) -> list:
    """Reembolso/contracargo: entradas NEGATIVAS ligadas a las originales del mismo pago, proporcionales al importe devuelto.
    `ledger_entry_id` acota a un solo pedido hijo (carrito multi-vendedor: no toca a los demás vendedores).
    Si el neto del vendedor ya fue retirado, queda saldo negativo a compensar (o reversa de transferencia según configuración)."""
    cfg = await get_money_config()
    q = {"ref.payment_intent": payment_intent, "net_minor": {"$gt": 0}, "source": {"$nin": ["refund", "chargeback"]}, "meta.split_from_withdrawal": {"$exists": False}}
    if ledger_entry_id:
        q["ref.ledger_entry_id"] = ledger_entry_id
    originals = await db.ledger.find(q, {"_id": 0}).to_list(50)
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
    if not wd or not str(wd.get("transfer_id") or "").startswith("tr_"):
        return  # solo transferencias Connect son reversibles; en Global Payouts queda saldo negativo a compensar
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


# ───────────────────────── aviso "saldo listo para retirar" ─────────────────────────
async def check_withdraw_ready(user_id: str) -> Optional[dict]:
    """Aviso in-app + push UNA vez cuando el saldo disponible alcanza el mínimo de retiro; se rearma cuando vuelve a bajar del mínimo."""
    if not user_id or user_id == PLATFORM:
        return None
    cfg = await get_money_config()
    bal = await balance(user_id)
    minimum = int(cfg["min_withdrawal_minor"])
    alert = await db.balance_alerts.find_one({"user_id": user_id}, {"_id": 0})
    if bal["available_minor"] < minimum:
        if alert and alert.get("active"):
            await db.balance_alerts.update_one({"user_id": user_id}, {"$set": {"active": False, "rearmed_at": now_iso()}})
        return None
    if alert and alert.get("active"):
        return None
    await db.balance_alerts.update_one({"user_id": user_id}, {"$set": {"user_id": user_id, "active": True, "alerted_at": now_iso(), "available_minor": bal["available_minor"], "min_minor": minimum}, "$inc": {"count": 1}}, upsert=True)
    try:
        from utils.notification_realtime import emit_notification_ws  # noqa: PLC0415
        from routers.push_notifications import NotificationPayload, send_push_notification  # noqa: PLC0415
        acct = await db.connected_accounts.find_one({"user_id": user_id}, {"_id": 0, "transfers_active": 1, "payouts_enabled": 1})
        ready = bool(acct and (acct.get("transfers_active") or acct.get("payouts_enabled")))
        lang = await _user_lang(user_id)
        amount = f"{bal['available_minor'] / 100:,.2f} {cfg['currency'].upper()}"
        if lang == "en":
            title, text = "Balance ready to withdraw", (f"Your available balance reached {amount}. You can withdraw now." if ready else f"Your available balance reached {amount}. Connect your payout account to withdraw.")
        else:
            title, text = "Saldo listo para retirar", (f"Tu saldo disponible llegó a {amount}. Ya puedes retirar." if ready else f"Tu saldo disponible llegó a {amount}. Conecta tu cuenta de cobros para retirar.")
        doc = {"id": str(uuid.uuid4()), "user_id": user_id, "actor_id": PLATFORM, "type": "earnings_ready", "target_id": user_id, "target_type": "earnings", "message": text, "title": title, "url": "/earnings", "is_read": False, "created_at": now_iso()}
        await db.notifications.insert_one(dict(doc))
        try:
            await emit_notification_ws(doc)
        except Exception as e:  # noqa: BLE001
            logger.warning(f"withdraw-ready ws emit failed for {user_id}: {e}")
        try:  # push según preferencias del usuario (VAPID); si falla, el aviso in-app ya quedó registrado
            await send_push_notification(user_id, NotificationPayload(title=title, body=text, url="/earnings", tag="earnings_ready", data={"type": "earnings_ready", "available_minor": bal["available_minor"]}))
            await db.balance_alerts.update_one({"user_id": user_id}, {"$set": {"push_sent_at": now_iso()}})
        except Exception as e:  # noqa: BLE001
            logger.warning(f"withdraw-ready push failed for {user_id}: {e}")
            await db.balance_alerts.update_one({"user_id": user_id}, {"$set": {"push_error": str(e)[:160]}})
        return doc
    except Exception as e:  # noqa: BLE001
        logger.warning(f"withdraw-ready alert failed for {user_id}: {e}")
        return None


# ───────────────────────── recordatorio: ingresos sin cuenta de cobros ─────────────────────────
async def remind_onboarding(user_id: Optional[str] = None, force: bool = False) -> dict:
    """Recuerda (in-app + push + correo, es/en) a creadores con saldo pendiente/disponible y SIN cuenta de cobros lista que completen su alta en Stripe.
    Cadencia `onboarding_reminder_days`, máximo `onboarding_reminder_max`; se detiene en cuanto la cuenta está lista. Idempotente por día."""
    cfg = await get_money_config()
    every, maximum = int(cfg.get("onboarding_reminder_days", 7)), int(cfg.get("onboarding_reminder_max", 6))
    out = {"checked": 0, "sent": 0, "skipped": 0, "stopped": 0}
    if every <= 0 and not force:
        return out
    q = {"user_id": {"$ne": PLATFORM}, "status": {"$in": ["pending", "available"]}}
    if user_id:
        q["user_id"] = user_id
    for uid in await db.ledger.distinct("user_id", q):
        out["checked"] += 1
        bal = await balance(uid)
        owed = bal["pending_minor"] + bal["available_minor"]
        if owed <= 0:
            continue
        acct = await db.connected_accounts.find_one({"user_id": uid}, {"_id": 0, "transfers_active": 1, "payouts_enabled": 1, "account_id": 1})
        rem = await db.onboarding_reminders.find_one({"user_id": uid}, {"_id": 0}) or {}
        if acct and (acct.get("transfers_active") or acct.get("payouts_enabled")):
            if rem and not rem.get("completed_at"):
                await db.onboarding_reminders.update_one({"user_id": uid}, {"$set": {"completed_at": now_iso()}})
                out["stopped"] += 1
            continue
        last = rem.get("last_sent_at")
        if not force and ((rem.get("count", 0) >= maximum) or (last and (now() - datetime.fromisoformat(last)).total_seconds() < every * 86400)):
            out["skipped"] += 1
            continue
        lang = await _user_lang(uid)
        amount = f"{owed / 100:,.2f} {cfg['currency'].upper()}"
        if lang == "en":
            title = "Finish your payout account"
            text = f"You have {amount} in earnings waiting. Complete your Stripe payout account in BRUNO to be able to withdraw." if not acct else f"You have {amount} waiting. Stripe still needs some details to activate your withdrawals."
        else:
            title = "Completa tu cuenta de cobros"
            text = f"Tienes {amount} en ingresos esperando. Conecta tu cuenta de cobros (Stripe) en BRUNO para poder retirar." if not acct else f"Tienes {amount} esperando. Stripe aún necesita algunos datos para activar tus retiros."
        try:
            from utils.notification_realtime import emit_notification_ws  # noqa: PLC0415
            from routers.push_notifications import NotificationPayload, send_push_notification  # noqa: PLC0415
            doc = {"id": str(uuid.uuid4()), "user_id": uid, "actor_id": PLATFORM, "type": "connect_reminder", "target_id": uid, "target_type": "earnings", "message": text, "title": title, "url": "/earnings", "is_read": False, "created_at": now_iso()}
            await db.notifications.insert_one(dict(doc))
            try:
                await emit_notification_ws(doc)
            except Exception:  # noqa: BLE001
                pass
            try:
                await send_push_notification(uid, NotificationPayload(title=title, body=text, url="/earnings", tag="connect_reminder", data={"type": "connect_reminder"}))
            except Exception as e:  # noqa: BLE001
                logger.warning(f"connect reminder push failed {uid}: {e}")
            email_id, email_err = None, None
            user = await db.users.find_one({"id": uid}, {"_id": 0, "email": 1, "name": 1}) or {}
            if user.get("email"):
                try:
                    from utils.email import simple_html  # noqa: PLC0415
                    cta = "Open my earnings" if lang == "en" else "Ir a mis ingresos"
                    email_id = await send_email(to=user["email"], subject=f"BRUNO · {title}", html=simple_html(title=title, body=text, cta=cta, url=f"{(os.environ.get('FRONTEND_URL') or '').rstrip('/')}/earnings", name=user.get("name") or ""))
                except Exception as e:  # noqa: BLE001
                    email_err = str(getattr(e, "detail", None) or e)[:160]
            await db.onboarding_reminders.update_one({"user_id": uid}, {"$set": {"user_id": uid, "last_sent_at": now_iso(), "owed_minor": owed, "lang": lang, "last_email_id": email_id, "last_email_error": email_err, "has_account": bool(acct)}, "$inc": {"count": 1}, "$push": {"history": {"at": now_iso(), "owed_minor": owed, "email_id": email_id}}}, upsert=True)
            out["sent"] += 1
        except Exception as e:  # noqa: BLE001
            logger.warning(f"connect reminder failed {uid}: {e}")
    return out


# ───────────────────────── meta mensual de ingresos ─────────────────────────
async def month_progress(user_id: str) -> dict:
    """Neto ganado en el mes en curso (sin restos de retiro) + meta del usuario (si la fijó)."""
    start = now().replace(day=1, hour=0, minute=0, second=0, microsecond=0).isoformat()
    agg = await db.ledger.aggregate([{"$match": {"user_id": user_id, "created_at": {"$gte": start}, "meta.split_from_withdrawal": {"$exists": False}}}, {"$group": {"_id": None, "net": {"$sum": "$net_minor"}, "count": {"$sum": 1}}}]).to_list(1)
    earned = int(agg[0]["net"]) if agg else 0
    goal = await db.earnings_goals.find_one({"user_id": user_id}, {"_id": 0})
    goal_minor = int(goal["goal_minor"]) if goal else 0
    pct = min(100, round(earned * 100 / goal_minor)) if goal_minor > 0 else None
    reached = bool(goal_minor and earned >= goal_minor)
    if reached and goal and not (goal.get("reached_period") == start[:7]):
        await db.earnings_goals.update_one({"user_id": user_id}, {"$set": {"reached_period": start[:7], "reached_at": now_iso()}})
    return {"period": start[:7], "earned_minor": earned, "operations": int(agg[0]["count"]) if agg else 0, "goal_minor": goal_minor, "pct": pct, "reached": reached, "updated_at": (goal or {}).get("updated_at")}


# ───────────────────────── retiros ─────────────────────────
async def withdraw(user_id: str, account_id: str, amount_minor: Optional[int], currency: str = "usd", rail: str = "connect", payout_method_id: Optional[str] = None, to_currency: Optional[str] = None) -> dict:
    """Consume saldo disponible (FIFO), envía a la cuenta del creador el importe exacto (menos fee de retiro) y marca las entradas como retiradas.
    rail=connect → Stripe Transfer a la cuenta conectada; rail=global_payouts → OutboundPayment desde la cuenta financiera de la plataforma."""
    cfg = await get_money_config()
    gp_state = await GP.state() if rail == GP.RAIL else None
    if rail == GP.RAIL and not (gp_state.get("enabled") and gp_state.get("financial_account_id") and payout_method_id):
        raise ValueError("Global Payouts aún no está operativo para tu país (falta activación o cuenta financiera de la plataforma)")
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
              "transfer_id": None, "rail": rail, "created_at": ts, "updated_at": ts}
        await db.withdrawals.insert_one(dict(wd))
        try:
            if rail == GP.RAIL:
                obp = GP.send(financial_account_id=gp_state["financial_account_id"], recipient_id=account_id, payout_method_id=payout_method_id, amount_minor=transfer_minor, from_currency=currency, to_currency=(to_currency or currency),
                              idem=f"wd-{wd_id}", description=f"BRUNO retiro {wd_id[:8]}", metadata={"bruno_user_id": user_id, "withdrawal_id": wd_id})
                transfer_id = obp["id"]
            else:
                tr = stripe.Transfer.create(amount=transfer_minor, currency=currency, destination=account_id, transfer_group=f"wd-{wd_id}", metadata={"bruno_user_id": user_id, "withdrawal_id": wd_id}, idempotency_key=f"wd-{wd_id}")
                transfer_id = tr.id
        except Exception as e:  # noqa: BLE001 — Stripe (v1/v2) rechazó: revertir la transición, las entradas vuelven a disponible (no salió dinero)
            await db.ledger.update_many({"withdrawal_id": wd_id}, {"$set": {"status": "available", "withdrawal_id": None, "withdrawn_at": None}})
            await db.withdrawals.update_one({"id": wd_id}, {"$set": {"status": "failed", "error": str(e)[:300], "updated_at": now_iso()}})
            raise ValueError(f"Stripe rechazó el envío: {str(getattr(e, 'user_message', None) or e)[:200]}")
        await db.withdrawals.update_one({"id": wd_id}, {"$set": {"status": "transferred", "transfer_id": transfer_id, "updated_at": now_iso()}})
        await db.ledger.update_many({"withdrawal_id": wd_id}, {"$set": {"transfer_id": transfer_id}})
        if remainder > 0:  # la última entrada se consumió entera; el sobrante renace como entrada nueva disponible (historia intacta)
            last = taken[-1]
            ref = {k: v for k, v in (last.get("ref") or {}).items() if k != "payment_intent"} | {"split_of": last["id"]}
            await post_entry(idem_key=f"split:{last['id']}:{wd_id}", user_id=user_id, source=last["source"], gross_minor=0, stripe_fee_minor=0, bruno_fee_minor=0, net_minor=remainder, currency=currency,
                             ref=ref, parent_id=last["id"], name=f"Resto no retirado · {last.get('name') or ''}".strip(" ·"), release_days=0, meta={"split_from_withdrawal": wd_id})
        if fee:
            await post_entry(idem_key=f"wdfee:{wd_id}", user_id=PLATFORM, source="withdrawal_fee", gross_minor=fee, stripe_fee_minor=0, bruno_fee_minor=fee, net_minor=fee, currency=currency,
                             ref={"withdrawal_id": wd_id, "user_id": user_id, "transfer_id": transfer_id}, name="Fee de retiro", release_days=0)
        await check_withdraw_ready(user_id)  # rearma el aviso si el saldo bajó del mínimo
        return {**wd, "status": "transferred", "transfer_id": transfer_id}
    finally:
        await db.withdrawal_locks.update_one({"user_id": user_id}, {"$set": {"locked": False}})


async def _user_lang(user_id: str) -> str:
    pref = await db.user_preferences.find_one({"user_id": user_id}, {"_id": 0, "language": 1})
    return "en" if (pref or {}).get("language") == "en" else "es"


def _money(minor: int, cur: str) -> str:
    return f"{int(minor) / 100:,.2f} {cur.upper()}"


async def ensure_withdrawal_receipt(wd: dict, send: bool = True) -> Optional[dict]:
    """Recibo de retiro: UNO por retiro (índice único por withdrawal_id → reprocesar el mismo evento no duplica).
    Solo existe si la transferencia tuvo éxito. Guarda importe, fee, transferido, id de transferencia Stripe, fecha, acumulado retirado
    y las filas del ledger consumidas (que quedan enlazadas con receipt_id). El correo sale en el idioma de la cuenta (es/en)."""
    if wd.get("status") != "transferred" or not wd.get("transfer_id"):
        return None
    existing = await db.withdrawal_receipts.find_one({"withdrawal_id": wd["id"]}, {"_id": 0})
    if existing:
        if send and not existing.get("sent_at") and not existing.get("send_error"):
            return await _send_receipt_email(existing)
        return existing
    user = await db.users.find_one({"id": wd["user_id"]}, {"_id": 0, "email": 1, "name": 1}) or {}
    cum = await db.withdrawals.aggregate([{"$match": {"user_id": wd["user_id"], "status": "transferred", "created_at": {"$lte": wd["created_at"]}}}, {"$group": {"_id": None, "s": {"$sum": "$amount_minor"}, "t": {"$sum": "$transfer_minor"}}}]).to_list(1)
    entries = await db.ledger.find({"withdrawal_id": wd["id"]}, {"_id": 0, "id": 1, "name": 1, "source": 1, "net_minor": 1}).sort("created_at", 1).to_list(500)
    ts = now_iso()
    rc = {"id": str(uuid.uuid4()), "number": f"RCPT-{wd['id'][:8].upper()}", "withdrawal_id": wd["id"], "user_id": wd["user_id"], "currency": wd.get("currency", "usd"), "amount_minor": int(wd["amount_minor"]), "fee_minor": int(wd["fee_minor"]),
          "transferred_minor": int(wd["transfer_minor"]), "transfer_id": wd["transfer_id"], "rail": wd.get("rail") or "connect", "transferred_at": wd.get("updated_at") or wd["created_at"], "account_id": wd.get("account_id"),
          "cumulative_withdrawn_minor": int(cum[0]["s"]) if cum else int(wd["amount_minor"]), "cumulative_transferred_minor": int(cum[0]["t"]) if cum else int(wd["transfer_minor"]),
          "entry_ids": [e["id"] for e in entries], "entries": [{"id": e["id"], "name": e.get("name"), "source": e["source"], "net_minor": e["net_minor"]} for e in entries],
          "lang": await _user_lang(wd["user_id"]), "email_to": user.get("email"), "user_name": user.get("name"), "email_id": None, "sent_at": None, "send_error": None, "resend_count": 0, "resends": [], "created_at": ts}
    try:
        await db.ledger.update_many({"withdrawal_id": wd["id"]}, {"$set": {"receipt_id": rc["id"], "receipt_number": rc["number"]}})
        await db.withdrawal_receipts.insert_one(dict(rc))
    except DuplicateKeyError:  # carrera: otro proceso lo creó primero
        return await db.withdrawal_receipts.find_one({"withdrawal_id": wd["id"]}, {"_id": 0})
    await db.withdrawals.update_one({"id": wd["id"]}, {"$set": {"receipt_id": rc["id"], "receipt_number": rc["number"]}})
    return await _send_receipt_email(rc) if send else rc


async def _send_receipt_email(rc: dict, resend_by: Optional[str] = None) -> dict:
    if not rc.get("email_to"):
        await db.withdrawal_receipts.update_one({"id": rc["id"]}, {"$set": {"send_error": "sin correo en la cuenta", "send_error_at": now_iso()}})
        return {**rc, "send_error": "sin correo en la cuenta"}
    cur = rc["currency"]
    try:
        date_label = datetime.fromisoformat(rc["transferred_at"]).strftime("%d/%m/%Y %H:%M UTC")
    except (ValueError, TypeError):
        date_label = str(rc.get("transferred_at", ""))[:16]
    app_url = (os.environ.get("FRONTEND_URL") or "").rstrip("/")
    html = withdrawal_html(lang=rc.get("lang") or "es", name=rc.get("user_name") or ("hola" if rc.get("lang") != "en" else "there"), date_label=date_label, receipt_no=rc["number"], amount=_money(rc["amount_minor"], cur), fee=_money(rc["fee_minor"], cur),
                           transferred=_money(rc["transferred_minor"], cur), transfer_id=rc["transfer_id"], rail=rc.get("rail") or "connect", cumulative=_money(rc["cumulative_withdrawn_minor"], cur),
                           items=[(f"{SOURCE_LABEL.get(e['source'], e['source'])} · {e.get('name') or ''}".strip(" ·"), _money(e["net_minor"], cur)) for e in rc.get("entries", [])[:25]], more=max(0, len(rc.get("entries", [])) - 25),
                           app_url=app_url if app_url.startswith("https://") else None)
    subject = (f"BRUNO withdrawal receipt · {_money(rc['transferred_minor'], cur)}" if rc.get("lang") == "en" else f"Recibo de retiro BRUNO · {_money(rc['transferred_minor'], cur)}")
    try:
        email_id = await send_email(to=rc["email_to"], subject=subject, html=html)
        upd = {"email_id": email_id, "sent_at": now_iso(), "send_error": None}
        if resend_by:
            upd = {"last_resent_at": now_iso()}
            await db.withdrawal_receipts.update_one({"id": rc["id"]}, {"$inc": {"resend_count": 1}, "$push": {"resends": {"at": now_iso(), "by": resend_by, "email_id": email_id}}})
        await db.withdrawal_receipts.update_one({"id": rc["id"]}, {"$set": upd})
    except Exception as e:  # noqa: BLE001 — el retiro ya está hecho; el error de correo se registra y se puede reenviar desde admin
        detail = str(getattr(e, "detail", None) or e)[:200]
        await db.withdrawal_receipts.update_one({"id": rc["id"]}, {"$set": {"send_error": detail, "send_error_at": now_iso()}})
        logger.warning(f"withdrawal receipt email failed for {rc['number']}: {detail}")
        if resend_by:
            raise
    return await db.withdrawal_receipts.find_one({"id": rc["id"]}, {"_id": 0})


async def resend_withdrawal_receipt(receipt_id: str, by: str) -> dict:
    rc = await db.withdrawal_receipts.find_one({"id": receipt_id}, {"_id": 0})
    if not rc:
        raise ValueError("Recibo no encontrado")
    user = await db.users.find_one({"id": rc["user_id"]}, {"_id": 0, "email": 1, "name": 1}) or {}
    rc = {**rc, "email_to": user.get("email") or rc.get("email_to"), "user_name": user.get("name") or rc.get("user_name"), "lang": await _user_lang(rc["user_id"])}
    await db.withdrawal_receipts.update_one({"id": receipt_id}, {"$set": {"email_to": rc["email_to"], "lang": rc["lang"]}})
    return await _send_receipt_email(rc, resend_by=by)


# ───────────────────────── views: liquidación diaria por video ─────────────────────────
async def settle_views(date_str: Optional[str] = None) -> dict:
    """Un lote por video y día (idem `views:{video}:{fecha}`). Cursor = último views_count liquidado: solo cuentan views NUEVOS.
    El resto de fracción de centavo se arrastra en el cursor (carry) para no perder ni duplicar."""
    cfg = await get_money_config()
    rate = int(cfg["views_rate_per_1000_minor"])
    date_str = date_str or now().strftime("%Y-%m-%d")
    settled, entries = 0, 0
    credited_users = set()
    from services.octo import get_config as _octo_cfg  # noqa: PLC0415
    pay_money = bool((await _octo_cfg()).get("views_to_money_enabled"))
    if not pay_money:
        # OCTO Fase 1: las views nuevas acreditan Octo Bronce (en el momento de la view). El cursor avanza igual para que, si algún día
        # se reactivara el pago en dinero, solo cuenten views posteriores (lo ya liquidado/retirado nunca se regenera).
        async for post in db.posts.find({"views_count": {"$gt": 0}}, {"_id": 0, "id": 1, "views_count": 1}):
            await db.views_settlement_cursors.update_one({"video_id": post["id"]}, {"$set": {"video_id": post["id"], "last_counted_views": int(post["views_count"]), "last_settled_at": now_iso(), "last_date": date_str, "mode": "octo_c"}, "$setOnInsert": {"carry_micro": 0}}, upsert=True)
            settled += 1
        return {"date": date_str, "videos_processed": settled, "entries_created": 0, "rate_per_1000_minor": rate, "mode": "octo_c", "note": "views → Octo Bronce; pago en dinero desactivado (views_to_money_enabled=false)"}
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
            credited_users.add(post["user_id"])
        await db.views_settlement_cursors.update_one({"video_id": post["id"]}, {"$set": {"video_id": post["id"], "last_counted_views": int(post["views_count"]), "carry_micro": carry, "last_settled_at": now_iso(), "last_date": date_str}}, upsert=True)
        settled += 1
    for uid in credited_users:
        await check_withdraw_ready(uid)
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
                wd = await db.withdrawals.find_one({"transfer_id": tid}, {"_id": 0, "transfer_minor": 1}) if tid else None  # retiros Global Payouts (obp_…) salen de la cuenta financiera, no del balance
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
              "stripe_error": stripe_error, "mode": stripe_mode()}
    await db.reconciliation_reports.insert_one(dict(report))
    return report
