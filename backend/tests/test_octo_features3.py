"""Octo Coins · Ranking semanal (premios top 3) · Recordatorios de racha (22/23 UTC) · Regalo destacado. Cuentas QA: testa.qa, testb.qa, testc.admin.
Run: cd /app/backend && python3 tests/test_octo_features3.py"""
import asyncio, os, sys, uuid
from datetime import datetime, timezone, timedelta
import httpx
from dotenv import load_dotenv
from pymongo import MongoClient
load_dotenv("/app/backend/.env")
sys.path.insert(0, "/app/backend")

API = open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].splitlines()[0].strip() + "/api"
PW = "Prueba1234!"
mdb = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
R = []


def check(name, ok, info=""):
    R.append((name, ok)); print(("PASS " if ok else "FAIL ") + name + (f" — {info}" if info else ""))


def day(delta=0):
    return (datetime.now(timezone.utc) + timedelta(days=delta)).strftime("%Y-%m-%d")


def seed_mov(uid, cur, amount, kind, when, event=None, note="QA rank"):
    """Movimiento QA fechado en una semana pasada (solo cuentas efímeras QA; se borra al final)."""
    mdb.octo_movements.insert_one({"id": str(uuid.uuid4()), "idem": f"qa_rank:{uuid.uuid4().hex}", "user_id": uid, "currency": cur, "amount": amount, "kind": kind, "event": event, "ref": {}, "note": note, "day": when.strftime("%Y-%m-%d"), "created_at": when.isoformat()})


