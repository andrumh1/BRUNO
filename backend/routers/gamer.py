"""B-Gamer · comunidad gamer de BRUNO.

- Perfil gamer: activar B-Gamer, acceso directo como piso extra del B-Mall (y la puerta al B-Mall dentro del Arcade 3D), solo si el usuario lo activa.
- Juegos: cada usuario sube sus juegos propios (jugables por enlace https en un marco aislado) y enlaces de juegos externos (tiendas o web).
- Arcade 3D: un piso con pasillos por género donde cada juego es un local (mismo motor del B-Mall).
- Comunidades con formato de comunidad: nichos → juegos → comunidades dentro del juego. Cada una tiene su chat en HIVE (espacio «gamer»),
  separado de los demás chats de HIVE y de BRUNO.
- Enlaces de invitación para cualquier chat de B-Gamer (grupo, privado o público).
- Feed gamer: reels publicados en B-Gamer (area="gamer") y lives de la categoría Gamers (B-Live).
"""
import re
import secrets
import time
import uuid
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from models.user import User
from utils.database import db
from utils.security import get_current_user, get_current_user_optional

router = APIRouter(prefix="/gamer", tags=["gamer"])

GENRES = {
    "action": {"es": "Acción", "en": "Action"}, "shooter": {"es": "Disparos", "en": "Shooter"}, "sports": {"es": "Deportes", "en": "Sports"},
    "racing": {"es": "Carreras", "en": "Racing"}, "rpg": {"es": "Rol (RPG)", "en": "RPG"}, "strategy": {"es": "Estrategia", "en": "Strategy"},
    "puzzle": {"es": "Puzzle", "en": "Puzzle"}, "battle_royale": {"es": "Battle royale", "en": "Battle royale"}, "indie": {"es": "Indie", "en": "Indie"},
    "other": {"es": "Otros", "en": "Other"},
}
PLATFORMS = ("mobile", "pc", "mac", "playstation", "xbox", "switch", "web")
KINDS = ("niche", "game", "community")
SPACE = "gamer"
GENRE_COLORS = ["#22C55E", "#7C3AED", "#06B6D4", "#F43F5E", "#F59E0B", "#3B82F6", "#EC4899", "#10B981", "#A855F7", "#64748B"]


def _now() -> str:
    return time.strftime("%Y-%m-%dT%H:%M:%S", time.gmtime())


def _clean(v, n: int) -> str:
    return re.sub(r"\s+", " ", str(v or "")).strip()[:n]


def _https(url: Optional[str], field: str) -> str:
    u = (url or "").strip()
    if not u:
        return ""
    if not re.match(r"^https://[^\s/$.?#].[^\s]*$", u) or len(u) > 500:
        raise HTTPException(status_code=400, detail=f"{field}: el enlace debe empezar por https://")
    return u


async def _hive_sync(chat_id: str, user_ids: list):
    """HIVE: el chat de B-Gamer aparece en HIVE en su propio espacio («gamer»), sin mezclarse con los demás chats."""
    try:
        from utils.sso_webhooks import emit as _sso_emit
        chat = await db.chats.find_one({"id": chat_id}, {"_id": 0})
        if chat:
            for uid in user_ids:
                await _sso_emit("conversation.created", [uid], {"chat": chat, "kind": "group", "space": SPACE, "folder": "B-Gamer"}, idempotency_key=f"chat:{chat_id}:{uid}")
    except Exception:  # noqa: BLE001  (la sincronía con HIVE nunca bloquea B-Gamer)
        pass


# ───────────────────────── perfil gamer ─────────────────────────
class GamerMe(BaseModel):
    enabled: Optional[bool] = None
    mall_floor: Optional[bool] = None   # B-Gamer como piso extra dentro del B-Mall 3D
    arcade_mall: Optional[bool] = None  # puerta al B-Mall dentro del Arcade 3D
    platforms: Optional[List[str]] = None
    gamertag: Optional[str] = None


async def _profile(uid: str) -> dict:
    p = await db.gamer_profiles.find_one({"user_id": uid}, {"_id": 0}) or {}
    return {"enabled": bool(p.get("enabled")), "mall_floor": bool(p.get("mall_floor")), "arcade_mall": bool(p.get("arcade_mall")),
            "platforms": p.get("platforms") or [], "gamertag": p.get("gamertag") or ""}


@router.get("/me")
async def get_me(current_user: User = Depends(get_current_user)):
    return await _profile(current_user.id)


