"""Planes $30 · Fase 1 (pago primero) + Fase 2 (formularios). cd /app/backend && python3 tests/test_plans_api.py"""
import asyncio, sys, uuid, requests
sys.path.insert(0, "/app/backend")
from dotenv import load_dotenv
load_dotenv("/app/backend/.env")

FRONT = open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].split("\n")[0].strip()
API = FRONT + "/api"
H_ORIGIN = {"Origin": FRONT}
R = []
def ok(n, c, x=""):
    R.append(bool(c)); print(("✅" if c else "❌"), n, "" if c else x)

async def main():
    from server import db
    from routers import bruno_plans as BP
    import stripe

    # --- público: planes y páginas
    r = requests.get(f"{API}/bruno-service/plans"); d = r.json()
    ok("GET /plans público: A y B a US$30", r.status_code == 200 and d["plans"]["A"]["price_usd"] == 30 and d["plans"]["B"]["max_products"] == 20, r.text[:200])
    for path in ("/servicios/tarjeta-bruno/", "/servicios/tienda-mall/"):
        h = requests.get(FRONT + path).text
        ok(f"landing {path} servida con panel de pago (pay.js) y sin form.js", "pay.js" in h and "form.js" not in h and 'data-testid="plan-pay-panel"' in h, len(h))
    ok("landing B con copy de tienda (20 productos)", "Hasta 20 productos" in requests.get(FRONT + "/servicios/tienda-mall/").text)
    r = requests.post(f"{API}/bruno-service/requests", data={"requestId": str(uuid.uuid4()), "type": "Personal", "name": "x", "email": "a@b.co", "cardName": "x", "consent": "on", "description": "d"}, headers=H_ORIGIN)
    ok("formulario viejo sin pago → 410", r.status_code == 410, r.status_code)

    # --- Stripe: checkout del plan (sin Payment Link en Preview) crea sesión con metadata bruno_plan
    r = requests.post(f"{API}/bruno-service/plans/A/checkout", json={"language": "es"}, headers=H_ORIGIN)
    ok("POST /plans/A/checkout → URL de Stripe Checkout", r.status_code == 200 and r.json()["kind"] == "checkout" and r.json()["url"].startswith("https://checkout.stripe.com"), r.text[:200])
    sid = r.json()["session_id"]
    # sin pagar: claim → paid False y no hay orden
    r = requests.post(f"{API}/bruno-service/plans/claim", json={"session_id": sid}, headers=H_ORIGIN)
    ok("claim sin pagar → paid=false, sin orden", r.status_code == 200 and r.json()["paid"] is False, r.text[:200])
    ok("sin pago no existe orden", await db.service_requests.count_documents({"plan_session_id": sid}) == 0)

    # --- simular pago confirmado (Stripe test): parcheamos la lectura de la sesión como haría el webhook con la sesión pagada
    email = f"qa.plan.{uuid.uuid4().hex[:6]}@example.com"
    class FakeSession(dict):
        def __getattr__(self, k):
            return self.get(k)
    fake = FakeSession(id=sid, metadata={"kind": "bruno_plan", "plan": "A", "language": "es"}, payment_status="paid", amount_total=3000, currency="usd", customer_details={"email": email, "name": "QA Plan A"}, customer_email=email, payment_intent="pi_qa_" + sid[-6:])
    real_retrieve = stripe.checkout.Session.retrieve
    stripe.checkout.Session.retrieve = lambda *a, **k: fake
    try:
        res1 = await BP.claim_stripe_session(sid, by="webhook:stripe")
        res2 = await BP.claim_stripe_session(sid, by="return:stripe")  # idempotente (retorno + webhook)
    finally:
        stripe.checkout.Session.retrieve = real_retrieve
    ok("pago confirmado → orden creada PAGADA (plan A)", res1["paid"] and res1["created"] and res1.get("form_token"), res1)
    ok("segundo claim no duplica", res2["paid"] and res2["created"] is False and res2["order_id"] == res1["order_id"], res2)
    oid, tok = res1["order_id"], res1["form_token"]
    o = await db.service_requests.find_one({"id": oid}, {"_id": 0})
    ok("orden: flow=plan, plan=A, payment paid, estado PAGADO, correo del pagador", o["flow"] == "plan" and o["plan"] == "A" and o["payment_status"] == "paid" and o["production_status"] == "paid" and o["email"] == email, {k: o.get(k) for k in ("flow", "plan", "payment_status", "production_status", "email")})
    ok("correo al pagador con enlace del formulario registrado", any(c["kind"] == "plan_form_link" for c in o.get("client_emails", [])), o.get("client_emails"))

    # --- acceso al formulario
    r = requests.get(f"{API}/bruno-service/plans/orders/{oid}/form")
    ok("formulario sin token ni sesión → 403", r.status_code == 403, r.status_code)
    r = requests.get(f"{API}/bruno-service/plans/orders/{oid}/form", params={"t": "malo"})
    ok("formulario con token incorrecto → 403", r.status_code == 403, r.status_code)
    r = requests.get(f"{API}/bruno-service/plans/orders/{oid}/form", params={"t": tok})
    ok("formulario con token → 200, plan A, PAGADO", r.status_code == 200 and r.json()["plan"]["id"] == "A" and r.json()["payment_status"] == "paid", r.text[:200])
    # orden NO pagada (Wompi pendiente) → 402
    wd = await db.service_requests.find_one({"flow": "plan", "payment_status": {"$ne": "paid"}}, {"_id": 0, "id": 1})
    if not wd:
        o2 = BP._mk_order("B", "CO", "qa.pending@example.com", "QA", "es", "wompi"); await db.service_requests.insert_one(dict(o2)); wd = {"id": o2["id"]}
    t2 = await BP._issue_form_token(wd["id"])
    r = requests.get(f"{API}/bruno-service/plans/orders/{wd['id']}/form", params={"t": t2})
    ok("orden sin pago confirmado → 402 aunque tenga token", r.status_code == 402, r.status_code)
    r = requests.post(f"{API}/bruno-service/plans/orders/{wd['id']}/form", json={"consent": True, "form": {}}, params={"t": t2}, headers=H_ORIGIN)
    ok("envío de formulario sin pago → 402", r.status_code == 402, r.status_code)

    # --- Plan A: envío del formulario
    r = requests.get(f"{API}/bruno-service/plans/username-check", params={"u": "viewerdos"})
    ok("verificación de @usuario (ocupado)", r.status_code == 200 and r.json()["available"] is False, r.text[:120])
    formA = {"full_name": "QA Plan A", "username": "qa_plan_" + uuid.uuid4().hex[:5], "card_type": "negocio", "email": email, "phone": "+57 300 000 0000", "links": [{"label": "Instagram", "url": "https://instagram.com/qa"}], "template": "modern", "accent": "#2563EB", "language": "es", "notes": "Prueba"}
    r = requests.post(f"{API}/bruno-service/plans/orders/{oid}/form", json={"consent": False, "form": formA}, params={"t": tok}, headers=H_ORIGIN)
    ok("sin autorización → 400", r.status_code == 400, r.status_code)
    r = requests.post(f"{API}/bruno-service/plans/orders/{oid}/form", json={"consent": True, "form": formA}, params={"t": tok}, headers=H_ORIGIN)
    ok("formulario A enviado → 200 submitted", r.status_code == 200 and r.json()["form_status"] == "submitted", r.text[:200])
    o = await db.service_requests.find_one({"id": oid}, {"_id": 0})
    ok("formulario guardado en la orden (form.username, card_name=nombre)", o["form"]["username"] == formA["username"] and o["card_name"] == "QA Plan A" and o["form_status"] == "submitted", (o.get("card_name"), o.get("form_status")))
    ok("correo a bruno@brunocard.com registrado (form_email_status)", o.get("form_email_status") in ("accepted", "retrying", "pending_configuration"), o.get("form_email_status"))
    r = requests.post(f"{API}/bruno-service/plans/orders/{oid}/form", json={"consent": True, "form": formA}, params={"t": tok}, headers=H_ORIGIN)
    ok("reenvío del mismo formulario → 409", r.status_code == 409, r.status_code)

    # --- Plan B: orden pagada simulada + 21 productos rechazados + 20 OK
    sidB = "cs_test_qa_" + uuid.uuid4().hex[:10]
    emailB = "delivered@resend.dev"
    fakeB = FakeSession(id=sidB, metadata={"kind": "bruno_plan", "plan": "B", "language": "en"}, payment_status="paid", amount_total=3000, currency="usd", customer_details={"email": emailB, "name": "QA Plan B"}, customer_email=emailB, payment_intent="pi_qa_b")
    stripe.checkout.Session.retrieve = lambda *a, **k: fakeB
    try:
        resB = await BP.claim_stripe_session(sidB, by="webhook:stripe")
    finally:
        stripe.checkout.Session.retrieve = real_retrieve
    oidB, tokB = resB["order_id"], resB["form_token"]
    prods = [{"name": f"Producto {i + 1}", "price": 10 + i, "description": "d", "category": "General"} for i in range(21)]
    base = {"owner": {"name": "QA Owner", "email": emailB, "phone": "+1 555"}, "business": {"name": "QA Biz"}, "store_type": "products", "store_name": "QA Store", "store_description": "desc", "address": "Calle 1", "payment_inside": ["stripe"], "payment_outside": ["cash"], "template": "classic", "accent": "#FF6A00", "language": "en"}
    r = requests.post(f"{API}/bruno-service/plans/orders/{oidB}/form", json={"consent": True, "form": {**base, "products": prods}}, params={"t": tokB}, headers=H_ORIGIN)
    ok("21 productos → 400 con mensaje de extra futuro", r.status_code == 400 and "20" in r.json().get("error", ""), r.text[:300])
    r = requests.post(f"{API}/bruno-service/plans/orders/{oidB}/form", json={"consent": True, "form": {**base, "products": prods[:20], "extra_products_interest": True}}, params={"t": tokB}, headers=H_ORIGIN)
    ok("20 productos → 200", r.status_code == 200 and r.json()["products"] == 20, r.text[:200])
    oB = await db.service_requests.find_one({"id": oidB}, {"_id": 0})
    ok("orden B guarda 20 productos, store_name y tipo", len(oB["form"]["products"]) == 20 and oB["card_name"] == "QA Store" and oB["type"].startswith("Plan B"), (len(oB["form"]["products"]), oB.get("card_name"), oB.get("type")))

    # --- Wompi (Colombia): orden pendiente → confirmada por el proveedor → enlace al formulario
    from routers import bruno_orders as BO
    r = requests.post(f"{API}/bruno-service/plans/B/wompi-checkout", json={"email": "qa.wompi@example.com", "name": "QA Wompi", "language": "es"}, headers=H_ORIGIN)
    wompi_ready = requests.get(f"{API}/bruno-service/plans").json()["wompi_ready"]
    if wompi_ready:
        ok("POST /plans/B/wompi-checkout → URL de Wompi (COP $30.000)", r.status_code == 200 and r.json()["url"].startswith("https://checkout.wompi.co") and "amount-in-cents=3000000" in r.json()["url"], r.text[:200])
        oidW = r.json()["order_id"]
        st = requests.get(f"{API}/bruno-service/plans/orders/{oidW}/status").json()
        ok("estado Wompi antes de pagar: paid=false, sin form_token", st["paid"] is False and "form_token" not in st, st)
        tw = await BP._issue_form_token(oidW)
        ok("formulario Wompi sin pago → 402", requests.get(f"{API}/bruno-service/plans/orders/{oidW}/form", params={"t": tw}).status_code == 402)
        await BO._mark_paid(oidW, "wompi", "tx_qa_" + uuid.uuid4().hex[:6], 30000, "COP", by="webhook:wompi")
        oW = await db.service_requests.find_one({"id": oidW}, {"_id": 0})
        ok("Wompi confirmado → PAGADO + correo con enlace al formulario", oW["payment_status"] == "paid" and oW["production_status"] == "paid" and any(c["kind"] == "plan_form_link" for c in oW.get("client_emails", [])), (oW.get("payment_status"), oW.get("production_status")))
        ok("formulario Wompi con pago → 200", requests.get(f"{API}/bruno-service/plans/orders/{oidW}/form", params={"t": tw}).status_code == 200)
        await db.service_requests.delete_one({"id": oidW, "email": "qa.wompi@example.com"}); await db.service_payments.delete_many({"order_id": oidW})
    else:
        ok("Wompi no configurado en este entorno → 503 explicado", r.status_code == 503, r.status_code)

    # --- admin ve las órdenes con plan y formulario
    j = requests.post(f"{API}/auth/login", json={"email": "@bruno", "password": "Andru1101"}).json(); HA = {"Authorization": f"Bearer {j['access_token']}"}
    rows = requests.get(f"{API}/bruno-service/orders", headers=HA).json()
    ok("admin: ambas órdenes listadas con plan y form_status", all(any(x["id"] == i and x.get("plan") and x.get("form_status") == "submitted" for x in rows) for i in (oid, oidB)))
    det = requests.get(f"{API}/bruno-service/orders/{oidB}", headers=HA).json()
    ok("admin detalle B: formulario y productos visibles", det.get("plan") == "B" and len(det["form"]["products"]) == 20)
    rs = requests.post(f"{API}/bruno-service/plans/admin/orders/{oidB}/resend-form-email", headers=HA)
    ok("admin: reenviar formulario al equipo", rs.status_code == 200 and rs.json()["form_email_status"] in ("accepted", "retrying", "pending_configuration"), rs.text[:150])
    # ciclo PAGADO → EN CREACIÓN → ENTREGADO
    st = requests.post(f"{API}/bruno-service/plans/orders/{oidB}/stage", json={"stage": "delivered", "store_url": "http://inseguro"}, headers=HA)
    ok("entrega con enlace no https → 400", st.status_code == 400, st.text[:120])
    st = requests.post(f"{API}/bruno-service/plans/orders/{oidB}/stage", json={"stage": "in_preparation"}, headers=HA)
    ok("marcar EN CREACIÓN", st.status_code == 200 and st.json()["production_status"] == "in_preparation", st.text[:120])
    st = requests.post(f"{API}/bruno-service/plans/orders/{oidB}/stage", json={"stage": "delivered", "profile_url": f"{FRONT}/@qa", "store_url": f"{FRONT}/mall/store/qa", "note": "Listo"}, headers=HA)
    ok("marcar ENTREGADO → correo de entrega al cliente", st.status_code == 200 and st.json()["production_status"] == "delivered" and st.json()["email_status"] in ("accepted", "retrying", "pending_configuration"), st.text[:200])
    oB2 = await db.service_requests.find_one({"id": oidB}, {"_id": 0})
    ok("orden guarda delivered_at/by y enlaces de entrega", oB2["production_status"] == "delivered" and oB2.get("delivered_by") and oB2["delivery"]["store_url"].endswith("/qa") and any(c["kind"] == "plan_delivered" for c in oB2.get("client_emails", [])), (oB2.get("delivered_by"), oB2.get("delivery")))
    ok("orden entregada no se puede volver a mover (409)", requests.post(f"{API}/bruno-service/plans/orders/{oidB}/stage", json={"stage": "in_preparation"}, headers=HA).status_code == 409)
    ok("usuario normal no puede cambiar etapas (403)", requests.post(f"{API}/bruno-service/plans/orders/{oid}/stage", json={"stage": "in_preparation"}, headers={"Authorization": "Bearer " + requests.post(f"{API}/auth/login", json={"email": "@viewerdos", "password": "Test1234!"}).json()["access_token"]}).status_code == 403)
    # caducidad de pagos iniciados y no confirmados (2 h) al listar
    old = BP._mk_order("A", "US", "qa.expired@example.com", "QA", "es", "wompi"); old["created_at"] = "2020-01-01T00:00:00+00:00"; old["payment_status"] = "pending"
    await db.service_requests.insert_one(dict(old))
    rows2 = requests.get(f"{API}/bruno-service/orders", headers=HA).json()
    oe = await db.service_requests.find_one({"id": old["id"]}, {"_id": 0, "production_status": 1, "expired": 1})
    ok("orden de plan pendiente >2 h caduca (cancelada, expired) y no aparece en «Todos»", oe["production_status"] == "cancelled" and oe.get("expired") is True and not any(r["id"] == old["id"] for r in rows2), oe)
    ok("…pero sí aparece al filtrar cancelados", any(r["id"] == old["id"] for r in requests.get(f"{API}/bruno-service/orders", params={"status": "cancelled"}, headers=HA).json()))
    await db.service_requests.delete_one({"id": old["id"], "email": "qa.expired@example.com"})
    adm = requests.get(f"{API}/bruno-service/plans/admin", headers=HA)
    ok("admin config planes (modo Stripe, nota Preview)", adm.status_code == 200 and adm.json()["stripe_mode"] and "A" in adm.json()["plans"], adm.text[:200])
    gen = requests.post(f"{API}/bruno-service/plans/admin/generate", headers=HA)
    ok("generar enlaces: en Preview (clave de prueba) responde 409 con explicación; en Live crearía los links", gen.status_code in (200, 409) and (gen.status_code == 200 or "Checkout" in (gen.json().get("detail") or gen.json()).get("error", "")), gen.text[:200])
    put = requests.put(f"{API}/bruno-service/plans/admin", json={"A": "https://buy.stripe.com/test_qa123"}, headers=HA)
    ok("guardar Payment Link manual del plan A", put.status_code == 200 and put.json()["plans"]["A"]["payment_link_url"] == "https://buy.stripe.com/test_qa123", put.text[:200])
    r = requests.post(f"{API}/bruno-service/plans/A/checkout", json={}, headers=H_ORIGIN)
    ok("con Payment Link configurado, el botón de pago lo usa", r.status_code == 200 and r.json()["kind"] == "payment_link" and r.json()["url"].endswith("qa123"), r.text[:150])
    requests.put(f"{API}/bruno-service/plans/admin", json={"A": ""}, headers=HA)
    bad = requests.put(f"{API}/bruno-service/plans/admin", json={"B": "https://evil.example.com/x"}, headers=HA)
    ok("enlace que no es de Stripe → 400", bad.status_code == 400, bad.status_code)
    # no admin
    jv = requests.post(f"{API}/auth/login", json={"email": "@viewerdos", "password": "Test1234!"}).json(); HV = {"Authorization": f"Bearer {jv['access_token']}"}
    ok("usuario normal no ve la configuración de planes (403)", requests.get(f"{API}/bruno-service/plans/admin", headers=HV).status_code == 403)
    # reenvío de enlace
    r = requests.post(f"{API}/bruno-service/plans/resend-form", json={"email": "nadie@example.com"}, headers=H_ORIGIN)
    ok("reenviar enlace: respuesta neutra", r.status_code == 200 and r.json()["ok"])

    # limpieza estrecha (solo QA de este test)
    for i in (oid, oidB):
        await db.service_requests.delete_one({"id": i}); await db.service_payments.delete_many({"order_id": i})
    if wd and wd["id"] not in (oid, oidB) and (await db.service_requests.find_one({"id": wd["id"], "email": "qa.pending@example.com"})):
        await db.service_requests.delete_one({"id": wd["id"]})
    print(f"\n{sum(R)}/{len(R)} passed"); sys.exit(0 if all(R) else 1)

asyncio.run(main())
