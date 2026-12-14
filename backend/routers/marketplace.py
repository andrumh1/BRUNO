"""Marketplace routes for product/service cards."""
from fastapi import APIRouter, HTTPException, Depends, Query
from pydantic import BaseModel, Field
from datetime import datetime, timezone
from typing import Optional, List
import uuid

import sys
sys.path.insert(0, '/app/backend')

import re

from utils.database import db
from utils.security import get_current_user, get_current_user_optional
from utils import search_sync
from models.user import User
from services import mall as M
from services.financial import is_admin

from routers import bmall_shop as BS

router = APIRouter(prefix="/marketplace", tags=["marketplace"])


class Variant(BaseModel):
    """Una combinación concreta (color × talla u opción libre) con su propia disponibilidad y, opcionalmente, su precio."""
    id: Optional[str] = None
    color: Optional[str] = None
    size: Optional[str] = None
    name: Optional[str] = None
    stock: Optional[int] = Field(None, ge=0)  # None = ilimitado / hereda el stock general
    price: Optional[float] = Field(None, ge=0)  # None = precio base del producto
    active: bool = True


DELIVERY_MODES = ("immediate", "prepared")  # entrega inmediata | con anticipación (días de preparación)
SALE_TYPES = ("one_time", "subscription")
SUB_INTERVALS = ("week", "month", "year")


class ProductCreate(BaseModel):
    title: str = Field(max_length=120)
    description: str = Field(max_length=2000)
    price: float = Field(ge=0, le=10_000_000)
    currency: str = "USD"
    category: str = Field(max_length=40)
    subcategory: Optional[str] = Field(None, max_length=60)
    stock: Optional[int] = Field(None, ge=0, le=1_000_000)
    images: List[str] = Field(default_factory=list, max_length=10)
    location: Optional[str] = Field(None, max_length=120)
    # MALL · tipo de publicación y campos propios (ver services/mall.validate_listing)
    listing_type: str = "product"  # product | service | rental
    store_id: Optional[str] = None
    collection_id: Optional[str] = None
    price_from: bool = False  # servicios: precio «desde»
    coverage_zone: Optional[str] = Field(None, max_length=160)
    eta: Optional[str] = Field(None, max_length=80)
    rental_period: Optional[str] = None  # day | month
    deposit: Optional[float] = Field(None, ge=0)
    availability: Optional[str] = Field(None, max_length=160)
    location_city: Optional[str] = Field(None, max_length=80)
    location_country: Optional[str] = Field(None, max_length=80)
    show_on_map: bool = False
    geo: Optional[dict] = None
    # platos de restaurante
    ingredients: Optional[str] = Field(None, max_length=600)
    prep_minutes: Optional[int] = Field(None, ge=1, le=600)
    available_today: Optional[bool] = None
    shipping_available: bool = False
    shipping_cost: Optional[float] = None
    condition: str = "new"  # new, used, refurbished
    chat_delivery: bool = True  # entrega coordinada por chat (sin envío)
    tags: List[str] = []
    deal_enabled: bool = False  # Enable purchase via DEAL
    deal_partner_id: Optional[str] = None
    deal_referral_code: Optional[str] = None
    # Opciones del producto
    colors: List[str] = []
    sizes: List[str] = []
    variants: List[Variant] = []
    delivery_mode: str = "immediate"
    preparation_days: Optional[int] = Field(None, ge=1, le=365)
    sale_type: str = "one_time"
    subscription_interval: str = "month"
    # B-Mall · físico o digital (ver routers/bmall_shop.py)
    product_kind: str = "physical"
    digital_format: Optional[str] = Field(None, max_length=80)   # p. ej. «PDF · SVG · ZIP»
    digital_access: Optional[str] = None                          # download | link | license | code
    digital_includes: Optional[str] = Field(None, max_length=400) # qué recibe el cliente


