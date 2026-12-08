"""Botón «Conectar cuenta» (Stripe Connect): idempotencia (una sola cuenta por usuario), errores humanos en JSON (nunca 502/CDN) y logs.
cd /app/backend && python -m pytest tests/test_connect_onboard.py -q"""
import asyncio
import logging
import os
import sys
import uuid

sys.path.insert(0, "/app/backend")

import pytest  # noqa: E402
import requests  # noqa: E402
import stripe  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from pymongo import MongoClient  # noqa: E402

TAG = uuid.uuid4().hex[:6]
PW = "ClaveSegura123!"
FRONT = open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].split("\n")[0].strip()
API = FRONT + "/api"


def _sdb():
    return MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]


def _hdr(tok):
    return {"Authorization": f"Bearer {tok}"}


@pytest.fixture(scope="module")
def client():
    from server import app
    with TestClient(app) as c:
        yield c
    db = _sdb()
    for u in db.users.find({"email": {"$regex": f"qa\\.connect\\.{TAG}"}}, {"id": 1}):
        db.connected_accounts.delete_many({"user_id": u["id"]})
        db.users.delete_many({"id": u["id"]})


def _register(client, suffix):
    r = client.post("/api/auth/register", json={"email": f"qa.connect.{TAG}.{suffix}@brunoqa.com", "password": PW, "name": "QA Connect", "username": f"qacon{TAG}{suffix}", "platform": "native"})
    assert r.status_code == 201, r.text
    return r.json()


def test_unique_index_exists(client):
    idx = _sdb().connected_accounts.index_information()
    assert "uniq_connected_account_user" in idx and idx["uniq_connected_account_user"].get("unique") is True


def test_onboard_is_idempotent_single_connect_account(client):
    """3 clics seguidos + 3 en paralelo (vía Preview real) → una sola cuenta Connect, mismo account_id, siempre URL de Stripe."""
    reg = _register(client, "a")
    tok, uid = reg["access_token"], reg["user"]["id"]
    body = {"country": "US", "origin_url": FRONT}
    first = requests.post(f"{API}/earnings/connect/onboard", json=body, headers=_hdr(tok), timeout=60)
    assert first.status_code == 200, first.text
    acct = first.json()["account_id"]
    assert acct.startswith("acct_") and first.json()["url"].startswith("https://connect.stripe.com/")
    # clics repetidos (antes de completar el onboarding)
    for _ in range(2):
        r = requests.post(f"{API}/earnings/connect/onboard", json=body, headers=_hdr(tok), timeout=60)
        assert r.status_code == 200 and r.json()["account_id"] == acct, r.text
    # ráfaga en paralelo sobre OTRO usuario nuevo: solo puede nacer una cuenta
    reg2 = _register(client, "b")
    tok2, uid2 = reg2["access_token"], reg2["user"]["id"]
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(4) as ex:
        rs = list(ex.map(lambda _: requests.post(f"{API}/earnings/connect/onboard", json=body, headers=_hdr(tok2), timeout=60), range(4)))
    codes = sorted(r.status_code for r in rs)
    oks = [r.json()["account_id"] for r in rs if r.status_code == 200]
    assert oks and all(a == oks[0] for a in oks), [(r.status_code, r.text[:120]) for r in rs]
    assert all(c in (200, 409) for c in codes), codes  # 409 = «ya estamos abriendo tu conexión», nunca 5xx
    db = _sdb()
    assert db.connected_accounts.count_documents({"user_id": uid}) == 1
    assert db.connected_accounts.count_documents({"user_id": uid2}) == 1
    assert db.connected_accounts.count_documents({"user_id": uid2, "account_id": {"$exists": False}}) == 0  # sin reservas huérfanas
    # tras el (eventual) onboarding, el país del selector no cambia la cuenta ya creada
    r = requests.post(f"{API}/earnings/connect/onboard", json={"country": "ES", "origin_url": FRONT}, headers=_hdr(tok), timeout=60)
    assert r.status_code == 200 and r.json()["account_id"] == acct
    # el estado se lee de Stripe: conectada pero pendiente de verificación
    st = requests.get(f"{API}/earnings/connect/status", headers=_hdr(tok), timeout=60).json()
    assert st["connected"] is True and st["account_id"] == acct and st["ready"] is False and st["next_step"]
    # Stripe: el metadata apunta al usuario y es una cuenta v2 "recipient" de la plataforma
    stripe.api_key = os.environ.get("STRIPE_SECRET_KEY") or os.environ.get("STRIPE_API_KEY")
    a = stripe.Account.retrieve(acct)
    assert a.get("metadata", {}).get("bruno_user_id") == uid


