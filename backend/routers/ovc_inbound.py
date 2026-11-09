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
