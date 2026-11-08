# Iteration 126: global search (people / hashtags / suggest) + AI translate hashtag preservation
import os
import pytest
import requests
from _creds import TEST_PASSWORD  # noqa: E402

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")


def _handles(data):
    items = data.get("results") or data.get("items") or data.get("people") or data.get("users") or []
    if isinstance(data, list):
        items = data
    out = []
    for it in items:
        out.append(str(it.get("handle") or it.get("username") or (it.get("meta") or {}).get("username") or "").lower())
    return out, items


@pytest.fixture(scope="module")
def token():
    r = requests.post(f"{BASE_URL}/api/auth/login", json={"email": "newtest@bruno.com", "password": TEST_PASSWORD})
    if r.status_code != 200:
        pytest.skip("login failed")
    return r.json().get("access_token") or r.json().get("token")


# --- Search: people ---
@pytest.mark.parametrize("q", ["viewer dos", "viewerdos", "viewer_dos"])
def test_people_search_finds_viewer(q):
    r = requests.get(f"{BASE_URL}/api/search", params={"type": "people", "q": q})
    assert r.status_code == 200, r.text
    handles, items = _handles(r.json())
    print(q, handles[:5])
    assert any("viewer" in h for h in handles) or "3636b29b" in r.text, r.text[:400]


def test_people_search_accent_insensitive():
    r = requests.get(f"{BASE_URL}/api/search", params={"type": "people", "q": "víewer"})
    assert r.status_code == 200
    handles, items = _handles(r.json())
    print(handles[:5])
    assert len(items) > 0


# --- Search: hashtags ---
@pytest.mark.parametrize("q", ["testsound", "#TestSound"])
def test_hashtag_search(q):
    r = requests.get(f"{BASE_URL}/api/search", params={"type": "hashtags", "q": q})
    assert r.status_code == 200
    assert "testsound" in r.text.lower(), r.text[:400]


def test_hashtag_search_prefix_multiple():
    r = requests.get(f"{BASE_URL}/api/search", params={"type": "hashtags", "q": "test"})
    assert r.status_code == 200
    _, items = _handles(r.json())
    print([i.get("title") for i in items])
    assert len(items) >= 2


def test_suggest():
    r = requests.get(f"{BASE_URL}/api/search/suggest", params={"q": "view"})
    assert r.status_code == 200
    print(r.text[:400])
    assert "viewer" in r.text.lower()


# --- AI translate preserves #hashtags, @mentions, URLs ---
def test_translate_preserves_tokens(token):
    r = requests.post(f"{BASE_URL}/api/ai/translate",
                      json={"text": "Hola amigos #BRUNO @viewerdos mira https://brunocard.com", "target": "en"},
                      headers={"Authorization": f"Bearer {token}"}, timeout=60)
    assert r.status_code == 200, r.text
    d = r.json()
    tr = d.get("translated") or d.get("translation") or d.get("text") or ""
    print(d)
    assert "#BRUNO" in tr
    assert "@viewerdos" in tr
    assert "https://brunocard.com" in tr
    assert "hola" not in tr.lower()


def test_translate_reel_caption(token):
    r = requests.post(f"{BASE_URL}/api/ai/translate",
                      json={"text": "TEST_sound reel 1 #testsound", "target": "en"},
                      headers={"Authorization": f"Bearer {token}"}, timeout=60)
    assert r.status_code == 200
    assert "#testsound" in r.text


# --- Regressions found in iteration 126 ---
def test_translate_cached_has_no_wrapping_quotes(token):
    h = {"Authorization": f"Bearer {token}"}
    body = {"text": "TEST_sound reel 1 #testsound", "target": "en"}
    requests.post(f"{BASE_URL}/api/ai/translate", json=body, headers=h, timeout=60)
    r = requests.post(f"{BASE_URL}/api/ai/translate", json=body, headers=h, timeout=60)
    tr = r.json()["translated"]
    assert not tr.startswith('"'), f"cached translation leaks prompt delimiters: {tr!r}"


def test_hashtag_page_matches_search_index():
    s = requests.get(f"{BASE_URL}/api/search", params={"type": "hashtags", "q": "testsound"}).json()
    assert "testsound" in str(s).lower()
    posts = requests.get(f"{BASE_URL}/api/social/hashtag/testsound").json()
    assert len(posts) > 0, "search index counts #testsound (from content) but /social/hashtag/testsound returns []"


def test_hashtag_endpoint_regex_safe():
    r = requests.get(f"{BASE_URL}/api/social/hashtag/(")
    assert r.status_code < 500
