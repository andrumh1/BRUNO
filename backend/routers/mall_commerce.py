"""MALL · Fase 2: reseñas de tienda (solo compradores), plataformas de domicilio (catálogo admin) y ventas por tienda para el dueño."""
import re
import uuid
from typing import Optional, List

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from utils.database import db
from utils.security import get_current_user, get_current_user_optional
from models.user import User
from services import mall as M
from services.financial import is_admin
from routers import money

router = APIRouter(prefix="/mall", tags=["mall-commerce"])

REVIEWABLE_STATUSES = ("delivered",)  # una reseña por pedido ENTREGADO
REVIEW_WINDOW_DAYS = 90


class ReviewBody(BaseModel):
    order_id: str
    rating: int = Field(ge=1, le=5)
    comment: Optional[str] = Field(default=None, max_length=500)
    photos: List[str] = Field(default_factory=list, max_length=3)  # hasta 3 fotos subidas a BRUNO (https)


class ReplyBody(BaseModel):
    text: str = Field(min_length=1, max_length=400)


class PartnerBody(BaseModel):
    id: Optional[str] = Field(default=None, max_length=40)
    name: str = Field(min_length=2, max_length=40)
    type: str = "platform"
    url_hint: Optional[str] = Field(default=None, max_length=300)
    logo_url: Optional[str] = Field(default=None, max_length=500)
    color: Optional[str] = Field(default=None, max_length=7)
    country: Optional[str] = Field(default=None, max_length=60)
    phone: Optional[str] = Field(default=None, max_length=30)  # empresas locales de domicilio
    active: bool = True


def _review_out(r: dict, users: dict) -> dict:
    u = users.get(r["user_id"]) or {}
    return {"id": r["id"], "store_id": r["store_id"], "rating": r["rating"], "comment": r.get("comment"), "created_at": r["created_at"], "reply": r.get("reply"),
            "order_code": (r.get("order_id") or "")[:8].upper(), "user": {"id": r["user_id"], "name": u.get("name") or "Cliente", "username": u.get("username"), "avatar_url": u.get("avatar_url")},
            "items": r.get("items") or [], "photos": [] if r.get("photos_hidden") else (r.get("photos") or []), "photos_hidden": bool(r.get("photos_hidden")), "photos_count": len(r.get("photos") or [])}


async def _users(ids) -> dict:
    ids = list({i for i in ids if i})
    return {u["id"]: u for u in await db.users.find({"id": {"$in": ids}}, {"_id": 0, "id": 1, "name": 1, "username": 1, "avatar_url": 1}).to_list(len(ids) or 1)} if ids else {}


# ───────────── reseñas ─────────────
@router.get("/stores/{store_id}/reviews")
async def store_reviews(store_id: str, skip: int = 0, limit: int = Query(20, le=50), current_user: Optional[User] = Depends(get_current_user_optional)):
    s = await db.mall_stores.find_one({"id": store_id, "status": "active"}, {"_id": 0, "id": 1, "owner_id": 1, "rating_avg": 1, "rating_count": 1, "rating_dist": 1})
    if not s:
        raise HTTPException(status_code=404, detail="Tienda no disponible")
    rows = await db.mall_store_reviews.find({"store_id": store_id, "status": "visible"}, {"_id": 0}).sort("created_at", -1).skip(skip).limit(limit).to_list(limit)
    users = await _users([r["user_id"] for r in rows])
    mine = await db.mall_store_reviews.find({"store_id": store_id, "user_id": current_user.id, "status": "visible"}, {"_id": 0, "id": 1, "order_id": 1}).to_list(50) if current_user else []
    photos = []
    async for r in db.mall_store_reviews.find({"store_id": store_id, "status": "visible", "photos_hidden": {"$ne": True}, "photos.0": {"$exists": True}}, {"_id": 0, "id": 1, "photos": 1, "rating": 1}).sort("created_at", -1).limit(12):
        photos.extend({"url": u, "review_id": r["id"], "rating": r["rating"]} for u in r["photos"][:3])
    return {"reviews": [_review_out(r, users) for r in rows], "summary": {"rating_avg": s.get("rating_avg"), "rating_count": int(s.get("rating_count") or 0), "rating_dist": s.get("rating_dist") or {}},
            "is_owner": bool(current_user and current_user.id == s["owner_id"]), "is_admin": bool(current_user and is_admin(current_user)), "my_review_ids": [m["id"] for m in mine], "customer_photos": photos[:12]}


