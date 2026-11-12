# Reels Infinito: valid-view rules (POST /posts/{id}/view), infinite recommended-videos (recycling), learning by hashtags
import os
import uuid
from datetime import datetime, timezone, timedelta

import pytest
import requests
from pymongo import MongoClient
from dotenv import load_dotenv

load_dotenv("/app/frontend/.env")
load_dotenv("/app/backend/.env")
BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
mdb = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]


def _login(identifier, password):
    r = requests.post(f"{API}/auth/login", json={"identifier": identifier, "password": password}, timeout=30)
    if r.status_code != 200:
        pytest.skip(f"login failed {identifier}: {r.status_code} {r.text[:200]}")
    d = r.json()
    tok = d.get("access_token") or d.get("token")
    return tok, (d.get("user") or {}).get("id")


@pytest.fixture(scope="module")
def viewer():
    tok, uid = _login("viewerdos", "Test1234!")
    return {"h": {"Authorization": f"Bearer {tok}"}, "uid": uid}


def _views(pid):
    r = requests.get(f"{API}/posts/{pid}", timeout=30)
    assert r.status_code == 200
    return r.json().get("views_count", 0) or 0


@pytest.fixture(scope="module")
def target_post(viewer):
    # pick a public post that viewer has no recent valid view on
    cutoff = (datetime.now(timezone.utc) - timedelta(minutes=11)).isoformat()
    for p in mdb.posts.find({"visibility": "public"}, {"_id": 0, "id": 1}).sort("created_at", -1).limit(200):
        row = mdb.video_views.find_one({"user_id": viewer["uid"], "post_id": p["id"]})
        if not row or not row.get("last_valid_at") or row["last_valid_at"] < cutoff:
            return p["id"]
    pytest.skip("no suitable post")


# --- View tracking rules ---
class TestViewRules:
    def test_sequence(self, viewer, target_post):
        pid, h = target_post, viewer["h"]
        before_row = mdb.video_views.find_one({"user_id": viewer["uid"], "post_id": pid}, {"_id": 0}) or {}
        v0 = _views(pid)

        r = requests.post(f"{API}/posts/{pid}/view", json={"kind": "impression"}, headers=h)
        assert r.status_code == 200 and r.json()["counted"] is False
        assert _views(pid) == v0

        r = requests.post(f"{API}/posts/{pid}/view", json={"kind": "valid", "watched_pct": 30}, headers=h)
        assert r.json()["counted"] is False
        assert _views(pid) == v0

        r = requests.post(f"{API}/posts/{pid}/view", json={"kind": "valid", "watched_pct": 62}, headers=h)
        assert r.json()["counted"] is True
        assert _views(pid) == v0 + 1

        r = requests.post(f"{API}/posts/{pid}/view", json={"kind": "valid", "watched_pct": 100}, headers=h)
        assert r.json()["counted"] is False
        assert _views(pid) == v0 + 1

        r = requests.post(f"{API}/posts/{pid}/view", headers=h)  # legacy no body
        assert r.status_code == 200 and r.json()["counted"] is False
        assert _views(pid) == v0 + 1

        row = mdb.video_views.find_one({"user_id": viewer["uid"], "post_id": pid}, {"_id": 0})
        print("before:", before_row, "\nafter:", row)
        assert row["max_pct"] == 100
        assert (row.get("watch_count") or 0) == (before_row.get("watch_count") or 0) + 1
        # impression + 30% + legacy -> +3 impressions ; valid events don't add impressions
        assert (row.get("impressions") or 0) - (before_row.get("impressions") or 0) == 3
        assert row.get("last_valid_at")

    def test_anon(self, target_post):
        pid = target_post
        aid = f"TEST_x1_{uuid.uuid4().hex[:8]}"
        v0 = _views(pid)
        r1 = requests.post(f"{API}/posts/{pid}/view", json={"kind": "valid", "watched_pct": 70, "anon_id": aid})
        r2 = requests.post(f"{API}/posts/{pid}/view", json={"kind": "valid", "watched_pct": 70, "anon_id": aid})
        assert r1.json()["counted"] is True
        assert r2.json()["counted"] is False
        assert _views(pid) == v0 + 1
        row = mdb.video_views.find_one({"anon_id": aid, "post_id": pid}, {"_id": 0})
        assert row and row["watch_count"] == 1 and row["max_pct"] == 70
        mdb.video_views.delete_one({"anon_id": aid, "post_id": pid})  # cleanup own row


