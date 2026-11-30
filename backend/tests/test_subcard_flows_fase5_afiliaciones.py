# Fase 5 subtarjetas: membresía (puntos/niveles), programa de afiliados (clics/comisiones), afiliaciones de empresa; Octo/catálogo/planes en inglés
import os
import uuid
from datetime import datetime, timezone, timedelta

import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
CARD = "b8aefd68-4cc9-40fc-a8e3-188bfa460e4e"
COMPANY = "60d91155-8552-48d1-81e1-5027c39cf1c1"
COMPANY_SID = "50453ea0-7e93-4557-9500-9ae27d8e3e42"
V3_CARD = "6feabc31-ce67-4d50-8c07-961597f08cff"  # Panadería Doña Ñoña (viewer.tres)
S = {"entries": [], "cards": [], "aff_entries": []}


def _login(ident, pw):
    r = requests.post(f"{API}/auth/login", json={"email": ident, "password": pw})
    if r.status_code != 200:
        pytest.skip(f"login {ident} failed {r.status_code} {r.text[:200]}")
    s = requests.Session()
    s.headers.update({"Authorization": f"Bearer {r.json()['access_token']}"})
    return s


def _guest():
    return {"name": "TEST_Miembro", "phone": f"+57301{uuid.uuid4().int % 10**7:07d}", "key": uuid.uuid4().hex}


@pytest.fixture(scope="module")
def owner():
    return _login("@viewerdos", "Test1234!")


@pytest.fixture(scope="module")
def aff_user():
    return _login("@testa.qa", "Prueba1234!")


@pytest.fixture(scope="module")
def v3():
    return _login("@viewer.tres", "Test1234!")


@pytest.fixture(scope="module")
def subs():
    r = requests.get(f"{API}/subcards/public/{CARD}")
    assert r.status_code == 200
    return {i["kind"]: i for i in r.json()["items"]}


@pytest.fixture(scope="module", autouse=True)
def cleanup(owner, aff_user):
    yield
    for eid in S["entries"]:
        owner.post(f"{API}/subcard-flows/entries/{eid}/action", json={"action": "cancel"})
        owner.post(f"{API}/subcard-flows/entries/{eid}/action", json={"action": "suspend"})
    for eid in S["aff_entries"]:
        owner.post(f"{API}/subcard-flows/entries/{eid}/action", json={"action": "revoke"})
    for cid in S["cards"]:
        aff_user.delete(f"{API}/cards/{cid}")


# ── Membresía ──
class TestMembership:
    def test_public_lists_membership(self, subs):
        m = subs.get("membresia")
        assert m and m["action"] == "membership"
        assert len(m["public_fields"]["tiers"]) == 3

    def test_join_points_tiers(self, subs, owner, aff_user):
        sid = subs["membresia"]["id"]
        g = _guest()
        r = requests.post(f"{API}/subcard-flows/{sid}/act", json={"type": "join", "guest": g, "payload": {}})
        assert r.status_code == 200, r.text
        e = r.json()["entry"]
        S["entries"].append(e["id"])
        assert e["kind"] == "membership" and e["status"] == "active" and e["code"].startswith("MEM-")
        assert e["data"]["tier"] == "Plata" and e["data"]["next_tier"] == "Oro" and e["data"]["next_points"] == 100
        r2 = requests.post(f"{API}/subcard-flows/{sid}/act", json={"type": "join", "guest": g, "payload": {}})
        assert r2.json().get("existing") is True and r2.json()["entry"]["id"] == e["id"]
        v = owner.post(f"{API}/subcard-flows/validate", json={"code": e["code"]})
        assert v.status_code == 200 and v.json()["actions"] == ["add_points", "suspend"]
        a = owner.post(f"{API}/subcard-flows/entries/{e['id']}/action", json={"action": "add_points", "payload": {"amount": 20000}})
        assert a.status_code == 200, a.text
        d = a.json()["entry"]["data"]
        assert d["points"] == 110 and d["tier"] == "Oro"
        a = owner.post(f"{API}/subcard-flows/entries/{e['id']}/action", json={"action": "add_points", "payload": {"points": 200}})
        assert a.json()["entry"]["data"]["tier"] == "Diamante" and a.json()["entry"]["data"]["points"] == 310
        a = owner.post(f"{API}/subcard-flows/entries/{e['id']}/action", json={"action": "add_points", "payload": {}})
        # points_per_visit=10 → sin monto igual suma la visita; el 400 solo aplica si no hay puntos por visita
        assert a.status_code in (200, 400)
        S["noamt_status"] = a.status_code
        a = owner.post(f"{API}/subcard-flows/entries/{e['id']}/action", json={"action": "suspend"})
        assert a.json()["entry"]["status"] == "suspended"
        a = owner.post(f"{API}/subcard-flows/entries/{e['id']}/action", json={"action": "reactivate"})
        assert a.json()["entry"]["status"] == "active"
        n = aff_user.post(f"{API}/subcard-flows/entries/{e['id']}/action", json={"action": "add_points", "payload": {"points": 5}})
        assert n.status_code == 403

    def test_add_points_without_points_or_amount_400(self, subs, owner):
        # spec: add_points sin points/amount → 400
        assert S.get("noamt_status") == 400, f"add_points sin points/amount devolvió {S.get('noamt_status')} (points_per_visit lo suma)"


