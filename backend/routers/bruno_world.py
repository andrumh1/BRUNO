"""BRUNO Map v2 + B-Mall 3D — datos para los componentes nuevos (BrunoMap / BrunoMall).

Mapa (MapLibre, propio de BRUNO):
- GET  /api/map/pins?min_lat&max_lat&min_lng&max_lng   → { pins }  PIUP + B-Cards con dirección + tiendas del MALL, en un solo formato
- GET  /api/map/card-items?kind&id                       → { reels, lives, stories, products, events } de un pin (se carga al abrirlo)

B-Mall 3D:
- GET  /api/mall/world                                   → { floors, aisles, stores } (pisos y pasillos reales del edificio)
- GET  /api/mall/world/stores/{id}/products              → { products } (vitrina de la tienda)
- GET  /api/mall/world/loose                              → { products } (productos sueltos, sin tienda: estantes esquineros)
- GET  /api/mall/stores/{id}/layout                      → decoración guardada (o null)
- PUT  /api/mall/stores/{id}/layout                      → solo el dueño (o admin); ≤ 20 KB
- GET/PUT /api/mall/avatar                               → avatar BRUNO del usuario { color, outfit, acc, ears, face, wings }
- WS   /api/ws/mall?token=                               → presencia en vivo: cada mensaje se sella con id, nombre, foto y avatar del servidor
"""
from utils.locale import es_en  # noqa: E402
import asyncio
import json
import time
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect
from pydantic import BaseModel

from models.user import User
from routers.map_explore import _query_items
from services import mall as M
from services import mall_building as MB
from services.financial import is_admin
from utils.database import db
from utils.locale import current_lang
from utils.security import get_current_user, resolve_user_from_token

router = APIRouter(tags=["bruno-world"])

# ───────────────────────────── MAPA ─────────────────────────────
PIUP_CARD_TYPES = {"lugares", "lugar"}
CARD_TYPE_CATEGORY = {"business": "commerce", "negocio": "commerce", "empresarial": "office", "empresa": "office", "servicios": "service", "servicio": "service",
                      "solicitud_servicio": "service", "oferta_trabajo": "office", "lugares": "place", "lugar": "place", "evento": "event", "event": "event"}


def _pin_out(it: dict, card_owner: Dict[str, str]) -> dict:
    """Un elemento de _query_items → formato que entiende normalizePin() de BrunoMap."""
    kind = it.get("kind")
    is_store = kind == "mall"
    owner = it.get("user_id") or card_owner.get(it.get("card_id") or "") or ""
    return {
        "id": f"{kind}-{it['id']}",
        "kind": "event" if it.get("category") == "event" else "bcard",
        "source": kind,                       # piup · card · mall (para abrir la vista correcta)
        "source_id": it["id"],
        "lat": it["lat"], "lng": it["lng"],
        "title": it.get("title") or it.get("name") or "BRUNO",
        "category": it.get("category") or (CARD_TYPE_CATEGORY.get(it.get("card_type") or "", "personal") if kind == "card" else "other"),
        "description": it.get("subtitle") or "",
        "address": it.get("address") or it.get("place_name") or "",
        "phone": it.get("phone") or "",
        "logo": it.get("logo_url") or (it.get("avatar_url") if is_store else ""),
        "avatar": it.get("avatar_url") or "",
        "cover_url": it.get("banner_url") or "",
        "rating": it.get("rating_avg"), "reviews_count": it.get("rating_count") or 0,
        "open_now": it.get("is_open"),
        "is_piup": kind == "piup" or it.get("card_type") in PIUP_CARD_TYPES,
        "has_products": bool(is_store and (it.get("listings_count") or 0) > 0) or bool(is_store),
        "products_count": it.get("listings_count") or 0,
        "verified": bool(it.get("verified") or it.get("is_confirmed")),
        "bcard_id": it.get("card_id") or "",
        "user_id": owner,
        "url": it.get("url") or "",
        "store_id": it["id"] if is_store else "",
    }


@router.get("/map/pins")
async def map_pins(
    min_lat: float = Query(..., ge=-90, le=90), max_lat: float = Query(..., ge=-90, le=90),
    min_lng: float = Query(..., ge=-180, le=180), max_lng: float = Query(..., ge=-180, le=180),
    limit: int = Query(300, ge=1, le=600),
):
    if min_lat > max_lat or min_lng > max_lng:
        raise HTTPException(status_code=400, detail="Área inválida")
    items = await _query_items({"min_lat": min_lat, "max_lat": max_lat, "min_lng": min_lng, "max_lng": max_lng}, None, None, limit)
    # dueño de cada tienda del MALL (para @usuario / perfil) y username de todos
    store_ids = [i["id"] for i in items if i.get("kind") == "mall" and i.get("mall_kind") == "store"]
    owners = {s["id"]: s.get("owner_id") async for s in db.mall_stores.find({"id": {"$in": store_ids}}, {"_id": 0, "id": 1, "owner_id": 1})} if store_ids else {}
    for i in items:
        if i.get("kind") == "mall" and not i.get("user_id"):
            i["user_id"] = owners.get(i["id"], "")
    pins = [_pin_out(i, {}) for i in items]
    uids = list({p["user_id"] for p in pins if p["user_id"]})
    users = {u["id"]: u async for u in db.users.find({"id": {"$in": uids}}, {"_id": 0, "id": 1, "username": 1, "name": 1, "avatar_url": 1})} if uids else {}
    live = {l["host_id"]: l async for l in db.lives.find({"status": "live", "host_id": {"$in": uids}, "is_private": {"$ne": True}}, {"_id": 0, "id": 1, "host_id": 1, "viewer_count": 1})} if uids else {}
    for p in pins:
        u = users.get(p["user_id"]) or {}
        p["username"] = u.get("username") or ""
        if not p["avatar"]:
            p["avatar"] = u.get("avatar_url") or ""
        if p["user_id"] in live:
            p["is_live"] = True
            p["live_id"] = live[p["user_id"]]["id"]
            p["viewers"] = int(live[p["user_id"]].get("viewer_count") or 0)
    return {"pins": pins, "count": len(pins)}


