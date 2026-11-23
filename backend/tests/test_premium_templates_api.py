"""Aceptación Fase 1 · Plantillas Premium (API, Preview). Ejecutar: cd /app/backend && python3 tests/test_premium_templates_api.py"""
import os, sys, uuid, asyncio, requests
sys.path.insert(0, "/app/backend")
from dotenv import load_dotenv
load_dotenv("/app/backend/.env")
from motor.motor_asyncio import AsyncIOMotorClient

API = open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].split("\n")[0].strip() + "/api"
EMAIL, PWD = "@viewerdos", "Test1234!"
R = []

def ok(name, cond, extra=""):
    R.append((name, bool(cond)))
    print(("✅" if cond else "❌"), name, extra if not cond else "")

def login(e, p):
    r = requests.post(f"{API}/auth/login", json={"email": e, "password": p}); r.raise_for_status()
    j = r.json(); return {"Authorization": f"Bearer {j['access_token']}"}, j["user"]["id"]

async def seed_octo(user_id, a=0, b=0):
    db = AsyncIOMotorClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
    if a:
        await db.credit_wallets.update_one({"user_id": user_id}, {"$inc": {"balance_minor": a}, "$setOnInsert": {"user_id": user_id}}, upsert=True)
    if b:
        await db.octo_wallets.update_one({"user_id": user_id}, {"$inc": {"B": b}, "$setOnInsert": {"user_id": user_id, "C": 0, "tx": []}}, upsert=True)

