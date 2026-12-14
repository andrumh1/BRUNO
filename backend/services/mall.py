"""MALL · reglas compartidas: tipos de publicación (producto / servicio / arriendo), tiendas, candado anti-prueba y limpieza."""
import logging
import re
import time
import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import HTTPException

from utils.database import db
from services import mall_building as MB

logger = logging.getLogger(__name__)

LISTING_TYPES = ("product", "service", "rental", "dish")  # dish = plato de restaurante (zona de comidas)
RENTAL_PERIODS = ("day", "month")
CONDITIONS = ("new", "used", "refurbished")
STORE_KINDS = ("products", "services", "rentals", "mixed", "restaurant")
STORE_STATUSES = ("active", "pending_payment", "paused", "deleted")
EXTRA_STORE_USD_MINOR = 2000  # la primera tienda es gratis; cada tienda adicional cuesta $20 USD (se cobra en BRUNO vía Stripe)
MAX_COLLECTIONS = 30
MAX_STORES_PER_USER = 10

TEST_TITLE_RX = re.compile(r"^\s*(test[_\-\s]|qa[_\-\s]|dummy[_\-\s]|prueba[_\-\s]auto)", re.I)
TEST_EMAIL_RX = re.compile(r"(@example\.(com|org|net)$|@test\.|@qa\.|^qa[_\-\.]|^(new|auto|qa|e2e)?test\d*[@._\-]|brunoqa|@mailinator\.com$)", re.I)
# Productos de prueba automática detectados en producción (se eliminan al arrancar, por id Y por nombre exacto)
KNOWN_TEST_PRODUCTS = [
    {"id": "a967301c-fae5-438a-ab40-ab6ed18b644c", "title": "TEST_Product_1772088708"},
    {"id": "111f2fbd-59d0-4f96-9adf-0c3744987e70", "title": "TEST_Product_1772088648"},
]

LISTING_FIELDS = {
    "product": ["title", "description", "price", "category", "condition", "shipping_available", "stock"],
    "service": ["title", "description", "price", "category", "coverage_zone", "eta"],
    "rental": ["title", "description", "price", "category", "rental_period", "location", "availability"],
    "dish": ["title", "description", "price", "category", "prep_minutes"],
}
CUISINES = ["italiana", "mexicana", "colombiana", "peruana", "asiática", "japonesa", "china", "árabe", "mediterránea", "americana", "comida rápida", "saludable", "vegetariana", "vegana", "parrilla", "mariscos", "panadería y café", "postres", "otra"]
DAYS = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")
STORE_KIND_LABELS = {"products": "Tienda de productos", "services": "Oficina de servicios", "rentals": "Arriendos y alquileres", "mixed": "Tienda mixta", "restaurant": "Restaurante"}
# Plantillas oficiales de tarjetas BRUNO (misma galería que /cards) + color de acento → perfil y tarjeta de tienda
PRESET_IDS = ("custom", "classic", "minimal", "modern", "glass", "formal", "photo", "animated", "glamour", "noir", "editorial", "spotlight")
from utils.premium_templates import PREMIUM_IDS as _PREMIUM_IDS  # noqa: E402
PRESET_IDS = PRESET_IDS + tuple(_PREMIUM_IDS)  # premium: requiere licencia pagada de la tienda (design.licensed) para mostrarse animada
DEFAULT_DESIGN = {"preset": "modern", "accent": "#FF6A00"}
HEX_RX = re.compile(r"^#[0-9a-fA-F]{6}$")
HANDLE_RX = re.compile(r"^[a-z0-9][a-z0-9._]{2,29}$")
PAYMENT_METHODS = ("bruno", "cash", "transfer", "card_on_delivery", "nequi_daviplata", "paypal")
PAYMENT_LABELS = {"bruno": "Pago seguro en BRUNO (Stripe)", "cash": "Efectivo", "transfer": "Transferencia bancaria", "card_on_delivery": "Datáfono / tarjeta al recibir", "nequi_daviplata": "Nequi / Daviplata", "paypal": "PayPal"}
# Categoría del MAPA según tipo de tienda (mismos filtros del MALL)
MAP_CATEGORY_BY_KIND = {"products": "commerce", "mixed": "commerce", "restaurant": "restaurant", "services": "service", "rentals": "rental"}
CONFIRMATION_STATUSES = ("none", "pending", "approved", "rejected")


