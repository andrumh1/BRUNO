# HTTP regression tests for Identidad única OVC Etapa 1 (username, login identifier, lockout, phone OTP, recovery, sessions)
import os
import random
import time

import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
TS = str(int(time.time()))[-7:]
ADMIN = {"identifier": "testc.admin", "password": "Prueba1234!"}
STATE = {}


def ip():
    return f"10.{random.randint(1, 250)}.{random.randint(1, 250)}.{random.randint(1, 250)}"


def S(xff=None):
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json", "X-Forwarded-For": xff or ip()})
    return s


def login(ident, pw, s=None, **kw):
    s = s or S()
    return s.post(f"{API}/auth/login", json={"identifier": ident, "password": pw, **kw}), s


def register(uname, email=None, pw="Clave1234!", name="TEST Idqa"):
    s = S()
    body = {"name": name, "email": email or f"idqa+{(uname or 'nouser').replace('.', '')}{random.randint(1,99999)}@brunoqa.com", "password": pw, "platform": "native"}
    if uname is not None:
        body["username"] = uname
    return s.post(f"{API}/auth/register", json=body), body


def bearer(tok):
    s = S()
    s.headers["Authorization"] = f"Bearer {tok}"
    return s


def admin_session():
    r, s = login(ADMIN["identifier"], ADMIN["password"])
    if r.status_code != 200:
        pytest.skip(f"admin login failed {r.status_code} {r.text[:200]}")
    return bearer(r.json()["access_token"])


def detail_text(r):
    d = r.json().get("detail")
    return d if isinstance(d, str) else str(d)


# ---------------- username check / suggest
class TestUsernameCheck:
    @pytest.mark.parametrize("u", ["bruno", "admin"])
    def test_reserved(self, u):
        r = S().get(f"{API}/auth/username/check", params={"u": u})
        assert r.status_code == 200
        assert r.json()["available"] is False and r.json()["reason"] == "reserved"

    @pytest.mark.parametrize("u", ["ab", "1abc", "juan..perez", "juan.", "Juan Perez"])
    def test_invalid(self, u):
        r = S().get(f"{API}/auth/username/check", params={"u": u})
        assert r.status_code == 200
        assert r.json()["available"] is False and r.json().get("reason")

    def test_valid_and_uppercase(self):
        h = f"idqa.free{TS}"
        r = S().get(f"{API}/auth/username/check", params={"u": h.upper()})
        assert r.status_code == 200 and r.json()["available"] is True
        assert r.json()["username"] == h

    def test_suggest(self):
        r = S().get(f"{API}/auth/username/suggest", params={"name": "Juan Pérez Gómez"})
        assert r.status_code == 200
        sug = r.json()["suggestions"]
        print("suggestions", sug)
        assert len(sug) >= 3 and all(x == x.lower() for x in sug)
        assert any("juan" in x for x in sug)


# ---------------- register + login
class TestRegisterLogin:
    def test_register_with_username(self):
        h = f"idqa.{TS}"
        r, body = register(h.upper())
        assert r.status_code == 201, r.text
        assert r.json()["user"]["username"] == h
        STATE.update(user=h, email=body["email"], pw=body["password"], uid=r.json()["user"]["id"])
        chk = S().get(f"{API}/auth/username/check", params={"u": h}).json()
        assert chk["available"] is False and chk["reason"] == "taken"

    def test_register_duplicate_username_409(self):
        r, _ = register(STATE["user"].capitalize())
        print("dup", r.status_code, r.text[:200])
        assert r.status_code == 409

    def test_register_reserved_409(self):
        r, _ = register("admin")
        print("reserved", r.status_code, r.text[:200])
        assert r.status_code == 409

    def test_register_invalid_400(self):
        r, _ = register("1abc")
        print("invalid", r.status_code, r.text[:200])
        assert r.status_code == 400

    def test_register_missing_username_rejected(self):
        r, _ = register(None)
        print("missing", r.status_code, r.text[:200])
        assert r.status_code in (400, 422)

    def test_login_username_and_at(self):
        for ident in (STATE["user"], "@" + STATE["user"], STATE["user"].upper()):
            r, _ = login(ident, STATE["pw"])
            assert r.status_code == 200, (ident, r.text)
            assert r.json()["access_token"] and r.json()["user"]["username"] == STATE["user"]

    def test_login_email_disabled(self):
        r, _ = login(STATE["email"], STATE["pw"])
        assert r.status_code == 401 and "Usuario o contraseña incorrectos" in detail_text(r)

    def test_login_wrong_pw(self):
        r, _ = login(STATE["user"], "nope-nope")
        assert r.status_code == 401 and "Usuario o contraseña incorrectos" in detail_text(r)

    def test_legacy_email_field(self):
        s = S()
        r = s.post(f"{API}/auth/login", json={"email": "newtest@bruno.com", "password": "Test1234!"})
        assert r.status_code == 200 and not r.json()["user"].get("username")


