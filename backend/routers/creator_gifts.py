"""Regalos personalizados del creador: emoji o imagen + nombre + animación, precio en Octo Oro (equivalencia 1:1 a Plata/Bronce) y el creador elige qué Octo acepta.
Se muestran en SUS lives junto al catálogo; mismo corte de plataforma (30 %) en la misma moneda. Límites y animaciones en la configuración Octo (custom_gifts)."""
import re
import uuid
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from utils.security import get_current_user
from utils.database import db
from models.user import User
from services.financial import now_iso
from services import octo as O

router = APIRouter(prefix="/api/creator-gifts", tags=["creator-gifts"])
IMG_RE = re.compile(r"^https://res\.cloudinary\.com/.+\.(png|jpe?g|webp|gif)$", re.I)


class GiftIn(BaseModel):
    name: str = Field(..., min_length=1, max_length=24)
    emoji: Optional[str] = Field(None, max_length=8)
    image_url: Optional[str] = Field(None, max_length=400)
    animation: str = "float"
    price_minor: int = Field(..., ge=1)         # en Octo Oro (1 Oro = 1 ¢); Plata y Bronce por equivalencia
    accepted: List[str] = ["A", "B", "C"]       # qué Octo acepta este regalo
    active: bool = True


class GiftPatch(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=24)
    emoji: Optional[str] = Field(None, max_length=8)
    image_url: Optional[str] = Field(None, max_length=400)
    animation: Optional[str] = None
    price_minor: Optional[int] = Field(None, ge=1)
    accepted: Optional[List[str]] = None
    active: Optional[bool] = None
    sort: Optional[int] = None
    featured: Optional[bool] = None  # solo uno destacado por creador: aparece primero en el sheet de regalos


def _public(g: dict, cfg: dict) -> dict:
    return {**{k: g.get(k) for k in ("id", "creator_id", "name", "emoji", "image_url", "animation", "price_minor", "accepted", "active", "sort", "created_at", "updated_at")}, "featured": bool(g.get("featured")), "prices": O.prices_for_minor(int(g["price_minor"]), cfg), "custom": True}


def _validate(data: dict, cfg: dict):
    cg = cfg["custom_gifts"]
    if not cg.get("enabled", True):
        raise HTTPException(status_code=403, detail="Los regalos personalizados están desactivados")
    if "price_minor" in data and not int(cg["min_price_minor"]) <= int(data["price_minor"]) <= int(cg["max_price_minor"]):
        raise HTTPException(status_code=400, detail=f"El precio debe estar entre {O.fmt(cg['min_price_minor'], 'A', cfg)} y {O.fmt(cg['max_price_minor'], 'A', cfg)} ({cg['min_price_minor'] / 100:.2f}–{cg['max_price_minor'] / 100:,.2f} US$)")
    if "animation" in data and data["animation"] not in cg["animations"]:
        raise HTTPException(status_code=400, detail=f"Animación no válida ({', '.join(cg['animations'])})")
    if "accepted" in data:
        acc = [c for c in dict.fromkeys((x or "").upper() for x in (data["accepted"] or [])) if c in O.CURRENCIES]
        if not acc:
            raise HTTPException(status_code=400, detail="Elige al menos un tipo de Octo que acepte el regalo")
        data["accepted"] = acc
    if "image_url" in data and data["image_url"] and not IMG_RE.match(data["image_url"]):
        raise HTTPException(status_code=400, detail="La imagen debe subirse desde BRUNO (PNG, JPG, WEBP o GIF)")
    if "emoji" in data and data["emoji"] is not None:
        data["emoji"] = data["emoji"].strip()[:8]
    if "name" in data:
        data["name"] = data["name"].strip()


@router.get("/mine")
async def my_gifts(current_user: User = Depends(get_current_user)):
    cfg = await O.get_config()
    items = await db.creator_gifts.find({"creator_id": current_user.id}, {"_id": 0}).sort([("featured", -1), ("sort", 1), ("created_at", 1)]).to_list(100)
    return {"items": [_public(g, cfg) for g in items], "limits": cfg["custom_gifts"], "fee_pct": None, "names": cfg["names"], "short": cfg["short"], "unit": cfg["unit"]}


@router.get("/of/{user_id}")
async def gifts_of(user_id: str):
    cfg = await O.get_config()
    if not cfg["custom_gifts"].get("enabled", True):
        return {"items": []}
    items = await db.creator_gifts.find({"creator_id": user_id, "active": True}, {"_id": 0}).sort([("featured", -1), ("sort", 1), ("created_at", 1)]).to_list(50)
    return {"items": [_public(g, cfg) for g in items]}


@router.post("")
async def create_gift(body: GiftIn, current_user: User = Depends(get_current_user)):
    cfg = await O.get_config()
    data = body.model_dump()
    _validate(data, cfg)
    if not data.get("emoji") and not data.get("image_url"):
        raise HTTPException(status_code=400, detail="El regalo necesita un emoji o una imagen")
    n = await db.creator_gifts.count_documents({"creator_id": current_user.id})
    if n >= int(cfg["custom_gifts"]["max_per_creator"]):
        raise HTTPException(status_code=400, detail=f"Máximo {cfg['custom_gifts']['max_per_creator']} regalos propios; borra uno para crear otro")
    g = {"id": "cg_" + uuid.uuid4().hex[:12], "creator_id": current_user.id, **data, "sort": n, "created_at": now_iso(), "updated_at": now_iso()}
    await db.creator_gifts.insert_one(dict(g))
    return _public(g, cfg)


@router.patch("/{gift_id}")
async def update_gift(gift_id: str, body: GiftPatch, current_user: User = Depends(get_current_user)):
    cfg = await O.get_config()
    g = await db.creator_gifts.find_one({"id": gift_id, "creator_id": current_user.id}, {"_id": 0})
    if not g:
        raise HTTPException(status_code=404, detail="Regalo no encontrado")
    data = {k: v for k, v in body.model_dump().items() if v is not None}
    _validate(data, cfg)
    merged = {**g, **data}
    if not merged.get("emoji") and not merged.get("image_url"):
        raise HTTPException(status_code=400, detail="El regalo necesita un emoji o una imagen")
    if data.get("featured"):
        await db.creator_gifts.update_many({"creator_id": current_user.id, "id": {"$ne": gift_id}}, {"$set": {"featured": False}})
    await db.creator_gifts.update_one({"id": gift_id}, {"$set": {**data, "updated_at": now_iso()}})
    return _public({**merged, "updated_at": now_iso()}, cfg)


@router.delete("/{gift_id}")
async def delete_gift(gift_id: str, current_user: User = Depends(get_current_user)):
    r = await db.creator_gifts.delete_one({"id": gift_id, "creator_id": current_user.id})
    if not r.deleted_count:
        raise HTTPException(status_code=404, detail="Regalo no encontrado")
    return {"deleted": True}
