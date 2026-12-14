"""Motor único de comentarios de BRUNO (reels/videos, episodios de series, B-Cards públicas, productos del B-Mall,
publicaciones del Feed/perfil y eventos). Mismo modelo: target_type + target_id, un nivel de respuestas, me gusta,
editar/borrar lo propio, fijar UNO (autor del contenido), corazón del autor, comentario destacado, ocultar (autor),
retención por palabras prohibidas, límites anti-spam y bloqueos mutuos. Los comentarios legacy (post_id) se migran al modelo."""
import logging
import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import HTTPException

from utils.database import db
from services import community as C

logger = logging.getLogger("bruno.comments")

TARGETS = {
    # target_type: (colección, campo del dueño, filtro extra, url pública)
    "post": ("posts", "user_id", {"is_deleted": {"$ne": True}}, lambda d: f"/post/{d['id']}"),
    "card": ("cards", "user_id", {}, lambda d: f"/c/{d['id']}"),
    "product": ("marketplace_products", "seller_id", {}, lambda d: f"/mall/p/{d['id']}"),
    "event": ("events", "owner_id", {}, lambda d: f"/e/{d['id']}"),
}
ALIASES = {"reel": "post", "video": "post", "episode": "post", "series_episode": "post", "bcard": "card"}
PUBLIC_STATUSES = ["visible"]


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def norm_type(t: str) -> str:
    t = (t or "").lower()
    t = ALIASES.get(t, t)
    if t not in TARGETS:
        raise HTTPException(status_code=400, detail="Tipo de destino no válido")
    return t


async def resolve_target(target_type: str, target_id: str) -> dict:
    """Devuelve {type, id, owner_id, url, title}. 404 si no existe."""
    t = norm_type(target_type)
    coll, owner_field, extra, url_fn = TARGETS[t]
    doc = await db[coll].find_one({"id": target_id, **extra}, {"_id": 0, "id": 1, owner_field: 1, "title": 1, "content": 1, "name": 1, "user_id": 1, "visibility": 1, "is_public": 1, "status": 1, "group_id": 1})
    if not doc:
        raise HTTPException(status_code=404, detail="Contenido no encontrado")
    owner = doc.get(owner_field) or doc.get("user_id")
    title = (doc.get("title") or doc.get("name") or (doc.get("content") or "")[:60] or t)
    return {"type": t, "id": target_id, "owner_id": owner, "url": url_fn(doc), "title": title, "doc": doc}


async def assert_can_view(tgt: dict, viewer_id: Optional[str]):
    """Quien no puede ver el contenido tampoco ve ni escribe sus comentarios: posts de grupo → miembros; «solo seguidores» → seguidores."""
    if tgt["type"] != "post" or viewer_id == tgt["owner_id"]:
        return
    doc = tgt["doc"]
    if doc.get("group_id"):
        from services import groups as GS  # noqa: PLC0415
        if not await GS.is_member(doc["group_id"], viewer_id):
            raise HTTPException(status_code=403, detail={"code": "group_members_only", "message": "Solo los miembros del grupo pueden ver esta publicación"})
    elif (doc.get("visibility") or "public") == "followers":
        if not (viewer_id and await db.follows.find_one({"follower_id": viewer_id, "following_id": tgt["owner_id"]}, {"_id": 1})):
            raise HTTPException(status_code=403, detail="Esta publicación no está disponible")
    elif (doc.get("visibility") or "public") == "private":
        raise HTTPException(status_code=403, detail="Esta publicación no está disponible")


REACTIONS = ("like", "love", "laugh", "wow", "sad", "angry", "fire")


def _target_query(t: str, target_id: str) -> dict:
    if t == "post":  # legacy: comentarios antiguos solo con post_id
        return {"$or": [{"target_type": "post", "target_id": target_id}, {"target_type": {"$exists": False}, "post_id": target_id}]}
    return {"target_type": t, "target_id": target_id}