def _thumb(p: dict) -> str:
    for m in p.get("media") or []:
        if isinstance(m, dict):
            t = m.get("thumbnail_url") or m.get("thumbnail") or (m.get("url") if m.get("type") == "image" else None)
            if t:
                return t
    return p.get("thumbnail_url") or ""


@router.get("/map/card-items")
async def card_items(kind: str = Query(..., max_length=12), id: str = Query(..., max_length=80)):
    """Lo conectado a un pin: Reels, Lives, Stories, productos del B-Mall y Eventos de su dueño."""
    owner, store_id, card_id = None, None, None
    if kind == "piup":
        pin = await db.map_pins.find_one({"id": id}, {"_id": 0, "user_id": 1, "card_id": 1})
        owner, card_id = (pin or {}).get("user_id"), (pin or {}).get("card_id")
    elif kind == "card":
        c = await db.cards.find_one({"id": id}, {"_id": 0, "user_id": 1})
        owner, card_id = (c or {}).get("user_id"), id
    elif kind == "mall":
        s = await db.mall_stores.find_one({"id": id}, {"_id": 0, "owner_id": 1})
        if s:
            owner, store_id = s.get("owner_id"), id
        else:
            p = await db.marketplace_products.find_one({"id": id}, {"_id": 0, "user_id": 1, "seller_id": 1})
            owner = (p or {}).get("user_id") or (p or {}).get("seller_id")
    if not owner:
        return {"reels": [], "lives": [], "stories": [], "products": [], "events": []}
    reels = [{"id": p["id"], "title": (p.get("content") or "Reel")[:60], "thumb": _thumb(p)}
             async for p in db.posts.find({"user_id": owner, "visibility": {"$in": ["public", None]}, "is_deleted": {"$ne": True}}, {"_id": 0, "id": 1, "content": 1, "media": 1, "thumbnail_url": 1}).sort("created_at", -1).limit(8)]
    lives = [{"id": l["id"], "title": l.get("title") or "Live", "subtitle": "● LIVE" if l.get("status") == "live" else "", "thumb": l.get("cover_url") or ""}
             async for l in db.lives.find({"host_id": owner, "is_private": {"$ne": True}, "status": {"$in": ["live", "scheduled"]}}, {"_id": 0, "id": 1, "title": 1, "status": 1, "cover_url": 1}).limit(4)]
    now = time.strftime("%Y-%m-%dT%H:%M:%S", time.gmtime())
    stories = [{"id": s["id"], "title": (s.get("caption") or "Story")[:50], "thumb": s.get("thumbnail_url") or (s.get("media_url") if s.get("media_type") != "video" else "")}
               async for s in db.stories.find({"user_id": owner, "expires_at": {"$gt": now}}, {"_id": 0, "id": 1, "caption": 1, "media_url": 1, "media_type": 1, "thumbnail_url": 1}).sort("created_at", -1).limit(8)]
    pq = {**M.public_filter(), **({"store_id": store_id} if store_id else {"$or": [{"user_id": owner}, {"seller_id": owner}]})}
    products = [{"id": p["id"], "title": p.get("title") or "", "price": p.get("price"), "currency": p.get("currency") or "USD", "thumb": (p.get("images") or [""])[0]}
                async for p in db.marketplace_products.find(pq, {"_id": 0, "id": 1, "title": 1, "price": 1, "currency": 1, "images": 1}).sort("created_at", -1).limit(12)]
    events = [{"id": e["id"], "title": e.get("title") or "Evento", "subtitle": str(e.get("date") or e.get("starts_at") or e.get("event_date") or "")[:16]}
              async for e in db.events.find({"owner_id": owner, "status": {"$in": ["published", "active"]}}, {"_id": 0, "id": 1, "title": 1, "date": 1, "starts_at": 1, "event_date": 1}).sort("created_at", -1).limit(6)]
    return {"reels": reels, "lives": lives, "stories": stories, "products": products, "events": events, "owner_id": owner, "card_id": card_id}


# ───────────────────────────── B-MALL 3D ─────────────────────────────
# Color de cada piso: naranja BRUNO en la entrada y tonos de marca/acento en los demás (sobre grafito se leen bien)
FLOOR_COLORS = {1: "#FF7000", 2: "#F25C8B", 3: "#2FA4A0", 4: "#F5A524", 5: "#7C8CF0"}
KIND_CAT = {"products": "products", "mixed": "products", "restaurant": "products", "services": "services", "rentals": "rentals"}


