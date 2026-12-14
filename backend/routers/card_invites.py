"""Envíos de la tarjeta Invitación: lista de invitados con enlace personal ILIMITADO (sin tope de envíos tras activar la tarjeta).

Cada invitado recibe un enlace propio (/c/<card>?inv=<token>) que lo saluda por su nombre, muestra sus lugares y le deja confirmar
SIN cuenta BRUNO (sirve para eventos publicados en BRUNO y para eventos externos). El anfitrión ve quién abrió, quién confirmó y
cuántos lugares van confirmados. Se comparte por WhatsApp, correo, SMS o copiando el enlace.
"""
import secrets
import uuid
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from models.user import User
from utils.database import db
from utils.security import get_current_user

router = APIRouter(prefix="/api/card-invites", tags=["card-invites"])
INVITE_CARD_TYPES = ("invitacion",)


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _frontend() -> str:
    from routers.bruno_orders import _frontend as F  # noqa: PLC0415
    return F() or "https://brunocard.com"


async def _own_invitation(card_id: str, user: User) -> dict:
    c = await db.cards.find_one({"id": card_id, "user_id": user.id}, {"_id": 0})
    if not c:
        raise HTTPException(status_code=404, detail="Tarjeta no encontrada")
    if c.get("card_type") not in INVITE_CARD_TYPES:
        raise HTTPException(status_code=400, detail="Los envíos personalizados son de la tarjeta Invitación")
    return c


def _public_guest(g: dict) -> dict:
    return {"name": g["name"], "seats": g.get("seats", 1), "rsvp": g.get("rsvp")}


def _with_link(g: dict) -> dict:
    return {**g, "url": f"{_frontend()}/c/{g['card_id']}?inv={g['token']}"}


