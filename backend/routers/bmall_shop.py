"""B-Mall · tiendas de negocios, productos físicos y digitales, Mi B-Mall y escaneo 360°.

- Capacidad del catálogo por plan (físicos + digitales juntos): gratis 20 · $20 → 100 · $30 → 250 · $50 → 500 · $100 → ilimitado.
- Escáner 3D y publicación AR solo desde el plan de $30: 20 / 50 / 100 modelos AR.
- El plan se lee de `users.bmall_plan`. El cobro de los planes no está conectado aquí: este módulo solo aplica límites.
- Mi B-Mall: el usuario guarda tiendas publicadas; se guarda el id y siempre se devuelve la tienda y su catálogo actuales.
- Escaneo 360°: el vendedor sube fotos alrededor del producto (24 sectores de 15°). Con proveedor de reconstrucción 3D
  configurado (SCAN3D_API_URL + SCAN3D_API_KEY) se envía el trabajo; sin proveedor se publica la vista 360° hecha con
  las mismas fotos, y el estado lo dice con claridad.
"""
import os
import uuid
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from models.user import User
from services import mall as M
from utils.database import db
from utils.security import get_current_user

router = APIRouter(prefix="/mall", tags=["b-mall-shop"])

# id · precio USD/mes · productos (None = ilimitado) · escáner · modelos AR
PLANS = [
    {"id": "free", "price_usd": 0, "products": 20, "scanner": False, "ar": 0},
    {"id": "plus100", "price_usd": 20, "products": 100, "scanner": False, "ar": 0},
    {"id": "plus250", "price_usd": 30, "products": 250, "scanner": True, "ar": 20},
    {"id": "plus500", "price_usd": 50, "products": 500, "scanner": True, "ar": 50},
    {"id": "unlimited", "price_usd": 100, "products": None, "scanner": True, "ar": 100},
]
PLAN_BY_ID = {p["id"]: p for p in PLANS}
PRODUCT_KINDS = ("physical", "digital")
DIGITAL_ACCESS = ("download", "link", "license", "code")
SECTORS = 24          # 360° / 15°
MIN_COVERAGE = 18     # 75 % de los ángulos para reconstruir
MAX_FRAMES = 72


def now() -> str:
    return datetime.now(timezone.utc).isoformat()


async def plan_for(user_id: str) -> dict:
    u = await db.users.find_one({"id": user_id}, {"_id": 0, "bmall_plan": 1}) or {}
    return PLAN_BY_ID.get(u.get("bmall_plan") or "free", PLAN_BY_ID["free"])


def _catalog_filter(user_id: str) -> dict:
    # físicos y digitales juntos; lo borrado no cuenta
    return {"seller_id": user_id, "store_id": {"$nin": [None, ""]}, "status": {"$nin": ["deleted", "removed"]}}


async def usage(user_id: str) -> dict:
    used = await db.marketplace_products.count_documents(_catalog_filter(user_id))
    ar_used = await db.marketplace_products.count_documents({**_catalog_filter(user_id), "model_3d.status": "ready", "ar_published": True})
    return {"used": used, "ar_used": ar_used}


def enforcing() -> bool:
    """Los límites de catálogo se activan con BMALL_ENFORCE_CATALOG_LIMIT=1 (apagado por defecto, para que la
    actualización no frene a vendedores que ya tienen más de 20 productos en la app publicada)."""
    return os.environ.get("BMALL_ENFORCE_CATALOG_LIMIT", "0") == "1"


async def check_catalog_capacity(user_id: str, adding: int = 1) -> None:
    """Llamar antes de crear un producto de tienda. Error claro si el plan ya está lleno (solo con el límite activo)."""
    if not enforcing():
        return
    plan = await plan_for(user_id)
    if plan["products"] is None:
        return
    u = await usage(user_id)
    if u["used"] + adding > plan["products"]:
        nxt = next((p for p in PLANS if p["products"] is None or p["products"] > plan["products"]), None)
        raise HTTPException(status_code=402, detail={
            "code": "catalog_limit", "limit": plan["products"], "used": u["used"], "plan": plan["id"],
            "next_plan": nxt and {"id": nxt["id"], "price_usd": nxt["price_usd"], "products": nxt["products"]},
            "message": f"Tu plan permite {plan['products']} productos en total (físicos y digitales). Mejora a B-Mall 3D Plus para publicar más.",
        })


