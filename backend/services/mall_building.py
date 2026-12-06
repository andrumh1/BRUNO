"""B-MALL · edificio de centro comercial: 5 pisos con pasillos temáticos. Cada tienda vive en UN piso y UN pasillo.
Piso 1 Destacados + Patio de comidas · Piso 2 Belleza y Moda · Piso 3 Hogar, Tech y Deportes · Piso 4 Vehículos, Mascotas/PIUP y demás productos · Piso 5 Servicios y Arriendos (oficinas).
Una categoría nueva de productos recibe su pasillo en el Piso 4 sin romper la estructura."""
from typing import Optional

FLOORS = [
    {"floor": 1, "name": {"es": "Entrada · Destacados y Patio de comidas", "en": "Entrance · Featured and Food court"}, "short": {"es": "Entrada", "en": "Entrance"}, "icon": "✨",
     "aisles": [
         {"id": "featured", "name": {"es": "Destacados", "en": "Featured"}, "icon": "✨", "kind": "featured"},
         {"id": "food_court", "name": {"es": "Patio de comidas", "en": "Food court"}, "icon": "🍽️", "kind": "restaurants"},
     ]},
    {"floor": 2, "name": {"es": "Belleza y Moda", "en": "Beauty and Fashion"}, "short": {"es": "Belleza y Moda", "en": "Beauty & Fashion"}, "icon": "💄",
     "aisles": [
         {"id": "beauty", "name": {"es": "Belleza y Salud", "en": "Beauty and Health"}, "icon": "💄", "kind": "stores", "categories": ["beauty"]},
         {"id": "clothing", "name": {"es": "Moda", "en": "Fashion"}, "icon": "👕", "kind": "stores", "categories": ["clothing"]},
     ]},
    {"floor": 3, "name": {"es": "Hogar, Tecnología y Deportes", "en": "Home, Tech and Sports"}, "short": {"es": "Hogar · Tech · Deportes", "en": "Home · Tech · Sports"}, "icon": "🏠",
     "aisles": [
         {"id": "home", "name": {"es": "Hogar y Jardín", "en": "Home and Garden"}, "icon": "🏠", "kind": "stores", "categories": ["home"]},
         {"id": "electronics", "name": {"es": "Tecnología y Electrónica", "en": "Tech and Electronics"}, "icon": "💻", "kind": "stores", "categories": ["electronics"]},
         {"id": "sports", "name": {"es": "Deportes", "en": "Sports"}, "icon": "⚽", "kind": "stores", "categories": ["sports"]},
     ]},
    {"floor": 4, "name": {"es": "Vehículos, Mascotas · PIUP y más productos", "en": "Vehicles, Pets · PIUP and more products"}, "short": {"es": "Más productos", "en": "More products"}, "icon": "🚗",
     "aisles": [
         {"id": "vehicles", "name": {"es": "Vehículos", "en": "Vehicles"}, "icon": "🚗", "kind": "stores", "categories": ["vehicles"]},
         {"id": "pets_piup", "name": {"es": "Mascotas · PIUP", "en": "Pets · PIUP"}, "icon": "🐾", "kind": "piup", "categories": ["pets"]},
         {"id": "food", "name": {"es": "Alimentos", "en": "Food"}, "icon": "🍔", "kind": "stores", "categories": ["food"]},
         {"id": "art", "name": {"es": "Arte y Colecciones", "en": "Art and Collectibles"}, "icon": "🎨", "kind": "stores", "categories": ["art"]},
         {"id": "other", "name": {"es": "Otros productos", "en": "Other products"}, "icon": "📦", "kind": "stores", "categories": ["other"]},
     ]},
    {"floor": 5, "name": {"es": "Oficinas · Servicios y Arriendos", "en": "Offices · Services and Rentals"}, "short": {"es": "Oficinas", "en": "Offices"}, "icon": "🏢",
     "aisles": [
         {"id": "services", "name": {"es": "Servicios", "en": "Services"}, "icon": "🧰", "kind": "stores", "categories": ["services"]},
         {"id": "rentals", "name": {"es": "Arriendos", "en": "Rentals"}, "icon": "🔑", "kind": "stores", "categories": []},
     ]},
]
PRODUCTS_FLOOR = 4  # las categorías de productos nuevas nacen aquí
FLOOR_BY_NUM = {f["floor"]: f for f in FLOORS}


def aisles_of(floor: int) -> list:
    return list((FLOOR_BY_NUM.get(int(floor)) or {}).get("aisles") or [])


def find_aisle(floor: int, aisle: str) -> Optional[dict]:
    return next((a for a in aisles_of(floor) if a["id"] == aisle), None)


def aisle_for_category(category: Optional[str]) -> tuple:
    """(piso, pasillo) de una categoría de productos; una categoría desconocida crea su pasillo en el piso de productos."""
    for f in FLOORS:
        for a in f["aisles"]:
            if category and category in (a.get("categories") or []):
                return f["floor"], a["id"]
    return PRODUCTS_FLOOR, (category or "other")


def suggest(kind: Optional[str], category: Optional[str]) -> dict:
    """Sugerencia automática por tipo/categoría de la tienda."""
    if kind == "restaurant":
        floor, aisle = 1, "food_court"
    elif kind == "services":
        floor, aisle = 5, "services"
    elif kind == "rentals":
        floor, aisle = 5, "rentals"
    else:
        floor, aisle = aisle_for_category(category)
    return {"floor": floor, "aisle": aisle, "label": label(floor, aisle)}


def valid(floor, aisle) -> bool:
    try:
        f = int(floor)
    except (TypeError, ValueError):
        return False
    if f not in FLOOR_BY_NUM or not aisle:
        return False
    a = find_aisle(f, aisle)
    if a:
        return a.get("kind") in ("stores", "restaurants", "piup")  # «Destacados» no aloja tiendas: es la vitrina principal
    return f == PRODUCTS_FLOOR and bool(str(aisle).strip())  # pasillo nuevo de una categoría nueva de productos


def label(floor, aisle, lang: str = "es") -> str:
    try:
        f = int(floor)
    except (TypeError, ValueError):
        return ""
    a = find_aisle(f, aisle)
    name = (a["name"].get(lang) or a["name"]["es"]) if a else str(aisle or "").replace("_", " ").capitalize()
    return f"{'Piso' if lang != 'en' else 'Floor'} {f} · {'Pasillo' if lang != 'en' else 'Aisle'} {name}"


def public_floors(lang: str = "es") -> list:
    return [{"floor": f["floor"], "name": f["name"].get(lang) or f["name"]["es"], "short": f["short"].get(lang) or f["short"]["es"], "icon": f["icon"],
             "aisles": [{"id": a["id"], "name": a["name"].get(lang) or a["name"]["es"], "icon": a["icon"], "kind": a["kind"], "categories": a.get("categories") or []} for a in f["aisles"]]} for f in FLOORS]


async def backfill_store_locations() -> int:
    """Toda tienda sin piso/pasillo recibe la sugerencia por tipo/categoría (idempotente; corre al arrancar)."""
    from utils.database import db
    n = 0
    async for s in db.mall_stores.find({"status": {"$ne": "deleted"}, "$or": [{"floor": {"$exists": False}}, {"floor": None}, {"aisle": None}]}, {"_id": 0, "id": 1, "kind": 1, "category": 1}):
        sug = suggest(s.get("kind"), s.get("category"))
        await db.mall_stores.update_one({"id": s["id"]}, {"$set": {"floor": sug["floor"], "aisle": sug["aisle"]}})
        n += 1
    return n
