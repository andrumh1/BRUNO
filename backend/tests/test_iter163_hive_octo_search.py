# Iteration 163: HIVE relay/outbox, SSO read API, Octo hardening (idem, admin, ledger), Search suggest standard
import os
import time
import uuid
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"


def _login(identifier, password):
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json={"identifier": identifier, "password": password}, timeout=30)
    if r.status_code != 200:
        pytest.skip(f"login failed for {identifier}: {r.status_code} {r.text[:200]}")
    s.headers.update({"Authorization": f"Bearer {r.json()['access_token']}"})
    return s


@pytest.fixture(scope="module")
def viewer():
    return _login("viewerdos", "Test1234!")


@pytest.fixture(scope="module")
def admin():
    return _login("testc.admin", "Prueba1234!")


# --- HIVE relay ---
class TestHive:
    def test_hive_status_public(self):
        r = requests.get(f"{API}/ovc/hive/status", timeout=20)
        assert r.status_code == 200
        d = r.json()
        assert d["relay_configured"] is False
        assert d["web_url"].rstrip("/") == "https://hivemsn.com"

    def test_relay_outbox_and_link(self, viewer):
        chats = viewer.get(f"{API}/chats", timeout=30).json()
        chats = chats if isinstance(chats, list) else chats.get("items") or chats.get("chats") or []
        chat = next((c for c in chats if not c.get("is_group")), None)
        assert chat, "no 1:1 chat for viewerdos"
        text = f"QA relay {uuid.uuid4().hex[:8]}"
        r = viewer.post(f"{API}/chats/{chat['id']}/messages", json={"content": text, "message_type": "text"}, timeout=30)
        assert r.status_code in (200, 201), r.text
        mid = r.json().get("id")
        time.sleep(2)
        ob = viewer.get(f"{API}/ovc/outbox/mine", timeout=20)
        assert ob.status_code == 200
        item = next((i for i in ob.json()["items"] if i.get("message_id") == mid or (i.get("envelope") or {}).get("payload", {}).get("message_id") == mid), None)
        assert item, f"message {mid} not in outbox"
        assert item["status"] == "queued"
        env = item["envelope"]
        assert env["source_app"] == "bruno" and env["event"] == "message.created" and env.get("event_id")
        p = env["payload"]
        assert p["sender_handle"] == "viewerdos" and p["to_handles"] and p["text"] == text and p["origin"] == "BRUNO"
        assert p["chat_id"] == chat["id"]
        lk = viewer.get(f"{API}/ovc/hive/link", params={"chat_id": chat["id"]}, timeout=20)
        assert lk.status_code == 200
        assert lk.json()["url"].startswith("https://hivemsn.com/chat?with=%40")

    def test_hive_link_foreign_chat_404(self, viewer):
        r = viewer.get(f"{API}/ovc/hive/link", params={"chat_id": "nonexistent-chat"}, timeout=20)
        assert r.status_code == 404

    def test_outbox_admin_only(self, viewer, admin):
        assert viewer.get(f"{API}/ovc/outbox", timeout=20).status_code == 403
        r = admin.get(f"{API}/ovc/outbox", timeout=20)
        assert r.status_code == 200
        assert isinstance(r.json()["items"], list) and "stats" in r.json()

    def test_sso_write_with_app_token_not_500(self, viewer):
        r = viewer.post(f"{API}/sso/chat/conversations/x/messages", json={"text": "hi"}, timeout=20)
        assert r.status_code in (401, 403, 404), r.status_code

    def test_sso_read_not_gated(self, viewer):
        r = viewer.get(f"{API}/sso/chat/conversations", timeout=20)
        assert r.status_code != 404 and r.status_code < 500, r.status_code