async def _primary_cards(owner_ids: List[str]) -> Dict[str, str]:
    out: Dict[str, str] = {}
    if not owner_ids:
        return out
    async for c in db.cards.find({"user_id": {"$in": owner_ids}, "is_public": {"$ne": False}, "is_draft": {"$ne": True}}, {"_id": 0, "id": 1, "user_id": 1, "card_type": 1}).sort("created_at", 1):
        cur = out.get(c["user_id"])
        if not cur or c.get("card_type") in ("business", "negocio", "empresarial", "empresa"):
            out[c["user_id"]] = c["id"]
    return out


def _is_24h(hours) -> bool:
    """Atiende las 24 horas todos los días (para la fachada «24 H» del B-Mall 3D)."""
    if not isinstance(hours, dict):
        return False
    def mins(v):
        try:
            h, m = str(v).split(":")
            return int(h) * 60 + int(m)
        except Exception:  # noqa: BLE001
            return None
    for d in ("mon", "tue", "wed", "thu", "fri", "sat", "sun"):
        ok = False
        for r in hours.get(d) or []:
            o, c = mins((r or {}).get("open")), mins((r or {}).get("close"))
            if o is not None and c is not None and (c - o) % 1440 >= 1438:
                ok = True
        if not ok:
            return False
    return True


@router.get("/mall/world")
async def mall_world():
    lang = current_lang()
    floors, aisles = [], []
    for f in MB.public_floors(lang):
        n = f["floor"]
        floors.append({"id": str(n), "number": n, "label": f"{es_en('Piso', 'Floor', lang)} {n}", "name": f.get("short") or f.get("name"), "color": FLOOR_COLORS.get(n, "#FF7000")})
        for i, a in enumerate([a for a in f["aisles"] if a.get("kind") != "featured"]):
            aisles.append({"id": f"{n}:{a['id']}", "floor_id": str(n), "code": chr(65 + i), "label": f"{es_en('Pasillo', 'Aisle', lang)} {chr(65 + i)}", "name": a.get("name") if isinstance(a.get("name"), str) else (a.get("name") or {}).get(lang, a["id"])})
    rows = await db.mall_stores.find({"status": "active", "is_test": {"$ne": True}}, {"_id": 0, "confirmation": 0, "owner_email": 0}).sort([("is_confirmed", -1), ("followers_count", -1), ("created_at", 1)]).to_list(800)
    ids = [s["id"] for s in rows]
    counts = {r["_id"]: r["n"] async for r in db.marketplace_products.aggregate([{"$match": {**M.public_filter(), "store_id": {"$in": ids}}}, {"$group": {"_id": "$store_id", "n": {"$sum": 1}}}])} if ids else {}
    owner_ids = list({s.get("owner_id") for s in rows if s.get("owner_id")})
    users = {u["id"]: u async for u in db.users.find({"id": {"$in": owner_ids}}, {"_id": 0, "id": 1, "username": 1, "name": 1, "avatar_url": 1})} if owner_ids else {}
    cards = await _primary_cards(owner_ids)
    live = {l["host_id"] async for l in db.lives.find({"status": "live", "host_id": {"$in": owner_ids}, "is_private": {"$ne": True}}, {"_id": 0, "host_id": 1})} if owner_ids else set()
    known_aisles = {a["id"] for a in aisles}
    slots: Dict[str, int] = {}
    stores = []
    for s in rows:
        fl = int(s.get("floor") or MB.suggest(s.get("kind"), s.get("category"))["floor"])
        ai = s.get("aisle") or MB.suggest(s.get("kind"), s.get("category"))["aisle"]
        aid = f"{fl}:{ai}"
        if aid not in known_aisles:  # pasillo nuevo (categoría nueva) → se crea en ese piso
            code = chr(65 + sum(1 for a in aisles if a["floor_id"] == str(fl)))
            aisles.append({"id": aid, "floor_id": str(fl), "code": code, "label": f"{es_en('Pasillo', 'Aisle', lang)} {code}", "name": str(ai).replace("_", " ").capitalize()})
            known_aisles.add(aid)
        slots[aid] = slots.get(aid, -1) + 1
        u = users.get(s.get("owner_id")) or {}
        contact = s.get("contact") or {}
        stores.append({
            "id": s["id"], "name": s.get("name"), "logo_url": s.get("logo_url") or "", "cover_url": s.get("banner_url") or "",
            "description": (s.get("description") or "")[:200], "floor_id": str(fl), "aisle_id": aid, "slot": slots[aid],
            "type": KIND_CAT.get(s.get("kind"), "products"), "subcategory": M.STORE_KIND_LABELS.get(s.get("kind"), ""),
            "tags": [x for x in [s.get("category"), s.get("cuisine"), s.get("handle")] if x],
            "rating": s.get("rating_avg"), "reviews_count": int(s.get("rating_count") or 0), "products_count": counts.get(s["id"], 0),
            "is_piup": ai == "pets_piup", "is_live": s.get("owner_id") in live, "open_now": M.is_open_now(s) if (s.get("hours") or s.get("special_hours")) else None, "hours": s.get("hours") if isinstance(s.get("hours"), dict) else None, "timezone": s.get("timezone") or None, "is_24h": _is_24h(s.get("hours")),
            "bcard_id": cards.get(s.get("owner_id"), ""), "user_id": s.get("owner_id"), "user": {"id": s.get("owner_id"), "username": u.get("username"), "name": u.get("name"), "avatar_url": u.get("avatar_url")},
            "phone": contact.get("phone") or "", "whatsapp": contact.get("whatsapp") or "", "url": f"/mall/store/{s['id']}",
            "lat": (s.get("geo") or {}).get("lat") if s.get("show_on_map") else None, "lng": (s.get("geo") or {}).get("lng") if s.get("show_on_map") else None,
            "handle": s.get("handle") or s.get("slug"), "is_confirmed": bool(s.get("is_confirmed")),
            "space": s.get("space") or {},  # personalización del espacio 3D (sector, tamaño, burbuja…)
            "opened_at": s.get("paid_at") or s.get("created_at"),  # apertura: 3 días de gran inauguración (M.INAUGURATION_DAYS)
            "inauguration_until": M.inauguration_fields(s)["inauguration_until"],
        })
    # PIUP es una tienda oficial presente en todos los malls (piso de entrada), además de las tiendas de la comunidad
    if floors and not any(s["id"] == PIUP_STORE_ID for s in stores):
        f1 = floors[0]["id"]
        a1 = next((a["id"] for a in aisles if a["floor_id"] == f1), None)
        if a1:
            slots[a1] = slots.get(a1, -1) + 1
            try:
                from routers.piup_admin import db_catalog
                n_piup = len(await db_catalog())
            except Exception:  # noqa: BLE001
                n_piup = 0
            stores.insert(0, {
                "id": PIUP_STORE_ID, "name": "PIUP", "logo_url": "/brand/ovc/ovc-icon-red.png", "cover_url": "", "description": "Tags y tarjetas NFC oficiales de Octopus Vision Company" if lang == "es" else "Official NFC tags and cards by Octopus Vision Company",
                "floor_id": f1, "aisle_id": a1, "slot": slots[a1], "type": "products", "subcategory": es_en("Oficial OVC", "Official OVC", lang), "tags": ["piup", "nfc", "ovc"],
                "rating": None, "reviews_count": 0, "products_count": n_piup, "is_piup": True, "is_live": False, "open_now": True, "bcard_id": "", "user_id": "", "user": {},
                "phone": "", "whatsapp": "", "url": "/mall/piup", "lat": None, "lng": None, "handle": "piup", "is_confirmed": True, "is_official": True,
            })
    return {"floors": floors, "aisles": aisles, "stores": stores}


