"""Pruebas de aceptación FASE 1 del MALL (tiendas, tipos, filtros, candado de prueba, restaurante). Ejecutar: python3 backend/tests/test_mall_phase1.py"""
import os
import sys
import time
import requests

API = os.environ.get("API_URL") or open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].split("\n")[0].strip() + "/api"
TS = int(time.time())
RESULTS = []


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


IMG = "https://res.cloudinary.com/demo/image/upload/sample.jpg"
H, UID = auth(f"tienda.demo{TS}@brunocard.com", f"tiendademo{TS}", "Tienda Demo")
H2, UID2 = auth(f"cocina.demo{TS}@brunocard.com", f"cocinademo{TS}", "Cocina Demo")
HT, UIDT = auth(f"qa_mall{TS}@example.com", f"qamall{TS}", "QA Mall")  # cuenta de prueba (candado)

# (a) tienda + grupo + 2 productos
st = requests.post(f"{API}/mall/stores", json={"name": f"Demo Shop {TS}", "description": "Ropa urbana", "kind": "products", "category": "clothing", "logo_url": IMG, "location_city": "Bogotá", "location_country": "Colombia"}, headers=H)
check("crear primera tienda gratis (201, activa)", st.status_code == 201 and st.json()["status"] == "active" and st.json()["payment_required"] is False, st.text[:200])
SID = st.json()["id"]
col = requests.post(f"{API}/mall/stores/{SID}/collections", json={"name": "Colección Verano", "subcategories": ["Camisetas", "Gorras"]}, headers=H)
check("crear grupo/colección", col.status_code == 201, col.text[:200])
CID = col.json()["id"]
p1 = requests.post(f"{API}/marketplace/products", json={"title": f"Camiseta Demo {TS}", "description": "Algodón 100%", "price": 25, "category": "clothing", "condition": "new", "stock": 10, "shipping_available": True, "images": [IMG], "store_id": SID, "collection_id": CID, "subcategory": "Camisetas", "listing_type": "product"}, headers=H)
p2 = requests.post(f"{API}/marketplace/products", json={"title": f"Gorra Demo {TS}", "description": "Bordada", "price": 15, "category": "clothing", "condition": "new", "stock": 5, "shipping_available": False, "images": [IMG], "store_id": SID, "collection_id": CID, "subcategory": "Gorras"}, headers=H)
check("2 productos en la colección", p1.status_code == 200 and p2.status_code == 200, p1.text[:200] + p2.text[:200])
P1 = p1.json()["id"]
bad = requests.post(f"{API}/marketplace/products", json={"title": "Sin stock", "description": "x", "price": 5, "category": "other", "condition": "new", "shipping_available": True, "images": [IMG]}, headers=H)
check("producto sin stock → 400 (campo obligatorio)", bad.status_code == 400, bad.text[:200])
page = requests.get(f"{API}/mall/stores/{SID}").json()
check("página de la tienda agrupa los 2 productos en el grupo", len(page["groups"]) == 1 and len(page["groups"][0]["items"]) == 2 and "Camisetas" in page["groups"][0]["subcategories_used"])
home = requests.get(f"{API}/mall/home").json()
check("tienda aparece en el directorio", any(s["id"] == SID for s in home["stores"]))

# tienda adicional → pago $20
st2 = requests.post(f"{API}/mall/stores", json={"name": f"Segunda {TS}", "kind": "services", "category": "services"}, headers=H)
check("segunda tienda queda pendiente de pago ($20)", st2.status_code == 201 and st2.json()["status"] == "pending_payment" and st2.json()["payment_required"] is True, st2.text[:200])
SID2 = st2.json()["id"]
hidden = requests.get(f"{API}/mall/stores/{SID2}")
check("tienda sin pagar no es pública (404)", hidden.status_code == 404)
unpaid = requests.post(f"{API}/marketplace/products", json={"title": "Svc", "description": "x", "price": 10, "category": "services", "listing_type": "service", "coverage_zone": "Bogotá", "eta": "1 día", "images": [IMG], "store_id": SID2}, headers=H)
check("publicar en tienda sin pagar → 402", unpaid.status_code == 402, unpaid.text[:200])
q = requests.post(f"{API}/money/quote", json={"kind": "mall_store", "ref_id": SID2, "origin_url": "https://x.test"}, headers=H)
check("cotización Stripe de tienda adicional = $20", q.status_code == 200 and abs(float(q.json().get("total") or q.json().get("total_minor", 0) / 100) - 20) < 0.01, q.text[:300])