def _clean(v, n):
    return (str(v).strip()[:n] or None) if v is not None else None


def clean_product_extras(data: dict, existing: Optional[dict] = None) -> dict:
    """Normaliza los campos de B-Mall (tipo físico/digital, datos digitales, modelo 3D)."""
    out = {}
    ex = existing or {}
    kind = data.get("product_kind") or ex.get("product_kind") or "physical"
    if kind not in PRODUCT_KINDS:
        raise HTTPException(status_code=400, detail="Tipo de producto no válido (físico / digital)")
    out["product_kind"] = kind
    if kind == "digital":
        access = data.get("digital_access") or ex.get("digital_access") or "download"
        if access not in DIGITAL_ACCESS:
            raise HTTPException(status_code=400, detail="Tipo de acceso digital no válido")
        out.update({
            "digital_access": access,
            "digital_format": _clean(data.get("digital_format") if "digital_format" in data and data.get("digital_format") is not None else ex.get("digital_format"), 80),
            "digital_includes": _clean(data.get("digital_includes") or ex.get("digital_includes"), 400),
            "model_3d": None, "ar_published": False,
        })
        if not out["digital_includes"]:
            raise HTTPException(status_code=400, detail="Indica qué recibe el cliente con el producto digital")
    else:
        out.update({"digital_access": None, "digital_format": None, "digital_includes": None})
    return out


def _vec(v, d, lo=-10.0, hi=10.0):
    try:
        return [max(lo, min(hi, float(x))) for x in (v or d)][:3] if len(v or d) == 3 else d
    except (TypeError, ValueError):
        return d


# ---------- plan ----------
@router.get("/plan")
async def my_plan(current_user: User = Depends(get_current_user)):
    plan = await plan_for(current_user.id)
    return {"plan": plan, "usage": await usage(current_user.id), "plans": PLANS, "enforced": enforcing()}


# ---------- Mi B-Mall: tiendas guardadas ----------
def _store_card(s: dict, count: int) -> dict:
    return {"id": s["id"], "name": s.get("name"), "slug": s.get("slug"), "logo": s.get("logo") or s.get("logo_url") or "", "cover": s.get("cover") or s.get("banner") or "",
            "category": s.get("category"), "description": (s.get("description") or "")[:160], "products_count": count, "status": s.get("status"), "available": s.get("status") == "active"}


@router.get("/saved-stores")
async def saved_stores(current_user: User = Depends(get_current_user)):
    rows = await db.mall_saved_stores.find({"user_id": current_user.id}, {"_id": 0}).sort("saved_at", -1).to_list(200)
    ids = [r["store_id"] for r in rows]
    stores = {s["id"]: s async for s in db.mall_stores.find({"id": {"$in": ids}}, {"_id": 0})}
    out = []
    for r in rows:
        s = stores.get(r["store_id"])
        if not s or s.get("status") == "deleted":
            continue
        count = await db.marketplace_products.count_documents({**M.public_filter(), "store_id": s["id"]})
        out.append({**_store_card(s, count), "saved_at": r["saved_at"]})
    return {"stores": out}


@router.get("/saved-stores/ids")
async def saved_store_ids(current_user: User = Depends(get_current_user)):
    rows = await db.mall_saved_stores.find({"user_id": current_user.id}, {"_id": 0, "store_id": 1}).to_list(500)
    return {"ids": [r["store_id"] for r in rows]}


@router.post("/saved-stores/{store_id}")
async def save_store(store_id: str, current_user: User = Depends(get_current_user)):
    s = await db.mall_stores.find_one({"id": store_id}, {"_id": 0, "id": 1, "status": 1})
    if not s or s.get("status") != "active":
        raise HTTPException(status_code=404, detail="Solo se pueden guardar tiendas publicadas")
    r = await db.mall_saved_stores.update_one({"user_id": current_user.id, "store_id": store_id},
                                              {"$setOnInsert": {"user_id": current_user.id, "store_id": store_id, "saved_at": now()}}, upsert=True)
    if r.upserted_id is not None:  # solo la primera vez: evento para la analítica y aviso al dueño
        await db.mall_store_events.insert_one({"id": str(uuid.uuid4()), "store_id": store_id, "user_id": current_user.id, "type": "saved", "at": now()})
        await _notify_store_saved(store_id, current_user)
    return {"saved": True}


