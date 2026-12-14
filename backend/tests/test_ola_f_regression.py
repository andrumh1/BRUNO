# Ola F merge regression: core flows + smoke of new endpoints
import os
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
INV_CARD = "ac655da9-e0a5-4f33-9529-71b96213b4f6"
EVT_CARD = "08c770b0-1d56-4f66-8f25-fea3672d664c"
PUBLIC_CARD = "ea9693b9-0f54-43c1-8f54-25e454c3a15e"


def _login(identifier, password):
    r = requests.post(f"{BASE_URL}/api/auth/login", json={"identifier": identifier, "password": password, "platform": "native"}, timeout=30)
    assert r.status_code == 200, f"login {identifier}: {r.status_code} {r.text[:200]}"
    tok = r.json().get("access_token") or r.json().get("token")
    assert tok
    s = requests.Session()
    s.headers.update({"Authorization": f"Bearer {tok}"})
    return s


@pytest.fixture(scope="module")
def viewer():
    return _login("viewerdos", "Test1234!")


@pytest.fixture(scope="module")
def admin():
    return _login("testc.admin", "Prueba1234!")


# Health
def test_health():
    r = requests.get(f"{BASE_URL}/api/health", timeout=20)
    assert r.status_code == 200


# Auth
def test_login_and_me(viewer):
    r = viewer.get(f"{BASE_URL}/api/auth/me", timeout=20)
    assert r.status_code == 200
    assert r.json().get("username") == "viewerdos"


def test_login_bad_password():
    r = requests.post(f"{BASE_URL}/api/auth/login", json={"identifier": "viewerdos", "password": "wrong-xx"}, timeout=20)
    assert r.status_code in (400, 401)


# Cards
def test_my_cards(viewer):
    r = viewer.get(f"{BASE_URL}/api/cards", timeout=20)
    assert r.status_code == 200
    data = r.json()
    cards = data if isinstance(data, list) else data.get("cards", [])
    assert len(cards) > 0
    for k in ("id", "card_type", "template_id", "custom_fields"):
        assert k in cards[0], k
    assert any(c["id"] == INV_CARD for c in cards)


@pytest.mark.parametrize("cid", [PUBLIC_CARD, EVT_CARD])
def test_public_card(cid):
    r = requests.get(f"{BASE_URL}/api/cards/{cid}", timeout=20)
    assert r.status_code == 200, r.text[:200]
    for k in ("id", "card_type", "template_id", "custom_fields"):
        assert k in r.json(), k


def test_activation_catalog():
    r = requests.get(f"{BASE_URL}/api/card-activation/catalog", timeout=20)
    assert r.status_code == 200
    items = {i["id"]: i for i in r.json()["items"]}
    assert items["invitacion"]["price"]["usd_minor"] == 3000
    assert items["evento"]["price"]["usd_minor"] == 2000
    for k in ("empresarial", "oferta_trabajo", "busqueda_personal", "solicitud_servicio"):
        assert items[k]["price"]["usd_minor"] == 500
    for k in ("personal", "negocio", "servicios"):
        assert items[k]["paid"] is False


# Card invites
def test_card_invites_flow(viewer):
    r = viewer.post(f"{BASE_URL}/api/card-invites/{INV_CARD}/guests", json={"guests": [{"name": "TEST_Guest QA", "seats": 2}]}, timeout=20)
    assert r.status_code == 201, r.text[:300]
    g = r.json()["guests"][0]
    assert "?inv=" in g["url"]
    try:
        tok = g["token"]
        o = requests.get(f"{BASE_URL}/api/card-invites/open/{tok}", timeout=20)
        assert o.status_code == 200, o.text[:200]
        rs = requests.post(f"{BASE_URL}/api/card-invites/open/{tok}/rsvp", json={"rsvp": "yes"}, timeout=20)
        assert rs.status_code == 200, rs.text[:200]
        lst = viewer.get(f"{BASE_URL}/api/card-invites/{INV_CARD}/guests", timeout=20)
        assert lst.status_code == 200
        print(str(lst.json())[:400])
    finally:
        d = viewer.delete(f"{BASE_URL}/api/card-invites/{INV_CARD}/guests/{g['id']}", timeout=20)
        print("cleanup guest", d.status_code)


def test_card_invites_not_owner(admin):
    r = admin.post(f"{BASE_URL}/api/card-invites/{INV_CARD}/guests", json={"guests": [{"name": "TEST_x", "seats": 1}]}, timeout=20)
    assert r.status_code in (403, 404)


def test_open_invalid_token():
    r = requests.get(f"{BASE_URL}/api/card-invites/open/notarealtoken123", timeout=20)
    assert r.status_code == 404