# (b) servicio y arriendo independientes, filtrables por categoría y ubicación
sv = requests.post(f"{API}/marketplace/products", json={"title": f"Plomería Express {TS}", "description": "Reparaciones a domicilio", "price": 30, "price_from": True, "category": "services", "listing_type": "service", "coverage_zone": "Medellín y área metropolitana", "eta": "mismo día", "images": [IMG], "location_city": "Medellín", "location_country": "Colombia"}, headers=H)
rn = requests.post(f"{API}/marketplace/products", json={"title": f"Apartaestudio {TS}", "description": "Amoblado, 40 m²", "price": 900000, "currency": "COP", "category": "home", "listing_type": "rental", "rental_period": "month", "deposit": 900000, "availability": "Desde el 1 de diciembre", "images": [IMG], "location_city": "Cali", "location_country": "Colombia"}, headers=H)
check("servicio y arriendo independientes creados", sv.status_code == 200 and rn.status_code == 200, sv.text[:200] + rn.text[:200])
badr = requests.post(f"{API}/marketplace/products", json={"title": "Arriendo sin período", "description": "x", "price": 10, "category": "home", "listing_type": "rental", "availability": "ya", "images": [IMG], "location_city": "Cali"}, headers=H)
check("arriendo sin período → 400", badr.status_code == 400)
f1 = requests.get(f"{API}/marketplace/products", params={"listing_type": "service", "location": "Medell"}).json()
f2 = requests.get(f"{API}/marketplace/products", params={"listing_type": "rental", "location": "Cali", "period": "month"}).json()
f3 = requests.get(f"{API}/marketplace/products", params={"listing_type": "rental", "location": "Bogotá"}).json()
check("filtro servicios + ubicación Medellín encuentra el servicio", any(p["id"] == sv.json()["id"] for p in f1["products"]))
check("filtro arriendos + Cali + mes encuentra el arriendo", any(p["id"] == rn.json()["id"] for p in f2["products"]))
check("filtro arriendos + Bogotá NO lo incluye", not any(p["id"] == rn.json()["id"] for p in f3["products"]))
srch = requests.get(f"{API}/mall/search", params={"q": f"Demo Shop {TS}"}).json()
check("búsqueda por nombre encuentra la tienda", any(s["id"] == SID for s in srch["stores"]))
srch2 = requests.get(f"{API}/marketplace/products", params={"search": f"Gorra Demo {TS}"}).json()
check("búsqueda por nombre encuentra el producto", any(p["title"].startswith("Gorra Demo") for p in srch2["products"]))

# (c) tarjeta compartible abre sin sesión
card = requests.get(f"{API}/marketplace/products/{P1}")
og = requests.get(f"{API}/share/m/{P1}", allow_redirects=False)
check("producto público sin sesión + OG del enlace compartible", card.status_code == 200 and og.status_code == 200 and "/mall/card/" in og.text)

# (d) candado: cuenta de prueba no aparece en listados públicos ni por enlace directo
tp = requests.post(f"{API}/marketplace/products", json={"title": f"Producto QA {TS}", "description": "x", "price": 9, "category": "other", "condition": "new", "stock": 1, "shipping_available": False, "images": [IMG]}, headers=HT)
check("producto de cuenta de prueba se crea marcado is_test", tp.status_code == 200 and tp.json().get("is_test") is True, tp.text[:200])
TPID = tp.json()["id"]
lst = requests.get(f"{API}/marketplace/products", params={"search": f"Producto QA {TS}"}).json()
check("…no aparece en el listado Community", not any(p["id"] == TPID for p in lst["products"]))
check("…ni por enlace directo sin sesión (404)", requests.get(f"{API}/marketplace/products/{TPID}").status_code == 404)
check("…pero su dueño sí lo ve", requests.get(f"{API}/marketplace/products/{TPID}", headers=HT).status_code == 200)
tn = requests.post(f"{API}/marketplace/products", json={"title": f"TEST_Product_{TS}", "description": "x", "price": 9, "category": "other", "condition": "new", "stock": 1, "shipping_available": False, "images": [IMG]}, headers=H)
check("nombre TEST_… de cuenta real también queda oculto", tn.status_code == 200 and tn.json().get("is_test") is True)
for old in ("a967301c-fae5-438a-ab40-ab6ed18b644c", "111f2fbd-59d0-4f96-9adf-0c3744987e70"):
    check(f"producto TEST conocido {old[:8]} ya no existe", requests.get(f"{API}/marketplace/products/{old}").status_code == 404)

