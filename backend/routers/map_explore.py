"""Mapa limpio: consultas por área visible con agrupación (clustering) por zoom, sugerencias cercanas y búsqueda.
Nunca devuelve toda la base: solo lo pedido (búsqueda/categoría), lo guardado o lo cercano."""
import math
import re
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query

from utils.database import db
from utils.security import get_current_user
from models.user import User
from routers.map_pins import CATEGORY_PRESETS, _public_view

router = APIRouter(prefix="/map", tags=["map-explore"])

PUBLIC_ADDRESS_TYPES = ["business", "negocio", "empresarial", "empresa", "lugares", "lugar", "servicios", "servicio", "oferta_trabajo", "solicitud_servicio"]
CLUSTER_PX = 64  # tamaño de celda en píxeles de pantalla
CATEGORY_KEYWORDS = {
    "commerce": ["comercio", "tienda", "centro comercial", "mercado", "negocio", "almacén", "boutique"],
    "restaurant": ["restaurante", "café", "cafetería", "comida", "bar", "panadería", "pizzería", "heladería"],
    "service": ["servicio", "taller", "peluquería", "barbería", "lavandería", "mecánico", "reparación"],
    "health": ["salud", "hospital", "clínica", "farmacia", "médico", "odontolog", "veterinari"],
    "education": ["educación", "universidad", "colegio", "escuela", "biblioteca", "academia", "instituto"],
    "office": ["oficina", "empresa", "empresarial", "coworking", "corporativ"],
    "personal": ["personal", "profesional", "freelance"],
    "event": ["evento", "festival", "concierto", "feria"],
}


def _card_item(c: dict) -> dict:
    loc = c.get("location") or {}
    return {"kind": "card", "id": c.get("id"), "card_id": c.get("id"), "user_id": c.get("user_id"), "title": c.get("title"), "name": c.get("title"),
            "subtitle": c.get("subtitle"), "card_type": c.get("card_type", "personal"), "avatar_url": c.get("avatar_url"), "banner_url": c.get("banner_url"),
            "background_color": c.get("background_color", "#FF5A00"), "lat": loc.get("lat"), "lng": loc.get("lng"),
            "address": loc.get("address") or loc.get("name"), "place_name": loc.get("place_name") or loc.get("name"), "city": loc.get("city")}


def _dist_m(lat1, lng1, lat2, lng2) -> float:
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = math.radians(lat2 - lat1), math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def _bbox_for_radius(lat: float, lng: float, radius_m: float):
    dlat = radius_m / 111320.0
    dlng = radius_m / (111320.0 * max(math.cos(math.radians(lat)), 0.01))
    return lat - dlat, lat + dlat, lng - dlng, lng + dlng


def _cluster(items: List[dict], zoom: float) -> List[dict]:
    """Agrupación en rejilla (Web Mercator): celdas de CLUSTER_PX px al zoom dado. Celdas con 1 elemento → marcador individual."""
    scale = 256 * (2 ** zoom) / CLUSTER_PX
    cells: dict = {}
    for it in items:
        lat = max(min(it["lat"], 85.0), -85.0)
        x = (it["lng"] + 180.0) / 360.0 * scale
        y = (1 - math.log(math.tan(math.radians(lat)) + 1 / math.cos(math.radians(lat))) / math.pi) / 2 * scale
        cells.setdefault((int(x), int(y)), []).append(it)
    out = []
    for group in cells.values():
        if len(group) == 1:
            out.append(group[0])
            continue
        lats, lngs = [g["lat"] for g in group], [g["lng"] for g in group]
        out.append({"kind": "cluster", "id": f"c-{min(lats):.4f}-{min(lngs):.4f}-{len(group)}", "count": len(group),
                    "lat": sum(lats) / len(lats), "lng": sum(lngs) / len(lngs),
                    "bbox": {"min_lat": min(lats), "max_lat": max(lats), "min_lng": min(lngs), "max_lng": max(lngs)},
                    "sample": [{"id": g["id"], "title": g.get("title"), "avatar_url": g.get("avatar_url")} for g in group[:3]]})
    return out


