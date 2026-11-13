"""Propiedad y aislamiento entre cuentas (tarjetas, posts, series, productos, álbumes, wallet, sesión/cookie).
Run: cd /app/backend && python3 tests/test_ownership_isolation.py"""
import asyncio, os, sys, uuid
import httpx
from jose import jwt

sys.path.insert(0, "/app/backend")
API = (os.environ.get("API_URL") or open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].splitlines()[0].strip()) + "/api"
PW = "Prueba1234!"
SECRET = None
for line in open("/app/backend/.env"):
    if line.startswith("SECRET_KEY="):
        SECRET = line.split("=", 1)[1].strip().strip('"').strip("'")
results = []


def check(name, ok, info=""):
    results.append((name, ok)); print(("PASS " if ok else "FAIL ") + name + (f" — {info}" if info else ""))


def H(t):
    return {"Authorization": f"Bearer {t}"}


async def register(c, tag):
    uname = f"iso.{tag}.{uuid.uuid4().hex[:6]}"
    r = await c.post(f"{API}/auth/register", json={"email": f"{uname}@brunoqa.com", "password": PW, "name": f"Iso {tag.upper()}", "role": "personal", "username": uname, "platform": "native"})
    assert r.status_code in (200, 201), r.text
    d = r.json(); d["username"] = uname
    return d


