# Monetization API regression (billing plans, coins, gifts, security). No Stripe payments created.
import os
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE_URL:
    with open("/app/frontend/.env") as f:
        for line in f:
            if line.startswith("REACT_APP_BACKEND_URL="):
                BASE_URL = line.split("=", 1)[1].strip().rstrip("/")


def _login(identifier):
    r = requests.post(f"{BASE_URL}/api/auth/login", json={"identifier": identifier, "password": "Prueba1234!"})
    if r.status_code != 200:
        pytest.skip(f"login {identifier} failed {r.status_code}")
    return r.json()["access_token"]


@pytest.fixture(scope="module")
def tok_a():
    return _login("testa.qa")


@pytest.fixture(scope="module")
def tok_b():
    return _login("testb.qa")


# Billing plans (public)
def test_billing_plans_public():
    r = requests.get(f"{BASE_URL}/api/billing/plans")
    assert r.status_code == 200, r.text
    data = r.json()
    plans = data["plans"] if isinstance(data, dict) else data
    assert len(plans) == 3
    by = {p["id"]: p for p in plans}
    assert by["analytics_monthly"]["interval"] == "month" and float(by["analytics_monthly"]["amount"]) == 4.99
    assert by["analytics_yearly"]["interval"] == "year" and float(by["analytics_yearly"]["amount"]) == 39.99
    assert by["premium_monthly"]["interval"] == "month" and float(by["premium_monthly"]["amount"]) == 9.99


# Coins
def test_earnings_coins(tok_b):
    r = requests.get(f"{BASE_URL}/api/earnings/coins", headers={"Authorization": f"Bearer {tok_b}"})
    if r.status_code == 401:
        r = requests.get(f"{BASE_URL}/api/earnings/coins")
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["coins_per_usd"] == 100
    assert len(d["packs"]) > 0 and all("coins" in p for p in d["packs"])


# Gifts carry coins and creator_pct
def test_credits_gifts(tok_b):
    r = requests.get(f"{BASE_URL}/api/credits/gifts", headers={"Authorization": f"Bearer {tok_b}"})
    assert r.status_code == 200, r.text
    d = r.json()
    gifts = d["gifts"] if isinstance(d, dict) else d
    assert len(gifts) > 0
    for g in gifts:
        assert g["coins"] == g["price_minor"]
    cp = d.get("creator_pct") if isinstance(d, dict) else None
    assert cp == 70 or all(g.get("creator_pct") == 70 for g in gifts)


# Summary coherence for seller
def test_earnings_summary_b(tok_b):
    r = requests.get(f"{BASE_URL}/api/earnings/summary", headers={"Authorization": f"Bearer {tok_b}"})
    assert r.status_code == 200
    d = r.json()
    assert d["available"] <= d["earned"]
    assert d["account"]["ready"] is True


# History source filter
@pytest.mark.parametrize("src", ["gift", "views", "marketplace", "live_ticket"])
def test_history_filter(tok_b, src):
    r = requests.get(f"{BASE_URL}/api/earnings/history", params={"source": src, "limit": 100}, headers={"Authorization": f"Bearer {tok_b}"})
    assert r.status_code == 200
    # by design: linked refunds/chargebacks of that source's parents are included
    for row in r.json()["rows"]:
        assert row["source"] in (src, "refund", "chargeback")


# Invalid withdrawals do not change balance
def test_withdraw_invalid(tok_b):
    h = {"Authorization": f"Bearer {tok_b}"}
    before = requests.get(f"{BASE_URL}/api/earnings/summary", headers=h).json()["available"]
    r = requests.post(f"{BASE_URL}/api/earnings/withdraw", json={"amount": 5}, headers=h)
    assert r.status_code == 400 and "10.00" in r.text
    r = requests.post(f"{BASE_URL}/api/earnings/withdraw", json={"amount": 1000}, headers=h)
    assert r.status_code == 400 and "insuficiente" in r.text.lower()
    after = requests.get(f"{BASE_URL}/api/earnings/summary", headers=h).json()["available"]
    assert before == after


# Security
def test_admin_overview_forbidden(tok_a):
    r = requests.get(f"{BASE_URL}/api/earnings/admin/overview", headers={"Authorization": f"Bearer {tok_a}"})
    assert r.status_code == 403


def test_cron_requires_auth():
    r = requests.post(f"{BASE_URL}/api/cron/money-daily")
    assert r.status_code == 401


def test_webhook_bad_signature():
    r = requests.post(f"{BASE_URL}/api/stripe/webhook", data=b'{"id":"evt_x"}', headers={"Stripe-Signature": "t=1,v1=bad", "Content-Type": "application/json"})
    assert r.status_code == 400
