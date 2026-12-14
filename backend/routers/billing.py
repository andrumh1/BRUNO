"""Suscripciones BRUNO (planes premium) con Stripe Billing: cobro directo a la plataforma, sin reparto. Cada factura pagada entra al ledger como ingreso propio."""
from utils.locale import stripe_locale  # noqa: E402
import logging
from datetime import datetime, timezone
from typing import Optional

import stripe
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from utils.security import get_current_user
from utils.database import db
from models.user import User
from services import ledger as L
from routers.stripe_payments import PREMIUM_PACKAGES

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/billing", tags=["billing"])
from utils.stripe_env import resolve_stripe_key, stripe_mode
from utils.locale import current_lang
stripe.api_key = resolve_stripe_key()

# Los precios mostrados hoy en la pantalla Premium → precios recurrentes en Stripe (lookup_key estable, nunca ids fijos)
PLANS = {k: {"name": v["name"], "amount_minor": int(round(v["amount"] * 100)), "currency": v["currency"], "interval": "year" if v["duration_days"] >= 365 else "month", "features": v["features"], "lookup_key": f"bruno_{k}"} for k, v in PREMIUM_PACKAGES.items()}


def now_iso():
    return datetime.now(timezone.utc).isoformat()


def _price_for(plan_id: str) -> str:
    """Product/Price idempotentes por lookup_key (se crean la primera vez en la cuenta Stripe vigente)."""
    p = PLANS[plan_id]
    prices = stripe.Price.list(lookup_keys=[p["lookup_key"]], active=True, limit=1).data
    if prices and (prices[0].unit_amount != p["amount_minor"] or prices[0].currency != p["currency"]):
        stripe.Price.modify(prices[0].id, active=False)
        prices = []
    if prices:
        return prices[0].id
    product = None
    for pr in stripe.Product.list(active=True, limit=100).auto_paging_iter():
        if (pr.get("metadata") or {}).get("bruno_plan") == plan_id:
            product = pr
            break
    if not product:
        product = stripe.Product.create(name=p["name"], metadata={"bruno_plan": plan_id, "managed_by": "bruno"})
    price = stripe.Price.create(product=product.id, unit_amount=p["amount_minor"], currency=p["currency"], recurring={"interval": p["interval"]}, lookup_key=p["lookup_key"], transfer_lookup_key=True)
    return price.id


async def _customer_for(user: User) -> str:
    doc = await db.users.find_one({"id": user.id}, {"_id": 0, "stripe_customer_id": 1, "email": 1, "name": 1})
    if doc and doc.get("stripe_customer_id"):
        return doc["stripe_customer_id"]
    c = stripe.Customer.create(email=doc.get("email") if doc else None, name=(doc or {}).get("name"), metadata={"bruno_user_id": user.id})
    await db.users.update_one({"id": user.id}, {"$set": {"stripe_customer_id": c.id}})
    return c.id


@router.get("/plans")
async def plans():
    from utils.locale import current_lang, tr
    lang = current_lang()
    return {"plans": [{"id": k, **{kk: vv for kk, vv in v.items() if kk != "lookup_key"}, "name": tr(v["name"], lang), "features": [tr(f, lang) for f in (v.get("features") or [])], "amount": v["amount_minor"] / 100} for k, v in PLANS.items()], "mode": stripe_mode()}


class SubscribeBody(BaseModel):
    plan: str
    origin_url: str


@router.post("/subscribe")
async def subscribe(body: SubscribeBody, current_user: User = Depends(get_current_user)):
    if body.plan not in PLANS:
        raise HTTPException(status_code=404, detail="Plan no válido")
    active = await db.subscriptions.find_one({"user_id": current_user.id, "status": {"$in": ["active", "trialing", "past_due"]}}, {"_id": 0, "id": 1, "plan": 1})
    if active:
        raise HTTPException(status_code=409, detail={"code": "already_subscribed", "message": "Ya tienes una suscripción activa. Gestiónala desde el portal.", "plan": active.get("plan")})
    try:
        price_id = _price_for(body.plan)
        customer = await _customer_for(current_user)
        origin = body.origin_url.rstrip("/")
        session = stripe.checkout.Session.create(locale=stripe_locale(), mode="subscription", customer=customer, line_items=[{"price": price_id, "quantity": 1}],
                                                 success_url=f"{origin}/premium?session_id={{CHECKOUT_SESSION_ID}}", cancel_url=f"{origin}/premium?cancelled=1",
                                                 metadata={"bruno_user_id": current_user.id, "plan": body.plan, "kind": "subscription"},
                                                 subscription_data={"metadata": {"bruno_user_id": current_user.id, "plan": body.plan}})
    except stripe.error.StripeError as e:
        raise HTTPException(status_code=502, detail={"code": "stripe_error", "message": str(e)[:300]})
    await db.subscriptions.insert_one({"id": session.id, "session_id": session.id, "user_id": current_user.id, "plan": body.plan, "customer_id": customer, "subscription_id": None, "status": "initiated",
                                       "amount_minor": PLANS[body.plan]["amount_minor"], "currency": PLANS[body.plan]["currency"], "interval": PLANS[body.plan]["interval"], "created_at": now_iso(), "updated_at": now_iso()})
    return {"checkout_url": session.url, "session_id": session.id}


