# Tarjetas Fase 2 · edge cases extra (billetera MALL, vínculo tienda, regalo premium) — complementa test_cards_phase2_api.py
import os
import asyncio
import pytest
import requests
from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient

load_dotenv("/app/backend/.env")
BASE_URL = open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].split("\n")[0].strip().rstrip("/")
API = f"{BASE_URL}/api"


def _login(u):
    r = requests.post(f"{API}/auth/login", json={"email": u, "password": "Test1234!"})
    if r.status_code != 200:
        pytest.skip(f"login {u} failed {r.status_code}")
    j = r.json()
    return {"Authorization": f"Bearer {j['access_token']}"}, j["user"]["id"]


async def _seed(uid, a):
    db = AsyncIOMotorClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
    await db.credit_wallets.update_one({"user_id": uid}, {"$inc": {"balance_minor": a}, "$setOnInsert": {"user_id": uid}}, upsert=True)


@pytest.fixture(scope="module")
def ctx():
    HA, A = _login("@viewerdos")
    HB, B = _login("@viewer.tres")
    mine = requests.get(f"{API}/mall/my-stores", headers=HA).json()
    mine = mine if isinstance(mine, list) else mine.get("stores", [])
    st = next((s for s in mine if s.get("status") == "active"), None)
    if not st:
        pytest.skip("viewerdos has no active store")
    c = requests.post(f"{API}/cards", json={"card_type": "negocio", "title": "TEST_Negocio extra", "is_public": True}, headers=HA).json()
    requests.put(f"{API}/cards/{c['id']}", json={"is_public": True, "is_draft": False}, headers=HA)
    data = {"HA": HA, "A": A, "HB": HB, "B": B, "sid": st["id"], "card": c["id"], "cleanup_cards": [c["id"]]}
    yield data
    for cid in data["cleanup_cards"]:
        requests.delete(f"{API}/cards/{cid}", headers=HA)


# Billetera MALL: auth + forma
class TestWallet:
    def test_wallet_requires_auth(self):
        r = requests.get(f"{API}/mall/wallet")
        assert r.status_code in (401, 403)

    def test_wallet_shape(self, ctx):
        r = requests.get(f"{API}/mall/wallet", headers=ctx["HB"])
        assert r.status_code == 200
        j = r.json()
        assert isinstance(j["items"], list) and isinstance(j["stores"], list)
        assert set(["purchase", "sale", "saved", "stores"]) <= set(j["counts"])

    def test_follow_toggle_shows_store_then_removes(self, ctx):
        HB, sid = ctx["HB"], ctx["sid"]
        r = requests.post(f"{API}/mall/stores/{sid}/follow", headers=HB).json()
        if not r["following"]:
            r = requests.post(f"{API}/mall/stores/{sid}/follow", headers=HB).json()
        assert r["following"] is True
        w = requests.get(f"{API}/mall/wallet", headers=HB).json()
        s = next((x for x in w["stores"] if x["store"]["id"] == sid), None)
        assert s and s["store"]["url"] == f"/mall/card/store/{sid}" and s["via"] == ["follow"]
        r = requests.post(f"{API}/mall/stores/{sid}/follow", headers=HB).json()
        assert r["following"] is False
        w = requests.get(f"{API}/mall/wallet", headers=HB).json()
        assert not any(x["store"]["id"] == sid for x in w["stores"])

    def test_delete_follow_route(self, ctx):
        # test_cards_phase2_api.py limpia con DELETE: verificar si existe
        r = requests.delete(f"{API}/mall/stores/{ctx['sid']}/follow", headers=ctx["HB"])
        print("DELETE follow status", r.status_code)
        assert r.status_code in (200, 204, 404, 405)


# Vínculo tarjeta de negocio ↔ tienda
class TestStoreLink:
    def test_link_other_users_store_400(self, ctx):
        # B intenta vincular la tienda de A a su propia tarjeta
        c = requests.post(f"{API}/cards", json={"card_type": "negocio", "title": "TEST_B negocio"}, headers=ctx["HB"]).json()
        try:
            r = requests.put(f"{API}/cards/{c['id']}", json={"store_id": ctx["sid"]}, headers=ctx["HB"])
            assert r.status_code == 400
        finally:
            requests.delete(f"{API}/cards/{c['id']}", headers=ctx["HB"])

    def test_link_then_unlink_persist(self, ctx):
        r = requests.put(f"{API}/cards/{ctx['card']}", json={"store_id": ctx["sid"]}, headers=ctx["HA"])
        assert r.status_code == 200 and r.json()["store_id"] == ctx["sid"]
        assert requests.get(f"{API}/cards/{ctx['card']}").json()["store_id"] == ctx["sid"]
        r = requests.put(f"{API}/cards/{ctx['card']}", json={"store_id": ""}, headers=ctx["HA"])
        assert r.status_code == 200 and r.json()["store_id"] is None
        assert requests.get(f"{API}/cards/{ctx['card']}").json().get("store_id") is None

    def test_other_field_update_keeps_store_id(self, ctx):
        requests.put(f"{API}/cards/{ctx['card']}", json={"store_id": ctx["sid"]}, headers=ctx["HA"])
        r = requests.put(f"{API}/cards/{ctx['card']}", json={"title": "TEST_Negocio extra 2"}, headers=ctx["HA"])
        assert r.status_code == 200
        assert requests.get(f"{API}/cards/{ctx['card']}").json()["store_id"] == ctx["sid"]


