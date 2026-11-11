"""Teléfono en formato E.164 y SMS por Twilio (Messages API vía REST; sin SDK). Secretos solo desde el entorno."""
import logging
import os
import re
from typing import Optional, Tuple

import httpx

logger = logging.getLogger("bruno.sms")
E164_RE = re.compile(r"^\+[1-9]\d{7,14}$")


def normalize_phone(value: str, default_cc: str = "") -> Optional[str]:
    """'+57 300 123 4567' → '+573001234567'. Sin prefijo +, solo se acepta con default_cc (p. ej. '+1')."""
    raw = (value or "").strip()
    if not raw:
        return None
    digits = re.sub(r"[\s\-().]", "", raw)
    if digits.startswith("00"):
        digits = "+" + digits[2:]
    if not digits.startswith("+") and default_cc:
        digits = default_cc + digits.lstrip("0")
    return digits if E164_RE.fullmatch(digits) else None


def looks_like_phone(value: str) -> bool:
    v = re.sub(r"[\s\-().]", "", (value or "").strip())
    return bool(re.fullmatch(r"\+?\d{8,15}", v))


def mask_phone(e164: str) -> str:
    return f"{e164[:3]}•••{e164[-2:]}" if e164 and len(e164) > 6 else "•••"


def twilio_configured() -> bool:
    return bool(os.environ.get("TWILIO_ACCOUNT_SID") and os.environ.get("TWILIO_AUTH_TOKEN") and (os.environ.get("TWILIO_FROM_NUMBER") or os.environ.get("TWILIO_MESSAGING_SERVICE_SID")))


async def send_sms(to_e164: str, body: str) -> Tuple[bool, str]:
    """(ok, detalle). Nunca lanza; el llamador decide qué hacer si no se pudo enviar."""
    sid, tok = os.environ.get("TWILIO_ACCOUNT_SID", ""), os.environ.get("TWILIO_AUTH_TOKEN", "")
    if not twilio_configured():
        return False, "sms_not_configured"
    data = {"To": to_e164, "Body": body}
    if os.environ.get("TWILIO_MESSAGING_SERVICE_SID"):
        data["MessagingServiceSid"] = os.environ["TWILIO_MESSAGING_SERVICE_SID"]
    else:
        data["From"] = os.environ["TWILIO_FROM_NUMBER"]
    try:
        async with httpx.AsyncClient(timeout=15) as cl:
            r = await cl.post(f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json", data=data, auth=(sid, tok))
        if r.status_code in (200, 201):
            return True, (r.json().get("sid") or "sent")
        try:
            err = r.json()
            detail = f"twilio_{err.get('code')}: {str(err.get('message'))[:140]}"
        except Exception:
            detail = f"twilio_http_{r.status_code}"
        logger.warning(f"SMS a {mask_phone(to_e164)} no enviado: {detail}")
        return False, detail
    except Exception as e:
        logger.warning(f"SMS a {mask_phone(to_e164)} error de red: {e}")
        return False, f"network: {str(e)[:120]}"