def validate_design(d: Optional[dict]) -> dict:
    """{preset, accent}: la plantilla debe existir en la galería y el acento ser un color hex."""
    d = d if isinstance(d, dict) else {}
    preset = str(d.get("preset") or DEFAULT_DESIGN["preset"]).lower()
    accent = str(d.get("accent") or DEFAULT_DESIGN["accent"]).strip()
    if preset not in PRESET_IDS:
        raise HTTPException(status_code=400, detail="Plantilla no válida: elige una de la galería de tarjetas BRUNO")
    if not HEX_RX.match(accent):
        raise HTTPException(status_code=400, detail="Color de acento no válido (formato #RRGGBB)")
    return {"preset": preset, "accent": accent.upper()}


def public_design(d: Optional[dict]) -> dict:
    """Diseño que se muestra al público: una plantilla premium sin licencia pagada sale como la plantilla gratuita (misma lógica que las tarjetas)."""
    d = dict(d or DEFAULT_DESIGN)
    if d.get("preset") in _PREMIUM_IDS and not d.get("licensed"):
        return {**d, "preset": DEFAULT_DESIGN["preset"], "premium_locked": d["preset"], "licensed": False}
    return d


def validate_handle(h: Optional[str], fallback: str) -> str:
    v = (h or "").strip().lstrip("@").lower() or fallback
    if not HANDLE_RX.match(v):
        raise HTTPException(status_code=400, detail="El @ de la tienda debe tener 3–30 caracteres: letras, números, punto o guion bajo")
    return v


def validate_contact(c: Optional[dict]) -> dict:
    c = c if isinstance(c, dict) else {}
    out = {k: _clean(c.get(k), 120) for k in ("phone", "whatsapp", "email", "website")}
    if out["email"] and not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", out["email"]):
        raise HTTPException(status_code=400, detail="Correo de contacto no válido")
    if out["website"] and not re.match(r"^https://", out["website"]):
        raise HTTPException(status_code=400, detail="El sitio web debe empezar por https://")
    for k in ("phone", "whatsapp"):
        if out[k] and not re.fullmatch(r"\+?[0-9 ()\-]{6,20}", out[k]):
            raise HTTPException(status_code=400, detail=f"Teléfono de {('WhatsApp' if k == 'whatsapp' else 'contacto')} no válido")
    return out


def validate_payment_methods(v) -> list:
    v = v if isinstance(v, list) else []
    bad = [x for x in v if x not in PAYMENT_METHODS]
    if bad:
        raise HTTPException(status_code=400, detail="Método de pago no válido")
    return list(dict.fromkeys(v))


