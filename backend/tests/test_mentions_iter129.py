# @mentions retest (iteration 129): mentions_map on comments, chat REST/WS, handles in chats/profile, single notification
import os
import json
import time
import asyncio
import requests
import pytest
import websockets

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE_URL:
    with open("/app/frontend/.env") as f:
        for line in f:
            if line.startswith("REACT_APP_BACKEND_URL="):
                BASE_URL = line.split("=", 1)[1].strip().rstrip("/")
API = f"{BASE_URL}/api"
WS = BASE_URL.replace("https://", "wss://").replace("http://", "ws://")
POST_ID = "7de92257-1b73-41ce-98bc-77ab2a2fe8be"
V4 = "2dcd16be-9985-4f19-8d61-b58ab5085517"
V3 = "720cfd5d-85fd-4c20-b167-bb91d16df904"
created_comments = []


def login(identifier):
    r = requests.post(f"{API}/auth/login", json={"identifier": identifier, "password": "Test1234!", "platform": "native"})
    if r.status_code != 200:
        pytest.skip(f"login failed {identifier}: {r.status_code}")
    d = r.json()
    s = requests.Session()
    s.token = d.get("access_token") or d.get("token")
    s.headers["Authorization"] = f"Bearer {s.token}"
    s.me = d.get("user") or s.get(f"{API}/auth/me").json()
    return s


@pytest.fixture(scope="module")
def v2():
    s = login("viewerdos")
    yield s
    for cid in created_comments:
        s.delete(f"{API}/posts/{POST_ID}/comments/{cid}")


@pytest.fixture(scope="module")
def v3():
    return login("viewer.tres")


@pytest.fixture(scope="module")
def direct_chat(v2):
    chats = v2.get(f"{API}/chats").json()
    for c in chats:
        if not c.get("is_group") and any(p.get("id") == V3 for p in c.get("other_participants", [])):
            return c
    pytest.skip("no direct chat v2<->v3")


# Comments: legacy mention via picked id → mentions + mentions_map
class TestCommentMentionsMap:
    def test_legacy_picked(self, v2):
        r = v2.post(f"{API}/posts/{POST_ID}/comments", json={"content": "TEST_ hola @viewer4", "mentions": [V4]})
        assert r.status_code in (200, 201), r.text
        d = r.json()
        created_comments.append(d["id"])
        print(d.get("mentions"), d.get("mentions_map"))
        assert V4 in d["mentions"]
        assert d["mentions_map"] == {"viewer4": V4}
        lst = v2.get(f"{API}/posts/{POST_ID}/comments").json()
        c = next(x for x in lst if x["id"] == d["id"])
        assert c["mentions_map"] == {"viewer4": V4}

    def test_legacy_typed_without_pick(self, v2):
        r = v2.post(f"{API}/posts/{POST_ID}/comments", json={"content": "TEST_ escrito @viewer4"})
        d = r.json()
        created_comments.append(d["id"])
        print("typed:", d.get("mentions"), d.get("mentions_map"))
        assert V4 in d["mentions"]

    def test_unknown_handle(self, v2):
        r = v2.post(f"{API}/posts/{POST_ID}/comments", json={"content": "TEST_ @NadieInexistente y @nadie.inexistente"})
        d = r.json()
        created_comments.append(d["id"])
        assert d["mentions"] == [] and d["mentions_map"] == {}


# Profile & chats handles
class TestHandles:
    def test_profile_handle(self, v2):
        d = v2.get(f"{API}/profile/{V3}").json()
        assert d["handle"] == "viewer.tres"
        r = v2.get(f"{API}/users/{V3}/profile")
        print("users/profile:", r.status_code, r.json().get("handle") if r.ok else r.text[:100])
        if r.ok:
            assert r.json()["handle"] == "viewer.tres"

    def test_chats_handle(self, direct_chat):
        p = next(p for p in direct_chat["other_participants"] if p["id"] == V3)
        assert p["handle"] == "viewer.tres"


# Chat mentions REST + WS + single notification
class TestChatMentions:
    def _count_notifs(self, v3, cid):
        n = v3.get(f"{API}/notifications", params={"limit": 100}).json()
        n = n.get("notifications", n) if isinstance(n, dict) else n
        return n

    def test_rest_message(self, v2, v3, direct_chat):
        cid = direct_chat["id"]
        r = v2.post(f"{API}/chats/{cid}/messages", json={"content": "TEST_ hola @viewer.tres"})
        assert r.status_code in (200, 201), r.text
        d = r.json()
        assert d["mentions"] == [V3]
        assert d["mentions_map"] == {"viewer.tres": V3}
        time.sleep(2)
        n = self._count_notifs(v3, cid)
        ment = [x for x in n if x.get("type") == "mention" and x.get("actor_id", x.get("from_user_id")) == v2.me["id"] and abs(0) == 0]
        recent = [x for x in n if x.get("type") == "mention" and d.get("created_at", "")[:16] <= (x.get("created_at") or "")[:16] + "z"]
        print("mention notifs from v2 (any):", len(ment), [ (x.get("target_id"), x.get("created_at")) for x in ment[:5]])
        # messages for same chat: count those created after send
        after = [x for x in n if x.get("type") == "mention" and (x.get("created_at") or "") >= d["created_at"][:19]]
        print("mention notifs after send:", len(after), after[:3])
        assert len(after) == 1

    def test_ws_message(self, v2, direct_chat):
        cid = direct_chat["id"]

        async def run():
            async with websockets.connect(f"{WS}/api/ws/chat/{v2.token}", open_timeout=10, additional_headers={"Origin": BASE_URL}) as ws:
                await ws.send(json.dumps({"action": "send_message", "chat_id": cid, "content": "TEST_ ws @viewer.tres", "mentions": [V3]}))
                end = time.time() + 8
                while time.time() < end:
                    msg = json.loads(await asyncio.wait_for(ws.recv(), timeout=max(0.1, end - time.time())))
                    if msg.get("type") == "new_message" and "ws @viewer.tres" in msg["message"].get("content", ""):
                        return msg["message"]
            return None

        m = asyncio.get_event_loop().run_until_complete(run()) if False else asyncio.run(run())
        assert m, "no broadcast received"
        assert m["mentions"] == [V3]
        assert m["mentions_map"] == {"viewer.tres": V3}