async def _activate_from_session(session: dict) -> Optional[dict]:
    sub_id = session.get("subscription")
    meta = session.get("metadata") or {}
    doc = await db.subscriptions.find_one({"session_id": session["id"]}, {"_id": 0})
    if not doc:
        return None
    upd = {"subscription_id": sub_id, "status": "active", "updated_at": now_iso()}
    try:
        if sub_id:
            sub = stripe.Subscription.retrieve(sub_id)
            item = (sub.get("items") or {}).get("data", [{}])[0]
            upd["current_period_end"] = datetime.fromtimestamp(int(item.get("current_period_end") or sub.get("current_period_end") or 0), tz=timezone.utc).isoformat() if (item.get("current_period_end") or sub.get("current_period_end")) else None
            upd["status"] = sub.get("status") or "active"
            upd["cancel_at_period_end"] = bool(sub.get("cancel_at_period_end"))
    except stripe.error.StripeError as e:
        logger.warning(f"subscription retrieve failed: {e}")
    await db.subscriptions.update_one({"session_id": session["id"]}, {"$set": upd})
    plan = doc.get("plan") or meta.get("plan")
    await db.users.update_one({"id": doc["user_id"]}, {"$set": {"subscription_tier": plan, "subscription_expires": upd.get("current_period_end"), "stripe_subscription_id": sub_id, "updated_at": now_iso()}})
    return {**doc, **upd}


async def handle_billing_event(event: dict) -> bool:
    """Eventos de Billing (los llama el webhook central). Devuelve True si lo trató."""
    obj, t = event["data"]["object"], event["type"]
    if t == "checkout.session.completed" and obj.get("mode") == "subscription":
        await _activate_from_session(obj)
        return True
    if t == "invoice.paid" or t == "invoice.payment_succeeded":
        sub_id = obj.get("subscription") or ((obj.get("parent") or {}).get("subscription_details") or {}).get("subscription")
        amount = int(obj.get("amount_paid") or 0)
        if amount <= 0:
            return True
        doc = await db.subscriptions.find_one({"subscription_id": sub_id}, {"_id": 0}) if sub_id else None
        user_id = (doc or {}).get("user_id") or ((obj.get("metadata") or {}).get("bruno_user_id"))
        plan = (doc or {}).get("plan") or ((obj.get("metadata") or {}).get("plan")) or "premium"
        pi = obj.get("payment_intent")
        if not pi:  # API actual: los pagos de la factura vienen en `payments`
            for p in ((obj.get("payments") or {}).get("data") or []):
                pi = ((p.get("payment") or {}).get("payment_intent")) or pi
        fee, charge_id = None, obj.get("charge")
        try:
            if not charge_id and pi:
                charge_id = stripe.PaymentIntent.retrieve(pi).get("latest_charge")
            if charge_id:
                ch = stripe.Charge.retrieve(charge_id, expand=["balance_transaction"])
                fee = int((ch.get("balance_transaction") or {}).get("fee") or 0)
                pi = pi or ch.get("payment_intent")
        except stripe.error.StripeError:
            fee = None
        await L.credit_platform_sale(idem_key=f"invoice:{obj['id']}", source="subscription", gross_minor=amount, payment_intent=pi, currency=obj.get("currency") or "usd", name=f"Suscripción · {PLANS.get(plan, {}).get('name', plan)}",
                                     ref={"invoice_id": obj["id"], "subscription_id": sub_id, "user_id": user_id, "plan": plan, "customer_id": obj.get("customer")}, stripe_fee_minor=fee)
        if sub_id:
            period_end = None
            try:
                lines = (obj.get("lines") or {}).get("data") or []
                pe = (lines[0].get("period") or {}).get("end") if lines else None
                period_end = datetime.fromtimestamp(int(pe), tz=timezone.utc).isoformat() if pe else None
            except Exception:
                period_end = None
            await db.subscriptions.update_one({"subscription_id": sub_id}, {"$set": {"status": "active", "last_invoice_id": obj["id"], "last_paid_at": now_iso(), **({"current_period_end": period_end} if period_end else {}), "updated_at": now_iso()}})
            if user_id:
                await db.users.update_one({"id": user_id}, {"$set": {"subscription_tier": plan, **({"subscription_expires": period_end} if period_end else {})}})
        return True
    if t in ("customer.subscription.updated", "customer.subscription.deleted"):
        status = "canceled" if t.endswith("deleted") else obj.get("status")
        await db.subscriptions.update_one({"subscription_id": obj["id"]}, {"$set": {"status": status, "cancel_at_period_end": bool(obj.get("cancel_at_period_end")), "updated_at": now_iso()}})
        if t.endswith("deleted"):
            doc = await db.subscriptions.find_one({"subscription_id": obj["id"]}, {"_id": 0, "user_id": 1})
            if doc:
                await db.users.update_one({"id": doc["user_id"]}, {"$set": {"subscription_tier": "free", "subscription_expires": None}})
        return True
    if t == "invoice.payment_failed":
        sub_id = obj.get("subscription")
        if sub_id:
            await db.subscriptions.update_one({"subscription_id": sub_id}, {"$set": {"status": "past_due", "updated_at": now_iso()}})
        return True
    return False


