"""OVC Universe → BRUNO: webhook de entrada de eventos HIVE (POST /api/ovc/inbound).

Contrato (HIVE): JSON {event_id, event:"bruno.message.sent", payload:{message_id, chat_id, sender_handle, text, kind,
attachment, created_at, to_handles:[...]}, source_app:"hive"} + cabecera X-OVC-Signature: sha256=<hex HMAC-SHA256(body)>.
Secreto compartido: OVC_WEBHOOK_SECRET (solo entorno). Firma sobre el body crudo, dedupe por event_id, sin eco a HIVE.
"""
import hashlib
import hmac
import json
import logging
import os
import re
import uuid
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse
from pymongo.errors import DuplicateKeyError

from utils.database import db
from routers.sso import rate_limit

logger = logging.getLogger("bruno.ovc.inbound")
router = APIRouter(prefix="/ovc", tags=["ovc-inbound"])

SOURCE_HIVE = "hive"
SOURCE_BRUNO = "bruno"
SUPPORTED_EVENTS = ("bruno.message.sent",)
KIND_MAP = {"text": "text", "image": "image", "photo": "image", "audio": "audio", "voice": "audio", "video": "video_note",
            "video_note": "video_note", "file": "file", "document": "file", "location": "location", "card": "card"}


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _secret() -> str:
    return os.environ.get("OVC_WEBHOOK_SECRET", "")


def verify_ovc_signature(secret: str, header: str, raw: bytes) -> bool:
    """X-OVC-Signature: sha256=<hex>. Comparación en tiempo constante sobre el body exacto."""
    h = (header or "").strip()
    if not secret or not h.lower().startswith("sha256="):
        return False
    expected = hmac.new(secret.encode(), raw, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, h[7:].strip().lower())


def is_hive_origin(msg: dict) -> bool:
    """Para cualquier relevo BRUNO → HIVE: nunca reenviar mensajes que llegaron desde HIVE."""
    return (msg or {}).get("source_app") == SOURCE_HIVE


async def ensure_indexes():
    await db.ovc_inbound_events.create_index("event_id", unique=True)
    await db.messages.create_index([("source_app", 1), ("ovc_event_id", 1)])


def _norm_handle(h: str) -> str:
    return (h or "").strip().lstrip("@").lower()


async def _resolve_user(handle: str) -> Optional[dict]:
    """@handle global (users.username / user_profiles.username) o, si no hay handle, el correo."""
    h = _norm_handle(handle)
    if not h:
        return None
    proj = {"_id": 0, "id": 1, "name": 1, "email": 1, "username": 1, "avatar_url": 1}
    rx = {"$regex": f"^{re.escape(h)}$", "$options": "i"}
    u = await db.users.find_one({"username": rx}, proj)
    if not u:
        p = await db.user_profiles.find_one({"username": rx}, {"_id": 0, "user_id": 1})
        if p:
            u = await db.users.find_one({"id": p["user_id"]}, proj)
    if not u and "@" in h:
        u = await db.users.find_one({"email": h}, proj)
    return u


def _attachments(kind: str, att) -> List[dict]:
    if not isinstance(att, dict) or not att.get("url"):
        return []
    return [{"type": KIND_MAP.get(kind, "file"), "url": str(att.get("url"))[:2000], "filename": (att.get("filename") or att.get("name") or None),
             "size": att.get("size") if isinstance(att.get("size"), int) else None, "duration": att.get("duration") if isinstance(att.get("duration"), int) else None}]


async def _direct_chat(sender_id: str, other_id: str) -> dict:
    chat = await db.chats.find_one({"type": "direct", "participants": {"$all": [sender_id, other_id], "$size": 2}}, {"_id": 0})
    if chat:
        return chat
    chat = {"id": str(uuid.uuid4()), "type": "direct", "name": None, "participants": [sender_id, other_id], "last_message_id": None,
            "last_message_at": None, "created_by": sender_id, "created_at": _now_iso(), "updated_at": _now_iso()}
    await db.chats.insert_one(dict(chat))
    return chat


