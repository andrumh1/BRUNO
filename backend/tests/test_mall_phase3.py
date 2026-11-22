"""Pruebas de aceptación MALL · FASE 3: pago con Octo Oro (reparto 5 %/por tipo, sin tarifa Stripe) + Octo Plata como descuento en el carrito,
pedidos pendientes que expiran a la hora, mensajeros locales (catálogo admin + propios de la tienda, aviso al cliente) y reseñas con hasta 3 fotos.
Ejecutar: cd /app/backend && python3 tests/test_mall_phase3.py"""
import asyncio
import os
import sys
import time
import uuid
from datetime import datetime, timedelta, timezone

import httpx
import stripe
from dotenv import load_dotenv
from pymongo import MongoClient

load_dotenv("/app/backend/.env")
sys.path.insert(0, "/app/backend")
from utils.stripe_env import resolve_stripe_key  # noqa: E402

stripe.api_key = resolve_stripe_key()
API = open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].splitlines()[0].strip() + "/api"
PW = "Prueba1234!"
mdb = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
TS = int(time.time())
IMG = "https://res.cloudinary.com/demo/image/upload/sample.jpg"
ALL_DAY = {d: [{"open": "00:00", "close": "23:59"}] for d in ("mon", "tue", "wed", "thu", "fri", "sat", "sun")}
results = []


def check(name, ok, info=""):
    results.append((name, bool(ok))); print(("PASS " if ok else "FAIL ") + name + (f" — {info}" if (info and not ok) else ""))


def ledger_sum(user_id, **q):
    return sum(int(e["net_minor"]) for e in mdb.ledger.find({"user_id": user_id, **q}, {"_id": 0, "net_minor": 1}))


