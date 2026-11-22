# Iteration 143: grouped device sessions (list / revoke-group / delete), editable @bruno welcome message
import os
import time
import uuid
import pytest
import requests
from pymongo import MongoClient

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
UA_X = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36 TEST_DEVX"
UA_Y = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15 TEST_DEVY"
UA_CUR = "Mozilla/5.0 (X11; Linux x86_64) Gecko/20100101 Firefox/121.0 TEST_DEVCUR"

_mongo = None


def mdb():
    global _mongo
    if _mongo is None:
        env = dict(l.strip().split("=", 1) for l in open("/app/backend/.env") if "=" in l and not l.startswith("#"))
        _mongo = MongoClient(env["MONGO_URL"].strip('"'))[env["DB_NAME"].strip('"')]
    return _mongo


def login(identifier, password, ua):
    r = requests.post(f"{API}/auth/login", json={"identifier": identifier, "password": password, "remember": True, "platform": "web"},
                      headers={"User-Agent": ua}, timeout=30)
    assert r.status_code == 200, r.text
    d = r.json()
    return d["access_token"], d.get("family_id")


def H(tok, ua=UA_CUR):
    return {"Authorization": f"Bearer {tok}", "User-Agent": ua}


def fam_of(tok):
    import base64, json
    p = tok.split(".")[1]
    p += "=" * (-len(p) % 4)
    return json.loads(base64.urlsafe_b64decode(p))["fam"]


# ---------------- Sessions grouped by device
class TestSessions:
    created = []  # (token, ua) for cleanup

    @classmethod
    def teardown_class(cls):
        for tok, ua in cls.created:
            try:
                requests.delete(f"{API}/auth/sessions/{fam_of(tok)}", headers=H(tok, ua), timeout=15)
            except Exception:
                pass

    def test_grouping_and_revoke(self):
        cur, _ = login("testa.qa", "Prueba1234!", UA_CUR)
        x1, _ = login("testa.qa", "Prueba1234!", UA_X)
        x2, _ = login("testa.qa", "Prueba1234!", UA_X)
        y1, _ = login("testa.qa", "Prueba1234!", UA_Y)
        self.created.extend([(x1, UA_X), (x2, UA_X), (y1, UA_Y), (cur, UA_CUR)])
        fx1, fx2, fy, fc = fam_of(x1), fam_of(x2), fam_of(y1), fam_of(cur)

        r = requests.get(f"{API}/auth/sessions", headers=H(cur))
        assert r.status_code == 200
        ss = r.json()["sessions"]
        for k in ("key", "family_id", "family_ids", "sessions", "device", "platform", "ip", "last_used_at", "current"):
            assert k in ss[0], k
        assert ss[0]["current"] is True and fc in ss[0]["family_ids"]
        assert sum(1 for s in ss if s["current"]) == 1
        gx = [s for s in ss if fx1 in s["family_ids"]]
        assert len(gx) == 1 and fx2 in gx[0]["family_ids"] and gx[0]["sessions"] >= 2
        gy = [s for s in ss if fy in s["family_ids"]]
        assert len(gy) == 1 and gy[0]["key"] != gx[0]["key"] and fx1 not in gy[0]["family_ids"]
        assert gx[0]["sessions"] == len(gx[0]["family_ids"])

        # revoke-group with current family included -> current not revoked
        r = requests.post(f"{API}/auth/sessions/revoke-group", json={"family_ids": [fx1, fx2, fc]}, headers=H(cur))
        assert r.status_code == 200 and r.json()["revoked"] == 2, r.text
        assert requests.get(f"{API}/auth/me", headers=H(cur)).status_code == 200
        assert requests.get(f"{API}/auth/me", headers=H(x1, UA_X)).status_code == 401
        assert requests.get(f"{API}/auth/me", headers=H(x2, UA_X)).status_code == 401
        ss2 = requests.get(f"{API}/auth/sessions", headers=H(cur)).json()["sessions"]
        assert not any(fx1 in s["family_ids"] or fx2 in s["family_ids"] for s in ss2)

        # DELETE single family Y
        r = requests.delete(f"{API}/auth/sessions/{fy}", headers=H(cur))
        assert r.status_code == 200
        assert requests.get(f"{API}/auth/me", headers=H(y1, UA_Y)).status_code == 401
        assert requests.delete(f"{API}/auth/sessions/nonexistent_{uuid.uuid4().hex}", headers=H(cur)).status_code == 404

    def test_foreign_ids_ignored(self):
        a, _ = login("testa.qa", "Prueba1234!", UA_CUR)
        b, _ = login("testb.qa", "Prueba1234!", UA_X)
        self.created.extend([(a, UA_CUR), (b, UA_X)])
        r = requests.post(f"{API}/auth/sessions/revoke-group", json={"family_ids": [fam_of(b)]}, headers=H(a))
        assert r.status_code == 200 and r.json()["revoked"] == 0
        assert requests.get(f"{API}/auth/me", headers=H(b, UA_X)).status_code == 200
        # foreign delete -> 404
        assert requests.delete(f"{API}/auth/sessions/{fam_of(b)}", headers=H(a)).status_code == 404

    def test_requires_auth(self):
        assert requests.post(f"{API}/auth/sessions/revoke-group", json={"family_ids": ["x"]}).status_code in (401, 403)
        assert requests.get(f"{API}/auth/sessions").status_code in (401, 403)

    def test_bad_body(self):
        a, _ = login("testa.qa", "Prueba1234!", UA_CUR)
        self.created.append((a, UA_CUR))
        r = requests.post(f"{API}/auth/sessions/revoke-group", json={"family_ids": "notalist"}, headers=H(a))
        assert r.status_code in (400, 422)
        r = requests.post(f"{API}/auth/sessions/revoke-group", json={"family_ids": [123, None]}, headers=H(a))
        assert r.status_code in (200, 400, 422) and r.status_code != 500


