# Batch 5 (iter 157): @@ login normalization, B plans checkout, link preview, share OG, group posts (media max)
import os
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
VID1 = "https://res.cloudinary.com/dnov3nwy6/video/upload/f_mp4,vc_h264,ac_aac,br_1500k,w_720,c_limit/v1781629475/bruno/b6a3059d-3c5c-4ffd-9fc2-b8dff4a420b9/mhicrxcvu7yo6xtqt9qe.mp4"
IMG1 = "https://res.cloudinary.com/dnov3nwy6/image/upload/v1789088022/bruno/b6a3059d-3c5c-4ffd-9fc2-b8dff4a420b9/be2vctj3kw7ipedqcniv.png"
CREATED = []


def _login(ident, pw="Test1234!"):
    return requests.post(f"{API}/auth/login", json={"identifier": ident, "password": pw}, timeout=30)


@pytest.fixture(scope="module")
def s():
    r = _login("@viewerdos")
    if r.status_code != 200:
        pytest.skip(f"login failed {r.status_code}")
    ss = requests.Session()
    tok = r.json().get("token") or r.json().get("access_token")
    if tok:
        ss.headers["Authorization"] = f"Bearer {tok}"
    ss.cookies.update(r.cookies)
    yield ss
    for pid in CREATED:
        ss.delete(f"{API}/posts/{pid}", timeout=30)


# --- Login @ normalization
@pytest.mark.parametrize("ident", ["@@viewerdos", "viewerdos", "@viewerdos"])
def test_login_variants(ident):
    r = _login(ident)
    assert r.status_code == 200, r.text[:300]
    assert (r.json().get("user") or {}).get("username") == "viewerdos"


# --- Plans checkout
@pytest.mark.parametrize("plan", ["A", "B"])
def test_plan_checkout(plan):
    r = requests.post(f"{API}/bruno-service/plans/{plan}/checkout", json={"market": "US", "email": "qa-planb@bruno.test"},
                      headers={"Origin": BASE_URL}, timeout=40)
    assert r.status_code == 200, r.text[:300]
    assert "checkout.stripe.com" in r.json().get("url", "")


def test_plans_names():
    r = requests.get(f"{API}/bruno-service/plans", timeout=30)
    assert r.status_code == 200
    txt = r.text
    assert "B-MALL" in txt or "B-Mall" in txt, txt[:500]


# --- Link preview
def test_link_preview_ok(s):
    r = s.get(f"{API}/link-preview", params={"url": "https://github.com/"}, timeout=30)
    assert r.status_code == 200, r.text[:300]
    assert "GitHub" in (r.json().get("title") or "")


@pytest.mark.parametrize("url", ["http://127.0.0.1/", "ftp://x.example"])
def test_link_preview_bad(s, url):
    r = s.get(f"{API}/link-preview", params={"url": url}, timeout=30)
    assert r.status_code == 400, r.text[:300]


def test_upload_limits(s):
    r = s.get(f"{API}/upload/limits", timeout=30)
    assert r.status_code == 200
    assert r.json().get("post_media_max") == 10


# --- Group posts
def test_too_many_media(s):
    media = [{"type": "image", "url": IMG1}] * 11
    r = s.post(f"{API}/posts", json={"content": "TEST_GRUPO 11", "media": media}, timeout=30)
    assert r.status_code == 400
    assert "too_many_media" in r.text
    if r.status_code == 200:
        CREATED.append(r.json()["id"])


def test_group_post_and_share_og(s):
    media = [{"type": "image", "url": IMG1}] * 3 + [{"type": "video", "url": VID1, "mp4_url": VID1, "duration": 13.419}] * 2  # float duration from Cloudinary (was 500)
    r = s.post(f"{API}/posts", json={"content": "TEST_GRUPO api", "media": media,
                                    "link_preview": {"url": "https://github.com/", "title": "GitHub"}}, timeout=30)
    assert r.status_code in (200, 201), r.text[:300]
    pid = r.json()["id"]
    CREATED.append(pid)
    g = s.get(f"{API}/posts/{pid}", timeout=30)
    assert g.status_code == 200
    d = g.json()
    d = d.get("post", d)
    assert len(d["media"]) == 5
    assert (d.get("link_preview") or {}).get("title") == "GitHub"
    og = requests.get(f"{API}/share/p/{pid}", timeout=30)
    assert og.status_code == 200
    assert 'og:title' in og.text and ('og:image' in og.text or 'og:description' in og.text)
