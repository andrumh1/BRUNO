"""Planes $30 · Fase 3 (operador + crear desde formulario) y Fase 4 (validación integral). cd /app/backend && python3 tests/test_plans_phase3_api.py"""
import asyncio, os, sys, uuid, requests
sys.path.insert(0, "/app/backend")
from dotenv import load_dotenv
load_dotenv("/app/backend/.env")
FRONT = open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].split("\n")[0].strip()
API = FRONT + "/api"
H_ORIGIN = {"Origin": FRONT}
R = []
def ok(n, c, x=""):
    R.append(bool(c)); print(("✅" if c else "❌"), n, "" if c else x)
def login(u, p="Test1234!"):
    j = requests.post(f"{API}/auth/login", json={"email": u, "password": p}).json()
    return {"Authorization": f"Bearer {j['access_token']}"}, j["user"]

async def paid_order(plan, email, lang="es"):
    from routers import bruno_plans as BP
    import stripe
    class FS(dict):
        def __getattr__(s, k):
            return s.get(k)
    sid = "cs_test_p3_" + uuid.uuid4().hex[:10]
    real = stripe.checkout.Session.retrieve
    stripe.checkout.Session.retrieve = lambda *a, **k: FS(id=sid, metadata={"kind": "bruno_plan", "plan": plan, "language": lang}, payment_status="paid", amount_total=3000, currency="usd", customer_details={"email": email, "name": "QA P3"}, customer_email=email, payment_intent="pi_p3_" + sid[-6:])
    try:
        r = await BP.claim_stripe_session(sid, by="webhook:stripe")
    finally:
        stripe.checkout.Session.retrieve = real
    return r["order_id"], r["form_token"]

