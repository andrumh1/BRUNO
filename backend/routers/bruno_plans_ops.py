"""Planes $30 · Fase 3: operadores («operador» por correo) y creación asistida desde el formulario (perfil + tarjeta A / tienda B + productos).
Cuenta del cliente: se reutiliza si el correo ya existe; si no, se crea y el cliente fija su contraseña con un enlace que llega en el correo de entrega."""
import asyncio
import hashlib
import logging
import re
import secrets
import uuid
from datetime import timedelta
from typing import Optional
from urllib.parse import urlparse

import cloudinary.uploader
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from models.user import User
from services.bruno_common import RECIPIENT, _clean, _now, _signed_url, is_staff
from utils.database import db
from utils.security import get_current_user, get_password_hash

logger = logging.getLogger("bruno.plans.ops")
router = APIRouter(prefix="/bruno-service/plans", tags=["bruno-plans-ops"])

CARD_TYPE = {"personal": "personal", "negocio": "negocio", "mascota": "mascotas", "guardian": "guardian", "cv": "curriculum"}  # valores del editor (lib/cardDesign.js CARD_TYPES)
STORE_KIND = {"products": "products", "services": "services", "restaurant": "restaurant", "rentals": "rentals"}
STORE_CATEGORY = {"restaurant": "food", "services": "services"}
LISTING_TYPE = {"products": "product", "services": "service", "restaurant": "dish", "rentals": "rental"}
PAY_MAP = {"stripe": "bruno", "octo": "bruno", "cash": "cash", "transfer": "transfer", "nequi": "nequi_daviplata", "daviplata": "nequi_daviplata", "paypal": "paypal"}
SOCIAL = (("instagram.com", "instagram"), ("facebook.com", "facebook"), ("tiktok.com", "tiktok"), ("youtube.com", "youtube"), ("youtu.be", "youtube"), ("linkedin.com", "linkedin"), ("x.com", "twitter"), ("twitter.com", "twitter"), ("wa.me", "whatsapp"), ("whatsapp.com", "whatsapp"), ("t.me", "telegram"), ("spotify.com", "spotify"), ("pinterest.", "pinterest"), ("threads.net", "threads"), ("snapchat.com", "snapchat"), ("twitch.tv", "twitch"), ("github.com", "github"), ("behance.net", "behance"))
SET_PASSWORD_DAYS = 7


def _staff(user: User):
    if not is_staff(user):
        raise HTTPException(status_code=403, detail="Solo el equipo autorizado")


def _frontend() -> str:
    import os
    return (os.environ.get("FRONTEND_URL") or "").strip('"').rstrip("/")


# ---------- cuenta del cliente ----------
async def _username_for(desired: str, name: str, email: str) -> str:
    from utils import handles
    h = handles.normalize_username(desired or "")
    if h and (await handles.check_username(h, email=email)).get("available"):
        return h
    for seed in (name, email.split("@")[0]):
        for s in await handles.suggest_usernames(seed or "", 3):
            if (await handles.check_username(s, email=email)).get("available"):
                return s
    return f"bruno{secrets.token_hex(3)}"


async def ensure_customer(email: str, name: str, desired_username: str = "", language: str = "es") -> dict:
    """Devuelve {id, created, username}. Nunca duplica: un correo = una cuenta (sin distinguir mayúsculas)."""
    email = (email or "").strip().lower()
    existing = await db.users.find_one({"email": {"$regex": f"^{re.escape(email)}$", "$options": "i"}}, {"_id": 0, "id": 1, "username": 1, "name": 1})
    if existing:
        return {"id": existing["id"], "created": False, "username": existing.get("username"), "name": existing.get("name")}
    username = await _username_for(desired_username, name, email)
    user = User(email=email, name=_clean(name, 120) or email.split("@")[0])
    doc = user.model_dump()
    doc["created_at"] = doc["created_at"].isoformat()
    doc.update({"hashed_password": get_password_hash(secrets.token_urlsafe(24)), "email_verified": False, "username": username, "username_set_at": _now().isoformat(), "email_login_disabled": True,
                "language": "en" if language == "en" else "es", "created_via": "plan_order", "must_set_password": True})
    await db.users.insert_one(dict(doc))
    await db.user_profiles.update_one({"user_id": doc["id"]}, {"$set": {"username": username}}, upsert=True)
    try:
        from services.official_account import welcome_new_user
        await welcome_new_user(doc["id"], doc.get("name") or "")
    except Exception as e:  # noqa: BLE001
        logger.warning("welcome for plan customer failed: %s", e)
    return {"id": doc["id"], "created": True, "username": username, "name": doc["name"]}


