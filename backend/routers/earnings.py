"""Área de monetización (usuario) + panel admin del libro contable. Modelo: la plataforma cobra y reparte; el retiro ejecuta la transferencia."""
import hmac
import logging
import os
import time
from typing import Optional

import stripe
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from fastapi.responses import Response
from pydantic import BaseModel, Field

from utils.security import get_current_user
from utils.database import db
from models.user import User
from services.financial import is_admin, get_money_config, MONETIZATION_DEFAULTS, DEFAULT_FEES, CREDIT_PACKS
from services import ledger as L
from services import global_payouts as GP
from services import statements as ST
from services.receipts_pdf import build_receipt_pdf, build_statement_pdf
from routers.money import _account_status, connect_onboard, connect_dashboard, OnboardRequest, fmt_minor  # noqa: F401

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/earnings", tags=["earnings"])
from utils.stripe_env import resolve_stripe_key, stripe_mode
stripe.api_key = resolve_stripe_key()
USER_SOURCES = ["marketplace", "gift", "live_ticket", "views"]


def _m(v: int, cur: str = "usd") -> float:
    return fmt_minor(int(v or 0), cur)


async def _connect_ready(user_id: str) -> dict:
    st = await _account_status(user_id)
    st["ready"] = bool(st.get("connected") and (st.get("transfers_active") or st.get("payouts_enabled")))
    st["next_step"] = None if st["ready"] else ("Conecta tu cuenta de cobros (Stripe) para poder retirar" if not st.get("connected") else ("Añade tu cuenta bancaria en el formulario de Stripe para activar los retiros" if st.get("rail") == GP.RAIL else "Completa los datos pendientes en Stripe para activar los retiros"))
    return st


def _row(e: dict) -> dict:
    cur = e.get("currency", "usd")
    return {"id": e["id"], "date": e["created_at"], "source": e["source"], "source_label": L.SOURCE_LABEL.get(e["source"], e["source"]), "name": e.get("name"), "status": e["status"], "currency": cur, "receipt_id": e.get("receipt_id"), "receipt_number": e.get("receipt_number"),
            "gross": _m(e["gross_minor"], cur), "stripe_fee": _m(e["stripe_fee_minor"], cur), "bruno_fee": _m(e["bruno_fee_minor"], cur), "net": _m(e["net_minor"], cur), "fee_pct": e.get("fee_pct"),
            "available_at": e.get("available_at"), "withdrawn_at": e.get("withdrawn_at"), "withdrawal_id": e.get("withdrawal_id"), "parent_id": e.get("parent_id"), "ref": e.get("ref") or {}, "meta": e.get("meta") or {}}


# ───────────────────────── usuario ─────────────────────────
@router.get("/summary")
async def summary(current_user: User = Depends(get_current_user)):
    cfg = await get_money_config()
    bal = await L.balance(current_user.id)
    acct = await _connect_ready(current_user.id)
    cur = cfg["currency"]
    available = bal["available_minor"] if acct["ready"] else 0
    on_hold = bal["pending_minor"] + (0 if acct["ready"] else bal["available_minor"])
    by_source = {}
    async for r in db.ledger.aggregate([{"$match": {"user_id": current_user.id}}, {"$group": {"_id": "$source", "net": {"$sum": "$net_minor"}, "gross": {"$sum": "$gross_minor"}, "count": {"$sum": 1}}}]):
        by_source[r["_id"]] = {"net": _m(r["net"], cur), "gross": _m(r["gross"], cur), "count": r["count"]}
    withdrawals = await db.withdrawals.find({"user_id": current_user.id}, {"_id": 0}).sort("created_at", -1).to_list(20)
    prog = await L.month_progress(current_user.id)
    return {"currency": cur, "goal": {**prog, "earned": _m(prog["earned_minor"], cur), "goal": _m(prog["goal_minor"], cur), "remaining": _m(max(0, prog["goal_minor"] - prog["earned_minor"]), cur)}, "earned": _m(bal["earned_minor"], cur), "reversed": _m(bal["reversed_minor"], cur), "on_hold": _m(on_hold, cur), "available": _m(available, cur), "withdrawn": _m(bal["withdrawn_minor"], cur),
            "available_minor": available, "can_withdraw": acct["ready"] and available >= int(cfg["min_withdrawal_minor"]) and available > int(cfg["withdrawal_fee_minor"]),
            "min_withdrawal": _m(cfg["min_withdrawal_minor"], cur), "withdrawal_fee": _m(cfg["withdrawal_fee_minor"], cur), "release_days": int(cfg["release_days"]),
            "fees": {"marketplace_pct": cfg["marketplace_pct"], "gift_pct": cfg["gift_pct"], "live_ticket_pct": cfg["live_ticket_pct"], "stripe_fee_paid_by": cfg["stripe_fee_paid_by"], "views_rate_per_1000": _m(cfg["views_rate_per_1000_minor"], cur)},
            "account": acct, "by_source": by_source, "withdrawals": [{k: w.get(k) for k in ("id", "status", "created_at", "transfer_id", "error", "rail", "receipt_id", "receipt_number")} | {"amount": _m(w["amount_minor"], cur), "fee": _m(w["fee_minor"], cur), "transferred": _m(w["transfer_minor"], cur)} for w in withdrawals],
            "receipts": [_receipt_row(r) for r in await db.withdrawal_receipts.find({"user_id": current_user.id}, {"_id": 0}).sort("created_at", -1).to_list(50)],
            "global_payouts": {"enabled": bool((await GP.state()).get("enabled")), "countries": GP.COUNTRY_NAMES},
            "mode": stripe_mode()}


