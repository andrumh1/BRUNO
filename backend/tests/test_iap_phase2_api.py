# Fase 2 tiendas (Apple/Google IAP) fail-closed + reembolso parcial Stripe revoca derecho + regresión web Stripe — vía URL pública
import os, json, time, hmac, hashlib, asyncio
import pytest, requests
from dotenv import dotenv_values
from motor.motor_asyncio import AsyncIOMotorClient

FE = dotenv_values('/app/frontend/.env'); BE = dotenv_values('/app/backend/.env')
BASE_URL = FE['REACT_APP_BACKEND_URL'].rstrip('/')
API = f"{BASE_URL}/api"
SECRET = BE['STRIPE_WEBHOOK_SECRET']
ENT_ID = "c7460108-e109-485f-bde1-c1bd66dc716b"
LEDGER_ID = "20d6203e-c81e-4310-9422-13b9d530da29"


def _db_run(coro_fn):
    async def run():
        cli = AsyncIOMotorClient(BE['MONGO_URL'])
        try:
            return await coro_fn(cli[BE['DB_NAME']])
        finally:
            cli.close()
    return asyncio.run(run())


def _login(ident, pw):
    r = requests.post(f"{API}/auth/login", json={"identifier": ident, "password": pw}, timeout=30)
    if r.status_code != 200:
        pytest.skip(f"login {ident} failed {r.status_code} {r.text[:200]}")
    return r.json()["access_token"]


@pytest.fixture(scope="module")
def admin_h():
    return {"Authorization": f"Bearer {_login('@testc.admin', 'Prueba1234!')}"}


@pytest.fixture(scope="module")
def user_h():
    return {"Authorization": f"Bearer {_login('@viewerdos', 'Test1234!')}"}


# A) flag OFF → 404 feature_off ; sin token → 401/403
USER_ROUTES = [("get", "/iap/catalog", None), ("get", "/iap/entitlements", None),
               ("post", "/iap/apple/verify", {"product": "premium_template", "card_id": "x", "option": "neon", "signed_transaction": "a" * 30}),
               ("post", "/iap/google/verify", {"product": "premium_template", "card_id": "x", "option": "neon", "product_id": "bruno.template.premium", "purchase_token": "t" * 20}),
               ("post", "/iap/restore", {"platform": "ios"})]


@pytest.mark.parametrize("m,path,body", USER_ROUTES)
def test_flag_off_feature_off(user_h, m, path, body):
    r = getattr(requests, m)(f"{API}{path}", headers=user_h, json=body, timeout=30)
    assert r.status_code == 404, r.text
    assert r.json()["detail"]["code"] == "feature_off"


@pytest.mark.parametrize("m,path,body", USER_ROUTES)
def test_no_token(m, path, body):
    r = getattr(requests, m)(f"{API}{path}", json=body, timeout=30)
    assert r.status_code in (401, 403), r.text


# B) notificaciones fail-closed
def test_apple_notification_503_and_rejection_logged():
    before = _db_run(lambda db: db.webhook_rejections.count_documents({"route": "/api/iap/apple/notifications", "reason": "store_not_configured"}))
    nb = _db_run(lambda db: db.store_notifications.count_documents({}))
    r = requests.post(f"{API}/iap/apple/notifications", json={"signedPayload": "a.b.c"}, timeout=30)
    assert r.status_code == 503, r.text
    after = _db_run(lambda db: db.webhook_rejections.count_documents({"route": "/api/iap/apple/notifications", "reason": "store_not_configured"}))
    assert after == before + 1
    assert _db_run(lambda db: db.store_notifications.count_documents({})) == nb


def test_google_rtdn_503_and_rejection_logged():
    before = _db_run(lambda db: db.webhook_rejections.count_documents({"route": "/api/iap/google/rtdn", "reason": "store_not_configured"}))
    env = {"message": {"data": "e30=", "messageId": "TEST_1"}, "subscription": "projects/x/subscriptions/y"}
    r = requests.post(f"{API}/iap/google/rtdn", json=env, headers={"Authorization": "Bearer forged"}, timeout=30)
    assert r.status_code == 503, r.text
    after = _db_run(lambda db: db.webhook_rejections.count_documents({"route": "/api/iap/google/rtdn", "reason": "store_not_configured"}))
    assert after == before + 1


@pytest.mark.parametrize("path", ["/iap/apple/notifications", "/iap/google/rtdn"])
def test_notification_get_405(path):
    assert requests.get(f"{API}{path}", timeout=30).status_code == 405


# C) admin
def test_admin_status_user_403(user_h):
    assert requests.get(f"{API}/iap/admin/status", headers=user_h, timeout=30).status_code == 403


def test_admin_status(admin_h):
    r = requests.get(f"{API}/iap/admin/status", headers=admin_h, timeout=30)
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["flag"] == "native_store_billing" and d["enabled"] is False
    assert d["apple"]["configured"] is False and d["apple"]["root_certs"] >= 2
    assert d["google"]["configured"] is False and d["google"]["rtdn_configured"] is False
    for k in ("transactions", "notifications", "rejections"):
        assert k in d
    assert d["rejections"].get("store_not_configured", 0) >= 1


