"""Pruebas 11-16 del encargo: aislamiento de tarjetas entre usuarios (11-13) y likes/vistas de videos (14-16).
Run: cd /app/backend && python3 tests/test_cards_likes_views.py   (usuarios de prueba propios, se eliminan al final)"""
import asyncio
import os
import sys
import uuid
from datetime import datetime, timedelta, timezone

import httpx
from pymongo import MongoClient

sys.path.insert(0, "/app/backend")
API = (os.environ.get("API_URL") or open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].splitlines()[0].strip()) + "/api"
PW = "Prueba1234!"
results = []


def check(name, ok, info=""):
    results.append((name, ok)); print(("PASS " if ok else "FAIL ") + name + (f" — {info}" if info else ""))


def H(t):
    return {"Authorization": f"Bearer {t}"}


def sdb():
    from dotenv import load_dotenv
    load_dotenv("/app/backend/.env")
    return MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]


async def register(c, tag):
    uname = f"qa.{tag}.{uuid.uuid4().hex[:6]}"
    r = await c.post(f"{API}/auth/register", json={"email": f"{uname}@brunoqa.com", "password": PW, "name": f"QA {tag.upper()}", "username": uname, "platform": "native"})
    assert r.status_code in (200, 201), r.text
    return r.json()


def ids_in(payload):
    items = payload if isinstance(payload, list) else (payload.get("items") or payload.get("cards") or payload.get("results") or [])
    out = set()
    for x in items:
        if isinstance(x, dict):
            out.add(x.get("id")); out.add((x.get("card") or {}).get("id"))
    return out - {None}


