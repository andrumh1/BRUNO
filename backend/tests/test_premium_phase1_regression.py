# Premium templates Phase 1 — pytest regression (catalog, per-card license, Octo Oro, Stripe checkout, gallery videos, MALL store, edge cases)
import os
import asyncio
import pytest
import requests
from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient

load_dotenv("/app/backend/.env")
BASE_URL = open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].split("\n")[0].strip().rstrip("/")
API = f"{BASE_URL}/api"
IDS = ["aurora", "neon", "ocean", "gold", "cinematic", "forest", "snow", "galaxy"]


def _seed_gold(uid, amount):
    async def go():
        db = AsyncIOMotorClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
        await db.credit_wallets.update_one({"user_id": uid}, {"$inc": {"balance_minor": amount}, "$setOnInsert": {"user_id": uid}}, upsert=True)
    asyncio.run(go())


@pytest.fixture(scope="module")
def auth():
    r = requests.post(f"{API}/auth/login", json={"email": "@viewerdos", "password": "Test1234!"})
    if r.status_code != 200:
        pytest.skip(f"login failed {r.status_code}")
    j = r.json()
    return {"Authorization": f"Bearer {j['access_token']}"}, j["user"]["id"]


@pytest.fixture(scope="module")
def other_auth():
    r = requests.post(f"{API}/auth/login", json={"email": "@bruno", "password": "Andru1101"})
    if r.status_code != 200:
        pytest.skip("bruno login failed")
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture(scope="module")
def cards(auth):
    H, _ = auth
    c1 = requests.post(f"{API}/cards", json={"card_type": "personal", "title": "TEST_Premium 1"}, headers=H).json()
    c2 = requests.post(f"{API}/cards", json={"card_type": "personal", "title": "TEST_Premium 2"}, headers=H).json()
    yield c1, c2
    for c in (c1, c2):
        requests.delete(f"{API}/cards/{c['id']}", headers=H)


# Catalog
def test_catalog_public():
    j = requests.get(f"{API}/premium-templates").json()
    assert [i["id"] for i in j["items"]] == IDS
    assert j["price_usd"] == 3.0 and j["price_octo_a"] == 300
    assert j["limits"]["gallery_videos"] == 3 and j["limits"]["gallery_video_seconds"] == 30
    assert j["octo_a_balance"] is None


