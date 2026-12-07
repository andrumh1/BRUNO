"""API de chat para apps del OVC Universe (token SSO con scope chat:*) + ruta inversa firmada (HIVE → BRUNO)."""
import json
import logging
import os
import uuid
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from pydantic import BaseModel

from models.user import User
from utils.database import db
from utils.sso_webhooks import emit as webhook_emit, verify_signature, webhook_secret, chat_sync_enabled
from routers.sso import need_scope, sso_user, rate_limit, require_enabled
from routers import posts_feed as pf
from routers import chat_groups as cg

logger = logging.getLogger("bruno.sso.chat")
def require_chat_sync():
    if not chat_sync_enabled():
        raise HTTPException(status_code=404, detail="Sincronización de chat con HIVE no habilitada")


# Lectura (hilos + mensajes del dueño del token) siempre disponible con token SSO y scope chat:read;
# la escritura/sincronía bidireccional sigue detrás de HIVE_CHAT_SYNC_ENABLED.
router = APIRouter(prefix="/sso", tags=["sso-chat"])
_sync_gate = [Depends(require_chat_sync)]


def _contract_message(m: dict, handles: dict) -> dict:
    """Campos del contrato de sincronía (id, @remitente, hilo, contenido, marca de tiempo, origen) sin perder los de BRUNO."""
    origin = "HIVE" if (m.get("source_app") or "").lower() == "hive" else "BRUNO"
    return {**m, "thread_id": m.get("chat_id"), "sender_handle": handles.get(m.get("sender_id")) or (m.get("sender") or {}).get("username"), "origin": origin, "timestamp": m.get("created_at")}


async def _handles_for(ids: set) -> dict:
    rows = await db.users.find({"id": {"$in": list(ids)}}, {"_id": 0, "id": 1, "username": 1}).to_list(len(ids) or 1)
    return {r["id"]: r.get("username") for r in rows}


def _iso():
    return datetime.now(timezone.utc).isoformat()


async def _ws():
    from utils.ws_manager import ws_manager  # noqa: PLC0415
    return ws_manager


async def _sender_info(user_id: str) -> dict:
    u = await db.users.find_one({"id": user_id}, {"_id": 0, "id": 1, "name": 1, "avatar_url": 1, "username": 1})
    p = await db.user_profiles.find_one({"user_id": user_id}, {"_id": 0, "display_name": 1, "avatar_url": 1})
    return {"id": user_id, "name": (p or {}).get("display_name") or (u or {}).get("name"), "avatar_url": (p or {}).get("avatar_url") or (u or {}).get("avatar_url"), "handle": (u or {}).get("username")}


async def _broadcast_new_message(chat: dict, msg: dict, sender_id: str):
    ws = await _ws()
    payload = {"type": "new_message", "message": {**{k: v for k, v in msg.items() if k != "_id"}, "sender": await _sender_info(sender_id)}}
    await ws.broadcast_to_users(payload, chat["participants"])


# ---------------------------------------------------------------- lectura
@router.get("/chat/conversations")
async def list_conversations(user: User = Depends(sso_user), _=Depends(need_scope("chat:read"))):
    chats = await pf.get_chats(current_user=user)
    ids = {p for c in chats for p in (c.get("participants") or [])}
    handles = await _handles_for(ids)
    out = []
    for c in chats:
        parts = [{"id": p, "handle": handles.get(p)} for p in (c.get("participants") or [])]
        last = c.get("last_message")
        out.append({**c, "thread_id": c["id"], "kind": "group" if c.get("is_group") else "direct", "participant_handles": parts,
                    "last_message": _contract_message(last, handles) if isinstance(last, dict) else last, "origin": "BRUNO"})
    return {"conversations": out, "owner_handle": user.username, "source_of_truth": "BRUNO"}


@router.get("/chat/conversations/{chat_id}/messages")
async def list_messages(chat_id: str, skip: int = 0, limit: int = 50, before: Optional[str] = None, user: User = Depends(sso_user), _=Depends(need_scope("chat:read"))):
    if before:
        chat = await db.chats.find_one({"id": chat_id, "participants": user.id}, {"_id": 0, "id": 1})
        if not chat:
            raise HTTPException(status_code=404, detail="Chat not found")
        rows = await db.messages.find({"chat_id": chat_id, "is_deleted": {"$ne": True}, "created_at": {"$lt": before}}, {"_id": 0}).sort("created_at", -1).limit(min(limit, 100)).to_list(min(limit, 100))
        rows = list(reversed(rows))
        handles = await _handles_for({m.get("sender_id") for m in rows if m.get("sender_id")})
        return {"messages": [_contract_message(m, handles) for m in rows], "thread_id": chat_id, "next_before": rows[0]["created_at"] if len(rows) == min(limit, 100) else None}
    rows = await pf.get_messages(chat_id=chat_id, skip=skip, limit=min(limit, 100), current_user=user)
    handles = await _handles_for({m.get("sender_id") for m in rows if m.get("sender_id")})
    return {"messages": [_contract_message(m, handles) for m in rows], "thread_id": chat_id}


