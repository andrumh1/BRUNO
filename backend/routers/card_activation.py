"""Tarifario y activación de tarjetas (Sección 1): pago único de US$5 (Stripe) o 500 Octo Oro por cada nueva tarjeta de Evento, Invitación,
Empresa, Oferta laboral, Búsqueda de personal, Solicitud de servicio y Antesala. El servidor calcula y valida el precio; la activación
(derecho de publicación por tarjeta) es idempotente y se registra como pedido en /admin/pedidos. Negocio conserva su configuración comercial."""
import logging
import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from models.user import User
from utils.database import db
from utils.security import get_current_user, get_current_user_optional
from utils import features as FEAT
from utils.subcards_catalog import types_with_subcards
from routers.bruno_packages import is_admin
from routers.bruno_orders import _notify_user, _provider_ready
from services import octo as O

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/card-activation", tags=["card-activation"])

PAID_TYPES = ("evento", "invitacion", "empresarial", "oferta_trabajo", "busqueda_personal", "solicitud_servicio", "antesala")
DEFAULT_PRICING = {"usd_minor": 500, "octo_a": 500, "local": {"CO": {"currency": "COP", **{t: 20000 for t in PAID_TYPES}, "invitacion": 120000, "evento": 80000}},
                   # Tarifa propia por tipo (sobre la base). Invitación: US$30 con envíos ilimitados a invitados y plantillas de invitación exclusivas.
                   "types": {"invitacion": {"usd_minor": 3000, "octo_a": 3000},
                             # Evento: US$20 con plantillas dinámicas propias de eventos, acomodo libre y publicación en Feed, B-Map y B-Mall
                             "evento": {"usd_minor": 2000, "octo_a": 2000}}}
LEGACY_EVENT_PRICES = ({"US": 9.99, "CO": 39900}, {"US": 3.99, "CO": 15900})

# Catálogo «Crear tarjeta»: qué incluye cada tipo (plantilla base + subtarjetas incluidas), su precio y a dónde lleva
TYPE_CATALOG = [
    {"id": "personal", "name": {"es": "Personal", "en": "Personal"}, "desc": {"es": "Tu presentación, contacto y redes en un enlace y QR.", "en": "Your intro, contact and social links in one link and QR."}, "paid": False, "route": "builder"},
    {"id": "negocio", "name": {"es": "Negocio", "en": "Business"}, "desc": {"es": "Catálogo, promociones, fidelidad y tienda MALL.", "en": "Catalog, promotions, loyalty and MALL store."}, "paid": False, "route": "builder", "note": {"es": "Usa su configuración comercial actual", "en": "Uses its current commercial setup"}},
    {"id": "empresarial", "name": {"es": "Empresa", "en": "Company"}, "desc": {"es": "Identidad, servicios, sucursales, equipo y credenciales.", "en": "Identity, services, branches, team and credentials."}, "paid": True, "route": "builder"},
    {"id": "evento", "name": {"es": "Evento", "en": "Event"}, "desc": {"es": "Fecha, lugar, entradas QR, agenda y álbum colaborativo.", "en": "Date, venue, QR tickets, schedule and collaborative album."}, "paid": True, "route": "builder"},
    {"id": "invitacion", "name": {"es": "Invitación", "en": "Invitation"}, "desc": {"es": "Ocasión, confirmación, pase QR, menú y mesa.", "en": "Occasion, RSVP, QR pass, menu and seating."}, "paid": True, "route": "builder"},
    {"id": "oferta_trabajo", "name": {"es": "Oferta laboral", "en": "Job offer"}, "desc": {"es": "Puesto, requisitos, condiciones y postulación.", "en": "Role, requirements, terms and application."}, "paid": True, "route": "builder"},
    {"id": "busqueda_personal", "name": {"es": "Búsqueda de personal", "en": "Hiring call"}, "desc": {"es": "Perfiles, cupos, bolsa de talento y entrevistas.", "en": "Profiles, openings, talent pool and interviews."}, "paid": True, "route": "builder"},
    {"id": "solicitud_servicio", "name": {"es": "Solicitud de servicio", "en": "Service request"}, "desc": {"es": "Alcance, fotos, presupuesto y cotizaciones.", "en": "Scope, photos, budget and quotes."}, "paid": True, "route": "builder"},
    {"id": "servicios", "name": {"es": "Servicios", "en": "Services"}, "desc": {"es": "Lo que ofreces, con contacto directo.", "en": "What you offer, with direct contact."}, "paid": False, "route": "builder"},
    {"id": "lugares", "name": {"es": "Lugares", "en": "Places"}, "desc": {"es": "Un sitio, su mapa y cómo llegar.", "en": "A place, its map and directions."}, "paid": False, "route": "builder"},
    {"id": "curriculum", "name": {"es": "Currículum", "en": "Résumé"}, "desc": {"es": "Experiencia, estudios y habilidades.", "en": "Experience, education and skills."}, "paid": False, "route": "builder"},
    {"id": "guardian", "name": {"es": "Guardián", "en": "Guardian"}, "desc": {"es": "Contactos de emergencia y datos clave.", "en": "Emergency contacts and key data."}, "paid": False, "route": "builder"},
    {"id": "mascotas", "name": {"es": "Mascotas", "en": "Pets"}, "desc": {"es": "Tu mascota, su dueño y su veterinario.", "en": "Your pet, its owner and its vet."}, "paid": False, "route": "builder"},
    {"id": "antesala", "name": {"es": "Antesala", "en": "Antesala"}, "desc": {"es": "Varias tarjetas BRUNO en un solo enlace y QR.", "en": "Several BRUNO cards in one link and QR."}, "paid": True, "route": "antesala", "feature": "antesala"},
]


