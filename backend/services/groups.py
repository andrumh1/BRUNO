"""Grupos (Comunidades Fase 2): grupos del creador con página propia, miembros y publicaciones solo para el grupo.
Reglas (editables por admin en los ajustes de comunidad): crear requiere ≥ groups_min_followers (100) y máximo groups_max_per_user (5) grupos propios.
Entrada por grupo: `join_mode` = open (se une al instante) | approval (solicitud que aprueba el creador)."""
import logging
import re
import uuid
from typing import Optional

from fastapi import HTTPException

from utils.database import db
from services import community as C
from services.community import now_iso

logger = logging.getLogger(__name__)

JOIN_MODES = ("open", "approval")
GROUP_DEFAULTS = {"groups_min_followers": 100, "groups_max_per_user": 5}


async def ensure_indexes():
    await db.groups.create_index("id", unique=True)
    await db.groups.create_index([("owner_id", 1), ("status", 1)])
    await db.group_members.create_index([("group_id", 1), ("user_id", 1)], unique=True)
    await db.group_members.create_index([("user_id", 1), ("status", 1)])
    await db.posts.create_index([("group_id", 1), ("created_at", -1)], sparse=True)


async def settings() -> dict:
    lim = (await C.mod_settings())["limits"]
    return {k: int(lim.get(k, v)) for k, v in GROUP_DEFAULTS.items()}


