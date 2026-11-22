"""Cuenta oficial @bruno: sigue automáticamente a cada usuario nuevo y le manda un mensaje de bienvenida."""
import logging
import uuid
from datetime import datetime, timezone
from typing import Optional

from utils.database import db
from utils.notification_realtime import emit_notification_ws

logger = logging.getLogger(__name__)

WELCOME_TEXT = ("¡Hola{name}! Soy BRUNO, la cuenta oficial de la app. 🐙\n\n"
                "Bienvenido/a: aquí puedes crear tu tarjeta digital, publicar, hacer lives y ganar Octo interactuando "
                "(Plata por interacción, Bronce por views y Oro con dinero real). Mantén tu racha diaria y sube en el ranking semanal.\n\n"
                "Si necesitas ayuda, respóndeme por aquí.")


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


async def get_official_user() -> Optional[dict]:
    return await db.users.find_one({"is_official": True, "is_active": {"$ne": False}}, {"_id": 0, "id": 1, "name": 1, "avatar_url": 1, "username": 1})


async def ensure_official(user_id: str) -> bool:
    """La cuenta con el correo oficial y el @ oficial recibe insignia «Oficial» + rol admin, pero SOLO con el correo verificado."""
    from utils.handles import OFFICIAL_EMAIL, OFFICIAL_HANDLE
    u = await db.users.find_one({"id": user_id}, {"_id": 0, "email": 1, "username": 1, "email_verified": 1, "role": 1, "is_official": 1})
    if not u or (u.get("email") or "").lower() != OFFICIAL_EMAIL or u.get("username") != OFFICIAL_HANDLE or not u.get("email_verified"):
        return False
    upd = {"is_official": True, "is_verified": True}
    if u.get("role") not in ("admin", "superadmin", "super_admin"):
        upd["role"] = "admin"
    await db.users.update_one({"id": user_id}, {"$set": upd})
    await db.user_profiles.update_one({"user_id": user_id}, {"$set": {"is_official": True, "is_verified": True}}, upsert=True)
    if not u.get("is_official"):
        logger.info(f"official account activated: {user_id}")
    return True


async def _follow(official: dict, user_id: str) -> bool:
    if await db.follows.find_one({"follower_id": official["id"], "following_id": user_id}, {"_id": 0, "id": 1}):
        return False
    await db.follows.insert_one({"id": str(uuid.uuid4()), "follower_id": official["id"], "following_id": user_id, "created_at": _now(), "auto_official": True})
    await db.user_profiles.update_one({"user_id": official["id"]}, {"$inc": {"following_count": 1}}, upsert=True)
    await db.user_profiles.update_one({"user_id": user_id}, {"$inc": {"followers_count": 1}}, upsert=True)
    notif = {"id": str(uuid.uuid4()), "user_id": user_id, "actor_id": official["id"], "type": "follow",
             "message": f"{official.get('name') or 'BRUNO'} comenzó a seguirte", "from_user_id": official["id"],
             "target_id": official["id"], "target_type": "user", "is_read": False, "created_at": _now()}
    await db.notifications.insert_one(notif)
    await emit_notification_ws(notif)
    return True


async def _get_or_create_direct_chat(official_id: str, user_id: str) -> dict:
    chat = await db.chats.find_one({"type": "direct", "participants": {"$all": [official_id, user_id], "$size": 2}}, {"_id": 0})
    if chat:
        return chat
    now = _now()
    chat = {"id": str(uuid.uuid4()), "type": "direct", "name": None, "participants": [official_id, user_id], "last_message_id": None,
            "last_message_at": None, "created_by": official_id, "created_at": now, "updated_at": now}
    await db.chats.insert_one(chat)
    chat.pop("_id", None)
    return chat


async def _welcome_message(official: dict, user_id: str, name: str) -> bool:
    from services import octo as O
    oa = (await O.get_config()).get("official_account") or {}
    if not oa.get("welcome_enabled", True):
        return False
    template = (oa.get("welcome_text") or WELCOME_TEXT).strip()
    chat = await _get_or_create_direct_chat(official["id"], user_id)
    if await db.messages.find_one({"chat_id": chat["id"], "sender_id": official["id"], "welcome": True}, {"_id": 0, "id": 1}):
        return False
    first = (name or "").strip().split(" ")[0]
    now = _now()
    media = oa.get("welcome_media") if isinstance(oa.get("welcome_media"), dict) and oa["welcome_media"].get("url") else None
    attachments = [{"type": media["type"], "url": media["url"], "poster_url": media.get("poster_url"), "filename": media.get("filename"),
                    "size": media.get("size"), "duration": media.get("duration")}] if media else []
    msg = {"id": str(uuid.uuid4()), "chat_id": chat["id"], "sender_id": official["id"], "content": template.replace("{name}", f" {first}" if first else ""),
           "message_type": media["type"] if media else "text", "attachments": attachments, "mentions": [], "mentions_map": {}, "reply_to": None, "forwarded": False, "forwarded_from": None,
           "is_read": False, "read_by": [official["id"]], "is_deleted": False, "welcome": True, "created_at": now}
    await db.messages.insert_one(msg)
    await db.chats.update_one({"id": chat["id"]}, {"$set": {"last_message_id": msg["id"], "last_message_at": now, "updated_at": now}})
    try:
        from utils.ws_manager import ws_manager
        payload = {k: v for k, v in msg.items() if k not in ("_id", "read_by", "is_deleted", "welcome")}
        payload["sender"] = {"id": official["id"], "username": official.get("name") or "BRUNO", "avatar_url": official.get("avatar_url"), "is_official": True}
        await ws_manager.broadcast_to_users({"type": "new_message", "message": payload}, chat["participants"])
    except Exception as e:  # noqa: BLE001
        logger.debug(f"welcome ws skipped: {e}")
    return True


async def welcome_new_user(user_id: str, name: str = "") -> dict:
    """Idempotente y nunca rompe el registro: devuelve qué hizo."""
    try:
        official = await get_official_user()
        if not official or official["id"] == user_id:
            return {"followed": False, "messaged": False}
        followed = await _follow(official, user_id)
        messaged = await _welcome_message(official, user_id, name)
        return {"followed": followed, "messaged": messaged}
    except Exception as e:  # noqa: BLE001
        logger.warning(f"official welcome failed for {user_id}: {e}")
        return {"followed": False, "messaged": False, "error": str(e)}
