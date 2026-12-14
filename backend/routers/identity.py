"""Identidad única OVC — @usuario, teléfono verificado (Twilio), recuperación por SMS, sesiones y auditoría de login."""
from utils.locale import base_lang, tr  # noqa: E402
import hashlib
import logging
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field

import utils.security as _sec
from models.user import User
from routers.sso import rate_limit
from utils import handles
from utils.database import db
from utils.security import client_ip, get_current_user, get_password_hash
from utils.sms import looks_like_phone, mask_phone, normalize_phone, send_sms, twilio_configured

logger = logging.getLogger("bruno.identity")
router = APIRouter(prefix="/auth", tags=["identity"])

OTP_TTL_MIN = 10
OTP_MAX_ATTEMPTS = 5
OTP_SENDS_PER_HOUR = 5


def _now():
    return datetime.now(timezone.utc)


def _iso(dt=None):
    return (dt or _now()).isoformat()


def _h(v: str) -> str:
    return hashlib.sha256(v.encode()).hexdigest()


def _is_admin(user: User) -> bool:
    return getattr(user, "role", None) in ("admin", "superadmin", "super_admin") or getattr(user, "is_admin", False)


async def _public_user(user_id: str) -> dict:
    u = await db.users.find_one({"id": user_id}, {"_id": 0, "hashed_password": 0, "password": 0})
    if isinstance(u.get("created_at"), str):
        u["created_at"] = datetime.fromisoformat(u["created_at"])
    return User(**u).model_dump()


# ---------------------------------------------------------------- @usuario
@router.get("/username/check")
async def username_check(request: Request, u: str, email: Optional[str] = None):
    rate_limit(request, "username_check", 60)
    return await handles.check_username(u, email=email)


@router.get("/username/suggest")
async def username_suggest(request: Request, name: str = ""):
    rate_limit(request, "username_suggest", 30)
    return {"suggestions": await handles.suggest_usernames(name)}


class UsernameBody(BaseModel):
    username: str


@router.post("/username/claim")
async def username_claim(body: UsernameBody, request: Request, user: User = Depends(get_current_user)):
    """El @ se elige UNA vez (Etapa 1: no se puede cambiar). Al fijarlo, el correo deja de servir para iniciar sesión en esta cuenta."""
    rate_limit(request, "username_claim", 20)
    res = await handles.claim_username(user.id, body.username)
    if not res["ok"]:
        err = await handles.username_error(res["error"], user.name or "")
        raise HTTPException(status_code=err["status"], detail=err["detail"])
    await db.audit_logs.insert_one({"id": str(uuid.uuid4()), "user_id": user.id, "action": "username_claimed", "username": res["username"], "ip": client_ip(request), "created_at": _iso()})
    from services.official_account import ensure_official  # noqa: PLC0415
    await ensure_official(user.id)
    return {"ok": True, "username": res["username"], "user": await _public_user(user.id)}


# ---------------------------------------------------------------- teléfono verificado (OTP por SMS)
async def _issue_otp(user_id: Optional[str], phone: str, purpose: str, request: Request) -> dict:
    since = _iso(_now() - timedelta(hours=1))
    sends = await db.phone_otps.count_documents({"phone": phone, "purpose": purpose, "created_at": {"$gte": since}})
    if sends >= OTP_SENDS_PER_HOUR:
        raise HTTPException(status_code=429, detail="Demasiados códigos enviados. Inténtalo en una hora.")
    code = f"{secrets.randbelow(10**6):06d}"
    await db.phone_otps.update_many({"phone": phone, "purpose": purpose, "used_at": None}, {"$set": {"used_at": _iso(), "reason": "superseded"}})
    ok, detail = await send_sms(phone, f"BRUNO: tu código es {code}. Caduca en {OTP_TTL_MIN} minutos. No lo compartas.")
    await db.phone_otps.insert_one({"id": str(uuid.uuid4()), "user_id": user_id, "phone": phone, "purpose": purpose, "code_hash": _h(code), "attempts": 0,
                                    "delivery": "sent" if ok else "unsent", "delivery_detail": detail[:160], "ip": client_ip(request),
                                    "created_at": _iso(), "expires_at": _now() + timedelta(minutes=OTP_TTL_MIN), "used_at": None})
    if not ok:
        logger.warning(f"OTP {purpose} para {mask_phone(phone)} NO enviado ({detail}); disponible solo para admin vía /auth/admin/otp/pending")
    return {"delivery": "sent" if ok else "unsent", "detail": None if ok else detail, "expires_in": OTP_TTL_MIN * 60, "phone_masked": mask_phone(phone)}


