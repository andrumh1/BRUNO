"""Mensaje directo generado por el sistema de un usuario a otro (misma conversación directa que usa el chat)."""
import logging

from utils.database import db

logger = logging.getLogger(__name__)


async def send_dm(sender_id: str, recipient_id: str, content: str, dedupe_key: str = None):
    """Escribe `content` en el chat directo sender→recipient (lo crea si no existe). Idempotente por `dedupe_key`."""
    if not sender_id or not recipient_id or sender_id == recipient_id:
        return None
    try:
        from routers.posts_feed import ChatRoom, Message
        from utils.chat_notify import notify_chat_message
        if dedupe_key and await db.messages.find_one({"dedupe_key": dedupe_key}, {"_id": 1}):
            return None
        chat = await db.chats.find_one({"type": "direct", "participants": {"$all": [sender_id, recipient_id], "$size": 2}}, {"_id": 0})
        if not chat:
            chat = ChatRoom(type="direct", participants=[sender_id, recipient_id], created_by=sender_id).model_dump()
            chat["created_at"], chat["updated_at"] = chat["created_at"].isoformat(), chat["updated_at"].isoformat()
            await db.chats.insert_one(dict(chat))
        msg = Message(chat_id=chat["id"], sender_id=sender_id, content=content, message_type="text", read_by=[sender_id]).model_dump()
        msg["created_at"], msg["updated_at"] = msg["created_at"].isoformat(), msg["updated_at"].isoformat()
        msg["mentions"], msg["mentions_map"] = [], {}
        if dedupe_key:
            msg["dedupe_key"] = dedupe_key
        await db.messages.insert_one(dict(msg))
        await db.chats.update_one({"id": chat["id"]}, {"$set": {"last_message_id": msg["id"], "last_message_at": msg["created_at"], "updated_at": msg["updated_at"]}})
        sender = await db.users.find_one({"id": sender_id}, {"_id": 0, "name": 1, "username": 1})
        await notify_chat_message(chat, sender_id, (sender or {}).get("name") or (f"@{sender['username']}" if sender and sender.get("username") else "Alguien"), content, [], False)
        return msg["id"]
    except Exception as e:  # noqa: BLE001
        logger.warning("send_dm failed: %s", e)
        return None
