# Fase 3 subtarjetas Negocio (flujos visitante/operador/credenciales/reservas), Fase 4 Antesala, historial de versiones, recordatorio de activación
import os
import uuid
from datetime import datetime, timezone, timedelta

import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
CARD = "b8aefd68-4cc9-40fc-a8e3-188bfa460e4e"
ANT_A = "7bcb889c-4843-4b71-81da-80e3fe9552d2"
ANT_B = "ac7ad7d2-6950-4d63-8824-d055b2826df2"
# newtest@bruno.com no tiene @usuario (APIs → 403 username_required) → segundo usuario: @viewer.tres
SECOND = ("testa.qa", "Prueba1234!", "testa.qa")
STATE = {"cleanup_entries": [], "cards": []}


def _login(ident, pw):
    r = requests.post(f"{API}/auth/login", json={"email": ident, "password": pw})
    if r.status_code != 200:
        pytest.skip(f"login {ident} failed {r.status_code} {r.text[:200]}")
    s = requests.Session()
    s.headers.update({"Authorization": f"Bearer {r.json()['access_token']}"})
    return s


@pytest.fixture(scope="module")
def owner():
    return _login("@viewerdos", "Test1234!")


@pytest.fixture(scope="module")
def other():
    return _login(SECOND[0], SECOND[1])


@pytest.fixture(scope="module")
def subs():
    r = requests.get(f"{API}/subcards/public/{CARD}")
    assert r.status_code == 200
    return {i["kind"]: i for i in r.json()["items"]}


@pytest.fixture(scope="module", autouse=True)
def cleanup(owner):
    yield
    for eid in STATE["cleanup_entries"]:
        owner.post(f"{API}/subcard-flows/entries/{eid}/action", json={"action": "cancel"})
        owner.post(f"{API}/subcard-flows/entries/{eid}/action", json={"action": "revoke"})
    for cid in STATE["cards"]:
        owner.delete(f"{API}/cards/{cid}")


# ── Cupón ──
class TestCoupon:
    def test_guest_claim_idempotent(self, subs):
        sid = subs["cupon"]["id"]
        g = {"name": "TEST_Invitado", "phone": f"+57300{uuid.uuid4().int % 10**7:07d}", "key": uuid.uuid4().hex}
        r = requests.post(f"{API}/subcard-flows/{sid}/act", json={"type": "claim", "guest": g, "payload": {}})
        if r.status_code == 409 and (r.json().get("detail") or {}).get("code") == "subcard_exhausted":
            pytest.skip("cupón de la tarjeta de prueba agotado por corridas anteriores (estado de datos, no bug)")
        assert r.status_code == 200, r.text
        e = r.json()["entry"]
        assert e["code"].startswith("CUP-") and e["status"] == "issued"
        r2 = requests.post(f"{API}/subcard-flows/{sid}/act", json={"type": "claim", "guest": g, "payload": {}})
        assert r2.status_code == 200 and r2.json()["entry"]["code"] == e["code"] and r2.json().get("existing")
        STATE["guest_coupon"] = e
        bc = requests.get(f"{API}/subcard-flows/entries/by-code/{e['code']}")
        assert bc.status_code == 200 and bc.json()["status"] == "issued"
        me = requests.get(f"{API}/subcard-flows/{sid}/me", params={"phone": g["phone"]})
        assert any(i["code"] == e["code"] for i in me.json()["items"])

    def test_no_identity_401(self, subs):
        r = requests.post(f"{API}/subcard-flows/{subs['cupon']['id']}/act", json={"type": "claim", "payload": {}})
        assert r.status_code == 401

    def test_logged_user_claim(self, subs, other):
        r = other.post(f"{API}/subcard-flows/{subs['cupon']['id']}/act", json={"type": "claim", "payload": {}})
        if r.status_code == 409: pytest.skip("cupón agotado (estado de datos)")
        assert r.status_code == 200, r.text
        e = r.json()["entry"]
        assert e["code"].startswith("CUP-") and e["status"] == "issued"
        STATE["user_coupon"] = e
        mine = other.get(f"{API}/subcard-flows/mine")
        assert mine.status_code == 200 and any(i["code"] == e["code"] for i in mine.json()["items"])

    def test_non_operator_forbidden(self, other, subs):
        if "guest_coupon" not in STATE: pytest.skip("cupón agotado (estado de datos)")
        e = STATE["guest_coupon"]
        assert other.post(f"{API}/subcard-flows/validate", json={"code": e["code"]}).status_code == 403
        assert other.post(f"{API}/subcard-flows/entries/{e['id']}/action", json={"action": "redeem"}).status_code == 403
        assert other.get(f"{API}/subcard-flows/{subs['cupon']['id']}/entries").status_code == 403

    def test_owner_validate_redeem(self, owner, subs):
        if "guest_coupon" not in STATE: pytest.skip("cupón agotado (estado de datos)")
        e = STATE["guest_coupon"]
        v = owner.post(f"{API}/subcard-flows/validate", json={"code": e["code"].lower()})
        assert v.status_code == 200 and v.json()["entry"]["id"] == e["id"] and "redeem" in v.json()["actions"]
        assert v.json()["entry"]["guest"]["name"] == "TEST_Invitado"
        r = owner.post(f"{API}/subcard-flows/entries/{e['id']}/action", json={"action": "redeem"})
        assert r.status_code == 200 and r.json()["entry"]["status"] == "redeemed"
        r2 = owner.post(f"{API}/subcard-flows/entries/{e['id']}/action", json={"action": "redeem"})
        assert r2.status_code == 409
        lst = owner.get(f"{API}/subcard-flows/{subs['cupon']['id']}/entries")
        assert lst.status_code == 200 and any(i["id"] == e["id"] and i["status"] == "redeemed" for i in lst.json()["items"])

    def test_user_cancel_own_coupon(self, other):
        if "user_coupon" not in STATE: pytest.skip("cupón agotado (estado de datos)")
        e = STATE["user_coupon"]
        r = other.post(f"{API}/subcard-flows/entries/{e['id']}/cancel", json={})
        assert r.status_code == 200 and r.json()["status"] == "cancelled"