async def _query_items(bbox: dict, q: Optional[str], category: Optional[str], limit: int) -> List[dict]:
    card_q: dict = {"is_public": {"$ne": False}, "is_draft": {"$ne": True},
                    "location.lat": {"$gte": bbox["min_lat"], "$lte": bbox["max_lat"]}, "location.lng": {"$gte": bbox["min_lng"], "$lte": bbox["max_lng"]},
                    "$or": [{"card_type": {"$in": PUBLIC_ADDRESS_TYPES}}, {"location.is_public_address": True}]}
    pin_q: dict = {"is_public": True, "lat": {"$gte": bbox["min_lat"], "$lte": bbox["max_lat"]}, "lng": {"$gte": bbox["min_lng"], "$lte": bbox["max_lng"]}}
    if q:
        rx = {"$regex": re.escape(q.strip()), "$options": "i"}
        card_q = {"$and": [card_q, {"$or": [{"title": rx}, {"subtitle": rx}, {"description": rx}, {"location.address": rx}, {"location.place_name": rx}, {"location.city": rx}]}]}
        pin_q = {"$and": [pin_q, {"$or": [{"title": rx}, {"subtitle": rx}, {"address": rx}, {"category": rx}]}]}
    if category:
        preset = CATEGORY_PRESETS.get(category)
        if category == "places":
            pin_q = {"$and": [pin_q, {"category": "__none__"}]}
            card_q = {"$and": [card_q, {"card_type": {"$in": ["lugares", "lugar"]}}]}
        else:
            pin_q = {"$and": [pin_q, {"category": category}]}
            words = [category] + ([preset["label"]] if preset else []) + CATEGORY_KEYWORDS.get(category, [])
            crx = {"$regex": "|".join(re.escape(w) for w in words), "$options": "i"}
            card_q = {"$and": [card_q, {"$or": [{"card_type": crx}, {"subtitle": crx}, {"description": crx}, {"title": crx}]}]}
    cards = [_card_item(c) for c in await db.cards.find(card_q, {"_id": 0, "id": 1, "user_id": 1, "title": 1, "subtitle": 1, "card_type": 1, "avatar_url": 1, "banner_url": 1, "background_color": 1, "location": 1}).limit(limit).to_list(limit)]
    pins = await db.map_pins.find(pin_q, {"_id": 0}).limit(limit).to_list(limit)
    pin_items = [{**_public_view(p), "kind": "piup", "name": p.get("title")} for p in pins]
    seen = {p.get("card_id") for p in pin_items}
    items = pin_items + [c for c in cards if c["id"] not in seen] + await _mall_items(bbox, q, limit, category)
    return [i for i in items if isinstance(i.get("lat"), (int, float)) and isinstance(i.get("lng"), (int, float))]


MALL_STORE_PROJ = {"_id": 0, "id": 1, "name": 1, "handle": 1, "slug": 1, "logo_url": 1, "banner_url": 1, "kind": 1, "location": 1, "address": 1, "geo": 1, "description": 1,
                   "is_confirmed": 1, "design": 1, "cuisine": 1, "hours": 1, "special_hours": 1, "timezone": 1, "coverage_radius_km": 1, "followers_count": 1, "delivery_enabled": 1, "rating_avg": 1, "rating_count": 1}


def _store_item(s: dict, n_list: int) -> dict:
    from services import mall as M
    cat = M.MAP_CATEGORY_BY_KIND.get(s.get("kind"), "commerce")
    preset = CATEGORY_PRESETS[cat]
    return {"kind": "mall", "mall_kind": "store", "store_kind": s.get("kind"), "id": s["id"], "title": s["name"], "name": s["name"], "handle": s.get("handle") or s.get("slug"),
            "subtitle": (s.get("description") or "")[:120], "avatar_url": s.get("logo_url"), "banner_url": s.get("banner_url"), "logo_url": s.get("logo_url"),
            "address": s.get("address") or s.get("location"), "location": s.get("location"), "lat": s["geo"]["lat"], "lng": s["geo"]["lng"], "url": f"/mall/store/{s['id']}",
            "category": cat, "category_label": M.STORE_KIND_LABELS.get(s.get("kind"), "Tienda"), "category_icon": preset["icon"], "category_color": preset["color"],
            "background_color": (s.get("design") or {}).get("accent") or "#FF6A00", "design": s.get("design") or dict(M.DEFAULT_DESIGN), "is_confirmed": bool(s.get("is_confirmed")),
            "cuisine": s.get("cuisine"), "is_open": M.is_open_now(s) if s.get("hours") else None, "followers_count": int(s.get("followers_count") or 0), "delivery_enabled": bool(s.get("delivery_enabled")), "listings_count": n_list, "kind_label": M.STORE_KIND_LABELS.get(s.get("kind"), "Tienda"), "rating_avg": s.get("rating_avg"), "rating_count": int(s.get("rating_count") or 0),
            "radius_m": int(float(s["coverage_radius_km"]) * 1000) if s.get("kind") == "services" and s.get("coverage_radius_km") else None}