def main():
    H, uid = login(EMAIL, PWD)
    cat = requests.get(f"{API}/premium-templates").json()
    ok("catálogo público: 8 plantillas, US$3, 300 Oro", len(cat["items"]) == 8 and cat["price_usd"] == 3.0 and cat["price_octo_a"] == 300, cat.get("items") and len(cat["items"]))
    ids = {t["id"] for t in cat["items"]}
    ok("incluye las 6 pedidas", {"aurora", "neon", "ocean", "gold", "cinematic", "forest"} <= ids, ids)

    # dos tarjetas del mismo usuario
    c1 = requests.post(f"{API}/cards", json={"card_type": "personal", "title": "QA Premium 1"}, headers=H); ok("crear tarjeta 1", c1.status_code in (200, 201), c1.text[:200]); c1 = c1.json()
    c2 = requests.post(f"{API}/cards", json={"card_type": "personal", "title": "QA Premium 2"}, headers=H).json()

    # guardar preset premium sin licencia: se guarda pero público bloqueado
    d = dict(c1.get("card_design") or {}); d["preset"] = "aurora"
    r = requests.put(f"{API}/cards/{c1['id']}", json={"card_design": d}, headers=H)
    ok("guardar preset premium sin pagar → 200 (vista previa)", r.status_code == 200, r.text[:200])
    pub = requests.get(f"{API}/cards/{c1['id']}").json()
    ok("público sin pagar: NO ve preset premium", (pub.get("card_design") or {}).get("preset") != "aurora", (pub.get("card_design") or {}).get("preset"))
    ok("público sin pagar: premium_locked + premium_template=aurora", pub.get("premium_locked") is True and pub.get("premium_template") == "aurora", (pub.get("premium_locked"), pub.get("premium_template")))
    prev = requests.get(f"{API}/cards/{c1['id']}?preview=1", headers=H).json()
    ok("dueño preview=1 ve aurora", (prev.get("card_design") or {}).get("preset") == "aurora", (prev.get("card_design") or {}).get("preset"))

    # Plata no se acepta
    asyncio.run(seed_octo(uid, b=1000))
    r = requests.post(f"{API}/premium-templates/purchase/octo", json={"card_id": c1["id"], "template_id": "aurora", "currency": "B"}, headers=H)
    ok("pago con Plata rechazado (4xx)", r.status_code in (400, 422), r.status_code)
    r = requests.post(f"{API}/premium-templates/purchase/octo", json={"card_id": c1["id"], "template_id": "aurora", "currency": "C"}, headers=H)
    ok("pago con Bronce rechazado (4xx)", r.status_code in (400, 422), r.status_code)

    # Oro: saldo exacto 300
    bal0 = requests.get(f"{API}/premium-templates?card_id={c1['id']}", headers=H).json()["octo_a_balance"]
    asyncio.run(seed_octo(uid, a=300))
    bal1 = requests.get(f"{API}/premium-templates?card_id={c1['id']}", headers=H).json()["octo_a_balance"]
    ok("seed +300 Oro reflejado", bal1 == bal0 + 300, (bal0, bal1))
    r = requests.post(f"{API}/premium-templates/purchase/octo", json={"card_id": c1["id"], "template_id": "aurora", "currency": "A"}, headers=H)
    ok("compra con Oro → 201", r.status_code == 201, r.text[:300]); lic = r.json() if r.status_code == 201 else {}
    bal2 = requests.get(f"{API}/premium-templates?card_id={c1['id']}", headers=H).json()["octo_a_balance"]
    ok("descontó exactamente 300 Oro", bal2 == bal1 - 300, (bal1, bal2))
    r = requests.post(f"{API}/premium-templates/purchase/octo", json={"card_id": c1["id"], "template_id": "aurora", "currency": "A"}, headers=H)
    ok("recompra misma tarjeta → 409 ya comprada", r.status_code == 409, r.status_code)
    bal3 = requests.get(f"{API}/premium-templates?card_id={c1['id']}", headers=H).json()["octo_a_balance"]
    ok("no vuelve a descontar", bal3 == bal2)

    # licencia por tarjeta
    l1 = requests.get(f"{API}/premium-templates/licenses?card_id={c1['id']}", headers=H).json()["licenses"]
    l2 = requests.get(f"{API}/premium-templates/licenses?card_id={c2['id']}", headers=H).json()["licenses"]
    ok("tarjeta 1 tiene aurora", any(x["template_id"] == "aurora" and x["status"] == "active" and x["paid_via"] == "octo_a" and x["amount_minor"] == 300 for x in l1), l1)
    ok("tarjeta 2 NO tiene aurora", not any(x["template_id"] == "aurora" for x in l2), l2)
    pub = requests.get(f"{API}/cards/{c1['id']}").json()
    ok("público tras pagar ve aurora", (pub.get("card_design") or {}).get("preset") == "aurora" and not pub.get("premium_locked"))
    d2 = dict(c2.get("card_design") or {}); d2["preset"] = "aurora"
    requests.put(f"{API}/cards/{c2['id']}", json={"card_design": d2}, headers=H)
    pub2 = requests.get(f"{API}/cards/{c2['id']}").json()
    ok("tarjeta 2 con aurora sin pagar → bloqueada", pub2.get("premium_locked") is True and pub2.get("premium_template") == "aurora" and (pub2.get("card_design") or {}).get("preset") != "aurora")

    # historial de pagos
    hist = requests.get(f"{API}/money/purchases", headers=H)
    if hist.status_code == 404:
        hist = requests.get(f"{API}/money/my-purchases", headers=H)
    found = hist.status_code == 200 and any(p.get("kind") == "premium_template" and "Aurora" in (p.get("name") or "") and p.get("paid_via") == "octo_a" for p in hist.json())
    ok("aparece en historial de pagos (kind=premium_template)", found, hist.status_code)

    # Stripe quote
    r = requests.post(f"{API}/money/checkout", json={"kind": "premium_template", "ref_id": c2["id"], "option": "neon", "origin_url": "https://x.test"}, headers=H)
    ok("Stripe checkout premium crea sesión", r.status_code in (200, 201) and (r.json().get("checkout_url") or "").startswith("https://checkout.stripe.com"), r.text[:200])

    # videos: límite 3 y 30s
    vids = [{"url": f"https://res.cloudinary.com/demo/video/upload/v{i}.mp4", "poster": "", "duration": 12} for i in range(4)]
    r = requests.put(f"{API}/cards/{c1['id']}", json={"gallery_videos": vids}, headers=H)
    ok("4 videos → rechazado", r.status_code in (400, 422), r.status_code)
    r = requests.put(f"{API}/cards/{c1['id']}", json={"gallery_videos": [{"url": "https://res.cloudinary.com/demo/video/upload/v1.mp4", "poster": "", "duration": 45}]}, headers=H)
    ok("video de 45s → rechazado", r.status_code in (400, 422), r.status_code)
    r = requests.put(f"{API}/cards/{c1['id']}", json={"gallery_videos": vids[:3]}, headers=H)
    ok("3 videos ≤30s → ok", r.status_code == 200, r.text[:200])

    # plantillas gratuitas intactas
    free = requests.get(f"{API}/cards/examples").json()
    fp = {p for e in (free if isinstance(free, list) else free.get("examples", [])) for p in (e.get("example_presets") or [])} if free else set()
    ok("ejemplos gratuitos no incluyen premium", not (fp & ids), fp & ids)
    d3 = dict(c2.get("card_design") or {}); d3["preset"] = "classic"
    r = requests.put(f"{API}/cards/{c2['id']}", json={"card_design": d3}, headers=H)
    pub3 = requests.get(f"{API}/cards/{c2['id']}").json()
    ok("plantilla gratuita se usa sin pago", r.status_code == 200 and (pub3.get("card_design") or {}).get("preset") == "classic" and not pub3.get("premium_locked"))

    # limpieza estrecha (solo las dos tarjetas QA)
    for c in (c1, c2):
        requests.delete(f"{API}/cards/{c['id']}", headers=H)
    n = sum(1 for _, v in R if v)
    print(f"\n{n}/{len(R)} passed")
    sys.exit(0 if n == len(R) else 1)

if __name__ == "__main__":
    main()
