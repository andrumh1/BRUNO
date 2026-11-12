# Fase "Mapa Limpio": /api/map/explore, /api/map/nearby, /api/map/saved, /api/public/cards
import os
import math
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
BOZ = dict(min_lat=45.5, max_lat=45.9, min_lng=-111.3, max_lng=-110.8)


def _km(a_lat, a_lng, b_lat, b_lng):
    p1, p2 = math.radians(a_lat), math.radians(b_lat)
    dp, dl = math.radians(b_lat - a_lat), math.radians(b_lng - a_lng)
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * 6371 * math.asin(math.sqrt(h))


@pytest.fixture(scope="module")
def token():
    r = requests.post(f"{API}/auth/login", json={"identifier": "viewerdos", "password": "Test1234!"})
    if r.status_code != 200:
        pytest.skip(f"login failed {r.status_code}")
    d = r.json()
    return d.get("access_token") or d.get("token")


# --- explore
class TestExplore:
    def test_places_zoom11_clustered(self):
        r = requests.get(f"{API}/map/explore", params={**BOZ, "zoom": 11, "category": "places"})
        assert r.status_code == 200
        d = r.json()
        print("zoom11 total", d["total"], "items", len(d["items"]), "clustered", d["clustered"])
        assert d["clustered"] is True
        clusters = [i for i in d["items"] if i["kind"] == "cluster"]
        assert clusters
        c = clusters[0]
        assert c["count"] >= 2 and set(c["bbox"]) == {"min_lat", "max_lat", "min_lng", "max_lng"} and c["sample"]
        assert sum(i.get("count", 1) for i in d["items"]) == d["total"]

    def test_places_zoom18_unclustered(self):
        r = requests.get(f"{API}/map/explore", params={**BOZ, "zoom": 18, "category": "places"})
        d = r.json()
        assert r.status_code == 200 and d["clustered"] is False
        assert all(i["kind"] != "cluster" for i in d["items"])
        assert len(d["items"]) == d["total"]
        for i in d["items"]:
            assert BOZ["min_lat"] <= i["lat"] <= BOZ["max_lat"] and BOZ["min_lng"] <= i["lng"] <= BOZ["max_lng"]

    def test_q_museo(self):
        r = requests.get(f"{API}/map/explore", params={**BOZ, "zoom": 18, "q": "museo"})
        d = r.json()
        assert r.status_code == 200
        print("museo total", d["total"], [i.get("title") for i in d["items"]][:10])
        assert d["total"] >= 1
        for i in d["items"]:
            txt = f"{i.get('title')} {i.get('subtitle')} {i.get('address')} {i.get('place_name')} {i.get('city')}".lower()
            # description isn't returned; just log non-title matches
            if "museo" not in txt:
                print("non-visible match", i.get("title"))

    def test_no_q_no_category(self):
        r = requests.get(f"{API}/map/explore", params={**BOZ, "zoom": 14})
        d = r.json()
        print("no-filter", d["total"], d["clustered"])
        assert r.status_code == 200
        # Spec: "Sin q ni category devuelve igualmente items del área (máx 300)"
        assert d["total"] > 0, "explore without q/category returns empty (spec expects area items)"

    def test_invalid_bbox(self):
        r = requests.get(f"{API}/map/explore", params={"min_lat": 46, "max_lat": 45, "min_lng": -111.3, "max_lng": -110.8, "zoom": 14, "category": "places"})
        assert 400 <= r.status_code < 500

    @pytest.mark.parametrize("z", [23, -1])
    def test_zoom_out_of_range(self, z):
        r = requests.get(f"{API}/map/explore", params={**BOZ, "zoom": z, "category": "places"})
        assert r.status_code == 422

    def test_zoom_zero_allowed(self):
        r = requests.get(f"{API}/map/explore", params={**BOZ, "zoom": 0, "category": "places"})
        assert r.status_code == 200, f"zoom=0 -> {r.status_code} (spec range 0-22)"


# --- nearby
class TestNearby:
    def test_nearby_sorted(self):
        r = requests.get(f"{API}/map/nearby", params={"lat": 45.68, "lng": -111.04, "radius_m": 5000, "limit": 8})
        d = r.json()
        assert r.status_code == 200
        items = d["items"]
        print("nearby", len(items), [i["distance_m"] for i in items])
        assert 1 <= len(items) <= 8
        ds = [i["distance_m"] for i in items]
        assert ds == sorted(ds) and all(x <= 5000 for x in ds)

    def test_nearby_limit_too_big(self):
        r = requests.get(f"{API}/map/nearby", params={"lat": 45.68, "lng": -111.04, "limit": 13})
        assert r.status_code == 422


# --- saved
class TestSaved:
    def test_saved_requires_auth(self):
        r = requests.get(f"{API}/map/saved")
        assert r.status_code in (401, 403), r.status_code
        print("saved noauth", r.status_code)

    def test_saved_with_token(self, token):
        r = requests.get(f"{API}/map/saved", headers={"Authorization": f"Bearer {token}"})
        assert r.status_code == 200
        items = r.json()["items"]
        print("saved", len(items))
        assert all(isinstance(i["lat"], (int, float)) and isinstance(i["lng"], (int, float)) for i in items)


# --- public cards
class TestPublicCards:
    def test_default_limit_12(self):
        r = requests.get(f"{API}/public/cards")
        assert r.status_code == 200
        print("default count", len(r.json()))
        assert len(r.json()) <= 12, f"default returns {len(r.json())} (>12)"

    def test_default_sorted_by_views(self):
        r = requests.get(f"{API}/public/cards", params={"limit": 12})
        v = [c.get("views_count", 0) for c in r.json()]
        print("views", v)
        assert v == sorted(v, reverse=True), "default order is not views desc"

    def test_popular_sort(self):
        r = requests.get(f"{API}/public/cards", params={"limit": 12, "sort": "popular"})
        cs = r.json()
        v = [c.get("views_count", 0) for c in cs]
        assert len(cs) <= 12 and v == sorted(v, reverse=True)

    def test_q_museo(self):
        r = requests.get(f"{API}/public/cards", params={"q": "museo", "limit": 60})
        cs = r.json()
        print("q museo", len(cs))
        assert r.status_code == 200 and len(cs) >= 1
        for c in cs:
            blob = " ".join(str(c.get(k) or "") for k in ("title", "subtitle", "description")) + str(c.get("location") or "") + str(c.get("tags") or "")
            assert "museo" in blob.lower()

    def test_card_type(self):
        cs = requests.get(f"{API}/public/cards", params={"card_type": "lugares", "limit": 60}).json()
        assert cs and all(c["card_type"] == "lugares" for c in cs)

    def test_radius(self):
        cs = requests.get(f"{API}/public/cards", params={"lat": 45.68, "lng": -111.04, "radius_km": 5, "limit": 60}).json()
        ds = [_km(45.68, -111.04, c["location"]["lat"], c["location"]["lng"]) for c in cs]
        print("radius", len(cs), [round(x, 2) for x in ds][:10])
        assert all(x <= 5.0001 for x in ds) and ds == sorted(ds)

    def test_limit_max_60(self):
        cs = requests.get(f"{API}/public/cards", params={"limit": 500}).json()
        assert len(cs) <= 60
