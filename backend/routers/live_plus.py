"""B-Live+ · todo lo que convierte un live en un show que genera dinero (aditivo, no cambia contratos existentes).

- Catálogo de regalos v2 por categorías (animales, flores, galaxia, objetos, fiesta, BRUNO) con niveles de celebración.
  Animales: herbívoros y pequeños son baratos; carnívoros y grandes, caros. El precio va en Octo Oro (100 Oro = 1 USD).
- Regalo a un invitado o al rival de una batalla (no solo al anfitrión): el dinero va a quien lo recibe.
- Fans: nivel por lo regalado al creador y top 3 del live (insignias en los comentarios).
- Batallas: «invitados» (todos contra todos dentro del mismo live) y «lives» (1 contra 1 entre dos lives; cada uno sigue en su sala
  y los espectadores de ambos ven al rival por una segunda conexión de solo lectura). Puntos = valor en Oro de los regalos.
- Pantallas: modo de distribución (auto · cuadrícula · panel lateral · foco) y hasta 8 invitados; invitados de solo voz (comentaristas).
- Productos en vivo: el anfitrión fija productos de su tienda B-Mall; los espectadores compran sin salir del live.
- Regalos «mega» (≥ 10 000 Oro) se anuncian en todos los lives activos.
"""
import asyncio
import logging
import math
import time
import uuid
from datetime import datetime, timezone, timedelta
from typing import Optional, List

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

import routers.lives as LV
from routers.lives import get_current_user_from_token

router = APIRouter(tags=["live-plus"])
logger = logging.getLogger(__name__)


def _db():
    return LV.db


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


# ═══════════════════════════ Regalos v2 ═══════════════════════════
# (id, nombre, emoji, precio en Oro, categoría, animación)
GIFTS_V2 = [
    # Animales · herbívoros y pequeños (baratos) → carnívoros y grandes (caros)
    ("g_mariquita", "Mariquita", "🐞", 1, "animales", "fly"),
    ("g_pollito", "Pollito", "🐥", 5, "animales", "walk"),
    ("g_conejo", "Conejo", "🐰", 10, "animales", "hop"),
    ("g_oveja", "Oveja", "🐑", 30, "animales", "walk"),
    ("g_panda", "Panda", "🐼", 99, "animales", "walk"),
    ("g_zorro", "Zorro", "🦊", 149, "animales", "run"),
    ("g_caballo", "Caballo", "🐎", 199, "animales", "run"),
    ("g_jirafa", "Jirafa", "🦒", 299, "animales", "walk"),
    ("g_lobo", "Lobo", "🐺", 499, "animales", "run"),
    ("g_elefante", "Elefante", "🐘", 599, "animales", "stomp"),
    ("g_aguila", "Águila", "🦅", 799, "animales", "fly"),
    ("g_ballena", "Ballena", "🐋", 1499, "animales", "swim"),
    ("g_tigre", "Tigre", "🐅", 1999, "animales", "run"),
    ("g_leon", "León", "🦁", 2999, "animales", "roar"),
    ("g_tiburon", "Tiburón", "🦈", 4999, "animales", "swim"),
    ("g_trex", "T-Rex", "🦖", 9999, "animales", "stomp"),
    ("g_dragon", "Dragón", "🐉", 19999, "animales", "fly"),
    # Flores
    ("g_rosita", "Rosita", "🌹", 1, "flores", "float"),
    ("g_tulipan", "Tulipán", "🌷", 5, "flores", "float"),
    ("g_girasol", "Girasol", "🌻", 20, "flores", "float"),
    ("g_ramo", "Ramo de flores", "💐", 99, "flores", "rain"),
    ("g_lluvia_rosas", "Lluvia de rosas", "🌹", 999, "flores", "rain"),
    ("g_jardin", "Jardín encantado", "🌸", 4999, "flores", "rain"),
    # Galaxia
    ("g_estrella_fugaz", "Estrella fugaz", "🌠", 199, "galaxia", "fly"),
    ("g_luna", "Luna", "🌙", 499, "galaxia", "rise"),
    ("g_cometa", "Cometa", "☄️", 999, "galaxia", "fly"),
    ("g_planeta", "Planeta", "🪐", 2999, "galaxia", "warp"),
    ("g_galaxia", "Galaxia", "🌌", 9999, "galaxia", "warp"),
    ("g_universo", "Universo BRUNO", "🌌", 29999, "galaxia", "warp"),
    # Objetos
    ("g_helado", "Helado", "🍦", 10, "objetos", "float"),
    ("g_dona", "Dona", "🍩", 30, "objetos", "float"),
    ("g_gafas", "Gafas de sol", "🕶️", 50, "objetos", "float"),
    ("g_microfono", "Micrófono", "🎤", 99, "objetos", "float"),
    ("g_trofeo", "Trofeo", "🏆", 499, "objetos", "rise"),
    ("g_auto", "Auto deportivo", "🏎️", 2999, "objetos", "drive"),
    ("g_yate", "Yate", "🛥️", 7999, "objetos", "swim"),
    ("g_jet", "Jet privado", "🛩️", 14999, "objetos", "fly"),
    ("g_castillo", "Castillo", "🏰", 24999, "objetos", "rise"),
    # Fiesta
    ("g_confeti", "Confeti", "🎉", 10, "fiesta", "burst"),
    ("g_globos", "Globos", "🎈", 20, "fiesta", "rise"),
    ("g_pastel", "Pastel", "🎂", 199, "fiesta", "rise"),
    ("g_fuegos", "Fuegos artificiales", "🎆", 1999, "fiesta", "burst"),
    # BRUNO
    ("g_octo_coin", "Octo Coin", "🪙", 1, "bruno", "float"),
]
# Categoría de los regalos que ya existían (no se cambia su precio ni se borran)
LEGACY_CATEGORY = {"heart": "bruno", "rose": "flores", "clap": "fiesta", "coffee": "objetos", "star": "galaxia", "butterfly": "animales",
                   "fire": "fiesta", "crown": "objetos", "diamond": "objetos", "rocket": "galaxia", "octopus": "bruno"}
