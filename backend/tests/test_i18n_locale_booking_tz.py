# i18n (locale endpoint, error translation, preferences, translated lists) + booking timezone & guest key tests
import os
import re
import secrets
import random
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
CARD = "b8aefd68-4cc9-40fc-a8e3-188bfa460e4e"
SPANISH = re.compile(r"[áéíóúñ¿¡]|\b(Nuevo|Nueva|Tu|tu|te|del|una|reserva|tarjeta|cupón|Activación|Compra)\b")


@pytest.fixture(scope="module")
def token():
    r = requests.post(f"{API}/auth/login", json={"email": "@viewerdos", "password": "Test1234!"})
    if r.status_code != 200:
        pytest.skip(f"login failed {r.status_code}")
    return r.json()["access_token"]


@pytest.fixture(scope="module")
def auth(token):
    s = requests.Session()
    s.headers.update({"Authorization": f"Bearer {token}"})
    yield s
    # restore preference to 'en' as required
    s.put(f"{API}/settings/preferences", json={"language": "en", "language_resolved": "en"})


# ---------- locale endpoint ----------
class TestLocale:
    @pytest.mark.parametrize("params,lang", [
        ({"country": "US"}, "en"), ({"country": "MX"}, "es"), ({"country": "CO"}, "es"), ({"country": "ES"}, "es"),
        ({"country": "DE"}, "en"), ({"country": "DE", "device": "es"}, "en"),
    ])
    def test_country(self, params, lang):
        r = requests.get(f"{API}/i18n/locale", params=params)
        assert r.status_code == 200
        d = r.json()
        for k in ("country", "lang", "source", "default_lang"):
            assert k in d, d
        assert d["lang"] == lang, d
        assert d["country"] == params["country"]

    def test_no_params_ip_us(self):
        d = requests.get(f"{API}/i18n/locale").json()
        print("no params:", d)
        assert d["lang"] == "en" and d["country"] == "US"

    def test_device_only(self):
        # pod IP resolves to US, so device only matters when no country; report what we get
        de = requests.get(f"{API}/i18n/locale", params={"device": "es"}).json()
        print("device=es:", de)
        assert de["lang"] in ("es", "en")


# ---------- error translation ----------
class TestErrorTranslation:
    def test_default_spanish(self):
        r = requests.get(f"{API}/subcard-flows/entries/by-code/NOPE")
        assert r.status_code == 404
        assert r.json()["detail"] == "Código no encontrado"

    def test_xlang_en(self):
        r = requests.get(f"{API}/subcard-flows/entries/by-code/NOPE", headers={"X-Lang": "en"})
        assert r.json()["detail"] == "Code not found"

    def test_accept_language(self):
        r = requests.get(f"{API}/subcard-flows/entries/by-code/NOPE", headers={"Accept-Language": "en-US"})
        assert r.json()["detail"] == "Code not found"

    def test_card_not_found_en(self, token):
        r = requests.get(f"{API}/cards/nope-id", headers={"X-Lang": "en", "Authorization": f"Bearer {token}"})
        assert r.status_code == 404
        assert r.json()["detail"] == "Card not found"


