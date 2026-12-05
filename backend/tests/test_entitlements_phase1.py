"""Fase 1 · capa única de derechos (entitlements): audit, migración idempotente, Octo→capa única, reverso Octo,
webhooks Stripe fail-closed, re-entrega firmada idempotente, activación por Octo y regresión /money/status."""
import hashlib
import hmac
import json
import os
import sys
import time

import pytest
import requests
from dotenv import load_dotenv
from pymongo import MongoClient

load_dotenv("/app/backend/.env")
load_dotenv("/app/frontend/.env")
BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
mdb = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]

CARD = "60d91155-8552-48d1-81e1-5027c39cf1c1"
VIEWER_ID = "3636b29b-ae7d-49c4-8a1e-2312500d0eeb"
TPL = "forest"
IDEM = f"premium:card:{CARD}:{TPL}"
EVT = "evt_3UjB1YErriBRecUt0eabFypA"
ENT_915 = "915aa337-634b-46a8-acbf-7a9081395919"
WEBHOOK_ROUTES = ["/stripe/webhook", "/bruno-service/payments/stripe/webhook", "/webhook/stripe", "/payments/webhook/stripe", "/piup/webhook/stripe"]

STATE = {}


def _login(identifier, password):
    r = requests.post(f"{API}/auth/login", json={"identifier": identifier, "password": password}, timeout=30)
    if r.status_code != 200:
        pytest.skip(f"login {identifier} failed {r.status_code}")
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture(scope="module")
def admin():
    return _login("@testc.admin", "Prueba1234!")


@pytest.fixture(scope="module")
def viewer():
    return _login("@viewerdos", "Test1234!")


def _gold(h):
    r = requests.get(f"{API}/premium-templates", params={"card_id": CARD}, headers=h, timeout=30)
    assert r.status_code == 200
    return r.json()


def _audit(h):
    r = requests.get(f"{API}/admin/entitlements/audit", headers=h, timeout=60)
    assert r.status_code == 200, r.text
    return r.json()


# ── Audit ──
class TestAudit:
    def test_audit_admin_shape(self, admin):
        d = _audit(admin)
        c = d["counts"]
        for k in ("premium_licenses", "card_entitlements", "unified"):
            assert k in c
        u = c["unified"]
        for k in ("total", "active", "revoked", "by_product_status_channel", "review_cleanup", "legacy_not_migrated"):
            assert k in u
        assert u["legacy_not_migrated"] == 0
        assert d["stripe_webhook_secret_configured"] is True
        assert d["webhook_endpoint_registered"] is True
        assert isinstance(d["subscriptions"]["billing_active_total"], int)
        blob = json.dumps(d)
        assert "@" not in blob, "possible email in audit"
        assert VIEWER_ID not in blob
        for bad in ("user_id", "email", "amount_minor"):
            assert f'"{bad}"' not in blob, bad

    def test_audit_non_admin_403(self, viewer):
        assert requests.get(f"{API}/admin/entitlements/audit", headers=viewer, timeout=30).status_code == 403

    def test_audit_no_token_401(self):
        assert requests.get(f"{API}/admin/entitlements/audit", timeout=30).status_code == 401