async def _mall_items(bbox: dict, q: Optional[str], limit: int, category: Optional[str] = None) -> List[dict]:
    """Pines del MALL: TIENDAS (productos, restaurantes, oficinas de servicios, arriendos) con dirección y «mostrar en el mapa»,
    más arriendos/servicios independientes (sin tienda). Los productos individuales no llevan pin: el pin es de la tienda.
    Categorías = filtros del MALL: commerce (Tiendas) · restaurant · service · rental."""
    from services import mall as M
    if category and category not in ("commerce", "restaurant", "service", "rental"):
        return []
    geo = {"show_on_map": True, "geo.lat": {"$gte": bbox["min_lat"], "$lte": bbox["max_lat"]}, "geo.lng": {"$gte": bbox["min_lng"], "$lte": bbox["max_lng"]}, "is_test": {"$ne": True}}
    rx = {"$regex": re.escape(q.strip()), "$options": "i"} if q else None
    sq = {**geo, "status": "active", **({"$or": [{"name": rx}, {"handle": rx}, {"description": rx}]} if rx else {})}
    if category:
        sq["kind"] = {"$in": [k for k, c in M.MAP_CATEGORY_BY_KIND.items() if c == category]}
    out = []
    async for s in db.mall_stores.find(sq, MALL_STORE_PROJ).limit(limit):
        n_list = await db.marketplace_products.count_documents({"store_id": s["id"], "status": "active", "is_test": {"$ne": True}})
        out.append(_store_item(s, n_list))
    types = {"rental": "rental", "service": "service"}
    wanted = [t for t, c in types.items() if not category or c == category]
    if wanted:
        lq = {**geo, "status": "active", "listing_type": {"$in": wanted}, "$and": [{"$or": [{"store_id": None}, {"store_id": {"$exists": False}}, {"store_id": ""}]}], **({"$or": [{"title": rx}, {"description": rx}]} if rx else {})}
        async for p in db.marketplace_products.find(lq, {"_id": 0, "id": 1, "title": 1, "images": 1, "price": 1, "currency": 1, "listing_type": 1, "location": 1, "geo": 1, "coverage_zone": 1}).limit(limit):
            cat = types[p.get("listing_type")]
            preset = CATEGORY_PRESETS[cat]
            out.append({"kind": "mall", "mall_kind": p.get("listing_type"), "id": p["id"], "title": p["title"], "name": p["title"], "subtitle": f"${float(p.get('price') or 0):,.2f} {p.get('currency') or 'USD'}",
                        "avatar_url": (p.get("images") or [None])[0], "address": p.get("location"), "lat": p["geo"]["lat"], "lng": p["geo"]["lng"], "url": f"/mall/p/{p['id']}",
                        "category": cat, "category_label": f"{'Arriendo' if cat == 'rental' else 'Servicio'} · MALL", "category_icon": preset["icon"], "category_color": preset["color"], "background_color": preset["color"]})
    return out