async def set_password_link(user_id: str, email: str) -> Optional[str]:
    """Enlace para fijar la contraseña (mismo flujo de restablecer, 7 días). Solo para cuentas creadas por el plan."""
    raw = secrets.token_urlsafe(32)
    await db.password_reset_tokens.insert_one({"email": email, "ip": "plan", "created_at": _now().isoformat(), "user_id": user_id, "token_hash": hashlib.sha256(raw.encode()).hexdigest(),
                                               "expires_at": (_now() + timedelta(days=SET_PASSWORD_DAYS)).isoformat(), "used": False, "kind": "plan_set_password"})
    return f"{_frontend()}/reset-password?token={raw}"


# ---------- archivos privados del formulario → públicos del cliente ----------
def _publish_file(f: dict, folder: str) -> Optional[str]:
    try:
        res = cloudinary.uploader.upload(_signed_url(f, 600), folder=folder, resource_type="image", transformation=[{"quality": "auto:good"}])
        return res.get("secure_url")
    except Exception as e:  # noqa: BLE001
        logger.warning("publish private file failed: %s", e)
        return None


async def _public_url(o: dict, public_id: Optional[str], folder: str) -> Optional[str]:
    if not public_id:
        return None
    f = next((x for x in (o.get("files") or []) if x.get("public_id") == public_id), None)
    return await asyncio.to_thread(_publish_file, f, folder) if f else None


def _social(links: list) -> list:
    out = []
    for l in links or []:
        url = (l.get("url") or "").strip()
        if not url:
            continue
        if not url.startswith(("http://", "https://")):
            url = "https://" + url
        host = (urlparse(url).hostname or "").lower().removeprefix("www.")
        kind = next((k for dom, k in SOCIAL if dom in host), "website")
        out.append({"type": kind, "label": (l.get("label") or kind).strip()[:40], "url": url[:500]})
    return out


# ---------- creación ----------
async def _create_card_a(o: dict, f: dict, operator: User, customer: dict) -> str:
    from routers.cards import Card, DESIGN_VERSION
    from utils.card_design import DEFAULT_DESIGN, PRESETS, _deep_merge, ensure_design
    from utils.premium_templates import is_premium
    avatar = await _public_url(o, f.get("photo"), f"bruno/cards/{customer['id']}")
    contact = {"email": f.get("email") or o["email"], "phone": f.get("phone") or None}
    card = Card(user_id=operator.id, card_type=CARD_TYPE.get(f.get("card_type"), "personal"), title=f["full_name"], subtitle=None, description=(f.get("notes") or "")[:500] if f.get("card_type") != "negocio" else None,
                avatar_url=avatar, social_links=_social(f.get("links")), contact_info=contact, is_public=False, is_draft=True, show_in_feed=False, background_color=f.get("accent") or "#FF6B35")
    doc = card.model_dump()
    doc["created_at"], doc["updated_at"] = doc["created_at"].isoformat(), doc["updated_at"].isoformat()
    preset = f.get("template") if f.get("template") in PRESETS and not is_premium(f.get("template")) else "classic"
    design = _deep_merge(DEFAULT_DESIGN, PRESETS.get(preset, {}))
    if f.get("accent"):
        design.setdefault("colors", {})["accent"] = f["accent"]
    design["version"] = DESIGN_VERSION
    doc["card_design"] = design
    doc, _ = ensure_design(doc)
    doc.update({"card_design_version": DESIGN_VERSION, "production_hidden": True, "service_order_id": o["id"], "plan_customer_id": customer["id"]})
    await db.cards.insert_one(dict(doc))
    return doc["id"]


