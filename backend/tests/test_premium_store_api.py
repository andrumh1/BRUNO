"""Premium en tienda MALL: la licencia es por tienda (store:<id>), público ve fallback hasta pagar. cd /app/backend && python3 tests/test_premium_store_api.py"""
import os, sys, asyncio, requests
sys.path.insert(0, "/app/backend")
from dotenv import load_dotenv
load_dotenv("/app/backend/.env")
from motor.motor_asyncio import AsyncIOMotorClient

API = open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].split("\n")[0].strip() + "/api"
R = []
def ok(n, c, x=""):
    R.append(bool(c)); print(("✅" if c else "❌"), n, "" if c else x)

async def seed(uid, a):
    db = AsyncIOMotorClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
    await db.credit_wallets.update_one({"user_id": uid}, {"$inc": {"balance_minor": a}, "$setOnInsert": {"user_id": uid}}, upsert=True)

def main():
    j = requests.post(f"{API}/auth/login", json={"email": "@viewerdos", "password": "Test1234!"}).json()
    H, uid = {"Authorization": f"Bearer {j['access_token']}"}, j["user"]["id"]
    cats = requests.get(f"{API}/marketplace/categories").json()
    cat = (cats[0]["id"] if isinstance(cats, list) else cats.get("categories", [{}])[0].get("id")) or "otros"
    r = requests.post(f"{API}/mall/stores", json={"name": "QA Premium Store", "category": cat, "kind": "products", "design": {"preset": "ocean", "accent": "#0EA5E9"}}, headers=H)
    ok("crear tienda (primera, gratis) con preset premium", r.status_code in (200, 201) and r.json().get("status") == "active", r.text[:200]); s = r.json()
    sid = s["id"]
    pub = requests.get(f"{API}/mall/stores/{sid}").json()
    ok("público: preset premium NO aplicado sin pagar", (pub.get("design") or {}).get("preset") != "ocean", pub.get("design"))
    own = requests.get(f"{API}/mall/stores/{sid}", headers=H).json()
    ok("dueño ve design_raw.preset=ocean", (own.get("design_raw") or {}).get("preset") == "ocean", own.get("design_raw"))
    r = requests.post(f"{API}/premium-templates/purchase/octo", json={"card_id": f"store:{sid}", "template_id": "ocean", "currency": "B"}, headers=H)
    ok("Plata rechazada para tienda", r.status_code == 400, r.status_code)
    asyncio.run(seed(uid, 300))
    b1 = requests.get(f"{API}/premium-templates?card_id=store:{sid}", headers=H).json()["octo_a_balance"]
    r = requests.post(f"{API}/premium-templates/purchase/octo", json={"card_id": f"store:{sid}", "template_id": "ocean", "currency": "A"}, headers=H)
    ok("compra Oro para la tienda → 201", r.status_code == 201, r.text[:200])
    b2 = requests.get(f"{API}/premium-templates?card_id=store:{sid}", headers=H).json()["octo_a_balance"]
    ok("descontó 300 Oro", b2 == b1 - 300, (b1, b2))
    pub = requests.get(f"{API}/mall/stores/{sid}").json()
    ok("público tras pagar ve ocean", (pub.get("design") or {}).get("preset") == "ocean", pub.get("design"))
    lic = requests.get(f"{API}/premium-templates/licenses?card_id=store:{sid}", headers=H).json()["licenses"]
    ok("licencia target_kind=store", len(lic) == 1 and lic[0]["target_kind"] == "store" and lic[0]["target_id"] == sid, lic)
    # tarjeta personal del mismo usuario NO hereda
    c = requests.post(f"{API}/cards", json={"card_type": "personal", "title": "QA no hereda"}, headers=H).json()
    lc = requests.get(f"{API}/premium-templates/licenses?card_id={c['id']}", headers=H).json()["licenses"]
    ok("tarjeta personal del mismo usuario no hereda la licencia de la tienda", lc == [], lc)
    # PUT general de la tienda con design premium ya pagado conserva la licencia (bug iteración 149)
    r = requests.put(f"{API}/mall/stores/{sid}", json={"name": "QA Premium Store", "category": cat, "kind": "products", "design": {"preset": "ocean", "accent": "#0EA5E9"}}, headers=H)
    pub = requests.get(f"{API}/mall/stores/{sid}").json()
    ok("PUT general con ocean pagado → público sigue viendo ocean", r.status_code == 200 and (pub.get("design") or {}).get("preset") == "ocean", (r.status_code, pub.get("design")))
    # cambiar a otro premium sin pagar → PUT design devuelve premium_locked
    r = requests.put(f"{API}/mall/stores/{sid}/design", json={"preset": "neon", "accent": "#FF2D95"}, headers=H)
    ok("cambiar a neon sin pagar → guardado con premium_locked=neon", r.status_code == 200 and r.json().get("premium_locked") == "neon", r.text[:200])
    pub = requests.get(f"{API}/mall/stores/{sid}").json()
    ok("público con neon sin pagar → fallback (no neon)", (pub.get("design") or {}).get("preset") != "neon", pub.get("design"))
    # limpieza estrecha
    requests.delete(f"{API}/cards/{c['id']}", headers=H)
    requests.delete(f"{API}/mall/stores/{sid}", headers=H)
    print(f"\n{sum(R)}/{len(R)} passed"); sys.exit(0 if all(R) else 1)

main()
