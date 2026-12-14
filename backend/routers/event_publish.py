"""Tarjeta Evento: publicar el evento en el Feed, el B-Map y la cartelera del B-Mall con un solo panel.

- Feed: crea una publicación que lleva la tarjeta del evento (una sola; al apagarlo se retira).
- B-Map: marca la ubicación del evento como pública → aparece en el mapa con la categoría «Evento» (requiere ubicación con coordenadas).
- B-Mall: entra en la cartelera de eventos del B-Mall (GET /api/events/board), ordenada por fecha y solo eventos próximos.
Requiere la tarjeta Evento activada (US$20) cuando el cobro de tarjetas está encendido.
"""
from datetime import datetime, timezone, timedelta
from typing import Optional
import re

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from models.user import User
from utils.database import db
from utils.security import get_current_user

router = APIRouter(prefix="/api", tags=["event-publish"])
EVENT_TYPES = ("evento",)
CATEGORIES = {"concierto": "Concierto", "festival": "Festival", "conferencia": "Conferencia", "taller": "Taller", "deportivo": "Deportivo", "feria": "Feria",
              "fiesta": "Fiesta", "cultural": "Cultural", "gastronomico": "Gastronómico", "religioso": "Religioso", "infantil": "Infantil", "networking": "Networking", "otro": "Otro"}


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


async def _own_event(card_id: str, user: User) -> dict:
    c = await db.cards.find_one({"id": card_id, "user_id": user.id}, {"_id": 0})
    if not c:
        raise HTTPException(status_code=404, detail="Tarjeta no encontrada")
    if c.get("card_type") not in EVENT_TYPES:
        raise HTTPException(status_code=400, detail="La publicación en Feed, B-Map y B-Mall es de la tarjeta Evento")
    return c


def _status(c: dict) -> dict:
    ep = c.get("event_publish") or {}
    loc = c.get("location") or {}
    return {"feed": bool(ep.get("feed_post_id")), "map": bool(loc.get("is_public_address") and loc.get("lat") is not None), "mall": bool(ep.get("mall")),
            "has_location": loc.get("lat") is not None and loc.get("lng") is not None, "feed_post_id": ep.get("feed_post_id"), "updated_at": ep.get("updated_at"),
            "categories": CATEGORIES}


@router.get("/event-publish/{card_id}")
async def publish_status(card_id: str, user: User = Depends(get_current_user)):
    return _status(await _own_event(card_id, user))


class PublishIn(BaseModel):
    feed: Optional[bool] = None
    map: Optional[bool] = None
    mall: Optional[bool] = None
    message: Optional[str] = Field(None, max_length=600)


@router.post("/event-publish/{card_id}")
async def publish(card_id: str, body: PublishIn, user: User = Depends(get_current_user)):
    c = await _own_event(card_id, user)
    from routers import card_activation as CA  # noqa: PLC0415
    if any([body.feed, body.map, body.mall]) and await CA.requires_activation(c):
        raise HTTPException(status_code=402, detail={"code": "activation_required", "message": "Activa tu tarjeta Evento para publicarla en el Feed, el B-Map y el B-Mall."})
    if c.get("is_draft") or c.get("is_public") is False:
        if any([body.feed, body.map, body.mall]):
            raise HTTPException(status_code=400, detail="Publica la tarjeta antes de anunciar el evento")
    ep = dict(c.get("event_publish") or {})
    upd = {}
    cf = c.get("custom_fields") or {}
    if body.feed is True and not ep.get("feed_post_id"):
        import uuid  # noqa: PLC0415
        when = " · ".join(x for x in [cf.get("eventDate"), cf.get("eventTime"), cf.get("venue")] if x)
        content = (body.message or "").strip() or f"🎉 {c.get('title') or 'Nuevo evento'}" + (f"\n📅 {when}" if when else "") + "\n¡Te espero! Toda la info y entradas en la tarjeta."
        now = _now()
        post = {"id": str(uuid.uuid4()), "user_id": user.id, "content": content[:1200], "media": [], "card_id": card_id, "post_type": "text", "visibility": "public", "is_pinned": False, "is_edited": False, "mentions": [],
                "hashtags": re.findall(r"#(\w+)", content)[:10], "likes_count": 0, "comments_count": 0, "shares_count": 0, "views": 0, "created_at": now, "updated_at": now, "source": "event_card"}
        await db.posts.insert_one(dict(post))
        ep["feed_post_id"] = post["id"]
    elif body.feed is False and ep.get("feed_post_id"):
        await db.posts.delete_one({"id": ep["feed_post_id"], "user_id": user.id})
        ep["feed_post_id"] = None
    if body.map is not None:
        loc = c.get("location") or {}
        if body.map and (loc.get("lat") is None or loc.get("lng") is None):
            raise HTTPException(status_code=400, detail={"code": "location_required", "message": "Agrega la ubicación del evento (dirección en el mapa) para mostrarlo en el B-Map."})
        upd["location.is_public_address"] = bool(body.map)
    if body.mall is not None:
        ep["mall"] = bool(body.mall)
    ep["updated_at"] = _now()
    upd["event_publish"] = ep
    if body.feed or body.map or body.mall:
        upd["show_in_feed"] = True
    await db.cards.update_one({"id": card_id}, {"$set": upd})
    return _status(await db.cards.find_one({"id": card_id}, {"_id": 0}))


# ───────────── cartelera pública (B-Mall y otras superficies) ─────────────
def _board_item(c: dict) -> dict:
    cf = c.get("custom_fields") or {}
    loc = c.get("location") or {}
    return {"id": c["id"], "title": c.get("title"), "subtitle": c.get("subtitle"), "banner_url": c.get("banner_url"), "avatar_url": c.get("avatar_url"),
            "date": cf.get("eventDate"), "time": cf.get("eventTime"), "venue": cf.get("venue"), "city": loc.get("city"), "category": cf.get("eventCategory"),
            "price": cf.get("ticketPrice"), "url": f"/c/{c['id']}"}


@router.get("/events/board")
async def events_board(where: str = Query("mall", pattern="^(mall|map|feed|all)$"), category: Optional[str] = None, limit: int = Query(30, ge=1, le=100)):
    today = (datetime.now(timezone.utc) - timedelta(days=1)).strftime("%Y-%m-%d")
    q = {"card_type": {"$in": list(EVENT_TYPES)}, "is_public": {"$ne": False}, "is_draft": {"$ne": True}, "custom_fields.eventDate": {"$gte": today}}
    if where == "mall":
        q["event_publish.mall"] = True
    elif where == "map":
        q["location.is_public_address"] = True
    elif where == "feed":
        q["event_publish.feed_post_id"] = {"$nin": [None, ""]}
    else:
        q["$or"] = [{"event_publish.mall": True}, {"location.is_public_address": True}, {"event_publish.feed_post_id": {"$nin": [None, ""]}}]
    if category:
        q["custom_fields.eventCategory"] = category
    rows = await db.cards.find(q, {"_id": 0}).sort("custom_fields.eventDate", 1).limit(limit).to_list(limit)
    return {"events": [_board_item(c) for c in rows], "categories": CATEGORIES}