class GuestIn(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    seats: int = Field(1, ge=1, le=20)
    contact: Optional[str] = Field(None, max_length=120)  # teléfono o correo (opcional, solo para enviarle)
    group: Optional[str] = Field(None, max_length=40)     # familia, amigos, trabajo…


class GuestsIn(BaseModel):
    guests: List[GuestIn] = Field(..., min_length=1, max_length=500)


@router.post("/{card_id}/guests", status_code=201)
async def add_guests(card_id: str, body: GuestsIn, user: User = Depends(get_current_user)):
    """Agrega invitados (uno o en lote). Sin límite total: la Invitación activada se envía ilimitadamente."""
    card = await _own_invitation(card_id, user)
    from routers import card_activation as CA  # noqa: PLC0415
    if await CA.requires_activation(card):
        raise HTTPException(status_code=402, detail={"code": "activation_required", "message": "Activa tu Invitación para enviarla a tus invitados (envíos ilimitados)."})
    docs = [{"id": str(uuid.uuid4()), "card_id": card_id, "owner_id": user.id, "token": secrets.token_urlsafe(9), "name": g.name.strip(), "seats": g.seats,
             "contact": (g.contact or "").strip() or None, "group": (g.group or "").strip() or None, "rsvp": None, "rsvp_seats": None, "note": None,
             "opens": 0, "opened_at": None, "responded_at": None, "sent_at": None, "created_at": _now()} for g in body.guests]
    await db.card_invites.insert_many([dict(d) for d in docs])
    return {"guests": [_with_link(d) for d in docs]}


@router.get("/{card_id}/guests")
async def list_guests(card_id: str, user: User = Depends(get_current_user)):
    await _own_invitation(card_id, user)
    rows = await db.card_invites.find({"card_id": card_id}, {"_id": 0}).sort("created_at", 1).to_list(5000)
    yes = [r for r in rows if r.get("rsvp") == "yes"]
    stats = {"total": len(rows), "opened": sum(1 for r in rows if r.get("opens")), "yes": len(yes), "no": sum(1 for r in rows if r.get("rsvp") == "no"),
             "pending": sum(1 for r in rows if not r.get("rsvp")), "seats_invited": sum(int(r.get("seats") or 1) for r in rows),
             "seats_confirmed": sum(int(r.get("rsvp_seats") or r.get("seats") or 1) for r in yes), "unlimited": True}
    return {"guests": [_with_link(r) for r in rows], "stats": stats, "card_url": f"{_frontend()}/c/{card_id}"}


class GuestPatch(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=80)
    seats: Optional[int] = Field(None, ge=1, le=20)
    contact: Optional[str] = Field(None, max_length=120)
    group: Optional[str] = Field(None, max_length=40)
    sent: Optional[bool] = None


@router.patch("/{card_id}/guests/{gid}")
async def update_guest(card_id: str, gid: str, body: GuestPatch, user: User = Depends(get_current_user)):
    await _own_invitation(card_id, user)
    upd = {k: v for k, v in body.model_dump(exclude_none=True).items() if k != "sent"}
    if body.sent:
        upd["sent_at"] = _now()
    if upd:
        await db.card_invites.update_one({"id": gid, "card_id": card_id}, {"$set": upd})
    g = await db.card_invites.find_one({"id": gid, "card_id": card_id}, {"_id": 0})
    if not g:
        raise HTTPException(status_code=404, detail="Invitado no encontrado")
    return _with_link(g)


@router.delete("/{card_id}/guests/{gid}")
async def delete_guest(card_id: str, gid: str, user: User = Depends(get_current_user)):
    await _own_invitation(card_id, user)
    r = await db.card_invites.delete_one({"id": gid, "card_id": card_id})
    return {"deleted": bool(r.deleted_count)}


# ───────────── vista pública del invitado (sin cuenta) ─────────────
@router.get("/open/{token}")
async def open_invite(token: str):
    g = await db.card_invites.find_one({"token": token}, {"_id": 0})
    if not g:
        raise HTTPException(status_code=404, detail="Invitación no encontrada")
    upd = {"$inc": {"opens": 1}}
    if not g.get("opened_at"):
        upd["$set"] = {"opened_at": _now()}
    await db.card_invites.update_one({"token": token}, upd)
    return {"card_id": g["card_id"], "guest": _public_guest(g)}


class RsvpIn(BaseModel):
    rsvp: str = Field(..., pattern="^(yes|no)$")
    seats: Optional[int] = Field(None, ge=1, le=20)
    note: Optional[str] = Field(None, max_length=300)


@router.post("/open/{token}/rsvp")
async def rsvp(token: str, body: RsvpIn):
    g = await db.card_invites.find_one({"token": token}, {"_id": 0})
    if not g:
        raise HTTPException(status_code=404, detail="Invitación no encontrada")
    seats = min(int(body.seats or g.get("seats") or 1), int(g.get("seats") or 1)) if body.rsvp == "yes" else 0
    await db.card_invites.update_one({"token": token}, {"$set": {"rsvp": body.rsvp, "rsvp_seats": seats, "note": (body.note or "").strip() or None, "responded_at": _now()}})
    try:
        from routers.bruno_orders import _notify_user  # noqa: PLC0415
        card = await db.cards.find_one({"id": g["card_id"]}, {"_id": 0, "title": 1})
        msg = f"{g['name']} {'confirmó su asistencia' + (f' ({seats} lugares)' if seats > 1 else '') if body.rsvp == 'yes' else 'no podrá asistir'} a «{(card or {}).get('title') or 'tu invitación'}»."
        await _notify_user(g["owner_id"], "invite_rsvp", msg, g["card_id"], f"/cards/{g['card_id']}/invites", "BRUNO · Invitaciones")
    except Exception:  # noqa: BLE001 — el aviso nunca bloquea la respuesta del invitado
        pass
    return {"ok": True, "guest": _public_guest({**g, "rsvp": body.rsvp})}


async def ensure_indexes():
    await db.card_invites.create_index("token", unique=True, name="card_invites_token")
    await db.card_invites.create_index([("card_id", 1), ("created_at", 1)], name="card_invites_card")
