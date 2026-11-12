# @mentions: mention-search, comments mentions + notifications, chat mentions + handles (iteration 128)
import os
import time
import requests
import pytest

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE_URL:
    with open("/app/frontend/.env") as f:
        for line in f:
            if line.startswith("REACT_APP_BACKEND_URL="):
                BASE_URL = line.split("=", 1)[1].strip().rstrip("/")
API = f"{BASE_URL}/api"
POST_ID = "7de92257-1b73-41ce-98bc-77ab2a2fe8be"
GROUP_ID = "655d23d2-b133-4188-a95c-bd8a777c04f4"


def login(identifier):
    r = requests.post(f"{API}/auth/login", json={"identifier": identifier, "password": "Test1234!", "platform": "native"})
    if r.status_code != 200:
        pytest.skip(f"login failed {identifier}: {r.status_code} {r.text[:200]}")
    d = r.json()
    s = requests.Session()
    s.headers["Authorization"] = f"Bearer {d.get('access_token') or d.get('token')}"
    s.me = d.get("user") or s.get(f"{API}/auth/me").json()
    return s


@pytest.fixture(scope="module")
def v2():
    return login("viewerdos")


@pytest.fixture(scope="module")
def v3():
    return login("viewer.tres")


@pytest.fixture(scope="module")
def v4_id(v2):
    r = v2.get(f"{API}/users/mention-search", params={"q": "viewer4"})
    for u in v2.get(f"{API}/users/mention-search", params={"q": "vie", "limit": 12}).json():
        if u["username"] == "Viewer 4" or u["display_name"] == "Viewer 4":
            return u["id"]
    pytest.skip("Viewer 4 not found")


created_comments = []


# Mention search
class TestMentionSearch:
    def test_search_order_and_fields(self, v2, v3):
        r = v2.get(f"{API}/users/mention-search", params={"q": "vie"})
        assert r.status_code == 200
        data = r.json()
        print([(u["username"], u["handle"]) for u in data])
        assert data and all({"id", "username", "handle", "display_name", "avatar_url", "is_following"} <= set(u) for u in data)
        ids = [u["id"] for u in data]
        assert v3.me["id"] in ids
        assert data[0]["handle"] and data[0]["handle"].startswith("vie")
        v3_idx = ids.index(v3.me["id"])
        legacy = [i for i, u in enumerate(data) if u["username"] in ("Viewer 4", "Viewer 5")]
        assert all(v3_idx < i for i in legacy)
        assert v2.me["id"] not in ids

    def test_search_with_at(self, v2, v3):
        r = v2.get(f"{API}/users/mention-search", params={"q": "@viewer.t"})
        assert r.status_code == 200
        assert r.json()[0]["id"] == v3.me["id"]
        assert r.json()[0]["handle"] == "viewer.tres"

    def test_search_unauth(self):
        r = requests.get(f"{API}/users/mention-search", params={"q": "vie"})
        assert r.status_code in (401, 403)


# Comment mentions + notifications
class TestCommentMentions:
    def test_comment_mentions_and_notification(self, v2, v3, v4_id):
        r = v2.post(f"{API}/posts/{POST_ID}/comments", json={"content": "TEST_ Hola @viewer.tres y @Viewer4 — @nadie.inexistente @viewerdos"})
        assert r.status_code == 200, r.text
        c = r.json()
        created_comments.append(c["id"])
        assert set(c["mentions"]) == {v3.me["id"], v4_id}
        assert v2.me["id"] not in c["mentions"]
        assert c["user"]["handle"] == "viewerdos"
        time.sleep(1)
        notifs = v3.get(f"{API}/notifications", params={"limit": 50}).json()
        notifs = notifs.get("notifications", notifs) if isinstance(notifs, dict) else notifs
        mine = [n for n in notifs if n.get("type") == "mention" and n.get("target_id") == c["id"]]
        assert len(mine) == 1, mine
        n = mine[0]
        print(n)
        assert "te mencionó en un comentario" in n["message"]
        url = n.get("url") or ""
        assert f"/reels?id={POST_ID}" in url and "comments=1" in url and f"comment={c['id']}" in url
        # no self notification for viewerdos
        n2 = v2.get(f"{API}/notifications", params={"limit": 50}).json()
        n2 = n2.get("notifications", n2) if isinstance(n2, dict) else n2
        assert not [x for x in n2 if x.get("type") == "mention" and x.get("target_id") == c["id"]]

    def test_get_comments_has_handle_and_mentions(self, v3):
        r = requests.get(f"{API}/posts/{POST_ID}/comments")
        assert r.status_code == 200
        cs = r.json()
        cs = cs.get("comments", cs) if isinstance(cs, dict) else cs
        target = [c for c in cs if c["id"] in created_comments]
        assert target
        assert target[0]["user"]["handle"] == "viewerdos"
        assert v3.me["id"] in target[0]["mentions"]
        assert all("handle" in c["user"] for c in cs)


# Chat mentions
class TestChatMentions:
    def test_direct_chat_mention(self, v2, v3):
        r = v2.post(f"{API}/chats", params={"participant_id": v3.me["id"]})
        assert r.status_code == 200, r.text
        chat_id = r.json()["id"]
        r = v2.post(f"{API}/chats/{chat_id}/messages", json={"content": "TEST_ oye @viewer.tres mira"})
        assert r.status_code == 200, r.text
        msg = r.json()
        assert v3.me["id"] in msg.get("mentions", []), msg
        msgs = v3.get(f"{API}/chats/{chat_id}/messages").json()
        msgs = msgs.get("messages", msgs) if isinstance(msgs, dict) else msgs
        stored = [m for m in msgs if m["id"] == msg["id"]]
        assert stored and v3.me["id"] in stored[0]["mentions"]
        time.sleep(1)
        notifs = v3.get(f"{API}/notifications", params={"limit": 50}).json()
        notifs = notifs.get("notifications", notifs) if isinstance(notifs, dict) else notifs
        m = [n for n in notifs if n.get("type") == "mention" and n.get("target_id") == chat_id]
        assert m and "te mencionó" in m[0]["message"]
        print("chat notif url:", m[0].get("url"))

    def test_plain_message_no_mention(self, v2, v3):
        chat_id = v2.post(f"{API}/chats", params={"participant_id": v3.me["id"]}).json()["id"]
        r = v2.post(f"{API}/chats/{chat_id}/messages", json={"content": "TEST_ mensaje normal"})
        assert r.status_code == 200
        assert r.json().get("mentions") == []

    def test_chats_list_handle(self, v2, v3):
        chats = v2.get(f"{API}/chats").json()
        direct = [c for c in chats if any(p["id"] == v3.me["id"] for p in c["other_participants"]) and not c["is_group"]]
        assert direct
        p = [p for p in direct[0]["other_participants"] if p["id"] == v3.me["id"]][0]
        assert "handle" in p
        assert p["handle"] == "viewer.tres", p

    def test_group_info_handles(self, v2):
        chats = v2.get(f"{API}/chats").json()
        groups = [c for c in chats if c["is_group"]]
        if not groups:
            pytest.skip("no group for viewerdos")
        info = v2.get(f"{API}/chats/{groups[0]['id']}/info").json()
        assert all("handle" in m for m in info["members"])
        print([(m.get("display_name"), m.get("handle")) for m in info["members"]])
