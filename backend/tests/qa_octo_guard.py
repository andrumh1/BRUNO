"""Prueba punto 5 — blindaje Octo: doble transferencia con la misma clave, cambio de saldo desde el cliente, ráfaga, ledger."""
import asyncio, os, sys, uuid, json
import httpx
from dotenv import load_dotenv
load_dotenv("/app/backend/.env")
sys.path.insert(0, "/app/backend")
from utils.database import db  # noqa: E402

API = os.popen("grep REACT_APP_BACKEND_URL /app/frontend/.env | cut -d= -f2").read().strip()


async def login(c, ident, pw):
    r = await c.post(f"{API}/api/auth/login", json={"identifier": ident, "password": pw}); return r.json()["access_token"]


async def main():
    async with httpx.AsyncClient(timeout=30) as c:
        tok = await login(c, "viewerdos", "Test1234!")
        hdr = {"Authorization": f"Bearer {tok}"}
        me = await db.users.find_one({"username": "viewerdos"}, {"_id": 0, "id": 1})
        # asegurar Plata para la prueba (abono servidor, idempotente)
        from services import octo as O
        await O.credit(me["id"], "B", 50, idem=f"qa:seed:{uuid.uuid4()}", kind="earn", ref={"qa": True}, note="QA seed")
        w0 = (await c.get(f"{API}/api/octo/wallet", headers=hdr)).json()
        b0 = w0["balances"]["B"]["amount"]
        idem = f"qa-{uuid.uuid4().hex[:12]}"
        body = {"to_username": "viewer.tres", "currency": "B", "amount": 5, "note": "QA idem", "idem": idem}
        r1 = await c.post(f"{API}/api/octo/transfer", headers=hdr, json=body)
        r2 = await c.post(f"{API}/api/octo/transfer", headers=hdr, json=body)
        b1 = (await c.get(f"{API}/api/octo/wallet", headers=hdr)).json()["balances"]["B"]["amount"]
        print("A) doble transferencia misma clave:", r1.status_code, r1.json().get("status"), "|", r2.status_code, r2.json().get("status"), "| Plata antes", b0, "→ después", b1, "| movido UNA vez:", b0 - b1 == 5)
        # sin clave → rechazado antes de tocar el libro
        r3 = await c.post(f"{API}/api/octo/transfer", headers=hdr, json={k: v for k, v in body.items() if k != "idem"})
        print("B) transferencia sin clave de idempotencia →", r3.status_code)
        # cambio de saldo desde el cliente
        attempts = {}
        for m, path, payload in [("PUT", "/api/octo/wallet", {"balances": {"A": 999999}}), ("PATCH", "/api/octo/wallet", {"B": 999999}), ("POST", "/api/octo/wallet", {"A": 999999}),
                                 ("POST", "/api/octo/credit", {"currency": "A", "amount": 100000}), ("POST", "/api/octo/admin/adjust", {"username": "viewerdos", "currency": "A", "amount": 100000, "reason": "intento desde cliente"})]:
            r = await c.request(m, f"{API}{path}", headers=hdr, json=payload)
            attempts[f"{m} {path}"] = r.status_code
        b2 = (await c.get(f"{API}/api/octo/wallet", headers=hdr)).json()["balances"]
        print("C) cambiar saldo desde el cliente:", attempts, "| saldo intacto:", b2["B"]["amount"] == b1, "| Oro:", b2["A"]["amount"])
        # ráfaga: muchas transferencias seguidas → bloqueo + alerta
        blocked = None
        for i in range(12):
            r = await c.post(f"{API}/api/octo/transfer", headers=hdr, json={"to_username": "viewer.tres", "currency": "B", "amount": 1, "idem": f"qa-burst-{uuid.uuid4().hex[:10]}"})
            if r.status_code == 423:
                blocked = (i + 1, r.json()["detail"]); break
        alerts = await db.octo_alerts.count_documents({"user_id": me["id"], "rule": "burst", "status": "open"})
        print("D) ráfaga: bloqueada en el intento", blocked[0] if blocked else None, "| código 423 | regla:", (blocked[1]["rule"] if blocked else None), "| alertas abiertas:", alerts)
        # libro mayor: sellos + reconciliación; intento de edición rompe el sello
        from services import octo_guard as G
        v = await G.verify_ledger(limit=200, user_id=me["id"])
        print("E) ledger verificado:", {k: v[k] for k in ("checked", "sealed_ok", "unsealed_legacy", "mismatch_count")}, "| sellos rotos:", len(v["broken_seals"]))
        mv = await db.octo_movements.find_one({"user_id": me["id"], "seal": {"$exists": True}}, {"_id": 0, "id": 1, "amount": 1}, sort=[("created_at", -1)])
        await db.octo_movements.update_one({"id": mv["id"]}, {"$set": {"amount": int(mv["amount"]) + 1000}})
        v2 = await G.verify_ledger(limit=200, user_id=me["id"])
        await db.octo_movements.update_one({"id": mv["id"]}, {"$set": {"amount": int(mv["amount"])}})
        print("   simulando edición de un asiento → sellos rotos detectados:", len(v2["broken_seals"]), "| descuadre detectado:", v2["mismatch_count"] > 0)
        # ajuste admin auditado (admin real) y rechazo a no-admin
        creds = open("/app/memory/test_credentials.md").read()
        print("F) ajuste admin: ver prueba por curl (requiere cuenta admin)")

asyncio.run(main())