async def migrate_legacy() -> int:
    """Comentarios antiguos (solo post_id) → modelo unificado. Idempotente; no se pierde ninguno."""
    r = await db.comments.update_many({"target_type": {"$exists": False}, "post_id": {"$exists": True}}, [{"$set": {"target_type": "post", "target_id": "$post_id", "status": {"$ifNull": ["$status", "visible"]}}}])
    r2 = await db.comments.update_many({"status": {"$exists": False}}, {"$set": {"status": "visible"}})
    return int(r.modified_count + r2.modified_count)


async def _users_map(ids: set) -> dict:
    ids = [i for i in ids if i]
    if not ids:
        return {}
    users = {u["id"]: u async for u in db.users.find({"id": {"$in": ids}}, {"_id": 0, "id": 1, "name": 1, "username": 1, "avatar_url": 1, "email": 1})}
    profiles = {p["user_id"]: p async for p in db.user_profiles.find({"user_id": {"$in": ids}}, {"_id": 0, "user_id": 1, "display_name": 1, "avatar_url": 1})}
    out = {}
    for i in ids:
        u, p = users.get(i) or {}, profiles.get(i) or {}
        name = u.get("name") or (u.get("email") or "Usuario").split("@")[0]
        out[i] = {"id": i, "username": name, "handle": u.get("username"), "display_name": p.get("display_name") or name, "avatar_url": p.get("avatar_url") or u.get("avatar_url")}
    return out


def _public(c: dict, viewer_id: Optional[str], liked: set, users: dict, badges: dict, owner_id: Optional[str]) -> dict:
    status = c.get("status") or "visible"
    content = c.get("content") or ""
    if status == "removed":
        content = ""
    return {
        "id": c["id"], "target_type": c.get("target_type"), "target_id": c.get("target_id") or c.get("post_id"), "post_id": c.get("post_id"),
        "parent_id": c.get("parent_id"), "user_id": c["user_id"], "content": content, "likes_count": int(c.get("likes_count") or 0),
        "replies_count": int(c.get("replies_count") or 0), "is_edited": bool(c.get("is_edited")), "created_at": c.get("created_at"), "updated_at": c.get("updated_at"),
        "pinned": bool(c.get("pinned")), "featured": bool(c.get("featured")), "author_heart": bool(c.get("author_heart")), "status": status,
        "held_reason": c.get("held_reason") if c["user_id"] == viewer_id else None, "is_owner_comment": c["user_id"] == owner_id,
        "liked": c["id"] in liked, "my_reaction": liked.get(c["id"]) if isinstance(liked, dict) else None, "reactions": c.get("reactions") or {},
        "mentions": c.get("mentions") or [], "mentions_map": c.get("mentions_map") or {},
        "user": users.get(c["user_id"]) or {"id": c["user_id"], "username": "Usuario", "display_name": "Usuario"}, "badges": badges.get(c["user_id"], []),
        "can_edit": c["user_id"] == viewer_id, "can_delete": viewer_id is not None and (c["user_id"] == viewer_id or viewer_id == owner_id),
        "can_moderate": viewer_id is not None and viewer_id == owner_id,
    }


def _visible_filter(viewer_id: Optional[str], owner_id: Optional[str], blocked: set) -> dict:
    """Visible: públicos; «held»: sólo su autor (marcado «En revisión»); «hidden»/«removed»: sólo el dueño del contenido ve los hidden."""
    ors = [{"status": {"$in": PUBLIC_STATUSES}}, {"status": {"$exists": False}}]
    if viewer_id:
        ors.append({"status": "held", "user_id": viewer_id})
        if viewer_id == owner_id:
            ors.append({"status": "hidden"})
    q = {"$or": ors}
    if blocked:
        q["user_id"] = {"$nin": list(blocked)}
    return q


async def _liked_map(viewer_id: Optional[str], ids: list) -> dict:
    if not viewer_id or not ids:
        return {}
    return {lk["comment_id"]: lk.get("reaction_type") or "love" async for lk in db.comment_likes.find({"user_id": viewer_id, "comment_id": {"$in": ids}}, {"_id": 0, "comment_id": 1, "reaction_type": 1})}


