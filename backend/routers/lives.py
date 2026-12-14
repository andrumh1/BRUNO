"""
Lives Router - TikTok-style live streaming.

Video transport: WebRTC (host → each viewer) with signaling relayed over the
`/api/lives/{live_id}/ws` WebSocket. Private lives require a 6-char access
code that only the host can see/share.
"""

from fastapi import APIRouter, HTTPException, Depends, Header, WebSocket, WebSocketDisconnect, Query
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime, timezone, timedelta
import os
import re
import time
import uuid
import secrets
import string
import httpx
from utils.mentions import build_mentions, notify_mentions
from utils.locale import current_lang
from services import live_categories as LC

router = APIRouter(tags=["lives"])

db = None


def set_db(database):
    global db
    db = database


active_lives = {}       # {live_id: {host_id, viewers: [], started_at}}
live_connections = {}   # {live_id: {user_id: websocket}}

ICE_SERVERS = [
    {"urls": "stun:stun.l.google.com:19302"},
    {"urls": "stun:stun1.l.google.com:19302"},
    {"urls": "stun:stun2.l.google.com:19302"},
]


class CreateLiveRequest(BaseModel):
    title: str
    description: Optional[str] = ""
    category: Optional[str] = "general"
    is_private: bool = False
    ticket_price: Optional[float] = None  # entrada de pago (privados); None/0 = gratis
    ticket_currency: Optional[str] = "usd"
    allow_comments: bool = True
    allow_gifts: bool = True
    allow_likes: bool = True
    allow_share: bool = True
    record: bool = False
    cover_url: Optional[str] = None
    card_id: Optional[str] = None
    anti_capture: bool = True
    category_meta: Optional[dict] = None  # campos propios de la categoría (juego/plataforma, productos, nivel…)
    hashtags: Optional[List[str]] = None


HOST_STALE_SECONDS = 120   # live sin latido del anfitrión → se cierra (sin sesiones fantasma)
PREPARING_TTL_SECONDS = 900  # preparando sin "Iniciar" → se descarta


async def _refund_live_tickets(live_id: str, reason: str) -> dict:
    """Devuelve solas las entradas de un live que se canceló o nunca empezó. Idempotente; si Stripe falla queda `refund_pending` para reintento admin."""
    import stripe
    from starlette.concurrency import run_in_threadpool
    _stripe_ready = lambda: bool(stripe.api_key)
    done, pending = 0, 0
    async for e in db.ledger_entries.find({"kind": "live_ticket", "ref_id": live_id, "status": "paid"}, {"_id": 0}):
        try:
            if not _stripe_ready() or not e.get("payment_intent"):
                raise RuntimeError("stripe_unavailable")
            r = await run_in_threadpool(lambda: stripe.Refund.create(payment_intent=e["payment_intent"], metadata={"ledger_id": e["id"], "reason": reason, "auto": "live_not_started"}, idempotency_key=f"refund-{e['id']}-full"))
            await db.ledger_entries.update_one({"id": e["id"]}, {"$set": {"status": "refunded", "refunded_minor": e["total_minor"], "refund_id": r.id, "refund_reason": reason, "refunded_at": datetime.now(timezone.utc).isoformat()}})
            done += 1
        except Exception as ex:
            await db.ledger_entries.update_one({"id": e["id"]}, {"$set": {"refund_pending": True, "refund_reason": reason, "refund_error": str(getattr(ex, 'user_message', ex))[:160], "updated_at": datetime.now(timezone.utc).isoformat()}})
            pending += 1
        await db.live_tickets.delete_many({"live_id": live_id, "user_id": e["buyer_id"]})
        await db.notifications.insert_one({"id": str(uuid.uuid4()), "user_id": e["buyer_id"], "type": "refund", "message": f"El live «{e['name']}» no llegó a realizarse: te devolvemos {e['total_minor'] / 100:.2f} {e['currency'].upper()}" + ("" if done else " (en proceso)"), "target_id": live_id, "target_type": "live", "is_read": False, "created_at": datetime.now(timezone.utc).isoformat()})
    if done or pending:
        await db.lives.update_one({"id": live_id}, {"$set": {"tickets_refund": {"done": done, "pending": pending, "reason": reason, "at": datetime.now(timezone.utc).isoformat()}}})
    return {"refunded": done, "pending": pending}


async def _reap_stale_lives():
    """Cierra lives cuyo anfitrión desapareció y descarta preparaciones abandonadas (se ejecuta al listar)."""
    now = datetime.now(timezone.utc)
    stale = (now - timedelta(seconds=HOST_STALE_SECONDS)).isoformat()
    async for l in db.lives.find({"status": "live", "last_host_seen_at": {"$lt": stale}}, {"_id": 0, "id": 1, "started_at": 1}):
        try:
            dur = int((now - datetime.fromisoformat(l["started_at"])).total_seconds()) if l.get("started_at") else 0
        except ValueError:
            dur = 0
        await db.lives.update_one({"id": l["id"], "status": "live"}, {"$set": {"status": "ended", "ended_at": now.isoformat(), "duration_seconds": dur, "end_reason": "host_lost"}})
        await _broadcast(l["id"], {"type": "live_ended", "reason": "host_lost"})
    old = (now - timedelta(seconds=PREPARING_TTL_SECONDS)).isoformat()
    async for l in db.lives.find({"status": "preparing", "created_at": {"$lt": old}}, {"_id": 0, "id": 1}):
        await db.lives.update_one({"id": l["id"]}, {"$set": {"status": "cancelled", "ended_at": now.isoformat(), "end_reason": "abandoned"}})
        await _refund_live_tickets(l["id"], "abandoned")


class LiveComment(BaseModel):
    text: str
    mentions: List[str] = []  # ids elegidos en el selector de @
    mentions_map: Optional[dict] = None  # {handle: id}


class LiveGift(BaseModel):
    gift_type: str
    amount: int = 1


class JoinLiveRequest(BaseModel):
    access_code: Optional[str] = None


class ModerationAction(BaseModel):
    action: str  # pin | unpin | mute | unmute | kick | add_mod | remove_mod | settings
    user_id: Optional[str] = None
    comment_id: Optional[str] = None
    blocked_words: Optional[list[str]] = None
    allow_comments: Optional[bool] = None


DAILY_API = "https://api.daily.co/v1"
LIVE_MAX_PARTICIPANTS = 200


def _daily_ready() -> bool:
    return bool(os.environ.get("DAILY_API_KEY"))


