"""Pruebas de aceptación FASE 1C del MALL (perfil de tienda, Tienda confirmada, plantillas, tarjetas conectadas, mapa).
Ejecutar: cd /app/backend && python3 tests/test_mall_phase1c.py"""
import os
import sys
import time
import requests
from pymongo import MongoClient

sys.path.insert(0, "/app/backend")
from dotenv import load_dotenv  # noqa: E402
load_dotenv("/app/backend/.env")

API = os.environ.get("API_URL") or open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].split("\n")[0].strip() + "/api"
TS = int(time.time())
RESULTS = []
mongo = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]


def check(name, cond, extra=""):
    RESULTS.append((name, bool(cond)))
    print(("PASS" if cond else "FAIL"), "·", name, extra if not cond else "")


def auth(email, username, name):
    r = requests.post(f"{API}/auth/register", json={"email": email, "password": "Prueba1234!", "name": name, "username": username})
    if r.status_code not in (200, 201):
        r = requests.post(f"{API}/auth/login", json={"identifier": username, "password": "Prueba1234!", "remember": True, "platform": "web"})
    tok = r.json().get("access_token") or r.json().get("token")
    me = requests.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {tok}"}).json()
    return {"Authorization": f"Bearer {tok}"}, me.get("id") or me.get("user", {}).get("id")


def login(username, password):
    r = requests.post(f"{API}/auth/login", json={"identifier": username, "password": password, "remember": True, "platform": "web"})
    tok = r.json().get("access_token") or r.json().get("token")
    return {"Authorization": f"Bearer {tok}"}


IMG = "https://res.cloudinary.com/demo/image/upload/sample.jpg"
H, UID = auth(f"vitrina.c{TS}@brunocard.com", f"vitrinac{TS}", "Vitrina C")
H2, UID2 = auth(f"otra.c{TS}@brunocard.com", f"otrac{TS}", "Otra C")
HA = login("testc.admin", "Prueba1234!")

# ───── tienda con @, contacto, pagos, horario, geo ─────
body = {"name": f"Vitrina Confirmable {TS}", "handle": f"vitrina.c{TS}", "description": "Moda urbana con envíos", "kind": "products", "category": "clothing", "logo_url": IMG, "banner_url": IMG,
        "location_city": "Bogotá", "location_country": "Colombia", "address": "Calle 85 # 12-10", "show_on_map": True, "geo": {"lat": 4.6700, "lng": -74.0500},
        "hours": {"mon": [{"open": "00:00", "close": "23:59"}], "tue": [{"open": "00:00", "close": "23:59"}], "wed": [{"open": "00:00", "close": "23:59"}], "thu": [{"open": "00:00", "close": "23:59"}], "fri": [{"open": "00:00", "close": "23:59"}], "sat": [{"open": "00:00", "close": "23:59"}], "sun": [{"open": "00:00", "close": "23:59"}]},
        "contact": {"phone": "+57 300 123 4567", "whatsapp": "+573001234567", "email": "hola@vitrina.co", "website": "https://vitrina.co"}, "payment_methods": ["bruno", "cash"], "design": {"preset": "glass", "accent": "#7C3AED"}}