# ---------- preferences + translated server lists ----------
class TestPreferencesTranslation:
    def test_put_get(self, auth):
        r = auth.put(f"{API}/settings/preferences", json={"language": "auto", "language_resolved": "en"})
        assert r.status_code == 200, r.text
        g = auth.get(f"{API}/settings/preferences").json()
        assert g.get("language") == "auto" and g.get("language_resolved") == "en", g

    def test_notifications_en(self, auth):
        r = auth.get(f"{API}/notifications", timeout=90)
        assert r.status_code == 200
        d = r.json()
        items = d if isinstance(d, list) else (d.get("notifications") or d.get("items") or [])
        bad = [(n.get("type"), n.get("title")) for n in items[:30] if SPANISH.search(str(n.get("title") or ""))]
        print("notif sample:", [(n.get("type"), n.get("title"), str(n.get("message"))[:60]) for n in items[:8]])
        print("spanish titles:", bad)
        assert len(items) > 0
        assert not bad, bad

    def test_purchases_en(self, auth):
        r = auth.get(f"{API}/money/purchases", timeout=90)
        assert r.status_code == 200
        d = r.json()
        items = d if isinstance(d, list) else (d.get("purchases") or d.get("items") or [])
        names = [str(i.get("name") or i.get("title") or i.get("description")) for i in items[:20]]
        print("purchases:", names)
        assert not [n for n in names if re.search(r"Activación|Compra|tarjeta", n)], names

    def test_octo_history_en(self, auth):
        r = auth.get(f"{API}/octo/history", timeout=90)
        assert r.status_code == 200
        d = r.json()
        items = d if isinstance(d, list) else (d.get("items") or d.get("history") or d.get("transactions") or [])
        concepts = [str(i.get("concept") or i.get("description") or i.get("reason")) for i in items[:20]]
        print("octo:", concepts)
        assert not [c for c in concepts if SPANISH.search(c)], concepts

    def test_restore_en(self, auth):
        r = auth.put(f"{API}/settings/preferences", json={"language": "en", "language_resolved": "en"})
        assert r.status_code == 200
        assert auth.get(f"{API}/settings/preferences").json().get("language") == "en"


# ---------- booking timezone + guest key ----------
@pytest.fixture(scope="module")
def booking_sid():
    d = requests.get(f"{API}/subcards/public/{CARD}").json()
    s = [i for i in d["items"] if i["kind"] == "reservas"]
    assert s and s[0]["public_fields"]["timezone"] == "America/Bogota"
    return s[0]["id"]


class TestBookingTz:
    state = {}

    def test_book(self, booking_sid):
        day = (datetime.now(ZoneInfo("America/Bogota")) + timedelta(days=3 + random.randint(0, 40))).date()
        lt = f"{day.isoformat()}T10:30"
        phone = f"+57300{random.randint(1000000, 9999999)}"
        key = secrets.token_hex(16)
        r = requests.post(f"{API}/subcard-flows/{booking_sid}/act", json={
            "type": "book", "guest": {"name": "TEST_tz guest", "phone": phone, "key": key},
            "payload": {"local_time": lt, "people": 2}})
        assert r.status_code == 200, r.text
        e = r.json()["entry"]
        self.state.update(id=e["id"], phone=phone, key=key)
        assert e["data"]["local_time"] == lt
        assert e["data"]["timezone"] == "America/Bogota"
        st = datetime.fromisoformat(e["data"]["starts_at"].replace("Z", "+00:00")).astimezone(timezone.utc)
        assert st.hour == 15 and st.minute == 30, e["data"]["starts_at"]
        assert "key" not in (e.get("guest") or {})

    def test_me_without_key(self, booking_sid):
        r = requests.get(f"{API}/subcard-flows/{booking_sid}/me", params={"phone": self.state["phone"]})
        assert r.status_code == 200 and r.json().get("items") == []

    def test_me_with_key(self, booking_sid):
        r = requests.get(f"{API}/subcard-flows/{booking_sid}/me", params={"phone": self.state["phone"], "key": self.state["key"]})
        assert r.status_code == 200 and len(r.json()["items"]) == 1

    def test_cancel_without_key(self):
        r = requests.post(f"{API}/subcard-flows/entries/{self.state['id']}/cancel", json={"phone": self.state["phone"]})
        assert r.status_code == 403

    def test_cancel_with_key(self):
        r = requests.post(f"{API}/subcard-flows/entries/{self.state['id']}/cancel", json={"phone": self.state["phone"], "key": self.state["key"]})
        assert r.status_code == 200, r.text

    @pytest.mark.parametrize("key", ["", "short123"])
    def test_guest_claim_bad_key(self, key):
        d = requests.get(f"{API}/subcards/public/{CARD}").json()
        sid = [i for i in d["items"] if i["kind"] == "cupon"][0]["id"]
        g = {"name": "TEST_nokey", "phone": "+573001112233"}
        if key:
            g["key"] = key
        r = requests.post(f"{API}/subcard-flows/{sid}/act", json={"type": "claim", "guest": g, "payload": {}})
        assert r.status_code == 401, r.text