def _slug(name: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", (name or "").lower()).strip("-")
    return s[:40] or "grupo"


def public(g: dict, me: Optional[dict] = None) -> dict:
    return {"id": g["id"], "name": g["name"], "slug": g.get("slug"), "description": g.get("description") or "", "cover_url": g.get("cover_url"), "owner_id": g["owner_id"],
            "join_mode": g.get("join_mode") or "open", "members_count": int(g.get("members_count") or 0), "posts_count": int(g.get("posts_count") or 0),
            "pending_count": int(g.get("pending_count") or 0), "created_at": g.get("created_at"), "status": g.get("status") or "active",
            "my_status": (me or {}).get("status"), "my_role": (me or {}).get("role"), "url": f"/g/{g['id']}"}


async def get_group(gid: str) -> dict:
    g = await db.groups.find_one({"id": gid, "status": {"$ne": "deleted"}}, {"_id": 0})
    if not g:
        raise HTTPException(status_code=404, detail="Grupo no encontrado")
    return g


async def membership(gid: str, uid: Optional[str]) -> Optional[dict]:
    if not uid:
        return None
    return await db.group_members.find_one({"group_id": gid, "user_id": uid}, {"_id": 0})


async def is_member(gid: str, uid: Optional[str]) -> bool:
    m = await membership(gid, uid)
    return bool(m and m.get("status") == "active")


async def assert_member(gid: str, uid: Optional[str]) -> dict:
    g = await get_group(gid)
    if not await is_member(gid, uid):
        raise HTTPException(status_code=403, detail={"code": "group_members_only", "message": "Solo los miembros del grupo pueden ver esto"})
    return g


async def _owner_profile(owner_id: str) -> dict:
    u = await db.users.find_one({"id": owner_id}, {"_id": 0, "id": 1, "name": 1, "username": 1}) or {}
    p = await db.user_profiles.find_one({"user_id": owner_id}, {"_id": 0, "display_name": 1, "avatar_url": 1}) or {}
    return {"id": owner_id, "name": p.get("display_name") or u.get("name"), "handle": u.get("username"), "avatar_url": p.get("avatar_url")}


async def create_group(user: dict, name: str, description: str, join_mode: str, cover_url: Optional[str]) -> dict:
    name = (name or "").strip()
    if len(name) < 3 or len(name) > 60:
        raise HTTPException(status_code=400, detail="El nombre debe tener entre 3 y 60 caracteres")
    if join_mode not in JOIN_MODES:
        raise HTTPException(status_code=400, detail="Modo de entrada no válido")
    cfg = await settings()
    followers = await db.follows.count_documents({"following_id": user["id"]})
    if followers < cfg["groups_min_followers"] and not user.get("is_admin"):
        raise HTTPException(status_code=403, detail={"code": "groups_min_followers", "message": f"Necesitas al menos {cfg['groups_min_followers']} seguidores para crear un grupo (tienes {followers}).", "needed": cfg["groups_min_followers"], "have": followers})
    owned = await db.groups.count_documents({"owner_id": user["id"], "status": {"$ne": "deleted"}})
    if owned >= cfg["groups_max_per_user"]:
        raise HTTPException(status_code=403, detail={"code": "groups_max_per_user", "message": f"Ya tienes el máximo de {cfg['groups_max_per_user']} grupos.", "max": cfg["groups_max_per_user"]})
    gid = str(uuid.uuid4())
    g = {"id": gid, "owner_id": user["id"], "name": name, "slug": _slug(name), "description": (description or "").strip()[:500], "cover_url": cover_url or None, "join_mode": join_mode,
         "members_count": 1, "posts_count": 0, "pending_count": 0, "status": "active", "created_at": now_iso(), "updated_at": now_iso()}
    await db.groups.insert_one(dict(g))
    await db.group_members.insert_one({"id": str(uuid.uuid4()), "group_id": gid, "user_id": user["id"], "role": "owner", "status": "active", "joined_at": now_iso()})
    return public(g, {"status": "active", "role": "owner"})


async def update_group(user_id: str, gid: str, patch: dict) -> dict:
    g = await get_group(gid)
    if g["owner_id"] != user_id:
        raise HTTPException(status_code=403, detail="Solo el creador puede editar el grupo")
    upd = {}
    if patch.get("name") is not None:
        n = patch["name"].strip()
        if len(n) < 3 or len(n) > 60:
            raise HTTPException(status_code=400, detail="El nombre debe tener entre 3 y 60 caracteres")
        upd["name"], upd["slug"] = n, _slug(n)
    if patch.get("description") is not None:
        upd["description"] = patch["description"].strip()[:500]
    if patch.get("join_mode") is not None:
        if patch["join_mode"] not in JOIN_MODES:
            raise HTTPException(status_code=400, detail="Modo de entrada no válido")
        upd["join_mode"] = patch["join_mode"]
    if "cover_url" in patch:
        upd["cover_url"] = patch["cover_url"] or None
    if patch.get("status") in ("active", "archived"):
        upd["status"] = patch["status"]
    if upd:
        upd["updated_at"] = now_iso()
        await db.groups.update_one({"id": gid}, {"$set": upd})
    g = await get_group(gid)
    return public(g, await membership(gid, user_id))


async def _recount(gid: str):
    members = await db.group_members.count_documents({"group_id": gid, "status": "active"})
    pending = await db.group_members.count_documents({"group_id": gid, "status": "pending"})
    posts = await db.posts.count_documents({"group_id": gid, "is_deleted": {"$ne": True}})
    await db.groups.update_one({"id": gid}, {"$set": {"members_count": members, "pending_count": pending, "posts_count": posts}})


async def join(user: dict, gid: str) -> dict:
    g = await get_group(gid)
    if g.get("status") != "active":
        raise HTTPException(status_code=403, detail="Este grupo está archivado")
    if await C.is_blocked_between(user["id"], g["owner_id"]):
        raise HTTPException(status_code=403, detail="No puedes unirte a este grupo")
    m = await membership(gid, user["id"])
    if m and m.get("status") == "banned":
        raise HTTPException(status_code=403, detail="El creador te ha retirado de este grupo")
    if m and m.get("status") in ("active", "pending"):
        return {"status": m["status"], "group": public(g, m)}
    status = "active" if (g.get("join_mode") or "open") == "open" else "pending"
    doc = {"id": str(uuid.uuid4()), "group_id": gid, "user_id": user["id"], "role": "member", "status": status, "joined_at": now_iso() if status == "active" else None, "requested_at": now_iso()}
    await db.group_members.update_one({"group_id": gid, "user_id": user["id"]}, {"$set": doc}, upsert=True)
    await _recount(gid)
    name = user.get("name") or "Alguien"
    if status == "pending":
        await _notify(g["owner_id"], user, "group_join_request", gid, f"{name} pidió unirse a tu grupo «{g['name']}»", f"/g/{gid}?tab=members")
    else:
        await _notify(g["owner_id"], user, "group_joined", gid, f"{name} se unió a tu grupo «{g['name']}»", f"/g/{gid}?tab=members")
    g = await get_group(gid)
    return {"status": status, "group": public(g, {"status": status, "role": "member"})}


async def leave(user_id: str, gid: str) -> dict:
    g = await get_group(gid)
    if g["owner_id"] == user_id:
        raise HTTPException(status_code=400, detail="El creador no puede abandonar su grupo; puedes archivarlo")
    m = await membership(gid, user_id)
    if m and m.get("status") in ("active", "pending"):
        await db.group_members.update_one({"group_id": gid, "user_id": user_id}, {"$set": {"status": "left", "left_at": now_iso()}})
        await _recount(gid)
    g = await get_group(gid)
    return {"status": "left", "group": public(g, {"status": "left"})}


async def member_action(owner_id: str, gid: str, uid: str, action: str) -> dict:
    g = await get_group(gid)
    if g["owner_id"] != owner_id:
        raise HTTPException(status_code=403, detail="Solo el creador gestiona los miembros")
    if uid == owner_id:
        raise HTTPException(status_code=400, detail="No puedes aplicarlo sobre ti mismo")
    m = await membership(gid, uid)
    if action in ("approve", "reject") and (not m or m.get("status") != "pending"):
        raise HTTPException(status_code=404, detail="No hay una solicitud pendiente de este usuario")
    new = {"approve": "active", "reject": "rejected", "remove": "removed", "ban": "banned", "unban": "removed"}.get(action)
    if not new:
        raise HTTPException(status_code=400, detail="Acción no válida")
    upd = {"status": new, "role": "member", "updated_at": now_iso(), "by": owner_id}
    if new == "active":
        upd["joined_at"] = now_iso()
    await db.group_members.update_one({"group_id": gid, "user_id": uid}, {"$set": upd, "$setOnInsert": {"id": str(uuid.uuid4()), "group_id": gid, "user_id": uid}}, upsert=True)
    await _recount(gid)
    owner = await _owner_profile(owner_id)
    if action == "approve":
        await _notify(uid, {"id": owner_id, "name": owner.get("name")}, "group_approved", gid, f"Ya eres miembro de «{g['name']}»", f"/g/{gid}")
    return {"user_id": uid, "status": new}


async def _users(ids: list) -> dict:
    ids = [i for i in ids if i]
    if not ids:
        return {}
    us = {u["id"]: u async for u in db.users.find({"id": {"$in": ids}}, {"_id": 0, "id": 1, "name": 1, "username": 1, "is_verified": 1})}
    ps = {p["user_id"]: p async for p in db.user_profiles.find({"user_id": {"$in": ids}}, {"_id": 0, "user_id": 1, "display_name": 1, "avatar_url": 1})}
    return {i: {"id": i, "name": (ps.get(i) or {}).get("display_name") or (us.get(i) or {}).get("name") or "Usuario", "username": (us.get(i) or {}).get("username"),
                "avatar_url": (ps.get(i) or {}).get("avatar_url"), "is_verified": bool((us.get(i) or {}).get("is_verified"))} for i in ids}


async def list_members(gid: str, viewer_id: Optional[str], status: str = "active", skip: int = 0, limit: int = 50) -> dict:
    g = await get_group(gid)
    if status != "active" and g["owner_id"] != viewer_id:
        raise HTTPException(status_code=403, detail="Solo el creador ve las solicitudes")
    if status == "active" and not await is_member(gid, viewer_id) and (g.get("join_mode") == "approval"):
        # lista de miembros de grupos con aprobación: solo miembros (los abiertos la muestran a cualquiera)
        raise HTTPException(status_code=403, detail={"code": "group_members_only", "message": "Solo los miembros ven la lista completa"})
    rows = await db.group_members.find({"group_id": gid, "status": status}, {"_id": 0}).sort([("role", 1), ("joined_at", 1), ("requested_at", 1)]).skip(skip).limit(limit).to_list(limit)
    users = await _users([r["user_id"] for r in rows])
    badges = await C.badges_for(g["owner_id"], {r["user_id"] for r in rows}, viewer_id)
    items = [{**users.get(r["user_id"], {"id": r["user_id"], "name": "Usuario"}), "role": r.get("role"), "status": r.get("status"), "joined_at": r.get("joined_at"), "requested_at": r.get("requested_at"), "badges": badges.get(r["user_id"], [])} for r in rows]
    total = await db.group_members.count_documents({"group_id": gid, "status": status})
    return {"items": items, "total": total, "has_more": skip + len(rows) < total}


async def detail(gid: str, viewer_id: Optional[str]) -> dict:
    g = await get_group(gid)
    if viewer_id and viewer_id != g["owner_id"] and await C.is_blocked_between(viewer_id, g["owner_id"]):
        raise HTTPException(status_code=404, detail="Grupo no encontrado")
    m = await membership(gid, viewer_id)
    out = public(g, m)
    out["owner"] = await _owner_profile(g["owner_id"])
    out["is_owner"] = viewer_id == g["owner_id"]
    out["can_view_posts"] = bool(m and m.get("status") == "active")
    if not out["is_owner"]:
        out.pop("pending_count", None)
    out["preview_members"] = (await list_members(gid, g["owner_id"], "active", 0, 6))["items"] if out["can_view_posts"] or g.get("join_mode") == "open" else []
    return out


async def my_groups(uid: str) -> dict:
    owned = [public(g, {"status": "active", "role": "owner"}) async for g in db.groups.find({"owner_id": uid, "status": {"$ne": "deleted"}}, {"_id": 0}).sort("created_at", -1)]
    ms = await db.group_members.find({"user_id": uid, "status": {"$in": ["active", "pending"]}, "role": {"$ne": "owner"}}, {"_id": 0}).to_list(200)
    gids = [m["group_id"] for m in ms]
    gs = {g["id"]: g async for g in db.groups.find({"id": {"$in": gids}, "status": {"$ne": "deleted"}}, {"_id": 0})}
    joined = [public(gs[m["group_id"]], m) for m in ms if m["group_id"] in gs]
    cfg = await settings()
    followers = await db.follows.count_documents({"following_id": uid})
    return {"owned": owned, "joined": joined, "can_create": followers >= cfg["groups_min_followers"] and len(owned) < cfg["groups_max_per_user"],
            "limits": {**cfg, "followers": followers, "owned": len(owned)}}


async def groups_of(owner_id: str, viewer_id: Optional[str]) -> list:
    if viewer_id and viewer_id != owner_id and await C.is_blocked_between(viewer_id, owner_id):
        return []
    gs = await db.groups.find({"owner_id": owner_id, "status": "active"}, {"_id": 0}).sort("members_count", -1).to_list(20)
    ms = {m["group_id"]: m async for m in db.group_members.find({"user_id": viewer_id, "group_id": {"$in": [g["id"] for g in gs]}}, {"_id": 0})} if viewer_id else {}
    return [public(g, ms.get(g["id"])) for g in gs]


async def group_posts(gid: str, viewer_id: Optional[str], skip: int = 0, limit: int = 20) -> list:
    g = await assert_member(gid, viewer_id)
    blocked = await C.blocked_ids(viewer_id)
    q = {"group_id": gid, "is_deleted": {"$ne": True}}
    if blocked:
        q["user_id"] = {"$nin": list(blocked)}
    posts = await db.posts.find(q, {"_id": 0}).sort([("pinned_in_group", -1), ("created_at", -1)]).skip(skip).limit(limit).to_list(limit)
    users = await _users(list({p["user_id"] for p in posts}))
    badges = await C.badges_for(g["owner_id"], {p["user_id"] for p in posts}, viewer_id)
    liked = {lk["target_id"] async for lk in db.likes.find({"user_id": viewer_id, "target_id": {"$in": [p["id"] for p in posts]}, "target_type": "post"}, {"_id": 0, "target_id": 1})} if posts else set()
    for p in posts:
        u = users.get(p["user_id"], {"id": p["user_id"], "name": "Usuario"})
        p["user"] = {"id": u["id"], "username": u.get("username") or u["name"], "display_name": u["name"], "avatar_url": u.get("avatar_url"), "is_verified": u.get("is_verified", False), "badges": badges.get(p["user_id"], [])}
        p["is_liked"] = p["id"] in liked
        p["group"] = {"id": g["id"], "name": g["name"]}
    return posts


async def notify_new_post(group: dict, post: dict, author: dict, cap: int = 2000):
    """Aviso «nueva publicación en el grupo» a los miembros (menos el autor) con enlace exacto."""
    try:
        name = author.get("name") or "Alguien"
        url = f"/g/{group['id']}?post={post['id']}"
        n = 0
        async for m in db.group_members.find({"group_id": group["id"], "status": "active", "user_id": {"$ne": author["id"]}}, {"_id": 0, "user_id": 1}).limit(cap):
            await _notify(m["user_id"], author, "group_post", post["id"], f"{name} publicó en «{group['name']}»" + (f": “{(post.get('content') or '')[:60]}”" if post.get("content") else ""), url)
            n += 1
        await _recount(group["id"])
        logger.info(f"group post {post['id']}: notified {n}")
    except Exception as e:  # noqa: BLE001
        logger.warning(f"group post notify failed: {e}")


async def _notify(user_id: str, actor: dict, ntype: str, target_id: str, message: str, url: str):
    if not user_id or user_id == actor["id"]:
        return
    try:
        from routers.posts_feed import _push_notification  # noqa: PLC0415
        doc = await _push_notification(user_id=user_id, actor_id=actor["id"], ntype=ntype, target_id=target_id, target_type="group", message=message)
        await db.notifications.update_one({"id": doc["id"]}, {"$set": {"url": url}})
    except Exception as e:  # noqa: BLE001
        logger.warning(f"group notify failed: {e}")
