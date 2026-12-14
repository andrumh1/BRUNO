"""Marketplace checkout + orders (community sellers). One Stripe payment for the whole cart; BRUNO splits to each seller.

Single seller  → destination charge (transfer_data + application_fee) exactly like the rest of BRUNO.
Several sellers → charge on BRUNO + one stripe.Transfer per seller (source_transaction = charge) when the payment is confirmed.
Ledger: one parent entry (kind=marketplace_order, is_parent) + one child entry per seller (kind=marketplace) so earnings,
refunds and reports stay per seller. PIUP (OVC) never goes through here: it is a platform sale (routers/piup.py).
"""
from utils.locale import stripe_locale  # noqa: E402
import asyncio
import time
import uuid
from datetime import datetime, timezone, timedelta
from typing import Optional, List

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
import stripe

from utils.database import db
from utils.security import get_current_user
from utils.locale import current_lang
from models.user import User
from routers import money
from services import mall as M
from services import octo as O
from services.financial import mall_fee_pct, is_admin
from services import verified_delivery as VD

router = APIRouter(prefix="/marketplace", tags=["marketplace-orders"])

ORDER_STATUSES = ["pending_payment", "paid", "processing", "ready", "shipped", "delivered", "cancelled", "refunded", "partially_refunded", "disputed", "failed", "expired"]
SELLER_TRANSITIONS = {"paid": ["processing", "shipped", "cancelled"], "processing": ["shipped", "cancelled"], "shipped": ["delivered"]}
# Pedidos de restaurante: Pagado → Preparando → Listo para recoger (recogida) | En camino (domicilio) → Entregado
RESTAURANT_TRANSITIONS = {"paid": ["processing", "cancelled"], "processing": ["ready", "shipped", "cancelled"], "ready": ["delivered"], "shipped": ["delivered"]}
STATUS_LABEL = {"pending_payment": "Pendiente de pago", "paid": "Pagado", "processing": "Preparando", "ready": "Listo para recoger", "shipped": "Enviado", "delivered": "Entregado", "cancelled": "Cancelado",
                "refunded": "Reembolsado", "partially_refunded": "Reembolso parcial", "disputed": "En disputa", "failed": "Pago rechazado", "expired": "Expirado", "ready_notice": "Aviso de listo", "courier_assigned": "Mensajero asignado"}
CHECKOUT_TTL_SECONDS = 3600  # un pago no completado expira a la hora (Stripe cierra la sesión y el pedido pasa a «Expirado»)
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
    pay_with: str = Field("stripe", pattern="^(stripe|octo_a)$")  # tarjeta por Stripe u Octo Oro (saldo real, 100 Oro = 1 US$)
    octo_b: int = Field(0, ge=0)  # Octo Plata como descuento parcial (hasta el % configurado del subtotal)


class CourierBody(BaseModel):
    courier_id: Optional[str] = None  # mensajero guardado en la tienda
    partner_id: Optional[str] = None  # empresa del catálogo común (admin)
    name: Optional[str] = Field(None, max_length=60)
    phone: Optional[str] = Field(None, max_length=30)
    note: Optional[str] = Field(None, max_length=200)
    mark_on_the_way: bool = False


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
        is_digital = (p.get("product_kind") or "physical") == "digital" and not is_rest
        # B-Mall: lo digital va en su propio grupo (se entrega por descarga/acceso, sin envío ni dirección)
        key = f"{sid}:{store['id']}" if is_rest else (f"{sid}:digital" if is_digital else sid)
        g = groups.setdefault(key, {"key": key, "seller_id": sid, "type": "restaurant" if is_rest else ("digital" if is_digital else "shop"), "store_id": store["id"] if is_rest else None, "items": [], "subtotal": 0.0, "shipping": 0.0,
                                    "can_ship": not is_rest and not is_digital, "can_chat": not is_rest and not is_digital, "currency": cur})
        pct = mall_fee_pct(fees, (store or {}).get("kind"), p.get("listing_type") or "product")
        line = {"product_id": p["id"], "title": p["title"], "image": (p.get("images") or [None])[0], "price": unit_price, "quantity": it["quantity"], "subtotal": round(unit_price * it["quantity"], 2),
                "stock": stock, "shipping_available": bool(p.get("shipping_available")) and not is_rest, "shipping_cost": float(p.get("shipping_cost") or 0), "chat_delivery": p.get("chat_delivery", True) and not is_rest,
                "variant_id": it.get("variant_id"), "variant": {"id": variant["id"], "name": variant.get("name"), "color": variant.get("color"), "size": variant.get("size")} if variant else None,
                "variant_label": (variant or {}).get("name"), "fulfillment": {"mode": p.get("delivery_mode") or "immediate", "preparation_days": p.get("preparation_days") if (p.get("delivery_mode") == "prepared") else None},
                "listing_type": p.get("listing_type") or "product", "product_kind": "digital" if is_digital else "physical",
                "digital_format": p.get("digital_format") if is_digital else None, "digital_access": p.get("digital_access") if is_digital else None, "digital_includes": p.get("digital_includes") if is_digital else None,
                "store_id": (store or {}).get("id"), "store_name": (store or {}).get("name"), "store_kind": (store or {}).get("kind"), "fee_pct": pct}
        g["items"].append(line)
        g["subtotal"] = round(g["subtotal"] + line["subtotal"], 2)
        if not is_rest and not is_digital:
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


