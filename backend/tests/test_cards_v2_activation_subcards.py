# Tarjetas dinámicas v2: feature flags, activación de tarjetas de pago (gate 402, quote, Octo, Stripe session), subtarjetas (CRUD/estados/permisos)
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"


def _login(identifier, password):
    r = requests.post(f"{API}/auth/login", json={"identifier": identifier, "password": password})
    if r.status_code != 200:
        pytest.skip(f"login failed {identifier}: {r.status_code} {r.text[:200]}")
    s = requests.Session()
    s.headers.update({"Authorization": f"Bearer {r.json()['access_token']}"})
    return s


@pytest.fixture(scope="module")
def owner():
    return _login("@viewerdos", "Test1234!")


@pytest.fixture(scope="module")
def other():
    return _login("@viewer.tres", "Test1234!")


@pytest.fixture(scope="module")
def admin():
    return _login("@testc.admin", "Prueba1234!")


@pytest.fixture(scope="module")
def state():
    return {}


# --- Features & catalog
def test_features():
    d = requests.get(f"{API}/features").json()
    assert d.get("paid_cards") is True and d.get("subcards") is True
    assert d.get("antesala") is True and d.get("affiliations") is False  # Antesala encendida en Preview (QA B-Card punto 18)


def test_activation_catalog():
    d = requests.get(f"{API}/card-activation/catalog").json()
    items = {i["id"]: i for i in d["items"]}
    assert "antesala" in items and items["antesala"]["paid"] is True  # Antesala encendida en Preview
    expected = {"invitacion": 3000, "evento": 2000}
    for t in ("evento", "invitacion", "empresarial", "oferta_trabajo", "busqueda_personal", "solicitud_servicio", "antesala"):
        assert items[t]["paid"] is True
        price = expected.get(t, 500)
        assert items[t]["price"]["usd_minor"] == price and items[t]["price"]["octo_a"] == price
        assert items[t]["price"]["usd_label"] == f"US${price // 100}.00"
    for t in ("personal", "negocio", "servicios"):
        assert items[t]["paid"] is False
    for t in ("negocio", "empresarial", "evento", "invitacion", "oferta_trabajo", "busqueda_personal", "solicitud_servicio"):
        assert items[t]["subcards"] >= 10  # Negocio/Empresa suman membresía y afiliaciones (Fase 5)
    assert items["personal"]["subcards"] == 0


def test_premium_templates_unchanged():
    d = requests.get(f"{API}/premium-templates").json()
    assert d["price_usd"] == 3 and d["price_octo_a"] == 300


def test_subcards_types_and_catalog():
    d = requests.get(f"{API}/subcards/types").json()
    assert all(v >= 10 for v in d["types"].values())
    assert len(d["types"]) == 8, f"tipos con subtarjetas: {len(d['types'])}"  # 7 tipos + Antesala
    assert requests.get(f"{API}/subcards/catalog/negocio").status_code == 200
    assert requests.get(f"{API}/subcards/catalog/personal").status_code == 404


# --- Activation gate
def test_gate_paid_card_create(owner, state):
    r = owner.post(f"{API}/cards", json={"card_type": "evento", "title": f"TEST_QA Evento {uuid.uuid4().hex[:4]}", "is_draft": False})
    assert r.status_code == 402, r.text
    det = r.json()["detail"]
    assert det["code"] == "activation_required" and det["card_id"]
    state["evento"] = det["card_id"]
    c = owner.get(f"{API}/cards/{det['card_id']}", params={"preview": 1})
    assert c.status_code == 200 and c.json()["is_draft"] is True


def test_personal_card_no_gate(owner, state):
    r = owner.post(f"{API}/cards", json={"card_type": "personal", "title": "TEST_QA Personal", "is_draft": False})
    assert r.status_code in (200, 201), r.text
    assert r.json().get("is_draft") is False
    state["personal"] = r.json()["id"]


def test_publish_without_activation_402(owner, state):
    r = owner.put(f"{API}/cards/{state['evento']}", json={"is_draft": False})
    assert r.status_code == 402
    assert owner.get(f"{API}/cards/{state['evento']}", params={"preview": 1}).json()["is_draft"] is True


def test_quote_us_co(owner, state):
    q = owner.get(f"{API}/card-activation/cards/{state['evento']}", params={"market": "US"}).json()
    assert q["required"] is True and q["entitled"] is False
    assert q["totals"]["usd_minor"] == 2000 and q["totals"]["octo_a"] == 2000
    co = owner.get(f"{API}/card-activation/cards/{state['evento']}", params={"market": "CO"}).json()
    assert co["totals"]["local"]["currency"] == "COP" and co["totals"]["local"]["amount"] in (20000, 80000)  # tarifa COP guardada por admin o default
    assert co["providers"]["local"] is False
    state["co_quote"] = co


def test_quote_other_user_404(other, state):
    assert other.get(f"{API}/card-activation/cards/{state['evento']}").status_code == 404


def test_stripe_session(owner, state):
    r = owner.post(f"{API}/money/checkout", json={"kind": "card_activation", "ref_id": state["evento"], "market": "US", "origin_url": BASE_URL})
    assert r.status_code == 200, r.text
    d = r.json()
    assert "checkout.stripe.com" in d["checkout_url"] and d["session_id"]
    state["session_id"] = d["session_id"]
    st = owner.get(f"{API}/money/status/{d['session_id']}")
    assert st.status_code == 200
    assert owner.get(f"{API}/card-activation/cards/{state['evento']}").json()["entitled"] is False


