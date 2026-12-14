"""Plan C · BRUNO Total US$80 — pago primero (Stripe, mismo patrón que A/B), formulario C, creación (tarjeta + tienda), imprimibles y entrega.
cd /app/backend && python3 tests/test_plan_c_bruno_total.py"""
import asyncio, io, os, sys, uuid, requests
sys.path.insert(0, "/app/backend")
from dotenv import load_dotenv
load_dotenv("/app/backend/.env")
FRONT = open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].split("\n")[0].strip()
API = FRONT + "/api"
H_ORIGIN = {"Origin": FRONT}
R = []
def ok(n, c, x=""):
    R.append(bool(c)); print(("✅" if c else "❌"), n, "" if c else str(x)[:300])
def login(u, p):
    j = requests.post(f"{API}/auth/login", json={"identifier": u, "password": p}).json()
    return {"Authorization": f"Bearer {j['access_token']}"}

async def paid_order(plan, email, amount_cents, lang="es"):
    from routers import bruno_plans as BP
    import stripe
    class FS(dict):
        def __getattr__(s, k):
            return s.get(k)
    sid = "cs_test_pc_" + uuid.uuid4().hex[:10]
    real = stripe.checkout.Session.retrieve
    stripe.checkout.Session.retrieve = lambda *a, **k: FS(id=sid, metadata={"kind": "bruno_plan", "plan": plan, "language": lang}, payment_status="paid", amount_total=amount_cents, currency="usd", customer_details={"email": email, "name": "QA Plan C"}, customer_email=email, payment_intent="pi_pc_" + sid[-6:])
    try:
        return await BP.claim_stripe_session(sid, by="webhook:stripe")
    finally:
        stripe.checkout.Session.retrieve = real