@router.get("/history")
async def history(source: Optional[str] = None, limit: int = 50, skip: int = 0, current_user: User = Depends(get_current_user)):
    q = {"user_id": current_user.id}
    if source and source != "all":
        q["source"] = {"$in": [source, "refund", "chargeback"]} if source in USER_SOURCES else source
    rows = await db.ledger.find(q, {"_id": 0}).sort("created_at", -1).skip(max(0, skip)).limit(min(200, max(1, limit))).to_list(200)
    if source in USER_SOURCES:  # los reembolsos solo si corresponden a esa fuente
        parents = {r["id"] for r in rows if r["source"] == source}
        rows = [r for r in rows if r["source"] == source or (r.get("parent_id") in parents)]
    return {"rows": [_row(e) for e in rows], "total": await db.ledger.count_documents(q)}


class WithdrawBody(BaseModel):
    amount: Optional[float] = Field(None, gt=0)


@router.post("/withdraw")
async def withdraw(body: WithdrawBody, current_user: User = Depends(get_current_user)):
    cfg = await get_money_config()
    acct = await _connect_ready(current_user.id)
    if not acct["ready"]:
        raise HTTPException(status_code=409, detail={"code": "connect_required", "message": acct["next_step"], "requirements_due": acct.get("requirements_due", [])})
    amount_minor = int(round(body.amount * 100)) if body.amount else None
    try:
        wd = await L.withdraw(current_user.id, acct["account_id"], amount_minor, cfg["currency"], rail=acct.get("rail") or "connect", payout_method_id=acct.get("payout_method_id"), to_currency=acct.get("currency"))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    rc = await L.ensure_withdrawal_receipt(wd)  # recibo (único por retiro) + correo en el idioma de la cuenta; solo tras transferencia exitosa
    cur = cfg["currency"]
    return {"id": wd["id"], "status": wd["status"], "transfer_id": wd["transfer_id"], "amount": _m(wd["amount_minor"], cur), "fee": _m(wd["fee_minor"], cur), "transferred": _m(wd["transfer_minor"], cur), "entries": len(wd["entry_ids"]),
            "receipt": _receipt_row(rc) if rc else None}


def _receipt_row(rc: dict) -> dict:
    cur = rc["currency"]
    return {"id": rc["id"], "number": rc["number"], "withdrawal_id": rc["withdrawal_id"], "user_id": rc["user_id"], "currency": cur, "amount": _m(rc["amount_minor"], cur), "fee": _m(rc["fee_minor"], cur), "transferred": _m(rc["transferred_minor"], cur),
            "cumulative_withdrawn": _m(rc["cumulative_withdrawn_minor"], cur), "transfer_id": rc["transfer_id"], "rail": rc.get("rail"), "transferred_at": rc.get("transferred_at"), "lang": rc.get("lang"), "email_to": rc.get("email_to"),
            "sent_at": rc.get("sent_at"), "send_error": rc.get("send_error"), "resend_count": rc.get("resend_count", 0), "last_resent_at": rc.get("last_resent_at"), "entries": rc.get("entries", []), "entry_ids": rc.get("entry_ids", []), "created_at": rc["created_at"]}


@router.get("/withdrawals")
async def withdrawals(current_user: User = Depends(get_current_user)):
    return await db.withdrawals.find({"user_id": current_user.id}, {"_id": 0}).sort("created_at", -1).to_list(100)