@router.put("/me")
async def put_me(body: GamerMe, current_user: User = Depends(get_current_user)):
    upd = {}
    for k in ("enabled", "mall_floor", "arcade_mall"):
        v = getattr(body, k)
        if v is not None:
            upd[k] = bool(v)
    if body.platforms is not None:
        upd["platforms"] = [p for p in body.platforms if p in PLATFORMS][:7]
    if body.gamertag is not None:
        upd["gamertag"] = _clean(body.gamertag, 30)
    if upd.get("mall_floor") or upd.get("arcade_mall"):
        upd["enabled"] = True
    upd["updated_at"] = _now()
    await db.gamer_profiles.update_one({"user_id": current_user.id}, {"$set": upd, "$setOnInsert": {"user_id": current_user.id, "created_at": _now()}}, upsert=True)
    return await _profile(current_user.id)


# ───────────────────────── juegos ─────────────────────────
class StoreLink(BaseModel):
    label: str = Field("", max_length=40)
    url: str


class GameIn(BaseModel):
    title: str = Field(..., min_length=2, max_length=80)
    kind: str = "external"              # own (juego propio) · external (enlace a un juego de otra tienda/web)
    genre: str = "other"
    platforms: List[str] = []
    description: Optional[str] = ""
    cover_url: Optional[str] = ""
    trailer_url: Optional[str] = ""     # video (subido con el flujo de medios de BRUNO o enlace https)
    play_url: Optional[str] = ""        # juego web jugable (se abre en un marco aislado)
    store_links: List[StoreLink] = []   # Steam, Google Play, App Store, itch.io, sitio oficial…


def _game_doc(body: GameIn) -> dict:
    if body.kind not in ("own", "external"):
        raise HTTPException(status_code=400, detail="Tipo de juego no válido")
    links = [{"label": _clean(l.label, 40) or "Jugar", "url": _https(l.url, "Enlace")} for l in body.store_links[:6] if (l.url or "").strip()]
    play = _https(body.play_url, "Enlace para jugar")
    if body.kind == "external" and not (links or play):
        raise HTTPException(status_code=400, detail="Agrega al menos un enlace del juego (tienda o web)")
    return {"title": _clean(body.title, 80), "kind": body.kind, "genre": body.genre if body.genre in GENRES else "other",
            "platforms": [p for p in body.platforms if p in PLATFORMS][:7], "description": _clean(body.description, 600),
            "cover_url": _https(body.cover_url, "Portada"), "trailer_url": _https(body.trailer_url, "Tráiler"), "play_url": play, "store_links": links}


def _public_game(g: dict, me: Optional[str] = None) -> dict:
    out = {k: g.get(k) for k in ("id", "title", "kind", "genre", "platforms", "description", "cover_url", "trailer_url", "play_url", "store_links", "owner_id", "owner_name", "community_id", "players", "created_at")}
    out["genre_label"] = GENRES.get(g.get("genre"), GENRES["other"])
    out["mine"] = bool(me and g.get("owner_id") == me)
    return out


@router.get("/games")
async def list_games(mine: bool = False, genre: Optional[str] = None, q: Optional[str] = Query(None, max_length=60), limit: int = 60, current_user: Optional[User] = Depends(get_current_user_optional)):
    f: dict = {"status": {"$ne": "deleted"}}
    if mine:
        if not current_user:
            return {"games": []}
        f["owner_id"] = current_user.id
    if genre and genre in GENRES:
        f["genre"] = genre
    if q:
        f["title"] = {"$regex": re.escape(q.strip()), "$options": "i"}
    rows = await db.gamer_games.find(f, {"_id": 0}).sort([("players", -1), ("created_at", -1)]).to_list(min(max(limit, 1), 200))
    me = current_user.id if current_user else None
    return {"games": [_public_game(g, me) for g in rows], "genres": GENRES}


@router.post("/games")
async def create_game(body: GameIn, current_user: User = Depends(get_current_user)):
    if await db.gamer_games.count_documents({"owner_id": current_user.id, "status": {"$ne": "deleted"}}) >= 50:
        raise HTTPException(status_code=400, detail="Llegaste al máximo de 50 juegos")
    doc = {"id": str(uuid.uuid4()), **_game_doc(body), "owner_id": current_user.id, "owner_name": current_user.name, "players": 0, "status": "active", "created_at": _now()}
    # cada juego nace con su comunidad (formato comunidad) y su chat en HIVE (espacio gamer)
    com = await _create_community(current_user, name=doc["title"], kind="game", description=doc["description"], cover_url=doc["cover_url"], game_id=doc["id"])
    doc["community_id"] = com["id"]
    await db.gamer_games.insert_one(dict(doc))
    await db.gamer_profiles.update_one({"user_id": current_user.id}, {"$set": {"enabled": True}, "$setOnInsert": {"user_id": current_user.id, "created_at": _now()}}, upsert=True)
    return _public_game(doc, current_user.id)


