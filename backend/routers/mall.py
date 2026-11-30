"""B-MALL · tiendas (vitrinas con colecciones), perfil con plantilla, tienda confirmada, seguidores, directorio, búsqueda y administración."""
import os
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
STORE_KIND_LABELS = M.STORE_KIND_LABELS
URL_RX = re.compile(r"^https://[^\s]{4,500}$")


class StoreBody(BaseModel):
    name: str = Field(min_length=2, max_length=60)
    handle: Optional[str] = Field(default=None, max_length=32)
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
    coverage_radius_km: Optional[float] = Field(default=None, ge=0, le=300)  # oficinas de servicios: zona de cobertura en el mapa
    # Información (pestaña del perfil)
    hours: Optional[dict] = None  # {mon: [{open, close}], ...} — cualquier tipo de tienda; obligatorio en restaurantes
    special_hours: List[dict] = Field(default_factory=list, max_length=60)  # festivos y cierres puntuales: [{date, closed, ranges, note}]
    timezone: Optional[str] = Field(default=None, max_length=64)
    contact: Optional[dict] = None  # {phone, whatsapp, email, website}
    payment_methods: List[str] = Field(default_factory=list, max_length=10)
    design: Optional[dict] = None  # {preset, accent}
    # Restaurante (zona de comidas)
    cuisine: Optional[str] = Field(default=None, max_length=40)
    delivery_enabled: bool = False
    delivery_coverage: Optional[str] = Field(default=None, max_length=200)
    delivery_zones: List[dict] = Field(default_factory=list, max_length=20)  # [{name, fee, min_order}]
    pickup_enabled: bool = True  # restaurante: recogida en el local
    external_links: List[dict] = Field(default_factory=list, max_length=8)  # [{name, url, partner_id}] «Pedir también en» (Uber Eats, Rappi… del catálogo admin)
    couriers: List[dict] = Field(default_factory=list, max_length=20)  # mensajeros / empresas locales de domicilio: [{id, name, phone, partner_id}]