@router.get("/receipts")
async def my_receipts(current_user: User = Depends(get_current_user)):
    rows = await db.withdrawal_receipts.find({"user_id": current_user.id}, {"_id": 0}).sort("created_at", -1).to_list(200)
    return [_receipt_row(r) for r in rows]


@router.get("/receipts/{receipt_id}")
async def receipt_detail(receipt_id: str, current_user: User = Depends(get_current_user)):
    rc = await db.withdrawal_receipts.find_one({"id": receipt_id}, {"_id": 0})
    if not rc or (rc["user_id"] != current_user.id and not is_admin(current_user)):
        raise HTTPException(status_code=404, detail="Recibo no encontrado")
    return _receipt_row(rc)


@router.get("/receipts/{receipt_id}/pdf")
async def receipt_pdf(receipt_id: str, current_user: User = Depends(get_current_user)):
    """PDF descargable del recibo (dueño o admin), en el idioma de la cuenta del dueño."""
    rc = await db.withdrawal_receipts.find_one({"id": receipt_id}, {"_id": 0})
    if not rc or (rc["user_id"] != current_user.id and not is_admin(current_user)):
        raise HTTPException(status_code=404, detail="Recibo no encontrado")
    user = await db.users.find_one({"id": rc["user_id"]}, {"_id": 0, "name": 1}) or {}
    pdf = build_receipt_pdf(rc, user_name=user.get("name") or "", lang=await L._user_lang(rc["user_id"]))
    await db.withdrawal_receipts.update_one({"id": receipt_id}, {"$inc": {"pdf_downloads": 1}, "$set": {"last_pdf_at": L.now_iso()}})
    return Response(content=pdf, media_type="application/pdf", headers={"Content-Disposition": f'attachment; filename="BRUNO-{rc["number"]}.pdf"', "Cache-Control": "private, no-store"})


@router.get("/statements")
async def my_statements(current_user: User = Depends(get_current_user)):
    rows = await db.monthly_statements.find({"user_id": current_user.id}, {"_id": 0}).sort("period", -1).to_list(36)
    return [_statement_row(r) for r in rows]


@router.get("/statements/{statement_id}")
async def statement_detail(statement_id: str, current_user: User = Depends(get_current_user)):
    doc = await db.monthly_statements.find_one({"id": statement_id}, {"_id": 0})
    if not doc or (doc["user_id"] != current_user.id and not is_admin(current_user)):
        raise HTTPException(status_code=404, detail="Resumen no encontrado")
    return _statement_row(doc)


@router.get("/statements/{statement_id}/pdf")
async def statement_pdf(statement_id: str, current_user: User = Depends(get_current_user)):
    """PDF descargable del resumen mensual (dueño o admin), en el idioma actual de la cuenta del dueño."""
    doc = await db.monthly_statements.find_one({"id": statement_id}, {"_id": 0})
    if not doc or (doc["user_id"] != current_user.id and not is_admin(current_user)):
        raise HTTPException(status_code=404, detail="Resumen no encontrado")
    lang = await L._user_lang(doc["user_id"])
    user = await db.users.find_one({"id": doc["user_id"]}, {"_id": 0, "name": 1}) or {}
    pdf = build_statement_pdf(doc, ST.period_label(doc["period"], lang), user_name=user.get("name") or "", lang=lang)
    await db.monthly_statements.update_one({"id": statement_id}, {"$inc": {"pdf_downloads": 1}, "$set": {"last_pdf_at": L.now_iso()}})
    return Response(content=pdf, media_type="application/pdf", headers={"Content-Disposition": f'attachment; filename="BRUNO-resumen-{doc["period"]}.pdf"', "Cache-Control": "private, no-store"})


class GoalBody(BaseModel):
    goal: float = Field(..., ge=0, le=1000000)


@router.get("/goal")
async def get_goal(current_user: User = Depends(get_current_user)):
    cfg = await get_money_config()
    p = await L.month_progress(current_user.id)
    cur = cfg["currency"]
    return {**p, "currency": cur, "earned": _m(p["earned_minor"], cur), "goal": _m(p["goal_minor"], cur), "remaining": _m(max(0, p["goal_minor"] - p["earned_minor"]), cur)}