def _now():
    return datetime.now(timezone.utc)


def _price_label(amount, currency: str) -> str:
    return f"COP ${int(amount):,}".replace(",", ".") if currency == "COP" else f"US${amount:,.2f}"


async def get_pricing() -> dict:
    doc = await db.commerce_settings.find_one({"_id": "card_pricing"}, {"_id": 0})
    if not doc:
        doc = {**DEFAULT_PRICING, "updated_at": _now().isoformat(), "history": []}
        await db.commerce_settings.update_one({"_id": "card_pricing"}, {"$setOnInsert": doc}, upsert=True)
    for t, v in DEFAULT_PRICING["types"].items():  # tarifas por tipo que aún no estén guardadas
        doc.setdefault("types", {}).setdefault(t, dict(v))
    for mk, defaults in DEFAULT_PRICING["local"].items():  # tipos sin tarifa local configurada heredan la tarifa base (admin puede ajustarla)
        doc.setdefault("local", {}).setdefault(mk, {"currency": defaults["currency"]})
        for k, v in defaults.items():
            doc["local"][mk].setdefault(k, v)
    return doc


def price_for(pricing: dict, card_type: str, market: str = "US") -> dict:
    """Precio validado en servidor para un tipo y mercado. `local` solo cuando existe tarifa aprobada en esa moneda."""
    paid = card_type in PAID_TYPES
    local = (pricing.get("local") or {}).get(market) or {}
    loc_amount = local.get(card_type) if paid else None
    own = (pricing.get("types") or {}).get(card_type) or {}
    usd, octo = int(own.get("usd_minor") or pricing["usd_minor"]), int(own.get("octo_a") or pricing["octo_a"])
    return {"paid": paid, "usd_minor": usd if paid else 0, "usd_label": _price_label(usd / 100, "USD") if paid else None,
            "octo_a": octo if paid else 0,
            "local": {"currency": local.get("currency"), "amount": loc_amount, "label": _price_label(loc_amount, local.get("currency"))} if loc_amount else None}


