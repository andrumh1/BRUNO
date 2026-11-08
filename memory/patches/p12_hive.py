import re, json
B="/app/backend/"
def rd(p): return open(B+p).read()
def wr(p,s): open(B+p,"w").write(s)
def rep(s,a,b,p):
    assert a in s, f"{p}: {a[:80]}"; return s.replace(a,b,1)

# ---------------- sso.py
s = rd("routers/sso.py")
s = rep(s, "from utils.sso_webhooks import emit as webhook_emit, enabled as sso_enabled",
        "from utils.sso_webhooks import emit as webhook_emit, enabled as sso_enabled, chat_sync_enabled, webhook_secret, signature as hmac_signature", "sso")
# prepare: response_mode + first_party
s = rep(s, '''                            scope: str = "openid profile", nonce: Optional[str] = None, prompt: Optional[str] = None, response_type: str = "code",''',
        '''                            scope: str = "openid profile", nonce: Optional[str] = None, prompt: Optional[str] = None, response_type: str = "code", response_mode: str = "query",''', "sso")
s = rep(s, '''    if not state or len(state) > 512:
        raise HTTPException(status_code=400, detail={"error": "invalid_request", "error_description": "state requerido"})
    scopes = _scopes(client, scope)''',
'''    if not state or len(state) > 512:
        raise HTTPException(status_code=400, detail={"error": "invalid_request", "error_description": "state requerido"})
    if response_mode not in ("query", "web_message"):
        raise HTTPException(status_code=400, detail={"error": "invalid_request", "error_description": "response_mode debe ser query o web_message"})
    scopes = _scopes(client, scope)''', "sso")
s = rep(s, '''                                            "code_challenge": code_challenge, "scope": " ".join(scopes), "nonce": nonce, "bruno_fam": bruno_payload.get("fam"),''',
        '''                                            "code_challenge": code_challenge, "scope": " ".join(scopes), "nonce": nonce, "bruno_fam": bruno_payload.get("fam"), "response_mode": response_mode,''', "sso")
s = rep(s, '''    auto = bool(consent and client.get("allow_silent", True) and set(scopes) <= set(consent.get("scopes") or []) and prompt != "consent")''',
        '''    auto = bool(client.get("first_party")) or bool(consent and client.get("allow_silent", True) and set(scopes) <= set(consent.get("scopes") or []) and prompt != "consent")''', "sso")
s = rep(s, '''    return {"rid": rid, "csrf": csrf, "auto_approve": auto, "client": {"client_id": client_id, "name": client["name"], "logo_url": client.get("logo_url")},''',
        '''    return {"rid": rid, "csrf": csrf, "auto_approve": auto, "response_mode": response_mode, "redirect_origin": f"{urlparse(redirect_uri).scheme}://{urlparse(redirect_uri).netloc}",
            "client": {"client_id": client_id, "name": client["name"], "logo_url": client.get("logo_url"), "first_party": bool(client.get("first_party"))},''', "sso")
# approve: include code/state/response_mode for web_message
s = rep(s, '''        await _audit("consent_denied", user.id, client["client_id"], request)
        return {"redirect": f"{req['redirect_uri']}?{urlencode({'error': 'access_denied', 'state': req['state']})}"}''',
'''        await _audit("consent_denied", user.id, client["client_id"], request)
        return {"redirect": f"{req['redirect_uri']}?{urlencode({'error': 'access_denied', 'state': req['state']})}", "response_mode": req.get("response_mode", "query"),
                "response": {"error": "access_denied", "state": req["state"]}, "redirect_origin": f"{urlparse(req['redirect_uri']).scheme}://{urlparse(req['redirect_uri']).netloc}"}''', "sso")
s = rep(s, '''    return {"redirect": f"{req['redirect_uri']}?{urlencode({'code': code, 'state': req['state']})}"}''',
'''    return {"redirect": f"{req['redirect_uri']}?{urlencode({'code': code, 'state': req['state']})}", "response_mode": req.get("response_mode", "query"),
            "response": {"code": code, "state": req["state"]}, "redirect_origin": f"{urlparse(req['redirect_uri']).scheme}://{urlparse(req['redirect_uri']).netloc}"}''', "sso")