CATEGORIES = ["populares", "animales", "flores", "galaxia", "objetos", "fiesta", "bruno"]
MEGA_MIN = 10000  # Oro (US$100) → anuncio en todos los lives


def tier_for(price_oro: int) -> str:
    """Tamaño de la celebración en pantalla según el precio unitario en Oro."""
    p = int(price_oro or 0)
    if p < 50:
        return "s"
    if p < 500:
        return "m"
    if p < 3000:
        return "l"
    if p < MEGA_MIN:
        return "xl"
    return "mega"


_gifts_v2_ready = False


async def ensure_gifts_v2():
    """Agrega los regalos nuevos que falten (nunca borra ni cambia precios existentes) y completa categoría/nivel."""
    global _gifts_v2_ready
    db = _db()
    if _gifts_v2_ready or db is None:
        return
    have = {d["id"] async for d in db.gift_catalog.find({}, {"_id": 0, "id": 1})}
    base = await db.gift_catalog.count_documents({})
    new = [{"id": g[0], "name": g[1], "emoji": g[2], "image_url": None, "animation": g[5], "price_minor": g[3], "currency": "usd", "active": True,
            "sort": 100 + base + i, "category": g[4], "tier": tier_for(g[3]), "v2": True, "created_at": now_iso()} for i, g in enumerate(GIFTS_V2) if g[0] not in have]
    if new:
        await db.gift_catalog.insert_many(new)
    async for d in db.gift_catalog.find({"$or": [{"category": {"$exists": False}}, {"tier": {"$exists": False}}]}, {"_id": 0, "id": 1, "price_minor": 1}):
        await db.gift_catalog.update_one({"id": d["id"]}, {"$set": {"category": LEGACY_CATEGORY.get(d["id"], "bruno"), "tier": tier_for(d.get("price_minor", 0))}})
    _gifts_v2_ready = True