async def list_comments(target_type: str, target_id: str, viewer_id: Optional[str], skip: int = 0, limit: int = 50, replies_per: int = 3) -> dict:
    tgt = await resolve_target(target_type, target_id)
    await assert_can_view(tgt, viewer_id)
    blocked = await C.blocked_ids(viewer_id)
    vis = _visible_filter(viewer_id, tgt["owner_id"], blocked)
    base = {"$and": [_target_query(tgt["type"], target_id), {"parent_id": None}, vis]}
    total = await db.comments.count_documents({"$and": [_target_query(tgt["type"], target_id), {"$or": [{"status": {"$in": PUBLIC_STATUSES}}, {"status": {"$exists": False}}]}]})
    rows = await db.comments.find(base, {"_id": 0}).sort([("pinned", -1), ("featured", -1), ("created_at", -1)]).skip(skip).limit(limit).to_list(limit)
    ids = [r["id"] for r in rows]
    replies: dict = {}
    if ids:
        async for r in db.comments.find({"$and": [{"parent_id": {"$in": ids}}, vis]}, {"_id": 0}).sort("created_at", 1):
            replies.setdefault(r["parent_id"], []).append(r)
    all_rows = rows + [x for v in replies.values() for x in v]
    uids = {r["user_id"] for r in all_rows}
    users = await _users_map(uids)
    badges = await C.badges_for(tgt["owner_id"], uids, viewer_id)
    liked = await _liked_map(viewer_id, [r["id"] for r in all_rows])
    out = []
    for r in rows:
        item = _public(r, viewer_id, liked, users, badges, tgt["owner_id"])
        reps = replies.get(r["id"], [])
        item["replies"] = [_public(x, viewer_id, liked, users, badges, tgt["owner_id"]) for x in reps[:replies_per]]
        item["replies_total"] = len(reps)
        out.append(item)
    return {"target_type": tgt["type"], "target_id": target_id, "owner_id": tgt["owner_id"], "total": total, "items": out, "has_more": skip + len(rows) < await db.comments.count_documents(base)}


async def list_replies(comment_id: str, viewer_id: Optional[str]) -> list:
    parent = await db.comments.find_one({"id": comment_id}, {"_id": 0})
    if not parent:
        raise HTTPException(status_code=404, detail="Comentario no encontrado")
    tgt = await resolve_target(parent.get("target_type") or "post", parent.get("target_id") or parent.get("post_id"))
    blocked = await C.blocked_ids(viewer_id)
    rows = await db.comments.find({"$and": [{"parent_id": comment_id}, _visible_filter(viewer_id, tgt["owner_id"], blocked)]}, {"_id": 0}).sort("created_at", 1).to_list(500)
    uids = {r["user_id"] for r in rows}
    users = await _users_map(uids)
    badges = await C.badges_for(tgt["owner_id"], uids, viewer_id)
    liked = await _liked_map(viewer_id, [r["id"] for r in rows])
    return [_public(r, viewer_id, liked, users, badges, tgt["owner_id"]) for r in rows]


async def _notify(user_id: str, actor: dict, ntype: str, target_id: str, target_type: str, message: str, url: str):
    if not user_id or user_id == actor["id"]:
        return
    try:
        from routers.posts_feed import _push_notification  # noqa: PLC0415
        doc = await _push_notification(user_id=user_id, actor_id=actor["id"], ntype=ntype, target_id=target_id, target_type=target_type, message=message)
        await db.notifications.update_one({"id": doc["id"]}, {"$set": {"url": url}})
    except Exception as e:  # noqa: BLE001
        logger.warning(f"comment notify failed: {e}")


def _deep_link(tgt: dict, comment_id: str) -> str:
    sep = "&" if "?" in tgt["url"] else "?"
    return f"{tgt['url']}{sep}comment={comment_id}"