st = requests.post(f"{API}/mall/stores", json=body, headers=H)
check("crear tienda con @, contacto, pagos, horario y diseño (201)", st.status_code == 201, st.text[:300])
S = st.json()
SID = S["id"]
check("@ de tienda guardado", S.get("handle") == f"vitrina.c{TS}")
check("diseño guardado (glass + acento)", S["design"] == {"preset": "glass", "accent": "#7C3AED"})
check("contacto y métodos de pago públicos", S["contact"]["phone"] == "+57 300 123 4567" and S["payment_methods"] == ["bruno", "cash"] and "Efectivo" in S["payment_labels"])
check("horario en tienda no-restaurante → is_open calculado", S["is_open"] is True)
dup = requests.post(f"{API}/mall/stores", json={**body, "name": "Dup"}, headers=H2)
check("@ repetido → 409", dup.status_code == 409, dup.text[:200])
badc = requests.post(f"{API}/mall/stores", json={**body, "handle": f"x{TS}b", "contact": {"website": "http://inseguro.com"}}, headers=H2)
check("sitio web sin https → 400", badc.status_code == 400, badc.text[:200])
badp = requests.post(f"{API}/mall/stores", json={**body, "handle": f"x{TS}c", "payment_methods": ["bitcoin"]}, headers=H2)
check("método de pago desconocido → 400", badp.status_code == 400)
p1 = requests.post(f"{API}/marketplace/products", json={"title": f"Chaqueta C {TS}", "description": "Impermeable", "price": 80, "category": "clothing", "condition": "new", "stock": 3, "shipping_available": True, "images": [IMG], "store_id": SID}, headers=H)
check("producto en la tienda", p1.status_code == 200, p1.text[:200])
P1 = p1.json()["id"]
page = requests.get(f"{API}/mall/stores/{SID}").json()
check("perfil público: handle, destacados, share_url, card_url", page["handle"] == f"vitrina.c{TS}" and any(p["id"] == P1 for p in page["featured"]) and page["share_url"].endswith(f"/api/share/s/{SID}") and page["card_url"].endswith(f"/mall/card/store/{SID}"))
check("perfil por @ funciona", requests.get(f"{API}/mall/stores/@vitrina.c{TS}").json()["id"] == SID)
check("datos privados de confirmación NO salen al público", "confirmation" not in page and page["confirmation_status"] == "none")

# ───── (b) plantilla + acento → perfil y tarjeta ─────
d = requests.put(f"{API}/mall/stores/{SID}/design", json={"preset": "editorial", "accent": "#141414"}, headers=H)
check("PUT design (plantilla editorial)", d.status_code == 200 and d.json()["design"]["preset"] == "editorial", d.text[:200])
prof = requests.get(f"{API}/mall/stores/{SID}").json()
card = requests.get(f"{API}/mall/stores/{SID}/card").json()
check("(b) perfil y tarjeta devuelven el MISMO diseño", prof["design"] == card["design"] == {"preset": "editorial", "accent": "#141414"})
check("(b) cambiar plantilla no toca productos ni precios", requests.get(f"{API}/marketplace/products/{P1}").json()["price"] == 80)
check("plantilla inexistente → 400", requests.put(f"{API}/mall/stores/{SID}/design", json={"preset": "neon", "accent": "#FF6A00"}, headers=H).status_code == 400)
check("acento inválido → 400", requests.put(f"{API}/mall/stores/{SID}/design", json={"preset": "glass", "accent": "rojo"}, headers=H).status_code == 400)
check("otro usuario no puede cambiar el diseño → 403", requests.put(f"{API}/mall/stores/{SID}/design", json={"preset": "glass", "accent": "#FF6A00"}, headers=H2).status_code == 403)
check("tarjeta de tienda abre sin sesión", requests.get(f"{API}/mall/stores/{SID}/card").status_code == 200)
qr = requests.get(f"{API}/mall/stores/{SID}/qr")
check("QR de tienda (data-url PNG + enlace a la tarjeta)", qr.status_code == 200 and qr.json()["qr_code"].startswith("data:image/png;base64,") and qr.json()["url"].endswith(f"/mall/card/store/{SID}"))
qrl = requests.get(f"{API}/mall/listings/{P1}/qr")
check("QR de producto", qrl.status_code == 200 and qrl.json()["url"].endswith(f"/mall/card/{P1}"))
og = requests.get(f"{API}/share/s/{SID}", allow_redirects=False)
check("OG de tienda (200 + og:title + redirección a la tarjeta)", og.status_code == 200 and "og:title" in og.text and f"/mall/card/store/{SID}" in og.text, og.text[:200])

# ───── seguir tienda ─────
f1 = requests.post(f"{API}/mall/stores/{SID}/follow", headers=H2)
check("seguir tienda", f1.status_code == 200 and f1.json()["following"] is True and f1.json()["followers_count"] == 1, f1.text[:200])
check("perfil muestra is_following al seguidor", requests.get(f"{API}/mall/stores/{SID}", headers=H2).json()["is_following"] is True)
check("lista de tiendas que sigo", any(s["id"] == SID for s in requests.get(f"{API}/mall/following", headers=H2).json()["stores"]))
f2 = requests.post(f"{API}/mall/stores/{SID}/follow", headers=H2)
check("dejar de seguir", f2.json()["following"] is False and f2.json()["followers_count"] == 0)
check("seguir sin sesión → 401/403", requests.post(f"{API}/mall/stores/{SID}/follow").status_code in (401, 403))