# ═══════════════════════════ Destinatarios de regalos ═══════════════════════════
async def active_battle_for(live_id: str) -> Optional[dict]:
    db = _db()
    b = await db.live_battles.find_one({"live_ids": live_id, "status": "active"}, {"_id": 0})
    if b and _due(b):
        await finalize_battle(b["id"])
        return None
    return b


async def gift_recipients(live: dict) -> dict:
    """{user_id: {"id", "name", "role"}} de quienes pueden recibir regalos en ESTE live."""
    out = {live["host_id"]: {"id": live["host_id"], "name": live.get("host_name"), "role": "host", "live_id": live["id"]}}
    for g in live.get("guests") or []:
        out[g["id"]] = {"id": g["id"], "name": g.get("name"), "role": "guest", "mode": g.get("mode") or "video", "live_id": live["id"]}
    b = await active_battle_for(live["id"])
    if b:
        for p in b["participants"]:
            out.setdefault(p["id"], {"id": p["id"], "name": p.get("name"), "role": "rival", "live_id": p.get("live_id")})
    return out


# ═══════════════════════════ Fans ═══════════════════════════
def fan_level(total_oro: int) -> int:
    t = int(total_oro or 0)
    if t <= 0:
        return 0
    return max(1, min(50, int(math.log2(t / 10 + 1)) + 1))


async def fan_badge(host_id: str, live_id: str, user_id: str) -> Optional[dict]:
    db = _db()
    f = await db.fan_scores.find_one({"host_id": host_id, "user_id": user_id}, {"_id": 0, "total": 1})
    lvl = fan_level((f or {}).get("total", 0))
    rank = None
    top = await db.live_gift_totals.find({"live_id": live_id}, {"_id": 0, "user_id": 1}).sort("total", -1).limit(3).to_list(3)
    for i, t in enumerate(top):
        if t["user_id"] == user_id:
            rank = i + 1
    if not lvl and not rank:
        return None
    return {"level": lvl, "rank": rank}


async def on_gift(live: dict, receiver_id: str, sender: dict, gift: dict, qty: int) -> dict:
    """Se llama después de cobrar un regalo. Puntos de batalla, fans, anuncio mega y aviso al live rival."""
    db = _db()
    points = int(gift.get("price_minor") or 0) * int(qty)
    await db.fan_scores.update_one({"host_id": receiver_id, "user_id": sender["id"]}, {"$inc": {"total": points}, "$set": {"updated_at": now_iso(), "name": sender.get("name")}}, upsert=True)
    await db.live_gift_totals.update_one({"live_id": live["id"], "user_id": sender["id"]}, {"$inc": {"total": points}, "$set": {"name": sender.get("name"), "avatar": sender.get("avatar_url")}}, upsert=True)
    extra = {"points": points}
    b = await active_battle_for(live["id"])
    if b and any(p["id"] == receiver_id for p in b["participants"]):
        b = await add_battle_points(b, receiver_id, sender, points)
        extra["battle_id"] = b["id"]
    if int(gift.get("price_minor") or 0) >= MEGA_MIN:
        msg = {"type": "mega_gift", "gift": {"emoji": gift.get("emoji"), "name": gift.get("name"), "sender_name": sender.get("name") or "Alguien", "receiver_name": None, "live_id": live["id"], "host_name": live.get("host_name")}}
        for lid in list(LV.live_connections.keys()):
            if lid != live["id"]:
                await LV._broadcast(lid, msg)
    return extra


# ═══════════════════════════ Batallas ═══════════════════════════
DURATIONS = (60, 180, 300, 600)
INVITE_TTL = 30
RESULT_SECONDS = 30  # «ronda de castigo» que se muestra después


def _due(b: dict) -> bool:
    try:
        return b.get("status") == "active" and datetime.fromisoformat(b["ends_at"]) <= datetime.now(timezone.utc)
    except Exception:
        return False