async def create_comment(user: dict, target_type: str, target_id: str, content: str, parent_id: Optional[str] = None, mentions: Optional[list] = None, mentions_map: Optional[dict] = None) -> dict:
    content = (content or "").strip()
    if not content:
        raise HTTPException(status_code=400, detail="Escribe algo para comentar")
    if len(content) > 2000:
        raise HTTPException(status_code=400, detail="Máximo 2000 caracteres")
    tgt = await resolve_target(target_type, target_id)
    await assert_can_view(tgt, user["id"])
    # bloqueo mutuo: nadie comenta en el espacio de quien lo bloqueó (ni al revés)
    if await C.is_blocked_between(user["id"], tgt["owner_id"]):
        raise HTTPException(status_code=403, detail="No puedes comentar en este contenido")
    ban = await C.comment_ban(user["id"])
    if ban:
        raise HTTPException(status_code=403, detail={"code": "comments_suspended", "message": "Tu capacidad de comentar está suspendida" + (" permanentemente." if ban["permanent"] else f" hasta {ban['until'][:16].replace('T', ' ')} UTC."), **ban})
    per_min, is_new, used, lim = await C.spam_check(user)
    if used >= per_min:
        raise HTTPException(status_code=429, detail={"code": "comment_rate_limit", "message": f"Vas muy rápido: máximo {per_min} comentarios por minuto" + (" en cuentas nuevas" if is_new else "") + ". Espera un momento."})
    if is_new and not lim.get("new_account_links", False) and C.LINK_RX.search(content):
        raise HTTPException(status_code=400, detail={"code": "links_not_allowed", "message": "Las cuentas con menos de 24 h no pueden publicar enlaces en comentarios."})
    parent = None
    if parent_id:
        parent = await db.comments.find_one({"id": parent_id}, {"_id": 0})
        if not parent or (parent.get("target_id") or parent.get("post_id")) != target_id:
            raise HTTPException(status_code=404, detail="Comentario padre no encontrado")
        if parent.get("parent_id"):  # un solo nivel de respuestas
            parent_id = parent["parent_id"]
            parent = await db.comments.find_one({"id": parent_id}, {"_id": 0}) or parent
        if await C.is_blocked_between(user["id"], parent["user_id"]):
            raise HTTPException(status_code=403, detail="No puedes responder a este usuario")
    settings = await C.mod_settings()
    hits = C.banned_hits(content, settings["banned_words"])
    status = "held" if hits else "visible"
    doc = {"id": str(uuid.uuid4()), "user_id": user["id"], "target_type": tgt["type"], "target_id": target_id, "post_id": target_id if tgt["type"] == "post" else None,
           "parent_id": parent_id, "content": content, "likes_count": 0, "replies_count": 0, "is_edited": False, "pinned": False, "featured": False, "author_heart": False,
           "status": status, "held_reason": ("banned_words:" + ",".join(hits)) if hits else None, "mentions": mentions or [], "mentions_map": mentions_map or {},
           "created_at": now_iso(), "updated_at": now_iso()}
    await db.comments.insert_one(dict(doc))
    if status == "visible":
        if tgt["type"] == "post":
            await db.posts.update_one({"id": target_id}, {"$inc": {"comments_count": 1}})
            try:
                from utils import search_sync  # noqa: PLC0415
                await search_sync.index_comment(doc, tgt["doc"])
            except Exception:  # noqa: BLE001
                pass
        else:
            await db[TARGETS[tgt["type"]][0]].update_one({"id": target_id}, {"$inc": {"comments_count": 1}})
        if parent_id:
            await db.comments.update_one({"id": parent_id}, {"$inc": {"replies_count": 1}})
        try:  # racha + Octo Plata al dueño (misma lógica existente; sólo posts, como hasta ahora)
            from services import octo as O  # noqa: PLC0415
            await O.touch_streak(user["id"])
            if tgt["type"] == "post" and tgt["owner_id"] and tgt["owner_id"] != user["id"]:
                await O.earn(tgt["owner_id"], "comment_received", idem=f"comment:{doc['id']}", ref={"video_id": target_id, "comment_id": doc["id"], "from_user_id": user["id"]})
        except Exception as e:  # noqa: BLE001
            logger.warning(f"octo comment credit failed: {e}")
        if tgt.get("owner_id") and tgt["owner_id"] != user["id"]:
            try:  # Puntos (una vez por comentario, con tope diario)
                from routers.points import award_points  # noqa: PLC0415
                await award_points(tgt["owner_id"], "receive_comment", ref=f"comment:{doc['id']}")
            except Exception:  # noqa: BLE001
                pass

        name = user.get("name") or "Alguien"
        preview = content[:80]
        link = _deep_link(tgt, doc["id"])
        notified = {user["id"]}
        if parent and parent["user_id"] not in notified:
            notified.add(parent["user_id"])
            await _notify(parent["user_id"], user, "reply", doc["id"], "comment", f"{name} respondió a tu comentario: “{preview}”", link)
        if tgt["owner_id"] and tgt["owner_id"] not in notified:
            notified.add(tgt["owner_id"])
            await _notify(tgt["owner_id"], user, "comment", doc["id"], "comment", f"{name} comentó «{tgt['title']}»: “{preview}”", link)
        for mid in (mentions or []):
            if mid not in notified:
                notified.add(mid)
                await _notify(mid, user, "mention", doc["id"], "comment", f"{name} te mencionó en un comentario: “{preview}”", link)
    else:
        await db.moderation_flags.insert_one({"id": str(uuid.uuid4()), "kind": "held_comment", "comment_id": doc["id"], "user_id": user["id"], "target_type": tgt["type"], "target_id": target_id, "hits": hits, "status": "pending", "severity_score": 2, "created_at": now_iso()})
    users = await _users_map({user["id"]})
    badges = await C.badges_for(tgt["owner_id"], {user["id"]}, user["id"])
    out = _public(doc, user["id"], set(), users, badges, tgt["owner_id"])
    out["replies"], out["replies_total"] = [], 0
    out["comments_count"] = await public_count(tgt["type"], target_id)
    return out


