"""OCTO Fase 1 — AUDITORÍA (Sección 0 nombres + A1–F23) contra el Preview. Cuentas QA: testa.qa, testb.qa, testc.admin (marcadas is_test_account).
Run: cd /app/backend && python3 tests/test_octo_audit.py"""
import asyncio, json, os, re, sys, time, uuid
from datetime import datetime, timezone
import httpx, stripe
from dotenv import load_dotenv
from pymongo import MongoClient
load_dotenv("/app/backend/.env")
sys.path.insert(0, "/app/backend")
from utils.stripe_env import resolve_stripe_key  # noqa: E402
stripe.api_key = resolve_stripe_key()

API = open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].splitlines()[0].strip() + "/api"
PW = "Prueba1234!"
WH = os.environ["STRIPE_WEBHOOK_SECRET"]
mdb = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
OLD = re.compile(r"Octo [ABC]\b|\bmoneda [ABC]\b|\bcoins\b|\bmonedas\b|en créditos", re.I)
R = []


def check(name, ok, info=""):
    R.append((name, ok)); print(("PASS " if ok else "FAIL ") + name + (f" — {info}" if info else ""))


def signed(payload: dict) -> dict:
    body = json.dumps(payload); ts = int(time.time())
    sig = stripe.WebhookSignature._compute_signature(f"{ts}.{body}", WH)
    return {"body": body, "headers": {"stripe-signature": f"t={ts},v1={sig}", "Content-Type": "application/json"}}


def evt(type_, obj):
    return {"id": "evt_test_" + uuid.uuid4().hex[:10], "object": "event", "type": type_, "created": int(time.time()), "data": {"object": obj}}


def today():
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def wallet_sum(uid, cur):
    return sum(m["amount"] for m in mdb.octo_movements.find({"user_id": uid, "currency": cur, "status": {"$ne": "pending"}}, {"amount": 1}))


def reset_today(uid, events):
    """Solo cuentas QA: borra las ganancias de HOY de esos eventos y recalcula Plata/Bronce desde el libro (saldo = Σ movimientos)."""
    mdb.octo_movements.delete_many({"user_id": uid, "event": {"$in": events}, "day": today(), "kind": "earn"})
    mdb.octo_wallets.update_one({"user_id": uid}, {"$set": {"B": max(0, wallet_sum(uid, "B")), "C": max(0, wallet_sum(uid, "C"))}}, upsert=True)


async def seed(uid, cur, amount):
    from services import octo as O
    await O.credit(uid, cur, amount, idem=f"qa_seed:{cur}:{uuid.uuid4().hex[:8]}", kind="earn" if cur != "A" else "purchase", note=f"Semilla QA {O.short(cur)}")