# ── Afiliados ──
class TestAffiliate:
    def test_flow(self, subs, owner, aff_user):
        sid = subs["afiliados"]["id"]
        r = requests.post(f"{API}/subcard-flows/{sid}/act", json={"type": "join", "guest": _guest(), "payload": {}})
        assert r.status_code == 401 and r.json()["detail"]["code"] == "login_required"
        r = aff_user.post(f"{API}/subcard-flows/{sid}/act", json={"type": "join", "payload": {}})
        assert r.status_code == 200, r.text
        j = r.json(); e = j["entry"]
        assert e["kind"] == "affiliate" and e["status"] == "active" and e["code"].startswith("AFF-")
        assert j["link"] == f"/c/{CARD}?aff={e['code']}" and "pending" in j["totals"]
        assert aff_user.post(f"{API}/subcard-flows/{sid}/act", json={"type": "join", "payload": {}}).json()["entry"]["code"] == e["code"]
        S["aff"] = e
        before = int(e["data"].get("clicks") or 0)
        c = requests.post(f"{API}/subcard-flows/{sid}/act", json={"type": "click", "payload": {"aff": e["code"]}})
        assert c.status_code == 200 and c.json() == {"ok": True}
        ents = owner.get(f"{API}/subcard-flows/{sid}/entries").json()["items"]
        mine = next(x for x in ents if x["id"] == e["id"])
        assert mine["data"]["clicks"] == before + 1
        v = owner.post(f"{API}/subcard-flows/validate", json={"code": e["code"]})
        assert v.json()["actions"] == ["register_sale", "suspend"]
        bad = owner.post(f"{API}/subcard-flows/entries/{e['id']}/action", json={"action": "register_sale", "payload": {}})
        assert bad.status_code == 400
        rs = owner.post(f"{API}/subcard-flows/entries/{e['id']}/action", json={"action": "register_sale", "payload": {"amount": 150000, "note": "TEST_pedido #1"}})
        assert rs.status_code == 200, rs.text
        ents = owner.get(f"{API}/subcard-flows/{sid}/entries").json()["items"]
        com = next(x for x in ents if x["kind"] == "commission" and x["data"].get("note") == "TEST_pedido #1" and x["status"] == "pending")
        assert com["data"]["commission"] == 15000 and com["code"].startswith("COM-")
        m = aff_user.get(f"{API}/subcard-flows/mine").json()["items"]
        ai = next(x for x in m if x["id"] == e["id"])
        assert ai["totals"]["pending"] >= 15000
        assert any(x["id"] == com["id"] for x in m)
        p0 = ai["totals"]["paid"]
        assert owner.post(f"{API}/subcard-flows/entries/{com['id']}/action", json={"action": "approve"}).json()["entry"]["status"] == "approved"
        assert owner.post(f"{API}/subcard-flows/entries/{com['id']}/action", json={"action": "mark_paid"}).json()["entry"]["status"] == "paid"
        ai = next(x for x in aff_user.get(f"{API}/subcard-flows/mine").json()["items"] if x["id"] == e["id"])
        assert ai["totals"]["paid"] == p0 + 15000

    def test_owner_cannot_join(self, subs, owner):
        r = owner.post(f"{API}/subcard-flows/{subs['afiliados']['id']}/act", json={"type": "join", "payload": {}})
        assert r.status_code == 400

    def test_booking_attribution(self, subs, owner):
        sid = subs["reservas"]["id"]
        when = (datetime.now(timezone.utc) + timedelta(days=9)).replace(minute=0, second=0, microsecond=0).isoformat()
        r = requests.post(f"{API}/subcard-flows/{sid}/act", json={"type": "book", "guest": _guest(), "payload": {"starts_at": when, "aff": S["aff"]["code"]}})
        assert r.status_code == 200, r.text
        eid = r.json()["entry"]["id"]; S["entries"].append(eid)
        row = next(x for x in owner.get(f"{API}/subcard-flows/{sid}/entries").json()["items"] if x["id"] == eid)
        assert row.get("aff") == S["aff"]["code"], f"aff no visible para el dueño: {list(row.keys())}"