@router.put("/games/{gid}")
async def update_game(gid: str, body: GameIn, current_user: User = Depends(get_current_user)):
    g = await db.gamer_games.find_one({"id": gid, "status": {"$ne": "deleted"}}, {"_id": 0})
    if not g or g.get("owner_id") != current_user.id:
        raise HTTPException(status_code=404, detail="Juego no encontrado")
    upd = _game_doc(body)
    await db.gamer_games.update_one({"id": gid}, {"$set": {**upd, "updated_at": _now()}})
    return _public_game({**g, **upd}, current_user.id)


@router.delete("/games/{gid}")
async def delete_game(gid: str, current_user: User = Depends(get_current_user)):
    r = await db.gamer_games.update_one({"id": gid, "owner_id": current_user.id}, {"$set": {"status": "deleted", "updated_at": _now()}})
    if not r.matched_count:
        raise HTTPException(status_code=404, detail="Juego no encontrado")
    return {"ok": True}


@router.get("/games/{gid}")
async def game_detail(gid: str, current_user: Optional[User] = Depends(get_current_user_optional)):
    g = await db.gamer_games.find_one({"id": gid, "status": {"$ne": "deleted"}}, {"_id": 0})
    if not g:
        raise HTTPException(status_code=404, detail="Juego no encontrado")
    me = current_user.id if current_user else None
    com = await db.gamer_communities.find_one({"id": g.get("community_id")}, {"_id": 0}) if g.get("community_id") else None
    lives = await db.lives.find({"status": "live", "category": "gamers", "$or": [{"category_meta.game_id": gid}, {"category_meta.game": {"$regex": f"^{re.escape(g['title'])}$", "$options": "i"}}]},
                                {"_id": 0, "id": 1, "title": 1, "host_name": 1, "host_id": 1, "viewer_count": 1, "cover_url": 1}).limit(12).to_list(12)
    reels = await db.posts.find({"area": SPACE, "gamer_game_id": gid, "is_deleted": {"$ne": True}, "visibility": {"$in": ["public", None]}},
                                {"_id": 0, "id": 1, "content": 1, "media": 1, "user_id": 1, "likes_count": 1, "created_at": 1}).sort("created_at", -1).limit(24).to_list(24)
    return {"game": _public_game(g, me), "community": await _public_community(com, me) if com else None, "lives": lives, "reels": reels}


# ───────────────────────── Arcade 3D ─────────────────────────
@router.get("/arcade")
async def arcade(current_user: Optional[User] = Depends(get_current_user_optional)):
    """Un piso «Arcade» en el formato del B-Mall 3D: pasillos por género y un local por juego (mis juegos primero)."""
    me = current_user.id if current_user else None
    prof = await _profile(me) if me else {"arcade_mall": False}
    rows = await db.gamer_games.find({"status": {"$ne": "deleted"}}, {"_id": 0}).sort([("players", -1), ("created_at", -1)]).to_list(300)
    if me:
        rows.sort(key=lambda g: 0 if g.get("owner_id") == me else 1)
    used = []
    for g in rows:
        if g.get("genre") not in used:
            used.append(g.get("genre") or "other")
    used = used[:5] or ["other"]
    floor = {"id": "arcade", "number": 1, "label": "Arcade", "name": "B-Gamer Arcade", "color": "#22C55E"}
    aisles = [{"id": f"arcade:{k}", "floor_id": "arcade", "code": chr(65 + i), "label": f"Pasillo {chr(65 + i)}", "name": GENRES.get(k, GENRES["other"])["es"]} for i, k in enumerate(used)]
    slots: dict = {}
    stores = []
    for g in rows:
        k = g.get("genre") if g.get("genre") in used else used[-1]
        aid = f"arcade:{k}"
        slots[aid] = slots.get(aid, -1) + 1
        if slots[aid] >= 10:
            continue
        stores.append({"id": f"game:{g['id']}", "game_id": g["id"], "name": g["title"], "logo_url": g.get("cover_url") or "", "cover_url": g.get("cover_url") or "",
                       "description": g.get("description") or "", "floor_id": "arcade", "aisle_id": aid, "slot": slots[aid], "type": "products",
                       "subcategory": GENRES.get(g.get("genre"), GENRES["other"])["es"], "tags": [g.get("genre") or "other", g.get("kind")],
                       "products_count": 0, "is_live": False, "open_now": True, "user_id": g.get("owner_id"), "user": {"id": g.get("owner_id"), "name": g.get("owner_name")},
                       "url": f"/gamer/game/{g['id']}", "space": {"sector": "tecnologia", "accent": GENRE_COLORS[used.index(k) % len(GENRE_COLORS)]}, "is_game": True,
                       "play_url": g.get("play_url") or "", "store_links": g.get("store_links") or [], "mine": g.get("owner_id") == me})
    # lives de gamers en curso: el local del juego se marca EN VIVO
    live_games = {(l.get("category_meta") or {}).get("game_id") async for l in db.lives.find({"status": "live", "category": "gamers"}, {"_id": 0, "category_meta": 1})}
    for s in stores:
        s["is_live"] = s["game_id"] in live_games
    if prof.get("arcade_mall") and aisles:
        stores.insert(0, {"id": "bmall-door", "name": "B-Mall", "logo_url": "", "floor_id": "arcade", "aisle_id": aisles[0]["id"], "slot": -1, "type": "products",
                          "subcategory": "Ir al B-Mall", "tags": ["bmall"], "open_now": True, "url": "/mall", "is_door": True, "space": {"sector": "moda", "accent": "#FF7000"}})
    return {"floors": [floor], "aisles": aisles, "stores": stores}