# back-channel logout
s = rep(s, '''async def end_sso_sessions(user_id: str, bruno_fam: Optional[str] = None, reason: str = "logout") -> list:''',
'''async def backchannel_logout(user_id: str, sids: list, iss: Optional[str] = None) -> list:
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


async def end_sso_sessions(user_id: str, bruno_fam: Optional[str] = None, reason: str = "logout") -> list:''', "sso")
s = rep(s, '''        await db.sso_refresh.update_many({"family_id": {"$in": sids}, "revoked_at": None}, {"$set": {"revoked_at": _iso(), "reason": reason}})
        await webhook_emit("session.logout", [user_id], {"user_id": user_id, "sids": sids, "reason": reason})
    return sids''',
'''        await db.sso_refresh.update_many({"family_id": {"$in": sids}, "revoked_at": None}, {"$set": {"revoked_at": _iso(), "reason": reason}})
        await backchannel_logout(user_id, sids)
        await webhook_emit("session.logout", [user_id], {"user_id": user_id, "sids": sids, "reason": reason})
    return sids''', "sso")
# templates: hive first_party
s = rep(s, '''    {"client_id": "hive", "name": "HIVE", "scopes": ["openid", "profile", "email", "handle", "chat:read", "chat:write", "ai:read", "offline_access"], "active": True},''',
        '''    {"client_id": "hive", "name": "HIVE", "scopes": ["openid", "profile", "email", "handle", "chat:read", "chat:write", "ai:read", "offline_access"], "active": True, "first_party": True},''', "sso")
# seed: exact lists from env
old_seed = s[s.index("async def seed_clients() -> None:"):s.index("async def ensure_indexes() -> None:")]
new_seed = '''async def seed_clients() -> None:
    """Crea/actualiza las apps cliente. Las listas de URIs vienen de env (lista blanca EXACTA: reemplaza, no suma)."""
    def _csv(name):
        return [u.strip() for u in (os.environ.get(name) or "").split(",") if u.strip()]
    for t in CLIENT_TEMPLATES:
        cid = t["client_id"].upper()
        redirect = _csv(f"SSO_{cid}_REDIRECT_URIS")
        post_logout = _csv(f"SSO_{cid}_POST_LOGOUT_URIS")
        webhook = os.environ.get(f"SSO_{cid}_WEBHOOK_URL")
        backchannel = os.environ.get(f"SSO_{cid}_BACKCHANNEL_LOGOUT_URL")
        existing = await db.sso_clients.find_one({"client_id": t["client_id"]}, {"_id": 0})
        if not existing:
            await db.sso_clients.insert_one({**t, "allow_silent": True, "confidential": False, "first_party": bool(t.get("first_party")), "redirect_uris": redirect,
                                             "post_logout_redirect_uris": post_logout or redirect, "webhook_url": webhook or None, "backchannel_logout_uri": backchannel or None, "created_at": _iso()})
            continue
        upd = {"first_party": bool(t.get("first_party")) or bool(existing.get("first_party"))}
        if redirect:
            upd["redirect_uris"] = redirect
        if post_logout:
            upd["post_logout_redirect_uris"] = post_logout
        if webhook is not None:
            upd["webhook_url"] = webhook or None
        if backchannel is not None:
            upd["backchannel_logout_uri"] = backchannel or None
        await db.sso_clients.update_one({"client_id": t["client_id"]}, {"$set": upd})


'''
s = s.replace(old_seed, new_seed, 1)
s = rep(s, '''    webhook_url: Optional[str] = None
    frontchannel_logout_uri: Optional[str] = None


class ClientPatch(BaseModel):''', '''    webhook_url: Optional[str] = None
    frontchannel_logout_uri: Optional[str] = None
    backchannel_logout_uri: Optional[str] = None
    first_party: bool = False


class ClientPatch(BaseModel):''', "sso")
s = rep(s, '''    webhook_url: Optional[str] = None
    frontchannel_logout_uri: Optional[str] = None


def _valid_uris''', '''    webhook_url: Optional[str] = None
    frontchannel_logout_uri: Optional[str] = None
    backchannel_logout_uri: Optional[str] = None
    first_party: Optional[bool] = None


def _valid_uris''', "sso")
# admin: test backchannel delivery
s += '''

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
'''
wr("routers/sso.py", s)

