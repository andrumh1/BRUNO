"""Planes de servicio (pago único) · Plan A «B-Card $30» · Plan B «B-Mall $30» · Plan D «B-Mall 3D $50» (Plan B + tienda 3D en la torre) · Plan C «BRUNO Total $80» (perfil + 3 B-Cards + tienda 3D + imprimibles).
Orden obligatorio: página del plan → PAGO (Stripe Payment Link / Checkout · Wompi en Colombia) → solo con pago confirmado se abre el formulario.
Cada pago confirmado crea una «orden de servicio $30» en service_requests (flow=plan) visible en /admin/pedidos: PAGADO → EN CREACIÓN → ENTREGADO."""
from utils.locale import stripe_locale  # noqa: E402
import asyncio
import hashlib
import logging
import os
import re
import secrets
import uuid
from typing import Optional
from urllib.parse import urlencode

import stripe
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel

from models.user import User
from services.bruno_common import OFFERS, RECIPIENT, _clean, _now, _origin_ok, is_staff
from utils.database import db
from utils.security import get_current_user, get_current_user_optional
from utils.locale import current_lang

logger = logging.getLogger("bruno.plans")
router = APIRouter(prefix="/bruno-service/plans", tags=["bruno-plans"])

SETTINGS_KEY = "service_plans"
PLANS = {
    "A": {"id": "A", "slug": "tarjeta-bruno", "landing": "/servicios/tarjeta-bruno/", "name": {"es": "B-Card BRUNO $30", "en": "BRUNO B-Card $30"},
          "desc": {"es": "Diseño y configuración de tu B-Card BRUNO.", "en": "Design and setup of your BRUNO B-Card."},
          "stripe_name": "BRUNO · Plan A · B-Card BRUNO (diseño y configuración)", "card_name": "B-Card BRUNO · Plan A", "type": "Plan A · B-Card"},
    "B": {"id": "B", "slug": "tienda-mall", "landing": "/servicios/tienda-mall/", "name": {"es": "Tienda B-MALL $30", "en": "B-MALL Store $30"},
          "desc": {"es": "Perfil + tienda en el B-MALL con hasta 20 productos cargados (plantilla básica).", "en": "Profile + B-MALL store with up to 20 products loaded (basic template)."},
          "stripe_name": "BRUNO · Plan B · Tienda B-MALL (perfil + tienda + hasta 20 productos)", "card_name": "Tienda B-MALL · Plan B", "type": "Plan B · Tienda B-MALL", "max_products": 20},
    "D": {"id": "D", "slug": "tienda-mall-3d", "landing": "/servicios/tienda-mall-3d/", "name": {"es": "B-Mall 3D $50", "en": "B-Mall 3D $50"},
          "desc": {"es": "Todo lo del Plan B (perfil + tienda con hasta 20 productos) + tu tienda en 3D dentro de la torre B-Mall.", "en": "Everything in Plan B (profile + store with up to 20 products) + your 3D store inside the B-Mall tower."},
          "stripe_name": "BRUNO · Plan D · B-Mall 3D (perfil + tienda + hasta 20 productos + tienda 3D)", "card_name": "B-Mall 3D · Plan D", "type": "Plan D · B-Mall 3D", "max_products": 20, "store_3d": True, "price_usd": 50, "price_cop": None},
    "C": {"id": "C", "slug": "bruno-total", "landing": "/servicios/bruno-total/", "name": {"es": "BRUNO Total $80", "en": "BRUNO Total $80"},
          "desc": {"es": "Perfil completo + hasta 3 B-Cards + 1 tienda 3D en el B-MALL + imprimibles en alta resolución.", "en": "Complete profile + up to 3 B-Cards + 1 3D store in the B-MALL + high-resolution printables."},
          "stripe_name": "BRUNO · Plan C · BRUNO Total (perfil + 3 B-Cards + tienda 3D B-MALL + imprimibles)", "card_name": "BRUNO Total · Plan C", "type": "Plan C · BRUNO Total", "max_products": 20, "store_3d": True, "price_usd": 80, "price_cop": None},
}
for _pid in ("A", "B"):  # los planes de $30 conservan su oferta (US$30 · COP $30.000 con Wompi)
    PLANS[_pid].update({"price_usd": OFFERS["US"]["amount"], "price_cop": OFFERS["CO"]["amount"]})
PRICE_USD_CENTS = OFFERS["US"]["amount"] * 100  # planes A/B (compatibilidad)
PRINTABLES = {"cards_print": ("Tarjetas en alta resolución (frente y reverso)", "High-resolution cards (front and back)"), "qr_counter": ("QR para mesa o mostrador", "QR for table or counter"),
              "qr_sticker": ("QR adhesivo", "QR sticker"), "qr_poster": ("Afiche con QR", "QR poster")}
DELIVERABLE_TYPES = {"application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg", "application/zip": "zip", "application/x-zip-compressed": "zip"}
DELIVERABLE_MAGIC = {"pdf": (b"%PDF",), "png": (b"\x89PNG",), "jpg": (b"\xff\xd8",), "zip": (b"PK\x03\x04",)}
MAX_DELIVERABLE = 20 * 1024 * 1024


def plan_price_cents(pid: str) -> int:
    return int(PLANS[pid]["price_usd"]) * 100


def plan_offer(pid: str, market: str) -> Optional[dict]:
    """Oferta del plan por mercado. US: siempre Stripe en USD. CO: Wompi en COP solo si el plan tiene precio COP (A y B)."""
    p = PLANS[pid]
    if market == "CO":
        return {"currency": "COP", "amount": p["price_cop"], "label": f"COP ${p['price_cop']:,.0f}".replace(",", ".")} if p.get("price_cop") else None
    return {"currency": "USD", "amount": p["price_usd"], "label": f"US${p['price_usd']}"}


def amount_label(o: dict) -> str:
    return f"COP ${o['amount']:,.0f}".replace(",", ".") if o.get("currency") == "COP" else f"US${o['amount']}"
STATUS_LABEL = {"paid": ("PAGADO", "PAID"), "in_preparation": ("EN CREACIÓN", "IN CREATION"), "delivered": ("ENTREGADO", "DELIVERED")}


def _frontend() -> str:
    return (os.environ.get("FRONTEND_URL") or "").strip('"').rstrip("/")


def _err(es: str, en: str, code: int = 400):
    return HTTPException(status_code=code, detail={"error": es, "errorEn": en})


def _admin(user: User):
    if getattr(user, "role", None) not in ("admin", "superadmin", "super_admin") and not getattr(user, "is_admin", False):
        raise HTTPException(status_code=403, detail="Solo administradores")


def _stripe_mode() -> str:
    key = os.environ.get("STRIPE_API_KEY") or ""
    return "live" if key.startswith("sk_live") else ("emergent-test" if "sk_test_emergent" in key else ("test" if key else "none"))


def _stripe():
    key = os.environ.get("STRIPE_API_KEY")
    if not key:
        raise _err("El pago con tarjeta aún no está habilitado.", "Card payment is not enabled yet.", 503)
    stripe.api_key = key
    if "sk_test_emergent" in key:
        stripe.api_base = "https://integrations.emergentagent.com/stripe"


async def _settings() -> dict:
    doc = await db.money_settings.find_one({"key": SETTINGS_KEY}, {"_id": 0}) or {}
    return {p: {**(doc.get("plans") or {}).get(p, {})} for p in PLANS}


def _public_plan(pid: str, cfg: dict) -> dict:
    p = PLANS[pid]
    co = plan_offer(pid, "CO")
    return {"id": pid, "slug": p["slug"], "landing": p["landing"], "name": p["name"], "desc": p["desc"], "price_usd": p["price_usd"], "price_label_us": plan_offer(pid, "US")["label"], "price_label_co": co["label"] if co else None,
            "wompi": bool(co), "payment_link_url": cfg.get("payment_link_url") or None, "payment_link_mode": cfg.get("mode"), "max_products": p.get("max_products"), "store_3d": bool(p.get("store_3d")), "printables": list(PRINTABLES) if pid == "C" else []}


