"""BRUNO como Identity Provider (OAuth 2.0 Authorization Code + PKCE / OpenID Connect) para el OVC Universe."""
import base64
import hashlib
import logging
import os
import re
import secrets
import time
import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional
from urllib.parse import urlencode, urlparse

from fastapi import APIRouter, Depends, Form, HTTPException, Request, Response
from fastapi.responses import HTMLResponse, JSONResponse, RedirectResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel

import utils.security as _sec
from models.user import User
from utils.database import db
from utils import sso_keys
from utils.sso_webhooks import emit as webhook_emit, enabled as sso_enabled, chat_sync_enabled, webhook_secret, signature as hmac_signature
from utils.security import get_current_user, get_current_user_optional

logger = logging.getLogger("bruno.sso")
router = APIRouter(prefix="/sso", tags=["sso"])

SCOPES = {"openid": "Identidad básica", "profile": "@usuario, nombre y foto", "email": "Correo verificado", "phone": "Teléfono verificado", "handle": "Crear tu @usuario si aún no existe",
          "chat:read": "Leer tus chats", "chat:write": "Enviar mensajes en tu nombre", "ai:read": "Historial de Bruno IA", "offline_access": "Mantener la sesión",
          "wallet": "Ver tu billetera Octo y enviar Octo en tu nombre"}
CODE_TTL = 60
ACCESS_TTL = 15 * 60
REFRESH_TTL = 30 * 86400
HANDLE_RE = re.compile(r"^[a-z][a-z0-9_.]{2,19}$")
_rate: dict = {}


def _now():
    return datetime.now(timezone.utc)


def _iso(dt=None):
    return (dt or _now()).isoformat()


def _sha(s: str) -> str:
    return hashlib.sha256(s.encode()).hexdigest()


