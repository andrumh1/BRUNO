"""Regalo premium → mensaje de chat al dueño con la tarjeta + plantilla. cd /app/backend && python3 tests/test_premium_gift_chat.py"""
import asyncio, sys, requests
sys.path.insert(0, "/app/backend")
from dotenv import load_dotenv
load_dotenv("/app/backend/.env")
API = open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].split("\n")[0].strip() + "/api"
R = []
def ok(n, c, x=""):
    R.append(bool(c)); print(("✅" if c else "❌"), n, "" if c else x)
def login(u):
    j = requests.post(f"{API}/auth/login", json={"email": u, "password": "Test1234!"}).json()
    return {"Authorization": f"Bearer {j['access_token']}"}, j["user"]["id"]

async def seed(uid, a):
    import os
    from motor.motor_asyncio import AsyncIOMotorClient
    db = AsyncIOMotorClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
    await db.credit_wallets.update_one({"user_id": uid}, {"$inc": {"balance_minor": a}, "$setOnInsert": {"user_id": uid}}, upsert=True)

def main():
    HA, A = login("@viewerdos")
    HB, B = login("@viewer.tres")
    c = requests.post(f"{API}/cards", json={"card_type": "personal", "title": "QA Regalo Chat", "subtitle": "prueba", "is_public": True}, headers=HA).json()
    ok("tarjeta pública de A creada", c.get("id"), c)
    bal = requests.get(f"{API}/premium-templates", headers=HB).json()["octo_a_balance"]
    if bal < 300:
        asyncio.run(seed(B, 300))
    r = requests.post(f"{API}/premium-templates/purchase/octo", json={"card_id": f"gift:{c['id']}", "template_id": "ocean", "currency": "A"}, headers=HB)
    ok("B regala Océano a la tarjeta de A → 201", r.status_code == 201, r.text[:300])
    chats = requests.get(f"{API}/chats", headers=HA).json()
    direct = next((x for x in chats if x.get("type") == "direct" and sorted(x.get("participants", [])) == sorted([A, B])), None)
    ok("existe chat directo A↔B", direct, [x.get("participants") for x in chats][:5])
    if direct:
        msgs = requests.get(f"{API}/chats/{direct['id']}/messages", headers=HA).json()
        gift = [m for m in msgs if m.get("message_type") == "card" and (m.get("attachments") or [{}])[0].get("kind") == "premium_gift" and m["attachments"][0].get("card_id") == c["id"]]
        ok("A recibió mensaje «card» de B con la tarjeta y la plantilla regalada", len(gift) == 1 and gift[0]["sender_id"] == B and gift[0]["attachments"][0]["share_id"] == "ocean" and gift[0]["attachments"][0]["label"] and "Océano" in gift[0]["content"], gift[:1])
        ok("el mensaje llega como no leído para A", gift and A not in gift[0].get("read_by", []))
        ok("último mensaje del chat = regalo", direct.get("last_message_id") == gift[0]["id"] if gift else False)
        r = requests.post(f"{API}/premium-templates/purchase/octo", json={"card_id": f"gift:{c['id']}", "template_id": "ocean", "currency": "A"}, headers=HB)
        msgs2 = requests.get(f"{API}/chats/{direct['id']}/messages", headers=HA).json()
        ok("regalo repetido (409) no duplica el mensaje", r.status_code == 409 and len([m for m in msgs2 if (m.get("attachments") or [{}])[0].get("kind") == "premium_gift" and m["attachments"][0].get("card_id") == c["id"]]) == 1)
    # limpieza estrecha
    requests.delete(f"{API}/cards/{c['id']}", headers=HA)
    print(f"\n{sum(R)}/{len(R)} passed"); sys.exit(0 if all(R) else 1)

main()
