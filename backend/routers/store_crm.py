"""Clientes de mi tienda (CRM del B-Mall): quién guarda la tienda, quién la sigue, quién compra, quién devuelve,
quién deja el pago a medias y quién tiene productos olvidados en el carrito. Más promociones para esos clientes.

Funciona igual para el B-Mall 2D y 3D (guardar, seguir, comprar y pagar usan los mismos endpoints en ambos).
Privacidad: el dueño ve nombre, @usuario y foto de sus clientes, nunca correo, teléfono ni dirección.
Las promociones solo llegan a quien eligió relacionarse con la tienda (la guardó, la sigue o le compró).
"""
import uuid
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from models.user import User
from services.financial import is_admin, now_iso
from utils.database import db
from utils.security import get_current_user

router = APIRouter(prefix="/api/mall/stores", tags=["store-crm"])

BOUGHT = {"paid", "processing", "ready", "shipped", "delivered", "partially_refunded"}
RETURNED = {"refunded", "partially_refunded", "disputed"}
UNFINISHED = {"pending_payment", "expired", "failed"}
CART_STALE_HOURS = 2  # un producto en el carrito por más de 2 h sin comprar = carrito olvidado
SEGMENTS = {
    "all": "Todos", "saved": "Guardaron la tienda", "followers": "Siguen la tienda", "buyers": "Compraron", "repeat": "Compran seguido",
    "returns": "Devolvieron", "unfinished": "Dejaron el pago a medias", "cart": "Carrito olvidado", "saved_no_purchase": "Guardaron y aún no compran",
}
PROMO_SEGMENTS = {"saved", "followers", "buyers", "repeat", "saved_no_purchase", "cart", "unfinished", "all"}
PROMOS_PER_DAY = 3
REMINDER_COOLDOWN_DAYS = 7


def _iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).isoformat()


def _parse(ts) -> datetime:
    try:
        d = datetime.fromisoformat(str(ts).replace("Z", "+00:00"))
        return d if d.tzinfo else d.replace(tzinfo=timezone.utc)
    except (TypeError, ValueError):
        return datetime(1970, 1, 1, tzinfo=timezone.utc)


async def _own_store(store_id: str, user: User) -> dict:
    st = await db.mall_stores.find_one({"id": store_id}, {"_id": 0, "id": 1, "owner_id": 1, "name": 1, "status": 1})
    if not st or st.get("status") == "deleted":
        raise HTTPException(status_code=404, detail="Tienda no encontrada")
    if st.get("owner_id") != user.id and not is_admin(user):
        raise HTTPException(status_code=403, detail="Solo el dueño de la tienda puede ver sus clientes")
    return st


async def _build(store_id: str, owner_id: str) -> dict:
    """Une todas las fuentes en un registro por cliente."""
    now = datetime.now(timezone.utc)
    c = defaultdict(lambda: {"saved_at": None, "follows": False, "orders": 0, "spent_minor": 0, "currency": None, "last_order_at": None, "returns": 0, "refunded_minor": 0,
                             "unfinished": 0, "last_unfinished_at": None, "cart_items": 0, "cart_stale": 0, "cart_products": [], "first_seen": None, "last_activity": None})

    def touch(uid, ts):
        r = c[uid]
        if ts and (not r["last_activity"] or ts > r["last_activity"]):
            r["last_activity"] = ts
        if ts and (not r["first_seen"] or ts < r["first_seen"]):
            r["first_seen"] = ts

    async for s in db.mall_saved_stores.find({"store_id": store_id}, {"_id": 0, "user_id": 1, "saved_at": 1}):
        c[s["user_id"]]["saved_at"] = s.get("saved_at")
        touch(s["user_id"], s.get("saved_at"))
    async for f in db.mall_store_follows.find({"store_id": store_id}, {"_id": 0, "user_id": 1, "created_at": 1}):
        c[f["user_id"]]["follows"] = True
        touch(f["user_id"], f.get("created_at"))
    async for o in db.marketplace_orders.find({"$or": [{"store_id": store_id}, {"store_ids": store_id}]},
                                              {"_id": 0, "buyer_id": 1, "status": 1, "total_minor": 1, "refunded_minor": 1, "currency": 1, "created_at": 1}):
        uid, st, ts = o.get("buyer_id"), o.get("status"), o.get("created_at")
        if not uid:
            continue
        r = c[uid]
        if st in BOUGHT:
            r["orders"] += 1
            r["spent_minor"] += int(o.get("total_minor") or 0)
            r["currency"] = r["currency"] or o.get("currency")
            if not r["last_order_at"] or (ts or "") > r["last_order_at"]:
                r["last_order_at"] = ts
        if st in RETURNED:
            r["returns"] += 1
            r["refunded_minor"] += int(o.get("refunded_minor") or (o.get("total_minor") if st == "refunded" else 0) or 0)
        if st in UNFINISHED:
            r["unfinished"] += 1
            if not r["last_unfinished_at"] or (ts or "") > r["last_unfinished_at"]:
                r["last_unfinished_at"] = ts
        touch(uid, ts)
    prods = {p["id"]: p async for p in db.marketplace_products.find({"store_id": store_id}, {"_id": 0, "id": 1, "title": 1, "price": 1})}
    if prods:
        async for cart in db.shopping_carts.find({"items.product_id": {"$in": list(prods)}}, {"_id": 0, "user_id": 1, "items": 1, "created_at": 1}):
            r = c[cart["user_id"]]
            for it in cart.get("items") or []:
                if it.get("product_id") not in prods:
                    continue
                added = it.get("added_at") or cart.get("created_at")
                r["cart_items"] += int(it.get("quantity") or 1)
                if (now - _parse(added)) > timedelta(hours=CART_STALE_HOURS):
                    r["cart_stale"] += int(it.get("quantity") or 1)
                r["cart_products"].append({"id": it["product_id"], "title": prods[it["product_id"]].get("title"), "added_at": added})
                touch(cart["user_id"], added)
    c.pop(owner_id, None)  # el dueño no es su propio cliente
    # una venta posterior al pago a medias lo «recupera»
    for r in c.values():
        if r["unfinished"] and r["last_order_at"] and r["last_unfinished_at"] and r["last_order_at"] > r["last_unfinished_at"]:
            r["unfinished_recovered"] = True
    return c