# ── Afiliaciones de empresa ──
class TestCompany:
    def test_invite_accept_operator_permissions(self, owner, v3, aff_user, subs):
        r = owner.post(f"{API}/subcard-flows/{COMPANY_SID}/affiliations", json={"card": f"/c/{V3_CARD}", "role": "Empleado", "permissions": ["validar"]})
        assert r.status_code == 201, r.text
        e = r.json(); S["aff_entries"].append(e["id"]); S["inv"] = e
        assert e["status"] == "invited"
        assert owner.post(f"{API}/subcard-flows/{COMPANY_SID}/affiliations", json={"card": f"/c/{V3_CARD}", "role": "Empleado"}).status_code == 409
        assert aff_user.post(f"{API}/subcard-flows/{COMPANY_SID}/affiliations", json={"card": f"/c/{V3_CARD}"}).status_code == 403
        assert owner.post(f"{API}/subcard-flows/{COMPANY_SID}/affiliations", json={"username": "@viewerdos"}).status_code == 400
        m = v3.get(f"{API}/subcard-flows/mine").json()["items"]
        assert any(x["id"] == e["id"] and x["status"] == "invited" for x in m)
        rr = v3.post(f"{API}/subcard-flows/entries/{e['id']}/respond", json={"accept": True})
        assert rr.status_code == 200 and rr.json()["status"] == "active"
        assert v3.post(f"{API}/subcard-flows/entries/{e['id']}/respond", json={"accept": True}).status_code == 409
        oc = v3.get(f"{API}/subcard-flows/operator/cards").json()["items"]
        assert any(c["id"] == COMPANY for c in oc)
        # validate on a code of the company card (affiliation entry of testa.qa)
        ents = owner.get(f"{API}/subcard-flows/{COMPANY_SID}/entries").json()["items"]
        other = next(x for x in ents if x["holder"] == "@testa.qa" and x["status"] == "active")
        S["testa_aff"] = other
        v = v3.post(f"{API}/subcard-flows/validate", json={"code": other["code"]})
        assert v.status_code == 200
        # directory shows it
        d = requests.get(f"{API}/subcard-flows/affiliations/{COMPANY}").json()
        assert any(i["id"] == e["id"] for g in d["groups"] for i in g["items"])
        assert any(i["card"] and i["card"]["title"] == "QA Personal testa" for g in d["groups"] if g["role"] == "Aliado" for i in g["items"])
        assert d["total"] >= 2

    def test_affiliate_operator_cannot_manage_other_affiliations(self, v3):
        # seguridad: un afiliado con 'validar' no debería poder cambiar permisos/revocar afiliaciones de la empresa
        other = S["testa_aff"]
        # payload idéntico al actual → si la llamada pasa, no altera datos semilla
        r = v3.post(f"{API}/subcard-flows/entries/{other['id']}/action", json={"action": "permissions", "payload": {"role": other["data"].get("role"), "permissions": other["data"].get("permissions") or []}})
        assert r.status_code == 403, f"afiliado con 'validar' pudo ejecutar 'permissions' sobre otra afiliación → {r.status_code}"

    def test_affiliate_operator_cannot_escalate_self(self, v3):
        e = S["inv"]
        r = v3.post(f"{API}/subcard-flows/entries/{e['id']}/action", json={"action": "permissions", "payload": {"role": "Empleado", "permissions": ["validar", "avisos", "reservas", "catalogo"]}})
        assert r.status_code == 403, f"el afiliado se auto-asignó permisos → {r.status_code}"

    def test_permissions_remove_operator(self, owner, v3):
        e = S["inv"]
        r = owner.post(f"{API}/subcard-flows/entries/{e['id']}/action", json={"action": "permissions", "payload": {"role": "Aliado", "permissions": ["avisos"]}})
        assert r.status_code == 200 and r.json()["entry"]["data"]["permissions"] == ["avisos"] and r.json()["entry"]["data"]["role"] == "Aliado"
        oc = v3.get(f"{API}/subcard-flows/operator/cards").json()["items"]
        assert not any(c["id"] == COMPANY for c in oc)
        assert v3.post(f"{API}/subcard-flows/validate", json={"code": S["testa_aff"]["code"]}).status_code == 403
        lv = v3.post(f"{API}/subcard-flows/entries/{e['id']}/cancel", json={})
        assert lv.status_code == 200 and lv.json()["status"] == "cancelled"

    def test_apply_approve_revoke(self, owner, aff_user):
        c = aff_user.post(f"{API}/cards", json={"title": "TEST_Sede testa", "card_type": "negocio"})
        assert c.status_code in (200, 201), c.text
        cid = c.json()["id"]; S["cards"].append(cid)
        r = aff_user.post(f"{API}/subcard-flows/{COMPANY_SID}/act", json={"type": "apply", "payload": {"card": f"/c/{cid}", "role": "Sede"}})
        assert r.status_code == 200, r.text
        e = r.json()["entry"]; S["aff_entries"].append(e["id"])
        assert e["status"] == "requested" and e["data"]["role"] == "Sede"
        a = owner.post(f"{API}/subcard-flows/entries/{e['id']}/action", json={"action": "approve", "payload": {"permissions": ["catalogo"]}})
        assert a.json()["entry"]["status"] == "active" and a.json()["entry"]["data"]["permissions"] == ["catalogo"]
        rv = owner.post(f"{API}/subcard-flows/entries/{e['id']}/action", json={"action": "revoke"})
        assert rv.json()["entry"]["status"] == "revoked"