# ---------- configuración (público: enlaces; admin: editar / generar) ----------
@router.get("")
async def plans_public():
    from routers.bruno_orders import _provider_ready
    cfg = await _settings()
    return {"plans": {p: _public_plan(p, cfg[p]) for p in PLANS}, "wompi_ready": _provider_ready("CO"), "stripe_ready": _provider_ready("US"), "stripe_mode": _stripe_mode()}


@router.get("/admin")
async def plans_admin(user: User = Depends(get_current_user)):
    _admin(user)
    cfg = await _settings()
    return {"plans": {p: {**_public_plan(p, cfg[p]), **cfg[p]} for p in PLANS}, "stripe_mode": _stripe_mode(), "can_generate": _stripe_mode() in ("live", "test"),
            "note": "Con la clave de prueba de Preview, Stripe no permite crear Payment Links por API: el botón de pago usa Stripe Checkout con el mismo precio. Al publicar con la clave Live, pulsa «Generar enlaces»." if _stripe_mode() == "emergent-test" else None}


class PlanLinkBody(BaseModel):
    A: Optional[str] = None
    B: Optional[str] = None
    C: Optional[str] = None
    D: Optional[str] = None


@router.put("/admin")
async def plans_admin_update(body: PlanLinkBody, user: User = Depends(get_current_user)):
    """Edición manual de los Payment Links (p. ej. creados en el panel de Stripe). Vacío = quitar."""
    _admin(user)
    doc = await db.money_settings.find_one({"key": SETTINGS_KEY}, {"_id": 0}) or {"key": SETTINGS_KEY, "plans": {}}
    for pid in PLANS:
        url = getattr(body, pid)
        if url is None:
            continue
        url = url.strip()
        if url and not re.match(r"^https://(buy\.stripe\.com|checkout\.stripe\.com|[a-z0-9.-]+\.stripe\.com)/", url):
            raise HTTPException(status_code=400, detail=f"Plan {pid}: el enlace debe ser un Payment Link de Stripe (https://buy.stripe.com/…)")
        doc.setdefault("plans", {})[pid] = {**doc.get("plans", {}).get(pid, {}), "payment_link_url": url or None, "mode": ("live" if "sk_live" in (os.environ.get("STRIPE_API_KEY") or "") else "test") if url else None, "source": "manual" if url else None, "updated_at": _now().isoformat(), "updated_by": user.id}
    await db.money_settings.update_one({"key": SETTINGS_KEY}, {"$set": doc}, upsert=True)
    return await plans_admin(user)


def _redirect_url(pid: str) -> str:
    return f"{_frontend()}/servicios/pago?plan={pid}&session_id={{CHECKOUT_SESSION_ID}}"


def _create_payment_link(pid: str) -> dict:
    p = PLANS[pid]
    prod = stripe.Product.create(name=p["stripe_name"], metadata={"kind": "bruno_plan", "plan": pid})
    price = stripe.Price.create(unit_amount=plan_price_cents(pid), currency="usd", product=prod.id)
    link = stripe.PaymentLink.create(line_items=[{"price": price.id, "quantity": 1}], metadata={"kind": "bruno_plan", "plan": pid},
                                     payment_intent_data={"metadata": {"kind": "bruno_plan", "plan": pid}},
                                     after_completion={"type": "redirect", "redirect": {"url": _redirect_url(pid)}})
    return {"payment_link_url": link.url, "payment_link_id": link.id, "price_id": price.id, "product_id": prod.id}


@router.post("/admin/generate")
async def plans_admin_generate(user: User = Depends(get_current_user)):
    """Crea en Stripe (misma cuenta OVC del entorno) los Payment Links de los planes y los guarda. No toca webhooks."""
    _admin(user)
    _stripe()
    if not _frontend().startswith("https://"):
        raise HTTPException(status_code=503, detail="FRONTEND_URL debe ser https para la URL de retorno del pago")
    mode = _stripe_mode()
    out, errors = {}, {}
    for pid in PLANS:
        try:
            data = await asyncio.to_thread(_create_payment_link, pid)
            out[pid] = {**data, "mode": "live" if mode == "live" else "test", "source": "api", "updated_at": _now().isoformat(), "updated_by": user.id}
        except Exception as e:  # noqa: BLE001
            errors[pid] = str(e)[:200]
    if out:
        doc = await db.money_settings.find_one({"key": SETTINGS_KEY}, {"_id": 0}) or {"key": SETTINGS_KEY, "plans": {}}
        doc.setdefault("plans", {}).update(out)
        await db.money_settings.update_one({"key": SETTINGS_KEY}, {"$set": doc}, upsert=True)
    if errors and not out:
        hint = "Esta cuenta/entorno no permite crear Payment Links por API (en Preview se usa la clave de prueba). Mientras tanto el botón de pago usa Stripe Checkout con el mismo precio y la misma verificación." if mode == "emergent-test" else "Stripe rechazó la creación de los enlaces."
        raise HTTPException(status_code=409, detail={"error": hint, "errors": errors})
    return {**(await plans_admin(user)), "generated": list(out), "errors": errors}


# ---------- pago primero ----------
def _mk_order(pid: str, market: str, email: str, name: str, language: str, provider: str) -> dict:
    p = PLANS[pid]
    offer = plan_offer(pid, market)
    return {"id": str(uuid.uuid4()), "created_at": _now().isoformat(), "flow": "plan", "plan": pid, "market": market, "language": "en" if language == "en" else "es", "currency": offer["currency"], "amount": offer["amount"],
            "type": p["type"], "name": _clean(name, 120) or email, "email": email, "phone": "", "card_name": p["card_name"], "template": "", "description": "", "links": "", "notes": "", "files": [], "user_id": None,
            "payment_status": "unpaid", "payment_provider": provider, "email_status": "n/a", "recipient": RECIPIENT, "production_status": "pending_payment", "card_id": None, "review_version": 0, "delivered_at": None,
            "form_status": "pending", "form": None, "history": [{"at": _now().isoformat(), "action": "plan:created", "provider": provider}]}


async def _issue_form_token(order_id: str) -> str:
    token = secrets.token_urlsafe(32)
    await db.service_requests.update_one({"id": order_id}, {"$set": {"form_token_hash": hashlib.sha256(token.encode()).hexdigest(), "form_token_at": _now().isoformat()}})
    return token


def form_url(order_id: str, token: str) -> str:
    return f"{_frontend()}/servicios/formulario/{order_id}?t={token}"