@router.get("/chat/presence")
async def presence(user_ids: str, user: User = Depends(sso_user), _=Depends(need_scope("chat:read"))):
    ws = await _ws()
    ids = [i for i in user_ids.split(",") if i][:100]
    return {"online": {i: bool(ws.active_connections.get(i)) for i in ids}}


# ---------------------------------------------------------------- escritura
class OutMessage(BaseModel):
    content: str = ""
    message_type: str = "text"  # text | audio | video_note | image | file | location | card
    attachments: List[dict] = []
    reply_to_id: Optional[str] = None
    mentions: List[str] = []
    idempotency_key: Optional[str] = None


@router.post("/chat/conversations", dependencies=_sync_gate)
async def open_direct(participant_id: str, user: User = Depends(sso_user), _=Depends(need_scope("chat:write"))):
    chat = await pf.create_or_get_chat(participant_id=participant_id, current_user=user)
    return chat


@router.post("/chat/groups", dependencies=_sync_gate)
async def create_group(data: cg.GroupCreate, user: User = Depends(sso_user), _=Depends(need_scope("chat:write"))):
    return await cg.create_group(data=data, current_user=user)


@router.post("/chat/conversations/{chat_id}/messages", dependencies=_sync_gate)
async def send(chat_id: str, body: OutMessage, request: Request, user: User = Depends(sso_user), claims: dict = Depends(need_scope("chat:write"))):
    rate_limit(request, "sso_send", 120)
    if body.idempotency_key:
        dup = await db.messages.find_one({"chat_id": chat_id, "sender_id": user.id, "external_key": body.idempotency_key}, {"_id": 0})
        if dup:
            return dup
    from services.hive_relay import suppress_relay  # noqa: PLC0415 — origen HIVE: sin eco hacia HIVE
    _tok = suppress_relay.set(True)
    try:
        msg = await pf.send_message(chat_id=chat_id, message_data=pf.MessageCreate(content=body.content, message_type=body.message_type, attachments=body.attachments, reply_to_id=body.reply_to_id, mentions=body.mentions), current_user=user)
    finally:
        suppress_relay.reset(_tok)
    if body.idempotency_key:
        await db.messages.update_one({"id": msg["id"]}, {"$set": {"external_key": body.idempotency_key, "via_app": claims.get("azp")}})
    chat = await db.chats.find_one({"id": chat_id}, {"_id": 0})
    await _broadcast_new_message(chat, msg, user.id)
    await webhook_emit("message.created", chat["participants"], {"chat_id": chat_id, "message": {k: v for k, v in msg.items() if k != "_id"}, "origin": claims.get("azp")}, idempotency_key=f"msg:{msg['id']}")
    return msg


@router.post("/chat/conversations/{chat_id}/read", dependencies=_sync_gate)
async def mark_read(chat_id: str, user: User = Depends(sso_user), _=Depends(need_scope("chat:write"))):
    chat = await db.chats.find_one({"id": chat_id, "participants": user.id}, {"_id": 0})
    if not chat:
        raise HTTPException(status_code=404, detail="Chat not found")
    await db.messages.update_many({"chat_id": chat_id, "sender_id": {"$ne": user.id}, "read_by": {"$nin": [user.id]}}, {"$set": {"is_read": True}, "$addToSet": {"read_by": user.id}})
    ws = await _ws()
    others = [p for p in chat["participants"] if p != user.id]
    await ws.broadcast_to_users({"type": "messages_read", "chat_id": chat_id, "read_by": user.id}, others)
    await webhook_emit("message.read", chat["participants"], {"chat_id": chat_id, "read_by": user.id, "at": _iso()})
    return {"ok": True}


@router.post("/chat/conversations/{chat_id}/delivered", dependencies=_sync_gate)
async def mark_delivered(chat_id: str, message_ids: List[str], user: User = Depends(sso_user), _=Depends(need_scope("chat:write"))):
    chat = await db.chats.find_one({"id": chat_id, "participants": user.id}, {"_id": 0, "participants": 1})
    if not chat:
        raise HTTPException(status_code=404, detail="Chat not found")
    await db.messages.update_many({"id": {"$in": message_ids[:200]}, "chat_id": chat_id, "sender_id": {"$ne": user.id}}, {"$addToSet": {"delivered_to": user.id}})
    await webhook_emit("message.delivered", chat["participants"], {"chat_id": chat_id, "message_ids": message_ids[:200], "delivered_to": user.id, "at": _iso()})
    return {"ok": True}