async def _verify_otp(phone: str, purpose: str, code: str) -> dict:
    rec = await db.phone_otps.find_one({"phone": phone, "purpose": purpose, "used_at": None}, {"_id": 0}, sort=[("created_at", -1)])
    if not rec or rec["expires_at"].replace(tzinfo=timezone.utc) < _now():
        raise HTTPException(status_code=400, detail="Código caducado o inexistente. Pide uno nuevo.")
    if rec["attempts"] >= OTP_MAX_ATTEMPTS:
        await db.phone_otps.update_one({"id": rec["id"]}, {"$set": {"used_at": _iso(), "reason": "too_many_attempts"}})
        raise HTTPException(status_code=429, detail="Demasiados intentos con este código. Pide uno nuevo.")
    if not secrets.compare_digest(rec["code_hash"], _h((code or "").strip())):
        await db.phone_otps.update_one({"id": rec["id"]}, {"$inc": {"attempts": 1}})
        raise HTTPException(status_code=400, detail="Código incorrecto.")
    await db.phone_otps.update_one({"id": rec["id"]}, {"$set": {"used_at": _iso(), "reason": "verified"}})
    return rec


class PhoneStartBody(BaseModel):
    phone: str


class PhoneVerifyBody(BaseModel):
    code: str


@router.get("/phone")
async def phone_status(user: User = Depends(get_current_user)):
    u = await db.users.find_one({"id": user.id}, {"_id": 0, "phone": 1, "phone_verified": 1, "phone_verified_at": 1, "phone_pending": 1})
    return {"phone": (u or {}).get("phone"), "phone_verified": bool((u or {}).get("phone_verified")), "phone_verified_at": (u or {}).get("phone_verified_at"),
            "pending": mask_phone((u or {}).get("phone_pending")) if (u or {}).get("phone_pending") else None, "sms_configured": twilio_configured()}


@router.post("/phone/start")
async def phone_start(body: PhoneStartBody, request: Request, user: User = Depends(get_current_user)):
    rate_limit(request, "phone_start", 10)
    phone = normalize_phone(body.phone)
    if not phone:
        raise HTTPException(status_code=400, detail="Teléfono inválido. Usa formato internacional, p. ej. +57 300 123 4567.")
    other = await db.users.find_one({"phone": phone, "phone_verified": True, "id": {"$ne": user.id}}, {"_id": 0, "id": 1})
    if other:
        raise HTTPException(status_code=409, detail="Ese teléfono ya está verificado en otra cuenta.")
    await db.users.update_one({"id": user.id}, {"$set": {"phone_pending": phone}})
    return await _issue_otp(user.id, phone, "verify_phone", request)


@router.post("/phone/verify")
async def phone_verify(body: PhoneVerifyBody, request: Request, user: User = Depends(get_current_user)):
    rate_limit(request, "phone_verify", 20)
    u = await db.users.find_one({"id": user.id}, {"_id": 0, "phone_pending": 1})
    phone = (u or {}).get("phone_pending")
    if not phone:
        raise HTTPException(status_code=400, detail="No hay ninguna verificación en curso.")
    await _verify_otp(phone, "verify_phone", body.code)
    await db.users.update_one({"id": user.id}, {"$set": {"phone": phone, "phone_verified": True, "phone_verified_at": _iso()}, "$unset": {"phone_pending": ""}})
    await db.audit_logs.insert_one({"id": str(uuid.uuid4()), "user_id": user.id, "action": "phone_verified", "phone_masked": mask_phone(phone), "ip": client_ip(request), "created_at": _iso()})
    return {"ok": True, "phone": phone, "user": await _public_user(user.id)}