async def _create_store_b(o: dict, f: dict, customer: dict) -> tuple:
    from routers.mall import _slug, _unique_handle
    from services import mall as M
    from routers.bruno_plans import PLANS
    kind = STORE_KIND.get(f.get("store_type"), "products")
    logo = await _public_url(o, f.get("logo"), f"bruno/mall/{customer['id']}")
    slug = _slug(f["store_name"])
    if await db.mall_stores.find_one({"slug": slug, "status": {"$ne": "deleted"}}, {"_id": 0, "id": 1}):
        slug = f"{slug}-{uuid.uuid4().hex[:4]}"
    fallback = re.sub(r"[^a-z0-9._]", "", slug.replace("-", "."))[:30] or f"tienda{uuid.uuid4().hex[:4]}"
    handle = await _unique_handle(M.validate_handle(None, fallback if len(fallback) >= 3 else f"tienda.{fallback}"))
    pays = sorted({PAY_MAP[p] for p in (f.get("payment_inside") or []) + (f.get("payment_outside") or []) if p in PAY_MAP})
    mine = await db.mall_stores.count_documents({"owner_id": customer["id"], "status": {"$ne": "deleted"}})
    ts = _now().isoformat()
    store = {"id": str(uuid.uuid4()), "owner_id": customer["id"], "owner_name": customer.get("name") or f["owner"]["name"], "name": f["store_name"], "slug": slug, "handle": handle,
             "description": f.get("store_description") or None, "logo_url": logo, "banner_url": None, "kind": kind, "category": STORE_CATEGORY.get(kind, "other"),
             "location_city": None, "location_country": "Colombia" if o.get("market") == "CO" else None, "location": None, "address": f.get("address") or None, "show_on_map": False, "geo": None,
             "contact": {"phone": f["owner"].get("phone") or None, "email": f["owner"].get("email") or o["email"]}, "payment_methods": pays or ["bruno"],
             "design": M.validate_design({"preset": f.get("template") or "classic", "accent": f.get("accent") or "#FF6A00"}), "collections": [], "featured_ids": [],
             "is_confirmed": False, "confirmation": {"status": "none"}, "followers_count": 0, "status": "active", "free": mine == 0, "fee_paid": True, "fee_minor": 0,
             "plan_order_id": o["id"], "store_3d": bool(PLANS.get(o.get("plan"), {}).get("store_3d")), "is_test": False, "created_at": ts, "updated_at": ts}
    if kind == "services":
        store["delivery_coverage"] = f.get("coverage_zone") or None
    if kind == "restaurant":
        store.update({"delivery_enabled": bool(f.get("coverage_zone")), "delivery_coverage": f.get("coverage_zone") or None, "pickup_enabled": True})
    await db.mall_stores.insert_one(dict(store))
    lt = LISTING_TYPE[kind]
    currency = "COP" if o.get("market") == "CO" else "USD"
    ids = []
    for p in (f.get("products") or [])[:20]:
        img = await _public_url(o, p.get("photo"), f"bruno/mall/{customer['id']}")
        doc = {"id": str(uuid.uuid4()), "seller_id": customer["id"], "seller_name": store["owner_name"], "title": p["name"][:120], "description": (p.get("description") or p["name"])[:2000], "price": float(p["price"]), "currency": currency,
               "category": store["category"], "subcategory": (p.get("category") or None), "images": [img] if img else [], "listing_type": lt, "store_id": store["id"], "collection_id": None,
               "stock": None, "condition": "new", "shipping_available": False, "chat_delivery": True, "price_from": lt == "service", "coverage_zone": f.get("coverage_zone") if lt == "service" else None, "eta": "A convenir" if lt == "service" else None,
               "rental_period": "day" if lt == "rental" else None, "deposit": None, "availability": None, "prep_minutes": 20 if lt == "dish" else None, "available_today": True if lt == "dish" else None, "ingredients": None,
               "tags": [], "is_test": False, "status": "active", "views": 0, "favorites": 0, "plan_order_id": o["id"], "created_at": ts, "updated_at": ts}
        await db.marketplace_products.insert_one(dict(doc))
        ids.append(doc["id"])
    return store["id"], handle, ids


