"""Fase 2 · Tiendas (Apple IAP / Google Play) → capa única de derechos. Flag `native_store_billing` apagado por defecto.
Parte A (servidor real, flag OFF): feature_off, notificaciones fail-closed (503 sin configuración), admin status/audit.
Parte B (in-process, verificadores de tienda simulados): concesión idempotente, una transacción = una cuenta, reclamo inválido,
REFUND/REVOKE/REFUND_REVERSED de Apple, verify/consume/pending/canceled de Google, RTDN OIDC + voided, restaurar compras."""
import asyncio
import os
import uuid

import pytest
import requests
from dotenv import load_dotenv
from pymongo import MongoClient

load_dotenv("/app/backend/.env")
load_dotenv("/app/frontend/.env")
BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
mdb = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]

VIEWER_ID = "3636b29b-ae7d-49c4-8a1e-2312500d0eeb"
ADMIN_ID = "0e7e9bad-3764-4a66-ae44-e2e6b999e29e"
TAG = f"qa_store_{uuid.uuid4().hex[:6]}"


def _login(identifier, password):
    r = requests.post(f"{API}/auth/login", json={"identifier": identifier, "password": password}, timeout=30)
    if r.status_code != 200:
        pytest.skip(f"login {identifier} failed {r.status_code}")
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


# ───────────────────────── Parte A · servidor real (flag OFF, tiendas sin configurar) ─────────────────────────
class TestFlagOffRealServer:
    def test_catalog_feature_off(self):
        h = _login("@viewerdos", "Test1234!")
        r = requests.get(f"{API}/iap/catalog", headers=h, timeout=30)
        assert r.status_code == 404 and r.json()["detail"]["code"] == "feature_off"
        r = requests.post(f"{API}/iap/apple/verify", headers=h, json={"product": "premium_template", "card_id": "x", "option": "forest", "signed_transaction": "a.b.c" * 10}, timeout=30)
        assert r.status_code == 404 and r.json()["detail"]["code"] == "feature_off"

    def test_apple_notifications_fail_closed(self):
        before = mdb.webhook_rejections.count_documents({"route": "/api/iap/apple/notifications"})
        r = requests.post(f"{API}/iap/apple/notifications", json={"signedPayload": "eyJ.forged.sig"}, timeout=30)
        assert r.status_code == 503, r.text
        assert mdb.webhook_rejections.count_documents({"route": "/api/iap/apple/notifications"}) == before + 1
        assert mdb.store_notifications.count_documents({"platform": "ios"}) == 0

    def test_google_rtdn_fail_closed(self):
        r = requests.post(f"{API}/iap/google/rtdn", json={"message": {"messageId": "1", "data": "e30="}}, timeout=30)
        assert r.status_code == 503, r.text

    def test_admin_status_and_audit(self):
        viewer = _login("@viewerdos", "Test1234!")
        assert requests.get(f"{API}/iap/admin/status", headers=viewer, timeout=30).status_code == 403
        admin = _login("@testc.admin", "Prueba1234!")
        d = requests.get(f"{API}/iap/admin/status", headers=admin, timeout=30).json()
        assert d["enabled"] is False and d["apple"]["configured"] is False and d["google"]["configured"] is False
        assert d["apple"]["root_certs"] >= 2
        a = requests.get(f"{API}/admin/entitlements/audit", headers=admin, timeout=60).json()
        assert a["stores"]["flag"] == "native_store_billing" and a["stores"]["enabled"] is False

    def test_features_lists_flag_off(self):
        admin = _login("@testc.admin", "Prueba1234!")
        r = requests.get(f"{API}/features", headers=admin, timeout=30)
        assert r.status_code == 200
        blob = r.text
        assert "native_store_billing" in blob


# ───────────────────────── Parte B · in-process con tiendas simuladas ─────────────────────────
def _mk_card(user_id, card_type, title):
    cid = str(uuid.uuid4())
    mdb.cards.insert_one({"id": cid, "user_id": user_id, "title": title, "card_type": card_type, "is_public": False, "is_draft": True, "qa_tag": TAG, "card_design": {"preset": "classic"}, "created_at": "2026-12-05T00:00:00+00:00"})
    return cid