def qr_data_url(url: str, color: str = "#FF6A00") -> str:
    """QR con la marca BRUNO (mismo estilo que el QR de tarjetas) como data-URL PNG."""
    import base64
    import io
    from pathlib import Path
    import qrcode
    from PIL import Image
    qr = qrcode.QRCode(version=None, error_correction=qrcode.constants.ERROR_CORRECT_H, box_size=10, border=2)
    qr.add_data(url)
    qr.make(fit=True)
    img = qr.make_image(fill_color=color if HEX_RX.match(color or "") else "#FF6A00", back_color="white").convert("RGB")
    try:
        logo_path = Path(__file__).resolve().parent.parent.parent / "frontend" / "public" / "bruno-qr-logo.png"
        if logo_path.exists():
            logo = Image.open(logo_path).convert("RGBA")
            w, h = img.size
            logo.thumbnail((int(w * 0.30), int(h * 0.15)))
            bg = Image.new("RGBA", (logo.size[0] + 16, logo.size[1] + 12), "white")
            bg.paste(logo, (8, 6), logo)
            img.paste(bg, ((w - bg.size[0]) // 2, (h - bg.size[1]) // 2))
    except Exception as e:  # noqa: BLE001
        logger.warning(f"QR logo skipped: {e}")
    buf = io.BytesIO()
    img.save(buf, format="PNG", optimize=True)
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


INAUGURATION_DAYS = 3  # «gran inauguración» al ocupar un local del B-Mall (2D y 3D)


def inauguration_fields(s: dict) -> dict:
    """opened_at = pago o creación de la tienda; dura INAUGURATION_DAYS días."""
    from datetime import datetime as _dt, timedelta as _td, timezone as _tz  # noqa: PLC0415
    opened = s.get("paid_at") or s.get("created_at")
    if not opened:
        return {"opened_at": None, "inauguration_until": None, "is_inaugurating": False}
    try:
        t0 = _dt.fromisoformat(str(opened).replace("Z", "+00:00"))
        t0 = t0 if t0.tzinfo else t0.replace(tzinfo=_tz.utc)
    except ValueError:
        return {"opened_at": opened, "inauguration_until": None, "is_inaugurating": False}
    until = t0 + _td(days=INAUGURATION_DAYS)
    return {"opened_at": opened, "inauguration_until": until.isoformat(), "is_inaugurating": _dt.now(_tz.utc) < until}


def public_filter() -> dict:
    """Solo publicaciones activas de cuentas reales: lo marcado como prueba nunca sale en listados públicos."""
    return {"status": "active", "is_test": {"$ne": True}}


def is_test_actor(user_doc: Optional[dict]) -> bool:
    if not user_doc:
        return False
    if user_doc.get("is_test_account"):
        return True
    email = (user_doc.get("email") or "").strip()
    return bool(email and TEST_EMAIL_RX.search(email))


def is_test_listing(user_doc: Optional[dict], data: dict) -> bool:
    return is_test_actor(user_doc) or bool(TEST_TITLE_RX.match(data.get("title") or ""))


def _clean(v: Optional[str], limit: int) -> Optional[str]:
    if v is None:
        return None
    s = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", str(v)).strip()
    return s[:limit] or None


def validate_listing(data: dict) -> dict:
    """Campos obligatorios por tipo + saneo de textos. Devuelve los campos normalizados a guardar."""
    lt = data.get("listing_type") or "product"
    if lt not in LISTING_TYPES:
        raise HTTPException(status_code=400, detail="Tipo de publicación no válido")
    out = {"listing_type": lt}
    missing = []
    price = data.get("price")
    if price is None or float(price) < 0 or float(price) > 10_000_000:
        raise HTTPException(status_code=400, detail="Precio no válido")
    if lt == "product" and data.get("product_kind") == "digital":
        # B-Mall · producto digital: sin stock físico ni envío (se entrega por descarga / acceso)
        if float(price) <= 0:
            raise HTTPException(status_code=400, detail="El precio debe ser mayor que 0")
        out.update({"stock": None, "condition": "new", "shipping_available": False, "chat_delivery": False, "price_from": False, "coverage_zone": None, "eta": None, "rental_period": None, "deposit": None, "availability": None})
    elif lt == "product":
        if data.get("condition") not in CONDITIONS:
            raise HTTPException(status_code=400, detail="Condición no válida (nuevo / usado / reacondicionado)")
        if data.get("stock") is None:
            missing.append("stock")
        elif int(data["stock"]) < 0 or int(data["stock"]) > 1_000_000:
            raise HTTPException(status_code=400, detail="Stock no válido")
        if not isinstance(data.get("shipping_available"), bool):
            missing.append("envío disponible")
        if float(price) <= 0:
            raise HTTPException(status_code=400, detail="El precio debe ser mayor que 0")
        out.update({"price_from": False, "coverage_zone": None, "eta": None, "rental_period": None, "deposit": None, "availability": None})
    elif lt == "service":
        out["coverage_zone"] = _clean(data.get("coverage_zone"), 160)
        out["eta"] = _clean(data.get("eta"), 80)
        out["price_from"] = bool(data.get("price_from"))
        if not out["coverage_zone"]:
            missing.append("zona de cobertura")
        if not out["eta"]:
            missing.append("tiempo estimado")
        out.update({"stock": None, "condition": "new", "shipping_available": False, "rental_period": None, "deposit": None, "availability": None})
    elif lt == "dish":
        pm = data.get("prep_minutes")
        if pm is None or int(pm) < 1 or int(pm) > 600:
            missing.append("tiempo estimado de preparación (minutos)")
        else:
            out["prep_minutes"] = int(pm)
        out["ingredients"] = _clean(data.get("ingredients"), 600)
        out["available_today"] = data.get("available_today") if isinstance(data.get("available_today"), bool) else True
        if float(price) <= 0:
            raise HTTPException(status_code=400, detail="El precio debe ser mayor que 0")
        out.update({"price_from": False, "coverage_zone": None, "eta": None, "stock": None, "condition": "new", "shipping_available": False, "rental_period": None, "deposit": None, "availability": None})
    else:  # rental
        if data.get("rental_period") not in RENTAL_PERIODS:
            raise HTTPException(status_code=400, detail="Indica el período del arriendo (día o mes)")
        out["rental_period"] = data["rental_period"]
        dep = data.get("deposit")
        if dep is not None and (float(dep) < 0 or float(dep) > 10_000_000):
            raise HTTPException(status_code=400, detail="Depósito no válido")
        out["deposit"] = float(dep) if dep is not None else None
        out["availability"] = _clean(data.get("availability"), 160)
        if not out["availability"]:
            missing.append("disponibilidad")
        if not (_clean(data.get("location"), 120) or _clean(data.get("location_city"), 80)):
            missing.append("ubicación")
        if float(price) <= 0:
            raise HTTPException(status_code=400, detail="El precio debe ser mayor que 0")
        out.update({"price_from": False, "coverage_zone": None, "eta": None, "stock": None, "condition": "new", "shipping_available": False})
    if not _clean(data.get("title"), 120):
        missing.append("título")
    if not _clean(data.get("description"), 2000):
        missing.append("descripción")
    if not data.get("category"):
        missing.append("categoría")
    if missing:
        raise HTTPException(status_code=400, detail=f"Faltan campos obligatorios: {', '.join(missing)}")
    city, country = _clean(data.get("location_city"), 80), _clean(data.get("location_country"), 80)
    loc = _clean(data.get("location"), 120)
    if not loc and (city or country):
        loc = ", ".join(x for x in (city, country) if x)
    out.update({"title": _clean(data.get("title"), 120), "description": _clean(data.get("description"), 2000), "location": loc,
                "location_city": city, "location_country": country, "subcategory": _clean(data.get("subcategory"), 60), "show_on_map": bool(data.get("show_on_map"))})
    geo = data.get("geo")
    if geo and isinstance(geo, dict) and isinstance(geo.get("lat"), (int, float)) and isinstance(geo.get("lng"), (int, float)) and -90 <= geo["lat"] <= 90 and -180 <= geo["lng"] <= 180:
        out["geo"] = {"lat": float(geo["lat"]), "lng": float(geo["lng"])}
    else:
        out["geo"] = None
        out["show_on_map"] = False
    return out


async def check_store_access(store_id: Optional[str], collection_id: Optional[str], user_id: str, listing_type: str = "product") -> dict:
    """La publicación solo puede colgarse de una tienda propia (y de una colección existente en ella). Los platos solo viven en restaurantes."""
    if not store_id:
        if listing_type == "dish":
            raise HTTPException(status_code=400, detail="Un plato debe pertenecer a un restaurante (crea tu tienda tipo Restaurante)")
        return {"store_id": None, "collection_id": None}
    store = await db.mall_stores.find_one({"id": store_id, "status": {"$ne": "deleted"}}, {"_id": 0, "owner_id": 1, "collections": 1, "status": 1, "kind": 1})
    if not store or store["owner_id"] != user_id:
        raise HTTPException(status_code=403, detail="Esa tienda no es tuya")
    if listing_type == "dish" and store.get("kind") != "restaurant":
        raise HTTPException(status_code=400, detail="Los platos solo se publican en tiendas tipo Restaurante")
    if listing_type != "dish" and store.get("kind") == "restaurant":
        raise HTTPException(status_code=400, detail="En un restaurante solo se publican platos del menú")
    if store.get("status") == "pending_payment":
        raise HTTPException(status_code=402, detail={"code": "store_unpaid", "message": "Activa la tienda (pago pendiente) antes de publicar en ella"})
    if collection_id and not any(c["id"] == collection_id for c in store.get("collections") or []):
        raise HTTPException(status_code=400, detail="Esa colección no existe en la tienda")
    return {"store_id": store_id, "collection_id": collection_id}


def store_summary(s: Optional[dict]) -> Optional[dict]:
    """Resumen público de la tienda que viaja dentro de cada publicación: identidad, @, insignia y diseño (nunca datos privados)."""
    if not s:
        return None
    out = {"id": s["id"], "owner_id": s.get("owner_id"), "name": s.get("name"), "slug": s.get("slug"), "handle": s.get("handle") or s.get("slug"), "logo_url": s.get("logo_url"), "banner_url": s.get("banner_url"),
           "kind": s.get("kind"), "kind_label": STORE_KIND_LABELS.get(s.get("kind"), "Tienda"), "category": s.get("category"), "location": s.get("location"),
           "floor": s.get("floor"), "aisle": s.get("aisle"), "mall_location": MB.label(s.get("floor"), s.get("aisle")) if s.get("floor") else None,
           "is_confirmed": bool(s.get("is_confirmed")), "design": public_design(s.get("design")),
           "rating_avg": s.get("rating_avg"), "rating_count": int(s.get("rating_count") or 0)}
    if s.get("hours"):
        out["is_open"] = is_open_now(s)
    if s.get("kind") == "restaurant":
        out["cuisine"] = s.get("cuisine")
    return out


STORE_SUMMARY_PROJ = {"_id": 0, "id": 1, "owner_id": 1, "name": 1, "slug": 1, "handle": 1, "logo_url": 1, "banner_url": 1, "kind": 1, "category": 1, "location": 1, "is_confirmed": 1, "design": 1, "hours": 1, "timezone": 1, "cuisine": 1,
                      "special_hours": 1, "rating_avg": 1, "rating_count": 1, "floor": 1, "aisle": 1}


def stock_status(p: dict) -> dict:
    """ÚNICA fuente del estado de disponibilidad de una publicación (página de producto, tarjeta y reverso de la B-Card leen esto).
    state: sold | paused | unavailable | soldout_today | out | low | in_stock | unlimited · qty: unidades (None = ilimitado)."""
    st = p.get("status") or "active"
    lt = p.get("listing_type") or "product"
    qty = p.get("stock")
    if st == "sold":
        return {"state": "sold", "qty": 0, "label": "Vendido", "available": False}
    if st == "paused":
        return {"state": "paused", "qty": qty, "label": "Pausado", "available": False}
    if st != "active":
        return {"state": "unavailable", "qty": qty, "label": "No disponible", "available": False}
    if lt == "dish":
        if p.get("available_today") is False:
            return {"state": "soldout_today", "qty": None, "label": "Agotado hoy", "available": False}
        return {"state": "unlimited", "qty": None, "label": "Disponible", "available": True}
    if lt in ("service", "rental"):
        return {"state": "unlimited", "qty": None, "label": (p.get("availability") or "Disponible")[:60], "available": True}
    variants = [v for v in (p.get("variants") or []) if isinstance(v, dict) and v.get("active", True)]
    if variants and all(v.get("stock") is not None for v in variants):
        qty = sum(max(0, int(v.get("stock") or 0)) for v in variants)
    if qty is None:
        return {"state": "unlimited", "qty": None, "label": "En stock", "available": True}
    qty = int(qty)
    if qty <= 0:
        return {"state": "out", "qty": 0, "label": "Agotado", "available": False}
    if qty <= 3:
        return {"state": "low", "qty": qty, "label": f"Últimas {qty}" if qty > 1 else "Última unidad", "available": True}
    return {"state": "in_stock", "qty": qty, "label": f"{qty} en stock", "available": True}


def attach_store(p: dict, smap: dict) -> None:
    """Una publicación solo muestra su tienda si la tienda es del MISMO vendedor (nunca se mezclan dueños)."""
    st = smap.get(p.get("store_id")) if p.get("store_id") else None
    p["store"] = st if st and st.get("owner_id") == p.get("seller_id") else None
    p["stock_status"] = stock_status(p)


# ───────────── horario de atención (restaurantes) ─────────────
def _hm(v: str) -> Optional[int]:
    m = re.fullmatch(r"([01]\d|2[0-3]):([0-5]\d)", (v or "").strip())
    return int(m.group(1)) * 60 + int(m.group(2)) if m else None


def validate_hours(hours: Optional[dict]) -> dict:
    """{mon: [{open:'08:00', close:'22:00'}], ...}; lista vacía = cerrado ese día. close < open = cruza la medianoche."""
    out = {}
    for d in DAYS:
        ranges = (hours or {}).get(d) or []
        if not isinstance(ranges, list) or len(ranges) > 3:
            raise HTTPException(status_code=400, detail=f"Horario de {d} no válido")
        clean = []
        for r in ranges:
            o, c = _hm((r or {}).get("open")), _hm((r or {}).get("close"))
            if o is None or c is None or o == c:
                raise HTTPException(status_code=400, detail="Horas en formato HH:MM (ej. 08:00 – 22:00)")
            clean.append({"open": r["open"].strip(), "close": r["close"].strip()})
        out[d] = clean
    return out


DATE_RX = re.compile(r"^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$")
MAX_SPECIAL_HOURS = 60


def validate_special_hours(items) -> list:
    """Fechas especiales: [{date:'YYYY-MM-DD', closed: bool, ranges:[{open, close}], note}] — festivos, cierres puntuales u horario distinto ese día."""
    out, seen = [], set()
    for it in items or []:
        d = str((it or {}).get("date") or "").strip()
        if not DATE_RX.match(d) or d in seen:
            raise HTTPException(status_code=400, detail=f"Fecha especial no válida o repetida: {d or '(vacía)'}")
        seen.add(d)
        closed = bool((it or {}).get("closed"))
        ranges = [] if closed else ((it or {}).get("ranges") or [])
        if not isinstance(ranges, list) or len(ranges) > 3:
            raise HTTPException(status_code=400, detail=f"Horario especial de {d} no válido")
        clean = []
        for r in ranges:
            o, c = _hm((r or {}).get("open")), _hm((r or {}).get("close"))
            if o is None or c is None or o == c:
                raise HTTPException(status_code=400, detail="Horas en formato HH:MM (ej. 10:00 – 16:00)")
            clean.append({"open": r["open"].strip(), "close": r["close"].strip()})
        if not closed and not clean:
            closed = True  # sin rangos = cerrado ese día
        out.append({"date": d, "closed": closed, "ranges": clean, "note": _clean((it or {}).get("note"), 80)})
    if len(out) > MAX_SPECIAL_HOURS:
        raise HTTPException(status_code=400, detail=f"Máximo {MAX_SPECIAL_HOURS} fechas especiales")
    return sorted(out, key=lambda x: x["date"])


def _store_tz(store: dict):
    from zoneinfo import ZoneInfo
    try:
        return ZoneInfo(store.get("timezone") or "America/Bogota")
    except Exception:  # noqa: BLE001
        return ZoneInfo("America/Bogota")


def special_today(store: dict, now: Optional[datetime] = None) -> Optional[dict]:
    """La fecha especial que aplica HOY (hora local de la tienda), si existe."""
    local = (now or datetime.now(timezone.utc)).astimezone(_store_tz(store))
    today = local.date().isoformat()
    return next((x for x in (store.get("special_hours") or []) if x.get("date") == today), None)


def is_open_now(store: dict, now: Optional[datetime] = None) -> Optional[bool]:
    """ABIERTO/CERRADO automático según horario (y fechas especiales) en la zona horaria de la tienda. None si no definió horario."""
    hours = store.get("hours")
    sp = special_today(store, now)
    if sp is not None:
        if sp.get("closed"):
            return False
        local = (now or datetime.now(timezone.utc)).astimezone(_store_tz(store))
        minutes = local.hour * 60 + local.minute
        return any(((o <= minutes < c) if o < c else (minutes >= o or minutes < c)) for o, c in ((_hm(r["open"]), _hm(r["close"])) for r in sp.get("ranges") or []))
    if not isinstance(hours, dict):
        return None  # sin horario definido
    try:
        from zoneinfo import ZoneInfo
        tz = ZoneInfo(store.get("timezone") or "America/Bogota")
    except Exception:  # noqa: BLE001
        from zoneinfo import ZoneInfo
        tz = ZoneInfo("America/Bogota")
    local = (now or datetime.now(timezone.utc)).astimezone(tz)
    minutes = local.hour * 60 + local.minute
    today, yday = DAYS[local.weekday()], DAYS[(local.weekday() - 1) % 7]
    for r in hours.get(today) or []:
        o, c = _hm(r["open"]), _hm(r["close"])
        if (o <= minutes < c) if o < c else (minutes >= o or minutes < c):
            return True
    for r in hours.get(yday) or []:  # turno de ayer que cruza la medianoche
        o, c = _hm(r["open"]), _hm(r["close"])
        if c < o and minutes < c:
            return True
    return False


async def stores_by_ids(ids: list) -> dict:
    ids = [i for i in set(ids) if i]
    if not ids:
        return {}
    return {s["id"]: store_summary(s) async for s in db.mall_stores.find({"id": {"$in": ids}, "status": "active"}, STORE_SUMMARY_PROJ)}


async def ensure_mall_indexes_extra() -> None:
    await db.mall_store_follows.create_index([("user_id", 1), ("store_id", 1)], unique=True)
    await db.mall_stores.create_index("handle")
    await db.mall_stores.create_index([("confirmation.status", 1)])
    await db.mall_store_reviews.create_index([("store_id", 1), ("status", 1), ("created_at", -1)])
    await db.mall_store_reviews.create_index([("order_id", 1)], unique=True)
    await db.mall_delivery_partners.create_index("id", unique=True)
    await db.marketplace_orders.create_index([("store_id", 1), ("status", 1)])
    for p in DELIVERY_PARTNER_SEED:
        await db.mall_delivery_partners.update_one({"id": p["id"]}, {"$setOnInsert": {**p, "active": True, "created_at": now_iso()}}, upsert=True)


# ───────────── plataformas de domicilio (catálogo que administra BRUNO; las locales se agregan desde el panel) ─────────────
DELIVERY_PARTNER_SEED = [
    {"id": "uber_eats", "name": "Uber Eats", "type": "platform", "url_hint": "https://www.ubereats.com/", "color": "#06C167"},
    {"id": "rappi", "name": "Rappi", "type": "platform", "url_hint": "https://www.rappi.com/", "color": "#FF441F"},
    {"id": "didi_food", "name": "DiDi Food", "type": "platform", "url_hint": "https://www.didi-food.com/", "color": "#FF7A1A"},
    {"id": "pedidosya", "name": "PedidosYa", "type": "platform", "url_hint": "https://www.pedidosya.com/", "color": "#FA0050"},
    {"id": "ifood", "name": "iFood", "type": "platform", "url_hint": "https://www.ifood.com.br/", "color": "#EA1D2C"},
    {"id": "glovo", "name": "Glovo", "type": "platform", "url_hint": "https://glovoapp.com/", "color": "#FFC244"},
    {"id": "doordash", "name": "DoorDash", "type": "platform", "url_hint": "https://www.doordash.com/", "color": "#FF3008"},
]
PARTNER_TYPES = ("platform", "courier")  # plataforma de pedidos (enlace externo) · empresa local de mensajería/domicilios
PHONE_RX = re.compile(r"^\+?[0-9 ()\-]{6,20}$")
MAX_COURIERS = 20


async def validate_couriers(items) -> list:
    """Mensajeros de la tienda: [{id, name, phone, partner_id}] — propios (nombre + teléfono) o tomados del catálogo común de empresas locales (admin)."""
    out, seen = [], set()
    partners = {p["id"]: p async for p in db.mall_delivery_partners.find({"active": True, "type": "courier"}, {"_id": 0})}
    for it in (items or [])[:MAX_COURIERS]:
        it = it if isinstance(it, dict) else {}
        pid = (it.get("partner_id") or "").strip() or None
        partner = partners.get(pid) if pid else None
        name = _clean(partner["name"] if partner else it.get("name"), 60)
        phone = _clean(it.get("phone") or (partner or {}).get("phone"), 30)
        if pid and not partner:
            if not name:
                raise HTTPException(status_code=400, detail="Empresa de domicilios no disponible en el catálogo")
            pid = None  # la empresa salió del catálogo: se conserva como mensajero propio (nombre + teléfono) y la tienda nunca queda bloqueada
        if not name or len(name) < 2:
            raise HTTPException(status_code=400, detail="Mensajero: indica el nombre (mínimo 2 letras)")
        if phone and not PHONE_RX.match(phone):
            raise HTTPException(status_code=400, detail=f"Mensajero «{name}»: teléfono no válido")
        key = (name.lower(), pid)
        if key in seen:
            continue
        seen.add(key)
        out.append({"id": _clean(it.get("id"), 40) or uuid.uuid4().hex[:8], "name": name, "phone": phone, "partner_id": pid, "color": (partner or {}).get("color"), "logo_url": (partner or {}).get("logo_url")})
    return out


async def notify_followers_new_listing(product: dict) -> int:
    """Campana + push a los seguidores de la tienda que quieran avisos, cuando la tienda publica algo nuevo (producto, servicio, arriendo o plato)."""
    if not product.get("store_id") or product.get("is_test") or product.get("status") != "active":
        return 0
    store = await db.mall_stores.find_one({"id": product["store_id"], "status": "active"}, {"_id": 0, "id": 1, "name": 1, "owner_id": 1, "kind": 1})
    if not store or store.get("owner_id") != product.get("seller_id"):
        return 0
    what = {"dish": "nuevo plato", "service": "nuevo servicio", "rental": "nuevo arriendo"}.get(product.get("listing_type") or "product", "nuevo producto")
    msg = f"{store['name']} publicó un {what}: {product.get('title', '')}"[:160]
    url = f"/mall/p/{product['id']}"
    ts = now_iso()
    n = 0
    try:
        from utils.notification_realtime import emit_notification_ws
        from routers.push_notifications import send_push_notification, NotificationPayload
    except Exception:  # noqa: BLE001
        emit_notification_ws = send_push_notification = NotificationPayload = None
    # seguidores con avisos + clientes que guardaron la tienda en su B-Mall (sin repetir; quien siguió y apagó avisos no recibe)
    muted = {f["user_id"] async for f in db.mall_store_follows.find({"store_id": store["id"], "notify": False}, {"_id": 0, "user_id": 1})}
    audience = [f["user_id"] async for f in db.mall_store_follows.find({"store_id": store["id"], "notify": {"$ne": False}}, {"_id": 0, "user_id": 1})]
    audience += [s_["user_id"] async for s_ in db.mall_saved_stores.find({"store_id": store["id"]}, {"_id": 0, "user_id": 1}) if s_["user_id"] not in muted]
    for uid in dict.fromkeys(audience):
        f = {"user_id": uid}
        if f["user_id"] == product.get("seller_id"):
            continue
        import uuid as _uuid
        notif = {"id": str(_uuid.uuid4()), "user_id": f["user_id"], "actor_id": store["owner_id"], "type": "mall_store_new_listing", "message": msg, "target_id": product["id"],
                 "target_type": "mall_listing", "url": url, "store_id": store["id"], "is_read": False, "created_at": ts}
        await db.notifications.insert_one(dict(notif))
        n += 1
        try:
            if emit_notification_ws:
                await emit_notification_ws(notif)
            if send_push_notification:
                await send_push_notification(f["user_id"], NotificationPayload(title=store["name"], body=msg, url=url, tag=f"mall_new_{product['id']}", data={"category": "mall_updates", "store_id": store["id"]}))
        except Exception:  # noqa: BLE001
            pass
    return n


async def refresh_store_rating(store_id: str) -> dict:
    """Recalcula promedio y cantidad de reseñas visibles de la tienda (denormalizado en la tienda para tarjetas y listados)."""
    pipe = [{"$match": {"store_id": store_id, "status": "visible"}}, {"$group": {"_id": None, "avg": {"$avg": "$rating"}, "n": {"$sum": 1}, "dist": {"$push": "$rating"}}}]
    rows = [r async for r in db.mall_store_reviews.aggregate(pipe)]
    avg = round(float(rows[0]["avg"]), 2) if rows else None
    n = int(rows[0]["n"]) if rows else 0
    dist = {str(k): 0 for k in range(1, 6)}
    for r in (rows[0]["dist"] if rows else []):
        dist[str(int(r))] = dist.get(str(int(r)), 0) + 1
    await db.mall_stores.update_one({"id": store_id}, {"$set": {"rating_avg": avg, "rating_count": n, "rating_dist": dist, "updated_at": now_iso()}})
    return {"rating_avg": avg, "rating_count": n, "rating_dist": dist}


# ───────────── límites de velocidad por usuario (acciones sensibles) ─────────────
_hits: dict = {}


def rate_limit(key: str, limit: int, window: int = 3600) -> None:
    now = time.time()
    hits = [t for t in _hits.get(key, []) if now - t < window]
    if len(hits) >= limit:
        raise HTTPException(status_code=429, detail="Demasiadas acciones seguidas. Inténtalo en un rato.")
    hits.append(now)
    _hits[key] = hits


# ───────────── limpieza de productos de prueba ─────────────
async def purge_known_test_products() -> int:
    """Elimina por completo los dos productos de prueba detectados en producción (coincidencia por id O por nombre exacto). Idempotente."""
    n = 0
    for k in KNOWN_TEST_PRODUCTS:
        q = {"$or": [{"id": k["id"]}, {"title": k["title"]}]}
        ids = [p["id"] async for p in db.marketplace_products.find(q, {"_id": 0, "id": 1})]
        if not ids:
            continue
        r = await db.marketplace_products.delete_many({"id": {"$in": ids}})
        n += r.deleted_count
        await db.product_favorites.delete_many({"product_id": {"$in": ids}})
        await db.cart_items.delete_many({"product_id": {"$in": ids}})
        try:
            from utils import search_sync
            for pid in ids:
                await search_sync.remove_product(pid)
        except Exception:  # noqa: BLE001
            pass
        logger.info(f"MALL cleanup: removed test product {k['title']} ({ids})")
    return n


async def flag_test_listings() -> int:
    """Candado retroactivo: marca is_test en publicaciones de cuentas de prueba o con nombre de prueba automática."""
    test_users = [u["id"] async for u in db.users.find({"$or": [{"is_test_account": True}, {"email": {"$regex": TEST_EMAIL_RX.pattern, "$options": "i"}}]}, {"_id": 0, "id": 1})]
    q = {"is_test": {"$ne": True}, "$or": [{"title": {"$regex": TEST_TITLE_RX.pattern, "$options": "i"}}] + ([{"seller_id": {"$in": test_users}}] if test_users else [])}
    r = await db.marketplace_products.update_many(q, {"$set": {"is_test": True, "updated_at": now_iso()}})
    # Publicaciones huérfanas (vendedor inexistente, típico de pruebas automáticas): no se pueden comprar → fuera de los listados
    sellers = await db.marketplace_products.distinct("seller_id", {"is_test": {"$ne": True}})
    existing = {u["id"] async for u in db.users.find({"id": {"$in": sellers}}, {"_id": 0, "id": 1})}
    orphan = [x for x in sellers if x not in existing]
    r2 = await db.marketplace_products.update_many({"seller_id": {"$in": orphan}, "is_test": {"$ne": True}}, {"$set": {"is_test": True, "orphan": True, "updated_at": now_iso()}}) if orphan else None
    return r.modified_count + (r2.modified_count if r2 else 0)


async def ensure_indexes() -> None:
    await db.mall_stores.create_index("id", unique=True)
    await db.mall_stores.create_index([("owner_id", 1), ("status", 1)])
    await db.mall_stores.create_index("slug")
    await db.marketplace_products.create_index([("store_id", 1), ("status", 1)])
    await db.marketplace_products.create_index([("listing_type", 1), ("status", 1), ("is_test", 1)])
    await ensure_mall_indexes_extra()
    try:
        n = await purge_known_test_products()
        f = await flag_test_listings()
        if n or f:
            logger.info(f"MALL startup: purged={n} flagged_test={f}")
    except Exception as e:  # noqa: BLE001
        logger.warning(f"MALL startup cleanup failed: {e}")
