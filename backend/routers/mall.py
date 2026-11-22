"""MALL · tiendas (vitrinas con colecciones), directorio, búsqueda transversal y administración."""
import re
import unicodedata
import uuid
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from models.user import User
from services import mall as M
from services.financial import is_admin
from utils.database import db
from utils.security import get_current_user, get_current_user_optional

router = APIRouter(prefix="/mall", tags=["mall"])

MAIN_TYPES = [
    {"id": "product", "name": "Productos", "icon": "🛍️", "fields": ["precio", "stock", "condición", "envío"]},
    {"id": "service", "name": "Servicios", "icon": "🧰", "fields": ["descripción", "precio o «desde»", "zona de cobertura", "tiempo estimado"]},
    {"id": "rental", "name": "Arriendos", "icon": "🔑", "fields": ["precio por día/mes", "ubicación", "depósito", "disponibilidad"]},
]
STORE_KIND_LABELS = {"products": "Tienda de productos", "services": "Oficina de servicios", "rentals": "Arriendos y alquileres", "mixed": "Tienda mixta", "restaurant": "Restaurante"}
URL_RX = re.compile(r"^https://[^\s]{4,500}$")


class StoreBody(BaseModel):
    name: str = Field(min_length=2, max_length=60)
    description: Optional[str] = Field(default=None, max_length=600)
    logo_url: Optional[str] = Field(default=None, max_length=500)
    banner_url: Optional[str] = Field(default=None, max_length=500)
    kind: str = "products"
    category: str = Field(max_length=40)
    location_city: Optional[str] = Field(default=None, max_length=80)
    location_country: Optional[str] = Field(default=None, max_length=80)
    address: Optional[str] = Field(default=None, max_length=200)
    show_on_map: bool = False
    geo: Optional[dict] = None
    # Restaurante (zona de comidas)
    cuisine: Optional[str] = Field(default=None, max_length=40)
    hours: Optional[dict] = None  # {mon: [{open, close}], ...}
    timezone: Optional[str] = Field(default=None, max_length=64)
    delivery_enabled: bool = False
    delivery_coverage: Optional[str] = Field(default=None, max_length=200)
    delivery_zones: List[dict] = Field(default_factory=list, max_length=20)  # [{name, fee, min_order}]
    external_links: List[dict] = Field(default_factory=list, max_length=8)  # [{name, url}] «Pedir también en»


