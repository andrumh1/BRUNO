"""SSO whitelist HIVE + resume tras login. In-process (TestClient) con SSO_ENABLED=true solo para este proceso."""
import hashlib
import base64
import os
import re
import secrets
import sys

os.environ["SSO_ENABLED"] = "true"
sys.path.insert(0, "/app/backend")

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

PROD_CB = "https://hivemsn.com/auth/callback"
PREVIEW_CB = "https://ovc-hive--7yhvx72h.preview.emergentagent.com/auth/callback"
QA = re.search(r"testa@brunoqa\.com\s*/\s*(\S+)", open("/app/memory/test_credentials.md", encoding="utf-8").read()).group(1)


def _pkce():
    v = secrets.token_urlsafe(48)
    return v, base64.urlsafe_b64encode(hashlib.sha256(v.encode()).digest()).rstrip(b"=").decode()


@pytest.fixture(scope="module")
def client():
    from server import app
    with TestClient(app) as c:
        yield c


@pytest.fixture(scope="module")
def auth(client):
    r = client.post("/api/auth/login", json={"email": "testa@brunoqa.com", "password": QA})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def _sync_db():
    from pymongo import MongoClient
    return MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]


def test_whitelist_contains_prod_and_preview(client):
    c = _sync_db().sso_clients.find_one({"client_id": "hive"}, {"_id": 0, "redirect_uris": 1})
    assert PROD_CB in c["redirect_uris"] and PREVIEW_CB in c["redirect_uris"], c


def test_prepare_prod_callback_no_whitelist_error(client, auth):
    _, ch = _pkce()
    r = client.get("/api/sso/authorize/prepare", params={"client_id": "hive", "redirect_uri": PROD_CB, "state": "st1", "code_challenge": ch, "scope": "openid profile"}, headers=auth)
    assert r.status_code == 200, r.text
    d = r.json()
    assert "error" not in d and d.get("rid") and d.get("auto_approve") is True


def test_unregistered_callback_still_rejected(client, auth):
    _, ch = _pkce()
    r = client.get("/api/sso/authorize/prepare", params={"client_id": "hive", "redirect_uri": "https://evil.example/cb", "state": "st", "code_challenge": ch}, headers=auth)
    assert r.status_code == 400 and r.json()["detail"]["error"] == "invalid_redirect_uri"


def test_full_authorize_redirects_to_hive_with_code(client, auth):
    verifier, ch = _pkce()
    p = client.get("/api/sso/authorize/prepare", params={"client_id": "hive", "redirect_uri": PROD_CB, "state": "xyz-123", "code_challenge": ch}, headers=auth).json()
    a = client.post("/api/sso/authorize/approve", json={"rid": p["rid"], "csrf": p["csrf"], "approved": True}, headers=auth)
    assert a.status_code == 200, a.text
    red = a.json()["redirect"]
    assert red.startswith(PROD_CB + "?") and "code=" in red and "state=xyz-123" in red
    code = re.search(r"code=([^&]+)", red).group(1)
    t = client.post("/api/sso/token", data={"grant_type": "authorization_code", "client_id": "hive", "code": code, "redirect_uri": PROD_CB, "code_verifier": verifier})
    assert t.status_code == 200, t.text
    assert t.json().get("access_token") and t.json().get("id_token")


def test_seed_merges_defaults_without_dropping_existing(client):
    from routers.sso import seed_clients
    sdb = _sync_db()
    saved = os.environ.pop("SSO_HIVE_REDIRECT_URIS", None)
    try:
        sdb.sso_clients.update_one({"client_id": "hive"}, {"$set": {"redirect_uris": [PREVIEW_CB]}})
        client.portal.call(seed_clients)
        assert sdb.sso_clients.find_one({"client_id": "hive"})["redirect_uris"] == [PREVIEW_CB, PROD_CB]
        os.environ["SSO_HIVE_REDIRECT_URIS"] = PREVIEW_CB
        client.portal.call(seed_clients)
        assert sdb.sso_clients.find_one({"client_id": "hive"})["redirect_uris"] == [PREVIEW_CB, PROD_CB]
    finally:
        if saved is not None:
            os.environ["SSO_HIVE_REDIRECT_URIS"] = saved
        else:
            os.environ.pop("SSO_HIVE_REDIRECT_URIS", None)
        client.portal.call(seed_clients)
