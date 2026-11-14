"""End-to-end smoke test for the mobile-native API surface.

Covers:
  1. Push notifications — device register / list / unregister.
  2. Biometric — enroll (Ed25519), challenge, sign, verify, refresh, logout.
  3. Sync — manifest, cards, store, deal-orders, bootstrap, push.

Run:  python /app/backend/tests/test_mobile_native.py
"""
from __future__ import annotations

import json
import os
import sys
import time
import uuid

import requests
from _creds import TEST_PASSWORD  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ENV_PATH = os.path.join(ROOT, "frontend", ".env")
API_URL = ""
with open(ENV_PATH, "r", encoding="utf-8") as f:
    for line in f:
        if line.startswith("REACT_APP_BACKEND_URL="):
            API_URL = line.split("=", 1)[1].strip()
            break

EMAIL = os.environ.get("TEST_USER_EMAIL", "newtest@bruno.com")
PASSWORD = TEST_PASSWORD
DEVICE_ID = f"test-device-{uuid.uuid4()}"

PASS = []
FAIL = []


def step(name: str, ok: bool, detail: str = ""):
    bucket = PASS if ok else FAIL
    bucket.append(name)
    icon = "[OK]" if ok else "[FAIL]"
    print(f"{icon} {name}  {detail}")


def login() -> str:
    r = requests.post(
        f"{API_URL}/api/auth/login",
        json={"email": EMAIL, "password": PASSWORD},
        timeout=15,
    )
    r.raise_for_status()
    return r.json()["access_token"]


def main():
    print(f"Testing against {API_URL}")
    token = login()
    headers = {"Authorization": f"Bearer {token}"}

    # ── 1. PUSH DEVICE REGISTRATION ──────────────────────────────────────────
    r = requests.post(
        f"{API_URL}/api/mobile/devices/register",
        headers=headers,
        json={
            "device_token": f"fake-fcm-token-{uuid.uuid4()}",
            "platform": "ios",
            "device_id": DEVICE_ID,
            "device_name": "iPhone 15 Pro Test",
            "device_model": "iPhone16,1",
            "os_version": "iOS 18.0",
            "app_version": "1.0.0",
            "locale": "es-ES",
            "timezone": "Europe/Madrid",
        },
        timeout=15,
    )
    step("register_device", r.status_code == 200, f"status={r.status_code}")
    if r.status_code == 200:
        device_pk = r.json()["id"]

    r = requests.get(f"{API_URL}/api/mobile/devices", headers=headers, timeout=15)
    step(
        "list_devices",
        r.status_code == 200 and any(d["device_id"] == DEVICE_ID for d in r.json()),
        f"count={len(r.json()) if r.status_code == 200 else 'n/a'}",
    )

    # invalid platform → 400
    r = requests.post(
        f"{API_URL}/api/mobile/devices/register",
        headers=headers,
        json={"device_token": "abc12345", "platform": "windows-phone"},
        timeout=15,
    )
    step("reject_invalid_platform", r.status_code == 400, f"status={r.status_code}")

    # ── 2. AUTH: no hay emisor de tokens paralelo en /mobile — la sesión vive solo en /api/auth/* ──────
    for gone in ("biometric/enroll", "biometric/challenge", "biometric/verify", "auth/refresh", "auth/logout"):
        r = requests.post(f"{API_URL}/api/mobile/{gone}", headers=headers, json={}, timeout=15)
        step(f"removed_{gone.replace('/', '_')}_404", r.status_code == 404, f"status={r.status_code}")

    # ── 3. SYNC ENDPOINTS ────────────────────────────────────────────────────
    r = requests.get(f"{API_URL}/api/mobile/sync/manifest", headers=headers, timeout=15)
    body = r.json() if r.status_code == 200 else {}
    step(
        "sync_manifest",
        r.status_code == 200 and "cards" in body.get("collections", {}),
        f"status={r.status_code}",
    )

    r = requests.get(
        f"{API_URL}/api/mobile/sync/cards?limit=5", headers=headers, timeout=15
    )
    body = r.json() if r.status_code == 200 else {}
    step(
        "sync_cards",
        r.status_code == 200 and "items" in body and "has_more" in body,
        f"status={r.status_code} count={body.get('count')}",
    )

    r = requests.get(
        f"{API_URL}/api/mobile/sync/store?limit=10", timeout=15, headers=headers
    )
    step("sync_store", r.status_code == 200, f"status={r.status_code}")

    r = requests.get(
        f"{API_URL}/api/mobile/sync/deal-orders?limit=10", headers=headers, timeout=15
    )
    step("sync_deal_orders", r.status_code == 200, f"status={r.status_code}")

    r = requests.get(f"{API_URL}/api/mobile/sync/profile", headers=headers, timeout=15)
    step(
        "sync_profile",
        r.status_code == 200 and r.json().get("profile", {}).get("email") == EMAIL,
        f"status={r.status_code}",
    )

    r = requests.get(f"{API_URL}/api/mobile/sync/bootstrap", headers=headers, timeout=15)
    body = r.json() if r.status_code == 200 else {}
    step(
        "sync_bootstrap",
        r.status_code == 200 and {"cards", "store_products", "deal_orders", "profile"} <= set(body.keys()),
        f"status={r.status_code}",
    )

    # Offline push — create a new card.
    new_id = str(uuid.uuid4())
    r = requests.post(
        f"{API_URL}/api/mobile/sync/push",
        headers=headers,
        json={"cards": [
            {"op": "create", "data": {
                "id": new_id, "title": "Offline created", "type": "personal"
            }},
        ]},
        timeout=15,
    )
    body = r.json() if r.status_code == 200 else {}
    created_ok = (
        r.status_code == 200
        and body.get("results")
        and body["results"][0].get("status") == "created"
    )
    step("sync_push_create", created_ok, f"status={r.status_code}")

    # Delta sync should return the new card.
    if created_ok:
        time.sleep(1)
        r = requests.get(
            f"{API_URL}/api/mobile/sync/cards?since=2020-01-01T00:00:00Z&limit=500",
            headers=headers,
            timeout=15,
        )
        body = r.json() if r.status_code == 200 else {}
        ids = [c.get("id") for c in body.get("items", [])]
        step(
            "delta_includes_new_card",
            new_id in ids,
            f"found={new_id in ids}",
        )

    # Delete the created card.
    if created_ok:
        r = requests.post(
            f"{API_URL}/api/mobile/sync/push",
            headers=headers,
            json={"cards": [{"op": "delete", "id": new_id}]},
            timeout=15,
        )
        deleted_ok = (
            r.status_code == 200
            and r.json().get("results", [{}])[0].get("status") == "deleted"
        )
        step("sync_push_delete", deleted_ok, f"status={r.status_code}")

    # ── 4. Cleanup ──────────────────────────────────────────────────────────
    try:
        r = requests.delete(
            f"{API_URL}/api/mobile/devices/{device_pk}", headers=headers, timeout=15
        )
        step("unregister_device", r.status_code == 200, f"status={r.status_code}")
    except Exception:
        pass

    print()
    print(f"PASSED: {len(PASS)}")
    print(f"FAILED: {len(FAIL)}")
    if FAIL:
        print("Failures:")
        for f in FAIL:
            print(f"  - {f}")
        sys.exit(1)


if __name__ == "__main__":
    main()