async def _flow():
    import sys
    sys.path.insert(0, "/app/backend")
    from fastapi import FastAPI
    from httpx import ASGITransport, AsyncClient
    from models.user import User
    from routers.store_billing import router
    from services import store_apple as APPLE, store_google as GOOGLE
    from utils import features as FEAT
    from utils.database import db
    from utils.security import get_current_user

    app = FastAPI()
    app.include_router(router, prefix="/api")
    viewer = User(**(await db.users.find_one({"id": VIEWER_ID}, {"_id": 0})))
    admin = User(**(await db.users.find_one({"id": ADMIN_ID}, {"_id": 0})))
    who = {"u": viewer}
    app.dependency_overrides[get_current_user] = lambda: who["u"]

    # flag ON solo en memoria (la base de datos sigue con el flag apagado)
    orig_is_on = FEAT.is_on

    async def is_on(key):
        return True if key == "native_store_billing" else await orig_is_on(key)
    FEAT.is_on = is_on

    # ── tiendas simuladas ──
    TX = {}  # jws → tx dict (estado "actual" según Apple)
    PUR = {}  # token → ProductPurchase dict
    consumed = []
    APPLE.configured = lambda: True
    APPLE.verify_transaction = lambda jws: dict(TX[jws]) if jws in TX else (_ for _ in ()).throw(ValueError("invalid_transaction:bad"))
    NOTES = {}
    APPLE.verify_notification = lambda sp: dict(NOTES[sp]) if sp in NOTES else (_ for _ in ()).throw(ValueError("invalid_notification:bad"))

    async def tx_info(tx_id):
        for t in TX.values():
            if t["tx_id"] == tx_id:
                return dict(t)
        raise ValueError("transaction_info_failed:404")
    APPLE.transaction_info = tx_info
    GOOGLE.configured = lambda: True
    GOOGLE.rtdn_configured = lambda: True
    GOOGLE.package = lambda: "com.brunocard.app"

    async def gp(pid, tok):
        if tok not in PUR:
            raise RuntimeError("404 purchase not found")
        return dict(PUR[tok])
    GOOGLE.get_product_purchase = gp

    async def consume(pid, tok):
        consumed.append(tok)
    GOOGLE.consume = consume
    GOOGLE.verify_pubsub_oidc = lambda auth: {"email": "push@x"} if auth == "Bearer good" else (_ for _ in ()).throw(ValueError("invalid_oidc"))

    def apple_tx(tx_id, product="bruno.template.premium", **kw):
        return {"tx_id": tx_id, "original_tx_id": tx_id, "bundle_id": "com.brunocard.app", "product_id": product, "type": "Consumable", "environment": "Sandbox", "quantity": 1, "revoked": False, "account_token": None, **kw}

    P1, P2, P3 = (_mk_card(VIEWER_ID, "personal", f"P{i} {TAG}") for i in (1, 2, 3))
    A1 = _mk_card(VIEWER_ID, "evento", f"A1 {TAG}")
    TX["jws1.xxxxxxxxxxxxxxxxxxxxxxxx.sig"], TX["jws3.xxxxxxxxxxxxxxxxxxxxxxxx.sig"], TX["jws4.xxxxxxxxxxxxxxxxxxxxxxxx.sig"], TX["jws5.xxxxxxxxxxxxxxxxxxxxxxxx.sig"] = apple_tx("2000000900000001"), apple_tx("2000000900000003"), apple_tx("2000000900000004"), apple_tx("2000000900000005")
    TX["jws_nc.xxxxxxxxxxxxxxxxxxxxxxxx.sig"] = apple_tx("2000000900000009", type="Non-Consumable")
    TX["jws_other.xxxxxxxxxxxxxxxxxxxxxxxx.sig"] = apple_tx("2000000900000010", account_token=ADMIN_ID)
    R = {}

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://t") as c:
        # 1 catálogo
        r = await c.get("/api/iap/catalog")
        assert r.status_code == 200, r.text
        items = {i["product"]: i for i in r.json()["items"]}
        assert items["premium_template"]["ios_product_id"] == "bruno.template.premium" and items["card_activation"]["android_product_id"] == "bruno.activation.cardtype"
        assert items["premium_template"]["price_usd_minor"] == 300 and items["card_activation"]["price_usd_minor"] == 500
        R["catalog"] = "ok"

        # 2 Apple → plantilla premium concedida por la capa única
        body = {"product": "premium_template", "card_id": P1, "option": "forest", "signed_transaction": "jws1.xxxxxxxxxxxxxxxxxxxxxxxx.sig"}
        r = await c.post("/api/iap/apple/verify", json=body)
        assert r.status_code == 201 and r.json()["status"] == "granted", r.text
        ent = await db.entitlements.find_one({"channel": "apple_iap", "channel_tx_id": "2000000900000001"}, {"_id": 0})
        assert ent and ent["status"] == "active" and ent["product"] == "premium_template" and ent["target_id"] == P1 and ent["option"] == "forest" and ent["user_id"] == VIEWER_ID
        lic = await db.premium_licenses.find_one({"unified_id": ent["id"]}, {"_id": 0})
        assert lic and lic["status"] == "active" and lic["paid_via"] == "apple_iap"
        led = await db.ledger_entries.find_one({"id": ent["ledger_id"]}, {"_id": 0})
        assert led and led["status"] == "paid" and led["paid_via"] == "apple_iap" and led["total_minor"] == 300 and led["payment_intent"] == "apple:2000000900000001"
        R["apple_grant"] = ent["id"]

        # 3 misma transacción otra vez → sin duplicar
        r = await c.post("/api/iap/apple/verify", json=body)
        assert r.status_code == 201 and r.json()["status"] == "already_processed", r.text
        assert await db.entitlements.count_documents({"channel": "apple_iap", "channel_tx_id": "2000000900000001"}) == 1
        assert await db.ledger_entries.count_documents({"payment_intent": "apple:2000000900000001"}) == 1
        R["apple_idempotent"] = "ok"

        # 4 otra cuenta con la misma transacción → 409
        who["u"] = admin
        r = await c.post("/api/iap/apple/verify", json=body)
        assert r.status_code == 409 and r.json()["detail"]["code"] == "tx_other_account", r.text
        who["u"] = viewer
        # appAccountToken de otra cuenta → 409
        r = await c.post("/api/iap/apple/verify", json={**body, "card_id": P2, "signed_transaction": "jws_other.xxxxxxxxxxxxxxxxxxxxxxxx.sig"})
        assert r.status_code == 409 and r.json()["detail"]["code"] == "tx_other_account"
        R["apple_other_account"] = "ok"

        # 5 JWS inválido / no consumible / producto que no coincide
        r = await c.post("/api/iap/apple/verify", json={**body, "signed_transaction": "forged.jws.value" + "x" * 20})
        assert r.status_code == 400 and r.json()["detail"]["code"] == "invalid_transaction"
        r = await c.post("/api/iap/apple/verify", json={**body, "card_id": P2, "signed_transaction": "jws_nc.xxxxxxxxxxxxxxxxxxxxxxxx.sig"})
        assert r.status_code == 400 and r.json()["detail"]["code"] == "product_mismatch"
        r = await c.post("/api/iap/apple/verify", json={"product": "card_activation", "card_id": A1, "signed_transaction": "jws3.xxxxxxxxxxxxxxxxxxxxxxxx.sig"})
        assert r.status_code == 400 and r.json()["detail"]["code"] == "product_mismatch"
        R["apple_rejections"] = "ok"

        # 7 reclamo inválido (plantilla no premium) → rejected → reintento válido sobre la MISMA transacción
        r = await c.post("/api/iap/apple/verify", json={"product": "premium_template", "card_id": P2, "option": "classic", "signed_transaction": "jws3.xxxxxxxxxxxxxxxxxxxxxxxx.sig"})
        assert r.status_code == 400 and r.json()["detail"]["code"] == "bad_claim", r.text
        st = await db.store_transactions.find_one({"platform": "ios", "tx_id": "2000000900000003"}, {"_id": 0})
        assert st and st["status"] == "rejected"
        r = await c.post("/api/iap/apple/verify", json={"product": "premium_template", "card_id": P2, "option": "forest", "signed_transaction": "jws3.xxxxxxxxxxxxxxxxxxxxxxxx.sig"})
        assert r.status_code == 201 and r.json()["status"] == "granted", r.text
        assert await db.store_transactions.count_documents({"platform": "ios", "tx_id": "2000000900000003"}) == 1
        R["apple_reclaim"] = "ok"

        # 8 notificación REFUND → revoca; duplicada → no repite; REFUND_REVERSED → restaura
        NOTES["n1.p.s"] = {"notification_id": "uuid-n1", "type": "REFUND", "subtype": None, "bundle_id": "com.brunocard.app", "environment": "Sandbox", "transaction": {**TX["jws1.xxxxxxxxxxxxxxxxxxxxxxxx.sig"], "revoked": True, "revocation_reason": "0"}}
        r = await c.post("/api/iap/apple/notifications", json={"signedPayload": "n1.p.s"})
        assert r.status_code == 200 and r.json().get("revoked") == 1, r.text
        ent = await db.entitlements.find_one({"id": R["apple_grant"]}, {"_id": 0})
        assert ent["status"] == "revoked" and ent["revoke_reason"] == "refund"
        assert (await db.premium_licenses.find_one({"unified_id": ent["id"]}, {"_id": 0}))["status"] == "revoked"
        assert (await db.ledger_entries.find_one({"id": ent["ledger_id"]}, {"_id": 0}))["status"] == "refunded"
        assert (await db.store_transactions.find_one({"platform": "ios", "tx_id": "2000000900000001"}, {"_id": 0}))["status"] == "revoked"
        r = await c.post("/api/iap/apple/notifications", json={"signedPayload": "n1.p.s"})
        assert r.json().get("duplicate") is True
        assert await db.entitlement_events.count_documents({"entitlement_id": ent["id"], "action": "revoke"}) == 1
        r = await c.post("/api/iap/apple/notifications", json={"signedPayload": "forged.p.s"})
        assert r.status_code == 400
        NOTES["n2.p.s"] = {**NOTES["n1.p.s"], "notification_id": "uuid-n2", "type": "REFUND_REVERSED"}
        r = await c.post("/api/iap/apple/notifications", json={"signedPayload": "n2.p.s"})
        assert r.status_code == 200 and r.json().get("restored") == 1, r.text
        ent = await db.entitlements.find_one({"id": R["apple_grant"]}, {"_id": 0})
        assert ent["status"] == "active" and (await db.ledger_entries.find_one({"id": ent["ledger_id"]}, {"_id": 0}))["status"] == "paid"
        R["apple_refund_cycle"] = "ok"

        # 9 Google → activación de tarjeta de pago (evento) + consume
        PUR["tok1"] = {"purchaseState": 0, "consumptionState": 0, "acknowledgementState": 0, "orderId": "GPA.1111-2222", "purchaseType": 0, "obfuscatedExternalAccountId": VIEWER_ID}
        gbody = {"product": "card_activation", "card_id": A1, "product_id": "bruno.activation.cardtype", "purchase_token": "tok1" + "x" * 20}
        PUR[gbody["purchase_token"]] = PUR.pop("tok1")
        r = await c.post("/api/iap/google/verify", json=gbody)
        assert r.status_code == 201 and r.json()["status"] == "granted", r.text
        ent_g = await db.entitlements.find_one({"channel": "google_play", "channel_tx_id": gbody["purchase_token"]}, {"_id": 0})
        assert ent_g and ent_g["status"] == "active" and ent_g["product"] == "card_activation" and ent_g["target_id"] == A1 and ent_g["option"] == "evento"
        assert (await db.card_entitlements.find_one({"unified_id": ent_g["id"]}, {"_id": 0}))["paid_via"] == "google_play"
        assert consumed == [gbody["purchase_token"]]
        order = await db.service_requests.find_one({"card_id": A1, "flow": "card_activation"}, {"_id": 0})
        assert order and order["payment_provider"] == "google_play" and order["payment_status"] == "paid"
        r = await c.post("/api/iap/google/verify", json=gbody)
        assert r.json()["status"] == "already_processed" and len(consumed) == 1
        R["google_grant"] = ent_g["id"]

        # 9b objetivo que YA tenía el derecho → already_entitled, NO se consume y la compra queda reclamable para otra tarjeta
        A2 = _mk_card(VIEWER_ID, "evento", f"A2 {TAG}")
        tok2 = "tok2" + "y" * 20
        PUR[tok2] = {"purchaseState": 0, "consumptionState": 0, "acknowledgementState": 0, "orderId": "GPA.3333-4444", "purchaseType": 0}
        r = await c.post("/api/iap/google/verify", json={**gbody, "purchase_token": tok2})
        assert r.status_code == 201 and r.json()["status"] == "already_entitled", r.text
        assert tok2 not in consumed
        r = await c.post("/api/iap/google/verify", json={**gbody, "card_id": A2, "purchase_token": tok2})
        assert r.status_code == 201 and r.json()["status"] == "granted", r.text
        assert tok2 in consumed and await db.store_transactions.count_documents({"platform": "android", "tx_id": tok2}) == 1
        assert await db.entitlements.count_documents({"channel": "google_play", "channel_tx_id": tok2, "status": "active"}) == 1
        # notificación que quedó a medias (status received) se reprocesa en la re-entrega
        await db.store_notifications.insert_one({"id": "ios:uuid-n3", "platform": "ios", "notification_id": "uuid-n3", "type": "REFUND", "status": "received", "at": "2026-12-05T00:00:00+00:00"})
        NOTES["n3.p.s"] = {**NOTES["n1.p.s"], "notification_id": "uuid-n3", "transaction": {**TX["jws3.xxxxxxxxxxxxxxxxxxxxxxxx.sig"], "revoked": True}}
        r = await c.post("/api/iap/apple/notifications", json={"signedPayload": "n3.p.s"})
        assert r.status_code == 200 and r.json().get("revoked") == 1 and not r.json().get("duplicate"), r.text
        assert (await db.store_notifications.find_one({"id": "ios:uuid-n3"}, {"_id": 0}))["status"] == "processed"
        R["reclaim_and_reprocess"] = "ok"

        # 10/11 pendiente → 409 · cancelada → 409 · token desconocido → 502
        PUR["tokpend" + "x" * 20] = {"purchaseState": 2, "consumptionState": 0}
        r = await c.post("/api/iap/google/verify", json={**gbody, "card_id": P3, "purchase_token": "tokpend" + "x" * 20})
        assert r.status_code == 409 and r.json()["detail"]["code"] == "purchase_pending"
        PUR["tokcanc" + "x" * 20] = {"purchaseState": 1, "consumptionState": 0}
        r = await c.post("/api/iap/google/verify", json={**gbody, "card_id": P3, "purchase_token": "tokcanc" + "x" * 20})
        assert r.status_code == 409 and r.json()["detail"]["code"] == "tx_revoked"
        r = await c.post("/api/iap/google/verify", json={**gbody, "card_id": P3, "purchase_token": "unknown" + "x" * 20})
        assert r.status_code == 502
        R["google_rejections"] = "ok"

        # 12 RTDN: sin OIDC → 401 (registrado); voided → revoca; duplicado → no repite
        import base64, json as _json
        def env(mid, ev):
            return {"message": {"messageId": mid, "data": base64.b64encode(_json.dumps(ev).encode()).decode()}}
        before = await db.webhook_rejections.count_documents({"route": "/api/iap/google/rtdn"})
        r = await c.post("/api/iap/google/rtdn", json=env("m0", {"packageName": "com.brunocard.app"}))
        assert r.status_code == 401 and await db.webhook_rejections.count_documents({"route": "/api/iap/google/rtdn"}) == before + 1
        H = {"Authorization": "Bearer good"}
        r = await c.post("/api/iap/google/rtdn", json=env("m1", {"version": "1.0", "packageName": "com.brunocard.app", "eventTimeMillis": "1", "voidedPurchaseNotification": {"purchaseToken": gbody["purchase_token"], "orderId": "GPA.1111-2222", "productType": 2, "refundType": 1}}), headers=H)
        assert r.status_code == 200 and r.json().get("revoked") == 1, r.text
        ent_g = await db.entitlements.find_one({"id": R["google_grant"]}, {"_id": 0})
        assert ent_g["status"] == "revoked" and ent_g["revoke_reason"] == "refund"
        assert (await db.card_entitlements.find_one({"unified_id": ent_g["id"]}, {"_id": 0}))["status"] == "revoked"
        assert (await db.ledger_entries.find_one({"id": ent_g["ledger_id"]}, {"_id": 0}))["status"] == "refunded"
        r = await c.post("/api/iap/google/rtdn", json=env("m1", {"packageName": "com.brunocard.app"}), headers=H)
        assert r.json().get("duplicate") is True
        r = await c.post("/api/iap/google/rtdn", json=env("m2", {"packageName": "other.app", "testNotification": {"version": "1.0"}}), headers=H)
        assert r.json().get("ignored") == "package"
        r = await c.post("/api/iap/google/rtdn", json=env("m3", {"packageName": "com.brunocard.app", "testNotification": {"version": "1.0"}}), headers=H)
        assert r.status_code == 200 and r.json()["received"] is True
        R["google_rtdn"] = "ok"

        # 13 restaurar (iOS): jws4 reclamado → concede; jws5 sin reclamo → unclaimed; jws1 ahora reembolsado según Apple → revoca
        TX["jws1.xxxxxxxxxxxxxxxxxxxxxxxx.sig"] = {**TX["jws1.xxxxxxxxxxxxxxxxxxxxxxxx.sig"], "revoked": True, "revocation_reason": "1"}
        r = await c.post("/api/iap/restore", json={"platform": "ios", "signed_transactions": ["jws1.xxxxxxxxxxxxxxxxxxxxxxxx.sig", "jws4.xxxxxxxxxxxxxxxxxxxxxxxx.sig", "jws5.xxxxxxxxxxxxxxxxxxxxxxxx.sig", "bad.jws.x" + "x" * 20],
                                                   "claims": {"2000000900000004": {"product": "premium_template", "card_id": P3, "option": "aurora"}}})
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["granted"] == 1 and d["revoked"] == 1 and [u["tx_id"] for u in d["unclaimed"]] == ["2000000900000005"] and d["invalid"] == ["invalid_transaction"], d
        assert (await db.entitlements.find_one({"id": R["apple_grant"]}, {"_id": 0}))["status"] == "revoked"
        assert any(e["target_id"] == P3 and e["option"] == "aurora" and e["channel"] == "apple_iap" for e in d["entitlements"])
        # restaurar NO re-activa desde el cliente: jws1 "sin revocar" otra vez no restaura
        TX["jws1.xxxxxxxxxxxxxxxxxxxxxxxx.sig"] = {**TX["jws1.xxxxxxxxxxxxxxxxxxxxxxxx.sig"], "revoked": False}
        r = await c.post("/api/iap/restore", json={"platform": "ios", "signed_transactions": ["jws1.xxxxxxxxxxxxxxxxxxxxxxxx.sig"]})
        assert r.json()["revoked"] == 0 and (await db.entitlements.find_one({"id": R["apple_grant"]}, {"_id": 0}))["status"] == "revoked"
        R["restore"] = "ok"

        # 14 derechos del usuario + estado admin
        r = await c.get("/api/iap/entitlements")
        assert r.status_code == 200 and all(e["status"] == "active" if "status" in e else True for e in r.json()["items"])
        who["u"] = admin
        r = await c.get("/api/iap/admin/status")
        assert r.status_code == 200 and r.json()["transactions"].get("ios · granted", 0) >= 1 and r.json()["transactions"].get("ios · revoked", 0) >= 2 and r.json()["notifications"].get("ios · REFUND") == 2
        R["status"] = "ok"

    FEAT.is_on = orig_is_on
    return R