# ───────────────────────── derechos (entitlements) ─────────────────────────
async def ensure_indexes():
    await db.card_entitlements.create_index("card_id")
    await db.card_entitlements.create_index([("user_id", 1), ("created_at", -1)])


async def entitlement_of(card_id: str) -> Optional[dict]:
    return await db.card_entitlements.find_one({"card_id": card_id, "status": "active"}, {"_id": 0})


async def requires_activation(card: dict) -> bool:
    """¿Esta tarjeta necesita el pago de US$5 antes de publicarse? Solo con el interruptor encendido, tipo de pago y sin derecho previo."""
    if not card or card.get("card_type") not in PAID_TYPES or not await FEAT.is_on("paid_cards"):
        return False
    return not await entitlement_of(card["id"])


async def grant_entitlement(*, user_id: str, card_id: str, card_type: str, paid_via: str, ledger_id: Optional[str], amount_minor: int, currency: str, octo_a: int = 0, template_id: Optional[str] = None, market: str = "US", channel_tx_id: Optional[str] = None) -> dict:
    """Idempotente: un derecho activo por tarjeta, concedido por la capa única (services/entitlements). Registra el pedido en /admin/pedidos y avisa al dueño."""
    from services import entitlements as ENT
    existing = await entitlement_of(card_id)
    if existing:
        return existing
    ts = _now().isoformat()
    channel = ENT.PAID_VIA_TO_CHANNEL.get(paid_via, "legacy")
    res = await ENT.grant(user_id=user_id, product="card_activation", target_kind="card", target_id=card_id, option=card_type, channel=channel, channel_tx_id=channel_tx_id,
                          ledger_id=ledger_id, amount_minor=amount_minor, currency=currency, meta={"market": market, "template_id": template_id, "octo_a": octo_a},
                          legacy_extra={"currency": currency, "octo_a": octo_a, "market": market, "template_id": template_id, "legacy_paid_via": paid_via if paid_via not in ENT.PAID_VIA_TO_CHANNEL else None})
    ent = res["legacy"] or res["entitlement"]
    if not res["created"]:
        return ent
    if paid_via != "legacy":
        u = await db.users.find_one({"id": user_id}, {"_id": 0, "name": 1, "email": 1, "username": 1})
        card = await db.cards.find_one({"id": card_id}, {"_id": 0, "title": 1, "card_design": 1}) or {}
        tname = next((t["name"]["es"] for t in TYPE_CATALOG if t["id"] == card_type), card_type)
        subs = await db.subcards.find({"card_id": card_id}, {"_id": 0, "kind": 1}).to_list(50)
        order = {"id": str(uuid.uuid4()), "created_at": ts, "updated_at": ts, "flow": "card_activation", "plan": None, "market": market, "language": "es", "currency": currency.upper(), "amount": amount_minor / 100 if currency.lower() == "usd" else amount_minor,
                 "type": card_type, "type_label": tname, "name": (u or {}).get("name") or (u or {}).get("username") or "usuario", "email": (u or {}).get("email") or "", "user_id": user_id, "card_id": card_id, "card_name": card.get("title") or "",
                 "template": (card.get("card_design") or {}).get("preset") or "", "premium_template": template_id, "subcards": sorted({s["kind"] for s in subs}), "payment_status": "paid", "payment_provider": "octo" if paid_via == "octo_a" else paid_via,
                 "octo_a": octo_a, "ledger_id": ledger_id, "entitlement_id": ent["id"], "production_status": "delivered", "delivered_at": ts, "files": [], "history": [{"at": ts, "action": "activation:paid", "provider": paid_via}]}
        await db.service_requests.insert_one(order)
        try:
            await _notify_user(user_id, "card_activation", f"Tu tarjeta «{card.get('title') or tname}» está activada: ya puedes publicarla y compartirla.", order["id"], f"/cards/{card_id}/edit?activated=1", "Tarjeta activada")
        except Exception:
            pass
    return ent