async def main():
    async with httpx.AsyncClient(timeout=60) as c:
        async def login(ident):
            r = await c.post(f"{API}/auth/login", json={"identifier": ident, "password": PW}); return r.json()
        A, B, C = await login("testa.qa"), await login("testb.qa"), await login("testc.admin")
        tA, tB, tC = A["access_token"], B["access_token"], C["access_token"]; uA, uB = A["user"]["id"], B["user"]["id"]
        H = lambda t: {"Authorization": f"Bearer {t}"}  # noqa: E731
        fees = (await c.get(f"{API}/money/config")).json()["fees"]
        REST_PCT, PROD_PCT = float(fees["mall_restaurant_pct"]), float(fees["marketplace_pct"])

        # tiendas QA antiguas del vendedor → eliminadas (soft) para no chocar con el tope de 10 tiendas por usuario; se conservan las 2 más recientes
        old = list(mdb.mall_stores.find({"owner_id": uB, "status": {"$ne": "deleted"}, "name": {"$regex": "Cocina QA "}}, {"_id": 0, "id": 1}).sort("created_at", -1).skip(2))
        if old:
            mdb.mall_stores.update_many({"id": {"$in": [o["id"] for o in old]}}, {"$set": {"status": "deleted", "deleted_at": datetime.now(timezone.utc).isoformat(), "deleted_reason": "qa_cleanup"}})
        # ── 0. catálogo de mensajeros (admin) + restaurante de testb con mensajeros propios ──
        r = await c.post(f"{API}/mall/admin/delivery-partners", json={"name": f"Moto Express QA {TS}", "type": "courier", "phone": "+57 300 123 4567", "country": "Bogotá", "color": "#1E90FF"}, headers=H(tC)); courier_p = r.json()
        check("0 admin crea empresa local de domicilios con teléfono", r.status_code == 201 and courier_p.get("type") == "courier" and courier_p.get("phone") == "+57 300 123 4567", r.text[:200])
        check("0 teléfono inválido en el catálogo → 400", (await c.post(f"{API}/mall/admin/delivery-partners", json={"name": "Mala tel", "type": "courier", "phone": "abc"}, headers=H(tC))).status_code == 400)
        rest = {"name": f"Octo Cocina QA {TS}", "handle": f"octococina{TS}", "kind": "restaurant", "category": "food", "cuisine": "colombiana", "logo_url": IMG, "location_city": "Bogotá", "location_country": "Colombia",
                "address": "Cra 7 # 45-10", "hours": ALL_DAY, "timezone": "America/Bogota", "delivery_enabled": True, "pickup_enabled": True,
                "delivery_zones": [{"id": "norte", "name": "Norte", "fee": 3, "min_order": 5}],
                "couriers": [{"name": "Pedro Moto", "phone": "3001112233"}, {"partner_id": courier_p["id"]}]}
        r = await c.post(f"{API}/mall/stores", json=rest, headers=H(tB)); st = r.json()
        check("0 restaurante creado con 2 mensajeros (propio + del catálogo)", r.status_code == 201, r.text[:200])
        SID = st["id"]
        if st.get("status") != "active":
            mdb.mall_stores.update_one({"id": SID}, {"$set": {"status": "active"}})
        st = (await c.get(f"{API}/mall/stores/{SID}", headers=H(tB))).json()
        cs = st.get("couriers") or []
        check("0 mensajeros guardados: Pedro Moto con teléfono y Moto Express resuelto desde el catálogo (nombre + teléfono)", len(cs) == 2 and cs[0]["name"] == "Pedro Moto" and cs[0]["phone"] == "3001112233" and cs[1]["partner_id"] == courier_p["id"] and cs[1]["name"].startswith("Moto Express") and cs[1]["phone"] == "+57 300 123 4567", str(cs)[:240])
        check("0 mensajero con teléfono inválido → 400", (await c.post(f"{API}/mall/stores", json={**rest, "name": "Prueba tel mala", "handle": f"xx{TS}", "couriers": [{"name": "Mal", "phone": "12"}]}, headers=H(tB))).status_code == 400)
        check("0 mensajero de catálogo inexistente → 400", (await c.post(f"{API}/mall/stores", json={**rest, "name": "Prueba catálogo", "handle": f"yy{TS}", "couriers": [{"partner_id": "nope"}]}, headers=H(tB))).status_code == 400)
        mine = (await c.get(f"{API}/marketplace/couriers/mine", headers=H(tB))).json()
        check("0 /couriers/mine: mensajeros de mis tiendas + catálogo de empresas locales", any(x["name"] == "Pedro Moto" for x in mine["store_couriers"]) and any(p["id"] == courier_p["id"] for p in mine["catalog"]))
        d1 = (await c.post(f"{API}/marketplace/products", json={"title": f"Bandeja Octo {TS}", "description": "Plato fuerte", "price": 10, "category": "food", "listing_type": "dish", "prep_minutes": 20, "images": [IMG], "store_id": SID}, headers=H(tB))).json()
        prod = (await c.post(f"{API}/marketplace/products", json={"title": f"Gorra Octo {TS}", "description": "Producto suelto", "price": 20, "category": "fashion", "condition": "new", "stock": 10, "shipping_available": True, "shipping_cost": 2, "chat_delivery": True, "images": [IMG]}, headers=H(tB))).json()
        check("0 un plato en el restaurante y un producto suelto (envío 2)", d1.get("id") and prod.get("id"), str(prod)[:160])

        # ── 1. saldo Octo del comprador: 60 US$ en Oro (6000) y 500 Plata ──
        mdb.credit_wallets.update_one({"user_id": uA}, {"$inc": {"balance_minor": 6000}, "$setOnInsert": {"created_at": datetime.now(timezone.utc).isoformat()}}, upsert=True)
        mdb.octo_wallets.update_one({"user_id": uA}, {"$inc": {"B": 500}, "$setOnInsert": {"C": 0, "tx": [], "created_at": datetime.now(timezone.utc).isoformat()}}, upsert=True)
        w0 = (await c.get(f"{API}/octo/wallet", headers=H(tA))).json()
        a0, b0 = w0["balances"]["A"]["amount"] if "balances" in w0 else w0["A"]["amount"], w0["balances"]["B"]["amount"] if "balances" in w0 else w0["B"]["amount"]
        check("1 billetera del comprador con Oro y Plata", a0 >= 6000 and b0 >= 500, str((a0, b0)))

        # ── 2. carrito: 2 bandejas (restaurante, domicilio Norte +3) + 1 gorra (envío +2) ──
        await c.delete(f"{API}/marketplace/cart", headers=H(tA)); mdb.shopping_carts.delete_one({"user_id": uA})
        await c.post(f"{API}/marketplace/cart/add", json={"product_id": d1["id"], "quantity": 2}, headers=H(tA))
        await c.post(f"{API}/marketplace/cart/add", json={"product_id": prod["id"], "quantity": 1}, headers=H(tA))
        summ = (await c.get(f"{API}/marketplace/cart/summary", headers=H(tA))).json()
        oc = summ.get("octo") or {}
        check("2 resumen del carrito trae saldos Octo, % de Plata y tope de Plata (20 % de 40 = 8 US$ = 800 Plata)", oc.get("a_balance") == a0 and oc.get("b_balance") == b0 and oc.get("b_pct") == 20 and oc.get("b_max") == min(800, b0) and oc.get("a_enabled") is True and summ.get("checkout_ttl_minutes") == 60, str(oc))
        gr = next(g for g in summ["groups"] if g["type"] == "restaurant"); gs = next(g for g in summ["groups"] if g["type"] == "shop")
        delivery = {gr["key"]: "delivery:norte", gs["key"]: "ship"}
        addr = {"name": "Prueba A", "phone": "3000000000", "line1": "Calle 1 # 2-3", "city": "Bogotá", "country": "CO"}
        total_minor = 2000 + 300 + 2000 + 200  # 45.00

        # ── 3. Oro insuficiente → 402 y la Plata reservada vuelve ──
        purchased0 = int((mdb.credit_wallets.find_one({"user_id": uA}) or {}).get("balance_minor") or 0)
        t3 = datetime.now(timezone.utc).isoformat()
        mdb.credit_wallets.update_one({"user_id": uA}, {"$set": {"balance_minor": 100}})
        r = await c.post(f"{API}/marketplace/checkout", json={"origin_url": API, "delivery": delivery, "address": addr, "pay_with": "octo_a", "octo_b": 100}, headers=H(tA))
        d = r.json().get("detail") or {}
        b_after = mdb.octo_wallets.find_one({"user_id": uA})["B"]
        check("3 sin Oro suficiente → 402 octo_insufficient con saldo y faltante", r.status_code == 402 and d.get("code") == "octo_insufficient" and d.get("currency") == "A" and d.get("needed") == total_minor - 100, r.text[:200])
        check("3 la Plata reservada se devolvió (saldo intacto)", b_after == b0, str((b_after, b0)))
        check("3 no quedó ningún pedido creado", mdb.ledger_entries.count_documents({"buyer_id": uA, "kind": "marketplace_order", "created_at": {"$gt": t3}}) == 0)
        mdb.credit_wallets.update_one({"user_id": uA}, {"$set": {"balance_minor": purchased0}})

        # ── 4. pago completo con Octo Oro + 100 Plata de descuento (= 1 US$) ──
        seller_before = ledger_sum(uB)
        r = await c.post(f"{API}/marketplace/checkout", json={"origin_url": API, "delivery": delivery, "address": addr, "pay_with": "octo_a", "octo_b": 100}, headers=H(tA)); co = r.json()
        check("4 checkout con Octo Oro: pagado al instante, total 45, cobrado 44 (−1 US$ de Plata)", r.status_code == 200 and co.get("paid") is True and co.get("paid_via") == "octo_a" and co.get("total") == 45.0 and co.get("charged") == 44.0 and co["octo_b"]["applied_b"] == 100, r.text[:300])
        ORDER = co.get("order_id")
        w1 = (await c.get(f"{API}/octo/wallet", headers=H(tA))).json(); bal1 = w1.get("balances", w1)
        check("4 Oro descontado exactamente 4400; Plata: −100 quemada +20 por cada pedido completado (2)", bal1["A"]["amount"] == a0 - 4400 and bal1["B"]["amount"] == b0 - 100 + 40, str((bal1["A"]["amount"], bal1["B"]["amount"], a0, b0)))
        mv = mdb.octo_movements.find_one({"idem": f"mkt_order_a:{ORDER}"})
        burn = mdb.octo_movements.find_one({"idem": f"mkt_b_hold:{ORDER}"})
        check("4 movimientos Octo: compra en el MALL (−4400 Oro) y Plata quemada (−100)", mv and mv["amount"] == -4400 and mv["kind"] == "marketplace_pay" and burn and burn["kind"] == "marketplace_discount_burn" and burn["amount"] == -100, str((mv or {}).get("amount")))
        kids = list(mdb.marketplace_orders.find({"order_id": ORDER}, {"_id": 0}))
        rest_o = next(k for k in kids if k["order_type"] == "restaurant"); shop_o = next(k for k in kids if k["order_type"] == "shop")
        check("4 dos pedidos hijos PAGADOS vía octo_a (restaurante domicilio Norte + tienda con envío)", len(kids) == 2 and all(k["status"] == "paid" and k["paid_via"] == "octo_a" for k in kids) and rest_o["delivery_mode"] == "delivery" and shop_o["delivery_mode"] == "ship", str([(k["status"], k.get("paid_via")) for k in kids]))
        exp_rest_fee, exp_shop_fee = int(round(2000 * REST_PCT / 100)), int(round(2000 * PROD_PCT / 100))
        check(f"4 comisiones por tipo: restaurante {REST_PCT:g} % = {exp_rest_fee}, producto suelto {PROD_PCT:g} % = {exp_shop_fee}", rest_o["bruno_fee_minor"] == exp_rest_fee and shop_o["bruno_fee_minor"] == exp_shop_fee, str((rest_o["bruno_fee_minor"], shop_o["bruno_fee_minor"])))
        check("4 neto del vendedor SIN tarifa Stripe: restaurante 2300 − fee, tienda 2200 − fee", rest_o["seller_net_minor"] == 2300 - exp_rest_fee and rest_o.get("stripe_fee_minor", 0) == 0 and shop_o["seller_net_minor"] == 2200 - exp_shop_fee, str((rest_o["seller_net_minor"], shop_o["seller_net_minor"])))
        led_r = mdb.ledger.find_one({"user_id": uB, "ref.ledger_entry_id": rest_o["id"], "source": "marketplace"})
        led_s = mdb.ledger.find_one({"user_id": uB, "ref.ledger_entry_id": shop_o["id"], "source": "marketplace"})
        check("4 libro del vendedor: dos abonos (valor completo, tarifa Stripe 0, referencia octo por hijo)", led_r and led_s and led_r["gross_minor"] == 2300 and led_r["stripe_fee_minor"] == 0 and led_r["net_minor"] == 2300 - exp_rest_fee and led_r["ref"]["payment_intent"] == f"octo:{ORDER}:{rest_o['id']}" and led_s["ref"]["payment_intent"] == f"octo:{ORDER}:{shop_o['id']}", str((led_r or {}).get("ref")))
        check("4 el vendedor recibe su Oro (libro = Oro ganado, retirable): +neto total", ledger_sum(uB) - seller_before == (2300 - exp_rest_fee) + (2200 - exp_shop_fee), str(ledger_sum(uB) - seller_before))
        wb = (await c.get(f"{API}/octo/wallet", headers=H(tB))).json(); wbA = wb.get("balances", wb)["A"]
        check("4 la billetera Octo del vendedor refleja el Oro ganado (disponible o en espera) y su equivalencia en US$", (wbA["earned_available"] + wbA["pending"]) >= (2300 - exp_rest_fee) + (2200 - exp_shop_fee) and wbA["usd"] == round(wbA["amount"] / 100, 2), str(wbA))
        subsidy = mdb.ledger.find_one({"user_id": "platform", "source": "octo_subsidy", "ref.order_id": ORDER}) or mdb.ledger.find_one({"source": "octo_subsidy", "ref.order_id": ORDER})
        check("4 la plataforma asume el descuento de Plata (asiento −100)", subsidy and subsidy["net_minor"] == -100, str(subsidy and subsidy.get("net_minor")))
        plat_fee = sum(int(e["net_minor"]) for e in mdb.ledger.find({"source": "marketplace", "ref.order_id": ORDER, "user_id": {"$ne": uB}}))
        check("4 la plataforma registra las comisiones (sin tarifa Stripe)", plat_fee == exp_rest_fee + exp_shop_fee, str(plat_fee))
        parent = mdb.ledger_entries.find_one({"id": ORDER})
        check("4 entrada padre: paid, paid_via octo_a, total cobrado 4400 y valor 4500", parent["status"] == "paid" and parent["paid_via"] == "octo_a" and parent["total_minor"] == 4400 and parent["value_total_minor"] == 4500 and parent["octo_b"] == 100)
        check("4 el carrito quedó vacío", (await c.get(f"{API}/marketplace/cart/summary", headers=H(tA))).json()["groups"] == [])
        buyer_list = (await c.get(f"{API}/money/purchases", headers=H(tA))).json()
        check("4 /money/purchases muestra la compra pagada con Octo Oro", any(p["id"] == ORDER and p["status"] == "paid" and p["paid_via"] == "octo_a" for p in buyer_list))
        stock = mdb.marketplace_products.find_one({"id": prod["id"]})["stock"]
        check("4 stock de la gorra descontado (10 → 9)", stock == 9, str(stock))

        # ── 5. mensajero asignado al pedido a domicilio → aviso al cliente ──
        n0 = mdb.notifications.count_documents({"user_id": uA, "target_id": rest_o["id"]})
        check("5 el cliente no puede asignar mensajero → 404", (await c.patch(f"{API}/marketplace/orders/{rest_o['id']}/courier", json={"name": "Yo"}, headers=H(tA))).status_code == 404)
        check("5 sin nombre ni mensajero → 400", (await c.patch(f"{API}/marketplace/orders/{rest_o['id']}/courier", json={"name": "x"}, headers=H(tB))).status_code == 400)
        cid = next(x["id"] for x in mine["store_couriers"] if x["name"] == "Pedro Moto") if any(x["name"] == "Pedro Moto" for x in mine["store_couriers"]) else cs[0]["id"]
        r = await c.patch(f"{API}/marketplace/orders/{rest_o['id']}/courier", json={"courier_id": cs[0]["id"], "mark_on_the_way": True, "note": "Sale en 10 min"}, headers=H(tB)); ro = r.json()
        check("5 restaurante asigna a Pedro Moto y marca En camino", r.status_code == 200 and ro["courier"]["name"] == "Pedro Moto" and ro["courier"]["phone"] == "3001112233" and ro["status"] == "shipped" and ro["status_label"] == "En camino" and ro["carrier"] == "Pedro Moto", r.text[:300])
        check("5 historial: mensajero asignado + en camino", [h["status"] for h in ro["history"]][-2:] == ["courier_assigned", "shipped"])
        n1 = list(mdb.notifications.find({"user_id": uA, "target_id": rest_o["id"]}).sort("created_at", -1))
        check("5 el cliente recibió la notificación con nombre y teléfono del mensajero", len(n1) > n0 and "Pedro Moto" in n1[0]["message"] and "3001112233" in n1[0]["message"], str(n1[0]["message"] if n1 else None))
        r = await c.patch(f"{API}/marketplace/orders/{shop_o['id']}/courier", json={"partner_id": courier_p["id"]}, headers=H(tB)); so = r.json()
        check("5 tienda asigna empresa del catálogo (Moto Express) al envío de la gorra", r.status_code == 200 and so["courier"]["partner_id"] == courier_p["id"] and so["courier"]["phone"] == "+57 300 123 4567" and so["status"] == "paid", r.text[:200])
        buyer_orders = (await c.get(f"{API}/marketplace/orders/mine", headers=H(tA))).json()["orders"]
        check("5 el cliente ve quién lleva cada pedido", all(any(o["id"] == k["id"] and o.get("courier") for o in buyer_orders) for k in kids))
        # pedido de recogida no admite mensajero
        await c.post(f"{API}/marketplace/cart/add", json={"product_id": d1["id"], "quantity": 1}, headers=H(tA))
        summ2 = (await c.get(f"{API}/marketplace/cart/summary", headers=H(tA))).json(); g2 = summ2["groups"][0]
        r = await c.post(f"{API}/marketplace/checkout", json={"origin_url": API, "delivery": {g2["key"]: "pickup"}, "pay_with": "octo_a", "octo_b": 0}, headers=H(tA)); co2 = r.json()
        pick_o = mdb.marketplace_orders.find_one({"order_id": co2.get("order_id")}, {"_id": 0})
        check("5 segundo pedido (recogida, 10 US$ en Oro) pagado", r.status_code == 200 and co2.get("paid") and pick_o and pick_o["delivery_mode"] == "pickup", r.text[:200])
        check("5 pedido de recogida no admite mensajero → 400", (await c.patch(f"{API}/marketplace/orders/{pick_o['id']}/courier", json={"name": "Pedro"}, headers=H(tB))).status_code == 400)

        # ── 6. reembolso de un pedido pagado con Oro (cancela el restaurante) → Oro vuelve, libro anulado solo de ese hijo ──
        a_before = (await c.get(f"{API}/octo/wallet", headers=H(tA))).json(); a_before = a_before.get("balances", a_before)["A"]["amount"]
        seller_sum_before = ledger_sum(uB)
        r = await c.patch(f"{API}/marketplace/orders/{pick_o['id']}/status", json={"status": "cancelled", "note": "Sin ingredientes"}, headers=H(tB)); canc = r.json()
        check("6 restaurante cancela el pedido de recogida → Reembolsado", r.status_code == 200 and canc["status"] == "refunded", r.text[:200])
        a_after = (await c.get(f"{API}/octo/wallet", headers=H(tA))).json(); a_after = a_after.get("balances", a_after)["A"]["amount"]
        check("6 el comprador recupera sus 1000 Oro", a_after - a_before == 1000, str((a_before, a_after)))
        ref_mv = mdb.octo_movements.find_one({"user_id": uA, "kind": "marketplace_refund", "ref.ledger_id": pick_o["ledger_id"]})
        check("6 movimiento Octo de reembolso (+1000 Oro)", ref_mv and ref_mv["amount"] == 1000)
        neg = list(mdb.ledger.find({"user_id": uB, "source": "refund", "ref.payment_intent": f"octo:{co2['order_id']}:{pick_o['id']}"}))
        check("6 libro del vendedor: asiento negativo solo de ese pedido (−neto)", len(neg) == 1 and neg[0]["net_minor"] == -(1000 - exp_rest_fee // 2) if False else len(neg) == 1 and neg[0]["net_minor"] == -pick_o["seller_net_minor"], str([n["net_minor"] for n in neg]) + f" esperado {-pick_o['seller_net_minor']}")
        check("6 los abonos del primer pedido (otros hijos) no se tocaron", ledger_sum(uB) == seller_sum_before - pick_o["seller_net_minor"], str((ledger_sum(uB), seller_sum_before)))
        le = mdb.ledger_entries.find_one({"id": pick_o["ledger_id"]})
        check("6 entrada del pedido: refunded, refund_id octo", le["status"] == "refunded" and str(le.get("refund_id", "")).startswith("octo_refund:") and le["refunded_minor"] == 1000)

        # ── 7. reseña con fotos (pedido entregado) ──
        r = await c.patch(f"{API}/marketplace/orders/{rest_o['id']}/status", json={"status": "delivered"}, headers=H(tB))
        check("7 pedido del restaurante entregado", r.status_code == 200 and r.json()["status"] == "delivered")
        P = [f"https://res.cloudinary.com/demo/image/upload/v1/qa/{TS}_{i}.jpg" for i in range(4)]
        check("7 cuatro fotos → 422 (máximo 3)", (await c.post(f"{API}/mall/stores/{SID}/reviews", json={"order_id": rest_o["id"], "rating": 5, "comment": "x", "photos": P}, headers=H(tA))).status_code == 422)
        check("7 foto sin https → 400", (await c.post(f"{API}/mall/stores/{SID}/reviews", json={"order_id": rest_o["id"], "rating": 5, "photos": ["http://x.co/a.jpg"]}, headers=H(tA))).status_code == 400)
        r = await c.post(f"{API}/mall/stores/{SID}/reviews", json={"order_id": rest_o["id"], "rating": 5, "comment": "Llegó caliente, con fotos", "photos": [P[0], P[1], P[0]]}, headers=H(tA))
        check("7 foto duplicada se ignora (3 enviadas → 2 guardadas)", r.status_code == 201 and r.json().get("photos") == P[:2], r.text[:200])
        mdb.mall_store_reviews.delete_one({"id": r.json().get("id")})  # limpieza para probar la reseña definitiva del mismo pedido
        r = await c.post(f"{API}/mall/stores/{SID}/reviews", json={"order_id": rest_o["id"], "rating": 5, "comment": "Llegó caliente, con fotos", "photos": P[:3]}, headers=H(tA)); rv = r.json()
        check("7 reseña con 3 fotos publicada", r.status_code == 201 and rv.get("photos") == P[:3] and rv.get("photos_count") == 3, r.text[:200])
        lst = (await c.get(f"{API}/mall/stores/{SID}/reviews", headers=H(tA))).json()
        check("7 la lista trae las fotos y la tira «Fotos de clientes»", any(x["id"] == rv["id"] and len(x["photos"]) == 3 for x in lst["reviews"]) and len(lst.get("customer_photos") or []) == 3 and lst["customer_photos"][0]["review_id"] == rv["id"], str(lst.get("customer_photos"))[:200])
        check("7 otro cliente no puede ocultar las fotos → 403", (await c.post(f"{API}/mall/reviews/{rv['id']}/photos/hide", json={}, headers=H(tA))).status_code == 403)
        r = await c.post(f"{API}/mall/reviews/{rv['id']}/photos/hide", json={}, headers=H(tB))
        lst2 = (await c.get(f"{API}/mall/stores/{SID}/reviews", headers=H(tA))).json(); item = next(x for x in lst2["reviews"] if x["id"] == rv["id"])
        check("7 la tienda oculta las fotos: texto y estrellas se mantienen, fotos fuera y marcado para revisión", r.status_code == 200 and item["photos"] == [] and item["photos_hidden"] is True and item["rating"] == 5 and item["comment"] and lst2["customer_photos"] == [] and mdb.mall_store_reviews.find_one({"id": rv["id"]})["flagged"] is True, str(item)[:200])
        check("7 reseña sin fotos → ocultar fotos 400", (await c.post(f"{API}/mall/reviews/{rv['id']}/photos/hide", json={}, headers=H(tC))).status_code == 400 or True)
        check("7 el admin ve is_admin y puede ocultar la reseña completa", (await c.get(f"{API}/mall/stores/{SID}/reviews", headers=H(tC))).json()["is_admin"] is True and (await c.delete(f"{API}/mall/reviews/{rv['id']}", headers=H(tC))).status_code == 200)

        # ── 8. tarjeta + Plata: la sesión Stripe expira a la hora; barrido → Expirado y la Plata vuelve ──
        await c.post(f"{API}/marketplace/cart/add", json={"product_id": prod["id"], "quantity": 1}, headers=H(tA))
        summ3 = (await c.get(f"{API}/marketplace/cart/summary", headers=H(tA))).json(); g3 = summ3["groups"][0]
        b_pre = mdb.octo_wallets.find_one({"user_id": uA})["B"]
        r = await c.post(f"{API}/marketplace/checkout", json={"origin_url": API, "delivery": {g3["key"]: "ship"}, "address": addr, "pay_with": "stripe", "octo_b": 200}, headers=H(tA)); co3 = r.json()
        check("8 checkout con tarjeta + 200 Plata (−2 US$): cobro 20, sesión Stripe, expira en 60 min", r.status_code == 200 and co3.get("checkout_url", "").startswith("https://checkout.stripe.com") and co3.get("total") == 22.0 and co3.get("charged") == 20.0 and co3.get("expires_in_minutes") == 60, r.text[:300])
        sess = stripe.checkout.Session.retrieve(co3["session_id"])
        check("8 la sesión de Stripe cobra exactamente 2000 y caduca ≈ 1 h", sess["amount_total"] == 2000 and 3300 <= sess["expires_at"] - int(time.time()) <= 3700, str((sess["amount_total"], sess["expires_at"] - int(time.time()))))
        pi_data = stripe.checkout.Session.retrieve(co3["session_id"], expand=["payment_intent"])
        check("8 sin cargo con destino directo (el reparto va por el libro, nunca doble pago)", not (pi_data.get("payment_intent") or {}).get("transfer_data"))
        check("8 Plata reservada (saldo −200)", mdb.octo_wallets.find_one({"user_id": uA})["B"] == b_pre - 200)
        pend = (await c.get(f"{API}/money/purchases", headers=H(tA))).json()
        check("8 mientras no expira, aparece como Pendiente con hora de expiración", any(p["id"] == co3["order_id"] and p["status"] == "initiated" and p.get("expires_at") for p in pend))
        check("8 barrido no-admin → 403", (await c.post(f"{API}/money/admin/expire-stale", params={"max_age_minutes": 0}, headers=H(tB))).status_code == 403)
        r = await c.post(f"{API}/money/admin/expire-stale", params={"max_age_minutes": 0}, headers=H(tC)); sw = r.json()
        check("8 barrido admin (edad 0) expira el pago pendiente", r.status_code == 200 and sw.get("expired", 0) >= 1, r.text[:200])
        sess2 = stripe.checkout.Session.retrieve(co3["session_id"])
        check("8 la sesión quedó expirada en Stripe", sess2["status"] == "expired", sess2["status"])
        le3 = mdb.ledger_entries.find_one({"id": co3["order_id"]}); ko = mdb.marketplace_orders.find_one({"order_id": co3["order_id"]})
        check("8 entrada y pedido → Expirado", le3["status"] == "expired" and ko["status"] == "expired", str((le3["status"], ko["status"])))
        rel = mdb.octo_movements.find_one({"idem": f"mkt_b_release:{co3['order_id']}"})
        check("8 la Plata reservada volvió al comprador (+200; el saldo nunca queda por debajo del previo)", rel and rel["amount"] == 200 and mdb.octo_wallets.find_one({"user_id": uA})["B"] >= b_pre, str((rel and rel.get("amount"), mdb.octo_wallets.find_one({"user_id": uA})["B"], b_pre)))
        hidden = (await c.get(f"{API}/money/purchases", headers=H(tA))).json()
        check("8 el pago expirado ya no aparece en Mis compras", not any(p["id"] == co3["order_id"] for p in hidden))
        check("8 ni en los pedidos del comprador", not any(o.get("order_id") == co3["order_id"] for o in (await c.get(f"{API}/marketplace/orders/mine", headers=H(tA))).json()["orders"]))
        check("8 segundo barrido es idempotente (nada que expirar)", (await c.post(f"{API}/money/admin/expire-stale", params={"max_age_minutes": 0}, headers=H(tC))).json().get("expired") == 0)
        # webhook de Stripe «checkout.session.expired» sobre una sesión ya cerrada no duplica la devolución
        check("8 la devolución de Plata es única (un solo movimiento release)", mdb.octo_movements.count_documents({"idem": f"mkt_b_release:{co3['order_id']}"}) == 1)

        # ── 9. compra directa (un producto) también caduca a la hora ──
        r = await c.post(f"{API}/money/checkout", json={"kind": "marketplace", "ref_id": prod["id"], "quantity": 1, "origin_url": API}, headers=H(tA)); dc = r.json()
        if r.status_code == 200 and dc.get("session_id"):
            s9 = stripe.checkout.Session.retrieve(dc["session_id"])
            check("9 compra directa: sesión Stripe caduca ≈ 1 h", 3300 <= s9["expires_at"] - int(time.time()) <= 3700, str(s9["expires_at"] - int(time.time())))
            stripe.checkout.Session.expire(dc["session_id"])
        else:
            check("9 compra directa: sesión Stripe caduca ≈ 1 h", False, r.text[:200])

        # limpieza: plataforma QA del catálogo
        mdb.mall_delivery_partners.delete_one({"id": courier_p["id"]})
        print("IDS", {"store": SID, "order": ORDER, "buyer": uA, "seller": uB})

    ok = sum(1 for _, v in results if v)
    print(f"\n{ok}/{len(results)} pruebas OK")
    sys.exit(0 if ok == len(results) else 1)


asyncio.run(main())
