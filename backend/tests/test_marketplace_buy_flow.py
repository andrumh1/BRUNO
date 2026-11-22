"""Marketplace: Comprar directo con variantes/entrega/suscripción, contacto con contexto, controles de dueño, carrito.
Run: cd /app/backend && python3 tests/test_marketplace_buy_flow.py"""
import asyncio, json, os, sys, time, uuid
import httpx, stripe
from dotenv import load_dotenv
from pymongo import MongoClient
load_dotenv("/app/backend/.env")
sys.path.insert(0, "/app/backend")
from utils.stripe_env import resolve_stripe_key  # noqa: E402
stripe.api_key = resolve_stripe_key()

API = open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].splitlines()[0].strip() + "/api"
PW = "Prueba1234!"
WH = os.environ["STRIPE_WEBHOOK_SECRET"]
mdb = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
results = []


def check(name, ok, info=""):
    results.append((name, ok)); print(("PASS " if ok else "FAIL ") + name + (f" — {info}" if info else ""))


def signed(payload: dict) -> dict:
    body = json.dumps(payload); ts = int(time.time())
    sig = stripe.WebhookSignature._compute_signature(f"{ts}.{body}", WH)
    return {"body": body, "headers": {"stripe-signature": f"t={ts},v1={sig}", "Content-Type": "application/json"}}


def ev(type_, obj):
    return {"id": "evt_test_" + uuid.uuid4().hex[:10], "object": "event", "type": type_, "created": int(time.time()), "data": {"object": obj}}


from datetime import date, timedelta
RDATE = (date.today() + timedelta(days=3)).isoformat()