@router.post("/orders/{order_id}/provision")
async def provision(order_id: str, user: User = Depends(get_current_user)):
    """Operador: crea desde el formulario. A: cuenta del cliente + tarjeta (en borrador del operador, se transfiere al entregar). B: cuenta + tienda activa + hasta 20 productos. C: ambas cosas."""
    from routers.bruno_orders import _get_order, _history, _set_production
    _staff(user)
    o = await _get_order(order_id)
    if o.get("flow") != "plan":
        raise HTTPException(status_code=400, detail="Solo para órdenes de planes de servicio")
    if o.get("payment_status") != "paid":
        raise HTTPException(status_code=402, detail="La orden aún no tiene el pago confirmado")
    if o.get("form_status") != "submitted" or not o.get("form"):
        raise HTTPException(status_code=409, detail="El cliente aún no ha enviado el formulario")
    if o.get("provision"):
        return {"ok": True, "already": True, "provision": o["provision"]}
    if o.get("production_status") in ("delivered", "cancelled"):
        raise HTTPException(status_code=409, detail="Esta orden ya está cerrada")
    f = o["form"]
    lock = await db.service_requests.find_one_and_update({"id": order_id, "provision": None, "provisioning": {"$ne": True}}, {"$set": {"provisioning": True}})
    if not lock:
        raise HTTPException(status_code=409, detail="La creación ya está en curso")
    try:
        if o["plan"] == "A":
            customer = await ensure_customer(f.get("email") or o["email"], f.get("full_name") or o.get("name"), f.get("username") or "", f.get("language") or o.get("language") or "es")
            card_id = await _create_card_a(o, f, user, customer)
            prov = {"kind": "card", "customer_id": customer["id"], "username": customer.get("username"), "created_account": customer["created"], "card_id": card_id, "at": _now().isoformat(), "by": user.id}
        elif o["plan"] == "C":
            customer = await ensure_customer(f.get("email") or o["email"], f.get("full_name") or o.get("name"), f.get("username") or "", f.get("language") or o.get("language") or "es")
            card_id = await _create_card_a(o, f, user, customer)
            store_id, handle, ids = await _create_store_b(o, {**f["store"], "owner": {"name": f["full_name"], "email": f["email"], "phone": f.get("phone")}, "template": f.get("template"), "accent": f.get("accent")}, customer)
            prov = {"kind": "bundle", "customer_id": customer["id"], "username": customer.get("username"), "created_account": customer["created"], "card_id": card_id, "store_id": store_id, "store_handle": handle, "product_ids": ids, "products": len(ids), "at": _now().isoformat(), "by": user.id}
        else:
            customer = await ensure_customer(f["owner"].get("email") or o["email"], f["owner"].get("name") or o.get("name"), "", f.get("language") or o.get("language") or "es")
            store_id, handle, ids = await _create_store_b(o, f, customer)
            prov = {"kind": "store", "customer_id": customer["id"], "username": customer.get("username"), "created_account": customer["created"], "store_id": store_id, "store_handle": handle, "product_ids": ids, "products": len(ids), "at": _now().isoformat(), "by": user.id}
    except Exception:
        await db.service_requests.update_one({"id": order_id}, {"$unset": {"provisioning": ""}})
        raise
    await db.service_requests.update_one({"id": order_id}, {"$set": {"provision": prov, "user_id": customer["id"], **({"card_id": prov["card_id"]} if prov.get("card_id") else {})}, "$unset": {"provisioning": ""}})
    await _history(order_id, "plan:provisioned", user.id, **{k: v for k, v in prov.items() if k not in ("at", "by", "product_ids")})
    if o.get("production_status") == "paid":
        await _set_production(order_id, "in_preparation", user.id)
    return {"ok": True, "already": False, "provision": prov}


async def finalize_delivery(o: dict, operator: User) -> dict:
    """Al marcar ENTREGADO: la tarjeta pasa a la cuenta del cliente (publicada) y se arman los enlaces + enlace para fijar contraseña si la cuenta es nueva."""
    prov = o.get("provision") or {}
    out = {}
    if prov.get("kind") in ("card", "bundle") and prov.get("card_id"):
        ts = _now().isoformat()
        await db.cards.update_one({"id": prov["card_id"]}, {"$set": {"user_id": prov["customer_id"], "is_draft": False, "is_public": True, "show_in_feed": True, "updated_at": ts, "delivered_from_order": o["id"]}, "$unset": {"production_hidden": ""}})
        try:
            from utils import search_sync
            await search_sync.index_card(await db.cards.find_one({"id": prov["card_id"]}, {"_id": 0}))
        except Exception:  # noqa: BLE001
            pass
        out["card_url"] = f"{_frontend()}/c/{prov['card_id']}"
    if prov.get("kind") in ("store", "bundle") and prov.get("store_handle"):
        out["store_url"] = f"{_frontend()}/mall/store/{prov['store_handle']}"
    if prov.get("username"):
        out["profile_url"] = f"{_frontend()}/u/{prov['username']}"
    if prov.get("created_account") and prov.get("customer_id"):
        u = await db.users.find_one({"id": prov["customer_id"]}, {"_id": 0, "email": 1})
        if u:
            out["set_password_url"] = await set_password_link(prov["customer_id"], u["email"])
    return out