# ---------------- legacy migration viewer2
class TestLegacyMigration:
    def test_claim_flow(self):
        r, _ = login("viewer2@bruno.com", "Test1234!")
        if r.status_code != 200:
            pytest.skip(f"viewer2 email login {r.status_code} (maybe already migrated)")
        b = bearer(r.json()["access_token"])
        c = b.post(f"{API}/auth/username/claim", json={"username": "viewerdos"})
        assert c.status_code == 200, c.text
        assert c.json()["username"] == "viewerdos"
        c2 = b.post(f"{API}/auth/username/claim", json={"username": f"other{TS}"})
        assert c2.status_code in (400, 409)
        r2, _ = login("viewer2@bruno.com", "Test1234!")
        assert r2.status_code == 401
        r3, _ = login("viewerdos", "Test1234!")
        assert r3.status_code == 200
        me = bearer(r3.json()["access_token"]).get(f"{API}/auth/me").json()
        assert me["username"] == "viewerdos" and me["email_login_disabled"] is True


# ---------------- lockout
class TestLockout:
    def test_progressive_lock_existing_and_missing(self):
        h = f"idqa.lk{TS}"
        r, body = register(h)
        assert r.status_code == 201
        x = ip()
        for _ in range(5):
            rr, _ = login(h, "badbad1", S(x))
            assert rr.status_code == 401
        rr, _ = login(h, body["password"], S(x))
        print("existing 6th", rr.status_code, rr.text, rr.headers.get("Retry-After"))
        assert rr.status_code == 429 and "1 min" in detail_text(rr)
        y = ip()
        ghost = f"ghost.{TS}"
        for _ in range(5):
            rr2, _ = login(ghost, "badbad1", S(y))
            assert rr2.status_code == 401
        rr2, _ = login(ghost, "badbad1", S(y))
        assert rr2.status_code == 429
        assert detail_text(rr2) == detail_text(rr)


