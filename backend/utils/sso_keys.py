"""Claves de firma RS256 del SSO (kid rotativo). Activa: env SSO_JWT_PRIVATE_KEY_B64 + SSO_JWT_KID.
Claves retiradas: solo la parte pública se conserva en db.sso_keys para seguir validando tokens vigentes."""
import base64
import logging
import os
import time
from datetime import datetime, timezone
from typing import Optional

import jwt
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa

from utils.database import db

logger = logging.getLogger("bruno.sso")

_active: dict = {"kid": None, "private": None, "public_pem": None}
_public_cache: dict = {}


def _b64u(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


def _load_env_key() -> Optional[tuple]:
    raw = os.environ.get("SSO_JWT_PRIVATE_KEY_B64")
    kid = os.environ.get("SSO_JWT_KID")
    if not raw or not kid:
        return None
    pem = base64.b64decode(raw)
    return kid, serialization.load_pem_private_key(pem, password=None)


async def ensure_keys() -> None:
    """Carga la clave activa (env) o genera una y la persiste (solo si no hay env) para no invalidar tokens al reiniciar."""
    loaded = _load_env_key()
    if loaded:
        kid, priv = loaded
    else:
        doc = await db.sso_keys.find_one({"active": True, "private_pem": {"$exists": True}}, {"_id": 0})
        if doc:
            kid, priv = doc["kid"], serialization.load_pem_private_key(doc["private_pem"].encode(), password=None)
        else:
            kid = f"bruno-auto-{int(time.time())}"
            priv = rsa.generate_private_key(public_exponent=65537, key_size=2048)
            await db.sso_keys.insert_one({"kid": kid, "active": True, "created_at": datetime.now(timezone.utc).isoformat(),
                                          "private_pem": priv.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()).decode(),
                                          "public_pem": priv.public_key().public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo).decode()})
            logger.warning("SSO: no SSO_JWT_PRIVATE_KEY_B64 in env; generated a key and stored it in db.sso_keys. Move it to env for production.")
    pub_pem = priv.public_key().public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo).decode()
    _active.update(kid=kid, private=priv, public_pem=pub_pem)
    await db.sso_keys.update_one({"kid": kid}, {"$set": {"kid": kid, "public_pem": pub_pem, "active": True}, "$setOnInsert": {"created_at": datetime.now(timezone.utc).isoformat()}}, upsert=True)
    await db.sso_keys.update_many({"kid": {"$ne": kid}, "active": True}, {"$set": {"active": False, "retired_at": datetime.now(timezone.utc).isoformat()}})
    _public_cache.clear()


def active_kid() -> str:
    return _active["kid"]


def sign(claims: dict, typ: str = "JWT") -> str:
    return jwt.encode(claims, _active["private"], algorithm="RS256", headers={"kid": _active["kid"], "typ": typ})


async def public_pem_for(kid: str) -> Optional[str]:
    if kid == _active["kid"]:
        return _active["public_pem"]
    if kid in _public_cache:
        return _public_cache[kid]
    doc = await db.sso_keys.find_one({"kid": kid}, {"_id": 0, "public_pem": 1})
    if doc:
        _public_cache[kid] = doc["public_pem"]
        return doc["public_pem"]
    return None


async def verify(token: str, issuer: str, audience: Optional[str] = None) -> Optional[dict]:
    try:
        kid = jwt.get_unverified_header(token).get("kid")
        pem = await public_pem_for(kid or "")
        if not pem:
            return None
        opts = {"verify_aud": audience is not None}
        return jwt.decode(token, pem, algorithms=["RS256"], issuer=issuer, audience=audience, options=opts)
    except jwt.PyJWTError:
        return None


async def jwks() -> dict:
    keys = []
    async for d in db.sso_keys.find({}, {"_id": 0, "kid": 1, "public_pem": 1, "retired_at": 1}):
        if d.get("retired_at") and (datetime.now(timezone.utc) - datetime.fromisoformat(d["retired_at"])).total_seconds() > 86400 * 7:
            continue
        pub = serialization.load_pem_public_key(d["public_pem"].encode())
        n = pub.public_numbers()
        keys.append({"kty": "RSA", "use": "sig", "alg": "RS256", "kid": d["kid"],
                     "n": _b64u(n.n.to_bytes((n.n.bit_length() + 7) // 8, "big")),
                     "e": _b64u(n.e.to_bytes((n.e.bit_length() + 7) // 8, "big"))})
    return {"keys": keys}


async def rotate_key() -> str:
    """Genera una clave nueva (persistida) y retira la anterior; la pública anterior sigue en JWKS 7 días."""
    kid = f"bruno-{datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S')}"
    priv = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    await db.sso_keys.update_many({"active": True}, {"$set": {"active": False, "retired_at": datetime.now(timezone.utc).isoformat()}})
    await db.sso_keys.insert_one({"kid": kid, "active": True, "created_at": datetime.now(timezone.utc).isoformat(),
                                  "private_pem": priv.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()).decode(),
                                  "public_pem": priv.public_key().public_bytes(serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo).decode()})
    os.environ.pop("SSO_JWT_PRIVATE_KEY_B64", None)
    await ensure_keys()
    return kid