async def _notify_store_saved(store_id: str, user: User) -> None:
    """El dueño se entera de que alguien guardó su tienda en su B-Mall (cliente potencial para promociones)."""
    st = await db.mall_stores.find_one({"id": store_id}, {"_id": 0, "owner_id": 1, "name": 1})
    if not st or st.get("owner_id") == user.id:
        return
    who = f"@{user.username}" if getattr(user, "username", None) else (user.name or "Alguien")
    doc = {"id": str(uuid.uuid4()), "user_id": st["owner_id"], "actor_id": user.id, "type": "mall_store_saved", "target_id": store_id, "target_type": "mall_store",
           "url": f"/mall/store/{store_id}/clientes", "store_id": store_id,
           "message": f"{who} guardó tu tienda {st.get('name') or ''} en su B-Mall. Ya está en tu lista de clientes para promociones.", "read": False, "is_read": False, "created_at": now()}
    try:
        await db.notifications.insert_one(dict(doc))
        from utils.notification_realtime import emit_notification_ws  # noqa: PLC0415
        await emit_notification_ws(doc)
    except Exception:  # noqa: BLE001 — el aviso nunca bloquea el guardado
        pass


@router.delete("/saved-stores/{store_id}")
async def unsave_store(store_id: str, current_user: User = Depends(get_current_user)):
    r = await db.mall_saved_stores.delete_one({"user_id": current_user.id, "store_id": store_id})
    if r.deleted_count:
        await db.mall_store_events.insert_one({"id": str(uuid.uuid4()), "store_id": store_id, "user_id": current_user.id, "type": "unsaved", "at": now()})
    return {"saved": False}


# ---------- escaneo 360° ----------
class ScanCreate(BaseModel):
    product_id: str


class ScanFrame(BaseModel):
    url: str = Field(max_length=600)
    angle: float = Field(ge=-720, le=720)   # grados alrededor del producto
    elevation: float = Field(0, ge=-90, le=90)


class ModelAdjust(BaseModel):
    position: List[float] = Field(default_factory=lambda: [0, 0, 0])
    rotation: List[float] = Field(default_factory=lambda: [0, 0, 0])
    scale: float = Field(1, ge=0.2, le=5)
    publish_ar: bool = True


async def _own_product(product_id: str, user_id: str) -> dict:
    p = await db.marketplace_products.find_one({"id": product_id}, {"_id": 0})
    if not p:
        raise HTTPException(status_code=404, detail="Producto no encontrado")
    if p.get("seller_id") != user_id:
        raise HTTPException(status_code=403, detail="Solo el dueño de la tienda puede escanear este producto")
    if (p.get("product_kind") or "physical") != "physical":
        raise HTTPException(status_code=400, detail="El escaneo 3D es para productos físicos")
    return p


