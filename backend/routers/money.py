"""BRUNO money: checkout, pedidos (`ledger_entries` = operaciones de cobro), webhook Stripe, reembolsos, Stripe Connect v2.

Modelo vigente (decisión del dueño): la PLATAFORMA cobra y reparte (separate charges & transfers). Todos los cobros entran a la
cuenta de la plataforma; al confirmarse el pago se registra la división en el libro contable inmutable (`services/ledger.py`):
bruto · tarifa Stripe (la absorbe el vendedor por defecto, configurable) · fee BRUNO (% configurable en admin) · neto del vendedor.
La transferencia real al vendedor ocurre cuando RETIRA su saldo disponible (routers/earnings.py), nunca en el momento de la venta.
Reembolsos/contracargos = entradas negativas ligadas a la original. Importes siempre en unidades menores.
"""
from utils.locale import stripe_locale  # noqa: E402
import asyncio
import time as _time
import csv
import io
import logging
import os
import uuid
from datetime import datetime, timezone
from typing import Optional, List

import stripe
from pymongo import ReturnDocument
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from utils.security import get_current_user
from utils.database import db
from utils.email import send_email, receipt_html, sale_html
from models.user import User
from services.financial import DEFAULT_FEES, CREDIT_PACKS, is_admin, get_fees, get_money_config, credit_wallet  # noqa: F401
from services import ledger as L
from services import global_payouts as GP
from services import stripe_webhooks as SW
from utils.stripe_env import resolve_stripe_key, stripe_mode, key_source
from utils.locale import current_lang

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/money", tags=["money"])

stripe.api_key = resolve_stripe_key()

# Kinds whose revenue is BRUNO's own (no creator share, no commission split)
PLATFORM_KINDS = {"piup", "promotion", "credits", "mall_store", "premium_template", "card_activation", "avatar_body"}
CREATOR_KINDS = {"live_ticket": "live_ticket_pct", "gift": "gift_pct", "marketplace": "marketplace_pct"}

# Stripe Connect Express payout eligibility (seller side). Accepting a buyer card from a country ≠ paying a seller there.
# Corredor self-serve de Stripe para transferencias desde la plataforma (EE. UU.): EE. UU. + Canadá, Reino Unido, Suiza y EEE.
# Fuera de ese corredor (México, Brasil, Colombia, Australia, Japón…) Stripe exige Global Payouts / acuerdo comercial: se informa con honestidad.
SELLER_COUNTRIES = {
    "US": "usd", "CA": "cad", "GB": "gbp", "CH": "chf", "ES": "eur", "DE": "eur", "FR": "eur", "IT": "eur", "PT": "eur", "NL": "eur", "IE": "eur", "BE": "eur", "AT": "eur",
    "SE": "sek", "NO": "nok", "DK": "dkk", "PL": "pln", "FI": "eur", "GR": "eur", "LU": "eur", "CZ": "czk", "HU": "huf", "RO": "ron", "BG": "bgn", "HR": "eur", "SK": "eur", "SI": "eur", "EE": "eur", "LV": "eur", "LT": "eur", "CY": "eur", "MT": "eur", "LI": "chf", "IS": "isk",
}
# Países del riel Global Payouts (México, LatAm, etc.): disponibles en cuanto OVC active Global Payouts en Stripe (services/global_payouts.py).
UNSUPPORTED_SELLER_COUNTRIES = {k: GP.NOT_ENABLED_MSG.format(name=v) for k, v in GP.COUNTRY_NAMES.items()}
ZERO_DECIMAL = {"jpy", "krw", "clp", "vnd", "xaf", "xof", "pyg", "ugx", "rwf", "gnf", "mga", "bif", "djf", "kmf", "xpf"}
MIN_CHARGE = {"usd": 50, "eur": 50, "gbp": 30, "mxn": 1000, "cop": 200000, "brl": 50, "cad": 50, "jpy": 50}
GIFT_CATALOG = {"rose": {"name": "Rosa", "usd": 99}, "heart": {"name": "Corazón", "usd": 299}, "star": {"name": "Estrella", "usd": 499}, "diamond": {"name": "Diamante", "usd": 1999}, "rocket": {"name": "Cohete", "usd": 4999}, "crown": {"name": "Corona", "usd": 9999}}
PROMO_PACKAGES = {"promo_7d": {"name": "Promoción 7 días", "usd": 999, "days": 7}, "promo_30d": {"name": "Promoción 30 días", "usd": 2999, "days": 30}}


def now_iso():
    return datetime.now(timezone.utc).isoformat()




def to_minor(amount: float, currency: str) -> int:
    return int(round(amount)) if currency in ZERO_DECIMAL else int(round(amount * 100))


def fmt_minor(minor: int, currency: str) -> float:
    return float(minor) if currency in ZERO_DECIMAL else round(minor / 100, 2)


CONNECT_USER_MSG = {"es": "No pudimos abrir la conexión con Stripe. Inténtalo de nuevo en unos minutos.", "en": "We couldn't open the connection with Stripe. Please try again in a few minutes."}
STRIPE_TIMEOUT_S = 25  # por debajo del corte del proxy: el usuario siempre recibe una respuesta JSON propia, nunca una página de error del CDN
_CONNECT_ADMIN_HINTS = {
    "account_creation_requirement_collection_unacknowledged": "Stripe (modo live): en el panel de Stripe → Settings → Connect → Platform profile hay que revisar y aceptar las responsabilidades de recopilación de requisitos de las cuentas conectadas. Hasta entonces Stripe rechaza crear cuentas (400).",
    "connect_not_enabled": "Stripe Connect aún no está activado en la cuenta Stripe de BRUNO: reclamar la cuenta y activar Connect en el panel de Stripe.",
}


def _stripe_code(e: Exception) -> str:
    for attr in ("code", "error_code"):
        v = getattr(e, attr, None)
        if isinstance(v, str) and v:
            return v
    err = getattr(e, "error", None)
    code = getattr(err, "code", None) if err is not None else None
    if isinstance(code, str) and code:
        return code
    msg = str(e)
    if "requirement_collection_unacknowledged" in msg or "platform-profile" in msg:
        return "account_creation_requirement_collection_unacknowledged"
    if "signed up for Connect" in msg or "unclaimed Stripe sandbox" in msg:
        return "connect_not_enabled"
    return ""


def _stripe_unavailable(e: Exception, user_id: str = "", country: str = "") -> HTTPException:
    """Error de Stripe → 503 JSON con mensaje humano en el idioma del usuario (nunca 502/504: el CDN los sustituye por su propia página).
    El detalle técnico queda en los logs del servidor (usuario, país, código de Stripe) y en `admin_hint` cuando es una acción del panel de Stripe."""
    code = _stripe_code(e)
    logger.error("stripe connect failure user=%s country=%s type=%s stripe_code=%s msg=%s", user_id or "-", country or "-", type(e).__name__, code or "-", str(e)[:500])
    human = CONNECT_USER_MSG["en" if current_lang() == "en" else "es"]
    hint = _CONNECT_ADMIN_HINTS.get(code)
    detail = {"code": "connect_platform_setup" if hint else "stripe_error", "message": human, "stripe_code": code or None, "retry": True}
    if hint:
        detail["admin_hint"] = hint
    return HTTPException(status_code=503, detail=detail)


async def _stripe_call(fn, *args, user_id: str = "", country: str = "", **kwargs):
    """Ejecuta una llamada síncrona del SDK de Stripe fuera del event loop y con tope de tiempo."""
    try:
        return await asyncio.wait_for(asyncio.to_thread(fn, *args, **kwargs), timeout=STRIPE_TIMEOUT_S)
    except asyncio.TimeoutError:
        logger.error("stripe connect timeout user=%s country=%s fn=%s after %ss", user_id or "-", country or "-", getattr(fn, "__name__", fn), STRIPE_TIMEOUT_S)
        raise HTTPException(status_code=503, detail={"code": "stripe_timeout", "message": CONNECT_USER_MSG["en" if current_lang() == "en" else "es"], "retry": True})


def _connect_key() -> str:
    """Clave de Stripe para Connect, resuelta SIEMPRE desde el entorno: otros módulos (planes/pedidos) cambian el global `stripe.api_key`/`api_base`
    por el proxy de pruebas y, si Connect dependiera del global, dejaría de funcionar tras cualquier checkout de un plan."""
    return resolve_stripe_key() or stripe.api_key or ""


def _v2_client() -> "stripe.StripeClient":
    key = _connect_key()
    bases = {"api": "https://integrations.emergentagent.com/stripe"} if "sk_test_emergent" in key else None
    return stripe.StripeClient(key, base_addresses=bases, http_client=stripe.RequestsClient(timeout=20), max_network_retries=1)




# ───────────────────────── config / admin fees ─────────────────────────
class FeesUpdate(BaseModel):
    live_ticket_pct: Optional[float] = Field(None, ge=0, le=50)
    gift_pct: Optional[float] = Field(None, ge=0, le=50)
    marketplace_pct: Optional[float] = Field(None, ge=0, le=50)
    mall_products_pct: Optional[float] = Field(None, ge=0, le=50)
    mall_services_pct: Optional[float] = Field(None, ge=0, le=50)
    mall_rentals_pct: Optional[float] = Field(None, ge=0, le=50)
    mall_restaurant_pct: Optional[float] = Field(None, ge=0, le=50)
    note: Optional[str] = None


@router.get("/config")
async def money_config():
    cfg = await get_money_config()
    return {"fees": await get_fees(), "gift_catalog": GIFT_CATALOG, "promo_packages": PROMO_PACKAGES, "seller_countries": sorted(SELLER_COUNTRIES), "unsupported_seller_countries": UNSUPPORTED_SELLER_COUNTRIES,
            "mode": stripe_mode(), "processor_fees_paid_by": cfg["stripe_fee_paid_by"], "discounts_funded_by": "seller", "model": "platform_collects_and_transfers",
            "global_payouts": {"enabled": bool((await GP.state()).get("enabled")), "countries": GP.COUNTRY_NAMES},
            "fee_base": "importe tras descuentos comerciales, sin impuestos ni envío"}


@router.put("/admin/fees")
async def update_fees(body: FeesUpdate, current_user: User = Depends(get_current_user)):
    if not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Solo administradores")
    current = await get_fees()
    changes = {k: v for k, v in body.model_dump().items() if k in DEFAULT_FEES and v is not None}
    if not changes:
        return {"fees": current}
    entry = {"at": now_iso(), "by": current_user.id, "from": current, "to": {**current, **changes}, "note": body.note}
    await db.money_settings.update_one({"key": "fees"}, {"$set": {"key": "fees", **changes, "updated_at": now_iso(), "updated_by": current_user.id}, "$push": {"history": entry}}, upsert=True)
    return {"fees": await get_fees()}


# ───────────────────────── Stripe Connect onboarding ─────────────────────────
class OnboardRequest(BaseModel):
    country: str
    origin_url: str


RESERVATION_STALE_S = 120


async def _reserve_connect_slot(user_id: str) -> Optional[dict]:
    """Una sola cuenta Connect por usuario: reserva atómica (índice único en user_id). Devuelve el doc existente si ya hay cuenta."""
    from pymongo.errors import DuplicateKeyError
    try:
        await db.connected_accounts.insert_one({"user_id": user_id, "status": "creating", "reserved_at": now_iso()})
        return None
    except DuplicateKeyError:
        doc = await db.connected_accounts.find_one({"user_id": user_id}, {"_id": 0})
        if doc and doc.get("account_id"):
            return doc
        # reserva huérfana (otro intento falló a medias): se retoma si ya es vieja; si es reciente, otro clic sigue en curso
        try:
            age = (datetime.now(timezone.utc) - datetime.fromisoformat(doc["reserved_at"])).total_seconds() if doc and doc.get("reserved_at") else RESERVATION_STALE_S + 1
        except ValueError:
            age = RESERVATION_STALE_S + 1
        if age < RESERVATION_STALE_S:
            raise HTTPException(status_code=409, detail={"code": "connect_in_progress", "message": "Ya estamos abriendo tu conexión con Stripe. Espera unos segundos." if current_lang() != "en" else "We're already opening your Stripe connection. Please wait a few seconds.", "retry": True})
        await db.connected_accounts.update_one({"user_id": user_id, "account_id": {"$exists": False}}, {"$set": {"reserved_at": now_iso(), "status": "creating"}})
        return None


async def _release_connect_slot(user_id: str) -> None:
    await db.connected_accounts.delete_one({"user_id": user_id, "account_id": {"$exists": False}})  # solo la reserva sin cuenta, para permitir reintentar


@router.post("/connect/onboard")
async def connect_onboard(body: OnboardRequest, current_user: User = Depends(get_current_user)):
    """Crea (una sola vez por usuario) o reutiliza la cuenta Stripe Connect del usuario y devuelve el enlace de onboarding alojado por Stripe.
    Idempotente: varios clics, recargas o abandonar el onboarding reutilizan siempre la misma cuenta (índice único + clave de idempotencia de Stripe)."""
    country = body.country.strip().upper()
    uid = current_user.id
    acct_doc = await db.connected_accounts.find_one({"user_id": uid, "account_id": {"$exists": True}}, {"_id": 0})
    if not acct_doc and country in GP.GP_COUNTRIES:
        return await _onboard_global_payouts(body, current_user, country)
    if acct_doc and acct_doc.get("rail") == GP.RAIL:
        return await _onboard_global_payouts(body, current_user, acct_doc["country"], acct_doc)
    if not acct_doc and country not in SELLER_COUNTRIES:
        raise HTTPException(status_code=400, detail={"code": "country_unsupported", "message": GP.NOT_ENABLED_MSG.format(name=GP.COUNTRY_NAMES.get(country, country))})
    if acct_doc:
        country = acct_doc.get("country") or country  # la cuenta ya existe: el país es el de la cuenta, no el del selector
    reserved = False
    try:
        if not acct_doc:
            existing = await _reserve_connect_slot(uid)
            if existing:
                acct_doc = existing
            else:
                reserved = True
                # Stripe exige Accounts v2 para nuevas integraciones Connect. Cuenta "recipient" (solo recibe transferencias de BRUNO): BRUNO es su panel
                # (dashboard none) y Stripe aloja identidad/banco (account links). La plataforma asume fees y pérdidas (reembolsos/contracargos).
                # Fuera de EE. UU. Stripe exige además la configuración "merchant" (card_payments) para poder recibir transferencias transfronterizas.
                configs = ["recipient"] if country == "US" else ["merchant", "recipient"]
                configuration = {"recipient": {"capabilities": {"stripe_balance": {"stripe_transfers": {"requested": True}}}}}
                if "merchant" in configs:
                    configuration["merchant"] = {"capabilities": {"card_payments": {"requested": True}}}
                params = {
                    "display_name": (current_user.name or "Creador BRUNO")[:60], "contact_email": current_user.email,
                    "identity": {"country": country.lower()}, "dashboard": "none",
                    "defaults": {"responsibilities": {"fees_collector": "application", "losses_collector": "application"}, "profile": {"business_url": "https://brunocard.com", "product_description": "Creador/vendedor en BRUNO"}},
                    "configuration": configuration, "metadata": {"bruno_user_id": uid},
                }
                # Clave de idempotencia por usuario: aunque dos peticiones lleguen a Stripe, devuelve la MISMA cuenta.
                acct = await _stripe_call(_v2_client().v2.core.accounts.create, params, {"idempotency_key": f"bruno-connect-{uid}"}, user_id=uid, country=country)
                # Calendario de pagos al banco automático (Stripe): el retiro transfiere a su cuenta conectada y Stripe lo envía a su banco.
                fields = {"account_id": acct.id, "country": country, "currency": SELLER_COUNTRIES[country], "created_at": now_iso(), "status": "onboarding", "api": "v2", "configs": configs}
                await db.connected_accounts.update_one({"user_id": uid, "account_id": {"$exists": False}}, {"$set": fields, "$unset": {"reserved_at": ""}})
                reserved = False
                acct_doc = {"user_id": uid, **fields}
                logger.info("connect account created user=%s account=%s country=%s", uid, acct.id, country)
        link = await _stripe_call(_v2_client().v2.core.account_links.create, {"account": acct_doc["account_id"], "use_case": {"type": "account_onboarding", "account_onboarding": {"configurations": acct_doc.get("configs") or ["recipient"], "refresh_url": f"{body.origin_url}/earnings?connect=refresh", "return_url": f"{body.origin_url}/earnings?connect=return"}}}, user_id=uid, country=country)
    except HTTPException:
        if reserved:
            await _release_connect_slot(uid)
        raise
    except Exception as e:  # StripeError v1, errores v2 (stripe._error.*), red → 503 JSON humano + log técnico
        if reserved:
            await _release_connect_slot(uid)
        raise _stripe_unavailable(e, uid, country)
    return {"url": link.url, "account_id": acct_doc["account_id"]}