class CollectionBody(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    description: Optional[str] = Field(default=None, max_length=240)
    subcategories: List[str] = Field(default_factory=list, max_length=20)


def _slug(v: str) -> str:
    base = unicodedata.normalize("NFKD", v or "").encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", base).strip("-")[:48] or "tienda"


def _https(url: Optional[str]) -> Optional[str]:
    if not url:
        return None
    if not url.startswith("https://"):
        raise HTTPException(status_code=400, detail="Las imágenes deben ser archivos subidos a BRUNO (https)")
    return url


def _geo(body: StoreBody) -> dict:
    g = body.geo
    ok = isinstance(g, dict) and isinstance(g.get("lat"), (int, float)) and isinstance(g.get("lng"), (int, float)) and -90 <= g["lat"] <= 90 and -180 <= g["lng"] <= 180
    return {"geo": {"lat": float(g["lat"]), "lng": float(g["lng"])} if ok else None, "show_on_map": bool(body.show_on_map and ok)}


def _restaurant_fields(body: StoreBody) -> dict:
    """Campos propios del restaurante, validados; para otros tipos quedan vacíos."""
    if body.kind != "restaurant":
        return {"cuisine": None, "hours": None, "timezone": None, "delivery_enabled": False, "delivery_coverage": None, "delivery_zones": [], "external_links": _links(body.external_links), "address": (body.address or "").strip() or None}
    if body.cuisine and body.cuisine.strip().lower() not in M.CUISINES:
        raise HTTPException(status_code=400, detail="Tipo de cocina no válido")
    tz = (body.timezone or "America/Bogota").strip()
    try:
        from zoneinfo import ZoneInfo
        ZoneInfo(tz)
    except Exception:  # noqa: BLE001
        raise HTTPException(status_code=400, detail="Zona horaria no válida")
    zones = []
    for z in body.delivery_zones:
        name = str((z or {}).get("name") or "").strip()[:60]
        try:
            fee, mo = float((z or {}).get("fee") or 0), float((z or {}).get("min_order") or 0)
        except (TypeError, ValueError):
            raise HTTPException(status_code=400, detail="Zona de domicilio: costo y pedido mínimo deben ser números")
        if not name or fee < 0 or mo < 0 or fee > 1000 or mo > 100000:
            raise HTTPException(status_code=400, detail="Zona de domicilio no válida (nombre, costo ≥ 0, pedido mínimo ≥ 0)")
        zones.append({"id": (z or {}).get("id") or uuid.uuid4().hex[:8], "name": name, "fee": fee, "min_order": mo})
    if body.delivery_enabled and not zones:
        raise HTTPException(status_code=400, detail="Define al menos una zona de domicilio con su costo")
    return {"cuisine": body.cuisine.strip().lower() if body.cuisine else None, "hours": M.validate_hours(body.hours) if body.hours else None, "timezone": tz,
            "delivery_enabled": bool(body.delivery_enabled), "delivery_coverage": (body.delivery_coverage or "").strip() or None, "delivery_zones": zones,
            "external_links": _links(body.external_links), "address": (body.address or "").strip() or None}


def _links(links: List[dict]) -> List[dict]:
    out = []
    for l in links or []:
        name, url = str((l or {}).get("name") or "").strip()[:40], str((l or {}).get("url") or "").strip()
        if not name or not URL_RX.match(url):
            raise HTTPException(status_code=400, detail=f"Enlace externo no válido: «{name or url}» (nombre + URL https)")
        out.append({"name": name, "url": url})
    return out


async def _owned_store(store_id: str, user: User) -> dict:
    s = await db.mall_stores.find_one({"id": store_id, "status": {"$ne": "deleted"}}, {"_id": 0})
    if not s:
        raise HTTPException(status_code=404, detail="Tienda no encontrada")
    if s["owner_id"] != user.id and not is_admin(user):
        raise HTTPException(status_code=403, detail="Esta tienda no es tuya")
    return s


def _store_out(s: dict, viewer: Optional[User] = None, counts: Optional[dict] = None) -> dict:
    out = {k: v for k, v in s.items() if k not in ("owner_email",)}
    out["kind_label"] = STORE_KIND_LABELS.get(s.get("kind"), "Tienda")
    out["is_owner"] = bool(viewer and viewer.id == s["owner_id"])
    out["listings_count"] = (counts or {}).get(s["id"], s.get("listings_count", 0))
    if s.get("kind") == "restaurant":
        out["is_open"] = M.is_open_now(s)
    return out


async def _price_ranges(store_ids: list) -> dict:
    if not store_ids:
        return {}
    pipe = [{"$match": {**M.public_filter(), "store_id": {"$in": store_ids}}}, {"$group": {"_id": "$store_id", "lo": {"$min": "$price"}, "hi": {"$max": "$price"}}}]
    return {r["_id"]: {"min": r["lo"], "max": r["hi"]} async for r in db.marketplace_products.aggregate(pipe)}


async def _counts(store_ids: list) -> dict:
    if not store_ids:
        return {}
    pipe = [{"$match": {**M.public_filter(), "store_id": {"$in": store_ids}}}, {"$group": {"_id": "$store_id", "n": {"$sum": 1}}}]
    return {r["_id"]: r["n"] async for r in db.marketplace_products.aggregate(pipe)}


# ───────────── catálogo ─────────────
@router.get("/catalog")
async def catalog():
    from routers.marketplace import CATEGORIES
    return {"types": MAIN_TYPES, "categories": CATEGORIES, "rental_periods": [{"id": "day", "name": "por día"}, {"id": "month", "name": "por mes"}],
            "conditions": [{"id": "new", "name": "Nuevo"}, {"id": "used", "name": "Usado"}, {"id": "refurbished", "name": "Reacondicionado"}],
            "store_kinds": [{"id": k, "name": v} for k, v in STORE_KIND_LABELS.items()], "cuisines": M.CUISINES, "extra_store_usd": M.EXTRA_STORE_USD_MINOR / 100, "max_stores": M.MAX_STORES_PER_USER}


@router.get("/locations")
async def locations(q: str = Query("", max_length=60)):
    """Sugerencias de ciudades ya usadas en el MALL (tiendas y publicaciones)."""
    rx = {"$regex": re.escape(q.strip()), "$options": "i"} if q.strip() else {"$ne": None}
    a = await db.marketplace_products.distinct("location_city", {**M.public_filter(), "location_city": rx})
    b = await db.mall_stores.distinct("location_city", {"status": "active", "location_city": rx})
    seen, out = set(), []
    for c in sorted([x for x in a + b if x], key=str.lower):
        if c.lower() not in seen:
            seen.add(c.lower())
            out.append(c)
    return {"cities": out[:12]}


# ───────────── vista general (centro comercial) ─────────────
@router.get("/home")
async def home(current_user: Optional[User] = Depends(get_current_user_optional)):
    stores = await db.mall_stores.find({"status": "active", "is_test": {"$ne": True}}, {"_id": 0}).sort("created_at", -1).limit(12).to_list(12)
    counts = await _counts([s["id"] for s in stores])
    stores.sort(key=lambda s: -counts.get(s["id"], 0))
    featured = await db.marketplace_products.find(M.public_filter(), {"_id": 0}).sort([("views", -1), ("created_at", -1)]).limit(8).to_list(8)
    smap = await M.stores_by_ids([p.get("store_id") for p in featured])
    for p in featured:
        p["store"] = smap.get(p.get("store_id"))
    by_type = {t["id"]: await db.marketplace_products.count_documents({**M.public_filter(), "listing_type": t["id"]}) for t in MAIN_TYPES if t["id"] != "product"}
    by_type["product"] = await db.marketplace_products.count_documents({**M.public_filter(), "$or": [{"listing_type": "product"}, {"listing_type": {"$exists": False}}]})
    return {"stores": [_store_out(s, current_user, counts) for s in stores], "stores_total": await db.mall_stores.count_documents({"status": "active", "is_test": {"$ne": True}}),
            "featured": featured, "counts": by_type}


# ───────────── búsqueda transversal ─────────────
@router.get("/search")
async def search(q: str = Query(..., min_length=1, max_length=80), limit: int = Query(12, ge=1, le=30)):
    rx = {"$regex": re.escape(q.strip()), "$options": "i"}
    listings = await db.marketplace_products.find({**M.public_filter(), "$or": [{"title": rx}, {"description": rx}, {"tags": {"$in": [q.strip().lower()]}}, {"subcategory": rx}]},
                                                  {"_id": 0}).sort("views", -1).limit(limit).to_list(limit)
    stores = await db.mall_stores.find({"status": "active", "is_test": {"$ne": True}, "$or": [{"name": rx}, {"description": rx}, {"location": rx}]}, {"_id": 0}).limit(limit).to_list(limit)
    smap = await M.stores_by_ids([p.get("store_id") for p in listings])
    for p in listings:
        p["store"] = smap.get(p.get("store_id"))
    counts = await _counts([s["id"] for s in stores])
    return {"listings": listings, "stores": [_store_out(s, None, counts) for s in stores]}


# ───────────── tiendas ─────────────
@router.get("/stores")
async def list_stores(q: Optional[str] = Query(None, max_length=80), kind: Optional[str] = None, category: Optional[str] = None, location: Optional[str] = Query(None, max_length=80),
                      cuisine: Optional[str] = Query(None, max_length=40), open_now: bool = False, delivery: bool = False,
                      min_price: Optional[float] = Query(None, ge=0), max_price: Optional[float] = Query(None, ge=0),
                      skip: int = Query(0, ge=0), limit: int = Query(24, ge=1, le=60), current_user: Optional[User] = Depends(get_current_user_optional)):
    query: dict = {"status": "active", "is_test": {"$ne": True}}
    if kind in M.STORE_KINDS:
        query["kind"] = kind
    if category:
        query["category"] = category
    if cuisine:
        query["cuisine"] = cuisine.strip().lower()
    if delivery:
        query["delivery_enabled"] = True
    if location:
        lrx = {"$regex": re.escape(location), "$options": "i"}
        query["$and"] = [{"$or": [{"location": lrx}, {"address": lrx}, {"delivery_coverage": lrx}]}]
    if q:
        rx = {"$regex": re.escape(q.strip()), "$options": "i"}
        query["$or"] = [{"name": rx}, {"description": rx}, {"cuisine": rx}]
    rows = await db.mall_stores.find(query, {"_id": 0}).sort("created_at", -1).to_list(500)
    ranges = await _price_ranges([s["id"] for s in rows]) if (min_price is not None or max_price is not None or kind == "restaurant") else {}
    if open_now:
        rows = [s for s in rows if M.is_open_now(s)]
    if min_price is not None or max_price is not None:
        rows = [s for s in rows if s["id"] in ranges and (min_price is None or ranges[s["id"]]["max"] >= min_price) and (max_price is None or ranges[s["id"]]["min"] <= max_price)]
    total = len(rows)
    rows = rows[skip:skip + limit]
    counts = await _counts([s["id"] for s in rows])
    out = []
    for s in rows:
        o = _store_out(s, current_user, counts)
        o["price_range"] = ranges.get(s["id"])
        out.append(o)
    return {"stores": out, "total": total}


@router.get("/my-stores")
async def my_stores(current_user: User = Depends(get_current_user)):
    rows = await db.mall_stores.find({"owner_id": current_user.id, "status": {"$ne": "deleted"}}, {"_id": 0}).sort("created_at", 1).to_list(M.MAX_STORES_PER_USER)
    counts = await _counts([s["id"] for s in rows])
    return {"stores": [_store_out(s, current_user, counts) for s in rows], "free_used": any(s.get("free") for s in rows),
            "extra_store_usd": M.EXTRA_STORE_USD_MINOR / 100, "max_stores": M.MAX_STORES_PER_USER}


@router.post("/stores", status_code=201)
async def create_store(body: StoreBody, current_user: User = Depends(get_current_user)):
    M.rate_limit(f"store_create:{current_user.id}", 5)
    if body.kind not in M.STORE_KINDS:
        raise HTTPException(status_code=400, detail="Tipo de tienda no válido")
    from routers.marketplace import CATEGORIES
    if body.category not in {c["id"] for c in CATEGORIES}:
        raise HTTPException(status_code=400, detail="Categoría principal no válida")
    mine = await db.mall_stores.count_documents({"owner_id": current_user.id, "status": {"$ne": "deleted"}})
    if mine >= M.MAX_STORES_PER_USER:
        raise HTTPException(status_code=400, detail=f"Máximo {M.MAX_STORES_PER_USER} tiendas por usuario")
    udoc = await db.users.find_one({"id": current_user.id}, {"_id": 0, "email": 1, "is_test_account": 1})
    first = mine == 0
    slug = _slug(body.name)
    if await db.mall_stores.find_one({"slug": slug, "status": {"$ne": "deleted"}}, {"_id": 0, "id": 1}):
        slug = f"{slug}-{uuid.uuid4().hex[:4]}"
    city, country = (body.location_city or "").strip() or None, (body.location_country or "").strip() or None
    doc = {"id": str(uuid.uuid4()), "owner_id": current_user.id, "owner_name": current_user.name, "name": body.name.strip(), "slug": slug,
           "description": (body.description or "").strip() or None, "logo_url": _https(body.logo_url), "banner_url": _https(body.banner_url),
           "kind": body.kind, "category": body.category, "location_city": city, "location_country": country,
           "location": ", ".join(x for x in (city, country) if x) or None, **_geo(body), **_restaurant_fields(body), "collections": [],
           "status": "active" if first else "pending_payment", "free": first, "fee_paid": None if first else False, "fee_minor": 0 if first else M.EXTRA_STORE_USD_MINOR,
           "is_test": M.is_test_actor(udoc), "created_at": M.now_iso(), "updated_at": M.now_iso()}
    await db.mall_stores.insert_one(dict(doc))
    out = _store_out(doc, current_user)
    out["payment_required"] = not first
    return out


@router.get("/stores/{store_id}")
async def get_store(store_id: str, current_user: Optional[User] = Depends(get_current_user_optional)):
    s = await db.mall_stores.find_one({"$or": [{"id": store_id}, {"slug": store_id}], "status": {"$ne": "deleted"}}, {"_id": 0})
    if not s:
        raise HTTPException(status_code=404, detail="Tienda no encontrada")
    owner = bool(current_user and (current_user.id == s["owner_id"] or is_admin(current_user)))
    if (s.get("status") != "active" or s.get("is_test")) and not owner:
        raise HTTPException(status_code=404, detail="Tienda no disponible")
    lq = {"store_id": s["id"], **({"status": {"$in": ["active", "paused", "sold"]}} if owner else M.public_filter())}
    listings = await db.marketplace_products.find(lq, {"_id": 0}).sort("created_at", -1).to_list(500)
    groups, loose = [], []
    by_col = {}
    for p in listings:
        p["store"] = M.store_summary(s)
        (by_col.setdefault(p.get("collection_id"), []) if p.get("collection_id") else loose).append(p)
    for c in s.get("collections") or []:
        items = by_col.get(c["id"], [])
        subs = sorted({p.get("subcategory") for p in items if p.get("subcategory")})
        groups.append({**c, "items": items, "subcategories_used": subs})
    owner_doc = await db.users.find_one({"id": s["owner_id"]}, {"_id": 0, "id": 1, "name": 1, "username": 1, "avatar_url": 1})
    out = _store_out(s, current_user, {s["id"]: len([p for p in listings if p.get("status") == "active"])})
    out.update({"groups": groups, "ungrouped": loose, "owner": owner_doc, "subcategories": sorted({p.get("subcategory") for p in listings if p.get("subcategory")}),
                "types": sorted({p.get("listing_type") or "product" for p in listings})})
    if s.get("kind") == "restaurant":
        prices = [p["price"] for p in listings if p.get("status") == "active" and p.get("price") is not None]
        out["price_range"] = {"min": min(prices), "max": max(prices)} if prices else None
        out["accepting_orders"] = bool(out.get("is_open"))
    return out


@router.put("/stores/{store_id}")
async def update_store(store_id: str, body: StoreBody, current_user: User = Depends(get_current_user)):
    s = await _owned_store(store_id, current_user)
    if body.kind not in M.STORE_KINDS:
        raise HTTPException(status_code=400, detail="Tipo de tienda no válido")
    city, country = (body.location_city or "").strip() or None, (body.location_country or "").strip() or None
    upd = {"name": body.name.strip(), "description": (body.description or "").strip() or None, "logo_url": _https(body.logo_url), "banner_url": _https(body.banner_url),
           "kind": body.kind, "category": body.category, "location_city": city, "location_country": country,
           "location": ", ".join(x for x in (city, country) if x) or None, **_geo(body), **_restaurant_fields(body), "updated_at": M.now_iso()}
    if s.get("kind") == "restaurant" and body.kind != "restaurant" and await db.marketplace_products.count_documents({"store_id": s["id"], "listing_type": "dish"}):
        raise HTTPException(status_code=400, detail="Este restaurante tiene platos publicados: no puede cambiar de tipo")
    await db.mall_stores.update_one({"id": s["id"]}, {"$set": upd})
    return _store_out({**s, **upd}, current_user)


@router.patch("/stores/{store_id}/status")
async def store_status(store_id: str, status: str = Query(..., pattern="^(active|paused)$"), current_user: User = Depends(get_current_user)):
    s = await _owned_store(store_id, current_user)
    if s.get("status") == "pending_payment":
        raise HTTPException(status_code=402, detail={"code": "store_unpaid", "message": "Esta tienda aún no está pagada"})
    await db.mall_stores.update_one({"id": s["id"]}, {"$set": {"status": status, "updated_at": M.now_iso()}})
    return {"ok": True, "status": status}


@router.delete("/stores/{store_id}")
async def delete_store(store_id: str, current_user: User = Depends(get_current_user)):
    """Baja lógica: la tienda deja de verse y sus publicaciones quedan como independientes (no se borran)."""
    s = await _owned_store(store_id, current_user)
    await db.mall_stores.update_one({"id": s["id"]}, {"$set": {"status": "deleted", "deleted_at": M.now_iso(), "updated_at": M.now_iso()}})
    await db.marketplace_products.update_many({"store_id": s["id"]}, {"$set": {"store_id": None, "collection_id": None, "updated_at": M.now_iso()}})
    return {"ok": True}


# ───────────── colecciones / grupos ─────────────
@router.post("/stores/{store_id}/collections", status_code=201)
async def add_collection(store_id: str, body: CollectionBody, current_user: User = Depends(get_current_user)):
    s = await _owned_store(store_id, current_user)
    cols = s.get("collections") or []
    if len(cols) >= M.MAX_COLLECTIONS:
        raise HTTPException(status_code=400, detail=f"Máximo {M.MAX_COLLECTIONS} colecciones por tienda")
    col = {"id": str(uuid.uuid4()), "name": body.name.strip(), "description": (body.description or "").strip() or None,
           "subcategories": [x.strip()[:40] for x in body.subcategories if x and x.strip()][:20], "created_at": M.now_iso()}
    await db.mall_stores.update_one({"id": s["id"]}, {"$push": {"collections": col}, "$set": {"updated_at": M.now_iso()}})
    return col


@router.put("/stores/{store_id}/collections/{collection_id}")
async def update_collection(store_id: str, collection_id: str, body: CollectionBody, current_user: User = Depends(get_current_user)):
    s = await _owned_store(store_id, current_user)
    if not any(c["id"] == collection_id for c in s.get("collections") or []):
        raise HTTPException(status_code=404, detail="Colección no encontrada")
    upd = {"collections.$.name": body.name.strip(), "collections.$.description": (body.description or "").strip() or None,
           "collections.$.subcategories": [x.strip()[:40] for x in body.subcategories if x and x.strip()][:20], "updated_at": M.now_iso()}
    await db.mall_stores.update_one({"id": s["id"], "collections.id": collection_id}, {"$set": upd})
    return {"ok": True}


@router.delete("/stores/{store_id}/collections/{collection_id}")
async def delete_collection(store_id: str, collection_id: str, current_user: User = Depends(get_current_user)):
    s = await _owned_store(store_id, current_user)
    await db.mall_stores.update_one({"id": s["id"]}, {"$pull": {"collections": {"id": collection_id}}, "$set": {"updated_at": M.now_iso()}})
    await db.marketplace_products.update_many({"store_id": s["id"], "collection_id": collection_id}, {"$set": {"collection_id": None}})
    return {"ok": True}


# ───────────── administración ─────────────
@router.post("/admin/purge-test")
async def admin_purge_test(current_user: User = Depends(get_current_user)):
    """Acción explícita de administración: borra los productos de prueba conocidos y marca is_test en el resto de publicaciones de prueba."""
    if not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Solo administración")
    purged = await M.purge_known_test_products()
    flagged = await M.flag_test_listings()
    hidden = await db.marketplace_products.count_documents({"is_test": True})
    return {"purged": purged, "flagged": flagged, "hidden_total": hidden}