def test_stripe_failure_returns_human_503_json_and_logs(client, monkeypatch, caplog):
    """Simula el 400 real de Stripe live (platform profile sin aceptar) y un fallo genérico: 503 JSON humano, log con usuario y código, reserva liberada → reintento posible."""
    from routers import money as M
    reg = _register(client, "c")
    tok, uid = reg["access_token"], reg["user"]["id"]

    class FakeAccounts:
        def create(self, params, opts=None):
            raise stripe.error.InvalidRequestError("Please review the responsibilities of collecting requirements for connected accounts at dashboard.stripe.com/settings/connect/platform-profile", None, code="account_creation_requirement_collection_unacknowledged", http_status=400)

    class FakeClient:
        class v2:
            class core:
                accounts = FakeAccounts()
    monkeypatch.setattr(M, "_v2_client", lambda: FakeClient())
    caplog.set_level(logging.ERROR, logger="routers.money")
    r = client.post("/api/earnings/connect/onboard", json={"country": "US", "origin_url": FRONT}, headers=_hdr(tok))
    assert r.status_code == 503, r.text
    d = r.json()["detail"]
    assert d["message"] == "No pudimos abrir la conexión con Stripe. Inténtalo de nuevo en unos minutos."
    assert d["code"] == "connect_platform_setup" and d["stripe_code"] == "account_creation_requirement_collection_unacknowledged" and "Platform profile" in d["admin_hint"] and d["retry"] is True
    assert any("stripe connect failure" in rec.message and uid in rec.message and "account_creation_requirement_collection_unacknowledged" in rec.message for rec in caplog.records)
    # en inglés el mensaje humano va en inglés
    r = client.post("/api/earnings/connect/onboard", json={"country": "US", "origin_url": FRONT}, headers={**_hdr(tok), "X-Lang": "en"})
    assert r.status_code == 503 and r.json()["detail"]["message"].startswith("We couldn't open the connection with Stripe")
    # no quedó cuenta ni reserva huérfana → se puede reintentar; y nada de 502
    assert _sdb().connected_accounts.count_documents({"user_id": uid}) == 0
    # fallo genérico de red
    class Boom:
        def create(self, params, opts=None):
            raise stripe.error.APIConnectionError("Connection reset by peer")
    FakeClient.v2.core.accounts = Boom()
    r = client.post("/api/earnings/connect/onboard", json={"country": "US", "origin_url": FRONT}, headers=_hdr(tok))
    assert r.status_code == 503 and r.json()["detail"]["code"] == "stripe_error" and r.json()["detail"]["retry"] is True
    # timeout de Stripe → 503 propio (antes de que el proxy corte)
    class Slow:
        def create(self, params, opts=None):
            import time
            time.sleep(2)
            raise AssertionError("no debería llegar")
    FakeClient.v2.core.accounts = Slow()
    monkeypatch.setattr(M, "STRIPE_TIMEOUT_S", 0.5)
    r = client.post("/api/earnings/connect/onboard", json={"country": "US", "origin_url": FRONT}, headers=_hdr(tok))
    assert r.status_code == 503 and r.json()["detail"]["code"] == "stripe_timeout"
    monkeypatch.undo()
    # reintento real tras el fallo → funciona y crea UNA cuenta
    r = requests.post(f"{API}/earnings/connect/onboard", json={"country": "US", "origin_url": FRONT}, headers=_hdr(tok), timeout=60)
    assert r.status_code == 200 and r.json()["account_id"].startswith("acct_"), r.text
    assert _sdb().connected_accounts.count_documents({"user_id": uid}) == 1


def test_regression_balances_and_plans(client):
    """Saldos de /earnings y Octo sin cambios de forma; los planes de $30/$50 siguen abriendo Stripe."""
    tok = requests.post(f"{API}/auth/login", json={"identifier": "@viewerdos", "password": "Test1234!"}).json()["access_token"]
    s = requests.get(f"{API}/earnings/summary", headers=_hdr(tok), timeout=60).json()
    assert {"available", "on_hold", "min_withdrawal", "withdrawal_fee", "account"} <= set(s) and s["min_withdrawal"] == 10 and s["withdrawal_fee"] == 3
    w = requests.get(f"{API}/octo/wallet", headers=_hdr(tok), timeout=60)
    assert w.status_code == 200
    for plan in ("A", "C"):
        r = requests.post(f"{API}/bruno-service/plans/{plan}/checkout", json={"language": "es"}, headers={"Origin": FRONT}, timeout=60)
        assert r.status_code == 200 and r.json()["url"].startswith("https://checkout.stripe.com"), r.text
