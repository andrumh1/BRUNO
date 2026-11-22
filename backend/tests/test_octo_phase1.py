"""OCTO Fase 1 — pruebas de aceptación (las 9 del encargo) contra el Preview con Stripe test + webhooks firmados.
Run: cd /app/backend && python3 tests/test_octo_phase1.py"""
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
R = []


def check(name, ok, info=""):
    R.append((name, ok)); print(("PASS " if ok else "FAIL ") + name + (f" — {info}" if info else ""))


def signed(payload: dict) -> dict:
    body = json.dumps(payload); ts = int(time.time())
    sig = stripe.WebhookSignature._compute_signature(f"{ts}.{body}", WH)
    return {"body": body, "headers": {"stripe-signature": f"t={ts},v1={sig}", "Content-Type": "application/json"}}


def ev(type_, obj):
    return {"id": "evt_test_" + uuid.uuid4().hex[:10], "object": "event", "type": type_, "created": int(time.time()), "data": {"object": obj}}


async def seed(user_id: str, cur: str, amount: int):
    """Semilla QA (fuera de la API): abono idempotente etiquetado, para poder probar gastos/transferencias con saldo suficiente."""
    from services import octo as O
    await O.credit(user_id, cur, amount, idem=f"qa_seed:{cur}:{uuid.uuid4().hex[:8]}", kind="earn" if cur != "A" else "purchase", note=f"Semilla QA {O.short(cur)}")


def _today():
    from datetime import datetime, timezone
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def reset_today(uid, events):
    """Solo cuentas QA: borra las ganancias de HOY de esos eventos y recalcula Plata/Bronce desde el libro (saldo = Σ movimientos)."""
    mdb.octo_movements.delete_many({"user_id": uid, "event": {"$in": events}, "day": _today(), "kind": "earn"})
    sums = {cur: sum(m["amount"] for m in mdb.octo_movements.find({"user_id": uid, "currency": cur, "status": {"$ne": "pending"}}, {"amount": 1})) for cur in "BC"}
    mdb.octo_wallets.update_one({"user_id": uid}, {"$set": {"B": max(0, sums["B"]), "C": max(0, sums["C"])}}, upsert=True)


