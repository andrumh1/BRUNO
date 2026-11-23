"""Simula el pago Stripe (webhook) de una plantilla premium y verifica la licencia por tarjeta + aislamiento. cd /app/backend && python3 tests/test_premium_stripe_fulfil.py"""
import os, sys, asyncio, requests
sys.path.insert(0, "/app/backend")
from dotenv import load_dotenv
load_dotenv("/app/backend/.env")

API = open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].split("\n")[0].strip() + "/api"
R = []
def ok(n, c, x=""):
    R.append(bool(c)); print(("✅" if c else "❌"), n, "" if c else x)

async def main():
    from routers.money import _mark_paid
    from server import db  # noqa: F401  (misma conexión que la app)
    j = requests.post(f"{API}/auth/login", json={"email": "@viewerdos", "password": "Test1234!"}).json()
    H = {"Authorization": f"Bearer {j['access_token']}"}
    c1 = requests.post(f"{API}/cards", json={"card_type": "business", "title": "QA Stripe Premium 1"}, headers=H).json()
    c2 = requests.post(f"{API}/cards", json={"card_type": "business", "title": "QA Stripe Premium 2"}, headers=H).json()
    r = requests.post(f"{API}/money/checkout", json={"kind": "premium_template", "ref_id": c1["id"], "option": "neon", "origin_url": "https://x.test"}, headers=H)
    ok("checkout Stripe premium → sesión", r.status_code == 200 and r.json().get("session_id"), r.text[:200])
    sid = r.json()["session_id"]
    entry = await db.ledger_entries.find_one({"session_id": sid}, {"_id": 0})
    ok("ledger iniciado kind=premium_template, total US$3.00", entry and entry["kind"] == "premium_template" and entry["total_minor"] == 300 and entry["status"] == "initiated", entry and (entry.get("kind"), entry.get("total_minor")))
    await _mark_paid({"id": sid, "payment_intent": f"pi_qa_{sid[-8:]}", "payment_status": "paid", "mode": "payment"})
    await _mark_paid({"id": sid, "payment_intent": f"pi_qa_{sid[-8:]}", "payment_status": "paid", "mode": "payment"})  # idempotente
    lic1 = requests.get(f"{API}/premium-templates/licenses?card_id={c1['id']}", headers=H).json()["licenses"]
    lic2 = requests.get(f"{API}/premium-templates/licenses?card_id={c2['id']}", headers=H).json()["licenses"]
    ok("tarjeta 1: licencia neon paid_via=stripe", len(lic1) == 1 and lic1[0]["template_id"] == "neon" and lic1[0]["paid_via"] == "stripe" and lic1[0]["amount_minor"] == 300, lic1)
    ok("tarjeta 2: sin licencia (aislamiento)", lic2 == [], lic2)
    n = await db.premium_licenses.count_documents({"target_id": c1["id"], "template_id": "neon"})
    ok("webhook duplicado no duplica licencia", n == 1, n)
    hist = requests.get(f"{API}/money/purchases", headers=H).json()
    ok("historial: compra premium Stripe pagada", any(p["kind"] == "premium_template" and p["status"] == "paid" and p["paid_via"] == "stripe" and "Neón" in p["name"] for p in hist))
    st = requests.get(f"{API}/money/status/{sid}").json()
    ok("status sesión → paid con ref de la tarjeta", st["status"] == "paid" and st["ref_id"] == c1["id"], st)
    # aplicar neon en tarjeta 1 → público lo ve; en tarjeta 2 → bloqueado
    for c, exp in ((c1, False), (c2, True)):
        d = dict(c.get("card_design") or {}); d["preset"] = "neon"
        requests.put(f"{API}/cards/{c['id']}", json={"card_design": d}, headers=H)
        pub = requests.get(f"{API}/cards/{c['id']}").json()
        ok(f"{c['title']}: premium_locked={exp}", pub.get("premium_locked") is exp and ((pub["card_design"]["preset"] == "neon") != exp), (pub.get("premium_locked"), pub["card_design"]["preset"]))
    # recibo de la compra premium
    led = await db.ledger_entries.find_one({"session_id": sid}, {"_id": 0, "id": 1})
    rc = requests.post(f"{API}/money/purchases/{led['id']}/receipt", headers=H)
    ok("recibo de plantilla premium (endpoint responde)", rc.status_code in (200, 202) or "correo" in rc.text, rc.text[:120])
    for c in (c1, c2):
        requests.delete(f"{API}/cards/{c['id']}", headers=H)
    print(f"\n{sum(R)}/{len(R)} passed"); sys.exit(0 if all(R) else 1)

asyncio.run(main())