async def on_plan_paid(o: dict, by: Optional[str] = None) -> str:
    """Pago confirmado de un plan: estado PAGADO, token del formulario y correo al pagador con el enlace. Devuelve el token."""
    from routers.bruno_orders import _email_client, _email_team, _set_production
    if o.get("production_status") in ("received", "pending_payment"):
        await _set_production(o["id"], "paid", by)
    token = await _issue_form_token(o["id"])
    p, lang = PLANS[o["plan"]], o.get("language", "es")
    url = form_url(o["id"], token)
    en = lang == "en"
    what = {"A": ("BRUNO card.", "tarjeta BRUNO."), "B": ("profile and MALL store (up to 20 products).", "perfil y tu tienda en el MALL (hasta 20 productos)."),
            "D": ("profile and 3D store in the B-MALL tower (up to 20 products).", "perfil y tu tienda 3D en la torre B-MALL (hasta 20 productos)."),
            "C": ("complete profile, your B-Cards, your 3D B-MALL store and your printables.", "perfil completo, tus B-Cards, tu tienda 3D en el B-MALL y tus imprimibles.")}[o["plan"]]
    await _email_client(o, f"BRUNO · {'Payment confirmed' if en else 'Pago confirmado'} · {p['name']['en' if en else 'es']} · {o['id'][:8]}",
                        "Payment confirmed · next step: your form" if en else "Pago confirmado · siguiente paso: tu formulario",
                        ("Thank you. Your payment was confirmed. Now complete the form with the information we need to create your " + what[0]) if en else
                        ("Gracias. Tu pago quedó confirmado. Ahora completa el formulario con la información que necesitamos para crear tu " + what[1]),
                        [("Reference" if en else "Referencia", o["id"]), ("Plan", p["name"]["en" if en else "es"]), ("Amount" if en else "Importe", amount_label(o)), ("Payment" if en else "Pago", f"{(o.get('payment_provider') or '').title()} · {o.get('payment_transaction_id') or ''}")],
                        ("Open my form" if en else "Abrir mi formulario", url) if url.startswith("https://") else None,
                        "This link is personal: it opens your form only for this paid order." if en else "Este enlace es personal: abre tu formulario solo para esta orden pagada.", "plan_form_link")
    await _email_team(o, f"Nueva orden de servicio {amount_label(o)} · {p['name']['es']} · {o['id'][:8]}", f"{o['email']} pagó el {p['name']['es']}. Estado: PAGADO. El formulario se abre al cliente con su enlace personal.",
                      [("Referencia", o["id"]), ("Plan", p["name"]["es"]), ("Pago", f"{o.get('payment_provider')} · {o.get('payment_transaction_id')}"), ("Importe", f"{o['currency']} {o['amount']}")])
    return token


async def claim_stripe_session(session_id: str, by: Optional[str] = None) -> dict:
    """Verifica en Stripe (fuente de verdad) una sesión de Payment Link / Checkout del plan y crea u obtiene la orden. Idempotente por session_id."""
    _stripe()
    s = await asyncio.to_thread(stripe.checkout.Session.retrieve, session_id)
    meta = dict(s.metadata or {})
    pid = meta.get("plan")
    if meta.get("kind") != "bruno_plan" or pid not in PLANS:
        raise _err("Esta sesión de pago no corresponde a un plan de servicio.", "This payment session is not a service plan.", 400)
    paid = s.payment_status == "paid" and int(s.amount_total or 0) == plan_price_cents(pid) and (s.currency or "").lower() == "usd"
    existing = await db.service_requests.find_one({"plan_session_id": s.id}, {"_id": 0})
    if not paid:
        return {"paid": False, "status": s.payment_status, "plan": pid, "order_id": existing["id"] if existing else None}
    details = s.customer_details or {}
    email = (details.get("email") or s.customer_email or "").lower().strip()
    if existing:
        return {"paid": True, "plan": pid, "order_id": existing["id"], "created": False}
    o = _mk_order(pid, "US", email, details.get("name") or "", meta.get("language") or "es", "stripe")
    o.update({"plan_session_id": s.id, "payment_status": "paid", "payment_transaction_id": s.id, "payment_intent": s.payment_intent, "payment_confirmed_at": _now().isoformat(), "payment_amount_confirmed": s.amount_total, "payment_currency_confirmed": "USD", "production_status": "paid"})
    try:
        await db.service_requests.insert_one(dict(o))
    except Exception:  # carrera webhook/retorno: ya existe
        existing = await db.service_requests.find_one({"plan_session_id": s.id}, {"_id": 0})
        return {"paid": True, "plan": pid, "order_id": existing["id"], "created": False}
    await db.service_payments.insert_one({"id": str(uuid.uuid4()), "order_id": o["id"], "provider": "stripe", "provider_ref": s.id, "amount": PLANS[pid]["price_usd"], "currency": "USD", "status": "paid", "attempt": 1, "payment_intent": s.payment_intent, "verified_at": _now().isoformat(), "created_at": _now().isoformat(), "plan": pid})
    from routers.bruno_orders import _history
    await _history(o["id"], "payment:paid", by, provider="stripe", transaction_id=s.id, amount=s.amount_total, currency="USD")
    token = await on_plan_paid(o, by)
    return {"paid": True, "plan": pid, "order_id": o["id"], "created": True, "form_token": token}


class ClaimBody(BaseModel):
    session_id: str


@router.post("/claim")
async def claim(body: ClaimBody, request: Request):
    """Retorno desde Stripe: verifica la sesión y entrega el acceso al formulario (nuevo token: quien tiene la sesión pagada es el pagador)."""
    if not _origin_ok(request):
        raise _err("Origen no permitido.", "Origin not allowed.", 403)
    try:
        res = await claim_stripe_session(body.session_id, by="return:stripe")
    except stripe.error.StripeError as e:  # type: ignore[attr-defined]
        raise _err("No pudimos verificar el pago con Stripe. Inténtalo de nuevo en unos segundos.", "We could not verify the payment with Stripe. Try again in a few seconds.", 424) from e
    if not res["paid"]:
        return {"paid": False, "status": res.get("status"), "plan": res["plan"]}
    token = res.get("form_token") or await _issue_form_token(res["order_id"])
    return {"paid": True, "plan": res["plan"], "order_id": res["order_id"], "form_token": token, "form_url": f"/servicios/formulario/{res['order_id']}?t={token}"}


class CheckoutBody(BaseModel):
    email: Optional[str] = None
    name: Optional[str] = None
    language: Optional[str] = "es"


@router.post("/{plan_id}/checkout")
async def plan_checkout(plan_id: str, body: CheckoutBody, request: Request):
    """Pago del plan con Stripe cuando no hay Payment Link configurado (mismo precio, misma verificación): devuelve la URL de Checkout."""
    if plan_id not in PLANS:
        raise HTTPException(status_code=404, detail="Plan no encontrado")
    if not _origin_ok(request):
        raise _err("Origen no permitido.", "Origin not allowed.", 403)
    cfg = await _settings()
    if cfg[plan_id].get("payment_link_url"):
        return {"url": cfg[plan_id]["payment_link_url"], "provider": "stripe", "kind": "payment_link"}
    _stripe()
    if not _frontend().startswith("https://"):
        raise _err("El pago requiere una URL pública segura.", "Payment requires a secure public URL.", 503)
    p = PLANS[plan_id]
    email = _clean(body.email, 120).lower() or None
    session = await asyncio.to_thread(stripe.checkout.Session.create, locale=stripe_locale(), mode="payment",
                                      line_items=[{"quantity": 1, "price_data": {"currency": "usd", "unit_amount": plan_price_cents(plan_id), "product_data": {"name": p["stripe_name"], "description": "Pago único · Octopus Vision Company"}}}],
                                      metadata={"kind": "bruno_plan", "plan": plan_id, "language": "en" if body.language == "en" else "es"}, payment_intent_data={"metadata": {"kind": "bruno_plan", "plan": plan_id}},
                                      success_url=_redirect_url(plan_id), cancel_url=f"{_frontend()}{p['landing']}?cancel=1", expires_at=int(_now().timestamp()) + 3600, **({"customer_email": email} if email else {}))
    return {"url": session.url, "provider": "stripe", "kind": "checkout", "session_id": session.id}


class WompiBody(BaseModel):
    email: str
    name: Optional[str] = None
    language: Optional[str] = "es"