async def grandfather_existing() -> int:
    """Migración idempotente: toda tarjeta de un tipo que ahora es de pago y ya estaba publicada conserva su derecho sin pagar."""
    n = 0
    async for c in db.cards.find({"card_type": {"$in": list(PAID_TYPES)}, "is_draft": {"$ne": True}}, {"_id": 0, "id": 1, "user_id": 1, "card_type": 1}):
        if not await entitlement_of(c["id"]):
            await grant_entitlement(user_id=c["user_id"], card_id=c["id"], card_type=c["card_type"], paid_via="legacy", ledger_id=None, amount_minor=0, currency="usd")
            n += 1
    return n


async def migrate_event_prices() -> bool:
    """Evento: US$5 / COP 20.000 en los ajustes del módulo de eventos (conserva historial); solo con el interruptor encendido."""
    if not await FEAT.is_on("paid_cards"):
        return False
    s = await db.commerce_settings.find_one({"_id": "smart_cards"}, {"activation": 1})
    if not s:
        return False
    cur = (s.get("activation") or {}).get("prices") or {}
    target = {"US": 5.0, "CO": 20000}
    if cur == target:
        return False
    ts = _now().isoformat()
    await db.commerce_settings.update_one({"_id": "smart_cards"}, {"$set": {"activation.prices": target, "activation.payments_enabled": True, "activation.label": {"es": "Activación única de tarjeta de evento (US$5 · COP 20.000)", "en": "One-time event card activation (US$5 · COP 20,000)"}, "updated_at": ts},
                                                                     "$push": {"history": {"at": ts, "by": "system:ultraprompt_v2", "change": "activation.prices", "from": cur, "to": target}}})
    return True


async def startup():
    await ensure_indexes()
    try:
        n = await grandfather_existing()
        ev = await migrate_event_prices()
        logger.info(f"card-activation ready · legacy entitlements granted={n} · event prices migrated={ev}")
    except Exception as e:
        logger.error(f"card-activation startup failed: {e}")


# ───────────────────────── API ─────────────────────────
@router.get("/catalog")
async def catalog(market: str = "US", current_user: Optional[User] = Depends(get_current_user_optional)):
    """Catálogo «Crear tarjeta»: qué incluye cada tipo, precio real por mercado, plantillas y subtarjetas incluidas."""
    pricing = await get_pricing()
    flags = await FEAT.get_features()
    subs = types_with_subcards()
    market = market if market in ("US", "CO") else "US"
    items = []
    for t in TYPE_CATALOG:
        if t.get("feature") and not flags.get(t["feature"]):
            continue
        p = price_for(pricing, t["id"], market)
        paid = t["paid"] and flags["paid_cards"]
        items.append({**t, "paid": paid, "price": p if paid else {"paid": False}, "subcards": subs.get(t["id"], 0) if flags["subcards"] else 0, "templates": "all"})
    return {"items": items, "market": market, "features": flags, "providers": {"US": _provider_ready("US"), "CO": _provider_ready("CO")}, "rule": {"es": "Los US$5 incluyen una plantilla base y las subtarjetas del tipo: crear, editar o pausar subtarjetas nunca cobra más. Quien ya pagó conserva su derecho.", "en": "US$5 includes a base template and the type's subcards: creating, editing or pausing subcards never charges more. Previous purchases keep their rights."}}


async def _own_card(card_id: str, user: User) -> dict:
    c = await db.cards.find_one({"id": card_id, "user_id": user.id}, {"_id": 0})
    if not c:
        raise HTTPException(status_code=404, detail="Tarjeta no encontrada")
    return c


