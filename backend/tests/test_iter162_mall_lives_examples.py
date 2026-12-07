# Iteration 162: B-Mall floor order/floor view, B-Live categories/related/heart, B-Card antesala examples
import os
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
GAMERS_LIVE = os.environ.get("TEST_LIVE_ID", "ccde63af-6997-42bb-ab77-f24ce1f4c4e4")


def _login(ident, pw):
    r = requests.post(f"{BASE_URL}/api/auth/login", json={"identifier": ident, "password": pw})
    if r.status_code != 200:
        pytest.skip(f"login failed {ident}: {r.status_code}")
    return r.json().get("access_token") or r.json().get("token")


@pytest.fixture(scope="module")
def viewer():
    s = requests.Session()
    s.headers["Authorization"] = f"Bearer {_login('viewerdos', 'Test1234!')}"
    yield s
    s.delete(f"{BASE_URL}/api/mall/floor-order")  # always restore official order


# --- B-Mall: building anon
def test_building_anon_official():
    d = requests.get(f"{BASE_URL}/api/mall/building").json()
    assert [f["floor"] for f in d["floors"]] == [1, 2, 3, 4, 5]
    assert all(f["position"] == f["floor"] for f in d["floors"])
    assert d["floor_order"]["custom"] is False


# --- B-Mall: personal floor order + lock + reset
def test_floor_order_flow(viewer):
    viewer.delete(f"{BASE_URL}/api/mall/floor-order")
    r = viewer.put(f"{BASE_URL}/api/mall/floor-order", json={"order": [2, 1, 3, 4, 5], "locked": True})
    assert r.status_code == 200, r.text
    g = viewer.get(f"{BASE_URL}/api/mall/floor-order").json()
    assert g["order"] == [2, 1, 3, 4, 5] and g["locked"] is True and g["custom"] is True
    b = viewer.get(f"{BASE_URL}/api/mall/building").json()
    assert b["floors"][0]["floor"] == 2 and b["floors"][0]["position"] == 1
    assert b["floor_order"]["locked"] is True
    # change while locked
    r2 = viewer.put(f"{BASE_URL}/api/mall/floor-order", json={"order": [5, 4, 3, 2, 1]})
    assert r2.status_code in (400, 409, 423), r2.status_code
    r2b = viewer.put(f"{BASE_URL}/api/mall/floor-order", json={"order": [5, 4, 3, 2, 1], "locked": True})
    assert r2b.status_code in (400, 409, 423)
    assert viewer.get(f"{BASE_URL}/api/mall/floor-order").json()["order"] == [2, 1, 3, 4, 5]
    # anon still official
    a = requests.get(f"{BASE_URL}/api/mall/building").json()
    assert [f["floor"] for f in a["floors"]] == [1, 2, 3, 4, 5]
    # reset
    d = viewer.delete(f"{BASE_URL}/api/mall/floor-order")
    assert d.status_code == 200 and d.json()["custom"] is False
    g2 = viewer.get(f"{BASE_URL}/api/mall/floor-order").json()
    assert g2["order"] == [1, 2, 3, 4, 5] and g2["custom"] is False and g2["locked"] is False


@pytest.mark.parametrize("order", [[1, 2, 3, 4], [1, 1, 2, 3, 4], [1, 2, 3, 4, 6], [1, 2, 3, 4, 5, 5]])
def test_floor_order_invalid(viewer, order):
    viewer.delete(f"{BASE_URL}/api/mall/floor-order")
    r = viewer.put(f"{BASE_URL}/api/mall/floor-order", json={"order": order, "locked": False})
    assert r.status_code in (400, 422), (order, r.status_code)


def test_floor_order_requires_auth():
    assert requests.get(f"{BASE_URL}/api/mall/floor-order").status_code == 401
    assert requests.put(f"{BASE_URL}/api/mall/floor-order", json={"order": [1, 2, 3, 4, 5]}).status_code == 401


# --- B-Mall: floor page
def test_floor_view_and_search():
    d = requests.get(f"{BASE_URL}/api/mall/building/floor/1").json()
    assert d["floor"] == 1 and d["name"] and isinstance(d["aisles"], list) and d["aisles"]
    stores = [s for a in d["aisles"] for s in a["stores"]]
    for a in d["aisles"]:
        assert "stores" in a
    if not stores:
        pytest.skip("no stores on floor 1")
    assert "showcase" in stores[0]
    name = stores[0]["name"]
    q = requests.get(f"{BASE_URL}/api/mall/building/floor/1", params={"q": name}).json()
    found = [s["name"] for a in q["aisles"] for s in a["stores"]]
    assert name in found and len(found) <= len(stores)
    z = requests.get(f"{BASE_URL}/api/mall/building/floor/1", params={"q": "zzzqqqnonexist"}).json()
    assert sum(len(a["stores"]) for a in z["aisles"]) == 0


def test_floor_404():
    assert requests.get(f"{BASE_URL}/api/mall/building/floor/9").status_code == 404


# --- B-Live
def test_lives_category_filter():
    r = requests.get(f"{BASE_URL}/api/lives", params={"category": "gamers"})
    assert r.status_code == 200
    assert all(l["category"] in ("gamers", "gaming") for l in r.json())


def test_live_related():
    r = requests.get(f"{BASE_URL}/api/lives/{GAMERS_LIVE}/related")
    assert r.status_code == 200
    d = r.json()
    for k in ("category", "lives", "series", "creators"):
        assert k in d
    assert d["category"] == "gamers"


def test_live_heart(viewer):
    live = requests.get(f"{BASE_URL}/api/lives/{GAMERS_LIVE}").json()
    r = viewer.post(f"{BASE_URL}/api/lives/{GAMERS_LIVE}/heart")
    if live.get("status") != "live":
        assert r.status_code == 404
        pytest.skip("live not active")
    assert r.status_code == 200
    after = requests.get(f"{BASE_URL}/api/lives/{GAMERS_LIVE}").json()["hearts_count"]
    assert after >= (live.get("hearts_count") or 0) + 1


# --- B-Card antesala examples
def test_card_examples_antesala():
    d = requests.get(f"{BASE_URL}/api/card-examples", params={"lang": "es"}).json()
    ants = [i for i in d["items"] if i["type"] == "antesala"]
    assert sorted(i["example_id"] for i in ants) == ["antesala-directorio", "antesala-vestibulo", "antesala-vitrina"]


def test_card_example_vitrina():
    r = requests.get(f"{BASE_URL}/api/card-examples/antesala-vitrina")
    assert r.status_code == 200
    d = r.json()
    assert d["card_type"] == "antesala"
    assert len(d["example_antesala"]["cards"]) == 4


def test_public_card_example_antesala():
    for x, n in (("vitrina", 4), ("directorio", 5)):
        r = requests.get(f"{BASE_URL}/api/cards/example-antesala-{x}")
        assert r.status_code == 200, (x, r.status_code)