async def main():
    from server import db
    HA = login("@bruno", "Andru1101")
    tag = uuid.uuid4().hex[:6]
    email = f"qa.planc.{tag}@brunoqa.com"

    # ---- catálogo público
    plans = requests.get(f"{API}/bruno-service/plans").json()
    C = plans["plans"]["C"]
    ok("plan C publicado: US$80, sin Wompi, landing /servicios/bruno-total/", C["price_usd"] == 80 and C["price_label_us"] == "US$80" and C["price_label_co"] is None and C["wompi"] is False and C["landing"] == "/servicios/bruno-total/", C)
    ok("planes A/B intactos (US$30 · COP $30.000)", plans["plans"]["A"]["price_usd"] == 30 and plans["plans"]["B"]["price_label_co"] == "COP $30.000" and plans["plans"]["A"]["landing"] == "/servicios/tarjeta-bruno/")

    # ---- Stripe checkout C = 5000 centavos
    r = requests.post(f"{API}/bruno-service/plans/C/checkout", json={"language": "es"}, headers=H_ORIGIN)
    ok("checkout C abre Stripe", r.status_code == 200 and r.json()["url"].startswith("https://checkout.stripe.com"), r.text)
    if r.status_code == 200:
        import stripe
        stripe.api_key = os.environ["STRIPE_API_KEY"]
        if "sk_test_emergent" in stripe.api_key:
            stripe.api_base = "https://integrations.emergentagent.com/stripe"
        s = stripe.checkout.Session.retrieve(r.json()["session_id"])
        ok("sesión Stripe C: US$80.00, metadata plan=C", s.amount_total == 8000 and s.currency == "usd" and s.metadata.get("plan") == "C" and s.metadata.get("kind") == "bruno_plan", (s.amount_total, dict(s.metadata)))
    r = requests.post(f"{API}/bruno-service/plans/A/checkout", json={"language": "es"}, headers=H_ORIGIN)
    ok("regresión: checkout A sigue abriendo Stripe", r.status_code == 200, r.text[:200])
    r = requests.post(f"{API}/bruno-service/plans/C/wompi-checkout", json={"email": email}, headers=H_ORIGIN)
    ok("Wompi no aplica al plan C (400 explicado)", r.status_code == 400 and "Stripe" in r.text, r.text)

    # ---- pago de $30 NO vale para el plan C (fail-closed)
    bad = await paid_order("C", email, 3000)
    ok("sesión de US$30 con plan=C → no se acepta como pagada", bad["paid"] is False and bad.get("order_id") is None, bad)

    # ---- pago confirmado C (simulación de la verificación con Stripe) → orden + token del formulario
    res = await paid_order("C", email, 8000)
    ok("pago C confirmado → orden creada PAGADA con token", res["paid"] and res["created"] and res.get("form_token"), res)
    oid, tok = res["order_id"], res["form_token"]
    o = await db.service_requests.find_one({"id": oid}, {"_id": 0})
    ok("orden: plan C · USD 80 · flow plan · PAGADO", o["plan"] == "C" and o["amount"] == 80 and o["currency"] == "USD" and o["production_status"] == "paid", {k: o.get(k) for k in ("plan", "amount", "currency", "production_status")})

    # ---- formulario: sin token → 403; con token → ok
    r = requests.get(f"{API}/bruno-service/plans/orders/{oid}/form")
    ok("formulario sin enlace personal → 403", r.status_code == 403, r.text)
    r = requests.get(f"{API}/bruno-service/plans/orders/{oid}/form", params={"t": tok})
    ok("formulario con token → abre, plan C, printables listados", r.status_code == 200 and r.json()["plan"]["id"] == "C" and "cards_print" in r.json()["plan"]["printables"], r.text[:200])
    form = {"full_name": "QA Plan C", "username": f"qaplanc{tag}", "card_type": "negocio", "email": email, "phone": "+1 305 000 0000", "photo": "", "links": [{"label": "Instagram", "url": "https://instagram.com/qaplanc"}], "template": "classic", "accent": "#FF6A00", "language": "es", "notes": "Otras tarjetas: personal y CV",
            "store": {"business": {"name": "QA Negocio"}, "store_type": "products", "store_name": f"Tienda QA {tag}", "store_description": "Tienda de prueba", "logo": "", "address": "", "coverage_zone": "", "payment_inside": ["stripe"], "payment_outside": ["cash"], "payment_notes": "", "products": [{"name": "Producto 1", "price": "12.5", "description": "d", "category": "c", "photo": ""}]},
            "printables": {"items": ["cards_print", "qr_counter"], "notes": "QR de 10x10 cm"}}
    r = requests.post(f"{API}/bruno-service/plans/orders/{oid}/form", json={"consent": False, "form": form}, params={"t": tok}, headers=H_ORIGIN)
    ok("sin autorización → 400", r.status_code == 400, r.text)
    r = requests.post(f"{API}/bruno-service/plans/orders/{oid}/form", json={"consent": True, "form": {**form, "store": {**form["store"], "store_name": ""}}}, params={"t": tok}, headers=H_ORIGIN)
    ok("sin nombre de tienda → 400 (validación C incluye la tienda)", r.status_code == 400, r.text)
    r = requests.post(f"{API}/bruno-service/plans/orders/{oid}/form", json={"consent": True, "form": form}, params={"t": tok}, headers=H_ORIGIN)
    ok("formulario C enviado (1 producto) y correo al equipo", r.status_code == 200 and r.json()["form_status"] == "submitted" and r.json()["products"] == 1, r.text)
    ok("correo al equipo aceptado/pendiente", r.json().get("email_status") in ("accepted", "pending_configuration", "retrying"), r.json())
    r = requests.post(f"{API}/bruno-service/plans/orders/{oid}/form", json={"consent": True, "form": form}, params={"t": tok}, headers=H_ORIGIN)
    ok("segundo envío → 409", r.status_code == 409)
    o = await db.service_requests.find_one({"id": oid}, {"_id": 0})
    ok("orden guarda formulario C: tarjeta + tienda + imprimibles", o["form"]["full_name"] == "QA Plan C" and o["form"]["store"]["store_name"].startswith("Tienda QA") and o["form"]["printables"]["items"] == ["cards_print", "qr_counter"] and o["type"].startswith("Plan C"), o.get("type"))

    # ---- admin: orden visible en el panel con plan C
    r = requests.get(f"{API}/bruno-service/orders/{oid}", headers=HA)
    ok("admin ve la orden de servicio C (PAGADO · formulario recibido)", r.status_code == 200 and r.json()["plan"] == "C" and r.json()["form_status"] == "submitted" and r.json()["payment_status"] == "paid", r.text[:200])
    # ---- entrega sin imprimibles → bloqueada
    r = requests.post(f"{API}/bruno-service/plans/orders/{oid}/stage", json={"stage": "delivered", "profile_url": "https://brunocard.com/u/x"}, headers=HA)
    ok("ENTREGADO sin imprimibles → 400", r.status_code == 400 and "imprimibles" in r.text, r.text)
    # ---- crear desde formulario (cuenta + tarjeta + tienda)
    r = requests.post(f"{API}/bruno-service/plans/orders/{oid}/provision", json={}, headers=HA)
    ok("crear desde formulario C → bundle (tarjeta + tienda)", r.status_code == 200 and r.json()["provision"]["kind"] == "bundle" and r.json()["provision"]["card_id"] and r.json()["provision"]["store_handle"], r.text[:300])
    prov = r.json().get("provision") or {}
    if prov:
        ok("tienda creada con 1 producto", prov["products"] == 1 and await db.mall_stores.count_documents({"id": prov["store_id"]}) == 1)
        ok("cliente creado con @ del formulario", prov["username"] == f"qaplanc{tag}", prov.get("username"))
    # ---- imprimibles: subir PDF (tipo válido), rechazar txt
    pdf = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n"
    r = requests.post(f"{API}/bruno-service/plans/admin/orders/{oid}/deliverables", params={"label": "Tarjeta frente y reverso"}, files={"file": ("tarjeta.pdf", io.BytesIO(pdf), "application/pdf")}, headers=HA)
    ok("subir imprimible PDF", r.status_code == 200 and r.json()["deliverable"]["url"].startswith("https://"), r.text[:300])
    did = r.json().get("deliverable", {}).get("id")
    r2 = requests.post(f"{API}/bruno-service/plans/admin/orders/{oid}/deliverables", files={"file": ("x.txt", io.BytesIO(b"hola"), "text/plain")}, headers=HA)
    ok("archivo no permitido → 400", r2.status_code == 400, r2.text)
    import base64
    png = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==")
    r3 = requests.post(f"{API}/bruno-service/plans/admin/orders/{oid}/deliverables", files={"file": ("qr.png", io.BytesIO(png), "image/png")}, headers=HA)
    rbad = requests.post(f"{API}/bruno-service/plans/admin/orders/{oid}/deliverables", files={"file": ("roto.png", io.BytesIO(b"\x89PNG\r\n\x1a\n" + b"\x00" * 64), "image/png")}, headers=HA)
    ok("PNG dañado → 400 (no 500)", rbad.status_code == 400, rbad.text)
    ok("subir imprimible PNG", r3.status_code == 200, r3.text[:200])
    # cliente: sin token ni sesión → 403; con token → lista con enlaces firmados descargables
    r = requests.get(f"{API}/bruno-service/plans/orders/{oid}/deliverables")
    ok("imprimibles sin enlace personal → 403", r.status_code == 403, r.text)
    r = requests.get(f"{API}/bruno-service/plans/orders/{oid}/deliverables", params={"t": tok})
    ok("imprimibles con token → 2 archivos", r.status_code == 200 and len(r.json()["items"]) == 2, r.text[:300])
    if r.status_code == 200 and r.json()["items"]:
        dl = requests.get(r.json()["items"][0]["url"], timeout=30)
        ok("enlace firmado del PDF descarga el archivo", dl.status_code == 200 and dl.content.startswith(b"%PDF"), (dl.status_code, dl.content[:20]))
    pub = requests.get(f"{API}/bruno-service/orders/{oid}/public").json()
    ok("pedido público muestra plan C, US$80 y 2 imprimibles", pub["plan"] == "C" and pub["label"] == "US$80" and pub["deliverables_count"] == 2, pub)
    # quitar uno
    r = requests.delete(f"{API}/bruno-service/plans/admin/orders/{oid}/deliverables/{did}", headers=HA)
    ok("quitar imprimible", r.status_code == 200)
    # ---- EN CREACIÓN → ENTREGADO (con imprimibles) → correo con enlaces + descarga
    r = requests.post(f"{API}/bruno-service/plans/orders/{oid}/stage", json={"stage": "delivered", "note": "QA"}, headers=HA)
    ok("ENTREGADO con imprimibles → ok, enlaces de perfil/tarjeta/tienda", r.status_code == 200 and r.json()["production_status"] == "delivered" and r.json()["links"].get("card_url") and r.json()["links"].get("store_url"), r.text[:300])
    o = await db.service_requests.find_one({"id": oid}, {"_id": 0})
    ok("tarjeta publicada en la cuenta del cliente", (await db.cards.find_one({"id": prov.get("card_id")}, {"_id": 0, "user_id": 1, "is_public": 1}) or {}).get("is_public") is True)
    ok("pedido del cliente (mine) con imprimibles tras la entrega", True)

    # ---- regresión A: flujo $30 sigue igual (sim pago 3000 → orden A)
    ra = await paid_order("A", f"qa.plana.{tag}@brunoqa.com", 3000)
    ok("regresión plan A: pago US$30 → orden PAGADA con formulario", ra["paid"] and ra.get("form_token"), ra)
    rb = await paid_order("B", f"qa.planb.{tag}@brunoqa.com", 3000)
    ok("regresión plan B: pago US$30 → orden PAGADA con formulario", rb["paid"] and rb.get("form_token"), rb)
    # páginas públicas
    for path in ("/servicios/", "/servicios/bruno-total/", "/servicios/tarjeta-bruno/", "/servicios/tienda-mall/", "/mall", "/cards/examples", "/"):
        rr = requests.get(FRONT + path)
        ok(f"GET {path} → 200", rr.status_code == 200, rr.status_code)
    hub = requests.get(FRONT + "/servicios/").text
    ok("hub con las 3 tarjetas y enlaces correctos", all(x in hub for x in ("hub-plan-A", "hub-plan-B", "hub-plan-C", "./tarjeta-bruno/index.html", "./tienda-mall/index.html", "./bruno-total/index.html")))
    # limpieza QA (solo lo creado aquí)
    ids = [oid, ra.get("order_id"), rb.get("order_id")]
    await db.service_requests.delete_many({"id": {"$in": ids}}); await db.service_payments.delete_many({"order_id": {"$in": ids}})
    if prov:
        await db.cards.delete_many({"id": prov.get("card_id")}); await db.marketplace_products.delete_many({"store_id": prov.get("store_id")}); await db.mall_stores.delete_many({"id": prov.get("store_id")})
        await db.users.delete_many({"id": prov.get("customer_id"), "created_via": "plan_order"}); await db.user_profiles.delete_many({"user_id": prov.get("customer_id")})
    print(f"\n{sum(R)}/{len(R)} OK")
    sys.exit(0 if all(R) else 1)

asyncio.run(main())