@router.delete("/phone")
async def phone_remove(request: Request, user: User = Depends(get_current_user)):
    await db.users.update_one({"id": user.id}, {"$unset": {"phone": "", "phone_verified": "", "phone_verified_at": "", "phone_pending": ""}})
    await db.audit_logs.insert_one({"id": str(uuid.uuid4()), "user_id": user.id, "action": "phone_removed", "ip": client_ip(request), "created_at": _iso()})
    return {"ok": True}


# ---------------------------------------------------------------- recuperación de contraseña (correo o SMS)
class RecoveryStartBody(BaseModel):
    identifier: str
    channel: str = "email"  # email | sms


class RecoverySmsBody(BaseModel):
    identifier: str
    code: str
    new_password: str


async def _find_by_identifier(identifier: str) -> Optional[dict]:
    ident = (identifier or "").strip()
    if not ident:
        return None
    if "@" in ident[1:]:
        return await db.users.find_one({"email": ident.lower()}, {"_id": 0, "hashed_password": 0})
    if looks_like_phone(ident):
        e164 = normalize_phone(ident)
        return await db.users.find_one({"phone": e164, "phone_verified": True}, {"_id": 0, "hashed_password": 0}) if e164 else None
    h = handles.normalize_username(ident)
    return await db.users.find_one({"username": h}, {"_id": 0, "hashed_password": 0}) if h else None


GENERIC_RECOVERY = {"sent": True, "message": "Si la cuenta existe, te enviamos las instrucciones por el canal elegido."}


@router.post("/recovery/start")
async def recovery_start(body: RecoveryStartBody, request: Request):
    """Respuesta genérica siempre (no revela si la cuenta existe). SMS solo si el teléfono está verificado; si no, solo correo."""
    rate_limit(request, "recovery", 10)
    user = await _find_by_identifier(body.identifier)
    if not user:
        return GENERIC_RECOVERY
    if body.channel == "sms":
        if not (user.get("phone") and user.get("phone_verified")):
            return {**GENERIC_RECOVERY, "channel": "email_only"}
        try:
            res = await _issue_otp(user["id"], user["phone"], "recovery", request)
        except HTTPException:
            return GENERIC_RECOVERY
        return {**GENERIC_RECOVERY, "channel": "sms", "delivery": res["delivery"], "detail": res["detail"], "phone_masked": res["phone_masked"], "expires_in": res["expires_in"]}
    from routers.password_reset import ForgotBody, forgot_password  # noqa: PLC0415
    await forgot_password(ForgotBody(email=user["email"]), request)
    return {**GENERIC_RECOVERY, "channel": "email"}


@router.post("/recovery/verify-sms")
async def recovery_verify_sms(body: RecoverySmsBody, request: Request):
    rate_limit(request, "recovery_verify", 20)
    if len(body.new_password) < 8:
        raise HTTPException(status_code=400, detail="La contraseña debe tener al menos 8 caracteres.")
    user = await _find_by_identifier(body.identifier)
    if not user or not (user.get("phone") and user.get("phone_verified")):
        raise HTTPException(status_code=400, detail="Código incorrecto.")
    await _verify_otp(user["phone"], "recovery", body.code)
    await db.users.update_one({"id": user["id"]}, {"$set": {"hashed_password": get_password_hash(body.new_password), "tokens_valid_after": _iso(), "password_changed_at": _iso()}})
    await _sec.revoke_all_user_tokens(user["id"])
    await db.audit_logs.insert_one({"id": str(uuid.uuid4()), "user_id": user["id"], "action": "password_reset_sms", "ip": client_ip(request), "created_at": _iso()})
    return {"ok": True, "message": "Contraseña actualizada. Ya puedes iniciar sesión."}


