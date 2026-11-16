"""Marketplace routes for product/service cards."""
from fastapi import APIRouter, HTTPException, Depends, Query
from pydantic import BaseModel, Field
from datetime import datetime, timezone
from typing import Optional, List
import uuid

import sys
sys.path.insert(0, '/app/backend')

from utils.database import db
from utils.security import get_current_user, get_current_user_optional
from utils import search_sync
from models.user import User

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
    title: str
    description: str
    price: float
    currency: str = "USD"
    category: str
    subcategory: Optional[str] = None
    stock: Optional[int] = None
    images: List[str] = []
    location: Optional[str] = None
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


class ProductUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    price: Optional[float] = None
    currency: Optional[str] = None
    category: Optional[str] = None
    stock: Optional[int] = None
    images: Optional[List[str]] = None
    location: Optional[str] = None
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
CATEGORIES = [
    {"id": "electronics", "name": "Electrónica", "icon": "💻"},
    {"id": "clothing", "name": "Ropa y Accesorios", "icon": "👕"},
    {"id": "home", "name": "Hogar y Jardín", "icon": "🏠"},
    {"id": "services", "name": "Servicios", "icon": "🔧"},
    {"id": "vehicles", "name": "Vehículos", "icon": "🚗"},
    {"id": "sports", "name": "Deportes", "icon": "⚽"},
    {"id": "beauty", "name": "Belleza y Salud", "icon": "💄"},
    {"id": "food", "name": "Alimentos", "icon": "🍔"},
    {"id": "art", "name": "Arte y Colecciones", "icon": "🎨"},
    {"id": "other", "name": "Otros", "icon": "📦"}
]


@router.get("/categories")
async def get_categories():
    """Get all marketplace categories"""
    return CATEGORIES


@router.post("/products")
async def create_product(
    product: ProductCreate,
    current_user: User = Depends(get_current_user)
):
    """Create a new product listing"""
    data = product.model_dump()
    data.update(normalize_options(data))
    product_doc = {
        "id": str(uuid.uuid4()),
        "seller_id": current_user.id,
        "seller_name": current_user.name,
        **data,
        "status": "active",
        "views": 0,
        "favorites": 0,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.marketplace_products.insert_one(product_doc)
    try:
        await search_sync.index_product(product_doc, "marketplace"); await search_sync.index_user(product_doc.get("seller_id"))
    except Exception:
        pass
    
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
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    """List marketplace products with filters"""
    query = {"status": "active"}
    
    if category:
        query["category"] = category
    if condition:
        query["condition"] = condition
    if location:
        query["location"] = {"$regex": location, "$options": "i"}
    if min_price is not None:
        query["price"] = {"$gte": min_price}
    if max_price is not None:
        query.setdefault("price", {})["$lte"] = max_price
    if search:
        query["$or"] = [
            {"title": {"$regex": search, "$options": "i"}},
            {"description": {"$regex": search, "$options": "i"}},
            {"tags": {"$in": [search.lower()]}}
        ]
    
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
    
    # Add seller info
    for product in products:
        seller = await db.users.find_one(
            {"id": product["seller_id"]}, 
            {"_id": 0, "hashed_password": 0}
        )
        if seller:
            product["seller"] = {
                "id": seller["id"],
                "name": seller.get("name", ""),
                "avatar_url": seller.get("avatar_url")
            }
    
    total = await db.marketplace_products.count_documents(query)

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
    
    # Increment views
    await db.marketplace_products.update_one(
        {"id": product_id},
        {"$inc": {"views": 1}}
    )
    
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
    
    update_data = {k: v for k, v in updates.model_dump().items() if v is not None}
    if any(k in update_data for k in ("colors", "sizes", "variants", "delivery_mode", "preparation_days", "sale_type", "subscription_interval")):
        merged = {**product, **update_data}
        update_data.update(normalize_options(merged))
    if update_data.get("status") and update_data["status"] not in ("active", "paused", "sold"):
        raise HTTPException(status_code=400, detail="Estado no válido")
    update_data["updated_at"] = datetime.now(timezone.utc).isoformat()
    
    await db.marketplace_products.update_one(
        {"id": product_id},
        {"$set": update_data}
    )
    
    updated = await db.marketplace_products.find_one({"id": product_id}, {"_id": 0})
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
               "product_currency": product.get("currency") or "USD", "url": f"/marketplace/{product_id}", "card_title": product.get("title"), "card_image": (product.get("images") or [None])[0]}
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
    
    variant = resolve_variant(product, item.variant_id)
    stock = available_stock(product, variant)
    if stock is not None and stock < item.quantity:
        raise HTTPException(status_code=400, detail="Insufficient stock")
    if (product.get("sale_type") or "one_time") == "subscription":
        raise HTTPException(status_code=400, detail={"code": "subscription_direct", "message": "Las suscripciones se contratan con «Comprar», no por carrito"})
    item.variant_id = variant["id"] if variant else None
    
    # Get or create cart
    cart = await db.shopping_carts.find_one({"user_id": current_user.id})
    
    if cart:
        # Check if item already in cart
        existing_item = next(
            (i for i in cart["items"] if i["product_id"] == item.product_id and (i.get("variant_id") or None) == item.variant_id),
            None
        )
        
        if existing_item:
            # Update quantity
            await db.shopping_carts.update_one(
                {"user_id": current_user.id, "items": {"$elemMatch": {"product_id": item.product_id, "variant_id": item.variant_id}}},
                {"$inc": {"items.$.quantity": item.quantity}}
            )
        else:
            # Add new item
            await db.shopping_carts.update_one(
                {"user_id": current_user.id},
                {"$push": {"items": item.model_dump()}}
            )
    else:
        # Create new cart
        await db.shopping_carts.insert_one({
            "user_id": current_user.id,
            "items": [item.model_dump()],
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
