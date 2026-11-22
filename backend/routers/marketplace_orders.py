"""Marketplace checkout + orders (community sellers). One Stripe payment for the whole cart; BRUNO splits to each seller.

Single seller  → destination charge (transfer_data + application_fee) exactly like the rest of BRUNO.
Several sellers → charge on BRUNO + one stripe.Transfer per seller (source_transaction = charge) when the payment is confirmed.
Ledger: one parent entry (kind=marketplace_order, is_parent) + one child entry per seller (kind=marketplace) so earnings,
refunds and reports stay per seller. PIUP (OVC) never goes through here: it is a platform sale (routers/piup.py).
"""
import uuid
from datetime import datetime, timezone, timedelta
from typing import Optional, List

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
import stripe

from utils.database import db
from utils.security import get_current_user
from models.user import User
from routers import money
from services import mall as M
from services.financial import mall_fee_pct

router = APIRouter(prefix="/marketplace", tags=["marketplace-orders"])

ORDER_STATUSES = ["pending_payment", "paid", "processing", "ready", "shipped", "delivered", "cancelled", "refunded", "partially_refunded", "disputed", "failed", "expired"]
SELLER_TRANSITIONS = {"paid": ["processing", "shipped", "cancelled"], "processing": ["shipped", "cancelled"], "shipped": ["delivered"]}
# Pedidos de restaurante: Pagado → Preparando → Listo para recoger (recogida) | En camino (domicilio) → Entregado
RESTAURANT_TRANSITIONS = {"paid": ["processing", "cancelled"], "processing": ["ready", "shipped", "cancelled"], "ready": ["delivered"], "shipped": ["delivered"]}
STATUS_LABEL = {"pending_payment": "Pendiente de pago", "paid": "Pagado", "processing": "Preparando", "ready": "Listo para recoger", "shipped": "Enviado", "delivered": "Entregado", "cancelled": "Cancelado",
                "refunded": "Reembolsado", "partially_refunded": "Reembolso parcial", "disputed": "En disputa", "failed": "Pago rechazado", "expired": "Expirado", "ready_notice": "Aviso de listo"}
RESTAURANT_LABEL = {**STATUS_LABEL, "paid": "Recibido", "processing": "Preparando", "shipped": "En camino", "ready": "Listo para recoger"}
CARRIERS: List[dict] = []  # Se llenará cuando OVC contrate transportadoras; la UI muestra el espacio reservado.
RESTAURANT_STORE_PROJ = {"_id": 0, "id": 1, "owner_id": 1, "name": 1, "handle": 1, "slug": 1, "logo_url": 1, "kind": 1, "hours": 1, "special_hours": 1, "timezone": 1, "delivery_enabled": 1, "pickup_enabled": 1,
                         "delivery_zones": 1, "external_links": 1, "is_confirmed": 1, "address": 1, "location": 1}


def now_iso():
    return datetime.now(timezone.utc).isoformat()


class CartQty(BaseModel):
    quantity: int = Field(..., ge=1, le=50)
    variant_id: Optional[str] = None


class Address(BaseModel):
    name: str
    phone: Optional[str] = None
    line1: str
    line2: Optional[str] = None
    city: str
    state: Optional[str] = None
    postal_code: Optional[str] = None
    country: str = "CO"
    notes: Optional[str] = None


class CheckoutBody(BaseModel):
    origin_url: str
    delivery: dict = {}  # seller_id -> "ship" | "chat"
    address: Optional[Address] = None
    discount_code: Optional[str] = None


class StatusBody(BaseModel):
    status: str
    tracking_number: Optional[str] = None
    carrier: Optional[str] = None
    note: Optional[str] = None


class ReadyBody(BaseModel):
    ready_at: Optional[str] = None  # ISO date (YYYY-MM-DD); None = listo ahora
    note: Optional[str] = Field(None, max_length=300)