@router.put("/goal")
async def set_goal(body: GoalBody, current_user: User = Depends(get_current_user)):
    goal_minor = int(round(body.goal * 100))
    if goal_minor <= 0:
        await db.earnings_goals.delete_one({"user_id": current_user.id})
    else:
        await db.earnings_goals.update_one({"user_id": current_user.id}, {"$set": {"user_id": current_user.id, "goal_minor": goal_minor, "updated_at": L.now_iso()}, "$setOnInsert": {"created_at": L.now_iso()}}, upsert=True)
    return await get_goal(current_user)


def _statement_row(d: dict) -> dict:
    cur = d.get("currency", "usd")
    by = {k: {"count": v["count"], "gross": _m(v["gross_minor"], cur), "bruno_fee": _m(v["bruno_fee_minor"], cur), "stripe_fee": _m(v["stripe_fee_minor"], cur), "net": _m(v["net_minor"], cur)} for k, v in (d.get("by_source") or {}).items()}
    cl = d.get("closing") or {}
    return {"id": d["id"], "user_id": d["user_id"], "period": d["period"], "period_label": ST.period_label(d["period"], d.get("lang") or "es"), "currency": cur, "by_source": by, "refunds": {"count": (d.get("refunds") or {}).get("count", 0), "net": _m((d.get("refunds") or {}).get("net_minor", 0), cur)},
            "earned_net": _m(d.get("earned_net_minor", 0), cur), "withdrawals": [{"id": w["id"], "date": w["created_at"], "receipt_number": w.get("receipt_number"), "transfer_id": w.get("transfer_id"), "amount": _m(w["amount_minor"], cur), "fee": _m(w["fee_minor"], cur), "transferred": _m(w["transfer_minor"], cur)} for w in (d.get("withdrawals") or [])],
            "withdrawals_total": _m(d.get("withdrawals_total_minor", 0), cur), "closing": {"available": _m(cl.get("available_minor", 0), cur), "pending": _m(cl.get("pending_minor", 0), cur), "withdrawn_total": _m(cl.get("withdrawn_total_minor", 0), cur), "earned_total": _m(cl.get("earned_total_minor", 0), cur)},
            "lang": d.get("lang"), "email_to": d.get("email_to"), "sent_at": d.get("sent_at"), "send_error": d.get("send_error"), "resend_count": d.get("resend_count", 0), "last_resent_at": d.get("last_resent_at"), "has_activity": d.get("has_activity"), "created_at": d["created_at"]}


@router.post("/connect/onboard")
async def earnings_onboard(body: OnboardRequest, current_user: User = Depends(get_current_user)):
    return await connect_onboard(body, current_user)


@router.get("/connect/status")
async def earnings_connect_status(current_user: User = Depends(get_current_user)):
    return await _connect_ready(current_user.id)


@router.post("/connect/dashboard")
async def earnings_connect_dashboard(current_user: User = Depends(get_current_user)):
    return await connect_dashboard(current_user)


@router.get("/coins")
async def coins_info():
    cfg = await get_money_config()
    return {"coins_per_usd": int(cfg["coins_per_usd"]), "packs": [{"id": k, **v} for k, v in CREDIT_PACKS.items()], "gift_pct": cfg["gift_pct"]}


# ───────────────────────── admin ─────────────────────────
def _admin(u: User):
    if not is_admin(u):
        raise HTTPException(status_code=403, detail="Solo administradores")


class ConfigUpdate(BaseModel):
    marketplace_pct: Optional[float] = Field(None, ge=0, le=50)
    mall_products_pct: Optional[float] = Field(None, ge=0, le=50)
    mall_services_pct: Optional[float] = Field(None, ge=0, le=50)
    mall_rentals_pct: Optional[float] = Field(None, ge=0, le=50)
    mall_restaurant_pct: Optional[float] = Field(None, ge=0, le=50)
    gift_pct: Optional[float] = Field(None, ge=0, le=60)
    live_ticket_pct: Optional[float] = Field(None, ge=0, le=50)
    stripe_fee_pct: Optional[float] = Field(None, ge=0, le=10)
    stripe_fee_fixed_minor: Optional[int] = Field(None, ge=0, le=500)
    stripe_fee_paid_by: Optional[str] = Field(None, pattern="^(seller|bruno)$")
    release_days: Optional[int] = Field(None, ge=0, le=60)
    min_withdrawal_minor: Optional[int] = Field(None, ge=100, le=100000)
    withdrawal_fee_minor: Optional[int] = Field(None, ge=0, le=5000)
    coins_per_usd: Optional[int] = Field(None, ge=1, le=10000)
    views_rate_per_1000_minor: Optional[int] = Field(None, ge=0, le=100000)
    refund_policy: Optional[str] = Field(None, pattern="^(negative_balance|reverse_transfer)$")
    onboarding_reminder_days: Optional[int] = Field(None, ge=0, le=90)
    onboarding_reminder_max: Optional[int] = Field(None, ge=0, le=50)
    note: Optional[str] = None


