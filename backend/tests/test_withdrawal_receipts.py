"""Recibos de retiro (Stripe TEST). Run: cd /app/backend && python3 tests/test_withdrawal_receipts.py
Hace una venta real de prueba (PaymentIntent) para dar saldo al vendedor, un retiro REAL (Stripe Transfer) y verifica el recibo:
importe, fee, id de transferencia real, fecha, acumulado, enlace con el ledger, idioma, idempotencia ante eventos repetidos y reenvío admin."""
import asyncio, json, os, sys, time, uuid
sys.path.insert(0, "/app/backend")
import httpx, stripe
from dotenv import load_dotenv
load_dotenv("/app/backend/.env")
from pymongo import MongoClient

API = open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].splitlines()[0].strip() + "/api"
PW = "Prueba1234!"
WH = os.environ["STRIPE_WEBHOOK_SECRET"]
stripe.api_key = os.environ.get("STRIPE_SECRET_KEY") or os.environ["STRIPE_API_KEY"]
mdb = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
results = []


def check(name, ok, info=""):
    results.append((name, ok)); print(("PASS " if ok else "FAIL ") + name + (f" — {info}" if info else ""))


def signed(payload: dict) -> dict:
    body = json.dumps(payload); ts = int(time.time())
    sig = stripe.WebhookSignature._compute_signature(f"{ts}.{body}", WH)
    return {"body": body, "headers": {"stripe-signature": f"t={ts},v1={sig}", "Content-Type": "application/json"}}


def ev(type_, obj):
    return {"id": "evt_test_" + uuid.uuid4().hex[:12], "object": "event", "type": type_, "created": int(time.time()), "data": {"object": obj}}


