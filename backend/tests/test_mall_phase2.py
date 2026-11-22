"""Pruebas de aceptación MALL · FASE 2 (dinero): comisión por tipo de tienda, pedidos de restaurante (domicilio por zona / recogida, cerrado, pedido mínimo),
pago único en Stripe → reparto al dueño, ventas por tienda, reseñas de compradores, fechas especiales y avisos a seguidores.
Ejecutar: cd /app/backend && python3 tests/test_mall_phase2.py"""
import asyncio
import json
import os
import sys
import time
import uuid
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import httpx
import stripe
from dotenv import load_dotenv
from pymongo import MongoClient

load_dotenv("/app/backend/.env")
sys.path.insert(0, "/app/backend")
from utils.stripe_env import resolve_stripe_key  # noqa: E402
from services.financial import mall_fee_pct  # noqa: E402

stripe.api_key = resolve_stripe_key()
API = open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].splitlines()[0].strip() + "/api"
PW = "Prueba1234!"
WH = os.environ["STRIPE_WEBHOOK_SECRET"]
mdb = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
TS = int(time.time())
IMG = "https://res.cloudinary.com/demo/image/upload/sample.jpg"
results = []


def check(name, ok, info=""):
    results.append((name, bool(ok))); print(("PASS " if ok else "FAIL ") + name + (f" — {info}" if (info and not ok) else ""))


def signed(payload: dict) -> dict:
    body = json.dumps(payload); ts = int(time.time())
    sig = stripe.WebhookSignature._compute_signature(f"{ts}.{body}", WH)
    return {"body": body, "headers": {"stripe-signature": f"t={ts},v1={sig}", "Content-Type": "application/json"}}


def ev(type_, obj):
    return {"id": "evt_test_" + uuid.uuid4().hex[:10], "object": "event", "type": type_, "created": int(time.time()), "data": {"object": obj}}


ALL_DAY = {d: [{"open": "00:00", "close": "23:59"}] for d in ("mon", "tue", "wed", "thu", "fri", "sat", "sun")}