PIUP_STORE_ID = "piup-oficial"


# ─────────────── B-Mall 3D · publicidad en vallas y cuadros (B-Promotion) ───────────────
AD_PLACES = ("aisle", "wall", "exterior")
AD_ACTIONS = ("product", "store", "chat", "web")


@router.get("/mall/world/ads")
async def mall_ads():
    """Publicidad ACTIVA para las vallas de los pasillos, los cuadros y la valla exterior. Sin anuncios, el cliente muestra arte o recordatorios."""
    now = time.strftime("%Y-%m-%dT%H:%M:%S", time.gmtime())
    rows = await db.promotions.find({"kind": "mall_ad", "status": "active", "ends_at": {"$gt": now}}, {"_id": 0}).sort("starts_at", -1).to_list(60)
    pids = [r["product_id"] for r in rows if r.get("product_id")]
    prods = {p["id"]: p async for p in db.marketplace_products.find({"id": {"$in": pids}}, {"_id": 0, "id": 1, "title": 1, "price": 1, "currency": 1, "images": 1})} if pids else {}
    ads = []
    for r in rows:
        p = prods.get(r.get("product_id")) or {}
        img = r.get("media_url") or (p.get("images") or [""])[0]
        if not img:
            continue
        price = f"{p.get('currency') or 'USD'} {p.get('price'):,.2f}" if isinstance(p.get("price"), (int, float)) else ""
        ads.append({"id": r["id"], "title": r.get("title") or p.get("title") or "", "media": {"type": r.get("media_type") or "image", "url": img}, "placements": r.get("placements") or list(AD_PLACES),
                    "price_label": price, "store_id": r.get("store_id"), "product_id": r.get("product_id"),
                    "action": {"type": r.get("action") or "store", "store_id": r.get("store_id"), "user_id": r.get("user_id"), "url": r.get("url") or "", "product_id": r.get("product_id")}})
    return {"ads": ads}


class PromoRequest(BaseModel):
    product_id: str
    store_id: str
    placements: List[str] = ["aisle", "wall"]
    action: str = "product"
    url: Optional[str] = ""
    days: int = 7