async def _deliver(chat: dict, sender: dict, p: dict, event_id: str) -> dict:
    """Inserta el mensaje con el modelo de chat de BRUNO (sin pasar por el relevo SSO → sin eco hacia HIVE)."""
    kind = str(p.get("kind") or "text").lower()
    atts = _attachments(kind, p.get("attachment"))
    now = _now_iso()
    msg = {"id": str(uuid.uuid4()), "chat_id": chat["id"], "sender_id": sender["id"], "content": str(p.get("text") or "")[:5000],
           "message_type": KIND_MAP.get(kind, "file" if atts else "text"), "attachments": atts, "reply_to_id": None, "is_read": False,
           "read_by": [sender["id"]], "is_edited": False, "is_deleted": False, "created_at": now, "updated_at": now,
           "source_app": SOURCE_HIVE, "ovc_event_id": event_id, "hive_message_id": p.get("message_id"), "hive_chat_id": p.get("chat_id"),
           "hive_created_at": p.get("created_at")}
    await db.messages.insert_one(dict(msg))
    await db.chats.update_one({"id": chat["id"]}, {"$set": {"last_message_id": msg["id"], "last_message_at": now, "updated_at": now}})
    try:
        from utils.chat_notify import notify_chat_message  # noqa: PLC0415
        await notify_chat_message(chat, sender["id"], sender.get("name") or "HIVE", msg["content"], [], bool(atts))
    except Exception as e:
        logger.warning(f"ovc notify failed: {e}")
    try:
        from utils.ws_manager import ws_manager  # noqa: PLC0415
        prof = await db.user_profiles.find_one({"user_id": sender["id"]}, {"_id": 0, "display_name": 1, "avatar_url": 1})
        sender_info = {"id": sender["id"], "name": (prof or {}).get("display_name") or sender.get("name"), "avatar_url": (prof or {}).get("avatar_url") or sender.get("avatar_url"), "handle": sender.get("username")}
        await ws_manager.broadcast_to_users({"type": "new_message", "message": {**msg, "sender": sender_info}}, chat["participants"])
    except Exception as e:
        logger.warning(f"ovc ws broadcast failed: {e}")
    return {"chat_id": chat["id"], "message_id": msg["id"]}


async def _process(data: dict, event_id: str) -> dict:
    p = data.get("payload") or {}
    if not isinstance(p, dict):
        raise HTTPException(status_code=422, detail="payload inválido")
    sender = await _resolve_user(str(p.get("sender_handle") or ""))
    if not sender:
        return {"delivered": [], "skipped": [{"handle": p.get("sender_handle"), "reason": "sender_not_found"}]}
    delivered, skipped = [], []
    hive_chat = p.get("chat_id")
    chat = await db.chats.find_one({"id": hive_chat, "participants": sender["id"]}, {"_id": 0}) if hive_chat else None
    if chat:
        delivered.append(await _deliver(chat, sender, p, event_id))
        return {"delivered": delivered, "skipped": skipped}
    seen = set()
    for h in list(p.get("to_handles") or [])[:50]:
        u = await _resolve_user(str(h))
        if not u:
            skipped.append({"handle": h, "reason": "user_not_found"})
            continue
        if u["id"] == sender["id"] or u["id"] in seen:
            skipped.append({"handle": h, "reason": "self_or_repeated"})
            continue
        seen.add(u["id"])
        delivered.append(await _deliver(await _direct_chat(sender["id"], u["id"]), sender, p, event_id))
    return {"delivered": delivered, "skipped": skipped}