@router.put("/cart/{product_id}")
async def set_cart_quantity(product_id: str, body: CartQty, current_user: User = Depends(get_current_user)):
    p = await db.marketplace_products.find_one({"id": product_id}, {"_id": 0, "stock": 1, "variants": 1})
    variant = next((v for v in (p or {}).get("variants") or [] if v.get("id") == body.variant_id), None) if body.variant_id else None
    stock = variant["stock"] if variant and variant.get("stock") is not None else (p or {}).get("stock")
    if stock is not None and stock < body.quantity:
        raise HTTPException(status_code=400, detail=f"Solo quedan {stock} unidades")
    match = {"product_id": product_id}
    if body.variant_id:
        match["variant_id"] = body.variant_id
    res = await db.shopping_carts.update_one({"user_id": current_user.id, "items": {"$elemMatch": match}}, {"$set": {"items.$.quantity": body.quantity}})
    if not res.matched_count:
        raise HTTPException(status_code=404, detail="Producto no está en el carrito")
    return {"status": "updated"}


async def _cart_groups(user_id: str):
    """Cart grouped by seller (and by RESTAURANT: each restaurant is its own group with domicilio/recogida), with live product data,
    stock, dish availability, per-type BRUNO fee and seller payout readiness."""
    cart = await db.shopping_carts.find_one({"user_id": user_id}, {"_id": 0}) or {"items": []}
    fees = await money.get_fees()
    groups, problems, currency, stores = {}, [], None, {}
    for it in cart.get("items", []):
        p = await db.marketplace_products.find_one({"id": it["product_id"]}, {"_id": 0})
        if not p or p.get("status") != "active":
            problems.append({"product_id": it["product_id"], "issue": "unavailable", "message": "Ya no está disponible"})
            continue
        store = None
        if p.get("store_id"):
            if p["store_id"] not in stores:
                stores[p["store_id"]] = await db.mall_stores.find_one({"id": p["store_id"], "status": "active"}, RESTAURANT_STORE_PROJ)
            store = stores[p["store_id"]]
            if store and store.get("owner_id") != p["seller_id"]:
                store = None  # nunca se mezclan dueños
        is_rest = bool(store and store.get("kind") == "restaurant")
        if is_rest and p.get("available_today") is False:
            problems.append({"product_id": p["id"], "issue": "sold_out", "message": f"{p['title']} está agotado hoy"})
        variant = next((v for v in (p.get("variants") or []) if v.get("id") == it.get("variant_id")), None) if it.get("variant_id") else None
        if (p.get("variants") and not variant) or (variant and not variant.get("active", True)):
            problems.append({"product_id": p["id"], "issue": "variant", "message": f"La opción elegida de {p['title']} ya no está disponible"})
        stock = variant["stock"] if variant and variant.get("stock") is not None else p.get("stock")
        if stock is not None and stock < it["quantity"]:
            problems.append({"product_id": p["id"], "issue": "stock", "message": f"Solo quedan {stock} unidades de {p['title']}" + (f" ({variant['name']})" if variant else "")})
        unit_price = float(variant["price"]) if variant and variant.get("price") is not None else float(p["price"])
        cur = (p.get("currency") or "USD").lower()
        currency = currency or cur
        if cur != currency:
            problems.append({"product_id": p["id"], "issue": "currency", "message": "Todos los productos deben estar en la misma moneda"})
        sid = p["seller_id"]
        key = f"{sid}:{store['id']}" if is_rest else sid
        g = groups.setdefault(key, {"key": key, "seller_id": sid, "type": "restaurant" if is_rest else "shop", "store_id": store["id"] if is_rest else None, "items": [], "subtotal": 0.0, "shipping": 0.0,
                                    "can_ship": not is_rest, "can_chat": not is_rest, "currency": cur})
        pct = mall_fee_pct(fees, (store or {}).get("kind"), p.get("listing_type") or "product")
        line = {"product_id": p["id"], "title": p["title"], "image": (p.get("images") or [None])[0], "price": unit_price, "quantity": it["quantity"], "subtotal": round(unit_price * it["quantity"], 2),
                "stock": stock, "shipping_available": bool(p.get("shipping_available")) and not is_rest, "shipping_cost": float(p.get("shipping_cost") or 0), "chat_delivery": p.get("chat_delivery", True) and not is_rest,
                "variant_id": it.get("variant_id"), "variant": {"id": variant["id"], "name": variant.get("name"), "color": variant.get("color"), "size": variant.get("size")} if variant else None,
                "variant_label": (variant or {}).get("name"), "fulfillment": {"mode": p.get("delivery_mode") or "immediate", "preparation_days": p.get("preparation_days") if (p.get("delivery_mode") == "prepared") else None},
                "listing_type": p.get("listing_type") or "product", "store_id": (store or {}).get("id"), "store_name": (store or {}).get("name"), "store_kind": (store or {}).get("kind"), "fee_pct": pct}
        g["items"].append(line)
        g["subtotal"] = round(g["subtotal"] + line["subtotal"], 2)
        if not is_rest:
            g["can_ship"] = g["can_ship"] and line["shipping_available"]
            g["can_chat"] = g["can_chat"] and bool(line["chat_delivery"])
            g["shipping"] = round(g["shipping"] + (line["shipping_cost"] if line["shipping_available"] else 0), 2)
    for key, g in groups.items():
        sid = g["seller_id"]
        u = await db.users.find_one({"id": sid}, {"_id": 0, "name": 1, "username": 1, "avatar_url": 1})
        acct = await db.connected_accounts.find_one({"user_id": sid}, {"_id": 0, "transfers_active": 1, "payouts_enabled": 1, "account_id": 1})
        g["seller"] = {"id": sid, "name": (u or {}).get("name") or "Vendedor", "username": (u or {}).get("username"), "avatar_url": (u or {}).get("avatar_url")}
        g["seller_ready"] = bool(acct and (acct.get("transfers_active") or acct.get("payouts_enabled")))
        g["account_id"] = (acct or {}).get("account_id")
        g["store_ids"] = sorted({i["store_id"] for i in g["items"] if i.get("store_id")})
        g["fee_pct"] = round(sum(i["subtotal"] * i["fee_pct"] for i in g["items"]) / g["subtotal"], 2) if g["subtotal"] else 0
        if g["type"] == "restaurant":
            st = stores[g["store_id"]]
            is_open = M.is_open_now(st)
            g["store"] = {"id": st["id"], "name": st["name"], "handle": st.get("handle") or st.get("slug"), "logo_url": st.get("logo_url"), "is_confirmed": bool(st.get("is_confirmed")), "address": st.get("address") or st.get("location"),
                          "is_open": is_open, "delivery_enabled": bool(st.get("delivery_enabled")), "pickup_enabled": bool(st.get("pickup_enabled", True)), "delivery_zones": st.get("delivery_zones") or [],
                          "external_links": st.get("external_links") or [], "special_today": M.special_today(st)}
            if is_open is False:
                problems.append({"product_id": None, "store_id": st["id"], "issue": "store_closed", "message": f"{st['name']} está cerrado ahora: no acepta pedidos hasta su próximo horario", "soft": True})
    return list(groups.values()), problems, currency or "usd"


