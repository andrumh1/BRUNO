"""Global Payouts (Stripe, API preview): pagos a creadores en países fuera del corredor Connect self-serve (México y LatAm, etc.).
Requiere que OVC active Global Payouts + Treasury (cuenta financiera) en su panel de Stripe. Hasta entonces, `state().enabled` es False
y BRUNO lo informa con honestidad; el código queda listo para funcionar en cuanto se active (sonda en /admin/money).
Flujo: cuenta v2 "recipient" (capability bank_accounts.local) → el creador añade su banco en el formulario alojado por Stripe (account link)
→ al retirar, OutboundPayment desde la cuenta financiera de la plataforma al método de pago del destinatario (obp_…)."""
import json
import logging
import os
from datetime import datetime, timezone
from typing import Optional

import stripe

from utils.database import db
from utils.stripe_env import resolve_stripe_key

logger = logging.getLogger(__name__)
PREVIEW_VERSION = os.environ.get("STRIPE_PREVIEW_VERSION", "2026-10-28.preview")
RAIL = "global_payouts"
# País → moneda local del destinatario (Stripe convierte desde el saldo USD de la plataforma)
GP_COUNTRIES = {"MX": "mxn", "CO": "cop", "BR": "brl", "AR": "ars", "CL": "clp", "PE": "pen", "UY": "uyu", "EC": "usd", "DO": "dop", "GT": "gtq", "CR": "crc", "PA": "usd", "PY": "pyg", "BO": "bob", "HN": "hnl", "SV": "usd", "NI": "nio",
                "AU": "aud", "JP": "jpy", "NZ": "nzd", "SG": "sgd", "HK": "hkd", "IN": "inr", "ZA": "zar", "PH": "php", "KR": "krw", "TH": "thb", "MY": "myr", "ID": "idr"}
COUNTRY_NAMES = {"MX": "México", "CO": "Colombia", "BR": "Brasil", "AR": "Argentina", "CL": "Chile", "PE": "Perú", "UY": "Uruguay", "EC": "Ecuador", "DO": "República Dominicana", "GT": "Guatemala", "CR": "Costa Rica", "PA": "Panamá",
                 "PY": "Paraguay", "BO": "Bolivia", "HN": "Honduras", "SV": "El Salvador", "NI": "Nicaragua", "AU": "Australia", "JP": "Japón", "NZ": "Nueva Zelanda", "SG": "Singapur", "HK": "Hong Kong", "IN": "India", "ZA": "Sudáfrica",
                 "PH": "Filipinas", "KR": "Corea del Sur", "TH": "Tailandia", "MY": "Malasia", "ID": "Indonesia"}
NOT_ENABLED_MSG = ("Stripe todavía no permite a BRUNO (plataforma en EE. UU.) pagar a creadores en {name}: OVC debe activar Global Payouts (y Treasury) en su cuenta de Stripe. "
                   "Tus ingresos se guardan y quedan «en espera» hasta que se habilite.")


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _client() -> stripe.StripeClient:
    key = resolve_stripe_key() or stripe.api_key  # clave del entorno, nunca el global que otros módulos cambian al proxy de pruebas
    return stripe.StripeClient(key, base_addresses={"api": "https://integrations.emergentagent.com/stripe"} if "sk_test_emergent" in key else None)


def _raw(method: str, url: str, **params) -> dict:
    r = _client().raw_request(method, url, stripe_version=PREVIEW_VERSION, **params)
    body = r.body if hasattr(r, "body") else r
    return json.loads(body) if isinstance(body, (str, bytes)) else dict(body)


def is_gp_error_not_enabled(e: Exception) -> bool:
    return "Global Payouts enabled" in str(e)


# ───────────────────────── estado (admin) ─────────────────────────
DEFAULT_STATE = {"enabled": False, "financial_account_id": None, "checked_at": None, "last_error": None, "treasury_ready": False}


async def state() -> dict:
    doc = await db.money_settings.find_one({"key": "global_payouts"}, {"_id": 0}) or {}
    return {**DEFAULT_STATE, **{k: doc.get(k) for k in DEFAULT_STATE if k in doc}}