def _b64u(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


def public_base(request: Request) -> str:
    env = os.environ.get("SSO_PUBLIC_BASE")
    if env:
        return env.rstrip("/")
    host = request.headers.get("x-forwarded-host") or request.headers.get("host") or "brunocard.com"
    return f"https://{host.split(',')[0].strip()}"


def issuer(request: Request) -> str:
    return f"{public_base(request)}/api/sso"


def require_enabled():
    if not sso_enabled():
        raise HTTPException(status_code=404, detail="SSO no habilitado")


def rate_limit(request: Request, bucket: str, limit: int = 60, window: int = 60):
    ip = (request.headers.get("x-forwarded-for") or (request.client.host if request.client else "?")).split(",")[0].strip()
    key = f"{bucket}:{ip}"
    now = time.time()
    hits = [t for t in _rate.get(key, []) if now - t < window]
    if len(hits) >= limit:
        raise HTTPException(status_code=429, detail="Demasiadas solicitudes, inténtalo en un momento")
    hits.append(now)
    _rate[key] = hits


def _is_admin(user: User) -> bool:
    return getattr(user, "role", None) in ("admin", "superadmin") or getattr(user, "is_admin", False)


async def _client(client_id: str, active_only: bool = True) -> dict:
    c = await db.sso_clients.find_one({"client_id": client_id}, {"_id": 0})
    if not c or (active_only and not c.get("active")):
        raise HTTPException(status_code=400, detail={"error": "invalid_client", "error_description": "App cliente desconocida o inactiva"})
    return c


def _check_redirect(client: dict, redirect_uri: str):
    if not redirect_uri or redirect_uri not in (client.get("redirect_uris") or []):
        raise HTTPException(status_code=400, detail={"error": "invalid_redirect_uri", "error_description": f"redirect_uri no registrada para {client.get('name')}. Debe coincidir exactamente con una URL de la lista blanca."})


def _scopes(client: dict, scope: str) -> list:
    req = [s for s in (scope or "openid profile").split() if s]
    bad = [s for s in req if s not in SCOPES or s not in (client.get("scopes") or [])]
    if bad:
        raise HTTPException(status_code=400, detail={"error": "invalid_scope", "error_description": f"Scopes no permitidos: {' '.join(bad)}"})
    return req


async def _audit(action: str, user_id: Optional[str], client_id: Optional[str], request: Request, extra: Optional[dict] = None):
    await db.sso_audit.insert_one({"id": str(uuid.uuid4()), "action": action, "user_id": user_id, "client_id": client_id,
                                   "ip": (request.headers.get("x-forwarded-for") or "").split(",")[0].strip() or (request.client.host if request.client else None),
                                   "ua": (request.headers.get("user-agent") or "")[:200], "created_at": _iso(), **(extra or {})})


async def _userinfo(user_id: str, scopes: list) -> dict:
    u = await db.users.find_one({"id": user_id}, {"_id": 0, "id": 1, "name": 1, "email": 1, "avatar_url": 1, "username": 1, "email_verified": 1, "phone": 1, "phone_verified": 1})
    if not u:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    prof = await db.user_profiles.find_one({"user_id": user_id}, {"_id": 0, "display_name": 1, "avatar_url": 1, "username": 1})
    prefs = await db.user_preferences.find_one({"user_id": user_id}, {"_id": 0, "language": 1, "theme": 1})
    handle = (u.get("username") or (prof or {}).get("username") or "").strip().lower() or None
    # `username` es el claim canónico del @ único OVC; `handle`/`preferred_username` se mantienen por compatibilidad (HIVE).
    out = {"sub": u["id"], "user_id": u["id"], "username": handle, "handle": handle, "preferred_username": handle}
    if "profile" in scopes or "openid" in scopes:
        out.update({"name": (prof or {}).get("display_name") or u.get("name"), "picture": (prof or {}).get("avatar_url") or u.get("avatar_url"),
                    "locale": (prefs or {}).get("language") or "es", "theme": (prefs or {}).get("theme") or "system"})
    if "email" in scopes:
        out.update({"email": u.get("email") if u.get("email_verified") else None, "email_verified": bool(u.get("email_verified"))})
    if "phone" in scopes:
        verified = bool(u.get("phone_verified")) and bool(u.get("phone"))
        out.update({"phone_number": u.get("phone") if verified else None, "phone_number_verified": verified})
    return out


# ---------------------------------------------------------------- discovery
@router.get("/.well-known/openid-configuration")
async def openid_configuration(request: Request):
    require_enabled()
    iss, base = issuer(request), public_base(request)
    return JSONResponse({
        "issuer": iss, "authorization_endpoint": f"{base}/sso/authorize", "token_endpoint": f"{iss}/token", "userinfo_endpoint": f"{iss}/userinfo",
        "jwks_uri": f"{iss}/.well-known/jwks.json", "end_session_endpoint": f"{iss}/logout", "revocation_endpoint": f"{iss}/revoke", "check_session_endpoint": f"{iss}/session",
        "response_types_supported": ["code"], "response_modes_supported": ["query", "web_message"], "grant_types_supported": ["authorization_code", "refresh_token"],
        "prompt_values_supported": ["none", "login", "consent"],
        "subject_types_supported": ["public"], "id_token_signing_alg_values_supported": ["RS256"], "scopes_supported": list(SCOPES.keys()),
        "token_endpoint_auth_methods_supported": ["none", "client_secret_post"], "code_challenge_methods_supported": ["S256"],
        "claims_supported": ["sub", "username", "handle", "preferred_username", "name", "picture", "email", "email_verified", "phone_number", "phone_number_verified", "locale", "theme", "sid", "auth_time", "nonce"],
        "credentials_endpoint": f"{iss}/credentials",
        "frontchannel_logout_supported": True, "frontchannel_logout_session_supported": True,
    }, headers={"Cache-Control": "public, max-age=300"})


@router.get("/.well-known/jwks.json")
async def jwks_endpoint():
    require_enabled()
    return JSONResponse(await sso_keys.jwks(), headers={"Cache-Control": "public, max-age=300"})


# ---------------------------------------------------------------- authorize
@router.get("/authorize")
async def authorize_redirect(request: Request):
    """Punto estándar OIDC: redirige a la pantalla de login/consentimiento de BRUNO (frontend) con la misma query."""
    require_enabled()
    return RedirectResponse(f"{public_base(request)}/sso/authorize?{request.url.query}", status_code=302)


@router.get("/authorize/prepare")
async def authorize_prepare(request: Request, client_id: str, redirect_uri: str, state: str, code_challenge: str, code_challenge_method: str = "S256",
                            scope: str = "openid profile", nonce: Optional[str] = None, prompt: Optional[str] = None, response_type: str = "code", response_mode: str = "query",
                            user: Optional[User] = Depends(get_current_user_optional), credentials: Optional[HTTPAuthorizationCredentials] = Depends(HTTPBearer(auto_error=False))):
    require_enabled()
    rate_limit(request, "authorize", 60)
    client = await _client(client_id)
    _check_redirect(client, redirect_uri)
    if response_type != "code" or code_challenge_method != "S256" or not re.fullmatch(r"[A-Za-z0-9_-]{43,128}", code_challenge or ""):
        raise HTTPException(status_code=400, detail={"error": "invalid_request", "error_description": "Se requiere response_type=code y PKCE S256"})
    if not state or len(state) > 512:
        raise HTTPException(status_code=400, detail={"error": "invalid_request", "error_description": "state requerido"})
    if response_mode not in ("query", "web_message"):
        raise HTTPException(status_code=400, detail={"error": "invalid_request", "error_description": "response_mode debe ser query o web_message"})
    scopes = _scopes(client, scope)
    if not user:
        if prompt == "none":
            return {"redirect": f"{redirect_uri}?{urlencode({'error': 'login_required', 'state': state})}"}
        return {"needs_login": True, "client": {"client_id": client_id, "name": client["name"], "logo_url": client.get("logo_url")}}
    rid, csrf = str(uuid.uuid4()), secrets.token_urlsafe(24)
    bruno_payload = _sec.decode_token(_sec.token_from_request(request, credentials) or "") or {}
    await db.sso_authz_requests.insert_one({"id": rid, "csrf_hash": _sha(csrf), "user_id": user.id, "client_id": client_id, "redirect_uri": redirect_uri, "state": state,
                                            "code_challenge": code_challenge, "scope": " ".join(scopes), "nonce": nonce, "bruno_fam": bruno_payload.get("fam"), "response_mode": response_mode,
                                            "expires_at": _now() + timedelta(minutes=10), "created_at": _iso()})
    consent = await db.sso_consents.find_one({"user_id": user.id, "client_id": client_id, "revoked_at": None}, {"_id": 0})
    covered = bool(consent and set(scopes) <= set(consent.get("scopes") or []))
    # `wallet` (billetera Octo) siempre se concede de forma explícita, también en apps de primera parte: la primera vez se muestra la pantalla de permisos.
    sensitive_pending = "wallet" in scopes and not covered
    auto = (bool(client.get("first_party")) and not sensitive_pending) or bool(consent and client.get("allow_silent", True) and covered and prompt != "consent")
    if prompt == "none" and not auto:
        return {"redirect": f"{redirect_uri}?{urlencode({'error': 'consent_required', 'state': state})}"}
    info = await _userinfo(user.id, ["profile"])
    return {"rid": rid, "csrf": csrf, "auto_approve": auto, "response_mode": response_mode, "redirect_origin": f"{urlparse(redirect_uri).scheme}://{urlparse(redirect_uri).netloc}",
            "client": {"client_id": client_id, "name": client["name"], "logo_url": client.get("logo_url"), "first_party": bool(client.get("first_party"))},
            "scopes": [{"id": s, "label": SCOPES[s]} for s in scopes], "user": {"id": user.id, "name": info.get("name"), "handle": info.get("handle"), "picture": info.get("picture")}}


class ApproveBody(BaseModel):
    rid: str
    csrf: str
    approved: bool = True


@router.post("/authorize/approve")
async def authorize_approve(body: ApproveBody, request: Request, user: User = Depends(get_current_user)):
    require_enabled()
    rate_limit(request, "approve", 30)
    req = await db.sso_authz_requests.find_one_and_delete({"id": body.rid, "user_id": user.id, "expires_at": {"$gt": _now()}})
    if not req or not secrets.compare_digest(req["csrf_hash"], _sha(body.csrf)):
        raise HTTPException(status_code=400, detail={"error": "invalid_request", "error_description": "Solicitud caducada o inválida. Vuelve a intentarlo desde la app."})
    client = await _client(req["client_id"])
    _check_redirect(client, req["redirect_uri"])
    if not body.approved:
        await _audit("consent_denied", user.id, client["client_id"], request)
        return {"redirect": f"{req['redirect_uri']}?{urlencode({'error': 'access_denied', 'state': req['state']})}", "response_mode": req.get("response_mode", "query"),
                "response": {"error": "access_denied", "state": req["state"]}, "redirect_origin": f"{urlparse(req['redirect_uri']).scheme}://{urlparse(req['redirect_uri']).netloc}"}
    scopes = req["scope"].split()
    sid = str(uuid.uuid4())
    code = secrets.token_urlsafe(48)
    await db.sso_codes.insert_one({"code_hash": _sha(code), "client_id": client["client_id"], "user_id": user.id, "redirect_uri": req["redirect_uri"], "scope": req["scope"],
                                   "code_challenge": req["code_challenge"], "nonce": req.get("nonce"), "sid": sid, "auth_time": int(time.time()),
                                   "expires_at": _now() + timedelta(seconds=CODE_TTL), "created_at": _iso()})
    await db.sso_sessions.insert_one({"sid": sid, "user_id": user.id, "client_id": client["client_id"], "bruno_fam": req.get("bruno_fam"), "active": True, "created_at": _iso(), "last_seen": _iso()})
    prev = await db.sso_consents.find_one({"user_id": user.id, "client_id": client["client_id"], "revoked_at": None}, {"_id": 0, "scopes": 1})
    merged = sorted(set(scopes) | set((prev or {}).get("scopes") or []))
    await db.sso_consents.update_one({"user_id": user.id, "client_id": client["client_id"], "revoked_at": None},
                                     {"$set": {"scopes": merged, "last_used_at": _iso()}, "$setOnInsert": {"id": str(uuid.uuid4()), "created_at": _iso(), "revoked_at": None}}, upsert=True)
    await _audit("consent_granted" if not prev else "sso_login", user.id, client["client_id"], request, {"scopes": scopes})
    return {"redirect": f"{req['redirect_uri']}?{urlencode({'code': code, 'state': req['state']})}", "response_mode": req.get("response_mode", "query"),
            "response": {"code": code, "state": req["state"]}, "redirect_origin": f"{urlparse(req['redirect_uri']).scheme}://{urlparse(req['redirect_uri']).netloc}"}


# ---------------------------------------------------------------- token
def _access_claims(iss: str, user_id: str, client_id: str, scope: str, sid: str, username: Optional[str] = None) -> dict:
    now = int(time.time())
    return {"iss": iss, "sub": user_id, "aud": client_id, "azp": client_id, "scope": scope, "sid": sid, "jti": str(uuid.uuid4()), "iat": now, "exp": now + ACCESS_TTL,
            **({"username": username} if username else {})}


async def _issue_tokens(request: Request, user_id: str, client_id: str, scope: str, sid: str, nonce: Optional[str], auth_time: int) -> dict:
    iss = issuer(request)
    uname = (await db.users.find_one({"id": user_id}, {"_id": 0, "username": 1}) or {}).get("username")
    at = sso_keys.sign(_access_claims(iss, user_id, client_id, scope, sid, uname), typ="at+jwt")
    rt = secrets.token_urlsafe(64)
    await db.sso_refresh.insert_one({"token_hash": _sha(rt), "family_id": sid, "client_id": client_id, "user_id": user_id, "scope": scope, "nonce": nonce, "auth_time": auth_time,
                                     "expires_at": _now() + timedelta(seconds=REFRESH_TTL), "revoked_at": None, "created_at": _iso()})
    out = {"access_token": at, "token_type": "Bearer", "expires_in": ACCESS_TTL, "refresh_token": rt, "scope": scope}
    scopes = scope.split()
    if "openid" in scopes:
        info = await _userinfo(user_id, scopes)
        now = int(time.time())
        out["id_token"] = sso_keys.sign({"iss": iss, "sub": user_id, "aud": client_id, "iat": now, "exp": now + ACCESS_TTL, "auth_time": auth_time, "sid": sid,
                                         **({"nonce": nonce} if nonce else {}), **{k: v for k, v in info.items() if k in ("username", "handle", "preferred_username", "name", "picture", "email", "email_verified", "phone_number", "phone_number_verified", "locale")}})
    return out


async def _client_auth(client: dict, client_secret: Optional[str]):
    env_secret = os.environ.get(f"SSO_{client['client_id'].upper().replace('-', '_')}_CLIENT_SECRET")
    if client.get("confidential"):
        if not client_secret or not env_secret or not secrets.compare_digest(client_secret, env_secret):
            raise HTTPException(status_code=401, detail={"error": "invalid_client"})


@router.post("/token")
async def token_endpoint(request: Request, grant_type: str = Form(...), client_id: str = Form(...), code: Optional[str] = Form(None), redirect_uri: Optional[str] = Form(None),
                         code_verifier: Optional[str] = Form(None), refresh_token: Optional[str] = Form(None), client_secret: Optional[str] = Form(None)):
    require_enabled()
    rate_limit(request, "token", 60)
    client = await _client(client_id)
    await _client_auth(client, client_secret)
    headers = {"Cache-Control": "no-store", "Pragma": "no-cache"}
    if grant_type == "authorization_code":
        if not code or not code_verifier or not redirect_uri:
            raise HTTPException(status_code=400, detail={"error": "invalid_request"})
        row = await db.sso_codes.find_one_and_delete({"code_hash": _sha(code), "client_id": client_id, "redirect_uri": redirect_uri, "expires_at": {"$gt": _now()}})
        if not row or not (43 <= len(code_verifier) <= 128) or not secrets.compare_digest(_b64u(hashlib.sha256(code_verifier.encode("ascii")).digest()), row["code_challenge"]):
            raise HTTPException(status_code=400, detail={"error": "invalid_grant", "error_description": "Código inválido, usado o caducado"})
        await _audit("token_issued", row["user_id"], client_id, request)
        return JSONResponse(await _issue_tokens(request, row["user_id"], client_id, row["scope"], row["sid"], row.get("nonce"), row["auth_time"]), headers=headers)
    if grant_type == "refresh_token":
        old = await db.sso_refresh.find_one({"token_hash": _sha(refresh_token or ""), "client_id": client_id}, {"_id": 0})
        if not old:
            raise HTTPException(status_code=400, detail={"error": "invalid_grant"})
        exp = old["expires_at"] if old["expires_at"].tzinfo else old["expires_at"].replace(tzinfo=timezone.utc)
        if old.get("revoked_at") or exp < _now():
            await db.sso_refresh.update_many({"family_id": old["family_id"]}, {"$set": {"revoked_at": _iso(), "reason": "replay"}})
            await db.sso_sessions.update_one({"sid": old["family_id"]}, {"$set": {"active": False, "ended_at": _iso(), "reason": "replay"}})
            raise HTTPException(status_code=400, detail={"error": "invalid_grant", "error_description": "Refresh token reutilizado: sesión revocada"})
        sess = await db.sso_sessions.find_one({"sid": old["family_id"]}, {"_id": 0, "active": 1})
        if not sess or not sess.get("active"):
            raise HTTPException(status_code=400, detail={"error": "invalid_grant", "error_description": "Sesión cerrada"})
        await db.sso_refresh.update_one({"token_hash": old["token_hash"]}, {"$set": {"revoked_at": _iso(), "reason": "rotated"}})
        await db.sso_sessions.update_one({"sid": old["family_id"]}, {"$set": {"last_seen": _iso()}})
        return JSONResponse(await _issue_tokens(request, old["user_id"], client_id, old["scope"], old["family_id"], old.get("nonce"), old.get("auth_time") or int(time.time())), headers=headers)
    raise HTTPException(status_code=400, detail={"error": "unsupported_grant_type"})


@router.post("/revoke")
async def revoke_endpoint(request: Request, token: str = Form(...), client_id: str = Form(...)):
    require_enabled()
    rate_limit(request, "revoke", 60)
    row = await db.sso_refresh.find_one({"token_hash": _sha(token), "client_id": client_id}, {"_id": 0, "family_id": 1})
    if row:
        await db.sso_refresh.update_many({"family_id": row["family_id"]}, {"$set": {"revoked_at": _iso(), "reason": "revoked"}})
        await db.sso_sessions.update_one({"sid": row["family_id"]}, {"$set": {"active": False, "ended_at": _iso(), "reason": "revoked"}})
    return {"ok": True}


# ---------------------------------------------------------------- bearer (token de app) -> usuario
async def sso_claims(request: Request, credentials: Optional[HTTPAuthorizationCredentials] = Depends(HTTPBearer(auto_error=False))) -> dict:
    require_enabled()
    tok = credentials.credentials if credentials else None
    if not tok:
        raise HTTPException(status_code=401, detail={"error": "invalid_token"}, headers={"WWW-Authenticate": "Bearer"})
    return await verify_sso_token(request, tok)


async def verify_sso_token(request: Request, tok: str) -> dict:
    """Validación única de un token SSO de app (la misma de /api/sso/chat/*): firma RS256 + emisor, sesión SSO activa y consentimiento vigente."""
    claims = await sso_keys.verify(tok, issuer(request))
    if not claims or claims.get("sub") is None or not claims.get("azp"):
        raise HTTPException(status_code=401, detail={"error": "invalid_token"}, headers={"WWW-Authenticate": "Bearer error=\"invalid_token\""})
    sess = await db.sso_sessions.find_one({"sid": claims.get("sid")}, {"_id": 0, "active": 1})
    if not sess or not sess.get("active"):
        raise HTTPException(status_code=401, detail={"error": "invalid_token", "error_description": "Sesión cerrada en BRUNO"})
    consent = await db.sso_consents.find_one({"user_id": claims["sub"], "client_id": claims["azp"], "revoked_at": None}, {"_id": 0, "id": 1})
    if not consent:
        raise HTTPException(status_code=401, detail={"error": "invalid_token", "error_description": "Acceso revocado por el usuario"})
    return claims


def need_scope(*required):
    async def dep(claims: dict = Depends(sso_claims)) -> dict:
        have = set((claims.get("scope") or "").split())
        if not set(required) <= have:
            raise HTTPException(status_code=403, detail={"error": "insufficient_scope", "scope": " ".join(required)})
        return claims
    return dep


async def sso_user(claims: dict = Depends(sso_claims)) -> User:
    u = await db.users.find_one({"id": claims["sub"]}, {"_id": 0})
    if not u:
        raise HTTPException(status_code=401, detail={"error": "invalid_token"})
    return User(**u)


_WALLET_CUTOFF: dict = {}


async def wallet_scope_cutoff() -> int:
    """Epoch desde el que se exige el scope `wallet` (se fija una vez, al activar la regla; editable en sso_settings)."""
    if "v" not in _WALLET_CUTOFF:
        doc = await db.sso_settings.find_one({"key": "wallet_scope_enforced_from"}, {"_id": 0, "value": 1})
        if not doc:
            doc = {"value": int(time.time())}
            await db.sso_settings.update_one({"key": "wallet_scope_enforced_from"}, {"$setOnInsert": {"key": "wallet_scope_enforced_from", "value": doc["value"], "created_at": _iso()}}, upsert=True)
        _WALLET_CUTOFF["v"] = int(doc["value"])
    return _WALLET_CUTOFF["v"]


async def user_native_or_sso(request: Request, credentials: Optional[HTTPAuthorizationCredentials] = Depends(HTTPBearer(auto_error=False))) -> User:
    """Sesión nativa de BRUNO (JWT/cookie, igual que get_current_user) **o** token SSO de una app de la familia (p. ej. «Entrar con BRUNO» en HIVE),
    validado exactamente como /api/sso/chat/conversations. El token solo representa a su dueño (`sub`): nunca da acceso a la billetera de otro @.
    Apps de terceros necesitan además el scope `wallet`; las de primera parte (HIVE, DEAL) ya lo tienen implícito."""
    from utils.security import token_from_request, resolve_user_from_token, _username_exempt  # noqa: PLC0415
    tok = token_from_request(request, credentials)
    if not tok:
        raise HTTPException(status_code=401, detail="Could not validate credentials", headers={"WWW-Authenticate": "Bearer"})
    user = await resolve_user_from_token(tok)
    if user is None:
        try:
            claims = await verify_sso_token(request, tok)
        except HTTPException as e:
            if e.status_code == 401:
                raise HTTPException(status_code=401, detail="Could not validate credentials", headers={"WWW-Authenticate": "Bearer error=\"invalid_token\""})
            raise
        client = await db.sso_clients.find_one({"client_id": claims["azp"]}, {"_id": 0, "active": 1, "first_party": 1})
        if not client or not client.get("active"):
            raise HTTPException(status_code=401, detail="Could not validate credentials")
        if "wallet" not in set((claims.get("scope") or "").split()):
            # Estricto desde el corte: los tokens emitidos después deben traer el scope `wallet`.
            # Transición: las sesiones de apps de primera parte iniciadas ANTES del corte siguen funcionando con aviso, hasta que caduquen o vuelvan a entrar.
            cutoff = await wallet_scope_cutoff()
            if not client.get("first_party") or int(claims.get("iat") or 0) >= cutoff:
                raise HTTPException(status_code=403, detail={"error": "insufficient_scope", "scope": "wallet", "message": "Esta app necesita el permiso «wallet» (Ver tu billetera Octo y enviar Octo en tu nombre). Vuelve a entrar con BRUNO para concederlo."},
                                    headers={"WWW-Authenticate": 'Bearer error="insufficient_scope", scope="wallet"'})
            request.state.wallet_scope_warning = True
        u = await db.users.find_one({"id": claims["sub"]}, {"_id": 0})
        if not u or u.get("is_active") is False:
            raise HTTPException(status_code=401, detail="Could not validate credentials")
        user = User(**u)
        request.state.sso_client_id = claims["azp"]
        await db.sso_sessions.update_one({"sid": claims.get("sid")}, {"$set": {"last_used_at": _iso()}})
    if not user.username and not _username_exempt(request.url.path):
        raise HTTPException(status_code=403, detail={"code": "username_required", "message": "Elige tu @usuario para continuar"})
    return user


@router.get("/userinfo")
async def userinfo(claims: dict = Depends(sso_claims)):
    return await _userinfo(claims["sub"], (claims.get("scope") or "").split())


# ---------------------------------------------------------------- validación directa de credenciales (apps propias: DEAL, MEOW)
@router.post("/credentials")
async def credentials_grant(request: Request, client_id: str = Form(...), client_secret: str = Form(...), identifier: str = Form(...), password: str = Form(...),
                            scope: str = Form("openid profile email phone")):
    """@usuario/teléfono + contraseña validados por BRUNO para clientes REGISTRADOS y CONFIDENCIALES (client_secret). Devuelve los mismos
    tokens que el flujo OIDC. Errores genéricos: nunca revela si el @ existe. Rate limit estricto + bloqueo progresivo por identificador/IP."""
    require_enabled()
    rate_limit(request, "credentials", 20)
    from server import resolve_login_user  # noqa: PLC0415
    from utils.login_audit import record_login  # noqa: PLC0415
    client = await _client(client_id)
    if not client.get("confidential") or not client.get("credentials_grant", True):
        raise HTTPException(status_code=401, detail={"error": "invalid_client", "error_description": "Solo clientes confidenciales registrados"})
    await _client_auth(client, client_secret)
    ip = _sec.client_ip(request)
    await _sec.check_login_allowed(identifier, ip, scope=f"cred:{client_id}")
    user_doc, kind = await resolve_login_user(identifier)
    if kind in ("email", "email_disabled") and user_doc:
        user_doc = None  # el correo no es identificador de login en las apps OVC
    if not user_doc or not _sec.verify_password(password, user_doc.get("hashed_password") or ""):
        await _sec.record_login_failure(identifier, ip, scope=f"cred:{client_id}")
        await record_login(request, user_id=(user_doc or {}).get("id"), identifier=identifier, method="credentials_grant", success=False, reason="bad_credentials", client_id=client_id)
        raise HTTPException(status_code=400, detail={"error": "invalid_grant", "error_description": "Usuario o contraseña incorrectos"})
    if user_doc.get("is_active") is False:
        raise HTTPException(status_code=400, detail={"error": "invalid_grant", "error_description": "Cuenta no disponible"})
    if not user_doc.get("username"):
        await record_login(request, user_id=user_doc["id"], identifier=identifier, method="credentials_grant", success=False, reason="username_required", client_id=client_id)
        raise HTTPException(status_code=403, detail={"error": "username_required", "error_description": "La cuenta debe elegir su @usuario en BRUNO antes de usarse en otras apps"})
    await _sec.clear_login_failures(identifier, ip, scope=f"cred:{client_id}")
    scopes = _scopes(client, scope)
    sid = str(uuid.uuid4())
    await db.sso_sessions.insert_one({"sid": sid, "user_id": user_doc["id"], "client_id": client_id, "bruno_fam": None, "active": True, "via": "credentials", "created_at": _iso(), "last_seen": _iso()})
    prev = await db.sso_consents.find_one({"user_id": user_doc["id"], "client_id": client_id, "revoked_at": None}, {"_id": 0, "scopes": 1})
    merged = sorted(set(scopes) | set((prev or {}).get("scopes") or []))
    await db.sso_consents.update_one({"user_id": user_doc["id"], "client_id": client_id, "revoked_at": None},
                                     {"$set": {"scopes": merged, "last_used_at": _iso()}, "$setOnInsert": {"id": str(uuid.uuid4()), "created_at": _iso(), "revoked_at": None}}, upsert=True)
    await _audit("credentials_grant", user_doc["id"], client_id, request, {"scopes": scopes, "kind": kind})
    await record_login(request, user_id=user_doc["id"], identifier=identifier, method="credentials_grant", success=True, client_id=client_id)
    tokens = await _issue_tokens(request, user_doc["id"], client_id, " ".join(scopes), sid, None, int(time.time()))
    tokens["user"] = await _userinfo(user_doc["id"], scopes)
    return JSONResponse(tokens, headers={"Cache-Control": "no-store", "Pragma": "no-cache"})


@router.get("/session")
async def session_check(claims: dict = Depends(sso_claims)):
    """HIVE lo consulta cada 60 s / al volver a la pestaña. active=false → la app cierra sesión."""
    await db.sso_sessions.update_one({"sid": claims["sid"]}, {"$set": {"last_seen": _iso()}})
    info = await _userinfo(claims["sub"], ["profile"])
    return JSONResponse({"active": True, "user_id": claims["sub"], "sid": claims["sid"], "handle": info.get("handle"), "exp": claims["exp"]}, headers={"Cache-Control": "no-store"})


# ---------------------------------------------------------------- handle (@usuario global)
def _norm_handle(h: str) -> str:
    from utils.handles import normalize_username  # noqa: PLC0415
    return normalize_username(h)


async def _handle_taken(h: str, exclude_user: Optional[str] = None) -> bool:
    q = {"$or": [{"username": {"$regex": f"^{re.escape(h)}$", "$options": "i"}}], }
    if exclude_user:
        q["id"] = {"$ne": exclude_user}
    if await db.users.find_one(q, {"_id": 0, "id": 1}):
        return True
    q2 = {"username": {"$regex": f"^{re.escape(h)}$", "$options": "i"}}
    if exclude_user:
        q2["user_id"] = {"$ne": exclude_user}
    return bool(await db.user_profiles.find_one(q2, {"_id": 0, "user_id": 1})) or bool(await db.sso_handle_reservations.find_one({"handle": h, "expires_at": {"$gt": _now()}, **({"user_id": {"$ne": exclude_user}} if exclude_user else {})}))


@router.get("/handle/check")
async def handle_check(request: Request, handle: str, claims: Optional[dict] = None):
    require_enabled()
    rate_limit(request, "handle", 60)
    from utils.handles import check_username  # noqa: PLC0415
    res = await check_username(handle)
    return {"handle": res["username"], **{k: v for k, v in res.items() if k != "username"}}


class HandleBody(BaseModel):
    handle: str


async def _claim_handle(user_id: str, handle: str, request: Request) -> dict:
    """Mismas reglas y efecto que /auth/username/claim: @ único OVC, una sola vez; desactiva el login por correo de esa cuenta."""
    from utils.handles import USERNAME_RULE, claim_username  # noqa: PLC0415
    res = await claim_username(user_id, handle)
    if not res["ok"]:
        if res["error"] == "already_set":
            raise HTTPException(status_code=409, detail={"error": "handle_already_set", "handle": res["username"]})
        if res["error"] == "taken":
            raise HTTPException(status_code=409, detail={"error": "handle_taken"})
        raise HTTPException(status_code=400, detail={"error": "invalid_handle" if res["error"] == "invalid" else "handle_reserved", "rule": USERNAME_RULE})
    await _audit("handle_claimed", user_id, None, request, {"handle": res["username"]})
    return {"handle": res["username"], "ok": True}


@router.post("/handle/claim")
async def handle_claim(body: HandleBody, request: Request, claims: dict = Depends(need_scope("profile"))):
    rate_limit(request, "handle", 30)
    return await _claim_handle(claims["sub"], body.handle, request)


@router.post("/handle/claim-me")
async def handle_claim_me(body: HandleBody, request: Request, user: User = Depends(get_current_user)):
    rate_limit(request, "handle", 30)
    return await _claim_handle(user.id, body.handle, request)


# ---------------------------------------------------------------- logout único
async def backchannel_logout(user_id: str, sids: list, iss: Optional[str] = None) -> list:
    """OIDC Back-Channel Logout: POST logout_token (JWT RS256) a cada cliente; además cabecera HMAC X-Bruno-Signature si hay secreto."""
    import httpx  # noqa: PLC0415
    iss = iss or f"{(os.environ.get('SSO_PUBLIC_BASE') or 'https://brunocard.com').rstrip('/')}/api/sso"
    results = []
    sessions = [x async for x in db.sso_sessions.find({"sid": {"$in": sids}}, {"_id": 0, "sid": 1, "client_id": 1})]
    for sess in sessions:
        client = await db.sso_clients.find_one({"client_id": sess["client_id"], "active": True, "backchannel_logout_uri": {"$nin": [None, ""]}}, {"_id": 0})
        if not client:
            continue
        now = int(time.time())
        logout_token = sso_keys.sign({"iss": iss, "sub": user_id, "aud": client["client_id"], "iat": now, "exp": now + 120, "jti": str(uuid.uuid4()), "sid": sess["sid"],
                                      "events": {"http://schemas.openid.net/event/backchannel-logout": {}}}, typ="logout+jwt")
        body = urlencode({"logout_token": logout_token}).encode()
        headers = {"Content-Type": "application/x-www-form-urlencoded", "X-Bruno-Event": "session.logout"}
        secret = webhook_secret(client["client_id"])
        if secret:
            headers["X-Bruno-Signature"] = hmac_signature(secret, now, body)
        status, err = None, None
        try:
            async with httpx.AsyncClient(timeout=8) as cl:
                r = await cl.post(client["backchannel_logout_uri"], content=body, headers=headers)
            status = r.status_code
        except Exception as e:
            err = str(e)[:200]
        await db.sso_webhook_deliveries.insert_one({"id": str(uuid.uuid4()), "client_id": client["client_id"], "event": "backchannel_logout", "sid": sess["sid"], "url": client["backchannel_logout_uri"],
                                                   "status": "delivered" if status and 200 <= status < 300 else "failed", "last_status": status, "last_error": err, "attempts": 1, "created_at": _iso()})
        results.append({"client_id": client["client_id"], "sid": sess["sid"], "status": status, "error": err})
    return results


async def end_sso_sessions(user_id: str, bruno_fam: Optional[str] = None, reason: str = "logout") -> list:
    q = {"user_id": user_id, "active": True}
    if bruno_fam:
        q["bruno_fam"] = bruno_fam
    sids = [s["sid"] async for s in db.sso_sessions.find(q, {"_id": 0, "sid": 1})]
    if not sids and bruno_fam:
        q.pop("bruno_fam")
        sids = [s["sid"] async for s in db.sso_sessions.find(q, {"_id": 0, "sid": 1})]
    if sids:
        await db.sso_sessions.update_many({"sid": {"$in": sids}}, {"$set": {"active": False, "ended_at": _iso(), "reason": reason}})
        await db.sso_refresh.update_many({"family_id": {"$in": sids}, "revoked_at": None}, {"$set": {"revoked_at": _iso(), "reason": reason}})
        await backchannel_logout(user_id, sids)
        await webhook_emit("session.logout", [user_id], {"user_id": user_id, "sids": sids, "reason": reason})
    return sids


@router.get("/logout")
async def logout_endpoint(request: Request, response: Response, client_id: Optional[str] = None, post_logout_redirect_uri: Optional[str] = None, state: Optional[str] = None,
                          id_token_hint: Optional[str] = None, user: Optional[User] = Depends(get_current_user_optional), credentials: Optional[HTTPAuthorizationCredentials] = Depends(HTTPBearer(auto_error=False))):
    require_enabled()
    rate_limit(request, "logout", 30)
    base = public_base(request)
    target = f"{base}/login"
    hint = await sso_keys.verify(id_token_hint, issuer(request)) if id_token_hint else None
    cid = client_id or (hint or {}).get("aud")
    client = await db.sso_clients.find_one({"client_id": cid}, {"_id": 0}) if cid else None
    if post_logout_redirect_uri:
        if not client or post_logout_redirect_uri not in (client.get("post_logout_redirect_uris") or client.get("redirect_uris") or []):
            raise HTTPException(status_code=400, detail={"error": "invalid_request", "error_description": "post_logout_redirect_uri no registrada"})
        target = post_logout_redirect_uri + (("&" if "?" in post_logout_redirect_uri else "?") + urlencode({"state": state}) if state else "")
    uid = user.id if user else (hint or {}).get("sub")
    frames = []
    if uid:
        raw = _sec.token_from_request(request, credentials)
        payload = _sec.decode_token(raw) if raw else None
        sids = await end_sso_sessions(uid, (payload or {}).get("fam"), "sso_logout")
        if raw:
            from server import revoke_token, revoke_refresh_family  # noqa: PLC0415
            await revoke_token(raw, uid)
            await revoke_refresh_family((payload or {}).get("fam"))
        async for c in db.sso_clients.find({"active": True, "frontchannel_logout_uri": {"$nin": [None, ""]}}, {"_id": 0}):
            for sid in sids:
                frames.append(f'<iframe src="{c["frontchannel_logout_uri"]}?{urlencode({"iss": issuer(request), "sid": sid})}" style="display:none"></iframe>')
        await _audit("sso_logout", uid, cid, request)
    _sec.clear_session_cookie(response)
    _sec.clear_refresh_cookie(response)
    html = f"""<!doctype html><html><head><meta charset="utf-8"><title>BRUNO · Cerrando sesión</title>
<meta http-equiv="refresh" content="1;url={target}"><style>body{{font-family:system-ui;background:#FBF6EE;color:#2b2b2b;display:grid;place-items:center;height:100vh;margin:0}}</style></head>
<body><div>Cerrando sesión… / Signing out…</div>{''.join(frames)}<script>setTimeout(function(){{location.replace({target!r})}},{800 if frames else 200});</script></body></html>"""
    r = HTMLResponse(html, headers={"Cache-Control": "no-store"})
    _sec.clear_session_cookie(r)
    _sec.clear_refresh_cookie(r)
    return r


# ---------------------------------------------------------------- apps conectadas (usuario BRUNO)
@router.get("/connected-apps")
async def connected_apps(user: User = Depends(get_current_user)):
    out = []
    async for c in db.sso_consents.find({"user_id": user.id, "revoked_at": None}, {"_id": 0}):
        cl = await db.sso_clients.find_one({"client_id": c["client_id"]}, {"_id": 0, "name": 1, "logo_url": 1, "homepage": 1})
        active = await db.sso_sessions.count_documents({"user_id": user.id, "client_id": c["client_id"], "active": True})
        out.append({"client_id": c["client_id"], "name": (cl or {}).get("name") or c["client_id"], "logo_url": (cl or {}).get("logo_url"), "homepage": (cl or {}).get("homepage"),
                    "scopes": [{"id": s, "label": SCOPES.get(s, s)} for s in c.get("scopes") or []], "granted_at": c.get("created_at"), "last_used_at": c.get("last_used_at"), "active_sessions": active})
    return {"apps": out, "sso_enabled": sso_enabled()}


@router.delete("/connected-apps/{client_id}")
async def revoke_app(client_id: str, request: Request, user: User = Depends(get_current_user)):
    res = await db.sso_consents.update_many({"user_id": user.id, "client_id": client_id, "revoked_at": None}, {"$set": {"revoked_at": _iso()}})
    sids = [s["sid"] async for s in db.sso_sessions.find({"user_id": user.id, "client_id": client_id, "active": True}, {"_id": 0, "sid": 1})]
    await db.sso_sessions.update_many({"user_id": user.id, "client_id": client_id}, {"$set": {"active": False, "ended_at": _iso(), "reason": "revoked_by_user"}})
    await db.sso_refresh.update_many({"user_id": user.id, "client_id": client_id, "revoked_at": None}, {"$set": {"revoked_at": _iso(), "reason": "revoked_by_user"}})
    await _audit("consent_revoked", user.id, client_id, request)
    await webhook_emit("consent.revoked", [user.id], {"user_id": user.id, "client_id": client_id, "sids": sids})
    return {"ok": True, "revoked": res.modified_count}


@router.post("/connected-apps/logout-all")
async def logout_all_apps(request: Request, user: User = Depends(get_current_user)):
    sids = await end_sso_sessions(user.id, None, "logout_all_apps")
    await _audit("sso_logout_all", user.id, None, request)
    return {"ok": True, "sessions_closed": len(sids)}


# ---------------------------------------------------------------- admin: clientes y claves
CLIENT_TEMPLATES = [
    {"client_id": "hive", "name": "HIVE", "scopes": ["openid", "profile", "email", "handle", "chat:read", "chat:write", "ai:read", "offline_access", "wallet"], "active": True, "first_party": True,
     "default_redirect_uris": ["https://hivemsn.com/auth/callback"]},
    {"client_id": "deal", "name": "DEAL", "scopes": ["openid", "profile", "email", "phone", "handle", "offline_access"], "active": True, "confidential": True, "first_party": True,
     "credentials_grant": True, "default_redirect_uris": ["https://dealcrm.pro/api/auth/bruno/callback"],  # confirmada por el equipo de DEAL (sin www, sin barra final)
     "default_post_logout_uris": ["https://dealcrm.pro/login"]},
    {"client_id": "meow", "name": "MEOW", "scopes": ["openid", "profile", "email", "phone", "handle", "offline_access"], "active": False, "confidential": True, "first_party": True},
    {"client_id": "octopus", "name": "Octopus", "scopes": ["openid", "profile", "email", "handle"], "active": False},
    {"client_id": "workops", "name": "WorkOps", "scopes": ["openid", "profile", "email", "handle"], "active": False},
    {"client_id": "brunolito", "name": "BrunoLito", "scopes": ["openid", "profile", "email", "handle"], "active": False},
]


async def seed_clients() -> None:
    """Crea/actualiza las apps cliente. Las listas de URIs vienen de env (lista blanca EXACTA: reemplaza, no suma) más las
    redirect_uris de producción fijas de la plantilla (default_redirect_uris), que siempre se conservan."""
    def _csv(name):
        out = []
        for u in (os.environ.get(name) or "").split(","):
            u = u.strip().rstrip("/")
            if not u:
                continue
            p = urlparse(u)
            if (p.scheme == "https" or (p.scheme == "http" and p.hostname in ("localhost", "127.0.0.1"))) and p.netloc and "*" not in u and not p.fragment:
                out.append(u)
            else:
                logger.error(f"SSO: valor inválido ignorado en {name}: '{u[:12]}…' (debe ser una URL https exacta)")
        return out

    def _union(*lists):
        out = []
        for lst in lists:
            out += [u for u in (lst or []) if u not in out]
        return out
    for tpl in CLIENT_TEMPLATES:
        defaults = tpl.get("default_redirect_uris") or []
        t = {k: v for k, v in tpl.items() if k not in ("default_redirect_uris", "default_post_logout_uris")}
        cid = t["client_id"].upper()
        env_redirect = _csv(f"SSO_{cid}_REDIRECT_URIS")
        redirect = _union(env_redirect, defaults)
        post_logout = _csv(f"SSO_{cid}_POST_LOGOUT_URIS")
        webhook = os.environ.get(f"SSO_{cid}_WEBHOOK_URL")
        backchannel = os.environ.get(f"SSO_{cid}_BACKCHANNEL_LOGOUT_URL")
        existing = await db.sso_clients.find_one({"client_id": t["client_id"]}, {"_id": 0})
        if not existing:
            await db.sso_clients.insert_one({**t, "allow_silent": True, "confidential": bool(t.get("confidential")), "first_party": bool(t.get("first_party")), "redirect_uris": redirect,
                                             "post_logout_redirect_uris": post_logout or tpl.get("default_post_logout_uris") or redirect, "webhook_url": webhook or None, "backchannel_logout_uri": backchannel or None, "created_at": _iso()})
            continue
        upd = {"first_party": bool(t.get("first_party")) or bool(existing.get("first_party"))}
        if "wallet" in t["scopes"] and "wallet" not in (existing.get("scopes") or []):
            await db.sso_clients.update_one({"client_id": t["client_id"]}, {"$addToSet": {"scopes": "wallet"}})
        if not existing.get("active") and t["client_id"] != "hive":
            upd.update({"scopes": t["scopes"], "confidential": bool(t.get("confidential")), "name": t["name"], "credentials_grant": bool(t.get("credentials_grant", True))})
            if t.get("active") and not existing.get("admin_deactivated"):
                upd["active"] = True  # alta de un cliente de primera parte (p. ej. DEAL): se activa al arrancar
        if not existing.get("post_logout_redirect_uris") and tpl.get("default_post_logout_uris"):
            upd["post_logout_redirect_uris"] = tpl["default_post_logout_uris"]
        if env_redirect:
            upd["redirect_uris"] = redirect
        elif defaults:
            kept = [u for u in (existing.get("redirect_uris") or []) if urlparse(u).scheme in ("https", "http") and urlparse(u).netloc]  # purga entradas corruptas
            upd["redirect_uris"] = _union(kept, defaults)
        if post_logout:
            upd["post_logout_redirect_uris"] = post_logout
        if webhook is not None:
            upd["webhook_url"] = webhook or None
        if backchannel is not None:
            upd["backchannel_logout_uri"] = backchannel or None
        await db.sso_clients.update_one({"client_id": t["client_id"]}, {"$set": upd})


async def ensure_indexes() -> None:
    await db.sso_codes.create_index("expires_at", expireAfterSeconds=0)
    await db.sso_authz_requests.create_index("expires_at", expireAfterSeconds=0)
    await db.sso_refresh.create_index("expires_at", expireAfterSeconds=0)
    await db.sso_codes.create_index("code_hash", unique=True)
    await db.sso_refresh.create_index("token_hash", unique=True)
    await db.sso_clients.create_index("client_id", unique=True)
    await db.sso_sessions.create_index([("user_id", 1), ("active", 1)])
    await db.sso_consents.create_index([("user_id", 1), ("client_id", 1)])


class ClientBody(BaseModel):
    client_id: str
    name: str
    redirect_uris: list = []
    post_logout_redirect_uris: Optional[list] = None
    scopes: list = ["openid", "profile"]
    active: bool = False
    allow_silent: bool = True
    confidential: bool = False
    logo_url: Optional[str] = None
    homepage: Optional[str] = None
    webhook_url: Optional[str] = None
    frontchannel_logout_uri: Optional[str] = None
    backchannel_logout_uri: Optional[str] = None
    first_party: bool = False


class ClientPatch(BaseModel):
    name: Optional[str] = None
    redirect_uris: Optional[list] = None
    post_logout_redirect_uris: Optional[list] = None
    scopes: Optional[list] = None
    active: Optional[bool] = None
    allow_silent: Optional[bool] = None
    confidential: Optional[bool] = None
    logo_url: Optional[str] = None
    homepage: Optional[str] = None
    webhook_url: Optional[str] = None
    frontchannel_logout_uri: Optional[str] = None
    backchannel_logout_uri: Optional[str] = None
    first_party: Optional[bool] = None


def _valid_uris(uris: list):
    for u in uris:
        p = urlparse(u)
        if p.scheme != "https" and not (p.scheme == "http" and p.hostname in ("localhost", "127.0.0.1")) or not p.netloc or "*" in u or p.fragment:
            raise HTTPException(status_code=400, detail=f"redirect_uri inválida: {u} (https exacta, sin comodines ni #fragmento)")


@router.get("/admin/clients")
async def admin_list_clients(user: User = Depends(get_current_user)):
    if not _is_admin(user):
        raise HTTPException(status_code=403, detail="Admin only")
    return {"clients": [c async for c in db.sso_clients.find({}, {"_id": 0})], "active_kid": sso_keys.active_kid(), "sso_enabled": sso_enabled()}


@router.post("/admin/clients")
async def admin_create_client(body: ClientBody, user: User = Depends(get_current_user)):
    if not _is_admin(user):
        raise HTTPException(status_code=403, detail="Admin only")
    if not re.fullmatch(r"[a-z0-9_-]{2,40}", body.client_id):
        raise HTTPException(status_code=400, detail="client_id inválido")
    _valid_uris(body.redirect_uris)
    if await db.sso_clients.find_one({"client_id": body.client_id}):
        raise HTTPException(status_code=409, detail="client_id ya existe")
    doc = body.model_dump()
    doc["post_logout_redirect_uris"] = doc["post_logout_redirect_uris"] or doc["redirect_uris"]
    doc["created_at"] = _iso()
    await db.sso_clients.insert_one(dict(doc))
    return doc


@router.patch("/admin/clients/{client_id}")
async def admin_patch_client(client_id: str, body: ClientPatch, user: User = Depends(get_current_user)):
    if not _is_admin(user):
        raise HTTPException(status_code=403, detail="Admin only")
    upd = {k: v for k, v in body.model_dump().items() if v is not None}
    if "active" in upd:
        upd["admin_deactivated"] = not upd["active"]  # una desactivación manual no la deshace el arranque
    if "redirect_uris" in upd:
        _valid_uris(upd["redirect_uris"])
    if "scopes" in upd and any(s not in SCOPES for s in upd["scopes"]):
        raise HTTPException(status_code=400, detail="scope desconocido")
    res = await db.sso_clients.update_one({"client_id": client_id}, {"$set": {**upd, "updated_at": _iso()}})
    if not res.matched_count:
        raise HTTPException(status_code=404, detail="Cliente no encontrado")
    return await db.sso_clients.find_one({"client_id": client_id}, {"_id": 0})


@router.post("/admin/keys/rotate")
async def admin_rotate_key(request: Request, user: User = Depends(get_current_user)):
    if not _is_admin(user):
        raise HTTPException(status_code=403, detail="Admin only")
    kid = await sso_keys.rotate_key()
    await _audit("key_rotated", user.id, None, request, {"kid": kid})
    return {"active_kid": kid, "note": "La clave anterior sigue publicada en JWKS 7 días para validar tokens vigentes."}


@router.get("/admin/audit")
async def admin_audit(limit: int = 100, user: User = Depends(get_current_user)):
    if not _is_admin(user):
        raise HTTPException(status_code=403, detail="Admin only")
    return {"items": [a async for a in db.sso_audit.find({}, {"_id": 0}).sort("created_at", -1).limit(min(limit, 500))]}


@router.post("/admin/clients/{client_id}/test-backchannel")
async def admin_test_backchannel(client_id: str, request: Request, user: User = Depends(get_current_user)):
    """Envía un logout_token de prueba (sid ficticio) al backchannel_logout_uri del cliente y devuelve el resultado HTTP."""
    if not _is_admin(user):
        raise HTTPException(status_code=403, detail="Admin only")
    client = await _client(client_id, active_only=False)
    if not client.get("backchannel_logout_uri"):
        raise HTTPException(status_code=400, detail="El cliente no tiene backchannel_logout_uri")
    sid = f"test-{uuid.uuid4()}"
    await db.sso_sessions.insert_one({"sid": sid, "user_id": user.id, "client_id": client_id, "active": False, "test": True, "created_at": _iso()})
    try:
        res = await backchannel_logout(user.id, [sid], issuer(request))
    finally:
        await db.sso_sessions.delete_one({"sid": sid})
    return {"results": res}