# ── Octo / catálogo / planes en inglés ──
class TestEnglish:
    def test_octo_wallet_en(self, owner):
        w = owner.get(f"{API}/octo/wallet").json()
        cfg = w["config"]
        S["wallet"] = w
        assert "Gold" in str(cfg["names"]["A"]), cfg["names"]
        labels = [v.get("label") for v in (cfg.get("earn") or {}).values() if isinstance(v, dict)]
        assert labels and not any(x and any(ch in x for ch in "áéíóúñ") for x in labels), labels
        assert any("1,000" in p.get("name", "") for p in w.get("packs", [])), [p.get("name") for p in w.get("packs", [])]

    def test_octo_config_header(self):
        en = requests.get(f"{API}/octo/config", headers={"X-Lang": "en"}).json()
        es = requests.get(f"{API}/octo/config").json()
        assert en["names"] != es["names"], (en["names"], es["names"])

    def test_categories_en(self):
        en = requests.get(f"{API}/marketplace/categories", headers={"X-Lang": "en"}).text
        es = requests.get(f"{API}/marketplace/categories").text
        assert "Electronics" in en and "Electrónica" in es

    def test_plans_en(self):
        en = requests.get(f"{API}/billing/plans", headers={"X-Lang": "en"}).json()
        es = requests.get(f"{API}/billing/plans").json()
        assert str(en) != str(es)