def test_octo_purchase_idempotent(owner, state):
    r = owner.post(f"{API}/cards", json={"card_type": "oferta_trabajo", "title": "TEST_QA Oferta", "is_draft": False})
    assert r.status_code == 402
    cid = r.json()["detail"]["card_id"]
    state["oferta"] = cid
    before = owner.get(f"{API}/octo/wallet").json()["balances"]["A"]["amount"]
    p = owner.post(f"{API}/card-activation/cards/{cid}/purchase/octo", json={})
    assert p.status_code == 201, p.text
    after = owner.get(f"{API}/octo/wallet").json()["balances"]["A"]["amount"]
    assert before - after == 500
    p2 = owner.post(f"{API}/card-activation/cards/{cid}/purchase/octo", json={})
    assert p2.status_code == 409
    assert owner.get(f"{API}/octo/wallet").json()["balances"]["A"]["amount"] == after
    pub = owner.put(f"{API}/cards/{cid}", json={"is_draft": False})
    assert pub.status_code == 200 and pub.json()["is_draft"] is False
    mine = owner.get(f"{API}/card-activation/mine").json()["items"]
    assert sum(1 for e in mine if e["card_id"] == cid) == 1
    # stripe checkout on already-entitled card -> 409
    assert owner.post(f"{API}/money/checkout", json={"kind": "card_activation", "ref_id": cid, "market": "US", "origin_url": BASE_URL}).status_code == 409


def test_octo_purchase_non_paid_type(owner, state):
    assert owner.post(f"{API}/card-activation/cards/{state['personal']}/purchase/octo", json={}).status_code == 400


def test_admin_orders_lists_activation(admin, owner, state):
    rows = admin.get(f"{API}/bruno-service/orders").json()
    acts = [o for o in rows if o.get("flow") == "card_activation" and o.get("card_id") == state["oferta"]]
    assert len(acts) == 1
    o = acts[0]
    assert o["type"] == "oferta_trabajo" and o["amount"] == 5 and o["currency"] == "USD" and o["payment_provider"] == "octo" and o["payment_status"] == "paid"
    assert owner.get(f"{API}/bruno-service/orders").status_code in (401, 403)
    assert owner.get(f"{API}/card-activation/admin/pricing").status_code == 403


# --- Subcards
def test_subcards_crud_states_audit(owner, other, state):
    r = owner.post(f"{API}/cards", json={"card_type": "negocio", "title": "TEST_QA Negocio Sub", "is_draft": False})
    assert r.status_code in (200, 201), r.text
    cid = r.json()["id"]
    state["negocio"] = cid
    bad = owner.post(f"{API}/subcards/cards/{cid}", json={"kind": "promocion", "config": {"title": "2x1"}, "status": "published"})
    assert bad.status_code in (400, 422) and "benefit" in bad.text
    bad_kind = owner.post(f"{API}/subcards/cards/{cid}", json={"kind": "presupuesto", "config": {"title": "x"}})
    assert bad_kind.status_code == 400
    c = owner.post(f"{API}/subcards/cards/{cid}", json={"kind": "promocion", "config": {"title": "TEST_2x1 jueves", "benefit": "2x1"}, "status": "published"})
    assert c.status_code == 201, c.text
    s = c.json()
    assert s["state"] == "active" and s["audit"][-1]["action"] == "published" and s["audit"][-1]["by_handle"] == "@viewerdos"
    sid = s["id"]
    state["sid"] = sid
    lst = owner.get(f"{API}/subcards/cards/{cid}").json()["items"]
    assert any(x["id"] == sid for x in lst)
    pub = requests.get(f"{API}/subcards/public/{cid}").json()["items"]
    assert any(x["id"] == sid and x["state"] == "active" for x in pub)
    p = owner.post(f"{API}/subcards/{sid}/status", json={"action": "pause"})
    assert p.status_code == 200 and p.json()["state"] == "paused"
    state["public_after_pause"] = [x["state"] for x in requests.get(f"{API}/subcards/public/{cid}").json()["items"] if x["id"] == sid]
    rs = owner.post(f"{API}/subcards/{sid}/status", json={"action": "resume"})
    assert rs.status_code == 200 and rs.json()["state"] == "active"
    # draft subcard not public
    d = owner.post(f"{API}/subcards/cards/{cid}", json={"kind": "cupon", "config": {"title": "TEST_draft"}})
    assert d.status_code == 201 and d.json()["state"] == "draft"
    pub = requests.get(f"{API}/subcards/public/{cid}").json()["items"]
    assert not any(x["id"] == d.json()["id"] for x in pub)
    # permissions
    assert other.post(f"{API}/subcards/cards/{cid}", json={"kind": "promocion", "config": {"title": "x", "benefit": "y"}}).status_code in (403, 404)
    assert other.put(f"{API}/subcards/{sid}", json={"config": {"title": "hack"}}).status_code in (403, 404)
    assert other.post(f"{API}/subcards/{sid}/status", json={"action": "pause"}).status_code in (403, 404)
    assert other.delete(f"{API}/subcards/{sid}").status_code in (403, 404)
    # personal card no subcards
    assert owner.post(f"{API}/subcards/cards/{state['personal']}", json={"kind": "promocion", "config": {"title": "x"}}).status_code in (400, 404)


def test_public_after_pause_report(state):
    # Informativo: el endpoint público incluye subtarjetas pausadas (con state=paused) para no-dueños
    print("public states after pause:", state.get("public_after_pause"))
    assert state.get("public_after_pause") in ([], ["paused"])