# (e) PIUP intacta
piup = requests.get(f"{API}/piup/catalog")
check("catálogo PIUP responde", piup.status_code == 200 and "products" in piup.json())

# seguridad: propiedad
other = requests.put(f"{API}/marketplace/products/{P1}", json={"title": "Hackeado"}, headers=H2)
check("editar producto ajeno → 403", other.status_code == 403)
otherc = requests.post(f"{API}/mall/stores/{SID}/collections", json={"name": "Intrusa"}, headers=H2)
check("agregar colección a tienda ajena → 403", otherc.status_code == 403)
steal = requests.post(f"{API}/marketplace/products", json={"title": "Colado", "description": "x", "price": 5, "category": "other", "condition": "new", "stock": 1, "shipping_available": False, "images": [IMG], "store_id": SID}, headers=H2)
check("publicar en tienda ajena → 403", steal.status_code == 403)
noauth = requests.post(f"{API}/mall/stores", json={"name": "Anon", "kind": "products", "category": "other"})
check("crear tienda sin sesión → 401/403", noauth.status_code in (401, 403))
badimg = requests.post(f"{API}/marketplace/products", json={"title": "Img http", "description": "x", "price": 5, "category": "other", "condition": "new", "stock": 1, "shipping_available": False, "images": ["http://evil/x.png"]}, headers=H)
check("foto con URL no https → 400", badimg.status_code == 400)

# Restaurante (anexo)
rest = requests.post(f"{API}/mall/stores", json={"name": f"La Cocina Demo {TS}", "kind": "restaurant", "category": "food", "cuisine": "colombiana", "logo_url": IMG, "banner_url": IMG, "address": "Cra 7 # 45-10", "location_city": "Bogotá", "location_country": "Colombia",
                     "timezone": "America/Bogota", "hours": {"mon": [{"open": "00:00", "close": "23:59"}], "tue": [{"open": "00:00", "close": "23:59"}], "wed": [{"open": "00:00", "close": "23:59"}], "thu": [{"open": "00:00", "close": "23:59"}], "fri": [{"open": "00:00", "close": "23:59"}], "sat": [{"open": "00:00", "close": "23:59"}], "sun": [{"open": "00:00", "close": "23:59"}]},
                     "delivery_enabled": True, "delivery_coverage": "Chapinero y Teusaquillo", "delivery_zones": [{"name": "Chapinero", "fee": 2, "min_order": 10}], "external_links": [{"name": "Rappi", "url": "https://www.rappi.com.co/restaurantes/demo"}, {"name": "WhatsApp", "url": "https://wa.me/573001112233"}]}, headers=H2)