@pytest.mark.parametrize("path", ["/iap/admin/apple/test-notification", "/iap/admin/google/reconcile-voided"])
def test_admin_store_actions_503(admin_h, user_h, path):
    assert requests.post(f"{API}{path}", headers=user_h, timeout=30).status_code == 403
    r = requests.post(f"{API}{path}", headers=admin_h, timeout=30)
    assert r.status_code == 503, r.text
    assert r.json()["detail"]["code"] == "store_not_configured"


def test_entitlements_audit_has_stores_no_pii(admin_h):
    r = requests.get(f"{API}/admin/entitlements/audit", headers=admin_h, timeout=60)
    assert r.status_code == 200, r.text
    assert r.json()["stores"]["enabled"] is False
    txt = r.text
    assert "@" not in txt
    assert "3636b29b-ae7d-49c4-8a1e-2312500d0eeb" not in txt
    assert requests.get(f"{API}/admin/entitlements/audit", headers={}, timeout=30).status_code in (401, 403)


# D) features
def test_features_lists_flag_off(admin_h):
    r = requests.get(f"{API}/features", headers=admin_h, timeout=30)
    assert r.status_code == 200, r.text
    assert "native_store_billing" in r.text
    s = json.dumps(r.json())
    assert '"native_store_billing"' in s


# E) reembolso parcial Stripe
def _signed(body: str, secret=SECRET):
    ts = int(time.time())
    sig = hmac.new(secret.encode(), f"{ts}.{body}".encode(), hashlib.sha256).hexdigest()
    return {"Stripe-Signature": f"t={ts},v1={sig}", "Content-Type": "application/json"}


EVENT = {"id": "evt_qa_partial_refund_002", "object": "event", "type": "charge.refunded", "created": int(time.time()), "livemode": False,
         "data": {"object": {"id": "ch_test_qa_partial_02", "object": "charge", "payment_intent": "pi_qa_rkjOhLOt", "amount": 300, "amount_refunded": 120,
                             "refunds": {"object": "list", "data": [{"id": "re_qa_partial_002", "object": "refund", "amount": 120, "status": "succeeded"}]}}}}


def test_partial_refund_revokes_and_is_idempotent():
    body = json.dumps(EVENT)
    r = requests.post(f"{API}/stripe/webhook", data=body, headers=_signed(body), timeout=30)
    assert r.status_code == 200, r.text
    assert r.json().get("status") in ("ok", "duplicate"), r.text
    first_status = r.json().get("status")

    async def q(db):
        return (await db.entitlements.find_one({"id": ENT_ID}, {"_id": 0}), await db.premium_licenses.find_one({"unified_id": ENT_ID}, {"_id": 0}),
                await db.ledger_entries.find_one({"id": LEDGER_ID}, {"_id": 0}), await db.entitlement_events.count_documents({"entitlement_id": ENT_ID, "action": "revoke"}))
    ent, lic, led, nrev = _db_run(q)
    assert ent["status"] == "revoked" and ent["revoke_reason"] == "refund"
    assert ent["revoke_ref"]["partial"] is True and ent["revoke_ref"]["amount_refunded"] == 120
    assert lic["status"] == "revoked"
    assert led["status"] == "partially_refunded" and led["refunded_minor"] == 120
    assert nrev == 1
    print("first delivery status:", first_status)

    r2 = requests.post(f"{API}/stripe/webhook", data=body, headers=_signed(body), timeout=30)
    assert r2.status_code == 200 and r2.json().get("status") == "duplicate", r2.text
    assert _db_run(q)[3] == 1


def test_forged_webhook_400():
    body = json.dumps({**EVENT, "id": "evt_TEST_forged_x"})
    assert requests.post(f"{API}/stripe/webhook", data=body, headers={"Content-Type": "application/json"}, timeout=30).status_code == 400
    assert requests.post(f"{API}/stripe/webhook", data=body, headers=_signed(body, "whsec_wrong"), timeout=30).status_code == 400


# G) regresión web Stripe
def test_premium_templates_catalog(user_h):
    r = requests.get(f"{API}/premium-templates", params={"card_id": "60d91155-8552-48d1-81e1-5027c39cf1c1"}, headers=user_h, timeout=30)
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["items"]
    assert d.get("price_usd") == 3 and d.get("price_octo_a") == 300, {k: v for k, v in d.items() if k != "items"}


def test_card_activation_catalog(user_h):
    r = requests.get(f"{API}/card-activation/catalog", headers=user_h, timeout=30)
    assert r.status_code == 200, r.text


def test_money_checkout_premium_template_returns_stripe_url(user_h):
    card = "60d91155-8552-48d1-81e1-5027c39cf1c1"
    items = requests.get(f"{API}/premium-templates", params={"card_id": card}, headers=user_h, timeout=30).json()["items"]
    free = [i for i in items if not (i.get("owned") or i.get("licensed") or i.get("unlocked"))]
    if not free:
        pytest.skip("all premium templates already licensed for this card")
    r = requests.post(f"{API}/money/checkout", headers=user_h, json={"kind": "premium_template", "ref_id": card, "option": free[0]["id"], "origin_url": BASE_URL}, timeout=60)
    assert r.status_code == 200, r.text
    url = r.json().get("checkout_url") or r.json().get("url") or ""
    lid = r.json().get("ledger_id")
    if lid:  # limpiar SOLO el asiento iniciado que creó esta prueba (el pago no se completa)
        _db_run(lambda db: db.ledger_entries.delete_one({"id": lid, "status": "initiated"}))
    assert "stripe.com" in url, r.text