@router.get("/admin/config")
async def admin_config(current_user: User = Depends(get_current_user)):
    _admin(current_user)
    doc = await db.money_settings.find_one({"key": "monetization"}, {"_id": 0}) or {}
    fees_doc = await db.money_settings.find_one({"key": "fees"}, {"_id": 0}) or {}
    return {"config": await get_money_config(), "defaults": {**DEFAULT_FEES, **MONETIZATION_DEFAULTS}, "history": (doc.get("history") or [])[-20:] + (fees_doc.get("history") or [])[-20:]}


@router.put("/admin/config")
async def admin_update_config(body: ConfigUpdate, current_user: User = Depends(get_current_user)):
    _admin(current_user)
    current = await get_money_config()
    changes = {k: v for k, v in body.model_dump().items() if v is not None and k != "note"}
    if not changes:
        return {"config": current}
    fee_changes = {k: v for k, v in changes.items() if k in DEFAULT_FEES}
    mon_changes = {k: v for k, v in changes.items() if k in MONETIZATION_DEFAULTS}
    entry = {"at": L.now_iso(), "by": current_user.id, "from": {k: current.get(k) for k in changes}, "to": changes, "note": body.note}
    if fee_changes:
        await db.money_settings.update_one({"key": "fees"}, {"$set": {"key": "fees", **fee_changes, "updated_at": L.now_iso(), "updated_by": current_user.id}, "$push": {"history": entry}}, upsert=True)
    if mon_changes:
        await db.money_settings.update_one({"key": "monetization"}, {"$set": {"key": "monetization", **mon_changes, "updated_at": L.now_iso(), "updated_by": current_user.id}, "$push": {"history": entry}}, upsert=True)
    return {"config": await get_money_config()}


@router.get("/admin/overview")
async def admin_overview(current_user: User = Depends(get_current_user)):
    _admin(current_user)
    cfg = await get_money_config()
    cur = cfg["currency"]
    plat = await L.balance(L.PLATFORM)
    liab = await L.platform_liabilities()
    by_source = {}
    async for r in db.ledger.aggregate([{"$group": {"_id": {"s": "$source", "p": {"$eq": ["$user_id", L.PLATFORM]}}, "net": {"$sum": "$net_minor"}, "gross": {"$sum": "$gross_minor"}, "stripe": {"$sum": "$stripe_fee_minor"}, "count": {"$sum": 1}}}]):
        key = ("platform:" if r["_id"]["p"] else "users:") + r["_id"]["s"]
        by_source[key] = {"net": _m(r["net"], cur), "gross": _m(r["gross"], cur), "stripe_fee": _m(r["stripe"], cur), "count": r["count"]}
    platform_balance, err = None, None
    try:
        bal = stripe.Balance.retrieve()
        platform_balance = {"available": {b["currency"]: _m(b["amount"], b["currency"]) for b in bal.get("available", [])}, "pending": {b["currency"]: _m(b["amount"], b["currency"]) for b in bal.get("pending", [])}}
    except stripe.error.StripeError as e:
        err = str(e)[:200]
    recent = await db.ledger.find({}, {"_id": 0}).sort("created_at", -1).to_list(100)
    wds = await db.withdrawals.find({}, {"_id": 0}).sort("created_at", -1).to_list(50)
    last_rec = await db.reconciliation_reports.find_one({}, {"_id": 0}, sort=[("run_at", -1)])
    accounts = await db.connected_accounts.count_documents({})
    ready = await db.connected_accounts.count_documents({"$or": [{"transfers_active": True}, {"payouts_enabled": True}]})
    return {"currency": cur, "platform": {"net_total": _m(plat["earned_minor"] + plat["reversed_minor"], cur), "available": _m(plat["available_minor"], cur), "withdrawn": _m(plat["withdrawn_minor"], cur)},
            "liabilities": {"pending": _m(liab["pending_minor"], cur), "available": _m(liab["available_minor"], cur), "total": _m(liab["total_minor"], cur)},
            "stripe_balance": platform_balance, "stripe_error": err, "by_source": by_source, "recent": [_row(e) | {"user_id": e["user_id"]} for e in recent],
            "withdrawals": [{k: w.get(k) for k in ("id", "user_id", "status", "created_at", "transfer_id", "error", "receipt_id", "receipt_number")} | {"amount": _m(w["amount_minor"], cur), "fee": _m(w["fee_minor"], cur), "transferred": _m(w["transfer_minor"], cur)} for w in wds],
            "receipts": {r["id"]: _receipt_row(r) for r in await db.withdrawal_receipts.find({}, {"_id": 0}).sort("created_at", -1).to_list(50)},
            "connected_accounts": {"total": accounts, "ready": ready}, "last_reconciliation": last_rec, "config": cfg, "mode": stripe_mode()}