# ---------- operadores ----------
class StaffBody(BaseModel):
    email: str
    role: str  # operador | produccion | personal (quitar)


@router.get("/staff")
async def list_staff(user: User = Depends(get_current_user)):
    from routers.bruno_plans import _admin
    _admin(user)
    rows = await db.users.find({"role": {"$in": ["operador", "produccion"]}}, {"_id": 0, "id": 1, "email": 1, "name": 1, "username": 1, "role": 1}).sort("email", 1).to_list(200)
    return {"staff": rows}


@router.post("/staff")
async def set_staff(body: StaffBody, user: User = Depends(get_current_user)):
    """Solo administradores: asigna el rol «operador» (o «produccion») por correo a una cuenta BRUNO normal, o lo retira («personal»)."""
    from routers.bruno_plans import _admin
    _admin(user)
    if body.role not in ("operador", "produccion", "personal"):
        raise HTTPException(status_code=400, detail="Rol inválido")
    email = body.email.strip().lower()
    target = await db.users.find_one({"email": {"$regex": f"^{re.escape(email)}$", "$options": "i"}}, {"_id": 0, "id": 1, "role": 1, "email": 1, "name": 1, "username": 1})
    if not target:
        raise HTTPException(status_code=404, detail="No hay una cuenta BRUNO con ese correo. La persona debe crear primero su cuenta normal.")
    if target.get("role") in ("admin", "superadmin", "super_admin"):
        raise HTTPException(status_code=409, detail="No se modifica el rol de un administrador")
    await db.users.update_one({"id": target["id"]}, {"$set": {"role": body.role}})
    await db.staff_audit.insert_one({"at": _now().isoformat(), "by": user.id, "target": target["id"], "role": body.role})
    return {"ok": True, "user": {**target, "role": body.role}}


# ---------- recordatorio de formulario (24 h) ----------
REMINDER_HOURS = 24


async def hourly_form_reminders() -> int:
    """Órdenes PAGADAS con formulario pendiente desde hace ≥24 h y sin recordatorio: se reenvía el enlace personal por correo (una sola vez)."""
    from routers.bruno_orders import _email_client
    from routers.bruno_plans import PLANS, _issue_form_token, form_url
    cutoff = (_now() - timedelta(hours=REMINDER_HOURS)).isoformat()
    rows = await db.service_requests.find({"flow": "plan", "payment_status": "paid", "form_status": {"$ne": "submitted"}, "production_status": {"$nin": ["cancelled", "delivered"]}, "payment_confirmed_at": {"$lt": cutoff}, "form_reminder_at": None}, {"_id": 0}).to_list(100)
    n = 0
    for o in rows:
        r = await db.service_requests.find_one_and_update({"id": o["id"], "form_reminder_at": None}, {"$set": {"form_reminder_at": _now().isoformat()}})
        if not r:
            continue
        token = await _issue_form_token(o["id"])
        en, p = o.get("language") == "en", PLANS[o["plan"]]
        status = await _email_client(o, f"BRUNO · {'Reminder: complete your form' if en else 'Recordatorio: completa tu formulario'} · {o['id'][:8]}", "Your order is waiting for your form" if en else "Tu orden espera tu formulario",
                                     ("Your payment is confirmed, but we still need your information to start creating. It takes 5 minutes." if en else "Tu pago está confirmado, pero aún nos falta tu información para empezar a crear. Te toma 5 minutos."),
                                     [("Reference" if en else "Referencia", o["id"]), ("Plan", p["name"]["en" if en else "es"]), ("Status" if en else "Estado", "PAID · form pending" if en else "PAGADO · formulario pendiente")],
                                     ("Complete my form" if en else "Completar mi formulario", form_url(o["id"], token)), "If you already sent it, ignore this email." if en else "Si ya lo enviaste, ignora este correo.", "plan_form_reminder")
        await db.service_requests.update_one({"id": o["id"]}, {"$push": {"history": {"at": _now().isoformat(), "action": "plan:form_reminder", "email": status}}})
        n += 1
    if n:
        logger.info("plan form reminders sent: %s", n)
    return n


__all__ = ["router", "finalize_delivery", "hourly_form_reminders", "ensure_customer", "RECIPIENT"]