# Gate + purchase flow (ordered)
class TestCardFlow:
    def test_gate_unpaid(self, auth, cards):
        H, _ = auth
        c1, _ = cards
        d = dict(c1.get("card_design") or {}); d["preset"] = "aurora"
        assert requests.put(f"{API}/cards/{c1['id']}", json={"card_design": d}, headers=H).status_code == 200
        pub = requests.get(f"{API}/cards/{c1['id']}").json()
        assert pub["card_design"]["preset"] != "aurora"
        assert pub["premium_locked"] is True and pub["premium_template"] == "aurora"
        # owner WITHOUT preview param also gets fallback; with preview=1 gets aurora
        prev = requests.get(f"{API}/cards/{c1['id']}?preview=1", headers=H).json()
        assert prev["card_design"]["preset"] == "aurora"
        # anonymous preview=1 must not bypass
        anon = requests.get(f"{API}/cards/{c1['id']}?preview=1").json()
        assert anon["card_design"]["preset"] != "aurora"

    def test_unlicensed_gallery_videos_402(self, auth, cards):
        H, _ = auth
        c1, _ = cards
        r = requests.put(f"{API}/cards/{c1['id']}", json={"gallery_videos": [{"url": "https://res.cloudinary.com/demo/video/upload/a.mp4", "duration": 10}]}, headers=H)
        assert r.status_code == 402

    def test_reject_silver_bronze(self, auth, cards):
        H, _ = auth
        c1, _ = cards
        for cur in ("B", "C"):
            r = requests.post(f"{API}/premium-templates/purchase/octo", json={"card_id": c1["id"], "template_id": "aurora", "currency": cur}, headers=H)
            assert r.status_code == 400, cur

    def test_purchase_errors(self, auth, other_auth, cards):
        H, _ = auth
        c1, _ = cards
        assert requests.post(f"{API}/premium-templates/purchase/octo", json={"card_id": c1["id"], "template_id": "aurora", "currency": "A"}).status_code in (401, 403)
        assert requests.post(f"{API}/premium-templates/purchase/octo", json={"card_id": c1["id"], "template_id": "classic", "currency": "A"}, headers=H).status_code == 404
        assert requests.post(f"{API}/premium-templates/purchase/octo", json={"card_id": c1["id"], "template_id": "aurora", "currency": "A"}, headers=other_auth).status_code == 404

    def test_purchase_gold(self, auth, cards):
        H, uid = auth
        c1, c2 = cards
        _seed_gold(uid, 300)
        b1 = requests.get(f"{API}/premium-templates?card_id={c1['id']}", headers=H).json()["octo_a_balance"]
        r = requests.post(f"{API}/premium-templates/purchase/octo", json={"card_id": c1["id"], "template_id": "aurora", "currency": "A"}, headers=H)
        assert r.status_code == 201, r.text
        b2 = requests.get(f"{API}/premium-templates?card_id={c1['id']}", headers=H).json()
        assert b2["octo_a_balance"] == b1 - 300
        assert "aurora" in b2["licensed"]
        assert requests.post(f"{API}/premium-templates/purchase/octo", json={"card_id": c1["id"], "template_id": "aurora", "currency": "A"}, headers=H).status_code == 409
        l1 = requests.get(f"{API}/premium-templates/licenses?card_id={c1['id']}", headers=H).json()["licenses"]
        l2 = requests.get(f"{API}/premium-templates/licenses?card_id={c2['id']}", headers=H).json()["licenses"]
        assert [x["template_id"] for x in l1] == ["aurora"] and l2 == []
        pub = requests.get(f"{API}/cards/{c1['id']}").json()
        assert pub["card_design"]["preset"] == "aurora" and pub["premium_locked"] is False
        d = dict(c2.get("card_design") or {}); d["preset"] = "aurora"
        requests.put(f"{API}/cards/{c2['id']}", json={"card_design": d}, headers=H)
        pub2 = requests.get(f"{API}/cards/{c2['id']}").json()
        assert pub2["premium_locked"] is True and pub2["card_design"]["preset"] != "aurora"

    def test_purchase_history_and_stripe(self, auth, cards):
        H, _ = auth
        _, c2 = cards
        hist = requests.get(f"{API}/money/purchases", headers=H).json()
        rows = hist if isinstance(hist, list) else hist.get("purchases", [])
        assert any(p.get("kind") == "premium_template" and p.get("paid_via") == "octo_a" and p.get("status") == "paid" for p in rows)
        r = requests.post(f"{API}/money/checkout", json={"kind": "premium_template", "ref_id": c2["id"], "option": "neon", "origin_url": BASE_URL}, headers=H)
        assert r.status_code in (200, 201), r.text
        assert r.json()["checkout_url"].startswith("https://checkout.stripe.com")
        r = requests.post(f"{API}/money/checkout", json={"kind": "premium_template", "ref_id": cards[0]["id"], "option": "aurora", "origin_url": BASE_URL}, headers=H)
        assert r.status_code == 400  # already licensed

    def test_gallery_videos(self, auth, cards):
        H, _ = auth
        c1, _ = cards
        vids = [{"url": f"https://res.cloudinary.com/demo/video/upload/v{i}.mp4", "duration": 20} for i in range(4)]
        assert requests.put(f"{API}/cards/{c1['id']}", json={"gallery_videos": vids}, headers=H).status_code == 400
        assert requests.put(f"{API}/cards/{c1['id']}", json={"gallery_videos": [{"url": vids[0]["url"], "duration": 45}]}, headers=H).status_code == 400
        assert requests.put(f"{API}/cards/{c1['id']}", json={"gallery_videos": [{"url": "http://x.com/a.mp4", "duration": 5}]}, headers=H).status_code == 400
        r = requests.put(f"{API}/cards/{c1['id']}", json={"gallery_videos": vids[:3]}, headers=H)
        assert r.status_code == 200, r.text
        pub = requests.get(f"{API}/cards/{c1['id']}").json()
        assert len(pub.get("gallery_videos") or []) == 3

    def test_free_preset(self, auth, cards):
        H, _ = auth
        _, c2 = cards
        d = dict(c2.get("card_design") or {}); d["preset"] = "classic"
        assert requests.put(f"{API}/cards/{c2['id']}", json={"card_design": d}, headers=H).status_code == 200
        pub = requests.get(f"{API}/cards/{c2['id']}").json()
        assert pub["card_design"]["preset"] == "classic" and pub["premium_locked"] is False