async def probe(by: Optional[str] = None) -> dict:
    """Comprueba en Stripe si Global Payouts ya está activo (intenta crear un destinatario de prueba MX y lo borra) y si hay cuenta financiera."""
    st = {**DEFAULT_STATE, "checked_at": now_iso(), "checked_by": by}
    try:
        acct = _raw("post", "/v2/core/accounts", display_name="BRUNO sonda Global Payouts", contact_email="probe-gp@brunocard.com", identity={"country": "mx", "entity_type": "individual"}, dashboard="none",
                    configuration={"recipient": {"capabilities": {"bank_accounts": {"local": {"requested": True}}}}}, metadata={"bruno_probe": "1"})
        st["enabled"] = True
        try:
            stripe.Account.delete(acct["id"])
        except Exception as e:  # noqa: BLE001
            logger.warning(f"probe account cleanup failed: {e}")
    except Exception as e:  # noqa: BLE001
        st["enabled"] = False
        st["last_error"] = ("Global Payouts no está activado en la cuenta Stripe de OVC" if is_gp_error_not_enabled(e) else str(e)[:300])
    try:
        fas = _raw("get", "/v2/money_management/financial_accounts").get("data") or []
        if fas:
            st["financial_account_id"] = fas[0]["id"]
            st["treasury_ready"] = True
    except Exception as e:  # noqa: BLE001
        st["treasury_error"] = str(e)[:200]
    await db.money_settings.update_one({"key": "global_payouts"}, {"$set": {"key": "global_payouts", **st}}, upsert=True)
    return st


# ───────────────────────── destinatarios ─────────────────────────
def create_recipient(*, user_id: str, name: str, email: str, country: str) -> dict:
    return _raw("post", "/v2/core/accounts", display_name=(name or "Creador BRUNO")[:60], contact_email=email, identity={"country": country.lower()}, dashboard="none",
                configuration={"recipient": {"capabilities": {"bank_accounts": {"local": {"requested": True}, "wire": {"requested": True}}}}},
                defaults={"profile": {"business_url": "https://brunocard.com", "product_description": "Creador/vendedor en BRUNO"}}, metadata={"bruno_user_id": user_id, "rail": RAIL})


def account_link(account_id: str, origin: str, use_case: str = "account_onboarding") -> str:
    body = _raw("post", "/v2/core/account_links", account=account_id, use_case={"type": use_case, use_case: {"configurations": ["recipient"], "refresh_url": f"{origin}/earnings?connect=refresh", "return_url": f"{origin}/earnings?connect=return"}})
    return body["url"]


def status(account_id: str) -> dict:
    """Estado del destinatario: capacidad banco local activa + método de pago por defecto → listo para recibir."""
    body = _raw("get", f"/v2/core/accounts/{account_id}", include=["configuration.recipient", "requirements"])
    rec = ((body.get("configuration") or {}).get("recipient") or {})
    caps = ((rec.get("capabilities") or {}).get("bank_accounts") or {})
    local = (caps.get("local") or {}).get("status")
    wire = (caps.get("wire") or {}).get("status")
    dest = rec.get("default_outbound_destination") or {}
    req = body.get("requirements") or {}
    due = [e.get("requirement") or e.get("code") or str(e)[:60] for e in (req.get("entries") or []) if (e.get("minimum_deadline") or {}).get("status") in ("currently_due", "past_due", None)]
    ready = (local == "active" or wire == "active") and bool(dest.get("id"))
    return {"ready": ready, "capability_local": local, "capability_wire": wire, "payout_method_id": dest.get("id"), "payout_method_type": dest.get("type"), "requirements_due": due[:12],
            "awaiting": (req.get("summary") or {}).get("minimum_deadline", {}).get("status") if isinstance(req.get("summary"), dict) else None}


def send(*, financial_account_id: str, recipient_id: str, payout_method_id: str, amount_minor: int, from_currency: str, to_currency: str, idem: str, description: str, metadata: dict) -> dict:
    return _raw("post", "/v2/money_management/outbound_payments", idempotency_key=idem, **{"from": {"financial_account": financial_account_id, "currency": from_currency}},
                to={"recipient": recipient_id, "payout_method": payout_method_id, "currency": to_currency}, amount={"value": int(amount_minor), "currency": from_currency}, description=description[:200], metadata=metadata)