class ProductUpdate(BaseModel):
    title: Optional[str] = Field(None, max_length=120)
    description: Optional[str] = Field(None, max_length=2000)
    price: Optional[float] = Field(None, ge=0, le=10_000_000)
    currency: Optional[str] = None
    category: Optional[str] = Field(None, max_length=40)
    subcategory: Optional[str] = Field(None, max_length=60)
    stock: Optional[int] = Field(None, ge=0, le=1_000_000)
    images: Optional[List[str]] = Field(None, max_length=10)
    location: Optional[str] = Field(None, max_length=120)
    listing_type: Optional[str] = None
    store_id: Optional[str] = None
    collection_id: Optional[str] = None
    price_from: Optional[bool] = None
    coverage_zone: Optional[str] = Field(None, max_length=160)
    eta: Optional[str] = Field(None, max_length=80)
    rental_period: Optional[str] = None
    deposit: Optional[float] = Field(None, ge=0)
    availability: Optional[str] = Field(None, max_length=160)
    location_city: Optional[str] = Field(None, max_length=80)
    location_country: Optional[str] = Field(None, max_length=80)
    show_on_map: Optional[bool] = None
    geo: Optional[dict] = None
    ingredients: Optional[str] = Field(None, max_length=600)
    prep_minutes: Optional[int] = Field(None, ge=1, le=600)
    available_today: Optional[bool] = None
    shipping_available: Optional[bool] = None
    shipping_cost: Optional[float] = None
    condition: Optional[str] = None
    chat_delivery: Optional[bool] = None
    status: Optional[str] = None  # active, sold, paused
    tags: Optional[List[str]] = None
    deal_enabled: Optional[bool] = None
    deal_partner_id: Optional[str] = None
    deal_referral_code: Optional[str] = None
    colors: Optional[List[str]] = None
    sizes: Optional[List[str]] = None
    variants: Optional[List[Variant]] = None
    delivery_mode: Optional[str] = None
    preparation_days: Optional[int] = Field(None, ge=1, le=365)
    sale_type: Optional[str] = None
    subscription_interval: Optional[str] = None
    product_kind: Optional[str] = None
    digital_format: Optional[str] = Field(None, max_length=80)
    digital_access: Optional[str] = None
    digital_includes: Optional[str] = Field(None, max_length=400)


class CartItem(BaseModel):
    product_id: str
    quantity: int = 1
    variant_id: Optional[str] = None


def _slug(v: str) -> str:
    """Mismo slug que el frontend: sin acentos, minúsculas, [a-z0-9] y guiones (Única → unica)."""
    import re
    import unicodedata
    base = unicodedata.normalize("NFKD", (v or "")).encode("ascii", "ignore").decode().strip().lower()
    return re.sub(r"[^a-z0-9]+", "-", base).strip("-") or "x"


