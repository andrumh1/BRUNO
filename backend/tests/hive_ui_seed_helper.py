# helper: insert/cleanup 2 HIVE unread msgs in viewerdos's first chat (by /api/chats order)
import sys, uuid, json, requests
from datetime import datetime, timezone
from pymongo import MongoClient
from dotenv import dotenv_values
B = dotenv_values("/app/frontend/.env")["REACT_APP_BACKEND_URL"].rstrip("/")
e = dotenv_values("/app/backend/.env"); db = MongoClient(e["MONGO_URL"])[e["DB_NAME"]]
V = "3636b29b-ae7d-49c4-8a1e-2312500d0eeb"
if sys.argv[1] == "insert":
    t = requests.post(f"{B}/api/auth/login", json={"identifier": "viewerdos", "password": "Test1234!"}).json()
    tok = t.get("access_token") or t.get("token")
    chats = requests.get(f"{B}/api/chats", headers={"Authorization": f"Bearer {tok}"}).json()
    chats = chats if isinstance(chats, list) else chats.get("chats", chats.get("items", []))
    c = chats[0]
    other = [p for p in c["participants"] if p != V][0]
    ids = []
    for i in range(2):
        mid = f"TEST_hiveui_{uuid.uuid4()}"; now = datetime.now(timezone.utc).isoformat()
        db.messages.insert_one({"id": mid, "chat_id": c["id"], "sender_id": other, "content": f"TEST_hive ui {i}", "message_type": "text", "attachments": [], "read_by": [other], "is_read": False, "is_deleted": False, "source_app": "hive", "created_at": now, "updated_at": now})
        ids.append(mid)
    u = db.users.find_one({"id": other}, {"_id": 0, "username": 1})
    json.dump({"ids": ids, "chat": c["id"], "is_group": c.get("is_group"), "other_username": (u or {}).get("username")}, open("/tmp/hiveui.json", "w"))
    print(open("/tmp/hiveui.json").read())
    print(requests.get(f"{B}/api/ovc/hive/unread", headers={"Authorization": f"Bearer {tok}"}).json())
else:
    d = json.load(open("/tmp/hiveui.json")); print(db.messages.delete_many({"id": {"$in": d["ids"]}}).deleted_count)