check("crear restaurante con horario, domicilio y enlaces", rest.status_code == 201 and rest.json()["kind"] == "restaurant" and rest.json()["is_open"] is True, rest.text[:300])
RID = rest.json()["id"]
s1 = requests.post(f"{API}/mall/stores/{RID}/collections", json={"name": "Entradas"}, headers=H2).json()
s2 = requests.post(f"{API}/mall/stores/{RID}/collections", json={"name": "Platos fuertes"}, headers=H2).json()
d1 = requests.post(f"{API}/marketplace/products", json={"title": f"Empanadas {TS}", "description": "3 unidades", "ingredients": "maíz, carne, papa", "price": 4.5, "category": "food", "listing_type": "dish", "prep_minutes": 10, "images": [IMG], "store_id": RID, "collection_id": s1["id"]}, headers=H2)
d2 = requests.post(f"{API}/marketplace/products", json={"title": f"Bandeja Paisa {TS}", "description": "Completa", "ingredients": "frijoles, arroz, carne, chicharrón, huevo", "price": 12, "category": "food", "listing_type": "dish", "prep_minutes": 25, "images": [IMG], "store_id": RID, "collection_id": s2["id"]}, headers=H2)
d3 = requests.post(f"{API}/marketplace/products", json={"title": f"Ajiaco {TS}", "description": "Santafereño", "ingredients": "pollo, papa, guascas", "price": 10, "category": "food", "listing_type": "dish", "prep_minutes": 20, "images": [IMG], "store_id": RID, "collection_id": s2["id"]}, headers=H2)
check("2 secciones y 3 platos creados", all(x.status_code == 200 for x in (d1, d2, d3)), d1.text[:200] + d2.text[:200] + d3.text[:200])
nodish = requests.post(f"{API}/marketplace/products", json={"title": "Plato sin prep", "description": "x", "price": 5, "category": "food", "listing_type": "dish", "images": [IMG], "store_id": RID}, headers=H2)
check("plato sin tiempo de preparación → 400", nodish.status_code == 400)
notrest = requests.post(f"{API}/marketplace/products", json={"title": "Plato en tienda de ropa", "description": "x", "price": 5, "category": "food", "listing_type": "dish", "prep_minutes": 5, "images": [IMG], "store_id": SID}, headers=H)
check("plato en tienda que no es restaurante → 400", notrest.status_code == 400)
rdir = requests.get(f"{API}/mall/stores", params={"kind": "restaurant", "cuisine": "colombiana", "open_now": "true", "delivery": "true", "location": "Bogotá", "min_price": 5, "max_price": 11}).json()
check("filtros Restaurantes (cocina, abierto ahora, domicilio, ubicación, precio) lo encuentran", any(s["id"] == RID for s in rdir["stores"]), str(rdir)[:300])
rdir2 = requests.get(f"{API}/mall/stores", params={"kind": "restaurant", "cuisine": "italiana"}).json()
check("filtro cocina italiana NO lo incluye", not any(s["id"] == RID for s in rdir2["stores"]))
# (b) apagar un plato → agotado
off = requests.patch(f"{API}/marketplace/products/{d1.json()['id']}/availability", params={"available": "false"}, headers=H2)
check("apagar plato → agotado hoy", off.status_code == 200 and off.json()["available_today"] is False)
check("otro usuario no puede apagar el plato (403)", requests.patch(f"{API}/marketplace/products/{d1.json()['id']}/availability", params={"available": "true"}, headers=H).status_code == 403)
rpage = requests.get(f"{API}/mall/stores/{RID}").json()
emp = next(p for g in rpage["groups"] for p in g["items"] if p["id"] == d1.json()["id"])
check("página del restaurante muestra el plato agotado y 2 secciones", emp["available_today"] is False and len(rpage["groups"]) == 2 and rpage["is_open"] is True and len(rpage["external_links"]) == 2)
# (f) fuera de horario → CERRADO
closed = requests.put(f"{API}/mall/stores/{RID}", json={"name": f"La Cocina Demo {TS}", "kind": "restaurant", "category": "food", "cuisine": "colombiana", "timezone": "America/Bogota", "hours": {"mon": [], "tue": [], "wed": [], "thu": [], "fri": [], "sat": [], "sun": []}, "delivery_enabled": False, "external_links": [{"name": "Rappi", "url": "https://www.rappi.com.co/restaurantes/demo"}]}, headers=H2)
rpage2 = requests.get(f"{API}/mall/stores/{RID}").json()
check("sin horario hoy → CERRADO y no acepta pedidos", closed.status_code == 200 and rpage2["is_open"] is False and rpage2["accepting_orders"] is False, closed.text[:200])
badh = requests.put(f"{API}/mall/stores/{RID}", json={"name": "x y", "kind": "restaurant", "category": "food", "hours": {"mon": [{"open": "8", "close": "22:00"}]}}, headers=H2)
check("horario mal formado → 400", badh.status_code == 400)
badl = requests.put(f"{API}/mall/stores/{RID}", json={"name": "x y", "kind": "restaurant", "category": "food", "external_links": [{"name": "Mal", "url": "javascript:alert(1)"}]}, headers=H2)
check("enlace externo no https → 400", badl.status_code == 400)

ok = sum(1 for _, c in RESULTS if c)
print(f"\n{ok}/{len(RESULTS)} pruebas OK")
print("IDS", {"store": SID, "store2": SID2, "restaurant": RID, "users": [UID, UID2, UIDT]})
sys.exit(0 if ok == len(RESULTS) else 1)
