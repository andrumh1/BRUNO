"""Comunidades · Fase 1 (/api/community): insignias, amigos cercanos, relación de seguimiento, bloqueo mutuo,
ajustes de moderación del admin, comentarios retenidos y suspensión de comentarios."""
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from utils.database import db
from utils.security import get_current_user, get_current_user_optional
from models.user import User
from services.financial import is_admin, now_iso
from services import community as C
from services import comments as S

router = APIRouter(prefix="/community", tags=["community"])


def _admin(user: User):
    if not is_admin(user):
        raise HTTPException(status_code=403, detail="Solo administración")


# ───────────────────────── perfil: insignias + relación ─────────────────────────
@router.get("/profile/{user_id}")
async def profile_community(user_id: str, viewer: Optional[User] = Depends(get_current_user_optional)):
    """Insignias del espectador respecto a este perfil, antigüedad en ambos sentidos, bloqueo y cercanía."""
    vid = viewer.id if viewer else None
    blocked = await C.block_state(vid, user_id)
    badges = (await C.badges_for(user_id, [vid], vid)).get(vid, []) if vid else []
    rel = await C.follow_relationship(vid, user_id) if vid else {"i_follow": None, "follows_me": None}
    topfans = await C.topfan_ids(user_id)
    founders = await db.follows.count_documents({"following_id": user_id})
    i_am_close = bool(vid and await db.close_friends.find_one({"owner_id": user_id, "friend_id": vid}, {"_id": 1}))
    in_my_close = bool(vid and await db.close_friends.find_one({"owner_id": vid, "friend_id": user_id}, {"_id": 1}))
    return {"user_id": user_id, "viewer_badges": badges, "relationship": rel, "blocked": blocked, "top_fans": list(topfans), "followers_total": founders,
            "founder_slots_left": max(0, C.FOUNDER_LIMIT - founders), "i_am_close_friend": i_am_close, "in_my_close_friends": in_my_close}


@router.get("/badges/{creator_id}")
async def badges(creator_id: str, user_ids: str = "", viewer: Optional[User] = Depends(get_current_user_optional)):
    ids = [x for x in user_ids.split(",") if x]
    return await C.badges_for(creator_id, ids, viewer.id if viewer else None)


async def _fans_out(creator_id: str, doc: dict, viewer_id: Optional[str]) -> dict:
    ids = [f["user_id"] for f in doc.get("fans", [])]
    users = {u["id"]: u async for u in db.users.find({"id": {"$in": ids}}, {"_id": 0, "id": 1, "name": 1, "username": 1, "avatar_url": 1})}
    profiles = {p["user_id"]: p async for p in db.user_profiles.find({"user_id": {"$in": ids}}, {"_id": 0, "user_id": 1, "display_name": 1, "avatar_url": 1})}
    badges = await C.badges_for(creator_id, set(ids), viewer_id) if ids else {}
    fans = []
    for i, f in enumerate(doc.get("fans", [])):
        u, p = users.get(f["user_id"]) or {}, profiles.get(f["user_id"]) or {}
        fans.append({**f, "rank": i + 1, "user": {"id": f["user_id"], "name": p.get("display_name") or u.get("name") or "Usuario", "username": u.get("username"), "avatar_url": p.get("avatar_url") or u.get("avatar_url")}, "badges": badges.get(f["user_id"], [])})
    return {"creator_id": creator_id, "days": doc.get("days", 30), "computed_at": doc.get("computed_at"), "fans": fans}


@router.get("/top-fans/{creator_id}")
async def top_fans(creator_id: str, window: str = "month", user: Optional[User] = Depends(get_current_user_optional)):
    """Top fans del creador. `window=week` → «Top fans de la semana» (7 días, top 3, público para quien visite el perfil)."""
    if window == "week":
        return await _fans_out(creator_id, await C.weekly_topfans(creator_id), user.id if user else None)
    doc = await db.community_topfans.find_one({"creator_id": creator_id}, {"_id": 0})
    if not doc:
        doc = await C.compute_topfans(creator_id)
    return await _fans_out(creator_id, doc, user.id if user else None)


@router.post("/top-fans/recompute")
async def top_fans_recompute(user: User = Depends(get_current_user)):
    _admin(user)
    return {"recomputed": await C.recompute_all_topfans()}


# ───────────────────────── amigos cercanos ─────────────────────────
class CloseFriendIn(BaseModel):
    user_id: str
    on: bool = True