# Events board
def test_events_board_mall():
    r = requests.get(f"{BASE_URL}/api/events/board", params={"where": "mall"}, timeout=20)
    assert r.status_code == 200, r.text[:200]
    d = r.json()
    assert "events" in d and "categories" in d
    ids = [e.get("id") or e.get("card_id") for e in d["events"]]
    assert EVT_CARD in ids, ids[:10]


# Octo (read-only must not change balances)
def test_octo_read_only(viewer):
    w1 = viewer.get(f"{BASE_URL}/api/octo/wallet", timeout=20)
    assert w1.status_code == 200
    g = viewer.get(f"{BASE_URL}/api/octo/goals", timeout=20)
    a = viewer.get(f"{BASE_URL}/api/octo/activation", timeout=20)
    assert g.status_code == 200 and a.status_code == 200
    assert "active" in a.json() and "required" in a.json(), a.json()
    print("goals", str(g.json())[:300])
    print("activation", a.json())
    w2 = viewer.get(f"{BASE_URL}/api/octo/wallet", timeout=20)
    assert w1.json() == w2.json() or {k: v for k, v in w1.json().items() if "bal" in k} == {k: v for k, v in w2.json().items() if "bal" in k}
    print("wallet", str(w1.json())[:300])


# Gifts
def test_gifts(viewer):
    r = viewer.get(f"{BASE_URL}/api/credits/gifts", timeout=20)
    assert r.status_code == 200
    d = r.json()
    gifts = d.get("gifts", d if isinstance(d, list) else [])
    cats = d.get("categories", []) if isinstance(d, dict) else []
    assert len(gifts) == 54, len(gifts)
    assert len(cats) == 7, cats
    m = [x for x in gifts if x.get("id") == "g_mariquita"]
    assert m and m[0].get("price_minor") == 1


# HIVE
@pytest.mark.parametrize("path", ["/api/ovc/hive/status", "/api/ovc/hive/link", "/api/ovc/hive/link?action=video", "/api/ovc/hive/unread"])
def test_hive(viewer, path):
    r = viewer.get(f"{BASE_URL}{path}", timeout=30)
    assert r.status_code == 200, r.text[:200]


# Plans
def test_plans_public():
    r = requests.get(f"{BASE_URL}/api/bruno-service/plans", timeout=20)
    assert r.status_code == 200
    p = r.json()["plans"]
    assert {k: p[k]["price_usd"] for k in "ABDC"} == {"A": 30, "B": 30, "D": 50, "C": 80}


def test_plans_admin_put(admin):
    before = admin.get(f"{BASE_URL}/api/bruno-service/plans/admin", timeout=20)
    assert before.status_code == 200
    orig = before.json()["plans"]["D"].get("payment_link_url") or ""
    r = admin.put(f"{BASE_URL}/api/bruno-service/plans/admin", json={"D": "https://buy.stripe.com/test_qa123"}, timeout=20)
    try:
        assert r.status_code == 200, r.text[:200]
        assert r.json()["plans"]["D"]["payment_link_url"] == "https://buy.stripe.com/test_qa123"
        pub = requests.get(f"{BASE_URL}/api/bruno-service/plans", timeout=20).json()["plans"]["D"]
        assert pub["payment_link_url"] == "https://buy.stripe.com/test_qa123"
    finally:
        c = admin.put(f"{BASE_URL}/api/bruno-service/plans/admin", json={"D": orig}, timeout=20)
        assert c.status_code == 200
        assert (c.json()["plans"]["D"].get("payment_link_url") or "") == orig


def test_plans_admin_put_bad_url(admin):
    r = admin.put(f"{BASE_URL}/api/bruno-service/plans/admin", json={"D": "https://evil.com/x"}, timeout=20)
    assert r.status_code == 400


def test_plans_admin_forbidden(viewer):
    r = viewer.put(f"{BASE_URL}/api/bruno-service/plans/admin", json={"D": ""}, timeout=20)
    assert r.status_code == 403


# Stripe Connect
def test_connect_onboard(viewer):
    r = viewer.post(f"{BASE_URL}/api/money/connect/onboard", json={"country": "US", "origin_url": BASE_URL}, timeout=60)
    print("onboard", r.status_code, r.text[:300])
    assert r.status_code < 500


# Apple
def test_apple_config():
    r = requests.get(f"{BASE_URL}/api/auth/apple/config", timeout=20)
    assert r.status_code == 200
    assert r.json().get("native_enabled") is True


def test_owner_can_read_draft_invitation(viewer):
    r = viewer.get(f"{BASE_URL}/api/cards/{INV_CARD}", timeout=20)
    assert r.status_code == 200
    assert r.json()["card_type"] == "invitacion"