@router.post("/mall/promotions/request")
async def promotion_request(body: PromoRequest, current_user: User = Depends(get_current_user)):
    """El dueño pide promocionar un producto en el B-Mall 3D. Queda PENDIENTE: no se cobra nada hasta conectar el cobro de B-Promotion."""
    st = await db.mall_stores.find_one({"id": body.store_id, "status": {"$ne": "deleted"}}, {"_id": 0, "id": 1, "owner_id": 1, "name": 1})
    if not st or st.get("owner_id") != current_user.id:
        raise HTTPException(status_code=403, detail="Solo el dueño de la tienda puede promocionar sus productos")
    p = await db.marketplace_products.find_one({"id": body.product_id, "store_id": body.store_id}, {"_id": 0, "id": 1, "title": 1})
    if not p:
        raise HTTPException(status_code=404, detail="Producto no encontrado en esta tienda")
    places = [x for x in body.placements if x in AD_PLACES]
    if not places:
        raise HTTPException(status_code=400, detail="Elige dónde mostrar la publicidad")
    if body.action not in AD_ACTIONS:
        raise HTTPException(status_code=400, detail="Acción no válida")
    url = (body.url or "").strip()
    if body.action == "web" and not (url.startswith("https://") and "." in url[8:] and len(url) <= 300):
        raise HTTPException(status_code=400, detail="El sitio web debe empezar por https://")
    days = body.days if body.days in (7, 15, 30) else 7
    import uuid
    doc = {"id": str(uuid.uuid4()), "kind": "mall_ad", "status": "pending_billing", "user_id": current_user.id, "store_id": st["id"], "product_id": p["id"], "title": p.get("title") or "",
           "placements": places, "action": body.action, "url": url if body.action == "web" else "", "days": days, "created_at": time.strftime("%Y-%m-%dT%H:%M:%S", time.gmtime())}
    await db.promotions.insert_one(dict(doc))
    return {"ok": True, "id": doc["id"], "status": "pending_billing"}


def _has_options(variants) -> bool:
    return any(v.get("active", True) for v in (variants or []) if isinstance(v, dict))


async def _piup_products(limit: int) -> list:
    from routers.piup_admin import db_catalog
    out = []
    for p in (await db_catalog())[:limit]:
        img = p.get("image") or p.get("image_url") or (p.get("images") or [None])[0] or ""
        out.append({"id": f"piup:{p['id']}", "title": p.get("name"), "description": p.get("description") or "", "price": p.get("base_price"), "currency": "USD", "image": img, "images": [img] if img else [],
                    "category": p.get("category"), "product_kind": "physical", "available": p.get("active", True) is not False, "stock": None, "shipping_available": True,
                    "source": "piup", "url": f"/mall/piup?product={p['id']}"})
    return out


@router.get("/mall/world/stores/{store_id}/products")
async def mall_world_products(store_id: str, limit: int = Query(12, ge=1, le=120)):
    if store_id == PIUP_STORE_ID:
        return {"products": await _piup_products(limit)}
    fields = {"_id": 0, "id": 1, "title": 1, "description": 1, "price": 1, "currency": 1, "images": 1, "condition": 1, "category": 1, "subcategory": 1, "stock": 1,
              "product_kind": 1, "digital_format": 1, "digital_access": 1, "digital_includes": 1, "model_3d": 1, "ar_published": 1, "shipping_available": 1, "sale_type": 1, "variants": 1}
    rows = await db.marketplace_products.find({**M.public_filter(), "store_id": store_id}, fields).sort([("views", -1), ("created_at", -1)]).limit(limit).to_list(limit)
    out = []
    for p in rows:
        kind = p.get("product_kind") or "physical"
        stock = p.get("stock")
        p["has_options"] = _has_options(p.pop("variants", None))  # color/talla: se elige en la ficha del producto (igual que en 2D)
        out.append({**p, "image": (p.get("images") or [""])[0], "product_kind": kind, "description": (p.get("description") or "")[:600],
                    "available": kind == "digital" or stock is None or stock > 0})
    return {"products": out}



@router.get("/mall/world/loose")
async def mall_world_loose(limit: int = Query(80, ge=1, le=200)):
    """Productos sueltos (publicados sin tienda): van en los estantes esquineros de cada piso del B-Mall 3D.
    Primero los gratuitos, luego los más recientes."""
    fields = {"_id": 0, "id": 1, "title": 1, "description": 1, "price": 1, "currency": 1, "images": 1, "condition": 1, "category": 1, "stock": 1,
              "product_kind": 1, "shipping_available": 1, "sale_type": 1, "created_at": 1, "variants": 1}
    q = {**M.public_filter(), "$or": [{"store_id": None}, {"store_id": ""}, {"store_id": {"$exists": False}}]}
    rows = await db.marketplace_products.find(q, fields).sort([("price", 1), ("created_at", -1)]).limit(limit).to_list(limit)
    out = []
    for p in rows:
        kind = p.get("product_kind") or "physical"
        stock = p.get("stock")
        p.pop("created_at", None)
        p["has_options"] = _has_options(p.pop("variants", None))
        out.append({**p, "image": (p.get("images") or [""])[0], "product_kind": kind, "description": (p.get("description") or "")[:600],
                    "free": not (p.get("price") or 0), "available": kind == "digital" or stock is None or stock > 0})
    return {"products": out}

LAYOUT_MAX_BYTES = 20_000
LAYOUT_KINDS = {"product", "plant", "lamp", "bench", "rug", "neon"}
LAYOUT_DISPLAYS = {"pedestal", "shelf", "table", "rack"}