async def public_count(t: str, target_id: str) -> int:
    return await db.comments.count_documents({"$and": [_target_query(t, target_id), {"$or": [{"status": {"$in": PUBLIC_STATUSES}}, {"status": {"$exists": False}}]}]})


async def _get_with_target(comment_id: str) -> tuple:
    c = await db.comments.find_one({"id": comment_id}, {"_id": 0})
    if not c:
        raise HTTPException(status_code=404, detail="Comentario no encontrado")
    tgt = await resolve_target(c.get("target_type") or "post", c.get("target_id") or c.get("post_id"))
    return c, tgt


async def edit_comment(user_id: str, comment_id: str, content: str) -> dict:
    c, tgt = await _get_with_target(comment_id)
    if c["user_id"] != user_id:
        raise HTTPException(status_code=403, detail="Solo puedes editar tus comentarios")
    content = (content or "").strip()
    if not content:
        raise HTTPException(status_code=400, detail="El comentario no puede quedar vacío")
    hits = C.banned_hits(content, (await C.mod_settings())["banned_words"])
    upd = {"content": content, "is_edited": True, "updated_at": now_iso()}
    if hits:
        upd["status"], upd["held_reason"] = "held", "banned_words:" + ",".join(hits)
    await db.comments.update_one({"id": comment_id}, {"$set": upd})
    return {"ok": True, "status": upd.get("status", c.get("status", "visible"))}


async def _recount(tgt: dict):
    n = await public_count(tgt["type"], tgt["id"])
    await db[TARGETS[tgt["type"]][0]].update_one({"id": tgt["id"]}, {"$set": {"comments_count": n}})
    return n


async def delete_comment(user_id: str, comment_id: str, by_admin: bool = False) -> dict:
    c, tgt = await _get_with_target(comment_id)
    if not by_admin and c["user_id"] != user_id and tgt["owner_id"] != user_id:
        raise HTTPException(status_code=403, detail="No puedes borrar este comentario")
    was_public = (c.get("status") or "visible") == "visible"
    await db.comments.update_one({"id": comment_id}, {"$set": {"status": "removed", "removed_at": now_iso(), "removed_by": user_id, "content_removed": c.get("content")}})
    await db.comments.update_many({"parent_id": comment_id, "status": {"$ne": "removed"}}, {"$set": {"status": "removed", "removed_at": now_iso(), "removed_by": user_id}})
    if was_public and c.get("parent_id"):
        await db.comments.update_one({"id": c["parent_id"]}, {"$inc": {"replies_count": -1}})
    n = await _recount(tgt)
    try:
        from utils import search_sync  # noqa: PLC0415
        await search_sync.remove_comment(comment_id)
    except Exception:  # noqa: BLE001
        pass
    return {"ok": True, "comments_count": n}