@router.get("/stores/{store_id}/reviews/eligibility")
async def review_eligibility(store_id: str, current_user: User = Depends(get_current_user)):
    """Pedidos entregados en esta tienda que el comprador aún no ha reseñado."""
    reviewed = {r["order_id"] for r in await db.mall_store_reviews.find({"store_id": store_id, "user_id": current_user.id}, {"_id": 0, "order_id": 1}).to_list(200)}
    orders = await db.marketplace_orders.find({"buyer_id": current_user.id, "status": {"$in": list(REVIEWABLE_STATUSES)}, "$or": [{"store_id": store_id}, {"store_ids": store_id}]}, {"_id": 0, "id": 1, "items": 1, "updated_at": 1, "created_at": 1}).sort("created_at", -1).to_list(50)
    pending = [{"order_id": o["id"], "code": o["id"][:8].upper(), "items": [i.get("title") for i in (o.get("items") or [])][:4], "delivered_at": o.get("updated_at")} for o in orders if o["id"] not in reviewed]
    return {"can_review": bool(pending), "pending_orders": pending, "rule": "Solo quien ya compró o pidió en esta tienda puede reseñarla: una reseña por pedido entregado."}


@router.post("/stores/{store_id}/reviews", status_code=201)
async def create_review(store_id: str, body: ReviewBody, current_user: User = Depends(get_current_user)):
    s = await db.mall_stores.find_one({"id": store_id, "status": "active"}, {"_id": 0, "id": 1, "owner_id": 1, "name": 1})
    if not s:
        raise HTTPException(status_code=404, detail="Tienda no disponible")
    if s["owner_id"] == current_user.id:
        raise HTTPException(status_code=400, detail="No puedes reseñar tu propia tienda")
    o = await db.marketplace_orders.find_one({"id": body.order_id, "buyer_id": current_user.id}, {"_id": 0})
    if not o or (o.get("store_id") != store_id and store_id not in (o.get("store_ids") or [])):
        raise HTTPException(status_code=403, detail={"code": "not_buyer", "message": "Solo quien ya compró o pidió en esta tienda puede dejar una reseña"})
    if o.get("status") not in REVIEWABLE_STATUSES:
        raise HTTPException(status_code=400, detail={"code": "not_delivered", "message": "Podrás reseñar cuando el pedido esté marcado como entregado"})
    if await db.mall_store_reviews.find_one({"order_id": body.order_id}, {"_id": 1}):
        raise HTTPException(status_code=409, detail="Este pedido ya tiene una reseña")
    M.rate_limit(f"review:{current_user.id}", 20)
    comment = (body.comment or "").strip() or None
    photos = []
    for u in body.photos:
        u = (u or "").strip()
        if not u.startswith("https://") or len(u) > 500:
            raise HTTPException(status_code=400, detail="Las fotos deben ser archivos subidos a BRUNO (https)")
        if u not in photos:
            photos.append(u)
    ts = M.now_iso()
    doc = {"id": str(uuid.uuid4()), "store_id": store_id, "user_id": current_user.id, "order_id": body.order_id, "rating": int(body.rating), "comment": comment, "status": "visible", "photos": photos[:3], "photos_hidden": False,
           "items": [i.get("title") for i in (o.get("items") or []) if i.get("store_id") in (None, store_id)][:4], "reply": None, "created_at": ts, "updated_at": ts}
    await db.mall_store_reviews.insert_one(dict(doc))
    summary = await M.refresh_store_rating(store_id)
    try:
        notif = {"id": str(uuid.uuid4()), "user_id": s["owner_id"], "actor_id": current_user.id, "type": "mall_store_review", "message": f"{current_user.name} dejó {body.rating}★ a «{s['name']}»", "target_id": store_id,
                 "target_type": "mall_store", "url": f"/mall/store/{store_id}?tab=home#reviews", "is_read": False, "created_at": ts}
        await db.notifications.insert_one(dict(notif))
        from utils.notification_realtime import emit_notification_ws
        await emit_notification_ws(notif)
    except Exception:  # noqa: BLE001
        pass
    return {**_review_out(doc, await _users([current_user.id])), "summary": summary}