@router.get("/close-friends")
async def my_close_friends(user: User = Depends(get_current_user)):
    return {"items": await C.close_friends(user.id)}


@router.post("/close-friends")
async def set_close_friend(body: CloseFriendIn, user: User = Depends(get_current_user)):
    try:
        on = await C.set_close_friend(user.id, body.user_id, body.on)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return {"user_id": body.user_id, "close_friend": on}


# ───────────────────────── bloqueo (estado) ─────────────────────────
@router.get("/blocked")
async def my_blocked(user: User = Depends(get_current_user)):
    ids = [b["blocked_id"] async for b in db.blocks.find({"blocker_id": user.id}, {"_id": 0, "blocked_id": 1})]
    users = {u["id"]: u async for u in db.users.find({"id": {"$in": ids}}, {"_id": 0, "id": 1, "name": 1, "username": 1, "avatar_url": 1})}
    return {"items": [users[i] for i in ids if i in users]}


# ───────────────────────── admin: ajustes, retenidos, suspensión de comentarios ─────────────────────────
class SettingsIn(BaseModel):
    banned_words: Optional[list] = None
    limits: Optional[dict] = None


@router.get("/admin/settings")
async def admin_settings(user: User = Depends(get_current_user)):
    _admin(user)
    return await C.mod_settings()


@router.put("/admin/settings")
async def admin_settings_put(body: SettingsIn, user: User = Depends(get_current_user)):
    _admin(user)
    return await C.save_mod_settings(user.id, body.banned_words, body.limits)


@router.get("/admin/held-comments")
async def admin_held(limit: int = 100, user: User = Depends(get_current_user)):
    _admin(user)
    return {"items": await S.admin_held(min(limit, 500))}


class ReviewIn(BaseModel):
    approve: bool


@router.post("/admin/held-comments/{comment_id}/review")
async def admin_review(comment_id: str, body: ReviewIn, user: User = Depends(get_current_user)):
    _admin(user)
    res = await S.admin_review(user.id, comment_id, body.approve)
    await db.moderation_actions.insert_one({"id": str(uuid.uuid4()), "moderator_id": user.id, "target_user_id": None, "action": "approve_comment" if body.approve else "reject_comment", "reason": "held review", "content_type": "comment", "content_id": comment_id, "report_ids": [], "source": "community", "created_at": now_iso()})
    return res


class CommentBanIn(BaseModel):
    user_id: str
    duration: str = Field(..., pattern="^(24h|7d|permanent|lift)$")
    reason: str = Field("", max_length=300)


@router.post("/admin/comment-ban")
async def admin_comment_ban(body: CommentBanIn, user: User = Depends(get_current_user)):
    _admin(user)
    from datetime import datetime, timedelta, timezone  # noqa: PLC0415
    now = datetime.now(timezone.utc)
    if body.duration == "lift":
        upd = {"$set": {"comment_banned": False, "comment_ban_until": None, "comment_ban_reason": None}}
    elif body.duration == "permanent":
        upd = {"$set": {"comment_banned": True, "comment_ban_until": None, "comment_ban_reason": body.reason}}
    else:
        until = now + (timedelta(hours=24) if body.duration == "24h" else timedelta(days=7))
        upd = {"$set": {"comment_banned": False, "comment_ban_until": until.isoformat(), "comment_ban_reason": body.reason}}
    r = await db.users.update_one({"id": body.user_id}, upd)
    if not r.matched_count:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    await db.moderation_actions.insert_one({"id": str(uuid.uuid4()), "moderator_id": user.id, "target_user_id": body.user_id, "action": f"comment_ban_{body.duration}", "reason": body.reason, "content_type": "user", "content_id": body.user_id, "report_ids": [], "source": "community", "created_at": now_iso()})
    if body.duration != "lift":
        await db.notifications.insert_one({"id": str(uuid.uuid4()), "user_id": body.user_id, "actor_id": user.id, "type": "moderation", "message": "Moderación suspendió tu capacidad de comentar" + (" permanentemente." if body.duration == "permanent" else f" por {'24 horas' if body.duration == '24h' else '7 días'}."), "target_id": body.user_id, "target_type": "user", "url": "/terms", "is_read": False, "created_at": now_iso()})
    return {"ok": True, "user_id": body.user_id, "duration": body.duration, "ban": await C.comment_ban(body.user_id)}