@router.get("/cart/summary")
async def cart_summary(current_user: User = Depends(get_current_user)):
    groups, problems, currency = await _cart_groups(current_user.id)
    fees = await money.get_fees()
    return {"groups": groups, "problems": problems, "currency": currency, "carriers": CARRIERS, "bruno_fee_pct": fees["marketplace_pct"],
            "subtotal": round(sum(g["subtotal"] for g in groups), 2), "items_count": sum(len(g["items"]) for g in groups)}


def _restaurant_mode(g: dict, mode: Optional[str], body: "CheckoutBody") -> tuple:
    """Devuelve (modo, zona, costo_minor) validando domicilio (zona + pedido mínimo + dirección) o recogida en el local."""
    st = g["store"]
    if st.get("is_open") is False:
        raise HTTPException(status_code=400, detail={"code": "store_closed", "message": f"{st['name']} está cerrado ahora: no acepta pedidos hasta su próximo horario"})
    cur = g["currency"]
    mode = mode or ("pickup" if st["pickup_enabled"] else "delivery")
    if mode == "pickup":
        if not st["pickup_enabled"]:
            raise HTTPException(status_code=400, detail=f"{st['name']} no ofrece recogida en el local")
        return "pickup", None, 0
    if not mode.startswith("delivery"):
        raise HTTPException(status_code=400, detail="Elige domicilio o recogida en el local")
    if not st["delivery_enabled"] or not st["delivery_zones"]:
        raise HTTPException(status_code=400, detail=f"{st['name']} no ofrece domicilio")
    zone_id = mode.split(":", 1)[1] if ":" in mode else None
    zone = next((z for z in st["delivery_zones"] if z.get("id") == zone_id), None)
    if not zone:
        raise HTTPException(status_code=400, detail={"code": "zone_required", "message": "Elige tu zona de domicilio"})
    if not body.address or not body.address.line1:
        raise HTTPException(status_code=400, detail="Indica la dirección de entrega")
    if float(zone.get("min_order") or 0) > g["subtotal"] + 1e-9:
        raise HTTPException(status_code=400, detail={"code": "min_order", "message": f"Pedido mínimo para {zone['name']}: {money.fmt_minor(money.to_minor(zone['min_order'], cur), cur):,.2f} {cur.upper()}"})
    return "delivery", zone, money.to_minor(float(zone.get("fee") or 0), cur)