async def quote(card: dict, user: User, market: str, with_template: bool) -> dict:
    """Resumen validado en servidor: tipo, plantilla, cargos opcionales y total (Stripe US$, Octo Oro, tarifa local si existe)."""
    from utils import premium_templates as PT
    from routers.premium_templates import has_license
    pricing = await get_pricing()
    p = price_for(pricing, card["card_type"], market)
    ent = await entitlement_of(card["id"])
    preset = (card.get("card_design") or {}).get("preset")
    premium_pending = bool(preset and PT.is_premium(preset) and not await has_license(card["id"], preset))
    tn = next((t["name"] for t in TYPE_CATALOG if t["id"] == card["card_type"]), {"es": card["card_type"], "en": card["card_type"]})
    lines = [{"id": "activation", "label": {"es": f"Tarjeta {tn['es']} · activación única", "en": f"{tn['en']} card · one-time activation"}, "usd_minor": p["usd_minor"], "octo_a": p["octo_a"]}]
    if premium_pending and with_template:
        lines.append({"id": "premium_template", "label": {"es": f"Plantilla premium · {PT.PREMIUM_TEMPLATES[preset]['name']}", "en": f"Premium template · {PT.PREMIUM_TEMPLATES[preset]['name']}"}, "usd_minor": PT.usd_minor_of(preset), "octo_a": PT.octo_a_of(preset), "optional": True})
    bal = await O.balances(user.id)
    total_usd = sum(l["usd_minor"] for l in lines)
    total_octo = sum(l["octo_a"] for l in lines)
    return {"card_id": card["id"], "type_name": tn, "card_type": card["card_type"], "title": card.get("title"), "preset": preset, "premium_pending": premium_pending, "with_template": with_template and premium_pending,
            "required": p["paid"] and await FEAT.is_on("paid_cards"), "entitled": bool(ent), "entitlement": ent, "lines": lines,
            "totals": {"usd_minor": total_usd, "usd_label": _price_label(total_usd / 100, "USD"), "octo_a": total_octo, "local": p["local"]},
            "octo_a_balance": bal["A"]["amount"], "octo_enough": bal["A"]["amount"] >= total_octo,
            "market": market, "providers": {"stripe": _provider_ready("US"), "local": _provider_ready("CO") if market == "CO" else None},
            "foreign_currency_notice": market != "US" and not p["local"],
            "rule": {"es": "Pago único por esta tarjeta. Crear, editar o pausar sus subtarjetas incluidas no genera cobros adicionales.", "en": "One-time payment for this card. Creating, editing or pausing its included subcards never costs extra."}}


@router.get("/cards/{card_id}")
async def card_status(card_id: str, market: str = "US", with_template: int = 0, user: User = Depends(get_current_user)):
    card = await _own_card(card_id, user)
    return await quote(card, user, market if market in ("US", "CO") else "US", bool(with_template))


class OctoBody(BaseModel):
    with_template: bool = False
    market: str = "US"