async def _reaction_counts(comment_id: str) -> dict:
    counts = {r["_id"]: int(r["n"]) async for r in db.comment_likes.aggregate([{"$match": {"comment_id": comment_id}}, {"$group": {"_id": {"$ifNull": ["$reaction_type", "love"]}, "n": {"$sum": 1}}}])}
    total = sum(counts.values())
    await db.comments.update_one({"id": comment_id}, {"$set": {"likes_count": total, "reactions": counts}})
    return {"likes_count": total, "reactions": counts}


async def react(user: dict, comment_id: str, reaction: str = "love") -> dict:
    """Una reacción por persona y comentario (la misma paleta que los posts). Repetir la misma la quita; otra distinta la sustituye."""
    if reaction not in REACTIONS:
        raise HTTPException(status_code=400, detail="Reacción no válida")
    c = await db.comments.find_one({"id": comment_id}, {"_id": 0, "id": 1, "user_id": 1, "status": 1, "target_type": 1, "target_id": 1, "post_id": 1})
    if not c or c.get("status") in ("removed", "held"):
        raise HTTPException(status_code=404, detail="Comentario no encontrado")
    if await C.is_blocked_between(user["id"], c["user_id"]):
        raise HTTPException(status_code=403, detail="No disponible")
    tgt = await resolve_target(c.get("target_type") or "post", c.get("target_id") or c.get("post_id"))
    await assert_can_view(tgt, user["id"])
    existing = await db.comment_likes.find_one({"comment_id": comment_id, "user_id": user["id"]}, {"_id": 0, "reaction_type": 1})
    if existing and (existing.get("reaction_type") or "love") == reaction:
        await db.comment_likes.delete_one({"comment_id": comment_id, "user_id": user["id"]})
        mine = None
    else:
        await db.comment_likes.update_one({"comment_id": comment_id, "user_id": user["id"]}, {"$set": {"reaction_type": reaction, "updated_at": now_iso()}, "$setOnInsert": {"id": str(uuid.uuid4()), "comment_id": comment_id, "user_id": user["id"], "created_at": now_iso()}}, upsert=True)
        mine = reaction
        if not existing and c["user_id"] != user["id"]:
            emoji = {"like": "👍", "love": "❤️", "laugh": "😂", "wow": "😮", "sad": "😢", "angry": "😡", "fire": "🔥"}[reaction]
            await _notify(c["user_id"], user, "comment_reaction", comment_id, "comment", f"{user.get('name') or 'Alguien'} reaccionó {emoji} a tu comentario", _deep_link(tgt, comment_id))
    counts = await _reaction_counts(comment_id)
    return {"liked": mine is not None, "my_reaction": mine, **counts}


async def toggle_like(user: dict, comment_id: str) -> dict:
    """Compat: el toque corto es el corazón (love)."""
    return await react(user, comment_id, "love")


