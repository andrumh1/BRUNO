"""Servicio US$30 + opción premium US$3 por tarjeta (precio base intacto). cd /app/backend && python3 tests/test_premium_package_api.py"""
import os, sys, asyncio, requests
sys.path.insert(0, "/app/backend")
from dotenv import load_dotenv
load_dotenv("/app/backend/.env")

API = open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].split("\n")[0].strip() + "/api"
R = []
def ok(n, c, x=""):
    R.append(bool(c)); print(("✅" if c else "❌"), n, "" if c else x)

async def main():
    from server import db
    from routers.bruno_packages import _mark_paid_pkg
    j = requests.post(f"{API}/auth/login", json={"email": "@bruno", "password": "Andru1101"}).json()
    H, uid = {"Authorization": f"Bearer {j['access_token']}"}, j["user"]["id"]
    r = requests.post(f"{API}/packages", headers=H)
    ok("admin crea paquete (3 tarjetas)", r.status_code in (200, 201) and len(r.json()["card_ids"]) == 3, r.text[:200]); p = r.json()
    ids = p["card_ids"]
    for i, cid in enumerate(ids):
        c = await db.cards.find_one({"id": cid}, {"_id": 0, "card_design": 1})
        d = dict(c["card_design"]); d["preset"] = "cinematic" if i == 0 else "classic"
        await db.cards.update_one({"id": cid}, {"$set": {"title": f"QA Pkg {i+1}", "card_design": d}})
    requests.patch(f"{API}/packages/{p['id']}", json={"client": {**p["client"], "name": "Cliente QA Premium"}}, headers=H)
    r = requests.post(f"{API}/packages/{p['id']}/finalize", json={"advisor_handle": p["advisor_handle"], "market": "US", "payment_method": "cash"}, headers=H)
    ok("finalizar US → total US$33 (30 + 1 premium × 3)", r.status_code == 200 and r.json()["amount"] == 33 and r.json()["price"]["base_amount"] == 30 and r.json()["price"]["premium_count"] == 1, r.text[:300])
    ok("etiqueta muestra base + premium", "US$30" in (r.json().get("price_label") or "") and "US$3" in (r.json().get("price_label") or ""), r.json().get("price_label"))
    r2 = requests.post(f"{API}/packages/{p['id']}/finalize", json={"advisor_handle": p["advisor_handle"], "market": "CO", "payment_method": "cash"}, headers=H)
    ok("finalizar CO → COP 33.000", r2.status_code == 200 and r2.json()["amount"] == 33000, r2.text[:200])
    # paquete sin premium: precio base sin cambios
    r3 = requests.post(f"{API}/packages", headers=H).json()
    for cid in r3["card_ids"]:
        await db.cards.update_one({"id": cid}, {"$set": {"title": "QA base"}})
    requests.patch(f"{API}/packages/{r3['id']}", json={"client": {**r3["client"], "name": "Cliente QA Base"}}, headers=H)
    r4 = requests.post(f"{API}/packages/{r3['id']}/finalize", json={"advisor_handle": r3["advisor_handle"], "market": "US", "payment_method": "cash"}, headers=H)
    ok("paquete sin premium sigue en US$30 exactos", r4.status_code == 200 and r4.json()["amount"] == 30 and r4.json()["price_label"] == "US$30", r4.text[:200])
    # pago confirmado → licencia de la tarjeta premium (y solo de esa)
    await _mark_paid_pkg(p["id"], "stripe", "cs_qa", 3300, "USD", uid)
    lic = await db.premium_licenses.find({"target_id": {"$in": ids}}, {"_id": 0}).to_list(10)
    ok("licencia creada solo para la tarjeta premium, paid_via=package", len(lic) == 1 and lic[0]["target_id"] == ids[0] and lic[0]["template_id"] == "cinematic" and lic[0]["paid_via"] == "package", lic)
    pub = requests.get(f"{API}/cards/{ids[0]}").json() if False else None  # tarjetas de paquete son privadas hasta la entrega
    # limpieza estrecha
    await db.premium_licenses.delete_many({"target_id": {"$in": ids}})
    await db.cards.delete_many({"id": {"$in": ids + r3["card_ids"]}, "package_id": {"$in": [p["id"], r3["id"]]}})
    await db.packages.delete_many({"id": {"$in": [p["id"], r3["id"]]}})
    await db.service_payments.delete_many({"package_id": {"$in": [p["id"], r3["id"]]}})
    print(f"\n{sum(R)}/{len(R)} passed"); sys.exit(0 if all(R) else 1)

asyncio.run(main())