def _segments_of(r: dict) -> list:
    seg = []
    if r["saved_at"]:
        seg.append("saved")
    if r["follows"]:
        seg.append("followers")
    if r["orders"] > 0:
        seg.append("buyers")
    if r["orders"] >= 2:
        seg.append("repeat")
    if r["returns"] > 0:
        seg.append("returns")
    if r["unfinished"] > 0 and not r.get("unfinished_recovered"):
        seg.append("unfinished")
    if r["cart_stale"] > 0:
        seg.append("cart")
    if r["saved_at"] and r["orders"] == 0:
        seg.append("saved_no_purchase")
    return seg


async def _users(ids) -> dict:
    return {u["id"]: u async for u in db.users.find({"id": {"$in": list(ids)}}, {"_id": 0, "id": 1, "name": 1, "username": 1, "avatar_url": 1, "profile_picture": 1})}


@router.get("/{store_id}/crm/summary")
async def crm_summary(store_id: str, days: int = Query(30, ge=7, le=365), current_user: User = Depends(get_current_user)):
    """Analítica de clientes: embudo guardar → comprar, ingresos, recurrencia, devoluciones y oportunidades (carritos y pagos a medias)."""
    st = await _own_store(store_id, current_user)
    c = await _build(store_id, st["owner_id"])
    counts = {k: 0 for k in SEGMENTS}
    revenue = refunded = cart_value = 0
    cur = None
    for r in c.values():
        segs = _segments_of(r)
        if segs:
            counts["all"] += 1
        for k in segs:
            counts[k] += 1
        revenue += r["spent_minor"]
        refunded += r["refunded_minor"]
        cur = cur or r["currency"]
    prods = {p["id"]: p for p in await db.marketplace_products.find({"store_id": store_id}, {"_id": 0, "id": 1, "title": 1, "price": 1}).to_list(2000)}
    forgotten = defaultdict(int)
    for r in c.values():
        for it in r["cart_products"]:
            forgotten[it["id"]] += 1
            cart_value += int(round(float((prods.get(it["id"]) or {}).get("price") or 0) * 100))
    since = datetime.now(timezone.utc) - timedelta(days=days - 1)
    series = defaultdict(lambda: {"saved": 0, "unsaved": 0})
    async for e in db.mall_store_events.find({"store_id": store_id, "at": {"$gte": _iso(since.replace(hour=0, minute=0, second=0, microsecond=0))}}, {"_id": 0, "type": 1, "at": 1}):
        series[str(e["at"])[:10]][e["type"]] += 1
    days_list = [(since + timedelta(days=i)).date().isoformat() for i in range(days)]
    buyers = counts["buyers"]
    return {
        "store": {"id": st["id"], "name": st.get("name")}, "days": days, "segments": [{"key": k, "label": v, "count": counts[k]} for k, v in SEGMENTS.items()],
        "revenue_minor": revenue, "refunded_minor": refunded, "currency": (cur or "usd"),
        "conversion_saved_to_buyer_pct": round(100 * sum(1 for r in c.values() if r["saved_at"] and r["orders"]) / max(1, counts["saved"]), 1),
        "repeat_rate_pct": round(100 * counts["repeat"] / max(1, buyers), 1),
        "return_rate_pct": round(100 * counts["returns"] / max(1, buyers), 1),
        "avg_ticket_minor": int(revenue / max(1, sum(r["orders"] for r in c.values()))),
        "cart_forgotten_value_minor": cart_value,
        "top_forgotten_products": sorted([{"id": k, "title": (prods.get(k) or {}).get("title"), "people": v} for k, v in forgotten.items()], key=lambda x: -x["people"])[:5],
        "saves_series": [{"date": d, "saved": series[d]["saved"], "unsaved": series[d]["unsaved"]} for d in days_list],
    }