async def _onboard_global_payouts(body: OnboardRequest, current_user: User, country: str, acct_doc: Optional[dict] = None) -> dict:
    """Riel Global Payouts (México/LatAm…): destinatario v2 + formulario bancario alojado por Stripe. Solo si OVC ya activó Global Payouts."""
    st = await GP.state()
    if not acct_doc and not st.get("enabled"):
        raise HTTPException(status_code=400, detail={"code": "global_payouts_required", "message": GP.NOT_ENABLED_MSG.format(name=GP.COUNTRY_NAMES.get(country, country))})
    try:
        if not acct_doc:
            acct = GP.create_recipient(user_id=current_user.id, name=current_user.name or "", email=current_user.email, country=country)
            acct_doc = {"user_id": current_user.id, "account_id": acct["id"], "country": country, "currency": GP.GP_COUNTRIES[country], "created_at": now_iso(), "status": "onboarding", "api": "v2", "rail": GP.RAIL, "configs": ["recipient"]}
            await db.connected_accounts.insert_one(dict(acct_doc))
        url = GP.account_link(acct_doc["account_id"], body.origin_url.rstrip("/"))
    except Exception as e:  # noqa: BLE001
        if GP.is_gp_error_not_enabled(e):
            raise HTTPException(status_code=400, detail={"code": "global_payouts_required", "message": GP.NOT_ENABLED_MSG.format(name=GP.COUNTRY_NAMES.get(country, country))})
        raise _stripe_unavailable(e, current_user.id, country)
    return {"url": url, "account_id": acct_doc["account_id"], "rail": GP.RAIL}


async def _account_status(user_id: str) -> dict:
    doc = await db.connected_accounts.find_one({"user_id": user_id}, {"_id": 0})
    if not doc:
        return {"connected": False}
    if doc.get("rail") == GP.RAIL:
        try:
            gs = GP.status(doc["account_id"])
            status = {"connected": True, "rail": GP.RAIL, "account_id": doc["account_id"], "country": doc["country"], "currency": doc.get("currency"), "charges_enabled": False, "payouts_enabled": gs["ready"], "transfers_active": gs["ready"],
                      "requirements_due": gs["requirements_due"], "disabled_reason": None, "has_bank_account": bool(gs["payout_method_id"]), "payout_method_id": gs["payout_method_id"]}
            await db.connected_accounts.update_one({"user_id": user_id}, {"$set": {"payouts_enabled": gs["ready"], "transfers_active": gs["ready"], "payout_method_id": gs["payout_method_id"], "status": "active" if gs["ready"] else "onboarding", "checked_at": now_iso()}})
            return status
        except Exception as e:  # noqa: BLE001
            return {"connected": True, "rail": GP.RAIL, "account_id": doc["account_id"], "country": doc["country"], "currency": doc.get("currency"), "error": str(e)[:200]}
    try:
        acct = await asyncio.wait_for(asyncio.to_thread(_v2_client().v1.accounts.retrieve, doc["account_id"]), timeout=STRIPE_TIMEOUT_S)
        caps = acct.get("capabilities") or {}
        status = {"connected": True, "rail": "connect", "account_id": doc["account_id"], "country": doc["country"], "currency": doc.get("currency"),
                  "charges_enabled": bool(acct.get("charges_enabled")), "payouts_enabled": bool(acct.get("payouts_enabled")), "transfers_active": caps.get("transfers") == "active",
                  "requirements_due": list((acct.get("requirements") or {}).get("currently_due") or []), "disabled_reason": (acct.get("requirements") or {}).get("disabled_reason"),
                  "has_bank_account": bool((acct.get("external_accounts") or {}).get("data"))}
        await db.connected_accounts.update_one({"user_id": user_id}, {"$set": {"charges_enabled": status["charges_enabled"], "payouts_enabled": status["payouts_enabled"], "transfers_active": status["transfers_active"], "status": "active" if (status["payouts_enabled"] or status["transfers_active"]) else "onboarding", "checked_at": now_iso()}})
        return status
    except Exception as e:  # noqa: BLE001  (StripeError, timeout) → estado conocido en BD + aviso, nunca 5xx
        logger.warning("connect status unavailable user=%s account=%s: %s", user_id, doc["account_id"], str(e)[:200])
        return {"connected": True, "rail": "connect", "account_id": doc["account_id"], "country": doc["country"], "currency": doc.get("currency"), "charges_enabled": bool(doc.get("charges_enabled")), "payouts_enabled": bool(doc.get("payouts_enabled")),
                "transfers_active": bool(doc.get("transfers_active")), "requirements_due": [], "disabled_reason": None, "has_bank_account": None, "stale": True, "error": str(e)[:200]}


@router.get("/connect/status")
async def connect_status(current_user: User = Depends(get_current_user)):
    return await _account_status(current_user.id)