def _clean_boutique(raw: dict) -> dict:
    """Tienda boutique (v2): qué producto va en cada espacio de las repisas y los rótulos de cada mueble."""
    import re
    slots = {}
    for k, v in list((raw.get("slots") or {}).items())[:200]:
        if re.fullmatch(r"[LRC]-\d{1,2}-\d{1,2}-\d{1,2}", str(k)) and v:
            slots[str(k)] = str(v)[:60]
    labels = {str(k)[:12]: str(v)[:28] for k, v in list((raw.get("labels") or {}).items())[:12] if re.fullmatch(r"[LRC]-\d{1,2}", str(k))}
    out = {"v": 2, "style": "boutique", "slots": slots, "labels": labels, "accent": str(raw.get("accent") or "#FF7000")[:9]}
    if len(json.dumps(out)) > LAYOUT_MAX_BYTES:
        raise HTTPException(status_code=413, detail="El diseño es demasiado grande")
    return out


def _clean_layout(raw: dict) -> dict:
    if not isinstance(raw, dict):
        raise HTTPException(status_code=400, detail="Diseño inválido")
    if raw.get("style") == "boutique":
        return _clean_boutique(raw)
    items = []
    for it in (raw.get("items") or [])[:80]:
        if not isinstance(it, dict) or it.get("kind") not in LAYOUT_KINDS:
            continue
        num = lambda v: float(v) if isinstance(v, (int, float)) and abs(float(v)) < 1000 else 0.0  # noqa: E731
        c = {"id": str(it.get("id") or "")[:40], "kind": it["kind"], "x": num(it.get("x")), "z": num(it.get("z")), "r": num(it.get("r"))}
        if it.get("pid"):
            c["pid"] = str(it["pid"])[:60]
        if it.get("display") in LAYOUT_DISPLAYS:
            c["display"] = it["display"]
        items.append(c)
    walls = raw.get("walls") if isinstance(raw.get("walls"), dict) else {}
    out = {"v": 1, **({"style": "classic"} if raw.get("style") == "classic" else {}), "walls": {"type": str(walls.get("type") or "bubble")[:12], "color": str(walls.get("color") or "#FF7000")[:9]}, "floor": str(raw.get("floor") or "graphite")[:12], "items": items}
    if len(json.dumps(out)) > LAYOUT_MAX_BYTES:
        raise HTTPException(status_code=413, detail="El diseño es demasiado grande")
    return out


@router.get("/mall/stores/{store_id}/layout")
async def get_layout(store_id: str):
    s = await db.mall_stores.find_one({"id": store_id, "status": {"$ne": "deleted"}}, {"_id": 0, "layout": 1})
    if s is None:
        raise HTTPException(status_code=404, detail="Tienda no encontrada")
    return s.get("layout")


@router.put("/mall/stores/{store_id}/layout")
async def put_layout(store_id: str, body: dict, current_user: User = Depends(get_current_user)):
    s = await db.mall_stores.find_one({"id": store_id, "status": {"$ne": "deleted"}}, {"_id": 0, "owner_id": 1})
    if not s:
        raise HTTPException(status_code=404, detail="Tienda no encontrada")
    if s.get("owner_id") != current_user.id and not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Solo el dueño puede decorar la tienda")
    layout = _clean_layout(body)
    await db.mall_stores.update_one({"id": store_id}, {"$set": {"layout": layout}})
    return layout


class AvatarBody(BaseModel):
    skin: Optional[str] = None
    color: Optional[str] = None
    outfit: Optional[str] = None
    acc: Optional[str] = None
    ears: Optional[bool] = None
    face: Optional[str] = None
    wings: Optional[str] = None  # alas premium (el cobro aún no está conectado: decisión pendiente de precio y canal)
    body: Optional[str] = None
    variant: Optional[str] = None  # variación del cuerpo (VARIANTS)
    hair: Optional[str] = None
    hairColor: Optional[str] = None
    bottom: Optional[str] = None
    pants: Optional[str] = None
    shoes: Optional[str] = None
    shoeColor: Optional[str] = None
    eyes: Optional[str] = None
    back: Optional[str] = None
    hand: Optional[str] = None
    fx: Optional[str] = None
    accent: Optional[str] = None


WINGS = ("none", "angel", "fenix", "mariposa", "dragon", "neon")
# opciones del editor de avatar (espejo de frontend/src/components/BrunoMall/avatarLook.js)
BODIES = ("hombre", "mujer", "alien", "robot", "felino", "oso", "conejo", "dino", "zombi")
FREE_BODIES = ("hombre", "mujer")  # los demás cuerpos son premium (US$3 cada uno; el cobro aún no está conectado)
VARIANTS = {
    "hombre": ("normal", "atletico", "robusto", "nino"), "mujer": ("normal", "atletica", "curvy", "nina"),
    "alien": ("clasico", "ciclope", "cornudo", "pulpo"), "robot": ("clasico", "androide", "retro", "mecha"),
    "felino": ("gato", "tigre", "leon", "pantera"), "oso": ("pardo", "panda", "polar", "koala"),
    "conejo": ("blanco", "orejon", "liebre", "conejito"), "dino": ("rex", "tricera", "estego", "raptor"),
    "zombi": ("clasico", "momia", "calavera", "vampiro"),
}
HAIRS = ("corto", "rapado", "rizado", "afro", "mohicano", "largo", "melena", "coleta", "mono", "trenzas", "ninguno")
TOPS = ("hoodie", "tee", "chaqueta", "traje", "vestido", "deportiva", "sueter", "esqueleto")
BOTTOMS = ("pantalon", "jogger", "shorts", "falda")
SHOES = ("tenis", "botas", "tacones", "sandalias", "descalzo")
HEADWEAR = ("none", "goggles", "gafas", "lentes", "cap", "gorro", "copa", "headphones", "crown", "halo", "flor", "lazo", "cuernos", "antenas")
BACKS = ("none", "capa", "mochila", "cola", "propulsor")
HANDS = ("none", "globo", "bolsa", "cafe", "celular", "helado")
FXS = ("none", "brillos", "burbujas", "estrellas")
EYES = ("#5A3A26", "#1F2937", "#2563EB", "#16A34A", "#9333EA", "#F59E0B")


