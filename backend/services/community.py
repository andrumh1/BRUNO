"""Comunidades · Fase 1 — base compartida: bloqueos mutuos, insignias de comunidad, amigos cercanos, antigüedad de seguidor,
ajustes de moderación (palabras prohibidas, límites anti-spam) y suspensión de comentarios."""
import re
import uuid
from datetime import datetime, timedelta, timezone
from typing import Iterable, Optional

from utils.database import db

FOUNDER_LIMIT = 100          # Seguidor fundador: entre los primeros 100 seguidores del perfil
LOYAL_DAYS = 30              # Seguidor fiel: 30+ días siguiendo
TOPFAN_N = 3                 # Top fan: los 3 con más interacciones en 30 días (recalculado semanalmente)
TOPFAN_WINDOW_DAYS = 30
TOPFAN_STALE_DAYS = 7

MOD_DEFAULTS = {
    "banned_words": ["estafa garantizada", "gana dinero rapido", "palabraprohibidaqa"],
    "limits": {"per_minute": 10, "new_account_per_minute": 3, "new_account_hours": 24, "new_account_links": False, "groups_min_followers": 100, "groups_max_per_user": 5},
}


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _parse(dt) -> Optional[datetime]:
    if isinstance(dt, datetime):
        return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    if not dt:
        return None
    try:
        d = datetime.fromisoformat(str(dt).replace("Z", "+00:00"))
        return d if d.tzinfo else d.replace(tzinfo=timezone.utc)
    except ValueError:
        return None


async def ensure_indexes():
    await db.blocks.create_index([("blocker_id", 1), ("blocked_id", 1)])
    await db.close_friends.create_index([("owner_id", 1), ("friend_id", 1)], unique=True)
    await db.community_topfans.create_index("creator_id", unique=True)
    await db.comment_likes.create_index([("comment_id", 1), ("user_id", 1)], unique=True)
    await db.comments.create_index([("target_type", 1), ("target_id", 1), ("parent_id", 1), ("created_at", -1)])
    await db.comments.create_index([("user_id", 1), ("created_at", -1)])
    await db.follows.create_index([("following_id", 1), ("created_at", 1)])


# ───────────────────────── bloqueos (MUTUOS) ─────────────────────────
async def blocked_ids(user_id: Optional[str]) -> set:
    """Ids que no deben verse con `user_id`: a quienes bloqueó y quienes lo bloquearon (bloqueo mutuo)."""
    if not user_id:
        return set()
    out = set()
    async for b in db.blocks.find({"$or": [{"blocker_id": user_id}, {"blocked_id": user_id}]}, {"_id": 0, "blocker_id": 1, "blocked_id": 1}):
        out.add(b["blocked_id"] if b["blocker_id"] == user_id else b["blocker_id"])
    return out


async def is_blocked_between(a: Optional[str], b: Optional[str]) -> bool:
    if not a or not b or a == b:
        return False
    return bool(await db.blocks.find_one({"$or": [{"blocker_id": a, "blocked_id": b}, {"blocker_id": b, "blocked_id": a}]}, {"_id": 1}))


async def block_state(viewer_id: Optional[str], other_id: str) -> dict:
    if not viewer_id or viewer_id == other_id:
        return {"blocked_by_me": False, "blocked_me": False, "any": False}
    by_me = bool(await db.blocks.find_one({"blocker_id": viewer_id, "blocked_id": other_id}, {"_id": 1}))
    me = bool(await db.blocks.find_one({"blocker_id": other_id, "blocked_id": viewer_id}, {"_id": 1}))
    return {"blocked_by_me": by_me, "blocked_me": me, "any": by_me or me}


# ───────────────────────── seguimiento / insignias ─────────────────────────
async def follow_doc(follower_id: Optional[str], creator_id: Optional[str]) -> Optional[dict]:
    if not follower_id or not creator_id or follower_id == creator_id:
        return None
    return await db.follows.find_one({"follower_id": follower_id, "following_id": creator_id}, {"_id": 0, "created_at": 1})


async def following_ids(user_id: Optional[str]) -> set:
    if not user_id:
        return set()
    return {f["following_id"] async for f in db.follows.find({"follower_id": user_id}, {"_id": 0, "following_id": 1})}


async def _founder_cutoff(creator_id: str) -> Optional[str]:
    """created_at del seguidor nº FOUNDER_LIMIT: todo seguidor con created_at ≤ corte es fundador.
    Si el perfil aún no llega a 100 seguidores, todos sus seguidores actuales son fundadores (corte = «siempre»)."""
    rows = await db.follows.find({"following_id": creator_id}, {"_id": 0, "created_at": 1}).sort("created_at", 1).skip(FOUNDER_LIMIT - 1).limit(1).to_list(1)
    return rows[0]["created_at"] if rows else "~"


