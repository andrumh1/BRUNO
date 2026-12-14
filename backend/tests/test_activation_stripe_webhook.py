# Punto 24 · Activación US$5 vía Stripe (web): sin webhook no se activa; con webhook firmado se activa UNA sola vez aunque se entregue dos veces.
import hashlib
import hmac
import json
import os
import time
import uuid

import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"


def _env(key):
    with open("/app/backend/.env") as f:
        for line in f:
            if line.startswith(key + "="):
                return line.split("=", 1)[1].strip().strip('"').strip("'")
    return None


def _login(identifier, password):
    r = requests.post(f"{API}/auth/login", json={"identifier": identifier, "password": password})
    if r.status_code != 200:
        pytest.skip(f"login failed {identifier}: {r.status_code} {r.text[:200]}")
    s = requests.Session()
    s.headers.update({"Authorization": f"Bearer {r.json()['access_token']}"})
    return s


def _signed(payload: dict, secret: str):
    body = json.dumps(payload)
    ts = int(time.time())
    sig = hmac.new(secret.encode(), f"{ts}.{body}".encode(), hashlib.sha256).hexdigest()
    return body, {"Stripe-Signature": f"t={ts},v1={sig}", "Content-Type": "application/json"}


@pytest.fixture(scope="module")
def owner():
    return _login("@viewerdos", "Test1234!")


@pytest.fixture(scope="module")
def state():
    return {}


def test_paid_type_blocked_until_paid(owner, state):
    r = owner.post(f"{API}/cards", json={"card_type": "invitacion", "title": f"TEST_QA Invitación {uuid.uuid4().hex[:4]}", "is_draft": False})
    assert r.status_code == 402, r.text
    state["card"] = r.json()["detail"]["card_id"]
    q = owner.get(f"{API}/card-activation/cards/{state['card']}").json()
    assert q["required"] is True and q["entitled"] is False and q["totals"]["usd_minor"] == 3000


def test_checkout_without_webhook_does_not_activate(owner, state):
    r = owner.post(f"{API}/money/checkout", json={"kind": "card_activation", "ref_id": state["card"], "market": "US", "origin_url": BASE_URL})
    assert r.status_code == 200, r.text
    d = r.json()
    assert "checkout.stripe.com" in d["checkout_url"]
    state["session_id"], state["ledger_id"] = d["session_id"], d["ledger_id"]
    st = owner.get(f"{API}/money/status/{d['session_id']}").json()
    assert st["status"] == "initiated"
    assert owner.get(f"{API}/card-activation/cards/{state['card']}").json()["entitled"] is False
    assert owner.put(f"{API}/cards/{state['card']}", json={"is_draft": False}).status_code == 402


def test_unsigned_webhook_rejected(state):
    evt = {"id": f"evt_test_{uuid.uuid4().hex}", "type": "checkout.session.completed", "data": {"object": {"id": state["session_id"], "object": "checkout.session", "payment_status": "paid"}}}
    r = requests.post(f"{API}/stripe/webhook", data=json.dumps(evt), headers={"Content-Type": "application/json"})
    assert r.status_code == 400
    r2 = requests.post(f"{API}/stripe/webhook", data=json.dumps(evt), headers={"Content-Type": "application/json", "Stripe-Signature": "t=1,v1=deadbeef"})
    assert r2.status_code == 400


def test_signed_webhook_twice_activates_once(owner, state):
    secret = _env("STRIPE_WEBHOOK_SECRET")
    if not secret:
        pytest.skip("STRIPE_WEBHOOK_SECRET no configurado en preview")
    pi = f"pi_test_{uuid.uuid4().hex[:16]}"
    obj = {"id": state["session_id"], "object": "checkout.session", "mode": "payment", "payment_status": "paid", "status": "complete", "payment_intent": pi,
           "client_reference_id": state["ledger_id"], "metadata": {"ledger_id": state["ledger_id"], "kind": "card_activation", "ref_id": state["card"]}}
    evt = {"id": f"evt_test_{uuid.uuid4().hex}", "object": "event", "type": "checkout.session.completed", "created": int(time.time()), "data": {"object": obj}}
    body, headers = _signed(evt, secret)
    r1 = requests.post(f"{API}/stripe/webhook", data=body, headers=headers)
    assert r1.status_code == 200, r1.text
    # misma entrega repetida (mismo id de evento) → duplicado, sin efecto
    r2 = requests.post(f"{API}/stripe/webhook", data=body, headers=headers)
    assert r2.status_code == 200 and r2.json().get("status") == "duplicate"
    # reentrega con otro id de evento para la misma sesión → guardia de estado, no vuelve a conceder
    evt["id"] = f"evt_test_{uuid.uuid4().hex}"
    body3, headers3 = _signed(evt, secret)
    assert requests.post(f"{API}/stripe/webhook", data=body3, headers=headers3).status_code == 200
    q = owner.get(f"{API}/card-activation/cards/{state['card']}").json()
    assert q["entitled"] is True and q["entitlement"]["ledger_id"] == state["ledger_id"]
    mine = owner.get(f"{API}/card-activation/mine").json()["items"]
    assert sum(1 for e in mine if e["card_id"] == state["card"]) == 1
    assert owner.get(f"{API}/money/status/{state['session_id']}").json()["status"] == "paid"
    pub = owner.put(f"{API}/cards/{state['card']}", json={"is_draft": False})
    assert pub.status_code == 200 and pub.json()["is_draft"] is False
    # un segundo intento de cobro por la misma tarjeta se rechaza (409): nunca dos cobros
    assert owner.post(f"{API}/money/checkout", json={"kind": "card_activation", "ref_id": state["card"], "market": "US", "origin_url": BASE_URL}).status_code == 409
