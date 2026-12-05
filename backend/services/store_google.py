"""Google Play Billing: verificación server-side de productos de un solo uso (androidpublisher v3) y Real-time Developer Notifications (Pub/Sub push con OIDC).
Config SOLO por entorno (fail-closed): GOOGLE_PLAY_PACKAGE_NAME, GOOGLE_PLAY_SERVICE_ACCOUNT_JSON (JSON inline o ruta a archivo),
GOOGLE_PLAY_RTDN_AUDIENCE (URL exacta del endpoint push), GOOGLE_PLAY_RTDN_SERVICE_ACCOUNT (email de la cuenta de servicio que firma el push)."""
import asyncio
import base64
import json
import os
from typing import Optional

from google.auth.transport import requests as google_requests
from google.oauth2 import id_token, service_account
from googleapiclient.discovery import build

SCOPE = "https://www.googleapis.com/auth/androidpublisher"
_cache: dict = {"raw": None, "api": None}


def _get(k: str) -> str:
    return (os.environ.get(k) or "").strip()


def package() -> str:
    return _get("GOOGLE_PLAY_PACKAGE_NAME")


def _sa_info() -> Optional[dict]:
    raw = _get("GOOGLE_PLAY_SERVICE_ACCOUNT_JSON")
    if not raw:
        return None
    try:
        if raw.startswith("{"):
            info = json.loads(raw)
        else:
            with open(raw, "r", encoding="utf-8") as fh:
                info = json.load(fh)
        return info if info.get("client_email") and info.get("private_key") else None
    except Exception:  # noqa: BLE001
        return None


def configured() -> bool:
    return bool(package() and _sa_info())


def rtdn_configured() -> bool:
    return configured() and bool(_get("GOOGLE_PLAY_RTDN_AUDIENCE") and _get("GOOGLE_PLAY_RTDN_SERVICE_ACCOUNT"))


def config_status() -> dict:
    info = _sa_info()
    return {"configured": configured(), "rtdn_configured": rtdn_configured(), "package_name": package() or None, "service_account_set": bool(info),
            "service_account_email": (info or {}).get("client_email"), "rtdn_audience_set": bool(_get("GOOGLE_PLAY_RTDN_AUDIENCE")), "rtdn_service_account_set": bool(_get("GOOGLE_PLAY_RTDN_SERVICE_ACCOUNT"))}


def _api():
    raw = _get("GOOGLE_PLAY_SERVICE_ACCOUNT_JSON")
    if _cache["api"] is None or _cache["raw"] != raw:
        creds = service_account.Credentials.from_service_account_info(_sa_info(), scopes=[SCOPE])
        _cache["api"], _cache["raw"] = build("androidpublisher", "v3", credentials=creds, cache_discovery=False), raw
    return _cache["api"]


def _check() -> None:
    if not configured():
        raise RuntimeError("google_not_configured")


async def get_product_purchase(product_id: str, token: str) -> dict:
    """purchases.products.get → {purchaseState 0 comprado|1 cancelado|2 pendiente, consumptionState, acknowledgementState, orderId, obfuscatedExternalAccountId…}."""
    _check()
    return await asyncio.to_thread(lambda: _api().purchases().products().get(packageName=package(), productId=product_id, token=token).execute())


async def consume(product_id: str, token: str) -> None:
    _check()
    await asyncio.to_thread(lambda: _api().purchases().products().consume(packageName=package(), productId=product_id, token=token).execute())


async def voided_purchases(start_time_ms: Optional[int] = None) -> list:
    """purchases.voidedpurchases.list (reembolsos, cancelaciones y contracargos de los últimos 30 días), paginado."""
    _check()
    out, page = [], None
    while True:
        kw = {"packageName": package(), "maxResults": 1000}
        if start_time_ms:
            kw["startTime"] = str(start_time_ms)
        if page:
            kw["token"] = page
        r = await asyncio.to_thread(lambda: _api().purchases().voidedpurchases().list(**kw).execute())
        out.extend(r.get("voidedPurchases") or [])
        page = (r.get("tokenPagination") or {}).get("nextPageToken")
        if not page:
            break
    return out


def verify_pubsub_oidc(authorization: Optional[str]) -> dict:
    """Push de Pub/Sub: Bearer OIDC firmado por Google con audience exacta y email de la cuenta de servicio esperada. ValueError si no valida."""
    if not authorization or not authorization.startswith("Bearer "):
        raise ValueError("missing_bearer")
    try:
        claims = id_token.verify_oauth2_token(authorization[7:], google_requests.Request(), audience=_get("GOOGLE_PLAY_RTDN_AUDIENCE"))
    except Exception as e:  # noqa: BLE001
        raise ValueError(f"invalid_oidc:{str(e)[:80]}")
    if claims.get("email") != _get("GOOGLE_PLAY_RTDN_SERVICE_ACCOUNT") or not claims.get("email_verified"):
        raise ValueError("wrong_push_identity")
    return claims


def decode_rtdn(envelope: dict) -> tuple:
    """Sobre de Pub/Sub → (message_id, evento RTDN decodificado). ValueError si está malformado."""
    msg = (envelope or {}).get("message") or {}
    mid = msg.get("messageId") or msg.get("message_id")
    if not mid or not msg.get("data"):
        raise ValueError("malformed_envelope")
    try:
        event = json.loads(base64.b64decode(msg["data"]).decode("utf-8"))
    except Exception:  # noqa: BLE001
        raise ValueError("malformed_data")
    return str(mid), event