def _hex(v, d):
    v = str(v or "")
    return v if len(v) == 7 and v.startswith("#") and all(ch in "0123456789abcdefABCDEF" for ch in v[1:]) else d
SKINS = ("#E9B48A", "#F3CFAE", "#C98B5E", "#8D5A3B")
FACES = ("simple", "photo", "initials", "😀", "😎", "🤩", "🐶")


def _clean_avatar(a: Optional[dict]) -> dict:
    """Avatar por defecto: persona low-poly (sudadera naranja, cara simple). Personalización mínima: color, ropa, piel, cara, accesorio."""
    a = a or {}
    color = str(a.get("color") or "#E8731F")
    one = lambda k, opts, d: a.get(k) if a.get(k) in opts else d  # noqa: E731
    return {"color": _hex(color, "#E8731F"),
            "outfit": one("outfit", TOPS, "hoodie"),
            "acc": one("acc", HEADWEAR, "none"),
            "ears": bool(a.get("ears", False)), "face": one("face", FACES, "simple"),
            "skin": _hex(a.get("skin"), SKINS[0]),
            "wings": one("wings", WINGS, "none"),
            "body": one("body", BODIES, "hombre"),
            "variant": one("variant", VARIANTS[one("body", BODIES, "hombre")], VARIANTS[one("body", BODIES, "hombre")][0]),
            "hair": one("hair", HAIRS, "corto"), "hairColor": _hex(a.get("hairColor"), "#3A2A20"),
            "bottom": one("bottom", BOTTOMS, "pantalon"), "pants": _hex(a.get("pants"), "#333333"),
            "shoes": one("shoes", SHOES, "tenis"), "shoeColor": _hex(a.get("shoeColor"), "#2E2E2E"),
            "eyes": one("eyes", EYES, "#5A3A26"), "back": one("back", BACKS, "none"), "hand": one("hand", HANDS, "none"),
            "fx": one("fx", FXS, "none"), "accent": _hex(a.get("accent"), "#FF7000")}


@router.get("/mall/avatar")
async def get_avatar(current_user: User = Depends(get_current_user)):
    u = await db.users.find_one({"id": current_user.id}, {"_id": 0, "mall_avatar": 1})
    return _clean_avatar((u or {}).get("mall_avatar")) if (u or {}).get("mall_avatar") else None


@router.get("/mall/avatar/bodies")
async def avatar_bodies(current_user: User = Depends(get_current_user)):
    """Cuerpos del avatar: hombre y mujer gratis; los demás US$3 cada uno (Stripe en la web, Apple/Google en la app)."""
    from services import avatar_bodies as AB
    return {"free": list(AB.FREE_BODIES), "premium": list(AB.PREMIUM_BODIES), "price_usd_minor": AB.PRICE_USD_MINOR, "owned": await AB.owned(current_user.id)}


@router.put("/mall/avatar")
async def put_avatar(body: AvatarBody, current_user: User = Depends(get_current_user)):
    a = _clean_avatar(body.model_dump(exclude_none=True))
    from services import avatar_bodies as AB
    if AB.is_premium(a["body"]) and not await AB.owns(current_user.id, a["body"]):
        prev = await db.users.find_one({"id": current_user.id}, {"_id": 0, "mall_avatar": 1})
        if ((prev or {}).get("mall_avatar") or {}).get("body") != a["body"]:  # quien ya lo tenía guardado antes del cobro lo conserva
            raise HTTPException(status_code=402, detail={"code": "body_locked", "body": a["body"], "price_usd_minor": AB.PRICE_USD_MINOR,
                                                         "message": "Este cuerpo es premium (US$3). Cómpralo para guardarlo en tu avatar."})
    await db.users.update_one({"id": current_user.id}, {"$set": {"mall_avatar": a}})
    return a


# ───────────── presencia en vivo (WebSocket) ─────────────
class MallRoom:
    def __init__(self):
        self.peers: Dict[WebSocket, dict] = {}

    async def broadcast(self, msg: dict, skip: Optional[WebSocket] = None):
        dead = []
        for ws in list(self.peers):
            if ws is skip:
                continue
            try:
                await ws.send_json(msg)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.peers.pop(ws, None)