def normalize_options(data: dict) -> dict:
    """Variantes coherentes con colores × tallas: id estable, etiqueta legible, stock por variante. Valida entrega y tipo de venta."""
    colors = [c.strip() for c in (data.get("colors") or []) if c and c.strip()][:20]
    sizes = [z.strip() for z in (data.get("sizes") or []) if z and z.strip()][:20]
    given = {}
    for v in data.get("variants") or []:
        v = v if isinstance(v, dict) else v.model_dump()
        if v.get("color") or v.get("size"):
            key = "|".join(x for x in (_slug(v.get("color") or ""), _slug(v.get("size") or "")) if x and x != "x")
        else:
            key = v.get("id") or _slug(v.get("name") or "")
        given[key] = v
    variants = []
    if colors or sizes:
        for c in (colors or [None]):
            for z in (sizes or [None]):
                key = "|".join(x for x in (_slug(c or ""), _slug(z or "")) if x and x != "x")
                g = given.get(key, {})
                variants.append({"id": key, "color": c, "size": z, "name": " / ".join(x for x in (c, z) if x), "stock": g.get("stock"), "price": g.get("price"), "active": g.get("active", True)})
    else:  # opciones libres (p. ej. "Edición limitada")
        for key, g in given.items():
            if g.get("name") or g.get("color") or g.get("size"):
                variants.append({"id": key, "color": g.get("color"), "size": g.get("size"), "name": g.get("name") or " / ".join(x for x in (g.get("color"), g.get("size")) if x), "stock": g.get("stock"), "price": g.get("price"), "active": g.get("active", True)})
    out = {"colors": colors, "sizes": sizes, "variants": variants}
    if "delivery_mode" in data and data["delivery_mode"] is not None:
        if data["delivery_mode"] not in DELIVERY_MODES:
            raise HTTPException(status_code=400, detail="Modo de entrega no válido")
        out["delivery_mode"] = data["delivery_mode"]
        if data["delivery_mode"] == "prepared" and not data.get("preparation_days"):
            raise HTTPException(status_code=400, detail="Indica los días de preparación")
        out["preparation_days"] = data.get("preparation_days") if data["delivery_mode"] == "prepared" else None
    if "sale_type" in data and data["sale_type"] is not None:
        if data["sale_type"] not in SALE_TYPES:
            raise HTTPException(status_code=400, detail="Tipo de venta no válido")
        if data["sale_type"] == "subscription" and data.get("subscription_interval") not in SUB_INTERVALS:
            raise HTTPException(status_code=400, detail="Periodo de suscripción no válido")
        out["sale_type"] = data["sale_type"]
        out["subscription_interval"] = data.get("subscription_interval") or "month"
    return out


def resolve_variant(product: dict, variant_id: Optional[str]) -> Optional[dict]:
    """Variante elegida por el comprador (obligatoria si el producto tiene variantes activas). Lanza 400 si no existe o está agotada."""
    variants = [v for v in (product.get("variants") or []) if v.get("active", True)]
    if not variants:
        return None
    if not variant_id:
        raise HTTPException(status_code=400, detail={"code": "variant_required", "message": "Elige una opción (color/talla) antes de comprar"})
    v = next((v for v in variants if v["id"] == variant_id), None)
    if not v:
        raise HTTPException(status_code=400, detail="Esa opción ya no está disponible")
    if v.get("stock") is not None and v["stock"] <= 0:
        raise HTTPException(status_code=400, detail=f"La opción {v.get('name')} está agotada")
    return v


def available_stock(product: dict, variant: Optional[dict]) -> Optional[int]:
    if variant and variant.get("stock") is not None:
        return int(variant["stock"])
    return product.get("stock")


# Product Categories
# ÚNICA fuente de categorías del B-MALL (filtros, formulario de publicación, tiendas y pasillos del edificio la leen de aquí).
# «Servicios» y «Arriendos» NO son categorías: son tipos de publicación / de tienda (MAIN_TYPES), por eso no se repiten aquí.
CATEGORIES = [
    {"id": "electronics", "name": "Electrónica", "icon": "💻"},
    {"id": "clothing", "name": "Ropa y Accesorios", "icon": "👕"},
    {"id": "home", "name": "Hogar y Jardín", "icon": "🏠"},
    {"id": "vehicles", "name": "Vehículos", "icon": "🚗"},
    {"id": "sports", "name": "Deportes", "icon": "⚽"},
    {"id": "beauty", "name": "Belleza y Salud", "icon": "💄"},
    {"id": "pets", "name": "Mascotas", "icon": "🐾"},
    {"id": "food", "name": "Alimentos", "icon": "🍔"},
    {"id": "art", "name": "Arte y Colecciones", "icon": "🎨"},
    {"id": "other", "name": "Otros", "icon": "📦"}
]
LEGACY_CATEGORY_IDS = {"services"}  # publicaciones/tiendas antiguas con categoría «services» siguen siendo válidas (se muestran como Servicios)
CATEGORY_IDS = {c["id"] for c in CATEGORIES} | LEGACY_CATEGORY_IDS