@router.post("/checkout")
async def marketplace_checkout(body: CheckoutBody, current_user: User = Depends(get_current_user)):
    groups, problems, cur = await _cart_groups(current_user.id)
    if not groups:
        raise HTTPException(status_code=400, detail="Tu carrito está vacío")
    hard = [p for p in problems if not p.get("soft")]
    if hard:
        raise HTTPException(status_code=400, detail={"code": "cart_problems", "problems": hard})
    not_ready = [g["seller"]["name"] for g in groups if not g["seller_ready"]]
    if not_ready:
        raise HTTPException(status_code=409, detail={"code": "seller_not_ready", "message": f"Estos vendedores aún no activaron sus cobros en BRUNO: {', '.join(not_ready)}. Elimina sus productos del carrito o espera a que los activen."})
    fees = await money.get_fees()
    order_id = str(uuid.uuid4())
    line_items, children, total_minor, fee_total = [], [], 0, 0
    for g in groups:
        requested = body.delivery.get(g["key"]) or body.delivery.get(g["seller_id"])
        zone = None
        if g["type"] == "restaurant":
            mode, zone, ship_minor = _restaurant_mode(g, requested, body)
        else:
            mode = requested or ("ship" if g["can_ship"] else "chat")
            if mode == "ship" and not g["can_ship"]:
                raise HTTPException(status_code=400, detail=f"{g['seller']['name']} no ofrece envío a domicilio para todos sus productos")
            if mode == "ship" and not body.address:
                raise HTTPException(status_code=400, detail="Indica la dirección de envío")
            if mode == "chat" and not g["can_chat"]:
                raise HTTPException(status_code=400, detail=f"{g['seller']['name']} solo entrega por envío")
            ship_minor = money.to_minor(g["shipping"], cur) if mode == "ship" else 0
        sub_minor = sum(money.to_minor(i["subtotal"], cur) for i in g["items"])
        fee = sum(int(round(money.to_minor(i["subtotal"], cur) * float(i["fee_pct"]) / 100)) for i in g["items"])  # comisión por tipo de tienda/publicación, sin envío
        pct = round(fee * 100 / sub_minor, 2) if sub_minor else 0.0
        label = g["store"]["name"] if g["type"] == "restaurant" else g["seller"]["name"]
        for i in g["items"]:
            line_items.append({"price_data": {"currency": cur, "unit_amount": money.to_minor(i["price"], cur), "product_data": {"name": (i["title"] + (f" · {i['variant_label']}" if i.get("variant_label") else ""))[:120]}}, "quantity": i["quantity"]})
        if ship_minor:
            line_items.append({"price_data": {"currency": cur, "unit_amount": ship_minor, "product_data": {"name": (f"Domicilio · {label}" if g["type"] == "restaurant" else f"Envío · {label}")[:120]}}, "quantity": 1})
        children.append({"id": str(uuid.uuid4()), "seller_id": g["seller_id"], "seller_account": g["account_id"], "items": g["items"], "subtotal_minor": sub_minor, "shipping_minor": ship_minor, "fee_minor": fee, "fee_pct": pct,
                         "seller_net_minor": sub_minor - fee + ship_minor, "total_minor": sub_minor + ship_minor, "delivery_mode": mode, "name": ", ".join(i["title"] for i in g["items"])[:140],
                         "order_type": g["type"], "store_id": g.get("store_id"), "store_ids": g.get("store_ids") or [], "store_name": g["store"]["name"] if g["type"] == "restaurant" else None,
                         "fulfillment": {"mode": mode, "zone": zone, "pickup_address": g["store"].get("address") if (g["type"] == "restaurant" and mode == "pickup") else None} if g["type"] == "restaurant" else None})
        total_minor += sub_minor + ship_minor
        fee_total += fee
    if total_minor < money.MIN_CHARGE.get(cur, 50):
        raise HTTPException(status_code=400, detail="Importe inferior al mínimo permitido")
    single = children[0] if len(children) == 1 else None
    origin = body.origin_url.rstrip("/")
    kwargs = dict(mode="payment", line_items=line_items, client_reference_id=order_id,
                  success_url=f"{origin}/payment/success?session_id={{CHECKOUT_SESSION_ID}}&kind=marketplace_order&ref={order_id}",
                  cancel_url=f"{origin}/payment/cancel?kind=marketplace_order&ref={order_id}",
                  metadata={"ledger_id": order_id, "kind": "marketplace_order", "buyer_id": current_user.id},
                  payment_intent_data={"metadata": {"ledger_id": order_id, "kind": "marketplace_order"}, "transfer_group": order_id})
    if single:
        kwargs["payment_intent_data"].update({"application_fee_amount": single["fee_minor"], "transfer_data": {"destination": single["seller_account"]}})
    try:
        session = stripe.checkout.Session.create(**kwargs, idempotency_key=f"mkt-{order_id}")
    except stripe.error.StripeError as e:
        raise money._stripe_unavailable(e)
    ts = now_iso()
    base = {"buyer_id": current_user.id, "currency": cur, "status": "initiated", "session_id": session.id, "payment_intent": None, "refunded_minor": 0, "disputed": False, "discount_minor": 0, "discount_code": None,
            "quantity": 1, "fee_pct": fees["marketplace_pct"], "created_at": ts, "updated_at": ts, "fee_snapshot": fees, "origin_url": origin}
    n_rest = sum(1 for c in children if c["order_type"] == "restaurant")
    parent = {**base, "id": order_id, "kind": "marketplace_order", "ref_id": order_id, "seller_id": None, "seller_account": None, "is_parent": True, "subtotal_minor": total_minor - sum(c["shipping_minor"] for c in children),
              "shipping_minor": sum(c["shipping_minor"] for c in children), "total_minor": total_minor, "fee_minor": fee_total, "seller_net_minor": 0, "platform_revenue_minor": fee_total,
              "name": (f"Pedido MALL · {sum(len(c['items']) for c in children)} productos" if not n_rest else f"Pedido MALL · {sum(len(c['items']) for c in children)} ítems ({n_rest} restaurante{'s' if n_rest > 1 else ''})"),
              "split_mode": "destination" if single else "transfers",
              "meta": {"children": [c["id"] for c in children], "address": body.address.model_dump() if body.address else None, "store_ids": sorted({sid for c in children for sid in c["store_ids"]})}}
    await db.ledger_entries.insert_one(dict(parent))
    for c in children:
        await db.ledger_entries.insert_one({**base, **{k: c[k] for k in ("id", "seller_id", "seller_account", "subtotal_minor", "shipping_minor", "fee_minor", "fee_pct", "seller_net_minor", "total_minor", "name", "store_id", "store_ids")},
                                            "kind": "marketplace", "ref_id": order_id, "parent_id": order_id, "platform_revenue_minor": c["fee_minor"],
                                            "meta": {"order_id": order_id, "items": c["items"], "delivery_mode": c["delivery_mode"], "needs_transfer": not single, "order_type": c["order_type"], "store_id": c["store_id"]}})
        await db.marketplace_orders.insert_one({"id": c["id"], "order_id": order_id, "ledger_id": c["id"], "buyer_id": current_user.id, "seller_id": c["seller_id"], "items": c["items"], "currency": cur,
                                                "subtotal_minor": c["subtotal_minor"], "shipping_minor": c["shipping_minor"], "total_minor": c["total_minor"], "bruno_fee_minor": c["fee_minor"], "fee_pct": c["fee_pct"], "seller_net_minor": c["seller_net_minor"],
                                                "delivery_mode": c["delivery_mode"], "address": body.address.model_dump() if (body.address and c["delivery_mode"] in ("ship", "delivery")) else None,
                                                "order_type": c["order_type"], "store_id": c["store_id"], "store_ids": c["store_ids"], "store_name": c["store_name"], "fulfillment": c["fulfillment"],
                                                "status": "pending_payment", "history": [{"status": "pending_payment", "at": ts, "by": current_user.id}], "carrier": None, "tracking_number": None,
                                                "paid_in_bruno": True, "created_at": ts, "updated_at": ts})
    return {"checkout_url": session.url, "session_id": session.id, "order_id": order_id, "total": money.fmt_minor(total_minor, cur), "currency": cur, "sellers": len(children)}