# ───────────────────────── comunidades ─────────────────────────
class CommunityIn(BaseModel):
    name: str = Field(..., min_length=3, max_length=60)
    kind: str = "community"             # niche (temática) · game (juego) · community (comunidad dentro de un juego o nicho)
    parent_id: Optional[str] = None
    description: Optional[str] = ""
    cover_url: Optional[str] = ""
    visibility: str = "public"          # public · private (solo por invitación)


async def _create_community(user: User, name: str, kind: str, description: str = "", cover_url: str = "", parent_id: Optional[str] = None, game_id: Optional[str] = None, visibility: str = "public") -> dict:
    now = _now()
    cid = str(uuid.uuid4())
    chat = {"id": str(uuid.uuid4()), "type": "group", "is_group": True, "space": SPACE, "gamer_community_id": cid, "name": _clean(name, 60), "avatar_url": cover_url or None,
            "admin_id": user.id, "participants": [user.id], "created_by": user.id, "last_message_id": None, "last_message_at": now, "created_at": now, "updated_at": now,
            "is_public": visibility == "public"}
    await db.chats.insert_one(dict(chat))
    doc = {"id": cid, "name": _clean(name, 60), "kind": kind if kind in KINDS else "community", "parent_id": parent_id, "game_id": game_id, "description": _clean(description, 500),
           "cover_url": cover_url or "", "owner_id": user.id, "owner_name": user.name, "visibility": "private" if visibility == "private" else "public", "chat_id": chat["id"],
           "members_count": 1, "status": "active", "created_at": now}
    await db.gamer_communities.insert_one(dict(doc))
    await db.gamer_members.insert_one({"community_id": cid, "user_id": user.id, "role": "owner", "status": "active", "joined_at": now})
    await _hive_sync(chat["id"], [user.id])
    return doc


async def _public_community(c: dict, me: Optional[str]) -> dict:
    m = await db.gamer_members.find_one({"community_id": c["id"], "user_id": me, "status": "active"}, {"_id": 0, "role": 1}) if me else None
    out = {k: c.get(k) for k in ("id", "name", "kind", "parent_id", "game_id", "description", "cover_url", "owner_id", "owner_name", "visibility", "members_count", "created_at")}
    out["joined"] = bool(m)
    out["role"] = (m or {}).get("role")
    out["chat_id"] = c.get("chat_id") if m else None  # el chat solo se revela a los miembros
    return out


@router.get("/communities")
async def list_communities(kind: Optional[str] = None, parent_id: Optional[str] = None, q: Optional[str] = Query(None, max_length=60), mine: bool = False,
                           current_user: Optional[User] = Depends(get_current_user_optional)):
    me = current_user.id if current_user else None
    f: dict = {"status": "active"}
    if mine and me:
        ids = [m["community_id"] async for m in db.gamer_members.find({"user_id": me, "status": "active"}, {"_id": 0, "community_id": 1})]
        f["id"] = {"$in": ids}
    else:
        f["visibility"] = "public"
    if kind in KINDS:
        f["kind"] = kind
    if parent_id is not None:
        f["parent_id"] = parent_id or None
    if q:
        f["name"] = {"$regex": re.escape(q.strip()), "$options": "i"}
    rows = await db.gamer_communities.find(f, {"_id": 0}).sort([("members_count", -1), ("created_at", -1)]).to_list(120)
    return {"communities": [await _public_community(c, me) for c in rows]}