# ───── (a) Tienda confirmada ─────
conf_body = {"legal_name": "Vitrina Confirmable SAS", "responsible": "Ana Pérez", "tax_id": "900123456-7", "address": "Calle 85 # 12-10, Bogotá", "contact_phone": "+57 300 123 4567", "contact_email": "legal@vitrina.co"}
r0 = requests.post(f"{API}/mall/stores/{SID}/confirmation", json=conf_body, headers=H)
check("solicitar sin contacto verificado → 400 contact_unverified", r0.status_code == 400 and "contact_unverified" in r0.text, r0.text[:200])
mongo.users.update_one({"id": UID}, {"$set": {"email_verified": True}})  # el usuario verifica su correo (simulado para la prueba)
r1 = requests.post(f"{API}/mall/stores/{SID}/confirmation", json={**conf_body, "legal_name": "", "responsible": ""}, headers=H)
check("sin nombre legal ni responsable → 400", r1.status_code == 400)
r2 = requests.post(f"{API}/mall/stores/{SID}/confirmation", json=conf_body, headers=H)
check("solicitud válida → pendiente", r2.status_code == 200 and r2.json()["confirmation"]["status"] == "pending" and r2.json()["confirmation"]["verified_contact"]["email"] is True, r2.text[:300])
check("segunda solicitud mientras está pendiente → 409", requests.post(f"{API}/mall/stores/{SID}/confirmation", json=conf_body, headers=H).status_code == 409)
check("sin confirmar: la insignia NO aparece en perfil, tarjeta ni productos", requests.get(f"{API}/mall/stores/{SID}").json()["is_confirmed"] is False and requests.get(f"{API}/mall/stores/{SID}/card").json()["is_confirmed"] is False and requests.get(f"{API}/marketplace/products/{P1}").json()["store"]["is_confirmed"] is False)
check("dueño ve su solicitud; otro usuario no", "confirmation" in requests.get(f"{API}/mall/stores/{SID}", headers=H).json() and "confirmation" not in requests.get(f"{API}/mall/stores/{SID}", headers=H2).json())
check("no-admin no puede revisar → 403", requests.post(f"{API}/mall/admin/confirmations/{SID}", json={"action": "approve"}, headers=H2).status_code == 403)
check("no-admin no lista solicitudes → 403", requests.get(f"{API}/mall/admin/confirmations", headers=H2).status_code == 403)
pend = requests.get(f"{API}/mall/admin/confirmations", headers=HA)
check("admin ve la solicitud pendiente con datos del dueño", pend.status_code == 200 and any(s["id"] == SID and s["owner"]["email"] for s in pend.json()["stores"]), pend.text[:300])
rej = requests.post(f"{API}/mall/admin/confirmations/{SID}", json={"action": "reject", "note": "Falta dirección exacta"}, headers=HA)
check("admin rechaza → sin insignia + nota al dueño", rej.status_code == 200 and rej.json()["is_confirmed"] is False and requests.get(f"{API}/mall/stores/{SID}", headers=H).json()["confirmation"]["review_note"] == "Falta dirección exacta")
check("tras rechazo el dueño puede volver a solicitar", requests.post(f"{API}/mall/stores/{SID}/confirmation", json=conf_body, headers=H).status_code == 200)
ap = requests.post(f"{API}/mall/admin/confirmations/{SID}", json={"action": "approve"}, headers=HA)
check("(a) admin aprueba desde el panel", ap.status_code == 200 and ap.json()["is_confirmed"] is True, ap.text[:200])
check("(a) insignia en perfil, tarjeta y productos", requests.get(f"{API}/mall/stores/{SID}").json()["is_confirmed"] is True and requests.get(f"{API}/mall/stores/{SID}/card").json()["is_confirmed"] is True and requests.get(f"{API}/marketplace/products/{P1}").json()["store"]["is_confirmed"] is True)
lst = requests.get(f"{API}/marketplace/products", params={"store_id": SID}).json()["products"]
check("(a) insignia en el listado de productos", lst and all(p["store"]["is_confirmed"] for p in lst))
check("(a) insignia en el directorio y filtro confirmed", any(s["id"] == SID and s["is_confirmed"] for s in requests.get(f"{API}/mall/stores", params={"confirmed": True}).json()["stores"]))
check("(a) OG de tienda menciona Tienda confirmada", "Tienda confirmada" in requests.get(f"{API}/share/s/{SID}").text)
check("ya confirmada: nueva solicitud → 409", requests.post(f"{API}/mall/stores/{SID}/confirmation", json=conf_body, headers=H).status_code == 409)
notif = mongo.notifications.find_one({"user_id": UID, "type": "mall_store_confirmation"}) or mongo.notifications.find_one({"user_id": UID, "notification_type": "mall_store_confirmation"})
check("dueño notificado de la aprobación", notif is not None)
# tienda sin confirmar de otro usuario: nunca muestra insignia
st2 = requests.post(f"{API}/mall/stores", json={"name": f"Sin Confirmar {TS}", "kind": "services", "category": "services", "location_city": "Medellín", "location_country": "Colombia", "show_on_map": True, "geo": {"lat": 6.2442, "lng": -75.5812}, "coverage_radius_km": 12}, headers=H2)
check("segunda tienda (otro usuario, oficina de servicios con cobertura 12 km)", st2.status_code == 201, st2.text[:200])
SID2 = st2.json()["id"]
check("(a) tienda sin confirmar: is_confirmed false en perfil, tarjeta y directorio", requests.get(f"{API}/mall/stores/{SID2}").json()["is_confirmed"] is False and requests.get(f"{API}/mall/stores/{SID2}/card").json()["is_confirmed"] is False and not any(s["id"] == SID2 for s in requests.get(f"{API}/mall/stores", params={"confirmed": True}).json()["stores"]))
check("revisar tienda que nunca solicitó → 400", requests.post(f"{API}/mall/admin/confirmations/{SID2}", json={"action": "approve"}, headers=HA).status_code == 400)

