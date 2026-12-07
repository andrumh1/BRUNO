"""Apple App Store (StoreKit 2): verificación de transacciones firmadas (JWS) y App Store Server Notifications V2 con la librería oficial de Apple.
Config SOLO por entorno (sin valores por defecto → fail-closed): APPLE_IAP_BUNDLE_ID, APPLE_IAP_ISSUER_ID, APPLE_IAP_KEY_ID, APPLE_IAP_PRIVATE_KEY (.p8),
APPLE_IAP_ENVIRONMENT (Sandbox | Production), APPLE_IAP_APP_APPLE_ID (obligatorio en Production). Raíces Apple en backend/certs/apple/*.cer."""
import asyncio
import os
from pathlib import Path
from typing import Optional

from appstoreserverlibrary.api_client import APIException, AppStoreServerAPIClient
from appstoreserverlibrary.models.Environment import Environment
from appstoreserverlibrary.signed_data_verifier import SignedDataVerifier, VerificationException

CERT_DIR = Path(__file__).resolve().parent.parent / "certs" / "apple"
REQUIRED = ("APPLE_IAP_BUNDLE_ID", "APPLE_IAP_ISSUER_ID", "APPLE_IAP_KEY_ID", "APPLE_IAP_PRIVATE_KEY")
_cache: dict = {"key": None, "verifier": None, "client": None}


def _get(k: str) -> str:
    if k == "APPLE_IAP_PRIVATE_KEY":  # el dueño guarda la .p8 como APPLE_IAP_PRIVATE_KEY_P8 (alias)
        return (os.environ.get("APPLE_IAP_PRIVATE_KEY_P8") or os.environ.get(k) or "").strip().replace("\\n", "\n")
    return (os.environ.get(k) or "").strip()


def environment_name() -> str:
    return _get("APPLE_IAP_ENVIRONMENT") or "Sandbox"


def _roots() -> list:
    return sorted(CERT_DIR.glob("*.cer")) if CERT_DIR.exists() else []


def configured() -> bool:
    if not all(_get(k) for k in REQUIRED) or not _roots():
        return False
    if environment_name().lower() == "production" and not _get("APPLE_IAP_APP_APPLE_ID"):
        return False
    return True


def config_status() -> dict:
    return {"configured": configured(), "environment": environment_name(), "bundle_id": _get("APPLE_IAP_BUNDLE_ID") or None,
            "issuer_id_set": bool(_get("APPLE_IAP_ISSUER_ID")), "key_id_set": bool(_get("APPLE_IAP_KEY_ID")), "private_key_set": bool(_get("APPLE_IAP_PRIVATE_KEY")),
            "app_apple_id_set": bool(_get("APPLE_IAP_APP_APPLE_ID")), "root_certs": len(_roots())}


def _environment() -> Environment:
    return Environment.PRODUCTION if environment_name().lower() == "production" else Environment.SANDBOX


def _ensure() -> None:
    if not configured():
        raise RuntimeError("apple_not_configured")
    key = tuple(_get(k) for k in REQUIRED) + (environment_name(), _get("APPLE_IAP_APP_APPLE_ID"))
    if _cache["key"] == key and _cache["verifier"] is not None:
        return
    app_apple_id = int(_get("APPLE_IAP_APP_APPLE_ID")) if _get("APPLE_IAP_APP_APPLE_ID") else None
    online = _get("APPLE_IAP_ONLINE_CHECKS") != "0"
    _cache["verifier"] = SignedDataVerifier([p.read_bytes() for p in _roots()], online, _environment(), _get("APPLE_IAP_BUNDLE_ID"), app_apple_id)
    _cache["client"] = AppStoreServerAPIClient(_get("APPLE_IAP_PRIVATE_KEY").replace("\\n", "\n").encode(), _get("APPLE_IAP_KEY_ID"), _get("APPLE_IAP_ISSUER_ID"), _get("APPLE_IAP_BUNDLE_ID"), _environment())
    _cache["key"] = key


def _tx_dict(d) -> dict:
    return {"tx_id": d.transactionId, "original_tx_id": d.originalTransactionId, "bundle_id": d.bundleId, "product_id": d.productId, "type": d.rawType,
            "environment": d.rawEnvironment, "purchase_date": d.purchaseDate, "revocation_date": d.revocationDate, "revocation_reason": d.rawRevocationReason,
            "quantity": d.quantity or 1, "account_token": str(d.appAccountToken) if d.appAccountToken else None, "price": d.price, "currency": d.currency, "storefront": d.storefront,
            "revoked": bool(d.revocationDate)}


def verify_transaction(signed_transaction: str) -> dict:
    """JWS de StoreKit 2 → dict verificado (cadena x5c, firma ES256, bundle, entorno). ValueError si no valida."""
    _ensure()
    try:
        return _tx_dict(_cache["verifier"].verify_and_decode_transaction(signed_transaction))
    except VerificationException as e:
        raise ValueError(f"invalid_transaction:{getattr(e, 'status', e)}")


def verify_notification(signed_payload: str) -> dict:
    """signedPayload (JWS completo) de una notificación V2 → dict verificado con la transacción embebida (también verificada)."""
    _ensure()
    try:
        n = _cache["verifier"].verify_and_decode_notification(signed_payload)
        tx = None
        if n.data is not None and n.data.signedTransactionInfo:
            tx = _tx_dict(_cache["verifier"].verify_and_decode_transaction(n.data.signedTransactionInfo))
    except VerificationException as e:
        raise ValueError(f"invalid_notification:{getattr(e, 'status', e)}")
    return {"notification_id": n.notificationUUID, "type": n.rawNotificationType, "subtype": n.rawSubtype, "signed_date": n.signedDate,
            "bundle_id": n.data.bundleId if n.data else None, "environment": n.data.rawEnvironment if n.data else None,
            "consumption_request_reason": n.data.rawConsumptionRequestReason if n.data else None, "transaction": tx}


async def transaction_info(tx_id: str) -> dict:
    """Estado AUTORITATIVO de una transacción (servidor → Apple), verificado. ValueError si Apple no la devuelve."""
    _ensure()
    try:
        r = await asyncio.to_thread(_cache["client"].get_transaction_info, tx_id)
        return _tx_dict(_cache["verifier"].verify_and_decode_transaction(r.signedTransactionInfo))
    except (APIException, VerificationException) as e:
        raise ValueError(f"transaction_info_failed:{getattr(e, 'http_status_code', '')}{getattr(e, 'api_error', '') or e}")


async def request_test_notification() -> str:
    _ensure()
    try:
        return (await asyncio.to_thread(_cache["client"].request_test_notification)).testNotificationToken
    except APIException as e:
        raise ValueError(f"apple_api_{e.http_status_code}:{e.api_error}")


async def test_notification_status(token: str) -> dict:
    _ensure()
    try:
        r = await asyncio.to_thread(_cache["client"].get_test_notification_status, token)
        return {"send_attempts": [{"at": a.attemptDate, "result": a.rawSendAttemptResult} for a in (r.sendAttempts or [])], "has_payload": bool(r.signedPayload)}
    except APIException as e:
        raise ValueError(f"apple_api_{e.http_status_code}:{e.api_error}")