@router.post("/cards/{card_id}/purchase/octo", status_code=201)
async def purchase_octo(card_id: str, body: OctoBody, user: User = Depends(get_current_user)):
    """Activación con Octo Oro (500) · opcionalmente + plantilla premium (300). Gasto idempotente; si no se registra, se devuelve el Oro."""
    await FEAT.require("paid_cards")
    card = await _own_card(card_id, user)
    if card["card_type"] not in PAID_TYPES:
        raise HTTPException(status_code=400, detail="Este tipo de tarjeta no requiere activación")
    if await entitlement_of(card_id):
        raise HTTPException(status_code=409, detail={"code": "already_active", "message": "Esta tarjeta ya está activada"})
    q = await quote(card, user, body.market, body.with_template)
    total_octo = q["totals"]["octo_a"]
    idem = f"card_activation:{card_id}" + (":tpl" if q["with_template"] else "")
    tname = next((t["name"]["es"] for t in TYPE_CATALOG if t["id"] == card["card_type"]), card["card_type"])
    note = f"Activación de tarjeta {tname} · {card.get('title') or 'tarjeta'}"
    try:
        res = await O.spend(user.id, "A", total_octo, idem=idem, kind="card_activation", ref={"card_id": card_id}, note=note)
        if res.get("duplicate"):
            idem = f"{idem}:{uuid.uuid4().hex[:8]}"
            await O.spend(user.id, "A", total_octo, idem=idem, kind="card_activation", ref={"card_id": card_id}, note=note)
    except O.InsufficientFunds as e:
        raise HTTPException(status_code=402, detail={"code": "octo_insufficient", "currency": "A", "balance": e.balance, "needed": e.needed, "message": f"Saldo de Octo Oro insuficiente: tienes {O.fmt(e.balance, 'A')} y necesitas {O.fmt(e.needed, 'A')}"})
    try:
        ts = _now().isoformat()
        ledger_id = str(uuid.uuid4())
        usd_minor = q["totals"]["usd_minor"]
        await db.ledger_entries.insert_one({"id": ledger_id, "kind": "card_activation", "ref_id": card_id, "buyer_id": user.id, "seller_id": None, "seller_account": None, "currency": "usd", "status": "paid", "paid_via": "octo_a",
                                            "session_id": None, "payment_intent": f"octo:{ledger_id}", "quantity": 1, "subtotal_minor": usd_minor, "shipping_minor": 0, "discount_minor": 0, "discount_code": None, "total_minor": usd_minor,
                                            "fee_minor": 0, "fee_pct": 0, "seller_net_minor": 0, "platform_revenue_minor": 0, "refunded_minor": 0, "disputed": False, "octo_a_spent": total_octo, "name": note,
                                            "meta": {"card_id": card_id, "card_type": card["card_type"], "template_id": q["preset"] if q["with_template"] else None}, "created_at": ts, "paid_at": ts, "updated_at": ts})
        ent = await grant_entitlement(user_id=user.id, card_id=card_id, card_type=card["card_type"], paid_via="octo_a", ledger_id=ledger_id, amount_minor=usd_minor, currency="usd", octo_a=total_octo, template_id=q["preset"] if q["with_template"] else None, market=body.market, channel_tx_id=idem)
        if q["with_template"]:
            from routers.premium_templates import grant_license
            from utils import premium_templates as PT
            await grant_license(user_id=user.id, card_id=card_id, template_id=q["preset"], paid_via="octo_a", ledger_id=ledger_id, amount_minor=PT.usd_minor_of(q["preset"]), channel_tx_id=idem)
    except Exception as e:  # noqa: BLE001
        await O.credit(user.id, "A", total_octo, idem=f"{idem}:refund", kind="card_activation_refund", ref={"card_id": card_id}, note="Reverso: activación no registrada")
        await db.octo_movements.update_one({"idem": idem}, {"$set": {"status": "reversed"}})
        logger.exception("card activation octo failed: %s", e)
        raise HTTPException(status_code=500, detail=f"No pudimos registrar la activación; te devolvimos {total_octo} Octo Oro. Intenta de nuevo.")
    bal = await O.balances(user.id)
    return {"entitlement": ent, "balances": {k: bal[k]["amount"] for k in ("A", "B", "C")}, "paid_via": "octo_a", "octo_a_spent": total_octo}


@router.get("/mine")
async def my_entitlements(user: User = Depends(get_current_user)):
    rows = await db.card_entitlements.find({"user_id": user.id, "status": "active"}, {"_id": 0}).sort("created_at", -1).to_list(200)
    return {"items": rows}


# ───────────────────────── admin ─────────────────────────
class PricingBody(BaseModel):
    usd_minor: Optional[int] = None
    octo_a: Optional[int] = None
    local: Optional[dict] = None
    types: Optional[dict] = None  # {"invitacion": {"usd_minor": 3000, "octo_a": 3000}}


@router.get("/admin/pricing")
async def admin_pricing(user: User = Depends(get_current_user)):
    if not is_admin(user):
        raise HTTPException(status_code=403, detail="Solo administradores")
    return {**(await get_pricing()), "paid_types": list(PAID_TYPES)}