@router.get("/explore")
async def explore(
    min_lat: float = Query(..., ge=-90, le=90), max_lat: float = Query(..., ge=-90, le=90),
    min_lng: float = Query(..., ge=-180, le=180), max_lng: float = Query(..., ge=-180, le=180),
    zoom: float = Query(14, ge=0, le=22),
    q: Optional[str] = Query(None, max_length=80), category: Optional[str] = None,
    limit: int = Query(300, ge=1, le=600),
):
    """Búsqueda/categoría dentro del área visible. Devuelve marcadores individuales o grupos según zoom y densidad. Sin q ni category → vacío (mapa limpio)."""
    if min_lat > max_lat or min_lng > max_lng:
        raise HTTPException(status_code=400, detail="Área inválida")
    if not (q and q.strip()) and not category:
        return {"items": [], "total": 0, "clustered": False}
    items = await _query_items({"min_lat": min_lat, "max_lat": max_lat, "min_lng": min_lng, "max_lng": max_lng}, q, category, limit)
    clustered = zoom < 16 and len(items) > 12
    return {"items": _cluster(items, zoom) if clustered else items, "total": len(items), "clustered": clustered}


@router.get("/nearby")
async def nearby(lat: float = Query(..., ge=-90, le=90), lng: float = Query(..., ge=-180, le=180),
                 radius_m: int = Query(5000, ge=200, le=50000), limit: int = Query(8, ge=1, le=12)):
    """Sugerencias discretas cerca del usuario (GPS autorizado o punto elegido): máximo 5–8, ordenadas por distancia."""
    a, b, c, d = _bbox_for_radius(lat, lng, radius_m)
    items = await _query_items({"min_lat": a, "max_lat": b, "min_lng": c, "max_lng": d}, None, None, 400)
    for it in items:
        it["distance_m"] = round(_dist_m(lat, lng, it["lat"], it["lng"]))
    items = sorted([i for i in items if i["distance_m"] <= radius_m], key=lambda i: i["distance_m"])[:limit]
    return {"items": items, "radius_m": radius_m, "origin": {"lat": lat, "lng": lng}}


@router.get("/saved")
async def saved_items(current_user: User = Depends(get_current_user)):
    """Lo tuyo en el mapa: tus tarjetas con dirección, tus pines y tus lugares guardados."""
    uid = current_user.id
    cards = [_card_item(c) async for c in db.cards.find({"user_id": uid, "location.lat": {"$ne": None}, "location.lng": {"$ne": None}}, {"_id": 0, "id": 1, "user_id": 1, "title": 1, "subtitle": 1, "card_type": 1, "avatar_url": 1, "banner_url": 1, "background_color": 1, "location": 1}).limit(200)]
    pins = [{**_public_view(p), "kind": "piup", "name": p.get("title")} async for p in db.map_pins.find({"user_id": uid}, {"_id": 0}).limit(200)]
    saved = [{"kind": "saved", "id": s.get("id"), "title": s.get("name"), "name": s.get("name"), "subtitle": s.get("category_label") or s.get("category"), "address": s.get("address"),
              "lat": s.get("lat"), "lng": s.get("lng"), "background_color": "#26C281"} async for s in db.saved_places.find({"user_id": uid}, {"_id": 0}).limit(200)]
    items = pins + [c for c in cards if c["id"] not in {p.get("card_id") for p in pins}] + saved
    return {"items": [i for i in items if isinstance(i.get("lat"), (int, float)) and isinstance(i.get("lng"), (int, float))]}


async def ensure_indexes():
    await db.cards.create_index([("location.lat", 1), ("location.lng", 1)], name="card_location_bbox", background=True)
    await db.map_pins.create_index([("lat", 1), ("lng", 1)], name="pin_bbox", background=True)


@router.get("/store/{store_id}")
async def store_pin(store_id: str):
    """Pin de una tienda del MALL (para centrar el mapa desde su tarjeta): 404 si no tiene ubicación en el mapa."""
    s = await db.mall_stores.find_one({"id": store_id, "status": "active", "is_test": {"$ne": True}}, MALL_STORE_PROJ)
    if not s or not (s.get("geo") or {}).get("lat"):
        raise HTTPException(status_code=404, detail="Esta tienda no tiene ubicación en el mapa")
    n_list = await db.marketplace_products.count_documents({"store_id": s["id"], "status": "active", "is_test": {"$ne": True}})
    return _store_item(s, n_list)