# --- Recommended videos infinite feed ---
class TestRecommended:
    def _get(self, h, **params):
        p = {"kind": "all", "limit": 12, "mode": "for_you", "seed": 1, **params}
        r = requests.get(f"{API}/posts/recommended-videos", params=p, headers=h, timeout=60)
        assert r.status_code == 200, r.text[:300]
        return r.json()

    def test_first_page(self, viewer):
        d = self._get(viewer["h"])
        assert len(d) == 12
        ids = [x["id"] for x in d]
        assert len(set(ids)) == 12
        assert all(x.get("user") and x["user"].get("id") for x in d)

    def test_exclude_all_still_returns(self, viewer):
        allp = self._get(viewer["h"], limit=200)
        ids = [x["id"] for x in allp]
        print("total pool", len(ids), "dupes", len(ids) - len(set(ids)))
        assert len(ids) == len(set(ids))
        d = self._get(viewer["h"], exclude=",".join(ids))
        rec = [x for x in d if x.get("recycled")]
        print("after exclude all:", len(d), "recycled", len(rec))
        assert len(d) == 12
        assert len(rec) >= 3
        assert len({x["id"] for x in d}) == len(d)

    def test_partial_exclude(self, viewer):
        first = self._get(viewer["h"])
        ids = [x["id"] for x in first]
        nxt = self._get(viewer["h"], exclude=",".join(ids))
        assert len(nxt) == 12
        assert not (set(ids) & {x["id"] for x in nxt})
        assert len({x["id"] for x in nxt}) == 12

    def test_80_exclude_url_len(self, viewer):
        allp = self._get(viewer["h"], limit=200)
        ids = [x["id"] for x in allp][:80]
        url = f"{API}/posts/recommended-videos?kind=all&limit=12&mode=for_you&seed=123456789&exclude={','.join(ids)}"
        print("url len", len(url))
        assert len(url) < 3500
        r = requests.get(url, headers=viewer["h"])
        assert r.status_code == 200 and len(r.json()) == 12

    def test_anon_feed(self):
        d = self._get({})
        assert len(d) == 12

    def test_following_mode(self, viewer):
        d = self._get(viewer["h"], mode="following")
        assert isinstance(d, list)


# --- Learning from likes (hashtags) ---
class TestLearning:
    def test_like_hashtag_boost(self):
        tok, uid = _login("testa@brunoqa.com", "Prueba1234!")
        h = {"Authorization": f"Bearer {tok}"}
        tag = "bruno"  # 'tutorial' posts are long (>=180s) and not part of the reels pool
        tagged = [p["id"] for p in mdb.posts.find({"visibility": "public", "hashtags": tag}, {"_id": 0, "id": 1})]
        if len(tagged) < 2:
            pytest.skip("not enough hashtag posts")
        liked_before = {l["target_id"] for l in mdb.likes.find({"user_id": uid, "target_type": "post"})}
        to_like = next((t for t in tagged if t not in liked_before), None)
        if not to_like:
            pytest.skip("all tagged already liked")
        others = [t for t in tagged if t != to_like]

        def positions():
            r = requests.get(f"{API}/posts/recommended-videos", params={"kind": "all", "limit": 200, "mode": "for_you", "seed": 7}, headers=h)
            assert r.status_code == 200
            ids = [x["id"] for x in r.json()]
            return [ids.index(o) for o in others if o in ids]

        before = positions()
        r = requests.post(f"{API}/posts/{to_like}/like", headers=h)
        assert r.status_code == 200
        try:
            after = positions()
        finally:
            r2 = requests.post(f"{API}/posts/{to_like}/like", headers=h)  # unlike (toggle) to restore
            assert r2.status_code == 200
        print("before", before, "avg", sum(before) / max(1, len(before)))
        print("after ", after, "avg", sum(after) / max(1, len(after)))
        assert sum(after) / max(1, len(after)) <= sum(before) / max(1, len(before))