def _labels(o: dict) -> dict:
    return RESTAURANT_LABEL if o.get("order_type") == "restaurant" else STATUS_LABEL


def _order_out(o: dict) -> dict:
    cur = o["currency"]
    g = lambda k: int(o.get(k) or 0)  # noqa: E731 — pedidos antiguos de compra directa no traían todos los importes
    labels = _labels(o)
    return {**o, "items": o.get("items") or [], "history": o.get("history") or [], "status_label": labels.get(o["status"], o["status"]), "status_labels": labels, "order_type": o.get("order_type") or "shop",
            "next_statuses": (RESTAURANT_TRANSITIONS if o.get("order_type") == "restaurant" else SELLER_TRANSITIONS).get(o["status"], []), "subtotal": money.fmt_minor(g("subtotal_minor") or g("total_minor"), cur),
            "shipping": money.fmt_minor(g("shipping_minor"), cur), "total": money.fmt_minor(g("total_minor"), cur), "bruno_fee": money.fmt_minor(g("bruno_fee_minor"), cur),
            "seller_net": money.fmt_minor(g("seller_net_minor"), cur), "refunded": money.fmt_minor(g("refunded_minor"), cur)}


async def _with_people(orders: List[dict]) -> List[dict]:
    ids = {o["buyer_id"] for o in orders} | {o["seller_id"] for o in orders}
    users = {u["id"]: u for u in await db.users.find({"id": {"$in": list(ids)}}, {"_id": 0, "id": 1, "name": 1, "username": 1, "avatar_url": 1}).to_list(len(ids) or 1)}
    out = []
    for o in orders:
        out.append({**_order_out(o), "buyer": users.get(o["buyer_id"], {"id": o["buyer_id"], "name": "Comprador"}), "seller": users.get(o["seller_id"], {"id": o["seller_id"], "name": "Vendedor"})})
    return out