@router.post("/{plan_id}/wompi-checkout")
async def plan_wompi(plan_id: str, body: WompiBody, request: Request):
    """Colombia: pago con Wompi (COP $30.000). Crea la orden en «pendiente de pago»; el formulario se abre solo al confirmarse."""
    from routers.bruno_orders import _provider_ready
    if plan_id not in PLANS:
        raise HTTPException(status_code=404, detail="Plan no encontrado")
    if not _origin_ok(request):
        raise _err("Origen no permitido.", "Origin not allowed.", 403)
    if not plan_offer(plan_id, "CO"):
        raise _err(f"Este plan se paga con tarjeta (Stripe) en {plan_offer(plan_id, 'US')['label']}.", f"This plan is paid by card (Stripe) in {plan_offer(plan_id, 'US')['label']}.", 400)
    if not _provider_ready("CO"):
        raise _err("El pago para Colombia aún no está habilitado. Escríbenos a bruno@brunocard.com.", "Payment for Colombia is not enabled yet. Email bruno@brunocard.com.", 503)
    email = _clean(body.email, 120).lower()
    if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]{2,}$", email):
        raise _err("Correo inválido.", "Invalid email.")
    o = _mk_order(plan_id, "CO", email, body.name or "", body.language or "es", "wompi")
    await db.service_requests.insert_one(dict(o))
    att = {"id": str(uuid.uuid4()), "order_id": o["id"], "provider": "wompi", "amount": o["amount"], "currency": "COP", "status": "initiated", "attempt": 1, "created_at": _now().isoformat(), "plan": plan_id}
    await db.service_payments.insert_one(dict(att))
    reference = f"BRP{plan_id}-{o['id'][:8].upper()}-{secrets.token_hex(3).upper()}"
    cents = o["amount"] * 100
    sig = hashlib.sha256(f"{reference}{cents}COP{os.environ['WOMPI_INTEGRITY_SECRET']}".encode()).hexdigest()
    params = {"public-key": os.environ["WOMPI_PUBLIC_KEY"], "currency": "COP", "amount-in-cents": str(cents), "reference": reference, "signature:integrity": sig,
              "redirect-url": f"{_frontend()}/servicios/pago?plan={plan_id}&order={o['id']}", "customer-data:email": email, "customer-data:full-name": (body.name or email)[:60]}
    await db.service_payments.update_one({"id": att["id"]}, {"$set": {"provider_ref": reference, "status": "created"}})
    await db.service_requests.update_one({"id": o["id"]}, {"$set": {"payment_status": "pending"}})
    return {"url": "https://checkout.wompi.co/p/?" + urlencode(params), "provider": "wompi", "order_id": o["id"], "label": OFFERS["CO"]["label"]}


@router.get("/orders/{order_id}/status")
async def plan_order_status(order_id: str, id: Optional[str] = None):
    """Retorno Wompi (?id=<tx>) o consulta: si el pago quedó confirmado, entrega el acceso al formulario a quien trae el id de transacción del proveedor."""
    from routers.bruno_orders import _apply_wompi_tx, _provider_ready, _get_order
    o = await _get_order(order_id)
    if o.get("flow") != "plan":
        raise HTTPException(status_code=404, detail="Orden no encontrada")
    if o.get("payment_status") != "paid" and id and _provider_ready("CO"):
        try:
            await _apply_wompi_tx(id)
        except HTTPException as e:
            logger.info(f"plan wompi verify: {e.detail}")
        o = await _get_order(order_id)
    out = {"paid": o.get("payment_status") == "paid", "payment_status": o.get("payment_status"), "plan": o["plan"], "order_id": o["id"], "form_status": o.get("form_status", "pending")}
    if out["paid"] and id and await db.service_payments.find_one({"order_id": order_id, "transaction_id": id, "status": "paid"}, {"_id": 1}):
        token = await _issue_form_token(order_id)
        out.update({"form_token": token, "form_url": f"/servicios/formulario/{order_id}?t={token}"})
    return out


class ResendBody(BaseModel):
    email: str


@router.post("/resend-form")
async def resend_form_link(body: ResendBody, request: Request):
    """Recuperación: reenvía por correo los enlaces de formulario de las órdenes pagadas de ese correo. Respuesta neutra (sin revelar si existen)."""
    if not _origin_ok(request):
        raise _err("Origen no permitido.", "Origin not allowed.", 403)
    email = _clean(body.email, 120).lower()
    rows = await db.service_requests.find({"flow": "plan", "email": email, "payment_status": "paid", "form_status": {"$ne": "submitted"}}, {"_id": 0}).sort("created_at", -1).to_list(5)
    for o in rows:
        token = await _issue_form_token(o["id"])
        from routers.bruno_orders import _email_client
        p, en = PLANS[o["plan"]], o.get("language") == "en"
        await _email_client(o, f"BRUNO · {'Your form link' if en else 'Tu enlace al formulario'} · {o['id'][:8]}", "Your form link" if en else "Tu enlace al formulario",
                            ("Here is the personal link to complete the form of your paid order." if en else "Aquí tienes el enlace personal para completar el formulario de tu orden pagada."),
                            [("Reference" if en else "Referencia", o["id"]), ("Plan", p["name"]["en" if en else "es"])], ("Open my form" if en else "Abrir mi formulario", form_url(o["id"], token)), "If you did not request this, ignore this email." if en else "Si no lo pediste, ignora este correo.", "plan_form_link_resend")
    return {"ok": True, "message": "Si hay órdenes pagadas con ese correo, enviamos los enlaces.", "messageEn": "If there are paid orders for that email, we sent the links."}


# ---------- acceso al formulario (solo con pago confirmado) ----------
async def form_access(o: dict, token: Optional[str], user: Optional[User]) -> str:
    """'ok' si puede ver/enviar el formulario: orden de plan PAGADA y (token válido | sesión del pagador | equipo). Lanza 402/403 si no."""
    if o.get("flow") != "plan":
        raise HTTPException(status_code=404, detail="Orden no encontrada")
    if o.get("payment_status") != "paid":
        raise HTTPException(status_code=402, detail={"error": "El formulario se abre cuando el pago esté confirmado.", "errorEn": "The form opens once the payment is confirmed.", "payment_status": o.get("payment_status")})
    if token and o.get("form_token_hash") and secrets.compare_digest(hashlib.sha256(token.encode()).hexdigest(), o["form_token_hash"]):
        return "token"
    if user and ((user.email or "").lower() == (o.get("email") or "").lower() or (o.get("user_id") and o["user_id"] == user.id)):
        return "owner"
    if user and is_staff(user):
        return "staff"
    raise HTTPException(status_code=403, detail={"error": "Este formulario es personal: abre el enlace que te enviamos al correo del pago.", "errorEn": "This form is personal: open the link we emailed to the payment address."})


@router.get("/orders/{order_id}/form")
async def plan_form_get(order_id: str, t: Optional[str] = None, user: Optional[User] = Depends(get_current_user_optional)):
    from routers.bruno_orders import _get_order
    o = await _get_order(order_id)
    await form_access(o, t, user)
    p = PLANS[o["plan"]]
    return {"order_id": o["id"], "plan": _public_plan(o["plan"], {}), "email": o["email"], "name": o.get("name"), "language": o.get("language", "es"), "market": o["market"], "amount_label": amount_label(o),
            "payment_status": o["payment_status"], "production_status": o.get("production_status"), "form_status": o.get("form_status", "pending"), "form": o.get("form"), "submitted_at": o.get("form_submitted_at"), "max_products": p.get("max_products")}


# ---------- FASE 2 · formularios específicos por plan (solo con pago confirmado) ----------
from html import escape  # noqa: E402
from typing import Any  # noqa: E402

from fastapi import File, UploadFile  # noqa: E402

CARD_TYPES = ("personal", "negocio", "mascota", "guardian", "cv")
STORE_TYPES = ("products", "services", "restaurant", "rentals")
PAY_INSIDE = ("stripe", "octo")
PAY_OUTSIDE = ("cash", "transfer", "nequi", "daviplata", "zelle", "paypal", "other")
MAX_PRODUCTS = PLANS["B"]["max_products"]


async def _order_for_form(order_id: str, t: Optional[str], user: Optional[User]) -> dict:
    from routers.bruno_orders import _get_order
    o = await _get_order(order_id)
    await form_access(o, t, user)
    return o


