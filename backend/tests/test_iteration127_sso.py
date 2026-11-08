"""Iteration 127 — BRUNO SSO (OAuth2 code + PKCE / OIDC) end-to-end against the preview API."""
import base64
import hashlib
import os
import secrets
import time
from urllib.parse import parse_qs, urlparse

import pytest
import requests

from _creds import TEST_PASSWORD  # noqa: E402

BASE = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
EMAIL = "newtest@bruno.com"
HIVE_REDIRECT = "https://ovc-hive--7yhvx72h.preview.emergentagent.com/auth/callback"


def b64u(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


@pytest.fixture(scope="module")
def bruno_token():
    r = requests.post(f"{BASE}/api/auth/login", json={"email": EMAIL, "password": TEST_PASSWORD})
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


@pytest.fixture(scope="module")
def h(bruno_token):
    return {"Authorization": f"Bearer {bruno_token}"}


def pkce():
    v = b64u(secrets.token_bytes(32))
    return v, b64u(hashlib.sha256(v.encode()).digest())


def test_discovery_and_jwks():
    d = requests.get(f"{BASE}/api/sso/.well-known/openid-configuration").json()
    assert d["issuer"].endswith("/api/sso") and d["code_challenge_methods_supported"] == ["S256"]
    assert d["authorization_endpoint"].endswith("/sso/authorize")
    j = requests.get(f"{BASE}/api/sso/.well-known/jwks.json").json()
    assert j["keys"] and j["keys"][0]["kty"] == "RSA" and j["keys"][0]["kid"]


def test_authorize_redirects_to_frontend():
    r = requests.get(f"{BASE}/api/sso/authorize", params={"client_id": "hive", "state": "x"}, allow_redirects=False)
    assert r.status_code == 302 and "/sso/authorize?client_id=hive" in r.headers["location"]


def test_prepare_rejects_bad_redirect_and_pkce(h):
    v, ch = pkce()
    bad = requests.get(f"{BASE}/api/sso/authorize/prepare", headers=h, params={"client_id": "hive", "redirect_uri": "https://evil.example/cb", "state": "s", "code_challenge": ch})
    assert bad.status_code == 400 and bad.json()["detail"]["error"] == "invalid_redirect_uri"
    bad2 = requests.get(f"{BASE}/api/sso/authorize/prepare", headers=h, params={"client_id": "hive", "redirect_uri": HIVE_REDIRECT, "state": "s", "code_challenge": "short", "code_challenge_method": "plain"})
    assert bad2.status_code == 400
    unk = requests.get(f"{BASE}/api/sso/authorize/prepare", headers=h, params={"client_id": "deal", "redirect_uri": HIVE_REDIRECT, "state": "s", "code_challenge": ch})
    assert unk.status_code == 400 and unk.json()["detail"]["error"] == "invalid_client"


def test_prepare_without_session_needs_login():
    v, ch = pkce()
    r = requests.get(f"{BASE}/api/sso/authorize/prepare", params={"client_id": "hive", "redirect_uri": HIVE_REDIRECT, "state": "s", "code_challenge": ch})
    assert r.status_code == 200 and r.json().get("needs_login") is True


def _full_flow(h, prompt=None, scope="openid profile email handle chat:read chat:write ai:read"):
    v, ch = pkce()
    state = secrets.token_urlsafe(12)
    params = {"client_id": "hive", "redirect_uri": HIVE_REDIRECT, "state": state, "code_challenge": ch, "scope": scope, "nonce": "n1"}
    if prompt:
        params["prompt"] = prompt
    p = requests.get(f"{BASE}/api/sso/authorize/prepare", headers=h, params=params)
    assert p.status_code == 200, p.text
    prep = p.json()
    assert prep["client"]["name"] == "HIVE" and prep["rid"] and prep["csrf"]
    a = requests.post(f"{BASE}/api/sso/authorize/approve", headers=h, json={"rid": prep["rid"], "csrf": prep["csrf"], "approved": True})
    assert a.status_code == 200, a.text
    red = a.json()["redirect"]
    assert red.startswith(HIVE_REDIRECT + "?")
    q = parse_qs(urlparse(red).query)
    assert q["state"] == [state]
    code = q["code"][0]
    return code, v, prep


def test_code_flow_tokens_userinfo_session(h):
    code, v, prep = _full_flow(h, prompt="consent")
    # wrong verifier -> invalid_grant, and the code is consumed (one-time)
    bad = requests.post(f"{BASE}/api/sso/token", data={"grant_type": "authorization_code", "client_id": "hive", "code": code, "redirect_uri": HIVE_REDIRECT, "code_verifier": "x" * 50})
    assert bad.status_code == 400 and bad.json()["detail"]["error"] == "invalid_grant"
    again = requests.post(f"{BASE}/api/sso/token", data={"grant_type": "authorization_code", "client_id": "hive", "code": code, "redirect_uri": HIVE_REDIRECT, "code_verifier": v})
    assert again.status_code == 400  # one-time use enforced even after a failed attempt
    code, v, prep = _full_flow(h)
    tok = requests.post(f"{BASE}/api/sso/token", data={"grant_type": "authorization_code", "client_id": "hive", "code": code, "redirect_uri": HIVE_REDIRECT, "code_verifier": v})
    assert tok.status_code == 200, tok.text
    t = tok.json()
    assert t["token_type"] == "Bearer" and t["expires_in"] == 900 and t["refresh_token"] and t["id_token"]
    assert "no-store" in tok.headers.get("cache-control", "")
    ah = {"Authorization": f"Bearer {t['access_token']}"}
    ui = requests.get(f"{BASE}/api/sso/userinfo", headers=ah).json()
    assert ui["sub"] and ui["user_id"] == ui["sub"] and "handle" in ui and ui.get("name")
    assert "email_verified" in ui and "locale" in ui
    s = requests.get(f"{BASE}/api/sso/session", headers=ah).json()
    assert s["active"] is True and s["user_id"] == ui["sub"]
    # id_token header has kid matching JWKS
    import json as _j
    hdr = _j.loads(base64.urlsafe_b64decode(t["id_token"].split(".")[0] + "=="))
    kids = [k["kid"] for k in requests.get(f"{BASE}/api/sso/.well-known/jwks.json").json()["keys"]]
    assert hdr["alg"] == "RS256" and hdr["kid"] in kids
    # legacy Bruno token must NOT work on SSO endpoints
    assert requests.get(f"{BASE}/api/sso/userinfo", headers=h).status_code == 401
    # refresh rotation + replay detection
    r1 = requests.post(f"{BASE}/api/sso/token", data={"grant_type": "refresh_token", "client_id": "hive", "refresh_token": t["refresh_token"]})
    assert r1.status_code == 200 and r1.json()["refresh_token"] != t["refresh_token"]
    replay = requests.post(f"{BASE}/api/sso/token", data={"grant_type": "refresh_token", "client_id": "hive", "refresh_token": t["refresh_token"]})
    assert replay.status_code == 400
    # replay revoked the family -> session no longer active
    assert requests.get(f"{BASE}/api/sso/session", headers=ah).status_code == 401
    new_rt = r1.json()["refresh_token"]
    assert requests.post(f"{BASE}/api/sso/token", data={"grant_type": "refresh_token", "client_id": "hive", "refresh_token": new_rt}).status_code == 400


def test_silent_sso_after_consent_and_chat_api(h):
    # a consent already exists from the previous test -> auto_approve
    v, ch = pkce()
    p = requests.get(f"{BASE}/api/sso/authorize/prepare", headers=h, params={"client_id": "hive", "redirect_uri": HIVE_REDIRECT, "state": "s2", "code_challenge": ch, "scope": "openid profile chat:read chat:write ai:read"}).json()
    assert p["auto_approve"] is True
    a = requests.post(f"{BASE}/api/sso/authorize/approve", headers=h, json={"rid": p["rid"], "csrf": p["csrf"], "approved": True}).json()
    code = parse_qs(urlparse(a["redirect"]).query)["code"][0]
    t = requests.post(f"{BASE}/api/sso/token", data={"grant_type": "authorization_code", "client_id": "hive", "code": code, "redirect_uri": HIVE_REDIRECT, "code_verifier": v}).json()
    ah = {"Authorization": f"Bearer {t['access_token']}"}
    convs = requests.get(f"{BASE}/api/sso/chat/conversations", headers=ah)
    assert convs.status_code == 200 and "conversations" in convs.json()
    ai = requests.get(f"{BASE}/api/sso/ai/conversations", headers=ah)
    assert ai.status_code == 200
    # send a message to another user through the app API (idempotent)
    other = requests.get(f"{BASE}/api/search", headers=h, params={"q": "viewer", "type": "people"}).json()
    people = other.get("people") or other.get("results", {}).get("people") or []
    if people:
        pid = people[0].get("id") or people[0].get("user_id")
        chat = requests.post(f"{BASE}/api/sso/chat/conversations", headers=ah, params={"participant_id": pid}).json()
        key = secrets.token_hex(8)
        m1 = requests.post(f"{BASE}/api/sso/chat/conversations/{chat['id']}/messages", headers=ah, json={"content": "hola desde HIVE (test)", "idempotency_key": key})
        assert m1.status_code == 200, m1.text
        m2 = requests.post(f"{BASE}/api/sso/chat/conversations/{chat['id']}/messages", headers=ah, json={"content": "hola desde HIVE (test)", "idempotency_key": key})
        assert m2.json()["id"] == m1.json()["id"]
        msgs = requests.get(f"{BASE}/api/sso/chat/conversations/{chat['id']}/messages", headers=ah, params={"limit": 5}).json()
        assert any(m["id"] == m1.json()["id"] for m in msgs["messages"])
        assert requests.post(f"{BASE}/api/sso/chat/conversations/{chat['id']}/read", headers=ah).json()["ok"] is True
        assert requests.post(f"{BASE}/api/sso/chat/conversations/{chat['id']}/typing", headers=ah).json()["ok"] is True
        assert requests.delete(f"{BASE}/api/sso/chat/conversations/{chat['id']}/messages/{m1.json()['id']}", headers=ah).json()["ok"] is True
    # scope enforcement: token without chat scopes
    v2, ch2 = pkce()
    p2 = requests.get(f"{BASE}/api/sso/authorize/prepare", headers=h, params={"client_id": "hive", "redirect_uri": HIVE_REDIRECT, "state": "s3", "code_challenge": ch2, "scope": "openid"}).json()
    a2 = requests.post(f"{BASE}/api/sso/authorize/approve", headers=h, json={"rid": p2["rid"], "csrf": p2["csrf"], "approved": True}).json()
    code2 = parse_qs(urlparse(a2["redirect"]).query)["code"][0]
    t2 = requests.post(f"{BASE}/api/sso/token", data={"grant_type": "authorization_code", "client_id": "hive", "code": code2, "redirect_uri": HIVE_REDIRECT, "code_verifier": v2}).json()
    assert requests.get(f"{BASE}/api/sso/chat/conversations", headers={"Authorization": f"Bearer {t2['access_token']}"}).status_code == 403


def test_handle_check_and_connected_apps_revoke(h):
    r = requests.get(f"{BASE}/api/sso/handle/check", params={"handle": "ab"}).json()
    assert r["available"] is False and r["reason"] == "invalid"
    r2 = requests.get(f"{BASE}/api/sso/handle/check", params={"handle": f"qa_{secrets.token_hex(3)}"}).json()
    assert r2["available"] is True
    apps = requests.get(f"{BASE}/api/sso/connected-apps", headers=h).json()["apps"]
    assert any(a["client_id"] == "hive" for a in apps)
    # active token, then revoke -> token rejected, consent gone
    v, ch = pkce()
    p = requests.get(f"{BASE}/api/sso/authorize/prepare", headers=h, params={"client_id": "hive", "redirect_uri": HIVE_REDIRECT, "state": "s4", "code_challenge": ch}).json()
    a = requests.post(f"{BASE}/api/sso/authorize/approve", headers=h, json={"rid": p["rid"], "csrf": p["csrf"], "approved": True}).json()
    code = parse_qs(urlparse(a["redirect"]).query)["code"][0]
    t = requests.post(f"{BASE}/api/sso/token", data={"grant_type": "authorization_code", "client_id": "hive", "code": code, "redirect_uri": HIVE_REDIRECT, "code_verifier": v}).json()
    ah = {"Authorization": f"Bearer {t['access_token']}"}
    assert requests.get(f"{BASE}/api/sso/session", headers=ah).status_code == 200
    rv = requests.delete(f"{BASE}/api/sso/connected-apps/hive", headers=h).json()
    assert rv["ok"] is True
    assert requests.get(f"{BASE}/api/sso/session", headers=ah).status_code == 401
    assert not any(a["client_id"] == "hive" for a in requests.get(f"{BASE}/api/sso/connected-apps", headers=h).json()["apps"])
    # deny flow returns access_denied to the app
    v, ch = pkce()
    p = requests.get(f"{BASE}/api/sso/authorize/prepare", headers=h, params={"client_id": "hive", "redirect_uri": HIVE_REDIRECT, "state": "s5", "code_challenge": ch}).json()
    assert p["auto_approve"] is False
    d = requests.post(f"{BASE}/api/sso/authorize/approve", headers=h, json={"rid": p["rid"], "csrf": "wrong", "approved": True})
    assert d.status_code == 400
    p = requests.get(f"{BASE}/api/sso/authorize/prepare", headers=h, params={"client_id": "hive", "redirect_uri": HIVE_REDIRECT, "state": "s5", "code_challenge": ch}).json()
    d = requests.post(f"{BASE}/api/sso/authorize/approve", headers=h, json={"rid": p["rid"], "csrf": p["csrf"], "approved": False}).json()
    assert "error=access_denied" in d["redirect"] and "state=s5" in d["redirect"]


def test_logout_endpoint_and_security_headers(h):
    r = requests.get(f"{BASE}/api/sso/logout", params={"client_id": "hive", "post_logout_redirect_uri": "https://evil.example/"}, allow_redirects=False)
    assert r.status_code == 400
    r = requests.get(f"{BASE}/api/sso/logout", params={"client_id": "hive", "post_logout_redirect_uri": HIVE_REDIRECT, "state": "z"}, allow_redirects=False)
    assert r.status_code == 200 and HIVE_REDIRECT in r.text and r.headers.get("x-frame-options") == "DENY" and "frame-ancestors" in r.headers.get("content-security-policy", "")


def test_inbound_requires_valid_signature():
    r = requests.post(f"{BASE}/api/sso/chat/inbound", json={"client_id": "hive", "user_id": "x", "content": "hi"}, headers={"X-Bruno-Signature": "t=1,v1=bad"})
    assert r.status_code == 401


def test_legacy_login_and_core_endpoints_unaffected(h):
    assert requests.get(f"{BASE}/api/auth/me", headers=h).status_code == 200
    assert requests.get(f"{BASE}/api/chats", headers=h).status_code == 200
    assert requests.get(f"{BASE}/api/posts/reels", headers=h).status_code in (200, 404)