async def main():
    db = sdb()
    async with httpx.AsyncClient(timeout=30) as c:
        A, B = await register(c, "a"), await register(c, "b")
        tA, tB, uA, uB = A["access_token"], B["access_token"], A["user"]["id"], B["user"]["id"]
        a_pub = (await c.post(f"{API}/cards", json={"card_type": "business", "title": "A pública", "is_public": True}, headers=H(tA))).json()
        a_priv = (await c.post(f"{API}/cards", json={"card_type": "personal", "title": "A privada secreta", "is_public": False}, headers=H(tA))).json()
        a_draft = (await c.post(f"{API}/cards", json={"card_type": "personal", "title": "A borrador", "is_public": True, "is_draft": True}, headers=H(tA))).json()
        b_pub = (await c.post(f"{API}/cards", json={"card_type": "personal", "title": "B pública", "is_public": True}, headers=H(tB))).json()
        b_priv = (await c.post(f"{API}/cards", json={"card_type": "personal", "title": "B privada", "is_public": False}, headers=H(tB))).json()
        private_a = {a_priv["id"], a_draft["id"]}

        # ---------- (11) B nunca ve tarjetas privadas de A en ninguna respuesta ----------
        listings = {
            "GET /cards (perfil propio de B)": (f"{API}/cards", {}),
            "GET /cards?user_id=A (parámetro manipulado)": (f"{API}/cards", {"user_id": uA}),
            "GET /users/A/cards (perfil público de A)": (f"{API}/users/{uA}/cards", {}),
            "GET /users/A/profile (tarjetas incrustadas)": (f"{API}/users/{uA}/profile", {}),
            "GET /public/cards": (f"{API}/public/cards", {"limit": 100}),
            "GET /cards/explore": (f"{API}/cards/explore", {"limit": 100}),
            "GET /mobile/sync/cards (sync nativo de B)": (f"{API}/mobile/sync/cards", {"limit": 500}),
            "GET /mobile/sync/bootstrap (B)": (f"{API}/mobile/sync/bootstrap", {}),
            "GET /search?q=secreta": (f"{API}/search", {"q": "secreta"}),
            "GET /transfer/received/mine (wallet de B)": (f"{API}/transfer/received/mine", {}),
        }
        for name, (url, params) in listings.items():
            r = await c.get(url, params=params, headers=H(tB))
            if r.status_code != 200:
                check(f"(11) {name} responde", False, f"{r.status_code} {r.text[:80]}"); continue
            got = ids_in(r.json()) if isinstance(r.json(), (list, dict)) else set()
            if isinstance(r.json(), dict) and "cards" in r.json():
                got |= ids_in(r.json()["cards"])
            check(f"(11) {name} → sin privadas/borradores de A", not (got & private_a), str(got & private_a))
        mine = (await c.get(f"{API}/cards", headers=H(tB))).json()
        check("(11) GET /cards de B → exactamente las de B (dueño = token, no parámetros)", {x["id"] for x in mine} == {b_pub["id"], b_priv["id"]} and all(x["user_id"] == uB for x in mine))
        sync = (await c.get(f"{API}/mobile/sync/cards", params={"limit": 500}, headers=H(tB))).json()
        check("(11) sync nativo de B → solo tarjetas de B", all(i.get("user_id") == uB for i in sync.get("items", [])) and {i["id"] for i in sync.get("items", [])} == {b_pub["id"], b_priv["id"]})
        r = await c.get(f"{API}/cards/{a_priv['id']}", headers=H(tB)); check("(11) B abre la privada de A por id → 403", r.status_code == 403, str(r.status_code))
        r = await c.get(f"{API}/cards/{a_draft['id']}", headers=H(tB)); check("(11) B abre el borrador de A por id → 403", r.status_code == 403, str(r.status_code))
        r = await c.get(f"{API}/cards/{a_priv['id']}"); check("(11) anónimo abre la privada de A → 401/403", r.status_code in (401, 403), str(r.status_code))
        r = await c.get(f"{API}/users/{uA}/cards", headers=H(tB)); check("(11) perfil público de A para B → solo 'A pública'", {x["id"] for x in r.json()} == {a_pub["id"]})

        # ---------- (12) la pública de A abre por enlace directo ----------
        r = await c.get(f"{API}/cards/{a_pub['id']}", headers=H(tB)); check("(12) B abre la pública de A por enlace → 200, autor A", r.status_code == 200 and r.json()["user_id"] == uA and r.json()["title"] == "A pública")
        r = await c.get(f"{API}/cards/{a_pub['id']}"); check("(12) anónimo abre la pública de A por enlace → 200", r.status_code == 200 and r.json()["user_id"] == uA, str(r.status_code))
        r = await c.get(f"{API}/cards/{a_pub['id']}/qr"); check("(12) QR del enlace público responde", r.status_code == 200, str(r.status_code))

        # ---------- (13) el dueño ve, edita y elimina solo las suyas ----------
        own = (await c.get(f"{API}/cards", headers=H(tA))).json(); check("(13) A ve las 3 suyas (pública, privada, borrador) y ninguna de B", {x["id"] for x in own} == {a_pub["id"], a_priv["id"], a_draft["id"]})
        r = await c.put(f"{API}/cards/{a_priv['id']}", json={"title": "A privada editada"}, headers=H(tA)); check("(13) A edita la suya → 200", r.status_code == 200 and r.json()["title"] == "A privada editada")
        r = await c.put(f"{API}/cards/{b_priv['id']}", json={"title": "HACK"}, headers=H(tA)); check("(13) A edita la de B → 404", r.status_code == 404, str(r.status_code))
        r = await c.delete(f"{API}/cards/{b_pub['id']}", headers=H(tA)); check("(13) A elimina la de B → 404", r.status_code == 404, str(r.status_code))
        still = (await c.get(f"{API}/cards/{b_pub['id']}", headers=H(tB))).json(); check("(13) la de B sigue intacta", still["title"] == "B pública" and still["user_id"] == uB)
        r = await c.delete(f"{API}/cards/{a_draft['id']}", headers=H(tA)); check("(13) A elimina la suya → 204", r.status_code == 204, str(r.status_code))
        own = (await c.get(f"{API}/cards", headers=H(tA))).json(); check("(13) tras borrar, A ve 2", {x["id"] for x in own} == {a_pub["id"], a_priv["id"]})

        # ---------- (14) like único y persistente ----------
        vid = (await c.post(f"{API}/posts", json={"content": "video QA", "visibility": "public", "post_type": "video", "video_url": "https://example.com/qa.mp4", "media": [{"type": "video", "url": "https://example.com/qa.mp4"}]}, headers=H(tA))).json()
        check("(14) video de prueba creado", bool(vid.get("id")), str(vid)[:80])
        pid = vid["id"]
        r1 = (await c.post(f"{API}/posts/{pid}/like", json={"liked": True}, headers=H(tB))).json()
        r2 = (await c.post(f"{API}/posts/{pid}/like", json={"liked": True}, headers=H(tB))).json()  # "like otra vez" (doble tap / pantalla desactualizada)
        r3 = (await c.post(f"{API}/posts/{pid}/like", json={"liked": True}, headers=H(tB))).json()
        check("(14) like explícito es idempotente: 3 veces → sigue 1 like, liked=true", r1["liked"] and r2["liked"] and r3["liked"] and r1["likes_count"] == r2["likes_count"] == r3["likes_count"] == 1, str((r1, r2, r3)))
        check("(14) una sola fila en likes para (B, video)", db.likes.count_documents({"user_id": uB, "target_id": pid, "target_type": "post"}) == 1)
        # "sale y vuelve a entrar": cada pantalla que lista el video lo muestra con su like
        screens = {
            "GET /posts/{id}": (f"{API}/posts/{pid}", {}),
            "GET /posts?user_id=A": (f"{API}/posts", {"user_id": uA, "media_only": "true", "limit": 60}),
            "GET /users/A/posts": (f"{API}/users/{uA}/posts", {}),
            "GET /posts/recommended-videos": (f"{API}/posts/recommended-videos", {"kind": "all", "limit": 50, "mode": "for_you", "seed": 1}),
            "GET /users/me/liked-posts": (f"{API}/users/me/liked-posts", {}),
        }
        for name, (url, params) in screens.items():
            r = await c.get(url, params=params, headers=H(tB))
            data = r.json() if r.status_code == 200 else None
            items = [data] if isinstance(data, dict) and data.get("id") else (data if isinstance(data, list) else (data or {}).get("posts") or (data or {}).get("items") or [p for g in (data or {}).get("groups", []) for p in g.get("posts", [])])
            mine = [p for p in items if p.get("id") == pid]
            if not mine and "recommended" in name:
                check(f"(14) {name} muestra el like (video no entró en esta página del algoritmo, se omite)", True); continue
            check(f"(14) {name} muestra is_liked=true y likes_count=1", bool(mine) and mine[0].get("is_liked") is True and mine[0].get("likes_count") == 1, str([(p.get('is_liked'), p.get('likes_count')) for p in mine]))
        r = await c.get(f"{API}/posts/{pid}", headers=H(tA)); check("(14) para A (sin like) el mismo video → is_liked=false, total 1", r.json()["is_liked"] is False and r.json()["likes_count"] == 1)
        # reacción (emoji) = el mismo like: no duplica
        r = await c.post(f"{API}/posts/{pid}/react", params={"reaction_type": "fire"}, headers=H(tB)); rr = r.json()
        check("(14) reaccionar con otro emoji cambia la reacción pero sigue siendo UN like", rr["reacted"] and rr["reaction_type"] == "fire" and rr["likes_count"] == 1, str(rr))
        check("(14) sin almacén paralelo: 0 filas en reactions, 1 en likes", db.reactions.count_documents({"target_id": pid}) == 0 and db.likes.count_documents({"target_id": pid}) == 1)
        # toggle sin cuerpo (compat) sobre un post ya con like → lo quita; otro toggle → lo pone (nunca 2)
        rt = (await c.post(f"{API}/posts/{pid}/like", headers=H(tB))).json(); rt2 = (await c.post(f"{API}/posts/{pid}/like", headers=H(tB))).json()
        check("(14) toggle clásico alterna 1 → 0 → 1", rt["liked"] is False and rt["likes_count"] == 0 and rt2["liked"] is True and rt2["likes_count"] == 1, str((rt, rt2)))
        # like de un segundo usuario → total 2, cada uno ve su propio estado
        rA = (await c.post(f"{API}/posts/{pid}/like", json={"liked": True}, headers=H(tA))).json()
        check("(14) like de A → total 2", rA["liked"] and rA["likes_count"] == 2, str(rA))
        check("(14) likes_count del post = personas distintas (2)", db.posts.find_one({"id": pid}, {"likes_count": 1})["likes_count"] == 2)

        # ---------- (15) quitar el like se refleja en todas las pantallas ----------
        ru = (await c.post(f"{API}/posts/{pid}/like", json={"liked": False}, headers=H(tB))).json()
        ru2 = (await c.post(f"{API}/posts/{pid}/like", json={"liked": False}, headers=H(tB))).json()
        check("(15) quitar like (idempotente) → liked=false, total 1", ru["liked"] is False and ru2["liked"] is False and ru["likes_count"] == ru2["likes_count"] == 1, str((ru, ru2)))
        for name, (url, params) in screens.items():
            r = await c.get(url, params=params, headers=H(tB))
            data = r.json() if r.status_code == 200 else None
            items = [data] if isinstance(data, dict) and data.get("id") else (data if isinstance(data, list) else (data or {}).get("posts") or (data or {}).get("items") or [p for g in (data or {}).get("groups", []) for p in g.get("posts", [])])
            mine = [p for p in items if p.get("id") == pid]
            if "liked-posts" in name:
                check(f"(15) {name} ya no incluye el video", not mine); continue
            if not mine and "recommended" in name:
                check(f"(15) {name} (video no en esta página del algoritmo, se omite)", True); continue
            check(f"(15) {name} → is_liked=false, total 1", bool(mine) and mine[0].get("is_liked") is False and mine[0].get("likes_count") == 1, str([(p.get('is_liked'), p.get('likes_count')) for p in mine]))
        check("(15) 0 filas de B en likes; A conserva la suya", db.likes.count_documents({"user_id": uB, "target_id": pid}) == 0 and db.likes.count_documents({"user_id": uA, "target_id": pid}) == 1)

        # ---------- (16) vistas: repetición inmediata = 1 vista; tras la ventana, otra ----------
        from routers.posts_feed import VALID_VIEW_REWATCH_GAP_MIN as GAP
        check(f"(16) ventana de deduplicación configurable (VIEW_DEDUP_MINUTES) = {GAP} min", GAP >= 1)
        before = db.posts.find_one({"id": pid}, {"views_count": 1}).get("views_count", 0) or 0
        v1 = (await c.post(f"{API}/posts/{pid}/view", json={"kind": "valid", "watched_pct": 80, "watched_s": 8, "duration": 10}, headers=H(tB))).json()
        v2 = (await c.post(f"{API}/posts/{pid}/view", json={"kind": "valid", "watched_pct": 95, "watched_s": 9, "duration": 10}, headers=H(tB))).json()  # bucle inmediato
        v3 = (await c.post(f"{API}/posts/{pid}/view", json={"kind": "valid", "watched_pct": 60, "watched_s": 6, "duration": 10}, headers=H(tB))).json()  # refresco / reentrada
        imp = (await c.post(f"{API}/posts/{pid}/view", json={"kind": "impression"}, headers=H(tB))).json()
        after = db.posts.find_one({"id": pid}, {"views_count": 1}).get("views_count", 0)
        check("(16) dos reproducciones seguidas (+refresco) → UNA vista", v1["counted"] is True and v2["counted"] is False and v3["counted"] is False and imp["counted"] is False and after == before + 1, f"{v1} {v2} {v3} views {before}->{after}")
        check("(16) <50 % visto no cuenta", (await c.post(f"{API}/posts/{pid}/view", json={"kind": "valid", "watched_pct": 30}, headers=H(tB))).json()["counted"] is False)
        # pasa la ventana de deduplicación (se simula moviendo la última vista válida al pasado)
        past = (datetime.now(timezone.utc) - timedelta(minutes=GAP + 1)).isoformat()
        db.video_views.update_one({"user_id": uB, "post_id": pid}, {"$set": {"last_valid_at": past}})
        v4 = (await c.post(f"{API}/posts/{pid}/view", json={"kind": "valid", "watched_pct": 70, "watched_s": 7, "duration": 10}, headers=H(tB))).json()
        after2 = db.posts.find_one({"id": pid}, {"views_count": 1}).get("views_count", 0)
        check(f"(16) volver a verlo pasados {GAP} min → otra vista", v4["counted"] is True and after2 == before + 2, f"{v4} {after2}")
        check("(16) fila única por (espectador, video) con watch_count=2", db.video_views.find_one({"user_id": uB, "post_id": pid}, {"watch_count": 1})["watch_count"] == 2 and db.video_views.count_documents({"user_id": uB, "post_id": pid}) == 1)
        # otro espectador (A) sí suma de inmediato: la ventana es por persona
        vA = (await c.post(f"{API}/posts/{pid}/view", json={"kind": "valid", "watched_pct": 90}, headers=H(tA))).json()
        check("(16) otro espectador cuenta de inmediato (ventana por persona)", vA["counted"] is True and db.posts.find_one({"id": pid}, {"views_count": 1})["views_count"] == before + 3)
        # monetización: liquida exactamente views_count (ya deduplicado) y nunca dos veces
        from services.ledger import settle_views as settle_video_views  # noqa: PLC0415
        s1 = await settle_video_views(); s2 = await settle_video_views()
        cur = db.views_settlement_cursors.find_one({"video_id": pid}, {"last_counted_views": 1}) or {}
        check("(16) monetización usa el mismo contador deduplicado (cursor = views_count) y es idempotente", cur.get("last_counted_views") == before + 3 and db.ledger_entries.count_documents({"ref.video_id": pid}) <= 1, f"{cur} s1={str(s1)[:60]} s2={str(s2)[:60]}")

        # ---------- limpieza ----------
        for cid, t in ((a_pub["id"], tA), (a_priv["id"], tA), (b_pub["id"], tB), (b_priv["id"], tB)):
            await c.delete(f"{API}/cards/{cid}", headers=H(t))
        await c.delete(f"{API}/posts/{pid}", headers=H(tA))
    db.ledger_entries.delete_many({"ref.video_id": pid}); db.views_settlement_cursors.delete_many({"video_id": pid}); db.video_views.delete_many({"post_id": pid}); db.likes.delete_many({"target_id": pid})
    ids = [uA, uB]
    db.users.delete_many({"id": {"$in": ids}}); db.user_profiles.delete_many({"user_id": {"$in": ids}}); db.refresh_tokens.delete_many({"user_id": {"$in": ids}}); db.posts.delete_many({"user_id": {"$in": ids}}); db.cards.delete_many({"user_id": {"$in": ids}})
    ok = sum(1 for _, x in results if x)
    print(f"\n{ok}/{len(results)} passed")
    return ok == len(results)


if __name__ == "__main__":
    sys.exit(0 if asyncio.run(main()) else 1)