# ───── (c) tarjeta de negocio → tienda ─────
us = requests.get(f"{API}/mall/users/{UID}/stores")
check("(c) tiendas públicas del dueño para su tarjeta de negocio (1 toque a la tienda)", us.status_code == 200 and any(s["id"] == SID and s["is_confirmed"] and s["handle"] for s in us.json()["stores"]), us.text[:200])
requests.post(f"{API}/mall/stores", json={"name": f"Pendiente {TS}", "kind": "products", "category": "other"}, headers=H)  # tienda adicional sin pagar
check("(c) tiendas pendientes de pago NO salen en la tarjeta de negocio", all(s["id"] == SID for s in requests.get(f"{API}/mall/users/{UID}/stores").json()["stores"]))

# ───── (d) mapa: pin de la tienda en su categoría ─────
bb = {"min_lat": 4.0, "max_lat": 7.0, "min_lng": -76.0, "max_lng": -73.0, "zoom": 18}
ex = requests.get(f"{API}/map/explore", params={**bb, "category": "commerce"}).json()
pin = next((i for i in ex["items"] if i.get("kind") == "mall" and i["id"] == SID), None)
check("(d) pin de la tienda en categoría Tiendas con tarjeta (diseño, insignia, @)", pin is not None and pin["mall_kind"] == "store" and pin["is_confirmed"] is True and pin["design"]["preset"] == "editorial" and pin["handle"] == f"vitrina.c{TS}" and pin["url"] == f"/mall/store/{SID}", str(ex)[:300])
check("(d) la tienda NO sale en categoría Restaurantes", not any(i.get("id") == SID for i in requests.get(f"{API}/map/explore", params={**bb, "category": "restaurant"}).json()["items"]))
sv = requests.get(f"{API}/map/explore", params={**bb, "category": "service"}).json()
spin = next((i for i in sv["items"] if i.get("id") == SID2), None)
check("(d) oficina de servicios en categoría Servicios con zona de cobertura (radius_m=12000)", spin is not None and spin["radius_m"] == 12000, str(sv)[:300])
pr = requests.post(f"{API}/marketplace/products", json={"title": f"Producto con geo {TS}", "description": "x", "price": 9, "category": "other", "condition": "new", "stock": 1, "shipping_available": False, "images": [IMG], "show_on_map": True, "geo": {"lat": 4.7, "lng": -74.1}}, headers=H).json()
allm = requests.get(f"{API}/map/explore", params={**bb, "q": f"{TS}"}).json()["items"]
check("(d) los productos individuales NO llevan pin: el pin es de la tienda", not any(i.get("id") == pr["id"] for i in allm) and any(i.get("id") == SID for i in allm))
rent = requests.post(f"{API}/marketplace/products", json={"title": f"Apto arriendo {TS}", "description": "2 hab", "price": 500, "category": "home", "listing_type": "rental", "rental_period": "month", "availability": "Inmediata", "location_city": "Cali", "location_country": "Colombia", "images": [IMG], "show_on_map": True, "geo": {"lat": 3.45, "lng": -76.53}}, headers=H2).json()
rmap = requests.get(f"{API}/map/explore", params={"min_lat": 3.0, "max_lat": 4.0, "min_lng": -77.0, "max_lng": -76.0, "zoom": 18, "category": "rental"}).json()["items"]
check("(d) arriendo independiente con dirección → pin en categoría Arriendos", any(i.get("id") == rent.get("id") and i["category"] == "rental" for i in rmap), str(rmap)[:200])
cats = requests.get(f"{API}/map-pins/categories").json()["categories"]
check("(d) chips del mapa = filtros del MALL (Tiendas, Restaurantes, Servicios, Arriendos)", [c["label"] for c in cats[:4]] == ["Tiendas", "Restaurantes", "Servicios", "Arriendos"])
near = requests.get(f"{API}/map/nearby", params={"lat": 4.67, "lng": -74.05, "radius_m": 3000}).json()["items"]
check("(d) la tienda aparece en «cerca de mí»", any(i.get("id") == SID for i in near))