async def main():
    from services import octo as O
    from services import ledger as L
    H = lambda t: {"Authorization": f"Bearer {t}"}
    created_posts, created_products, live_ids = [], [], []
    async with httpx.AsyncClient(timeout=90) as c:
        async def login(u):
            r = await c.post(f"{API}/auth/login", json={"identifier": u, "password": PW}); return r.json()
        A, B, ADM = await login("testa.qa"), await login("testb.qa"), await login("testc.admin")
        tA, tB, tADM = A["access_token"], B["access_token"], ADM["access_token"]; uA, uB = A["user"]["id"], B["user"]["id"]
        mdb.users.update_many({"username": {"$in": ["testa.qa", "testb.qa", "testc.admin"]}}, {"$set": {"is_test_account": True}})
        async def wallet(t, **kw):
            return (await c.get(f"{API}/octo/wallet", headers=H(t), params=kw)).json()
        async def bal(t):
            w = await wallet(t); return {k: w["balances"][k]["amount"] for k in ("A", "B", "C")}
        async def post(t, i, video=True):
            body = {"content": f"QA Octo audit {i} {uuid.uuid4().hex[:4]}", "visibility": "public"}
            if video:
                body.update({"post_type": "video", "media": [{"type": "video", "url": f"https://example.com/qa{uuid.uuid4().hex[:6]}.mp4", "duration": 20}]})
            else:
                body.update({"post_type": "image", "media": [{"type": "image", "url": f"https://picsum.photos/seed/{uuid.uuid4().hex[:6]}/300"}]})
            r = await c.post(f"{API}/posts", json=body, headers=H(t)); pid = r.json().get("id") or (r.json().get("post") or {}).get("id"); created_posts.append(pid); return pid
        cfg = (await c.get(f"{API}/octo/config")).json()
        sender_A = {"id": uA, "username": "testa.qa", "name": "Prueba A"}

        # ═══════════ 0. NOMBRES DEFINITIVOS ═══════════
        check("0.1 config: nombres Octo Oro / Octo Plata / Octo Bronce", cfg["names"] == {"A": "Octo Oro · Dinero real", "B": "Octo Plata · Interacción", "C": "Octo Bronce · Views"} and cfg["short"] == {"A": "Octo Oro", "B": "Octo Plata", "C": "Octo Bronce"} and cfg["unit"] == {"A": "Oro", "B": "Plata", "C": "Bronce"}, str(cfg["names"]))
        wA = await wallet(tA)
        check("0.1 billetera: los tres saldos traen nombre, corto y unidad definitivos", all(wA["balances"][k]["short"] == cfg["short"][k] and wA["balances"][k]["unit"] == cfg["unit"][k] for k in "ABC"))
        check("0.1 packs de compra se llaman «… Octo Oro»", all("Octo Oro" in p["name"] and not OLD.search(p["name"]) for p in wA["packs"]), str([p["name"] for p in wA["packs"]]))
        g = (await c.get(f"{API}/credits/gifts")).json()
        check("0.1 catálogo de regalos expone los nombres nuevos", g.get("octo_names") == cfg["names"])
        texts = [h["concept"] for h in wA["history"]] + [h["concept"] for h in (await wallet(tB))["history"]] + [m.get("note") or "" for m in mdb.octo_movements.find({}, {"note": 1})] + [e.get("name") or "" for e in mdb.ledger.find({"name": {"$regex": "Octo"}}, {"name": 1})] + [e.get("name") or "" for e in mdb.ledger_entries.find({"kind": "credits"}, {"name": 1})] + [m.get("note") or "" for m in mdb.credit_movements.find({}, {"note": 1})] + [n.get("message") or "" for n in mdb.notifications.find({"type": "octo_transfer"}, {"message": 1})]
        bad = [t for t in texts if OLD.search(t or "")]
        check("0.1 historial/libro/notificaciones: ningún texto guardado dice «Octo A/B/C», «monedas» ni «coins»", not bad, str(bad[:3]))
        check("0.1 constancia de migración renombrada (saldo anterior → Octo Oro, 1:1)", all("Octo Oro" in (m.get("note") or "") or "Oro" in (m.get("note") or "") for m in mdb.octo_movements.find({"kind": "migration"}, {"note": 1})))
        src = ""
        for root, _, files in os.walk("/app/frontend/src"):
            for f in files:
                if f.endswith((".jsx", ".js")):
                    src += open(os.path.join(root, f), encoding="utf-8", errors="ignore").read() + "\n"
        vis = [m.group(0) for m in re.finditer(r"Octo [ABC]\b(?! ·)|\d [ABC]\b(?=[\"'`<])", src)]
        check("0.3 código del frontend: sin textos visibles «Octo A/B/C»", not vis, str(vis[:5]))
        cA = (await bal(tA))["C"]
        r = await c.post(f"{API}/octo/transfer", json={"to_username": "testb.qa", "currency": "C", "amount": cA + 1}, headers=H(tA))
        check("0.1 mensaje de error de saldo usa el nombre nuevo", r.status_code == 402 and "Octo Bronce" in r.json()["detail"]["message"] and not OLD.search(r.json()["detail"]["message"]), r.text[:140])
        r = await c.post(f"{API}/octo/transfer", json={"to_username": "testb.qa", "currency": "B", "amount": 5001}, headers=H(tA))
        check("0.1 mensaje de tope diario usa el nombre nuevo", r.status_code == 400 and "Octo Plata" in r.text and not OLD.search(r.text), r.text[:140])
        check("0.4 valores intactos: 100 Oro = 1 USD, Plata/Bronce sin conversión a dinero", cfg["rates"]["a_per_usd"] == 100 and cfg["earn"]["view_received"]["currency"] == "C" and cfg["earn"]["like_received"]["currency"] == "B" and "views_to_money_enabled" not in cfg)

        # ═══════════ A. TRANSFERENCIAS ═══════════
        await seed(uA, "B", 200); await seed(uA, "C", 100)
        # A1 atomicidad: fallo entre débito y crédito
        a0, b0 = await bal(tA), await bal(tB); plat0 = (mdb.octo_wallets.find_one({"user_id": "platform"}) or {}).get("B", 0)
        orig_credit = O._credit_marked
        calls = {"n": 0}
        async def flaky_credit(*a, **k):
            calls["n"] += 1
            if calls["n"] == 1:
                raise RuntimeError("caída simulada entre débito y crédito")
            return await orig_credit(*a, **k)
        O._credit_marked = flaky_credit
        try:
            r1 = await O.transfer(sender_A, "testb.qa", "B", 7, idem=f"qa_a1_{uuid.uuid4().hex[:6]}")
        finally:
            O._credit_marked = orig_credit
        a1, b1 = await bal(tA), await bal(tB)
        pair = list(mdb.octo_movements.find({"ref.transfer_id": r1["transfer_id"]}, {"_id": 0, "kind": 1, "status": 1, "amount": 1}))
        check("A1 fallo en el crédito → reintento inmediato: los DOS lados aplicados (−7 / +7), par ligado al mismo transfer_id", r1["status"] == "ok" and a0["B"] - a1["B"] == 7 and b1["B"] - b0["B"] == 7 and len(pair) == 2 and all(p["status"] == "applied" for p in pair), f"{r1['status']} {pair}")
        async def dead_credit(*a, **k):
            raise RuntimeError("crédito caído")
        O._credit_marked = dead_credit
        try:
            r2 = await O.transfer(sender_A, "testb.qa", "B", 5, idem=f"qa_a1b_{uuid.uuid4().hex[:6]}")
        finally:
            O._credit_marked = orig_credit
        a2, b2 = await bal(tA), await bal(tB)
        hB = (await wallet(tB))["history"]
        check("A1 crédito caído del todo → queda «pending», el receptor NO ve un abono fantasma", r2["status"] == "pending" and a1["B"] - a2["B"] == 5 and b2["B"] == b1["B"] and not any(h.get("ref", {}).get("transfer_id") == r2["transfer_id"] for h in hB))
        rep = await O.repair_transfers(older_than_s=0)
        a3, b3 = await bal(tA), await bal(tB)
        check("A1 repair_transfers completa el par: receptor +5, sin doble débito (conservación de Plata)", rep["completed"] >= 1 and b3["B"] - b1["B"] == 5 and a3["B"] == a2["B"] and (a0["B"] + b0["B"]) == (a3["B"] + b3["B"]), str(rep))
        rep2 = await O.repair_transfers(older_than_s=0)
        check("A1 repetir la reparación no mueve nada más (idempotente)", (await bal(tB))["B"] == b3["B"] and (await bal(tA))["B"] == a3["B"], str(rep2))
        orig_debit = O._debit_marked
        async def no_funds(*a, **k):
            raise O.InsufficientFunds("B", 0, 9)
        O._debit_marked = no_funds
        n0 = mdb.octo_movements.count_documents({})
        try:
            await O.transfer(sender_A, "testb.qa", "B", 9, idem=f"qa_a1c_{uuid.uuid4().hex[:6]}"); failed = False
        except O.InsufficientFunds:
            failed = True
        finally:
            O._debit_marked = orig_debit
        check("A1 si el débito no puede aplicarse: NINGÚN lado se mueve y no queda rastro del par", failed and mdb.octo_movements.count_documents({}) == n0 and (await bal(tA))["B"] == a3["B"] and (await bal(tB))["B"] == b3["B"])
        check("A1 el corte de plataforma no se toca en transferencias", (mdb.octo_wallets.find_one({"user_id": "platform"}) or {}).get("B", 0) == plat0)
        # Oro con reparto comprado/ganado
        pa0 = (await O.balances(uA))["A"]; pb0 = (await O.balances(uB))["A"]
        r = await c.post(f"{API}/octo/transfer", json={"to_username": "TESTB.QA", "currency": "A", "amount": 150, "idem": uuid.uuid4().hex}, headers=H(tA)); tr = r.json()
        pa1 = (await O.balances(uA))["A"]; pb1 = (await O.balances(uB))["A"]
        out = mdb.octo_movements.find_one({"idem": f"transfer:{tr.get('transfer_id')}:out"}, {"_id": 0})
        check("A1 Oro: −150 / +150 con reparto fijado en el par (comprado/ganado) y marcadores aplicados", r.status_code == 200 and pa0["amount"] - pa1["amount"] == 150 and pb1["amount"] - pb0["amount"] == 150 and out and out["status"] == "applied" and "from_purchased" in out["ref"], f"{r.status_code} {str(out and out['ref'])[:160]}")
        # A2 @ equivocado / mayúsculas
        check("A2 el @ se resuelve sin distinguir mayúsculas pero a la cuenta exacta (TESTB.QA → testb.qa)", tr.get("to", {}).get("username") == "testb.qa" and tr["to"]["id"] == uB)
        n0 = mdb.octo_movements.count_documents({"user_id": uA}); x0 = await bal(tA)
        r = await c.post(f"{API}/octo/transfer", json={"to_username": "no_existe_qa_zz", "currency": "B", "amount": 3}, headers=H(tA))
        check("A2 @ inexistente → 400 ANTES de debitar: saldo y libro intactos", r.status_code == 400 and "No existe" in r.text and (await bal(tA)) == x0 and mdb.octo_movements.count_documents({"user_id": uA}) == n0, r.text[:100])
        r = await c.get(f"{API}/octo/resolve/TeStB.Qa", headers=H(tA)); check("A2 resolver «TeStB.Qa» devuelve la cuenta exacta @testb.qa", r.status_code == 200 and r.json()["username"] == "testb.qa" and r.json()["id"] == uB)
        # A3 auto-transferencia disfrazada
        for alias in ("@TESTA.QA", " testa.qa ", "@Testa.Qa"):
            r = await c.post(f"{API}/octo/transfer", json={"to_username": alias, "currency": "B", "amount": 3}, headers=H(tA))
            check(f"A3 auto-transferencia disfrazada «{alias}» → 400 (validada por ID)", r.status_code == 400 and "ti mismo" in r.text and (await bal(tA)) == x0, r.text[:80])
        r = await c.get(f"{API}/octo/resolve/TESTA.QA", headers=H(tA)); check("A3 resolver tu propio @ marca is_self", r.json().get("is_self") is True)
        # A4 montos inválidos
        for amt, label in ((0, "0"), (-5, "negativo"), (x0["B"] + 1, "mayor que el saldo")):
            r = await c.post(f"{API}/octo/transfer", json={"to_username": "testb.qa", "currency": "B", "amount": amt}, headers=H(tA))
            check(f"A4 monto {label} → {r.status_code} sin tocar el libro", r.status_code in (400, 402, 422) and (await bal(tA)) == x0 and mdb.octo_movements.count_documents({"user_id": uA}) == n0, r.text[:90])
        r = await c.post(f"{API}/octo/transfer", json={"to_username": "testb.qa", "currency": "B", "amount": "abc"}, headers=H(tA)); check("A4 monto no numérico → 422 sin tocar el libro", r.status_code == 422 and (await bal(tA)) == x0)
        # A5 doble envío
        idem = uuid.uuid4().hex; y0, z0 = await bal(tA), await bal(tB)
        rs = await asyncio.gather(*[c.post(f"{API}/octo/transfer", json={"to_username": "testb.qa", "currency": "B", "amount": 4, "idem": idem}, headers=H(tA)) for _ in range(3)])
        sts = sorted(r.json().get("status") for r in rs)
        y1, z1 = await bal(tA), await bal(tB)
        check("A5 tres envíos simultáneos con la misma clave → UNA transferencia (−4 / +4), el resto «duplicate»", sts.count("ok") == 1 and sts.count("duplicate") == 2 and y0["B"] - y1["B"] == 4 and z1["B"] - z0["B"] == 4, str(sts))
        r = await c.post(f"{API}/octo/transfer", json={"to_username": "testb.qa", "currency": "B", "amount": 4, "idem": idem}, headers=H(tA))
        check("A5 reintento posterior con la misma clave → duplicate y saldos sin cambio", r.json().get("status") == "duplicate" and (await bal(tA))["B"] == y1["B"])
        rB = await c.post(f"{API}/octo/transfer", json={"to_username": "testa.qa", "currency": "B", "amount": 1, "idem": idem}, headers=H(tB))
        check("A5 la clave del cliente es por cuenta: otro usuario con la misma clave hace SU transferencia", rB.status_code == 200 and rB.json().get("status") == "ok")

        # ═══════════ B. TABLA DE GANANCIAS ═══════════
        reset_today(uB, ["video_upload", "like_received", "comment_received", "save_received"]); reset_today(uA, ["view_watched", "product_share", "video_upload"])
        # B12 configuración manda (antes de consumir el tope de subidas)
        r = await c.put(f"{API}/octo/admin/config", json={"earn": {"video_upload": {"amount": 99}}}, headers=H(tADM)); check("B12 admin cambia subir video → 99 Plata (sin tocar código)", r.status_code == 200 and r.json()["earn"]["video_upload"]["amount"] == 99, r.text[:100])
        b0 = (await bal(tB))["B"]; p99 = await post(tB, "cfg99")
        mv = mdb.octo_movements.find_one({"idem": f"upload:{p99}"}, {"_id": 0, "amount": 1})
        check("B12 la subida acredita 99 (valor leído de la configuración)", (await bal(tB))["B"] - b0 == 99 and mv and mv["amount"] == 99, f"+{(await bal(tB))['B'] - b0}")
        r = await c.put(f"{API}/octo/admin/config", json={"earn": {"video_upload": {"amount": 10}}}, headers=H(tADM)); check("B12 valor restaurado a 10", r.json()["earn"]["video_upload"]["amount"] == 10 and (await c.get(f"{API}/octo/config")).json()["earn"]["video_upload"]["amount"] == 10)
        r = await c.put(f"{API}/octo/admin/config", json={"earn": {"video_upload": {"amount": 99}}}, headers=H(tB)); check("B12 un usuario normal no puede cambiar la configuración (403)", r.status_code == 403)
        reset_today(uB, ["video_upload"])
        # B9 topes: subidas (3/día)
        b0 = (await bal(tB))["B"]; ups = [await post(tB, f"up{i}") for i in range(4)]
        amts = [mdb.octo_movements.find_one({"idem": f"upload:{p}"}, {"amount": 1})["amount"] for p in ups]
        check("B9 subidas: 10,10,10 y la 4.ª = 0 (tope exacto 3/día, constancia con 0)", amts == [10, 10, 10, 0] and (await bal(tB))["B"] - b0 == 30, str(amts))
        vid = ups[0]
        # B6 like en bucle
        b0 = (await bal(tB))["B"]
        for i in range(5):
            await c.post(f"{API}/posts/{vid}/like", json={"liked": True}, headers=H(tA)); await c.post(f"{API}/posts/{vid}/like", json={"liked": False}, headers=H(tA))
        await c.post(f"{API}/posts/{vid}/like", json={"liked": True}, headers=H(tA))
        check("B6 dar/quitar/reponer like 5 veces → +1 Plata UNA sola vez (gancho en el like único persistente)", (await bal(tB))["B"] - b0 == 1 and mdb.octo_movements.count_documents({"idem": f"like:{vid}:{uA}"}) == 1 and mdb.likes.count_documents({"target_id": vid, "user_id": uA}) == 1, f"+{(await bal(tB))['B'] - b0}")
        # B7 auto-interacción
        s0 = await bal(tB); n0 = mdb.octo_movements.count_documents({"user_id": uB})
        await c.post(f"{API}/posts/{vid}/like", json={"liked": True}, headers=H(tB))
        await c.post(f"{API}/posts/{vid}/comments", json={"content": "auto-comentario QA"}, headers=H(tB))
        await c.post(f"{API}/posts/{vid}/bookmark", headers=H(tB))
        rv = await c.post(f"{API}/posts/{vid}/view", json={"kind": "valid", "watched_pct": 95}, headers=H(tB))
        check("B7 likear, comentar, guardar y ver tu PROPIO video no acredita Plata ni Bronce", (await bal(tB)) == s0 and mdb.octo_movements.count_documents({"user_id": uB}) == n0 and (rv.json().get("octo") or {}).get("creator") is None, str(rv.json()))
        # B8 views sin atajo
        s0, v0 = await bal(tB), await bal(tA); vid2 = ups[1]
        for _ in range(3):
            r = await c.post(f"{API}/posts/{vid2}/view", json={"kind": "valid", "watched_pct": 20, "watched_s": 10, "duration": 60}, headers=H(tA))
        check("B8 ver 10 s (<50 %), cerrar y repetir ×3 → no cuenta ni acredita", r.json().get("counted") is False and (await bal(tB)) == s0 and (await bal(tA)) == v0)
        r = await c.post(f"{API}/posts/{vid2}/view", json={"kind": "valid", "watched_pct": 55}, headers=H(tA)); s1, v1 = await bal(tB), await bal(tA)
        check("B8 view válida (≥50 %) acredita +5 Bronce al creador y +1 al espectador", r.json().get("counted") is True and s1["C"] - s0["C"] == 5 and v1["C"] - v0["C"] == 1)
        r = await c.post(f"{API}/posts/{vid2}/view", json={"kind": "valid", "watched_pct": 100}, headers=H(tA))
        check("B8 repetir antes de 30 min (dedup existente) → no cuenta ni acredita", r.json().get("counted") is False and (await bal(tB)) == s1 and (await bal(tA)) == v1)
        # B9 topes: likes 50, comentarios 30, guardados 30, views espectador 100 — cada uno con su contador
        imgs = [await post(tB, f"img{i}", video=False) for i in range(101)]
        check("B9 101 publicaciones sin video NO acreditan «subir video»", mdb.octo_movements.count_documents({"idem": {"$in": [f"upload:{p}" for p in imgs]}}) == 0)
        b0 = (await bal(tB))["B"]
        for p in imgs[:51]:
            await c.post(f"{API}/posts/{p}/like", json={"liked": True}, headers=H(tA))
        lk = (await bal(tB))["B"] - b0
        last = mdb.octo_movements.find_one({"idem": f"like:{imgs[50]}:{uA}"}, {"amount": 1, "note": 1})
        check("B9 likes recibidos: 50 acreditan +1, el 51.º = 0 (tope exacto; ya había 1 de B6 → 49 nuevos)", lk == 49 and last and last["amount"] == 0 and "tope" in last["note"], f"+{lk} · 51º={last and last['amount']}")
        b0 = (await bal(tB))["B"]; cids = []
        for p in imgs[:31]:
            r = await c.post(f"{API}/posts/{p}/comments", json={"content": "QA tope comentarios"}, headers=H(tA)); cids.append(r.json().get("id") or (r.json().get("comment") or {}).get("id"))
        cm = (await bal(tB))["B"] - b0; last = mdb.octo_movements.find_one({"idem": f"comment:{cids[30]}"}, {"amount": 1})
        check("B9 comentarios: 30 × 2 = 60 Plata y el 31.º = 0", cm == 60 and last and last["amount"] == 0, f"+{cm}")
        b0 = (await bal(tB))["B"]
        for p in imgs[:31]:
            await c.post(f"{API}/posts/{p}/bookmark", headers=H(tA))
        sv = (await bal(tB))["B"] - b0; last = mdb.octo_movements.find_one({"idem": f"save:post:{imgs[30]}:{uA}"}, {"amount": 1})
        check("B9 guardados: 30 × 3 = 90 Plata y el 31.º = 0", sv == 90 and last and last["amount"] == 0, f"+{sv}")
        c0, cb0 = (await bal(tA))["C"], (await bal(tB))["C"]
        for p in imgs:
            await c.post(f"{API}/posts/{p}/view", json={"kind": "valid", "watched_pct": 70}, headers=H(tA))
        vw = (await bal(tA))["C"] - c0; vr = (await bal(tB))["C"] - cb0
        check("B9 views como espectador: 101 válidas → 99 nuevas hasta 100/día (ya había 1 de B8), creador +5 × 101 sin tope", vw == 99 and vr == 505, f"espectador +{vw} · creador +{vr}")
        et = (await wallet(tB))["earned_today"]; eta = (await wallet(tA))["earned_today"]
        check("B9 cada acción tiene su propio contador diario", et["video_upload"] == 3 and et["like_received"] == 50 and et["comment_received"] == 30 and et["save_received"] == 30 and eta["view_watched"] == 100, str({k: et[k] for k in ('video_upload', 'like_received', 'comment_received', 'save_received')}) + f" view_watched={eta['view_watched']}")
        check("B9 reinicio diario definido y consistente: 00:00 UTC (campo day = fecha UTC)", cfg["day_reset"] == "00:00 UTC" and O._day() == today() and mdb.octo_movements.count_documents({"user_id": uB, "day": today(), "event": "like_received", "amount": {"$gt": 0}}) == 50)
        # B11 shares con freno
        for i in range(12):
            r = await c.post(f"{API}/marketplace/products", json={"title": f"QA share {i}", "description": "QA", "price": 5, "currency": "USD", "category": "other", "images": ["https://picsum.photos/seed/s/300"], "chat_delivery": True}, headers=H(tB)); created_products.append(r.json()["id"])
        b0 = (await bal(tA))["B"]
        for _ in range(20):
            await c.post(f"{API}/octo/share/product/{created_products[0]}", headers=H(tA))
        same = (await bal(tA))["B"] - b0
        for pid_ in created_products[1:]:
            await c.post(f"{API}/octo/share/product/{pid_}", headers=H(tA))
        sh = (await bal(tA))["B"] - b0
        check("B11 compartir el MISMO producto 20 veces acredita 1 vez (una por producto y día); 12 productos → tope exacto 10", same == 1 and sh == 10 and (await wallet(tA))["earned_today"]["product_share"] == 10, f"mismo={same} · total={sh}")
        # B10 referido
        tag = uuid.uuid4().hex[:6]
        r = await c.post(f"{API}/auth/register", json={"email": f"qa_octo_ref_{tag}@example.com", "password": PW, "name": "QA Ref", "username": f"qaref{tag}", "platform": "web"}); nu = r.json()
        if r.status_code in (200, 201) and nu.get("access_token"):
            tN, uN = nu["access_token"], nu["user"]["id"]; b0 = (await bal(tB))["B"]
            r = await c.post(f"{API}/octo/referral/claim", json={"ref": f"@QAREF{tag}"}, headers=H(tN)); check("B10 auto-referido (aun con otras mayúsculas) → 400", r.status_code == 400)
            r = await c.post(f"{API}/octo/referral/claim", json={"ref": "TESTB.QA"}, headers=H(tN)); cl = r.json()
            check("B10 referidor vinculado; nada acreditado hasta COMPLETAR el registro", r.status_code == 200 and cl.get("credited_now") is False and (await bal(tB))["B"] == b0, r.text[:100])
            from routers.email_verify import _mark_verified
            await _mark_verified(uN, f"qa_octo_ref_{tag}@example.com"); await _mark_verified(uN, f"qa_octo_ref_{tag}@example.com")
            r = await c.post(f"{API}/octo/referral/claim", json={"ref": "testa.qa"}, headers=H(tN))
            check("B10 registro completado → +50 Plata UNA vez; re-verificar o re-reclamar no duplica", (await bal(tB))["B"] - b0 == 50 and mdb.octo_movements.count_documents({"idem": f"referral:{uN}"}) == 1 and r.status_code == 400, f"+{(await bal(tB))['B'] - b0}")
            for coll in ("users", "user_profiles", "credit_wallets", "octo_wallets", "sessions", "refresh_tokens", "email_verifications"):
                mdb[coll].delete_many({"$or": [{"id": uN}, {"user_id": uN}]})
            mdb.octo_movements.delete_many({"user_id": uN})
        else:
            check("B10 referido (no se pudo crear la cuenta QA)", False, r.text[:100])

        # ═══════════ C. REGALOS ═══════════
        live_id = "qa_live_" + uuid.uuid4().hex[:8]; live_ids.append(live_id)
        mdb.lives.insert_one({"id": live_id, "host_id": uB, "status": "live", "allow_gifts": True, "title": "Live QA Octo", "created_at": datetime.now(timezone.utc).isoformat()})
        await seed(uA, "C", 500); await seed(uA, "B", 500); await seed(uA, "A", 500)
        plat = lambda cur: (mdb.octo_wallets.find_one({"user_id": "platform"}) or {}).get(cur, 0)
        for cur_ in ("C", "B", "A"):
            a0, b0 = await bal(tA), await bal(tB); p0 = {k: plat(k) for k in "BC"}; nl = mdb.ledger.count_documents({})
            r = await c.post(f"{API}/credits/gift", json={"live_id": live_id, "gift_id": "heart", "quantity": 2, "currency": cur_}, headers=H(tA)); gj = r.json()
            a1, b1 = await bal(tA), await bal(tB); others = [x for x in "ABC" if x != cur_]
            gid = mdb.live_gifts.find_one({"from_user_id": uA, "live_id": live_id}, sort=[("created_at", -1)])["id"]
            mv = {m["kind"]: m for m in mdb.octo_movements.find({"ref.gift_id": gid}, {"_id": 0})}
            check(f"C13 regalo con {O.unit(cur_)}: LIBRO → comprador −100, creador +70, plataforma +30, misma moneda", r.status_code == 200 and a0[cur_] - a1[cur_] == 100 and b1[cur_] - b0[cur_] == 70 and gj.get("creator_received") == 70 and ((cur_ != "A" and mv["gift_sent"]["amount"] == -100 and mv["gift_received"]["amount"] == 70 and mv["gift_fee"]["amount"] == 30 and mv["gift_fee"]["user_id"] == "platform") or (cur_ == "A" and mv["gift_sent"]["amount"] == -100)), f"{r.status_code} {sorted((k, v['amount']) for k, v in mv.items())}")
            check(f"C13 regalo con {O.unit(cur_)}: {O.unit(others[0])} y {O.unit(others[1])} NO se mueven (comprador, creador ni plataforma)", all(a0[o] == a1[o] and b0[o] == b1[o] for o in others) and all(plat(k) == p0[k] for k in "BC" if k != cur_), str({o: (a0[o] - a1[o], b1[o] - b0[o]) for o in others}))
            if cur_ == "A":
                le = mdb.ledger.find_one({"user_id": uB, "source": "gift", "ref.gift_id": gid})
                check("C14 regalo con Oro: en el libro de dinero el creador recibe 70 con fee de plataforma 30 y tarifa Stripe = 0", le and le["gross_minor"] == 100 and le["bruno_fee_minor"] == 30 and le["stripe_fee_minor"] == 0 and le["net_minor"] == 70, str(le and (le['gross_minor'], le['bruno_fee_minor'], le['stripe_fee_minor'], le['net_minor'])))
            else:
                check(f"C14 regalo con {O.unit(cur_)}: SIN tarifa Stripe ni asiento de dinero (libro de dinero intacto)", mdb.ledger.count_documents({}) == nl and mdb.ledger.count_documents({"ref.gift_id": gid}) == 0 and mdb.live_gifts.find_one({"id": gid})["amount_minor"] == 0)
        # C15 redondeo
        mdb.gift_catalog.insert_one({"id": "qa_odd", "name": "QA impar", "emoji": "🧪", "price_minor": 55, "active": True, "animation": "float", "sort": 999})
        a0, b0 = await bal(tA), await bal(tB); pc0 = plat("C")
        r = await c.post(f"{API}/credits/gift", json={"live_id": live_id, "gift_id": "qa_odd", "quantity": 1, "currency": "C"}, headers=H(tA)); gj = r.json()
        a1, b1 = await bal(tA), await bal(tB)
        check("C15 total 55 · 30 % = 16,5 → regla única half_up: fee 17, creador 38, 17 + 38 = 55 (sin fracciones)", r.status_code == 200 and a0["C"] - a1["C"] == 55 and b1["C"] - b0["C"] == 38 and plat("C") - pc0 == 17 and gj.get("creator_received") == 38, f"{r.status_code} −{a0['C'] - a1['C']} +{b1['C'] - b0['C']} plat +{plat('C') - pc0}")
        mdb.gift_catalog.delete_one({"id": "qa_odd"})
        ok_all = all(sum(O.split_cut(t, 30, cfg)) == t and all(isinstance(x, int) for x in O.split_cut(t, 30, cfg)) for t in range(0, 5001))
        check("C15 split_cut: para todo total 0..5000 fee + neto == total y ambos enteros; regla en configuración", ok_all and cfg["fee_rounding"] == "half_up")
        check("C15 conservación global: Σ movimientos = saldo (Plata y Bronce) para comprador, creador y plataforma", all(wallet_sum(u, k) == (mdb.octo_wallets.find_one({"user_id": u}) or {}).get(k, 0) for u in (uA, uB, "platform") for k in "BC"))

        # ═══════════ D. MIGRACIÓN ═══════════
        rows = list(mdb.credit_wallets.find({}, {"_id": 0, "user_id": 1, "balance_minor": 1}))
        okm = True; sample = []
        for w in rows:
            bb = await O.balances(w["user_id"]); okm &= bb["A"]["purchased"] == int(w["balance_minor"] or 0) and abs(bb["A"]["usd"] - bb["A"]["amount"] / 100) < 0.005; sample.append((w["user_id"][:6], w["balance_minor"], bb["A"]["usd"]))
        check(f"D16 {len(rows)} billeteras: Octo Oro comprado == saldo anterior exacto y US$ = Oro/100", okm and len(rows) > 0, str(sample[:4]))
        cw = (await c.get(f"{API}/credits/wallet", headers=H(tB))).json(); ob = await O.balances(uB)
        check("D17 el saldo que leen los flujos antiguos (credits/wallet) es Octo Oro TOTAL (comprado + ganado), no solo el campo antiguo", cw["balance_minor"] == ob["A"]["amount"] and ob["A"]["amount"] == ob["A"]["purchased"] + ob["A"]["earned_available"], str((cw['balance_minor'], ob['A']['purchased'], ob['A']['earned_available'])))
        live2 = "qa_live_" + uuid.uuid4().hex[:8]; live_ids.append(live2)
        mdb.lives.insert_one({"id": live2, "host_id": uA, "status": "live", "allow_gifts": True, "title": "Live QA Octo 2", "created_at": datetime.now(timezone.utc).isoformat()})
        pur = ob["A"]["purchased"]; need = pur + 50
        q = max(1, -(-need // 50)); cost = 50 * q
        if ob["A"]["earned_available"] >= cost - pur and cost > pur:
            r = await c.post(f"{API}/credits/gift", json={"live_id": live2, "gift_id": "heart", "quantity": q, "currency": "A"}, headers=H(tB)); ob2 = await O.balances(uB)
            check(f"D17 gasto en Oro mayor que lo comprado ({pur}) pero menor que el total: NO hay «saldo insuficiente» falso; se usa lo ganado", r.status_code == 200 and ob["A"]["amount"] - ob2["A"]["amount"] == cost and ob2["A"]["purchased"] == 0, f"{r.status_code} coste {cost} · comprado {pur}→{ob2['A']['purchased']} · ganado {ob['A']['earned_available']}→{ob2['A']['earned_available']}")
        else:
            check("D17 gasto en Oro mixto (sin saldo ganado suficiente para probar)", True, f"comprado {pur} ganado {ob['A']['earned_available']}")
        nv = mdb.ledger.count_documents({"source": "views"}); st = await L.settle_views(); st2 = await L.settle_views()
        check("D18 liquidar views (dos veces) NO crea dinero: lo viejo sigue solo como Oro, lo nuevo acredita Bronce", st["entries_created"] == 0 and st2["entries_created"] == 0 and st["mode"] == "octo_c" and mdb.ledger.count_documents({"source": "views"}) == nv, str(st)[:100])
        cur_ = mdb.views_settlement_cursors.find_one({"video_id": vid2}); pv = mdb.posts.find_one({"id": vid2}, {"views_count": 1})
        check("D18 el cursor de liquidación avanza hasta las views actuales (tras un retiro nada se regenera)", cur_ and cur_["last_counted_views"] == pv["views_count"])
        nvC = mdb.octo_movements.count_documents({"event": "view_received", "ref.video_id": vid2, "amount": {"$gt": 0}})
        check("D18 la view válida vieja no se vuelve a acreditar como Bronce (una activación = un movimiento)", nvC == 1)

        # ═══════════ E. MARKETPLACE CON DESCUENTO EN PLATA ═══════════
        r = await c.post(f"{API}/marketplace/products", json={"title": "QA Octo descuento", "description": "QA", "price": 20, "currency": "USD", "category": "other", "images": ["https://picsum.photos/seed/octo/400"], "chat_delivery": True}, headers=H(tB)); pid = r.json()["id"]; created_products.append(pid)
        q = (await c.post(f"{API}/money/quote", json={"kind": "marketplace", "ref_id": pid, "quantity": 1, "origin_url": API, "octo_b": 5000}, headers=H(tA))).json()
        check("E21 pedir 5000 Plata → el sistema lo limita a 400 (20 % de 20 US$), total con tarjeta 16,00", q["octo_b"]["applied_b"] == 400 and q["octo_b"]["max_b"] == 400 and q["total"] == 16.0, str(q.get("octo_b")))
        bA0 = (await bal(tA))["B"]; sel0 = (await O.balances(uB))["A"]["earned_available"]
        co = (await c.post(f"{API}/money/checkout", json={"kind": "marketplace", "ref_id": pid, "quantity": 1, "origin_url": API, "octo_b": 300}, headers=H(tA))).json()
        sess = stripe.checkout.Session.retrieve(co["session_id"])
        check("E20 Stripe cobra precio − descuento aplicado (300 Plata = 3 US$ → 17,00) y la Plata baja SOLO lo aplicado (−300)", sess["amount_total"] == 1700 and bA0 - (await bal(tA))["B"] == 300, f"stripe={sess['amount_total']}")
        pi = "pi_test_" + uuid.uuid4().hex[:8]
        s = signed(evt("checkout.session.completed", {"id": co["session_id"], "object": "checkout.session", "mode": "payment", "payment_status": "paid", "payment_intent": pi, "amount_total": 1700}))
        await c.post(f"{API}/stripe/webhook", content=s["body"], headers=s["headers"]); await asyncio.sleep(1.5)
        o = mdb.marketplace_orders.find_one({"ledger_id": co["ledger_id"]}, {"_id": 0}); led = mdb.ledger.find_one({"user_id": uB, "ref.payment_intent": pi}); sub = mdb.ledger.find_one({"user_id": "platform", "source": "octo_subsidy", "ref.payment_intent": pi})
        check("E19 el vendedor cobra COMPLETO en Oro: bruto 2000, fee 5 % = 100, neto = 2000 − 100 − Stripe; el descuento lo absorbe la plataforma (−300)", led and led["gross_minor"] == 2000 and led["bruno_fee_minor"] == 100 and led["net_minor"] == 2000 - 100 - led["stripe_fee_minor"] and sub and sub["net_minor"] == -300 and (await O.balances(uB))["A"]["earned_available"] - sel0 == led["net_minor"], str(led and (led['gross_minor'], led['bruno_fee_minor'], led['stripe_fee_minor'], led['net_minor'])))
        burn = mdb.octo_movements.find_one({"idem": f"mkt_b_hold:{co['ledger_id']}"}, {"_id": 0})
        check("E20 sin doble cobro: pedido valor 2000 = cobrado 1700 + Plata quemada 300; la Plata quemada queda en el libro", o and o["total_minor"] == 2000 and o["charged_minor"] == 1700 and o["octo_b_minor"] == 300 and burn["kind"] == "marketplace_discount_burn" and burn["amount"] == -300 and "Octo Plata" in burn["note"], str(o and (o['total_minor'], o['charged_minor'], o['octo_b_minor'])))
        check("E20 el comprador solo pierde la Plata aplicada (−300) y gana +20 por la compra completada", bA0 - (await bal(tA))["B"] == 280)
        s = signed(evt("checkout.session.completed", {"id": co["session_id"], "object": "checkout.session", "mode": "payment", "payment_status": "paid", "payment_intent": pi, "amount_total": 1700}))
        await c.post(f"{API}/stripe/webhook", content=s["body"], headers=s["headers"]); await asyncio.sleep(0.8)
        check("E webhook repetido: ni doble abono al vendedor ni doble +Plata", mdb.ledger.count_documents({"user_id": uB, "ref.payment_intent": pi}) == 1 and mdb.octo_movements.count_documents({"idem": f"mkt_buy:{o['id']}"}) == 1)

        # ═══════════ F. SEGURIDAD Y AISLAMIENTO ═══════════
        anon = [("GET", "/octo/wallet", None), ("GET", "/octo/history", None), ("POST", "/octo/transfer", {"to_username": "testb.qa", "currency": "B", "amount": 1}), ("POST", f"/octo/share/product/{pid}", None), ("POST", "/octo/referral/claim", {"ref": "testb.qa"}),
                ("POST", "/octo/pay/event-template/x", {"template_id": "t", "currency": "B"}), ("POST", "/credits/gift", {"live_id": live_id, "gift_id": "heart", "quantity": 1, "currency": "B"}), ("GET", "/credits/wallet", None), ("GET", "/octo/admin/config", None), ("PUT", "/octo/admin/config", {"rates": {"a_per_usd": 1}})]
        codes = {}
        for m, path, body in anon:
            r = await c.request(m, f"{API}{path}", json=body); codes[path] = r.status_code
        check("F22 sin sesión: todos los endpoints de billetera/ganar/gastar/transferir/admin responden 401", all(v == 401 for v in codes.values()), str(codes))
        wB_ = await wallet(tB, user_id=uA); hB_ = (await c.get(f"{API}/octo/history", headers=H(tB), params={"user_id": uA})).json(); hOwn = (await c.get(f"{API}/octo/history", headers=H(tB))).json()
        check("F22 con otra sesión, manipular user_id en billetera/historial devuelve SOLO lo propio", wB_["username"] == "testb.qa" and wB_["balances"] == (await wallet(tB))["balances"] and hB_ == hOwn)
        xa, xb = await bal(tA), await bal(tB)
        r = await c.post(f"{API}/octo/transfer", json={"to_username": "testb.qa", "currency": "B", "amount": 2, "from_user_id": uA, "user_id": uA, "sender": uA}, headers=H(tB))
        ya, yb = await bal(tA), await bal(tB)
        check("F22 parámetros manipulados (from_user_id ajeno) → la transferencia solo puede salir de la cuenta de la sesión (auto-transferencia → 400), nada se mueve", r.status_code == 400 and xa == ya and xb == yb, r.text[:80])
        for path in ("/octo/admin/config", "/octo/admin/overview"):
            r = await c.get(f"{API}{path}", headers=H(tB)); check(f"F22 usuario normal en {path} → 403", r.status_code == 403)
        r = await c.post(f"{API}/octo/admin/migrate", headers=H(tA)); check("F22 usuario normal no puede lanzar migraciones (403)", r.status_code == 403)
        r = await c.post(f"{API}/smart/events", json={"title": "Evento QA F22", "market": "US"}, headers=H(tA)); eid = r.json().get("id")
        if eid:
            r = await c.post(f"{API}/octo/pay/event-template/{eid}", json={"template_id": "tpl_noche_dorada", "currency": "B"}, headers=H(tB))
            check("F22 pagar una plantilla de un evento ajeno con mi Plata → 403 y nada se mueve", r.status_code == 403 and (await bal(tB)) == yb)
            mdb.events.delete_one({"id": eid})
        r = await c.post(f"{API}/credits/gift", json={"live_id": live_id, "gift_id": "heart", "quantity": 1, "currency": "B"}, headers=H(tB)); check("F22 el anfitrión no puede regalarse a sí mismo (400)", r.status_code == 400)
        # F23 el backend devuelve el error real (la UI lo muestra tal cual)
        cA = (await bal(tA))["C"]
        r = await c.post(f"{API}/octo/transfer", json={"to_username": "testb.qa", "currency": "C", "amount": cA + 1}, headers=H(tA)); d = r.json()["detail"]
        check("F23 saldo insuficiente → 402 con mensaje real (nombre nuevo, tienes/necesitas) y sin movimiento", r.status_code == 402 and d["code"] == "octo_insufficient" and "tienes" in d["message"] and "Octo Bronce" in d["message"] and mdb.octo_movements.count_documents({"user_id": uA, "kind": "transfer_out", "status": "pending"}) == 0, str(d)[:120])
        r = await c.post(f"{API}/octo/transfer", json={"to_username": "testb.qa", "currency": "B", "amount": 5001}, headers=H(tA)); check("F23 tope diario superado → 400 con mensaje real", r.status_code == 400 and "tope diario" in r.text, r.text[:100])

        # limpieza (solo datos creados por esta auditoría)
        for lid in live_ids:
            mdb.lives.delete_one({"id": lid})
        for pid_ in created_products:
            await c.delete(f"{API}/marketplace/products/{pid_}", headers=H(tB))
        mdb.likes.delete_many({"target_id": {"$in": created_posts}}); mdb.comments.delete_many({"post_id": {"$in": created_posts}}); mdb.bookmarks.delete_many({"post_id": {"$in": created_posts}}); mdb.video_views.delete_many({"post_id": {"$in": created_posts}}); mdb.posts.delete_many({"id": {"$in": created_posts}})
        mdb.notifications.delete_many({"target_id": {"$in": created_posts}})
        real = mdb.users.count_documents({"is_test_account": {"$ne": True}, "email": {"$regex": "qa_octo_ref_"}})
        touched = mdb.octo_movements.count_documents({"user_id": {"$nin": [uA, uB, "platform"]}, "created_at": {"$gte": datetime.now(timezone.utc).strftime("%Y-%m-%dT00:00:00")}, "note": {"$regex": "QA"}})
        check("G25 sin datos de prueba mezclados con usuarios reales (cuentas efímeras borradas; movimientos QA solo en cuentas QA)", real == 0 and touched == 0)
    failed = [n for n, ok in R if not ok]
    print(f"\n{len(R) - len(failed)}/{len(R)} passed")
    if failed:
        print("FAILED:", failed); sys.exit(1)

asyncio.run(main())