@router.get("/{store_id}/crm/customers")
async def crm_customers(store_id: str, segment: str = "all", q: Optional[str] = None, limit: int = Query(100, ge=1, le=500), current_user: User = Depends(get_current_user)):
    st = await _own_store(store_id, current_user)
    if segment not in SEGMENTS:
        raise HTTPException(status_code=400, detail="Segmento no válido")
    c = await _build(store_id, st["owner_id"])
    rows = []
    for uid, r in c.items():
        segs = _segments_of(r)
        if not segs or (segment != "all" and segment not in segs):
            continue
        rows.append((uid, r, segs))
    users = await _users([u for u, _, _ in rows])
    out = []
    ql = (q or "").strip().lower().lstrip("@")
    for uid, r, segs in rows:
        u = users.get(uid) or {}
        if ql and ql not in f"{u.get('name', '')} {u.get('username', '')}".lower():
            continue
        out.append({"user_id": uid, "name": u.get("name") or "Usuario", "username": u.get("username"), "avatar": u.get("avatar_url") or u.get("profile_picture") or "",
                    "segments": segs, "saved_at": r["saved_at"], "follows": r["follows"], "orders": r["orders"], "spent_minor": r["spent_minor"], "currency": r["currency"],
                    "last_order_at": r["last_order_at"], "returns": r["returns"], "unfinished": r["unfinished"] if "unfinished" in segs else 0,
                    "cart_items": r["cart_stale"], "cart_products": r["cart_products"][:5], "last_activity": r["last_activity"], "first_seen": r["first_seen"]})
    out.sort(key=lambda x: x["last_activity"] or "", reverse=True)
    return {"segment": segment, "customers": out[:limit], "total": len(out)}


@router.get("/{store_id}/crm/customers/{user_id}")
async def crm_customer_detail(store_id: str, user_id: str, current_user: User = Depends(get_current_user)):
    """Línea de tiempo de un cliente con la tienda."""
    st = await _own_store(store_id, current_user)
    c = await _build(store_id, st["owner_id"])
    if user_id not in c or not _segments_of(c[user_id]):
        raise HTTPException(status_code=404, detail="Esta persona no es cliente de la tienda")
    r = c[user_id]
    u = (await _users([user_id])).get(user_id) or {}
    tl = []
    if r["saved_at"]:
        tl.append({"type": "saved", "at": r["saved_at"], "text": "Guardó la tienda en su B-Mall"})
    async for o in db.marketplace_orders.find({"buyer_id": user_id, "$or": [{"store_id": store_id}, {"store_ids": store_id}]},
                                              {"_id": 0, "id": 1, "status": 1, "total_minor": 1, "currency": 1, "created_at": 1, "items": 1}).sort("created_at", -1).limit(50):
        n = sum(int(i.get("quantity") or 1) for i in (o.get("items") or []))
        tl.append({"type": "order", "status": o.get("status"), "at": o.get("created_at"), "order_id": o["id"], "total_minor": o.get("total_minor"), "currency": o.get("currency"), "items": n})
    for it in r["cart_products"]:
        tl.append({"type": "cart", "at": it.get("added_at"), "text": f"Dejó en el carrito: {it.get('title')}", "product_id": it["id"]})
    tl.sort(key=lambda x: x.get("at") or "", reverse=True)
    return {"user": {"id": user_id, "name": u.get("name"), "username": u.get("username"), "avatar": u.get("avatar_url") or u.get("profile_picture") or ""},
            "segments": _segments_of(r), "orders": r["orders"], "spent_minor": r["spent_minor"], "returns": r["returns"], "timeline": tl}


class PromoBody(BaseModel):
    segment: str = "saved"
    title: str = Field(..., min_length=3, max_length=80)
    message: str = Field(..., min_length=3, max_length=400)
    product_id: Optional[str] = None
    code: Optional[str] = Field(None, max_length=30)
    days: int = 7
    user_ids: Optional[list] = None  # opcional: solo a estos clientes (deben pertenecer al segmento)