# MALL store license
class TestStore:
    def test_store_flow(self, auth):
        H, uid = auth
        mine = requests.get(f"{API}/mall/stores/mine", headers=H)
        stores = mine.json() if mine.status_code == 200 else []
        stores = stores if isinstance(stores, list) else stores.get("stores", stores.get("items", []))
        created = None
        if stores:
            sid = stores[0]["id"]
            orig = (requests.get(f"{API}/mall/stores/{sid}", headers=H).json().get("design_raw")) or {"preset": "classic", "accent": "#0EA5E9"}
        else:
            cats = requests.get(f"{API}/marketplace/categories").json()
            cat = (cats[0]["id"] if isinstance(cats, list) else cats.get("categories", [{}])[0].get("id")) or "otros"
            r = requests.post(f"{API}/mall/stores", json={"name": "TEST_Premium Store", "category": cat, "kind": "products", "design": {"preset": "ocean", "accent": "#0EA5E9"}}, headers=H)
            assert r.status_code in (200, 201), r.text
            sid = created = r.json()["id"]
            orig = None
        try:
            lic = requests.get(f"{API}/premium-templates/licenses?card_id=store:{sid}", headers=H).json()["licenses"]
            tpl = next(t for t in IDS if t not in {x["template_id"] for x in lic})
            r = requests.put(f"{API}/mall/stores/{sid}/design", json={"preset": tpl, "accent": "#0EA5E9"}, headers=H)
            assert r.status_code == 200 and r.json()["premium_locked"] == tpl
            pub = requests.get(f"{API}/mall/stores/{sid}").json()
            assert pub["design"]["preset"] != tpl
            own = requests.get(f"{API}/mall/stores/{sid}", headers=H).json()
            assert own["design_raw"]["preset"] == tpl
            _seed_gold(uid, 300)
            r = requests.post(f"{API}/premium-templates/purchase/octo", json={"card_id": f"store:{sid}", "template_id": tpl, "currency": "A"}, headers=H)
            assert r.status_code == 201, r.text
            pub = requests.get(f"{API}/mall/stores/{sid}").json()
            assert pub["design"]["preset"] == tpl
            c = requests.post(f"{API}/cards", json={"card_type": "personal", "title": "TEST_no inherit"}, headers=H).json()
            try:
                assert requests.get(f"{API}/premium-templates/licenses?card_id={c['id']}", headers=H).json()["licenses"] == []
                d = dict(c.get("card_design") or {}); d["preset"] = tpl
                requests.put(f"{API}/cards/{c['id']}", json={"card_design": d}, headers=H)
                assert requests.get(f"{API}/cards/{c['id']}").json()["premium_locked"] is True
            finally:
                requests.delete(f"{API}/cards/{c['id']}", headers=H)
            pytest.store_ctx = (sid, tpl)
        finally:
            if created:
                requests.delete(f"{API}/mall/stores/{created}", headers=H)
            elif orig:
                requests.put(f"{API}/mall/stores/{sid}/design", json={"preset": orig.get("preset"), "accent": orig.get("accent") or "#0EA5E9"}, headers=H)