def battle_public(b: dict) -> dict:
    parts = []
    for p in b["participants"]:
        g = (b.get("gifters") or {}).get(p["id"]) or {}
        top = sorted(g.values(), key=lambda x: -x.get("total", 0))[:3]
        parts.append({**p, "score": int((b.get("scores") or {}).get(p["id"], 0)), "top_gifters": top})
    ranked = sorted(parts, key=lambda x: -x["score"])
    for i, p in enumerate(ranked):
        p["rank"] = i + 1
    return {"id": b["id"], "kind": b["kind"], "status": b["status"], "live_ids": b["live_ids"], "participants": parts, "duration_s": b["duration_s"],
            "started_at": b.get("started_at"), "ends_at": b.get("ends_at"), "ended_at": b.get("ended_at"), "winner_id": b.get("winner_id"),
            "streaks": b.get("streaks") or {}, "result_seconds": RESULT_SECONDS, "server_now": now_iso(), "invited_by": b.get("invited_by")}


async def _broadcast_battle(b: dict, kind: str = "battle"):
    pub = battle_public(b)
    for lid in b["live_ids"]:
        await LV._broadcast(lid, {"type": kind, "battle": pub})


async def _streaks(ids: list) -> dict:
    db = _db()
    out = {}
    async for u in db.users.find({"id": {"$in": ids}}, {"_id": 0, "id": 1, "battle_streak": 1}):
        out[u["id"]] = int(u.get("battle_streak") or 0)
    return out


async def add_battle_points(b: dict, receiver_id: str, sender: dict, points: int) -> dict:
    db = _db()
    key = f"gifters.{receiver_id}.{sender['id']}"
    await db.live_battles.update_one({"id": b["id"], "status": "active"}, {"$inc": {f"scores.{receiver_id}": points, f"{key}.total": points},
                                                                          "$set": {f"{key}.id": sender["id"], f"{key}.name": sender.get("name"), f"{key}.avatar": sender.get("avatar_url")}})
    b = await db.live_battles.find_one({"id": b["id"]}, {"_id": 0})
    await _broadcast_battle(b, "battle_score")
    return b


async def finalize_battle(battle_id: str) -> Optional[dict]:
    db = _db()
    b = await db.live_battles.find_one({"id": battle_id}, {"_id": 0})
    if not b or b["status"] != "active":
        return b
    res = await db.live_battles.update_one({"id": battle_id, "status": "active"}, {"$set": {"status": "ended", "ended_at": now_iso()}})
    if not res.modified_count:
        return await db.live_battles.find_one({"id": battle_id}, {"_id": 0})
    scores = b.get("scores") or {}
    ids = [p["id"] for p in b["participants"]]
    best = max((int(scores.get(i, 0)) for i in ids), default=0)
    leaders = [i for i in ids if int(scores.get(i, 0)) == best]
    winner = leaders[0] if best > 0 and len(leaders) == 1 else None
    if winner:
        await db.users.update_one({"id": winner}, {"$inc": {"battle_streak": 1, "battle_wins": 1}})
        await db.users.update_many({"id": {"$in": [i for i in ids if i != winner]}}, {"$set": {"battle_streak": 0}})
    streaks = await _streaks(ids)
    await db.live_battles.update_one({"id": battle_id}, {"$set": {"winner_id": winner, "streaks": streaks}})
    await db.lives.update_many({"id": {"$in": b["live_ids"]}, "battle_id": battle_id}, {"$unset": {"battle_id": ""}})
    b = await db.live_battles.find_one({"id": battle_id}, {"_id": 0})
    await _broadcast_battle(b, "battle")
    return b


async def _timer(battle_id: str, seconds: float):
    try:
        await asyncio.sleep(max(0, seconds) + 0.5)
        await finalize_battle(battle_id)
    except Exception as e:  # pragma: no cover
        logger.warning(f"battle timer {battle_id}: {e}")