@router.post("/orders/{order_id}/upload")
async def plan_form_upload(order_id: str, request: Request, field: str = "photo", t: Optional[str] = None, file: UploadFile = File(...), user: Optional[User] = Depends(get_current_user_optional)):
    """Archivos del formulario (foto/logo/fotos de producto): guardados en privado en la orden; el equipo los ve con enlaces firmados."""
    from routers.bruno_service import _read_files, _store_private, IMG_TYPES
    from services.bruno_common import _signed_url as _signed_url_safe
    if not _origin_ok(request):
        raise _err("Origen no permitido.", "Origin not allowed.", 403)
    o = await _order_for_form(order_id, t, user)
    if o.get("form_status") == "submitted":
        raise _err("El formulario ya fue enviado.", "The form was already submitted.", 409)
    if len(o.get("files") or []) >= 30:
        raise _err("Demasiados archivos en esta orden.", "Too many files in this order.")
    field = re.sub(r"[^a-z0-9_-]", "", field.lower())[:40] or "photo"
    items = await _read_files([file], "gallery", IMG_TYPES, [0])
    if not items:
        raise _err("Archivo vacío.", "Empty file.")
    items[0]["field"] = field
    stored = await asyncio.to_thread(_store_private, order_id, items[0])
    stored["uploaded_at"] = _now().isoformat()
    await db.service_requests.update_one({"id": order_id}, {"$push": {"files": stored}})
    return {"public_id": stored["public_id"], "name": stored["name"], "size": stored["size"], "field": field, "preview_url": _signed_url_safe(stored)}


class FormBody(BaseModel):
    form: dict
    consent: bool = False


def _s(v: Any, n: int) -> str:
    return _clean(str(v) if v is not None else "", n)


def _validate_form_a(f: dict) -> dict:
    out = {"full_name": _s(f.get("full_name"), 120), "username": re.sub(r"[^a-z0-9._]", "", _s(f.get("username"), 40).lower().lstrip("@")), "card_type": _s(f.get("card_type"), 20),
           "email": _s(f.get("email"), 120).lower(), "phone": _s(f.get("phone"), 40), "photo": _s(f.get("photo"), 200), "links": [], "template": _s(f.get("template"), 40) or "classic", "accent": _s(f.get("accent"), 9),
           "language": "en" if f.get("language") == "en" else "es", "notes": _s(f.get("notes"), 2000)}
    for l in (f.get("links") or [])[:12]:
        if isinstance(l, dict) and _s(l.get("url"), 500):
            out["links"].append({"label": _s(l.get("label"), 40), "url": _s(l.get("url"), 500)})
    if len(out["full_name"]) < 2:
        raise _err("Escribe tu nombre completo.", "Enter your full name.")
    if out["card_type"] not in CARD_TYPES:
        raise _err("Elige el tipo de tarjeta.", "Choose the card type.")
    if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]{2,}$", out["email"]):
        raise _err("Correo inválido.", "Invalid email.")
    if out["username"] and not re.match(r"^[a-z0-9][a-z0-9._]{2,29}$", out["username"]):
        raise _err("El @usuario debe tener de 3 a 30 letras, números, puntos o guiones bajos.", "The @username must be 3–30 letters, numbers, dots or underscores.")
    if out["accent"] and not re.match(r"^#[0-9a-fA-F]{6}$", out["accent"]):
        out["accent"] = ""
    return out


def _validate_form_b_impl(f: dict, require_products: bool = True) -> dict:
    owner, biz = f.get("owner") or {}, f.get("business") or {}
    out = {"owner": {"name": _s(owner.get("name"), 120), "email": _s(owner.get("email"), 120).lower(), "phone": _s(owner.get("phone"), 40), "document": _s(owner.get("document"), 40)},
           "business": {"name": _s(biz.get("name"), 120), "legal_name": _s(biz.get("legal_name"), 160), "tax_id": _s(biz.get("tax_id"), 40)},
           "store_type": _s(f.get("store_type"), 20), "store_name": _s(f.get("store_name"), 120), "store_description": _s(f.get("store_description"), 2000), "logo": _s(f.get("logo"), 200),
           "address": _s(f.get("address"), 240), "coverage_zone": _s(f.get("coverage_zone"), 240), "payment_inside": [p for p in (f.get("payment_inside") or []) if p in PAY_INSIDE], "payment_outside": [p for p in (f.get("payment_outside") or []) if p in PAY_OUTSIDE],
           "payment_notes": _s(f.get("payment_notes"), 500), "template": _s(f.get("template"), 40) or "classic", "accent": _s(f.get("accent"), 9), "language": "en" if f.get("language") == "en" else "es", "notes": _s(f.get("notes"), 2000), "products": [], "extra_products_interest": bool(f.get("extra_products_interest"))}
    if len(out["owner"]["name"]) < 2 or not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]{2,}$", out["owner"]["email"]):
        raise _err("Completa el nombre y el correo del responsable.", "Complete the owner's name and email.")
    if out["store_type"] not in STORE_TYPES:
        raise _err("Elige el tipo de tienda.", "Choose the store type.")
    if len(out["store_name"]) < 2:
        raise _err("Escribe el nombre de la tienda.", "Enter the store name.")
    prods = f.get("products") or []
    if len(prods) > MAX_PRODUCTS:
        raise _err(f"El plan incluye hasta {MAX_PRODUCTS} productos. Los adicionales se ofrecerán como extra futuro (sin cobro en este plan).", f"The plan includes up to {MAX_PRODUCTS} products. Additional ones will be offered as a future extra (not charged in this plan).")
    for i, p in enumerate(prods):
        if not isinstance(p, dict):
            continue
        name = _s(p.get("name"), 120)
        if not name:
            continue
        try:
            price = round(float(str(p.get("price") or "0").replace(",", ".")), 2)
        except ValueError:
            raise _err(f"Precio inválido en el producto {i + 1}.", f"Invalid price in product {i + 1}.")
        if price < 0:
            raise _err(f"Precio inválido en el producto {i + 1}.", f"Invalid price in product {i + 1}.")
        out["products"].append({"name": name, "price": price, "description": _s(p.get("description"), 1000), "category": _s(p.get("category"), 60), "photo": _s(p.get("photo"), 200)})
    if not out["products"] and require_products:
        raise _err("Agrega al menos un producto (hasta 20).", "Add at least one product (up to 20).")
    if out["accent"] and not re.match(r"^#[0-9a-fA-F]{6}$", out["accent"]):
        out["accent"] = ""
    return out


def _validate_form_b(f: dict, require_products: bool = True) -> dict:
    return _validate_form_b_impl(f, require_products)


def _validate_form_c(f: dict) -> dict:
    """Plan C = datos de la B-Card (como A) + tienda (como B, productos opcionales) + imprimibles elegidos."""
    a = _validate_form_a(f)
    st = f.get("store") or {}
    b = _validate_form_b_impl({**st, "owner": {"name": a["full_name"], "email": a["email"], "phone": a["phone"]}, "template": a["template"], "accent": a["accent"], "language": a["language"]}, require_products=False)
    pr = f.get("printables") or {}
    items = [x for x in (pr.get("items") or []) if x in PRINTABLES] or list(PRINTABLES)
    return {**a, "store": b, "printables": {"items": items, "notes": _s(pr.get("notes"), 1000)}}


