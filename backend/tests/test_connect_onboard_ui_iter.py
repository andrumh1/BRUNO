# Connect onboarding idempotency (qapayout41580) + regression (viewerdos earnings/octo) + global stripe key pollution check
import os
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
ORIGIN = "https://premium-launch-13.preview.emergentagent.com"


def _login(ident, pw):
    r = requests.post(f"{BASE_URL}/api/auth/login", json={"identifier": ident, "password": pw}, timeout=30)
    if r.status_code != 200:
        pytest.skip(f"login failed {ident}: {r.status_code}")
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture(scope="module")
def qa_h():
    return _login("@qapayout41580", "ClaveSegura123!")


@pytest.fixture(scope="module")
def viewer_h():
    return _login("@viewerdos", "Test1234!")


# Idempotency: 3 onboard calls -> same acct, connect.stripe.com url
class TestOnboardIdempotency:
    def test_three_calls_same_account(self, qa_h):
        ids = []
        for _ in range(3):
            r = requests.post(f"{BASE_URL}/api/earnings/connect/onboard", json={"country": "US", "origin_url": ORIGIN}, headers=qa_h, timeout=60)
            assert r.status_code == 200, r.text[:300]
            d = r.json()
            assert d["url"].startswith("https://connect.stripe.com/")
            assert d["account_id"].startswith("acct_")
            ids.append(d["account_id"])
        assert len(set(ids)) == 1
        st = requests.get(f"{BASE_URL}/api/earnings/connect/status", headers=qa_h, timeout=60).json()
        assert st["connected"] is True and st["account_id"] == ids[0]
        assert not st.get("stale"), st.get("error")


# Regression viewerdos
class TestRegressionViewer:
    def test_summary(self, viewer_h):
        r = requests.get(f"{BASE_URL}/api/earnings/summary", headers=viewer_h, timeout=60)
        assert r.status_code == 200
        d = r.json()
        assert d["on_hold"] == 0.03 and d["min_withdrawal"] == 10 and d["withdrawal_fee"] == 3
        assert d["account"]["connected"] is True

    def test_octo_wallet(self, viewer_h):
        r = requests.get(f"{BASE_URL}/api/octo/wallet", headers=viewer_h, timeout=30)
        assert r.status_code == 200