async def main():
    async with httpx.AsyncClient(timeout=60) as c:
        async def login(ident):
            r = await c.post(f"{API}/auth/login", json={"identifier": ident, "password": PW}); return r.json()
        A, B, C, V = await login("testa.qa"), await login("testb.qa"), await login("testc.admin"), await login("vitrinac1795379595")
        tA, tB, tC, tV = A["access_token"], B["access_token"], C["access_token"], V["access_token"]; uA, uB = A["user"]["id"], B["user"]["id"]
        H = lambda t: {"Authorization": f"Bearer {t}"}  # noqa: E731

        # ── 1. comisión por tipo de tienda (admin) ──
        r = await c.put(f"{API}/money/admin/fees", json={"mall_restaurant_pct": 8, "mall_products_pct": 3, "note": "QA fase 2"}, headers=H(tC))
        check("1 admin fija comisión restaurantes 8 % y tiendas de productos 3 %", r.status_code == 200 and r.json()["fees"]["mall_restaurant_pct"] == 8 and r.json()["fees"]["mall_products_pct"] == 3, r.text[:200])
        fees = (await c.get(f"{API}/money/config")).json()["fees"]
        check("1 /money/config expone las 4 comisiones del MALL", all(k in fees for k in ("mall_products_pct", "mall_services_pct", "mall_rentals_pct", "mall_restaurant_pct")))
        check("1 helper: restaurante→8, tienda de productos→3, servicio sin tienda→mall_services, producto suelto→marketplace", mall_fee_pct(fees, "restaurant") == 8 and mall_fee_pct(fees, "products") == 3 and mall_fee_pct(fees, None, "service") == fees["mall_services_pct"] and mall_fee_pct(fees, None, "product") == fees["marketplace_pct"])
        check("1 no-admin no puede cambiar comisiones → 403", (await c.put(f"{API}/money/admin/fees", json={"mall_restaurant_pct": 1}, headers=H(tB))).status_code == 403)

        # tiendas QA antiguas del vendedor → eliminadas (soft) para no chocar con el tope de 10 tiendas por usuario; se conservan las 2 más recientes
        old = list(mdb.mall_stores.find({"owner_id": uB, "status": {"$ne": "deleted"}, "name": {"$regex": "Cocina QA "}}, {"_id": 0, "id": 1}).sort("created_at", -1).skip(2))
        if old:
            mdb.mall_stores.update_many({"id": {"$in": [o["id"] for o in old]}}, {"$set": {"status": "deleted", "deleted_at": datetime.now(timezone.utc).isoformat(), "deleted_reason": "qa_cleanup"}})
        # ── 2. restaurante de testb (vendedor con cobros activos) ──
        tz = ZoneInfo("America/Bogota")
        tomorrow = (datetime.now(tz) + timedelta(days=1)).date().isoformat()
        today = datetime.now(tz).date().isoformat()
        rest = {"name": f"Cocina QA {TS}", "handle": f"cocina.qa{TS}", "kind": "restaurant", "category": "food", "cuisine": "colombiana", "logo_url": IMG, "location_city": "Bogotá", "location_country": "Colombia",
                "address": "Cra 7 # 45-10", "hours": ALL_DAY, "timezone": "America/Bogota", "delivery_enabled": True, "pickup_enabled": True,
                "delivery_zones": [{"id": "norte", "name": "Norte", "fee": 3, "min_order": 15}, {"id": "sur", "name": "Sur", "fee": 0, "min_order": 50}],
                "special_hours": [{"date": tomorrow, "closed": True, "note": "Festivo"}],
                "external_links": [{"partner_id": "uber_eats", "url": "https://www.ubereats.com/co/store/cocina-qa"}]}
        r = await c.post(f"{API}/mall/stores", json=rest, headers=H(tB)); st = r.json()
        check("2 restaurante creado con zonas, recogida, fecha especial y enlace Uber Eats", r.status_code == 201, r.text[:200])
        SID = st["id"]
        if st.get("status") != "active":  # tienda adicional del vendedor QA: la activamos para la prueba (en producción pasa por el pago de $20)
            mdb.mall_stores.update_one({"id": SID}, {"$set": {"status": "active"}})
        st = (await c.get(f"{API}/mall/stores/{SID}", headers=H(tB))).json()
        check("2 enlace externo resuelto desde el catálogo (nombre Uber Eats + color)", st["external_links"][0]["name"] == "Uber Eats" and st["external_links"][0]["partner_id"] == "uber_eats" and st["external_links"][0]["color"], str(st["external_links"])[:160])
        check("2 fecha especial guardada (mañana cerrado) y hoy ABIERTO", st["special_hours"][0]["date"] == tomorrow and st["special_hours"][0]["closed"] is True and st["is_open"] is True and st["pickup_enabled"] is True)
        check("2 plataforma inexistente → 400", (await c.post(f"{API}/mall/stores", json={**rest, "name": "Prueba x", "handle": f"x{TS}", "external_links": [{"partner_id": "nope", "url": "https://a.co"}]}, headers=H(tB))).status_code == 400)
        check("2 sin domicilio ni recogida → 400", (await c.post(f"{API}/mall/stores", json={**rest, "name": "Prueba y", "handle": f"y{TS}", "delivery_enabled": False, "pickup_enabled": False, "delivery_zones": []}, headers=H(tB))).status_code == 400)
        check("2 fecha especial mal formada → 400", (await c.post(f"{API}/mall/stores", json={**rest, "name": "Prueba z", "handle": f"z{TS}", "special_hours": [{"date": "2026-13-40", "closed": True}]}, headers=H(tB))).status_code == 400)
        partners = (await c.get(f"{API}/mall/delivery-partners")).json()["partners"]
        check("2 catálogo público de plataformas (Uber Eats, Rappi, DiDi Food…)", {"uber_eats", "rappi", "didi_food"} <= {p["id"] for p in partners})

        # platos
        d1 = (await c.post(f"{API}/marketplace/products", json={"title": f"Bandeja QA {TS}", "description": "Plato fuerte", "price": 10, "category": "food", "listing_type": "dish", "prep_minutes": 20, "images": [IMG], "store_id": SID}, headers=H(tB))).json()
        d2 = (await c.post(f"{API}/marketplace/products", json={"title": f"Jugo QA {TS}", "description": "Natural", "price": 7, "category": "food", "listing_type": "dish", "prep_minutes": 5, "images": [IMG], "store_id": SID}, headers=H(tB))).json()
        check("2 dos platos publicados en el restaurante", d1.get("id") and d2.get("id") and d1.get("store_id") == SID, str(d1)[:160])

        # ── 3. carrito y validaciones de pedido ──
        await c.delete(f"{API}/marketplace/cart", headers=H(tA))
        mdb.shopping_carts.delete_one({"user_id": uA})
        r1 = await c.post(f"{API}/marketplace/cart/add", json={"product_id": d1["id"], "quantity": 2}, headers=H(tA))
        r2 = await c.post(f"{API}/marketplace/cart/add", json={"product_id": d2["id"], "quantity": 1}, headers=H(tA))
        check("3 cliente agrega 2 bandejas + 1 jugo", r1.status_code == 200 and r2.status_code == 200, r1.text[:100] + r2.text[:100])
        summ = (await c.get(f"{API}/marketplace/cart/summary", headers=H(tA))).json()
        g = next((x for x in summ["groups"] if x.get("store_id") == SID), None)
        check("3 el carrito agrupa por RESTAURANTE con zonas, recogida, abierto y comisión 8 %", g and g["type"] == "restaurant" and g["key"] == f"{uB}:{SID}" and g["store"]["pickup_enabled"] and len(g["store"]["delivery_zones"]) == 2 and g["store"]["is_open"] is True and g["fee_pct"] == 8.0 and g["subtotal"] == 27.0, str(g)[:300])
        check("3 el grupo trae «Pedir también en» Uber Eats", g and g["store"]["external_links"][0]["name"] == "Uber Eats")
        addr = {"name": "Ana QA", "phone": "+57 300 000 0000", "line1": "Calle 1 # 2-3", "city": "Bogotá", "country": "CO"}
        key = g["key"]
        r = await c.post(f"{API}/marketplace/checkout", json={"origin_url": API, "delivery": {key: "delivery"}, "address": addr}, headers=H(tA))
        check("3 domicilio sin zona → 400 zone_required", r.status_code == 400 and (r.json().get("detail") or {}).get("code") == "zone_required", r.text[:160])
        r = await c.post(f"{API}/marketplace/checkout", json={"origin_url": API, "delivery": {key: "delivery:sur"}, "address": addr}, headers=H(tA))
        check("3 zona Sur con pedido mínimo 50 > 27 → 400 min_order", r.status_code == 400 and (r.json().get("detail") or {}).get("code") == "min_order", r.text[:160])
        r = await c.post(f"{API}/marketplace/checkout", json={"origin_url": API, "delivery": {key: "delivery:norte"}, "address": None}, headers=H(tA))
        check("3 domicilio sin dirección → 400", r.status_code == 400, r.text[:120])
        # cerrado hoy por fecha especial → no acepta pedidos
        mdb.mall_stores.update_one({"id": SID}, {"$set": {"special_hours": [{"date": today, "closed": True, "ranges": [], "note": "Inventario"}]}})
        sc = (await c.get(f"{API}/mall/stores/{SID}", headers=H(tB))).json()
        check("4 fecha especial HOY cerrado → is_open false y special_today", sc["is_open"] is False and (sc.get("special_today") or {}).get("closed") is True, str(sc.get("special_today")))
        r = await c.post(f"{API}/marketplace/cart/add", json={"product_id": d2["id"], "quantity": 1}, headers=H(tA))
        check("4 agregar plato con el restaurante cerrado → 400 store_closed", r.status_code == 400 and (r.json().get("detail") or {}).get("code") == "store_closed", r.text[:140])
        r = await c.post(f"{API}/marketplace/checkout", json={"origin_url": API, "delivery": {key: "pickup"}}, headers=H(tA))
        check("4 checkout con el restaurante cerrado → 400 store_closed", r.status_code == 400 and (r.json().get("detail") or {}).get("code") == "store_closed", r.text[:140])
        summ2 = (await c.get(f"{API}/marketplace/cart/summary", headers=H(tA))).json()
        check("4 el carrito avisa (problema suave) que está cerrado", any(p.get("issue") == "store_closed" and p.get("soft") for p in summ2["problems"]))
        # horario especial hoy 00:00-23:59 → abierto de nuevo (manda sobre el semanal)
        mdb.mall_stores.update_one({"id": SID}, {"$set": {"special_hours": [{"date": today, "closed": False, "ranges": [{"open": "00:00", "close": "23:59"}], "note": "Horario extendido"}]}})
        check("4 horario especial hoy 00:00–23:59 → ABIERTO", (await c.get(f"{API}/mall/stores/{SID}", headers=H(tB))).json()["is_open"] is True)

        # ── 5. checkout real (domicilio Norte: +3, mínimo 15) → Stripe → webhook → pedido pagado y reparto ──
        r = await c.post(f"{API}/marketplace/checkout", json={"origin_url": API, "delivery": {key: "delivery:norte"}, "address": addr}, headers=H(tA)); co = r.json()
        check("5 checkout crea sesión Stripe (total 27 + 3 domicilio = 30)", r.status_code == 200 and co.get("checkout_url", "").startswith("https://checkout.stripe.com") and co.get("total") == 30.0, str(co)[:200])
        order = mdb.marketplace_orders.find_one({"order_id": co.get("order_id")}, {"_id": 0})
        check("5 pedido de restaurante: tipo, tienda, zona Norte, domicilio 300, comisión 8 % de 2700 = 216", order and order["order_type"] == "restaurant" and order["store_id"] == SID and order["fulfillment"]["zone"]["id"] == "norte" and order["shipping_minor"] == 300 and order["bruno_fee_minor"] == 216 and order["fee_pct"] == 8.0 and order["seller_net_minor"] == 2700 - 216 + 300, str(order)[:300] if order else "sin pedido")
        pi = "pi_test_" + uuid.uuid4().hex[:8]
        s = signed(ev("checkout.session.completed", {"id": co["session_id"], "object": "checkout.session", "mode": "payment", "payment_status": "paid", "payment_intent": pi, "shipping_details": None, "customer_details": {"email": "testa@brunoqa.com"}}))
        r = await c.post(f"{API}/stripe/webhook", content=s["body"], headers=s["headers"]); check("5 webhook de pago aceptado", r.status_code == 200, r.text[:100])
        await asyncio.sleep(1.5)
        order = mdb.marketplace_orders.find_one({"id": order["id"]}, {"_id": 0})
        check("5 pedido PAGADO (estado Recibido para el restaurante)", order["status"] == "paid")
        led = mdb.ledger.find_one({"user_id": uB, "ref.payment_intent": pi})
        check("5 abono al dueño del restaurante en el libro: bruto 3000, comisión exacta 216, neto = 3000 − 216 − Stripe", bool(led) and led["gross_minor"] == 3000 and led["bruno_fee_minor"] == 216 and led["net_minor"] == 3000 - 216 - led["stripe_fee_minor"], str({k: led.get(k) for k in ("gross_minor", "bruno_fee_minor", "net_minor", "stripe_fee_minor")}) if led else "sin abono")
        check("5 el abono referencia la tienda (store_id)", led and (led.get("ref") or {}).get("store_id") == SID)
        sales = (await c.get(f"{API}/mall/stores/{SID}/sales", headers=H(tB))).json()
        check("5 ventas por tienda (dueño): 1 pedido, vendido 30, comisión 2.16, pendiente por atender", sales["totals"]["orders"] == 1 and sales["totals"]["gross"] == 30.0 and sales["totals"]["bruno_fee"] == 2.16 and sales["totals"]["pending"] == 1, str(sales["totals"]))
        check("5 otro usuario no ve las ventas de la tienda → 404", (await c.get(f"{API}/mall/stores/{SID}/sales", headers=H(tA))).status_code == 404)
        mine = (await c.get(f"{API}/marketplace/orders/sales", headers=H(tB), params={"store_id": SID})).json()["orders"]
        check("5 /orders/sales?store_id filtra por tienda con etiquetas de restaurante", len(mine) == 1 and mine[0]["status_label"] == "Recibido" and mine[0]["status_labels"]["shipped"] == "En camino")
        buyer = (await c.get(f"{API}/marketplace/orders/mine", headers=H(tA))).json()["orders"]
        check("5 el cliente ve su pedido con domicilio Norte", any(o["id"] == order["id"] and o["delivery_mode"] == "delivery" and o["fulfillment"]["zone"]["name"] == "Norte" for o in buyer))
        OID = order["id"]

        # ── 6. flujo de estados del restaurante ──
        r = await c.patch(f"{API}/marketplace/orders/{OID}/status", json={"status": "delivered"}, headers=H(tB))
        check("6 Recibido → Entregado directo no permitido (400)", r.status_code == 400)
        r = await c.patch(f"{API}/marketplace/orders/{OID}/status", json={"status": "processing"}, headers=H(tB))
        check("6 Recibido → Preparando", r.status_code == 200 and r.json()["status"] == "processing" and r.json()["status_label"] == "Preparando")
        r = await c.patch(f"{API}/marketplace/orders/{OID}/status", json={"status": "shipped"}, headers=H(tB))
        check("6 Preparando → En camino (domicilio)", r.status_code == 200 and r.json()["status_label"] == "En camino")
        check("6 cliente intenta reseñar antes de entregado → 400 not_delivered", (await c.post(f"{API}/mall/stores/{SID}/reviews", json={"order_id": OID, "rating": 5}, headers=H(tA))).status_code == 400)
        el = (await c.get(f"{API}/mall/stores/{SID}/reviews/eligibility", headers=H(tA))).json()
        check("6 elegibilidad: aún no puede reseñar", el["can_review"] is False)
        r = await c.patch(f"{API}/marketplace/orders/{OID}/status", json={"status": "delivered"}, headers=H(tA))
        check("6 el cliente confirma «lo recibí» → Entregado", r.status_code == 200 and r.json()["status"] == "delivered")
        n_buyer = mdb.notifications.count_documents({"user_id": uA, "type": "order_status", "target_id": OID})
        check("6 el cliente recibió avisos de estado del pedido", n_buyer >= 2)

        # ── 7. reseñas: solo compradores con pedido entregado ──
        el = (await c.get(f"{API}/mall/stores/{SID}/reviews/eligibility", headers=H(tA))).json()
        check("7 tras entregar: puede reseñar ese pedido", el["can_review"] is True and el["pending_orders"][0]["order_id"] == OID, str(el)[:160])
        check("7 usuario que NO compró → 403 not_buyer", (await c.post(f"{API}/mall/stores/{SID}/reviews", json={"order_id": OID, "rating": 4}, headers=H(tC))).status_code == 403)
        check("7 el dueño no puede reseñar su tienda → 400", (await c.post(f"{API}/mall/stores/{SID}/reviews", json={"order_id": OID, "rating": 5}, headers=H(tB))).status_code == 400)
        r = await c.post(f"{API}/mall/stores/{SID}/reviews", json={"order_id": OID, "rating": 5, "comment": "Llegó caliente y rápido"}, headers=H(tA)); rv = r.json()
        check("7 reseña publicada (5★) y promedio actualizado", r.status_code == 201 and rv["summary"]["rating_avg"] == 5.0 and rv["summary"]["rating_count"] == 1, r.text[:200])
        check("7 segunda reseña del mismo pedido → 409", (await c.post(f"{API}/mall/stores/{SID}/reviews", json={"order_id": OID, "rating": 1}, headers=H(tA))).status_code == 409)
        pub = (await c.get(f"{API}/mall/stores/{SID}/reviews")).json()
        check("7 lista pública: 1 reseña con compra verificada, autor y comentario", pub["summary"]["rating_count"] == 1 and pub["reviews"][0]["comment"] == "Llegó caliente y rápido" and pub["reviews"][0]["order_code"] == OID[:8].upper())
        check("7 el perfil y la tarjeta de la tienda muestran 5.0 (1)", (await c.get(f"{API}/mall/stores/{SID}", headers=H(tB))).json()["rating_avg"] == 5.0 and (await c.get(f"{API}/mall/stores/{SID}/card", headers=H(tB))).json()["rating_avg"] == 5.0)
        check("7 reseña ajena no se puede responder (403)", (await c.post(f"{API}/mall/reviews/{rv['id']}/reply", json={"text": "hola"}, headers=H(tA))).status_code == 403)
        r = await c.post(f"{API}/mall/reviews/{rv['id']}/reply", json={"text": "¡Gracias por tu visita!"}, headers=H(tB))
        check("7 la tienda responde la reseña", r.status_code == 200 and (await c.get(f"{API}/mall/stores/{SID}/reviews")).json()["reviews"][0]["reply"]["text"] == "¡Gracias por tu visita!")
        check("7 el dueño fue notificado de la reseña", mdb.notifications.count_documents({"user_id": uB, "type": "mall_store_review", "target_id": SID}) >= 1)
        r = await c.delete(f"{API}/mall/reviews/{rv['id']}", headers=H(tA))
        check("7 el autor retira su reseña (oculta) → promedio vuelve a vacío", r.status_code == 200 and r.json()["summary"]["rating_count"] == 0)
        mdb.mall_store_reviews.update_one({"id": rv["id"]}, {"$set": {"status": "visible"}})  # la dejamos visible para la revisión visual
        from services import mall as MS  # noqa: F401
        mdb.mall_stores.update_one({"id": SID}, {"$set": {"rating_avg": 5.0, "rating_count": 1, "rating_dist": {"1": 0, "2": 0, "3": 0, "4": 0, "5": 1}}})

        # ── 8. avisos a seguidores (tienda de un usuario real, no de prueba) ──
        VS = "dd5d19e8-c385-4ae9-b02c-43aa34a516ab"
        mdb.mall_store_follows.delete_one({"user_id": uA, "store_id": VS})
        f = (await c.post(f"{API}/mall/stores/{VS}/follow", headers=H(tA))).json()
        check("8 al seguir, los avisos quedan activados por defecto", f["following"] is True and f["notify"] is True, str(f))
        prof = (await c.get(f"{API}/mall/stores/{VS}", headers=H(tA))).json()
        check("8 el perfil indica follow_notify=true al seguidor", prof["is_following"] is True and prof["follow_notify"] is True)
        before = mdb.notifications.count_documents({"user_id": uA, "type": "mall_store_new_listing"})
        np_ = (await c.post(f"{API}/marketplace/products", json={"title": f"Novedad {TS}", "description": "x", "price": 12, "category": "clothing", "condition": "new", "stock": 2, "shipping_available": True, "images": [IMG], "store_id": VS}, headers=H(tV))).json()
        await asyncio.sleep(1.5)
        notif = mdb.notifications.find_one({"user_id": uA, "type": "mall_store_new_listing", "target_id": np_.get("id")}, {"_id": 0})
        check("8 nueva publicación → campana al seguidor con enlace al producto", notif is not None and notif["url"] == f"/mall/p/{np_.get('id')}" and "Novedad" in notif["message"], str(notif)[:200])
        r = await c.patch(f"{API}/mall/stores/{VS}/follow/notify", json={"notify": False}, headers=H(tA))
        check("8 el seguidor desactiva los avisos de esa tienda", r.status_code == 200 and r.json()["notify"] is False)
        np2 = (await c.post(f"{API}/marketplace/products", json={"title": f"Silenciosa {TS}", "description": "x", "price": 9, "category": "clothing", "condition": "new", "stock": 2, "shipping_available": True, "images": [IMG], "store_id": VS}, headers=H(tV))).json()
        await asyncio.sleep(1.2)
        check("8 con avisos desactivados no llega notificación", mdb.notifications.count_documents({"user_id": uA, "type": "mall_store_new_listing", "target_id": np2.get("id")}) == 0)
        check("8 notify sin seguir → 404", (await c.patch(f"{API}/mall/stores/{SID}/follow/notify", json={"notify": True}, headers=H(tC))).status_code == 404)
        after = mdb.notifications.count_documents({"user_id": uA, "type": "mall_store_new_listing"})
        check("8 exactamente 1 aviso nuevo en total", after - before == 1)
        for pid_ in (np_.get("id"), np2.get("id")):
            await c.delete(f"{API}/marketplace/products/{pid_}", headers=H(tV))

        # ── 9. plataformas de domicilio (admin) ──
        r = await c.post(f"{API}/mall/admin/delivery-partners", json={"name": f"Mensajeros QA {TS}", "type": "courier", "url_hint": "https://mensajeros.qa", "color": "#123456", "country": "Colombia"}, headers=H(tC)); pq = r.json()
        check("9 admin agrega empresa local de domicilios", r.status_code == 201 and pq["type"] == "courier" and pq["active"] is True, r.text[:160])
        check("9 aparece en el catálogo público", any(p["id"] == pq["id"] for p in (await c.get(f"{API}/mall/delivery-partners")).json()["partners"]))
        check("9 no-admin → 403", (await c.post(f"{API}/mall/admin/delivery-partners", json={"name": "Hack", "type": "platform"}, headers=H(tB))).status_code == 403)
        r = await c.post(f"{API}/mall/admin/delivery-partners", json={**pq, "active": False}, headers=H(tC))
        check("9 desactivada → desaparece del catálogo público", r.status_code == 201 and not any(p["id"] == pq["id"] for p in (await c.get(f"{API}/mall/delivery-partners")).json()["partners"]))
        check("9 URL sin https → 400", (await c.post(f"{API}/mall/admin/delivery-partners", json={"name": "Mala", "type": "platform", "url_hint": "http://x.co"}, headers=H(tC))).status_code == 400)
        mdb.mall_delivery_partners.delete_one({"id": pq["id"]})  # limpieza: la plataforma QA no debe quedar en el listado admin

        # ── 10. recogida en el local: checkout válido sin dirección ──
        await c.post(f"{API}/marketplace/cart/add", json={"product_id": d1["id"], "quantity": 1}, headers=H(tA))
        r = await c.post(f"{API}/marketplace/checkout", json={"origin_url": API, "delivery": {key: "pickup"}}, headers=H(tA)); co2 = r.json()
        o2 = mdb.marketplace_orders.find_one({"order_id": co2.get("order_id")}, {"_id": 0})
        check("10 recogida en el local: sin dirección, sin costo de envío, dirección del local en el pedido", r.status_code == 200 and o2 and o2["delivery_mode"] == "pickup" and o2["shipping_minor"] == 0 and o2["fulfillment"]["pickup_address"] == "Cra 7 # 45-10", str(o2)[:200] if o2 else r.text[:160])
        mdb.mall_stores.update_one({"id": SID}, {"$set": {"pickup_enabled": False}})
        await c.post(f"{API}/marketplace/cart/add", json={"product_id": d1["id"], "quantity": 1}, headers=H(tA))
        check("10 restaurante sin recogida → pickup 400", (await c.post(f"{API}/marketplace/checkout", json={"origin_url": API, "delivery": {key: "pickup"}}, headers=H(tA))).status_code == 400)
        mdb.mall_stores.update_one({"id": SID}, {"$set": {"pickup_enabled": True}})

        # ── 11. carrito mixto: producto suelto (sin tienda) + restaurante → dos grupos con comisiones distintas ──
        loose = (await c.post(f"{API}/marketplace/products", json={"title": f"Suelto QA {TS}", "description": "x", "price": 20, "category": "other", "condition": "new", "stock": 5, "shipping_available": True, "shipping_cost": 2, "images": [IMG]}, headers=H(tB))).json()
        await c.post(f"{API}/marketplace/cart/add", json={"product_id": loose["id"], "quantity": 1}, headers=H(tA))
        summ3 = (await c.get(f"{API}/marketplace/cart/summary", headers=H(tA))).json()
        gl = next((x for x in summ3["groups"] if x["type"] == "shop"), None); gr = next((x for x in summ3["groups"] if x["type"] == "restaurant"), None)
        check("11 dos grupos: tienda suelta (marketplace 5 %) y restaurante (8 %)", gl and gr and gl["fee_pct"] == fees["marketplace_pct"] and gr["fee_pct"] == 8.0, str([(x["type"], x["fee_pct"]) for x in summ3["groups"]]))
        r = await c.post(f"{API}/marketplace/checkout", json={"origin_url": API, "delivery": {gl["key"]: "ship", gr["key"]: "pickup"}, "address": addr}, headers=H(tA)); co3 = r.json()
        kids = list(mdb.marketplace_orders.find({"order_id": co3.get("order_id")}, {"_id": 0}))
        exp_rest = int(round(gr["subtotal"] * 100 * 0.08)) if gr else -1
        check("11 un solo pago con 2 pedidos hijos (envío 2 + recogida 0), comisiones 5 % y 8 % exactas", r.status_code == 200 and len(kids) == 2 and sorted(k["bruno_fee_minor"] for k in kids) == sorted([100, exp_rest]) and sum(k["shipping_minor"] for k in kids) == 200, str([(k.get("order_type"), k.get("bruno_fee_minor"), k.get("shipping_minor")) for k in kids]) + f" esperado rest={exp_rest}")
        mdb.shopping_carts.delete_one({"user_id": uA})
        await c.delete(f"{API}/marketplace/products/{loose['id']}", headers=H(tB))

        # restaurar comisiones por defecto
        r = await c.put(f"{API}/money/admin/fees", json={"mall_restaurant_pct": 5, "mall_products_pct": 5, "note": "QA fase 2 fin"}, headers=H(tC))
        check("fin: comisiones restauradas a 5 %", r.json()["fees"]["mall_restaurant_pct"] == 5)
        print("IDS", {"restaurant": SID, "dish1": d1["id"], "dish2": d2["id"], "order": OID, "seller": uB, "buyer": uA})

    ok = sum(1 for _, v in results if v)
    print(f"\n{ok}/{len(results)} pruebas OK")
    sys.exit(0 if ok == len(results) else 1)


asyncio.run(main())