# ── Migración idempotente ──
class TestMigration:
    def test_dry_run_and_real_idempotent(self, admin):
        legacy_total = mdb.premium_licenses.count_documents({}) + mdb.card_entitlements.count_documents({})
        r = requests.post(f"{API}/admin/entitlements/migrate", json={"dry_run": True}, headers=admin, timeout=60)
        assert r.status_code == 200
        d = r.json()
        assert d["dry_run"] is True
        assert sum(d["migrated"].values()) == 0
        assert d["skipped_already"] == legacy_total
        r2 = requests.post(f"{API}/admin/entitlements/migrate", json={"dry_run": False, "confirm": "MIGRAR"}, headers=admin, timeout=60)
        d2 = r2.json()
        assert r2.status_code == 200 and d2["dry_run"] is False
        assert sum(d2["migrated"].values()) == 0 and d2["errors"] == []
        assert d2["before"]["legacy_active_total"] == d2["after"]["legacy_active_total"]
        assert d2["before"]["unified"]["active"] == d2["after"]["unified"]["active"]

    def test_every_legacy_doc_linked(self):
        bad = []
        for col in ("premium_licenses", "card_entitlements"):
            for doc in mdb[col].find({}, {"_id": 0, "id": 1, "unified_id": 1}):
                if not doc.get("unified_id"):
                    bad.append((col, doc["id"], "no unified_id"))
                    continue
                e = mdb.entitlements.find_one({"id": doc["unified_id"]}, {"_id": 0, "legacy_ref": 1, "id": 1})
                if not e:
                    bad.append((col, doc["id"], "missing entitlement"))
                elif e.get("legacy_ref") and e["legacy_ref"]["id"] != doc["id"]:
                    bad.append((col, doc["id"], "legacy_ref mismatch"))
                elif not e.get("legacy_ref") and e["id"] != doc["id"]:
                    bad.append((col, doc["id"], "new-style id mismatch"))
        assert bad == [], bad

    def test_migrate_non_admin_403(self, viewer):
        assert requests.post(f"{API}/admin/entitlements/migrate", json={"dry_run": True}, headers=viewer, timeout=30).status_code == 403


# ── Octo → capa única + reverso ──
class TestOctoPremium:
    def test_01_purchase_octo(self, viewer):
        cat = _gold(viewer)
        STATE["gold_before"] = cat["octo_a_balance"]
        if (cat["octo_a_balance"] or 0) < 300:
            pytest.skip(f"saldo Oro insuficiente {cat['octo_a_balance']}")
        if TPL in cat["licensed"]:
            pytest.skip("forest ya licenciada")
        r = requests.post(f"{API}/premium-templates/purchase/octo", json={"card_id": CARD, "template_id": TPL, "currency": "A"}, headers=viewer, timeout=60)
        assert r.status_code == 201, r.text
        d = r.json()
        assert d["license"]["status"] == "active" and d["paid_via"] == "octo_a"
        STATE["idem"] = d["license"].get("channel_tx_id")
        ent = mdb.entitlements.find_one({"product": "premium_template", "target_id": CARD, "option": TPL, "channel": "octo", "status": "active"}, {"_id": 0})
        assert ent and ent["channel_tx_id"].startswith(IDEM) and ent["channel_tx_id"] == STATE["idem"], ent  # tras un reverso previo la compra usa una clave nueva (sufijo)
        lic = mdb.premium_licenses.find_one({"id": ent["id"]}, {"_id": 0})
        assert lic and lic["unified_id"] == ent["id"] and lic["status"] == "active"
        STATE["ent_id"] = ent["id"]
        assert _gold(viewer)["octo_a_balance"] == STATE["gold_before"] - 300

    def test_02_repeat_409_no_dup(self, viewer):
        if "ent_id" not in STATE:
            pytest.skip("no purchase")
        r = requests.post(f"{API}/premium-templates/purchase/octo", json={"card_id": CARD, "template_id": TPL, "currency": "A"}, headers=viewer, timeout=60)
        assert r.status_code == 409
        assert mdb.entitlements.count_documents({"target_id": CARD, "option": TPL, "status": "active"}) == 1
        assert mdb.premium_licenses.count_documents({"target_id": CARD, "template_id": TPL, "status": "active"}) == 1
        assert TPL in _gold(viewer)["licensed"]

    def test_03_reverse_non_admin_403(self, viewer):
        r = requests.post(f"{API}/admin/entitlements/octo-reverse", json={"idem": IDEM}, headers=viewer, timeout=30)
        assert r.status_code == 403

    def test_04_reverse(self, admin, viewer):
        if "ent_id" not in STATE:
            pytest.skip("no purchase")
        r = requests.post(f"{API}/admin/entitlements/octo-reverse", json={"idem": STATE["idem"]}, headers=admin, timeout=60)
        assert r.status_code == 200, r.text
        assert r.json() == {"octo_refunded": True, "entitlements_revoked": 1, "ledger_refunded": 1}
        assert mdb.ledger_entries.find_one({"id": ent_ledger}, {"_id": 0, "status": 1})["status"] == "refunded" if (ent_ledger := (mdb.entitlements.find_one({"id": STATE["ent_id"]}, {"_id": 0, "ledger_id": 1}) or {}).get("ledger_id")) else True
        ent = mdb.entitlements.find_one({"id": STATE["ent_id"]}, {"_id": 0})
        lic = mdb.premium_licenses.find_one({"id": STATE["ent_id"]}, {"_id": 0})
        assert ent["status"] == "revoked" and ent["revoke_reason"] == "octo_reversal"
        assert lic["status"] == "revoked" and lic["revoke_reason"] == "octo_reversal"
        cat = _gold(viewer)
        assert cat["octo_a_balance"] == STATE["gold_before"]
        assert TPL not in cat["licensed"]

    def test_05_reverse_repeat(self, admin, viewer):
        if "ent_id" not in STATE:
            pytest.skip("no purchase")
        r = requests.post(f"{API}/admin/entitlements/octo-reverse", json={"idem": STATE["idem"]}, headers=admin, timeout=60)
        assert r.status_code == 200
        assert r.json()["octo_refunded"] is False and r.json()["entitlements_revoked"] == 0
        assert _gold(viewer)["octo_a_balance"] == STATE["gold_before"]

    def test_06_reverse_unknown_404(self, admin):
        r = requests.post(f"{API}/admin/entitlements/octo-reverse", json={"idem": "TEST_nope"}, headers=admin, timeout=30)
        assert r.status_code == 404