async def compute_topfans(creator_id: str, days: int = TOPFAN_WINDOW_DAYS, n: int = TOPFAN_N, persist: bool = True) -> dict:
    """Top fans: interacciones (likes + comentarios + respuestas) con el contenido del creador en los últimos `days` días (30 = insignia; 7 = franja semanal)."""
    since = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()
    scores: dict = {}
    post_ids = [p["id"] async for p in db.posts.find({"user_id": creator_id, "is_deleted": {"$ne": True}}, {"_id": 0, "id": 1})]
    card_ids = [c["id"] async for c in db.cards.find({"user_id": creator_id}, {"_id": 0, "id": 1})]
    if post_ids:
        async for lk in db.likes.find({"target_type": "post", "target_id": {"$in": post_ids}, "created_at": {"$gte": since}}, {"_id": 0, "user_id": 1}):
            scores[lk["user_id"]] = scores.get(lk["user_id"], 0) + 1
    async for c in db.comments.find({"user_id": {"$ne": creator_id}, "created_at": {"$gte": since}, "status": {"$nin": ["removed", "hidden", "held"]},
                                     "$or": [{"target_type": "post", "target_id": {"$in": post_ids or ["-"]}}, {"post_id": {"$in": post_ids or ["-"]}}, {"target_type": "card", "target_id": {"$in": card_ids or ["-"]}}]},
                                    {"_id": 0, "user_id": 1}):
        scores[c["user_id"]] = scores.get(c["user_id"], 0) + 2
    scores.pop(creator_id, None)
    blocked = await blocked_ids(creator_id)
    for b in blocked:
        scores.pop(b, None)
    top = sorted(scores.items(), key=lambda kv: -kv[1])[:n]
    doc = {"creator_id": creator_id, "days": days, "fans": [{"user_id": u, "score": s} for u, s in top if s > 0], "computed_at": now_iso()}
    if persist:
        await db.community_topfans.update_one({"creator_id": creator_id}, {"$set": doc}, upsert=True)
    return doc


WEEKLY_CACHE_MINUTES = 30


async def weekly_topfans(creator_id: str) -> dict:
    """«Top fans de la semana»: top 3 de los últimos 7 días, cacheado 30 min (community_topfans_week)."""
    doc = await db.community_topfans_week.find_one({"creator_id": creator_id}, {"_id": 0})
    fresh = doc and (_parse(doc.get("computed_at")) or datetime.min.replace(tzinfo=timezone.utc)) > datetime.now(timezone.utc) - timedelta(minutes=WEEKLY_CACHE_MINUTES)
    if not fresh:
        doc = await compute_topfans(creator_id, days=7, n=3, persist=False)
        await db.community_topfans_week.update_one({"creator_id": creator_id}, {"$set": doc}, upsert=True)
    return doc


async def topfan_ids(creator_id: str) -> set:
    doc = await db.community_topfans.find_one({"creator_id": creator_id}, {"_id": 0})
    stale = not doc or (_parse(doc.get("computed_at")) or datetime.min.replace(tzinfo=timezone.utc)) < datetime.now(timezone.utc) - timedelta(days=TOPFAN_STALE_DAYS)
    if stale:
        doc = await compute_topfans(creator_id)
    return {f["user_id"] for f in (doc or {}).get("fans", [])}


async def recompute_all_topfans(limit: int = 2000) -> int:
    creators = await db.follows.distinct("following_id")
    n = 0
    for cid in creators[:limit]:
        await compute_topfans(cid)
        n += 1
    return n


async def badges_for(creator_id: Optional[str], user_ids: Iterable[str], viewer_id: Optional[str] = None) -> dict:
    """Insignias de cada `user_id` respecto al `creator_id` (fundador / fiel / top fan) + marca «cercano» (el autor del contenido lo tiene en Amigos cercanos)
    + «cercano del espectador» (user está en los cercanos del viewer). Calculado en servidor."""
    ids = [u for u in set(user_ids) if u]
    out = {u: [] for u in ids}
    if not ids:
        return out
    if creator_id:
        cutoff = await _founder_cutoff(creator_id)
        loyal_before = (datetime.now(timezone.utc) - timedelta(days=LOYAL_DAYS)).isoformat()
        async for f in db.follows.find({"following_id": creator_id, "follower_id": {"$in": ids}}, {"_id": 0, "follower_id": 1, "created_at": 1}):
            u, ca = f["follower_id"], f.get("created_at") or ""
            if cutoff and ca <= cutoff:
                out[u].append("founder")
            if ca and ca <= loyal_before:
                out[u].append("loyal")
        for u in (await topfan_ids(creator_id)) & set(ids):
            out[u].append("topfan")
        async for cf in db.close_friends.find({"owner_id": creator_id, "friend_id": {"$in": ids}}, {"_id": 0, "friend_id": 1}):
            out[cf["friend_id"]].append("close_friend")
    if viewer_id:
        async for cf in db.close_friends.find({"owner_id": viewer_id, "friend_id": {"$in": ids}}, {"_id": 0, "friend_id": 1}):
            if "close_friend" not in out[cf["friend_id"]]:
                out[cf["friend_id"]].append("my_close_friend")
    return out