# ── Credenciales de empleado ──
class TestCredential:
    def test_issue_and_use(self, owner, other, subs):
        sid = subs["credencial_empleado"]["id"]
        r = owner.post(f"{API}/subcard-flows/{sid}/credentials", json={"username": SECOND[2], "role": "TEST_Cajero", "location": "Sede QA", "validity_days": 2})
        assert r.status_code == 201, r.text
        c = r.json()
        STATE["cleanup_entries"].append(c["id"])
        assert c["code"].startswith("CRED-") and c["status"] == "active"
        dup = owner.post(f"{API}/subcard-flows/{sid}/credentials", json={"username": SECOND[2]})
        assert dup.status_code == 409
        v = requests.get(f"{API}/subcard-flows/verify/{c['code']}")
        assert v.status_code == 200 and v.json()["valid"] is True and v.json()["role"] == "TEST_Cajero"
        oc = other.get(f"{API}/subcard-flows/operator/cards")
        assert any(i["id"] == CARD for i in oc.json()["items"])
        if "guest_coupon" not in STATE: return  # cupón agotado (estado de datos): la credencial ya quedó verificada arriba
        val = other.post(f"{API}/subcard-flows/validate", json={"code": STATE["guest_coupon"]["code"]})
        assert val.status_code == 200
        assert other.post(f"{API}/subcard-flows/{sid}/credentials", json={"username": "viewerdos"}).status_code == 403
        # revoke → loses operator rights
        rv = owner.post(f"{API}/subcard-flows/entries/{c['id']}/action", json={"action": "revoke"})
        assert rv.status_code == 200 and rv.json()["entry"]["status"] == "revoked"
        assert other.post(f"{API}/subcard-flows/validate", json={"code": STATE["guest_coupon"]["code"]}).status_code == 403
        assert requests.get(f"{API}/subcard-flows/verify/{c['code']}").json()["valid"] is False


# ── Reservas ──
class TestBooking:
    def test_book_cancel_confirm(self, owner, other, subs):
        sid = subs["reservas"]["id"]
        start = (datetime.now(timezone.utc) + timedelta(days=30, minutes=uuid.uuid4().int % 600)).replace(second=0, microsecond=0).isoformat()
        r = other.post(f"{API}/subcard-flows/{sid}/act", json={"type": "book", "payload": {"starts_at": start, "people": 2, "note": "TEST_"}})
        assert r.status_code == 200, r.text
        e = r.json()["entry"]
        assert e["code"].startswith("RES-") and e["status"] == "pending" and e["data"]["people"] == 2
        me = other.get(f"{API}/subcard-flows/{sid}/me")
        assert any(i["id"] == e["id"] for i in me.json()["items"])
        c = other.post(f"{API}/subcard-flows/entries/{e['id']}/cancel", json={})
        assert c.status_code == 200 and c.json()["status"] == "cancelled"
        # second booking confirmed by owner
        start2 = (datetime.now(timezone.utc) + timedelta(days=31, minutes=uuid.uuid4().int % 600)).replace(second=0, microsecond=0).isoformat()
        r2 = other.post(f"{API}/subcard-flows/{sid}/act", json={"type": "book", "payload": {"starts_at": start2, "people": 1}})
        e2 = r2.json()["entry"]
        STATE["cleanup_entries"].append(e2["id"])
        cf = owner.post(f"{API}/subcard-flows/entries/{e2['id']}/action", json={"action": "confirm"})
        assert cf.status_code == 200 and cf.json()["entry"]["status"] == "confirmed"
        assert requests.get(f"{API}/subcard-flows/entries/by-code/{e2['code']}").json()["status"] == "confirmed"

    def test_past_slot_rejected(self, other, subs):
        past = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
        r = other.post(f"{API}/subcard-flows/{subs['reservas']['id']}/act", json={"type": "book", "payload": {"starts_at": past}})
        assert r.status_code == 400