async def owner_action(user: dict, comment_id: str, action: str) -> dict:
    """Acciones del autor del contenido: pin/unpin (uno por destino), heart, feature (uno por destino), hide/unhide."""
    c, tgt = await _get_with_target(comment_id)
    if tgt["owner_id"] != user["id"]:
        raise HTTPException(status_code=403, detail="Solo el autor del contenido puede hacer esto")
    tq = _target_query(tgt["type"], tgt["id"])
    link = _deep_link(tgt, comment_id)
    name = user.get("name") or "El autor"
    if action == "pin":
        await db.comments.update_many({"$and": [tq, {"pinned": True}]}, {"$set": {"pinned": False}})
        await db.comments.update_one({"id": comment_id}, {"$set": {"pinned": True, "pinned_at": now_iso()}})
        await _notify(c["user_id"], user, "comment_pinned", comment_id, "comment", f"{name} fijó tu comentario en «{tgt['title']}»", link)
    elif action == "unpin":
        await db.comments.update_one({"id": comment_id}, {"$set": {"pinned": False}})
    elif action == "heart":
        on = not bool(c.get("author_heart"))
        await db.comments.update_one({"id": comment_id}, {"$set": {"author_heart": on}})
        if on:
            await _notify(c["user_id"], user, "comment_hearted", comment_id, "comment", f"A {name} le encantó tu comentario en «{tgt['title']}»", link)
        return {"ok": True, "author_heart": on}
    elif action == "feature":
        on = not bool(c.get("featured"))
        if on:
            await db.comments.update_many({"$and": [tq, {"featured": True}]}, {"$set": {"featured": False}})
        await db.comments.update_one({"id": comment_id}, {"$set": {"featured": on}})
        if on:
            await _notify(c["user_id"], user, "comment_featured", comment_id, "comment", f"{name} destacó tu comentario en «{tgt['title']}»", link)
        return {"ok": True, "featured": on}
    elif action in ("hide", "unhide"):
        new_status = "hidden" if action == "hide" else "visible"
        if (c.get("status") or "visible") not in ("visible", "hidden"):
            raise HTTPException(status_code=400, detail="Este comentario no se puede ocultar/mostrar")
        await db.comments.update_one({"id": comment_id}, {"$set": {"status": new_status, "hidden_by": user["id"] if action == "hide" else None, "hidden_at": now_iso() if action == "hide" else None}})
        return {"ok": True, "status": new_status, "comments_count": await _recount(tgt)}
    else:
        raise HTTPException(status_code=400, detail="Acción no válida")
    return {"ok": True}


# ───────────────────────── administración: retenidos y ocultar ─────────────────────────
async def admin_held(limit: int = 100) -> list:
    rows = await db.comments.find({"status": "held"}, {"_id": 0}).sort("created_at", -1).limit(limit).to_list(limit)
    users = await _users_map({r["user_id"] for r in rows})
    return [{**r, "user": users.get(r["user_id"])} for r in rows]


async def admin_review(admin_id: str, comment_id: str, approve: bool) -> dict:
    c = await db.comments.find_one({"id": comment_id}, {"_id": 0})
    if not c:
        raise HTTPException(status_code=404, detail="Comentario no encontrado")
    tgt = await resolve_target(c.get("target_type") or "post", c.get("target_id") or c.get("post_id"))
    if approve:
        await db.comments.update_one({"id": comment_id}, {"$set": {"status": "visible", "reviewed_by": admin_id, "reviewed_at": now_iso()}})
        if c.get("parent_id"):
            await db.comments.update_one({"id": c["parent_id"]}, {"$inc": {"replies_count": 1}})
    else:
        await db.comments.update_one({"id": comment_id}, {"$set": {"status": "removed", "removed_by": admin_id, "removed_at": now_iso(), "reviewed_by": admin_id, "reviewed_at": now_iso()}})
    await db.moderation_flags.update_many({"comment_id": comment_id}, {"$set": {"status": "approved" if approve else "rejected", "reviewed_by": admin_id, "reviewed_at": now_iso()}})
    n = await _recount(tgt)
    return {"ok": True, "status": "visible" if approve else "removed", "comments_count": n}


async def admin_hide(admin_id: str, comment_id: str) -> dict:
    c = await db.comments.find_one({"id": comment_id}, {"_id": 0})
    if not c:
        raise HTTPException(status_code=404, detail="Comentario no encontrado")
    tgt = await resolve_target(c.get("target_type") or "post", c.get("target_id") or c.get("post_id"))
    await db.comments.update_one({"id": comment_id}, {"$set": {"status": "removed", "removed_by_moderation": True, "removed_by": admin_id, "removed_at": now_iso()}})
    return {"ok": True, "comments_count": await _recount(tgt), "author_id": c["user_id"]}