# --- Octo ---
class TestOcto:
    def test_public_rules(self):
        d = requests.get(f"{API}/octo/public-rules", timeout=20).json()
        exp = dict(a_per_usd=100, creator_pct=70, fee_pct=30, min_withdrawal_minor=1000, withdrawal_fee_minor=300,
                   premium_template_minor=300, activation_minor=500, transfer_fee_pct=0)
        for k, v in exp.items():
            assert d[k] == v, (k, d[k])

    def test_transfer_idempotent(self, viewer):
        b0 = viewer.get(f"{API}/octo/wallet", timeout=30).json()["balances"]["B"]["amount"]
        idem = f"qa-{uuid.uuid4()}"
        body = {"to_username": "viewer.tres", "currency": "B", "amount": 1, "idem": idem}
        r1 = viewer.post(f"{API}/octo/transfer", json=body, timeout=30)
        assert r1.status_code == 200, r1.text
        assert r1.json()["status"] == "ok"
        r2 = viewer.post(f"{API}/octo/transfer", json=body, timeout=30)
        assert r2.status_code == 200, r2.text
        assert r2.json()["status"] == "duplicate"
        b1 = viewer.get(f"{API}/octo/wallet", timeout=30).json()["balances"]["B"]["amount"]
        assert b0 - b1 == 1

    def test_transfer_requires_idem(self, viewer):
        r = viewer.post(f"{API}/octo/transfer", json={"to_username": "viewer.tres", "currency": "B", "amount": 1}, timeout=20)
        assert r.status_code == 422
        r = viewer.post(f"{API}/octo/transfer", json={"to_username": "viewer.tres", "currency": "B", "amount": 1, "idem": "short"}, timeout=20)
        assert r.status_code == 422

    def test_wallet_not_writable(self, viewer):
        for m in ("put", "patch", "post"):
            r = getattr(viewer, m)(f"{API}/octo/wallet", json={"balances": {"B": 999999}}, timeout=20)
            assert r.status_code == 405, (m, r.status_code)

    def test_admin_adjust_forbidden_for_user(self, viewer):
        r = viewer.post(f"{API}/octo/admin/adjust", json={"username": "viewer.tres", "currency": "B", "amount": 3, "reason": "QA ajuste de prueba auditado"}, timeout=20)
        assert r.status_code == 403

    def test_admin_adjust_flow(self, admin):
        r = admin.post(f"{API}/octo/admin/adjust", json={"username": "viewer.tres", "currency": "B", "amount": 3, "reason": "QA ajuste de prueba auditado"}, timeout=30)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["admin"]["username"] == "testc.admin"
        bad = admin.post(f"{API}/octo/admin/adjust", json={"username": "viewer.tres", "currency": "B", "amount": 3, "reason": "x"}, timeout=20)
        assert bad.status_code == 422
        lst = admin.get(f"{API}/octo/admin/adjustments", timeout=20).json()["items"]
        aid = d.get("id")
        assert any(i.get("id") == aid for i in lst) if aid else any(i.get("reason") == "QA ajuste de prueba auditado" for i in lst)

    def test_admin_alerts_and_ledger(self, admin):
        r = admin.get(f"{API}/octo/admin/alerts", params={"status": "all"}, timeout=20)
        assert r.status_code == 200 and isinstance(r.json()["items"], list)
        v = admin.get(f"{API}/octo/admin/ledger/verify", params={"limit": 500}, timeout=60)
        assert v.status_code == 200
        vd = v.json()
        assert vd["checked"] > 0 and vd["broken_seals"] == []

    def test_admin_alert_resolve_404(self, admin):
        r = admin.post(f"{API}/octo/admin/alerts/nonexistent/resolve", json={"resolution": "QA check"}, timeout=20)
        assert r.status_code == 404


# --- Search ---
class TestSearch:
    def _kinds(self, params, s=None):
        r = (s or requests).get(f"{API}/search/suggest", params=params, timeout=30)
        assert r.status_code == 200, r.text
        return [g["kind"] for g in r.json()["groups"]]

    def test_suggest_global(self, viewer):
        k = self._kinds({"q": "demo", "scope": "global", "grouped": "true"}, viewer)
        assert "store" in k and "product" in k, k

    def test_suggest_mall(self, viewer):
        k = self._kinds({"q": "demo", "scope": "mall", "grouped": "true"}, viewer)
        assert k and set(k) <= {"store", "product"}, k

    def test_suggest_map(self, viewer):
        k = self._kinds({"q": "parque", "scope": "map", "grouped": "true"}, viewer)
        assert k and set(k) <= {"card", "place", "store"}, k

    def test_search_medellin_place(self, viewer):
        r = viewer.get(f"{API}/search", params={"q": "medellin"}, timeout=30)
        assert r.status_code == 200
        kinds = [g.get("kind") for g in r.json().get("groups", [])]
        assert "place" in kinds, kinds

    def test_search_type_stores(self, viewer):
        r = viewer.get(f"{API}/search", params={"q": "demo", "type": "stores"}, timeout=30)
        assert r.status_code == 200
        items = r.json()["items"]
        assert items and all(i["kind"] == "store" for i in items)

    def test_search_type_places_lives(self, viewer):
        for t in ("places", "lives"):
            r = viewer.get(f"{API}/search", params={"q": "medellin", "type": t}, timeout=30)
            assert r.status_code == 200, (t, r.text)
            assert isinstance(r.json()["items"], list)
