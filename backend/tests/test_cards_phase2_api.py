"""Tarjetas · Fase 2 conexiones + regalo premium. cd /app/backend && python3 tests/test_cards_phase2_api.py"""
import os, sys, asyncio, requests
sys.path.insert(0, "/app/backend")
from dotenv import load_dotenv
load_dotenv("/app/backend/.env")
from motor.motor_asyncio import AsyncIOMotorClient

API = open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].split("\n")[0].strip() + "/api"
R = []
def ok(n, c, x=""):
    R.append(bool(c)); print(("✅" if c else "❌"), n, "" if c else x)

def login(u):
    j = requests.post(f"{API}/auth/login", json={"email": u, "password": "Test1234!"}).json()
    return {"Authorization": f"Bearer {j['access_token']}"}, j["user"]["id"]

async def seed(uid, a):
    db = AsyncIOMotorClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
    await db.credit_wallets.update_one({"user_id": uid}, {"$inc": {"balance_minor": a}, "$setOnInsert": {"user_id": uid}}, upsert=True)

def main():
    HA, A = login("@viewerdos")      # dueño de tienda y tarjeta de negocio
    HB, B = login("@viewer.tres")    # otro usuario: regala y guarda
    cats = requests.get(f"{API}/marketplace/categories").json()
    cat = (cats[0]["id"] if isinstance(cats, list) else cats.get("categories", [{}])[0].get("id")) or "otros"
    # tienda con ubicación en el mapa
    mine = requests.get(f"{API}/mall/my-stores", headers=HA).json()
    mine = mine if isinstance(mine, list) else mine.get("stores", [])
    st = next((s for s in mine if s.get("status") == "active"), None)
    created_store = False
    if not st:
        r = requests.post(f"{API}/mall/stores", json={"name": "QA Conexiones", "category": cat, "kind": "products", "show_on_map": True, "address": "Calle 1 # 2-3", "geo": {"lat": 4.65, "lng": -74.06}}, headers=HA)
        ok("crear tienda con pin", r.status_code in (200, 201), r.text[:200]); st = r.json(); created_store = True
    else:
        r = requests.put(f"{API}/mall/stores/{st['id']}", json={"name": st["name"], "category": st.get("category") or cat, "kind": st.get("kind") or "products", "show_on_map": True, "address": st.get("address") or "Calle 1 # 2-3", "geo": st.get("geo") or {"lat": 4.65, "lng": -74.06}}, headers=HA)
        ok("tienda existente con pin en el mapa", r.status_code == 200, r.text[:200])
    sid = st["id"]
    pin = requests.get(f"{API}/map/store/{sid}")
    ok("GET /map/store/{id} → pin con lat/lng y mall_kind=store", pin.status_code == 200 and pin.json()["mall_kind"] == "store" and pin.json()["lat"] and pin.json()["id"] == sid, pin.text[:200])
    card_pub = requests.get(f"{API}/mall/stores/{sid}/card").json()
    ok("tarjeta de tienda expone geo + show_on_map (botón Ver en el mapa)", card_pub.get("show_on_map") and (card_pub.get("geo") or {}).get("lat") is not None)

    # tarjeta de negocio vinculada a la tienda
    c = requests.post(f"{API}/cards", json={"card_type": "negocio", "title": "QA Negocio", "is_public": True}, headers=HA).json()
    r = requests.put(f"{API}/cards/{c['id']}", json={"store_id": sid, "is_public": True, "is_draft": False}, headers=HA)
    ok("vincular tienda propia → 200 y store_id guardado", r.status_code == 200 and r.json().get("store_id") == sid, r.text[:200])
    r = requests.put(f"{API}/cards/{c['id']}", json={"store_id": "no-es-mia"}, headers=HA)
    ok("vincular tienda ajena/inexistente → 400", r.status_code == 400, r.status_code)
    pub = requests.get(f"{API}/cards/{c['id']}").json()
    ok("público ve store_id en la tarjeta de negocio", pub.get("store_id") == sid, pub.get("store_id"))
    us = requests.get(f"{API}/mall/users/{A}/stores").json()["stores"]
    ok("tiendas del dueño incluyen la vinculada (botón Ver tienda)", any(s["id"] == sid for s in us), [s["id"] for s in us])
    r = requests.put(f"{API}/cards/{c['id']}", json={"store_id": ""}, headers=HA)
    ok("desvincular (\"\") → store_id null", r.status_code == 200 and r.json().get("store_id") is None, r.text[:120])

    # producto de la tienda → B lo guarda → aparece en su billetera MALL
    prods = requests.get(f"{API}/marketplace/products", params={"store_id": sid, "limit": 5}).json()
    prods = prods if isinstance(prods, list) else prods.get("products", prods.get("items", []))
    pid = next((p["id"] for p in prods if p.get("store_id") == sid), None)
    created_prod = False
    if not pid:
        r = requests.post(f"{API}/marketplace/products", json={"title": "QA Producto billetera", "description": "qa", "price": 12.5, "category": cat, "store_id": sid, "stock": 5, "condition": "new", "images": ["https://res.cloudinary.com/demo/image/upload/sample.jpg"]}, headers=HA)
        ok("crear producto en la tienda", r.status_code in (200, 201), r.text[:200]); pid = r.json()["id"]; created_prod = True
    fav = requests.post(f"{API}/marketplace/products/{pid}/favorite", json={}, headers=HB).json()
    if not fav.get("favorited"):
        fav = requests.post(f"{API}/marketplace/products/{pid}/favorite", json={}, headers=HB).json()
    ok("B guarda el producto", fav.get("favorited") is True, fav)
    w = requests.get(f"{API}/mall/wallet", headers=HB).json()
    item = next((i for i in w["items"] if i["product_id"] == pid), None)
    ok("billetera MALL de B muestra la tarjeta guardada (via saved) con tienda", item and "saved" in item["via"] and item["listing"]["url"] == f"/mall/card/{pid}" and (item["listing"]["store"] or {}).get("id") == sid, item)
    wa = requests.get(f"{API}/mall/wallet", headers=HA).json()
    ok("billetera de A no la lista como guardada", not any(i["product_id"] == pid and "saved" in i["via"] for i in wa["items"]))
    # seguir tienda → aparece en tiendas de la billetera
    if not requests.post(f"{API}/mall/stores/{sid}/follow", headers=HB).json().get("following"):
        requests.post(f"{API}/mall/stores/{sid}/follow", headers=HB)
    w = requests.get(f"{API}/mall/wallet", headers=HB).json()
    ok("tienda seguida en billetera", any(s["store"]["id"] == sid for s in w["stores"]), [s["store"]["id"] for s in w["stores"]])

    # regalo premium: B regala Aurora a la tarjeta de A
    asyncio.run(seed(B, 300))
    r = requests.post(f"{API}/premium-templates/purchase/octo", json={"card_id": f"gift:{c['id']}", "template_id": "aurora", "currency": "B"}, headers=HB)
    ok("regalo con Plata → 400", r.status_code == 400, r.status_code)
    b1 = requests.get(f"{API}/premium-templates", headers=HB).json()["octo_a_balance"]
    r = requests.post(f"{API}/premium-templates/purchase/octo", json={"card_id": f"gift:{c['id']}", "template_id": "aurora", "currency": "A"}, headers=HB)
    ok("regalo con 300 Oro → 201", r.status_code == 201, r.text[:300])
    b2 = requests.get(f"{API}/premium-templates", headers=HB).json()["octo_a_balance"]
    ok("B pagó exactamente 300 Oro", b2 == b1 - 300, (b1, b2))
    la = requests.get(f"{API}/premium-templates/licenses?card_id={c['id']}", headers=HA).json()["licenses"]
    ok("licencia a nombre del dueño A con gifted_by=B", len(la) == 1 and la[0]["user_id"] == A and la[0]["gifted_by"] == B and la[0]["gifted_by_name"], la)
    lb = requests.get(f"{API}/premium-templates/licenses", headers=HB).json()["licenses"]
    ok("B no tiene la licencia en sus tarjetas", not any(x["target_id"] == c["id"] for x in lb))
    d = dict(pub.get("card_design") or {}); d["preset"] = "aurora"
    requests.put(f"{API}/cards/{c['id']}", json={"card_design": d}, headers=HA)
    pub2 = requests.get(f"{API}/cards/{c['id']}").json()
    ok("A aplica Aurora y el público la ve (regalo activo)", pub2["card_design"]["preset"] == "aurora" and not pub2.get("premium_locked"), (pub2["card_design"]["preset"], pub2.get("premium_locked")))
    r = requests.post(f"{API}/premium-templates/purchase/octo", json={"card_id": f"gift:{c['id']}", "template_id": "aurora", "currency": "A"}, headers=HB)
    ok("regalar la misma otra vez → 409", r.status_code == 409, r.status_code)
    r = requests.post(f"{API}/premium-templates/purchase/octo", json={"card_id": f"gift:{c['id']}", "template_id": "neon", "currency": "A"}, headers=HA)
    ok("regalarse a sí mismo → 400", r.status_code == 400, r.status_code)
    hist = requests.get(f"{API}/money/purchases", headers=HB).json()
    ok("historial de B: «Regalo · Plantilla premium · Aurora»", any(p["kind"] == "premium_template" and p["name"].startswith("Regalo") for p in hist))
    notif = requests.get(f"{API}/notifications", headers=HA)
    ok("A recibió aviso premium_gift", notif.status_code == 200 and any((n.get("type") == "premium_gift") for n in (notif.json() if isinstance(notif.json(), list) else notif.json().get("items", notif.json().get("notifications", [])))), notif.status_code)
    # Stripe: regalo por tarjeta → sesión
    r = requests.post(f"{API}/money/checkout", json={"kind": "premium_template", "ref_id": f"gift:{c['id']}", "option": "neon", "origin_url": "https://x.test"}, headers=HB)
    ok("Stripe checkout de regalo crea sesión", r.status_code == 200 and (r.json().get("checkout_url") or "").startswith("https://checkout.stripe.com"), r.text[:200])
    # tarjeta privada no se puede regalar
    priv = requests.post(f"{API}/cards", json={"card_type": "personal", "title": "QA privada", "is_public": False}, headers=HA).json()
    r = requests.post(f"{API}/premium-templates/purchase/octo", json={"card_id": f"gift:{priv['id']}", "template_id": "aurora", "currency": "A"}, headers=HB)
    ok("regalo a tarjeta no pública → 404", r.status_code == 404, r.status_code)

    # limpieza estrecha de lo creado por el test
    requests.delete(f"{API}/cards/{c['id']}", headers=HA); requests.delete(f"{API}/cards/{priv['id']}", headers=HA)
    requests.post(f"{API}/marketplace/products/{pid}/favorite", json={}, headers=HB)
    # follow es un toggle (POST); DELETE no existe (405) → dejar de seguir solo si sigue
    if any(s["store"]["id"] == sid for s in requests.get(f"{API}/mall/wallet", headers=HB).json()["stores"]):
        requests.post(f"{API}/mall/stores/{sid}/follow", headers=HB)
    if created_prod:
        requests.delete(f"{API}/marketplace/products/{pid}", headers=HA)
    if created_store:
        requests.delete(f"{API}/mall/stores/{sid}", headers=HA)
    print(f"\n{sum(R)}/{len(R)} passed"); sys.exit(0 if all(R) else 1)

main()