def _form_rows(o: dict, f: dict) -> list:
    if o["plan"] == "C":
        rows = _form_rows({**o, "plan": "A"}, f) + [("— Tienda —", "")] + _form_rows({**o, "plan": "B"}, f["store"])
        rows.append(("Imprimibles", "\n".join(PRINTABLES[x][0] for x in f["printables"]["items"]) + (f"\nNotas: {f['printables']['notes']}" if f["printables"].get("notes") else "")))
        return rows
    if o["plan"] == "A":
        return [("Nombre completo", f["full_name"]), ("@usuario deseado", f"@{f['username']}" if f["username"] else "—"), ("Tipo de tarjeta", f["card_type"]), ("Correo", f["email"]), ("Teléfono", f["phone"] or "—"),
                ("Foto / logo", "adjunto" if f["photo"] else "—"), ("Enlaces", "\n".join(f"{l['label'] or 'enlace'}: {l['url']}" for l in f["links"]) or "—"), ("Plantilla básica", f["template"]), ("Color de acento", f["accent"] or "—"), ("Idioma", f["language"]), ("Notas", f["notes"] or "—")]
    pays = ", ".join(f["payment_inside"]) + (" · fuera de BRUNO: " + ", ".join(f["payment_outside"]) if f["payment_outside"] else "")
    rows = [("Responsable", f"{f['owner']['name']} · {f['owner']['email']} · {f['owner']['phone'] or '—'}"), ("Negocio", f"{f['business']['name'] or '—'} · {f['business']['legal_name'] or ''} {f['business']['tax_id'] or ''}".strip()), ("Tipo de tienda", f["store_type"]), ("Nombre de la tienda", f["store_name"]),
            ("Descripción", f["store_description"] or "—"), ("Logo", "adjunto" if f["logo"] else "—"), ("Dirección", f["address"] or "—"), ("Zona de cobertura", f["coverage_zone"] or "—"), ("Métodos de pago", pays or "—"), ("Notas de pago", f["payment_notes"] or "—"),
            ("Plantilla básica", f["template"]), ("Color de acento", f["accent"] or "—"), ("Idioma", f["language"]), ("Productos", f"{len(f['products'])} de {MAX_PRODUCTS}" + (" · interesado en productos adicionales (extra futuro)" if f.get("extra_products_interest") else "")), ("Notas", f["notes"] or "—")]
    return rows


def _products_html(f: dict) -> str:
    if not f.get("products"):
        return ""
    rows = "".join(f"<tr><td style='padding:4px 8px;border-bottom:1px solid #eee'>{i + 1}</td><td style='padding:4px 8px;border-bottom:1px solid #eee'>{escape(p['name'])}</td><td style='padding:4px 8px;border-bottom:1px solid #eee'>${p['price']:,.2f}</td><td style='padding:4px 8px;border-bottom:1px solid #eee'>{escape(p['category'] or '—')}</td><td style='padding:4px 8px;border-bottom:1px solid #eee'>{escape(p['description'] or '—')}</td><td style='padding:4px 8px;border-bottom:1px solid #eee'>{'foto' if p['photo'] else '—'}</td></tr>" for i, p in enumerate(f["products"]))
    return f"<h3 style='margin:18px 0 6px'>Productos ({len(f['products'])})</h3><table style='border-collapse:collapse;font-size:13px'><tr><th align=left style='padding:4px 8px'>#</th><th align=left style='padding:4px 8px'>Nombre</th><th align=left style='padding:4px 8px'>Precio</th><th align=left style='padding:4px 8px'>Categoría</th><th align=left style='padding:4px 8px'>Descripción</th><th align=left style='padding:4px 8px'>Foto</th></tr>{rows}</table>"


async def _send_team_once(subject: str, html: str, reply_to: str) -> str:
    from utils.email import send_email
    try:
        await send_email(to=RECIPIENT, subject=subject, html=html, reply_to=reply_to)
        return "accepted"
    except HTTPException as e:
        logger.warning(f"form email failed: {e.detail}")
        if e.status_code == 503 and "no configurado" in str(e.detail):
            return "pending_configuration"
        return "retrying" if e.status_code in (500, 502, 503) else "failed"


async def _retry_team_email(order_id: str, subject: str, html: str, reply_to: str):
    """Reintento en segundo plano (429/5xx del proveedor); nunca duplica un correo ya aceptado."""
    for delay in (30, 120, 600):
        await asyncio.sleep(delay)
        status = await _send_team_once(subject, html, reply_to)
        final = status if status != "retrying" else ("retrying" if delay < 600 else "failed")
        await db.service_requests.update_one({"id": order_id, "form_email_status": "retrying"}, {"$set": {"form_email_status": final, "form_email_at": _now().isoformat()}, "$inc": {"form_email_attempts": 1}})
        if status != "retrying":
            return


async def _email_form_to_team(o: dict, f: dict) -> str:
    """Formulario completo a bruno@brunocard.com (con enlaces privados firmados a los archivos). Reintenta solo si el proveedor falla temporalmente."""
    from services.bruno_common import _signed_url as _signed_url_safe
    p = PLANS[o["plan"]]
    rows = [("Referencia", o["id"]), ("Plan", p["name"]["es"]), ("Pago", f"{o.get('payment_provider')} · {o.get('payment_transaction_id')} · {amount_label(o)}"), ("Correo del pagador", o["email"]), ("Enviado", o.get("form_submitted_at") or _now().isoformat())] + ([("Tienda 3D", "Sí · ubicar y armar la tienda en 3D dentro de la torre B-Mall")] if p.get("store_3d") else []) + _form_rows(o, f)
    body = "".join(f'<tr><td style="padding:6px 10px 6px 0;color:#6c6d64;font-size:13px;vertical-align:top">{escape(k)}</td><td style="padding:6px 0;font-size:14px;white-space:pre-wrap">{escape(str(v))}</td></tr>' for k, v in rows)
    files = "".join(f"<li>{escape(x['field'])}: <a href='{_signed_url_safe(x, 86400)}'>{escape(x['name'])}</a> ({x['size'] // 1024} KB)</li>" for x in (o.get("files") or []))
    admin = f"{_frontend()}/admin/pedidos/{o['id']}"
    html = (f'<div style="font-family:Arial,sans-serif;max-width:680px"><h2 style="margin:0 0 6px">Formulario · {escape(p["name"]["es"])} · {o["id"][:8]}</h2>'
            f'<p style="margin:0 0 14px;color:#6c6d64">Orden de servicio {amount_label(o)} <b>PAGADA</b>. Datos completos para la creación.</p><table>{body}</table>{_products_html(f["store"] if o["plan"] == "C" else f)}'
            f'<p style="margin-top:14px"><b>Archivos (enlaces privados, 24 h):</b></p><ul>{files or "<li>Ninguno</li>"}</ul><p><a href="{admin}">Abrir la orden en el panel</a></p></div>')
    subject = f"Formulario {p['name']['es']} · {o['id'][:8]} · {f.get('full_name') or f.get('store_name') or o['email']}"
    status = await _send_team_once(subject, html, o["email"])
    if status == "retrying":
        asyncio.create_task(_retry_team_email(o["id"], subject, html, o["email"]))
    return status


@router.post("/admin/orders/{order_id}/resend-form-email")
async def admin_resend_form_email(order_id: str, user: User = Depends(get_current_user)):
    """Equipo: reenvía a bruno@brunocard.com el formulario ya guardado en la orden (p. ej. si el proveedor falló)."""
    from routers.bruno_orders import _get_order, _history
    _admin(user)
    o = await _get_order(order_id)
    if o.get("flow") != "plan" or not o.get("form"):
        raise HTTPException(status_code=400, detail="Esta orden no tiene un formulario de plan enviado")
    status = await _email_form_to_team(o, o["form"])
    await db.service_requests.update_one({"id": order_id}, {"$set": {"form_email_status": status, "form_email_at": _now().isoformat()}, "$inc": {"form_email_attempts": 1}})
    await _history(order_id, "form:email_resent", user.id, status=status)
    return {"ok": True, "form_email_status": status}


class StageBody(BaseModel):
    stage: str
    note: Optional[str] = None
    profile_url: Optional[str] = None
    card_url: Optional[str] = None
    store_url: Optional[str] = None