# ---------------------------------------------------------------- sesiones (dispositivos) y auditoría del usuario
@router.get("/sessions")
async def list_sessions(request: Request, user: User = Depends(get_current_user), credentials: Optional[HTTPAuthorizationCredentials] = Depends(HTTPBearer(auto_error=False))):
    """Sesiones activas agrupadas por dispositivo (misma plataforma + mismo navegador/UA): cada inicio de sesión crea una familia de refresh,
    así que un mismo teléfono con 5 logins se ve como UNA entrada con 5 sesiones; cerrarla revoca todas sus familias."""
    from routers.email_verify import describe_device  # noqa: PLC0415
    payload = _sec.decode_token(_sec.token_from_request(request, credentials) or "") or {}
    groups = {}
    async for r in db.refresh_tokens.find({"user_id": user.id, "revoked": {"$ne": True}, "expires_dt": {"$gt": _now()}}, {"_id": 0}).sort("created_at", 1):
        platform = r.get("platform") or "web"
        key = hashlib.sha256(f"{platform}|{(r.get('ua') or '')[:200]}".encode()).hexdigest()[:16]
        g = groups.setdefault(key, {"key": key, "platform": platform, "ua": r.get("ua"), "first_seen": r["created_at"], "families": [], "ips": []})
        if r["family_id"] not in g["families"]:
            g["families"].append(r["family_id"])
        g.update({"last_used_at": r["created_at"], "ip": r.get("ip") or g.get("ip")})
        if r.get("ip") and r["ip"] not in g["ips"]:
            g["ips"].append(r["ip"])
        if r["family_id"] == payload.get("fam"):
            g["current"] = True
    out = []
    for g in groups.values():
        out.append({"key": g["key"], "family_id": g["families"][-1], "family_ids": g["families"], "sessions": len(g["families"]), "platform": g["platform"], "ip": g.get("ip"), "ips": g["ips"][-3:],
                    "device": describe_device(g.get("ua") or "", "native" if g["platform"] == "native" else "web"), "first_seen": g["first_seen"], "last_used_at": g["last_used_at"], "current": bool(g.get("current"))})
    return {"sessions": sorted(out, key=lambda x: (not x["current"], -(datetime.fromisoformat(x["last_used_at"]).timestamp())))}


class RevokeGroupBody(BaseModel):
    family_ids: List[str] = Field(default_factory=list, max_length=200)


async def _after_remote_close(user: User, request: Request, fams: list) -> None:
    """Marca desde qué dispositivo se cerraron esas familias (el equipo cerrado lo verá al abrir la app) y avisa por correo al dueño."""
    if not fams:
        return
    from routers.email_verify import describe_device  # noqa: PLC0415
    ua, ip = request.headers.get("user-agent", ""), client_ip(request)
    by_device = describe_device(ua, "native" if (request.headers.get("x-bruno-platform") or "").lower() == "native" else "web")
    await db.refresh_tokens.update_many({"family_id": {"$in": fams}}, {"$set": {"closed_from_device": by_device, "closed_from_ip": ip}})
    closed = []
    async for r in db.refresh_tokens.find({"family_id": {"$in": fams}}, {"_id": 0, "family_id": 1, "ua": 1, "platform": 1}):
        d = describe_device(r.get("ua") or "", "native" if r.get("platform") == "native" else "web")
        if d not in closed:
            closed.append(d)
    if not user.email:
        return
    try:
        from utils.email import send_email, session_closed_html  # noqa: PLC0415
        from routers.email_verify import _base_url  # noqa: PLC0415
        when = datetime.now(timezone.utc).strftime("%d/%m/%Y %H:%M UTC")
        from utils.email import ACCOUNT_EMAIL_SUBJECTS  # noqa: PLC0415
        from utils.locale import recipient_lang  # noqa: PLC0415
        lang = await recipient_lang(user.id)
        await send_email(to=user.email, subject=tr(ACCOUNT_EMAIL_SUBJECTS[base_lang(lang)]["closed"], lang),
                         html=session_closed_html(name=user.name or "", when=when, closed_device=", ".join(closed) or ("Device" if lang == "en" else "Dispositivo"), by_device=by_device, ip=ip or ("unknown" if lang == "en" else "desconocida"), settings_url=f"{_base_url()}/settings/devices", lang=lang))
    except Exception as e:  # noqa: BLE001
        logger.warning(f"session closed email failed for {user.email}: {getattr(e, 'detail', e)}")