@router.get("/status/{session_id}")
async def status(session_id: str, current_user: User = Depends(get_current_user)):
    doc = await db.subscriptions.find_one({"session_id": session_id, "user_id": current_user.id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Suscripción no encontrada")
    if doc["status"] == "initiated":
        try:  # fallback si el webhook llega tarde
            s = stripe.checkout.Session.retrieve(session_id)
            if s.get("status") == "complete" and s.get("subscription"):
                doc = await _activate_from_session(s) or doc
        except stripe.error.StripeError:
            pass
    return {"session_id": session_id, "status": doc["status"], "plan": doc["plan"], "current_period_end": doc.get("current_period_end")}


@router.get("/me")
async def my_subscription(current_user: User = Depends(get_current_user)):
    doc = await db.subscriptions.find_one({"user_id": current_user.id, "status": {"$in": ["active", "trialing", "past_due"]}}, {"_id": 0}, sort=[("created_at", -1)])
    invoices = await db.ledger.find({"user_id": L.PLATFORM, "source": "subscription", "ref.user_id": current_user.id}, {"_id": 0}).sort("created_at", -1).to_list(24)
    return {"subscription": doc, "plan": PLANS.get((doc or {}).get("plan"), None) and {"id": doc["plan"], **PLANS[doc["plan"]], "amount": PLANS[doc["plan"]]["amount_minor"] / 100},
            "invoices": [{"id": i["id"], "date": i["created_at"], "amount": i["gross_minor"] / 100, "currency": i["currency"], "invoice_id": (i.get("ref") or {}).get("invoice_id")} for i in invoices]}


class PortalBody(BaseModel):
    origin_url: str


@router.post("/portal")
async def portal(body: PortalBody, current_user: User = Depends(get_current_user)):
    doc = await db.users.find_one({"id": current_user.id}, {"_id": 0, "stripe_customer_id": 1})
    if not doc or not doc.get("stripe_customer_id"):
        raise HTTPException(status_code=404, detail="Sin cliente de facturación")
    try:
        s = stripe.billing_portal.Session.create(customer=doc["stripe_customer_id"], return_url=f"{body.origin_url.rstrip('/')}/premium")
    except stripe.error.StripeError as e:
        raise HTTPException(status_code=502, detail={"code": "stripe_error", "message": str(e)[:300]})
    return {"url": s.url}


@router.post("/cancel")
async def cancel(current_user: User = Depends(get_current_user)):
    doc = await db.subscriptions.find_one({"user_id": current_user.id, "status": {"$in": ["active", "trialing", "past_due"]}}, {"_id": 0})
    if not doc or not doc.get("subscription_id"):
        raise HTTPException(status_code=404, detail="No tienes una suscripción activa")
    try:
        sub = stripe.Subscription.modify(doc["subscription_id"], cancel_at_period_end=True)
    except stripe.error.StripeError as e:
        raise HTTPException(status_code=502, detail={"code": "stripe_error", "message": str(e)[:300]})
    await db.subscriptions.update_one({"subscription_id": doc["subscription_id"]}, {"$set": {"cancel_at_period_end": True, "updated_at": now_iso()}})
    return {"status": sub.get("status"), "cancel_at_period_end": True, "current_period_end": doc.get("current_period_end")}