def _coverage(frames: list) -> dict:
    covered = sorted({int(((f["angle"] % 360) + 360) % 360 // (360 / SECTORS)) for f in frames})
    missing = [i for i in range(SECTORS) if i not in covered]
    return {"sectors": SECTORS, "covered": covered, "missing": missing, "ready": len(covered) >= MIN_COVERAGE, "min": MIN_COVERAGE}


@router.post("/scans", status_code=201)
async def create_scan(body: ScanCreate, current_user: User = Depends(get_current_user)):
    plan = await plan_for(current_user.id)
    if not plan["scanner"]:
        raise HTTPException(status_code=402, detail={"code": "scanner_plan", "message": "El escáner 3D está incluido desde el plan de $30 (250 productos + escáner AR)."})
    await _own_product(body.product_id, current_user.id)
    scan = {"id": str(uuid.uuid4()), "user_id": current_user.id, "product_id": body.product_id, "frames": [], "status": "capturing", "created_at": now()}
    await db.mall_scans.insert_one(dict(scan))
    return {**scan, "coverage": _coverage([])}


async def _own_scan(scan_id: str, user_id: str) -> dict:
    s = await db.mall_scans.find_one({"id": scan_id}, {"_id": 0})
    if not s or s["user_id"] != user_id:
        raise HTTPException(status_code=404, detail="Escaneo no encontrado")
    return s


@router.get("/scans/{scan_id}")
async def get_scan(scan_id: str, current_user: User = Depends(get_current_user)):
    s = await _own_scan(scan_id, current_user.id)
    return {**s, "coverage": _coverage(s["frames"])}


@router.post("/scans/{scan_id}/frames")
async def add_frame(scan_id: str, f: ScanFrame, current_user: User = Depends(get_current_user)):
    s = await _own_scan(scan_id, current_user.id)
    if not f.url.startswith("https://"):
        raise HTTPException(status_code=400, detail="La foto debe subirse a BRUNO")
    if len(s["frames"]) >= MAX_FRAMES:
        raise HTTPException(status_code=400, detail="Máximo de fotos alcanzado")
    sector = int(((f.angle % 360) + 360) % 360 // (360 / SECTORS))
    frames = [x for x in s["frames"] if int(((x["angle"] % 360) + 360) % 360 // (360 / SECTORS)) != sector]  # retomar = reemplazar ese ángulo
    frames.append({"url": f.url, "angle": f.angle % 360, "elevation": f.elevation, "at": now()})
    await db.mall_scans.update_one({"id": scan_id}, {"$set": {"frames": frames, "status": "capturing"}})
    return {"frames": len(frames), "coverage": _coverage(frames)}


@router.post("/scans/{scan_id}/reconstruct")
async def reconstruct(scan_id: str, current_user: User = Depends(get_current_user)):
    s = await _own_scan(scan_id, current_user.id)
    cov = _coverage(s["frames"])
    if not cov["ready"]:
        raise HTTPException(status_code=400, detail={"code": "coverage", "missing": cov["missing"], "message": f"Faltan ángulos: cubre al menos {MIN_COVERAGE} de {SECTORS} antes de crear el modelo."})
    frames = sorted(s["frames"], key=lambda x: x["angle"])
    provider = os.environ.get("SCAN3D_API_URL")
    model = {"type": "spin", "frames": [x["url"] for x in frames], "angles": [x["angle"] for x in frames], "status": "ready", "scan_id": scan_id,
             "position": [0, 0, 0], "rotation": [0, 0, 0], "scale": 1, "provider": None}
    if provider and os.environ.get("SCAN3D_API_KEY"):
        try:
            import httpx
            async with httpx.AsyncClient(timeout=20) as cl:
                r = await cl.post(provider, json={"images": model["frames"], "callback_ref": scan_id}, headers={"Authorization": f"Bearer {os.environ['SCAN3D_API_KEY']}"})
                r.raise_for_status()
                job = r.json()
            model.update({"type": "mesh", "status": "processing", "provider": {"job": job.get("id") or job.get("job_id")}})
        except Exception:
            model["provider"] = {"error": "No se pudo contactar al servicio de reconstrucción; se usa la vista 360° de las fotos"}
    await db.mall_scans.update_one({"id": scan_id}, {"$set": {"status": model["status"], "model": model}})
    return {"model": model, "coverage": cov}


@router.put("/scans/{scan_id}/model")
async def adjust_and_attach(scan_id: str, body: ModelAdjust, current_user: User = Depends(get_current_user)):
    """El vendedor ajusta posición, rotación y escala y lo pone en el producto (y en AR si su plan lo permite)."""
    s = await _own_scan(scan_id, current_user.id)
    model = s.get("model")
    if not model:
        raise HTTPException(status_code=400, detail="Primero crea el modelo")
    p = await _own_product(s["product_id"], current_user.id)
    model = {**model, "position": _vec(body.position, [0, 0, 0], -2, 2), "rotation": _vec(body.rotation, [0, 0, 0], -6.3, 6.3), "scale": float(body.scale)}
    ar = bool(body.publish_ar)
    if ar and not (p.get("ar_published") and (p.get("model_3d") or {}).get("status") == "ready"):
        plan = await plan_for(current_user.id)
        u = await usage(current_user.id)
        if u["ar_used"] >= plan["ar"]:
            raise HTTPException(status_code=402, detail={"code": "ar_limit", "limit": plan["ar"], "used": u["ar_used"], "message": f"Tu plan permite {plan['ar']} modelos AR publicados."})
    await db.marketplace_products.update_one({"id": p["id"]}, {"$set": {"model_3d": model, "ar_published": ar, "updated_at": now()}})
    await db.mall_scans.update_one({"id": scan_id}, {"$set": {"model": model, "status": "attached"}})
    return {"product_id": p["id"], "model_3d": model, "ar_published": ar}


# ───────────── Personalizar tienda (espacio 3D en el B-Mall) ─────────────
# Fachada por sector, tienda independiente o módulo en Mi Mall, tamaño, diseño de interior,
# colocación de productos (libre o en espacios definidos), burbuja flotante, materiales y mobiliario.
SPACE_OPTIONS = {
    "sector": ("moda", "belleza", "gastronomia", "tecnologia", "hogar", "servicios"),
    "kind": ("module", "standalone"),
    "size": ("compacta", "ampliada", "showroom"),
    "design": ("boutique", "galeria", "estudio"),
    "placement": ("free", "slots"),
    "material": ("marmol", "madera", "concreto", "vidrio"),
    "furniture": ("minimal", "calido", "industrial"),
}
SPACE_DEFAULT = {"sector": None, "kind": "module", "size": "compacta", "design": "boutique", "placement": "free", "bubble": False, "material": "marmol", "furniture": "minimal", "accent": "#FF7000"}


class SpaceBody(BaseModel):
    sector: Optional[str] = None
    kind: Optional[str] = None
    size: Optional[str] = None
    design: Optional[str] = None
    placement: Optional[str] = None
    bubble: Optional[bool] = None
    material: Optional[str] = None
    furniture: Optional[str] = None
    accent: Optional[str] = Field(None, max_length=9)


def clean_space(cur: dict, body: SpaceBody) -> dict:
    out = {**SPACE_DEFAULT, **(cur or {})}
    for k, allowed in SPACE_OPTIONS.items():
        v = getattr(body, k)
        if v is None:
            continue
        if v not in allowed:
            raise HTTPException(status_code=400, detail=f"Valor no válido para {k}")
        out[k] = v
    if body.bubble is not None:
        out["bubble"] = bool(body.bubble)
    if body.accent is not None:
        import re as _re
        if not _re.fullmatch(r"#[0-9A-Fa-f]{6}", body.accent):
            raise HTTPException(status_code=400, detail="Color no válido")
        out["accent"] = body.accent.upper()
    return out


async def _own_store(store_id: str, user: User) -> dict:
    s = await db.mall_stores.find_one({"id": store_id, "status": {"$ne": "deleted"}}, {"_id": 0, "id": 1, "owner_id": 1, "name": 1, "space": 1, "kind": 1, "category": 1})
    if not s:
        raise HTTPException(status_code=404, detail="Tienda no encontrada")
    if s.get("owner_id") != user.id and getattr(user, "role", None) != "admin":
        raise HTTPException(status_code=403, detail="Solo el dueño puede personalizar la tienda")
    return s


@router.get("/stores/{store_id}/space")
async def get_space(store_id: str, current_user: User = Depends(get_current_user)):
    s = await _own_store(store_id, current_user)
    return {"store_id": s["id"], "name": s.get("name"), "space": {**SPACE_DEFAULT, **(s.get("space") or {})}, "options": {k: list(v) for k, v in SPACE_OPTIONS.items()}}


@router.put("/stores/{store_id}/space")
async def put_space(store_id: str, body: SpaceBody, current_user: User = Depends(get_current_user)):
    s = await _own_store(store_id, current_user)
    space = clean_space(s.get("space") or {}, body)
    await db.mall_stores.update_one({"id": store_id}, {"$set": {"space": space, "updated_at": datetime.now(timezone.utc).isoformat()}})
    return {"store_id": store_id, "space": space}