async def main():
    from server import db
    from routers import bruno_plans_ops as OPS
    HA, admin = login("@bruno", "Andru1101")
    HOP, op = login("@viewer.tres")      # será operador
    HU, usr = login("@viewerdos")        # usuario normal (y cliente existente para Plan B)

    # ---- Fase 3 · rol operador por correo
    r = requests.post(f"{API}/bruno-service/plans/staff", json={"email": "nadie.inexistente@example.com", "role": "operador"}, headers=HA)
    ok("asignar a correo sin cuenta → 404 explicado", r.status_code == 404, r.text[:120])
    ok("usuario normal no puede asignar roles (403)", requests.post(f"{API}/bruno-service/plans/staff", json={"email": op["email"], "role": "operador"}, headers=HU).status_code == 403)
    r = requests.post(f"{API}/bruno-service/plans/staff", json={"email": op["email"].upper(), "role": "operador"}, headers=HA)
    ok("admin asigna «operador» por correo (sin distinguir mayúsculas)", r.status_code == 200 and r.json()["user"]["role"] == "operador", r.text[:150])
    staff = requests.get(f"{API}/bruno-service/plans/staff", headers=HA).json()["staff"]
    ok("lista de operadores incluye la cuenta", any(u["id"] == op["id"] and u["role"] == "operador" for u in staff))
    HOP, op = login("@viewer.tres")  # token nuevo con el rol
    acc = requests.get(f"{API}/bruno-service/me/access", headers=HOP).json()
    ok("operador: staff=true, admin=false, role=operador", acc == {"staff": True, "admin": False, "role": "operador"}, acc)
    ok("operador ve las órdenes (200)", requests.get(f"{API}/bruno-service/orders", headers=HOP).status_code == 200)
    ok("operador NO ve config de Stripe/planes (403)", requests.get(f"{API}/bruno-service/plans/admin", headers=HOP).status_code == 403)
    ok("operador NO genera enlaces (403)", requests.post(f"{API}/bruno-service/plans/admin/generate", headers=HOP).status_code == 403)
    ok("operador NO lista/asigna operadores (403)", requests.get(f"{API}/bruno-service/plans/staff", headers=HOP).status_code == 403)
    ok("visitante sin sesión → 401 en órdenes", requests.get(f"{API}/bruno-service/orders").status_code == 401)
    ok("usuario normal → 403 en órdenes", requests.get(f"{API}/bruno-service/orders", headers=HU).status_code == 403)

    # ---- Fase 4 · Plan A, perfil NUEVO
    new_email = f"qa.plan.a.{uuid.uuid4().hex[:6]}@example.com"
    oidA, tokA = await paid_order("A", new_email)
    r = requests.post(f"{API}/bruno-service/plans/orders/{oidA}/provision", headers=HOP)
    ok("crear antes del formulario → 409", r.status_code == 409, r.status_code)
    want = "qa.p3." + uuid.uuid4().hex[:5]
    formA = {"full_name": "QA Perfil Nuevo", "username": want, "card_type": "negocio", "email": new_email, "phone": "+1 555 0100", "links": [{"label": "IG", "url": "instagram.com/qa_p3"}, {"label": "Web", "url": "https://qa-p3.example.com"}], "template": "modern", "accent": "#2563EB", "language": "es", "notes": "Nota QA"}
    r = requests.post(f"{API}/bruno-service/plans/orders/{oidA}/form", json={"consent": True, "form": formA}, params={"t": tokA}, headers=H_ORIGIN)
    ok("formulario A enviado", r.status_code == 200, r.text[:150])
    ok("usuario normal no puede crear desde formulario (403)", requests.post(f"{API}/bruno-service/plans/orders/{oidA}/provision", headers=HU).status_code == 403)
    r = requests.post(f"{API}/bruno-service/plans/orders/{oidA}/provision", headers=HOP)
    ok("operador crea desde formulario (A) → cuenta nueva + tarjeta", r.status_code == 200 and r.json()["provision"]["kind"] == "card" and r.json()["provision"]["created_account"] is True and r.json()["provision"]["username"] == want, r.text[:300])
    prov = r.json()["provision"]
    cust = await db.users.find_one({"email": new_email}, {"_id": 0})
    ok("cuenta creada con el correo del pago, @usuario deseado, sin login por correo, debe fijar contraseña", cust and cust["username"] == want and cust.get("email_login_disabled") and cust.get("must_set_password") and cust.get("created_via") == "plan_order", cust and {k: cust.get(k) for k in ("username", "email_login_disabled", "must_set_password")})
    card = await db.cards.find_one({"id": prov["card_id"]}, {"_id": 0})
    ok("tarjeta en borrador del operador (oculta), tipo negocio, datos del formulario, plantilla modern + acento", card and card["user_id"] == op["id"] and card.get("production_hidden") and card["card_type"] == "business" and card["title"] == "QA Perfil Nuevo" and card["card_design"]["preset"] == "modern" and card["card_design"]["colors"]["accent"] == "#2563EB" and len(card["social_links"]) == 2 and card["social_links"][0]["type"] == "instagram" and card["contact_info"]["phone"] == "+1 555 0100", card and {k: card.get(k) for k in ("user_id", "card_type", "title")})
    o = await db.service_requests.find_one({"id": oidA}, {"_id": 0})
    ok("orden: EN CREACIÓN, user_id=cliente, card_id, provision", o["production_status"] == "in_preparation" and o["user_id"] == cust["id"] and o["card_id"] == prov["card_id"] and o["provision"]["by"] == op["id"], (o["production_status"], o.get("user_id") == cust["id"]))
    r = requests.post(f"{API}/bruno-service/plans/orders/{oidA}/provision", headers=HOP)
    ok("segunda creación → already (sin duplicar)", r.status_code == 200 and r.json()["already"] is True)
    ok("no se duplicó la cuenta", await db.users.count_documents({"email": {"$regex": f"^{new_email}$", "$options": "i"}}) == 1)
    # entrega automática: enlaces + tarjeta al cliente + enlace para fijar contraseña
    r = requests.post(f"{API}/bruno-service/plans/orders/{oidA}/stage", json={"stage": "delivered", "note": "Listo"}, headers=HOP)
    ok("operador marca ENTREGADO sin escribir enlaces (se completan solos)", r.status_code == 200 and r.json()["links"].get("card_url", "").endswith(prov["card_id"]) and r.json()["links"].get("profile_url", "").endswith(f"/u/{want}"), r.text[:300])
    card2 = await db.cards.find_one({"id": prov["card_id"]}, {"_id": 0, "user_id": 1, "is_public": 1, "is_draft": 1, "production_hidden": 1})
    ok("la tarjeta pasó a la cuenta del cliente y quedó publicada", card2["user_id"] == cust["id"] and card2["is_public"] and not card2["is_draft"] and "production_hidden" not in card2, card2)
    tok = await db.password_reset_tokens.find_one({"user_id": cust["id"], "kind": "plan_set_password", "used": False}, {"_id": 0})
    ok("enlace para fijar contraseña emitido (7 días)", tok and tok["expires_at"] > (await db.service_requests.find_one({"id": oidA}, {"_id": 0, "delivered_at": 1}))["delivered_at"], tok)
    o = await db.service_requests.find_one({"id": oidA}, {"_id": 0})
    ok("orden ENTREGADA por operador con hora, correo de entrega con contraseña", o["production_status"] == "delivered" and o["delivered_by"] == op["id"] and o["delivery"]["set_password_sent"] and any(c["kind"] == "plan_delivered" for c in o["client_emails"]), (o.get("delivered_by"), o.get("delivery")))
    pub = requests.get(f"{API}/cards/{prov['card_id']}")
    ok("tarjeta pública accesible", pub.status_code == 200 and pub.json()["title"] == "QA Perfil Nuevo", pub.status_code)

    # ---- Fase 4 · Plan B, perfil EXISTENTE (viewerdos) → sin duplicar cuenta, tienda + 20 productos
    before_users = await db.users.count_documents({})
    oidB, tokB = await paid_order("B", usr["email"], "en")
    prods = [{"name": f"Producto {i + 1}", "price": 5 + i, "description": f"Desc {i + 1}", "category": "Grupo A" if i % 2 else "Grupo B"} for i in range(21)]
    base = {"owner": {"name": "Viewer Dos", "email": usr["email"], "phone": "+57 300 111 2222"}, "business": {"name": "QA Biz P3"}, "store_type": "products", "store_name": "QA Tienda P3 " + uuid.uuid4().hex[:4], "store_description": "Tienda QA", "address": "Calle 1 # 2-3", "payment_inside": ["stripe", "octo"], "payment_outside": ["cash", "nequi"], "template": "classic", "accent": "#FF6A00", "language": "en"}
    r = requests.post(f"{API}/bruno-service/plans/orders/{oidB}/form", json={"consent": True, "form": {**base, "products": prods}}, params={"t": tokB}, headers=H_ORIGIN)
    ok("21 productos rechazados (400)", r.status_code == 400, r.status_code)
    r = requests.post(f"{API}/bruno-service/plans/orders/{oidB}/form", json={"consent": True, "form": {**base, "products": prods[:20]}}, params={"t": tokB}, headers=H_ORIGIN)
    ok("20 productos aceptados", r.status_code == 200 and r.json()["products"] == 20, r.text[:150])
    r = requests.post(f"{API}/bruno-service/plans/orders/{oidB}/provision", headers=HOP)
    ok("operador crea desde formulario (B) → tienda + 20 productos en la cuenta EXISTENTE", r.status_code == 200 and r.json()["provision"]["kind"] == "store" and r.json()["provision"]["created_account"] is False and r.json()["provision"]["customer_id"] == usr["id"] and r.json()["provision"]["products"] == 20, r.text[:300])
    provB = r.json()["provision"]
    ok("no se creó ninguna cuenta nueva", await db.users.count_documents({}) == before_users)
    st = await db.mall_stores.find_one({"id": provB["store_id"]}, {"_id": 0})
    ok("tienda activa del cliente, tipo productos, pagos mapeados, pagada por el plan", st and st["owner_id"] == usr["id"] and st["status"] == "active" and st["kind"] == "products" and set(st["payment_methods"]) == {"bruno", "cash", "nequi_daviplata"} and st["fee_paid"] is True and st["plan_order_id"] == oidB, st and {k: st.get(k) for k in ("owner_id", "status", "kind", "payment_methods")})
    n = await db.marketplace_products.count_documents({"store_id": provB["store_id"], "seller_id": usr["id"], "status": "active"})
    ok("20 productos activos en la tienda, con precio y grupo", n == 20 and (await db.marketplace_products.find_one({"store_id": provB["store_id"], "title": "Producto 2"}, {"_id": 0}))["subcategory"] == "Grupo A", n)
    pubst = requests.get(f"{API}/mall/stores/{provB['store_handle']}")
    ok("tienda pública por @handle con sus productos", pubst.status_code == 200 and len(pubst.json().get("ungrouped", [])) == 20, (pubst.status_code, len(pubst.json().get("ungrouped", []))))
    r = requests.post(f"{API}/bruno-service/plans/orders/{oidB}/stage", json={"stage": "delivered"}, headers=HOP)
    oB = await db.service_requests.find_one({"id": oidB}, {"_id": 0})
    ok("ENTREGADO B: enlace de tienda automático, sin enlace de contraseña (cuenta existente)", r.status_code == 200 and r.json()["links"]["store_url"].endswith(provB["store_handle"]) and oB["delivery"]["set_password_sent"] is False, r.text[:200])

    # ---- Recordatorio de formulario a las 24 h
    oidR, _ = await paid_order("A", "delivered@resend.dev")
    await db.service_requests.update_one({"id": oidR}, {"$set": {"payment_confirmed_at": "2020-01-01T00:00:00+00:00"}})
    n1 = await OPS.hourly_form_reminders()
    oR = await db.service_requests.find_one({"id": oidR}, {"_id": 0})
    ok("recordatorio enviado a orden PAGADA con formulario pendiente >24 h", n1 >= 1 and oR.get("form_reminder_at") and any(c["kind"] == "plan_form_reminder" for c in oR["client_emails"]), (n1, oR.get("form_reminder_at")))
    n2 = await OPS.hourly_form_reminders()
    ok("segundo pase no repite el recordatorio", n2 == 0 and len([c for c in (await db.service_requests.find_one({"id": oidR}, {"_id": 0}))["client_emails"] if c["kind"] == "plan_form_reminder"]) == 1, n2)
    r = requests.post(f"{API}/cron/poll-reminders", headers={"Authorization": "Bearer " + os.environ["WEBHOOK_CRON_SECRET"]})
    ok("cron horario (poll-reminders) acepta y encola el recordatorio", r.status_code == 200 and r.json().get("accepted"), r.text[:100])
    ok("cron sin secreto → 401", requests.post(f"{API}/cron/poll-reminders").status_code == 401)

    # ---- limpieza estrecha (QA) y rol restaurado
    requests.post(f"{API}/bruno-service/plans/staff", json={"email": op["email"], "role": "personal"}, headers=HA)
    ok("rol de operador retirado", (await db.users.find_one({"id": op["id"]}, {"_id": 0, "role": 1}))["role"] == "personal")
    await db.marketplace_products.delete_many({"store_id": provB["store_id"], "plan_order_id": oidB})
    await db.mall_stores.delete_one({"id": provB["store_id"], "plan_order_id": oidB})
    await db.cards.delete_one({"id": prov["card_id"], "service_order_id": oidA})
    await db.password_reset_tokens.delete_many({"user_id": cust["id"]})
    await db.user_profiles.delete_one({"user_id": cust["id"]})
    await db.users.delete_one({"id": cust["id"], "email": new_email, "created_via": "plan_order"})
    for i in (oidA, oidB, oidR):
        await db.service_requests.delete_one({"id": i}); await db.service_payments.delete_many({"order_id": i})
    print(f"\n{sum(R)}/{len(R)} passed"); sys.exit(0 if all(R) else 1)

asyncio.run(main())
