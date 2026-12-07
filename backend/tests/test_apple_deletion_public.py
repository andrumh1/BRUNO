# Public-URL regression: Sign in with Apple config/challenge/login + real account deletion (API) + IAP flag off
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
PWD = "Prueba1234!"


def _register(prefix="tdel"):
    h = f"{prefix}{uuid.uuid4().hex[:8]}"
    r = requests.post(f"{API}/auth/register", json={"email": f"test_{h}@brunoqa.com", "password": PWD, "name": f"TEST_{h}",
                                                     "username": h, "platform": "native"})
    assert r.status_code in (200, 201), r.text
    d = r.json()
    return h, d["user"]["id"], d["access_token"]


# --- Apple config / challenge / login ---
class TestApple:
    def test_config(self):
        d = requests.get(f"{API}/auth/apple/config").json()
        assert d["native_enabled"] is True and d["native_client_id"] == "com.brunocard.app" and d["web_enabled"] is False

    def test_challenge_web_503(self):
        assert requests.post(f"{API}/auth/apple/challenge", json={"platform": "web"}).status_code == 503

    def test_challenge_bad_platform_400(self):
        assert requests.post(f"{API}/auth/apple/challenge", json={"platform": "android"}).status_code == 400

    def test_login_garbage_token_and_nonce_consumed(self):
        r = requests.post(f"{API}/auth/apple/challenge", json={"platform": "ios"})
        assert r.status_code == 200
        ch = r.json()
        assert ch.get("nonce") and ch.get("state")
        body = {"id_token": "garbage.token.value", "nonce": ch["nonce"], "state": ch["state"], "platform": "ios"}
        r1 = requests.post(f"{API}/auth/apple/login", json=body)
        assert r1.status_code == 401, r1.text
        r2 = requests.post(f"{API}/auth/apple/login", json=body)
        assert r2.status_code == 401, r2.text

    def test_link_status_require_auth(self):
        assert requests.get(f"{API}/auth/apple/status").status_code == 401
        assert requests.post(f"{API}/auth/apple/link", json={"link_token": "x"}).status_code == 401


# --- Account deletion via API ---
class TestDeletion:
    def test_full_deletion_flow(self):
        h, uid, tok = _register()
        H = {"Authorization": f"Bearer {tok}"}
        p = requests.get(f"{API}/account/delete/preview", headers=H)
        assert p.status_code == 200
        pd = p.json()
        assert pd["requires_password"] is True and pd["username"] == h and "counts" in pd
        # wrong confirm text
        r = requests.post(f"{API}/account/delete", headers=H, json={"confirm_text": "borrar", "password": PWD})
        assert r.status_code == 400
        # missing password
        r = requests.post(f"{API}/account/delete", headers=H, json={"confirm_text": "ELIMINAR"})
        assert r.status_code == 400
        # wrong password
        r = requests.post(f"{API}/account/delete", headers=H, json={"confirm_text": "ELIMINAR", "password": "Wrong123!"})
        assert r.status_code == 401 and r.json()["detail"] == "Contraseña incorrecta"
        assert requests.get(f"{API}/auth/me", headers=H).status_code == 200  # not deleted
        # ok
        r = requests.post(f"{API}/account/delete", headers=H, json={"confirm_text": "ELIMINAR", "password": PWD})
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["deleted"] is True and d["username_retired"] == h
        # after
        assert requests.get(f"{API}/auth/me", headers=H).status_code == 401
        assert requests.get(f"{API}/users/{uid}/profile", headers=H).status_code == 404
        _, _, tok2 = _register("tobs")
        prof = requests.get(f"{API}/users/{uid}/profile", headers={"Authorization": f"Bearer {tok2}"})
        assert prof.status_code == 404, prof.text
        lg = requests.post(f"{API}/auth/login", json={"identifier": h, "password": PWD, "platform": "native"})
        assert lg.status_code in (401, 403), lg.text
        rr = requests.post(f"{API}/auth/register", json={"email": f"test_other_{h}@brunoqa.com", "password": PWD, "name": "TEST_reuse",
                                                         "username": h, "platform": "native"})
        assert rr.status_code in (400, 409), rr.text
        # username availability check reports it unavailable (if endpoint exists)
        # second delete with old token -> 401
        assert requests.post(f"{API}/account/delete", headers=H, json={"confirm_text": "ELIMINAR", "password": PWD}).status_code == 401
        # cleanup observer
        requests.post(f"{API}/account/delete", headers={"Authorization": f"Bearer {tok2}"}, json={"confirm_text": "ELIMINAR", "password": PWD})

    def test_preview_requires_auth(self):
        assert requests.get(f"{API}/account/delete/preview").status_code == 401


# --- IAP flag off ---
def test_iap_catalog_feature_off():
    h, uid, tok = _register("tiap")
    H = {"Authorization": f"Bearer {tok}"}
    r = requests.get(f"{API}/iap/catalog", headers=H)
    assert r.status_code == 404, r.text
    assert "feature_off" in r.text
    requests.post(f"{API}/account/delete", headers=H, json={"confirm_text": "ELIMINAR", "password": PWD})