@router.put("/admin/pricing")
async def admin_set_pricing(body: PricingBody, user: User = Depends(get_current_user)):
    if not is_admin(user):
        raise HTTPException(status_code=403, detail="Solo administradores")
    cur = await get_pricing()
    upd = {}
    if body.usd_minor is not None:
        if body.usd_minor < 50:
            raise HTTPException(status_code=400, detail="El precio mínimo es US$0.50")
        upd["usd_minor"] = int(body.usd_minor)
    if body.octo_a is not None:
        if body.octo_a < 1:
            raise HTTPException(status_code=400, detail="El equivalente en Octo Oro debe ser mayor que 0")
        upd["octo_a"] = int(body.octo_a)
    if body.local is not None:
        for m, cfg in body.local.items():
            if m not in ("CO",) or not isinstance(cfg, dict) or cfg.get("currency") not in ("COP",):
                raise HTTPException(status_code=400, detail="Mercado o moneda local no válidos")
            for k, v in cfg.items():
                if k != "currency" and v is not None and (k not in PAID_TYPES or float(v) <= 0):
                    raise HTTPException(status_code=400, detail=f"Tarifa local inválida para «{k}»")
        upd["local"] = body.local
    if body.types is not None:
        for k, v in body.types.items():
            if k not in PAID_TYPES or not isinstance(v, dict) or int(v.get("usd_minor") or 0) < 50 or int(v.get("octo_a") or 0) < 1:
                raise HTTPException(status_code=400, detail=f"Tarifa por tipo inválida para «{k}»")
        upd["types"] = {k: {"usd_minor": int(v["usd_minor"]), "octo_a": int(v["octo_a"])} for k, v in body.types.items()}
    if not upd:
        return cur
    ts = _now().isoformat()
    await db.commerce_settings.update_one({"_id": "card_pricing"}, {"$set": {**upd, "updated_at": ts}, "$push": {"history": {"at": ts, "by": user.id, "from": {k: cur.get(k) for k in upd}, "to": upd}}})
    return await get_pricing()


# ───────────────────────── recordatorio 24 h: tarjeta de pago sin activar ─────────────────────────
ACTIVATION_REMINDER_HOURS = 24


async def hourly_activation_reminders() -> int:
    """Tarjetas de tipo de pago creadas hace ≥ 24 h, sin derecho de activación y sin aviso previo → una sola notificación interna al dueño."""
    from datetime import timedelta
    if not await FEAT.is_on("paid_cards"):
        return 0
    cutoff = (_now() - timedelta(hours=ACTIVATION_REMINDER_HOURS)).isoformat()
    rows = await db.cards.find({"card_type": {"$in": list(PAID_TYPES)}, "created_at": {"$lt": cutoff}, "activation_reminder_at": {"$exists": False}, "production_hidden": {"$ne": True}},
                               {"_id": 0, "id": 1, "user_id": 1, "title": 1, "card_type": 1}).limit(500).to_list(500)
    n = 0
    for c in rows:
        if await entitlement_of(c["id"]):
            await db.cards.update_one({"id": c["id"]}, {"$set": {"activation_reminder_at": "n/a"}})  # ya activada: no volver a mirarla
            continue
        r = await db.cards.find_one_and_update({"id": c["id"], "activation_reminder_at": {"$exists": False}}, {"$set": {"activation_reminder_at": _now().isoformat()}})
        if not r:
            continue
        tn = next((t["name"]["es"] for t in TYPE_CATALOG if t["id"] == c["card_type"]), c["card_type"])
        await _notify_user(c["user_id"], "card_activation_reminder", f"Tu tarjeta {tn} «{c.get('title') or 'sin título'}» sigue sin activar. Actívala (US$5 o 500 Octo Oro) para publicarla; tu borrador se conserva.",
                           c["id"], f"/cards/{c['id']}/edit", "Tarjeta pendiente de activación")
        n += 1
    if n:
        logger.info("card activation reminders: %s", n)
    return n