@router.post("/connect/dashboard")
async def connect_dashboard(current_user: User = Depends(get_current_user)):
    doc = await db.connected_accounts.find_one({"user_id": current_user.id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Sin cuenta conectada")
    try:
        origin = (os.environ.get("FRONTEND_URL") or "https://brunocard.com").rstrip("/")
        if doc.get("rail") == GP.RAIL:
            return {"url": GP.account_link(doc["account_id"], origin, "account_update")}
        if doc.get("api") == "v2":  # sin panel Express: Stripe aloja la actualización de identidad/banco; el panel es "Mis ingresos" en BRUNO
            link = await _stripe_call(_v2_client().v2.core.account_links.create, {"account": doc["account_id"], "use_case": {"type": "account_update", "account_update": {"configurations": doc.get("configs") or ["recipient"], "refresh_url": f"{origin}/earnings?connect=refresh", "return_url": f"{origin}/earnings?connect=return"}}}, user_id=current_user.id)
            return {"url": link.url}
        return {"url": (await _stripe_call(_v2_client().v1.accounts.login_links.create, doc["account_id"], user_id=current_user.id)).url}
    except HTTPException:
        raise
    except Exception as e:
        raise _stripe_unavailable(e, current_user.id, doc.get("country") or "")


SHIP_COUNTRIES = ["US", "CO", "MX", "ES", "AR", "CL", "PE", "EC", "PA", "CR", "DO", "GT", "HN", "SV", "NI", "BO", "PY", "UY", "VE", "PR", "CA", "BR", "PT", "IT", "FR", "DE", "GB"]

# ───────────────────────── checkout (server computes everything) ─────────────────────────
class CheckoutBody(BaseModel):
    kind: str  # live_ticket | gift | marketplace | piup | promotion
    ref_id: str  # live id / live id (gift) / product id / piup order id / post id (promotion)
    origin_url: str
    option: Optional[str] = None  # gift type / promo package
    quantity: int = Field(1, ge=1, le=20)
    discount_code: Optional[str] = None
    octo_b: int = Field(0, ge=0)  # Octo B a aplicar como descuento parcial (solo marketplace, hasta el % configurado)


async def _octo_b_discount(body: CheckoutBody, buyer_id: str, base_minor: int, shipping_minor: int, cur: str) -> dict:
    """Descuento parcial con Octo Plata en el marketplace: tope = % configurado del precio (tras cupón), saldo B del comprador y mínimo de cobro Stripe."""
    from services import octo as O
    if body.kind != "marketplace" or (body.octo_b or 0) <= 0 or cur != "usd":
        cfg = await O.get_config()
        return {"b": 0, "minor": 0, "max_b": 0, "pct": cfg["marketplace_b_discount_pct"]}
    cfg = await O.get_config()
    pct = float(cfg["marketplace_b_discount_pct"])
    bal = int(((await O._octo_wallet(buyer_id)).get("B")) or 0)
    max_minor = int(base_minor * pct / 100)
    max_minor = min(max_minor, max(0, base_minor + shipping_minor - MIN_CHARGE.get(cur, 50)))  # el cobro restante debe cumplir el mínimo de Stripe
    max_b = min(O.prices_for_minor(max_minor, cfg)["B"], bal)
    b = min(int(body.octo_b), max_b)
    return {"b": b, "minor": O.b_to_minor(b, cfg) if b > 0 else 0, "max_b": max_b, "pct": pct, "balance_b": bal}


async def _price_for(body: CheckoutBody, buyer: User) -> dict:
    """Resolve what is being bought → {name, unit_minor, currency, seller_id|None, meta}."""
    k = body.kind
    if k == "live_ticket":
        live = await db.lives.find_one({"id": body.ref_id}, {"_id": 0})
        if not live or not live.get("ticket_price_minor"):
            raise HTTPException(status_code=404, detail="Este live no vende entradas")
        if live["host_id"] == buyer.id:
            raise HTTPException(status_code=400, detail="Eres el anfitrión")
        return {"name": f"Entrada · {live.get('title', 'Live privado')}", "unit_minor": int(live["ticket_price_minor"]), "currency": live.get("ticket_currency", "usd"), "seller_id": live["host_id"], "meta": {"live_id": live["id"]}}
    if k == "gift":
        live = await db.lives.find_one({"id": body.ref_id}, {"_id": 0, "host_id": 1, "title": 1, "allow_gifts": 1, "status": 1})
        g = GIFT_CATALOG.get(body.option or "")
        if not live or not g:
            raise HTTPException(status_code=404, detail="Regalo o live no válido")
        if live.get("status") != "live" or live.get("allow_gifts") is False:
            raise HTTPException(status_code=400, detail="Este live no acepta regalos ahora")
        return {"name": f"Regalo {g['name']} · {live.get('title', '')}", "unit_minor": g["usd"], "currency": "usd", "seller_id": live["host_id"], "meta": {"live_id": body.ref_id, "gift_type": body.option}}
    if k == "marketplace":
        from routers.marketplace import resolve_variant, available_stock
        p = await db.marketplace_products.find_one({"id": body.ref_id}, {"_id": 0})
        if not p or p.get("status") not in (None, "active", "available"):
            raise HTTPException(status_code=404, detail="Producto no disponible")
        if p.get("seller_id") == buyer.id or p.get("user_id") == buyer.id:
            raise HTTPException(status_code=400, detail={"code": "own_product", "message": "Es tu propio producto: no puedes comprarlo"})
        if p.get("is_test"):
            from services import mall as MALL
            bdoc = await db.users.find_one({"id": buyer.id}, {"_id": 0, "email": 1, "is_test_account": 1})
            if not MALL.is_test_actor(bdoc):
                raise HTTPException(status_code=404, detail="Producto no disponible")
        if p.get("listing_type") == "dish":
            from services import mall as MALL
            if p.get("available_today") is False:
                raise HTTPException(status_code=400, detail={"code": "dish_soldout", "message": "Este plato está agotado hoy"})
            st = await db.mall_stores.find_one({"id": p.get("store_id")}, {"_id": 0})
            if not st or st.get("status") != "active" or MALL.is_open_now(st) is False:
                raise HTTPException(status_code=400, detail={"code": "restaurant_closed", "message": "El restaurante está cerrado ahora: no acepta pedidos"})
        variant = resolve_variant(p, body.option)
        stock = available_stock(p, variant)
        if stock is not None and stock < body.quantity:
            raise HTTPException(status_code=400, detail=f"Solo quedan {stock} unidades" if stock else "Agotado")
        cur = (p.get("currency") or "usd").lower()
        price = float(variant["price"]) if variant and variant.get("price") is not None else float(p["price"])
        name = p.get("title") or p.get("name") or "Producto"
        if variant:
            name = f"{name} · {variant.get('name')}"
        sub = (p.get("sale_type") or "one_time") == "subscription"
        meta = {"product_id": p["id"], "variant": {"id": variant["id"], "name": variant.get("name"), "color": variant.get("color"), "size": variant.get("size")} if variant else None,
                "delivery_mode": p.get("delivery_mode") or "immediate", "preparation_days": p.get("preparation_days"), "shipping_available": bool(p.get("shipping_available")),
                "sale_type": "subscription" if sub else "one_time", "subscription_interval": p.get("subscription_interval") if sub else None, "image": (p.get("images") or [None])[0]}
        return {"name": name, "unit_minor": to_minor(price, cur), "currency": cur, "seller_id": p.get("seller_id") or p.get("user_id"), "meta": meta,
                "shipping_minor": to_minor(float(p.get("shipping_cost") or 0), cur) if p.get("shipping_available") else 0}
    if k == "piup":
        o = await db.piup_orders.find_one({"id": body.ref_id, "user_id": buyer.id}, {"_id": 0})
        if not o:
            raise HTTPException(status_code=404, detail="Pedido PIUP no encontrado")
        cur = (o.get("currency") or "usd").lower()
        if o.get("payment_status") == "paid":
            raise HTTPException(status_code=400, detail="Este pedido PIUP ya está pagado")
        return {"name": f"PIUP · {o.get('product_name') or o.get('design') or 'Tarjeta NFC'}", "unit_minor": to_minor(float(o.get("total_price") or o.get("total") or o.get("price") or 0), cur), "currency": cur, "seller_id": None, "meta": {"piup_order_id": o["id"]}, "shipping_minor": 0}
    if k == "credits":
        pk = CREDIT_PACKS.get(body.option or "")
        if not pk:
            raise HTTPException(status_code=404, detail="Paquete de Octo Oro no válido")
        from services import octo_goals as OG  # noqa: PLC0415
        if not await OG.is_active(buyer.id):
            raise HTTPException(status_code=403, detail=OG.inactive_detail(OG.OctoInactive(buyer.id)))
        return {"name": pk["name"], "unit_minor": pk["usd"], "currency": "usd", "seller_id": None, "meta": {"pack": body.option, "credits_minor": pk["usd"], "return_live_id": body.ref_id if body.ref_id and body.ref_id != "none" else None}}
    if k == "mall_store":
        from services import mall as MALL
        st = await db.mall_stores.find_one({"id": body.ref_id, "owner_id": buyer.id, "status": {"$ne": "deleted"}}, {"_id": 0, "id": 1, "name": 1, "status": 1})
        if not st:
            raise HTTPException(status_code=404, detail="Tienda no encontrada")
        if st.get("status") != "pending_payment":
            raise HTTPException(status_code=400, detail="Esta tienda ya está activa")
        return {"name": f"Tienda adicional en el B-MALL · {st.get('name')}", "unit_minor": MALL.EXTRA_STORE_USD_MINOR, "currency": "usd", "seller_id": None, "meta": {"store_id": st["id"]}}
    if k == "premium_template":
        from utils import premium_templates as PT
        from routers.premium_templates import owns_card_ref, has_license
        if not PT.is_premium(body.option):
            raise HTTPException(status_code=404, detail="Plantilla premium no encontrada")
        target = await owns_card_ref(body.ref_id, buyer)
        if await has_license(body.ref_id, body.option):
            raise HTTPException(status_code=400, detail="Esta plantilla ya está comprada para esta tarjeta")
        body.quantity = 1
        return {"name": f"{'Regalo · ' if target.get('gift') else ''}Plantilla premium · {PT.PREMIUM_TEMPLATES[body.option]['name']} · {target['name'] or 'tarjeta'}", "unit_minor": PT.usd_minor_of(body.option), "currency": "usd", "seller_id": None,
                "meta": {"card_id": body.ref_id, "template_id": body.option, "target_kind": target["kind"], "gift": bool(target.get("gift")), "owner_id": target["owner_id"]}}
    if k == "card_activation":
        from routers.card_activation import PAID_TYPES, TYPE_CATALOG, entitlement_of, quote, _own_card as _own_act_card
        from utils import features as FEAT
        if not await FEAT.is_on("paid_cards"):
            raise HTTPException(status_code=404, detail="La activación de tarjetas no está disponible")
        card = await _own_act_card(body.ref_id, buyer)
        if card["card_type"] not in PAID_TYPES:
            raise HTTPException(status_code=400, detail="Este tipo de tarjeta no requiere activación")
        if await entitlement_of(card["id"]):
            raise HTTPException(status_code=409, detail="Esta tarjeta ya está activada")
        q = await quote(card, buyer, "US", body.option == "with_template")
        body.quantity = 1
        tname = next((t["name"]["es"] for t in TYPE_CATALOG if t["id"] == card["card_type"]), card["card_type"])
        return {"name": f"Activación de tarjeta {tname} · {card.get('title') or 'tarjeta'}" + (" + plantilla premium" if q["with_template"] else ""), "unit_minor": q["totals"]["usd_minor"], "currency": "usd", "seller_id": None,
                "meta": {"card_id": card["id"], "card_type": card["card_type"], "template_id": q["preset"] if q["with_template"] else None, "owner_id": buyer.id}}
    if k == "avatar_body":  # cuerpo premium del avatar del B-Mall 3D (US$3, para la cuenta del comprador)
        from services import avatar_bodies as AB
        if not AB.is_premium(body.option):
            raise HTTPException(status_code=404, detail="Cuerpo de avatar no válido")
        if await AB.owns(buyer.id, body.option):
            raise HTTPException(status_code=409, detail={"code": "already_owned", "message": "Ya tienes este cuerpo"})
        body.quantity = 1
        return {"name": f"Avatar BRUNO · cuerpo {AB.NAMES.get(body.option, body.option)}", "unit_minor": AB.PRICE_USD_MINOR, "currency": "usd", "seller_id": None,
                "meta": {"body": body.option, "owner_id": buyer.id}}
    if k == "promotion":
        pk = PROMO_PACKAGES.get(body.option or "")
        post = await db.posts.find_one({"id": body.ref_id, "user_id": buyer.id}, {"_id": 0, "id": 1})
        if not pk or not post:
            raise HTTPException(status_code=404, detail="Publicación o paquete no válido")
        return {"name": pk["name"], "unit_minor": pk["usd"], "currency": "usd", "seller_id": None, "meta": {"post_id": body.ref_id, "package": body.option, "days": pk["days"]}}
    raise HTTPException(status_code=400, detail="Tipo de compra no válido")


async def _discount(code: Optional[str], seller_id: Optional[str], subtotal: int, kind: str = "", currency: str = "usd") -> dict:
    if not code:
        return {"minor": 0, "code": None}
    if not seller_id:
        raise HTTPException(status_code=400, detail="Este producto no admite cupones")
    d = await db.discount_codes.find_one({"code": code.strip().upper(), "seller_id": seller_id}, {"_id": 0})
    if not d or not d.get("active"):
        raise HTTPException(status_code=400, detail="Cupón no válido")
    if d.get("expires_at") and d["expires_at"] < now_iso():
        raise HTTPException(status_code=400, detail="Este cupón ha caducado")
    if d.get("max_uses") and int(d.get("uses_count") or 0) >= int(d["max_uses"]):
        raise HTTPException(status_code=400, detail="Este cupón ya alcanzó su límite de usos")
    if d.get("applies_to", "all") != "all" and kind and d["applies_to"] != kind:
        raise HTTPException(status_code=400, detail=f"Este cupón solo vale para {KIND_LABEL.get(d['applies_to'], d['applies_to']).lower()}")
    if d.get("pct"):
        minor = int(subtotal * float(d["pct"]) / 100)
    else:
        if (d.get("currency") or "usd") != currency:
            raise HTTPException(status_code=400, detail=f"Este cupón es en {(d.get('currency') or 'usd').upper()}, no en {currency.upper()}")
        minor = int(d.get("amount_minor") or 0)
    return {"minor": min(minor, subtotal), "code": d["code"], "coupon_id": d["id"], "funded_by": "seller"}


# ───────────────────────── creator coupons (seller funds the discount) ─────────────────────────
KIND_LABEL = {"live_ticket": "Entradas a lives", "gift": "Regalos", "marketplace": "Marketplace", "all": "Todo"}


class CouponBody(BaseModel):
    code: str = Field(..., min_length=3, max_length=24)
    pct: Optional[float] = Field(None, gt=0, le=100)
    amount: Optional[float] = Field(None, gt=0)
    currency: str = "usd"
    applies_to: str = "all"  # all | live_ticket | gift | marketplace
    max_uses: Optional[int] = Field(None, ge=1, le=100000)
    expires_at: Optional[str] = None  # ISO date/datetime


def _coupon_out(d: dict) -> dict:
    cur = d.get("currency") or "usd"
    return {**d, "amount": fmt_minor(int(d["amount_minor"]), cur) if d.get("amount_minor") else None, "uses_count": int(d.get("uses_count") or 0),
            "expired": bool(d.get("expires_at") and d["expires_at"] < now_iso()), "exhausted": bool(d.get("max_uses") and int(d.get("uses_count") or 0) >= int(d["max_uses"]))}


@router.get("/coupons")
async def my_coupons(current_user: User = Depends(get_current_user)):
    docs = await db.discount_codes.find({"seller_id": current_user.id}, {"_id": 0}).sort("created_at", -1).to_list(200)
    return [_coupon_out(d) for d in docs]


@router.post("/coupons", status_code=201)
async def create_coupon(body: CouponBody, current_user: User = Depends(get_current_user)):
    code = body.code.strip().upper()
    if not code.replace("-", "").replace("_", "").isalnum():
        raise HTTPException(status_code=400, detail="El código solo puede tener letras, números, guiones y guiones bajos")
    if bool(body.pct) == bool(body.amount):
        raise HTTPException(status_code=400, detail="Indica un porcentaje o un importe fijo (solo uno)")
    if body.applies_to not in KIND_LABEL:
        raise HTTPException(status_code=400, detail="Ámbito no válido")
    expires = None
    if body.expires_at:
        try:
            dt = datetime.fromisoformat(body.expires_at.replace("Z", "+00:00"))
            if dt.tzinfo is None:
                dt = dt.replace(hour=23, minute=59, second=59, tzinfo=timezone.utc)
            expires = dt.astimezone(timezone.utc).isoformat()
        except ValueError:
            raise HTTPException(status_code=400, detail="Fecha de caducidad no válida")
        if expires < now_iso():
            raise HTTPException(status_code=400, detail="La fecha de caducidad ya pasó")
    if await db.discount_codes.find_one({"seller_id": current_user.id, "code": code}, {"_id": 0, "id": 1}):
        raise HTTPException(status_code=409, detail="Ya tienes un cupón con ese código")
    cur = body.currency.lower()
    doc = {"id": str(uuid.uuid4()), "seller_id": current_user.id, "code": code, "pct": body.pct, "amount_minor": to_minor(body.amount, cur) if body.amount else None, "currency": cur if body.amount else None,
           "applies_to": body.applies_to, "max_uses": body.max_uses, "uses_count": 0, "expires_at": expires, "active": True, "created_at": now_iso()}
    await db.discount_codes.insert_one(dict(doc))
    return _coupon_out(doc)


@router.get("/coupons/stats")
async def coupon_stats(current_user: User = Depends(get_current_user)):
    """Clics del enlace compartido, canjes pagados e ingresos generados por cada cupón del creador."""
    coupons = await db.discount_codes.find({"seller_id": current_user.id}, {"_id": 0}).to_list(200)
    ids = [c["id"] for c in coupons]
    agg = {}
    if ids:
        rows = await db.ledger_entries.aggregate([
            {"$match": {"coupon_id": {"$in": ids}, "status": {"$in": ["paid", "refunded", "partially_refunded"]}}},
            {"$group": {"_id": "$coupon_id", "redemptions": {"$sum": 1}, "revenue_minor": {"$sum": "$total_minor"}, "discount_minor": {"$sum": "$discount_minor"}, "net_minor": {"$sum": "$seller_net_minor"}, "last": {"$max": "$created_at"}}},
        ]).to_list(None)
        agg = {r["_id"]: r for r in rows}
    out = []
    for c in coupons:
        a = agg.get(c["id"], {})
        cur = c.get("currency") or "usd"
        clicks = int(c.get("clicks_count") or 0); red = int(a.get("redemptions") or 0)
        out.append({"id": c["id"], "code": c["code"], "clicks": clicks, "redemptions": red, "conversion_pct": round(red * 100 / clicks, 1) if clicks else None,
                    "revenue": fmt_minor(int(a.get("revenue_minor") or 0), cur), "discount_given": fmt_minor(int(a.get("discount_minor") or 0), cur), "net": fmt_minor(int(a.get("net_minor") or 0), cur), "currency": cur, "last_used_at": a.get("last") or c.get("last_used_at"), "last_click_at": c.get("last_click_at")})
    totals = {"clicks": sum(o["clicks"] for o in out), "redemptions": sum(o["redemptions"] for o in out), "revenue": fmt_minor(sum(int((agg.get(c["id"]) or {}).get("revenue_minor") or 0) for c in coupons), "usd")}
    return {"items": out, "totals": totals}


@router.get("/coupons/{coupon_id}/public")
async def public_coupon(coupon_id: str):
    """Shareable coupon landing data (no auth): who offers it and what it gives."""
    d = await db.discount_codes.find_one({"id": coupon_id}, {"_id": 0})
    if not d:
        raise HTTPException(status_code=404, detail="Cupón no encontrado")
    await db.discount_codes.update_one({"id": coupon_id}, {"$inc": {"clicks_count": 1}, "$set": {"last_click_at": now_iso()}})
    seller = await db.users.find_one({"id": d["seller_id"]}, {"_id": 0, "id": 1, "name": 1, "username": 1})
    prof = await db.user_profiles.find_one({"user_id": d["seller_id"]}, {"_id": 0, "display_name": 1, "avatar_url": 1})
    out = _coupon_out(d)
    valid = out["active"] and not out["expired"] and not out["exhausted"]
    return {"id": d["id"], "code": d["code"], "pct": d.get("pct"), "amount": out["amount"], "currency": d.get("currency"), "applies_to": d.get("applies_to", "all"), "applies_label": KIND_LABEL.get(d.get("applies_to", "all"), "Todo"),
            "expires_at": d.get("expires_at"), "valid": valid, "seller": {"id": d["seller_id"], "name": (prof or {}).get("display_name") or (seller or {}).get("name") or "Creador", "username": (seller or {}).get("username"), "avatar_url": (prof or {}).get("avatar_url")}}


@router.patch("/coupons/{coupon_id}")
async def toggle_coupon(coupon_id: str, current_user: User = Depends(get_current_user)):
    d = await db.discount_codes.find_one({"id": coupon_id, "seller_id": current_user.id}, {"_id": 0})
    if not d:
        raise HTTPException(status_code=404, detail="Cupón no encontrado")
    await db.discount_codes.update_one({"id": coupon_id}, {"$set": {"active": not d.get("active"), "updated_at": now_iso()}})
    return _coupon_out({**d, "active": not d.get("active")})


@router.delete("/coupons/{coupon_id}")
async def delete_coupon(coupon_id: str, current_user: User = Depends(get_current_user)):
    res = await db.discount_codes.delete_one({"id": coupon_id, "seller_id": current_user.id})
    if not res.deleted_count:
        raise HTTPException(status_code=404, detail="Cupón no encontrado")
    return {"deleted": True}


@router.post("/quote")
async def quote(body: CheckoutBody, current_user: User = Depends(get_current_user)):
    """What the buyer will pay and how it splits — shown before confirming."""
    item = await _price_for(body, current_user)
    fees = await get_fees()
    subtotal = item["unit_minor"] * body.quantity
    disc = await _discount(body.discount_code, item.get("seller_id"), subtotal, body.kind, item["currency"])
    base = subtotal - disc["minor"]
    shipping = int(item.get("shipping_minor") or 0)
    pct = fees[CREATOR_KINDS[body.kind]] if body.kind in CREATOR_KINDS else 0.0
    fee = int(round(base * pct / 100))
    cur = item["currency"]
    cfg = await get_money_config()
    est_stripe = L.estimate_stripe_fee(base + shipping, cfg)
    seller_stripe = est_stripe if cfg["stripe_fee_paid_by"] == "seller" else 0
    m = item.get("meta") or {}
    ob = await _octo_b_discount(body, current_user.id, base, shipping, cur)
    charge = base + shipping - ob["minor"]
    est_stripe = L.estimate_stripe_fee(charge, cfg)
    seller_stripe = est_stripe if cfg["stripe_fee_paid_by"] == "seller" else 0
    octo_info = None
    if body.kind == "marketplace" and cur == "usd":
        from services import octo as O
        ocfg = await O.get_config()
        bal = int(((await O._octo_wallet(current_user.id)).get("B")) or 0)
        cap_minor = min(int(base * float(ocfg["marketplace_b_discount_pct"]) / 100), max(0, base + shipping - MIN_CHARGE.get(cur, 50)))
        octo_info = {"pct": ocfg["marketplace_b_discount_pct"], "balance_b": bal, "max_b": min(O.prices_for_minor(cap_minor, ocfg)["B"], bal), "applied_b": ob["b"], "applied": fmt_minor(ob["minor"], cur)}
    return {"name": item["name"], "currency": cur, "subtotal": fmt_minor(subtotal, cur), "discount": fmt_minor(disc["minor"], cur), "discount_code": disc["code"], "shipping": fmt_minor(shipping, cur),
            "total": fmt_minor(charge, cur), "value_total": fmt_minor(base + shipping, cur), "octo_b": octo_info, "bruno_fee_pct": pct, "bruno_fee": fmt_minor(fee, cur), "stripe_fee_estimate": fmt_minor(est_stripe, cur),
            "seller_net": fmt_minor(base - fee + shipping - seller_stripe, cur) if item.get("seller_id") else None,
            "processor_fees_paid_by": cfg["stripe_fee_paid_by"], "discount_funded_by": "seller", "is_platform_sale": body.kind in PLATFORM_KINDS, "accepts_coupons": bool(item.get("seller_id")),
            "quantity": body.quantity, "variant": m.get("variant"), "sale_type": m.get("sale_type") or "one_time", "subscription_interval": m.get("subscription_interval"),
            "delivery_mode": m.get("delivery_mode"), "preparation_days": m.get("preparation_days"), "collects_shipping_address": bool(m.get("shipping_available"))}


@router.post("/checkout")
async def create_checkout(body: CheckoutBody, current_user: User = Depends(get_current_user)):
    item = await _price_for(body, current_user)
    fees = await get_fees()
    cur = item["currency"]
    subtotal = item["unit_minor"] * body.quantity
    disc = await _discount(body.discount_code, item.get("seller_id"), subtotal, body.kind, cur)
    base = subtotal - disc["minor"]
    shipping = int(item.get("shipping_minor") or 0)
    m0 = item.get("meta") or {}
    ob = await _octo_b_discount(body, current_user.id, base, shipping, cur) if m0.get("sale_type") != "subscription" else {"b": 0, "minor": 0}
    value_total = base + shipping           # valor COMPLETO que recibe el vendedor (en A)
    total = value_total - ob["minor"]       # lo que se cobra con tarjeta
    if total < MIN_CHARGE.get(cur, 50):
        raise HTTPException(status_code=400, detail="Importe inferior al mínimo permitido")
    pct = fees[CREATOR_KINDS[body.kind]] if body.kind in CREATOR_KINDS else 0.0
    fee = int(round(base * pct / 100))

    seller_acct = None
    if item.get("seller_id"):
        if body.kind == "live_ticket":
            paid = await db.ledger_entries.find_one({"kind": "live_ticket", "buyer_id": current_user.id, "meta.live_id": body.ref_id, "status": "paid"}, {"_id": 0, "id": 1})
            if paid:
                raise HTTPException(status_code=400, detail="Ya tienes entrada para este live")
        # La plataforma cobra; el vendedor no necesita cuenta conectada para vender: su neto se acumula "en espera" hasta completar el onboarding.
        acct = await db.connected_accounts.find_one({"user_id": item["seller_id"]}, {"_id": 0, "account_id": 1})
        seller_acct = (acct or {}).get("account_id")

    if body.kind == "card_activation":
        reuse = await _reuse_open_session(body, current_user.id)
        if reuse:
            return reuse
    entry_id = str(uuid.uuid4())
    m = item.get("meta") or {}
    is_sub = body.kind == "marketplace" and m.get("sale_type") == "subscription"
    if ob["b"] > 0:
        # Reserva la B del comprador ahora (débito atómico, sin negativos); se quema al confirmarse el pago o se devuelve si la sesión expira/falla.
        from services import octo as O
        try:
            await O.spend(current_user.id, "B", ob["b"], idem=f"mkt_b_hold:{entry_id}", kind="marketplace_discount_hold", ref={"ledger_id": entry_id, "product_id": body.ref_id, "minor": ob["minor"]}, note=f"Descuento Octo Plata · {item['name'][:60]}")
        except O.InsufficientFunds as e:
            raise HTTPException(status_code=402, detail={"code": "octo_insufficient", "message": "Saldo de Octo Plata insuficiente", "currency": "B", "balance": e.balance, "needed": e.needed})
        m = {**m, "octo_b": ob["b"], "octo_b_minor": ob["minor"]}
    unit = item["unit_minor"] if not (disc["minor"] or ob["minor"]) else max(1, int((base - ob["minor"]) / body.quantity))
    price_data = {"currency": cur, "unit_amount": unit, "product_data": {"name": item["name"]}}
    if is_sub:
        price_data["recurring"] = {"interval": m.get("subscription_interval") or "month"}
    line_items = [{"price_data": price_data, "quantity": body.quantity}]
    if ob["minor"] and unit * body.quantity != base - ob["minor"]:  # redondeo del precio unitario: ajustar en la línea para cobrar exactamente el total
        line_items = [{"price_data": {"currency": cur, "unit_amount": base - ob["minor"], "product_data": {"name": item["name"] + (f" ×{body.quantity}" if body.quantity > 1 else "")}}, "quantity": 1}]
    if shipping:
        ship_pd = {"currency": cur, "unit_amount": shipping, "product_data": {"name": "Envío"}}
        if is_sub:
            ship_pd["recurring"] = {"interval": m.get("subscription_interval") or "month"}
        line_items.append({"price_data": ship_pd, "quantity": 1})
    meta = {"ledger_id": entry_id, "kind": body.kind, "ref_id": body.ref_id, "buyer_id": current_user.id, "seller_id": item.get("seller_id") or ""}
    kwargs = dict(mode="subscription" if is_sub else "payment", line_items=line_items, client_reference_id=entry_id,
                  **({"expires_at": int(_time.time()) + CHECKOUT_TTL_MINUTES * 60} if body.kind in ("marketplace", "premium_template", "card_activation", "avatar_body") and not is_sub else {}),
                  success_url=f"{body.origin_url}/payment/success?session_id={{CHECKOUT_SESSION_ID}}&kind={body.kind}&ref={body.ref_id}",
                  cancel_url=f"{body.origin_url}/payment/cancel?kind={body.kind}&ref={body.ref_id}", metadata=meta)
    if is_sub:
        kwargs["subscription_data"] = {"metadata": meta}
    else:
        kwargs["payment_intent_data"] = {"metadata": {"ledger_id": entry_id, "kind": body.kind, "seller_id": item.get("seller_id") or ""}}
    if body.kind == "marketplace" and m.get("shipping_available"):
        kwargs["shipping_address_collection"] = {"allowed_countries": SHIP_COUNTRIES}
    try:
        session = stripe.checkout.Session.create(locale=stripe_locale(), **kwargs)
    except stripe.error.StripeError as e:
        if ob["b"] > 0:
            from services import octo as O
            await O.credit(current_user.id, "B", ob["b"], idem=f"mkt_b_release:{entry_id}", kind="marketplace_discount_release", ref={"ledger_id": entry_id}, note="Descuento Octo Plata devuelto (pago no iniciado)")
        raise _stripe_unavailable(e)
    entry = {"id": entry_id, "kind": body.kind, "ref_id": body.ref_id, "buyer_id": current_user.id, "seller_id": item.get("seller_id"), "seller_account": seller_acct,
             "currency": cur, "subtotal_minor": subtotal, "discount_minor": disc["minor"], "discount_code": disc["code"], "shipping_minor": shipping, "total_minor": total, "value_total_minor": value_total, "octo_b": ob["b"], "octo_b_minor": ob["minor"],
             "fee_pct": pct, "fee_minor": fee, "seller_net_minor": (base - fee + shipping) if item.get("seller_id") else 0, "platform_revenue_minor": total if body.kind in PLATFORM_KINDS else fee, "split_model": "platform_collects",
             "refunded_minor": 0, "disputed": False, "status": "initiated", "session_id": session.id, "payment_intent": None, "meta": m, "name": item["name"],
             "quantity": body.quantity, "created_at": now_iso(), "updated_at": now_iso(), "fee_snapshot": fees, "coupon_id": disc.get("coupon_id"), "origin_url": body.origin_url.rstrip("/")}
    await db.ledger_entries.insert_one(dict(entry))
    return {"checkout_url": session.url, "session_id": session.id, "ledger_id": entry_id}


async def _reuse_open_session(body: CheckoutBody, buyer_id: str) -> Optional[dict]:
    """Una sola sesión de Stripe abierta por tarjeta: si existe y sigue 'open' se devuelve la misma; si caducó se marca y se crea otra."""
    q = {"kind": body.kind, "ref_id": body.ref_id, "buyer_id": buyer_id, "status": "initiated", "parent_id": {"$exists": False}}
    async for e in db.ledger_entries.find(q, {"_id": 0, "id": 1, "session_id": 1}).sort("created_at", -1):
        try:
            sess = stripe.checkout.Session.retrieve(e["session_id"])
        except stripe.error.StripeError:
            continue
        if sess.get("status") == "open" and sess.get("url"):
            return {"checkout_url": sess["url"], "session_id": sess["id"], "ledger_id": e["id"], "reused": True}
        if sess.get("status") == "expired":
            await db.ledger_entries.update_one({"id": e["id"]}, {"$set": {"status": "expired", "updated_at": now_iso()}})
    return None


async def _refund_duplicate_activation(entry: dict, existing: dict):
    """Pago duplicado de una tarjeta ya activada (p. ej. dos pestañas): se reembolsa íntegro y se deja rastro, nunca se cobra dos veces."""
    pi = entry.get("payment_intent")
    if not pi:
        return
    try:
        r = stripe.Refund.create(payment_intent=pi, reason="duplicate", idempotency_key=f"dup-activation:{entry['id']}")
    except stripe.error.StripeError as e:
        logger.error("refund duplicado de activación falló %s: %s", entry["id"], e)
        await db.ledger_entries.update_one({"id": entry["id"]}, {"$set": {"meta.duplicate_of": existing.get("ledger_id"), "meta.refund_error": str(e)[:200], "updated_at": now_iso()}})
        return
    await db.ledger_entries.update_one({"id": entry["id"]}, {"$set": {"status": "refunded", "refunded_minor": int(entry.get("total_minor") or 0), "meta.duplicate_of": existing.get("ledger_id"), "meta.refund_id": r.id, "updated_at": now_iso()}})


# ───────────────────────── fulfilment + webhook ─────────────────────────
async def _fulfil(entry: dict):
    k, m = entry["kind"], entry.get("meta") or {}
    ts = now_iso()
    if k == "live_ticket":
        await db.live_tickets.update_one({"live_id": m["live_id"], "user_id": entry["buyer_id"]}, {"$set": {"live_id": m["live_id"], "user_id": entry["buyer_id"], "ledger_id": entry["id"], "paid_at": ts}, "$setOnInsert": {"id": str(uuid.uuid4())}}, upsert=True)
        await db.lives.update_one({"id": m["live_id"]}, {"$inc": {"tickets_sold": 1, "ticket_revenue_minor": entry["total_minor"]}})
    elif k == "gift":
        await db.lives.update_one({"id": m["live_id"]}, {"$inc": {"total_gifts": 1, "paid_gift_revenue_minor": entry["total_minor"]}})
        await db.live_gifts.insert_one({"id": str(uuid.uuid4()), "live_id": m["live_id"], "from_user_id": entry["buyer_id"], "gift_type": m.get("gift_type"), "paid": True, "amount_minor": entry["total_minor"], "currency": entry["currency"], "ledger_id": entry["id"], "created_at": ts})
        try:
            from routers.lives import _broadcast
            buyer = await db.users.find_one({"id": entry["buyer_id"]}, {"_id": 0, "name": 1})
            await _broadcast(m["live_id"], {"type": "gift", "gift_type": m.get("gift_type"), "amount": 1, "value": fmt_minor(entry["total_minor"], entry["currency"]), "paid": True, "currency": entry["currency"], "user_name": (buyer or {}).get("name", "Alguien")})
        except Exception:
            pass
    elif k == "marketplace":
        await _fulfil_marketplace_direct(entry, m, ts)
    elif k == "piup":
        await db.piup_orders.update_one({"id": m["piup_order_id"]}, {"$set": {"payment_status": "paid", "status": "paid", "ledger_id": entry["id"], "paid_at": ts, "payment_intent": entry.get("payment_intent")}, "$push": {"history": {"status": "paid", "at": ts, "by": "stripe"}}})
        o = await db.piup_orders.find_one({"id": m["piup_order_id"]}, {"_id": 0, "product_id": 1, "quantity": 1})
        if o:
            await db.piup_products.update_one({"id": o["product_id"], "stock": {"$ne": None}}, {"$inc": {"stock": -int(o.get("quantity") or 1), "sold": int(o.get("quantity") or 1)}})
            await db.piup_products.update_one({"id": o["product_id"], "stock": None}, {"$inc": {"sold": int(o.get("quantity") or 1)}})
    elif k == "marketplace_order":
        await _fulfil_marketplace_order(entry)
    elif k == "credits":
        await credit_wallet(entry["buyer_id"], int(m.get("credits_minor") or entry["subtotal_minor"]) * int(entry.get("quantity") or 1), entry["id"], entry["name"])
    elif k == "mall_store":
        await db.mall_stores.update_one({"id": m["store_id"], "status": "pending_payment"}, {"$set": {"status": "active", "fee_paid": True, "paid_ledger_id": entry["id"], "paid_at": ts, "updated_at": ts}})
    elif k == "premium_template":
        from routers.premium_templates import grant_license
        await grant_license(user_id=m.get("owner_id") or entry["buyer_id"], card_id=m["card_id"], template_id=m["template_id"], paid_via="stripe", ledger_id=entry["id"], amount_minor=int(entry.get("total_minor") or 0), gifted_by=entry["buyer_id"] if m.get("gift") else None, channel_tx_id=entry.get("payment_intent"))
    elif k == "card_activation":
        from routers.card_activation import grant_entitlement, entitlement_of
        existing = await entitlement_of(m["card_id"])
        if existing and existing.get("ledger_id") != entry["id"]:
            await _refund_duplicate_activation(entry, existing)
            return
        await grant_entitlement(user_id=m.get("owner_id") or entry["buyer_id"], card_id=m["card_id"], card_type=m.get("card_type") or "", paid_via="stripe", ledger_id=entry["id"], amount_minor=int(entry.get("total_minor") or 0), currency=entry.get("currency") or "usd", template_id=m.get("template_id"), channel_tx_id=entry.get("payment_intent"))
        if m.get("template_id"):
            from routers.premium_templates import grant_license
            from utils import premium_templates as PT
            await grant_license(user_id=m.get("owner_id") or entry["buyer_id"], card_id=m["card_id"], template_id=m["template_id"], paid_via="stripe", ledger_id=entry["id"], amount_minor=PT.usd_minor_of(m["template_id"]), channel_tx_id=entry.get("payment_intent"))
    elif k == "avatar_body":
        from services import avatar_bodies as AB
        await AB.grant(user_id=m.get("owner_id") or entry["buyer_id"], body=m["body"], channel="stripe_web", channel_tx_id=entry.get("payment_intent"), ledger_id=entry["id"], amount_minor=int(entry.get("total_minor") or 0))
    elif k == "promotion":
        from datetime import timedelta
        ends = (datetime.now(timezone.utc) + timedelta(days=int(m.get("days") or 7))).isoformat()
        await db.promotions.update_one({"ledger_id": entry["id"]}, {"$set": {"id": str(uuid.uuid4()), "ledger_id": entry["id"], "post_id": m["post_id"], "user_id": entry["buyer_id"], "package": m.get("package"), "status": "active", "starts_at": ts, "ends_at": ends, "is_ad": True, "impressions": 0, "clicks": 0}}, upsert=True)
        await db.posts.update_one({"id": m["post_id"]}, {"$set": {"is_promoted": True, "promoted_until": ends, "is_ad": True}})


async def _fulfil_marketplace_direct(entry: dict, m: dict, ts: str):
    """Compra directa («Comprar») de un producto: pedido completo para comprador y vendedor, con variante, entrega y dirección; stock por variante."""
    from datetime import timedelta
    p = await db.marketplace_products.find_one({"id": m["product_id"]}, {"_id": 0}) or {}
    qty = int(entry.get("quantity") or 1)
    cur = entry["currency"]
    unit_minor = int(entry["subtotal_minor"] / qty) if qty else int(entry["subtotal_minor"])
    variant = m.get("variant")
    prep_days = m.get("preparation_days") if (m.get("delivery_mode") == "prepared") else None
    ready_by = (datetime.now(timezone.utc) + timedelta(days=int(prep_days))).isoformat() if prep_days else None
    ship_addr = m.get("shipping_address")
    oid = str(uuid.uuid4())
    sub = m.get("sale_type") == "subscription"
    doc = {"id": oid, "order_id": entry["id"], "ledger_id": entry["id"], "buyer_id": entry["buyer_id"], "seller_id": entry["seller_id"], "currency": cur,
           "items": [{"product_id": m["product_id"], "title": p.get("title") or entry.get("name"), "image": m.get("image"), "price": fmt_minor(unit_minor, cur), "quantity": qty,
                      "subtotal": fmt_minor(entry["subtotal_minor"], cur), "variant": variant, "variant_label": (variant or {}).get("name")}],
           "subtotal_minor": entry["subtotal_minor"], "shipping_minor": int(entry.get("shipping_minor") or 0), "discount_minor": int(entry.get("discount_minor") or 0), "total_minor": int(entry.get("value_total_minor") or entry["total_minor"]),
           "charged_minor": entry["total_minor"], "octo_b": int(entry.get("octo_b") or 0), "octo_b_minor": int(entry.get("octo_b_minor") or 0),
           "bruno_fee_minor": int(entry.get("fee_minor") or 0), "seller_net_minor": int(entry.get("seller_net_minor") or 0), "delivery_mode": "ship" if ship_addr or (m.get("shipping_available") and entry.get("shipping_minor")) else "chat",
           "address": ship_addr, "fulfillment": {"mode": m.get("delivery_mode") or "immediate", "preparation_days": prep_days, "ready_by": ready_by},
           "sale_type": "subscription" if sub else "one_time", "subscription_id": m.get("subscription_id"), "billing_reason": m.get("billing_reason") or ("subscription_create" if sub else None),
           "status": "paid", "history": [{"status": "paid", "at": ts, "by": "stripe"}], "carrier": None, "tracking_number": None, "payment_intent": entry.get("payment_intent"),
           "paid_in_bruno": True, "created_at": ts, "updated_at": ts, "product_id": m["product_id"], "quantity": qty}
    await db.marketplace_orders.update_one({"ledger_id": entry["id"]}, {"$set": doc}, upsert=True)
    try:  # OCTO B: compra y venta completadas (una vez por pedido)
        from services import octo as O
        await O.earn(entry["buyer_id"], "marketplace_purchase", idem=f"mkt_buy:{oid}", ref={"order_id": oid, "ledger_id": entry["id"]})
        await O.earn(entry["seller_id"], "marketplace_sale", idem=f"mkt_sell:{oid}", ref={"order_id": oid, "ledger_id": entry["id"]})
        if int(entry.get("octo_b") or 0) > 0:  # la B reservada queda QUEMADA (sale de circulación)
            await db.octo_movements.update_one({"idem": f"mkt_b_hold:{entry['id']}"}, {"$set": {"kind": "marketplace_discount_burn", "note": f"Descuento Octo Plata quemado · pedido {oid[:8].upper()}", "ref.order_id": oid, "burned_at": ts}})
    except Exception as e:
        logger.warning(f"octo marketplace credit failed {oid}: {e}")
    if m.get("billing_reason") == "subscription_cycle":
        return  # renovación: no descuenta stock físico otra vez
    if variant and variant.get("id"):
        await db.marketplace_products.update_one({"id": m["product_id"], "variants": {"$elemMatch": {"id": variant["id"], "stock": {"$ne": None}}}}, {"$inc": {"variants.$.stock": -qty}})
    await db.marketplace_products.update_one({"id": m["product_id"], "stock": {"$ne": None}}, {"$inc": {"stock": -qty, "sold_count": qty}})
    await db.marketplace_products.update_one({"id": m["product_id"], "stock": None}, {"$inc": {"sold_count": qty}})
    await db.marketplace_products.update_one({"id": m["product_id"], "stock": {"$lte": 0, "$ne": None}}, {"$set": {"status": "sold"}})


async def _fulfil_marketplace_order(entry: dict):
    """Cart paid (tarjeta u Octo Oro): children → paid, stock down, cart cleared, cada vendedor cobra el valor COMPLETO de su parte en el libro (retirable), sellers notified."""
    ts = now_iso()
    pi = entry.get("payment_intent")
    octo_a = entry.get("paid_via") == "octo_a"
    by = "octo" if octo_a else "stripe"
    children = await db.ledger_entries.find({"parent_id": entry["id"]}, {"_id": 0}).to_list(50)
    cfg = await get_money_config()
    value_total = sum(int(c["total_minor"]) for c in children) or int(entry.get("value_total_minor") or entry["total_minor"])
    total_fee = 0 if octo_a else await L.stripe_fee_for_payment_intent(pi, entry["total_minor"], cfg)
    if int(entry.get("octo_b_minor") or 0) > 0:  # la parte pagada con Plata la cubre la plataforma (asiento propio) y la Plata reservada se quema
        await L.post_entry(idem_key=f"pi:{pi}:octo_subsidy", user_id=L.PLATFORM, source="octo_subsidy", gross_minor=0, stripe_fee_minor=0, bruno_fee_minor=0, net_minor=-int(entry["octo_b_minor"]), currency=entry["currency"],
                           ref={"order_id": entry["id"], "payment_intent": pi, "octo_b": int(entry.get("octo_b") or 0), "buyer_id": entry["buyer_id"]}, name=f"Descuento Octo Plata · {entry.get('name') or ''}", release_days=0)
        await db.octo_movements.update_one({"idem": f"mkt_b_hold:{entry['id']}"}, {"$set": {"kind": "marketplace_discount_burn", "note": f"Descuento Octo Plata quemado · pedido {entry['id'][:8].upper()}", "burned_at": ts}})
    for c in children:
        child_pi = f"{pi}:{c['id']}" if octo_a else pi  # con Oro cada hijo tiene su propia referencia de pago (reembolsos independientes)
        await db.ledger_entries.update_one({"id": c["id"]}, {"$set": {"status": "paid", "paid_at": ts, "payment_intent": child_pi, "updated_at": ts}})
        upd = {"status": "paid", "paid_at": ts, "payment_intent": child_pi, "updated_at": ts}
        # tarifa Stripe prorrateada por vendedor según su parte del valor (0 con Octo Oro: la tarifa ya se absorbió al vender el Oro)
        share_fee = int(round(total_fee * (c["total_minor"] / value_total))) if value_total else 0
        out = await L.credit_sale(idem_base=f"pi:{pi}:child:{c['id']}", seller_id=c["seller_id"], source="marketplace", gross_minor=c["total_minor"], fee_pct=c["fee_pct"], payment_intent=child_pi, currency=c["currency"],
                                  name=c.get("name") or "Pedido Marketplace", ref={"order_id": entry["id"], "ledger_entry_id": c["id"], "buyer_id": entry["buyer_id"], "store_id": c.get("store_id"), "paid_via": entry.get("paid_via") or "stripe"},
                                  stripe_fee_minor=share_fee, bruno_fee_minor=c.get("fee_minor"))  # la comisión exacta de la cotización (por tipo de tienda, sin envío)
        se = (out or {}).get("seller") or {}
        if se.get("net_minor") is not None:  # el pedido refleja el neto real (tras comisión BRUNO y tarifa Stripe), como la cotización
            upd["seller_net_minor"], upd["stripe_fee_minor"] = int(se["net_minor"]), int(se.get("stripe_fee_minor") or 0)
            await db.ledger_entries.update_one({"id": c["id"]}, {"$set": {"seller_net_minor": int(se["net_minor"]), "stripe_fee_minor": int(se.get("stripe_fee_minor") or 0)}})
        await db.marketplace_orders.update_one({"id": c["id"]}, {"$set": upd, "$push": {"history": {"status": "paid", "at": ts, "by": by}}})
        try:  # OCTO B: compra/venta completadas por pedido
            from services import octo as O
            await O.earn(entry["buyer_id"], "marketplace_purchase", idem=f"mkt_buy:{c['id']}", ref={"order_id": c["id"], "ledger_id": entry["id"]})
            await O.earn(c["seller_id"], "marketplace_sale", idem=f"mkt_sell:{c['id']}", ref={"order_id": c["id"], "ledger_id": entry["id"]})
        except Exception as e:
            logger.warning(f"octo cart credit failed {c['id']}: {e}")
        for it in c.get("meta", {}).get("items", []):
            await db.marketplace_products.update_one({"id": it["product_id"], "stock": {"$ne": None}}, {"$inc": {"stock": -int(it["quantity"]), "sold_count": int(it["quantity"])}})
            await db.marketplace_products.update_one({"id": it["product_id"], "stock": {"$lte": 0, "$ne": None}}, {"$set": {"status": "sold"}})
        asyncio.create_task(_notify_sale({**c, "kind": "marketplace", "status": "paid"}))
    await db.shopping_carts.delete_one({"user_id": entry["buyer_id"]})
    await _hold_verified_delivery(entry)


async def _hold_verified_delivery(entry: dict):
    """Entrega verificada (B-MALL): retiene el neto del vendedor de cada pedido pagado hasta que el comprador confirme (services/verified_delivery)."""
    if entry.get("kind") not in ("marketplace", "marketplace_order"):
        return
    from services import verified_delivery as VD
    async for o in db.marketplace_orders.find({"$or": [{"ledger_id": entry["id"]}, {"order_id": entry["id"]}], "status": "paid"}, {"_id": 0}):
        try:
            await VD.hold(o)
        except Exception as e:  # noqa: BLE001
            logger.warning(f"verified delivery hold failed {o.get('id')}: {e}")


def _session_shipping(session: dict) -> Optional[dict]:
    sd = session.get("shipping_details") or (session.get("collected_information") or {}).get("shipping_details") or {}
    addr = sd.get("address") or {}
    if not addr:
        return None
    return {"name": sd.get("name"), "phone": (session.get("customer_details") or {}).get("phone"), "line1": addr.get("line1"), "line2": addr.get("line2"), "city": addr.get("city"),
            "state": addr.get("state"), "postal_code": addr.get("postal_code"), "country": addr.get("country")}


async def _mark_paid(session: dict) -> Optional[dict]:
    pi = session.get("payment_intent")
    extra = {}
    if session.get("mode") == "subscription":
        # Suscripción de marketplace: la primera factura es el cobro; su id sirve de clave idempotente (no hay payment_intent en la sesión)
        pi = pi or (f"in:{session.get('invoice')}" if session.get("invoice") else None)
        extra = {"meta.subscription_id": session.get("subscription"), "meta.billing_reason": "subscription_create"}
    ship = _session_shipping(session)
    if ship:
        extra["meta.shipping_address"] = ship
    entry = await db.ledger_entries.find_one_and_update({"session_id": session["id"], "status": {"$nin": ["paid", "refunded", "partially_refunded"]}, "parent_id": {"$exists": False}},
                                                        {"$set": {"status": "paid", "paid_at": now_iso(), "payment_intent": pi, "updated_at": now_iso(), **extra}}, projection={"_id": 0}, return_document=ReturnDocument.AFTER)
    if entry:
        await _fulfil({**entry, "payment_intent": pi})
        await _ledger_credit({**entry, "payment_intent": pi})
        await _hold_verified_delivery(entry)
        if entry.get("coupon_id"):
            await db.discount_codes.update_one({"id": entry["coupon_id"]}, {"$inc": {"uses_count": 1}, "$set": {"last_used_at": now_iso()}})
        asyncio.create_task(_send_receipt(entry, quiet=True))
        if entry.get("seller_id"):
            asyncio.create_task(_notify_sale(entry))
    return entry


LEDGER_SOURCE = {"live_ticket": "live_ticket", "gift": "gift", "marketplace": "marketplace", "piup": "platform_sale", "promotion": "platform_sale", "mall_store": "platform_sale", "credits": "coins_sale", "premium_template": "platform_sale", "avatar_body": "platform_sale"}


async def _ledger_credit(entry: dict):
    """Asiento inmutable del cobro confirmado (idempotente por payment_intent). Pedidos multi-vendedor: lo hace _fulfil_marketplace_order por hijo."""
    k, pi = entry["kind"], entry.get("payment_intent")
    if k == "marketplace_order" or not pi:
        return
    base_ref = {"order_id": entry["id"], "ref_id": entry.get("ref_id"), "buyer_id": entry.get("buyer_id"), "kind": k}
    try:
        if k in CREATOR_KINDS and entry.get("seller_id"):
            gross_value = int(entry.get("value_total_minor") or entry["total_minor"])  # con descuento Octo B el vendedor recibe el valor COMPLETO
            stripe_fee_real = await L.stripe_fee_for_payment_intent(pi, entry["total_minor"], await get_money_config()) if gross_value != entry["total_minor"] else None
            out = await L.credit_sale(idem_base=f"pi:{pi}", seller_id=entry["seller_id"], source=LEDGER_SOURCE[k], gross_minor=gross_value, fee_pct=float(entry.get("fee_pct") or 0), payment_intent=pi,
                                      currency=entry["currency"], name=entry.get("name") or k, ref=base_ref, stripe_fee_minor=stripe_fee_real)
            if int(entry.get("octo_b_minor") or 0) > 0:  # la parte pagada con B la cubre la plataforma: asiento negativo propio, ligado al pedido
                await L.post_entry(idem_key=f"pi:{pi}:octo_subsidy", user_id=L.PLATFORM, source="octo_subsidy", gross_minor=0, stripe_fee_minor=0, bruno_fee_minor=0, net_minor=-int(entry["octo_b_minor"]), currency=entry["currency"],
                                   ref={**base_ref, "payment_intent": pi, "octo_b": int(entry.get("octo_b") or 0)}, name=f"Descuento Octo Plata · {entry.get('name') or ''}", release_days=0)
            seller_entry = (out or {}).get("seller") or {}
            if k == "marketplace" and seller_entry.get("net_minor") is not None:
                # El pedido muestra lo que realmente recibe el vendedor (bruto − comisión BRUNO − tarifa Stripe), igual que la cotización
                await db.marketplace_orders.update_one({"ledger_id": entry["id"]}, {"$set": {"seller_net_minor": int(seller_entry["net_minor"]), "stripe_fee_minor": int(seller_entry.get("stripe_fee_minor") or 0)}})
                await db.ledger_entries.update_one({"id": entry["id"]}, {"$set": {"seller_net_minor": int(seller_entry["net_minor"]), "stripe_fee_minor": int(seller_entry.get("stripe_fee_minor") or 0)}})
        else:
            await L.credit_platform_sale(idem_key=f"pi:{pi}:platform", source=LEDGER_SOURCE.get(k, "platform_sale"), gross_minor=entry["total_minor"], payment_intent=pi, currency=entry["currency"], name=entry.get("name") or k, ref=base_ref)
    except Exception as e:
        logger.error(f"ledger credit failed for {entry['id']}: {e}")


SALE_LABEL = {"live_ticket": "una entrada a tu live", "gift": "un regalo en tu live", "marketplace": "un producto de tu tienda", "marketplace_order": "productos de tu tienda"}


async def _notify_sale(entry: dict):
    """Creator alert for every sale: in-app notification (+WS), push and a real email."""
    seller_id = entry["seller_id"]
    cur = entry["currency"]
    net = fmt_minor(entry["seller_net_minor"], cur)
    net_label = f"{net:,.2f} {cur.upper()}" if cur not in ZERO_DECIMAL else f"{int(net):,} {cur.upper()}"
    buyer = await db.users.find_one({"id": entry["buyer_id"]}, {"_id": 0, "name": 1}) or {}
    what = SALE_LABEL.get(entry["kind"], "algo")
    msg = f"{buyer.get('name') or 'Alguien'} compró {what} · {entry['name']} · recibes {net_label}"
    try:
        notif = {"id": str(uuid.uuid4()), "user_id": seller_id, "actor_id": entry["buyer_id"], "type": "sale", "message": msg, "from_user_id": entry["buyer_id"],
                 "target_id": entry["id"], "target_type": "sale", "url": "/earnings", "is_read": False, "created_at": now_iso()}
        await db.notifications.insert_one(dict(notif))
        from utils.notification_realtime import emit_notification_ws
        await emit_notification_ws(notif)
    except Exception as e:
        logger.warning(f"sale notification failed: {e}")
    try:
        from routers.push_notifications import send_push_notification, NotificationPayload
        await send_push_notification(seller_id, NotificationPayload(title="Nueva venta en BRUNO", body=msg, url="/earnings", tag=f"sale-{entry['id']}"))
    except Exception as e:
        logger.warning(f"sale push failed: {e}")
    seller = await db.users.find_one({"id": seller_id}, {"_id": 0, "email": 1, "name": 1}) or {}
    if not seller.get("email"):
        return
    app_url = (entry.get("origin_url") or os.environ.get("FRONTEND_URL") or "").rstrip("/")
    try:
        html = sale_html(seller_name=seller.get("name") or "hola", item_name=entry["name"], buyer_name=buyer.get("name") or "Un comprador", kind_label=KIND_RECEIPT.get(entry["kind"], entry["kind"]),
                         total=f"{fmt_minor(entry['total_minor'], cur):,.2f} {cur.upper()}", fee=f"{fmt_minor(entry['fee_minor'], cur):,.2f} {cur.upper()} ({entry['fee_pct']} %)", net=net_label,
                         app_url=app_url if app_url.startswith("https://") else None)
        await send_email(to=seller["email"], subject=f"Nueva venta · {entry['name'][:60]}", html=html)
        await db.ledger_entries.update_one({"id": entry["id"]}, {"$set": {"sale_email_sent_at": now_iso()}})
    except Exception as e:
        logger.warning(f"sale email failed for {entry['id']}: {getattr(e, 'detail', e)}")


KIND_RECEIPT = {"live_ticket": "Entrada a live privado", "gift": "Regalo en vivo", "marketplace": "Compra en Marketplace", "marketplace_order": "Pedido Marketplace", "piup": "Pedido PIUP", "promotion": "Promoción de publicación", "credits": "Octo Oro", "mall_store": "Tienda adicional en el B-MALL", "premium_template": "Plantilla premium de tarjeta", "avatar_body": "Cuerpo premium de avatar"}


async def _send_receipt(entry: dict, quiet: bool = False) -> Optional[str]:
    """Email receipt to the buyer (server-side template, recipient from DB). Never blocks fulfilment."""
    buyer = await db.users.find_one({"id": entry["buyer_id"]}, {"_id": 0, "email": 1, "name": 1})
    if not buyer or not buyer.get("email"):
        return None
    seller = await db.users.find_one({"id": entry["seller_id"]}, {"_id": 0, "name": 1}) if entry.get("seller_id") else None
    cur = entry["currency"]
    money = lambda m: f"{fmt_minor(int(m), cur):,.2f} {cur.upper()}" if cur not in ZERO_DECIMAL else f"{int(m):,} {cur.upper()}"
    paid_at = entry.get("paid_at") or entry["created_at"]
    try:
        date_label = datetime.fromisoformat(paid_at).strftime("%d/%m/%Y %H:%M UTC")
    except ValueError:
        date_label = paid_at[:16]
    app_url = (entry.get("origin_url") or os.environ.get("FRONTEND_URL") or "").rstrip("/")
    html = receipt_html(buyer_name=buyer.get("name") or "hola", item_name=entry["name"], kind_label=KIND_RECEIPT.get(entry["kind"], entry["kind"]), date_label=date_label,
                        receipt_no=entry["id"][:8].upper(), subtotal=money(entry["subtotal_minor"]), discount=money(entry["discount_minor"]) if entry.get("discount_minor") else None,
                        discount_code=entry.get("discount_code"), shipping=money(entry["shipping_minor"]) if entry.get("shipping_minor") else None, total=money(entry["total_minor"]),
                        seller_name=(seller or {}).get("name"), app_url=app_url if app_url.startswith("https://") else None)
    try:
        email_id = await send_email(to=buyer["email"], subject=f"Recibo BRUNO · {entry['name'][:60]}", html=html)
        await db.ledger_entries.update_one({"id": entry["id"]}, {"$set": {"receipt_sent_at": now_iso(), "receipt_email_id": email_id, "receipt_to": buyer["email"]}})
        return email_id
    except HTTPException as e:
        await db.ledger_entries.update_one({"id": entry["id"]}, {"$set": {"receipt_error": str(e.detail)[:200], "receipt_error_at": now_iso()}})
        if quiet:
            logger.warning(f"Receipt not sent for {entry['id']}: {e.detail}")
            return None
        raise
    except Exception as e:
        logger.error(f"Receipt failed for {entry['id']}: {e}")
        await db.ledger_entries.update_one({"id": entry["id"]}, {"$set": {"receipt_error": str(e)[:200], "receipt_error_at": now_iso()}})
        return None


@router.post("/purchases/{ledger_id}/receipt")
async def resend_receipt(ledger_id: str, current_user: User = Depends(get_current_user)):
    entry = await db.ledger_entries.find_one({"id": ledger_id, "buyer_id": current_user.id}, {"_id": 0})
    if not entry:
        raise HTTPException(status_code=404, detail="Compra no encontrada")
    if entry["status"] not in ("paid", "partially_refunded", "refunded"):
        raise HTTPException(status_code=400, detail="Esta compra aún no está pagada")
    recent = entry.get("receipt_sent_at")
    if recent and (datetime.now(timezone.utc) - datetime.fromisoformat(recent)).total_seconds() < 60:
        raise HTTPException(status_code=429, detail="Acabamos de enviarte el recibo. Espera un minuto.")
    email_id = await _send_receipt(entry)
    return {"sent": bool(email_id), "to": (await db.users.find_one({"id": current_user.id}, {"_id": 0, "email": 1}) or {}).get("email")}


@router.get("/status/{session_id}")
async def payment_status(session_id: str):
    entry = await db.ledger_entries.find_one({"session_id": session_id}, {"_id": 0, "status": 1, "kind": 1, "ref_id": 1})
    if not entry:
        raise HTTPException(status_code=404, detail="Pago no encontrado")
    if entry["status"] not in ("paid", "refunded", "partially_refunded"):
        try:  # webhook fallback — same idempotent guard
            s = stripe.checkout.Session.retrieve(session_id)
            if s.get("payment_status") == "paid":
                await _mark_paid(s)
                entry["status"] = "paid"
            elif s.get("status") == "expired":
                await db.ledger_entries.update_one({"session_id": session_id, "status": "initiated"}, {"$set": {"status": "expired", "updated_at": now_iso()}})
                entry["status"] = "expired"
        except stripe.error.StripeError:
            pass
    return {"session_id": session_id, "status": entry["status"], "kind": entry["kind"], "ref_id": entry["ref_id"]}


async def _renew_marketplace_subscription(invoice: dict):
    """Renovación de una suscripción de marketplace: nueva entrada en el libro (clave = factura), pedido de renovación y abono al vendedor."""
    sub_id = invoice.get("subscription") or ((invoice.get("parent") or {}).get("subscription_details") or {}).get("subscription")
    if not sub_id:
        return
    parent = await db.ledger_entries.find_one({"meta.subscription_id": sub_id, "kind": "marketplace", "parent_id": {"$exists": False}}, {"_id": 0}, sort=[("created_at", 1)])
    if not parent:
        return
    pi = f"in:{invoice['id']}"
    if await db.ledger_entries.find_one({"payment_intent": pi}, {"_id": 0, "id": 1}):
        return
    ts = now_iso()
    entry = {**parent, "id": str(uuid.uuid4()), "session_id": None, "status": "paid", "paid_at": ts, "payment_intent": pi, "created_at": ts, "updated_at": ts,
             "meta": {**(parent.get("meta") or {}), "billing_reason": "subscription_cycle", "renews_ledger_id": parent["id"], "invoice_id": invoice["id"]}}
    entry.pop("_id", None)
    await db.ledger_entries.insert_one(dict(entry))
    entry.pop("_id", None)
    await _fulfil(entry)
    await _ledger_credit(entry)
    await _notify_sale(entry)


async def _close_unpaid_session(session_id: str, st: str, order_ledger_id: Optional[str] = None):
    """Sesión de pago no completada (expirada/fallida): entradas y pedidos → estado final, y la Octo Plata reservada vuelve al comprador."""
    held = await db.ledger_entries.find_one({"session_id": session_id, "status": "initiated", "octo_b": {"$gt": 0}}, {"_id": 0, "id": 1, "buyer_id": 1, "octo_b": 1})
    await db.ledger_entries.update_many({"session_id": session_id, "status": "initiated"}, {"$set": {"status": st, "updated_at": now_iso()}})
    if held:
        from services import octo as O
        await O.credit(held["buyer_id"], "B", int(held["octo_b"]), idem=f"mkt_b_release:{held['id']}", kind="marketplace_discount_release", ref={"ledger_id": held["id"]}, note="Descuento Octo Plata devuelto (pago no completado)")
    if order_ledger_id:
        await db.marketplace_orders.update_many({"order_id": order_ledger_id, "status": "pending_payment"}, {"$set": {"status": st, "updated_at": now_iso()}})
    await db.piup_orders.update_many({"stripe_session_id": session_id, "payment_status": "pending"}, {"$set": {"status": st, "payment_status": st, "updated_at": now_iso()}})


CHECKOUT_TTL_MINUTES = 60


async def expire_stale_checkouts(max_age_minutes: int = CHECKOUT_TTL_MINUTES) -> dict:
    """Barrido (cron cada 15 min): los pagos del MALL iniciados hace más de una hora y nunca completados pasan a «Expirado».
    Primero se cierra la sesión en Stripe (si ya se pagó, Stripe lo rechaza y el webhook completa el pedido); idempotente."""
    from datetime import timedelta
    cutoff = (datetime.now(timezone.utc) - timedelta(minutes=max_age_minutes)).isoformat()
    rows = await db.ledger_entries.find({"status": "initiated", "kind": {"$in": ["marketplace_order", "marketplace", "premium_template", "card_activation"]}, "parent_id": {"$exists": False}, "created_at": {"$lt": cutoff}, "session_id": {"$ne": None}},
                                        {"_id": 0, "id": 1, "session_id": 1, "kind": 1}).limit(200).to_list(200)
    expired, skipped = 0, 0
    for e in rows:
        try:
            sess = stripe.checkout.Session.retrieve(e["session_id"])
            if sess.get("payment_status") == "paid" or sess.get("status") == "complete":
                skipped += 1
                await _mark_paid(dict(sess))
                continue
            if sess.get("status") == "open":
                stripe.checkout.Session.expire(e["session_id"])
        except stripe.error.StripeError as ex:
            logger.warning(f"expire session {e['session_id']}: {ex}")
        await _close_unpaid_session(e["session_id"], "expired", e["id"] if e["kind"] == "marketplace_order" else None)
        expired += 1
    return {"expired": expired, "skipped_paid": skipped, "checked": len(rows)}


@router.post("/admin/expire-stale")
async def admin_expire_stale(max_age_minutes: int = CHECKOUT_TTL_MINUTES, current_user: User = Depends(get_current_user)):
    if not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Solo administradores")
    return await expire_stale_checkouts(max(0, max_age_minutes))


async def handle_stripe_event(event: dict) -> dict:
    """Idempotent on event id; tolerant to out-of-order delivery."""
    if await db.stripe_events.find_one({"id": event["id"]}, {"_id": 0, "id": 1}):
        return {"status": "duplicate"}
    await db.stripe_events.insert_one({"id": event["id"], "type": event["type"], "created": event.get("created"), "received_at": now_iso(), "account": event.get("account")})
    obj, t = event["data"]["object"], event["type"]
    if t in ("checkout.session.completed", "checkout.session.async_payment_succeeded") and obj.get("payment_status", "paid") == "paid":
        await _mark_paid(obj)
    elif t in ("checkout.session.async_payment_failed", "checkout.session.expired"):
        st = "failed" if t.endswith("failed") else "expired"
        await _close_unpaid_session(obj["id"], st, (obj.get("metadata") or {}).get("ledger_id"))
    elif t == "payment_intent.payment_failed":
        await db.ledger_entries.update_many({"payment_intent": obj.get("id"), "status": "initiated"}, {"$set": {"status": "failed", "last_payment_error": ((obj.get("last_payment_error") or {}).get("message") or "")[:200], "updated_at": now_iso()}})
    elif t == "charge.refunded":
        refunded = int(obj.get("amount_refunded") or 0)
        pi = obj.get("payment_intent")
        refunds = []
        # Libro contable: una entrada negativa por reembolso (idempotente por id de reembolso `re_…`). El objeto charge ya no trae `refunds` en las
        # versiones actuales de la API, así que la lista autoritativa se pide a Stripe; solo si falla se usa la clave por cargo+importe.
        try:
            refunds = list(((obj.get("refunds") or {}).get("data") or []))
            if not refunds and obj.get("id") and not str(obj["id"]).startswith("ch_test_"):
                try:
                    refunds = [r for r in stripe.Refund.list(charge=obj["id"], limit=50).data if r.get("status") in (None, "succeeded", "pending")]
                except stripe.error.StripeError as e:
                    logger.warning(f"refund list failed for {obj.get('id')}: {e}")
            for r in refunds:
                await L.record_refund(idem_base=f"refund:{r['id']}", payment_intent=pi, refund_minor=int(r.get("amount") or 0), kind="refund", ref={"refund_id": r["id"], "charge_id": obj.get("id")})
            if not refunds and refunded:
                await L.record_refund(idem_base=f"refund:{obj.get('id')}:{refunded}", payment_intent=pi, refund_minor=refunded, kind="refund", ref={"charge_id": obj.get("id")})
        except Exception as e:
            logger.error(f"ledger refund failed for {pi}: {e}")
        parent = await db.ledger_entries.find_one({"payment_intent": pi, "parent_id": {"$exists": False}}, {"_id": 0})
        if parent:
            ratio = min(1.0, refunded / parent["total_minor"]) if parent["total_minor"] else 0
            full = refunded >= parent["total_minor"]
            st = "refunded" if full else "partially_refunded"
            await db.ledger_entries.update_one({"id": parent["id"]}, {"$set": {"refunded_minor": refunded, "fee_refunded_minor": int(round(parent["fee_minor"] * ratio)), "status": st, "updated_at": now_iso()}})
            async for ch in db.ledger_entries.find({"parent_id": parent["id"]}, {"_id": 0}):
                if ch.get("refunded_minor_manual"):
                    continue
                r_minor = int(round(ch["total_minor"] * ratio))
                await db.ledger_entries.update_one({"id": ch["id"]}, {"$set": {"refunded_minor": r_minor, "fee_refunded_minor": int(round(ch["fee_minor"] * ratio)), "status": st, "updated_at": now_iso()}})
                await db.marketplace_orders.update_one({"id": ch["id"]}, {"$set": {"status": st, "refunded_minor": r_minor, "updated_at": now_iso()}, "$push": {"history": {"status": st, "at": now_iso(), "by": "stripe"}}})
            if full and parent["kind"] == "live_ticket":
                await db.live_tickets.delete_one({"ledger_id": parent["id"]})
            if parent["kind"] == "piup":
                await db.piup_orders.update_one({"ledger_id": parent["id"]}, {"$set": {"status": st, "payment_status": st, "refunded_minor": refunded, "updated_at": now_iso()}, "$push": {"history": {"status": st, "at": now_iso(), "by": "stripe"}}})
            if parent["kind"] == "marketplace":
                await db.marketplace_orders.update_one({"ledger_id": parent["id"]}, {"$set": {"status": st, "updated_at": now_iso()}})
        # Capa única de derechos: CUALQUIER reembolso (total o parcial) del cargo revoca la plantilla/activación de ESA transacción
        # (decisión del dueño 2026-12-05; idempotente por id de reembolso)
        if refunded:
            try:
                from services import entitlements as ENT
                rid = (refunds[0]["id"] if refunds else None) or f"{obj.get('id')}:{refunded}"
                partial = bool(parent) and refunded < int(parent.get("total_minor") or 0)
                n = await ENT.revoke_for_payment_intent(pi, reason="refund", ref={"refund_id": rid, "charge_id": obj.get("id"), "event_id": event.get("id"), "partial": partial, "amount_refunded": refunded})
                if n:
                    logger.info("entitlements revoked by refund pi=%s n=%s", pi, n)
            except Exception as e:  # noqa: BLE001
                logger.error(f"entitlement revoke (refund) failed for {pi}: {e}")
    elif t == "charge.dispute.created":
        try:
            from services import entitlements as ENT
            await ENT.revoke_for_payment_intent(obj.get("payment_intent"), reason="dispute", ref={"dispute_id": obj["id"], "charge_id": obj.get("charge"), "event_id": event.get("id")})
        except Exception as e:  # noqa: BLE001
            logger.error(f"entitlement revoke (dispute) failed: {e}")
        try:  # contracargo: entrada negativa ligada a la original (si se gana, charge.dispute.closed registra el ajuste positivo)
            await L.record_refund(idem_base=f"dispute:{obj['id']}", payment_intent=obj.get("payment_intent"), refund_minor=int(obj.get("amount") or 0), kind="chargeback", ref={"dispute_id": obj["id"], "charge_id": obj.get("charge")})
        except Exception as e:
            logger.error(f"ledger chargeback failed: {e}")
        await db.ledger_entries.update_many({"payment_intent": obj.get("payment_intent")}, {"$set": {"disputed": True, "dispute_status": obj.get("status"), "dispute_amount_minor": obj.get("amount"), "updated_at": now_iso()}})
        await db.marketplace_orders.update_many({"payment_intent": obj.get("payment_intent")}, {"$set": {"disputed": True, "dispute_status": obj.get("status"), "updated_at": now_iso()}})
        await db.piup_orders.update_many({"payment_intent": obj.get("payment_intent")}, {"$set": {"disputed": True, "dispute_status": obj.get("status"), "updated_at": now_iso()}})
    elif t == "charge.dispute.closed":
        if obj.get("status") == "won":  # disputa ganada: se restaura el derecho revocado por esa disputa
            try:
                from services import entitlements as ENT
                await ENT.restore_for_payment_intent(obj.get("payment_intent"), reason="dispute_won", ref={"dispute_id": obj["id"], "event_id": event.get("id")})
            except Exception as e:  # noqa: BLE001
                logger.error(f"entitlement restore (dispute won) failed: {e}")
        if obj.get("status") == "won":  # disputa ganada: se revierte el contracargo con entradas positivas de ajuste ligadas a las negativas
            async for neg in db.ledger.find({"ref.dispute_id": obj["id"], "source": "chargeback"}, {"_id": 0}):
                await L.post_entry(idem_key=f"dispute-won:{obj['id']}:{neg['id']}", user_id=neg["user_id"], source="adjustment", gross_minor=-neg["gross_minor"], stripe_fee_minor=0, bruno_fee_minor=-neg["bruno_fee_minor"],
                                   net_minor=-neg["net_minor"], currency=neg["currency"], ref=neg.get("ref") or {}, parent_id=neg["id"], name="Disputa ganada · reversión del contracargo", release_days=0)
        await db.ledger_entries.update_many({"payment_intent": obj.get("payment_intent")}, {"$set": {"dispute_status": obj.get("status"), "disputed": obj.get("status") not in ("won", "warning_closed"), "updated_at": now_iso()}})
        await db.marketplace_orders.update_many({"payment_intent": obj.get("payment_intent")}, {"$set": {"dispute_status": obj.get("status"), "disputed": obj.get("status") not in ("won", "warning_closed"), "updated_at": now_iso()}})
    elif t in ("transfer.created", "transfer.updated", "transfer.paid"):
        # Recibo de retiro: idempotente por retiro (reprocesar el mismo evento de transferencia no genera un segundo recibo)
        wd = await db.withdrawals.find_one({"$or": [{"transfer_id": obj.get("id")}, {"id": (obj.get("metadata") or {}).get("withdrawal_id") or "-"}], "status": "transferred"}, {"_id": 0})
        if wd and wd.get("transfer_id") == obj.get("id"):
            await L.ensure_withdrawal_receipt(wd)
    elif t == "transfer.reversed":
        await db.ledger_entries.update_one({"transfer_id": obj.get("id")}, {"$set": {"transfer_status": "reversed", "updated_at": now_iso()}})
    elif t == "account.updated":
        await db.connected_accounts.update_one({"account_id": obj["id"]}, {"$set": {"charges_enabled": bool(obj.get("charges_enabled")), "payouts_enabled": bool(obj.get("payouts_enabled")), "requirements_due": list((obj.get("requirements") or {}).get("currently_due") or []), "checked_at": now_iso()}})
    elif t in ("payout.paid", "payout.failed"):
        await db.payout_requests.update_one({"payout_id": obj["id"]}, {"$set": {"status": "paid" if t == "payout.paid" else "failed", "failure": obj.get("failure_message"), "updated_at": now_iso()}})
    elif t == "invoice.paid" and obj.get("billing_reason") == "subscription_cycle":
        await _renew_marketplace_subscription(obj)
    elif t == "customer.subscription.updated":
        if await db.ledger_entries.find_one({"meta.subscription_id": obj.get("id"), "kind": "marketplace"}, {"_id": 0, "id": 1}):
            cape = bool(obj.get("cancel_at_period_end"))
            st = "canceled" if obj.get("status") == "canceled" else ("cancel_at_period_end" if cape else "active")
            end = obj.get("cancel_at") or (((obj.get("items") or {}).get("data") or [{}])[0].get("current_period_end") if cape else None)
            cancel_at = datetime.fromtimestamp(int(end), tz=timezone.utc).isoformat() if (cape and end) else None
            await db.ledger_entries.update_many({"meta.subscription_id": obj.get("id"), "kind": "marketplace"}, {"$set": {"meta.subscription_status": st, "meta.cancel_at": cancel_at, "updated_at": now_iso()}})
            await db.marketplace_orders.update_many({"subscription_id": obj.get("id")}, {"$set": {"subscription_status": st, "cancel_at": cancel_at, "updated_at": now_iso()}})
    elif t == "customer.subscription.deleted":
        await db.ledger_entries.update_many({"meta.subscription_id": obj.get("id"), "kind": "marketplace"}, {"$set": {"meta.subscription_status": "canceled", "updated_at": now_iso()}})
        await db.marketplace_orders.update_many({"subscription_id": obj.get("id")}, {"$set": {"subscription_status": "canceled", "updated_at": now_iso()}})
    try:  # Stripe Billing (suscripciones propias de BRUNO)
        from routers.billing import handle_billing_event
        await handle_billing_event(event)
    except Exception as e:
        logger.error(f"billing event failed: {e}")
    return {"status": "ok"}


webhook_router = APIRouter(tags=["money"])


@webhook_router.post("/api/stripe/webhook")
async def stripe_webhook(request: Request):
    """Webhook canónico. FAIL-CLOSED: STRIPE_WEBHOOK_SECRET (env) + secretos de endpoints creados por BRUNO; sin firma válida → 400 y registro del intento."""
    from utils.stripe_webhook_guard import verify_stripe_webhook
    event = await verify_stripe_webhook(request, route="/api/stripe/webhook", extra_secrets=await SW.stored_secrets())
    return await handle_stripe_event(event if isinstance(event, dict) else event.to_dict())


@router.get("/admin/stripe/verify")
async def admin_stripe_verify(current_user: User = Depends(get_current_user)):
    """Solo lectura: cuenta, livemode, saldo y estado del webhook con la clave activa. Nunca devuelve claves ni secretos."""
    if not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Solo administradores")
    out = {"mode": stripe_mode(), "key_source": key_source(), "public_base_url": SW.public_base_url()}
    try:
        acct = await asyncio.to_thread(stripe.Account.retrieve)
        out["account"] = {"id": acct.get("id"), "livemode": bool(acct.get("livemode")) if "livemode" in acct else None, "country": acct.get("country"), "business_name": (acct.get("business_profile") or {}).get("name") or (acct.get("settings") or {}).get("dashboard", {}).get("display_name"), "charges_enabled": acct.get("charges_enabled"), "payouts_enabled": acct.get("payouts_enabled")}
        bal = await asyncio.to_thread(stripe.Balance.retrieve)
        out["balance"] = {"livemode": bal.get("livemode"), "available": [{"currency": b["currency"], "amount": fmt_minor(b["amount"], b["currency"])} for b in bal.get("available", [])],
                          "pending": [{"currency": b["currency"], "amount": fmt_minor(b["amount"], b["currency"])} for b in bal.get("pending", [])]}
    except stripe.error.StripeError as e:
        out["stripe_error"] = str(e)[:200]
    out["webhook"] = await SW.webhook_status()
    return out


class WebhookEnsureBody(BaseModel):
    base_url: Optional[str] = None


@router.post("/admin/stripe/webhook/ensure")
async def admin_stripe_webhook_ensure(body: WebhookEnsureBody, current_user: User = Depends(get_current_user)):
    """Crea (o verifica) el endpoint de webhook de Stripe para la URL pública de este despliegue. Idempotente."""
    if not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Solo administradores")
    return await SW.ensure_webhook_endpoint(body.base_url)


# ───────────────────────── earnings (per user, per currency) ─────────────────────────
def _sum(entries: List[dict]) -> dict:
    out = {}
    for e in entries:
        c = out.setdefault(e["currency"], {"gross": 0, "discounts": 0, "fees": 0, "refunds": 0, "net": 0, "count": 0, "disputed": 0})
        if e["status"] in ("paid", "partially_refunded", "refunded"):
            c["gross"] += e["subtotal_minor"] + e.get("shipping_minor", 0)
            c["discounts"] += e["discount_minor"]
            c["fees"] += e["fee_minor"] - int(e.get("fee_refunded_minor") or 0)
            c["refunds"] += int(e.get("refunded_minor") or 0)
            c["count"] += 1
            if e.get("disputed"):
                c["disputed"] += 1
    for cur, c in out.items():
        c["net"] = c["gross"] - c["discounts"] - c["fees"] - c["refunds"]
        for k in list(c):
            if k not in ("count", "disputed"):
                c[k] = fmt_minor(c[k], cur)
    return out


@router.get("/earnings")
async def my_earnings(current_user: User = Depends(get_current_user)):
    entries = await db.ledger_entries.find({"seller_id": current_user.id, "status": {"$in": ["paid", "partially_refunded", "refunded"]}}, {"_id": 0}).sort("created_at", -1).to_list(500)
    by_kind = {}
    for e in entries:
        k = by_kind.setdefault(e["kind"], {})
        k[e["currency"]] = round(k.get(e["currency"], 0) + fmt_minor(e["seller_net_minor"] - int(e.get("refunded_minor") or 0) + int(e.get("fee_refunded_minor") or 0), e["currency"]), 2)
    acct = await _account_status(current_user.id)
    balances = {"available": {}, "pending": {}}
    if acct.get("connected") and not acct.get("error"):
        try:
            bal = stripe.Balance.retrieve(stripe_account=acct["account_id"])
            for b in bal.get("available", []):
                balances["available"][b["currency"]] = fmt_minor(b["amount"], b["currency"])
            for b in bal.get("pending", []):
                balances["pending"][b["currency"]] = fmt_minor(b["amount"], b["currency"])
        except stripe.error.StripeError:
            pass
    payouts = await db.payout_requests.find({"user_id": current_user.id}, {"_id": 0}).sort("created_at", -1).to_list(50)
    paid_out = {}
    for p in payouts:
        if p["status"] == "paid":
            paid_out[p["currency"]] = round(paid_out.get(p["currency"], 0) + fmt_minor(p["amount_minor"], p["currency"]), 2)
    rows = [{"id": e["id"], "date": e.get("paid_at") or e["created_at"], "kind": e["kind"], "name": e["name"], "currency": e["currency"], "gross": fmt_minor(e["subtotal_minor"] + e.get("shipping_minor", 0), e["currency"]), "discount": fmt_minor(e["discount_minor"], e["currency"]),
             "bruno_fee": fmt_minor(e["fee_minor"], e["currency"]), "refunded": fmt_minor(int(e.get("refunded_minor") or 0), e["currency"]), "net": fmt_minor(e["seller_net_minor"] - int(e.get("refunded_minor") or 0) + int(e.get("fee_refunded_minor") or 0), e["currency"]),
             "status": e["status"], "disputed": bool(e.get("disputed")), "ref_id": e["ref_id"], "fee_pct": e["fee_pct"]} for e in entries]
    return {"summary": _sum(entries), "by_kind": by_kind, "balances": balances, "paid_out": paid_out, "account": acct, "rows": rows, "payouts": payouts,
            "notes": {"processor_fees": "BRUNO asume las comisiones de Stripe dentro de su porcentaje", "available_vs_pending": "Solo el saldo disponible se puede retirar; el pendiente lo libera Stripe en unos días"}}


@router.get("/earnings.csv")
async def earnings_csv(current_user: User = Depends(get_current_user)):
    data = await my_earnings(current_user)
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["fecha", "tipo", "concepto", "moneda", "bruto", "descuento", "comision_bruno", "reembolsado", "neto", "estado", "disputa"])
    for r in data["rows"]:
        w.writerow([r["date"], r["kind"], r["name"], r["currency"], r["gross"], r["discount"], r["bruno_fee"], r["refunded"], r["net"], r["status"], "si" if r["disputed"] else "no"])
    buf.seek(0)
    return StreamingResponse(iter([buf.getvalue()]), media_type="text/csv", headers={"Content-Disposition": "attachment; filename=mis-ingresos-bruno.csv"})


class PayoutBody(BaseModel):
    currency: str
    amount: Optional[float] = None  # default: full available


@router.post("/payout")
async def request_payout(body: PayoutBody, current_user: User = Depends(get_current_user)):
    acct = await _account_status(current_user.id)
    if not acct.get("connected"):
        raise HTTPException(status_code=400, detail="Primero conecta tu cuenta de cobros")
    if not acct.get("payouts_enabled"):
        raise HTTPException(status_code=400, detail={"code": "payouts_disabled", "message": "Stripe aún no permite pagos a tu cuenta. Completa los requisitos pendientes.", "requirements_due": acct.get("requirements_due", [])})
    cur = body.currency.lower()
    pending = await db.payout_requests.find_one({"user_id": current_user.id, "status": {"$in": ["requested", "pending", "in_transit"]}}, {"_id": 0, "id": 1})
    if pending:
        raise HTTPException(status_code=409, detail="Ya tienes un retiro en curso")
    try:
        bal = stripe.Balance.retrieve(stripe_account=acct["account_id"])
        available = next((b["amount"] for b in bal.get("available", []) if b["currency"] == cur), 0)
        amount = to_minor(body.amount, cur) if body.amount else available
        if amount <= 0 or amount > available:
            raise HTTPException(status_code=400, detail=f"Saldo disponible insuficiente ({fmt_minor(available, cur)} {cur.upper()})")
        req_id = str(uuid.uuid4())
        payout = stripe.Payout.create(amount=amount, currency=cur, metadata={"bruno_user_id": current_user.id, "request_id": req_id}, stripe_account=acct["account_id"], idempotency_key=f"payout-{req_id}")
    except stripe.error.StripeError as e:
        await db.payout_requests.insert_one({"id": str(uuid.uuid4()), "user_id": current_user.id, "currency": cur, "amount_minor": 0, "status": "failed", "failure": str(e)[:300], "created_at": now_iso()})
        raise HTTPException(status_code=502, detail={"code": "payout_failed", "message": str(getattr(e, "user_message", None) or e)[:300]})
    doc = {"id": req_id, "user_id": current_user.id, "currency": cur, "amount_minor": amount, "payout_id": payout.id, "status": payout.status, "arrival_date": payout.get("arrival_date"), "created_at": now_iso(), "updated_at": now_iso()}
    await db.payout_requests.insert_one(dict(doc))
    return doc


# ───────────────────────── refunds + admin ─────────────────────────
class RefundBody(BaseModel):
    ledger_id: str
    amount: Optional[float] = None
    reason: Optional[str] = None


async def _refund_octo(entry: dict, amount: int, remaining: int, by: User, reason: Optional[str]) -> dict:
    """Pedido pagado con Octo Oro: el Oro vuelve al comprador y se anulan (negativos) el neto del vendedor y la comisión, en proporción."""
    from services import octo as O
    n = int(entry.get("refunded_minor") or 0)
    rid = f"octo_refund:{entry['id']}:{n}"
    await O.credit(entry["buyer_id"], "A", amount, idem=rid, kind="marketplace_refund", ref={"ledger_id": entry["id"], "by": by.id}, note=f"Reembolso · {(entry.get('name') or 'pedido')[:60]}")
    try:
        await L.record_refund(idem_base=rid, payment_intent=entry["payment_intent"], refund_minor=amount, kind="refund", ref={"refund_id": rid, "by": by.id, "reason": reason or ""})
    except Exception as e:
        logger.error(f"octo ledger refund failed for {entry['id']}: {e}")
    full = amount >= remaining
    st = "refunded" if full else "partially_refunded"
    ratio = (n + amount) / entry["total_minor"] if entry["total_minor"] else 1
    ts = now_iso()
    await db.ledger_entries.update_one({"id": entry["id"]}, {"$set": {"status": st, "refund_id": rid, "refunded_at": ts, "updated_at": ts, "refunded_minor_manual": True, "fee_refunded_minor": int(round(entry["fee_minor"] * ratio))}, "$inc": {"refunded_minor": amount}})
    await db.marketplace_orders.update_one({"ledger_id": entry["id"]}, {"$set": {"status": st, "updated_at": ts}, "$inc": {"refunded_minor": amount}, "$push": {"history": {"status": st, "at": ts, "by": by.id, "note": reason}}})
    return {"refund_id": rid, "status": "succeeded", "amount": fmt_minor(amount, entry["currency"]), "via": "octo_a"}


@router.post("/refund")
async def refund(body: RefundBody, current_user: User = Depends(get_current_user)):
    entry = await db.ledger_entries.find_one({"id": body.ledger_id}, {"_id": 0})
    if not entry or not entry.get("payment_intent"):
        raise HTTPException(status_code=404, detail="Operación no encontrada o no pagada")
    if not (is_admin(current_user) or entry.get("seller_id") == current_user.id):
        raise HTTPException(status_code=403, detail="Sin permiso")
    if entry.get("is_parent"):
        raise HTTPException(status_code=400, detail="Reembolsa cada pedido (vendedor) por separado")
    remaining = entry["total_minor"] - int(entry.get("refunded_minor") or 0)
    amount = to_minor(body.amount, entry["currency"]) if body.amount else remaining
    if amount <= 0 or amount > remaining:
        raise HTTPException(status_code=400, detail="Importe de reembolso no válido")
    if entry.get("paid_via") == "octo_a" or str(entry["payment_intent"]).startswith("octo:"):
        return await _refund_octo(entry, amount, remaining, current_user, body.reason)
    kwargs = {"payment_intent": entry["payment_intent"], "amount": amount, "metadata": {"ledger_id": entry["id"], "by": current_user.id, "reason": body.reason or ""}}
    try:
        r = stripe.Refund.create(**kwargs, idempotency_key=f"refund-{entry['id']}-{amount}-{int(entry.get('refunded_minor') or 0)}")
    except stripe.error.StripeError as e:
        raise _stripe_unavailable(e)
    try:  # asiento negativo ligado al original (mismo idem que el webhook charge.refunded → no se duplica)
        await L.record_refund(idem_base=f"refund:{r.id}", payment_intent=entry["payment_intent"], refund_minor=int(r.amount), kind="refund", ref={"refund_id": r.id, "by": current_user.id, "reason": body.reason or ""},
                              ledger_entry_id=entry["id"] if entry.get("parent_id") else None)
    except Exception as e:
        logger.error(f"ledger refund failed for {entry['id']}: {e}")
    full = r.amount >= remaining
    st = "refunded" if full else "partially_refunded"
    ratio = (int(entry.get("refunded_minor") or 0) + r.amount) / entry["total_minor"] if entry["total_minor"] else 1
    await db.ledger_entries.update_one({"id": entry["id"]}, {"$set": {"status": st, "refund_id": r.id, "refunded_at": now_iso(), "updated_at": now_iso(), "refunded_minor_manual": True, "fee_refunded_minor": int(round(entry["fee_minor"] * ratio))}, "$inc": {"refunded_minor": r.amount}, "$unset": {"refund_pending": "", "refund_error": ""}})
    await db.marketplace_orders.update_one({"ledger_id": entry["id"]}, {"$set": {"status": st, "updated_at": now_iso()}, "$inc": {"refunded_minor": r.amount}, "$push": {"history": {"status": st, "at": now_iso(), "by": current_user.id, "note": body.reason}}})
    await db.piup_orders.update_one({"ledger_id": entry["id"]}, {"$set": {"status": st, "payment_status": st, "updated_at": now_iso()}, "$inc": {"refunded_minor": r.amount}, "$push": {"history": {"status": st, "at": now_iso(), "by": current_user.id, "note": body.reason}}})
    return {"refund_id": r.id, "status": r.status, "amount": fmt_minor(r.amount, entry["currency"])}


@router.get("/admin/overview")
async def admin_overview(current_user: User = Depends(get_current_user)):
    if not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Solo administradores")
    entries = await db.ledger_entries.find({}, {"_id": 0}).sort("created_at", -1).to_list(2000)
    agg = {}
    for e in entries:
        if e.get("is_parent"):
            continue
        c = agg.setdefault(e["currency"], {"third_party_gross": 0, "bruno_fees": 0, "commercial_revenue": 0, "transfers_to_sellers": 0, "refunds": 0, "disputes": 0, "fees_refunded": 0, "count_paid": 0})
        if e["status"] in ("paid", "partially_refunded", "refunded"):
            c["count_paid"] += 1
            if e["kind"] in PLATFORM_KINDS:
                c["commercial_revenue"] += e["total_minor"] - int(e.get("refunded_minor") or 0)
            else:
                c["third_party_gross"] += e["total_minor"]
                c["bruno_fees"] += e["fee_minor"]
                c["fees_refunded"] += int(e.get("fee_refunded_minor") or 0)
                c["transfers_to_sellers"] += e["seller_net_minor"]
            c["refunds"] += int(e.get("refunded_minor") or 0)
            if e.get("disputed"):
                c["disputes"] += int(e.get("dispute_amount_minor") or e["total_minor"])
    for cur, c in agg.items():
        c["bruno_net_fees"] = fmt_minor(c["bruno_fees"] - c["fees_refunded"], cur)
        for k in list(c):
            if k not in ("count_paid", "bruno_net_fees"):
                c[k] = fmt_minor(c[k], cur)
    platform_balance = {}
    try:
        bal = stripe.Balance.retrieve()
        platform_balance = {"available": {b["currency"]: fmt_minor(b["amount"], b["currency"]) for b in bal.get("available", [])}, "pending": {b["currency"]: fmt_minor(b["amount"], b["currency"]) for b in bal.get("pending", [])}}
    except stripe.error.StripeError as e:
        platform_balance = {"error": str(e)[:200]}
    accounts = await db.connected_accounts.count_documents({})
    active = await db.connected_accounts.count_documents({"payouts_enabled": True})
    fees_doc = await db.money_settings.find_one({"key": "fees"}, {"_id": 0})
    pending_refunds = [{"id": e["id"], "name": e["name"], "buyer_id": e["buyer_id"], "total": fmt_minor(e["total_minor"], e["currency"]), "currency": e["currency"], "reason": e.get("refund_reason"), "error": e.get("refund_error")} for e in entries if e.get("refund_pending") and e["status"] == "paid"]
    return {"by_currency": agg, "platform_balance": platform_balance, "connected_accounts": {"total": accounts, "payouts_enabled": active}, "fees": await get_fees(), "fees_history": (fees_doc or {}).get("history", [])[-20:], "pending_refunds": pending_refunds,
            "recent": [{k: e.get(k) for k in ("id", "kind", "name", "currency", "status", "created_at", "buyer_id", "seller_id", "fee_pct")} | {"total": fmt_minor(e["total_minor"], e["currency"]), "bruno_fee": fmt_minor(e["fee_minor"], e["currency"]), "seller_net": fmt_minor(e["seller_net_minor"], e["currency"]), "refunded": fmt_minor(int(e.get("refunded_minor") or 0), e["currency"]), "disputed": bool(e.get("disputed"))} for e in entries[:200]],
            "reconciliation_note": "El dinero de terceros (bruto de creadores/vendedores) no es ingreso de BRUNO; solo las comisiones netas y las ventas comerciales (PIUP, promociones) lo son."}


@router.get("/subscriptions")
async def my_subscriptions(current_user: User = Depends(get_current_user)):
    """Suscripciones de productos del Marketplace contratadas por el comprador (alta + estado + renovaciones)."""
    heads = await db.ledger_entries.find({"buyer_id": current_user.id, "kind": "marketplace", "meta.sale_type": "subscription", "meta.subscription_id": {"$ne": None},
                                          "meta.billing_reason": {"$ne": "subscription_cycle"}, "status": {"$in": ["paid", "partially_refunded", "refunded"]}}, {"_id": 0}).sort("created_at", -1).to_list(100)
    out = []
    for e in heads:
        m = e.get("meta") or {}
        sub_id = m["subscription_id"]
        renewals = await db.ledger_entries.count_documents({"meta.subscription_id": sub_id, "meta.billing_reason": "subscription_cycle", "status": "paid"})
        last = await db.ledger_entries.find_one({"meta.subscription_id": sub_id, "status": "paid"}, {"_id": 0, "paid_at": 1, "created_at": 1}, sort=[("created_at", -1)])
        p = await db.marketplace_products.find_one({"id": m.get("product_id")}, {"_id": 0, "title": 1, "images": 1, "seller_id": 1})
        seller = await db.users.find_one({"id": e.get("seller_id")}, {"_id": 0, "id": 1, "name": 1, "username": 1})
        out.append({"id": e["id"], "subscription_id": sub_id, "product_id": m.get("product_id"), "product_available": bool(p), "name": (p or {}).get("title") or e.get("name"), "image": (p or {}).get("images", [None])[0] if p else m.get("image"),
                    "variant": m.get("variant"), "quantity": e.get("quantity") or 1, "currency": e["currency"], "amount": fmt_minor(e["total_minor"], e["currency"]), "interval": m.get("subscription_interval") or "month",
                    "status": m.get("subscription_status") or "active", "cancel_at": m.get("cancel_at"), "started_at": e.get("paid_at") or e["created_at"], "last_paid_at": (last or {}).get("paid_at") or (last or {}).get("created_at"),
                    "renewals": renewals, "seller": seller or {"id": e.get("seller_id"), "name": "Vendedor"}})
    return out


@router.post("/subscriptions/{sub_id}/cancel")
async def cancel_subscription(sub_id: str, current_user: User = Depends(get_current_user)):
    """El comprador cancela: sigue activa hasta el fin del periodo ya pagado (Stripe cancel_at_period_end); el webhook la marca cancelada al expirar."""
    head = await db.ledger_entries.find_one({"buyer_id": current_user.id, "kind": "marketplace", "meta.subscription_id": sub_id, "meta.billing_reason": {"$ne": "subscription_cycle"}}, {"_id": 0})
    if not head:
        raise HTTPException(status_code=404, detail="Suscripción no encontrada")
    st = (head.get("meta") or {}).get("subscription_status") or "active"
    if st in ("canceled", "cancel_at_period_end"):
        raise HTTPException(status_code=400, detail="Esta suscripción ya está cancelada")
    cancel_at = None
    try:
        sub = stripe.Subscription.modify(sub_id, cancel_at_period_end=True)
        item = ((sub.get("items") or {}).get("data") or [{}])[0]
        end = item.get("current_period_end") or sub.get("current_period_end") or sub.get("cancel_at")
        cancel_at = datetime.fromtimestamp(int(end), tz=timezone.utc).isoformat() if end else None
    except stripe.error.StripeError as e:
        raise HTTPException(status_code=502, detail={"code": "stripe_error", "message": f"Stripe no pudo cancelar la suscripción: {getattr(e, 'user_message', None) or str(e)[:120]}"})
    ts = now_iso()
    await db.ledger_entries.update_many({"meta.subscription_id": sub_id, "kind": "marketplace"}, {"$set": {"meta.subscription_status": "cancel_at_period_end", "meta.cancel_at": cancel_at, "meta.canceled_by": current_user.id, "updated_at": ts}})
    await db.marketplace_orders.update_many({"subscription_id": sub_id}, {"$set": {"subscription_status": "cancel_at_period_end", "cancel_at": cancel_at, "updated_at": ts}})
    try:
        notif = {"id": str(uuid.uuid4()), "user_id": head["seller_id"], "actor_id": current_user.id, "type": "order_status", "message": f"Suscripción cancelada por el comprador · «{head.get('name')}»" + (f" · activa hasta {cancel_at[:10]}" if cancel_at else ""),
                 "from_user_id": current_user.id, "target_id": head["id"], "target_type": "marketplace_order", "url": "/marketplace/my-products?tab=orders", "is_read": False, "created_at": ts}
        await db.notifications.insert_one(dict(notif))
        from utils.notification_realtime import emit_notification_ws
        await emit_notification_ws(notif)
    except Exception:
        pass
    return {"status": "cancel_at_period_end", "cancel_at": cancel_at}


@router.get("/purchases")
async def my_purchases(current_user: User = Depends(get_current_user)):
    entries = await db.ledger_entries.find({"buyer_id": current_user.id, "parent_id": {"$exists": False}, "status": {"$ne": "expired"}}, {"_id": 0}).sort("created_at", -1).to_list(200)
    from utils.locale import recipient_lang, translate_cached  # noqa: PLC0415
    lang = await recipient_lang(current_user.id)
    if lang != "es" and entries:  # nombres generados por BRUNO («Activación de tarjeta …», «Plantilla premium …») en el idioma del comprador
        m = await translate_cached([e.get("name") for e in entries], lang)
        for e in entries:
            e["name"] = m.get(e.get("name"), e.get("name"))
    return [{"id": e["id"], "date": e.get("paid_at") or e["created_at"], "kind": e["kind"], "name": e["name"], "currency": e["currency"], "total": fmt_minor(e["total_minor"], e["currency"]), "status": e["status"], "refunded": fmt_minor(int(e.get("refunded_minor") or 0), e["currency"]), "ref_id": e["ref_id"], "receipt_sent_at": e.get("receipt_sent_at"), "receipt_to": e.get("receipt_to"),
             "paid_via": e.get("paid_via") or "stripe", "expires_at": e.get("expires_at"), "octo_b": int(e.get("octo_b") or 0), "octo_a_spent": int(e.get("octo_a_spent") or 0)} for e in entries]


@router.get("/lives/{live_id}/ticket")
async def my_ticket(live_id: str, current_user: User = Depends(get_current_user)):
    t = await db.live_tickets.find_one({"live_id": live_id, "user_id": current_user.id}, {"_id": 0})
    live = await db.lives.find_one({"id": live_id}, {"_id": 0, "ticket_price_minor": 1, "ticket_currency": 1, "host_id": 1})
    return {"has_ticket": bool(t) or (live or {}).get("host_id") == current_user.id, "price": fmt_minor(int((live or {}).get("ticket_price_minor") or 0), (live or {}).get("ticket_currency", "usd")) if (live or {}).get("ticket_price_minor") else None, "currency": (live or {}).get("ticket_currency", "usd")}
