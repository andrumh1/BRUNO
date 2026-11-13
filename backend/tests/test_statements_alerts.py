"""PDF de recibo + resumen mensual + aviso de saldo listo. Run: cd /app/backend && python3 tests/test_statements_alerts.py
No crea pagos nuevos en Stripe: usa el ledger QA de testb (recibos existentes) y filas sintéticas para el aviso."""
import asyncio, os, sys, time, uuid
sys.path.insert(0, "/app/backend")
import httpx
from dotenv import load_dotenv
load_dotenv("/app/backend/.env")
from pymongo import MongoClient

API = open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].splitlines()[0].strip() + "/api"
PW = "Prueba1234!"
mdb = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
results = []


def check(name, ok, info=""):
    results.append((name, ok)); print(("PASS " if ok else "FAIL ") + name + (f" — {info}" if info else ""))


async def main():
    async with httpx.AsyncClient(timeout=60) as c:
        async def login(ident):
            r = await c.post(f"{API}/auth/login", json={"identifier": ident, "password": PW}); assert "access_token" in r.json(), (ident, r.text[:120]); return r.json()
        A, B, C = await login("testa.qa"), await login("testb.qa"), await login("testc.admin")
        tA, tB, tC = A["access_token"], B["access_token"], C["access_token"]; uA, uB = A["user"]["id"], B["user"]["id"]
        H = lambda t: {"Authorization": f"Bearer {t}"}

        # ── 1. PDF del recibo ──
        receipts = (await c.get(f"{API}/earnings/receipts", headers=H(tB))).json()
        check("seller has receipts", len(receipts) >= 1, str(len(receipts)))
        rc = receipts[0]
        r = await c.get(f"{API}/earnings/receipts/{rc['id']}/pdf", headers=H(tB))
        check("owner downloads receipt PDF (application/pdf, %PDF header, filename)", r.status_code == 200 and r.headers.get("content-type", "").startswith("application/pdf") and r.content[:4] == b"%PDF" and rc["number"] in r.headers.get("content-disposition", ""), f"{r.status_code} {r.headers.get('content-type')} {len(r.content)}B")
        # el PDF contiene importe, id de transferencia y acumulado (texto extraíble con fpdf core fonts → buscar en stream descomprimido)
        import zlib, re
        raw = r.content
        text = b""
        for m in re.finditer(rb"stream\r?\n(.*?)\r?\nendstream", raw, re.S):
            try:
                text += zlib.decompress(m.group(1))
            except Exception:
                text += m.group(1)
        txt = text.decode("latin-1", "ignore")
        check("PDF text includes transfer id, amounts and cumulative", rc["transfer_id"] in txt and f"{rc['amount']:,.2f}" in txt and f"{rc['cumulative_withdrawn']:,.2f}" in txt, f"len={len(txt)}")
        r = await c.get(f"{API}/earnings/receipts/{rc['id']}/pdf", headers=H(tC)); check("admin downloads any receipt PDF", r.status_code == 200 and r.content[:4] == b"%PDF")
        r = await c.get(f"{API}/earnings/receipts/{rc['id']}/pdf", headers=H(tA)); check("another user cannot download it (404)", r.status_code == 404)
        doc = mdb.withdrawal_receipts.find_one({"id": rc["id"]}, {"_id": 0, "pdf_downloads": 1}); check("pdf_downloads counter incremented", (doc or {}).get("pdf_downloads", 0) >= 2)

        # ── 2. resumen mensual ──
        period = time.strftime("%Y-%m", time.gmtime())  # el mes actual tiene actividad QA
        mdb.monthly_statements.delete_many({"user_id": uB, "period": period})
        r = await c.get(f"{API}/earnings/admin/statements/preview?user_id={uB}&period={period}", headers=H(tC)); pv = r.json()
        check("admin preview builds statement with sources, refunds, withdrawals and closing", r.status_code == 200 and pv["by_source"]["marketplace"]["count"] >= 1 and "closing" in pv and len(pv["withdrawals"]) >= 1 and any(w.get("receipt_number") for w in pv["withdrawals"]), str({k: pv.get(k) for k in ("earned_net", "withdrawals_total")}))
        r = await c.post(f"{API}/earnings/admin/statements/send?period={period}&user_id={uB}", headers=H(tC)); st = r.json()
        check("statement sent to creator (es) with email_id", r.status_code == 200 and st.get("sent_at") and st.get("email_to") == "delivered+testb@resend.dev" and st.get("lang") == "es" and not st.get("send_error"), str({k: st.get(k) for k in ("sent_at", "email_to", "lang", "send_error")}))
        r = await c.post(f"{API}/earnings/admin/statements/send?period={period}&user_id={uB}", headers=H(tC)); st2 = r.json()
        check("re-sending same period without resend flag → idempotent (same sent_at, no resend_count)", st2.get("sent_at") == st.get("sent_at") and st2.get("resend_count", 0) == 0 and mdb.monthly_statements.count_documents({"user_id": uB, "period": period}) == 1)
        r = await c.post(f"{API}/earnings/admin/statements/send?period={period}&user_id={uB}&resend=true", headers=H(tC)); st3 = r.json()
        check("explicit admin resend → resend_count 1", st3.get("resend_count") == 1 and st3.get("last_resent_at"), str(st3.get("resend_count")))
        mine = (await c.get(f"{API}/earnings/statements", headers=H(tB))).json()
        check("creator sees statement in own list with period label and totals", any(x["period"] == period for x in mine) and mine[0].get("period_label") and "earned_net" in mine[0], str(mine[0].get("period_label")))
        r = await c.get(f"{API}/earnings/statements/{st['id']}", headers=H(tA)); check("another user cannot read it (404)", r.status_code == 404)
        # envío masivo del periodo: idempotente (testb ya enviado → skipped)
        r = await c.post(f"{API}/earnings/admin/statements/send?period={period}", headers=H(tC)); run = r.json()
        check("bulk send for period runs and skips already-sent creators", r.status_code == 200 and run.get("skipped_existing", 0) >= 1 and "creators" in run, str(run))
        r = await c.post(f"{API}/earnings/admin/statements/send?period=2026-13", headers=H(tC)); check("bad period rejected", r.status_code in (400, 422))
        r = await c.post(f"{API}/earnings/admin/statements/send?period={period}", headers=H(tA)); check("non-admin cannot send statements (403)", r.status_code == 403)
        # inglés
        mdb.user_preferences.update_one({"user_id": uB}, {"$set": {"language": "en"}})
        r = await c.post(f"{API}/earnings/admin/statements/send?period={period}&user_id={uB}&resend=true", headers=H(tC)); st4 = r.json()
        check("account in English → statement lang en", st4.get("lang") == "en", str(st4.get("lang")))
        mdb.user_preferences.update_one({"user_id": uB}, {"$set": {"language": "es"}})
        mdb.monthly_statements.update_many({"user_id": uB}, {"$set": {"lang": "es"}})

        # ── 3. aviso de saldo listo (in-app + push) ──
        from services import ledger as L
        from utils.database import db as adb  # motor async (mismo DB)
        from routers import push_notifications as PN
        PN.set_db(adb)  # en el servidor lo hace el startup; aquí corremos fuera de proceso
        test_uid = f"qa-alert-{uuid.uuid4().hex[:8]}"
        await adb.users.insert_one({"id": test_uid, "email": f"{test_uid}@brunoqa.com", "name": "QA Alert", "created_at": L.now_iso()})
        await adb.ledger.delete_many({"user_id": test_uid}); await adb.balance_alerts.delete_many({"user_id": test_uid}); await adb.notifications.delete_many({"user_id": test_uid})
        await L.post_entry(idem_key=f"qa:{test_uid}:1", user_id=test_uid, source="views", gross_minor=600, stripe_fee_minor=0, bruno_fee_minor=0, net_minor=600, name="QA views 1")
        res1 = await L.check_withdraw_ready(test_uid)
        check("6.00 available (< $10 min) → no alert", res1 is None and await adb.notifications.count_documents({"user_id": test_uid, "type": "earnings_ready"}) == 0)
        await L.post_entry(idem_key=f"qa:{test_uid}:2", user_id=test_uid, source="views", gross_minor=500, stripe_fee_minor=0, bruno_fee_minor=0, net_minor=500, name="QA views 2")
        res2 = await L.check_withdraw_ready(test_uid)
        n1 = await adb.notifications.count_documents({"user_id": test_uid, "type": "earnings_ready"})
        check("11.00 available (≥ $10) → ONE in-app notification 'Saldo listo para retirar' with url /earnings", res2 is not None and n1 == 1 and res2["url"] == "/earnings" and "Conecta tu cuenta" in res2["message"], str(res2 and res2["message"]))
        await L.post_entry(idem_key=f"qa:{test_uid}:3", user_id=test_uid, source="views", gross_minor=300, stripe_fee_minor=0, bruno_fee_minor=0, net_minor=300, name="QA views 3")
        res3 = await L.check_withdraw_ready(test_uid)
        check("more earnings while already above min → no second alert (one per crossing)", res3 is None and await adb.notifications.count_documents({"user_id": test_uid, "type": "earnings_ready"}) == 1)
        # simular retiro: filas → withdrawn; saldo baja a 0 → se rearma; nueva subida ≥ min → nueva alerta
        await adb.ledger.update_many({"user_id": test_uid}, {"$set": {"status": "withdrawn", "withdrawal_id": "qa-wd"}})
        res4 = await L.check_withdraw_ready(test_uid)
        alert = await adb.balance_alerts.find_one({"user_id": test_uid}, {"_id": 0})
        check("balance below min after withdrawal → alert re-armed (active False)", res4 is None and alert and alert.get("active") is False)
        await L.post_entry(idem_key=f"qa:{test_uid}:4", user_id=test_uid, source="gift", gross_minor=1500, stripe_fee_minor=0, bruno_fee_minor=450, net_minor=1050, name="QA gift")
        res5 = await L.check_withdraw_ready(test_uid)
        check("new crossing (10.50 ≥ 10) → second alert", res5 is not None and await adb.notifications.count_documents({"user_id": test_uid, "type": "earnings_ready"}) == 2)
        # idioma inglés
        await adb.user_preferences.update_one({"user_id": test_uid}, {"$set": {"user_id": test_uid, "language": "en"}}, upsert=True)
        await adb.ledger.update_many({"user_id": test_uid}, {"$set": {"status": "withdrawn"}}); await L.check_withdraw_ready(test_uid)
        await L.post_entry(idem_key=f"qa:{test_uid}:5", user_id=test_uid, source="gift", gross_minor=2000, stripe_fee_minor=0, bruno_fee_minor=600, net_minor=1400, name="QA gift 2")
        res6 = await L.check_withdraw_ready(test_uid)
        check("English account → English alert text", res6 is not None and res6["title"] == "Balance ready to withdraw", str(res6 and res6["title"]))
        # el disparo real ocurre en credit_sale / regalo / liquidación de views / retiro (integrado) — comprobar que credit_sale llama al aviso
        test2 = f"qa-alert2-{uuid.uuid4().hex[:6]}"
        await adb.users.insert_one({"id": test2, "email": f"{test2}@brunoqa.com", "name": "QA Alert 2", "created_at": L.now_iso()})
        await L.credit_sale(idem_base=f"qa-sale:{test2}", seller_id=test2, source="marketplace", gross_minor=1500, fee_pct=5, payment_intent=None, currency="usd", name="QA sale", ref={}, stripe_fee_minor=74)
        check("credit_sale (sale 15.00 → net 13.51) triggers the alert automatically", await adb.notifications.count_documents({"user_id": test2, "type": "earnings_ready"}) == 1)
        r = await c.get(f"{API}/notifications/recent", headers=H(tB))
        check("notifications API still responds", r.status_code == 200)
        # limpieza QA
        for uid in (test_uid, test2):
            await adb.users.delete_one({"id": uid}); await adb.ledger.delete_many({"user_id": uid}); await adb.ledger.delete_many({"user_id": "platform", "ref.seller_id": uid}); await adb.balance_alerts.delete_many({"user_id": uid}); await adb.notifications.delete_many({"user_id": uid}); await adb.user_preferences.delete_many({"user_id": uid})

    ok = sum(1 for _, o in results if o); print(f"\n{ok}/{len(results)} passed")
    sys.exit(0 if ok == len(results) else 1)


asyncio.run(main())