@router.post("/sessions/revoke-group")
async def revoke_session_group(body: RevokeGroupBody, request: Request, user: User = Depends(get_current_user), credentials: Optional[HTTPAuthorizationCredentials] = Depends(HTTPBearer(auto_error=False))):
    """Cierra todas las sesiones de un dispositivo (varias familias de refresh) de una vez. Nunca cierra la sesión actual desde aquí."""
    payload = _sec.decode_token(_sec.token_from_request(request, credentials) or "") or {}
    fams = [f for f in body.family_ids if f != payload.get("fam")]
    owned = await db.refresh_tokens.distinct("family_id", {"user_id": user.id, "family_id": {"$in": fams}, "revoked": {"$ne": True}})
    for fam in owned:
        await _sec.revoke_refresh_family(fam, "revoked_by_user")
        try:
            from routers.sso import end_sso_sessions  # noqa: PLC0415
            await end_sso_sessions(user.id, fam, "bruno_session_revoked")
        except Exception as e:
            logger.warning(f"sso end on session revoke: {e}")
    if owned:
        await db.audit_logs.insert_one({"id": str(uuid.uuid4()), "user_id": user.id, "action": "session_revoked", "family_ids": owned, "ip": client_ip(request), "created_at": _iso()})
        await _after_remote_close(user, request, owned)
    return {"ok": True, "revoked": len(owned)}


@router.delete("/sessions/{family_id}")
async def revoke_session(family_id: str, request: Request, user: User = Depends(get_current_user)):
    rec = await db.refresh_tokens.find_one({"family_id": family_id, "user_id": user.id}, {"_id": 0, "family_id": 1})
    if not rec:
        raise HTTPException(status_code=404, detail="Sesión no encontrada")
    await _sec.revoke_refresh_family(family_id, "revoked_by_user")
    try:
        from routers.sso import end_sso_sessions  # noqa: PLC0415
        await end_sso_sessions(user.id, family_id, "bruno_session_revoked")
    except Exception as e:
        logger.warning(f"sso end on session revoke: {e}")
    await db.audit_logs.insert_one({"id": str(uuid.uuid4()), "user_id": user.id, "action": "session_revoked", "family_id": family_id, "ip": client_ip(request), "created_at": _iso()})
    await _after_remote_close(user, request, [family_id])
    return {"ok": True}


@router.post("/sessions/revoke-others")
async def revoke_other_sessions(request: Request, user: User = Depends(get_current_user), credentials: Optional[HTTPAuthorizationCredentials] = Depends(HTTPBearer(auto_error=False))):
    """Cierra en el servidor todas las sesiones (familias de refresh) menos la actual, incluidas las de las apps OVC conectadas."""
    payload = _sec.decode_token(_sec.token_from_request(request, credentials) or "") or {}
    current = payload.get("fam")
    fams = await db.refresh_tokens.distinct("family_id", {"user_id": user.id, "revoked": {"$ne": True}, "family_id": {"$ne": current}})
    for fam in fams:
        await _sec.revoke_refresh_family(fam, "revoked_by_user_others")
    try:
        from routers.sso import end_sso_sessions  # noqa: PLC0415
        for fam in fams:
            await end_sso_sessions(user.id, fam, "bruno_session_revoked")
    except Exception as e:
        logger.warning(f"sso end on revoke-others: {e}")
    await db.audit_logs.insert_one({"id": str(uuid.uuid4()), "user_id": user.id, "action": "sessions_revoked_others", "count": len(fams), "ip": client_ip(request), "created_at": _iso()})
    await _after_remote_close(user, request, fams)
    return {"ok": True, "revoked": len(fams)}