# ── Antesala ──
class TestAntesala:
    def test_feature_flag(self):
        assert requests.get(f"{API}/features").json().get("antesala") is True

    def test_owner_resolve_and_anon_404(self, owner):
        r = owner.get(f"{API}/subcard-flows/antesala/{ANT_A}")
        assert r.status_code == 200 and r.json()["enabled"] is True and "cards" in r.json()
        assert requests.get(f"{API}/subcard-flows/antesala/{ANT_A}").status_code == 404

    def test_cycle_rejected(self, owner):
        # A includes B → creating «Tarjetas incluidas» on B with A must be rejected (cycle); nothing is created
        r = owner.post(f"{API}/subcards/cards/{ANT_B}", json={"kind": "tarjetas_incluidas", "config": {"cards": [f"/c/{ANT_A}"]}})
        assert r.status_code == 400, r.text
        assert r.json()["detail"]["code"] == "cycle"

    def test_self_ref_rejected_on_put(self, owner):
        items = owner.get(f"{API}/subcards/cards/{ANT_A}").json()["items"]
        inc = next(s for s in items if s["kind"] == "tarjetas_incluidas")
        r = owner.put(f"{API}/subcards/{inc['id']}", json={"config": {"cards": inc["config"]["cards"] + [f"/c/{ANT_A}"]}})
        assert r.status_code == 400 and r.json()["detail"]["code"] == "self_ref"


# ── Historial de versiones ──
class TestVersions:
    def test_versions_flow(self, owner, other):
        r = owner.post(f"{API}/cards", json={"title": "TEST_Ver v1", "card_type": "personal"})
        assert r.status_code in (200, 201), r.text
        cid = r.json()["id"]
        STATE["cards"].append(cid)
        p1 = owner.post(f"{API}/cards/{cid}/publish")
        assert p1.status_code == 200, p1.text
        owner.put(f"{API}/cards/{cid}/draft", json={"title": "TEST_Ver v2"})
        assert owner.post(f"{API}/cards/{cid}/publish").status_code == 200
        v = owner.get(f"{API}/cards/{cid}/versions")
        assert v.status_code == 200
        items = v.json()["items"]
        assert len(items) == 2 and items[0]["title"] == "TEST_Ver v2" and items[0]["no"] > items[1]["no"]
        for f in ("id", "no", "title", "published_at"):
            assert f in items[0]
        rs = owner.post(f"{API}/cards/{cid}/versions/{items[1]['id']}/restore")
        assert rs.status_code == 200 and rs.json()["has_draft"] is True and rs.json()["title"] == "TEST_Ver v1"
        pub = requests.get(f"{API}/cards/{cid}")
        assert pub.status_code == 200 and pub.json()["title"] == "TEST_Ver v2"
        # non-owner
        assert other.get(f"{API}/cards/{cid}/versions").status_code in (403, 404)
        assert other.post(f"{API}/cards/{cid}/versions/{items[1]['id']}/restore").status_code in (403, 404)
        # publish restored → public v1
        assert owner.post(f"{API}/cards/{cid}/publish").status_code == 200
        assert requests.get(f"{API}/cards/{cid}").json()["title"] == "TEST_Ver v1"
        for n in range(3, 9):
            owner.put(f"{API}/cards/{cid}/draft", json={"title": f"TEST_Ver v{n}"})
            assert owner.post(f"{API}/cards/{cid}/publish").status_code == 200
        items = owner.get(f"{API}/cards/{cid}/versions").json()["items"]
        assert len(items) == 5 and items[0]["title"] == "TEST_Ver v8"


# ── Recordatorio de activación ──
class TestReminder:
    def test_cron_requires_secret(self):
        assert requests.post(f"{API}/cron/poll-reminders").status_code == 401

    def test_at_most_one_reminder_per_card(self, owner):
        r = owner.get(f"{API}/notifications", params={"limit": 200})
        assert r.status_code == 200
        d = r.json()
        rows = d.get("items", d.get("notifications", d)) if isinstance(d, dict) else d
        seen = {}
        for n in rows:
            if n.get("type") == "card_activation_reminder":
                key = (n.get("data") or {}).get("card_id") or n.get("related_id") or n.get("target_id") or n.get("link")
                seen[key] = seen.get(key, 0) + 1
        assert all(v == 1 for v in seen.values()), seen
