"""@menciones: extracción, resolución (@usuario global → id, con respaldo por nombre para cuentas sin @) y aviso al mencionado."""
import logging
import re
import uuid
from datetime import datetime, timezone
from typing import Iterable, List, Optional

from utils.database import db
from utils.notification_realtime import emit_notification_ws, enrich_notification

logger = logging.getLogger(__name__)

MENTION_RE = re.compile(r"(?<![\w@])@([A-Za-z][\w.]{0,39})", re.UNICODE)
USER_FIELDS = {"_id": 0, "id": 1, "username": 1, "name": 1}


def extract_handles(content: Optional[str]) -> List[str]:
    out: List[str] = []
    for raw in MENTION_RE.findall(content or ""):
        h = raw.rstrip(".").lower()
        if h and h not in out:
            out.append(h)
    return out[:20]


async def resolve_mentions(content: Optional[str], exclude_ids: Iterable[str] = ()) -> List[dict]:
    """Devuelve [{id, username, name, handle}] únicos. Prioridad: @usuario exacto; respaldo legado: nombre ('Juan Perez' ↔ juanperez / juan_perez)."""
    handles = extract_handles(content)
    if not handles:
        return []
    found = {u["username"]: u async for u in db.users.find({"username": {"$in": handles}}, USER_FIELDS)}
    for h in [x for x in handles if x not in found]:
        variants = {h, h.replace("_", " "), h.replace(".", " ")}
        rx = "^(" + "|".join(re.escape(v) for v in variants) + ")$"
        u = await db.users.find_one({"username": {"$in": [None, ""]}, "name": {"$regex": rx, "$options": "i"}}, USER_FIELDS)
        if not u:
            compact = {"$toLower": {"$replaceAll": {"input": {"$ifNull": ["$name", ""]}, "find": " ", "replacement": ""}}}
            u = await db.users.find_one({"username": {"$in": [None, ""]}, "$expr": {"$eq": [compact, h]}}, USER_FIELDS)
        if u:
            found[h] = u
    excl, seen, out = set(exclude_ids), set(), []
    for h, u in found.items():
        if u["id"] in excl or u["id"] in seen:
            continue
        seen.add(u["id"])
        out.append({**u, "handle": h})
    return out


def legacy_handle(u: dict) -> str:
    """@ con el que el cliente inserta a una cuenta: su @usuario o, si no tiene, su nombre compactado en minúsculas."""
    return (u.get("username") or re.sub(r"\s+", "", u.get("name") or "")).lower()


async def build_mentions(content: Optional[str], picked_ids: Iterable[str] = (), exclude_ids: Iterable[str] = (), restrict_to: Optional[Iterable[str]] = None, picked_map: Optional[dict] = None):
    """(ids, {handle: id}) uniendo los @ escritos (resueltos) con los ids elegidos en el selector (desambigua nombres repetidos).
    `picked_map` {handle: id} del cliente fija con qué @ se insertó cada elegido, para que el enlace resuelva en cualquier pantalla."""
    excl = set(exclude_ids)
    users = await resolve_mentions(content, excl)
    mp = {u["handle"]: u["id"] for u in users}
    client = {str(h).lstrip("@").lower(): i for h, i in (picked_map or {}).items() if isinstance(h, str) and isinstance(i, str)}
    picked = [i for i in dict.fromkeys([*(picked_ids or []), *client.values()]) if i not in excl]
    if picked:
        async for u in db.users.find({"id": {"$in": picked}}, USER_FIELDS):
            h = next((h for h, i in client.items() if i == u["id"]), None) or legacy_handle(u)
            mp = {k: v for k, v in mp.items() if v != u["id"]}
            mp[h] = u["id"]  # el elegido en el selector manda sobre un homónimo resuelto por nombre
    if restrict_to is not None:
        allowed = set(restrict_to)
        mp = {h: i for h, i in mp.items() if i in allowed}
    return sorted(set(mp.values())), mp


async def notify_mentions(users: List[dict], actor_id: str, actor_name: str, target_id: str, target_type: str, context: str, preview: str = "") -> None:
    """Una notificación 'mention' por mencionado (se refresca si se repite) + push respetando sus preferencias."""
    from routers.push_notifications import NotificationPayload, send_push_notification  # noqa: PLC0415

    now = datetime.now(timezone.utc).isoformat()
    snippet = f": “{preview[:60]}”" if preview else ""
    text = f"{actor_name} te mencionó en {context}{snippet}"
    for u in users:
        try:
            key = {"user_id": u["id"], "actor_id": actor_id, "type": "mention", "target_id": target_id}
            existing = await db.notifications.find_one(key, {"_id": 0})
            if existing:
                await db.notifications.update_one({"id": existing["id"]}, {"$set": {"is_read": False, "read": False, "created_at": now, "message": text}})
                doc = {**existing, "is_read": False, "created_at": now, "message": text}
            else:
                doc = {"id": str(uuid.uuid4()), **key, "target_type": target_type, "message": text, "is_read": False, "created_at": now}
                await db.notifications.insert_one(dict(doc))
            await emit_notification_ws(doc)
            url = "/notifications"
            try:
                url = (await enrich_notification(dict(doc))).get("url") or url
            except Exception:
                pass
            await send_push_notification(u["id"], NotificationPayload(title="Te mencionaron", body=text, url=url, tag="mention", data={"type": "mention", "target_id": target_id, "target_type": target_type}))
        except Exception as e:
            logger.warning(f"mention notify failed for {u.get('id')}: {e}")