@router.get("/admin/receipts")
async def admin_receipts(user_id: Optional[str] = None, limit: int = 100, current_user: User = Depends(get_current_user)):
    _admin(current_user)
    q = {"user_id": user_id} if user_id else {}
    return [_receipt_row(r) for r in await db.withdrawal_receipts.find(q, {"_id": 0}).sort("created_at", -1).to_list(min(500, limit))]


@router.post("/admin/receipts/{receipt_id}/resend")
async def admin_resend_receipt(receipt_id: str, current_user: User = Depends(get_current_user)):
    _admin(current_user)
    try:
        rc = await L.resend_withdrawal_receipt(receipt_id, by=current_user.id)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except HTTPException:
        raise
    except Exception as e:  # noqa: BLE001
        raise HTTPException(status_code=502, detail={"code": "email_error", "message": str(e)[:200]})
    return _receipt_row(rc)


@router.post("/admin/withdrawals/{withdrawal_id}/receipt")
async def admin_ensure_receipt(withdrawal_id: str, current_user: User = Depends(get_current_user)):
    """Genera (si falta) y envía el recibo de un retiro ya transferido. Idempotente: nunca crea un segundo recibo."""
    _admin(current_user)
    wd = await db.withdrawals.find_one({"id": withdrawal_id}, {"_id": 0})
    if not wd:
        raise HTTPException(status_code=404, detail="Retiro no encontrado")
    rc = await L.ensure_withdrawal_receipt(wd)
    if not rc:
        raise HTTPException(status_code=409, detail="Sin recibo: la transferencia no se completó")
    return _receipt_row(rc)


@router.get("/admin/statements")
async def admin_statements(period: Optional[str] = None, user_id: Optional[str] = None, current_user: User = Depends(get_current_user)):
    _admin(current_user)
    q = {}
    if period:
        q["period"] = period
    if user_id:
        q["user_id"] = user_id
    rows = await db.monthly_statements.find(q, {"_id": 0}).sort([("period", -1), ("created_at", -1)]).to_list(300)
    runs = await db.statement_runs.find({}, {"_id": 0}).sort("run_at", -1).to_list(12)
    return {"statements": [_statement_row(r) for r in rows], "runs": runs, "previous_period": ST.previous_period()}


@router.post("/admin/statements/send")
async def admin_statements_send(period: Optional[str] = None, user_id: Optional[str] = None, resend: bool = False, current_user: User = Depends(get_current_user)):
    """Envía los resúmenes del periodo (idempotente: los ya enviados se omiten). Con user_id (+resend) reenvía a un creador concreto."""
    _admin(current_user)
    period = period or ST.previous_period()
    if len(period) != 7 or period[4] != "-" or not period[:4].isdigit() or not period[5:].isdigit() or not 1 <= int(period[5:]) <= 12:
        raise HTTPException(status_code=400, detail="period debe ser YYYY-MM")
    if user_id:
        doc = await ST.send_statement(user_id, period, force_resend=resend, by=current_user.id)
        return _statement_row(doc) if doc else {"sent": False}
    return await ST.send_all(period, by=current_user.id)


@router.get("/admin/statements/preview")
async def admin_statement_preview(user_id: str, period: Optional[str] = None, current_user: User = Depends(get_current_user)):
    _admin(current_user)
    data = await ST.build_statement(user_id, period or ST.previous_period())
    return _statement_row({**data, "id": "preview", "lang": await L._user_lang(user_id), "created_at": L.now_iso()})


