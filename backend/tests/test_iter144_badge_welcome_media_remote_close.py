# Iteration 144: ranking history per user, welcome_media validation + delivery, remote session close (session_closed_remote)
import os
import time
import uuid
import base64
import json
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
BRUNO_ID = "4a377290-937b-4e43-8cca-10b4fa55bb09"
UA_A = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36 TEST_A"
UA_B = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1 TEST_B"
VALID_IMG = {"type": "image", "url": "https://res.cloudinary.com/demo/image/upload/sample.jpg", "filename": "x.jpg", "size": 1}


def login(identifier, password, ua=UA_A, session=None):
    s = session or requests
    r = s.post(f"{API}/auth/login", json={"identifier": identifier, "password": password, "remember": True, "platform": "web"},
               headers={"User-Agent": ua}, timeout=30)
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


def H(tok, ua=UA_A):
    return {"Authorization": f"Bearer {tok}", "User-Agent": ua}


def fam_of(tok):
    p = tok.split(".")[1]
    p += "=" * (-len(p) % 4)
    return json.loads(base64.urlsafe_b64decode(p))["fam"]


@pytest.fixture(scope="module")
def admin_tok():
    return login("bruno", "Andru1101")


@pytest.fixture(scope="module", autouse=True)
def reset_media(admin_tok):
    yield
    requests.put(f"{API}/octo/admin/config", json={"official_account": {"welcome_media": None}}, headers=H(admin_tok), timeout=30)


# ---------- Ranking history
class TestRankingHistory:
    def test_bruno_history(self, admin_tok):
        r = requests.get(f"{API}/octo/ranking/history/{BRUNO_ID}", headers=H(admin_tok))
        assert r.status_code == 200, r.text
        items = r.json()["items"]
        assert [(i["week"], i["rank"]) for i in items] == [("2026-W46", 1), ("2026-W45", 3), ("2026-W44", 7)]
        for i in items:
            for k in ("week", "rank", "score", "participants", "prize"):
                assert k in i

    def test_history_other_user_public(self):
        tok = login("testa.qa", "Prueba1234!")
        r = requests.get(f"{API}/octo/ranking/history/{BRUNO_ID}", headers=H(tok))
        assert r.status_code == 200 and len(r.json()["items"]) == 3

    def test_history_empty(self, admin_tok):
        r = requests.get(f"{API}/octo/ranking/history/{uuid.uuid4()}", headers=H(admin_tok))
        assert r.status_code == 200 and r.json() == {"items": []}

    def test_history_requires_auth(self):
        r = requests.get(f"{API}/octo/ranking/history/{BRUNO_ID}")
        assert r.status_code in (401, 403)


# ---------- welcome_media validation
class TestWelcomeMediaValidation:
    @pytest.mark.parametrize("wm", [
        {"type": "video", "url": "https://res.cloudinary.com/demo/video/upload/x.mp4", "duration": 45},
        {"type": "video", "url": "https://res.cloudinary.com/demo/video/upload/x.mp4"},
        {"type": "image", "url": "http://res.cloudinary.com/demo/image/upload/sample.jpg"},
        {"type": "gif", "url": "https://res.cloudinary.com/demo/image/upload/sample.gif"},
        "notadict",
    ])
    def test_invalid(self, admin_tok, wm):
        r = requests.put(f"{API}/octo/admin/config", json={"official_account": {"welcome_media": wm}}, headers=H(admin_tok))
        assert r.status_code == 400, r.text

    def test_non_admin_forbidden(self):
        tok = login("testa.qa", "Prueba1234!")
        r = requests.put(f"{API}/octo/admin/config", json={"official_account": {"welcome_media": VALID_IMG}}, headers=H(tok))
        assert r.status_code == 403

    def test_valid_set_and_clear_and_log(self, admin_tok):
        r = requests.put(f"{API}/octo/admin/config", json={"official_account": {"welcome_media": VALID_IMG}}, headers=H(admin_tok))
        assert r.status_code == 200, r.text
        g = requests.get(f"{API}/octo/admin/config", headers=H(admin_tok)).json()
        assert g["effective"]["official_account"]["welcome_media"]["url"] == VALID_IMG["url"]
        log = requests.get(f"{API}/octo/admin/config/log?limit=5", headers=H(admin_tok)).json()
        assert any(any(c["path"].startswith("official_account.welcome_media") for c in e["changes"]) for e in log), log[:1]
        # valid video 25s ok
        r = requests.put(f"{API}/octo/admin/config", json={"official_account": {"welcome_media": {"type": "video", "url": "https://res.cloudinary.com/demo/video/upload/x.mp4", "duration": 25}}}, headers=H(admin_tok))
        assert r.status_code == 200, r.text
        r = requests.put(f"{API}/octo/admin/config", json={"official_account": {"welcome_media": None}}, headers=H(admin_tok))
        assert r.status_code == 200, r.text
        g = requests.get(f"{API}/octo/admin/config", headers=H(admin_tok)).json()
        assert g["effective"]["official_account"].get("welcome_media") is None