# ---------------- Editable welcome message (admin octo config)
class TestWelcome:
    users = []
    tokens = []

    @classmethod
    def setup_class(cls):
        cls.admin, _ = login("bruno", "Andru1101", UA_CUR)
        cls.tokens.append(cls.admin)
        cfg = requests.get(f"{API}/octo/admin/config", headers=H(cls.admin)).json()
        cls.default = cfg["defaults"]["official_account"]
        cls.original = cfg["effective"]["official_account"]

    @classmethod
    def teardown_class(cls):
        requests.put(f"{API}/octo/admin/config", json={"official_account": {"welcome_text": cls.original["welcome_text"], "welcome_enabled": cls.original["welcome_enabled"]}}, headers=H(cls.admin))
        db = mdb()
        for uid in cls.users:
            chats = [c["id"] for c in db.chats.find({"participants": uid}, {"id": 1})]
            db.messages.delete_many({"chat_id": {"$in": chats}})
            db.chats.delete_many({"id": {"$in": chats}})
            db.follows.delete_many({"$or": [{"follower_id": uid}, {"following_id": uid}]})
            db.refresh_tokens.delete_many({"user_id": uid})
            db.user_profiles.delete_many({"user_id": uid})
            db.users.delete_one({"id": uid})
        for t in cls.tokens:
            try:
                requests.delete(f"{API}/auth/sessions/{fam_of(t)}", headers=H(t))
            except Exception:
                pass

    def _put(self, oa):
        return requests.put(f"{API}/octo/admin/config", json={"official_account": oa}, headers=H(self.admin))

    def test_get_config_fields(self):
        cfg = requests.get(f"{API}/octo/admin/config", headers=H(self.admin)).json()
        oa = cfg["effective"]["official_account"]
        assert isinstance(oa["welcome_enabled"], bool) and "{name}" in oa["welcome_text"]
        assert "welcome_text" in cfg["defaults"]["official_account"]

    def test_validation(self):
        assert self._put({"welcome_text": "short"}).status_code == 400
        assert self._put({"welcome_text": "   corto   "}).status_code == 400
        assert self._put({"welcome_text": "Hola {nombre}, bienvenido a BRUNO"}).status_code == 400
        assert self._put({"welcome_text": "Hola {name} y {name}} bienvenido"}).status_code == 400
        assert self._put({"welcome_text": "x" * 1201}).status_code == 400

    def test_non_admin_forbidden(self):
        t, _ = login("testa.qa", "Prueba1234!", UA_CUR)
        self.tokens.append(t)
        assert requests.put(f"{API}/octo/admin/config", json={"official_account": {"welcome_text": "Hola{name} que tal"}}, headers=H(t)).status_code == 403
        assert requests.get(f"{API}/octo/admin/config", headers=H(t)).status_code == 403

    def _register(self):
        h = uuid.uuid4().hex[:8]
        email = f"test_wel_{h}@example.com"
        r = requests.post(f"{API}/auth/register", json={"email": email, "password": "Prueba1234!", "name": "Ana Prueba", "platform": "web", "username": f"testwel{h}"},
                          headers={"User-Agent": UA_CUR})
        assert r.status_code in (200, 201), r.text
        d = r.json()
        self.users.append(d["user"]["id"])
        self.tokens.append(d["access_token"])
        return d

    def test_edit_and_new_user_receives(self):
        txt = f"¡Hola{{name}}! TEST_ mensaje editado {uuid.uuid4().hex[:6]}"
        r = self._put({"welcome_text": txt, "welcome_enabled": True})
        assert r.status_code == 200 and r.json()["official_account"]["welcome_text"] == txt
        log = requests.get(f"{API}/octo/admin/config/log", headers=H(self.admin)).json()
        assert any(any((c.get("path") if isinstance(c, dict) else None) == "official_account.welcome_text" for c in (e.get("changes") or [])) for e in log[:3]), log[:1]
        d = self._register()
        uid = d["user"]["id"]
        db = mdb()
        official = db.users.find_one({"username": "bruno"}, {"id": 1})
        chat = db.chats.find_one({"participants": {"$all": [uid, official["id"]]}})
        assert chat, "no chat with @bruno"
        msg = db.messages.find_one({"id": chat["last_message_id"]})
        assert msg["content"] == txt.replace("{name}", " Ana"), msg["content"]
        # through API too
        chats = requests.get(f"{API}/chats", headers=H(d["access_token"])).json()
        assert any(c["id"] == chat["id"] for c in chats)

    def test_disabled_no_message_but_followed(self):
        assert self._put({"welcome_enabled": False}).status_code == 200
        d = self._register()
        uid = d["user"]["id"]
        db = mdb()
        official = db.users.find_one({"username": "bruno"}, {"id": 1})
        chats = [c["id"] for c in db.chats.find({"participants": {"$all": [uid, official["id"]]}})]
        assert db.messages.count_documents({"chat_id": {"$in": chats}, "welcome": True}) == 0
        fol = db.follows.find_one({"$or": [{"follower_id": official["id"], "following_id": uid}, {"follower_id": uid, "following_id": official["id"]}]})
        assert fol, "not followed"
        assert self._put({"welcome_enabled": True}).status_code == 200