mall_room = MallRoom()
MAX_SAY = 90


def _filter_say(text: str) -> Optional[str]:
    text = " ".join(str(text or "").split())[:MAX_SAY]
    if not text:
        return None
    try:
        from routers.moderation import auto_filter_content
        if not auto_filter_content(text)["is_clean"]:
            return None
    except Exception:
        pass
    return text


@router.websocket("/ws/mall")
async def mall_ws(websocket: WebSocket, token: str = Query(None)):
    user = await resolve_user_from_token(token) if token else None
    if not user:
        await websocket.close(code=4001, reason="Invalid token")
        return
    await websocket.accept()
    u = await db.users.find_one({"id": user.id}, {"_id": 0, "name": 1, "username": 1, "avatar_url": 1, "mall_avatar": 1}) or {}
    me = {"id": user.id, "name": (u.get("name") or u.get("username") or "BRUNO").split(" ")[0][:24], "photo": u.get("avatar_url") or "",
          "style": _clean_avatar(u.get("mall_avatar")), "color": _clean_avatar(u.get("mall_avatar"))["color"]}
    mall_room.peers[websocket] = {**me, "last": 0.0, "state": {}}
    # el que entra recibe a los que ya están
    for ws, p in list(mall_room.peers.items()):
        if ws is not websocket and p.get("state"):
            try:
                await websocket.send_json({k: v for k, v in p.items() if k not in ("last", "state")} | p["state"])
            except Exception:
                pass
    try:
        while True:
            raw = await websocket.receive_text()
            now = time.monotonic()
            peer = mall_room.peers.get(websocket)
            if not peer or now - peer["last"] < 0.08:  # ≤ ~12 mensajes/s por persona
                continue
            peer["last"] = now
            try:
                m = json.loads(raw)
            except ValueError:
                continue
            if not isinstance(m, dict):
                continue
            st = {"floorId": str(m.get("floorId") or "")[:40] or None, "storeId": str(m.get("storeId") or "")[:60] or None,
                  "x": float(m["x"]) if isinstance(m.get("x"), (int, float)) else 0.0, "z": float(m["z"]) if isinstance(m.get("z"), (int, float)) else 0.0}
            if isinstance(m.get("ry"), (int, float)):
                st["ry"] = float(m["ry"])
            if isinstance(m.get("say"), dict):
                txt = _filter_say(m["say"].get("text"))
                if txt:
                    st["say"] = {"text": txt, "t": m["say"].get("t") or int(time.time() * 1000)}
            if isinstance(m.get("emote"), dict) and m["emote"].get("k") in ("wave", "happy", "dance", "heart", "review"):
                st["emote"] = {"k": m["emote"]["k"], "t": m["emote"].get("t") or int(time.time() * 1000)}
            if isinstance(m.get("style"), dict):  # el avatar no es identidad: se acepta limpio; nombre y foto siempre del servidor
                me["style"] = _clean_avatar(m["style"])
                me["color"] = me["style"]["color"]
                peer["style"], peer["color"] = me["style"], me["color"]
            peer["state"] = {k: v for k, v in st.items() if k not in ("say", "emote")}
            await mall_room.broadcast({"id": me["id"], "name": me["name"], "photo": me["photo"], "style": me["style"], "color": me["color"], **st}, skip=websocket)
    except WebSocketDisconnect:
        pass
    except Exception:
        pass
    finally:
        mall_room.peers.pop(websocket, None)
        if not any(p["id"] == me["id"] for p in mall_room.peers.values()):
            await asyncio.shield(mall_room.broadcast({"id": me["id"], "left": True}))


# ───────────── B-Card → B-Mall / B-Map: atajos públicos desde una tarjeta ─────────────
@router.get("/mall/by-card/{card_id}")
async def mall_by_card(card_id: str):
    """Si el dueño de la tarjeta tiene una tienda activa en el B-Mall, la devuelve (para abrirla de una vez);
    y el punto del B-Map (ubicación de la tarjeta o, si no hay, la de la tienda publicada en el mapa)."""
    c = await db.cards.find_one({"id": card_id}, {"_id": 0, "user_id": 1, "location": 1, "is_public": 1, "status": 1, "title": 1})
    if not c or c.get("is_public") is False:
        return {"store": None, "map": None}
    s = await db.mall_stores.find_one({"owner_id": c.get("user_id"), "status": "active"},
                                      {"_id": 0, "id": 1, "name": 1, "logo_url": 1, "floor": 1, "aisle": 1, "geo": 1, "show_on_map": 1, "kind": 1})
    loc = c.get("location") or {}
    pt = None
    if isinstance(loc.get("lat"), (int, float)) and isinstance(loc.get("lng"), (int, float)):
        pt = {"lat": loc["lat"], "lng": loc["lng"], "label": c.get("title") or ""}
    elif s and s.get("show_on_map") and isinstance((s.get("geo") or {}).get("lat"), (int, float)):
        pt = {"lat": s["geo"]["lat"], "lng": s["geo"]["lng"], "label": s.get("name") or ""}
    store = {"id": s["id"], "name": s.get("name"), "logo_url": s.get("logo_url") or "", "floor": s.get("floor"), "kind": s.get("kind")} if s else None
    return {"store": store, "map": pt}