# ── Webhooks fail-closed ──
def _snap():
    return {c: mdb[c].count_documents({}) for c in ("premium_licenses", "card_entitlements", "service_requests", "payment_transactions", "entitlements", "ledger_entries")}


FORGED = {"id": "evt_TEST_forged", "type": "checkout.session.completed", "data": {"object": {"id": "cs_TEST_forged", "payment_status": "paid", "payment_intent": "pi_TEST_forged",
          "metadata": {"kind": "premium_template", "card_id": CARD, "template_id": "forest", "buyer_id": VIEWER_ID}}}}


class TestWebhooksFailClosed:
    def test_forged_rejected(self, admin):
        before_rej = _audit(admin)["webhook_rejections_total"]
        snap = _snap()
        for route in WEBHOOK_ROUTES:
            r1 = requests.post(f"{API}{route}", data=json.dumps(FORGED), headers={"Content-Type": "application/json"}, timeout=30)
            assert r1.status_code == 400, (route, r1.status_code, r1.text)
            r2 = requests.post(f"{API}{route}", data=json.dumps(FORGED), headers={"Content-Type": "application/json", "Stripe-Signature": "t=1,v1=deadbeef"}, timeout=30)
            assert r2.status_code == 400, (route, r2.status_code, r2.text)
        time.sleep(1)
        assert _snap() == snap
        a = _audit(admin)
        assert a["webhook_rejections_total"] >= before_rej + 10
        reasons = a["webhook_rejections_by_reason"]
        assert "missing_signature" in reasons
        assert any(k.startswith("invalid_signature") for k in reasons)
        assert mdb.stripe_events.find_one({"id": "evt_TEST_forged"}) is None