async def _daily(method: str, path: str, body: Optional[dict] = None) -> dict:
    key = os.environ.get("DAILY_API_KEY")
    if not key:
        raise HTTPException(status_code=503, detail="Transmisiones no disponibles: falta configurar DAILY_API_KEY en el servidor")
    async with httpx.AsyncClient(timeout=20) as c:
        r = await c.request(method, DAILY_API + path, headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"}, json=body)
    if r.status_code >= 400 and not (method == "DELETE" and r.status_code == 404):
        raise HTTPException(status_code=502, detail=f"Daily.co: {r.text[:200]}")
    return r.json() if r.content else {}


async def _daily_token(room_name: str, user: dict, is_host: bool, exp: int) -> str:
    res = await _daily("POST", "/meeting-tokens", {"properties": {
        "room_name": room_name, "exp": min(exp, int(time.time()) + 4 * 3600), "is_owner": is_host,
        "user_name": user.get("name", "Usuario"), "user_id": user["id"], "eject_at_token_exp": True,
        "start_video_off": not is_host, "start_audio_off": not is_host,
        "permissions": {"hasPresence": True, "canSend": is_host, "canAdmin": is_host},
    }})
    return res["token"]


def _can_moderate(live: dict, user_id: str) -> bool:
    return user_id == live["host_id"] or user_id in (live.get("moderators") or [])


def _blocked(text: str, words: list) -> bool:
    low = (text or "").lower()
    return any(w and re.search(rf"\b{re.escape(w.lower())}\b", low) for w in words or [])


def _viewer_count(live_id: str, host_id: str) -> int:
    conns = live_connections.get(live_id, {})
    return max(0, len(conns) - (1 if host_id in conns else 0))


def _gen_code(n: int = 6) -> str:
    alphabet = string.ascii_uppercase + string.digits
    return "".join(secrets.choice(alphabet) for _ in range(n))


def _public(live: dict, viewer_id: Optional[str]) -> dict:
    """Strip private fields unless the requester is the host (the PIN hash never leaves the server)."""
    out = {k: v for k, v in live.items() if k not in ("_id", "access_code_hash")}
    if viewer_id != out.get("host_id"):
        out.pop("access_code", None)
    return out


# ───────── PIN privado: hash salado en `lives`, texto solo para el anfitrión en `live_secrets` ─────────
import hashlib

PIN_MAX_FAILS, PIN_LOCK_SECONDS = 5, 15 * 60


def _pin_hash(live_id: str, code: str) -> str:
    return hashlib.sha256(f"{live_id}:{os.environ.get('SECRET_KEY', '')}:{code.strip().upper()}".encode()).hexdigest()


async def _set_pin(live_id: str, code: str) -> None:
    await db.lives.update_one({"id": live_id}, {"$set": {"access_code_hash": _pin_hash(live_id, code)}, "$unset": {"access_code": ""}})
    await db.live_secrets.update_one({"live_id": live_id}, {"$set": {"access_code": code, "rotated_at": datetime.now(timezone.utc).isoformat()}}, upsert=True)


async def _host_pin(live_id: str) -> Optional[str]:
    sec = await db.live_secrets.find_one({"live_id": live_id}, {"_id": 0, "access_code": 1})
    return (sec or {}).get("access_code")


async def _has_grant(live_id: str, user_id: str) -> bool:
    return await db.live_access.find_one({"live_id": live_id, "user_id": user_id, "revoked": {"$ne": True}}, {"_id": 0, "id": 1}) is not None


async def _check_pin(live: dict, user_id: str, code: Optional[str]) -> None:
    """Valida el PIN con límite de intentos (5 fallos → 15 min). Concede acceso persistente al acertar."""
    if await _has_grant(live["id"], user_id):
        return
    key = {"live_id": live["id"], "user_id": user_id}
    att = await db.pin_attempts.find_one(key, {"_id": 0}) or {}
    now = time.time()
    if att.get("locked_until", 0) > now:
        raise HTTPException(status_code=429, detail={"code": "pin_locked", "message": f"Demasiados intentos. Prueba en {int((att['locked_until'] - now) // 60) + 1} min."})
    code = (code or "").strip().upper()
    if not code:
        raise HTTPException(status_code=403, detail={"code": "pin_required", "message": "Este live privado requiere PIN"})
    if _pin_hash(live["id"], code) != live.get("access_code_hash"):
        fails = (att.get("fails", 0) if att.get("window_start", 0) > now - PIN_LOCK_SECONDS else 0) + 1
        upd = {"fails": fails, "window_start": att.get("window_start") if fails > 1 else now, "last_fail": now}
        if fails >= PIN_MAX_FAILS:
            upd["locked_until"] = now + PIN_LOCK_SECONDS
        await db.pin_attempts.update_one(key, {"$set": upd}, upsert=True)
        left = max(0, PIN_MAX_FAILS - fails)
        raise HTTPException(status_code=403, detail={"code": "pin_invalid", "message": "PIN incorrecto" + (f" · te quedan {left} intentos" if left else " · acceso bloqueado 15 min")})
    await db.pin_attempts.delete_one(key)
    await db.live_access.update_one({"live_id": live["id"], "user_id": user_id}, {"$set": {"id": str(uuid.uuid4()), "live_id": live["id"], "user_id": user_id, "via": "pin", "granted_at": datetime.now(timezone.utc).isoformat(), "revoked": False}}, upsert=True)


def _age_from(birth: Optional[str]) -> Optional[int]:
    if not birth:
        return None
    try:
        d = datetime.fromisoformat(str(birth)[:10]).date()
    except ValueError:
        return None
    t = datetime.now(timezone.utc).date()
    return t.year - d.year - ((t.month, t.day) < (d.month, d.day))


async def _check_adult(user_id: str) -> None:
    """Privados = 18+. Edad declarada (fecha del perfil), validada en servidor; nunca se expone a terceros."""
    u = await db.users.find_one({"id": user_id}, {"_id": 0, "birth_date": 1})
    age = _age_from((u or {}).get("birth_date"))
    if age is None:
        raise HTTPException(status_code=428, detail={"code": "birth_date_required", "message": "Añade tu fecha de nacimiento para entrar a lives privados (solo mayores de 18)."})
    if age < 18:
        raise HTTPException(status_code=403, detail={"code": "underage", "message": "Los lives privados son solo para mayores de 18 años."})


async def _user_from_token(token: Optional[str]):
    from utils.security import resolve_user_dict_from_token
    return await resolve_user_dict_from_token(token) if token else None


async def get_current_user_from_token(authorization: str = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    user = await _user_from_token(authorization.replace("Bearer ", ""))
    if not user:
        raise HTTPException(status_code=401, detail="Invalid token")
    return user


async def get_optional_user(authorization: str = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        return None
    return await _user_from_token(authorization.replace("Bearer ", ""))


heart_windows: dict = {}
GIFT_VALUES = {"rose": 1, "heart": 5, "star": 10, "diamond": 50, "rocket": 100, "crown": 500}

LIVE_CATEGORIES = [
    {"id": "general", "name": "General", "icon": "radio"},
    {"id": "music", "name": "Música", "icon": "music"},
    {"id": "gaming", "name": "Gaming", "icon": "gamepad-2"},
    {"id": "talk", "name": "Charla", "icon": "message-circle"},
    {"id": "cooking", "name": "Cocina", "icon": "chef-hat"},
    {"id": "fitness", "name": "Fitness", "icon": "dumbbell"},
    {"id": "art", "name": "Arte", "icon": "palette"},
    {"id": "education", "name": "Educación", "icon": "graduation-cap"},
    {"id": "business", "name": "Negocios", "icon": "briefcase"},
    {"id": "technology", "name": "Tecnología", "icon": "cpu"},
]


async def _broadcast(live_id: str, message: dict, exclude: Optional[str] = None):
    for uid, ws in list(live_connections.get(live_id, {}).items()):
        if uid == exclude:
            continue
        try:
            await ws.send_json(message)
        except Exception:
            live_connections.get(live_id, {}).pop(uid, None)


# ============================================
# LIVE STREAM MANAGEMENT
# ============================================

@router.post("/api/lives")
async def create_live(request: CreateLiveRequest, current_user: dict = Depends(get_current_user_from_token)):
    if db is None:
        raise HTTPException(status_code=500, detail="Database not configured")

    await _reap_stale_lives()
    existing = await db.lives.find_one({"host_id": current_user["id"], "status": "live"})
    if existing:
        raise HTTPException(status_code=400, detail="Ya tienes un live activo")
    await db.lives.update_many({"host_id": current_user["id"], "status": "preparing"}, {"$set": {"status": "cancelled", "end_reason": "replaced"}})
    if not request.title.strip():
        raise HTTPException(status_code=400, detail="Ponle un título a tu live")
    if request.is_private and request.ticket_price and request.ticket_price > 0 and request.ticket_price < 0.5:
        raise HTTPException(status_code=400, detail="El precio mínimo de entrada es 0,50")
    if request.card_id and not await db.cards.find_one({"id": request.card_id, "user_id": current_user["id"]}, {"_id": 0, "id": 1}):
        raise HTTPException(status_code=400, detail="Solo puedes vincular una tarjeta tuya")

    if not _daily_ready():
        raise HTTPException(status_code=503, detail="Transmisiones no disponibles: falta configurar DAILY_API_KEY en el servidor")
    live_id = str(uuid.uuid4())
    room_name = f"bruno-live-{live_id[:13]}"
    exp = int(time.time()) + 6 * 3600
    room = await _daily("POST", "/rooms", {"name": room_name, "privacy": "private", "properties": {
        "exp": exp, "max_participants": LIVE_MAX_PARTICIPANTS, "eject_at_room_exp": True, "enable_chat": False,
        "enable_knocking": False, "enable_screenshare": request.category == "gamers", "start_video_off": False, "start_audio_off": False, "enable_recording": "cloud"}})
    host_token = await _daily_token(room_name, current_user, True, exp)
    live_doc = {
        "id": live_id,
        "room_name": room_name,
        "room_url": room.get("url"),
        "room_exp": exp,
        "moderators": [],
        "muted_user_ids": [],
        "banned_user_ids": [],
        "blocked_words": [],
        "pinned_comment": None,
        "host_id": current_user["id"],
        "host_name": current_user.get("name", "Usuario"),
        "host_avatar": current_user.get("avatar_url"),
        "host_official": bool(current_user.get("is_official")),
        "host_tier": current_user.get("subscription_tier", "free"),
        "title": request.title,
        "description": request.description,
        "category": LC.normalize(request.category),
        "category_meta": LC.clean_meta(request.category, request.category_meta),
        "hashtags": LC.clean_hashtags(request.hashtags),
        "is_private": request.is_private,
        "ticket_price_minor": (int(round(request.ticket_price * 100)) if (request.is_private and request.ticket_price and request.ticket_price > 0) else None),
        "ticket_currency": (request.ticket_currency or "usd").lower(),
        "anti_capture": request.anti_capture if request.is_private else False,
        "allow_comments": request.allow_comments,
        "allow_gifts": request.allow_gifts,
        "allow_likes": request.allow_likes,
        "allow_share": request.allow_share,
        "record_requested": request.record,
        "cover_url": request.cover_url,
        "card_id": request.card_id,
        "status": "preparing",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "last_host_seen_at": datetime.now(timezone.utc).isoformat(),
        "viewer_count": 0,
        "peak_viewers": 0,
        "total_viewers": 0,
        "total_gifts": 0,
        "total_gift_value": 0,
        "hearts_count": 0,
        "comments_count": 0,
        "started_at": None,
        "ended_at": None,
        "duration_seconds": 0,
        "thumbnail_url": request.cover_url,
    }
    await db.lives.insert_one(dict(live_doc))
    pin = None
    if request.is_private:
        pin = _gen_code()
        await _set_pin(live_id, pin)
    active_lives[live_id] = {"host_id": current_user["id"], "viewers": [], "started_at": datetime.now(timezone.utc)}
    live_connections[live_id] = {}
    return {**live_doc, "access_code": pin, "is_host": True, "rtc": {"url": live_doc["room_url"], "token": host_token}}


async def _notify_followers_live(current_user: dict, live_id: str, title: str):
    try:
        from utils.notification_realtime import emit_notification_ws
        now = datetime.now(timezone.utc).isoformat()
        async for f in db.follows.find({"following_id": current_user["id"]}, {"_id": 0, "follower_id": 1}).limit(2000):
            doc = {"id": str(uuid.uuid4()), "user_id": f["follower_id"], "actor_id": current_user["id"], "type": "live_started",
                   "target_id": live_id, "target_type": "live", "message": f"{current_user.get('name', 'Alguien')} está en vivo: {title}",
                   "is_read": False, "created_at": now}
            await db.notifications.insert_one(dict(doc))
            await emit_notification_ws(doc)
    except Exception:
        pass


@router.post("/api/lives/{live_id}/start")
async def start_live(live_id: str, current_user: dict = Depends(get_current_user_from_token)):
    """El anfitrión confirma que su cámara ya está publicando en la sala → solo entonces el live pasa a EN DIRECTO."""
    live = await db.lives.find_one({"id": live_id, "host_id": current_user["id"]}, {"_id": 0})
    if not live:
        raise HTTPException(status_code=404, detail="Live no encontrado")
    if live["status"] == "live":
        return {**live, "is_host": True}
    if live["status"] != "preparing":
        raise HTTPException(status_code=400, detail="Este live ya terminó")
    now = datetime.now(timezone.utc).isoformat()
    await db.lives.update_one({"id": live_id}, {"$set": {"status": "live", "started_at": now, "last_host_seen_at": now}})
    if not live.get("is_private"):
        await _notify_followers_live(current_user, live_id, live["title"])
    await _broadcast(live_id, {"type": "live_started"})
    return {**live, "status": "live", "started_at": now, "is_host": True}


@router.post("/api/lives/{live_id}/heartbeat")
async def live_heartbeat(live_id: str, current_user: dict = Depends(get_current_user_from_token)):
    r = await db.lives.update_one({"id": live_id, "host_id": current_user["id"], "status": {"$in": ["live", "preparing"]}}, {"$set": {"last_host_seen_at": datetime.now(timezone.utc).isoformat()}})
    return {"alive": r.matched_count == 1}


@router.post("/api/lives/{live_id}/cancel")
async def cancel_live(live_id: str, current_user: dict = Depends(get_current_user_from_token)):
    """Descarta una preparación (nunca llegó a emitir): sin resumen, sin notificaciones, libera la sala."""
    live = await db.lives.find_one({"id": live_id, "host_id": current_user["id"], "status": "preparing"}, {"_id": 0, "room_name": 1})
    if not live:
        raise HTTPException(status_code=404, detail="No hay ninguna preparación que cancelar")
    await db.lives.update_one({"id": live_id}, {"$set": {"status": "cancelled", "ended_at": datetime.now(timezone.utc).isoformat(), "end_reason": "host_cancelled"}})
    refunds = await _refund_live_tickets(live_id, "host_cancelled")
    if live.get("room_name"):
        try:
            await _daily("DELETE", f"/rooms/{live['room_name']}")
        except Exception:
            pass
    active_lives.pop(live_id, None)
    return {"cancelled": True, **refunds}


def _decorate(lv: dict) -> dict:
    """Mismo estado y conteo en listado y visor: espectadores reales por WS + anfitrión conectado."""
    lv["category"] = LC.normalize(lv.get("category"))
    if lv.get("status") == "live":
        lv["viewer_count"] = _viewer_count(lv["id"], lv["host_id"])
        lv["host_online"] = lv["host_id"] in live_connections.get(lv["id"], {})
    lv.setdefault("hearts_count", 0)
    lv["thumbnail_url"] = lv.get("thumbnail_url") or lv.get("cover_url")
    return lv


async def _with_badges(lives: list) -> list:
    from services.ranking_badge import badges_for
    badges = await badges_for([lv.get("host_id") for lv in lives])
    for lv in lives:
        lv["host_badge"] = badges.get(lv.get("host_id"))
        _decorate(lv)
    return lives


def _search_q(q: Optional[str]) -> dict:
    if not (q or "").strip():
        return {}
    rx = {"$regex": re.escape(q.strip()), "$options": "i"}
    return {"$or": [{"title": rx}, {"host_name": rx}, {"description": rx}, {"hashtags": rx}, {"category_meta.game": rx}]}


@router.get("/api/lives")
async def get_active_lives(category: Optional[str] = None, q: Optional[str] = None, limit: int = 20, offset: int = 0, current_user: Optional[dict] = Depends(get_optional_user)):
    if db is None:
        raise HTTPException(status_code=500, detail="Database not configured")
    await _reap_stale_lives()
    query = {"status": "live", "is_private": False, **_search_q(q)}
    if category:
        query["category"] = {"$in": [LC.normalize(category)] + [k for k, v in LC.LEGACY.items() if v == LC.normalize(category)]}
    lives = await db.lives.find(query, {"_id": 0, "access_code": 0, "access_code_hash": 0}).sort("viewer_count", -1).skip(offset).limit(limit).to_list(limit)
    lives = await _with_badges(lives)
    # Ranking v1 por afinidad de categoría (ver services/live_categories.rank_by_affinity)
    return LC.rank_by_affinity(lives, await LC.affinity_for_user(db, current_user["id"] if current_user else None))


@router.get("/api/lives/past")
async def get_past_lives(category: Optional[str] = None, q: Optional[str] = None, limit: int = 20, current_user: Optional[dict] = Depends(get_optional_user)):
    """Lives anteriores (finalizados, públicos), con repetición si el anfitrión la publicó."""
    query = {"status": "ended", "is_private": {"$ne": True}, **_search_q(q)}
    if category:
        query["category"] = LC.normalize(category)
    rows = await db.lives.find(query, {"_id": 0, "access_code": 0, "access_code_hash": 0, "muted_user_ids": 0, "banned_user_ids": 0, "blocked_words": 0}).sort("ended_at", -1).limit(max(1, min(limit, 50))).to_list(50)
    rows = await _with_badges(rows)
    return LC.rank_by_affinity(rows, await LC.affinity_for_user(db, current_user["id"] if current_user else None))


@router.get("/api/lives/history")
async def get_live_history(current_user: dict = Depends(get_current_user_from_token)):
    """Lives en los que este usuario estuvo (en vivo o ya finalizados)."""
    rows = await db.lives.find({"participant_ids": current_user["id"]}, {"_id": 0, "access_code": 0, "access_code_hash": 0, "muted_user_ids": 0, "banned_user_ids": 0, "blocked_words": 0}).sort("created_at", -1).limit(50).to_list(50)
    return await _with_badges(rows)


@router.get("/api/lives/search")
async def search_lives(q: str = Query("", max_length=80), category: Optional[str] = None, current_user: Optional[dict] = Depends(get_optional_user)):
    """Búsqueda unificada de lives: en vivo + próximos + anteriores (título, anfitrión, hashtags, juego)."""
    base = {**_search_q(q)}
    if category:
        base["category"] = LC.normalize(category)
    proj = {"_id": 0, "access_code": 0, "access_code_hash": 0, "muted_user_ids": 0, "banned_user_ids": 0, "blocked_words": 0}
    live = await _with_badges(await db.lives.find({**base, "status": "live", "is_private": False}, proj).sort("viewer_count", -1).limit(30).to_list(30))
    upcoming = await _with_badges(await db.lives.find({**base, "status": "scheduled", "is_private": {"$ne": True}}, proj).sort("scheduled_at", 1).limit(30).to_list(30))
    past = await _with_badges(await db.lives.find({**base, "status": "ended", "is_private": {"$ne": True}}, proj).sort("ended_at", -1).limit(30).to_list(30))
    return {"live": live, "upcoming": upcoming, "past": past}


@router.get("/api/live-categories")
async def live_categories_catalog():
    """Catálogo de categorías vivas (B-Live y B-Series) con su kit: hashtags listos y campos propios."""
    return LC.catalog(current_lang())


@router.get("/api/lives/categories")
async def get_live_categories():
    lang = current_lang()
    return [{"id": c["id"], "name": c["name"], "icon": c["icon"]} for c in LC.catalog(lang)]


@router.get("/api/lives/following")
async def get_following_lives(current_user: dict = Depends(get_current_user_from_token)):
    if db is None:
        raise HTTPException(status_code=500, detail="Database not configured")
    following = await db.follows.find({"follower_id": current_user["id"]}, {"following_id": 1}).to_list(1000)
    following_ids = [f["following_id"] for f in following]
    lives = await db.lives.find(
        {"host_id": {"$in": following_ids}, "status": "live"}, {"_id": 0, "access_code": 0}
    ).sort("started_at", -1).to_list(50)
    return lives


@router.get("/api/lives/mine/active")
async def get_my_active_live(current_user: dict = Depends(get_current_user_from_token)):
    live = await db.lives.find_one({"host_id": current_user["id"], "status": {"$in": ["live", "preparing"]}}, {"_id": 0})
    if not live:
        return {}
    out = {**_public(live, current_user["id"]), "is_host": True, "access_code": await _host_pin(live["id"]) if live.get("is_private") else None}
    if live.get("room_name") and _daily_ready():
        out["rtc"] = {"url": live.get("room_url"), "token": await _daily_token(live["room_name"], current_user, True, live.get("room_exp") or int(time.time()) + 3600)}
    return out


@router.get("/api/lives/by-code/{code}")
async def resolve_live_by_code(code: str):
    code = code.strip().upper()
    async for l in db.lives.find({"is_private": True, "status": "live"}, {"_id": 0, "id": 1, "title": 1, "host_name": 1, "access_code_hash": 1}):
        if l.get("access_code_hash") == _pin_hash(l["id"], code):
            return {"id": l["id"], "title": l["title"], "host_name": l["host_name"]}
    raise HTTPException(status_code=404, detail="Código inválido o live finalizado")


@router.get("/api/lives/upcoming")
async def list_scheduled(current_user: Optional[dict] = Depends(get_optional_user)):
    q = {"status": "scheduled", "scheduled_at": {"$gt": datetime.fromtimestamp(time.time() - 3600, tz=timezone.utc).isoformat()}}
    q["$or"] = [{"is_private": {"$ne": True}}] + ([{"host_id": current_user["id"]}] if current_user else [])
    items = await db.lives.find(q, {"_id": 0, "access_code": 0, "access_code_hash": 0, "muted_user_ids": 0, "banned_user_ids": 0, "blocked_words": 0}).sort("scheduled_at", 1).to_list(50)
    for it in items:
        _decorate(it)
    if current_user:
        mine = {r["live_id"] async for r in db.live_reminders.find({"user_id": current_user["id"]}, {"_id": 0, "live_id": 1})}
        for it in items:
            it["reminded"] = it["id"] in mine
            it["is_host"] = it["host_id"] == current_user["id"]
    return items


@router.get("/api/lives/{live_id}")
async def get_live_details(live_id: str, current_user: Optional[dict] = Depends(get_optional_user)):
    if db is None:
        raise HTTPException(status_code=500, detail="Database not configured")
    live = await db.lives.find_one({"id": live_id}, {"_id": 0})
    if not live:
        raise HTTPException(status_code=404, detail="Live not found")
    out = _public(live, current_user["id"] if current_user else None)
    from services.ranking_badge import badge_for
    out["host_badge"] = await badge_for(live["host_id"])
    not_host = (not current_user or current_user["id"] != live["host_id"])
    granted = bool(current_user) and not_host and live.get("is_private") and await _has_grant(live_id, current_user["id"])
    has_ticket = bool(current_user) and not_host and live.get("ticket_price_minor") and await db.live_tickets.find_one({"live_id": live_id, "user_id": current_user["id"]}, {"_id": 0, "id": 1}) is not None
    out["requires_ticket"] = bool(live.get("ticket_price_minor")) and not_host and not has_ticket
    out["ticket_price"] = (live["ticket_price_minor"] / 100) if live.get("ticket_price_minor") else None
    # PIN primero (una sola vez por usuario y live); la entrada de pago se pide después y nunca se salta con el PIN.
    out["requires_code"] = bool(live.get("is_private")) and not_host and not granted
    out["adults_only"] = bool(live.get("is_private"))
    out["is_host"] = bool(current_user) and current_user["id"] == live["host_id"]
    out["is_moderator"] = bool(current_user) and _can_moderate(live, current_user["id"])
    out["viewer_count"] = _viewer_count(live_id, live["host_id"]) if live.get("status") == "live" else live.get("viewer_count", 0)
    _decorate(out)
    out["host_handle"] = (await db.users.find_one({"id": live["host_id"]}, {"_id": 0, "username": 1}) or {}).get("username")
    if not out["is_moderator"]:
        for k in ("muted_user_ids", "banned_user_ids", "blocked_words", "room_name", "room_url"):
            out.pop(k, None)
    else:
        out["moderators_info"] = await _moderators_info(live.get("moderators") or [])
    return out


async def _moderators_info(ids: list) -> list:
    if not ids:
        return []
    return [{"id": u["id"], "name": u.get("name", "Usuario"), "avatar": u.get("avatar_url")} async for u in db.users.find({"id": {"$in": ids}}, {"_id": 0, "id": 1, "name": 1, "avatar_url": 1})]


@router.post("/api/lives/{live_id}/rotate-code")
async def rotate_access_code(live_id: str, current_user: dict = Depends(get_current_user_from_token)):
    live = await db.lives.find_one({"id": live_id, "status": "live"})
    if not live:
        raise HTTPException(status_code=404, detail="Live not found")
    if live["host_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="Solo el anfitrión puede cambiar el código")
    if not live.get("is_private"):
        raise HTTPException(status_code=400, detail="Este live no es privado")
    code = _gen_code()
    await _set_pin(live_id, code)
    # Nuevo PIN: bloquea nuevos ingresos con el anterior; quien ya entró (o pagó) conserva su acceso.
    return {"access_code": code}


@router.post("/api/lives/{live_id}/end")
async def end_live(live_id: str, current_user: dict = Depends(get_current_user_from_token)):
    if db is None:
        raise HTTPException(status_code=500, detail="Database not configured")
    live = await db.lives.find_one({"id": live_id})
    if not live:
        raise HTTPException(status_code=404, detail="Live not found")
    if live["host_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="Not authorized")
    if live["status"] == "preparing":
        return await cancel_live(live_id, current_user)
    if live["status"] != "live":
        raise HTTPException(status_code=400, detail="Live already ended")

    ended_at = datetime.now(timezone.utc)
    started_at = datetime.fromisoformat((live.get("started_at") or live.get("created_at") or ended_at.isoformat()).replace("Z", "+00:00"))
    duration = max(0, int((ended_at - started_at).total_seconds()))
    await db.lives.update_one(
        {"id": live_id},
        {"$set": {"status": "ended", "ended_at": ended_at.isoformat(), "duration_seconds": duration}},
    )

    active_lives.pop(live_id, None)
    rec = live.get("recording") or {}
    if rec.get("status") == "recording" and live.get("room_name"):
        try:
            await _daily("POST", f"/rooms/{live['room_name']}/recordings/stop")
        except HTTPException:
            pass
        await db.lives.update_one({"id": live_id}, {"$set": {"recording.status": "processing", "recording.stopped_at": ended_at.isoformat()}})
    elif rec.get("status") == "stopped":
        await db.lives.update_one({"id": live_id}, {"$set": {"recording.status": "processing"}})
    await _broadcast(live_id, {"type": "live_ended", "live_id": live_id})
    live_connections.pop(live_id, None)
    if live.get("room_name") and _daily_ready():
        try:
            await _daily("DELETE", f"/rooms/{live['room_name']}")
        except HTTPException:
            pass

    if duration >= 60:
        points = min(duration // 60, 100)
        await db.users.update_one({"id": current_user["id"]}, {"$inc": {"points": points}})
    return {"success": True, "duration_seconds": duration}


@router.post("/api/lives/{live_id}/join")
async def join_live(live_id: str, body: JoinLiveRequest = None, current_user: dict = Depends(get_current_user_from_token)):
    if db is None:
        raise HTTPException(status_code=500, detail="Database not configured")
    live = await db.lives.find_one({"id": live_id, "status": "live"}, {"_id": 0})
    if not live:
        raise HTTPException(status_code=404, detail="Live not found or ended")

    is_host = live["host_id"] == current_user["id"]
    if current_user["id"] in (live.get("banned_user_ids") or []):
        raise HTTPException(status_code=403, detail="Fuiste expulsado de este live")
    if live.get("is_private") and not is_host:
        # Orden: sesión → edad 18+ → PIN (con límite de intentos) → entrada pagada si la hay. El PIN nunca sustituye el pago.
        await _check_adult(current_user["id"])
        await _check_pin(live, current_user["id"], body.access_code if body else None)
        if live.get("ticket_price_minor"):
            ticket = await db.live_tickets.find_one({"live_id": live_id, "user_id": current_user["id"]}, {"_id": 0, "id": 1})
            if not ticket:
                raise HTTPException(status_code=402, detail={"code": "ticket_required", "message": "Este live requiere entrada de pago", "price_minor": live["ticket_price_minor"], "currency": live.get("ticket_currency", "usd")})

    if not is_host:
        state = active_lives.setdefault(live_id, {"host_id": live["host_id"], "viewers": [], "started_at": datetime.now(timezone.utc)})
        if current_user["id"] not in state["viewers"]:
            state["viewers"].append(current_user["id"])  # unique viewers for the whole session (no inflation on reconnect)
            await db.lives.update_one({"id": live_id}, {"$set": {"total_viewers": len(state["viewers"])}, "$addToSet": {"participant_ids": current_user["id"]}})

    rtc = None
    if live.get("room_name") and _daily_ready():
        rtc = {"url": live.get("room_url"), "token": await _daily_token(live["room_name"], current_user, is_host, live.get("room_exp") or int(time.time()) + 3600)}
    out = _public(live, current_user["id"])
    for k in ("muted_user_ids", "banned_user_ids", "blocked_words", "room_name", "room_url"):
        if not _can_moderate(live, current_user["id"]):
            out.pop(k, None)
    return {"success": True, "live": out, "is_host": is_host, "is_moderator": _can_moderate(live, current_user["id"]), "rtc": rtc}


@router.post("/api/lives/{live_id}/leave")
async def leave_live(live_id: str, current_user: dict = Depends(get_current_user_from_token)):
    if db is None:
        raise HTTPException(status_code=500, detail="Database not configured")
    return {"success": True}


@router.post("/api/lives/{live_id}/comment")
async def post_comment(live_id: str, comment: LiveComment, current_user: dict = Depends(get_current_user_from_token)):
    if db is None:
        raise HTTPException(status_code=500, detail="Database not configured")
    live = await db.lives.find_one({"id": live_id, "status": "live"})
    if not live:
        raise HTTPException(status_code=404, detail="Live not found or ended")
    if not live["allow_comments"] and not _can_moderate(live, current_user["id"]):
        raise HTTPException(status_code=403, detail="El anfitrión desactivó los comentarios")
    if current_user["id"] in (live.get("banned_user_ids") or []):
        raise HTTPException(status_code=403, detail="Fuiste expulsado de este live")
    if current_user["id"] in (live.get("muted_user_ids") or []):
        raise HTTPException(status_code=403, detail="El anfitrión te silenció en este live")
    if _blocked(comment.text, live.get("blocked_words")):
        raise HTTPException(status_code=422, detail="Tu mensaje contiene palabras bloqueadas por el anfitrión")
    since = datetime.fromtimestamp(time.time() - 5, tz=timezone.utc).isoformat()
    recent = await db.live_comments.count_documents({"live_id": live_id, "user_id": current_user["id"], "created_at": {"$gt": since}})
    if recent >= 3:
        raise HTTPException(status_code=429, detail="Estás enviando mensajes muy rápido")

    comment_doc = {
        "role": "host" if current_user["id"] == live["host_id"] else "moderator" if _can_moderate(live, current_user["id"]) else "viewer",
        "id": str(uuid.uuid4()),
        "live_id": live_id,
        "user_id": current_user["id"],
        "user_name": current_user.get("name", "Usuario"),
        "user_avatar": current_user.get("avatar_url"),
        "user_tier": current_user.get("subscription_tier", "free"),
        "text": comment.text[:200],
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    comment_doc["mentions"], comment_doc["mentions_map"] = await build_mentions(comment_doc["text"], comment.mentions, exclude_ids={current_user["id"]}, picked_map=comment.mentions_map)
    try:
        from routers.live_plus import fan_badge
        comment_doc["fan"] = await fan_badge(live["host_id"], live_id, current_user["id"])
    except Exception:
        comment_doc["fan"] = None
    await db.live_comments.insert_one(dict(comment_doc))
    await db.lives.update_one({"id": live_id}, {"$inc": {"comments_count": 1}})
    await _broadcast(live_id, {"type": "new_comment", "comment": comment_doc})
    await notify_mentions([{"id": i} for i in comment_doc["mentions"] if i not in (live.get("banned_user_ids") or [])], current_user["id"], current_user.get("name") or "Alguien", live_id, "live", f"el live de {live.get('host_name') or 'BRUNO'}", comment_doc["text"])
    return comment_doc


@router.post("/api/lives/{live_id}/moderation")
async def moderate_live(live_id: str, body: ModerationAction, current_user: dict = Depends(get_current_user_from_token)):
    live = await db.lives.find_one({"id": live_id, "status": "live"}, {"_id": 0})
    if not live:
        raise HTTPException(status_code=404, detail="Live not found or ended")
    uid = current_user["id"]
    host_only = body.action in ("add_mod", "remove_mod", "settings")
    if host_only and uid != live["host_id"]:
        raise HTTPException(status_code=403, detail="Solo el anfitrión puede hacer esto")
    if not _can_moderate(live, uid):
        raise HTTPException(status_code=403, detail="No tienes permisos de moderación")
    if body.user_id == live["host_id"] and body.action in ("mute", "kick", "add_mod", "remove_mod"):
        raise HTTPException(status_code=400, detail="No puedes aplicar esto al anfitrión")
    update, event = {}, None
    if body.action == "pin":
        c = await db.live_comments.find_one({"id": body.comment_id, "live_id": live_id}, {"_id": 0})
        if not c:
            raise HTTPException(status_code=404, detail="Comentario no encontrado")
        update = {"$set": {"pinned_comment": c}}; event = {"type": "pinned", "comment": c}
    elif body.action == "unpin":
        update = {"$set": {"pinned_comment": None}}; event = {"type": "pinned", "comment": None}
    elif body.action in ("mute", "unmute"):
        op = "$addToSet" if body.action == "mute" else "$pull"
        update = {op: {"muted_user_ids": body.user_id}}; event = {"type": "user_muted" if body.action == "mute" else "user_unmuted", "user_id": body.user_id}
    elif body.action == "kick":
        update = {"$addToSet": {"banned_user_ids": body.user_id}}; event = {"type": "user_kicked", "user_id": body.user_id}
        if live.get("room_name") and _daily_ready():
            try:
                await _daily("POST", f"/rooms/{live['room_name']}/eject", {"user_ids": [body.user_id], "ban": True})
            except HTTPException:
                pass
        ws = live_connections.get(live_id, {}).get(body.user_id)
        if ws:
            try:
                await ws.send_json({"type": "kicked"}); await ws.close(code=4005, reason="Kicked")
            except Exception:
                pass
    elif body.action in ("add_mod", "remove_mod"):
        op = "$addToSet" if body.action == "add_mod" else "$pull"
        update = {op: {"moderators": body.user_id}}; event = {"type": "moderators", "user_id": body.user_id, "added": body.action == "add_mod"}
    elif body.action == "settings":
        fields = {}
        if body.blocked_words is not None:
            fields["blocked_words"] = [w.strip().lower() for w in body.blocked_words if w.strip()][:100]
        if body.allow_comments is not None:
            fields["allow_comments"] = body.allow_comments
        update = {"$set": fields}; event = {"type": "settings", **fields}
    else:
        raise HTTPException(status_code=400, detail="Acción inválida")
    if update:
        await db.lives.update_one({"id": live_id}, update)
    if event:
        await _broadcast(live_id, event)
    fresh = await db.lives.find_one({"id": live_id}, {"_id": 0, "moderators": 1, "muted_user_ids": 1, "banned_user_ids": 1, "blocked_words": 1, "allow_comments": 1, "pinned_comment": 1})
    fresh["moderators_info"] = await _moderators_info(fresh.get("moderators") or [])
    if body.action in ("add_mod", "remove_mod"):
        await _send_to(live_id, body.user_id, {"type": "mod_status", "is_moderator": body.action == "add_mod"})
    return fresh


@router.post("/api/lives/{live_id}/heart")
async def send_heart(live_id: str, count: int = 1, current_user: dict = Depends(get_current_user_from_token)):
    """Corazones gratuitos agregados por el cliente (count ≤ 30 por envío) · respetan allow_likes."""
    live = await db.lives.find_one({"id": live_id, "status": "live"}, {"_id": 0, "allow_likes": 1, "banned_user_ids": 1})
    if not live:
        raise HTTPException(status_code=404, detail="El live no está activo")
    if live.get("allow_likes") is False:
        raise HTTPException(status_code=403, detail="El anfitrión desactivó los likes")
    if current_user["id"] in (live.get("banned_user_ids") or []):
        raise HTTPException(status_code=403, detail="No puedes interactuar en este live")
    n = max(1, min(int(count), 30))
    await db.lives.update_one({"id": live_id, "status": "live"}, {"$inc": {"hearts_count": n}})
    fresh = await db.lives.find_one({"id": live_id}, {"_id": 0, "hearts_count": 1})
    total = int((fresh or {}).get("hearts_count") or 0)
    await _broadcast(live_id, {"type": "heart", "user_id": current_user["id"], "count": n, "hearts_count": total})
    return {"success": True, "hearts_count": total}


@router.post("/api/lives/{live_id}/gift")
async def send_gift(live_id: str, gift: LiveGift, currency: str = "B", current_user: dict = Depends(get_current_user_from_token)):
    """Compatibilidad: el regalo de live usa el MISMO sistema Octo que la app (/credits/gift): débito real en Octo
    (Plata por defecto), corte de plataforma y abono al creador. Antes descontaba un saldo de «puntos» que no existía en la billetera."""
    from types import SimpleNamespace  # noqa: PLC0415
    from routers.credits import send_gift as octo_send_gift, GiftBody  # noqa: PLC0415
    if gift.gift_type not in GIFT_VALUES:
        raise HTTPException(status_code=400, detail="Invalid gift type")
    who = SimpleNamespace(id=current_user["id"], name=current_user.get("name") or "Usuario")
    return await octo_send_gift(GiftBody(live_id=live_id, gift_id=gift.gift_type, quantity=max(1, min(int(gift.amount or 1), 50)), currency=currency), who)


@router.get("/api/lives/{live_id}/comments")
async def get_live_comments(live_id: str, limit: int = 50, offset: int = 0):
    if db is None:
        raise HTTPException(status_code=500, detail="Database not configured")
    comments = await db.live_comments.find({"live_id": live_id}, {"_id": 0}).sort("created_at", -1).skip(offset).limit(limit).to_list(limit)
    return list(reversed(comments))


# ============================================
# WEBSOCKET — signaling + realtime events
# ============================================

@router.websocket("/api/lives/{live_id}/ws")
async def live_ws(websocket: WebSocket, live_id: str, token: str = Query(None), code: str = Query(None)):
    user = await _user_from_token(token)
    if not user:
        await websocket.close(code=4001, reason="Invalid token")
        return
    live = await db.lives.find_one({"id": live_id, "status": "live"}, {"_id": 0})
    if not live:
        await websocket.close(code=4004, reason="Live not found")
        return
    is_host = live["host_id"] == user["id"]
    if user["id"] in (live.get("banned_user_ids") or []):
        await websocket.close(code=4005, reason="Kicked")
        return
    if live.get("is_private") and not is_host and not await _has_grant(live_id, user["id"]):
        await websocket.accept()
        await websocket.send_json({"type": "error", "code": 4003, "detail": "Código de acceso incorrecto"})
        await websocket.close(code=4003, reason="Bad access code")
        return

    await websocket.accept()
    conns = live_connections.setdefault(live_id, {})
    stale = conns.get(user["id"])
    conns[user["id"]] = websocket
    if stale is not None and stale is not websocket:
        try:
            await stale.close(code=4000, reason="Replaced by a newer connection")
        except Exception:
            pass
    viewer = {"id": user["id"], "name": user.get("name", "Usuario"), "avatar_url": user.get("avatar_url")}

    await websocket.send_json({
        "type": "welcome", "is_host": is_host, "self_id": user["id"], "host_id": live["host_id"],
        "viewers": [uid for uid in conns.keys() if uid != live["host_id"]],
        "viewer_count": max(0, len(conns) - (1 if live["host_id"] in conns else 0)),
        "host_online": live["host_id"] in conns,
        "pinned_comment": live.get("pinned_comment"),
        "recording": (live.get("recording") or {}).get("status") == "recording",
    })
    if not is_host:
        vc = _viewer_count(live_id, live["host_id"])
        await db.lives.update_one({"id": live_id}, {"$set": {"viewer_count": vc}, "$max": {"peak_viewers": vc}})
        await _broadcast(live_id, {"type": "viewer_joined", "viewer": viewer, "viewer_count": vc}, exclude=user["id"])
    else:
        await _broadcast(live_id, {"type": "host_online"}, exclude=user["id"])

    try:
        while True:
            data = await websocket.receive_json()
            t = data.get("type")
            if t == "ping":
                await websocket.send_json({"type": "pong"})
            elif t == "heart":
                # Corazones gratuitos agregados (tap-tap): máx 30 por mensaje y 120 por 10 s por usuario · respetan allow_likes.
                n = max(1, min(int(data.get("count") or 1), 30))
                now_ts = time.time()
                win = heart_windows.setdefault((live_id, user["id"]), [now_ts, 0])
                if now_ts - win[0] > 10:
                    win[0], win[1] = now_ts, 0
                if win[1] + n > 120:
                    continue
                cur = await db.lives.find_one({"id": live_id, "status": "live"}, {"_id": 0, "allow_likes": 1})
                if not cur or cur.get("allow_likes") is False:
                    continue
                win[1] += n
                await db.lives.update_one({"id": live_id}, {"$inc": {"hearts_count": n}})
                _fresh = await db.lives.find_one({"id": live_id}, {"_id": 0, "hearts_count": 1})
                await _broadcast(live_id, {"type": "heart", "user_id": user["id"], "count": n, "hearts_count": int((_fresh or {}).get("hearts_count") or 0)})
    except WebSocketDisconnect:
        pass
    except Exception:
        pass
    finally:
        if conns.get(user["id"]) is not websocket:
            return  # superseded by a newer socket of the same user — keep the live one registered
        conns.pop(user["id"], None)
        if not is_host:
            vc = _viewer_count(live_id, live["host_id"])
            await db.lives.update_one({"id": live_id, "status": "live"}, {"$set": {"viewer_count": vc}})
            await _broadcast(live_id, {"type": "viewer_left", "viewer_id": user["id"], "viewer_count": vc})
        else:
            await _broadcast(live_id, {"type": "host_offline"})


# ═══════════════════════════ INVITADOS · ENCUESTAS · PREGUNTAS · PROGRAMACIÓN ═══════════════════════════
from fastapi import BackgroundTasks, Request  # noqa: E402
from routers.notifications import notify_user  # noqa: E402


class UserRef(BaseModel):
    user_id: str


class GuestRequestBody(BaseModel):
    mode: Optional[str] = "video"  # video | audio (comentarista, solo voz)


class PollCreate(BaseModel):
    question: str
    options: list[str]
    duration_s: Optional[int] = 120


class VoteBody(BaseModel):
    option_id: str


class QuestionBody(BaseModel):
    text: str


class ScheduleLiveRequest(CreateLiveRequest):
    scheduled_at: str  # ISO 8601


async def _live_or_404(live_id: str, status: str = "live") -> dict:
    live = await db.lives.find_one({"id": live_id, **({"status": status} if status else {})}, {"_id": 0})
    if not live:
        raise HTTPException(status_code=404, detail="Live not found or ended")
    return live


async def _send_to(live_id: str, user_id: str, payload: dict):
    ws = live_connections.get(live_id, {}).get(user_id)
    if ws:
        try:
            await ws.send_json(payload)
        except Exception:
            pass


def _mini(u: dict) -> dict:
    return {"id": u["id"], "name": u.get("name", "Usuario"), "avatar": u.get("avatar_url")}


# ─── Invitados (co-streaming) ────────────────────────────────────────────
@router.post("/api/lives/{live_id}/guest/request")
async def guest_request(live_id: str, body: Optional[GuestRequestBody] = None, current_user: dict = Depends(get_current_user_from_token)):
    live = await _live_or_404(live_id)
    if current_user["id"] == live["host_id"]:
        raise HTTPException(status_code=400, detail="Eres el anfitrión")
    if current_user["id"] in (live.get("banned_user_ids") or []):
        raise HTTPException(status_code=403, detail="Fuiste expulsado de este live")
    if not live.get("allow_guests", True):
        raise HTTPException(status_code=403, detail="El anfitrión no acepta invitados")
    mode = "audio" if (body and body.mode == "audio") else "video"
    req = {**_mini(current_user), "mode": mode, "at": datetime.now(timezone.utc).isoformat()}
    invite = next((i for i in live.get("guest_invites") or [] if i["id"] == current_user["id"]), None)
    if invite:  # el anfitrión ya lo invitó: entra directo
        req["mode"] = invite.get("mode", mode)
        await db.lives.update_one({"id": live_id}, {"$pull": {"guest_invites": {"id": current_user["id"]}}})
        await _accept_guest(live, req)
        return {"requested": True, "accepted": True}
    await db.lives.update_one({"id": live_id}, {"$pull": {"guest_requests": {"id": current_user["id"]}}})
    await db.lives.update_one({"id": live_id}, {"$push": {"guest_requests": req}})
    await _send_to(live_id, live["host_id"], {"type": "guest_request", "user": req})
    return {"requested": True}


@router.post("/api/lives/{live_id}/guest/cancel")
async def guest_cancel(live_id: str, current_user: dict = Depends(get_current_user_from_token)):
    live = await _live_or_404(live_id)
    await db.lives.update_one({"id": live_id}, {"$pull": {"guest_requests": {"id": current_user["id"]}, "guests": {"id": current_user["id"]}}})
    await _broadcast(live_id, {"type": "guest_removed", "user_id": current_user["id"]})
    await _send_to(live_id, live["host_id"], {"type": "guest_request_cancel", "user_id": current_user["id"]})
    return {"ok": True}


@router.post("/api/lives/{live_id}/guest/accept")
async def guest_accept(live_id: str, body: UserRef, current_user: dict = Depends(get_current_user_from_token)):
    live = await _live_or_404(live_id)
    if current_user["id"] != live["host_id"]:
        raise HTTPException(status_code=403, detail="Solo el anfitrión acepta invitados")
    guest = next((g for g in live.get("guest_requests") or [] if g["id"] == body.user_id), None)
    if not guest:
        raise HTTPException(status_code=404, detail="Solicitud no encontrada")
    await _accept_guest(live, guest)
    return {"accepted": True}


async def _accept_guest(live: dict, guest: dict):
    """Acepta a un invitado (con cámara o comentarista de solo voz). Hasta 8 a la vez (configurable por el anfitrión)."""
    live_id = live["id"]
    limit = int(live.get("max_guests") or 8)
    if len([g for g in live.get("guests") or [] if g["id"] != guest["id"]]) >= limit:
        raise HTTPException(status_code=400, detail=f"Máximo {limit} invitados a la vez")
    mode = guest.get("mode", "video")
    await db.lives.update_one({"id": live_id}, {"$pull": {"guest_requests": {"id": guest["id"]}, "guests": {"id": guest["id"]}}})
    await db.lives.update_one({"id": live_id}, {"$push": {"guests": guest}, "$addToSet": {"guest_history": guest["id"]}})
    token = None
    if _daily_ready() and live.get("room_name"):
        # invitado: publica audio/video (comentarista: solo audio) pero no administra
        res = await _daily("POST", "/meeting-tokens", {"properties": {"room_name": live["room_name"], "exp": min(live.get("room_exp") or int(time.time()) + 3600, int(time.time()) + 4 * 3600), "is_owner": False, "user_name": guest["name"], "user_id": guest["id"],
                                                                    "permissions": {"hasPresence": True, "canSend": ["audio"] if mode == "audio" else True, "canAdmin": False}}})
        token = res["token"]
    await _send_to(live_id, guest["id"], {"type": "guest_accepted", "mode": mode, "rtc": {"url": live.get("room_url"), "token": token}})
    await _broadcast(live_id, {"type": "guest_added", "user": guest})


@router.post("/api/lives/{live_id}/guest/reject")
async def guest_reject(live_id: str, body: UserRef, current_user: dict = Depends(get_current_user_from_token)):
    live = await _live_or_404(live_id)
    if not _can_moderate(live, current_user["id"]):
        raise HTTPException(status_code=403, detail="Sin permisos")
    await db.lives.update_one({"id": live_id}, {"$pull": {"guest_requests": {"id": body.user_id}}})
    await _send_to(live_id, body.user_id, {"type": "guest_rejected"})
    return {"rejected": True}


@router.post("/api/lives/{live_id}/guest/remove")
async def guest_remove(live_id: str, body: UserRef, current_user: dict = Depends(get_current_user_from_token)):
    live = await _live_or_404(live_id)
    if not _can_moderate(live, current_user["id"]):
        raise HTTPException(status_code=403, detail="Sin permisos")
    await db.lives.update_one({"id": live_id}, {"$pull": {"guests": {"id": body.user_id}}})
    await _send_to(live_id, body.user_id, {"type": "guest_removed_you"})
    await _broadcast(live_id, {"type": "guest_removed", "user_id": body.user_id})
    return {"removed": True}


# ─── Encuestas en vivo ────────────────────────────────────────────────────
def _poll_public(p: dict) -> dict:
    total = sum(o["votes"] for o in p["options"])
    return {"id": p["id"], "question": p["question"], "status": p["status"], "ends_at": p.get("ends_at"), "total": total,
            "options": [{**o, "pct": round(o["votes"] * 100 / total) if total else 0} for o in p["options"]]}


@router.post("/api/lives/{live_id}/polls")
async def create_live_poll(live_id: str, body: PollCreate, current_user: dict = Depends(get_current_user_from_token)):
    live = await _live_or_404(live_id)
    if not _can_moderate(live, current_user["id"]):
        raise HTTPException(status_code=403, detail="Sin permisos")
    opts = [o.strip() for o in body.options if o.strip()][:4]
    if len(opts) < 2 or not body.question.strip():
        raise HTTPException(status_code=422, detail="Pregunta y al menos 2 opciones")
    await db.live_polls.update_many({"live_id": live_id, "status": "open"}, {"$set": {"status": "closed"}})
    poll = {"id": str(uuid.uuid4()), "live_id": live_id, "question": body.question.strip()[:140], "status": "open",
            "options": [{"id": str(i), "text": t[:60], "votes": 0} for i, t in enumerate(opts)], "voters": {},
            "created_at": datetime.now(timezone.utc).isoformat(),
            "ends_at": datetime.fromtimestamp(time.time() + max(15, min(body.duration_s or 120, 3600)), tz=timezone.utc).isoformat()}
    await db.live_polls.insert_one(dict(poll))
    pub = _poll_public(poll)
    await _broadcast(live_id, {"type": "poll", "poll": pub})
    return pub


@router.post("/api/lives/{live_id}/polls/{poll_id}/vote")
async def vote_live_poll(live_id: str, poll_id: str, body: VoteBody, current_user: dict = Depends(get_current_user_from_token)):
    poll = await db.live_polls.find_one({"id": poll_id, "live_id": live_id}, {"_id": 0})
    if not poll or poll["status"] != "open" or (poll.get("ends_at") and poll["ends_at"] < datetime.now(timezone.utc).isoformat()):
        raise HTTPException(status_code=400, detail="La encuesta está cerrada")
    if body.option_id not in {o["id"] for o in poll["options"]}:
        raise HTTPException(status_code=422, detail="Opción inválida")
    prev = poll["voters"].get(current_user["id"])
    for o in poll["options"]:
        if o["id"] == prev:
            o["votes"] -= 1
        if o["id"] == body.option_id:
            o["votes"] += 1
    poll["voters"][current_user["id"]] = body.option_id
    await db.live_polls.update_one({"id": poll_id}, {"$set": {"options": poll["options"], "voters": poll["voters"]}})
    pub = _poll_public(poll)
    await _broadcast(live_id, {"type": "poll", "poll": pub})
    return {**pub, "my_vote": body.option_id}


@router.post("/api/lives/{live_id}/polls/{poll_id}/close")
async def close_live_poll(live_id: str, poll_id: str, current_user: dict = Depends(get_current_user_from_token)):
    live = await _live_or_404(live_id)
    if not _can_moderate(live, current_user["id"]):
        raise HTTPException(status_code=403, detail="Sin permisos")
    await db.live_polls.update_one({"id": poll_id, "live_id": live_id}, {"$set": {"status": "closed"}})
    poll = await db.live_polls.find_one({"id": poll_id}, {"_id": 0})
    pub = _poll_public(poll)
    await _broadcast(live_id, {"type": "poll", "poll": pub})
    return pub


@router.get("/api/lives/{live_id}/polls/current")
async def current_live_poll(live_id: str, current_user: dict = Depends(get_current_user_from_token)):
    poll = await db.live_polls.find_one({"live_id": live_id}, {"_id": 0}, sort=[("created_at", -1)])
    if not poll:
        return {}
    return {**_poll_public(poll), "my_vote": poll["voters"].get(current_user["id"])}


# ─── Preguntas y respuestas ───────────────────────────────────────────────
def _q_public(q: dict) -> dict:
    return {k: v for k, v in q.items() if k != "upvoters"} | {"upvotes": len(q.get("upvoters") or [])}


@router.get("/api/lives/{live_id}/questions")
async def list_live_questions(live_id: str):
    qs = await db.live_questions.find({"live_id": live_id}, {"_id": 0}).to_list(200)
    qs.sort(key=lambda q: (q.get("answered", False), -len(q.get("upvoters") or [])))
    return [_q_public(q) for q in qs]


@router.post("/api/lives/{live_id}/questions")
async def ask_live_question(live_id: str, body: QuestionBody, current_user: dict = Depends(get_current_user_from_token)):
    live = await _live_or_404(live_id)
    if current_user["id"] in (live.get("banned_user_ids") or []) or current_user["id"] in (live.get("muted_user_ids") or []):
        raise HTTPException(status_code=403, detail="No puedes participar en este live")
    if _blocked(body.text, live.get("blocked_words")):
        raise HTTPException(status_code=422, detail="Tu pregunta contiene palabras bloqueadas")
    q = {"id": str(uuid.uuid4()), "live_id": live_id, "text": body.text.strip()[:200], "user_id": current_user["id"], "user_name": current_user.get("name", "Usuario"),
         "user_avatar": current_user.get("avatar_url"), "upvoters": [current_user["id"]], "answered": False, "created_at": datetime.now(timezone.utc).isoformat()}
    await db.live_questions.insert_one(dict(q))
    pub = _q_public(q)
    await _broadcast(live_id, {"type": "question", "question": pub})
    return pub


@router.post("/api/lives/{live_id}/questions/{qid}/upvote")
async def upvote_live_question(live_id: str, qid: str, current_user: dict = Depends(get_current_user_from_token)):
    q = await db.live_questions.find_one({"id": qid, "live_id": live_id}, {"_id": 0})
    if not q:
        raise HTTPException(status_code=404, detail="Pregunta no encontrada")
    op = "$pull" if current_user["id"] in q.get("upvoters", []) else "$addToSet"
    await db.live_questions.update_one({"id": qid}, {op: {"upvoters": current_user["id"]}})
    q = await db.live_questions.find_one({"id": qid}, {"_id": 0})
    pub = _q_public(q)
    await _broadcast(live_id, {"type": "question", "question": pub})
    return pub


@router.post("/api/lives/{live_id}/questions/{qid}/answer")
async def answer_live_question(live_id: str, qid: str, current_user: dict = Depends(get_current_user_from_token)):
    live = await _live_or_404(live_id)
    if not _can_moderate(live, current_user["id"]):
        raise HTTPException(status_code=403, detail="Sin permisos")
    q = await db.live_questions.find_one({"id": qid, "live_id": live_id}, {"_id": 0})
    if not q:
        raise HTTPException(status_code=404, detail="Pregunta no encontrada")
    await db.live_questions.update_one({"id": qid}, {"$set": {"answered": not q.get("answered", False)}})
    q["answered"] = not q.get("answered", False)
    pub = _q_public(q)
    await _broadcast(live_id, {"type": "question", "question": pub, "highlight": q["answered"]})
    return pub


# ─── Programación + recordatorios ────────────────────────────────────────
@router.post("/api/lives/schedule")
async def schedule_live(request: ScheduleLiveRequest, current_user: dict = Depends(get_current_user_from_token)):
    try:
        when = datetime.fromisoformat(request.scheduled_at.replace("Z", "+00:00"))
    except ValueError:
        raise HTTPException(status_code=422, detail="Fecha inválida")
    if when <= datetime.now(timezone.utc):
        raise HTTPException(status_code=422, detail="La fecha debe ser futura")
    live_id = str(uuid.uuid4())
    doc = {"id": live_id, "host_id": current_user["id"], "host_name": current_user.get("name", "Usuario"), "host_avatar": current_user.get("avatar_url"), "host_official": bool(current_user.get("is_official")),
           "title": request.title[:120], "description": (request.description or "")[:500], "category": request.category or "general", "status": "scheduled",
           "scheduled_at": when.isoformat(), "is_private": request.is_private,
           "ticket_price_minor": (int(round(request.ticket_price * 100)) if (request.is_private and request.ticket_price and request.ticket_price > 0) else None), "ticket_currency": (request.ticket_currency or "usd").lower(),
           "allow_comments": request.allow_comments, "allow_gifts": request.allow_gifts, "created_at": datetime.now(timezone.utc).isoformat(), "reminder_count": 0,
           "viewer_count": 0, "total_viewers": 0, "peak_viewers": 0, "comment_count": 0, "like_count": 0, "gift_total": 0, "moderators": [], "muted_user_ids": [], "banned_user_ids": [], "blocked_words": []}
    await db.lives.insert_one(doc)
    if request.is_private:
        await _set_pin(doc["id"], _gen_code())
    doc["access_code"] = await _host_pin(doc["id"]) if request.is_private else None
    doc.pop("_id", None)
    return doc


@router.post("/api/lives/{live_id}/remind")
async def toggle_reminder(live_id: str, current_user: dict = Depends(get_current_user_from_token)):
    live = await _live_or_404(live_id, status="scheduled")
    existing = await db.live_reminders.find_one({"live_id": live_id, "user_id": current_user["id"]})
    if existing:
        await db.live_reminders.delete_one({"_id": existing["_id"]})
        await db.lives.update_one({"id": live_id}, {"$inc": {"reminder_count": -1}})
        return {"reminded": False}
    await db.live_reminders.insert_one({"live_id": live_id, "user_id": current_user["id"], "notified_pre": False, "created_at": datetime.now(timezone.utc).isoformat()})
    await db.lives.update_one({"id": live_id}, {"$inc": {"reminder_count": 1}})
    return {"reminded": True, "scheduled_at": live["scheduled_at"]}


@router.delete("/api/lives/{live_id}/scheduled")
async def cancel_scheduled(live_id: str, current_user: dict = Depends(get_current_user_from_token)):
    live = await _live_or_404(live_id, status="scheduled")
    if live["host_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="Solo el anfitrión")
    await db.lives.update_one({"id": live_id}, {"$set": {"status": "cancelled", "end_reason": "host_cancelled_scheduled"}})
    await _refund_live_tickets(live_id, "scheduled_cancelled")
    async for r in db.live_reminders.find({"live_id": live_id}, {"_id": 0, "user_id": 1}):
        await notify_user(r["user_id"], "live_cancelled", "Live cancelado", f"{live['host_name']} canceló «{live['title']}»", {"live_id": live_id}, "/lives")
    await db.live_reminders.delete_many({"live_id": live_id})
    return {"cancelled": True}


@router.post("/api/lives/{live_id}/go-live")
async def go_live_from_schedule(live_id: str, background: BackgroundTasks, current_user: dict = Depends(get_current_user_from_token)):
    """Convierte un live programado en live real (misma sala Daily que create_live) y avisa a quienes pidieron recordatorio."""
    live = await _live_or_404(live_id, status="scheduled")
    if live["host_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="Solo el anfitrión")
    if await db.lives.find_one({"host_id": current_user["id"], "status": "live"}):
        raise HTTPException(status_code=400, detail="Ya tienes un live activo")
    room_name = f"bruno-live-{live_id[:13]}"
    exp = int(time.time()) + 6 * 3600
    room = await _daily("POST", "/rooms", {"name": room_name, "privacy": "private", "properties": {"exp": exp, "max_participants": LIVE_MAX_PARTICIPANTS, "eject_at_room_exp": True, "enable_chat": False, "enable_knocking": False, "enable_screenshare": live.get("category") == "gamers", "enable_recording": "cloud"}})
    host_token = await _daily_token(room_name, current_user, True, exp)
    now = datetime.now(timezone.utc)
    await db.lives.update_one({"id": live_id}, {"$set": {"status": "preparing", "created_at": now.isoformat(), "last_host_seen_at": now.isoformat(), "room_name": room_name, "room_url": room.get("url"), "room_exp": exp}})
    active_lives[live_id] = {"host_id": current_user["id"], "viewers": [], "started_at": now}

    async def _notify():
        async for r in db.live_reminders.find({"live_id": live_id}, {"_id": 0, "user_id": 1}):
            await notify_user(r["user_id"], "live_started", "¡Empezó el live!", f"{live['host_name']} está en vivo: «{live['title']}»", {"live_id": live_id}, f"/lives/{live_id}")
    background.add_task(_notify)
    fresh = await db.lives.find_one({"id": live_id}, {"_id": 0})
    return {**_public(fresh, current_user["id"]), "access_code": await _host_pin(live_id) if fresh.get("is_private") else None, "is_host": True, "rtc": {"url": room.get("url"), "token": host_token}}


@router.post("/api/cron/live-reminders")
async def cron_live_reminders(request: Request, background: BackgroundTasks):
    """Cron (cada 5 min): avisa 10 min antes a quienes tocaron «Avisarme»."""
    async def _run():
        now = time.time()
        window_end = datetime.fromtimestamp(now + 11 * 60, tz=timezone.utc).isoformat()
        async for live in db.lives.find({"status": "scheduled", "scheduled_at": {"$lte": window_end, "$gt": datetime.fromtimestamp(now - 5 * 60, tz=timezone.utc).isoformat()}}, {"_id": 0}):
            async for r in db.live_reminders.find({"live_id": live["id"], "notified_pre": {"$ne": True}}, {"_id": 1, "user_id": 1}):
                await notify_user(r["user_id"], "live_reminder", "Tu live empieza pronto", f"«{live['title']}» de {live['host_name']} empieza en unos minutos", {"live_id": live["id"]}, "/lives")
                await db.live_reminders.update_one({"_id": r["_id"]}, {"$set": {"notified_pre": True}})
    background.add_task(_run)
    return {"ok": True}


# ─── Grabación (Daily cloud recording) · repetición · resumen ───────────────
class ReplayPublished(BaseModel):
    post_id: str


async def _host_live(live_id: str, user_id: str, require_live: bool = False) -> dict:
    live = await db.lives.find_one({"id": live_id}, {"_id": 0})
    if not live:
        raise HTTPException(status_code=404, detail="Live not found")
    if live["host_id"] != user_id:
        raise HTTPException(status_code=403, detail="Solo el anfitrión puede hacer esto")
    if require_live and live.get("status") != "live":
        raise HTTPException(status_code=400, detail="El live ya terminó")
    return live


@router.post("/api/lives/{live_id}/recording/start")
async def recording_start(live_id: str, current_user: dict = Depends(get_current_user_from_token)):
    live = await _host_live(live_id, current_user["id"], require_live=True)
    rec = live.get("recording") or {}
    if rec.get("status") == "recording":
        return rec
    try:
        r = await _daily("POST", f"/rooms/{live['room_name']}/recordings/start", {"layout": {"preset": "default"}})
    except HTTPException as e:
        detail = str(e.detail)
        low = detail.lower()
        if "hosting a call" in low:
            raise HTTPException(status_code=409, detail="La grabación empieza cuando tu cámara ya está en vivo. Espera a ver «En vivo» en verde e inténtalo de nuevo.")
        if "recording" in low or "plan" in low or "payment" in low or "billing" in low:
            raise HTTPException(status_code=402, detail="La grabación en la nube requiere activar facturación en la cuenta de Daily.co (plan de pago). El live sigue en vivo sin grabar.")
        raise
    rec = {"status": "recording", "id": r.get("recordingId") or r.get("id"), "started_at": datetime.now(timezone.utc).isoformat(), "segments": int(rec.get("segments") or 0) + 1}
    await db.lives.update_one({"id": live_id}, {"$set": {"recording": rec}})
    await _broadcast(live_id, {"type": "recording", "status": "recording"})
    return rec


@router.post("/api/lives/{live_id}/recording/stop")
async def recording_stop(live_id: str, current_user: dict = Depends(get_current_user_from_token)):
    live = await _host_live(live_id, current_user["id"], require_live=True)
    rec = live.get("recording") or {}
    if rec.get("status") != "recording":
        return rec or {"status": "none"}
    try:
        await _daily("POST", f"/rooms/{live['room_name']}/recordings/stop")
    except HTTPException:
        pass
    rec["status"] = "stopped"
    rec["stopped_at"] = datetime.now(timezone.utc).isoformat()
    await db.lives.update_one({"id": live_id}, {"$set": {"recording": rec}})
    await _broadcast(live_id, {"type": "recording", "status": "stopped"})
    return rec


def _import_replay_to_cloudinary(live_id: str, draft_id: str, download_link: str):
    """Background: copy the Daily recording into our Cloudinary so the draft never expires."""
    import cloudinary.uploader
    from pymongo import MongoClient
    client = MongoClient(os.environ["MONGO_URL"])
    sdb = client[os.environ["DB_NAME"]]
    try:
        up = cloudinary.uploader.upload(download_link, resource_type="video", folder="bruno/live-replays",
                                        eager=[{"format": "mp4", "video_codec": "h264", "width": 1080, "height": 1920, "crop": "limit"}], eager_async=True)
        url = up.get("secure_url")
        poster = url.rsplit(".", 1)[0] + ".jpg" if url else None
        sdb.post_drafts.update_one({"id": draft_id}, {"$set": {"media_url": url, "poster_url": poster, "media_meta": {"url": url, "poster_url": poster, "public_id": up.get("public_id"), "duration": up.get("duration")}, "expires_at": None}})
        sdb.lives.update_one({"id": live_id}, {"$set": {"recording.status": "ready", "recording.media_url": url}})
    except Exception as e:  # keep the external (expiring) link, be honest about it
        sdb.lives.update_one({"id": live_id}, {"$set": {"recording.status": "ready_external", "recording.import_error": str(e)[:200]}})
    finally:
        client.close()


@router.get("/api/lives/{live_id}/recording")
async def recording_status(live_id: str, background: BackgroundTasks, current_user: dict = Depends(get_current_user_from_token)):
    live = await _host_live(live_id, current_user["id"])
    rec = live.get("recording") or {"status": "none"}
    if rec.get("draft_id"):
        draft = await db.post_drafts.find_one({"id": rec["draft_id"]}, {"_id": 0})
        return {**rec, "draft": draft}
    if rec.get("status") in ("processing", "stopped") and rec.get("id") and live.get("status") == "ended":
        try:
            info = await _daily("GET", f"/recordings/{rec['id']}")
        except HTTPException:
            info = {}
        if info.get("status") == "finished":
            link = await _daily("GET", f"/recordings/{rec['id']}/access-link?valid_for_secs=43200")
            download = link.get("download_link")
            now = datetime.now(timezone.utc)
            draft = {"id": str(uuid.uuid4()), "user_id": current_user["id"], "media_url": download, "media_type": "video",
                     "media_meta": {"url": download, "duration": info.get("duration")}, "caption": f"Repetición del live · {live.get('title', '')}".strip(),
                     "trim_start": None, "trim_end": None, "cover_at": None, "poster_url": None, "live_id": live_id, "source": "live_replay",
                     "expires_at": (datetime.fromtimestamp(now.timestamp() + 43200, tz=timezone.utc)).isoformat(), "updated_at": now.isoformat()}
            await db.post_drafts.insert_one(dict(draft))
            rec = {**rec, "status": "importing", "draft_id": draft["id"], "duration": info.get("duration"), "finished_at": now.isoformat()}
            await db.lives.update_one({"id": live_id}, {"$set": {"recording": rec}})
            background.add_task(_import_replay_to_cloudinary, live_id, draft["id"], download)
            return {**rec, "draft": draft}
        if info.get("status"):
            rec = {**rec, "daily_status": info["status"]}
    return rec


@router.post("/api/lives/{live_id}/replay-published")
async def replay_published(live_id: str, body: ReplayPublished, background: BackgroundTasks, current_user: dict = Depends(get_current_user_from_token)):
    """Host published the replay as a video → notify everyone who was in the live."""
    live = await _host_live(live_id, current_user["id"])
    if (live.get("recording") or {}).get("replay_post_id"):
        return {"notified": 0, "already": True}
    ids = [u for u in set((live.get("participant_ids") or []) + (live.get("guest_history") or [])) if u != current_user["id"]]
    await db.lives.update_one({"id": live_id}, {"$set": {"recording.replay_post_id": body.post_id, "replay_post_id": body.post_id}})
    title = live.get("title", "live")
    msg = f"{current_user.get('name', 'El anfitrión')} publicó la repetición del live «{title}»"
    now = datetime.now(timezone.utc).isoformat()
    try:
        from utils.notification_realtime import emit_notification_ws
    except Exception:
        emit_notification_ws = None
    for uid in ids:
        doc = {"id": str(uuid.uuid4()), "user_id": uid, "actor_id": current_user["id"], "type": "live_replay", "target_id": body.post_id, "target_type": "post",
               "message": msg, "content": msg, "is_read": False, "created_at": now}
        await db.notifications.insert_one(dict(doc))
        if emit_notification_ws:
            try:
                await emit_notification_ws(doc)
            except Exception:
                pass
        background.add_task(notify_user, uid, "live_replay", "Repetición disponible", msg, {"post_id": body.post_id}, f"/reels?id={body.post_id}")
    return {"notified": len(ids)}


async def _live_money(live_id: str, host_id: str) -> dict:
    """Importes confirmados del ledger para este live (bruto, comisión, reembolsos, ganancia estimada)."""
    out = {"currency": "usd", "gross_minor": 0, "fee_minor": 0, "refunded_minor": 0, "net_minor": 0, "tickets_minor": 0, "gifts_minor": 0, "tickets_count": 0, "gifts_count": 0}
    async for e in db.ledger_entries.find({"ref_id": live_id, "seller_id": host_id, "status": {"$in": ["paid", "partially_refunded", "refunded"]}}, {"_id": 0, "kind": 1, "total_minor": 1, "fee_minor": 1, "seller_net_minor": 1, "refunded_minor": 1, "quantity": 1}):
        out["gross_minor"] += e["total_minor"]; out["fee_minor"] += e["fee_minor"]; out["refunded_minor"] += int(e.get("refunded_minor") or 0); out["net_minor"] += e["seller_net_minor"] - int(e.get("refunded_minor") or 0)
        if e["kind"] == "live_ticket":
            out["tickets_minor"] += e["total_minor"]; out["tickets_count"] += int(e.get("quantity") or 1)
        elif e["kind"] == "gift":
            out["gifts_minor"] += e["total_minor"]; out["gifts_count"] += int(e.get("quantity") or 1)
    return out


@router.get("/api/lives/{live_id}/summary")
async def live_summary(live_id: str, current_user: dict = Depends(get_current_user_from_token)):
    live = await _host_live(live_id, current_user["id"])
    questions = await db.live_questions.count_documents({"live_id": live_id})
    answered = await db.live_questions.count_documents({"live_id": live_id, "answered": True})
    polls = await db.live_polls.find({"live_id": live_id}, {"_id": 0, "options": 1}).to_list(50)
    poll_votes = sum(int(o.get("votes") or 0) for p in polls for o in (p.get("options") or []))
    duration = live.get("duration_seconds") or 0
    if live.get("status") == "live" and live.get("started_at"):
        duration = int((datetime.now(timezone.utc) - datetime.fromisoformat(live["started_at"].replace("Z", "+00:00"))).total_seconds())
    return {
        "id": live_id, "title": live.get("title"), "status": live.get("status"), "started_at": live.get("started_at"), "ended_at": live.get("ended_at"),
        "duration_seconds": duration, "peak_viewers": live.get("peak_viewers") or 0, "total_viewers": live.get("total_viewers") or len(live.get("participant_ids") or []),
        "comments": live.get("comments_count") or 0, "hearts": live.get("hearts_count") or 0, "gifts": live.get("total_gifts") or 0, "gift_value": live.get("total_gift_value") or 0,
        "questions": questions, "questions_answered": answered, "polls": len(polls), "poll_votes": poll_votes,
        "guests": len(set(live.get("guest_history") or [])), "recording": live.get("recording") or {"status": "none"}, "replay_post_id": live.get("replay_post_id"),
        "money": await _live_money(live_id, current_user["id"])
    }


class BirthDateBody(BaseModel):
    birth_date: str  # YYYY-MM-DD


@router.get("/api/lives/{live_id}/related")
async def live_related(live_id: str, current_user: Optional[dict] = Depends(get_optional_user)):
    """«Más de esta categoría»: otros lives (en vivo/próximos), series de la misma categoría y creadores destacados de la categoría."""
    live = await db.lives.find_one({"id": live_id}, {"_id": 0, "category": 1, "host_id": 1})
    if not live:
        raise HTTPException(status_code=404, detail="Live not found")
    cat = LC.normalize(live.get("category"))
    cats = [cat] + [k for k, v in LC.LEGACY.items() if v == cat]
    proj = {"_id": 0, "access_code": 0, "access_code_hash": 0, "muted_user_ids": 0, "banned_user_ids": 0, "blocked_words": 0}
    lives = await _with_badges(await db.lives.find({"id": {"$ne": live_id}, "category": {"$in": cats}, "is_private": {"$ne": True}, "status": {"$in": ["live", "scheduled"]}}, proj).sort([("status", 1), ("viewer_count", -1)]).limit(8).to_list(8))
    series = await db.series.find({"category": {"$in": cats}, "visibility": "public", "video_ids.0": {"$exists": True}}, {"_id": 0, "id": 1, "title": 1, "cover_url": 1, "user_id": 1, "video_ids": 1}).sort("updated_at", -1).limit(8).to_list(8)
    # Creadores destacados de la categoría: más lives recientes + series en la categoría
    pipe = [{"$match": {"category": {"$in": cats}, "status": {"$in": ["live", "ended", "scheduled"]}}}, {"$group": {"_id": "$host_id", "n": {"$sum": 1}, "viewers": {"$sum": {"$ifNull": ["$peak_viewers", 0]}}}}, {"$sort": {"n": -1, "viewers": -1}}, {"$limit": 12}]
    hosts = [r async for r in db.lives.aggregate(pipe)]
    ids = [h["_id"] for h in hosts if h["_id"] != live["host_id"]][:6]
    users = {u["id"]: u async for u in db.users.find({"id": {"$in": ids}}, {"_id": 0, "id": 1, "name": 1, "avatar_url": 1, "username": 1, "is_official": 1})}
    following = set()
    if current_user and ids:
        following = {f["following_id"] async for f in db.follows.find({"follower_id": current_user["id"], "following_id": {"$in": ids}}, {"_id": 0, "following_id": 1})}
    creators = [{**users[i], "lives_count": next(h["n"] for h in hosts if h["_id"] == i), "is_following": i in following} for i in ids if i in users]
    for sr in series:
        sr["count"] = len(sr.pop("video_ids", []) or [])
    return {"category": cat, "category_name": LC.BY_ID[cat]["name"][current_lang() if current_lang() in ("es", "en") else "es"], "lives": lives, "series": series, "creators": creators}


@router.get("/api/users/me/age-status")
async def my_age_status(current_user: dict = Depends(get_current_user_from_token)):
    u = await db.users.find_one({"id": current_user["id"]}, {"_id": 0, "birth_date": 1})
    age = _age_from((u or {}).get("birth_date"))
    return {"has_birth_date": age is not None, "is_adult": bool(age is not None and age >= 18), "verified": False}


@router.post("/api/users/me/birth-date")
async def set_birth_date(body: BirthDateBody, current_user: dict = Depends(get_current_user_from_token)):
    """Se declara una sola vez; correcciones posteriores solo vía soporte (evita eludir restricciones editándola)."""
    u = await db.users.find_one({"id": current_user["id"]}, {"_id": 0, "birth_date": 1})
    if (u or {}).get("birth_date"):
        raise HTTPException(status_code=409, detail="Tu fecha de nacimiento ya está registrada. Para corregirla, contacta con soporte.")
    age = _age_from(body.birth_date)
    if age is None or age < 0 or age > 120:
        raise HTTPException(status_code=400, detail="Fecha de nacimiento no válida")
    await db.users.update_one({"id": current_user["id"]}, {"$set": {"birth_date": body.birth_date[:10], "birth_date_set_at": datetime.now(timezone.utc).isoformat()}})
    return {"has_birth_date": True, "is_adult": age >= 18, "verified": False}


@router.get("/api/lives/{live_id}/host-stats")
async def live_host_stats(live_id: str, current_user: dict = Depends(get_current_user_from_token)):
    """Panel económico del anfitrión (solo host/moderador-host): importes reales confirmados del ledger."""
    live = await db.lives.find_one({"id": live_id}, {"_id": 0, "host_id": 1, "hearts_count": 1, "comments_count": 1, "total_viewers": 1, "peak_viewers": 1, "viewer_count": 1, "status": 1, "started_at": 1})
    if not live or live["host_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="Solo el anfitrión")
    agg = {"gift": {"gross": 0, "fee": 0, "net": 0, "count": 0, "refunded": 0}, "live_ticket": {"gross": 0, "fee": 0, "net": 0, "count": 0, "refunded": 0}}
    async for e in db.ledger_entries.find({"ref_id": live_id, "seller_id": current_user["id"], "status": {"$in": ["paid", "partially_refunded", "refunded"]}}, {"_id": 0, "kind": 1, "total_minor": 1, "fee_minor": 1, "seller_net_minor": 1, "refunded_minor": 1, "quantity": 1}):
        a = agg.get(e["kind"])
        if a is None:
            continue
        a["gross"] += e["total_minor"]; a["fee"] += e["fee_minor"]; a["net"] += e["seller_net_minor"]; a["count"] += int(e.get("quantity") or 1); a["refunded"] += int(e.get("refunded_minor") or 0)
    pending = sum(a["net"] - a["refunded"] for a in agg.values())
    return {"currency": "usd", "hearts": live.get("hearts_count", 0), "comments": live.get("comments_count", 0), "viewers_now": _viewer_count(live_id, live["host_id"]) if live.get("status") == "live" else 0,
            "unique_viewers": live.get("total_viewers", 0), "peak_viewers": live.get("peak_viewers", 0), "gifts": agg["gift"], "tickets": agg["live_ticket"],
            "bruno_fee_minor": agg["gift"]["fee"] + agg["live_ticket"]["fee"], "estimated_pending_minor": pending,
            "note": "Importes confirmados. Tu parte pasa a saldo disponible cuando el procesador liquida; los retiros se hacen desde Mis ingresos."}