@router.get("/orders/mine")
async def my_orders(current_user: User = Depends(get_current_user)):
    rows = await db.marketplace_orders.find({"buyer_id": current_user.id, "status": {"$nin": ["pending_payment", "expired", "failed"]}}, {"_id": 0}).sort("created_at", -1).to_list(200)
    return {"orders": await _with_people(rows), "statuses": STATUS_LABEL}


@router.get("/orders/sales")
async def my_sales(status: Optional[str] = None, store_id: Optional[str] = None, current_user: User = Depends(get_current_user)):
    q = {"seller_id": current_user.id, "status": {"$nin": ["pending_payment", "expired", "failed"]}}
    if status:
        q["status"] = status
    if store_id:
        q["$or"] = [{"store_id": store_id}, {"store_ids": store_id}]
    rows = await db.marketplace_orders.find(q, {"_id": 0}).sort("created_at", -1).to_list(300)
    counts = {}
    async for d in db.marketplace_orders.aggregate([{"$match": {"seller_id": current_user.id}}, {"$group": {"_id": "$status", "n": {"$sum": 1}}}]):
        counts[d["_id"]] = d["n"]
    return {"orders": await _with_people(rows), "counts": counts, "statuses": STATUS_LABEL, "restaurant_statuses": RESTAURANT_LABEL, "carriers": CARRIERS}