@router.post("/reviews/{review_id}/reply")
async def reply_review(review_id: str, body: ReplyBody, current_user: User = Depends(get_current_user)):
    r = await db.mall_store_reviews.find_one({"id": review_id, "status": "visible"}, {"_id": 0})
    if not r:
        raise HTTPException(status_code=404, detail="Reseña no encontrada")
    s = await db.mall_stores.find_one({"id": r["store_id"]}, {"_id": 0, "owner_id": 1})
    if not s or (s["owner_id"] != current_user.id and not is_admin(current_user)):
        raise HTTPException(status_code=403, detail="Solo la tienda puede responder")
    reply = {"text": body.text.strip(), "at": M.now_iso(), "by": current_user.id}
    await db.mall_store_reviews.update_one({"id": review_id}, {"$set": {"reply": reply, "updated_at": M.now_iso()}})
    try:
        notif = {"id": str(uuid.uuid4()), "user_id": r["user_id"], "actor_id": current_user.id, "type": "mall_review_reply", "message": "La tienda respondió a tu reseña", "target_id": r["store_id"],
                 "target_type": "mall_store", "url": f"/mall/store/{r['store_id']}?tab=home#reviews", "is_read": False, "created_at": M.now_iso()}
        await db.notifications.insert_one(dict(notif))
    except Exception:  # noqa: BLE001
        pass
    return {"ok": True, "reply": reply}


@router.post("/reviews/{review_id}/photos/hide")
async def hide_review_photos(review_id: str, current_user: User = Depends(get_current_user)):
    """La tienda (o un admin) oculta las fotos de una reseña inapropiada; el texto y las estrellas se mantienen y el caso queda marcado para revisión."""
    r = await db.mall_store_reviews.find_one({"id": review_id, "status": "visible"}, {"_id": 0})
    if not r:
        raise HTTPException(status_code=404, detail="Reseña no encontrada")
    s = await db.mall_stores.find_one({"id": r["store_id"]}, {"_id": 0, "owner_id": 1})
    if not s or (s["owner_id"] != current_user.id and not is_admin(current_user)):
        raise HTTPException(status_code=403, detail="Solo la tienda o un administrador")
    if not r.get("photos"):
        raise HTTPException(status_code=400, detail="Esta reseña no tiene fotos")
    await db.mall_store_reviews.update_one({"id": review_id}, {"$set": {"photos_hidden": True, "photos_hidden_by": current_user.id, "photos_hidden_at": M.now_iso(), "flagged": True, "updated_at": M.now_iso()}})
    return {"ok": True}


@router.delete("/reviews/{review_id}")
async def hide_review(review_id: str, current_user: User = Depends(get_current_user)):
    """El autor (o un admin) retira su reseña: se oculta (soft) y se recalcula el promedio."""
    r = await db.mall_store_reviews.find_one({"id": review_id, "status": "visible"}, {"_id": 0})
    if not r:
        raise HTTPException(status_code=404, detail="Reseña no encontrada")
    if r["user_id"] != current_user.id and not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Sin permiso")
    await db.mall_store_reviews.update_one({"id": review_id}, {"$set": {"status": "hidden", "hidden_by": current_user.id, "updated_at": M.now_iso()}})
    return {"ok": True, "summary": await M.refresh_store_rating(r["store_id"])}