async def main():
    from services import octo as O
    from services import octo_cron as C
    H = lambda t: {"Authorization": f"Bearer {t}"}
    eph, gifts, live_ids = [], [], []
    async with httpx.AsyncClient(timeout=60) as c:
        async def login(u):
            r = await c.post(f"{API}/auth/login", json={"identifier": u, "password": PW}); return r.json()
        A, B, ADM = await login("testa.qa"), await login("testb.qa"), await login("testc.admin")
        tA, tB, tADM = A["access_token"], B["access_token"], ADM["access_token"]; uA, uB = A["user"]["id"], B["user"]["id"]
        async def register(tag):
            r = await c.post(f"{API}/auth/register", json={"email": f"qa_rank_{tag}@example.com", "password": PW, "name": f"QA Rank {tag}", "username": f"qarank{tag}", "platform": "web"}); j = r.json()
            eph.append(j["user"]["id"]); return j["user"]["id"], j["access_token"]
        cfg = (await c.get(f"{API}/octo/config")).json()

        # ═══════════ RANKING SEMANAL ═══════════
        check("ranking: configuración (tabla all, premios 300/150/75 Plata, activo) y recordatorios 22/23 UTC", cfg["weekly_ranking"] == {"enabled": True, "board": "all", "prizes": [300, 150, 75], "currency": "B"} and cfg["streak_reminders"] == {"enabled": True, "hours_utc": [22, 23]})
        wk = C.week_key(); st, en = C.week_range(wk)
        check("ranking: semana ISO de lunes 00:00 UTC a domingo 23:59 UTC", st.weekday() == 0 and (en - st).days == 7 and st <= datetime.now(timezone.utc) < en and C.previous_week_key() == C.week_key(st - timedelta(days=1)), f"{wk} {st.date()}→{en.date()}")
        async with httpx.AsyncClient(timeout=30) as anon:
            r = await anon.get(f"{API}/octo/ranking"); check("ranking: sin sesión → 401", r.status_code == 401, str(r.status_code))
        r = await c.get(f"{API}/octo/ranking", params={"board": "x"}, headers=H(tA)); check("ranking: tabla inválida → 400", r.status_code == 400)
        r = await c.get(f"{API}/octo/ranking", params={"week": "2026-13"}, headers=H(tA)); check("ranking: semana inválida → 400", r.status_code == 400)
        r = await c.get(f"{API}/octo/ranking", headers=H(tA)); rk = r.json()
        check("ranking: respuesta actual con semana, top, mi posición, premios, cuenta atrás e historial", r.status_code == 200 and rk["week"] == wk and rk["is_current"] and rk["seconds_to_close"] > 0 and rk["prizes"] == [300, 150, 75] and "items" in rk and "me" in rk and "history" in rk and rk["me"]["in_test_account"] is True, str({k: rk[k] for k in ('week', 'participants', 'prize_board')}))
        check("ranking: las cuentas de prueba NO aparecen en el ranking público", not any(it["id"] in (uA, uB) for it in rk["items"]))
        # semana pasada lejana con cuentas efímeras: puntuaciones controladas
        WK = "2026-W10"; ws, we = C.week_range(WK); when = ws + timedelta(days=2, hours=12)
        x, tx = await register(uuid.uuid4().hex[:5]); y, ty = await register(uuid.uuid4().hex[:5]); z, tz = await register(uuid.uuid4().hex[:5])
        seed_mov(x, "C", 100, "gift_received", when); seed_mov(x, "B", 5, "earn", when, event="like_received"); seed_mov(x, "C", 10, "earn", when, event="view_received")
        mdb.ledger.insert_one({"id": str(uuid.uuid4()), "idem_key": f"qa_rank:{uuid.uuid4().hex}", "user_id": x, "source": "gift", "gross_minor": 100, "stripe_fee_minor": 0, "bruno_fee_minor": 30, "net_minor": 70, "status": "available", "ref": {"qa": True}, "name": "QA regalo Oro", "created_at": when.isoformat(), "available_at": when.isoformat()})
        seed_mov(y, "C", 50, "earn", when, event="view_watched"); seed_mov(y, "B", 10, "earn", when, event="video_upload"); seed_mov(y, "B", 20, "gift_received", when); seed_mov(y, "B", 7, "earn", when, event="streak")
        seed_mov(z, "B", 3, "earn", when, event="comment_received"); seed_mov(z, "B", 1000, "transfer_in", when); seed_mov(z, "B", 500, "earn", when + timedelta(days=4, hours=11), event="save_received")  # dentro de la semana (domingo 23:00 UTC)
        seed_mov(z, "B", 999, "gift_received", we + timedelta(seconds=1))  # ya fuera de la semana
        lb = await C.leaderboard("all", WK, limit=10, viewer_id=y)
        sc = {it["id"]: it["score"] for it in lb["items"]}
        check("ranking «todo lo recibido»: regalos (C y Oro neto) + likes + views cuentan; subir video, ver videos, racha y transferencias NO; fuera de semana NO", sc.get(x) == 185 and sc.get(y) == 20 and sc.get(z) == 503 and [it["id"] for it in lb["items"]] == [z, x, y], str(sc))
        check("ranking: mi posición y premio por puesto (300/150/75)", lb["me"]["rank"] == 3 and lb["me"]["score"] == 20 and [it["prize"] for it in lb["items"]] == [300, 150, 75])
        lg = await C.leaderboard("gifts", WK, limit=10)
        sg = {it["id"]: it["score"] for it in lg["items"]}
        check("ranking «solo regalos»: solo gift_received (+ regalos en Oro del libro); sin premio en esta tabla", sg == {x: 170, y: 20} and all(it["prize"] == 0 for it in lg["items"]), str(sg))
        r = await c.get(f"{API}/octo/ranking", params={"board": "gifts", "week": WK}, headers=H(ty)); check("ranking: API devuelve esa semana pasada (no actual, cuenta atrás 0) con avatar/nombre", r.status_code == 200 and r.json()["is_current"] is False and r.json()["seconds_to_close"] == 0 and r.json()["items"][0]["username"].startswith("qarank"))
        # cierre: premios
        b0 = {u: (await O.balances(u))["B"]["amount"] for u in (x, y, z)}
        res = await C.close_week(WK)
        b1 = {u: (await O.balances(u))["B"]["amount"] for u in (x, y, z)}
        check("cierre: top 3 recibe 300/150/75 Plata (z, x, y) con movimiento «weekly_prize» y nota del puesto", res["closed"] and b1[z] - b0[z] == 300 and b1[x] - b0[x] == 150 and b1[y] - b0[y] == 75 and mdb.octo_movements.count_documents({"idem": {"$regex": f"^weekly_prize:{WK}:"}}) == 3 and "puesto 1" in mdb.octo_movements.find_one({"idem": f"weekly_prize:{WK}:1"})["note"], str({k: b1[k] - b0[k] for k in b1}))
        n = mdb.notifications.find_one({"user_id": z, "type": "octo_ranking"}); nl = mdb.notification_logs.find_one({"user_id": z, "type": "octo_ranking"})
        check("cierre: ganadores notificados (campana → /ranking) y push registrado", n and n["url"] == "/ranking" and "#1" in n["message"] and "300 Plata" in n["message"] and nl is not None, str(n and n["message"]))
        res2 = await C.close_week(WK); b2 = {u: (await O.balances(u))["B"]["amount"] for u in (x, y, z)}
        check("cierre: repetir el cierre de la misma semana no vuelve a premiar (idempotente)", res2.get("duplicate") and b2 == b1)
        hist = await C.results_history(3); check("cierre: queda en el historial con top, ganadores y participantes", any(h["week"] == WK and len(h["winners"]) == 3 and h["participants"] == 3 for h in hist))
        r = await c.get(f"{API}/octo/ranking", headers=H(ty)); check("ranking: el historial de semanas cerradas se ve en la API", any(h["week"] == WK for h in r.json()["history"]))
        cur_res = await C.close_week(wk); check("cierre: la semana en curso NO se puede cerrar (sigue abierta)", cur_res["closed"] is False and cur_res["reason"] == "week_open")
        # premios configurables desde admin
        r = await c.put(f"{API}/octo/admin/config", json={"weekly_ranking": {"prizes": [10, 5]}}, headers=H(tADM)); check("admin: premios editables (10/5)", r.status_code == 200 and r.json()["weekly_ranking"]["prizes"] == [10, 5])
        WK2 = "2026-W14"; when2 = C.week_range(WK2)[0] + timedelta(days=1); seed_mov(x, "C", 40, "gift_received", when2); seed_mov(y, "C", 30, "gift_received", when2); seed_mov(z, "C", 20, "gift_received", when2)
        b0 = {u: (await O.balances(u))["B"]["amount"] for u in (x, y, z)}; await C.close_week(WK2); b1 = {u: (await O.balances(u))["B"]["amount"] for u in (x, y, z)}
        check("cierre: con 2 premios configurados solo premia a 2 (10/5) y el 3.º nada", b1[x] - b0[x] == 10 and b1[y] - b0[y] == 5 and b1[z] == b0[z], str({k: b1[k] - b0[k] for k in b1}) + " " + str(mdb.octo_weekly_results.find_one({"week": WK2}, {"_id": 0, "winners.prize": 1, "top.score": 1, "top.id": 1})))
        r = await c.put(f"{API}/octo/admin/config", json={"weekly_ranking": {"prizes": [300, 150, -1]}}, headers=H(tADM)); check("admin: premio negativo rechazado (400)", r.status_code == 400)
        r = await c.put(f"{API}/octo/admin/config", json={"weekly_ranking": {"board": "likes"}}, headers=H(tADM)); check("admin: tabla desconocida rechazada (400)", r.status_code == 400)
        r = await c.put(f"{API}/octo/admin/config", json={"weekly_ranking": {"prizes": [300, 150, 75], "enabled": False}}, headers=H(tADM))
        WK3 = "2026-W15"; seed_mov(x, "C", 40, "gift_received", C.week_range(WK3)[0] + timedelta(days=1)); b0 = (await O.balances(x))["B"]["amount"]; r3 = await C.close_week(WK3)
        check("cierre: ranking desactivado → se cierra la semana sin premiar", r3["closed"] and (await O.balances(x))["B"]["amount"] == b0 and r3["winners"] == [])
        await c.put(f"{API}/octo/admin/config", json={"weekly_ranking": {"enabled": True}}, headers=H(tADM))
        r = await c.post(f"{API}/octo/admin/weekly-close", params={"week": WK}, headers=H(tB)); check("admin: cierre manual solo admin (403)", r.status_code == 403)
        r = await c.post(f"{API}/octo/admin/weekly-close", params={"week": WK}, headers=H(tADM)); check("admin: cierre manual por API responde (duplicado, sin re-premiar)", r.status_code == 200 and r.json().get("duplicate"))

        # ═══════════ RECORDATORIOS DE RACHA ═══════════
        mdb.octo_notified.delete_many({"user_id": {"$in": [uA, uB, x, y]}})
        mdb.octo_streaks.update_one({"user_id": uA}, {"$set": {"user_id": uA, "last_day": day(-1), "current": 4, "best": 9}}, upsert=True)   # activa, hoy aún no
        mdb.octo_streaks.update_one({"user_id": uB}, {"$set": {"user_id": uB, "last_day": day(0), "current": 2, "best": 2}}, upsert=True)    # ya interactuó hoy
        mdb.octo_streaks.update_one({"user_id": x}, {"$set": {"user_id": x, "last_day": day(-3), "current": 6, "best": 6}}, upsert=True)      # racha rota
        mdb.octo_streaks.update_one({"user_id": y}, {"$set": {"user_id": y, "last_day": day(-1), "current": 1, "best": 1}}, upsert=True)      # activa de 1 día
        mdb.notifications.delete_many({"type": "octo_streak", "user_id": {"$in": [uA, uB, x, y]}})
        hour_now = datetime.now(timezone.utc).hour
        sk = await C.streak_reminders(hour=(hour_now + 5) % 24 if (hour_now + 5) % 24 not in (22, 23) else 3)
        check("recordatorio: fuera de las horas configuradas no se envía nada (sin forzar)", sk.get("skipped") == "not_scheduled" and sk["sent"] == 0)
        r1 = await C.streak_reminders(hour=22, force=True)
        nA = mdb.notifications.find_one({"user_id": uA, "type": "octo_streak"}); nB = mdb.notifications.find_one({"user_id": uB, "type": "octo_streak"}); nX = mdb.notifications.find_one({"user_id": x, "type": "octo_streak"}); nY = mdb.notifications.find_one({"user_id": y, "type": "octo_streak"})
        check("recordatorio 22 UTC: solo racha activa sin interacción hoy (testa 4 días, y 1 día); no a quien ya interactuó ni a racha rota", r1["sent"] >= 2 and nA and nY and not nB and not nX, str(r1))
        check("recordatorio: mensaje con días, horas restantes y bono de mañana (+5 Plata) → /octo", nA and "4 días" in nA["message"] and "+5 Plata" in nA["message"] and "~2 h" in nA["message"] and nA["url"] == "/octo" and "1 día" in nY["message"], str(nA and nA["message"]))
        check("recordatorio: push registrado (notification_logs) para testa", mdb.notification_logs.find_one({"user_id": uA, "type": "octo_streak"}) is not None)
        r1b = await C.streak_reminders(hour=22, force=True)
        check("recordatorio: repetir la misma hora no duplica (uno por usuario, día y hora)", r1b["sent"] == 0 and mdb.notifications.count_documents({"user_id": uA, "type": "octo_streak"}) == 1, str(r1b))
        r2 = await C.streak_reminders(hour=23, force=True); nA2 = list(mdb.notifications.find({"user_id": uA, "type": "octo_streak"}).sort("created_at", -1))
        check("recordatorio 23 UTC: «Última llamada» con ~1 h, segundo aviso del día", r2["sent"] >= 2 and len(nA2) == 2 and "Última llamada" in nA2[0]["message"] and "~1 h" in nA2[0]["message"], str(nA2 and nA2[0]["message"]))
        # si interactúa, ya no se le avisa
        await c.post(f"{API}/posts", json={"content": "QA racha hoy", "visibility": "public", "post_type": "image", "media": [{"type": "image", "url": "https://picsum.photos/seed/r/200"}]}, headers=H(ty))
        mdb.octo_notified.delete_many({"user_id": y}); r3 = await C.streak_reminders(hour=22, force=True)
        check("recordatorio: quien ya interactuó hoy deja de recibir avisos", mdb.octo_streaks.find_one({"user_id": y})["last_day"] == day(0) and not mdb.octo_notified.find_one({"user_id": y, "day": day(0)}), str(r3))
        await c.put(f"{API}/octo/admin/config", json={"streak_reminders": {"enabled": False}}, headers=H(tADM)); mdb.octo_notified.delete_many({"user_id": uA})
        r4 = await C.streak_reminders(hour=22, force=True); check("recordatorio: desactivado desde el panel → no envía", r4["sent"] == 0 and r4.get("skipped") == "not_scheduled")
        await c.put(f"{API}/octo/admin/config", json={"streak_reminders": {"enabled": True}}, headers=H(tADM))
        r = await c.put(f"{API}/octo/admin/config", json={"streak_reminders": {"hours_utc": [25]}}, headers=H(tADM)); check("admin: hora inválida rechazada (400)", r.status_code == 400)
        r = await c.post(f"{API}/octo/admin/streak-reminders", params={"hour": 22}, headers=H(tA)); check("admin: disparo manual solo admin (403)", r.status_code == 403)
        # cron horario existente dispara las tareas Octo
        secret = os.environ["WEBHOOK_CRON_SECRET"]
        r = await c.post(f"{API}/cron/poll-reminders", headers={"Authorization": "Bearer wrong"}); check("cron: secreto incorrecto → 401", r.status_code == 401)
        r = await c.post(f"{API}/cron/poll-reminders", headers={"Authorization": f"Bearer {secret}", "X-Webhook-Id": "qa-" + uuid.uuid4().hex[:6]}, json={"event": "schedule.triggered"})
        check("cron: el cron horario responde 2xx al instante (tareas Octo en segundo plano)", r.status_code == 200 and r.json().get("accepted"))
        await asyncio.sleep(2)
        cr = open("/app/.emergent/crons.yml").read(); check("cron: crons.yml sigue con 5 entradas y la horaria menciona Octo Coins", cr.count("- name:") == 5 and "Octo Coins" in cr and "poll-reminders" in cr)

        # ═══════════ REGALO DESTACADO ═══════════
        for i, nm in enumerate(("Primero", "Segundo")):
            r = await c.post(f"{API}/creator-gifts", json={"name": nm, "emoji": "🎁", "price_minor": 100 + i, "accepted": ["A", "B", "C"]}, headers=H(tB)); gifts.append(r.json()["id"])
        r = await c.patch(f"{API}/creator-gifts/{gifts[1]}", json={"featured": True}, headers=H(tB))
        mine = (await c.get(f"{API}/creator-gifts/mine", headers=H(tB))).json()["items"]
        check("destacado: marcar el 2.º lo pone primero y destacado; el otro no", r.status_code == 200 and r.json()["featured"] is True and mine[0]["id"] == gifts[1] and mine[0]["featured"] and mine[1]["featured"] is False)
        live_id = "qa_live_" + uuid.uuid4().hex[:8]; live_ids.append(live_id)
        mdb.lives.insert_one({"id": live_id, "host_id": uB, "status": "live", "allow_gifts": True, "title": "Live QA destacado", "created_at": datetime.now(timezone.utc).isoformat()})
        cat = (await c.get(f"{API}/credits/gifts", params={"live_id": live_id})).json()
        check("destacado: en el catálogo del live aparece primero con la marca featured", cat["custom"][0]["id"] == gifts[1] and cat["custom"][0]["featured"] is True and cat["custom"][1]["featured"] is False)
        r = await c.patch(f"{API}/creator-gifts/{gifts[0]}", json={"featured": True}, headers=H(tB)); mine = (await c.get(f"{API}/creator-gifts/mine", headers=H(tB))).json()["items"]
        check("destacado: solo puede haber uno — destacar el 1.º quita el destacado al 2.º", mine[0]["id"] == gifts[0] and mine[0]["featured"] and mine[1]["featured"] is False)
        r = await c.patch(f"{API}/creator-gifts/{gifts[0]}", json={"featured": False}, headers=H(tB)); check("destacado: se puede quitar", r.json()["featured"] is False)
        r = await c.patch(f"{API}/creator-gifts/{gifts[0]}", json={"featured": True}, headers=H(tA)); check("destacado: otro usuario no puede destacar tu regalo (404)", r.status_code == 404)

        # limpieza
        for g in gifts:
            await c.delete(f"{API}/creator-gifts/{g}", headers=H(tB))
        for lid in live_ids:
            mdb.lives.delete_one({"id": lid})
        mdb.octo_weekly_results.delete_many({"week": {"$in": [WK, "2026-W11", WK2, WK3]}})
        mdb.ledger.delete_many({"idem_key": {"$regex": "^qa_rank:"}}); mdb.octo_movements.delete_many({"$or": [{"idem": {"$regex": "^qa_rank:"}}, {"user_id": {"$in": eph}}]})
        for uid in eph:
            for coll in ("users", "user_profiles", "credit_wallets", "octo_wallets", "octo_streaks", "octo_notified", "sessions", "refresh_tokens", "email_verifications", "notifications", "notification_logs", "posts"):
                mdb[coll].delete_many({"$or": [{"id": uid}, {"user_id": uid}]})
        mdb.octo_streaks.update_one({"user_id": uA}, {"$set": {"last_day": day(0), "current": 5}})
        check("limpieza: cuentas efímeras y datos QA borrados; sin resultados de semanas de prueba", mdb.users.count_documents({"email": {"$regex": "^qa_rank_"}}) == 0 and mdb.octo_weekly_results.count_documents({"week": {"$in": [WK, "2026-W11", WK2, WK3]}}) == 0)
    failed = [n for n, ok in R if not ok]
    print(f"\n{len(R) - len(failed)}/{len(R)} passed")
    if failed:
        print("FAILED:", failed); sys.exit(1)

asyncio.run(main())