@router.post("/communities")
async def create_community(body: CommunityIn, current_user: User = Depends(get_current_user)):
    if body.parent_id and not await db.gamer_communities.find_one({"id": body.parent_id, "status": "active"}, {"_id": 0, "id": 1}):
        raise HTTPException(status_code=404, detail="La comunidad principal no existe")
    if await db.gamer_communities.count_documents({"owner_id": current_user.id, "status": "active"}) >= 30:
        raise HTTPException(status_code=400, detail="Llegaste al máximo de 30 comunidades creadas")
    c = await _create_community(current_user, body.name, body.kind, body.description or "", _https(body.cover_url, "Portada"), body.parent_id, None, body.visibility)
    return await _public_community(c, current_user.id)


@router.get("/communities/{cid}")
async def community_detail(cid: str, current_user: Optional[User] = Depends(get_current_user_optional)):
    me = current_user.id if current_user else None
    c = await db.gamer_communities.find_one({"id": cid, "status": "active"}, {"_id": 0})
    if not c:
        raise HTTPException(status_code=404, detail="Comunidad no encontrada")
    out = await _public_community(c, me)
    if c.get("visibility") == "private" and not out["joined"]:
        return {"community": {**out, "description": ""}, "children": [], "reels": [], "parent": None, "private": True}
    children = [await _public_community(x, me) async for x in db.gamer_communities.find({"parent_id": cid, "status": "active", "visibility": "public"}, {"_id": 0}).sort("members_count", -1).limit(60)]
    parent = await db.gamer_communities.find_one({"id": c.get("parent_id")}, {"_id": 0, "id": 1, "name": 1, "kind": 1}) if c.get("parent_id") else None
    reels = await db.posts.find({"area": SPACE, "gamer_community_id": cid, "is_deleted": {"$ne": True}}, {"_id": 0, "id": 1, "content": 1, "media": 1, "user_id": 1, "likes_count": 1, "created_at": 1}).sort("created_at", -1).limit(24).to_list(24)
    game = await db.gamer_games.find_one({"id": c.get("game_id")}, {"_id": 0}) if c.get("game_id") else None
    return {"community": out, "children": children, "parent": parent, "reels": reels, "game": _public_game(game, me) if game else None}


@router.post("/communities/{cid}/join")
async def join_community(cid: str, current_user: User = Depends(get_current_user)):
    c = await db.gamer_communities.find_one({"id": cid, "status": "active"}, {"_id": 0})
    if not c:
        raise HTTPException(status_code=404, detail="Comunidad no encontrada")
    if c.get("visibility") == "private":
        raise HTTPException(status_code=403, detail="Esta comunidad es privada: entra con un enlace de invitación")
    return await _add_member(c, current_user.id)


async def _add_member(c: dict, uid: str) -> dict:
    r = await db.gamer_members.update_one({"community_id": c["id"], "user_id": uid}, {"$set": {"status": "active"}, "$setOnInsert": {"role": "member", "joined_at": _now()}}, upsert=True)
    if r.upserted_id is not None or r.modified_count:
        await db.gamer_communities.update_one({"id": c["id"]}, {"$inc": {"members_count": 1}})
    if c.get("chat_id"):
        await db.chats.update_one({"id": c["chat_id"]}, {"$addToSet": {"participants": uid}})
        await _hive_sync(c["chat_id"], [uid])
    c2 = await db.gamer_communities.find_one({"id": c["id"]}, {"_id": 0})
    return await _public_community(c2, uid)


@router.post("/communities/{cid}/leave")
async def leave_community(cid: str, current_user: User = Depends(get_current_user)):
    c = await db.gamer_communities.find_one({"id": cid}, {"_id": 0})
    if not c:
        raise HTTPException(status_code=404, detail="Comunidad no encontrada")
    if c.get("owner_id") == current_user.id:
        raise HTTPException(status_code=400, detail="El creador no puede salir de su comunidad")
    r = await db.gamer_members.update_one({"community_id": cid, "user_id": current_user.id, "status": "active"}, {"$set": {"status": "left"}})
    if r.modified_count:
        await db.gamer_communities.update_one({"id": cid}, {"$inc": {"members_count": -1}})
        if c.get("chat_id"):
            await db.chats.update_one({"id": c["chat_id"]}, {"$pull": {"participants": current_user.id}})
    return await _public_community(c, current_user.id)