@router.post("/orders/{order_id}/stage")
async def plan_set_stage(order_id: str, body: StageBody, user: User = Depends(get_current_user)):
    """Ciclo del plan: PAGADO → EN CREACIÓN → ENTREGADO. Entregar registra operador y hora y envía al cliente el correo con sus enlaces."""
    from routers.bruno_orders import _email_client, _get_order, _history, _set_production
    if not is_staff(user):
        raise HTTPException(status_code=403, detail="Solo el equipo autorizado")
    o = await _get_order(order_id)
    if o.get("flow") != "plan":
        raise HTTPException(status_code=400, detail="Solo para órdenes de planes de servicio")
    if o.get("payment_status") != "paid":
        raise HTTPException(status_code=402, detail="La orden aún no tiene el pago confirmado")
    if o.get("production_status") in ("delivered", "cancelled"):
        raise HTTPException(status_code=409, detail="Esta orden ya está cerrada")
    if body.stage == "delivered" and o["plan"] == "C" and not o.get("deliverables"):
        raise HTTPException(status_code=400, detail="BRUNO Total incluye imprimibles: sube al menos un archivo (PDF/PNG/ZIP) antes de marcar ENTREGADO")
    note = _clean(body.note, 500)
    if body.stage == "in_preparation":
        await _set_production(order_id, "in_preparation", user.id, note=note)
        return {"ok": True, "production_status": "in_preparation"}
    if body.stage != "delivered":
        raise HTTPException(status_code=400, detail="Etapa inválida")
    links = [(k, _clean(v, 300)) for k, v in (("profile_url", body.profile_url), ("card_url", body.card_url), ("store_url", body.store_url)) if _clean(v, 300)]
    if any(not u.startswith("https://") for _, u in links):
        raise HTTPException(status_code=400, detail="Los enlaces de entrega deben ser https://")
    from routers.bruno_plans_ops import finalize_delivery
    auto = await finalize_delivery(o, user)  # tarjeta → cuenta del cliente, enlaces automáticos, enlace para fijar contraseña (cuenta nueva)
    given = dict(links)
    links = [(k, given.get(k) or auto.get(k)) for k in ("profile_url", "card_url", "store_url") if given.get(k) or auto.get(k)]
    if not links and not auto.get("set_password_url"):
        raise HTTPException(status_code=400, detail="Indica al menos un enlace de entrega (perfil, tarjeta o tienda) o crea primero desde el formulario")
    ts = _now().isoformat()
    await db.service_requests.update_one({"id": order_id}, {"$set": {"delivered_at": ts, "delivered_by": user.id, "delivery": {**dict(links), "note": note, "at": ts, "by": user.id, "set_password_sent": bool(auto.get("set_password_url"))}, "updated_at": ts}})
    await _set_production(order_id, "delivered", user.id, note=note)
    en = o.get("language") == "en"
    p = PLANS[o["plan"]]
    labels = {"profile_url": ("Tu perfil BRUNO", "Your BRUNO profile"), "card_url": ("Tu tarjeta", "Your card"), "store_url": ("Tu tienda en el MALL", "Your MALL store")}
    rows = [("Reference" if en else "Referencia", order_id), ("Plan", p["name"]["en" if en else "es"])] + [(labels[k][1 if en else 0], u) for k, u in links] + ([("Note" if en else "Nota", note)] if note else [])
    prov = o.get("provision") or {}
    if prov.get("username"):
        rows.append(("Your @username" if en else "Tu @usuario", f"@{prov['username']}"))
    deliverables = o.get("deliverables") or []
    if deliverables:
        from services.bruno_common import _signed_url as _signed
        for d in deliverables:
            rows.append((("Printable" if en else "Imprimible") + f" · {d.get('label') or d['name']}", _signed(d, 72 * 3600)))
        dl_token = await _issue_form_token(order_id)
        rows.append(("Download your printables anytime" if en else "Descarga tus imprimibles cuando quieras", f"{_frontend()}/pedido/{order_id}?t={dl_token}"))
    if auto.get("set_password_url"):
        rows.append(("Set your password (7 days)" if en else "Crea tu contraseña (7 días)", auto["set_password_url"]))
        cta = ("Set my password and sign in" if en else "Crear mi contraseña y entrar", auto["set_password_url"])
        intro = ("Everything is ready. We created your BRUNO account with the email you paid with: set your password with the button below, then sign in with your @username." if en else
                 "Todo quedó listo. Creamos tu cuenta BRUNO con el correo con el que pagaste: crea tu contraseña con el botón de abajo y luego entra con tu @usuario.")
    else:
        cta = (("Open" if en else "Abrir") + " " + labels[links[0][0]][1 if en else 0].lower(), links[0][1]) if links else None
        intro = ("Everything is ready. Here are your links; sign in with your usual BRUNO account." if en else "Todo quedó listo. Aquí tienes tus enlaces; entra con tu cuenta BRUNO de siempre.")
    status = await _email_client(o, f"BRUNO · {'Delivered' if en else 'Entregado'} · {order_id[:8]}", "Your order is delivered" if en else "Tu orden está entregada", intro,
                                 rows, cta, "Thank you for trusting BRUNO + OVC." if en else "Gracias por confiar en BRUNO + OVC.", "plan_delivered")
    await _history(order_id, "plan:delivered", user.id, links=dict(links), email=status, set_password=bool(auto.get("set_password_url")))
    return {"ok": True, "production_status": "delivered", "email_status": status, "links": dict(links)}


@router.post("/orders/{order_id}/form")
async def plan_form_submit(order_id: str, body: FormBody, request: Request, t: Optional[str] = None, user: Optional[User] = Depends(get_current_user_optional)):
    """Envío del formulario del plan: queda en la orden (form) y se envía completo a bruno@brunocard.com. Solo órdenes PAGADAS; una sola vez."""
    from routers.bruno_orders import _history, _email_client
    if not _origin_ok(request):
        raise _err("Origen no permitido.", "Origin not allowed.", 403)
    o = await _order_for_form(order_id, t, user)
    if o.get("form_status") == "submitted":
        raise _err("Este formulario ya fue enviado. Si necesitas cambiar algo, escribe a bruno@brunocard.com con tu referencia.", "This form was already submitted. To change something, email bruno@brunocard.com with your reference.", 409)
    if not body.consent:
        raise _err("Debes autorizar el uso de tus datos y materiales para continuar.", "You must authorize the use of your data and materials to continue.")
    f = {"A": _validate_form_a, "B": _validate_form_b, "D": _validate_form_b, "C": _validate_form_c}[o["plan"]](body.form)
    known = {x["public_id"] for x in (o.get("files") or [])}
    store = f["store"] if o["plan"] == "C" else f
    for holder, key in ((f, "photo"), (store, "logo")):
        if holder.get(key) and holder[key] not in known:
            holder[key] = ""
    for p in store.get("products", []):
        if p.get("photo") and p["photo"] not in known:
            p["photo"] = ""
    ts = _now().isoformat()
    name = f.get("full_name") or (f.get("owner") or {}).get("name") or o.get("name")
    kind = {"A": f.get("card_type"), "B": f.get("store_type"), "D": f"{f.get('store_type')} · 3D", "C": f"{f.get('card_type')} + {store.get('store_type')}"}[o["plan"]]
    r = await db.service_requests.find_one_and_update({"id": order_id, "form_status": {"$ne": "submitted"}},
                                                      {"$set": {"form": f, "form_status": "submitted", "form_submitted_at": ts, "form_consent_at": ts, "name": name, "phone": f.get("phone") or (f.get("owner") or {}).get("phone") or "",
                                                                "card_name": f.get("store_name") if o["plan"] in ("B", "D") else f.get("full_name"), "type": f"Plan {o['plan']} · {kind}",
                                                                "language": f["language"], "template": f["template"], "notes": f["notes"], "updated_at": ts}}, projection={"_id": 0})
    if not r:
        raise _err("Este formulario ya fue enviado.", "This form was already submitted.", 409)
    await _history(order_id, "form:submitted", user.id if user else None, products=len(store.get("products", [])))
    o2 = {**o, **(await db.service_requests.find_one({"id": order_id}, {"_id": 0}) or {})}
    status = await _email_form_to_team(o2, f)
    await db.service_requests.update_one({"id": order_id}, {"$set": {"form_email_status": status, "form_email_at": _now().isoformat()}})
    en = f["language"] == "en"
    p = PLANS[o["plan"]]
    await _email_client(o2, f"BRUNO · {'Form received' if en else 'Formulario recibido'} · {order_id[:8]}", "We received your form" if en else "Recibimos tu formulario",
                        ("Thank you. Our team now has everything to create your " + {"A": "card.", "B": "profile and store.", "D": "profile and 3D store.", "C": "profile, B-Cards, 3D store and printables."}[o["plan"]] + " We will email you when it is delivered.") if en else
                        ("Gracias. Nuestro equipo ya tiene todo para crear tu " + {"A": "tarjeta.", "B": "perfil y tu tienda.", "D": "perfil y tu tienda 3D.", "C": "perfil, tus B-Cards, tu tienda 3D y tus imprimibles."}[o["plan"]] + " Te avisaremos por correo cuando esté entregada."),
                        [("Reference" if en else "Referencia", order_id), ("Plan", p["name"]["en" if en else "es"]), ("Status" if en else "Estado", "PAID · form received" if en else "PAGADO · formulario recibido")], None,
                        "You do not need to do anything else for now." if en else "Por ahora no necesitas hacer nada más.", "plan_form_received")
    return {"ok": True, "form_status": "submitted", "email_status": status, "products": len(store.get("products", []))}


