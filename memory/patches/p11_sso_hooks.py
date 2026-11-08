import re
B="/app/backend/"
def rd(p): return open(B+p).read()
def wr(p,s): open(B+p,"w").write(s)
def rep(s,a,b,p,count=1):
    assert a in s, f"{p}: {a[:70]}"
    return s.replace(a,b,count)

# ---- server.py
s = rd("server.py")
s = rep(s, "api_router.include_router(chat_ai_router)",
 "api_router.include_router(chat_ai_router)\nfrom routers.sso import router as sso_router, seed_clients as _sso_seed, ensure_indexes as _sso_indexes, end_sso_sessions as _sso_end  # noqa: E402\nfrom routers.sso_chat import router as sso_chat_router  # noqa: E402\nfrom utils import sso_keys as _sso_keys  # noqa: E402\nfrom utils.sso_webhooks import emit as _sso_emit  # noqa: E402\napi_router.include_router(sso_router)\napi_router.include_router(sso_chat_router)", "server")
# startup
s = rep(s, '@app.on_event("startup")\nasync def auth_hardening_startup():',
 '''@app.on_event("startup")
async def sso_startup():
    if os.environ.get("SSO_ENABLED", "false").lower() in ("1", "true", "yes"):
        try:
            await _sso_keys.ensure_keys()
            await _sso_indexes()
            await _sso_seed()
            logger.info(f"SSO ready (kid={_sso_keys.active_kid()})")
        except Exception as e:
            logger.error(f"SSO startup failed: {e}")


@app.middleware("http")
async def sso_security_headers(request: Request, call_next):
    response = await call_next(request)
    if request.url.path.startswith("/api/sso"):
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Content-Security-Policy"] = "frame-ancestors 'none'"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers.setdefault("Cache-Control", "no-store")
    return response


@app.on_event("startup")
async def auth_hardening_startup():''', "server")
# logout hook
s = rep(s, '''        if raw:
            await revoke_token(raw, current_user.id if current_user else None)
            payload = _sec.decode_token(raw) or {}
            await revoke_refresh_family(payload.get("fam"))
        await revoke_refresh_token_value(raw_refresh)''',
'''        if raw:
            await revoke_token(raw, current_user.id if current_user else None)
            payload = _sec.decode_token(raw) or {}
            await revoke_refresh_family(payload.get("fam"))
            if current_user:
                try:
                    await _sso_end(current_user.id, payload.get("fam"), "bruno_logout")
                except Exception as e:
                    logger.warning(f"sso end sessions failed: {e}")
        await revoke_refresh_token_value(raw_refresh)''', "server")
s = rep(s, '''    if all_devices and current_user:
        await revoke_all_user_tokens(current_user.id)''',
'''    if all_devices and current_user:
        await revoke_all_user_tokens(current_user.id)
        try:
            await _sso_end(current_user.id, None, "bruno_logout_all")
        except Exception as e:
            logger.warning(f"sso end sessions failed: {e}")''', "server")
# ws new message webhook
s = rep(s, '''                # Send to all participants
                await ws_manager.broadcast_to_users(message_response, chat["participants"])''',
'''                # Send to all participants
                await ws_manager.broadcast_to_users(message_response, chat["participants"])
                try:
                    await _sso_emit("message.created", chat["participants"], {"chat_id": chat_id, "message": message_response["message"], "origin": "bruno"}, idempotency_key=f"msg:{message_id}")
                except Exception as e:
                    logger.warning(f"sso webhook failed: {e}")''', "server")
s = rep(s, '''                    await ws_manager.broadcast_to_users({
                        "type": "messages_read",
                        "chat_id": chat_id,
                        "read_by": user.id
                    }, other_participants)''',
'''                    await ws_manager.broadcast_to_users({
                        "type": "messages_read",
                        "chat_id": chat_id,
                        "read_by": user.id
                    }, other_participants)
                    try:
                        await _sso_emit("message.read", chat["participants"], {"chat_id": chat_id, "read_by": user.id, "at": datetime.now(timezone.utc).isoformat()})
                    except Exception as e:
                        logger.warning(f"sso webhook failed: {e}")''', "server")
wr("server.py", s)

# ---- posts_feed: REST send + direct chat created
s = rd("routers/posts_feed.py")
s = rep(s, '''    from utils.chat_notify import notify_chat_message
    await notify_chat_message(chat, current_user.id, current_user.name or "Alguien", message_data.content, message_data.mentions, bool(message_data.attachments))''',
'''    from utils.chat_notify import notify_chat_message
    await notify_chat_message(chat, current_user.id, current_user.name or "Alguien", message_data.content, message_data.mentions, bool(message_data.attachments))
    try:
        from utils.sso_webhooks import emit as _sso_emit
        await _sso_emit("message.created", chat["participants"], {"chat_id": chat_id, "message": {k: v for k, v in message_doc.items() if k != "_id"}, "origin": "bruno"}, idempotency_key=f"msg:{message_doc['id']}")
    except Exception as _e:
        logger.warning(f"sso webhook failed: {_e}")''', "pf")
wr("routers/posts_feed.py", s)
print("ok")