class TestStoreFlowsInProcess:
    def test_full_flow(self):
        try:
            R = asyncio.run(_flow())
        finally:
            _cleanup()
        assert len(R) >= 12, R

    def test_cleanup_done(self):
        assert mdb.cards.count_documents({"qa_tag": TAG}) == 0


def _cleanup():
    cards = [c["id"] for c in mdb.cards.find({"qa_tag": TAG}, {"id": 1})]
    ents = [e["id"] for e in mdb.entitlements.find({"target_id": {"$in": cards}}, {"id": 1})]
    mdb.entitlement_events.delete_many({"entitlement_id": {"$in": ents}})
    mdb.entitlements.delete_many({"id": {"$in": ents}})
    mdb.premium_licenses.delete_many({"target_id": {"$in": cards}})
    mdb.card_entitlements.delete_many({"card_id": {"$in": cards}})
    mdb.ledger_entries.delete_many({"ref_id": {"$in": cards}, "paid_via": {"$in": ["apple_iap", "google_play"]}})
    mdb.service_requests.delete_many({"card_id": {"$in": cards}})
    mdb.store_transactions.delete_many({"card_id": {"$in": cards}})
    mdb.store_transactions.delete_many({"tx_id": {"$regex": "^20000009000000|^tok"}})
    mdb.store_notifications.delete_many({"notification_id": {"$in": ["uuid-n1", "uuid-n2", "uuid-n3", "m1", "m2", "m3"]}})
    mdb.cards.delete_many({"qa_tag": TAG})