async def _octo_cart(user_id: str, octo_b: int, base_minor: int, ship_minor: int, cur: str, pay_with: str) -> dict:
    """Descuento con Octo Plata en el carrito: tope = % configurado del subtotal (sin envío) y saldo del comprador; con tarjeta el resto debe cumplir el mínimo de Stripe."""
    cfg = await O.get_config()
    pct = float(cfg["marketplace_b_discount_pct"])
    bal = int(((await O._octo_wallet(user_id)).get("B")) or 0)
    if cur != "usd" or octo_b <= 0:
        return {"b": 0, "minor": 0, "max_b": 0, "pct": pct, "balance_b": bal}
    max_minor = int(base_minor * pct / 100)
    if pay_with == "stripe":
        max_minor = min(max_minor, max(0, base_minor + ship_minor - money.MIN_CHARGE.get(cur, 50)))
    max_b = min(O.prices_for_minor(max_minor, cfg)["B"], bal)
    b = min(int(octo_b), max_b)
    return {"b": b, "minor": O.b_to_minor(b, cfg) if b > 0 else 0, "max_b": max_b, "pct": pct, "balance_b": bal}


@router.get("/cart/summary")
async def cart_summary(current_user: User = Depends(get_current_user)):
    groups, problems, currency = await _cart_groups(current_user.id)
    fees = await money.get_fees()
    subtotal = round(sum(g["subtotal"] for g in groups), 2)
    cfg = await O.get_config()
    bal = await O.balances(current_user.id)
    base_minor = money.to_minor(subtotal, currency)
    octo = {"a_balance": bal["A"]["amount"], "a_usd": bal["A"]["usd"], "b_balance": bal["B"]["amount"], "b_pct": float(cfg["marketplace_b_discount_pct"]), "rate_b_per_a": float(cfg["rates"].get("b_per_a") or 1),
            "b_max": min(O.prices_for_minor(int(base_minor * float(cfg["marketplace_b_discount_pct"]) / 100), cfg)["B"], bal["B"]["amount"]) if currency == "usd" else 0, "a_enabled": currency == "usd"}
    return {"groups": groups, "problems": problems, "currency": currency, "carriers": CARRIERS, "bruno_fee_pct": fees["marketplace_pct"],
            "subtotal": subtotal, "items_count": sum(len(g["items"]) for g in groups), "octo": octo, "checkout_ttl_minutes": CHECKOUT_TTL_SECONDS // 60}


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
        elif g["type"] == "digital":
            mode, ship_minor = "digital", 0  # acceso digital: sin envío ni dirección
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
    ship_total = sum(c["shipping_minor"] for c in children)
    ob = await _octo_cart(current_user.id, body.octo_b, total_minor - ship_total, ship_total, cur, body.pay_with)
    charge = total_minor - ob["minor"]  # lo que paga el comprador (tarjeta u Oro); cada vendedor cobra el valor COMPLETO de su parte
    octo_a = body.pay_with == "octo_a"
    if octo_a and cur != "usd":
        raise HTTPException(status_code=400, detail="Octo Oro solo paga pedidos en USD")
    if not octo_a and charge < money.MIN_CHARGE.get(cur, 50):
        raise HTTPException(status_code=400, detail="Importe inferior al mínimo permitido")
    if ob["minor"] > 0:  # con descuento Plata el cobro va en una sola línea exacta
        n_items = sum(len(c["items"]) for c in children)
        line_items = [{"price_data": {"currency": cur, "unit_amount": charge, "product_data": {"name": f"Pedido B-MALL · {n_items} ítems · descuento Octo Plata aplicado"[:120]}}, "quantity": 1}]
    origin = body.origin_url.rstrip("/")
    ts = now_iso()
    session = None
    if octo_a:
        if (await O.balance_of(current_user.id, "A")) < charge:
            bal = await O.balance_of(current_user.id, "A")
            raise HTTPException(status_code=402, detail={"code": "octo_insufficient", "currency": "A", "balance": bal, "needed": charge, "message": f"Saldo de Octo Oro insuficiente: tienes {O.fmt(bal, 'A')} y necesitas {O.fmt(charge, 'A')}"})
    else:
        kwargs = dict(mode="payment", line_items=line_items, client_reference_id=order_id, expires_at=int(time.time()) + CHECKOUT_TTL_SECONDS,
                      success_url=f"{origin}/payment/success?session_id={{CHECKOUT_SESSION_ID}}&kind=marketplace_order&ref={order_id}",
                      cancel_url=f"{origin}/payment/cancel?kind=marketplace_order&ref={order_id}",
                      metadata={"ledger_id": order_id, "kind": "marketplace_order", "buyer_id": current_user.id},
                      payment_intent_data={"metadata": {"ledger_id": order_id, "kind": "marketplace_order"}, "transfer_group": order_id})
        # El cobro entra a BRUNO y cada vendedor recibe su neto en el libro (retirable): nunca cargo con destino directo, para no pagar dos veces.
        try:
            session = stripe.checkout.Session.create(locale=stripe_locale(), **kwargs, idempotency_key=f"mkt-{order_id}")
        except stripe.error.StripeError as e:
            raise money._stripe_unavailable(e)
    if ob["b"] > 0:  # Plata: con tarjeta se reserva (se quema al pagar o se devuelve si expira); con Oro se quema ya
        try:
            await O.spend(current_user.id, "B", ob["b"], idem=f"mkt_b_hold:{order_id}", kind="marketplace_discount_burn" if octo_a else "marketplace_discount_hold",
                          ref={"ledger_id": order_id, "minor": ob["minor"]}, note=f"Descuento Octo Plata · pedido {order_id[:8].upper()}")
        except O.InsufficientFunds as e:
            raise HTTPException(status_code=402, detail={"code": "octo_insufficient", "message": "Saldo de Octo Plata insuficiente", "currency": "B", "balance": e.balance, "needed": e.needed})
    pi = f"octo:{order_id}" if octo_a else None
    if octo_a:
        try:
            await O.spend(current_user.id, "A", charge, idem=f"mkt_order_a:{order_id}", kind="marketplace_pay", ref={"ledger_id": order_id, "order_id": order_id}, note=f"Compra en el B-MALL · pedido {order_id[:8].upper()}")
        except O.InsufficientFunds as e:
            if ob["b"] > 0:
                await O.credit(current_user.id, "B", ob["b"], idem=f"mkt_b_release:{order_id}", kind="marketplace_discount_release", ref={"ledger_id": order_id}, note="Descuento Octo Plata devuelto (pago no completado)")
            raise HTTPException(status_code=402, detail={"code": "octo_insufficient", "currency": "A", "balance": e.balance, "needed": e.needed, "message": f"Saldo de Octo Oro insuficiente: tienes {O.fmt(e.balance, 'A')} y necesitas {O.fmt(e.needed, 'A')}"})
    base = {"buyer_id": current_user.id, "currency": cur, "status": "initiated", "session_id": session.id if session else None, "payment_intent": None, "refunded_minor": 0, "disputed": False, "discount_minor": 0, "discount_code": None,
            "quantity": 1, "fee_pct": fees["marketplace_pct"], "created_at": ts, "updated_at": ts, "fee_snapshot": fees, "origin_url": origin, "paid_via": "octo_a" if octo_a else "stripe", "octo_b": ob["b"], "octo_b_minor": ob["minor"]}
    n_rest = sum(1 for c in children if c["order_type"] == "restaurant")
    parent = {**base, "id": order_id, "kind": "marketplace_order", "ref_id": order_id, "seller_id": None, "seller_account": None, "is_parent": True, "subtotal_minor": total_minor - ship_total,
              "shipping_minor": ship_total, "total_minor": charge, "value_total_minor": total_minor, "fee_minor": fee_total, "seller_net_minor": 0, "platform_revenue_minor": fee_total,
              "name": (f"Pedido B-MALL · {sum(len(c['items']) for c in children)} productos" if not n_rest else f"Pedido B-MALL · {sum(len(c['items']) for c in children)} ítems ({n_rest} restaurante{'s' if n_rest > 1 else ''})"),
              "split_mode": "ledger", "expires_at": (datetime.now(timezone.utc) + timedelta(seconds=CHECKOUT_TTL_SECONDS)).isoformat() if not octo_a else None,
              "meta": {"children": [c["id"] for c in children], "address": body.address.model_dump() if body.address else None, "store_ids": sorted({sid for c in children for sid in c["store_ids"]})}}
    await db.ledger_entries.insert_one(dict(parent))
    for c in children:
        await db.ledger_entries.insert_one({**base, **{k: c[k] for k in ("id", "seller_id", "seller_account", "subtotal_minor", "shipping_minor", "fee_minor", "fee_pct", "seller_net_minor", "total_minor", "name", "store_id", "store_ids")},
                                            "kind": "marketplace", "ref_id": order_id, "parent_id": order_id, "platform_revenue_minor": c["fee_minor"], "octo_b": 0, "octo_b_minor": 0,
                                            "meta": {"order_id": order_id, "items": c["items"], "delivery_mode": c["delivery_mode"], "order_type": c["order_type"], "store_id": c["store_id"]}})
        await db.marketplace_orders.insert_one({"id": c["id"], "order_id": order_id, "ledger_id": c["id"], "buyer_id": current_user.id, "seller_id": c["seller_id"], "items": c["items"], "currency": cur,
                                                "subtotal_minor": c["subtotal_minor"], "shipping_minor": c["shipping_minor"], "total_minor": c["total_minor"], "bruno_fee_minor": c["fee_minor"], "fee_pct": c["fee_pct"], "seller_net_minor": c["seller_net_minor"],
                                                "delivery_mode": c["delivery_mode"], "address": body.address.model_dump() if (body.address and c["delivery_mode"] in ("ship", "delivery")) else None,
                                                "order_type": c["order_type"], "store_id": c["store_id"], "store_ids": c["store_ids"], "store_name": c["store_name"], "fulfillment": c["fulfillment"],
                                                "status": "pending_payment", "history": [] if octo_a else [{"status": "pending_payment", "at": ts, "by": current_user.id}], "carrier": None, "tracking_number": None, "courier": None,
                                                "paid_in_bruno": True, "paid_via": base["paid_via"], "payment_octo_b": ob["b"], "payment_octo_b_minor": ob["minor"], "payment_charged_minor": charge, "payment_value_minor": total_minor, "payment_children": len(children),
                                                "created_at": ts, "updated_at": ts})
    out = {"order_id": order_id, "total": money.fmt_minor(total_minor, cur), "charged": money.fmt_minor(charge, cur), "currency": cur, "sellers": len(children), "pay_with": body.pay_with,
           "octo_b": {"applied_b": ob["b"], "applied": money.fmt_minor(ob["minor"], cur), "max_b": ob["max_b"], "pct": ob["pct"]}}
    if octo_a:
        entry = await db.ledger_entries.find_one_and_update({"id": order_id, "status": "initiated"}, {"$set": {"status": "paid", "paid_at": ts, "payment_intent": pi, "updated_at": ts}}, projection={"_id": 0}, return_document=True)
        await money._fulfil_marketplace_order(entry)
        asyncio.create_task(money._send_receipt(entry, quiet=True))
        bal = await O.balances(current_user.id)
        return {**out, "paid": True, "paid_via": "octo_a", "octo_a_spent": charge, "balances": {k: bal[k]["amount"] for k in ("A", "B", "C")}}
    return {**out, "checkout_url": session.url, "session_id": session.id, "expires_in_minutes": CHECKOUT_TTL_SECONDS // 60}


def _labels(o: dict) -> dict:
    return RESTAURANT_LABEL if o.get("order_type") == "restaurant" else STATUS_LABEL


def _order_out(o: dict) -> dict:
    cur = o["currency"]
    g = lambda k: int(o.get(k) or 0)  # noqa: E731 — pedidos antiguos de compra directa no traían todos los importes
    labels = _labels(o)
    return {**o, "items": o.get("items") or [], "history": o.get("history") or [], "status_label": labels.get(o["status"], o["status"]), "status_labels": labels, "order_type": o.get("order_type") or "shop",
            "next_statuses": (RESTAURANT_TRANSITIONS if o.get("order_type") == "restaurant" else SELLER_TRANSITIONS).get(o["status"], []), "subtotal": money.fmt_minor(g("subtotal_minor") or g("total_minor"), cur),
            "shipping": money.fmt_minor(g("shipping_minor"), cur), "total": money.fmt_minor(g("total_minor"), cur), "bruno_fee": money.fmt_minor(g("bruno_fee_minor"), cur),
            "seller_net": money.fmt_minor(g("seller_net_minor"), cur), "refunded": money.fmt_minor(g("refunded_minor"), cur), "verified_delivery": VD.view(o)}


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
    final_status = body.status
    if body.status == "cancelled" and o["status"] in ("paid", "processing"):
        # El vendedor cancela → reembolso completo al comprador por la vía oficial: Stripe (el estado final lo fija el webhook) u Octo Oro (inmediato → Reembolsado).
        res = await money.refund(money.RefundBody(ledger_id=o["ledger_id"], reason=body.note or "Cancelado por el vendedor"), current_user)
        if (res or {}).get("via") == "octo_a":
            final_status = "refunded"
    upd = {"status": final_status, "updated_at": now_iso()}
    if body.tracking_number is not None:
        upd["tracking_number"] = body.tracking_number
    if body.carrier is not None:
        upd["carrier"] = body.carrier
    ops = {"$set": upd}
    if final_status != "refunded":  # el reembolso con Octo ya dejó su propia línea en el historial
        ops["$push"] = {"history": {"status": final_status, "at": now_iso(), "by": current_user.id, "note": body.note}}
    await db.marketplace_orders.update_one({"id": order_id}, ops)
    # Entrega verificada: el dinero se libera al confirmar el comprador; «Enviado/Listo» arranca el plazo de 7 días; cancelar con reembolso cierra la retención
    if is_buyer and final_status == "delivered":
        await VD.release({**o, "status": "delivered"}, "buyer_confirmed", current_user.id)
    elif is_seller and final_status in ("shipped", "ready"):
        await VD.mark_shipped_legacy(o)
    elif final_status in ("refunded", "cancelled"):
        await VD.unhold_for_refund(o, "seller_cancelled")
    try:
        target = o["buyer_id"] if is_seller else o["seller_id"]
        notif = {"id": str(uuid.uuid4()), "user_id": target, "actor_id": current_user.id, "type": "order_status", "message": f"Pedido {order_id[:8].upper()} · {labels.get(final_status, final_status)}",
                 "from_user_id": current_user.id, "target_id": order_id, "target_type": "marketplace_order", "url": "/purchases" if is_seller else "/marketplace/my-products?tab=orders", "is_read": False, "created_at": now_iso()}
        await db.notifications.insert_one(dict(notif))
        from utils.notification_realtime import emit_notification_ws
        await emit_notification_ws(notif)
        from routers.push_notifications import send_push_notification, NotificationPayload
        await send_push_notification(target, NotificationPayload(title="Pedido actualizado", body=notif["message"], url=notif["url"], tag=f"order_{order_id}_{final_status}", data={"category": "order_updates"}))
    except Exception:
        pass
    return (await _with_people([await db.marketplace_orders.find_one({"id": order_id}, {"_id": 0})]))[0]


# ───────────── Entrega verificada (dinero retenido hasta «recibido») ─────────────
class EvidenceBody(BaseModel):
    photo_url: str = Field(min_length=8, max_length=600)
    note: Optional[str] = Field(default=None, max_length=300)


class ShipmentBody(BaseModel):
    carrier: Optional[str] = Field(default=None, max_length=60)
    tracking_number: Optional[str] = Field(default=None, max_length=80)
    guide_photo_url: Optional[str] = Field(default=None, max_length=600)


class ConfirmBody(BaseModel):
    ok: bool = True
    reason: Optional[str] = Field(default=None, max_length=600)
    photos: List[str] = Field(default_factory=list, max_length=3)


class ResolveBody(BaseModel):
    action: str = Field(pattern="^(release|refund)$")
    note: Optional[str] = Field(default=None, max_length=400)


@router.get("/verified-delivery/rules")
async def verified_delivery_rules():
    """Explicación pública del flujo (se muestra a comprador y vendedor antes de la compra)."""
    return {"rules": VD.RULES, "evidence_days": VD.EVIDENCE_DAYS, "confirm_days": VD.CONFIRM_DAYS, "reminders": list(VD.REMINDER_DAYS), "states": VD.STATES}


async def _vd_order(order_id: str) -> dict:
    o = await db.marketplace_orders.find_one({"id": order_id}, {"_id": 0})
    if not o:
        raise HTTPException(status_code=404, detail="Pedido no encontrado")
    if not VD.applies(o):
        raise HTTPException(status_code=400, detail="Este pedido no usa entrega verificada")
    return o


def _https_url(u: Optional[str]) -> Optional[str]:
    if u is None or u == "":
        return None
    if not str(u).startswith("https://"):
        raise HTTPException(status_code=400, detail="La foto debe ser un archivo subido a BRUNO (https)")
    return u


@router.post("/orders/{order_id}/evidence")
async def vd_evidence(order_id: str, body: EvidenceBody, current_user: User = Depends(get_current_user)):
    """Vendedor: foto del producto o del empaque (paso 1)."""
    o = await _vd_order(order_id)
    if o["seller_id"] != current_user.id:
        raise HTTPException(status_code=403, detail="Solo el vendedor puede subir la foto")
    if o["status"] not in ("paid", "processing"):
        raise HTTPException(status_code=400, detail="La foto se sube antes de enviar el pedido")
    await VD.submit_evidence(o, _https_url(body.photo_url), body.note, current_user.id)
    await VD.notify_buyer(o, f"El vendedor subió la foto de tu pedido {order_id[:8].upper()}: ya está en preparación.", f"vd_photo_{order_id}")
    return (await _with_people([await db.marketplace_orders.find_one({"id": order_id}, {"_id": 0})]))[0]


@router.post("/orders/{order_id}/shipment")
async def vd_shipment(order_id: str, body: ShipmentBody, current_user: User = Depends(get_current_user)):
    """Vendedor: guía del transportista con tracking (paso 2) → Enviado; arranca el plazo de 7 días del comprador."""
    o = await _vd_order(order_id)
    if o["seller_id"] != current_user.id:
        raise HTTPException(status_code=403, detail="Solo el vendedor puede registrar el envío")
    if o["status"] not in ("paid", "processing"):
        raise HTTPException(status_code=400, detail="Este pedido ya fue enviado o cerrado")
    if not (o.get("vd") or {}).get("evidence_photo"):
        raise HTTPException(status_code=400, detail={"code": "photo_first", "message": "Sube primero la foto del producto o empaque"})
    if o.get("delivery_mode") == "ship" and not (body.tracking_number or "").strip() and not body.guide_photo_url:
        raise HTTPException(status_code=400, detail={"code": "tracking_required", "message": "Indica el número de seguimiento o sube la foto de la guía"})
    await VD.submit_shipment(o, (body.carrier or "").strip() or None, (body.tracking_number or "").strip() or None, _https_url(body.guide_photo_url), current_user.id)
    await VD.notify_buyer(o, f"Tu pedido {order_id[:8].upper()} va en camino{(' · guía ' + body.tracking_number) if body.tracking_number else ''}. Al recibirlo confírmalo en Mis compras.", f"vd_ship_{order_id}")
    return (await _with_people([await db.marketplace_orders.find_one({"id": order_id}, {"_id": 0})]))[0]


@router.post("/orders/{order_id}/confirm")
async def vd_confirm(order_id: str, body: ConfirmBody, current_user: User = Depends(get_current_user)):
    """Comprador: «Recibido, todo bien» libera el dinero al instante; «Recibido con diferencia» abre disputa con el dinero retenido."""
    o = await _vd_order(order_id)
    if o["buyer_id"] != current_user.id:
        raise HTTPException(status_code=403, detail="Solo el comprador confirma la entrega")
    if o["status"] not in ("shipped", "ready", "processing"):
        raise HTTPException(status_code=400, detail="Este pedido todavía no fue enviado o ya está cerrado")
    if not body.ok and not (body.reason or "").strip():
        raise HTTPException(status_code=400, detail="Cuéntanos qué diferencia encontraste")
    res = await VD.buyer_confirm(o, body.ok, body.reason, [_https_url(p) for p in body.photos if p], current_user.id)
    if res == "delivered":
        await VD.notify_seller(o, f"El comprador confirmó el pedido {order_id[:8].upper()}: tu dinero ya está disponible en Mis ingresos.", f"vd_ok_{order_id}")
    else:
        await VD.notify_seller(o, f"El comprador abrió una disputa en el pedido {order_id[:8].upper()}: el dinero queda retenido hasta resolverla.", f"vd_dispute_{order_id}")
    return (await _with_people([await db.marketplace_orders.find_one({"id": order_id}, {"_id": 0})]))[0]


@router.post("/orders/{order_id}/cancel-no-evidence")
async def vd_cancel_no_evidence(order_id: str, current_user: User = Depends(get_current_user)):
    """Comprador: sin foto ni guía en 3 días → cancela con reembolso completo por la vía oficial (Stripe u Octo Oro)."""
    o = await _vd_order(order_id)
    if o["buyer_id"] != current_user.id:
        raise HTTPException(status_code=403, detail="Solo el comprador puede cancelar")
    if not VD.buyer_can_cancel(o):
        raise HTTPException(status_code=400, detail={"code": "not_yet", "message": "Podrás cancelar si el vendedor no sube foto ni guía en 3 días", "evidence_due_at": (o.get("vd") or {}).get("evidence_due_at")})
    seller = await db.users.find_one({"id": o["seller_id"]}, {"_id": 0})
    res = await money.refund(money.RefundBody(ledger_id=o["ledger_id"], reason="Sin foto ni guía en 3 días · cancelado por el comprador"), User(**seller) if seller else current_user)
    final = "refunded" if (res or {}).get("via") == "octo_a" else "cancelled"
    ts = now_iso()
    await db.marketplace_orders.update_one({"id": order_id}, {"$set": {"status": final, "updated_at": ts}, "$push": {"history": {"status": final, "at": ts, "by": current_user.id, "note": "Sin foto ni guía en 3 días"}}})
    await VD.unhold_for_refund(o, "buyer_cancelled_no_evidence")
    await VD.notify_seller(o, f"El comprador canceló el pedido {order_id[:8].upper()} (sin foto ni guía en 3 días). Se reembolsó el total.", f"vd_cancelled_{order_id}")
    return (await _with_people([await db.marketplace_orders.find_one({"id": order_id}, {"_id": 0})]))[0]


@router.post("/orders/{order_id}/dispute/resolve")
async def vd_resolve(order_id: str, body: ResolveBody, current_user: User = Depends(get_current_user)):
    """Admin: resuelve la disputa liberando el dinero al vendedor o reembolsando al comprador."""
    if not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Solo administradores")
    o = await _vd_order(order_id)
    if o["status"] != "disputed":
        raise HTTPException(status_code=400, detail="Este pedido no está en disputa")
    ts = now_iso()
    if body.action == "release":
        await db.marketplace_orders.update_one({"id": order_id}, {"$set": {"status": "delivered", "delivered_at": ts, "updated_at": ts, "vd.dispute.status": "resolved_release", "vd.dispute.note": body.note}, "$push": {"history": {"status": "delivered", "at": ts, "by": current_user.id, "note": body.note or "Disputa resuelta: se libera"}}})
        await VD.release({**o, "status": "delivered"}, "admin_release", current_user.id)
        await VD.notify_buyer(o, f"Disputa del pedido {order_id[:8].upper()} resuelta: el pago se liberó al vendedor.", f"vd_res_{order_id}")
    else:
        seller = await db.users.find_one({"id": o["seller_id"]}, {"_id": 0})
        res = await money.refund(money.RefundBody(ledger_id=o["ledger_id"], reason=body.note or "Disputa resuelta a favor del comprador"), User(**seller) if seller else current_user)
        final = "refunded" if (res or {}).get("via") == "octo_a" else "cancelled"
        await db.marketplace_orders.update_one({"id": order_id}, {"$set": {"status": final, "updated_at": ts, "vd.dispute.status": "resolved_refund", "vd.dispute.note": body.note}, "$push": {"history": {"status": final, "at": ts, "by": current_user.id, "note": body.note or "Disputa resuelta: reembolso"}}})
        await VD.unhold_for_refund(o, "admin_refund")
        await VD.notify_buyer(o, f"Disputa del pedido {order_id[:8].upper()} resuelta: se reembolsó el total.", f"vd_res_{order_id}")
    await VD.notify_seller(o, f"Disputa del pedido {order_id[:8].upper()} resuelta: {'dinero liberado' if body.action == 'release' else 'reembolso al comprador'}.", f"vd_res_s_{order_id}")
    return (await _with_people([await db.marketplace_orders.find_one({"id": order_id}, {"_id": 0})]))[0]


@router.get("/admin/disputes")
async def vd_disputes(current_user: User = Depends(get_current_user)):
    if not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Solo administradores")
    rows = await db.marketplace_orders.find({"status": "disputed"}, {"_id": 0}).sort("updated_at", -1).to_list(200)
    return {"orders": await _with_people(rows)}


async def _notify_buyer(o: dict, message: str, by: str, url: str = "/purchases?tab=orders", tag: str = "courier"):
    try:
        notif = {"id": str(uuid.uuid4()), "user_id": o["buyer_id"], "actor_id": by, "type": "order_status", "message": message, "from_user_id": by, "target_id": o["id"], "target_type": "marketplace_order",
                 "url": url, "is_read": False, "created_at": now_iso()}
        await db.notifications.insert_one(dict(notif))
        from utils.notification_realtime import emit_notification_ws
        await emit_notification_ws(notif)
        from routers.push_notifications import send_push_notification, NotificationPayload
        await send_push_notification(o["buyer_id"], NotificationPayload(title="Tu pedido", body=message[:140], url=url, tag=f"order_{o['id']}_{tag}", data={"category": "order_updates"}))
    except Exception:  # noqa: BLE001
        pass


@router.get("/couriers/mine")
async def my_couriers(current_user: User = Depends(get_current_user)):
    """Mensajeros disponibles para el vendedor: los guardados en sus tiendas + las empresas locales del catálogo común (admin)."""
    stores = await db.mall_stores.find({"owner_id": current_user.id, "status": "active"}, {"_id": 0, "id": 1, "name": 1, "couriers": 1}).to_list(20)
    own = [{**c, "store_id": s["id"], "store_name": s["name"]} for s in stores for c in (s.get("couriers") or [])]
    catalog = await db.mall_delivery_partners.find({"active": True, "type": "courier"}, {"_id": 0}).sort("name", 1).to_list(100)
    return {"store_couriers": own, "catalog": catalog}


@router.patch("/orders/{order_id}/courier")
async def assign_courier(order_id: str, body: CourierBody, current_user: User = Depends(get_current_user)):
    """La tienda asigna quién lleva el pedido (mensajero propio o empresa del catálogo) y el cliente recibe el aviso con nombre y teléfono."""
    o = await db.marketplace_orders.find_one({"id": order_id}, {"_id": 0})
    if not o or o["seller_id"] != current_user.id:
        raise HTTPException(status_code=404, detail="Pedido no encontrado")
    if o.get("delivery_mode") not in ("delivery", "ship"):
        raise HTTPException(status_code=400, detail="Este pedido no es a domicilio")
    if o["status"] not in ("paid", "processing", "shipped"):
        raise HTTPException(status_code=400, detail="Solo en pedidos pagados, en preparación o en camino")
    courier = None
    if body.courier_id:
        st = await db.mall_stores.find_one({"owner_id": current_user.id, "couriers.id": body.courier_id}, {"_id": 0, "couriers": 1})
        courier = next((c for c in (st or {}).get("couriers") or [] if c["id"] == body.courier_id), None)
        if not courier:
            raise HTTPException(status_code=404, detail="Mensajero no encontrado en tus tiendas")
    elif body.partner_id:
        p = await db.mall_delivery_partners.find_one({"id": body.partner_id, "active": True, "type": "courier"}, {"_id": 0})
        if not p:
            raise HTTPException(status_code=404, detail="Empresa de domicilios no disponible")
        courier = {"id": None, "name": p["name"], "phone": (body.phone or p.get("phone") or "").strip() or None, "partner_id": p["id"], "color": p.get("color"), "logo_url": p.get("logo_url")}
    else:
        name = (body.name or "").strip()
        if len(name) < 2:
            raise HTTPException(status_code=400, detail="Indica el nombre del mensajero o empresa")
        phone = (body.phone or "").strip()
        if phone and not M.PHONE_RX.match(phone):
            raise HTTPException(status_code=400, detail="Teléfono no válido")
        courier = {"id": None, "name": name[:60], "phone": phone or None, "partner_id": None}
    ts = now_iso()
    courier = {**courier, "assigned_at": ts, "note": (body.note or "").strip() or None}
    code = order_id[:8].upper()
    upd = {"courier": courier, "carrier": courier["name"], "updated_at": ts}
    hist = [{"status": "courier_assigned", "at": ts, "by": current_user.id, "note": f"{courier['name']}{' · ' + courier['phone'] if courier.get('phone') else ''}"}]
    if body.mark_on_the_way and o["status"] in ("paid", "processing"):
        upd["status"] = "shipped"
        hist.append({"status": "shipped", "at": ts, "by": current_user.id})
    await db.marketplace_orders.update_one({"id": order_id}, {"$set": upd, "$push": {"history": {"$each": hist}}})
    labels = _labels(o)
    msg = f"Pedido {code} · lo lleva {courier['name']}" + (f" · {courier['phone']}" if courier.get("phone") else "") + (f" · {labels['shipped']}" if upd.get("status") == "shipped" else "")
    await _notify_buyer(o, msg, current_user.id)
    return (await _with_people([await db.marketplace_orders.find_one({"id": order_id}, {"_id": 0})]))[0]


# Compatibilidad: versiones ya publicadas de la app llaman /api/orders/{id}/… para la entrega verificada.
legacy_orders_router = APIRouter(prefix="/orders", tags=["marketplace-orders"])


@legacy_orders_router.post("/{order_id}/evidence")
async def vd_evidence_legacy(order_id: str, body: EvidenceBody, current_user: User = Depends(get_current_user)):
    return await vd_evidence(order_id, body, current_user)


@legacy_orders_router.post("/{order_id}/shipment")
async def vd_shipment_legacy(order_id: str, body: ShipmentBody, current_user: User = Depends(get_current_user)):
    return await vd_shipment(order_id, body, current_user)


@legacy_orders_router.post("/{order_id}/confirm")
async def vd_confirm_legacy(order_id: str, body: ConfirmBody, current_user: User = Depends(get_current_user)):
    return await vd_confirm(order_id, body, current_user)


@legacy_orders_router.post("/{order_id}/cancel-no-evidence")
async def vd_cancel_no_evidence_legacy(order_id: str, current_user: User = Depends(get_current_user)):
    return await vd_cancel_no_evidence(order_id, current_user)