@router.post("/{store_id}/crm/promos")
async def crm_send_promo(store_id: str, body: PromoBody, current_user: User = Depends(get_current_user)):
    """Envía una promoción o un recordatorio a un segmento de clientes. Solo a quien ya se relacionó con la tienda."""
    st = await _own_store(store_id, current_user)
    if body.segment not in PROMO_SEGMENTS:
        raise HTTPException(status_code=400, detail="Segmento no válido para promociones")
    day_ago = _iso(datetime.now(timezone.utc) - timedelta(days=1))
    if await db.mall_store_promos.count_documents({"store_id": store_id, "created_at": {"$gte": day_ago}}) >= PROMOS_PER_DAY:
        raise HTTPException(status_code=429, detail=f"Máximo {PROMOS_PER_DAY} promociones por día para no saturar a tus clientes")
    if body.product_id and not await db.marketplace_products.find_one({"id": body.product_id, "store_id": store_id}, {"_id": 1}):
        raise HTTPException(status_code=400, detail="Ese producto no es de tu tienda")
    c = await _build(store_id, st["owner_id"])
    targets = [uid for uid, r in c.items() if (body.segment == "all" and _segments_of(r)) or body.segment in _segments_of(r)]
    if body.user_ids:
        allow = set(map(str, body.user_ids))
        targets = [u for u in targets if u in allow]
    # recordatorios (carrito o pago a medias): como máximo uno cada 7 días por persona
    if body.segment in ("cart", "unfinished"):
        since = _iso(datetime.now(timezone.utc) - timedelta(days=REMINDER_COOLDOWN_DAYS))
        recent = {d["user_id"] async for d in db.mall_store_promo_sends.find({"store_id": store_id, "kind": "reminder", "at": {"$gte": since}}, {"_id": 0, "user_id": 1})}
        targets = [u for u in targets if u not in recent]
    if not targets:
        raise HTTPException(status_code=400, detail="No hay clientes en ese segmento para enviar ahora")
    pid = str(uuid.uuid4())
    days = body.days if body.days in (1, 3, 7, 15, 30) else 7
    promo = {"id": pid, "store_id": store_id, "segment": body.segment, "title": body.title.strip(), "message": body.message.strip(), "product_id": body.product_id,
             "code": (body.code or "").strip().upper() or None, "audience": targets, "audience_count": len(targets), "created_at": now_iso(),
             "expires_at": _iso(datetime.now(timezone.utc) + timedelta(days=days)), "by": current_user.id}
    await db.mall_store_promos.insert_one(dict(promo))
    url = f"/mall/p/{body.product_id}" if body.product_id else f"/mall/store/{store_id}"
    kind = "reminder" if body.segment in ("cart", "unfinished") else "promo"
    ts = now_iso()
    try:
        from utils.notification_realtime import emit_notification_ws  # noqa: PLC0415
    except Exception:  # noqa: BLE001
        emit_notification_ws = None
    for uid in targets:
        doc = {"id": str(uuid.uuid4()), "user_id": uid, "actor_id": st["owner_id"], "type": "mall_store_promo", "target_id": pid, "target_type": "mall_store",
               "store_id": store_id, "url": url, "message": f"{st.get('name')}: {promo['title']} — {promo['message']}"[:240] + (f" · Código {promo['code']}" if promo["code"] else ""),
               "read": False, "is_read": False, "created_at": ts}
        await db.notifications.insert_one(dict(doc))
        await db.mall_store_promo_sends.insert_one({"store_id": store_id, "promo_id": pid, "user_id": uid, "kind": kind, "at": ts})
        if emit_notification_ws:
            try:
                await emit_notification_ws(doc)
            except Exception:  # noqa: BLE001
                pass
    return {"ok": True, "id": pid, "sent": len(targets)}


@router.get("/{store_id}/crm/promos")
async def crm_promos_history(store_id: str, current_user: User = Depends(get_current_user)):
    await _own_store(store_id, current_user)
    rows = await db.mall_store_promos.find({"store_id": store_id}, {"_id": 0, "audience": 0}).sort("created_at", -1).limit(50).to_list(50)
    return {"promos": rows}


@router.get("/{store_id}/promos-for-me")
async def promos_for_me(store_id: str, current_user: User = Depends(get_current_user)):
    """Clientes de la tienda: sus promociones vigentes (las ven en la tienda 2D y 3D). Si aún no la guardó, se le invita a guardarla."""
    now = now_iso()
    rows = await db.mall_store_promos.find({"store_id": store_id, "audience": current_user.id, "expires_at": {"$gt": now}},
                                           {"_id": 0, "audience": 0, "by": 0}).sort("created_at", -1).limit(10).to_list(10)
    saved = bool(await db.mall_saved_stores.find_one({"user_id": current_user.id, "store_id": store_id}, {"_id": 1}))
    return {"promos": rows, "saved": saved, "perks": ["Promociones exclusivas para clientes", "Avisos de productos nuevos y ofertas", "Contacto directo con la tienda"]}
