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


# Brand assets (official owner icon)
import pytest

@pytest.mark.parametrize("path,min_size", [("hive-icon.png", 1_000_000), ("hive-icon-512.png", 10_000), ("hive-icon-128.png", 1_000)])
def test_hive_logo_assets(path, min_size):
    r = requests.get(f"{BASE_URL}/brand/{path}", timeout=30)
    assert r.status_code == 200
    assert r.headers.get("content-type", "").startswith("image/png")
    assert len(r.content) > min_size


@pytest.mark.parametrize("path", ["hive-icon-3d.png", "hive-icon-3d-128.png"])
def test_old_3d_assets_removed(path):
    r = requests.get(f"{BASE_URL}/brand/{path}", timeout=20)
    assert r.status_code == 404 or not r.headers.get("content-type", "").startswith("image/png")


# HIVE relay status
def test_hive_status():
    r = requests.get(f"{BASE_URL}/api/ovc/hive/status", timeout=20)
    assert r.status_code == 200
    d = r.json()
    assert d.get("relay_configured") is True
    assert d.get("chat_sync_enabled") is True
