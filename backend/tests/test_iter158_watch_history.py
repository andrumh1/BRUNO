# Iteration 158: private watch history (progress threshold, continue-watching, retention prefs, impressions)
import os
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE_URL:
    for line in open("/app/frontend/.env"):
        if line.startswith("REACT_APP_BACKEND_URL="):
            BASE_URL = line.split("=", 1)[1].strip().rstrip("/")
API = f"{BASE_URL}/api"


@pytest.fixture(scope="module")
def s():
    ss = requests.Session()
    r = ss.post(f"{API}/auth/login", json={"identifier": "@viewerdos", "password": "Test1234!"})
    if r.status_code != 200:
        pytest.skip(f"login failed {r.status_code} {r.text[:200]}")
    ss.headers["Authorization"] = f"Bearer {r.json()['access_token']}"
    # snapshot prefs so we restore at the end
    orig = ss.get(f"{API}/settings/preferences").json().get("watch_history")
    ss.put(f"{API}/settings/preferences", json={"watch_history": {"enabled": True, "retention_days": 3}})
    yield ss
    ss.put(f"{API}/settings/preferences", json={"watch_history": orig or {"enabled": True, "retention_days": 3}})


@pytest.fixture(scope="module")
def vids(s):
    r = s.get(f"{API}/posts/recommended-videos", params={"kind": "video", "limit": 5, "mode": "for_you"})
    assert r.status_code == 200, r.text[:200]
    data = r.json()
    items = data if isinstance(data, list) else (data.get("posts") or data.get("items") or [])
    ids = [p["id"] for p in items if p.get("id")]
    if len(ids) < 3:
        pytest.skip("not enough videos")
    return ids


def _ids(lst):
    return [p["id"] for p in lst]


def test_prefs_defaults_present(s):
    wh = s.get(f"{API}/settings/preferences").json()["watch_history"]
    assert wh == {"enabled": True, "retention_days": 3}


def test_below_threshold_not_saved(s, vids):
    vid = vids[0]
    s.delete(f"{API}/posts/{vid}/progress")
    r = s.post(f"{API}/posts/{vid}/progress", json={"position": 4, "duration": 20, "max_pct": 20})
    assert r.status_code == 200
    assert r.json() == {"saved": False, "reason": "below_threshold"}
    assert vid not in _ids(s.get(f"{API}/posts/history/videos").json())
    assert vid not in _ids(s.get(f"{API}/posts/continue-watching").json())


def test_qualified_save_then_complete_then_delete(s, vids):
    vid = vids[0]
    r = s.post(f"{API}/posts/{vid}/progress", json={"position": 12, "duration": 20, "max_pct": 80})
    assert r.json()["saved"] is True
    h = {p["id"]: p for p in s.get(f"{API}/posts/history/videos").json()}
    cw = {p["id"]: p for p in s.get(f"{API}/posts/continue-watching").json()}
    assert vid in h and vid in cw
    assert h[vid]["resume_position"] == 12 and h[vid]["resume_pct"] == 60.0
    assert cw[vid]["resume_position"] == 12 and cw[vid]["resume_pct"] == 60.0
    g = s.get(f"{API}/posts/{vid}/progress").json()
    assert g["position"] == 12
    # completed
    r = s.post(f"{API}/posts/{vid}/progress", json={"position": 20, "duration": 20, "completed": True})
    assert r.json()["completed"] is True
    assert vid not in _ids(s.get(f"{API}/posts/continue-watching").json())
    h = {p["id"]: p for p in s.get(f"{API}/posts/history/videos").json()}
    assert vid in h and h[vid]["completed"] is True
    # one entry per video
    assert _ids(s.get(f"{API}/posts/history/videos").json()).count(vid) == 1
    # delete
    assert s.delete(f"{API}/posts/{vid}/progress").status_code == 200
    assert vid not in _ids(s.get(f"{API}/posts/history/videos").json())
    assert vid not in _ids(s.get(f"{API}/posts/continue-watching").json())


def test_clear_all(s, vids):
    for v in vids[:3]:
        assert s.post(f"{API}/posts/{v}/progress", json={"position": 12, "duration": 15, "max_pct": 80}).json()["saved"]
    assert len(s.get(f"{API}/posts/continue-watching").json()) >= 3
    r = s.delete(f"{API}/posts/history/videos")
    assert r.status_code == 200 and r.json()["deleted"] >= 3
    assert s.get(f"{API}/posts/history/videos").json() == []
    assert s.get(f"{API}/posts/continue-watching").json() == []


def test_retention_and_disable(s, vids):
    r = s.put(f"{API}/settings/preferences", json={"watch_history": {"enabled": True, "retention_days": 6}})
    assert r.status_code == 200
    assert s.get(f"{API}/settings/preferences").json()["watch_history"]["retention_days"] == 6
    r = s.put(f"{API}/settings/preferences", json={"watch_history": {"enabled": True, "retention_days": 9}})
    assert r.status_code == 400
    assert s.get(f"{API}/settings/preferences").json()["watch_history"]["retention_days"] == 6
    vid = vids[1]
    s.post(f"{API}/posts/{vid}/progress", json={"position": 12, "duration": 15, "max_pct": 80})
    assert vid in _ids(s.get(f"{API}/posts/history/videos").json())
    s.put(f"{API}/settings/preferences", json={"watch_history": {"enabled": False}})
    assert s.get(f"{API}/settings/preferences").json()["watch_history"]["enabled"] is False
    assert s.get(f"{API}/posts/history/videos").json() == []
    assert s.get(f"{API}/posts/continue-watching").json() == []
    r = s.post(f"{API}/posts/{vid}/progress", json={"position": 12, "duration": 15, "max_pct": 80})
    assert r.json() == {"saved": False, "reason": "history_disabled"}
    s.put(f"{API}/settings/preferences", json={"watch_history": {"enabled": True, "retention_days": 3}})
    assert s.post(f"{API}/posts/{vid}/progress", json={"position": 12, "duration": 15, "max_pct": 80}).json()["saved"] is True
    assert vid in _ids(s.get(f"{API}/posts/history/videos").json())
    s.delete(f"{API}/posts/{vid}/progress")


def test_disable_keeps_retention_choice(s):
    """{enabled:false} alone should not silently reset retention_days 6 -> 3."""
    s.put(f"{API}/settings/preferences", json={"watch_history": {"enabled": True, "retention_days": 6}})
    s.put(f"{API}/settings/preferences", json={"watch_history": {"enabled": False}})
    wh = s.get(f"{API}/settings/preferences").json()["watch_history"]
    s.put(f"{API}/settings/preferences", json={"watch_history": {"enabled": True, "retention_days": 3}})
    assert wh["retention_days"] == 6, f"retention reset: {wh}"


def test_impression_not_in_history(s, vids):
    s.delete(f"{API}/posts/history/videos")
    vid = vids[2]
    r = s.post(f"{API}/posts/{vid}/view", json={"kind": "impression"})
    assert r.status_code in (200, 201), r.text[:200]
    r = s.post(f"{API}/posts/{vid}/view", json={"kind": "valid", "watched_pct": 60})
    assert r.status_code in (200, 201)
    assert s.get(f"{API}/posts/history/videos").json() == []
