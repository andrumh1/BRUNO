"""Sign in with Apple (iOS nativo vía Capacitor y web vía Services ID). Reglas de identidad: una persona = un @usuario en todo el ecosistema.
- apple_sub conocido → entra en esa cuenta.
- correo REAL verificado que ya existe en BRUNO → NO se vincula solo: `link_required` + token; el usuario inicia sesión en esa cuenta y entonces se vincula.
- correo relay (Hide My Email) o sin cuenta → cuenta nueva sin @ (elige su @usuario una sola vez en /choose-username).
El login actual (@usuario, teléfono, Google) no cambia."""
import logging
import re
import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel

from models.user import User
from services import apple_signin as APPLE
from utils.database import db
from utils.security import get_current_user

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/auth/apple", tags=["auth-apple"])


class ChallengeBody(BaseModel):
    platform: str = "web"


class AppleLoginBody(BaseModel):
    id_token: str
    nonce: str
    platform: str = "web"
    state: Optional[str] = None
    authorization_code: Optional[str] = None
    given_name: Optional[str] = None
    family_name: Optional[str] = None


class LinkBody(BaseModel):
    link_token: str


def _platform(p: str) -> str:
    if p not in ("ios", "web"):
        raise HTTPException(status_code=400, detail="platform debe ser ios o web")
    return p


def _mask(email: Optional[str]) -> Optional[str]:
    if not email or "@" not in email:
        return None
    u, d = email.split("@", 1)
    return f"{u[0]}{'•' * max(2, len(u) - 2)}{u[-1] if len(u) > 1 else ''}@{d}"


async def _find_by_email(email: str) -> Optional[dict]:
    return await db.users.find_one({"email": email}, {"_id": 0}) or \
        await db.users.find_one({"email": {"$regex": f"^{re.escape(email)}$", "$options": "i"}}, {"_id": 0})


async def _session_payload(user_doc: dict, platform: str, request: Request, response: Response) -> dict:
    from server import _start_session, _ev  # noqa: PLC0415
    sess = await _start_session(response, request, user_doc, "native" if platform == "ios" else "web")
    await db.users.update_one({"id": user_doc["id"]}, {"$set": {"last_login": datetime.now(timezone.utc).isoformat()}})
    await _ev.note_login_device(user_doc, request, "native" if platform == "ios" else "web")
    return {"status": "ok", "user": User(**user_doc).model_dump(), "session_token": sess["access_token"], **sess}


@router.get("/config")
async def apple_config():
    return APPLE.config()


@router.post("/challenge")
async def apple_challenge(body: ChallengeBody):
    p = _platform(body.platform)
    APPLE.audience_for(p)
    return await APPLE.new_challenge(p)


@router.post("/login")
async def apple_login(body: AppleLoginBody, request: Request, response: Response):
    p = _platform(body.platform)
    aud = APPLE.audience_for(p)
    await APPLE.consume_challenge(body.nonce, body.state, p)
    ident = APPLE.identity_from_claims(APPLE.verify_identity_token(body.id_token, body.nonce, aud))
    name = " ".join(x for x in (body.given_name, body.family_name) if x).strip() or None

    user = await db.users.find_one({"apple_sub": ident["sub"]}, {"_id": 0})
    if user:
        if user.get("is_active") is False or user.get("is_deleted"):
            raise HTTPException(status_code=403, detail="Esta cuenta no está disponible")
        return await _session_payload(user, p, request, response)

    # Correo real verificado que ya pertenece a una cuenta → vincular solo tras iniciar sesión en ella (misma persona)
    if ident["email"] and ident["email_verified"] and not ident["private_relay"]:
        existing = await _find_by_email(ident["email"])
        if existing and not existing.get("is_deleted"):
            tok = await APPLE.new_link_token(ident, existing["id"], name)
            return {"status": "link_required", "link_token": tok, "expires_in": APPLE.CHALLENGE_TTL_MIN * 60,
                    "existing": {"username": existing.get("username"), "masked_email": _mask(existing.get("email")),
                                 "methods": {"password": bool(existing.get("hashed_password")), "google": not existing.get("hashed_password"),
                                             "phone": bool(existing.get("phone_verified"))}}}

    # Cuenta nueva (relay o correo sin cuenta): elige su @ una sola vez en /choose-username
    user_id = str(uuid.uuid4())
    email = ident["email"] or f"apple.{ident['sub'][-12:].lower()}@noemail.brunocard.com"
    new_user = {"id": user_id, "email": email, "name": name or "Usuario Apple", "avatar_url": "", "hashed_password": "", "role": "personal", "company_id": None,
                "created_at": datetime.now(timezone.utc).isoformat(), "is_active": True, "plan": "free", "subscription_status": "inactive", "country": "",
                "apple_sub": ident["sub"], "apple_private_relay": ident["private_relay"], "email_verified": bool(ident["email"]),
                "email_verified_at": datetime.now(timezone.utc).isoformat() if ident["email"] else None, "auth_providers": ["apple"]}
    if not ident["email"]:
        new_user["email_login_disabled"] = True
    await db.users.insert_one(new_user)
    from services.official_account import welcome_new_user as _welcome  # noqa: PLC0415
    await _welcome(user_id, new_user["name"])
    user_doc = await db.users.find_one({"id": user_id}, {"_id": 0})
    out = await _session_payload(user_doc, p, request, response)
    out["is_new_user"] = True
    return out


@router.post("/link")
async def apple_link(body: LinkBody, user: User = Depends(get_current_user)):
    """Vincula Apple a la cuenta en la que el usuario acaba de iniciar sesión (verificación «misma persona»)."""
    rec = await APPLE.consume_link_token(body.link_token)
    if rec["existing_user_id"] != user.id:
        raise HTTPException(status_code=403, detail="Inicia sesión en la cuenta del correo que usa tu Apple ID para vincularla")
    if await db.users.find_one({"apple_sub": rec["sub"], "id": {"$ne": user.id}}, {"_id": 0, "id": 1}):
        raise HTTPException(status_code=409, detail="Ese Apple ID ya está vinculado a otra cuenta")
    await db.users.update_one({"id": user.id}, {"$set": {"apple_sub": rec["sub"], "apple_private_relay": rec.get("private_relay", False), "apple_linked_at": datetime.now(timezone.utc).isoformat()},
                                                 "$addToSet": {"auth_providers": "apple"}})
    await db.audit_logs.insert_one({"id": str(uuid.uuid4()), "user_id": user.id, "action": "apple_linked", "at": datetime.now(timezone.utc).isoformat()})
    return {"ok": True, "username": user.username}


@router.get("/status")
async def apple_status(user: User = Depends(get_current_user)):
    doc = await db.users.find_one({"id": user.id}, {"_id": 0, "apple_sub": 1, "apple_private_relay": 1, "apple_linked_at": 1})
    return {"linked": bool((doc or {}).get("apple_sub")), "private_relay": bool((doc or {}).get("apple_private_relay")), "linked_at": (doc or {}).get("apple_linked_at")}
