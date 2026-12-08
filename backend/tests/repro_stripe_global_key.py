# Repro: plan checkout (bruno_plans._stripe) overwrites global stripe.api_key/api_base -> Connect onboard 503 invalid_v2_key
import os, sys, uuid, requests
BASE = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
step = sys.argv[1]
PW = "ClaveSegura123!"


def new_user():
    u = "test_cx" + uuid.uuid4().hex[:8]
    r = requests.post(f"{BASE}/api/auth/register", json={"email": f"TEST_{u}@example.com", "password": PW, "name": "TEST_ Connect", "username": u, "platform": "native"}, timeout=30)
    tok = r.json().get("access_token") or r.json().get("token")
    if not tok:
        tok = requests.post(f"{BASE}/api/auth/login", json={"identifier": "@" + u, "password": PW, "platform": "native"}, timeout=30).json().get("access_token")
    return u, tok


def onboard(tok):
    r = requests.post(f"{BASE}/api/earnings/connect/onboard", json={"country": "US", "origin_url": BASE}, headers={"Authorization": f"Bearer {tok}"}, timeout=60)
    return r.status_code, r.text[:200]


if step == "onboard":
    u, tok = new_user()
    print(u, onboard(tok))
elif step == "checkout":
    r = requests.post(f"{BASE}/api/bruno-service/plans/A/checkout", json={"email": "test_plan@example.com", "language": "es"}, headers={"Origin": BASE}, timeout=60)
    print("checkout", r.status_code, r.text[:120])