async def main():
    async with httpx.AsyncClient(timeout=60) as c:
        async def login(ident):
            r = await c.post(f"{API}/auth/login", json={"identifier": ident, "password": PW}); assert "access_token" in r.json(), (ident, r.text[:120]); return r.json()
        A, B, C = await login("testa.qa"), await login("testb.qa"), await login("testc.admin")
        tA, tB, tC = A["access_token"], B["access_token"], C["access_token"]; uA, uB = A["user"]["id"], B["user"]["id"]
        H = lambda t: {"Authorization": f"Bearer {t}"}
        post_wh = lambda e: c.post(f"{API}/stripe/webhook", content=signed(e)["body"], headers=signed(e)["headers"])

        # correo entregable (sandbox Resend) y cuenta en español para el vendedor QA
        mdb.users.update_one({"id": uB}, {"$set": {"email": "delivered+testb@resend.dev"}})
        mdb.user_preferences.update_one({"user_id": uB}, {"$set": {"user_id": uB, "language": "es"}}, upsert=True)
        acct = (await c.get(f"{API}/earnings/connect/status", headers=H(tB))).json()
        if not acct.get("ready"):
            r = await c.post(f"{API}/earnings/admin/test-recipient?user_id={uB}", headers=H(tC)); acct = r.json()
        check("seller has a ready test Connect recipient", acct.get("ready") is True, str(acct)[:120])

        # saldo: venta real de 10 USD (fondos directos al disponible de la plataforma con pm_card_bypassPending)
        prod_id = str(uuid.uuid4())
        mdb.marketplace_products.insert_one({"id": prod_id, "seller_id": uB, "user_id": uB, "title": "Producto QA recibo", "price": 10.0, "currency": "usd", "status": "active", "stock": 50, "created_at": "2026-06-01T00:00:00+00:00"})
        r = await c.post(f"{API}/money/checkout", json={"kind": "marketplace", "ref_id": prod_id, "origin_url": API}, headers=H(tA)); sid = r.json()["session_id"]
        pi = stripe.PaymentIntent.create(amount=1000, currency="usd", payment_method="pm_card_bypassPending", confirm=True, automatic_payment_methods={"enabled": True, "allow_redirects": "never"}, metadata={"qa": "receipt"})
        await post_wh(ev("checkout.session.completed", {"id": sid, "object": "checkout.session", "payment_status": "paid", "payment_intent": pi.id}))
        s0 = (await c.get(f"{API}/earnings/summary", headers=H(tB))).json()
        check("seller available ≥ 12 before withdrawal", s0["available"] >= 12, str(s0["available"]))
        before_receipts = mdb.withdrawal_receipts.count_documents({"user_id": uB})
        before_withdrawn = s0["withdrawn"]

        # retiro fallido → sin recibo
        r = await c.post(f"{API}/earnings/withdraw", json={"amount": 9999}, headers=H(tB))
        check("failed withdrawal (insufficient) → 400 and NO receipt created", r.status_code == 400 and mdb.withdrawal_receipts.count_documents({"user_id": uB}) == before_receipts, r.text[:100])

        # retiro real de 12 USD
        r = await c.post(f"{API}/earnings/withdraw", json={"amount": 12}, headers=H(tB)); wd = r.json()
        check("withdrawal 12.00 transferred (fee 3.00 → 9.00) with real tr_ id", r.status_code == 200 and wd.get("status") == "transferred" and wd.get("transferred") == 9.0 and str(wd.get("transfer_id", "")).startswith("tr_"), str(wd)[:200])
        rc = wd.get("receipt") or {}
        check("receipt returned with the withdrawal: number RCPT-…, amount 12.00, fee 3.00, transferred 9.00", rc.get("number", "").startswith("RCPT-") and rc.get("amount") == 12.0 and rc.get("fee") == 3.0 and rc.get("transferred") == 9.0, str(rc)[:200])
        tr = stripe.Transfer.retrieve(wd["transfer_id"])
        check("receipt transfer_id == real Stripe transfer (amount 900, destination = seller account)", rc.get("transfer_id") == tr.id and tr.amount == 900 and tr.destination == acct["account_id"], f"{rc.get('transfer_id')} / {tr.id} {tr.amount}")
        check("receipt cumulative withdrawn to date = previous withdrawn + 12.00", rc.get("cumulative_withdrawn") == round(before_withdrawn + 12.0, 2), f"{rc.get('cumulative_withdrawn')} vs {before_withdrawn}+12")
        check("receipt has date/time (transferred_at) and language es", bool(rc.get("transferred_at")) and rc.get("lang") == "es", str((rc.get("transferred_at"), rc.get("lang"))))
        check("receipt email sent (email_id) to delivered+testb@resend.dev", bool(rc.get("sent_at")) and rc.get("email_to") == "delivered+testb@resend.dev" and not rc.get("send_error"), str({k: rc.get(k) for k in ("sent_at", "email_to", "send_error")}))
        doc = mdb.withdrawal_receipts.find_one({"id": rc["id"]}, {"_id": 0})
        linked = mdb.ledger.count_documents({"receipt_id": rc["id"], "status": "withdrawn", "withdrawal_id": wd["id"]})
        check("receipt linked to the ledger rows consumed by this withdrawal (both directions)", doc and len(doc["entry_ids"]) >= 1 and linked == len(doc["entry_ids"]) and mdb.ledger.count_documents({"withdrawal_id": wd["id"]}) == linked, f"entries={len(doc['entry_ids'])} linked={linked}")
        rows = (await c.get(f"{API}/earnings/history?source=all", headers=H(tB))).json()["rows"]
        check("user history rows show receipt_number on withdrawn rows", any(x.get("receipt_number") == rc["number"] for x in rows))
        mine = (await c.get(f"{API}/earnings/receipts", headers=H(tB))).json()
        check("user can list own receipts (visible in history)", any(x["id"] == rc["id"] for x in mine))
        r = await c.get(f"{API}/earnings/receipts/{rc['id']}", headers=H(tA)); check("another user cannot read the receipt (404)", r.status_code == 404)

        # idempotencia: reprocesar el evento de transferencia (dos ids de evento distintos) → mismo recibo, mismo email_id
        tr_obj = {"id": tr.id, "object": "transfer", "amount": 900, "currency": "usd", "destination": tr.destination, "metadata": {"bruno_user_id": uB, "withdrawal_id": wd["id"]}}
        e1 = ev("transfer.created", tr_obj); r1 = await post_wh(e1); r1b = await post_wh(e1); r2 = await post_wh(ev("transfer.created", tr_obj)); r3 = await post_wh(ev("transfer.updated", tr_obj))
        n = mdb.withdrawal_receipts.count_documents({"withdrawal_id": wd["id"]}); doc2 = mdb.withdrawal_receipts.find_one({"id": rc["id"]}, {"_id": 0})
        check("replayed transfer events (same id → duplicate; new ids) → still exactly ONE receipt, same email_id, no resend", n == 1 and r1b.json().get("status") == "duplicate" and doc2["email_id"] == doc["email_id"] and doc2.get("resend_count", 0) == 0 and doc2["sent_at"] == doc["sent_at"], f"receipts={n}")
        r = await c.post(f"{API}/earnings/admin/withdrawals/{wd['id']}/receipt", headers=H(tC))
        check("admin ensure-receipt on same withdrawal → returns the same receipt (no second one)", r.status_code == 200 and r.json()["id"] == rc["id"] and mdb.withdrawal_receipts.count_documents({"withdrawal_id": wd["id"]}) == 1)

        # reenvío desde admin (no desde usuario)
        r = await c.post(f"{API}/earnings/admin/receipts/{rc['id']}/resend", headers=H(tB)); check("non-admin cannot resend (403)", r.status_code == 403)
        r = await c.post(f"{API}/earnings/admin/receipts/{rc['id']}/resend", headers=H(tC)); rs = r.json()
        check("admin resend → resend_count 1, last_resent_at set", r.status_code == 200 and rs.get("resend_count") == 1 and rs.get("last_resent_at"), str(rs)[:160])
        adm = (await c.get(f"{API}/earnings/admin/receipts?user_id={uB}", headers=H(tC))).json()
        check("admin receipts list contains it", any(x["id"] == rc["id"] for x in adm))

        # idioma inglés: plantilla y asunto
        from utils.email import withdrawal_html
        html_en = withdrawal_html(lang="en", name="Test", date_label="01/06/2026 10:00 UTC", receipt_no="RCPT-TEST", amount="12.00 USD", fee="3.00 USD", transferred="9.00 USD", transfer_id="tr_x", rail="connect", cumulative="24.00 USD", items=[("Marketplace · x", "8.91 USD")], more=0, app_url="https://brunocard.com")
        html_es = withdrawal_html(lang="es", name="Test", date_label="01/06/2026 10:00 UTC", receipt_no="RCPT-TEST", amount="12.00 USD", fee="3.00 USD", transferred="9.00 USD", transfer_id="tr_x", rail="connect", cumulative="24.00 USD", items=[], more=0, app_url=None)
        check("email template renders in English and Spanish with fee, transfer id and cumulative", "Withdrawal receipt" in html_en and "Total withdrawn to date" in html_en and "tr_x" in html_en and "Recibo de retiro" in html_es and "Total retirado hasta la fecha" in html_es and "−3.00 USD" in html_es)
        # cuenta en inglés → recibo en inglés (regenerado para otro retiro no es posible sin saldo; se valida la resolución de idioma)
        mdb.user_preferences.update_one({"user_id": uB}, {"$set": {"language": "en"}})
        from services.ledger import _user_lang
        check("account language en resolves to en for receipts", await _user_lang(uB) == "en")
        mdb.user_preferences.update_one({"user_id": uB}, {"$set": {"language": "es"}})

    ok = sum(1 for _, o in results if o); print(f"\n{ok}/{len(results)} passed")
    sys.exit(0 if ok == len(results) else 1)


asyncio.run(main())