@router.get("/categories")
async def get_categories():
    """Categorías del MALL en el idioma de la interfaz del cliente (X-Lang)."""
    from utils.locale import current_lang, tr
    lang = current_lang()
    return [{**c, "name": tr(c["name"], lang)} for c in CATEGORIES]


@router.post("/products")
async def create_product(
    product: ProductCreate,
    current_user: User = Depends(get_current_user)
):
    """Create a new product listing"""
    M.rate_limit(f"listing_create:{current_user.id}", 40)
    data = product.model_dump()
    data.update(BS.clean_product_extras(data))
    data.update(normalize_options(data))
    data.update(M.validate_listing(data))
    data.update(await M.check_store_access(data.get("store_id"), data.get("collection_id"), current_user.id, data["listing_type"]))
    if data.get("store_id"):
        await BS.check_catalog_capacity(current_user.id)  # capacidad del plan: físicos + digitales juntos
    for u in data.get("images") or []:
        if not str(u).startswith("https://"):
            raise HTTPException(status_code=400, detail="Las fotos deben ser archivos subidos a BRUNO")
    udoc = await db.users.find_one({"id": current_user.id}, {"_id": 0, "email": 1, "is_test_account": 1})
    product_doc = {
        "id": str(uuid.uuid4()),
        "seller_id": current_user.id,
        "seller_name": current_user.name,
        **data,
        "is_test": M.is_test_listing(udoc, data),
        "status": "active",
        "views": 0,
        "favorites": 0,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.marketplace_products.insert_one(product_doc)
    if not product_doc["is_test"]:
        try:
            await search_sync.index_product(product_doc, "marketplace"); await search_sync.index_user(product_doc.get("seller_id"))
        except Exception:
            pass
        if product_doc.get("store_id"):  # avisa a los seguidores de la tienda (campana + push), en segundo plano
            import asyncio as _asyncio
            _asyncio.create_task(M.notify_followers_new_listing({k: v for k, v in product_doc.items() if k != "_id"}))
    
    # Return without _id
    product_doc.pop("_id", None)
    return product_doc


@router.get("/products")
async def list_products(
    category: Optional[str] = None,
    min_price: Optional[float] = None,
    max_price: Optional[float] = None,
    condition: Optional[str] = None,
    location: Optional[str] = None,
    search: Optional[str] = None,
    sort: str = "newest",  # newest, price_asc, price_desc, popular
    skip: int = 0,
    limit: int = 20,
    listing_type: Optional[str] = None,  # product | service | rental
    store_id: Optional[str] = None,
    subcategory: Optional[str] = None,
    period: Optional[str] = None,  # arriendos: day | month
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    """List marketplace products with filters"""
    limit = max(1, min(limit, 60))
    query = M.public_filter()
    if current_user and M.is_test_actor(await db.users.find_one({"id": current_user.id}, {"_id": 0, "email": 1, "is_test_account": 1})):
        query.pop("is_test", None)  # las cuentas QA sí ven lo marcado como prueba
    if listing_type in M.LISTING_TYPES:
        query["$or"] = [{"listing_type": listing_type}] + ([{"listing_type": {"$exists": False}}] if listing_type == "product" else [])
    if store_id:
        query["store_id"] = store_id
    if subcategory:
        query["subcategory"] = {"$regex": f"^{re.escape(subcategory)}$", "$options": "i"}
    if period in M.RENTAL_PERIODS:
        query["rental_period"] = period
    
    if category:
        query["category"] = category
    if condition:
        query["condition"] = condition
    if location:
        lrx = {"$regex": re.escape(location), "$options": "i"}
        query["$and"] = query.get("$and", []) + [{"$or": [{"location": lrx}, {"location_city": lrx}, {"location_country": lrx}, {"coverage_zone": lrx}]}]
    if min_price is not None:
        query["price"] = {"$gte": min_price}
    if max_price is not None:
        query.setdefault("price", {})["$lte"] = max_price
    if search:
        srx = {"$regex": re.escape(search), "$options": "i"}
        query["$and"] = query.get("$and", []) + [{"$or": [{"title": srx}, {"description": srx}, {"tags": {"$in": [search.lower()]}}, {"subcategory": srx}]}]
    
    # Sort options
    sort_options = {
        "newest": [("created_at", -1)],
        "price_asc": [("price", 1)],
        "price_desc": [("price", -1)],
        "popular": [("views", -1)]
    }
    sort_by = sort_options.get(sort, [("created_at", -1)])
    
    products = await db.marketplace_products.find(
        query, {"_id": 0}
    ).sort(sort_by).skip(skip).limit(limit).to_list(limit)
    
    sellers = {u["id"]: u async for u in db.users.find({"id": {"$in": list({p["seller_id"] for p in products})}}, {"_id": 0, "id": 1, "name": 1, "avatar_url": 1, "username": 1})}
    smap = await M.stores_by_ids([p.get("store_id") for p in products])
    favs = {f["product_id"] async for f in db.product_favorites.find({"user_id": current_user.id, "product_id": {"$in": [p["id"] for p in products]}}, {"_id": 0, "product_id": 1})} if current_user and products else set()
    for product in products:
        seller = sellers.get(product["seller_id"])
        if seller:
            product["seller"] = {"id": seller["id"], "name": seller.get("name", ""), "avatar_url": seller.get("avatar_url"), "username": seller.get("username")}
        M.attach_store(product, smap)
        product.setdefault("listing_type", "product")
        product["is_favorited"] = product["id"] in favs
    
    total = await db.marketplace_products.count_documents(query)
    matched_stores = []
    if search and skip == 0:
        srx = {"$regex": re.escape(search), "$options": "i"}
        matched_stores = [M.store_summary(st) for st in await db.mall_stores.find({"status": "active", "is_test": {"$ne": True}, "$or": [{"name": srx}, {"description": srx}]}, {"_id": 0}).limit(6).to_list(6)]

    # Productos oficiales PIUP (OVC): se muestran marcados como oficiales y enlazan a su sección, nunca se mezclan como ítems de usuarios.
    piup_official = []
    if skip == 0 and not category and not condition and min_price is None and max_price is None:
        try:
            from routers.piup_admin import db_catalog
            needle = (search or "").strip().lower()
            for p in await db_catalog():
                hay = f"{p.get('name','')} {p.get('description','')} {p.get('category','')} piup ovc nfc".lower()
                if not needle or needle in hay:
                    piup_official.append({"id": p["id"], "title": p["name"], "price": p["base_price"], "currency": "USD", "category": p["category"], "images": p.get("images") or [], "stock": p.get("stock"),
                                          "is_official_piup": True, "brand": "PIUP · OVC", "url": f"/marketplace/piup?product={p['id']}"})
        except Exception:
            piup_official = []

    return {
        "products": products,
        "stores": matched_stores,
        "piup_official": piup_official[:8],
        "total": total,
        "skip": skip,
        "limit": limit
    }


@router.get("/products/{product_id}")
async def get_product(
    product_id: str,
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    """Get a single product by ID"""
    product = await db.marketplace_products.find_one(
        {"id": product_id}, {"_id": 0}
    )
    
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    owner_or_admin = bool(current_user and (product["seller_id"] == current_user.id or is_admin(current_user)))
    if product.get("is_test") and not owner_or_admin:
        vdoc = await db.users.find_one({"id": current_user.id}, {"_id": 0, "email": 1, "is_test_account": 1}) if current_user else None
        if not M.is_test_actor(vdoc):
            raise HTTPException(status_code=404, detail="Product not found")
    product.setdefault("listing_type", "product")
    M.attach_store(product, await M.stores_by_ids([product.get("store_id")]))

    # Vistas públicas: las visitas del propio vendedor (o de un admin) no cuentan
    if not owner_or_admin:
        await db.marketplace_products.update_one({"id": product_id}, {"$inc": {"views": 1}})
    
    # Get seller info
    seller = await db.users.find_one(
        {"id": product["seller_id"]},
        {"_id": 0, "hashed_password": 0}
    )
    if seller:
        product["seller"] = {
            "id": seller["id"],
            "name": seller.get("name", ""),
            "username": seller.get("username"),
            "avatar_url": seller.get("avatar_url")
        }
    product["is_owner"] = bool(current_user and product["seller_id"] == current_user.id)
    product["sold_count"] = int(product.get("sold_count") or 0)
    
    # Check if user has favorited
    if current_user:
        favorite = await db.product_favorites.find_one({
            "user_id": current_user.id,
            "product_id": product_id
        })
        product["is_favorited"] = favorite is not None
    
    return product


@router.put("/products/{product_id}")
async def update_product(
    product_id: str,
    updates: ProductUpdate,
    current_user: User = Depends(get_current_user)
):
    """Update a product listing"""
    product = await db.marketplace_products.find_one({"id": product_id})
    
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    
    if product["seller_id"] != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    raw = updates.model_dump(exclude_unset=True)
    update_data = {k: v for k, v in raw.items() if v is not None or k in ("store_id", "collection_id", "geo", "subcategory")}
    if any(k in update_data for k in ("product_kind", "digital_format", "digital_access", "digital_includes")):
        update_data.update(BS.clean_product_extras(update_data, product))
    if update_data.get("store_id") and not product.get("store_id"):
        await BS.check_catalog_capacity(current_user.id)
    if any(k in update_data for k in ("colors", "sizes", "variants", "delivery_mode", "preparation_days", "sale_type", "subscription_interval")):
        merged = {**product, **update_data}
        update_data.update(normalize_options(merged))
    if any(k in update_data for k in M.LISTING_FIELDS["product"] + M.LISTING_FIELDS["service"] + M.LISTING_FIELDS["rental"] + M.LISTING_FIELDS["dish"] + ["listing_type", "price_from", "deposit", "location_city", "location_country", "show_on_map", "geo", "subcategory", "ingredients", "available_today"]):
        merged = {**product, **update_data}
        merged.setdefault("listing_type", "product")
        update_data.update(M.validate_listing(merged))
    if "store_id" in update_data or "collection_id" in update_data:
        update_data.update(await M.check_store_access(update_data.get("store_id", product.get("store_id")), update_data.get("collection_id", product.get("collection_id")), current_user.id, update_data.get("listing_type") or product.get("listing_type") or "product"))
    for u in update_data.get("images") or []:
        if not str(u).startswith("https://"):
            raise HTTPException(status_code=400, detail="Las fotos deben ser archivos subidos a BRUNO")
    if update_data.get("status") and update_data["status"] not in ("active", "paused", "sold"):
        raise HTTPException(status_code=400, detail="Estado no válido")
    update_data["updated_at"] = datetime.now(timezone.utc).isoformat()
    
    await db.marketplace_products.update_one(
        {"id": product_id},
        {"$set": update_data}
    )
    
    updated = await db.marketplace_products.find_one({"id": product_id}, {"_id": 0})
    if not updated.get("is_test"):
        try:
            await search_sync.index_product(updated, "marketplace")
        except Exception:
            pass
    return updated


@router.delete("/products/{product_id}")
async def delete_product(
    product_id: str,
    current_user: User = Depends(get_current_user)
):
    """Delete a product listing"""
    product = await db.marketplace_products.find_one({"id": product_id})
    
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    
    if product["seller_id"] != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    await db.marketplace_products.delete_one({"id": product_id})
    try:
        await search_sync.remove_product(product_id)
    except Exception:
        pass
    return {"status": "deleted"}


@router.post("/products/{product_id}/favorite")
async def toggle_favorite(
    product_id: str,
    current_user: User = Depends(get_current_user)
):
    """Toggle favorite status for a product"""
    existing = await db.product_favorites.find_one({
        "user_id": current_user.id,
        "product_id": product_id
    })
    
    if existing:
        await db.product_favorites.delete_one({"_id": existing["_id"]})
        await db.marketplace_products.update_one(
            {"id": product_id},
            {"$inc": {"favorites": -1}}
        )
        return {"favorited": False}
    else:
        await db.product_favorites.insert_one({
            "user_id": current_user.id,
            "product_id": product_id,
            "created_at": datetime.now(timezone.utc).isoformat()
        })
        await db.marketplace_products.update_one(
            {"id": product_id},
            {"$inc": {"favorites": 1}}
        )
        return {"favorited": True}


@router.patch("/products/{product_id}/availability")
async def toggle_availability(product_id: str, available: bool = Query(...), current_user: User = Depends(get_current_user)):
    """Plato disponible / agotado hoy: un toque del restaurante (solo el dueño)."""
    product = await db.marketplace_products.find_one({"id": product_id}, {"_id": 0, "seller_id": 1, "listing_type": 1})
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    if product["seller_id"] != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")
    await db.marketplace_products.update_one({"id": product_id}, {"$set": {"available_today": available, "updated_at": datetime.now(timezone.utc).isoformat()}})
    return {"id": product_id, "available_today": available}


@router.get("/my-products")
async def get_my_products(
    status: Optional[str] = None,
    current_user: User = Depends(get_current_user)
):
    """Get current user's products"""
    query = {"seller_id": current_user.id}
    if status:
        query["status"] = status
    
    products = await db.marketplace_products.find(
        query, {"_id": 0}
    ).sort("created_at", -1).to_list(100)
    smap = await M.stores_by_ids([p.get("store_id") for p in products])
    for p in products:
        p["store"] = smap.get(p.get("store_id"))
        p.setdefault("listing_type", "product")
    return products


@router.post("/products/{product_id}/contact")
async def contact_seller(product_id: str, current_user: User = Depends(get_current_user)):
    """Abre (o crea) la conversación directa con el vendedor y deja el producto como contexto del hilo."""
    product = await db.marketplace_products.find_one({"id": product_id}, {"_id": 0})
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    seller_id = product["seller_id"]
    if seller_id == current_user.id:
        raise HTTPException(status_code=400, detail="Es tu propio producto")
    from routers.posts_feed import create_or_get_chat, send_message, MessageCreate
    chat = await create_or_get_chat(seller_id, current_user)
    recent = await db.messages.find_one({"chat_id": chat["id"], "sender_id": current_user.id, "message_type": "product", "attachments.product_id": product_id}, {"_id": 0, "id": 1})
    if not recent:  # una sola tarjeta de contexto por producto y comprador
        att = {"type": "product", "product_id": product_id, "product_title": product.get("title"), "product_price": float(product.get("price") or 0),
               "product_currency": product.get("currency") or "USD", "url": f"/mall/p/{product_id}", "card_title": product.get("title"), "card_image": (product.get("images") or [None])[0]}
        await send_message(chat["id"], MessageCreate(content=f"Hola, me interesa «{product.get('title')}»", message_type="product", attachments=[att]), current_user)
    return {"chat_id": chat["id"], "seller_id": seller_id}


# Shopping Cart
@router.get("/cart")
async def get_cart(current_user: User = Depends(get_current_user)):
    """Get user's shopping cart"""
    cart = await db.shopping_carts.find_one(
        {"user_id": current_user.id},
        {"_id": 0}
    )
    
    if not cart:
        return {"items": [], "total": 0}
    
    # Populate product details
    items_with_details = []
    total = 0
    
    for item in cart.get("items", []):
        product = await db.marketplace_products.find_one(
            {"id": item["product_id"]},
            {"_id": 0}
        )
        if product and product["status"] == "active":
            item_total = product["price"] * item["quantity"]
            items_with_details.append({
                **item,
                "product": product,
                "subtotal": item_total
            })
            total += item_total
    
    return {
        "items": items_with_details,
        "total": total,
        "currency": items_with_details[0]["product"]["currency"] if items_with_details else "USD"
    }


@router.post("/cart/add")
async def add_to_cart(
    item: CartItem,
    current_user: User = Depends(get_current_user)
):
    """Add item to cart"""
    # Verify product exists and is active
    product = await db.marketplace_products.find_one({
        "id": item.product_id,
        "status": "active"
    })
    
    if not product:
        raise HTTPException(status_code=404, detail="Product not found or unavailable")
    
    # Can't buy your own product
    if product["seller_id"] == current_user.id:
        raise HTTPException(status_code=400, detail="Cannot buy your own product")
    
    if (product.get("listing_type") == "dish") and product.get("store_id"):
        if product.get("available_today") is False:
            raise HTTPException(status_code=400, detail={"code": "sold_out", "message": "Este plato está agotado hoy"})
        st = await db.mall_stores.find_one({"id": product["store_id"], "status": "active"}, {"_id": 0, "hours": 1, "special_hours": 1, "timezone": 1, "name": 1})
        if st and M.is_open_now(st) is False:
            raise HTTPException(status_code=400, detail={"code": "store_closed", "message": f"{st['name']} está cerrado ahora: no acepta pedidos hasta su próximo horario"})
    variant = resolve_variant(product, item.variant_id)
    stock = available_stock(product, variant)
    if stock is not None and stock < item.quantity:
        raise HTTPException(status_code=400, detail="Insufficient stock")
    if (product.get("sale_type") or "one_time") == "subscription":
        raise HTTPException(status_code=400, detail={"code": "subscription_direct", "message": "Las suscripciones se contratan con «Comprar», no por carrito"})
    item.variant_id = variant["id"] if variant else None
    digital = (product.get("product_kind") or "physical") == "digital"
    if digital:
        item.quantity = 1  # un producto digital se compra una vez
    
    # Get or create cart
    cart = await db.shopping_carts.find_one({"user_id": current_user.id})
    
    if cart:
        # Check if item already in cart
        existing_item = next(
            (i for i in cart["items"] if i["product_id"] == item.product_id and (i.get("variant_id") or None) == item.variant_id),
            None
        )
        
        if existing_item and digital:
            return {"status": "added", "already": True}
        if existing_item:
            # Update quantity
            await db.shopping_carts.update_one(
                {"user_id": current_user.id, "items": {"$elemMatch": {"product_id": item.product_id, "variant_id": item.variant_id}}},
                {"$inc": {"items.$.quantity": item.quantity}, "$set": {"items.$.added_at": datetime.now(timezone.utc).isoformat()}}
            )
        else:
            # Add new item
            await db.shopping_carts.update_one(
                {"user_id": current_user.id},
                {"$push": {"items": {**item.model_dump(), "added_at": datetime.now(timezone.utc).isoformat()}}}
            )
    else:
        # Create new cart
        await db.shopping_carts.insert_one({
            "user_id": current_user.id,
            "items": [{**item.model_dump(), "added_at": datetime.now(timezone.utc).isoformat()}],
            "created_at": datetime.now(timezone.utc).isoformat()
        })
    
    return {"status": "added"}


@router.delete("/cart/{product_id}")
async def remove_from_cart(
    product_id: str,
    variant_id: Optional[str] = None,
    current_user: User = Depends(get_current_user)
):
    """Remove item from cart (a specific variant if given)"""
    cond = {"product_id": product_id}
    if variant_id:
        cond["variant_id"] = variant_id
    await db.shopping_carts.update_one(
        {"user_id": current_user.id},
        {"$pull": {"items": cond}}
    )
    return {"status": "removed"}


@router.delete("/cart")
async def clear_cart(current_user: User = Depends(get_current_user)):
    """Clear entire cart"""
    await db.shopping_carts.delete_one({"user_id": current_user.id})
    return {"status": "cleared"}