# ---------------- webhooks: chat sync flag
w = rd("utils/sso_webhooks.py")
w = rep(w, '''def webhook_secret(client_id: str) -> Optional[str]:''', '''def chat_sync_enabled() -> bool:
    return enabled() and os.environ.get("HIVE_CHAT_SYNC_ENABLED", "false").lower() in ("1", "true", "yes")


CHAT_EVENTS = ("message.created", "message.updated", "message.deleted", "message.read", "message.delivered", "conversation.created", "call.incoming")


def webhook_secret(client_id: str) -> Optional[str]:''', "wh")
w = rep(w, '''    if not enabled():
        return
    try:
        targets = await _targets(user_ids)''', '''    if not enabled() or (event in CHAT_EVENTS and not chat_sync_enabled()):
        return
    try:
        targets = await _targets(user_ids)''', "wh")
wr("utils/sso_webhooks.py", w)

# ---------------- sso_chat: gate + delivered
c = rd("routers/sso_chat.py")
c = rep(c, "from utils.sso_webhooks import emit as webhook_emit, verify_signature, webhook_secret",
        "from utils.sso_webhooks import emit as webhook_emit, verify_signature, webhook_secret, chat_sync_enabled", "chat")
c = rep(c, '''router = APIRouter(prefix="/sso", tags=["sso-chat"])''', '''def require_chat_sync():
    if not chat_sync_enabled():
        raise HTTPException(status_code=404, detail="Sincronización de chat con HIVE no habilitada")


router = APIRouter(prefix="/sso", tags=["sso-chat"], dependencies=[Depends(require_chat_sync)])''', "chat")
c = rep(c, '''@router.post("/chat/conversations/{chat_id}/typing")''', '''@router.post("/chat/conversations/{chat_id}/delivered")
async def mark_delivered(chat_id: str, message_ids: List[str], user: User = Depends(sso_user), _=Depends(need_scope("chat:write"))):
    chat = await db.chats.find_one({"id": chat_id, "participants": user.id}, {"_id": 0, "participants": 1})
    if not chat:
        raise HTTPException(status_code=404, detail="Chat not found")
    await db.messages.update_many({"id": {"$in": message_ids[:200]}, "chat_id": chat_id, "sender_id": {"$ne": user.id}}, {"$addToSet": {"delivered_to": user.id}})
    await webhook_emit("message.delivered", chat["participants"], {"chat_id": chat_id, "message_ids": message_ids[:200], "delivered_to": user.id, "at": _iso()})
    return {"ok": True}


@router.post("/chat/conversations/{chat_id}/typing")''', "chat")
wr("routers/sso_chat.py", c)

# ---------------- .env
e = rd(".env")
def setenv(env, k, v):
    if re.search(rf"^{k}=", env, re.M):
        return re.sub(rf"^{k}=.*$", f"{k}={v}", env, flags=re.M)
    return env + ("" if env.endswith("\\n") else "\\n") + f"{k}={v}\\n"
e = setenv(e, "SSO_HIVE_REDIRECT_URIS", '"https://hivemsn.com/auth/callback,https://ovc-hive--7yhvx72h.preview.emergentagent.com/auth/callback"')
e = setenv(e, "SSO_HIVE_POST_LOGOUT_URIS", '"https://hivemsn.com/login"')
e = setenv(e, "SSO_HIVE_WEBHOOK_URL", '"https://hivemsn.com/api/ovc/inbound"')
e = setenv(e, "SSO_HIVE_BACKCHANNEL_LOGOUT_URL", '"https://hivemsn.com/api/auth/bruno/backchannel-logout"')
e = setenv(e, "HIVE_CHAT_SYNC_ENABLED", "true")
e = setenv(e, "SSO_ENABLED", "true")
wr(".env", e)
print("ok")