# ───── (e) ninguna publicación apunta a una tienda ajena ─────
check("(e) publicar en tienda de otro → 403", requests.post(f"{API}/marketplace/products", json={"title": "Intruso", "description": "x", "price": 5, "category": "other", "condition": "new", "stock": 1, "shipping_available": False, "images": [IMG], "store_id": SID}, headers=H2).status_code == 403)
check("(e) mover mi producto a tienda ajena → 403", requests.put(f"{API}/marketplace/products/{P1}", json={"store_id": SID2}, headers=H).status_code == 403)
integ = requests.get(f"{API}/mall/admin/integrity", headers=HA)
check("(e) integridad global OK (admin)", integ.status_code == 200 and integ.json()["ok"] is True, integ.text[:200])
mongo.marketplace_products.update_one({"id": pr["id"]}, {"$set": {"store_id": SID2}})  # dato corrupto simulado: producto de UID apuntando a tienda de UID2
check("(e) dato corrupto: el producto NO muestra la tienda ajena", requests.get(f"{API}/marketplace/products/{pr['id']}").json()["store"] is None)
check("(e) dato corrupto: no aparece dentro de la tienda ajena", not any(p["id"] == pr["id"] for p in requests.get(f"{API}/mall/stores/{SID2}").json()["ungrouped"]))
check("(e) integridad lo detecta", any(m["listing_id"] == pr["id"] for m in requests.get(f"{API}/mall/admin/integrity", headers=HA).json()["mismatches"]))
mongo.marketplace_products.update_one({"id": pr["id"]}, {"$set": {"store_id": None}})
check("integridad OK tras corregir", requests.get(f"{API}/mall/admin/integrity", headers=HA).json()["ok"] is True)
allp = requests.get(f"{API}/marketplace/products", params={"limit": 60}).json()["products"]
check("(e) en el listado público, cada tienda mostrada es de su mismo vendedor", all((p.get("store") or {}).get("owner_id", p["seller_id"]) == p["seller_id"] for p in allp))

# ───── destacados ─────
ft = requests.patch(f"{API}/mall/stores/{SID}/featured", json={"listing_id": P1, "featured": True}, headers=H)
check("destacar publicación propia", ft.status_code == 200 and P1 in ft.json()["featured_ids"], ft.text[:200])
check("destacar publicación ajena → 404", requests.patch(f"{API}/mall/stores/{SID}/featured", json={"listing_id": rent["id"], "featured": True}, headers=H).status_code == 404)

ok = sum(1 for _, c in RESULTS if c)
print(f"\n{ok}/{len(RESULTS)} pruebas OK")
print("IDS", {"store": SID, "store2": SID2, "product": P1, "user": UID, "user2": UID2})
sys.exit(0 if ok == len(RESULTS) else 1)