# ---------- welcome delivery with media
class TestWelcomeDelivery:
    def test_new_user_gets_image_welcome(self, admin_tok):
        r = requests.put(f"{API}/octo/admin/config", json={"official_account": {"welcome_media": VALID_IMG}}, headers=H(admin_tok))
        assert r.status_code == 200
        suf = uuid.uuid4().hex[:8]
        r = requests.post(f"{API}/auth/register", json={"email": f"test_wm_{suf}@example.com", "password": "Prueba1234!", "name": "TEST_Wm User", "username": f"testwm{suf}"},
                          headers={"User-Agent": UA_A}, timeout=30)
        assert r.status_code == 201, r.text
        tok = r.json()["access_token"]
        lm = None
        for _ in range(10):
            chats = requests.get(f"{API}/chats", headers=H(tok)).json()
            chats = chats if isinstance(chats, list) else chats.get("chats", chats.get("items", []))
            for c in chats:
                m = c.get("last_message") or {}
                if m.get("sender_id") == BRUNO_ID:
                    lm = m
            if lm:
                break
            time.sleep(1)
        assert lm, "no welcome chat from @bruno"
        assert lm.get("message_type") == "image", lm
        assert lm["attachments"][0]["url"] == VALID_IMG["url"]
        assert "TEST_Wm" in lm.get("content", "") or len(lm.get("content", "")) >= 10
        requests.put(f"{API}/octo/admin/config", json={"official_account": {"welcome_media": None}}, headers=H(admin_tok))


# ---------- remote session close
class TestRemoteClose:
    def _two_devices(self):
        a = login("testb.qa", "Prueba1234!", UA_A)
        sb = requests.Session()
        b = login("testb.qa", "Prueba1234!", UA_B, session=sb)
        return a, b, sb

    def _check_b_closed(self, b, sb):
        assert requests.get(f"{API}/auth/me", headers=H(b, UA_B)).status_code == 401
        r = sb.post(f"{API}/auth/refresh", json={"platform": "web", "remember": True}, headers={"User-Agent": UA_B})
        assert r.status_code == 401, r.text
        d = r.json()["detail"]
        assert d["code"] == "session_closed_remote", d
        assert d["by_device"] == "Chrome · Linux", d
        assert isinstance(d["at"], str) and "T" in d["at"]

    def test_revoke_group(self):
        a, b, sb = self._two_devices()
        fb = fam_of(b)
        ss = requests.get(f"{API}/auth/sessions", headers=H(a)).json()["sessions"]
        g = [s for s in ss if fb in s["family_ids"]]
        assert len(g) == 1 and "iPhone" in g[0]["device"], g
        r = requests.post(f"{API}/auth/sessions/revoke-group", json={"family_ids": g[0]["family_ids"]}, headers=H(a))
        assert r.status_code == 200 and r.json()["revoked"] >= 1
        self._check_b_closed(b, sb)
        requests.post(f"{API}/auth/logout", headers=H(a))

    def test_delete_single(self):
        a, b, sb = self._two_devices()
        r = requests.delete(f"{API}/auth/sessions/{fam_of(b)}", headers=H(a))
        assert r.status_code == 200
        self._check_b_closed(b, sb)
        requests.post(f"{API}/auth/logout", headers=H(a))