@router.get("/orders/{order_id}")
async def get_order(order_id: str, current_user: User = Depends(get_current_user)):
    o = await db.marketplace_orders.find_one({"id": order_id}, {"_id": 0})
    if not o or current_user.id not in (o["buyer_id"], o["seller_id"]) and not money.is_admin(current_user):
        raise HTTPException(status_code=404, detail="Pedido no encontrado")
    return (await _with_people([o]))[0]


@router.get("/orders/by-ledger/{ledger_id}")
async def orders_by_ledger(ledger_id: str, current_user: User = Depends(get_current_user)):
    rows = await db.marketplace_orders.find({"order_id": ledger_id, "buyer_id": current_user.id}, {"_id": 0}).to_list(50)
    return {"orders": await _with_people(rows)}


def _fmt_day(iso: str) -> str:
    try:
        d = datetime.fromisoformat(iso.replace("Z", "+00:00"))
        return d.strftime("%d/%m/%Y")
    except ValueError:
        return iso


@router.post("/orders/{order_id}/notify-ready")
async def notify_ready(order_id: str, body: ReadyBody, current_user: User = Depends(get_current_user)):
    """Respuesta rápida del vendedor: avisa al comprador (chat + notificación) cuándo estará listo el pedido preparado."""
    o = await db.marketplace_orders.find_one({"id": order_id}, {"_id": 0})
    if not o or o["seller_id"] != current_user.id:
        raise HTTPException(status_code=404, detail="Pedido no encontrado")
    if o["status"] not in ("paid", "processing"):
        raise HTTPException(status_code=400, detail="Solo puedes avisar en pedidos pagados o en preparación")
    ready_at = None
    if body.ready_at:
        try:
            ready_at = datetime.fromisoformat(body.ready_at[:10]).replace(tzinfo=timezone.utc)  # solo la fecha (día civil), sin hora
        except ValueError:
            raise HTTPException(status_code=400, detail="Fecha no válida")
        if ready_at.date() < (datetime.now(timezone.utc) - timedelta(hours=14)).date():  # tolera «hoy» en cualquier huso horario
            raise HTTPException(status_code=400, detail="La fecha ya pasó: elige hoy o un día posterior")
    title = ", ".join(f"{i.get('title')}{' · ' + i['variant_label'] if i.get('variant_label') else ''}" for i in (o.get("items") or [])) or "tu pedido"
    code = o["id"][:8].upper()
    when = f"estará listo el {_fmt_day(ready_at.isoformat())}" if ready_at else ("ya está listo para enviarse" if o.get("delivery_mode") == "ship" else "ya está listo para entregarse")
    text = f"Pedido {code} · «{title}» {when}." + (f" {body.note.strip()}" if body.note and body.note.strip() else "")
    from routers.posts_feed import create_or_get_chat, send_message, MessageCreate
    chat = await create_or_get_chat(o["buyer_id"], current_user)
    await send_message(chat["id"], MessageCreate(content=text, message_type="text"), current_user)
    ts = now_iso()
    upd = {"ready_at": ready_at.isoformat() if ready_at else ts, "ready_date": ready_at.date().isoformat() if ready_at else None, "ready_now": ready_at is None, "ready_notified_at": ts, "updated_at": ts}
    if o["status"] == "paid":
        upd["status"] = "processing"
    await db.marketplace_orders.update_one({"id": order_id}, {"$set": upd, "$push": {"history": {"status": "ready_notice", "at": ts, "by": current_user.id, "note": text}}})
    try:
        notif = {"id": str(uuid.uuid4()), "user_id": o["buyer_id"], "actor_id": current_user.id, "type": "order_status", "message": f"Pedido {code} · {'listo el ' + _fmt_day(ready_at.isoformat()) if ready_at else 'listo'}",
                 "from_user_id": current_user.id, "target_id": order_id, "target_type": "marketplace_order", "url": f"/chat/{chat['id']}", "is_read": False, "created_at": ts}
        await db.notifications.insert_one(dict(notif))
        from utils.notification_realtime import emit_notification_ws
        await emit_notification_ws(notif)
        from routers.push_notifications import send_push_notification, NotificationPayload
        await send_push_notification(o["buyer_id"], NotificationPayload(title="Tu pedido", body=text[:140], url=notif["url"], tag=f"order_{order_id}_ready", data={"category": "order_updates"}))
    except Exception:
        pass
    out = (await _with_people([await db.marketplace_orders.find_one({"id": order_id}, {"_id": 0})]))[0]
    return {**out, "chat_id": chat["id"]}


