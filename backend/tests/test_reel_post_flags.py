# Reels fix: GET /api/posts/{id} returns is_liked / is_bookmarked (anon + auth), bookmark persistence
import os
import pytest
import requests
from _creds import TEST_PASSWORD  # noqa: E402

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
POST_ID = "7de92257-1b73-41ce-98bc-77ab2a2fe8be"


@pytest.fixture(scope="module")
def token():
    r = requests.post(f"{BASE_URL}/api/auth/login", json={"email": "newtest@bruno.com", "password": TEST_PASSWORD})
    if r.status_code != 200:
        pytest.skip(f"login failed {r.status_code}")
    d = r.json()
    return d.get("access_token") or d.get("token")


def test_get_post_anonymous_flags():
    r = requests.get(f"{BASE_URL}/api/posts/{POST_ID}")
    assert r.status_code == 200
    d = r.json()
    assert d["id"] == POST_ID
    assert d["is_liked"] is False
    assert d["is_bookmarked"] is False
    assert "_id" not in d


def test_get_post_auth_flags_bool(token):
    r = requests.get(f"{BASE_URL}/api/posts/{POST_ID}", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200
    d = r.json()
    assert isinstance(d["is_liked"], bool)
    assert isinstance(d["is_bookmarked"], bool)


def test_get_post_404():
    r = requests.get(f"{BASE_URL}/api/posts/does-not-exist-xyz")
    assert r.status_code == 404


def test_bookmark_toggle_reflects_in_get_post(token):
    h = {"Authorization": f"Bearer {token}"}
    before = requests.get(f"{BASE_URL}/api/posts/{POST_ID}", headers=h).json()["is_bookmarked"]
    r = requests.post(f"{BASE_URL}/api/posts/{POST_ID}/bookmark", json={}, headers=h)
    assert r.status_code == 200
    assert r.json()["bookmarked"] is (not before)
    mid = requests.get(f"{BASE_URL}/api/posts/{POST_ID}", headers=h).json()["is_bookmarked"]
    assert mid is (not before)
    # restore
    r2 = requests.post(f"{BASE_URL}/api/posts/{POST_ID}/bookmark", json={}, headers=h)
    assert r2.json()["bookmarked"] is before
    assert requests.get(f"{BASE_URL}/api/posts/{POST_ID}", headers=h).json()["is_bookmarked"] is before
