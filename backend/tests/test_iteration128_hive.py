"""Iteration 128 — HIVE adjustments: first_party, prompt=none, web_message, back-channel logout, chat sync flag."""
import base64
import hashlib
import json
import os
import secrets
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import parse_qs, urlparse

import pytest
import requests

from _creds import TEST_PASSWORD  # noqa: E402

BASE = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
PROD_CB = "https://hivemsn.com/auth/callback"
PREV_CB = "https://ovc-hive--7yhvx72h.preview.emergentagent.com/auth/callback"


def b64u(b):
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


def pkce():
    v = b64u(secrets.token_bytes(32))
    return v, b64u(hashlib.sha256(v.encode()).digest())


@pytest.fixture(scope="module")
def h():
    r = requests.post(f"{BASE}/api/auth/login", json={"email": "newtest@bruno.com", "password": TEST_PASSWORD})
    assert r.status_code == 200
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture(scope="module")
def admin_h():
    r = requests.post(f"{BASE}/api/auth/login", json={"email": "testc@brunoqa.com", "password": os.environ.get("TEST_ADMIN_PASSWORD", "Prueba1234!")})
    if r.status_code != 200:
        pytest.skip("no admin account")
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def _flow(h, redirect, extra=None):
    v, ch = pkce()
    params = {"client_id": "hive", "redirect_uri": redirect, "state": "st", "code_challenge": ch, "scope": "openid profile chat:read chat:write", **(extra or {})}
    p = requests.get(f"{BASE}/api/sso/authorize/prepare", headers=h, params=params)
    assert p.status_code == 200, p.text
    prep = p.json()
    if prep.get("redirect"):
        return prep, None, v
    a = requests.post(f"{BASE}/api/sso/authorize/approve", headers=h, json={"rid": prep["rid"], "csrf": prep["csrf"], "approved": True}).json()
    return prep, a, v


def test_hive_client_whitelist_and_first_party(h):
    for cb in (PROD_CB, PREV_CB):
        prep, a, v = _flow(h, cb)
        assert prep["auto_approve"] is True and prep["client"]["first_party"] is True  # no consent screen for OVC first-party apps
        assert a["redirect"].startswith(cb + "?") and "code=" in a["redirect"]
    bad = requests.get(f"{BASE}/api/sso/authorize/prepare", headers=h, params={"client_id": "hive", "redirect_uri": "https://hivemsn.com/other", "state": "s", "code_challenge": pkce()[1]})
    assert bad.status_code == 400 and bad.json()["detail"]["error"] == "invalid_redirect_uri"
    # public client: client_secret not required
    prep, a, v = _flow(h, PROD_CB)
    code = parse_qs(urlparse(a["redirect"]).query)["code"][0]
    t = requests.post(f"{BASE}/api/sso/token", data={"grant_type": "authorization_code", "client_id": "hive", "code": code, "redirect_uri": PROD_CB, "code_verifier": v})
    assert t.status_code == 200 and t.json()["access_token"]


def test_prompt_none_with_and_without_session(h):
    prep, a, v = _flow(h, PROD_CB, {"prompt": "none"})
    assert prep["auto_approve"] is True and "code=" in a["redirect"]
    r = requests.get(f"{BASE}/api/sso/authorize/prepare", params={"client_id": "hive", "redirect_uri": PROD_CB, "state": "s9", "code_challenge": pkce()[1], "prompt": "none"}).json()
    assert r["redirect"].startswith(PROD_CB) and "error=login_required" in r["redirect"] and "state=s9" in r["redirect"]


def test_web_message_response_mode(h):
    prep, a, v = _flow(h, PROD_CB, {"response_mode": "web_message"})
    assert prep["response_mode"] == "web_message" and prep["redirect_origin"] == "https://hivemsn.com"
    assert a["response_mode"] == "web_message" and a["response"]["code"] and a["response"]["state"] == "st" and a["redirect_origin"] == "https://hivemsn.com"
    bad = requests.get(f"{BASE}/api/sso/authorize/prepare", headers=h, params={"client_id": "hive", "redirect_uri": PROD_CB, "state": "s", "code_challenge": pkce()[1], "response_mode": "fragment"})
    assert bad.status_code == 400


def test_post_logout_whitelist():
    ok = requests.get(f"{BASE}/api/sso/logout", params={"client_id": "hive", "post_logout_redirect_uri": "https://hivemsn.com/login"}, allow_redirects=False)
    assert ok.status_code == 200 and "https://hivemsn.com/login" in ok.text
    bad = requests.get(f"{BASE}/api/sso/logout", params={"client_id": "hive", "post_logout_redirect_uri": PREV_CB}, allow_redirects=False)
    assert bad.status_code == 400


