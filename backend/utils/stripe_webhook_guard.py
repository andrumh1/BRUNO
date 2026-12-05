"""Verificación FAIL-CLOSED de webhooks de Stripe: sin secreto configurado o sin firma válida → 400 y el intento queda registrado.
Nunca se procesa un payload sin firma verificada (Fase 1, regla del dueño)."""
import hashlib
import logging
import os
from datetime import datetime, timezone

import stripe
from fastapi import HTTPException, Request

from utils.database import db

logger = logging.getLogger(__name__)


def _secrets() -> list:
    out = []
    for key in ("STRIPE_WEBHOOK_SECRET", "STRIPE_WEBHOOK_SECRET_ALT"):
        v = (os.environ.get(key) or "").strip()
        if v:
            out.append(v)
    return out


async def _reject(request: Request, route: str, reason: str, body: bytes) -> None:
    try:
        await db.webhook_rejections.insert_one({"route": route, "reason": reason, "ip": (request.headers.get("x-forwarded-for") or (request.client.host if request.client else "") or "").split(",")[0].strip(),
                                                "body_sha256": hashlib.sha256(body or b"").hexdigest(), "body_len": len(body or b""), "has_signature": bool(request.headers.get("Stripe-Signature")),
                                                "at": datetime.now(timezone.utc).isoformat()})
    except Exception as e:  # noqa: BLE001
        logger.warning("webhook rejection log failed: %s", e)
    logger.warning("stripe webhook rejected on %s: %s", route, reason)


async def verify_stripe_webhook(request: Request, route: str, extra_secrets: list = None) -> dict:
    """Devuelve el evento verificado (dict). Lanza 400 si no hay secreto o la firma no valida."""
    body = await request.body()
    sig = request.headers.get("Stripe-Signature", "")
    secrets = _secrets() + [s for s in (extra_secrets or []) if s]
    if not secrets:
        await _reject(request, route, "no_webhook_secret_configured", body)
        raise HTTPException(status_code=400, detail="Webhook no configurado: firma obligatoria")
    if not sig:
        await _reject(request, route, "missing_signature", body)
        raise HTTPException(status_code=400, detail="Firma inválida")
    last = None
    for secret in secrets:
        try:
            return stripe.Webhook.construct_event(body, sig, secret)
        except (stripe.error.SignatureVerificationError, ValueError) as e:
            last = e
    await _reject(request, route, f"invalid_signature:{type(last).__name__}", body)
    raise HTTPException(status_code=400, detail="Firma inválida")


def secret_configured() -> bool:
    return bool(_secrets())