# Regalo premium: reglas extra
class TestGiftRules:
    def test_gift_unauth(self, ctx):
        r = requests.post(f"{API}/premium-templates/purchase/octo", json={"card_id": f"gift:{ctx['card']}", "template_id": "neon", "currency": "A"})
        assert r.status_code in (401, 403)

    def test_gift_unknown_template(self, ctx):
        r = requests.post(f"{API}/premium-templates/purchase/octo", json={"card_id": f"gift:{ctx['card']}", "template_id": "nope", "currency": "A"}, headers=ctx["HB"])
        assert r.status_code in (400, 404, 422)

    def test_gift_nonexistent_card(self, ctx):
        r = requests.post(f"{API}/premium-templates/purchase/octo", json={"card_id": "gift:does-not-exist", "template_id": "neon", "currency": "A"}, headers=ctx["HB"])
        assert r.status_code == 404

    def test_gift_insufficient_gold(self, ctx):
        bal = requests.get(f"{API}/premium-templates", headers=ctx["HB"]).json()["octo_a_balance"]
        if bal >= 300:
            pytest.skip("B has enough gold")
        r = requests.post(f"{API}/premium-templates/purchase/octo", json={"card_id": f"gift:{ctx['card']}", "template_id": "neon", "currency": "A"}, headers=ctx["HB"])
        assert r.status_code in (400, 402, 409)

    def test_gift_ok_and_licenses_visibility(self, ctx):
        asyncio.run(_seed(ctx["B"], 300))
        r = requests.post(f"{API}/premium-templates/purchase/octo", json={"card_id": f"gift:{ctx['card']}", "template_id": "galaxy", "currency": "A"}, headers=ctx["HB"])
        assert r.status_code == 201, r.text
        # B can't read licenses of A's card
        rb = requests.get(f"{API}/premium-templates/licenses?card_id={ctx['card']}", headers=ctx["HB"])
        assert rb.status_code in (403, 404) or not rb.json().get("licenses"), rb.text[:200]
        la = requests.get(f"{API}/premium-templates/licenses?card_id={ctx['card']}", headers=ctx["HA"]).json()["licenses"]
        g = next(x for x in la if x["template_id"] == "galaxy")
        assert g["gifted_by"] == ctx["B"] and g["gifted_by_name"] == "@viewer.tres"
        # owner sees licensed in catalog
        cat = requests.get(f"{API}/premium-templates", params={"card_id": ctx["card"]}, headers=ctx["HA"]).json()
        assert "galaxy" in cat.get("licensed", [])
        # gifter catalog via gift: prefix reports licensed (sheet shows "ya tiene")
        catb = requests.get(f"{API}/premium-templates", params={"card_id": f"gift:{ctx['card']}"}, headers=ctx["HB"]).json()
        assert "galaxy" in catb.get("licensed", [])

    def test_owner_buying_gifted_template_409(self, ctx):
        asyncio.run(_seed(ctx["A"], 0))
        r = requests.post(f"{API}/premium-templates/purchase/octo", json={"card_id": ctx["card"], "template_id": "galaxy", "currency": "A"}, headers=ctx["HA"])
        assert r.status_code in (409, 400)

    def test_stripe_gift_own_card_rejected(self, ctx):
        r = requests.post(f"{API}/money/checkout", json={"kind": "premium_template", "ref_id": f"gift:{ctx['card']}", "option": "neon", "origin_url": BASE_URL}, headers=ctx["HA"])
        assert r.status_code == 400

    def test_stripe_gift_already_licensed_rejected(self, ctx):
        r = requests.post(f"{API}/money/checkout", json={"kind": "premium_template", "ref_id": f"gift:{ctx['card']}", "option": "galaxy", "origin_url": BASE_URL}, headers=ctx["HB"])
        assert r.status_code in (400, 409)

    def test_stripe_gift_checkout_url(self, ctx):
        r = requests.post(f"{API}/money/checkout", json={"kind": "premium_template", "ref_id": f"gift:{ctx['card']}", "option": "neon", "origin_url": BASE_URL}, headers=ctx["HB"])
        assert r.status_code == 200 and r.json()["checkout_url"].startswith("https://checkout.stripe.com")