# ───────────── plataformas de domicilio ─────────────
@router.get("/delivery-partners")
async def delivery_partners(include_inactive: bool = False, current_user: Optional[User] = Depends(get_current_user_optional)):
    q = {} if (include_inactive and current_user and is_admin(current_user)) else {"active": True}
    rows = await db.mall_delivery_partners.find(q, {"_id": 0}).sort("name", 1).to_list(100)
    return {"partners": rows, "types": {"platform": "Plataforma de pedidos (enlace externo)", "courier": "Empresa local de domicilios"}}


@router.post("/admin/delivery-partners", status_code=201)
async def upsert_partner(body: PartnerBody, current_user: User = Depends(get_current_user)):
    if not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Solo administradores")
    if body.type not in M.PARTNER_TYPES:
        raise HTTPException(status_code=400, detail="Tipo no válido")
    if body.url_hint and not body.url_hint.startswith("https://"):
        raise HTTPException(status_code=400, detail="La URL debe empezar por https://")
    if body.color and not M.HEX_RX.match(body.color):
        raise HTTPException(status_code=400, detail="Color en formato #RRGGBB")
    pid = re.sub(r"[^a-z0-9_]+", "_", ((body.id or "").strip() or body.name.strip()).lower()).strip("_")[:40]
    if not pid:
        raise HTTPException(status_code=400, detail="Identificador no válido")
    phone = (body.phone or "").strip() or None
    if phone and not M.PHONE_RX.match(phone):
        raise HTTPException(status_code=400, detail="Teléfono no válido")
    doc = {"id": pid, "name": body.name.strip(), "type": body.type, "url_hint": body.url_hint, "logo_url": body.logo_url, "color": body.color, "country": (body.country or "").strip() or None, "phone": phone, "active": bool(body.active), "updated_at": M.now_iso(), "updated_by": current_user.id}
    await db.mall_delivery_partners.update_one({"id": pid}, {"$set": doc, "$setOnInsert": {"created_at": M.now_iso()}}, upsert=True)
    return await db.mall_delivery_partners.find_one({"id": pid}, {"_id": 0})


# ───────────── ventas por tienda (dueño) ─────────────
@router.get("/stores/{store_id}/sales")
async def store_sales(store_id: str, status: Optional[str] = None, current_user: User = Depends(get_current_user)):
    s = await db.mall_stores.find_one({"id": store_id, "status": {"$ne": "deleted"}}, {"_id": 0, "id": 1, "owner_id": 1, "name": 1, "kind": 1})
    if not s or (s["owner_id"] != current_user.id and not is_admin(current_user)):
        raise HTTPException(status_code=404, detail="Tienda no encontrada")
    q = {"seller_id": s["owner_id"], "$or": [{"store_id": store_id}, {"store_ids": store_id}], "status": {"$nin": ["pending_payment", "expired", "failed"]}}
    if status:
        q["status"] = status
    rows = await db.marketplace_orders.find(q, {"_id": 0}).sort("created_at", -1).to_list(300)
    from routers.marketplace_orders import _with_people
    paid = [o for o in rows if o["status"] not in ("cancelled", "refunded", "failed", "expired")]
    cur = rows[0]["currency"] if rows else "usd"
    totals = {"orders": len(paid), "gross": money.fmt_minor(sum(int(o.get("total_minor") or 0) for o in paid), cur), "bruno_fee": money.fmt_minor(sum(int(o.get("bruno_fee_minor") or 0) for o in paid), cur),
              "net": money.fmt_minor(sum(int(o.get("seller_net_minor") or 0) for o in paid), cur), "currency": cur, "pending": sum(1 for o in rows if o["status"] in ("paid", "processing"))}
    return {"store": {"id": s["id"], "name": s["name"], "kind": s["kind"]}, "orders": await _with_people(rows), "totals": totals}