@router.get("/admin/onboarding-reminders")
async def admin_onboarding_reminders(current_user: User = Depends(get_current_user)):
    _admin(current_user)
    rows = await db.onboarding_reminders.find({}, {"_id": 0, "history": 0}).sort("last_sent_at", -1).to_list(200)
    pending = []
    for uid in await db.ledger.distinct("user_id", {"user_id": {"$ne": L.PLATFORM}, "status": {"$in": ["pending", "available"]}}):
        acct = await db.connected_accounts.find_one({"user_id": uid}, {"_id": 0, "transfers_active": 1, "payouts_enabled": 1})
        if acct and (acct.get("transfers_active") or acct.get("payouts_enabled")):
            continue
        bal = await L.balance(uid)
        if bal["pending_minor"] + bal["available_minor"] > 0:
            u = await db.users.find_one({"id": uid}, {"_id": 0, "email": 1, "name": 1}) or {}
            pending.append({"user_id": uid, "name": u.get("name"), "email": u.get("email"), "owed": _m(bal["pending_minor"] + bal["available_minor"]), "has_account": bool(acct)})
    return {"pending_users": pending, "reminders": rows, "config": {k: (await get_money_config())[k] for k in ("onboarding_reminder_days", "onboarding_reminder_max")}}


@router.post("/admin/onboarding-reminders/run")
async def admin_onboarding_reminders_run(user_id: Optional[str] = None, force: bool = False, current_user: User = Depends(get_current_user)):
    _admin(current_user)
    return await L.remind_onboarding(user_id=user_id, force=force)


@router.get("/admin/global-payouts")
async def admin_global_payouts(current_user: User = Depends(get_current_user)):
    _admin(current_user)
    st = await GP.state()
    recipients = await db.connected_accounts.count_documents({"rail": GP.RAIL})
    return {**st, "countries": GP.COUNTRY_NAMES, "recipients": recipients, "preview_version": GP.PREVIEW_VERSION,
            "steps": ["Activar Treasury y Global Payouts en el panel de Stripe de OVC (Treasury → Payouts).", "Crear y fondear la cuenta financiera (saldo de almacenamiento) desde donde salen los pagos.", "Pulsar «Comprobar ahora» aquí: BRUNO detecta la activación y la cuenta financiera automáticamente.", "A partir de ahí, los creadores de México/LatAm pueden conectar su banco desde «Mis ingresos» y retirar."]}


@router.post("/admin/global-payouts/probe")
async def admin_global_payouts_probe(current_user: User = Depends(get_current_user)):
    _admin(current_user)
    st = await GP.probe(by=current_user.id)
    return {**st, "countries": GP.COUNTRY_NAMES, "recipients": await db.connected_accounts.count_documents({"rail": GP.RAIL})}


class GPConfig(BaseModel):
    financial_account_id: Optional[str] = Field(None, pattern="^fa_[A-Za-z0-9]+$")


@router.put("/admin/global-payouts")
async def admin_global_payouts_config(body: GPConfig, current_user: User = Depends(get_current_user)):
    _admin(current_user)
    if body.financial_account_id:
        await db.money_settings.update_one({"key": "global_payouts"}, {"$set": {"key": "global_payouts", "financial_account_id": body.financial_account_id, "updated_at": L.now_iso(), "updated_by": current_user.id}}, upsert=True)
    return await GP.state()


@router.post("/admin/reconcile")
async def admin_reconcile(days: int = 2, current_user: User = Depends(get_current_user)):
    _admin(current_user)
    return await L.reconcile(days)


@router.get("/admin/reconciliations")
async def admin_reconciliations(current_user: User = Depends(get_current_user)):
    _admin(current_user)
    return await db.reconciliation_reports.find({}, {"_id": 0}).sort("run_at", -1).to_list(30)


@router.post("/admin/settle-views")
async def admin_settle_views(date: Optional[str] = None, current_user: User = Depends(get_current_user)):
    _admin(current_user)
    return await L.settle_views(date)


@router.get("/admin/ledger")
async def admin_ledger(user_id: Optional[str] = None, source: Optional[str] = None, limit: int = 100, current_user: User = Depends(get_current_user)):
    _admin(current_user)
    q = {}
    if user_id:
        q["user_id"] = user_id
    if source:
        q["source"] = source
    rows = await db.ledger.find(q, {"_id": 0}).sort("created_at", -1).to_list(min(500, limit))
    return [_row(e) | {"user_id": e["user_id"], "idem_key": e["idem_key"]} for e in rows]