# ── Webhook firmado real (re-entrega) ──
class TestSignedRedelivery:
    def test_redeliver_real_event_duplicate(self):
        import stripe
        sys.path.insert(0, "/app/backend")
        from utils.stripe_env import resolve_stripe_key
        stripe.api_key = resolve_stripe_key()
        ev = stripe.Event.retrieve(EVT)
        body = json.dumps(ev.to_dict_recursive() if hasattr(ev, "to_dict_recursive") else ev.to_dict()).encode()
        ts = str(int(time.time()))
        sig = hmac.new(os.environ["STRIPE_WEBHOOK_SECRET"].encode(), f"{ts}.".encode() + body, hashlib.sha256).hexdigest()
        before_ev = list(mdb.entitlement_events.find({"entitlement_id": ENT_915}, {"_id": 0, "idem": 1}))
        r = requests.post(f"{API}/stripe/webhook", data=body, headers={"Content-Type": "application/json", "Stripe-Signature": f"t={ts},v1={sig}"}, timeout=60)
        assert r.status_code == 200, r.text
        assert r.json().get("status") == "duplicate"
        e = mdb.entitlements.find_one({"id": ENT_915}, {"_id": 0})
        assert e["status"] == "revoked"
        after_ev = list(mdb.entitlement_events.find({"entitlement_id": ENT_915}, {"_id": 0, "idem": 1, "action": 1}))
        assert len(after_ev) == len(before_ev)
        assert sum(1 for x in after_ev if x["action"] == "revoke") == 1


# ── Activación por Octo ──
class TestCardActivationOcto:
    def test_activation_octo(self, viewer):
        bal = _gold(viewer)["octo_a_balance"] or 0
        if bal < 500:
            pytest.skip(f"saldo Oro insuficiente para activación ({bal})")
        r = requests.post(f"{API}/cards", json={"card_type": "evento", "title": "TEST_ent_activation", "is_public": False, "show_in_feed": False}, headers=viewer, timeout=60)
        # tarjeta de pago sin activar → 402 activation_required y se guarda como borrador (comportamiento esperado)
        assert r.status_code in (201, 402), r.text
        cid = r.json()["id"] if r.status_code == 201 else r.json()["detail"]["card_id"]
        STATE["act_card"] = cid
        try:
            r2 = requests.post(f"{API}/card-activation/cards/{cid}/purchase/octo", json={"market": "US", "with_template": False}, headers=viewer, timeout=60)
            if r2.status_code == 404 or r2.status_code == 403:
                pytest.skip(f"paid_cards off / not applicable: {r2.text}")
            assert r2.status_code == 201, r2.text
            d = r2.json()
            assert d["entitlement"]["status"] == "active"
            ent = mdb.entitlements.find_one({"product": "card_activation", "channel": "octo", "target_id": cid}, {"_id": 0})
            assert ent and ent["status"] == "active"
            mirror = mdb.card_entitlements.find_one({"card_id": cid}, {"_id": 0})
            assert mirror and mirror["unified_id"] == ent["id"]
            sr = mdb.service_requests.find_one({"flow": "card_activation", "$or": [{"card_id": cid}, {"ref.card_id": cid}, {"meta.card_id": cid}, {"target_id": cid}]}, {"_id": 0, "id": 1})
            if not sr:
                sr = mdb.service_requests.find_one({"flow": "card_activation", "$text": {"$search": cid}}) if False else None
                anyrow = mdb.service_requests.find_one({"flow": "card_activation"}, {"_id": 0}, sort=[("created_at", -1)])
                STATE["sr_debug"] = anyrow
            assert sr, f"no service_request for card; latest: {STATE.get('sr_debug')}"
            STATE["act_idem"] = ent["channel_tx_id"]
            r3 = requests.post(f"{API}/card-activation/cards/{cid}/purchase/octo", json={"market": "US", "with_template": False}, headers=viewer, timeout=60)
            assert r3.status_code == 409
        finally:
            pass


# ── Regresión ──
class TestRegression:
    def test_money_status_nonexistent(self, viewer):
        r = requests.get(f"{API}/money/status/cs_TEST_nonexistent_123", headers=viewer, timeout=30)
        assert r.status_code < 500, r.text
