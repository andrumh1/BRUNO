"""Sign in with Apple: verificación del identity token contra las claves públicas de Apple (JWKS) y retos nonce/state de un solo uso.
Config por entorno (sin valores por defecto): APPLE_SIGNIN_BUNDLE_ID (audiencia iOS nativo; si falta usa APPLE_IAP_BUNDLE_ID) y APPLE_SIGNIN_SERVICES_ID
(audiencia web; vacío = sin botón en la web). La URL de retorno web es siempre <origen>/auth/apple/callback (popup). No se canjea el authorization code → sin clave privada."""
import hashlib
import os
import secrets
import time
from datetime import datetime, timedelta, timezone
from typing import Optional

import jwt
from fastapi import HTTPException
from jwt import PyJWKClient

from utils.database import db

ISSUER = "https://appleid.apple.com"
JWKS_URL = "https://appleid.apple.com/auth/keys"
CHALLENGE_TTL_MIN = 10
_jwks = PyJWKClient(JWKS_URL, cache_keys=True, lifespan=3600)


def _get(k: str) -> str:
    return (os.environ.get(k) or "").strip()


def native_client_id() -> str:
    return _get("APPLE_SIGNIN_BUNDLE_ID") or _get("APPLE_IAP_BUNDLE_ID")  # mismo bundle que la app (com.brunocard.app)


def web_client_id() -> str:
    return _get("APPLE_SIGNIN_SERVICES_ID")


WEB_CALLBACK_PATH = "/auth/apple/callback"


def config() -> dict:
    return {"native_enabled": bool(native_client_id()), "native_client_id": native_client_id() or None,
            "web_enabled": bool(web_client_id()), "web_client_id": web_client_id() or None, "web_callback_path": WEB_CALLBACK_PATH}


def audience_for(platform: str) -> str:
    aud = native_client_id() if platform == "ios" else web_client_id()
    if not aud:
        raise HTTPException(status_code=503, detail="Sign in with Apple no está configurado para esta plataforma")
    return aud


async def ensure_indexes() -> None:
    await db.apple_login_challenges.create_index("expires_at", expireAfterSeconds=0)
    await db.apple_login_challenges.create_index("nonce", unique=True)
    await db.apple_link_tokens.create_index("expires_at", expireAfterSeconds=0)
    await db.users.create_index("apple_sub", name="uniq_apple_sub", unique=True, partialFilterExpression={"apple_sub": {"$type": "string"}})


async def new_challenge(platform: str) -> dict:
    nonce, state = secrets.token_urlsafe(32), secrets.token_urlsafe(24)
    await db.apple_login_challenges.insert_one({"nonce": nonce, "state": state, "platform": platform, "created_at": datetime.now(timezone.utc),
                                                "expires_at": datetime.now(timezone.utc) + timedelta(minutes=CHALLENGE_TTL_MIN)})
    return {"nonce": nonce, "state": state, "expires_in": CHALLENGE_TTL_MIN * 60}


async def consume_challenge(nonce: str, state: Optional[str], platform: str) -> None:
    """Un reto = un intento: se borra al usarse. Web exige además el state emitido con él."""
    ch = await db.apple_login_challenges.find_one_and_delete({"nonce": nonce or ""})
    if not ch or ch.get("platform") != platform:
        raise HTTPException(status_code=401, detail="El inicio de sesión con Apple caducó. Inténtalo de nuevo.")
    if platform == "web" and (state or "") != ch.get("state"):
        raise HTTPException(status_code=401, detail="El inicio de sesión con Apple no es válido (state). Inténtalo de nuevo.")


def verify_identity_token(id_token: str, nonce: str, audience: str) -> dict:
    try:
        key = _jwks.get_signing_key_from_jwt(id_token)
        claims = jwt.decode(id_token, key.key, algorithms=["RS256"], audience=audience, issuer=ISSUER,
                            options={"require": ["iss", "sub", "aud", "exp", "iat"]})
    except jwt.PyJWTError as exc:
        raise HTTPException(status_code=401, detail="El token de Apple no es válido") from exc
    if int(claims["exp"]) <= int(time.time()):
        raise HTTPException(status_code=401, detail="El token de Apple caducó")
    if claims.get("nonce") not in (nonce, hashlib.sha256(nonce.encode()).hexdigest()):  # Apple devuelve el nonce tal cual (o su SHA-256 si el cliente lo hasheó)
        raise HTTPException(status_code=401, detail="El token de Apple no corresponde a este intento (nonce)")
    return claims


def _truthy(v) -> bool:
    return v in (True, "true", "1", 1)


def identity_from_claims(claims: dict) -> dict:
    email = (claims.get("email") or "").strip().lower() or None
    return {"sub": claims["sub"], "email": email, "email_verified": _truthy(claims.get("email_verified")),
            "private_relay": _truthy(claims.get("is_private_email")) or (email or "").endswith("@privaterelay.appleid.com")}


async def new_link_token(identity: dict, existing_user_id: str, name: Optional[str]) -> str:
    tok = secrets.token_urlsafe(32)
    await db.apple_link_tokens.insert_one({"token": tok, "sub": identity["sub"], "email": identity["email"], "private_relay": identity["private_relay"],
                                           "existing_user_id": existing_user_id, "name": name, "created_at": datetime.now(timezone.utc),
                                           "expires_at": datetime.now(timezone.utc) + timedelta(minutes=CHALLENGE_TTL_MIN)})
    return tok


async def consume_link_token(token: str) -> dict:
    rec = await db.apple_link_tokens.find_one_and_delete({"token": token or ""})
    if not rec:
        raise HTTPException(status_code=410, detail="La vinculación con Apple caducó. Vuelve a tocar «Continuar con Apple».")
    return rec
