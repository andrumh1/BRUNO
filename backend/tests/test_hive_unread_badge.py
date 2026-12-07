# HIVE unread badge endpoint (/api/ovc/hive/unread) regression tests
import os
import uuid
from datetime import datetime, timezone

import pytest
import requests
from pymongo import MongoClient
from dotenv import dotenv_values

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE_URL:
    BASE_URL = dotenv_values("/app/frontend/.env")["REACT_APP_BACKEND_URL"].rstrip("/")
_benv = dotenv_values("/app/backend/.env")
db = MongoClient(_benv["MONGO_URL"])[_benv["DB_NAME"]]
VIEWER_ID = "3636b29b-ae7d-49c4-8a1e-2312500d0eeb"


@pytest.fixture(scope="module")
def token():
    r = requests.post(f"{BASE_URL}/api/auth/login", json={"identifier": "viewerdos", "password": "Test1234!"}, timeout=20)
    if r.status_code != 200:
        pytest.skip(f"login failed {r.status_code}")
    d = r.json()
    return d.get("access_token") or d.get("token")


@pytest.fixture(scope="module")
def chat():
    c = db.chats.find_one({"participants": VIEWER_ID, "is_group": {"$ne": True}, "participants.1": {"$exists": True}}, {"_id": 0, "id": 1, "participants": 1})
    if not c:
        pytest.skip("no 1:1 chat")
    other = [p for p in c["participants"] if p != VIEWER_ID][0]
    return c["id"], other


@pytest.fixture(scope="module")
def inserted():
    ids = []
    yield ids
    if ids:
        db.messages.delete_many({"id": {"$in": ids}})


def _insert(chat, inserted, **extra):
    cid, other = chat
    mid = f"TEST_hive_{uuid.uuid4()}"
    db.messages.insert_one({"id": mid, "chat_id": cid, "sender_id": other, "content": "TEST_hive reply", "message_type": "text",
                            "attachments": [], "read_by": [other], "is_read": False, "is_deleted": False,
                            "created_at": datetime.now(timezone.utc).isoformat(), "updated_at": datetime.now(timezone.utc).isoformat(), **extra})
    inserted.append(mid)
    return mid


def _unread(token):
    r = requests.get(f"{BASE_URL}/api/ovc/hive/unread", headers={"Authorization": f"Bearer {token}"}, timeout=20)
    assert r.status_code == 200, r.text
    return r.json()


def test_unread_requires_auth():
    r = requests.get(f"{BASE_URL}/api/ovc/hive/unread", timeout=20)
    assert r.status_code == 401


def test_unread_shape(token):
    d = _unread(token)
    assert set(["count", "chats", "last_at"]) <= set(d.keys())
    assert isinstance(d["count"], int)


def test_unread_flow(token, chat, inserted):
    base = _unread(token)["count"]
    _insert(chat, inserted, source_app="hive")
    d = _unread(token)
    assert d["count"] == base + 1
    assert d["chats"] >= 1 and d["last_at"]
    # plain message must NOT count
    _insert(chat, inserted)
    assert _unread(token)["count"] == base + 1
    # via_app hive counts
    _insert(chat, inserted, via_app="hive")
    assert _unread(token)["count"] == base + 2
    # deleted does not count
    _insert(chat, inserted, source_app="hive", is_deleted=True)
    assert _unread(token)["count"] == base + 2
    # reading the chat marks read
    r = requests.get(f"{BASE_URL}/api/chats/{chat[0]}/messages?limit=5", headers={"Authorization": f"Bearer {token}"}, timeout=20)
    assert r.status_code == 200
    assert _unread(token)["count"] <= base
    assert db.messages.count_documents({"id": {"$in": inserted}, "read_by": VIEWER_ID}) >= 3