@router.get("/login-history")
async def login_history(limit: int = 20, user: User = Depends(get_current_user)):
    items = [a async for a in db.login_audit.find({"user_id": user.id}, {"_id": 0, "identifier_hash": 0, "created_dt": 0}).sort("created_at", -1).limit(min(limit, 100))]
    return {"items": items}


# ---------------------------------------------------------------- admin
@router.get("/admin/login-audit")
async def admin_login_audit(limit: int = 100, success: Optional[bool] = None, user: User = Depends(get_current_user)):
    if not _is_admin(user):
        raise HTTPException(status_code=403, detail="Admin only")
    q = {} if success is None else {"success": success}
    return {"items": [a async for a in db.login_audit.find(q, {"_id": 0, "created_dt": 0}).sort("created_at", -1).limit(min(limit, 500))]}


@router.get("/admin/otp/pending")
async def admin_otp_pending(user: User = Depends(get_current_user)):
    """Solo admin y SOLO códigos que no pudieron enviarse por SMS (proveedor sin configurar o rechazado): permite completar
    verificaciones en Preview sin simular envíos. Los códigos enviados de verdad nunca se exponen."""
    if not _is_admin(user):
        raise HTTPException(status_code=403, detail="Admin only")
    rows = [r async for r in db.phone_otps.find({"delivery": "unsent", "used_at": None, "expires_at": {"$gt": _now()}}, {"_id": 0, "id": 1, "phone": 1, "purpose": 1, "created_at": 1, "delivery_detail": 1}).sort("created_at", -1).limit(20)]
    return {"sms_configured": twilio_configured(), "pending": rows, "note": "El código en sí no se almacena en claro; usa /auth/admin/otp/{id}/reveal para obtenerlo una sola vez."}


@router.post("/admin/otp/{otp_id}/reveal")
async def admin_otp_reveal(otp_id: str, request: Request, user: User = Depends(get_current_user)):
    """Reemite un código nuevo para esa verificación no entregada y lo devuelve al admin (queda auditado)."""
    if not _is_admin(user):
        raise HTTPException(status_code=403, detail="Admin only")
    rec = await db.phone_otps.find_one({"id": otp_id, "delivery": "unsent", "used_at": None}, {"_id": 0})
    if not rec:
        raise HTTPException(status_code=404, detail="No hay un código pendiente sin entregar con ese id")
    code = f"{secrets.randbelow(10**6):06d}"
    await db.phone_otps.update_one({"id": otp_id}, {"$set": {"code_hash": _h(code), "attempts": 0, "revealed_to": user.id, "revealed_at": _iso(), "expires_at": _now() + timedelta(minutes=OTP_TTL_MIN)}})
    await db.audit_logs.insert_one({"id": str(uuid.uuid4()), "user_id": user.id, "action": "otp_revealed_admin", "otp_id": otp_id, "phone_masked": mask_phone(rec["phone"]), "ip": client_ip(request), "created_at": _iso()})
    return {"id": otp_id, "code": code, "purpose": rec["purpose"], "phone_masked": mask_phone(rec["phone"]), "expires_in": OTP_TTL_MIN * 60}


async def ensure_indexes() -> None:
    await handles.ensure_indexes()
    await db.phone_otps.create_index("expires_at", expireAfterSeconds=3600)
    await db.phone_otps.create_index([("phone", 1), ("purpose", 1), ("created_at", -1)])
    from utils.login_audit import ensure_indexes as _la  # noqa: PLC0415
    await _la()