async def follow_relationship(viewer_id: Optional[str], profile_id: str) -> dict:
    """Antigüedad en ambos sentidos para el aviso «Te sigue desde hace 1 año» / «Lo sigues desde hace 1 año»."""
    def _age(doc):
        d = _parse((doc or {}).get("created_at"))
        if not d:
            return None
        days = (datetime.now(timezone.utc) - d).days
        return {"since": doc["created_at"], "days": days, "years": days // 365}
    return {"i_follow": _age(await follow_doc(viewer_id, profile_id)), "follows_me": _age(await follow_doc(profile_id, viewer_id))}


# ───────────────────────── amigos cercanos ─────────────────────────
async def close_friends(owner_id: str) -> list:
    ids = [c["friend_id"] async for c in db.close_friends.find({"owner_id": owner_id}, {"_id": 0, "friend_id": 1})]
    users = {u["id"]: u async for u in db.users.find({"id": {"$in": ids}}, {"_id": 0, "id": 1, "name": 1, "username": 1, "avatar_url": 1})}
    return [users[i] for i in ids if i in users]


async def set_close_friend(owner_id: str, friend_id: str, on: bool) -> bool:
    if owner_id == friend_id:
        raise ValueError("No puedes agregarte a ti mismo")
    if on:
        await db.close_friends.update_one({"owner_id": owner_id, "friend_id": friend_id}, {"$setOnInsert": {"id": str(uuid.uuid4()), "created_at": now_iso()}}, upsert=True)
        return True
    await db.close_friends.delete_one({"owner_id": owner_id, "friend_id": friend_id})
    return False


# ───────────────────────── moderación: ajustes, filtro, límites, suspensión ─────────────────────────
async def mod_settings() -> dict:
    doc = await db.moderation_settings.find_one({"key": "community"}, {"_id": 0}) or {}
    return {"banned_words": doc.get("banned_words", MOD_DEFAULTS["banned_words"]), "limits": {**MOD_DEFAULTS["limits"], **(doc.get("limits") or {})}, "updated_at": doc.get("updated_at"), "updated_by": doc.get("updated_by")}


async def save_mod_settings(admin_id: str, banned_words: Optional[list] = None, limits: Optional[dict] = None) -> dict:
    upd = {"updated_at": now_iso(), "updated_by": admin_id}
    if banned_words is not None:
        upd["banned_words"] = sorted({w.strip().lower() for w in banned_words if w and w.strip()})
    if limits:
        cur = (await mod_settings())["limits"]
        upd["limits"] = {**cur, **{k: v for k, v in limits.items() if k in cur}}
    await db.moderation_settings.update_one({"key": "community"}, {"$set": upd, "$setOnInsert": {"key": "community"}}, upsert=True)
    await db.moderation_actions.insert_one({"id": str(uuid.uuid4()), "moderator_id": admin_id, "target_user_id": None, "action": "update_settings", "reason": "community settings", "content_type": "settings", "content_id": "community", "report_ids": [], "source": "community", "created_at": now_iso(), "changes": {k: v for k, v in upd.items() if k in ("banned_words", "limits")}})
    return await mod_settings()


def banned_hits(text: str, words: list) -> list:
    low = (text or "").lower()
    return [w for w in words if w and (re.search(rf"(^|[^a-záéíóúñ0-9]){re.escape(w)}([^a-záéíóúñ0-9]|$)", low) if " " not in w else w in low)]


LINK_RX = re.compile(r"(https?://|www\.|[a-z0-9-]+\.(com|net|org|co|io|app|me|ly|link)\b)", re.I)


async def comment_ban(user_id: str) -> Optional[dict]:
    u = await db.users.find_one({"id": user_id}, {"_id": 0, "comment_ban_until": 1, "comment_banned": 1, "comment_ban_reason": 1})
    if not u:
        return None
    if u.get("comment_banned"):
        return {"permanent": True, "reason": u.get("comment_ban_reason")}
    until = _parse(u.get("comment_ban_until"))
    if until and until > datetime.now(timezone.utc):
        return {"permanent": False, "until": u["comment_ban_until"], "reason": u.get("comment_ban_reason")}
    return None


async def spam_check(user: dict) -> tuple:
    """Devuelve (límite_por_minuto, es_cuenta_nueva, usados_último_minuto)."""
    lim = (await mod_settings())["limits"]
    created = _parse(user.get("created_at"))
    is_new = bool(created and created > datetime.now(timezone.utc) - timedelta(hours=int(lim["new_account_hours"])))
    per_min = int(lim["new_account_per_minute"] if is_new else lim["per_minute"])
    since = (datetime.now(timezone.utc) - timedelta(seconds=60)).isoformat()
    used = await db.comments.count_documents({"user_id": user["id"], "created_at": {"$gte": since}})
    return per_min, is_new, used, lim