@router.post("/admin/test-recipient")
async def admin_test_recipient(user_id: Optional[str] = None, current_user: User = Depends(get_current_user)):
    """SOLO TEST MODE: crea para un usuario una cuenta conectada v2 ya verificada con datos de prueba de Stripe (para probar retiros/transferencias sin onboarding manual)."""
    _admin(current_user)
    if stripe_mode() != "test" or not (stripe.api_key or "").startswith("sk_test_"):
        raise HTTPException(status_code=403, detail="Solo disponible en modo de prueba")
    uid = user_id or current_user.id
    u = await db.users.find_one({"id": uid}, {"_id": 0, "email": 1, "name": 1})
    if not u:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    client = stripe.StripeClient(stripe.api_key)
    try:
        acct = client.v2.core.accounts.create({
            "display_name": (u.get("name") or "Test Recipient")[:60], "contact_email": u.get("email") or f"test-{uid[:8]}@example.com",
            "identity": {"country": "us", "entity_type": "individual",
                         "individual": {"given_name": "Test", "surname": "Recipient", "email": u.get("email") or f"test-{uid[:8]}@example.com", "phone": "+14065550123",
                                        "date_of_birth": {"day": 1, "month": 1, "year": 1901}, "id_numbers": [{"type": "us_ssn", "value": "000000000"}],
                                        "address": {"line1": "address_full_match", "city": "Bozeman", "state": "MT", "postal_code": "59715", "country": "us"}},
                         "attestations": {"terms_of_service": {"account": {"date": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "ip": "127.0.0.1", "user_agent": "bruno-test"}}}},
            "dashboard": "none", "defaults": {"responsibilities": {"fees_collector": "application", "losses_collector": "application"}, "profile": {"business_url": "https://brunocard.com", "product_description": "Creador BRUNO (test)"}},
            "configuration": {"recipient": {"capabilities": {"stripe_balance": {"stripe_transfers": {"requested": True}}}}}, "metadata": {"bruno_user_id": uid, "test_recipient": "1"},
        })
        stripe.Account.create_external_account(acct.id, external_account="btok_us_verified")
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e)[:300])
    await db.connected_accounts.update_one({"user_id": uid}, {"$set": {"user_id": uid, "account_id": acct.id, "country": "US", "currency": "usd", "status": "active", "api": "v2", "test_recipient": True, "transfers_active": True, "payouts_enabled": True, "created_at": L.now_iso()}}, upsert=True)
    return await _connect_ready(uid)


# ───────────────────────── cron diario: views + conciliación ─────────────────────────
async def _daily_money_job():
    try:
        r = await L.settle_views()
        logger.info(f"views settlement: {r}")
    except Exception as e:
        logger.error(f"views settlement failed: {e}")
    try:  # pending → available por fecha y aviso de saldo listo
        await L.release_due()
        for uid in await db.ledger.distinct("user_id", {"user_id": {"$ne": L.PLATFORM}, "status": "available"}):
            await L.check_withdraw_ready(uid)
    except Exception as e:
        logger.error(f"withdraw-ready sweep failed: {e}")
    try:  # recordatorio a quien tiene ingresos sin cuenta de cobros lista
        r = await L.remind_onboarding()
        logger.info(f"onboarding reminders: {r}")
    except Exception as e:
        logger.error(f"onboarding reminders failed: {e}")
    if L.now().day == 1:  # día 1: resumen mensual del mes anterior a cada creador (idempotente)
        try:
            r = await ST.send_all()
            logger.info(f"monthly statements: {r}")
        except Exception as e:
            logger.error(f"monthly statements failed: {e}")
    try:
        r = await L.reconcile(2)
        logger.info(f"reconciliation: {len(r['differences'])} differences, coverage_ok={r['coverage_ok']}")
    except Exception as e:
        logger.error(f"reconciliation failed: {e}")


cron_router = APIRouter(tags=["earnings"])


@cron_router.post("/api/cron/money-daily")
async def cron_money_daily(request: Request, background: BackgroundTasks):
    # Cron endpoints must ack 2xx immediately; enqueue/background the actual work.
    secret = os.environ.get("WEBHOOK_CRON_SECRET")
    auth = request.headers.get("authorization", "")
    token = auth[7:] if auth.lower().startswith("bearer ") else ""
    if not secret or not token or not hmac.compare_digest(token, secret):
        raise HTTPException(status_code=401, detail="Unauthorized")
    run_id = request.headers.get("x-webhook-id") or ""
    if run_id and await db.cron_runs.find_one({"run_id": run_id}, {"_id": 0}):
        return {"accepted": True, "duplicate": True}
    if run_id:
        await db.cron_runs.insert_one({"run_id": run_id, "job": "money-daily", "at": L.now_iso()})
    background.add_task(_daily_money_job)
    return {"accepted": True, "run_id": run_id}