@router.post("/inbound")
async def ovc_inbound(request: Request):
    rate_limit(request, "ovc_inbound", 600)
    secret = _secret()
    if not secret:
        logger.error("OVC_WEBHOOK_SECRET no configurado")
        return JSONResponse({"status": "unavailable", "reason": "secret_not_configured"}, status_code=503)
    raw = await request.body()
    if not verify_ovc_signature(secret, request.headers.get("x-ovc-signature", ""), raw):
        return JSONResponse({"status": "unauthorized", "reason": "bad_signature"}, status_code=401)
    try:
        data = json.loads(raw or b"{}")
    except ValueError:
        raise HTTPException(status_code=400, detail="JSON inválido")
    event_id = str(data.get("event_id") or "").strip()
    event = str(data.get("event") or "")
    source = str(data.get("source_app") or "").lower()
    if not event_id or not event:
        raise HTTPException(status_code=422, detail="event_id y event son obligatorios")
    try:
        await db.ovc_inbound_events.insert_one({"event_id": event_id, "event": event, "source_app": source, "status": "processing", "received_at": _now_iso()})
    except DuplicateKeyError:
        prev = await db.ovc_inbound_events.find_one({"event_id": event_id}, {"_id": 0, "status": 1, "result": 1})
        return {"status": "duplicate", "event_id": event_id, "first_status": (prev or {}).get("status"), "result": (prev or {}).get("result")}
    try:
        if source != SOURCE_HIVE:
            result = {"ignored": True, "reason": "own_or_unknown_source", "source_app": source}
            status = "ignored"
        elif event not in SUPPORTED_EVENTS:
            result = {"ignored": True, "reason": "unsupported_event", "event": event}
            status = "ignored"
        else:
            result = await _process(data, event_id)
            status = "accepted"
    except HTTPException:
        await db.ovc_inbound_events.delete_one({"event_id": event_id})
        raise
    except Exception as e:
        await db.ovc_inbound_events.delete_one({"event_id": event_id})
        logger.exception(f"ovc inbound {event_id} failed: {e}")
        raise HTTPException(status_code=500, detail="Error procesando el evento")
    await db.ovc_inbound_events.update_one({"event_id": event_id}, {"$set": {"status": status, "result": result, "processed_at": _now_iso()}})
    return {"status": status, "event_id": event_id, **result}


# ---------------------------------------------------------------- relay saliente BRUNO → HIVE (outbox) + enlaces a HIVE
from fastapi import Depends  # noqa: E402
from utils.security import get_current_user, get_current_user_optional  # noqa: E402
from services.financial import is_admin  # noqa: E402
from services import hive_relay  # noqa: E402


def _admin_or_403(user):
    if not user or not is_admin(user):
        raise HTTPException(status_code=403, detail="Solo administración")


@router.get("/hive/status")
async def hive_status():
    """Estado público del puente BRUNO ↔ HIVE (sin secretos): si el relay está configurado y a dónde abrir HIVE."""
    cfg = hive_relay.config()
    from urllib.parse import urlparse  # noqa: PLC0415
    st = await hive_relay.stats()
    return {"relay_configured": cfg["configured"], "relay_enabled": cfg["enabled"], "relay_has_secret": cfg["has_secret"],
            "relay_target_host": urlparse(cfg["url"]).netloc if cfg["url"] else None, "chat_sync_enabled": _chat_sync_enabled(),
            "outbox": st.get("by_status", {}), "outbox_last": (st.get("last") or {}).get("created_at"),
            "web_url": hive_relay.web_url(), "inbound_endpoint": "/api/ovc/inbound", "read_api": "/api/sso/chat/conversations"}


def _chat_sync_enabled() -> bool:
    from utils.sso_webhooks import chat_sync_enabled  # noqa: PLC0415
    return chat_sync_enabled()


@router.get("/hive/link")
async def hive_link(chat_id: Optional[str] = None, action: Optional[str] = None, user=Depends(get_current_user)):
    """URL para abrir HIVE desde un chat: la conversación exacta cuando la sincronía está activa, si no la bandeja con el @usuario como pista.
    `action` (video|call|voice|stickers|mail|octo|bcard|attach) pide a HIVE abrir esa función en el hilo (contrato open_action)."""
    out = await _hive_link(chat_id, user)
    act = action if action in ("video", "call", "voice", "stickers", "mail", "octo", "bcard", "attach") else None
    if act:
        sep = "&" if "?" in out["url"] else "?"
        out["url"] = f"{out['url']}{sep}action={act}"
    out["action"] = act
    out["return_to"] = out["url"].replace(hive_relay.web_url(), "") or "/"
    out["synced"] = out["mode"] == "conversation"
    return out


