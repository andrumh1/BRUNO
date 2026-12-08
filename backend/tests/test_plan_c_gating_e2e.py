# Plan C (BRUNO Total $50) gating regression: no payment -> no form, wompi blocked, deliverables need token.
# Optional real paid order via env PLAN_C_ORDER_ID / PLAN_C_TOKEN (created by Stripe test E2E in iteration 168).
import os
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE_URL:
    with open("/app/frontend/.env") as f:
        for line in f:
            if line.startswith("REACT_APP_BACKEND_URL="):
                BASE_URL = line.split("=", 1)[1].strip().rstrip("/")
API = f"{BASE_URL}/api/bruno-service/plans"
ORDER = os.environ.get("PLAN_C_ORDER_ID", "001e723d-947f-4893-9bb9-1243b1472b43")
TOKEN = os.environ.get("PLAN_C_TOKEN", "uAfpqqm2GenFlArV4dlX005WDUi1U8-LtrFkK1q1Lh0")


def test_form_nonexistent_order_404():
    assert requests.get(f"{API}/orders/does-not-exist-xyz/form").status_code == 404


def test_wompi_blocked_for_plan_c():
    r = requests.post(f"{API}/C/wompi-checkout", json={"email": "qa@brunoqa.com"}, headers={"Origin": BASE_URL})
    assert r.status_code == 400
    assert "Stripe" in r.json().get("error", "")


def test_plans_list_has_c_50():
    r = requests.get(API)
    assert r.status_code == 200
    assert "C" in r.text and "50" in r.text


@pytest.fixture
def real_order():
    r = requests.get(f"{API}/orders/{ORDER}/form", params={"t": TOKEN})
    if r.status_code != 200:
        pytest.skip("Paid Plan C test order not available")
    return r.json()


def test_form_without_token_403(real_order):
    assert requests.get(f"{API}/orders/{ORDER}/form").status_code == 403
    assert requests.get(f"{API}/orders/{ORDER}/form", params={"t": "bad"}).status_code == 403


def test_form_with_token_is_plan_c(real_order):
    assert real_order["plan"]["id"] == "C"


def test_resubmit_form_409(real_order):
    r = requests.post(f"{API}/orders/{ORDER}/form", params={"t": TOKEN}, headers={"Origin": BASE_URL},
                      json={"form": {"full_name": "x"}, "consent": True})
    assert r.status_code == 409


def test_deliverables_token_gating(real_order):
    assert requests.get(f"{API}/orders/{ORDER}/deliverables").status_code == 403
    r = requests.get(f"{API}/orders/{ORDER}/deliverables", params={"t": TOKEN})
    assert r.status_code == 200
    assert isinstance(r.json()["items"], list)
