"""OCTO · Panel admin (config + registro de cambios) · Rachas diarias · Regalos personalizados. Cuentas QA: testa.qa, testb.qa, testc.admin.
Run: cd /app/backend && python3 tests/test_octo_features2.py"""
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


def recompute(uid):
    sums = {cur: sum(m["amount"] for m in mdb.octo_movements.find({"user_id": uid, "currency": cur, "status": {"$ne": "pending"}}, {"amount": 1})) for cur in "BC"}
    mdb.octo_wallets.update_one({"user_id": uid}, {"$set": {"B": max(0, sums["B"]), "C": max(0, sums["C"])}}, upsert=True)


def set_streak(uid, last_day, current):
    """Solo cuentas QA: fija el estado de racha y borra el bono de hoy para volver a probarlo."""
    mdb.octo_movements.delete_many({"idem": f"streak:{uid}:{day()}"})
    recompute(uid)
    mdb.octo_streaks.update_one({"user_id": uid}, {"$set": {"user_id": uid, "last_day": last_day, "current": current, "best": max(current, 0)}}, upsert=True)


async def main():
    from services import octo as O
    H = lambda t: {"Authorization": f"Bearer {t}"}
    posts, gifts_created, live_ids = [], [], []
    async with httpx.AsyncClient(timeout=60) as c:
        async def login(u):
            r = await c.post(f"{API}/auth/login", json={"identifier": u, "password": PW}); return r.json()
        A, B, ADM = await login("testa.qa"), await login("testb.qa"), await login("testc.admin")
        tA, tB, tADM = A["access_token"], B["access_token"], ADM["access_token"]; uA, uB = A["user"]["id"], B["user"]["id"]
        async def bal(t):
            w = (await c.get(f"{API}/octo/wallet", headers=H(t))).json(); return {k: w["balances"][k]["amount"] for k in "ABC"}
        async def post(t, i):
            r = await c.post(f"{API}/posts", json={"content": f"QA Octo f2 {i} {uuid.uuid4().hex[:4]}", "visibility": "public", "post_type": "image", "media": [{"type": "image", "url": "https://picsum.photos/seed/f2/300"}]}, headers=H(t)); pid = r.json().get("id") or (r.json().get("post") or {}).get("id"); posts.append(pid); return pid

        # ═══════════ PANEL ADMIN ═══════════
        r = await c.get(f"{API}/octo/admin/config", headers=H(tB)); check("admin: usuario normal → 403", r.status_code == 403)
        r = await c.get(f"{API}/octo/admin/config", headers=H(tADM)); adm = r.json()
        check("admin: devuelve efectivo, por defecto y overrides; marca Octo Coins", r.status_code == 200 and {"effective", "defaults", "overrides"} <= set(adm) and adm["effective"]["brand"] == "Octo Coins" and "streak" in adm["effective"] and "custom_gifts" in adm["effective"], str(list(adm))[:80])
        n0 = mdb.octo_config_log.count_documents({})
        r = await c.put(f"{API}/octo/admin/config", json={"streak": {"base": 3}, "marketplace_b_discount_pct": 25}, headers=H(tADM)); eff = r.json()
        log = list(mdb.octo_config_log.find({}, {"_id": 0}).sort("created_at", -1).limit(1))
        paths = {ch["path"]: (ch["before"], ch["after"]) for ch in (log[0]["changes"] if log else [])}
        check("admin: cambio en vivo (racha base 2→3, descuento 20→25) aplicado y REGISTRADO con antes/después y autor", r.status_code == 200 and eff["streak"]["base"] == 3 and eff["marketplace_b_discount_pct"] == 25 and mdb.octo_config_log.count_documents({}) == n0 + 1 and paths.get("streak.base") == (2, 3) and paths.get("marketplace_b_discount_pct") == (20, 25) and log[0]["admin_username"] == "testc.admin", str(paths))
        pub = (await c.get(f"{API}/octo/config")).json(); check("admin: el cambio se ve en la configuración pública al instante", pub["streak"]["base"] == 3 and pub["marketplace_b_discount_pct"] == 25)
        r = await c.get(f"{API}/octo/admin/config/log", headers=H(tADM)); check("admin: registro de cambios consultable (más reciente primero)", r.status_code == 200 and r.json()[0]["id"] == log[0]["id"])
        r = await c.put(f"{API}/octo/admin/config", json={"earn": {"like_received": {"currency": "A"}}}, headers=H(tADM)); check("admin: una ganancia en Oro se rechaza (400)", r.status_code == 400 and "Oro" in r.text, r.text[:100])
        r = await c.put(f"{API}/octo/admin/config", json={"rates": {"a_per_usd": 50}}, headers=H(tADM)); check("admin: 100 Oro = 1 USD no se puede cambiar (400)", r.status_code == 400)
        r = await c.put(f"{API}/octo/admin/config", json={"marketplace_b_discount_pct": 80}, headers=H(tADM)); check("admin: descuento > 50 % rechazado (400)", r.status_code == 400)
        r = await c.put(f"{API}/octo/admin/config", json={"day_reset": "x"}, headers=H(tADM)); check("admin: clave no editable rechazada (400)", r.status_code == 400)
        r = await c.put(f"{API}/octo/admin/config", json={"streak": {"base": 2}, "marketplace_b_discount_pct": 20}, headers=H(tADM)); check("admin: valores restaurados (2 / 20)", r.json()["streak"]["base"] == 2 and r.json()["marketplace_b_discount_pct"] == 20)
        r = await c.put(f"{API}/octo/admin/config", json={"streak": {"base": 2}}, headers=H(tADM)); check("admin: guardar sin cambios reales no añade entrada al registro", mdb.octo_config_log.count_documents({}) == n0 + 2)
        r = await c.put(f"{API}/octo/admin/config", json={"streak": {"base": 9}}, headers=H(tB)); check("admin: usuario normal no puede cambiar nada (403)", r.status_code == 403 and (await c.get(f"{API}/octo/config")).json()["streak"]["base"] == 2)

        # ═══════════ RACHAS ═══════════
        cfg = (await c.get(f"{API}/octo/config")).json()
        check("racha: configuración (día 2: +2, +1/día, máx 10, Plata) y aparece en la tabla de ganancias", cfg["streak"] == {"enabled": True, "start_day": 2, "base": 2, "step": 1, "max": 10} and cfg["earn"]["streak"]["currency"] == "B")
        check("racha: fórmula", [O.streak_bonus(d, cfg) for d in (1, 2, 3, 5, 10, 11, 40)] == [0, 2, 3, 5, 10, 10, 10])
        vid = await post(tB, "streak")
        # día 1 (sin actividad previa): acción → racha 1, sin bono
        set_streak(uA, day(-5), 7)  # racha vieja rota (último día hace 5)
        b0 = (await bal(tA))["B"]
        r = await c.post(f"{API}/posts/{vid}/like", json={"liked": True}, headers=H(tA))
        st = (await c.get(f"{API}/octo/streak", headers=H(tA))).json()
        check("racha: tras días sin actividad la racha vuelve a 1 (sin bono) con la primera acción del día", st["current"] == 1 and st["today_counted"] is True and (await bal(tA))["B"] == b0 and st["best"] == 7, str({k: st[k] for k in ('current', 'today_counted', 'best')}))
        # día 2: ayer activo → hoy acción → racha 2 → +2 Plata
        set_streak(uA, day(-1), 1); b0 = (await bal(tA))["B"]
        await c.post(f"{API}/posts/{vid}/like", json={"liked": False}, headers=H(tA)); await c.post(f"{API}/posts/{vid}/like", json={"liked": True}, headers=H(tA))
        st = (await c.get(f"{API}/octo/streak", headers=H(tA))).json(); mv = mdb.octo_movements.find_one({"idem": f"streak:{uA}:{day()}"}, {"_id": 0})
        check("racha: ayer activo + acción hoy → día 2 → bono +2 Plata (movimiento «streak» idempotente)", st["current"] == 2 and (await bal(tA))["B"] - b0 == 2 and mv and mv["amount"] == 2 and mv["event"] == "streak" and st["today_bonus"] == 2 and st["next_bonus"] == 3, f"+{(await bal(tA))['B'] - b0} · {str(st)[:120]}")
        b1 = (await bal(tA))["B"]
        await c.post(f"{API}/posts/{vid}/comments", json={"content": "racha QA"}, headers=H(tA)); await c.post(f"{API}/posts/{vid}/bookmark", headers=H(tA)); await c.post(f"{API}/posts/{vid}/view", json={"kind": "valid", "watched_pct": 80}, headers=H(tA))
        check("racha: más acciones el mismo día NO repiten el bono", (await bal(tA))["B"] - b1 == 0 and mdb.octo_movements.count_documents({"idem": f"streak:{uA}:{day()}"}) == 1, f"+{(await bal(tA))['B'] - b1}")
        # día 9 → +9; día 20 → tope 10
        set_streak(uA, day(-1), 8); b0 = (await bal(tA))["B"]
        await c.post(f"{API}/posts/{vid}/like", json={"liked": False}, headers=H(tA)); await c.post(f"{API}/posts/{vid}/like", json={"liked": True}, headers=H(tA))
        check("racha: día 9 → +9 Plata (2 + 1×7)", (await bal(tA))["B"] - b0 == 9 and (await c.get(f"{API}/octo/streak", headers=H(tA))).json()["current"] == 9, f"+{(await bal(tA))['B'] - b0}")
        set_streak(uA, day(-1), 19); b0 = (await bal(tA))["B"]
        await c.post(f"{API}/posts/{vid}/like", json={"liked": False}, headers=H(tA)); await c.post(f"{API}/posts/{vid}/like", json={"liked": True}, headers=H(tA))
        check("racha: día 20 → bono con tope +10 Plata", (await bal(tA))["B"] - b0 == 10, f"+{(await bal(tA))['B'] - b0}")
        # movimiento recibido también cuenta (cualquier movimiento Octo del día): B recibe un like → su racha de hoy se marca
        set_streak(uB, day(-1), 3); b0 = (await bal(tB))["B"]
        vid2 = await post(tB, "streak2"); mdb.octo_movements.delete_many({"idem": f"streak:{uB}:{day()}"}); recompute(uB); mdb.octo_streaks.update_one({"user_id": uB}, {"$set": {"last_day": day(-1), "current": 3}})
        await c.post(f"{API}/posts/{vid2}/like", json={"liked": True}, headers=H(tA))
        stB = (await c.get(f"{API}/octo/streak", headers=H(tB))).json()
        check("racha: recibir un like (movimiento Octo) también marca el día del creador → día 4 → +4 Plata (además del +1 del like)", stB["current"] == 4 and (await bal(tB))["B"] - b0 == 5, f"+{(await bal(tB))['B'] - b0} · {stB['current']}")
        # desactivada → sin bono
        await c.put(f"{API}/octo/admin/config", json={"streak": {"enabled": False}}, headers=H(tADM)); set_streak(uA, day(-1), 4); b0 = (await bal(tA))["B"]
        await c.post(f"{API}/posts/{vid}/like", json={"liked": False}, headers=H(tA)); await c.post(f"{API}/posts/{vid}/like", json={"liked": True}, headers=H(tA))
        check("racha: desactivada desde el panel → la racha avanza pero no paga", (await bal(tA))["B"] == b0 and (await c.get(f"{API}/octo/streak", headers=H(tA))).json()["current"] == 5)
        await c.put(f"{API}/octo/admin/config", json={"streak": {"enabled": True}}, headers=H(tADM))
        w = (await c.get(f"{API}/octo/wallet", headers=H(tA))).json(); check("racha: la billetera expone racha (current/best/next_bonus/today_counted) y la marca", {"current", "best", "next_bonus", "today_counted"} <= set(w["streak"]) and w["config"]["brand"] == "Octo Coins")

        # ═══════════ REGALOS PERSONALIZADOS ═══════════
        lim = cfg["custom_gifts"]
        check("regalos: límites en configuración (6 por creador, 0,10–1.000 US$, 5 animaciones)", lim["max_per_creator"] == 6 and lim["min_price_minor"] == 10 and lim["max_price_minor"] == 100000 and len(lim["animations"]) == 5)
        r = await c.post(f"{API}/creator-gifts", json={"name": "Pulpo dorado", "emoji": "🐙", "animation": "burst", "price_minor": 55, "accepted": ["b", "C"]}, headers=H(tB)); g1 = r.json(); gifts_created.append(g1.get("id"))
        check("regalos: crear (emoji, animación, 55 Oro, acepta Plata y Bronce) → precios equivalentes y acepta normalizado", r.status_code == 200 and g1["prices"] == {"A": 55, "B": 55, "C": 55} and g1["accepted"] == ["B", "C"] and g1["custom"] is True, r.text[:120])
        r = await c.post(f"{API}/creator-gifts", json={"name": "Barato", "emoji": "🪙", "price_minor": 5, "accepted": ["A"]}, headers=H(tB)); check("regalos: precio por debajo del mínimo → 400", r.status_code == 400 and "precio" in r.text.lower())
        r = await c.post(f"{API}/creator-gifts", json={"name": "Sin icono", "price_minor": 100, "accepted": ["A"]}, headers=H(tB)); check("regalos: sin emoji ni imagen → 400", r.status_code == 400)
        r = await c.post(f"{API}/creator-gifts", json={"name": "Externa", "image_url": "https://evil.example.com/x.png", "price_minor": 100, "accepted": ["A"]}, headers=H(tB)); check("regalos: imagen que no viene de BRUNO (Cloudinary) → 400", r.status_code == 400)
        r = await c.post(f"{API}/creator-gifts", json={"name": "Nada", "emoji": "x", "price_minor": 100, "accepted": []}, headers=H(tB)); check("regalos: sin ningún Octo aceptado → 400", r.status_code == 400)
        r = await c.post(f"{API}/creator-gifts", json={"name": "Anim", "emoji": "x", "price_minor": 100, "accepted": ["A"], "animation": "teleport"}, headers=H(tB)); check("regalos: animación fuera de la lista → 400", r.status_code == 400)
        r = await c.post(f"{API}/creator-gifts", json={"name": "Con imagen", "image_url": "https://res.cloudinary.com/demo/image/upload/v1/sample.png", "animation": "rain", "price_minor": 1000, "accepted": ["A"], "active": False}, headers=H(tB)); g2 = r.json(); gifts_created.append(g2.get("id"))
        check("regalos: crear con imagen de Cloudinary (oculto) → 200", r.status_code == 200 and g2["image_url"].startswith("https://res.cloudinary.com/"), r.text[:100])
        for i in range(4):
            r = await c.post(f"{API}/creator-gifts", json={"name": f"Relleno {i}", "emoji": "🎁", "price_minor": 100, "accepted": ["A", "B", "C"]}, headers=H(tB)); gifts_created.append(r.json().get("id"))
        r = await c.post(f"{API}/creator-gifts", json={"name": "Séptimo", "emoji": "🎁", "price_minor": 100, "accepted": ["A"]}, headers=H(tB)); check("regalos: el 7.º se rechaza (máximo 6)", r.status_code == 400 and "Máximo" in r.text)
        r = await c.get(f"{API}/creator-gifts/mine", headers=H(tB)); check("regalos: /mine lista los 6 con límites", r.status_code == 200 and len(r.json()["items"]) == 6 and r.json()["limits"]["max_per_creator"] == 6)
        r = await c.get(f"{API}/creator-gifts/of/{uB}"); pubs = r.json()["items"]
        check("regalos: lista pública solo muestra los activos (5 de 6)", len(pubs) == 5 and all(p["active"] for p in pubs) and not any(p["id"] == g2["id"] for p in pubs))
        r = await c.patch(f"{API}/creator-gifts/{g1['id']}", json={"name": "Pulpo QA", "price_minor": 99}, headers=H(tA)); check("regalos: otro usuario no puede editar tu regalo (404)", r.status_code == 404)
        r = await c.patch(f"{API}/creator-gifts/{g1['id']}", json={"name": "Pulpo QA"}, headers=H(tB)); check("regalos: el dueño edita (nombre) y conserva precio/aceptados", r.status_code == 200 and r.json()["name"] == "Pulpo QA" and r.json()["price_minor"] == 55 and r.json()["accepted"] == ["B", "C"])
        # en el live del creador
        live_id = "qa_live_" + uuid.uuid4().hex[:8]; live_ids.append(live_id)
        mdb.lives.insert_one({"id": live_id, "host_id": uB, "status": "live", "allow_gifts": True, "title": "Live QA regalos", "created_at": datetime.now(timezone.utc).isoformat()})
        cat = (await c.get(f"{API}/credits/gifts", params={"live_id": live_id})).json()
        cg = next((g for g in cat.get("custom", []) if g["id"] == g1["id"]), None)
        check("regalos: el catálogo del live incluye los regalos del anfitrión con precio solo en los Octo aceptados (Oro = None)", cg and cg["prices"] == {"A": None, "B": 55, "C": 55} and cat["host"]["username"] == "testb.qa" and all(g["active"] is not False for g in cat["custom"]) and len(cat["custom"]) == 5, str(cg and cg["prices"]))
        a0, b0, p0 = await bal(tA), await bal(tB), (mdb.octo_wallets.find_one({"user_id": "platform"}) or {}).get("C", 0)
        r = await c.post(f"{API}/credits/gift", json={"live_id": live_id, "gift_id": g1["id"], "quantity": 1, "currency": "A"}, headers=H(tA)); check("regalos: pagar con Oro un regalo que solo acepta Plata/Bronce → 400 con mensaje claro y nada se mueve", r.status_code == 400 and "solo acepta" in r.text and (await bal(tA)) == a0, r.text[:120])
        r = await c.post(f"{API}/credits/gift", json={"live_id": live_id, "gift_id": g1["id"], "quantity": 1, "currency": "C"}, headers=H(tA)); gj = r.json()
        a1, b1 = await bal(tA), await bal(tB); p1 = (mdb.octo_wallets.find_one({"user_id": "platform"}) or {}).get("C", 0)
        lg = mdb.live_gifts.find_one({"from_user_id": uA, "live_id": live_id}, sort=[("created_at", -1)])
        check("regalos: enviar con Bronce → comprador −55, creador +38, plataforma +17 (30 % half_up); guardado como personalizado con animación", r.status_code == 200 and a0["C"] - a1["C"] == 55 and b1["C"] - b0["C"] == 38 and p1 - p0 == 17 and gj["creator_received"] == 38 and lg["custom"] is True and lg["animation"] == "burst" and lg["gift_type"] == g1["id"], f"{r.status_code} −{a0['C'] - a1['C']} +{b1['C'] - b0['C']} plat +{p1 - p0}")
        r = await c.post(f"{API}/credits/gift", json={"live_id": live_id, "gift_id": g2["id"], "quantity": 1, "currency": "A"}, headers=H(tA)); check("regalos: un regalo OCULTO no se puede enviar (404)", r.status_code == 404)
        live2 = "qa_live_" + uuid.uuid4().hex[:8]; live_ids.append(live2)
        mdb.lives.insert_one({"id": live2, "host_id": uA, "status": "live", "allow_gifts": True, "title": "Live QA ajeno", "created_at": datetime.now(timezone.utc).isoformat()})
        r = await c.post(f"{API}/credits/gift", json={"live_id": live2, "gift_id": g1["id"], "quantity": 1, "currency": "B"}, headers=H(tB)); check("regalos: el regalo de un creador NO sirve en el live de otro (404)", r.status_code == 404)
        await c.put(f"{API}/octo/admin/config", json={"custom_gifts": {"enabled": False}}, headers=H(tADM))
        cat2 = (await c.get(f"{API}/credits/gifts", params={"live_id": live_id})).json(); r = await c.post(f"{API}/credits/gift", json={"live_id": live_id, "gift_id": g1["id"], "quantity": 1, "currency": "C"}, headers=H(tA))
        check("regalos: desactivados desde el panel → desaparecen del catálogo y no se pueden enviar", cat2.get("custom") == [] and r.status_code == 404)
        await c.put(f"{API}/octo/admin/config", json={"custom_gifts": {"enabled": True}}, headers=H(tADM))
        r = await c.delete(f"{API}/creator-gifts/{g1['id']}", headers=H(tA)); check("regalos: otro usuario no puede borrar (404)", r.status_code == 404)
        for gid in gifts_created:
            if gid:
                await c.delete(f"{API}/creator-gifts/{gid}", headers=H(tB))
        check("regalos: el dueño borra los suyos (lista vacía)", len((await c.get(f"{API}/creator-gifts/mine", headers=H(tB))).json()["items"]) == 0)

        # limpieza
        for lid in live_ids:
            mdb.lives.delete_one({"id": lid})
        mdb.likes.delete_many({"target_id": {"$in": posts}}); mdb.comments.delete_many({"post_id": {"$in": posts}}); mdb.bookmarks.delete_many({"post_id": {"$in": posts}}); mdb.video_views.delete_many({"post_id": {"$in": posts}}); mdb.posts.delete_many({"id": {"$in": posts}}); mdb.notifications.delete_many({"target_id": {"$in": posts}})
        log_ids = [l["id"] for l in mdb.octo_config_log.find({"admin_username": "testc.admin"}, {"id": 1})]
        check("limpieza: registro de cambios conserva las entradas del admin QA (auditoría)", len(log_ids) >= 2)
    failed = [n for n, ok in R if not ok]
    print(f"\n{len(R) - len(failed)}/{len(R)} passed")
    if failed:
        print("FAILED:", failed); sys.exit(1)

asyncio.run(main())