class CollectionBody(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    description: Optional[str] = Field(default=None, max_length=240)
    subcategories: List[str] = Field(default_factory=list, max_length=20)


class DesignBody(BaseModel):
    preset: str = Field(max_length=20)
    accent: str = Field(max_length=7)


class ConfirmationBody(BaseModel):
    legal_name: Optional[str] = Field(default=None, max_length=120)
    responsible: Optional[str] = Field(default=None, max_length=120)
    tax_id: Optional[str] = Field(default=None, max_length=40)
    address: str = Field(min_length=5, max_length=200)
    contact_phone: Optional[str] = Field(default=None, max_length=30)
    contact_email: Optional[str] = Field(default=None, max_length=120)
    notes: Optional[str] = Field(default=None, max_length=400)


class ReviewBody(BaseModel):
    action: str = Field(pattern="^(approve|reject)$")
    note: Optional[str] = Field(default=None, max_length=400)


class FeaturedBody(BaseModel):
    listing_id: str
    featured: bool = True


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
    return {"geo": {"lat": float(g["lat"]), "lng": float(g["lng"])} if ok else None, "show_on_map": bool(body.show_on_map and ok),
            "coverage_radius_km": float(body.coverage_radius_km) if body.kind == "services" and body.coverage_radius_km else None}


def _tz(body: StoreBody) -> str:
    tz = (body.timezone or "America/Bogota").strip()
    try:
        from zoneinfo import ZoneInfo
        ZoneInfo(tz)
    except Exception:  # noqa: BLE001
        raise HTTPException(status_code=400, detail="Zona horaria no válida")
    return tz


async def _kind_fields(body: StoreBody) -> dict:
    """Horario/contacto/pagos para cualquier tienda; campos de restaurante validados solo en ese tipo."""
    base = {"hours": M.validate_hours(body.hours) if body.hours else None, "special_hours": M.validate_special_hours(body.special_hours), "timezone": _tz(body), "contact": M.validate_contact(body.contact),
            "payment_methods": M.validate_payment_methods(body.payment_methods), "external_links": await _links(body.external_links), "address": (body.address or "").strip() or None,
            "couriers": await M.validate_couriers(body.couriers)}
    if body.kind != "restaurant":
        return {**base, "cuisine": None, "delivery_enabled": False, "delivery_coverage": None, "delivery_zones": [], "pickup_enabled": True}
    if body.cuisine and body.cuisine.strip().lower() not in M.CUISINES:
        raise HTTPException(status_code=400, detail="Tipo de cocina no válido")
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
    if not body.delivery_enabled and not body.pickup_enabled:
        raise HTTPException(status_code=400, detail="El restaurante debe ofrecer domicilio, recogida en el local o ambos")
    return {**base, "cuisine": body.cuisine.strip().lower() if body.cuisine else None, "delivery_enabled": bool(body.delivery_enabled), "pickup_enabled": bool(body.pickup_enabled),
            "delivery_coverage": (body.delivery_coverage or "").strip() or None, "delivery_zones": zones}


async def _links(links: List[dict]) -> List[dict]:
    out = []
    partners = {p["id"]: p async for p in db.mall_delivery_partners.find({"active": True}, {"_id": 0})}
    for l in links or []:
        pid = (l or {}).get("partner_id")
        partner = partners.get(pid) if pid else None
        if pid and not partner:
            raise HTTPException(status_code=400, detail="Plataforma de domicilio no disponible")
        name, url = (partner["name"] if partner else str((l or {}).get("name") or "").strip()[:40]), str((l or {}).get("url") or "").strip()
        if not name or not URL_RX.match(url):
            raise HTTPException(status_code=400, detail=f"Enlace externo no válido: «{name or url}» (nombre + URL https)")
        out.append({"name": name, "url": url, "partner_id": pid or None, "logo_url": (partner or {}).get("logo_url"), "color": (partner or {}).get("color")})
    return out


async def _unique_handle(handle: str, exclude_id: Optional[str] = None) -> str:
    q = {"handle": handle, "status": {"$ne": "deleted"}}
    if exclude_id:
        q["id"] = {"$ne": exclude_id}
    if await db.mall_stores.find_one(q, {"_id": 0, "id": 1}):
        raise HTTPException(status_code=409, detail="Ese @ de tienda ya está en uso")
    return handle


async def _owned_store(store_id: str, user: User) -> dict:
    s = await db.mall_stores.find_one({"id": store_id, "status": {"$ne": "deleted"}}, {"_id": 0})
    if not s:
        raise HTTPException(status_code=404, detail="Tienda no encontrada")
    if s["owner_id"] != user.id and not is_admin(user):
        raise HTTPException(status_code=403, detail="Esta tienda no es tuya")
    return s


def _store_out(s: dict, viewer: Optional[User] = None, counts: Optional[dict] = None) -> dict:
    owner = bool(viewer and (viewer.id == s["owner_id"] or is_admin(viewer)))
    out = {k: v for k, v in s.items() if k not in ("owner_email", "confirmation")}
    out["kind_label"] = STORE_KIND_LABELS.get(s.get("kind"), "Tienda")
    out["handle"] = s.get("handle") or s.get("slug")
    out["design"] = M.public_design(s.get("design"))
    if owner and s.get("design"):
        out["design_raw"] = s["design"]  # el dueño ve su elección (p. ej. premium pendiente de pago)
    out["contact"] = s.get("contact") or {}
    out["payment_methods"] = s.get("payment_methods") or []
    out["payment_labels"] = [M.PAYMENT_LABELS.get(m, m) for m in out["payment_methods"]]
    out["is_confirmed"] = bool(s.get("is_confirmed"))
    out["confirmation_status"] = (s.get("confirmation") or {}).get("status", "none")
    if owner:
        out["confirmation"] = s.get("confirmation") or {"status": "none"}
    out["followers_count"] = int(s.get("followers_count") or 0)
    out["is_owner"] = bool(viewer and viewer.id == s["owner_id"])
    out["listings_count"] = (counts or {}).get(s["id"], s.get("listings_count", 0))
    out["is_open"] = M.is_open_now(s) if (s.get("hours") or s.get("special_hours")) else None
    out["special_today"] = M.special_today(s)
    out["special_hours"] = s.get("special_hours") or []
    out["rating_avg"], out["rating_count"] = s.get("rating_avg"), int(s.get("rating_count") or 0)
    out["pickup_enabled"] = bool(s.get("pickup_enabled", True))
    out["map_category"] = M.MAP_CATEGORY_BY_KIND.get(s.get("kind"), "commerce")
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


async def _following(viewer: Optional[User], store_id: str) -> bool:
    return bool(viewer and await db.mall_store_follows.find_one({"user_id": viewer.id, "store_id": store_id}, {"_id": 0, "store_id": 1}))


async def _follow_notify(viewer: Optional[User], store_id: str) -> Optional[bool]:
    f = viewer and await db.mall_store_follows.find_one({"user_id": viewer.id, "store_id": store_id}, {"_id": 0, "notify": 1})
    return None if not f else f.get("notify", True) is not False


def _frontend_url() -> str:
    return (os.environ.get("PUBLIC_BASE_URL") or os.environ.get("FRONTEND_URL") or "").rstrip("/")


# ───────────── catálogo ─────────────
@router.get("/catalog")
async def catalog():
    from routers.marketplace import CATEGORIES
    return {"types": MAIN_TYPES, "categories": CATEGORIES, "rental_periods": [{"id": "day", "name": "por día"}, {"id": "month", "name": "por mes"}],
            "conditions": [{"id": "new", "name": "Nuevo"}, {"id": "used", "name": "Usado"}, {"id": "refurbished", "name": "Reacondicionado"}],
            "store_kinds": [{"id": k, "name": v} for k, v in STORE_KIND_LABELS.items()], "cuisines": M.CUISINES, "extra_store_usd": M.EXTRA_STORE_USD_MINOR / 100, "max_stores": M.MAX_STORES_PER_USER,
            "presets": list(M.PRESET_IDS), "payment_methods": [{"id": k, "name": v} for k, v in M.PAYMENT_LABELS.items()]}


@router.get("/locations")
async def locations(q: str = Query("", max_length=60)):
    """Sugerencias de ciudades ya usadas en el B-MALL (tiendas y publicaciones)."""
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
    stores.sort(key=lambda s: (-int(bool(s.get("is_confirmed"))), -counts.get(s["id"], 0)))
    featured = await db.marketplace_products.find(M.public_filter(), {"_id": 0}).sort([("views", -1), ("created_at", -1)]).limit(8).to_list(8)
    smap = await M.stores_by_ids([p.get("store_id") for p in featured])
    for p in featured:
        M.attach_store(p, smap)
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
    stores = await db.mall_stores.find({"status": "active", "is_test": {"$ne": True}, "$or": [{"name": rx}, {"handle": rx}, {"description": rx}, {"location": rx}]}, {"_id": 0}).limit(limit).to_list(limit)
    smap = await M.stores_by_ids([p.get("store_id") for p in listings])
    for p in listings:
        M.attach_store(p, smap)
    counts = await _counts([s["id"] for s in stores])
    return {"listings": listings, "stores": [_store_out(s, None, counts) for s in stores]}


# ───────────── tiendas ─────────────
@router.get("/stores")
async def list_stores(q: Optional[str] = Query(None, max_length=80), kind: Optional[str] = None, category: Optional[str] = None, location: Optional[str] = Query(None, max_length=80),
                      cuisine: Optional[str] = Query(None, max_length=40), open_now: bool = False, delivery: bool = False, confirmed: bool = False,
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
    if confirmed:
        query["is_confirmed"] = True
    if location:
        lrx = {"$regex": re.escape(location), "$options": "i"}
        query["$and"] = [{"$or": [{"location": lrx}, {"address": lrx}, {"delivery_coverage": lrx}]}]
    if q:
        rx = {"$regex": re.escape(q.strip()), "$options": "i"}
        query["$or"] = [{"name": rx}, {"handle": rx}, {"description": rx}, {"cuisine": rx}]
    rows = await db.mall_stores.find(query, {"_id": 0}).sort([("is_confirmed", -1), ("created_at", -1)]).to_list(500)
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


@router.get("/users/{user_id}/stores")
async def stores_of_user(user_id: str):
    """Público: tiendas activas de un usuario (enlace desde su tarjeta de negocio hacia el B-MALL)."""
    rows = await db.mall_stores.find({"owner_id": user_id, "status": "active", "is_test": {"$ne": True}}, M.STORE_SUMMARY_PROJ).sort("created_at", 1).to_list(M.MAX_STORES_PER_USER)
    counts = await _counts([s["id"] for s in rows])
    return {"stores": [{**M.store_summary(s), "listings_count": counts.get(s["id"], 0)} for s in rows]}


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
    handle = await _unique_handle(M.validate_handle(body.handle, slug.replace("-", ".")))
    city, country = (body.location_city or "").strip() or None, (body.location_country or "").strip() or None
    doc = {"id": str(uuid.uuid4()), "owner_id": current_user.id, "owner_name": current_user.name, "name": body.name.strip(), "slug": slug, "handle": handle,
           "description": (body.description or "").strip() or None, "logo_url": _https(body.logo_url), "banner_url": _https(body.banner_url),
           "kind": body.kind, "category": body.category, "location_city": city, "location_country": country,
           "location": ", ".join(x for x in (city, country) if x) or None, **_geo(body), **(await _kind_fields(body)), "design": M.validate_design(body.design), "collections": [], "featured_ids": [],
           "is_confirmed": False, "confirmation": {"status": "none"}, "followers_count": 0,
           "status": "active" if first else "pending_payment", "free": first, "fee_paid": None if first else False, "fee_minor": 0 if first else M.EXTRA_STORE_USD_MINOR,
           "is_test": M.is_test_actor(udoc), "created_at": M.now_iso(), "updated_at": M.now_iso()}
    await db.mall_stores.insert_one(dict(doc))
    out = _store_out(doc, current_user)
    out["payment_required"] = not first
    return out


async def _is_qa(user: User) -> bool:
    """Las cuentas QA ven tiendas/publicaciones marcadas como prueba; los usuarios reales nunca."""
    return M.is_test_actor(await db.users.find_one({"id": user.id}, {"_id": 0, "email": 1, "is_test_account": 1}))


@router.get("/stores/{store_id}")
async def get_store(store_id: str, current_user: Optional[User] = Depends(get_current_user_optional)):
    s = await db.mall_stores.find_one({"$or": [{"id": store_id}, {"slug": store_id}, {"handle": store_id.lstrip("@").lower()}], "status": {"$ne": "deleted"}}, {"_id": 0})
    if not s:
        raise HTTPException(status_code=404, detail="Tienda no encontrada")
    owner = bool(current_user and (current_user.id == s["owner_id"] or is_admin(current_user)))
    qa_viewer = bool(s.get("is_test") and not owner and current_user and await _is_qa(current_user))
    if (s.get("status") != "active" and not owner) or (s.get("is_test") and not owner and not qa_viewer):
        raise HTTPException(status_code=404, detail="Tienda no disponible")
    lq = {"store_id": s["id"], "seller_id": s["owner_id"], **({"status": {"$in": ["active", "paused", "sold"]}} if owner else ({"status": "active"} if qa_viewer else M.public_filter()))}
    listings = await db.marketplace_products.find(lq, {"_id": 0}).sort("created_at", -1).to_list(500)
    groups, loose = [], []
    by_col = {}
    summary = M.store_summary(s)
    for p in listings:
        p["store"] = summary
        p.setdefault("listing_type", "product")
        (by_col.setdefault(p.get("collection_id"), []) if p.get("collection_id") else loose).append(p)
    for c in s.get("collections") or []:
        items = by_col.get(c["id"], [])
        subs = sorted({p.get("subcategory") for p in items if p.get("subcategory")})
        groups.append({**c, "items": items, "subcategories_used": subs})
    owner_doc = await db.users.find_one({"id": s["owner_id"]}, {"_id": 0, "id": 1, "name": 1, "username": 1, "avatar_url": 1})
    active = [p for p in listings if p.get("status") == "active"]
    fids = s.get("featured_ids") or []
    featured = [p for p in active if p["id"] in fids] or sorted(active, key=lambda p: -(p.get("views") or 0))[:6]
    out = _store_out(s, current_user, {s["id"]: len(active)})
    out.update({"groups": groups, "ungrouped": loose, "owner": owner_doc, "featured": featured[:8], "featured_ids": fids,
                "subcategories": sorted({p.get("subcategory") for p in listings if p.get("subcategory")}),
                "types": sorted({p.get("listing_type") or "product" for p in listings}), "is_following": await _following(current_user, s["id"]), "follow_notify": await _follow_notify(current_user, s["id"]),
                "share_url": f"{_frontend_url()}/api/share/s/{s['id']}", "card_url": f"{_frontend_url()}/mall/card/store/{s['id']}"})
    if s.get("kind") == "restaurant":
        prices = [p["price"] for p in active if p.get("price") is not None]
        out["price_range"] = {"min": min(prices), "max": max(prices)} if prices else None
        out["accepting_orders"] = bool(out.get("is_open"))
    return out


@router.get("/stores/{store_id}/card")
async def get_store_card(store_id: str, current_user: Optional[User] = Depends(get_current_user_optional)):
    """Tarjeta de tienda (ligera): identidad + diseño + datos de contacto públicos. Abre sin sesión."""
    s = await db.mall_stores.find_one({"$or": [{"id": store_id}, {"slug": store_id}, {"handle": store_id.lstrip("@").lower()}], "status": {"$ne": "deleted"}}, {"_id": 0})
    owner = bool(s and current_user and (current_user.id == s["owner_id"] or is_admin(current_user)))
    if not s or (s.get("status") != "active" and not owner) or (s.get("is_test") and not owner and not (current_user and await _is_qa(current_user))):
        raise HTTPException(status_code=404, detail="Tienda no disponible")
    counts = await _counts([s["id"]])
    out = _store_out(s, current_user, counts)
    out["is_following"] = await _following(current_user, s["id"])
    out["owner"] = await db.users.find_one({"id": s["owner_id"]}, {"_id": 0, "id": 1, "name": 1, "username": 1, "avatar_url": 1})
    out["share_url"] = f"{_frontend_url()}/api/share/s/{s['id']}"
    return out


@router.get("/stores/{store_id}/qr")
async def store_qr(store_id: str):
    s = await db.mall_stores.find_one({"id": store_id, "status": "active", "is_test": {"$ne": True}}, {"_id": 0, "id": 1, "design": 1})
    if not s:
        raise HTTPException(status_code=404, detail="Tienda no disponible")
    url = f"{_frontend_url()}/mall/card/store/{s['id']}"
    return {"qr_code": M.qr_data_url(url, (s.get("design") or {}).get("accent") or "#FF6A00"), "url": url}


@router.get("/listings/{listing_id}/qr")
async def listing_qr(listing_id: str):
    p = await db.marketplace_products.find_one({"id": listing_id, **M.public_filter()}, {"_id": 0, "id": 1})
    if not p:
        raise HTTPException(status_code=404, detail="Publicación no disponible")
    url = f"{_frontend_url()}/mall/card/{p['id']}"
    return {"qr_code": M.qr_data_url(url), "url": url}


@router.put("/stores/{store_id}")
async def update_store(store_id: str, body: StoreBody, current_user: User = Depends(get_current_user)):
    s = await _owned_store(store_id, current_user)
    if body.kind not in M.STORE_KINDS:
        raise HTTPException(status_code=400, detail="Tipo de tienda no válido")
    city, country = (body.location_city or "").strip() or None, (body.location_country or "").strip() or None
    handle = await _unique_handle(M.validate_handle(body.handle, s.get("handle") or s.get("slug", "tienda").replace("-", ".")), exclude_id=s["id"])
    upd = {"name": body.name.strip(), "handle": handle, "description": (body.description or "").strip() or None, "logo_url": _https(body.logo_url), "banner_url": _https(body.banner_url),
           "kind": body.kind, "category": body.category, "location_city": city, "location_country": country,
           "location": ", ".join(x for x in (city, country) if x) or None, **_geo(body), **(await _kind_fields(body)), "updated_at": M.now_iso()}
    if body.design is not None:
        upd["design"] = M.validate_design(body.design)
        if upd["design"]["preset"] in M._PREMIUM_IDS:
            from routers.premium_templates import has_license
            upd["design"]["licensed"] = await has_license(f"store:{s['id']}", upd["design"]["preset"])
    if s.get("kind") == "restaurant" and body.kind != "restaurant" and await db.marketplace_products.count_documents({"store_id": s["id"], "listing_type": "dish"}):
        raise HTTPException(status_code=400, detail="Este restaurante tiene platos publicados: no puede cambiar de tipo")
    await db.mall_stores.update_one({"id": s["id"]}, {"$set": upd})
    return _store_out({**s, **upd}, current_user)


@router.put("/stores/{store_id}/design")
async def update_design(store_id: str, body: DesignBody, current_user: User = Depends(get_current_user)):
    """Plantilla + acento: se aplica al instante al encabezado del perfil y a la tarjeta de tienda (no toca productos ni precios)."""
    s = await _owned_store(store_id, current_user)
    design = M.validate_design(body.model_dump())
    if design["preset"] in M._PREMIUM_IDS:
        from routers.premium_templates import has_license
        design["licensed"] = await has_license(f"store:{s['id']}", design["preset"])
    await db.mall_stores.update_one({"id": s["id"]}, {"$set": {"design": design, "updated_at": M.now_iso()}})
    return {"ok": True, "design": design, "premium_locked": None if design.get("licensed", True) else design["preset"]}


@router.patch("/stores/{store_id}/featured")
async def toggle_featured(store_id: str, body: FeaturedBody, current_user: User = Depends(get_current_user)):
    s = await _owned_store(store_id, current_user)
    p = await db.marketplace_products.find_one({"id": body.listing_id, "store_id": s["id"], "seller_id": s["owner_id"]}, {"_id": 0, "id": 1})
    if not p:
        raise HTTPException(status_code=404, detail="Esa publicación no pertenece a esta tienda")
    op = {"$addToSet": {"featured_ids": p["id"]}} if body.featured else {"$pull": {"featured_ids": p["id"]}}
    await db.mall_stores.update_one({"id": s["id"]}, {**op, "$set": {"updated_at": M.now_iso()}})
    fresh = await db.mall_stores.find_one({"id": s["id"]}, {"_id": 0, "featured_ids": 1})
    return {"ok": True, "featured_ids": (fresh or {}).get("featured_ids") or []}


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


# ───────────── seguir tienda ─────────────
@router.post("/stores/{store_id}/follow")
async def follow_store(store_id: str, current_user: User = Depends(get_current_user)):
    s = await db.mall_stores.find_one({"id": store_id, "status": "active"}, {"_id": 0, "id": 1, "owner_id": 1, "name": 1})
    if not s:
        raise HTTPException(status_code=404, detail="Tienda no disponible")
    M.rate_limit(f"store_follow:{current_user.id}", 120)
    key = {"user_id": current_user.id, "store_id": s["id"]}
    if await db.mall_store_follows.find_one(key, {"_id": 1}):
        await db.mall_store_follows.delete_one(key)
        await db.mall_stores.update_one({"id": s["id"], "followers_count": {"$gt": 0}}, {"$inc": {"followers_count": -1}})
        following = False
    else:
        await db.mall_store_follows.insert_one({**key, "notify": True, "created_at": M.now_iso()})
        await db.mall_stores.update_one({"id": s["id"]}, {"$inc": {"followers_count": 1}})
        following = True
    fresh = await db.mall_stores.find_one({"id": s["id"]}, {"_id": 0, "followers_count": 1})
    return {"following": following, "notify": following, "followers_count": int((fresh or {}).get("followers_count") or 0)}


@router.delete("/stores/{store_id}/follow")
async def unfollow_store(store_id: str, current_user: User = Depends(get_current_user)):
    """Dejar de seguir (idempotente): el POST alterna; este DELETE siempre deja la tienda sin seguir."""
    key = {"user_id": current_user.id, "store_id": store_id}
    r = await db.mall_store_follows.delete_one(key)
    if r.deleted_count:
        await db.mall_stores.update_one({"id": store_id, "followers_count": {"$gt": 0}}, {"$inc": {"followers_count": -1}})
    fresh = await db.mall_stores.find_one({"id": store_id}, {"_id": 0, "followers_count": 1})
    return {"following": False, "followers_count": int((fresh or {}).get("followers_count") or 0)}


class NotifyBody(BaseModel):
    notify: bool


@router.patch("/stores/{store_id}/follow/notify")
async def follow_notify(store_id: str, body: NotifyBody, current_user: User = Depends(get_current_user)):
    """El seguidor elige si quiere avisos (campana + push) cuando esta tienda publique algo nuevo."""
    r = await db.mall_store_follows.update_one({"user_id": current_user.id, "store_id": store_id}, {"$set": {"notify": bool(body.notify), "updated_at": M.now_iso()}})
    if not r.matched_count:
        raise HTTPException(status_code=404, detail="No sigues esta tienda")
    return {"following": True, "notify": bool(body.notify)}


@router.get("/following")
async def following_stores(current_user: User = Depends(get_current_user)):
    ids = [f["store_id"] async for f in db.mall_store_follows.find({"user_id": current_user.id}, {"_id": 0, "store_id": 1})]
    rows = await db.mall_stores.find({"id": {"$in": ids}, "status": "active"}, {"_id": 0}).to_list(200) if ids else []
    counts = await _counts([s["id"] for s in rows])
    return {"stores": [_store_out(s, current_user, counts) for s in rows]}


# ───────────── tienda confirmada ─────────────
@router.post("/stores/{store_id}/confirmation")
async def request_confirmation(store_id: str, body: ConfirmationBody, current_user: User = Depends(get_current_user)):
    """El dueño solicita la insignia: datos del negocio completos + contacto verificado (correo o teléfono de la cuenta)."""
    s = await _owned_store(store_id, current_user)
    if s.get("status") != "active":
        raise HTTPException(status_code=400, detail="Activa la tienda antes de solicitar la confirmación")
    if (s.get("confirmation") or {}).get("status") == "pending":
        raise HTTPException(status_code=409, detail="Ya hay una solicitud en revisión")
    if s.get("is_confirmed"):
        raise HTTPException(status_code=409, detail="Esta tienda ya está confirmada")
    M.rate_limit(f"store_confirm:{current_user.id}", 6)
    legal = (body.legal_name or "").strip()
    resp = (body.responsible or "").strip()
    if not legal and not resp:
        raise HTTPException(status_code=400, detail="Indica el nombre legal del negocio o la persona responsable")
    udoc = await db.users.find_one({"id": current_user.id}, {"_id": 0, "email": 1, "email_verified": 1, "phone": 1, "phone_verified": 1})
    verified = bool(udoc and (udoc.get("email_verified") or udoc.get("phone_verified")))
    if not verified:
        raise HTTPException(status_code=400, detail={"code": "contact_unverified", "message": "Verifica tu correo o tu teléfono en Ajustes antes de solicitar la confirmación"})
    contact = M.validate_contact({"phone": body.contact_phone, "email": body.contact_email})
    conf = {"status": "pending", "legal_name": legal or None, "responsible": resp or None, "tax_id": (body.tax_id or "").strip() or None, "address": body.address.strip(),
            "contact_phone": contact["phone"], "contact_email": contact["email"], "verified_contact": {"email": bool(udoc.get("email_verified")), "phone": bool(udoc.get("phone_verified"))},
            "notes": (body.notes or "").strip() or None, "requested_at": M.now_iso(), "requested_by": current_user.id, "reviewed_at": None, "reviewed_by": None, "review_note": None}
    await db.mall_stores.update_one({"id": s["id"]}, {"$set": {"confirmation": conf, "updated_at": M.now_iso()}})
    return {"ok": True, "confirmation": conf}


@router.get("/admin/confirmations")
async def admin_confirmations(status: str = Query("pending", pattern="^(pending|approved|rejected|all)$"), current_user: User = Depends(get_current_user)):
    if not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Solo administración")
    q = {"status": {"$ne": "deleted"}, "confirmation.status": {"$in": ["pending", "approved", "rejected"]} if status == "all" else status}
    rows = await db.mall_stores.find(q, {"_id": 0}).sort("confirmation.requested_at", -1).limit(200).to_list(200)
    owners = {u["id"]: u async for u in db.users.find({"id": {"$in": [r["owner_id"] for r in rows]}}, {"_id": 0, "id": 1, "name": 1, "username": 1, "email": 1, "email_verified": 1, "phone_verified": 1, "avatar_url": 1})}
    out = []
    for r in rows:
        o = _store_out(r, current_user)
        o["owner"] = owners.get(r["owner_id"])
        out.append(o)
    return {"stores": out, "pending_total": await db.mall_stores.count_documents({"status": {"$ne": "deleted"}, "confirmation.status": "pending"})}


@router.post("/admin/confirmations/{store_id}")
async def admin_review(store_id: str, body: ReviewBody, current_user: User = Depends(get_current_user)):
    """Aprueba o rechaza. La insignia es informativa: no cambia comisiones ni el flujo de dinero."""
    if not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Solo administración")
    s = await db.mall_stores.find_one({"id": store_id, "status": {"$ne": "deleted"}}, {"_id": 0})
    if not s:
        raise HTTPException(status_code=404, detail="Tienda no encontrada")
    conf = s.get("confirmation") or {}
    if conf.get("status") not in ("pending", "approved", "rejected"):
        raise HTTPException(status_code=400, detail="Esta tienda no ha solicitado confirmación")
    approved = body.action == "approve"
    conf.update({"status": "approved" if approved else "rejected", "reviewed_at": M.now_iso(), "reviewed_by": current_user.id, "review_note": (body.note or "").strip() or None})
    await db.mall_stores.update_one({"id": s["id"]}, {"$set": {"is_confirmed": approved, "confirmation": conf, "updated_at": M.now_iso()}})
    msg = f"«{s['name']}» ya luce la insignia Tienda confirmada en el B-MALL." if approved else f"La solicitud de «{s['name']}» fue rechazada{(': ' + conf['review_note']) if conf.get('review_note') else ''}."
    await db.notifications.insert_one({"id": str(uuid.uuid4()), "user_id": s["owner_id"], "actor_id": current_user.id, "type": "mall_store_confirmation", "message": msg,
                                       "target_id": s["id"], "target_type": "mall_store", "url": f"/mall/store/{s['id']}", "is_read": False, "created_at": M.now_iso()})
    try:
        from routers.notifications import notify_user
        await notify_user(user_id=s["owner_id"], notification_type="mall_store_confirmation",
                          title="Tienda confirmada" if approved else "Confirmación no aprobada",
                          body=msg, data={"store_id": s["id"]}, url=f"/mall/store/{s['id']}")
    except Exception:  # noqa: BLE001
        pass
    return {"ok": True, "is_confirmed": approved, "confirmation": conf}


@router.get("/admin/integrity")
async def admin_integrity(current_user: User = Depends(get_current_user)):
    """Comprobación: ninguna publicación apunta a una tienda de otro dueño."""
    if not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Solo administración")
    owners = {s["id"]: s["owner_id"] async for s in db.mall_stores.find({"status": {"$ne": "deleted"}}, {"_id": 0, "id": 1, "owner_id": 1})}
    bad = []
    async for p in db.marketplace_products.find({"store_id": {"$nin": [None, ""]}}, {"_id": 0, "id": 1, "store_id": 1, "seller_id": 1}):
        if p["store_id"] in owners and owners[p["store_id"]] != p["seller_id"]:
            bad.append({"listing_id": p["id"], "store_id": p["store_id"], "seller_id": p["seller_id"], "store_owner_id": owners[p["store_id"]]})
    return {"ok": not bad, "mismatches": bad, "checked_stores": len(owners)}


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