# ───────────────────────── chats de B-Gamer: enlaces de invitación ─────────────────────────
@router.post("/chats/{chat_id}/invite")
async def chat_invite(chat_id: str, current_user: User = Depends(get_current_user)):
    """Enlace para entrar a un chat de B-Gamer (grupo, privado o público). Solo un miembro puede generarlo; dura 7 días."""
    chat = await db.chats.find_one({"id": chat_id, "space": SPACE}, {"_id": 0, "id": 1, "participants": 1, "name": 1})
    if not chat or current_user.id not in (chat.get("participants") or []):
        raise HTTPException(status_code=404, detail="Chat no encontrado")
    token = secrets.token_urlsafe(12)
    await db.gamer_invites.insert_one({"token": token, "chat_id": chat_id, "created_by": current_user.id, "created_at": _now(), "expires_at": time.time() + 7 * 86400, "uses": 0})
    return {"token": token, "path": f"/gamer/join/{token}"}


async def _invite(token: str) -> dict:
    inv = await db.gamer_invites.find_one({"token": token}, {"_id": 0})
    if not inv or inv.get("expires_at", 0) < time.time():
        raise HTTPException(status_code=404, detail="El enlace venció o no existe")
    return inv


@router.get("/join/{token}")
async def invite_info(token: str):
    inv = await _invite(token)
    chat = await db.chats.find_one({"id": inv["chat_id"]}, {"_id": 0, "name": 1, "avatar_url": 1, "participants": 1, "gamer_community_id": 1})
    if not chat:
        raise HTTPException(status_code=404, detail="El chat ya no existe")
    return {"name": chat.get("name") or "Chat B-Gamer", "avatar_url": chat.get("avatar_url"), "members": len(chat.get("participants") or []), "community_id": chat.get("gamer_community_id")}


@router.post("/join/{token}")
async def invite_join(token: str, current_user: User = Depends(get_current_user)):
    inv = await _invite(token)
    chat = await db.chats.find_one({"id": inv["chat_id"]}, {"_id": 0, "id": 1, "gamer_community_id": 1})
    if not chat:
        raise HTTPException(status_code=404, detail="El chat ya no existe")
    if chat.get("gamer_community_id"):
        c = await db.gamer_communities.find_one({"id": chat["gamer_community_id"]}, {"_id": 0})
        if c:
            await _add_member(c, current_user.id)
    await db.chats.update_one({"id": chat["id"]}, {"$addToSet": {"participants": current_user.id}})
    await _hive_sync(chat["id"], [current_user.id])
    await db.gamer_invites.update_one({"token": token}, {"$inc": {"uses": 1}})
    return {"ok": True, "chat_id": chat["id"], "community_id": chat.get("gamer_community_id")}


# ───────────────────────── feed gamer (Reels + B-Live) ─────────────────────────
@router.get("/feed")
async def gamer_feed(limit: int = 30, skip: int = 0, community_id: Optional[str] = None):
    """Solo contenido gamer: reels publicados en B-Gamer y lives de la categoría Gamers (también salen en el listado general de B-Live)."""
    f: dict = {"area": SPACE, "is_deleted": {"$ne": True}, "visibility": {"$in": ["public", None]}}
    if community_id:
        f["gamer_community_id"] = community_id
    reels = await db.posts.find(f, {"_id": 0}).sort("created_at", -1).skip(max(skip, 0)).limit(min(max(limit, 1), 60)).to_list(60)
    uids = list({r.get("user_id") for r in reels if r.get("user_id")})
    users = {u["id"]: u async for u in db.users.find({"id": {"$in": uids}}, {"_id": 0, "id": 1, "name": 1, "username": 1, "avatar_url": 1})} if uids else {}
    for r in reels:
        r["author"] = users.get(r.get("user_id"))
    lives = await db.lives.find({"status": "live", "category": "gamers", "is_private": {"$ne": True}}, {"_id": 0, "id": 1, "title": 1, "host_id": 1, "host_name": 1, "viewer_count": 1, "cover_url": 1, "category_meta": 1, "started_at": 1}).sort("viewer_count", -1).limit(20).to_list(20)
    return {"reels": reels, "lives": lives}
