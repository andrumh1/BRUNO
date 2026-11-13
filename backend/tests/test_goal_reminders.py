"""PDF de resumen mensual + recordatorio de cuenta de cobros + meta mensual. Run: cd /app/backend && python3 tests/test_goal_reminders.py (sin pagos nuevos en Stripe)."""
import asyncio, os, re, sys, time, uuid, zlib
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


def pdf_text(raw: bytes) -> str:
    out = b""
    for m in re.finditer(rb"stream\r?\n(.*?)\r?\nendstream", raw, re.S):
        try:
            out += zlib.decompress(m.group(1))
        except Exception:
            out += m.group(1)
    return out.decode("latin-1", "ignore")


async def main():
    async with httpx.AsyncClient(timeout=60) as c:
        async def login(ident):
            r = await c.post(f"{API}/auth/login", json={"identifier": ident, "password": PW}); assert "access_token" in r.json(), (ident, r.text[:120]); return r.json()
        A, B, C = await login("testa.qa"), await login("testb.qa"), await login("testc.admin")
        tA, tB, tC = A["access_token"], B["access_token"], C["access_token"]; uA, uB = A["user"]["id"], B["user"]["id"]
        H = lambda t: {"Authorization": f"Bearer {t}"}

        # ── 1. PDF del resumen mensual ──
        mine = (await c.get(f"{API}/earnings/statements", headers=H(tB))).json()
        check("creator has a monthly statement", len(mine) >= 1)
        st = mine[0]
        r = await c.get(f"{API}/earnings/statements/{st['id']}/pdf", headers=H(tB))
        check("owner downloads statement PDF (application/pdf, %PDF, filename with period)", r.status_code == 200 and r.content[:4] == b"%PDF" and st["period"] in r.headers.get("content-disposition", ""), f"{r.status_code} {len(r.content)}B")
        txt = pdf_text(r.content)
        check("statement PDF text includes net earned, sources and closing balance", f"{st['earned_net']:,.2f}" in txt and "Marketplace" in txt and f"{st['closing']['available']:,.2f}" in txt, f"len={len(txt)}")
        check("statement PDF in Spanish for es account", "Resumen de ingresos" in txt and "Saldo al cierre" in txt)
        r = await c.get(f"{API}/earnings/statements/{st['id']}/pdf", headers=H(tC)); check("admin downloads any statement PDF", r.status_code == 200 and r.content[:4] == b"%PDF")
        r = await c.get(f"{API}/earnings/statements/{st['id']}/pdf", headers=H(tA)); check("another user cannot download it (404)", r.status_code == 404)
        mdb.user_preferences.update_one({"user_id": uB}, {"$set": {"language": "en"}})
        r = await c.get(f"{API}/earnings/statements/{st['id']}/pdf", headers=H(tB)); check("English account → English statement PDF", "Earnings statement" in pdf_text(r.content) and "Closing balance" in pdf_text(r.content))
        mdb.user_preferences.update_one({"user_id": uB}, {"$set": {"language": "es"}})

        # ── 2. meta mensual (anillo) ──
        r = await c.put(f"{API}/earnings/goal", json={"goal": 50}, headers=H(tB)); g = r.json()
        check("set monthly goal 50.00 → progress with earned this month, pct and remaining", r.status_code == 200 and g["goal"] == 50.0 and g["earned"] > 0 and g["pct"] == min(100, round(g["earned_minor"] * 100 / 5000)) and g["remaining"] == round(max(0, 50 - g["earned"]), 2), str({k: g.get(k) for k in ("earned", "goal", "pct", "remaining", "reached")}))
        s = (await c.get(f"{API}/earnings/summary", headers=H(tB))).json()
        check("summary includes goal block for the ring", s.get("goal", {}).get("goal") == 50.0 and s["goal"]["period"] == time.strftime("%Y-%m", time.gmtime()), str(s.get("goal"))[:120])
        r = await c.put(f"{API}/earnings/goal", json={"goal": 1}, headers=H(tB)); g2 = r.json()
        check("goal 1.00 already exceeded → pct 100, reached True", g2["pct"] == 100 and g2["reached"] is True)
        r = await c.put(f"{API}/earnings/goal", json={"goal": 0}, headers=H(tB)); g3 = r.json()
        check("goal 0 removes the goal (pct None)", g3["goal_minor"] == 0 and g3["pct"] is None and mdb.earnings_goals.count_documents({"user_id": uB}) == 0)
        r = await c.put(f"{API}/earnings/goal", json={"goal": -5}, headers=H(tB)); check("negative goal rejected (422)", r.status_code == 422)
        await c.put(f"{API}/earnings/goal", json={"goal": 100}, headers=H(tB))
        gA = (await c.get(f"{API}/earnings/goal", headers=H(tA))).json(); check("goals are per user (other user has none)", gA["goal_minor"] == 0)

        # ── 3. recordatorio: ingresos sin cuenta de cobros ──
        from services import ledger as L
        from utils.database import db as adb
        from routers import push_notifications as PN
        PN.set_db(adb)
        uid = f"qa-rem-{uuid.uuid4().hex[:8]}"
        await adb.users.insert_one({"id": uid, "email": "delivered+qarem@resend.dev", "name": "QA Reminder", "created_at": L.now_iso()})
        await L.post_entry(idem_key=f"qa-rem:{uid}:1", user_id=uid, source="marketplace", gross_minor=2000, stripe_fee_minor=88, bruno_fee_minor=100, net_minor=1812, name="QA venta sin cuenta")
        r1 = await L.remind_onboarding(user_id=uid)
        rem = await adb.onboarding_reminders.find_one({"user_id": uid}, {"_id": 0})
        notif = await adb.notifications.find_one({"user_id": uid, "type": "connect_reminder"}, {"_id": 0})
        check("creator with 18.12 owed and NO payout account → reminder sent (in-app + email)", r1["sent"] == 1 and rem and rem["count"] == 1 and rem.get("last_email_id") and notif and notif["url"] == "/earnings" and "Conecta tu cuenta" in notif["message"], str(r1) + " " + str(rem and {k: rem.get(k) for k in ("count", "last_email_id", "last_email_error")}))
        r2 = await L.remind_onboarding(user_id=uid)
        check("same day again → skipped (cadence 7 days), no duplicate", r2["sent"] == 0 and r2["skipped"] == 1 and await adb.notifications.count_documents({"user_id": uid, "type": "connect_reminder"}) == 1)
        await adb.onboarding_reminders.update_one({"user_id": uid}, {"$set": {"last_sent_at": "2026-01-01T00:00:00+00:00"}})
        r3 = await L.remind_onboarding(user_id=uid)
        check("after cadence elapsed → second reminder", r3["sent"] == 1 and (await adb.onboarding_reminders.find_one({"user_id": uid}, {"_id": 0}))["count"] == 2)
        await adb.onboarding_reminders.update_one({"user_id": uid}, {"$set": {"last_sent_at": "2026-01-01T00:00:00+00:00", "count": 6}})
        r4 = await L.remind_onboarding(user_id=uid)
        check("max reminders reached (6) → skipped", r4["sent"] == 0 and r4["skipped"] == 1)
        await adb.connected_accounts.insert_one({"user_id": uid, "account_id": "acct_qa", "transfers_active": True, "payouts_enabled": True, "status": "active", "created_at": L.now_iso()})
        await adb.onboarding_reminders.update_one({"user_id": uid}, {"$set": {"last_sent_at": "2026-01-01T00:00:00+00:00", "count": 1}})
        r5 = await L.remind_onboarding(user_id=uid)
        check("account becomes ready → reminders stop (completed_at)", r5["sent"] == 0 and r5["stopped"] == 1 and (await adb.onboarding_reminders.find_one({"user_id": uid}, {"_id": 0})).get("completed_at"))
        # admin: lista de pendientes y ejecución manual
        r = await c.get(f"{API}/earnings/admin/onboarding-reminders", headers=H(tC)); adm = r.json()
        check("admin sees pending users list + reminders + config (7 days / max 6)", r.status_code == 200 and "pending_users" in adm and adm["config"]["onboarding_reminder_days"] == 7 and adm["config"]["onboarding_reminder_max"] == 6, str(adm.get("config")))
        r = await c.post(f"{API}/earnings/admin/onboarding-reminders/run", headers=H(tA)); check("non-admin cannot run reminders (403)", r.status_code == 403)
        r = await c.put(f"{API}/earnings/admin/config", json={"onboarding_reminder_days": 10, "note": "qa"}, headers=H(tC)); check("cadence configurable in admin config", r.status_code == 200 and r.json()["config"]["onboarding_reminder_days"] == 10)
        await c.put(f"{API}/earnings/admin/config", json={"onboarding_reminder_days": 7, "note": "qa restore"}, headers=H(tC))
        # limpieza
        await adb.users.delete_one({"id": uid}); await adb.ledger.delete_many({"user_id": uid}); await adb.onboarding_reminders.delete_many({"user_id": uid}); await adb.notifications.delete_many({"user_id": uid}); await adb.connected_accounts.delete_many({"user_id": uid})

    ok = sum(1 for _, o in results if o); print(f"\n{ok}/{len(results)} passed")
    sys.exit(0 if ok == len(results) else 1)


asyncio.run(main())