# ---------- imprimibles (Plan C): el operador los sube; el cliente los descarga en la app (enlaces firmados) ----------
def _deliverable_view(d: dict, expires_s: int = 900) -> dict:
    from services.bruno_common import _signed_url as _signed
    thumb = None
    if d.get("resource_type") == "image":  # miniatura firmada (320 px) para la vista previa del operador y del cliente
        import cloudinary.utils
        thumb, _ = cloudinary.utils.cloudinary_url(d["public_id"], type="private", sign_url=True, secure=True, width=320, height=320, crop="limit", format="jpg")
    return {"id": d["id"], "label": d.get("label") or d["name"], "name": d["name"], "size": d["size"], "mime": d.get("mime"), "ext": d.get("format") or d["name"].rsplit(".", 1)[-1].lower(),
            "uploaded_at": d.get("uploaded_at"), "url": _signed(d, expires_s), "thumb": thumb}


def _store_deliverable(order_id: str, name: str, ext: str, mime: str, data: bytes) -> dict:
    import cloudinary.uploader
    rtype = "image" if ext in ("png", "jpg") else "raw"
    base = f"deliverable-{uuid.uuid4().hex[:8]}-{name.rsplit('.', 1)[0]}"
    public_id = base if rtype == "image" else f"{base}.{ext}"  # raw: la extensión viaja en el public_id
    res = cloudinary.uploader.upload(data, folder=f"bruno/service-requests/{order_id}/deliverables", public_id=public_id, resource_type=rtype, type="private", overwrite=False, invalidate=False)
    return {"field": "deliverable", "name": name, "mime": mime, "size": len(data), "public_id": res["public_id"], "resource_type": rtype, "format": (res.get("format") or ext) if rtype == "image" else ""}


@router.post("/admin/orders/{order_id}/deliverables")
async def admin_add_deliverable(order_id: str, label: str = "", file: UploadFile = File(...), user: User = Depends(get_current_user)):
    """Equipo: sube un imprimible (PDF, PNG, JPG o ZIP · máx. 20 MB) a una orden pagada. Queda privado; el cliente lo descarga con enlace firmado."""
    from routers.bruno_orders import _get_order, _history
    if not is_staff(user):
        raise HTTPException(status_code=403, detail="Solo el equipo autorizado")
    o = await _get_order(order_id)
    if o.get("flow") != "plan" or o.get("payment_status") != "paid":
        raise HTTPException(status_code=402, detail="Solo órdenes de plan con pago confirmado")
    if o.get("production_status") == "cancelled":
        raise HTTPException(status_code=409, detail="Esta orden está cancelada")
    if len(o.get("deliverables") or []) >= 12:
        raise HTTPException(status_code=400, detail="Máximo 12 archivos por orden")
    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="Archivo vacío")
    if len(data) > MAX_DELIVERABLE:
        raise HTTPException(status_code=400, detail="Máximo 20 MB por archivo")
    ext = DELIVERABLE_TYPES.get((file.content_type or "").lower())
    if not ext or not any(data.startswith(m) for m in DELIVERABLE_MAGIC[ext]):
        raise HTTPException(status_code=400, detail="Formato no permitido: usa PDF, PNG, JPG o ZIP")
    safe = re.sub(r"[^A-Za-z0-9._-]", "_", os.path.basename(file.filename or f"imprimible.{ext}"))[:80]
    try:
        stored = await asyncio.to_thread(_store_deliverable, order_id, safe, ext, file.content_type, data)
    except Exception as e:  # noqa: BLE001  (archivo dañado o rechazado por el almacenamiento)
        logger.warning("deliverable upload failed: %s", e)
        raise HTTPException(status_code=400, detail="No se pudo guardar el archivo: comprueba que no esté dañado e inténtalo de nuevo")
    item = {**stored, "id": str(uuid.uuid4()), "label": _clean(label, 80) or safe, "uploaded_at": _now().isoformat(), "by": user.id}
    await db.service_requests.update_one({"id": order_id}, {"$push": {"deliverables": item}, "$set": {"updated_at": _now().isoformat()}})
    await _history(order_id, "deliverable:added", user.id, name=safe, size=len(data))
    return {"ok": True, "deliverable": _deliverable_view(item)}


@router.delete("/admin/orders/{order_id}/deliverables/{item_id}")
async def admin_remove_deliverable(order_id: str, item_id: str, user: User = Depends(get_current_user)):
    """Equipo: quita un imprimible subido por error (solo ese archivo, por acción explícita)."""
    from routers.bruno_orders import _get_order, _history
    if not is_staff(user):
        raise HTTPException(status_code=403, detail="Solo el equipo autorizado")
    o = await _get_order(order_id)
    item = next((d for d in (o.get("deliverables") or []) if d.get("id") == item_id), None)
    if not item:
        raise HTTPException(status_code=404, detail="Archivo no encontrado")
    await db.service_requests.update_one({"id": order_id}, {"$pull": {"deliverables": {"id": item_id}}})
    try:
        import cloudinary.uploader
        await asyncio.to_thread(cloudinary.uploader.destroy, item["public_id"], resource_type=item["resource_type"], type="private", invalidate=True)
    except Exception as e:  # noqa: BLE001
        logger.warning("deliverable destroy failed: %s", e)
    await _history(order_id, "deliverable:removed", user.id, name=item["name"])
    return {"ok": True}


@router.get("/orders/{order_id}/deliverables")
async def deliverables_list(order_id: str, t: Optional[str] = None, user: Optional[User] = Depends(get_current_user_optional)):
    """Cliente (enlace personal o sesión del pagador) o equipo: imprimibles con enlaces firmados de 15 minutos."""
    from routers.bruno_orders import _get_order
    o = await _get_order(order_id)
    await form_access(o, t, user)
    return {"order_id": o["id"], "plan": o["plan"], "production_status": o.get("production_status"), "delivered_at": o.get("delivered_at"), "expires_in": 900,
            "items": [_deliverable_view(d) for d in (o.get("deliverables") or [])]}


@router.get("/username-check")
async def plan_username_check(request: Request, u: str):
    """Disponibilidad del @usuario deseado (mismas reglas que la identidad BRUNO; público, limitado)."""
    from utils import handles
    from routers.sso import rate_limit
    rate_limit(request, "plan_username_check", 60)
    return await handles.check_username(u)