class _Catcher(BaseHTTPRequestHandler):
    got = []

    def do_POST(self):
        n = int(self.headers.get("content-length") or 0)
        _Catcher.got.append({"headers": dict(self.headers), "body": self.rfile.read(n).decode()})
        self.send_response(200)
        self.end_headers()

    def log_message(self, *a):
        pass


def test_backchannel_logout_delivery(h, admin_h):
    """Real delivery of an OIDC logout_token to a local receiver (same container), then the result against hivemsn.com."""
    srv = HTTPServer(("127.0.0.1", 8099), _Catcher)
    th = threading.Thread(target=srv.serve_forever, daemon=True)
    th.start()
    orig = requests.get(f"{BASE}/api/sso/admin/clients", headers=admin_h).json()["clients"]
    hive = next(c for c in orig if c["client_id"] == "hive")
    try:
        requests.patch(f"{BASE}/api/sso/admin/clients/hive", headers=admin_h, json={"backchannel_logout_uri": "http://127.0.0.1:8099/backchannel"})
        prep, a, v = _flow(h, PROD_CB)
        code = parse_qs(urlparse(a["redirect"]).query)["code"][0]
        t = requests.post(f"{BASE}/api/sso/token", data={"grant_type": "authorization_code", "client_id": "hive", "code": code, "redirect_uri": PROD_CB, "code_verifier": v}).json()
        ah = {"Authorization": f"Bearer {t['access_token']}"}
        assert requests.get(f"{BASE}/api/sso/session", headers=ah).status_code == 200
        r = requests.post(f"{BASE}/api/sso/connected-apps/logout-all", headers=h).json()
        assert r["sessions_closed"] >= 1
        assert _Catcher.got, "back-channel logout not received"
        rec = _Catcher.got[-1]
        body = parse_qs(rec["body"])
        lt = body["logout_token"][0]
        hdr = json.loads(base64.urlsafe_b64decode(lt.split(".")[0] + "=="))
        payload = json.loads(base64.urlsafe_b64decode(lt.split(".")[1] + "=="))
        assert hdr["alg"] == "RS256" and hdr["kid"] and hdr["typ"] == "logout+jwt"
        assert payload["aud"] == "hive" and payload["sid"] and "http://schemas.openid.net/event/backchannel-logout" in payload["events"]
        assert rec["headers"].get("X-Bruno-Signature", "").startswith("t=")
        assert requests.get(f"{BASE}/api/sso/session", headers=ah).status_code == 401
        # the real HIVE endpoint (may not be live yet): just record the outcome
        requests.patch(f"{BASE}/api/sso/admin/clients/hive", headers=admin_h, json={"backchannel_logout_uri": "https://hivemsn.com/api/auth/bruno/backchannel-logout"})
        real = requests.post(f"{BASE}/api/sso/admin/clients/hive/test-backchannel", headers=admin_h).json()["results"]
        print("HIVEMSN backchannel result:", real)
    finally:
        requests.patch(f"{BASE}/api/sso/admin/clients/hive", headers=admin_h, json={"backchannel_logout_uri": hive.get("backchannel_logout_uri") or "https://hivemsn.com/api/auth/bruno/backchannel-logout"})
        srv.shutdown()


def test_chat_api_under_flag(h):
    prep, a, v = _flow(h, PROD_CB)
    code = parse_qs(urlparse(a["redirect"]).query)["code"][0]
    t = requests.post(f"{BASE}/api/sso/token", data={"grant_type": "authorization_code", "client_id": "hive", "code": code, "redirect_uri": PROD_CB, "code_verifier": v}).json()
    ah = {"Authorization": f"Bearer {t['access_token']}"}
    r = requests.get(f"{BASE}/api/sso/chat/conversations", headers=ah)
    flag_on = os.environ.get("HIVE_CHAT_SYNC_ENABLED", "true").lower() in ("1", "true", "yes")
    assert r.status_code == (200 if flag_on else 404)
    if flag_on and r.json()["conversations"]:
        cid = r.json()["conversations"][0]["id"]
        msgs = requests.get(f"{BASE}/api/sso/chat/conversations/{cid}/messages", headers=ah, params={"limit": 3}).json()["messages"]
        if msgs:
            d = requests.post(f"{BASE}/api/sso/chat/conversations/{cid}/delivered", headers=ah, json=[m["id"] for m in msgs])
            assert d.status_code == 200 and d.json()["ok"] is True