@router.post("/chat/conversations/{chat_id}/typing", dependencies=_sync_gate)
async def typing(chat_id: str, is_typing: bool = True, user: User = Depends(sso_user), _=Depends(need_scope("chat:write"))):
    chat = await db.chats.find_one({"id": chat_id, "participants": user.id}, {"_id": 0, "participants": 1})
    if not chat:
        raise HTTPException(status_code=404, detail="Chat not found")
    ws = await _ws()
    await ws.broadcast_to_users({"type": "typing", "chat_id": chat_id, "user_id": user.id, "is_typing": is_typing}, [p for p in chat["participants"] if p != user.id])
    return {"ok": True}


@router.delete("/chat/conversations/{chat_id}/messages/{message_id}")
async def delete_message(chat_id: str, message_id: str, user: User = Depends(sso_user), _=Depends(need_scope("chat:write"))):
    res = await db.messages.update_one({"id": message_id, "chat_id": chat_id, "sender_id": user.id}, {"$set": {"is_deleted": True, "deleted_at": _iso()}})
    if not res.matched_count:
        raise HTTPException(status_code=404, detail="Mensaje no encontrado")
    chat = await db.chats.find_one({"id": chat_id}, {"_id": 0, "participants": 1})
    ws = await _ws()
    await ws.broadcast_to_users({"type": "message_deleted", "chat_id": chat_id, "message_id": message_id}, chat["participants"])
    await webhook_emit("message.deleted", chat["participants"], {"chat_id": chat_id, "message_id": message_id})
    return {"ok": True}


@router.post("/chat/attachments", dependencies=_sync_gate)
async def upload_attachment(file: UploadFile = File(...), user: User = Depends(sso_user), _=Depends(need_scope("chat:write"))):
    from routers.uploads import upload_chat_file  # noqa: PLC0415
    return await upload_chat_file(file=file, current_user=user)


# ---------------------------------------------------------------- Bruno IA (bandeja IA)
@router.get("/ai/conversations")
async def ai_conversations(limit: int = 50, user: User = Depends(sso_user), _=Depends(need_scope("ai:read"))):
    rows = await db.ai_conversations.find({"user_id": user.id}, {"_id": 0}).sort("created_at", -1).limit(min(limit, 200)).to_list(min(limit, 200))
    return {"conversations": rows}


# ---------------------------------------------------------------- ruta inversa (HIVE → BRUNO), firmada HMAC
@router.post("/chat/inbound", dependencies=_sync_gate)
async def inbound(request: Request):
    """Body: {client_id, user_id, chat_id | participant_id, content, message_type, attachments, idempotency_key}. Firma: X-Bruno-Signature (t=,v1=) con el secreto del cliente."""
    require_enabled()
    rate_limit(request, "sso_inbound", 240)
    raw = await request.body()
    try:
        data = json.loads(raw or b"{}")
    except ValueError:
        raise HTTPException(status_code=400, detail="JSON inválido")
    client_id = str(data.get("client_id") or "")
    secret = webhook_secret(client_id)
    client = await db.sso_clients.find_one({"client_id": client_id, "active": True}, {"_id": 0, "client_id": 1})
    if not client or not secret or not verify_signature(secret, request.headers.get("x-bruno-signature") or request.headers.get("x-hive-signature") or "", raw):
        raise HTTPException(status_code=401, detail="Firma inválida")
    user_id = str(data.get("user_id") or "")
    consent = await db.sso_consents.find_one({"user_id": user_id, "client_id": client_id, "revoked_at": None}, {"_id": 0, "scopes": 1})
    if not consent or "chat:write" not in (consent.get("scopes") or []):
        raise HTTPException(status_code=403, detail="El usuario no autorizó chat:write para esta app")
    u = await db.users.find_one({"id": user_id}, {"_id": 0})
    if not u:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    user = User(**u)
    key = data.get("idempotency_key")
    if key:
        dup = await db.messages.find_one({"sender_id": user_id, "external_key": key}, {"_id": 0})
        if dup:
            return {"message": dup, "duplicate": True}
    chat_id = data.get("chat_id")
    if not chat_id and data.get("participant_id"):
        chat_id = (await pf.create_or_get_chat(participant_id=data["participant_id"], current_user=user))["id"]
    if not chat_id:
        raise HTTPException(status_code=400, detail="chat_id o participant_id requerido")
    msg = await pf.send_message(chat_id=chat_id, message_data=pf.MessageCreate(content=str(data.get("content") or "")[:5000], message_type=str(data.get("message_type") or "text"), attachments=list(data.get("attachments") or [])[:10]), current_user=user)
    await db.messages.update_one({"id": msg["id"]}, {"$set": {"external_key": key, "via_app": client_id}})
    chat = await db.chats.find_one({"id": chat_id}, {"_id": 0})
    await _broadcast_new_message(chat, msg, user_id)
    await webhook_emit("message.created", [p for p in chat["participants"]], {"chat_id": chat_id, "message": {k: v for k, v in msg.items() if k != "_id"}, "origin": client_id}, idempotency_key=f"msg:{msg['id']}")
    return {"message": {k: v for k, v in msg.items() if k != "_id"}, "duplicate": False}
