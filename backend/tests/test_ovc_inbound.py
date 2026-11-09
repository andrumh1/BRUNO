"""OVC inbound webhook (HIVE → BRUNO): signature, dedupe, loop prevention, delivery.

Runs against the Preview API. Reads OVC_WEBHOOK_SECRET from backend/.env (test slot) — never printed.
Skips entirely when the secret is not configured yet.
"""
import hashlib
import hmac
import json
import os
import re
import uuid

import pytest
import requests

BASE = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
URL = f"{BASE}/api/ovc/inbound"
SECRET = os.environ.get("OVC_WEBHOOK_SECRET") or ""
pytestmark = pytest.mark.skipif(not SECRET, reason="OVC_WEBHOOK_SECRET not configured yet")
SENDER, RECIPIENT = "testa@brunoqa.com", "testb@brunoqa.com"


def _qa_password() -> str:
    m = re.search(r"testa@brunoqa\.com\s*/\s*(\S+)", open("/app/memory/test_credentials.md", encoding="utf-8").read())
    return m.group(1)


QA_PASSWORD = _qa_password()


def _sign(body: bytes, secret: str = None) -> str:
    return "sha256=" + hmac.new((secret or SECRET).encode(), body, hashlib.sha256).hexdigest()


def _event(to=(RECIPIENT,), source="hive", event="bruno.message.sent", text="Hola desde HIVE", event_id=None):
    return {"event_id": event_id or str(uuid.uuid4()), "event": event, "source_app": source,
            "payload": {"message_id": str(uuid.uuid4()), "chat_id": "hive-chat-1", "sender_handle": SENDER, "text": text, "kind": "text",
                        "attachment": None, "created_at": "2026-11-08T12:00:00Z", "to_handles": list(to)}}


def _post(ev, sig=None, secret=None):
    body = json.dumps(ev).encode()
    return requests.post(URL, data=body, headers={"Content-Type": "application/json", "X-OVC-Signature": sig if sig is not None else _sign(body, secret)}, timeout=30)


def _login(email):
    r = requests.post(f"{BASE}/api/auth/login", json={"email": email, "password": QA_PASSWORD}, timeout=30)
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_missing_signature_is_401():
    r = _post(_event(), sig="")
    assert r.status_code == 401 and r.json()["status"] == "unauthorized"


def test_bad_signature_is_401_and_not_delivered():
    ev = _event(text="NO debe entregarse")
    r = _post(ev, secret="wrong-secret")
    assert r.status_code == 401
    h = _login(RECIPIENT)
    chats = requests.get(f"{BASE}/api/chats", headers=h, timeout=30).json()
    for c in chats:
        msgs = requests.get(f"{BASE}/api/chats/{c['id']}/messages", headers=h, timeout=30).json()
        assert not any(m.get("ovc_event_id") == ev["event_id"] for m in msgs)


def test_valid_event_delivers_once_and_duplicate_is_not_redelivered():
    ev = _event(text=f"Hola desde HIVE {uuid.uuid4().hex[:6]}")
    r1 = _post(ev)
    assert r1.status_code == 200, r1.text
    d1 = r1.json()
    assert d1["status"] == "accepted" and len(d1["delivered"]) == 1 and d1["skipped"] == []
    chat_id, msg_id = d1["delivered"][0]["chat_id"], d1["delivered"][0]["message_id"]
    r2 = _post(ev)
    assert r2.status_code == 200 and r2.json()["status"] == "duplicate" and r2.json()["event_id"] == ev["event_id"]
    h = _login(RECIPIENT)
    msgs = requests.get(f"{BASE}/api/chats/{chat_id}/messages", headers=h, timeout=30).json()
    mine = [m for m in msgs if m.get("ovc_event_id") == ev["event_id"]]
    assert len(mine) == 1 and mine[0]["id"] == msg_id and mine[0]["content"] == ev["payload"]["text"]
    assert mine[0]["source_app"] == "hive" and mine[0]["hive_message_id"] == ev["payload"]["message_id"]


def test_own_events_are_ignored_not_delivered():
    r = _post(_event(source="bruno", text="eco"))
    assert r.status_code == 200
    d = r.json()
    assert d["status"] == "ignored" and d["reason"] == "own_or_unknown_source" and "delivered" not in d


def test_unknown_recipient_is_skipped():
    r = _post(_event(to=("nadie_inexistente_xyz",)))
    assert r.status_code == 200
    d = r.json()
    assert d["status"] == "accepted" and d["delivered"] == [] and d["skipped"][0]["reason"] == "user_not_found"