# ---------------- phone + admin reveal + phone login + recovery
class TestPhoneRecovery:
    phone = f"+57300{TS}"

    def _user(self):
        if "phone_user" not in STATE:
            h = f"idqa.ph{TS}"
            r, body = register(h)
            assert r.status_code == 201
            STATE["phone_user"] = (h, body["password"], r.json()["access_token"], r.json().get("refresh_token"))
        return STATE["phone_user"]

    def _reveal(self, adm, purpose):
        p = adm.get(f"{API}/auth/admin/otp/pending").json()
        rows = [x for x in p["pending"] if x["phone"] == self.phone and x["purpose"] == purpose]
        assert rows, p
        rv = adm.post(f"{API}/auth/admin/otp/{rows[0]['id']}/reveal")
        assert rv.status_code == 200
        return rv.json()["code"]

    def test_1_enroll(self):
        h, pw, tok, _ = self._user()
        b = bearer(tok)
        r = b.post(f"{API}/auth/phone/start", json={"phone": self.phone})
        print("phone start", r.json())
        assert r.status_code == 200 and r.json()["delivery"] == "unsent" and r.json()["detail"]
        st = b.get(f"{API}/auth/phone").json()
        assert st["pending"] and st["sms_configured"] is False and "•" in st["pending"]
        for _ in range(5):
            w = b.post(f"{API}/auth/phone/verify", json={"code": "000000"})
            assert w.status_code == 400
        w = b.post(f"{API}/auth/phone/verify", json={"code": "000000"})
        assert w.status_code == 429
        # re-send and verify properly
        r = b.post(f"{API}/auth/phone/start", json={"phone": self.phone})
        assert r.status_code == 200
        code = self._reveal(admin_session(), "verify_phone")
        v = b.post(f"{API}/auth/phone/verify", json={"code": code})
        assert v.status_code == 200 and v.json()["user"]["phone_verified"] is True
        r2, _ = login(self.phone, pw)
        assert r2.status_code == 200 and r2.json()["user"]["username"] == h

    def test_2_duplicate_phone(self):
        r, _ = register(f"idqa.ph2{TS}")
        b = bearer(r.json()["access_token"])
        d = b.post(f"{API}/auth/phone/start", json={"phone": self.phone})
        assert d.status_code == 409

    def test_3_recovery(self):
        h, pw, tok, _ = self._user()
        r = S().post(f"{API}/auth/recovery/start", json={"identifier": h, "channel": "sms"})
        print("rec", r.json())
        assert r.json()["sent"] is True and r.json()["channel"] == "sms" and r.json()["delivery"] == "unsent"
        code = self._reveal(admin_session(), "recovery")
        v = S().post(f"{API}/auth/recovery/verify-sms", json={"identifier": h, "code": code, "new_password": "NuevaClave123"})
        assert v.status_code == 200, v.text
        assert login(h, pw)[0].status_code == 401
        assert login(h, "NuevaClave123")[0].status_code == 200
        rt = STATE["phone_user"][3]
        if rt:
            rr = S().post(f"{API}/auth/refresh", json={"refresh_token": rt, "platform": "native"})
            print("old refresh", rr.status_code)
            assert rr.status_code == 401
        old = bearer(tok).get(f"{API}/auth/me")
        print("old access after reset", old.status_code)

    def test_4_recovery_generic(self):
        r = S().post(f"{API}/auth/recovery/start", json={"identifier": STATE.get("user", "viewerdos"), "channel": "sms"})
        assert r.json()["sent"] is True and r.json()["channel"] == "email_only"
        r = S().post(f"{API}/auth/recovery/start", json={"identifier": f"nobody.{TS}", "channel": "sms"})
        assert r.status_code == 200 and r.json()["sent"] is True
        r = S().post(f"{API}/auth/recovery/start", json={"identifier": STATE.get("user", "viewerdos"), "channel": "email"})
        assert r.status_code == 200 and r.json()["sent"] is True


# ---------------- sessions
class TestSessions:
    def test_sessions_revoke(self):
        h, pw = STATE["user"], STATE["pw"]
        a, _ = login(h, pw, remember=True, platform="native")
        b, _ = login(h, pw, remember=True, platform="native")
        ta, tb = a.json(), b.json()
        print("token keys", list(ta.keys()))
        sb = bearer(tb["access_token"])
        ss = sb.get(f"{API}/auth/sessions").json()["sessions"]
        assert len(ss) >= 2 and sum(1 for x in ss if x["current"]) == 1
        cur = [x for x in ss if x["current"]][0]["family_id"]
        other = [x for x in ss if not x["current"]][0]["family_id"]
        d = sb.delete(f"{API}/auth/sessions/{other}")
        assert d.status_code == 200
        ss2 = sb.get(f"{API}/auth/sessions").json()["sessions"]
        assert other not in [x["family_id"] for x in ss2] and cur in [x["family_id"] for x in ss2]
        if ta.get("refresh_token"):
            rr = S().post(f"{API}/auth/refresh", json={"refresh_token": ta["refresh_token"], "platform": "native"})
            print("revoked refresh", rr.status_code, rr.text[:120])
            assert rr.status_code == 401
        hist = sb.get(f"{API}/auth/login-history").json()["items"]
        assert any(i["success"] for i in hist) and any(not i["success"] for i in hist)
        assert all("method" in i and "ip" in i for i in hist)


# ---------------- regression
class TestRegression:
    def test_ovc_inbound_unsigned(self):
        r = S().post(f"{API}/ovc/inbound", json={})
        assert r.status_code == 401

    def test_google_route(self):
        r1 = S().get(f"{API}/auth/google")
        r2 = S().post(f"{API}/auth/google", json={})
        print("google", r1.status_code, r2.status_code)
        assert r1.status_code != 404 or r2.status_code != 404

    def test_public_endpoint(self):
        r = S().get(f"{API}/cards")
        print("cards", r.status_code)
        assert r.status_code in (200, 401, 403)
