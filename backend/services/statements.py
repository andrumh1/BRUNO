"""Resumen mensual de ingresos por creador (email es/en + documento `monthly_statements`, uno por usuario y periodo → idempotente).
Incluye ventas Marketplace, regalos, entradas a lives, views, reembolsos y retiros del mes, más el saldo al cierre. Se envía el día 1 (cron money-daily) o manualmente desde admin."""
import logging
import os
import uuid
from calendar import monthrange
from datetime import datetime, timedelta, timezone
from typing import Optional

from pymongo import ASCENDING
from pymongo.errors import DuplicateKeyError

from utils.database import db
from utils.email import send_email, statement_html
from services import ledger as L

logger = logging.getLogger(__name__)
SOURCES = ["marketplace", "gift", "live_ticket", "views"]
LABELS = {"es": {"marketplace": "Ventas Marketplace", "gift": "Regalos en vivo", "live_ticket": "Entradas a lives privados", "views": "Views de video", "refund": "Reembolsos y contracargos"},
          "en": {"marketplace": "Marketplace sales", "gift": "Live gifts", "live_ticket": "Private live tickets", "views": "Video views", "refund": "Refunds and chargebacks"}}
MONTHS = {"es": ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
          "en": ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]}


async def ensure_indexes():
    await db.monthly_statements.create_index([("user_id", ASCENDING), ("period", ASCENDING)], unique=True, name="stmt_user_period")


def previous_period(today: Optional[datetime] = None) -> str:
    d = (today or datetime.now(timezone.utc)).replace(day=1) - timedelta(days=1)
    return d.strftime("%Y-%m")


def period_bounds(period: str) -> tuple:
    y, m = int(period[:4]), int(period[5:7])
    start = datetime(y, m, 1, tzinfo=timezone.utc)
    end = datetime(y, m, monthrange(y, m)[1], 23, 59, 59, 999999, tzinfo=timezone.utc)
    return start.isoformat(), end.isoformat()


def period_label(period: str, lang: str) -> str:
    y, m = int(period[:4]), int(period[5:7])
    name = MONTHS["en" if lang == "en" else "es"][m - 1]
    return f"{name.capitalize()} {y}" if lang == "en" else f"{name} {y}"


async def build_statement(user_id: str, period: str) -> dict:
    """Agrega el libro contable del usuario en el periodo (por fuente) + retiros + saldo al cierre. Solo lectura."""
    start, end = period_bounds(period)
    by = {s: {"count": 0, "gross_minor": 0, "bruno_fee_minor": 0, "stripe_fee_minor": 0, "net_minor": 0} for s in SOURCES}
    refunds = {"count": 0, "net_minor": 0}
    async for r in db.ledger.aggregate([{"$match": {"user_id": user_id, "created_at": {"$gte": start, "$lte": end}, "meta.split_from_withdrawal": {"$exists": False}}},
                                        {"$group": {"_id": "$source", "count": {"$sum": 1}, "gross": {"$sum": "$gross_minor"}, "bruno": {"$sum": "$bruno_fee_minor"}, "stripe": {"$sum": "$stripe_fee_minor"}, "net": {"$sum": "$net_minor"}}}]):
        if r["_id"] in by:
            by[r["_id"]] = {"count": r["count"], "gross_minor": int(r["gross"]), "bruno_fee_minor": int(r["bruno"]), "stripe_fee_minor": int(r["stripe"]), "net_minor": int(r["net"])}
        elif r["_id"] in ("refund", "chargeback", "adjustment"):
            refunds["count"] += r["count"]; refunds["net_minor"] += int(r["net"])
    wds = await db.withdrawals.find({"user_id": user_id, "status": "transferred", "created_at": {"$gte": start, "$lte": end}}, {"_id": 0, "id": 1, "amount_minor": 1, "fee_minor": 1, "transfer_minor": 1, "transfer_id": 1, "created_at": 1, "receipt_number": 1}).sort("created_at", 1).to_list(200)
    bal = await L.balance(user_id)
    cfg = await L.get_money_config()
    return {"user_id": user_id, "period": period, "currency": cfg["currency"], "by_source": by, "refunds": refunds, "earned_net_minor": sum(v["net_minor"] for v in by.values()) + refunds["net_minor"],
            "withdrawals": wds, "withdrawals_total_minor": sum(w["amount_minor"] for w in wds), "withdrawals_fee_minor": sum(w["fee_minor"] for w in wds), "withdrawals_transferred_minor": sum(w["transfer_minor"] for w in wds),
            "closing": {"available_minor": bal["available_minor"], "pending_minor": bal["pending_minor"], "withdrawn_total_minor": bal["withdrawn_minor"], "earned_total_minor": bal["earned_minor"] + bal["reversed_minor"]},
            "has_activity": any(v["count"] for v in by.values()) or refunds["count"] > 0 or bool(wds)}