async def _hive_link(chat_id: Optional[str], user) -> dict:
    base = hive_relay.web_url()
    handle = None
    if chat_id:
        chat = await db.chats.find_one({"id": chat_id, "participants": user.id}, {"_id": 0, "participants": 1, "is_group": 1, "name": 1})
        if not chat:
            raise HTTPException(status_code=404, detail="Chat not found")
        others = [p for p in chat.get("participants", []) if p != user.id]
        if not chat.get("is_group") and others:
            u = await db.users.find_one({"id": others[0]}, {"_id": 0, "username": 1})
            handle = (u or {}).get("username")
        synced = _chat_sync_enabled() and bool(await db.hive_outbox.find_one({"chat_id": chat_id, "status": "delivered"}, {"_id": 0, "id": 1}))
        if synced:
            return {"url": f"{base}/chat/{chat_id}", "mode": "conversation", "handle": handle}
    if handle:
        return {"url": f"{base}/chat?with=%40{handle}", "mode": "inbox_hint", "handle": handle}
    return {"url": f"{base}/chat", "mode": "inbox", "handle": None}


@router.get("/hive/unread")
async def hive_unread(user=Depends(get_current_user)):
    """Respuestas llegadas desde HIVE que aún no leí (badge de la celda HIVE): mensajes de otros con origen HIVE y sin mi lectura."""
    chat_ids = [c["id"] for c in await db.chats.find({"participants": user.id}, {"_id": 0, "id": 1}).to_list(5000)]
    if not chat_ids:
        return {"count": 0, "chats": 0, "last_at": None}
    q = {"chat_id": {"$in": chat_ids}, "sender_id": {"$ne": user.id}, "read_by": {"$nin": [user.id]}, "is_deleted": {"$ne": True},
         "$or": [{"source_app": SOURCE_HIVE}, {"via_app": SOURCE_HIVE}]}
    rows = await db.messages.find(q, {"_id": 0, "chat_id": 1, "created_at": 1}).sort("created_at", -1).limit(500).to_list(500)
    return {"count": len(rows), "chats": len({r["chat_id"] for r in rows}), "last_at": rows[0]["created_at"] if rows else None}


@router.get("/outbox/mine")
async def outbox_mine(limit: int = 20, user=Depends(get_current_user)):
    """Mis mensajes relevados hacia HIVE (evidencia del envío saliente), sin secretos."""
    rows = await db.hive_outbox.find({"sender_id": user.id}, {"_id": 0, "envelope.payload.attachments": 0}).sort("created_at", -1).limit(min(limit, 100)).to_list(min(limit, 100))
    return {"items": rows, "config": {k: v for k, v in hive_relay.config().items() if k != "url"} | {"endpoint_set": bool(hive_relay.config()["url"])}}


@router.get("/outbox")
async def outbox_list(status: Optional[str] = None, limit: int = 50, user=Depends(get_current_user)):
    _admin_or_403(user)
    q = {"status": status} if status else {}
    rows = await db.hive_outbox.find(q, {"_id": 0}).sort("created_at", -1).limit(min(limit, 200)).to_list(min(limit, 200))
    return {"items": rows, "stats": await hive_relay.stats()}


@router.post("/outbox/{outbox_id}/retry")
async def outbox_retry(outbox_id: str, user=Depends(get_current_user)):
    _admin_or_403(user)
    res = await hive_relay.deliver(outbox_id)
    if not res:
        raise HTTPException(status_code=404, detail="No existe")
    return {k: v for k, v in res.items() if k != "_id"}


@router.post("/outbox/drain")
async def outbox_drain(user=Depends(get_current_user)):
    _admin_or_403(user)
    return await hive_relay.drain()