def _schedule(b: dict):
    try:
        left = (datetime.fromisoformat(b["ends_at"]) - datetime.now(timezone.utc)).total_seconds()
        asyncio.get_event_loop().create_task(_timer(b["id"], left))
    except Exception:
        pass


def _p(user: dict, live_id: str, side: str) -> dict:
    return {"id": user["id"], "name": user.get("name") or user.get("host_name") or "BRUNO", "avatar": user.get("avatar_url") or user.get("avatar"), "live_id": live_id, "side": side}


class BattleBody(BaseModel):
    kind: str = "guests"  # guests | lives
    duration_s: int = 300
    target_live_id: Optional[str] = None


class RespondBody(BaseModel):
    accept: bool = True


async def _host_live(live_id: str, user_id: str) -> dict:
    db = _db()
    live = await db.lives.find_one({"id": live_id, "status": "live"}, {"_id": 0})
    if not live:
        raise HTTPException(status_code=404, detail="Live no encontrado")
    if live["host_id"] != user_id:
        raise HTTPException(status_code=403, detail="Solo el anfitrión puede hacer esto")
    return live


@router.get("/api/lives/battle/candidates")
async def battle_candidates(current_user: dict = Depends(get_current_user_from_token)):
    """Lives activos con los que se puede pedir una batalla (sin batalla en curso)."""
    db = _db()
    out = []
    async for lv in db.lives.find({"status": "live", "host_id": {"$ne": current_user["id"]}, "battle_id": {"$exists": False}}, {"_id": 0}).sort("viewer_count", -1).limit(40):
        if lv["host_id"] not in LV.live_connections.get(lv["id"], {}):
            continue
        out.append({"live_id": lv["id"], "host_id": lv["host_id"], "host_name": lv.get("host_name"), "host_avatar": lv.get("host_avatar"), "title": lv.get("title"),
                    "viewer_count": lv.get("viewer_count", 0), "category": lv.get("category"), "is_private": bool(lv.get("is_private"))})
    return out


@router.post("/api/lives/{live_id}/battle")
async def start_battle(live_id: str, body: BattleBody, current_user: dict = Depends(get_current_user_from_token)):
    db = _db()
    live = await _host_live(live_id, current_user["id"])
    if await active_battle_for(live_id):
        raise HTTPException(status_code=409, detail="Ya hay una batalla en curso")
    dur = body.duration_s if body.duration_s in DURATIONS else 300
    host = {"id": current_user["id"], "name": current_user.get("name"), "avatar_url": current_user.get("avatar_url")}
    if body.kind == "guests":
        guests = [g for g in live.get("guests") or [] if g.get("mode", "video") == "video"]
        if not guests:
            raise HTTPException(status_code=400, detail="Necesitas al menos un invitado con cámara para la batalla")
        parts = [_p(host, live_id, "a")] + [{"id": g["id"], "name": g.get("name"), "avatar": g.get("avatar"), "live_id": live_id, "side": f"g{i + 1}"} for i, g in enumerate(guests[:8])]
        start = datetime.now(timezone.utc)
        b = {"id": str(uuid.uuid4()), "kind": "guests", "status": "active", "live_ids": [live_id], "participants": parts, "scores": {}, "gifters": {}, "duration_s": dur,
             "created_at": now_iso(), "started_at": start.isoformat(), "ends_at": (start + timedelta(seconds=dur)).isoformat(), "invited_by": current_user["id"]}
        b["streaks"] = await _streaks([p["id"] for p in parts])
        await db.live_battles.insert_one(dict(b))
        await db.lives.update_one({"id": live_id}, {"$set": {"battle_id": b["id"]}})
        _schedule(b)
        await _broadcast_battle(b)
        return battle_public(b)
    if body.kind != "lives" or not body.target_live_id:
        raise HTTPException(status_code=400, detail="Elige el live rival")
    target = await db.lives.find_one({"id": body.target_live_id, "status": "live"}, {"_id": 0})
    if not target or target["host_id"] == current_user["id"]:
        raise HTTPException(status_code=404, detail="Ese live ya no está disponible")
    if await active_battle_for(target["id"]):
        raise HTTPException(status_code=409, detail="Ese live ya está en una batalla")
    b = {"id": str(uuid.uuid4()), "kind": "lives", "status": "pending", "live_ids": [live_id, target["id"]], "duration_s": dur, "scores": {}, "gifters": {},
         "participants": [_p(host, live_id, "a"), {"id": target["host_id"], "name": target.get("host_name"), "avatar": target.get("host_avatar"), "live_id": target["id"], "side": "b"}],
         "created_at": now_iso(), "expires_at": (datetime.now(timezone.utc) + timedelta(seconds=INVITE_TTL)).isoformat(), "invited_by": current_user["id"]}
    await db.live_battles.insert_one(dict(b))
    await LV._send_to(target["id"], target["host_id"], {"type": "battle_invite", "battle": battle_public(b), "from": {"name": current_user.get("name"), "avatar": current_user.get("avatar_url"), "live_title": live.get("title")}})
    try:
        from routers.notifications import notify_user
        await notify_user(target["host_id"], "battle_invite", f"{current_user.get('name') or 'Alguien'} te reta a una batalla", "Acepta en tu live", {"live_id": target["id"], "battle_id": b["id"]})
    except Exception:
        pass
    return battle_public(b)