async def main():
    async with httpx.AsyncClient(timeout=60) as c:
        async def login(email):
            r = await c.post(f"{API}/auth/login", json={"identifier": email, "password": PW}); return r.json()
        A, B = await login("testa.qa"), await login("testb.qa")
        tA, tB = A["access_token"], B["access_token"]; uA, uB = A["user"]["id"], B["user"]["id"]
        H = lambda t: {"Authorization": f"Bearer {t}"}
        bal0 = (await c.get(f"{API}/earnings/summary", headers=H(tB))).json()

        # ── 1. vendedor publica con 2 colores × 2 tallas, preparación 3 días ──
        body = {"title": "Camiseta QA variantes", "description": "Prueba de variantes", "price": 20, "currency": "USD", "category": "clothing", "images": ["https://picsum.photos/seed/qa/400"],
                "colors": ["Negro", "Blanco"], "sizes": ["M", "L"], "variants": [{"color": "Negro", "size": "M", "stock": 5}, {"color": "Blanco", "size": "L", "stock": 0}],
                "delivery_mode": "prepared", "preparation_days": 3, "chat_delivery": True, "stock": 10}
        r = await c.post(f"{API}/marketplace/products", json=body, headers=H(tB)); p = r.json(); pid = p.get("id")
        check("1 producto creado con 4 variantes (2×2)", r.status_code == 200 and len(p.get("variants") or []) == 4, str(p.get("variants"))[:160])
        ids = {v["id"]: v for v in p.get("variants") or []}
        check("1 variante Negro/M stock 5, Blanco/L stock 0, otras heredan", ids.get("negro|m", {}).get("stock") == 5 and ids.get("blanco|l", {}).get("stock") == 0 and ids.get("negro|l", {}).get("stock") is None)
        check("1 entrega con anticipación 3 días guardada", p.get("delivery_mode") == "prepared" and p.get("preparation_days") == 3)
        r = await c.post(f"{API}/marketplace/products", json={**body, "delivery_mode": "prepared", "preparation_days": None}, headers=H(tB))
        check("1 'prepared' sin días → 400", r.status_code == 400)
        r = await c.post(f"{API}/marketplace/products", json={**body, "title": "Taza QA acentos", "colors": ["Rojo", "Azul"], "sizes": ["Única"], "variants": [{"id": "rojo|unica", "color": "Rojo", "size": "Única", "stock": 3}]}, headers=H(tB)); acc = r.json()
        vv = {v["id"]: v for v in acc.get("variants") or []}
        check("1 acentos: id 'rojo|unica' (sin tilde) y stock 3 conservado", "rojo|unica" in vv and vv["rojo|unica"]["stock"] == 3 and vv["rojo|unica"]["name"] == "Rojo / Única", str(vv)[:160])
        await c.delete(f"{API}/marketplace/products/{acc.get('id')}", headers=H(tB))

        # ── 2. vista dueño vs comprador ──
        r = await c.get(f"{API}/marketplace/products/{pid}", headers=H(tB)); check("2 dueño ve is_owner=true", r.json().get("is_owner") is True)
        r = await c.get(f"{API}/marketplace/products/{pid}", headers=H(tA)); d = r.json(); check("2 comprador ve is_owner=false y username del vendedor", d.get("is_owner") is False and d.get("seller", {}).get("username"))
        async with httpx.AsyncClient(timeout=30) as anon:
            r = await anon.get(f"{API}/marketplace/products/{pid}"); check("2 anónimo NO ve productos de cuentas de prueba (candado anti-prueba)", r.status_code == 404)
        r = await c.post(f"{API}/money/quote", json={"kind": "marketplace", "ref_id": pid, "quantity": 1, "option": "negro|m", "origin_url": API}, headers=H(tB))
        check("2 dueño no puede comprar su producto (400 own_product)", r.status_code == 400 and (r.json().get("detail") or {}).get("code") == "own_product", r.text[:120])

        # ── 3. cotización: variante obligatoria, agotada, cantidad, 5 % ──
        r = await c.post(f"{API}/money/quote", json={"kind": "marketplace", "ref_id": pid, "quantity": 1, "origin_url": API}, headers=H(tA))
        check("3 sin variante → 400 variant_required", r.status_code == 400 and (r.json().get("detail") or {}).get("code") == "variant_required", r.text[:120])
        r = await c.post(f"{API}/money/quote", json={"kind": "marketplace", "ref_id": pid, "quantity": 1, "option": "blanco|l", "origin_url": API}, headers=H(tA))
        check("3 variante agotada → 400", r.status_code == 400 and "agotad" in r.text.lower(), r.text[:120])
        r = await c.post(f"{API}/money/quote", json={"kind": "marketplace", "ref_id": pid, "quantity": 6, "option": "negro|m", "origin_url": API}, headers=H(tA))
        check("3 cantidad > stock de variante → 400", r.status_code == 400 and "5" in r.text, r.text[:120])
        r = await c.post(f"{API}/money/quote", json={"kind": "marketplace", "ref_id": pid, "quantity": 2, "option": "negro|m", "origin_url": API}, headers=H(tA)); q = r.json()
        check("3 cotización 2×20 = 40, comisión 2.00 (5 %), vendedor asume Stripe", q.get("total") == 40.0 and q.get("bruno_fee") == 2.0 and q.get("bruno_fee_pct") == 5.0 and q.get("processor_fees_paid_by") == "seller", str(q)[:200])
        check("3 cotización trae variante, cantidad y preparación", (q.get("variant") or {}).get("id") == "negro|m" and q.get("quantity") == 2 and q.get("delivery_mode") == "prepared" and q.get("preparation_days") == 3)
        check("3 neto vendedor = 40 − 2 − tarifa Stripe estimada", abs(q["seller_net"] - (40 - 2 - q["stripe_fee_estimate"])) < 0.011, str(q.get("seller_net")))

        # ── 4. checkout real en Stripe (test) → webhook firmado → pedido + abono ──
        r = await c.post(f"{API}/money/checkout", json={"kind": "marketplace", "ref_id": pid, "quantity": 2, "option": "negro|m", "origin_url": API}, headers=H(tA)); co = r.json()
        check("4 checkout crea sesión de Stripe", r.status_code == 200 and co.get("checkout_url", "").startswith("https://checkout.stripe.com"), str(co)[:160])
        sid, lid = co.get("session_id"), co.get("ledger_id")
        s = signed(ev("checkout.session.completed", {"id": sid, "object": "checkout.session", "mode": "payment", "payment_status": "paid", "payment_intent": "pi_test_" + uuid.uuid4().hex[:8],
                                                      "shipping_details": None, "customer_details": {"email": "testa@brunoqa.com"}}))
        r = await c.post(f"{API}/stripe/webhook", content=s["body"], headers=s["headers"]); check("4 webhook aceptado", r.status_code == 200 and r.json()["status"] == "ok", r.text[:80])
        await asyncio.sleep(1.5)
        o = mdb.marketplace_orders.find_one({"ledger_id": lid}, {"_id": 0})
        check("4 pedido creado con variante Negro/M ×2 y preparación 3 días", bool(o) and o["items"][0]["variant"]["id"] == "negro|m" and o["items"][0]["quantity"] == 2 and o["fulfillment"]["preparation_days"] == 3 and o["fulfillment"]["ready_by"], str(o)[:200] if o else "sin pedido")
        check("4 pedido: importes completos (5 % = 200 minor)", o and o["total_minor"] == 4000 and o["bruno_fee_minor"] == 200 and o["status"] == "paid" and o["history"])
        pp = mdb.marketplace_products.find_one({"id": pid}, {"_id": 0})
        vs = {v["id"]: v for v in pp["variants"]}
        check("4 stock variante Negro/M 5→3 y general 10→8", vs["negro|m"]["stock"] == 3 and pp["stock"] == 8 and pp.get("sold_count") == 2, f"{vs['negro|m']['stock']} / {pp['stock']}")
        led = mdb.ledger.find_one({"user_id": uB, "ref.payment_intent": o["payment_intent"]}) if o else None
        check("4 abono al vendedor en el libro (neto = bruto − 5 % − Stripe)", bool(led) and led["gross_minor"] == 4000 and led["bruno_fee_minor"] == 200 and led["net_minor"] == 4000 - 200 - led["stripe_fee_minor"] and led["stripe_fee_minor"] > 0, str(led)[:200] if led else "sin abono")
        bal1 = (await c.get(f"{API}/earnings/summary", headers=H(tB))).json()
        tot = lambda b: round((b.get("available") or 0) + (b.get("on_hold") or b.get("pending") or 0), 2)
        check("4 saldo del vendedor sube en el neto", led and abs((tot(bal1) - tot(bal0)) - led["net_minor"] / 100) < 0.011, f"{tot(bal0)} → {tot(bal1)} (keys {list(bal1)[:6]})")
        r = await c.get(f"{API}/marketplace/orders/sales", headers=H(tB)); sales = r.json().get("orders", [])
        sale = next((x for x in sales if x.get("ledger_id") == lid), None)
        check("4 vendedor ve la venta con variante y neto", bool(sale) and sale["items"][0].get("variant_label") == "Negro / M" and sale["seller_net"] > 0 and sale["total"] == 40.0, str(sale)[:160] if sale else str(sales)[:120])
        check("4 neto del pedido = neto del libro (= cotización, tras tarifa Stripe)", bool(sale) and led and sale["seller_net_minor"] == led["net_minor"] and abs(sale["seller_net"] - q["seller_net"]) < 0.011, f"{sale and sale.get('seller_net')} vs quote {q.get('seller_net')}")
        r = await c.get(f"{API}/marketplace/orders/mine", headers=H(tA)); mine = r.json().get("orders", [])
        check("4 comprador ve su pedido", any(x.get("ledger_id") == lid for x in mine))
        r = await c.get(f"{API}/money/purchases", headers=H(tA)); check("4 compra en /money/purchases como pagada", any(x["id"] == lid and x["status"] == "paid" for x in r.json()))

        # ── 5. Contactar → chat con el vendedor con el producto como contexto ──
        r = await c.post(f"{API}/marketplace/products/{pid}/contact", headers=H(tA)); ct = r.json(); cid = ct.get("chat_id")
        check("5 contact devuelve chat con el vendedor", r.status_code == 200 and cid and ct.get("seller_id") == uB, r.text[:120])
        ch = mdb.chats.find_one({"id": cid}, {"_id": 0})
        check("5 chat directo entre comprador y vendedor", ch and set(ch.get("participants") or ch.get("participant_ids") or []) >= {uA, uB}, str(ch)[:160] if ch else "sin chat")
        msgs = list(mdb.messages.find({"chat_id": cid, "message_type": "product", "attachments.product_id": pid}, {"_id": 0}))
        check("5 mensaje de contexto con el producto", len(msgs) == 1 and msgs[0]["attachments"][0]["product_id"] == pid and msgs[0]["attachments"][0]["product_title"] == "Camiseta QA variantes", str(msgs)[:160])
        r = await c.post(f"{API}/marketplace/products/{pid}/contact", headers=H(tA))
        check("5 segundo contacto reutiliza el chat y no duplica la tarjeta", r.json().get("chat_id") == cid and mdb.messages.count_documents({"chat_id": cid, "message_type": "product", "attachments.product_id": pid}) == 1)
        r = await c.post(f"{API}/marketplace/products/{pid}/contact", headers=H(tB)); check("5 dueño no se contacta a sí mismo (400)", r.status_code == 400)
        r = await c.get(f"{API}/chats/{cid}/messages", headers=H(tB)); check("5 vendedor lee el mensaje de contexto", r.status_code == 200 and any(m.get("message_type") == "product" for m in (r.json() if isinstance(r.json(), list) else r.json().get("messages", []))), r.text[:100])

        # ── 6. carrito con variante ──
        r = await c.post(f"{API}/marketplace/cart/add", json={"product_id": pid, "quantity": 1}, headers=H(tA)); check("6 carrito sin variante → 400", r.status_code == 400)
        r = await c.post(f"{API}/marketplace/cart/add", json={"product_id": pid, "quantity": 1, "variant_id": "negro|m"}, headers=H(tA)); check("6 carrito con variante OK", r.status_code == 200, r.text[:100])
        r = await c.post(f"{API}/marketplace/cart/add", json={"product_id": pid, "quantity": 1, "variant_id": "negro|l"}, headers=H(tA))
        r = await c.get(f"{API}/marketplace/cart/summary", headers=H(tA)); cart = r.json(); items = [i for g in cart.get("groups", []) for i in g["items"]]
        check("6 dos líneas del mismo producto (variantes distintas) con etiqueta", len([i for i in items if i["product_id"] == pid]) == 2 and any(i.get("variant_label") == "Negro / M" for i in items), str(items)[:200])
        r = await c.put(f"{API}/marketplace/cart/{pid}", json={"quantity": 4, "variant_id": "negro|m"}, headers=H(tA)); check("6 cantidad > stock variante (3) → 400", r.status_code == 400, r.text[:80])
        r = await c.put(f"{API}/marketplace/cart/{pid}", json={"quantity": 2, "variant_id": "negro|m"}, headers=H(tA)); check("6 cambiar cantidad por variante", r.status_code == 200)
        r = await c.delete(f"{API}/marketplace/cart/{pid}", params={"variant_id": "negro|l"}, headers=H(tA))
        r = await c.get(f"{API}/marketplace/cart/summary", headers=H(tA)); items = [i for g in r.json().get("groups", []) for i in g["items"] if i["product_id"] == pid]
        check("6 quitar solo una variante deja la otra (cantidad 2)", len(items) == 1 and items[0]["variant_id"] == "negro|m" and items[0]["quantity"] == 2, str(items)[:160])
        await c.delete(f"{API}/marketplace/cart", headers=H(tA))

        # ── 7. controles del dueño: pausar, editar variantes, reactivar ──
        r = await c.put(f"{API}/marketplace/products/{pid}", json={"status": "paused"}, headers=H(tB)); check("7 dueño pausa", r.status_code == 200 and r.json().get("status") == "paused", r.text[:100])
        r = await c.post(f"{API}/money/quote", json={"kind": "marketplace", "ref_id": pid, "quantity": 1, "option": "negro|m", "origin_url": API}, headers=H(tA)); check("7 pausado no se puede comprar (404)", r.status_code == 404)
        r = await c.put(f"{API}/marketplace/products/{pid}", json={"status": "paused"}, headers=H(tA)); check("7 otro usuario no puede editar (403/404)", r.status_code in (403, 404))
        r = await c.put(f"{API}/marketplace/products/{pid}", json={"colors": ["Negro", "Blanco", "Rojo"], "status": "active"}, headers=H(tB)); e = r.json()
        check("7 editar colores regenera variantes (3×2=6) conservando stock Negro/M=3", len(e.get("variants") or []) == 6 and {v["id"]: v for v in e["variants"]}["negro|m"]["stock"] == 3 and e.get("status") == "active", str(e.get("variants"))[:160])

        # ── 8. suscripción: checkout en modo suscripción, alta y renovación acreditan al vendedor ──
        body2 = {"title": "Caja mensual QA", "description": "Suscripción", "price": 10, "currency": "USD", "category": "food", "images": ["https://picsum.photos/seed/sub/400"], "sale_type": "subscription", "subscription_interval": "month", "chat_delivery": True, "stock": 100, "condition": "new", "shipping_available": False}
        r = await c.post(f"{API}/marketplace/products", json=body2, headers=H(tB)); sp = r.json(); spid = sp.get("id")
        check("8 producto por suscripción mensual", r.status_code == 200 and sp.get("sale_type") == "subscription" and sp.get("subscription_interval") == "month", r.text[:120])
        r = await c.post(f"{API}/marketplace/cart/add", json={"product_id": spid, "quantity": 1}, headers=H(tA)); check("8 suscripción no va al carrito (400)", r.status_code == 400)
        r = await c.post(f"{API}/money/quote", json={"kind": "marketplace", "ref_id": spid, "quantity": 1, "origin_url": API}, headers=H(tA)); q2 = r.json()
        check("8 cotización indica suscripción mensual, 10.00, comisión 0.50", q2.get("sale_type") == "subscription" and q2.get("subscription_interval") == "month" and q2.get("total") == 10.0 and q2.get("bruno_fee") == 0.5, str(q2)[:160])
        r = await c.post(f"{API}/money/checkout", json={"kind": "marketplace", "ref_id": spid, "quantity": 1, "origin_url": API}, headers=H(tA)); co2 = r.json()
        check("8 checkout de suscripción crea sesión Stripe", r.status_code == 200 and co2.get("checkout_url", "").startswith("https://checkout.stripe.com"), str(co2)[:160])
        try:
            sess = stripe.checkout.Session.retrieve(co2["session_id"]); check("8 sesión Stripe en modo 'subscription'", sess.get("mode") == "subscription", sess.get("mode"))
        except Exception as ex:
            check("8 sesión Stripe en modo 'subscription'", False, str(ex)[:100])
        sub_id, inv1, inv2 = "sub_test_" + uuid.uuid4().hex[:8], "in_test_" + uuid.uuid4().hex[:8], "in_test_" + uuid.uuid4().hex[:8]
        s = signed(ev("checkout.session.completed", {"id": co2["session_id"], "object": "checkout.session", "mode": "subscription", "payment_status": "paid", "payment_intent": None, "subscription": sub_id, "invoice": inv1}))
        r = await c.post(f"{API}/stripe/webhook", content=s["body"], headers=s["headers"]); await asyncio.sleep(1.5)
        o2 = mdb.marketplace_orders.find_one({"ledger_id": co2["ledger_id"]}, {"_id": 0})
        check("8 alta: pedido de suscripción pagado y ligado a la suscripción", bool(o2) and o2["status"] == "paid" and o2["sale_type"] == "subscription" and o2["subscription_id"] == sub_id, str(o2)[:160] if o2 else "sin pedido")
        led2 = mdb.ledger.find_one({"user_id": uB, "ref.payment_intent": f"in:{inv1}"}); check("8 alta acredita al vendedor (bruto 1000, comisión 50)", bool(led2) and led2["gross_minor"] == 1000 and led2["bruno_fee_minor"] == 50, str(led2)[:120] if led2 else "sin abono")
        s = signed(ev("invoice.paid", {"id": inv2, "object": "invoice", "billing_reason": "subscription_cycle", "subscription": sub_id, "amount_paid": 1000, "currency": "usd"}))
        r = await c.post(f"{API}/stripe/webhook", content=s["body"], headers=s["headers"]); await asyncio.sleep(1.5)
        ren = mdb.marketplace_orders.find_one({"subscription_id": sub_id, "billing_reason": "subscription_cycle"}, {"_id": 0})
        led3 = mdb.ledger.find_one({"user_id": uB, "ref.payment_intent": f"in:{inv2}"})
        check("8 renovación: nuevo pedido + nuevo abono al vendedor", bool(ren) and bool(led3) and led3["net_minor"] > 0, f"{bool(ren)} {bool(led3)}")
        r = await c.post(f"{API}/stripe/webhook", content=s["body"], headers=s["headers"]); check("8 renovación duplicada ignorada", r.json().get("status") == "duplicate")
        check("8 renovación idempotente por factura", mdb.ledger.count_documents({"user_id": uB, "ref.payment_intent": f"in:{inv2}"}) == 1)
        s = signed(ev("customer.subscription.deleted", {"id": sub_id, "object": "subscription", "status": "canceled"}))
        await c.post(f"{API}/stripe/webhook", content=s["body"], headers=s["headers"])
        check("8 cancelación marca los pedidos", mdb.marketplace_orders.count_documents({"subscription_id": sub_id, "subscription_status": "canceled"}) == 2)

        # ── 9. respuesta rápida del vendedor: «listo el …» → chat + estado ──
        r = await c.post(f"{API}/marketplace/orders/{o['id']}/notify-ready", json={"ready_at": RDATE, "note": "Te escribo cuando salga."}, headers=H(tA)); check("9 comprador no puede avisar (404)", r.status_code == 404)
        r = await c.post(f"{API}/marketplace/orders/{o['id']}/notify-ready", json={"ready_at": RDATE, "note": "Te escribo cuando salga."}, headers=H(tB)); rd = r.json()
        check("9 vendedor avisa fecha: pedido pasa a 'Preparando', ready_at guardado, chat devuelto", r.status_code == 200 and rd.get("status") == "processing" and (rd.get("ready_at") or "").startswith(RDATE) and rd.get("chat_id") == cid and any(h["status"] == "ready_notice" for h in rd["history"]), r.text[:200])
        msg = mdb.messages.find_one({"chat_id": cid, "sender_id": uB, "content": {"$regex": "estará listo el 19/11/2026"}})
        check("9 mensaje en el chat comprador↔vendedor con variante y nota", bool(msg) and "Negro / M" in msg["content"] and "Te escribo cuando salga." in msg["content"], (msg or {}).get("content", "sin mensaje")[:160])
        check("9 notificación al comprador enlaza al chat", mdb.notifications.find_one({"user_id": uA, "target_id": o["id"], "url": f"/chat/{cid}"}) is not None)
        check("9 ready_date de día civil y ready_now=False", rd.get("ready_date") == RDATE and rd.get("ready_now") is False)
        r = await c.post(f"{API}/marketplace/orders/{o['id']}/notify-ready", json={"ready_at": "2020-01-01"}, headers=H(tB)); check("9 fecha pasada → 400", r.status_code == 400)
        r = await c.post(f"{API}/marketplace/orders/{o['id']}/notify-ready", json={}, headers=H(tB)); rd2 = r.json()
        check("9 'ya está listo' marca ready_now", rd2.get("ready_now") is True)
        check("9 'ya está listo' (sin fecha) también se envía", r.status_code == 200 and mdb.messages.find_one({"chat_id": cid, "sender_id": uB, "content": {"$regex": "ya está listo para entregarse"}}) is not None, r.text[:120])
        r = await c.get(f"{API}/marketplace/orders/mine", headers=H(tA)); mo = next((x for x in r.json()["orders"] if x["id"] == o["id"]), {})
        check("9 comprador ve ready_at en su pedido", bool(mo.get("ready_at")) and mo.get("status") == "processing")
        r = await c.get(f"{API}/marketplace/products?limit=50", headers=H(tA)); lst = r.json(); lp = next((x for x in (lst.get("products") if isinstance(lst, dict) else lst) if x["id"] == pid), None)
        check("9 el listado trae colores/tallas/variantes/entrega para los chips", bool(lp) and lp.get("colors") == ["Negro", "Blanco", "Rojo"] and lp.get("sizes") == ["M", "L"] and lp.get("delivery_mode") == "prepared", str(lp and {k: lp.get(k) for k in ('colors', 'sizes', 'delivery_mode')}))

        # ── 10. suscripciones del comprador: listado y cancelación (suscripción REAL en Stripe test) ──
        try:
            cust = stripe.Customer.create(email="testa@brunoqa.com", payment_method="pm_card_visa", invoice_settings={"default_payment_method": "pm_card_visa"})
            prod = stripe.Product.create(name="Caja mensual QA (test)")
            real = stripe.Subscription.create(customer=cust.id, items=[{"price_data": {"currency": "usd", "unit_amount": 1000, "recurring": {"interval": "month"}, "product": prod.id}}], metadata={"ledger_id": "qa"})
            real_id = real.id
        except Exception as ex:
            real_id = None; check("10 suscripción real creada en Stripe test", False, str(ex)[:120])
        if real_id:
            r = await c.post(f"{API}/money/checkout", json={"kind": "marketplace", "ref_id": spid, "quantity": 1, "origin_url": API}, headers=H(tA)); co3 = r.json()
            s = signed(ev("checkout.session.completed", {"id": co3["session_id"], "object": "checkout.session", "mode": "subscription", "payment_status": "paid", "payment_intent": None, "subscription": real_id, "invoice": real.get("latest_invoice")}))
            await c.post(f"{API}/stripe/webhook", content=s["body"], headers=s["headers"]); await asyncio.sleep(1.5)
            r = await c.get(f"{API}/money/subscriptions", headers=H(tA)); subs = r.json(); mine_sub = next((x for x in subs if x["subscription_id"] == real_id), None)
            check("10 listado de suscripciones del comprador: activa, mensual, 10.00, vendedor", bool(mine_sub) and mine_sub["status"] == "active" and mine_sub["interval"] == "month" and mine_sub["amount"] == 10.0 and mine_sub["seller"]["id"] == uB and mine_sub["name"] == "Caja mensual QA", str(mine_sub)[:200])
            fake = next((x for x in subs if x["subscription_id"] == sub_id), None)
            check("10 la suscripción cancelada (webhook) aparece como 'canceled'", bool(fake) and fake["status"] == "canceled" and fake["renewals"] == 1, str(fake and (fake['status'], fake['renewals'])))
            r = await c.post(f"{API}/money/subscriptions/{real_id}/cancel", headers=H(tB)); check("10 otro usuario no puede cancelarla (404)", r.status_code == 404)
            r = await c.post(f"{API}/money/subscriptions/{real_id}/cancel", headers=H(tA)); cr = r.json()
            check("10 cancelar → cancel_at_period_end con fecha", r.status_code == 200 and cr.get("status") == "cancel_at_period_end" and cr.get("cancel_at"), r.text[:160])
            try:
                st = stripe.Subscription.retrieve(real_id); check("10 Stripe confirma cancel_at_period_end=True", st.get("cancel_at_period_end") is True, str(st.get("cancel_at_period_end")))
            except Exception as ex:
                check("10 Stripe confirma cancel_at_period_end=True", False, str(ex)[:100])
            r = await c.post(f"{API}/money/subscriptions/{real_id}/cancel", headers=H(tA)); check("10 segunda cancelación → 400", r.status_code == 400)
            r = await c.get(f"{API}/money/subscriptions", headers=H(tA)); mine_sub = next((x for x in r.json() if x["subscription_id"] == real_id), {})
            check("10 listado refleja la cancelación", mine_sub.get("status") == "cancel_at_period_end")
            check("10 el vendedor recibe notificación de la cancelación", mdb.notifications.find_one({"user_id": uB, "message": {"$regex": "Suscripción cancelada"}}) is not None)
            s = signed(ev("customer.subscription.updated", {"id": real_id, "object": "subscription", "status": "active", "cancel_at_period_end": False, "items": {"data": [{"current_period_end": int(time.time()) + 86400}]}}))
            await c.post(f"{API}/stripe/webhook", content=s["body"], headers=s["headers"])
            r = await c.get(f"{API}/money/subscriptions", headers=H(tA)); mine_sub = next((x for x in r.json() if x["subscription_id"] == real_id), {})
            check("10 webhook subscription.updated (reanudada en Stripe) → vuelve a 'active'", mine_sub.get("status") == "active", mine_sub.get("status"))
            try:
                stripe.Subscription.cancel(real_id); stripe.Customer.delete(cust.id)
            except Exception:
                pass

        # ── 11. limpieza (productos QA) ──
        for x in (pid, spid):
            await c.delete(f"{API}/marketplace/products/{x}", headers=H(tB))
    failed = [n for n, ok in results if not ok]
    print(f"\n{len(results) - len(failed)}/{len(results)} passed")
    if failed:
        print("FAILED:", failed); sys.exit(1)

asyncio.run(main())