async def main():
    from services import octo as O
    async with httpx.AsyncClient(timeout=60) as c:
        async def login(u):
            r = await c.post(f"{API}/auth/login", json={"identifier": u, "password": PW}); return r.json()
        A, B = await login("testa.qa"), await login("testb.qa")
        tA, tB = A["access_token"], B["access_token"]; uA, uB = A["user"]["id"], B["user"]["id"]
        reset_today(uB, ["video_upload", "like_received", "comment_received", "save_received"]); reset_today(uA, ["view_watched", "product_share", "video_upload"])
        H = lambda t: {"Authorization": f"Bearer {t}"}
        async def wallet(t):
            return (await c.get(f"{API}/octo/wallet", headers=H(t))).json()
        async def bal(t):
            w = await wallet(t); return {k: w["balances"][k]["amount"] for k in ("A", "B", "C")}

        # ── 1. coins → Octo A 1:1 con equivalencia en $ ──
        cw = mdb.credit_wallets.find_one({"user_id": uA}, {"_id": 0}) or {"balance_minor": 0}
        lb = await O.balances(uA)
        wA = await wallet(tA)
        a = wA["balances"]["A"]
        check("1 saldo de monedas aparece como Octo A (comprado 1:1) y A = comprado + ganado disponible", a["purchased"] == int(cw["balance_minor"]) and a["amount"] == a["purchased"] + a["earned_available"], str({k: a[k] for k in ('amount', 'purchased', 'earned_available')}))
        check("1 equivalencia en $ correcta (100 A = 1 USD)", abs(a["usd"] - a["amount"] / 100) < 0.005 and wA["config"]["rates"]["a_per_usd"] == 100, f"{a['amount']} A = ${a['usd']}")
        check("1 migración registrada (constancia por billetera con saldo)", mdb.money_settings.find_one({"key": "octo_migration"}) is not None and mdb.octo_movements.count_documents({"kind": "migration"}) >= 1)
        check("1 etiquetas: packs se llaman Octo Oro", all("Octo Oro" in p["name"] for p in wA["packs"]))

        # ── 3. subir video: +10 B una vez; 4.º del día no acredita (relativo al tope restante de hoy) ──
        before_b_B = (await bal(tB))["B"]
        used_today = (await wallet(tB))["earned_today"].get("video_upload", 0)  # nº de subidas acreditadas hoy
        remaining = max(0, 3 - used_today)
        posts = []
        for i in range(4):
            r = await c.post(f"{API}/posts", json={"content": f"Video QA Octo {i}", "post_type": "video", "media": [{"type": "video", "url": f"https://example.com/qa{uuid.uuid4().hex[:6]}.mp4", "duration": 20}], "visibility": "public"}, headers=H(tB))
            posts.append(r.json().get("id") or r.json().get("post", {}).get("id"))
        after_b_B = (await bal(tB))["B"]
        expected = min(remaining, 4) * 10
        check("3 subir 4 videos acredita como máximo 3 cobros (+10 Plata c/u) en el día", after_b_B - before_b_B == expected, f"antes hoy={used_today} subidas · acreditado ahora={after_b_B - before_b_B} (esperado {expected})")
        mv4 = mdb.octo_movements.find_one({"idem": f"upload:{posts[3]}"}, {"_id": 0})
        check("3 el 4.º video del día deja constancia con 0 Plata (tope diario)", bool(mv4) and mv4["amount"] == 0 and "tope" in (mv4.get("note") or ""))
        mv1 = mdb.octo_movements.find_one({"idem": f"upload:{posts[0]}"}, {"_id": 0})
        check("3 cada video genera UN movimiento con su referencia (idempotente)", bool(mv1) and mdb.octo_movements.count_documents({"idem": f"upload:{posts[0]}"}) == 1 and mv1["ref"].get("video_id") == posts[0])
        vid = posts[0]

        # ── 2. view válida ≥50 %: creador +5 C, espectador +1 C; repetir antes de 30 min no acredita ──
        bB0, bA0 = await bal(tB), await bal(tA)
        r = await c.post(f"{API}/posts/{vid}/view", json={"kind": "valid", "watched_pct": 62, "watched_s": 12, "duration": 20}, headers=H(tA)); v1 = r.json()
        bB1, bA1 = await bal(tB), await bal(tA)
        check("2 view válida cuenta y acredita +5 C al creador y +1 C al espectador", v1.get("counted") is True and bB1["C"] - bB0["C"] == 5 and bA1["C"] - bA0["C"] == 1, f"creador +{bB1['C'] - bB0['C']} C · espectador +{bA1['C'] - bA0['C']} C · {v1.get('octo')}")
        check("2 la view NO mueve A ni B", bB1["A"] == bB0["A"] and bB1["B"] == bB0["B"] and bA1["A"] == bA0["A"] and bA1["B"] == bA0["B"])
        r = await c.post(f"{API}/posts/{vid}/view", json={"kind": "valid", "watched_pct": 90}, headers=H(tA)); v2 = r.json()
        bB2, bA2 = await bal(tB), await bal(tA)
        check("2 repetir la view antes de 30 min: no cuenta y no acredita a nadie", v2.get("counted") is False and bB2 == bB1 and bA2 == bA1, str(v2))
        r = await c.post(f"{API}/posts/{vid}/view", json={"kind": "valid", "watched_pct": 30}, headers=H(tB)); check("2 view <50 % no cuenta", r.json().get("counted") is False)
        r = await c.post(f"{API}/posts/{vid}/view", json={"kind": "valid", "watched_pct": 95}, headers=H(tB)); check("2 el creador viendo su propio video no se acredita C", r.json().get("counted") is True and (r.json().get("octo") or {}).get("creator") is None and (await bal(tB))["C"] == bB2["C"])
        cur = mdb.views_settlement_cursors.find_one({"video_id": vid})
        from services import ledger as L
        st = await L.settle_views()
        check("2 la liquidación de views ya NO genera dinero (modo octo_c) y solo avanza el cursor", st.get("entries_created") == 0 and st.get("mode") == "octo_c" and mdb.ledger.count_documents({"source": "views", "ref.video_id": vid}) == 0, str(st)[:120])

        # ── 4. like único: +1 B al creador; quitar y reponer no vuelve a acreditar ──
        b0 = (await bal(tB))["B"]
        r = await c.post(f"{API}/posts/{vid}/like", json={"liked": True}, headers=H(tA)); l1 = r.json()
        b1 = (await bal(tB))["B"]
        check("4 like de otro usuario acredita +1 B al creador", l1.get("liked") is True and b1 - b0 == 1, f"+{b1 - b0}")
        await c.post(f"{API}/posts/{vid}/like", json={"liked": False}, headers=H(tA))
        await c.post(f"{API}/posts/{vid}/like", json={"liked": True}, headers=H(tA))
        await c.post(f"{API}/posts/{vid}/like", headers=H(tA)); await c.post(f"{API}/posts/{vid}/like", headers=H(tA))
        b2 = (await bal(tB))["B"]
        check("4 quitar y reponer el like (varias veces) no vuelve a acreditar", b2 == b1 and mdb.octo_movements.count_documents({"idem": f"like:{vid}:{uA}"}) == 1, f"B={b2}")
        r = await c.post(f"{API}/posts/{vid}/like", json={"liked": True}, headers=H(tB)); check("4 auto-like no acredita", (await bal(tB))["B"] == b2)
        r = await c.post(f"{API}/posts/{vid}/comments", json={"content": "Comentario QA Octo"}, headers=H(tA)); cid = (r.json().get("id") or (r.json().get("comment") or {}).get("id"))
        b3 = (await bal(tB))["B"]
        check("4b comentario recibido acredita +2 B (idempotente por comentario)", b3 - b2 == 2 and mdb.octo_movements.count_documents({"idem": f"comment:{cid}"}) == 1, f"+{b3 - b2}")
        r = await c.post(f"{API}/posts/{vid}/bookmark", headers=H(tA)); b4 = (await bal(tB))["B"]
        await c.post(f"{API}/posts/{vid}/bookmark", headers=H(tA)); await c.post(f"{API}/posts/{vid}/bookmark", headers=H(tA)); b5 = (await bal(tB))["B"]
        check("4c guardar el video acredita +3 B una vez (quitar/volver a guardar no repite)", b4 - b3 == 3 and b5 == b4, f"+{b4 - b3}, luego {b5 - b4}")

        # ── 5. regalos con C, A y B: baja la moneda del comprador, el creador recibe la misma menos 30 %, no se mueven las otras ──
        live_id = "qa_live_" + uuid.uuid4().hex[:8]
        mdb.lives.insert_one({"id": live_id, "host_id": uB, "status": "live", "allow_gifts": True, "title": "Live QA Octo", "created_at": time.strftime("%Y-%m-%dT%H:%M:%S+00:00")})
        await seed(uA, "C", 300); await seed(uA, "B", 1000); await seed(uA, "A", 2000)
        gifts = (await c.get(f"{API}/credits/gifts")).json()
        heart = next(g for g in gifts["gifts"] if g["id"] == "heart")
        check("5 catálogo muestra precios en A, B y C", heart.get("prices") == {"A": 50, "B": 50, "C": 50} and gifts.get("bruno_fee_pct") == 30, str(heart.get("prices")))
        for cur_ in ("C", "A", "B"):
            a0, b0_ = await bal(tA), await bal(tB)
            lb0 = (await O.balances(uB))["A"]
            r = await c.post(f"{API}/credits/gift", json={"live_id": live_id, "gift_id": "heart", "quantity": 2, "currency": cur_}, headers=H(tA)); g = r.json()
            a1, b1_ = await bal(tA), await bal(tB)
            others = [x for x in ("A", "B", "C") if x != cur_]
            spent = a0[cur_] - a1[cur_]; got = b1_[cur_] - b0_[cur_]
            check(f"5 regalo con {cur_}: comprador −100 {cur_}, creador +70 {cur_} (30 % plataforma)", r.status_code == 200 and spent == 100 and got == 70 and g.get("creator_received") == 70, f"status {r.status_code} · −{spent} / +{got} · {str(g)[:100]}")
            check(f"5 regalo con {cur_}: NO se mueven {others[0]} ni {others[1]} (ni comprador ni creador)", all(a0[o] == a1[o] and b0_[o] == b1_[o] for o in others), str({o: (a0[o] - a1[o], b1_[o] - b0_[o]) for o in others}))
            if cur_ == "A":
                le = mdb.ledger.find_one({"user_id": uB, "source": "gift", "ref.gift_id": g and mdb.live_gifts.find_one({"from_user_id": uA, "octo_currency": "A"}, sort=[("created_at", -1)])["id"]})
                check("5 regalo con A: el creador lo recibe en su libro (retirable) con 30 % de corte", bool(le) and le["gross_minor"] == 100 and le["bruno_fee_minor"] == 30 and le["net_minor"] == 70, str(le and (le['gross_minor'], le['bruno_fee_minor'], le['net_minor'])))
            else:
                pf = mdb.octo_movements.find_one({"user_id": "platform", "currency": cur_, "kind": "gift_fee"}, sort=[("created_at", -1)])
                check(f"5 regalo con {cur_}: el 30 % queda registrado a nombre de la plataforma", bool(pf) and pf["amount"] == 30)
        r = await c.post(f"{API}/credits/gift", json={"live_id": live_id, "gift_id": "octopus", "quantity": 50, "currency": "C"}, headers=H(tA))
        check("5 regalo sin saldo suficiente en C → 402 y no mueve nada", r.status_code == 402 and (r.json().get("detail") or {}).get("currency") == "C", r.text[:120])
        r = await c.post(f"{API}/credits/gift", json={"live_id": live_id, "gift_id": "heart", "quantity": 1, "currency": "A"}, headers=H(tB)); check("5 nadie se regala a sí mismo (400)", r.status_code == 400)

        # ── 6. transferir B a otro @: exacto; a uno mismo rechazado; más que el saldo rechazado ──
        a0, b0_ = await bal(tA), await bal(tB)
        r = await c.post(f"{API}/octo/transfer", json={"to_username": "testb.qa", "currency": "B", "amount": 25, "note": "QA"}, headers=H(tA)); tr = r.json()
        a1, b1_ = await bal(tA), await bal(tB)
        check("6 transferir 25 B: saldos exactos (−25 / +25), llega como B, sin corte", r.status_code == 200 and a0["B"] - a1["B"] == 25 and b1_["B"] - b0_["B"] == 25 and a0["A"] == a1["A"] and a0["C"] == a1["C"], f"{r.status_code} −{a0['B'] - a1['B']} / +{b1_['B'] - b0_['B']}")
        r = await c.post(f"{API}/octo/transfer", json={"to_username": "@testa.qa", "currency": "B", "amount": 5}, headers=H(tA)); check("6 transferirse a uno mismo → 400", r.status_code == 400 and "ti mismo" in r.text, r.text[:100])
        r = await c.post(f"{API}/octo/transfer", json={"to_username": "testb.qa", "currency": "C", "amount": a1["C"] + 1}, headers=H(tA)); check("6 transferir más que el saldo → 402 y nada se mueve", r.status_code == 402 and (await bal(tA))["C"] == a1["C"] and (await bal(tA))["B"] == a1["B"], r.text[:100])
        r = await c.post(f"{API}/octo/transfer", json={"to_username": "no_existe_qa_xyz", "currency": "B", "amount": 1}, headers=H(tA)); check("6 @ inexistente → 400", r.status_code == 400)
        r = await c.post(f"{API}/octo/transfer", json={"to_username": "testb.qa", "currency": "C", "amount": 10}, headers=H(tA)); a2, b2_ = await bal(tA), await bal(tB)
        check("6 transferir C conserva la moneda (C→C)", r.status_code == 200 and a1["C"] - a2["C"] == 10 and b2_["C"] - b1_["C"] == 10)
        r = await c.post(f"{API}/octo/transfer", json={"to_username": "testb.qa", "currency": "A", "amount": 150}, headers=H(tA)); a3, b3_ = await bal(tA), await bal(tB)
        check("6 transferir A (1,50 USD): sale de A y llega como A comprado (no retirable)", r.status_code == 200 and a2["A"] - a3["A"] == 150 and b3_["A"] - b2_["A"] == 150 and (await O.balances(uB))["A"]["purchased"] >= 150)
        idem = str(uuid.uuid4())
        r1 = await c.post(f"{API}/octo/transfer", json={"to_username": "testb.qa", "currency": "B", "amount": 3, "idem": idem}, headers=H(tA)); r2 = await c.post(f"{API}/octo/transfer", json={"to_username": "testb.qa", "currency": "B", "amount": 3, "idem": idem}, headers=H(tA))
        check("9a reintento de la misma transferencia (idem) no descuenta dos veces", r1.json().get("status") == "ok" and r2.json().get("status") == "duplicate" and (await bal(tA))["B"] == a3["B"] - 3)

        # ── 7. marketplace con descuento B: vendedor cobra el valor completo en A, la B baja y queda quemada, totales cuadran ──
        r = await c.post(f"{API}/marketplace/products", json={"title": "Producto QA Octo", "description": "Descuento con Octo B", "price": 20, "currency": "USD", "category": "other", "images": ["https://picsum.photos/seed/octo/400"], "chat_delivery": True, "stock": 50, "condition": "new", "shipping_available": False}, headers=H(tB)); pid = r.json()["id"]
        q = (await c.post(f"{API}/money/quote", json={"kind": "marketplace", "ref_id": pid, "quantity": 1, "origin_url": API, "octo_b": 100000}, headers=H(tA))).json()
        check("7 cotización: tope de B = 20 % del precio (400 B = 4,00 US$), total con tarjeta 16,00, valor 20,00", (q.get("octo_b") or {}).get("max_b") == 400 and q["octo_b"]["applied_b"] == 400 and q["total"] == 16.0 and q["value_total"] == 20.0 and q["bruno_fee"] == 1.0, str(q.get("octo_b")) + f" total={q.get('total')}")
        bA_before = (await bal(tA))["B"]
        sellerA_before = (await O.balances(uB))["A"]["earned_available"]
        co = (await c.post(f"{API}/money/checkout", json={"kind": "marketplace", "ref_id": pid, "quantity": 1, "origin_url": API, "octo_b": 400}, headers=H(tA))).json()
        sess = stripe.checkout.Session.retrieve(co["session_id"])
        check("7 checkout: Stripe cobra 16,00 y la B queda reservada (−400)", sess.get("amount_total") == 1600 and bA_before - (await bal(tA))["B"] == 400, f"amount_total={sess.get('amount_total')}")
        hold = mdb.octo_movements.find_one({"idem": f"mkt_b_hold:{co['ledger_id']}"}, {"_id": 0}); check("7 movimiento de reserva registrado", bool(hold) and hold["kind"] == "marketplace_discount_hold" and hold["amount"] == -400)
        pi_id = "pi_test_" + uuid.uuid4().hex[:8]
        s = signed(ev("checkout.session.completed", {"id": co["session_id"], "object": "checkout.session", "mode": "payment", "payment_status": "paid", "payment_intent": pi_id, "amount_total": 1600}))
        r = await c.post(f"{API}/stripe/webhook", content=s["body"], headers=s["headers"]); await asyncio.sleep(1.5)
        o = mdb.marketplace_orders.find_one({"ledger_id": co["ledger_id"]}, {"_id": 0})
        check("7 pedido: valor 2000 = cobrado 1600 + B quemada 400 (totales cuadran)", bool(o) and o["total_minor"] == 2000 and o["charged_minor"] == 1600 and o["octo_b_minor"] == 400 and o["charged_minor"] + o["octo_b_minor"] == o["total_minor"], str(o and (o['total_minor'], o['charged_minor'], o['octo_b_minor'])))
        led = mdb.ledger.find_one({"user_id": uB, "ref.payment_intent": pi_id})
        check("7 vendedor recibe el valor COMPLETO en A: bruto 2000, comisión 5 % = 100, neto = 2000 − 100 − Stripe", bool(led) and led["gross_minor"] == 2000 and led["bruno_fee_minor"] == 100 and led["net_minor"] == 2000 - 100 - led["stripe_fee_minor"], str(led and (led['gross_minor'], led['bruno_fee_minor'], led['stripe_fee_minor'], led['net_minor'])))
        sellerA_after = (await O.balances(uB))["A"]["earned_available"]
        check("7 el saldo A del vendedor sube exactamente el neto", led and sellerA_after - sellerA_before == led["net_minor"], f"+{sellerA_after - sellerA_before}")
        sub = mdb.ledger.find_one({"user_id": "platform", "source": "octo_subsidy", "ref.payment_intent": pi_id})
        check("7 la plataforma asienta el descuento cubierto (−400) y la B queda QUEMADA en el ledger Octo", bool(sub) and sub["net_minor"] == -400 and mdb.octo_movements.find_one({"idem": f"mkt_b_hold:{co['ledger_id']}"})["kind"] == "marketplace_discount_burn")
        check("7 la B del comprador bajó 400 (quemada) y no volvió; solo suma los +20 B de compra completada", bA_before - (await bal(tA))["B"] == 400 - 20, f"neto {bA_before - (await bal(tA))['B']}")
        check("7 compra/venta completadas acreditan +20 B comprador y +30 B vendedor (una vez)", mdb.octo_movements.count_documents({"idem": f"mkt_buy:{o['id']}", "amount": 20}) == 1 and mdb.octo_movements.count_documents({"idem": f"mkt_sell:{o['id']}", "amount": 30}) == 1)
        # reserva devuelta si la sesión expira
        co2 = (await c.post(f"{API}/money/checkout", json={"kind": "marketplace", "ref_id": pid, "quantity": 1, "origin_url": API, "octo_b": 100}, headers=H(tA))).json()
        bx = (await bal(tA))["B"]
        s = signed(ev("checkout.session.expired", {"id": co2["session_id"], "object": "checkout.session", "metadata": {"ledger_id": co2["ledger_id"]}}))
        await c.post(f"{API}/stripe/webhook", content=s["body"], headers=s["headers"]); await asyncio.sleep(0.8)
        check("7 si la sesión expira, la B reservada se devuelve", (await bal(tA))["B"] - bx == 100)

        # ── 9. idempotencia: webhook repetido, like repetido, ganancia repetida ──
        r = await c.post(f"{API}/stripe/webhook", content=signed(ev("checkout.session.completed", {"id": co["session_id"], "object": "checkout.session", "mode": "payment", "payment_status": "paid", "payment_intent": pi_id}))["body"], headers=signed(ev("checkout.session.completed", {"id": co["session_id"], "object": "checkout.session", "mode": "payment", "payment_status": "paid", "payment_intent": pi_id}))["headers"])
        check("9b reenviar el webhook de pago no duplica abonos ni +B", mdb.ledger.count_documents({"user_id": uB, "ref.payment_intent": pi_id}) == 1 and mdb.octo_movements.count_documents({"idem": f"mkt_sell:{o['id']}"}) == 1 and mdb.octo_movements.count_documents({"idem": f"mkt_buy:{o['id']}"}) == 1)
        e1 = await O.earn(uB, "comment_received", idem=f"comment:{cid}"); check("9c reprocesar el mismo evento de ganancia → duplicate, 0 acreditado", e1.get("reason") == "duplicate" and e1.get("credited") == 0)
        n_before = mdb.octo_movements.count_documents({"user_id": uB})
        await c.post(f"{API}/posts/{vid}/like", json={"liked": True}, headers=H(tA)); await c.post(f"{API}/posts/{vid}/view", json={"kind": "valid", "watched_pct": 80}, headers=H(tA))
        check("9d like y view repetidos no crean movimientos nuevos", mdb.octo_movements.count_documents({"user_id": uB}) == n_before)
        check("9e índice único de idempotencia activo", any(i.get("unique") for i in mdb.octo_movements.index_information().values()))

        # ── 8. billetera: tres saldos + historial con moneda y concepto ──
        wA = await wallet(tA); wB = await wallet(tB)
        kindsA = {(h["currency"], h["kind"]) for h in wA["history"]}; kindsB = {(h["currency"], h["kind"]) for h in wB["history"]}
        check("8 la billetera muestra los tres saldos con nombre", all(k in wA["balances"] for k in ("A", "B", "C")) and wA["balances"]["B"]["name"].startswith("Octo Plata") and wA["balances"]["C"]["name"].startswith("Octo Bronce"))
        check("8 historial del comprador: regalos en A/B/C, transferencias, descuento quemado, view, compra", {("C", "gift_sent"), ("A", "gift_sent"), ("B", "gift_sent"), ("B", "transfer_out"), ("C", "transfer_out"), ("A", "transfer_out"), ("B", "marketplace_discount_burn"), ("C", "earn"), ("B", "earn")} <= kindsA, str(sorted(kindsA))[:300])
        check("8 historial del creador: views (C), likes/comentarios/guardados/uploads (B), regalos recibidos, transferencias, venta (A)", {("C", "earn"), ("B", "earn"), ("C", "gift_received"), ("B", "gift_received"), ("A", "earn_gift"), ("B", "transfer_in"), ("A", "transfer_in"), ("A", "earn_marketplace")} <= kindsB, str(sorted(kindsB))[:300])
        check("8 cada movimiento trae moneda, concepto, monto y fecha", all(h.get("currency") and h.get("concept") and "amount" in h and h.get("created_at") for h in wA["history"] + wB["history"]))
        check("8 tabla de ganancias y progreso diario expuestos", set(wA["config"]["earn"]) >= {"video_upload", "like_received", "view_received", "view_watched", "referral"} and "video_upload" in wA["earned_today"])

        # ── extra: plantilla premium pagada con Octo C (circuito cerrado) ──
        r = await c.post(f"{API}/smart/events", json={"title": "Evento QA Octo", "market": "US"}, headers=H(tA)); evd = r.json(); eid = evd.get("id")
        if eid:
            c0 = (await bal(tA))["C"]
            r = await c.post(f"{API}/octo/pay/event-template/{eid}", json={"template_id": "tpl_noche_dorada", "currency": "C"}, headers=H(tA)); tp = r.json()
            e2 = mdb.events.find_one({"id": eid}, {"_id": 0, "templates_owned": 1, "template_id": 1})
            check("extra plantilla premium con C: −199 C, plantilla desbloqueada y aplicada, sin pasar por Stripe", r.status_code == 200 and tp.get("amount") == 199 and c0 - (await bal(tA))["C"] == 199 and "tpl_noche_dorada" in (e2 or {}).get("templates_owned", []), f"{r.status_code} {str(tp)[:120]}")
            r = await c.post(f"{API}/octo/pay/event-template/{eid}", json={"template_id": "tpl_noche_dorada", "currency": "B"}, headers=H(tA)); check("extra plantilla ya comprada → 409 (no cobra dos veces)", r.status_code == 409)
            mdb.events.delete_one({"id": eid}); mdb.event_purchases.delete_many({"event_id": eid})
        else:
            check("extra plantilla premium con Octo (no se pudo crear el evento QA)", False, str(evd)[:120])

        # ── extra: referido completa su registro → +50 B al referidor (una vez) ──
        tag = uuid.uuid4().hex[:6]
        r = await c.post(f"{API}/auth/register", json={"email": f"qa_octo_ref_{tag}@example.com", "password": PW, "name": "QA Ref", "username": f"qaref{tag}", "platform": "web"}); nu = r.json()
        if r.status_code in (200, 201) and nu.get("access_token"):
            tN, uN = nu["access_token"], nu["user"]["id"]
            b0 = (await bal(tB))["B"]
            r = await c.post(f"{API}/octo/referral/claim", json={"ref": f"@qaref{tag}"}, headers=H(tN)); check("extra referido: no puede referirse a sí mismo (400)", r.status_code == 400)
            r = await c.post(f"{API}/octo/referral/claim", json={"ref": "testb.qa"}, headers=H(tN)); cl = r.json()
            check("extra referido vinculado, sin acreditar hasta verificar el correo", r.status_code == 200 and cl.get("linked") and cl.get("credited_now") is False and (await bal(tB))["B"] == b0, r.text[:120])
            r = await c.post(f"{API}/octo/referral/claim", json={"ref": "testa.qa"}, headers=H(tN)); check("extra segundo referidor rechazado (400)", r.status_code == 400)
            from routers.email_verify import _mark_verified
            await _mark_verified(uN, f"qa_octo_ref_{tag}@example.com"); await _mark_verified(uN, f"qa_octo_ref_{tag}@example.com")
            check("extra al verificar el correo el referidor recibe +50 B UNA vez (doble verificación no duplica)", (await bal(tB))["B"] - b0 == 50 and mdb.octo_movements.count_documents({"idem": f"referral:{uN}"}) == 1, f"+{(await bal(tB))['B'] - b0}")
            for coll in ("users", "user_profiles", "credit_wallets", "octo_wallets", "sessions", "refresh_tokens", "email_verifications"):
                mdb[coll].delete_many({"$or": [{"id": uN}, {"user_id": uN}]})
        else:
            check("extra referido (no se pudo crear la cuenta QA)", False, r.text[:120])

        # limpieza
        mdb.lives.delete_one({"id": live_id})
        await c.delete(f"{API}/marketplace/products/{pid}", headers=H(tB))
    failed = [n for n, ok in R if not ok]
    print(f"\n{len(R) - len(failed)}/{len(R)} passed")
    if failed:
        print("FAILED:", failed); sys.exit(1)

asyncio.run(main())