@router.post("/api/battles/{battle_id}/respond")
async def respond_battle(battle_id: str, body: RespondBody, current_user: dict = Depends(get_current_user_from_token)):
    db = _db()
    b = await db.live_battles.find_one({"id": battle_id}, {"_id": 0})
    if not b or b["status"] != "pending":
        raise HTTPException(status_code=404, detail="La invitación ya no está disponible")
    rival = b["participants"][1]
    if rival["id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="Esta invitación no es para ti")
    if datetime.fromisoformat(b["expires_at"]) < datetime.now(timezone.utc):
        await db.live_battles.update_one({"id": battle_id}, {"$set": {"status": "expired"}})
        raise HTTPException(status_code=410, detail="La invitación expiró")
    if not body.accept:
        await db.live_battles.update_one({"id": battle_id}, {"$set": {"status": "declined"}})
        await LV._send_to(b["live_ids"][0], b["participants"][0]["id"], {"type": "battle_declined", "battle_id": battle_id, "by": current_user.get("name")})
        return {"declined": True}
    for lid in b["live_ids"]:
        if await active_battle_for(lid):
            raise HTTPException(status_code=409, detail="Uno de los lives ya está en otra batalla")
    start = datetime.now(timezone.utc)
    upd = {"status": "active", "started_at": start.isoformat(), "ends_at": (start + timedelta(seconds=b["duration_s"])).isoformat(), "streaks": await _streaks([p["id"] for p in b["participants"]])}
    await db.live_battles.update_one({"id": battle_id}, {"$set": upd})
    await db.lives.update_many({"id": {"$in": b["live_ids"]}}, {"$set": {"battle_id": battle_id}})
    b.update(upd)
    _schedule(b)
    await _broadcast_battle(b)
    return battle_public(b)


@router.post("/api/battles/{battle_id}/end")
async def end_battle(battle_id: str, current_user: dict = Depends(get_current_user_from_token)):
    db = _db()
    b = await db.live_battles.find_one({"id": battle_id}, {"_id": 0})
    if not b:
        raise HTTPException(status_code=404, detail="Batalla no encontrada")
    hosts = set()
    async for lv in db.lives.find({"id": {"$in": b["live_ids"]}}, {"_id": 0, "host_id": 1}):
        hosts.add(lv["host_id"])
    if current_user["id"] not in hosts:
        raise HTTPException(status_code=403, detail="Solo los anfitriones terminan la batalla")
    if b["status"] == "pending":
        await db.live_battles.update_one({"id": battle_id}, {"$set": {"status": "cancelled"}})
        return {"cancelled": True}
    b = await finalize_battle(battle_id)
    return battle_public(b)


@router.get("/api/lives/{live_id}/battle")
async def current_battle(live_id: str):
    b = await active_battle_for(live_id)
    if not b:
        db = _db()
        since = (datetime.now(timezone.utc) - timedelta(seconds=RESULT_SECONDS)).isoformat()
        b = await db.live_battles.find_one({"live_ids": live_id, "status": "ended", "ended_at": {"$gt": since}}, {"_id": 0})
    return {"battle": battle_public(b) if b else None}


@router.get("/api/battles/{battle_id}/rtc")
async def battle_rtc(battle_id: str, live_id: str = Query(...), current_user: dict = Depends(get_current_user_from_token)):
    """Conexión de solo lectura a la sala del rival (batalla entre lives) para quien está en uno de los dos lives."""
    db = _db()
    b = await db.live_battles.find_one({"id": battle_id, "status": "active", "kind": "lives"}, {"_id": 0})
    if not b or live_id not in b["live_ids"]:
        raise HTTPException(status_code=404, detail="Batalla no activa")
    mine = await db.lives.find_one({"id": live_id}, {"_id": 0})
    is_host = mine and mine["host_id"] == current_user["id"]
    if not is_host and current_user["id"] not in (mine or {}).get("participant_ids", []):
        raise HTTPException(status_code=403, detail="Entra primero al live")
    other_id = next(x for x in b["live_ids"] if x != live_id)
    other = await db.lives.find_one({"id": other_id, "status": "live"}, {"_id": 0})
    if not other or not other.get("room_name") or not LV._daily_ready():
        return {"rtc": None, "host_id": other["host_id"] if other else None}
    exp = min(other.get("room_exp") or int(time.time()) + 3600, int(time.time()) + 4 * 3600)
    res = await LV._daily("POST", "/meeting-tokens", {"properties": {"room_name": other["room_name"], "exp": exp, "is_owner": False, "user_name": current_user.get("name", "BRUNO"),
                                                                    "user_id": f"battle-{current_user['id']}", "permissions": {"hasPresence": False, "canSend": False, "canAdmin": False}}})
    return {"rtc": {"url": other.get("room_url"), "token": res["token"]}, "host_id": other["host_id"]}


# ═══════════════════════════ Pantallas (distribución) ═══════════════════════════
LAYOUTS = ("auto", "grid", "panel", "focus")
MAX_GUESTS = 8


class LayoutBody(BaseModel):
    mode: str = "auto"
    focus_id: Optional[str] = None
    max_guests: Optional[int] = Field(None, ge=1, le=MAX_GUESTS)


@router.post("/api/lives/{live_id}/layout")
async def set_layout(live_id: str, body: LayoutBody, current_user: dict = Depends(get_current_user_from_token)):
    db = _db()
    await _host_live(live_id, current_user["id"])
    lay = {"mode": body.mode if body.mode in LAYOUTS else "auto", "focus_id": body.focus_id}
    upd = {"layout": lay}
    if body.max_guests:
        upd["max_guests"] = body.max_guests
    await db.lives.update_one({"id": live_id}, {"$set": upd})
    await LV._broadcast(live_id, {"type": "layout", "layout": lay, "max_guests": body.max_guests})
    return {"layout": lay, "max_guests": body.max_guests}


class InviteBody(BaseModel):
    user_id: str
    mode: str = "video"  # video | audio (comentarista)


@router.post("/api/lives/{live_id}/guest/invite")
async def invite_guest(live_id: str, body: InviteBody, current_user: dict = Depends(get_current_user_from_token)):
    """El anfitrión invita a alguien a su live como invitado con cámara o como comentarista (solo voz)."""
    db = _db()
    live = await _host_live(live_id, current_user["id"])
    if body.user_id == current_user["id"]:
        raise HTTPException(status_code=400, detail="Eres el anfitrión")
    u = await db.users.find_one({"id": body.user_id}, {"_id": 0, "id": 1, "name": 1, "avatar_url": 1})
    if not u:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    mode = "audio" if body.mode == "audio" else "video"
    await db.lives.update_one({"id": live_id}, {"$pull": {"guest_invites": {"id": u["id"]}}})
    await db.lives.update_one({"id": live_id}, {"$push": {"guest_invites": {"id": u["id"], "mode": mode, "at": now_iso()}}})
    await LV._send_to(live_id, u["id"], {"type": "guest_invite", "mode": mode, "host_name": current_user.get("name")})
    try:
        from routers.notifications import notify_user
        await notify_user(u["id"], "live_invite", f"{current_user.get('name') or 'Alguien'} te invita a su live", "Comentarista" if mode == "audio" else "Invitado con cámara", {"live_id": live_id})
    except Exception:
        pass
    return {"invited": True, "mode": mode}


# ═══════════════════════════ Ranking del live ═══════════════════════════
@router.get("/api/lives/{live_id}/top-gifters")
async def top_gifters(live_id: str, limit: int = 20):
    db = _db()
    rows = await db.live_gift_totals.find({"live_id": live_id}, {"_id": 0}).sort("total", -1).limit(max(1, min(limit, 50))).to_list(50)
    return [{"rank": i + 1, "user_id": r["user_id"], "name": r.get("name"), "avatar": r.get("avatar"), "total": int(r.get("total", 0))} for i, r in enumerate(rows)]


# ═══════════════════════════ Productos en vivo ═══════════════════════════
class ProductsBody(BaseModel):
    product_ids: List[str] = Field(default_factory=list, max_length=6)


def _product_card(p: dict) -> dict:
    img = (p.get("images") or [None])[0]
    return {"id": p["id"], "title": p.get("title"), "price": p.get("price"), "currency": p.get("currency", "USD"), "image": img, "url": f"/mall/p/{p['id']}"}


@router.get("/api/lives/mine/products")
async def my_products(current_user: dict = Depends(get_current_user_from_token)):
    db = _db()
    rows = await db.marketplace_products.find({"seller_id": current_user["id"], "status": {"$nin": ["deleted", "removed"]}}, {"_id": 0}).sort("created_at", -1).limit(40).to_list(40)
    return [_product_card(p) for p in rows]


@router.get("/api/lives/{live_id}/products")
async def live_products(live_id: str):
    db = _db()
    live = await db.lives.find_one({"id": live_id}, {"_id": 0, "pinned_products": 1})
    ids = (live or {}).get("pinned_products") or []
    if not ids:
        return []
    by = {p["id"]: p async for p in db.marketplace_products.find({"id": {"$in": ids}}, {"_id": 0})}
    return [_product_card(by[i]) for i in ids if i in by]


@router.post("/api/lives/{live_id}/products")
async def pin_products(live_id: str, body: ProductsBody, current_user: dict = Depends(get_current_user_from_token)):
    db = _db()
    await _host_live(live_id, current_user["id"])
    ids = list(dict.fromkeys(body.product_ids))[:6]
    owned = {p["id"] async for p in db.marketplace_products.find({"id": {"$in": ids}, "seller_id": current_user["id"]}, {"_id": 0, "id": 1})}
    ids = [i for i in ids if i in owned]
    await db.lives.update_one({"id": live_id}, {"$set": {"pinned_products": ids}})
    cards = await live_products(live_id)
    await LV._broadcast(live_id, {"type": "products", "products": cards})
    return cards


async def ensure_indexes(db):
    try:
        await db.live_battles.create_index("id", unique=True)
        await db.live_battles.create_index([("live_ids", 1), ("status", 1)])
        await db.fan_scores.create_index([("host_id", 1), ("user_id", 1)], unique=True)
        await db.live_gift_totals.create_index([("live_id", 1), ("user_id", 1)], unique=True)
        await db.live_gift_totals.create_index([("live_id", 1), ("total", -1)])
    except Exception as e:  # pragma: no cover
        logger.warning(f"live_plus indexes: {e}")