async def main():
    async with httpx.AsyncClient(timeout=30) as c:
        A, B = await register(c, "a"), await register(c, "b")
        tA, tB, uA, uB = A["access_token"], B["access_token"], A["user"]["id"], B["user"]["id"]

        # ---------- A crea contenido ----------
        pub = (await c.post(f"{API}/cards", json={"card_type": "personal", "title": "Pública de A", "is_public": True}, headers=H(tA))).json()
        priv = (await c.post(f"{API}/cards", json={"card_type": "business", "title": "Privada de A", "is_public": False}, headers=H(tA))).json()
        draft = (await c.post(f"{API}/cards", json={"card_type": "personal", "title": "Borrador de A", "is_public": True, "is_draft": True}, headers=H(tA))).json()
        check("cards created with owner = A", all(x.get("user_id") == uA for x in (pub, priv, draft)))
        post_pub = (await c.post(f"{API}/posts", json={"content": "post público de A", "visibility": "public"}, headers=H(tA))).json()
        post_priv = (await c.post(f"{API}/posts", json={"content": "post privado de A", "visibility": "private"}, headers=H(tA))).json()
        check("posts created with owner = A", post_pub.get("user_id") == uA and post_priv.get("user_id") == uA, str(post_priv)[:120])
        r = await c.post(f"{API}/series", json={"title": "Serie privada A", "visibility": "private"}, headers=H(tA)); series = r.json() if r.status_code < 300 else {}
        r = await c.post(f"{API}/marketplace/products", json={"title": "Producto A", "description": "x", "price": 10, "category": "otros"}, headers=H(tA)); product = r.json() if r.status_code < 300 else {}
        r = await c.post(f"{API}/albums", json={"name": "Álbum A"}, headers=H(tA)); album = r.json() if r.status_code < 300 else {}
        bcard = (await c.post(f"{API}/cards", json={"card_type": "personal", "title": "Tarjeta de B", "is_public": True}, headers=H(tB))).json()

        # ---------- 1. Perfil propio: solo lo mío ----------
        mine_b = (await c.get(f"{API}/cards", headers=H(tB))).json()
        check("B /cards → only B's cards", [x["id"] for x in mine_b] == [bcard["id"]], str([x["title"] for x in mine_b]))
        mine_a = (await c.get(f"{API}/cards", headers=H(tA))).json()
        check("A /cards → A sees public+private+draft, none of B", {x["id"] for x in mine_a} == {pub["id"], priv["id"], draft["id"]})
        r = await c.get(f"{API}/cards", params={"user_id": uA}, headers=H(tB)); ids = {x["id"] for x in r.json()}
        check("B /cards?user_id=A → A's PUBLIC cards only (not B's, not private/draft)", ids == {pub["id"]} and all(x["user_id"] == uA for x in r.json()), str(ids))
        r = await c.get(f"{API}/users/{uA}/cards", headers=H(tB)); ids = {x["id"] for x in r.json()}
        check("B /users/A/cards → A's public cards only", ids == {pub["id"]}, str(ids))
        r = await c.get(f"{API}/users/{uA}/cards"); ids = {x["id"] for x in r.json()}
        check("anon /users/A/cards → A's public cards only", r.status_code == 200 and ids == {pub["id"]}, str(ids))
        r = await c.get(f"{API}/users/{uA}/cards", headers=H(tA)); ids = {x["id"] for x in r.json()}
        check("A /users/A/cards → owner sees all (incl. private + draft)", ids == {pub["id"], priv["id"], draft["id"]})
        r = await c.get(f"{API}/users/{uB}/posts", headers=H(tB)); check("B /users/B/posts → none of A's posts", all(p["user_id"] == uB for p in r.json()))
        r = await c.get(f"{API}/users/{uA}/posts", headers=H(tB)); ids = {p["id"] for p in r.json()}
        check("B /users/A/posts → only A's public posts", post_pub["id"] in ids and post_priv["id"] not in ids)

        # ---------- 2. Cookie de sesión web (el bug original: perfil ajeno con cookie del visitante) ----------
        async with httpx.AsyncClient(timeout=30) as web:
            r = await web.post(f"{API}/auth/login", json={"identifier": B["username"], "password": PW, "platform": "web"})
            check("web login B sets httpOnly session cookie", r.status_code == 200 and "bruno_session" in web.cookies, str(r.status_code))
            r = await web.get(f"{API}/cards", params={"user_id": uA})  # sin Authorization: solo cookie de B (como hacía el frontend)
            ids = {x["id"] for x in r.json()} if r.status_code == 200 else set()
            check("cookie-only GET /cards?user_id=A → A's public cards, NEVER B's own cards", r.status_code == 200 and ids == {pub["id"]} and bcard["id"] not in ids, f"{r.status_code} {ids}")
            r = await web.get(f"{API}/users/{uA}/cards"); ids = {x["id"] for x in r.json()}
            check("cookie-only GET /users/A/cards → A's public cards", ids == {pub["id"]})
            # cambio de cuenta en el mismo navegador: la cookie pasa a A y /cards ya no devuelve nada de B
            r = await web.post(f"{API}/auth/login", json={"identifier": A["username"], "password": PW, "platform": "web"})
            r = await web.get(f"{API}/cards"); ids = {x["id"] for x in r.json()}
            check("after switching cookie session to A, cookie-only /cards → A's cards only", ids == {pub["id"], priv["id"], draft["id"]} and bcard["id"] not in ids, str(ids))
            r = await web.post(f"{API}/auth/logout", headers={"Origin": API.rsplit("/api", 1)[0]})
            r = await web.get(f"{API}/cards"); check("after logout, cookie-only /cards → 401", r.status_code == 401, str(r.status_code))

        # ---------- 3. Lectura de contenido ajeno ----------
        r = await c.get(f"{API}/cards/{priv['id']}", headers=H(tB)); check("B GET A's private card → 403", r.status_code == 403, str(r.status_code))
        r = await c.get(f"{API}/cards/{draft['id']}", headers=H(tB)); check("B GET A's draft card → 403", r.status_code == 403, str(r.status_code))
        r = await c.get(f"{API}/cards/{pub['id']}", headers=H(tB)); check("B GET A's public card → 200 with author A", r.status_code == 200 and r.json()["user_id"] == uA)
        r = await c.get(f"{API}/posts/{post_priv['id']}", headers=H(tB)); check("B GET A's private post → 403", r.status_code == 403, str(r.status_code))
        r = await c.get(f"{API}/posts/{post_priv['id']}"); check("anon GET A's private post → 403", r.status_code == 403, str(r.status_code))
        r = await c.get(f"{API}/posts/{post_priv['id']}", headers=H(tA)); check("A GET own private post → 200", r.status_code == 200)
        r = await c.get(f"{API}/posts/{post_pub['id']}", headers=H(tB)); check("B GET A's public post → 200, author A", r.status_code == 200 and r.json()["user_id"] == uA)
        if series:
            r = await c.get(f"{API}/series/{series['id']}", headers=H(tB)); check("B GET A's private series → 404", r.status_code == 404, str(r.status_code))
        if album:
            r = await c.get(f"{API}/albums/{album['id']}", headers=H(tB)); check("B GET A's album → 404", r.status_code == 404, str(r.status_code))
            r = await c.get(f"{API}/albums", headers=H(tB)); check("B /albums → none of A's", all(a["user_id"] == uB for a in r.json()))
        r = await c.get(f"{API}/users/{uA}/profile", headers=H(tB)); check("public profile hides email from others", r.status_code == 200 and not r.json().get("email"))
        r = await c.get(f"{API}/users/{uA}/profile", headers=H(tA)); check("public profile shows email to owner", r.json().get("email") == A["user"]["email"])
        r = await c.get(f"{API}/users/search", params={"q": "Iso A"}, headers=H(tB)); check("user search never returns emails", r.status_code == 200 and all(not u.get("email") for u in r.json()), str(r.json())[:120])

        # ---------- 4. Edición / borrado ajeno rechazado ----------
        r = await c.put(f"{API}/cards/{pub['id']}", json={"title": "HACKED"}, headers=H(tB)); check("B PUT A's card → 404", r.status_code == 404, str(r.status_code))
        r = await c.delete(f"{API}/cards/{pub['id']}", headers=H(tB)); check("B DELETE A's card → 404", r.status_code == 404, str(r.status_code))
        r = await c.put(f"{API}/cards/reorder", json={"card_ids": [pub["id"], bcard["id"]]}, headers=H(tB))
        still = (await c.get(f"{API}/cards/{pub['id']}", headers=H(tA))).json(); check("B reorder cannot touch A's card", still.get("sort_order") is None or still["user_id"] == uA)
        r = await c.put(f"{API}/posts/{post_pub['id']}", json={"content": "HACKED"}, headers=H(tB)); check("B PUT A's post → 403", r.status_code == 403, str(r.status_code))
        r = await c.delete(f"{API}/posts/{post_pub['id']}", headers=H(tB)); check("B DELETE A's post → 404", r.status_code == 404, str(r.status_code))
        if series:
            r = await c.put(f"{API}/series/{series['id']}", json={"title": "HACKED"}, headers=H(tB)); check("B PUT A's series → 404", r.status_code == 404)
            r = await c.delete(f"{API}/series/{series['id']}", headers=H(tB)); check("B DELETE A's series → 404", r.status_code == 404)
        if product:
            r = await c.put(f"{API}/marketplace/products/{product['id']}", json={"title": "HACKED"}, headers=H(tB)); check("B PUT A's product → 403", r.status_code == 403, str(r.status_code))
            r = await c.delete(f"{API}/marketplace/products/{product['id']}", headers=H(tB)); check("B DELETE A's product → 403", r.status_code == 403, str(r.status_code))
        if album:
            r = await c.put(f"{API}/albums/{album['id']}", json={"name": "HACKED"}, headers=H(tB)); check("B PUT A's album → 404", r.status_code == 404)
            r = await c.delete(f"{API}/albums/{album['id']}", headers=H(tB)); check("B DELETE A's album → 404", r.status_code == 404)
        r = await c.get(f"{API}/cards/{pub['id']}", headers=H(tA)); check("A's card intact after B's attempts", r.json()["title"] == "Pública de A" and r.json()["user_id"] == uA)
        r = await c.get(f"{API}/posts/{post_pub['id']}", headers=H(tA)); check("A's post intact after B's attempts", r.json()["content"] == "post público de A")

        # ---------- 5. Guardar / compartir no transfiere la propiedad ----------
        r = await c.post(f"{API}/cards/{pub['id']}/save", headers=H(tB)); check("B saves A's card to wallet", r.status_code == 200 and r.json().get("saved"))
        r = await c.get(f"{API}/transfer/received/mine", headers=H(tB)); rec = r.json()
        check("wallet keeps original author (sender = A, user_id = A)", any(x["id"] == pub["id"] and x["user_id"] == uA and x["sender"]["id"] == uA for x in rec), str([(x["id"], x.get("user_id")) for x in rec]))
        mine_b = (await c.get(f"{API}/cards", headers=H(tB))).json(); check("saved card does NOT appear as B's own card", all(x["id"] != pub["id"] for x in mine_b))
        r = await c.post(f"{API}/cards/{pub['id']}/transfer-token", headers=H(tA)); tok = r.json().get("token")
        r = await c.post(f"{API}/transfer/{tok}/accept", headers=H(tB)); check("B accepts A's transfer link", r.status_code == 200, r.text[:80])
        owner = (await c.get(f"{API}/cards/{pub['id']}", headers=H(tA))).json()["user_id"]; check("after transfer, card owner still A", owner == uA)
        r = await c.post(f"{API}/posts/{post_pub['id']}/bookmark", headers=H(tB))
        r = await c.get(f"{API}/users/{uB}/posts", headers=H(tB)); check("bookmarking A's post does not make it B's post", all(p["id"] != post_pub["id"] for p in r.json()))
        r = await c.post(f"{API}/cards/{priv['id']}/transfer-token", headers=H(tB)); check("B cannot create transfer link for A's card", r.status_code == 404)

        # ---------- 6. Identidad del token: uid inmutable manda sobre el correo ----------
        if SECRET:
            forged = jwt.encode({"sub": A["user"]["email"], "uid": uB, "iat": 4102444800 - 10**9, "exp": 4102444800, "jti": uuid.uuid4().hex}, SECRET, algorithm="HS256")
            r = await c.get(f"{API}/auth/me", headers=H(forged)); check("token resolves by uid (not by email) → B", r.status_code == 200 and r.json()["id"] == uB, str(r.status_code))
            legacy = jwt.encode({"sub": A["user"]["email"], "iat": 4102444800 - 10**9, "exp": 4102444800, "jti": uuid.uuid4().hex}, SECRET, algorithm="HS256")
            r = await c.get(f"{API}/auth/me", headers=H(legacy)); check("legacy token without uid still resolves by email → A", r.status_code == 200 and r.json()["id"] == uA, str(r.status_code))
        r = await c.get(f"{API}/auth/me", headers=H(tA + "x")); check("tampered token → 401", r.status_code == 401)
        r = await c.get(f"{API}/cards"); check("no auth → 401 on /cards", r.status_code == 401)

        # ---------- limpieza ----------
        for cid in (pub["id"], priv["id"], draft["id"]):
            await c.delete(f"{API}/cards/{cid}", headers=H(tA))
        await c.delete(f"{API}/cards/{bcard['id']}", headers=H(tB))
        for pid in (post_pub["id"], post_priv["id"]):
            await c.delete(f"{API}/posts/{pid}", headers=H(tA))
        if series: await c.delete(f"{API}/series/{series['id']}", headers=H(tA))
        if product: await c.delete(f"{API}/marketplace/products/{product['id']}", headers=H(tA))
        if album: await c.delete(f"{API}/albums/{album['id']}", headers=H(tA))

    ok = sum(1 for _, x in results if x)
    print(f"\n{ok}/{len(results)} passed")
    return ok == len(results)


if __name__ == "__main__":
    sys.exit(0 if asyncio.run(main()) else 1)
