# QA lote "CORRECCIONES B-CARD" (iter 161): backend de P2, P7/P8, P10, P11, P15/P16, P18, P19, P23, P24.
import os
import uuid

import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
CREATED = []


def _login(identifier, password):
    r = requests.post(f"{API}/auth/login", json={"identifier": identifier, "password": password})
    if r.status_code != 200:
        pytest.skip(f"login failed {identifier}: {r.status_code}")
    s = requests.Session()
    s.headers.update({"Authorization": f"Bearer {r.json()['access_token']}"})
    return s


@pytest.fixture(scope="module")
def owner():
    s = _login("@viewerdos", "Test1234!")
    yield s
    for cid in CREATED:
        s.delete(f"{API}/cards/{cid}")


def _mk(owner, card_type, is_draft=True, title=None):
    r = owner.post(f"{API}/cards", json={"card_type": card_type, "title": title or f"TEST_QA {card_type} {uuid.uuid4().hex[:4]}", "is_draft": is_draft})
    assert r.status_code in (200, 201), r.text[:300]
    c = r.json()
    CREATED.append(c["id"])
    return c


# P2 · TTS de tarjeta pública
def test_speak_card_returns_audio_or_coded_error():
    r = requests.post(f"{API}/ai/speak/card/d16c2745-e082-4b22-84f8-749beb5e33fd", json={}, timeout=25)
    ct = r.headers.get("content-type", "")
    if r.status_code == 200:
        assert "audio" in ct and len(r.content) > 1000
    else:
        assert "json" in ct, f"{r.status_code} {ct}"
        print("TTS error", r.status_code, r.text[:200])


def test_speak_card_unknown_404():
    r = requests.post(f"{API}/ai/speak/card/{uuid.uuid4()}", json={}, timeout=25)
    assert r.status_code in (403, 404)


# P1 · tarjeta QA de enlaces existe
def test_qa_links_card_exists(owner):
    cards = owner.get(f"{API}/cards", params={"limit": 500}).json()
    cards = cards if isinstance(cards, list) else cards.get("items", [])
    qa = [c for c in cards if c.get("title") == "QA_Enlaces_B-Card"]
    if not qa:
        pytest.skip("QA_Enlaces_B-Card no existe para @viewerdos (dato de prueba ausente)")
    print("QA card id", qa[0]["id"])


# P8 · contador de públicas
def test_public_count(owner):
    cards = owner.get(f"{API}/cards", params={"limit": 500}).json()
    cards = cards if isinstance(cards, list) else cards.get("items", [])
    pub = [c for c in cards if not c.get("is_draft") and not c.get("is_paused") and not c.get("paused")]
    print("total", len(cards), "public", len(pub))
    assert len(cards) > 0


# P15/P16 · ejemplos
def test_card_examples_13_types():
    r = requests.get(f"{API}/card-examples")
    assert r.status_code == 200
    d = r.json()
    items = d if isinstance(d, list) else d.get("items") or d.get("examples") or d.get("types") or []
    types = [i.get("type") or i.get("card_type") for i in items] if isinstance(items, list) else list(items)
    print("example types", types)
    assert len(types) == 13
    assert "evento" in types and "invitacion" in types


# P18 · feature flag
def test_features_antesala_on():
    assert requests.get(f"{API}/features").json().get("antesala") is True


# P23 · borradores no públicos
def test_draft_not_public(owner):
    c = _mk(owner, "personal", is_draft=True)
    assert requests.get(f"{API}/cards/{c['id']}").status_code in (403, 404)
    ex = requests.get(f"{API}/cards/explore").json()
    ex = ex if isinstance(ex, list) else ex.get("items", ex.get("cards", []))
    assert c["id"] not in [x.get("id") for x in ex]


# P7 · borrar → 404
def test_delete_card(owner):
    c = _mk(owner, "personal", is_draft=True)
    r = owner.delete(f"{API}/cards/{c['id']}")
    assert r.status_code in (200, 204)
    assert owner.get(f"{API}/cards/{c['id']}").status_code == 404


# P19 · enlace corto estable
def test_short_link_stable():
    cid = "d16c2745-e082-4b22-84f8-749beb5e33fd"
    a = requests.get(f"{API}/cards/{cid}/short").json()
    b = requests.get(f"{API}/cards/{cid}/short").json()
    print("short", a)
    assert a == b and ("code" in a or "url" in a)


# P11/P24 · activación de evento/invitación
@pytest.mark.parametrize("ctype", ["evento", "invitacion"])
def test_activation_required(owner, ctype):
    c = _mk(owner, ctype, is_draft=True)
    q = owner.get(f"{API}/card-activation/cards/{c['id']}").json()
    print(ctype, q)
    assert q.get("entitled") is False
    r = owner.put(f"{API}/cards/{c['id']}", json={"is_draft": False})
    assert r.status_code == 402, r.text[:200]
    co = owner.post(f"{API}/money/checkout", json={"kind": "card_activation", "ref_id": c["id"], "market": "US", "origin_url": BASE_URL})
    assert co.status_code in (200, 201), co.text[:300]
    j = co.json()
    assert "checkout.stripe.com" in (j.get("checkout_url") or j.get("url") or "")
    sid = j.get("session_id")
    if sid:
        st = owner.get(f"{API}/money/status/{sid}").json()
        print("status", st)
        assert st.get("status") in ("initiated", "open", "pending") or st.get("payment_status") in ("unpaid", "initiated")


def test_activation_catalog_prices():
    r = requests.get(f"{API}/card-activation/catalog")
    assert r.status_code == 200
    print(str(r.json())[:600])


def test_webhook_unsigned_400():
    r = requests.post(f"{API}/webhook/stripe", data="{}", headers={"Content-Type": "application/json"})
    assert r.status_code == 400, r.status_code


# P18 · antesala: incluir, autorreferencia, destacada no incluida
def test_antesala_subcards_validation(owner):
    a = _mk(owner, "antesala", is_draft=True)
    p = _mk(owner, "personal", is_draft=True)
    p2 = _mk(owner, "personal", is_draft=True)
    r = owner.post(f"{API}/subcards/cards/{a['id']}", json={"kind": "tarjetas_incluidas", "config": {"cards": [a["id"]]}})
    assert r.status_code == 400 and "self_ref" in r.text, r.text[:200]
    r = owner.post(f"{API}/subcards/cards/{a['id']}", json={"kind": "tarjetas_incluidas", "config": {"cards": [p["id"]]}})
    assert r.status_code == 201, r.text[:300]
    assert p["id"] in r.json()["config"]["card_ids"]
    r = owner.post(f"{API}/subcards/cards/{a['id']}", json={"kind": "destacada", "config": {"card": p2["id"], "title": "TEST_QA dest"}, "status": "published"})
    print("destacada published not included", r.status_code, r.text[:200])
    assert r.status_code == 400 and "not_included" in r.text
    r = owner.put(f"{API}/cards/{a['id']}", json={"is_draft": False})
    assert r.status_code == 402, r.text[:200]