@router.patch("/orders/{order_id}/status")
async def update_status(order_id: str, body: StatusBody, current_user: User = Depends(get_current_user)):
    o = await db.marketplace_orders.find_one({"id": order_id}, {"_id": 0})
    if not o:
        raise HTTPException(status_code=404, detail="Pedido no encontrado")
    is_seller, is_buyer = o["seller_id"] == current_user.id, o["buyer_id"] == current_user.id
    labels = _labels(o)
    if is_seller:
        allowed = (RESTAURANT_TRANSITIONS if o.get("order_type") == "restaurant" else SELLER_TRANSITIONS).get(o["status"], [])
    elif is_buyer:
        allowed = ["delivered"] if o["status"] in ("shipped", "ready", "processing", "paid") else []
    else:
        raise HTTPException(status_code=403, detail="Sin permiso")
    if body.status not in allowed:
        raise HTTPException(status_code=400, detail=f"No puedes pasar de «{labels.get(o['status'])}» a «{labels.get(body.status, body.status)}»")
    if body.status == "cancelled" and o["status"] in ("paid", "processing"):
        # El vendedor cancela → reembolso completo al comprador por la vía oficial (Stripe); el estado final lo fija el webhook.
        await money.refund(money.RefundBody(ledger_id=o["ledger_id"], reason=body.note or "Cancelado por el vendedor"), current_user)
    upd = {"status": body.status, "updated_at": now_iso()}
    if body.tracking_number is not None:
        upd["tracking_number"] = body.tracking_number
    if body.carrier is not None:
        upd["carrier"] = body.carrier
    await db.marketplace_orders.update_one({"id": order_id}, {"$set": upd, "$push": {"history": {"status": body.status, "at": now_iso(), "by": current_user.id, "note": body.note}}})
    try:
        target = o["buyer_id"] if is_seller else o["seller_id"]
        notif = {"id": str(uuid.uuid4()), "user_id": target, "actor_id": current_user.id, "type": "order_status", "message": f"Pedido {order_id[:8].upper()} · {labels.get(body.status, body.status)}",
                 "from_user_id": current_user.id, "target_id": order_id, "target_type": "marketplace_order", "url": "/purchases" if is_seller else "/marketplace/my-products?tab=orders", "is_read": False, "created_at": now_iso()}
        await db.notifications.insert_one(dict(notif))
        from utils.notification_realtime import emit_notification_ws
        await emit_notification_ws(notif)
        from routers.push_notifications import send_push_notification, NotificationPayload
        await send_push_notification(target, NotificationPayload(title="Pedido actualizado", body=notif["message"], url=notif["url"], tag=f"order_{order_id}_{body.status}", data={"category": "order_updates"}))
    except Exception:
        pass
    return (await _with_people([await db.marketplace_orders.find_one({"id": order_id}, {"_id": 0})]))[0]
