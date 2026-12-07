# HIVE shortcuts + OIDC discovery regression tests
import os
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE_URL:
    with open("/app/frontend/.env") as f:
        for line in f:
            if line.startswith("REACT_APP_BACKEND_URL="):
                BASE_URL = line.split("=", 1)[1].strip().rstrip("/")


# OIDC discovery
def test_openid_configuration():
    r = requests.get(f"{BASE_URL}/api/sso/.well-known/openid-configuration", timeout=20)
    assert r.status_code == 200
    d = r.json()
    assert d["response_modes_supported"] == ["query", "web_message"]
    assert d["prompt_values_supported"] == ["none", "login", "consent"]
    assert d.get("issuer")
    assert d.get("authorization_endpoint")


# Brand asset
def test_hive_logo_asset():
    r = requests.get(f"{BASE_URL}/brand/hive-icon-3d-128.png", timeout=20)
    assert r.status_code == 200
    assert r.headers.get("content-type", "").startswith("image/png")
    assert len(r.content) > 100


def test_hive_logo_large_asset():
    r = requests.get(f"{BASE_URL}/brand/hive-icon-3d.png", timeout=20)
    assert r.status_code == 200
    assert r.headers.get("content-type", "").startswith("image/png")


# HIVE relay status
def test_hive_status():
    r = requests.get(f"{BASE_URL}/api/ovc/hive/status", timeout=20)
    assert r.status_code == 200
    d = r.json()
    assert d.get("relay_configured") is True
    assert d.get("chat_sync_enabled") is True
