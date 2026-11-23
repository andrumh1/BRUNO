"""Billetera de tarjetas · sección MALL: tarjetas de producto/servicio compradas, vendidas o guardadas y tiendas que sigo (sin duplicar datos: se arma desde pedidos, favoritos y seguimientos)."""
from fastapi import APIRouter, Depends

from models.user import User
from services import mall as M
from utils.database import db
from utils.security import get_current_user

router = APIRouter(prefix="/mall", tags=["mall-wallet"])

ORDER_LIVE = {"$nin": ["pending_payment", "expired", "cancelled", "refunded"]}
PROD_PROJ = {"_id": 0, "id": 1, "title": 1, "images": 1, "price": 1, "currency": 1, "listing_type": 1, "store_id": 1, "seller_id": 1, "status": 1, "category": 1, "subcategory": 1}


def _listing_brief(p: dict, store: dict | None) -> dict:
    return {"id": p["id"], "title": p.get("title"), "image": (p.get("images") or [None])[0], "price": p.get("price"), "currency": p.get("currency") or "USD",
            "listing_type": p.get("listing_type") or "product", "status": p.get("status"), "store": store, "url": f"/mall/card/{p['id']}"}


@router.get("/wallet")
async def mall_wallet(current_user: User = Depends(get_current_user)):
    """Tarjetas MALL de mi billetera: cada publicación aparece una vez con sus motivos (purchase · sale · saved) y la fecha más reciente."""
    uid = current_user.id
    items: dict[str, dict] = {}

    def add(pid: str, via: str, at: str, extra: dict | None = None, snap: dict | None = None):
        it = items.setdefault(pid, {"product_id": pid, "via": [], "at": at, "orders": [], "snap": None})
        if via not in it["via"]:
            it["via"].append(via)
        if at and at > (it["at"] or ""):
            it["at"] = at
        if extra:
            it["orders"].append(extra)
        if snap and not it["snap"]:
            it["snap"] = snap

    async for o in db.marketplace_orders.find({"$or": [{"buyer_id": uid}, {"seller_id": uid}], "status": ORDER_LIVE}, {"_id": 0, "id": 1, "buyer_id": 1, "seller_id": 1, "status": 1, "items": 1, "product_id": 1, "paid_at": 1, "created_at": 1, "total_minor": 1, "currency": 1}).sort("created_at", -1).limit(400):
        via = "purchase" if o.get("buyer_id") == uid else "sale"
        at = o.get("paid_at") or o.get("created_at") or ""
        its = [it for it in (o.get("items") or []) if it.get("product_id")] or ([{"product_id": o["product_id"]}] if o.get("product_id") else [])
        for it in its:
            add(it["product_id"], via, at, {"id": o["id"], "status": o.get("status"), "via": via}, {"title": it.get("title"), "image": it.get("image"), "price": it.get("price")})
    async for f in db.product_favorites.find({"user_id": uid}, {"_id": 0, "product_id": 1, "created_at": 1}).sort("created_at", -1).limit(300):
        add(f["product_id"], "saved", f.get("created_at") or "")

    prods = {p["id"]: p async for p in db.marketplace_products.find({"id": {"$in": list(items)}}, PROD_PROJ)}
    smap = await M.stores_by_ids([p.get("store_id") for p in prods.values()])
    out = []
    for pid, it in items.items():
        p = prods.get(pid)
        snap = it.pop("snap", None)
        if not p:
            if not snap or not it["orders"]:
                continue  # favorito de una publicación eliminada: ya no hay tarjeta que mostrar
            # compra/venta de una publicación eliminada: la tarjeta vive con la foto del pedido
            out.append({**it, "kind": "listing", "listing": {"id": pid, "title": snap.get("title"), "image": snap.get("image"), "price": snap.get("price"), "currency": "USD", "listing_type": "product", "status": "deleted", "store": None, "url": "/purchases?tab=orders"}})
            continue
        store = smap.get(p.get("store_id")) if p.get("store_id") else None
        out.append({**it, "kind": "listing", "listing": _listing_brief(p, store if store and store.get("owner_id") == p.get("seller_id") else None)})
    out.sort(key=lambda x: x["at"] or "", reverse=True)

    follows = await db.mall_store_follows.find({"user_id": uid}, {"_id": 0, "store_id": 1, "created_at": 1}).sort("created_at", -1).limit(200).to_list(200)
    fmap = await M.stores_by_ids([f["store_id"] for f in follows])
    stores = [{"kind": "store", "via": ["follow"], "at": f.get("created_at"), "store": {**fmap[f["store_id"]], "url": f"/mall/card/store/{f['store_id']}"}} for f in follows if f["store_id"] in fmap]
    return {"items": out, "stores": stores, "counts": {"purchase": sum(1 for x in out if "purchase" in x["via"]), "sale": sum(1 for x in out if "sale" in x["via"]), "saved": sum(1 for x in out if "saved" in x["via"]), "stores": len(stores)}}