async def creators_for(period: str) -> list:
    """Creadores con actividad en el periodo o con saldo pendiente/disponible al cierre (los que tienen algo que leer)."""
    start, end = period_bounds(period)
    active = set(await db.ledger.distinct("user_id", {"user_id": {"$ne": L.PLATFORM}, "created_at": {"$gte": start, "$lte": end}}))
    with_balance = set(await db.ledger.distinct("user_id", {"user_id": {"$ne": L.PLATFORM}, "status": {"$in": ["pending", "available"]}}))
    return sorted(active | with_balance)


async def send_statement(user_id: str, period: str, force_resend: bool = False, by: Optional[str] = None) -> Optional[dict]:
    """Crea (idempotente por usuario+periodo) y envía el resumen. Reprocesar no duplica ni reenvía salvo `force_resend` (admin)."""
    existing = await db.monthly_statements.find_one({"user_id": user_id, "period": period}, {"_id": 0})
    if existing and existing.get("sent_at") and not force_resend:
        return existing
    user = await db.users.find_one({"id": user_id}, {"_id": 0, "email": 1, "name": 1}) or {}
    lang = await L._user_lang(user_id)
    if not existing:
        data = await build_statement(user_id, period)
        doc = {"id": str(uuid.uuid4()), **data, "lang": lang, "email_to": user.get("email"), "user_name": user.get("name"), "sent_at": None, "email_id": None, "send_error": None, "resend_count": 0, "created_at": L.now_iso(), "created_by": by}
        try:
            await db.monthly_statements.insert_one(dict(doc))
        except DuplicateKeyError:
            doc = await db.monthly_statements.find_one({"user_id": user_id, "period": period}, {"_id": 0})
    else:
        doc = {**existing, "email_to": user.get("email") or existing.get("email_to"), "user_name": user.get("name") or existing.get("user_name"), "lang": lang}
    if not doc.get("email_to"):
        await db.monthly_statements.update_one({"id": doc["id"]}, {"$set": {"send_error": "sin correo en la cuenta"}})
        return {**doc, "send_error": "sin correo en la cuenta"}
    app_url = (os.environ.get("FRONTEND_URL") or "").rstrip("/")
    html = statement_html(lang=lang, name=doc.get("user_name") or ("there" if lang == "en" else "hola"), period_label=period_label(period, lang), doc=doc, labels=LABELS["en" if lang == "en" else "es"], app_url=app_url if app_url.startswith("https://") else None)
    subject = (f"BRUNO · Your earnings statement · {period_label(period, 'en')}" if lang == "en" else f"BRUNO · Tu resumen de ingresos · {period_label(period, 'es')}")
    try:
        email_id = await send_email(to=doc["email_to"], subject=subject, html=html)
        upd = {"sent_at": L.now_iso(), "email_id": email_id, "send_error": None, "email_to": doc["email_to"], "lang": lang} if not (existing and existing.get("sent_at")) else {"last_resent_at": L.now_iso(), "send_error": None, "email_to": doc["email_to"], "lang": lang}
        if existing and existing.get("sent_at"):
            await db.monthly_statements.update_one({"id": doc["id"]}, {"$inc": {"resend_count": 1}, "$push": {"resends": {"at": L.now_iso(), "by": by, "email_id": email_id}}})
        await db.monthly_statements.update_one({"id": doc["id"]}, {"$set": upd})
    except Exception as e:  # noqa: BLE001
        detail = str(getattr(e, "detail", None) or e)[:200]
        await db.monthly_statements.update_one({"id": doc["id"]}, {"$set": {"send_error": detail, "send_error_at": L.now_iso()}})
        logger.warning(f"statement email failed {user_id} {period}: {detail}")
    return await db.monthly_statements.find_one({"id": doc["id"]}, {"_id": 0})


async def send_all(period: Optional[str] = None, by: Optional[str] = None) -> dict:
    period = period or previous_period()
    users = await creators_for(period)
    out = {"period": period, "creators": len(users), "sent": 0, "skipped_existing": 0, "no_activity": 0, "errors": 0}
    for uid in users:
        existing = await db.monthly_statements.find_one({"user_id": uid, "period": period}, {"_id": 0, "sent_at": 1})
        if existing and existing.get("sent_at"):
            out["skipped_existing"] += 1
            continue
        if not existing:
            data = await build_statement(uid, period)
            if not data["has_activity"] and data["closing"]["available_minor"] <= 0 and data["closing"]["pending_minor"] <= 0:
                out["no_activity"] += 1
                continue
        doc = await send_statement(uid, period, by=by)
        if doc and doc.get("sent_at") and not doc.get("send_error"):
            out["sent"] += 1
        else:
            out["errors"] += 1
    await db.statement_runs.insert_one({"id": str(uuid.uuid4()), **out, "run_at": L.now_iso(), "by": by})
    return out
