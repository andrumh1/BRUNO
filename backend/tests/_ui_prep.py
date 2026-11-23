# Helper for UI tests: create TEST_ card for @viewerdos and seed 300 Octo Oro (usage: python _ui_prep.py [n_gold_purchases])
import sys, os, asyncio, requests
from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient
load_dotenv("/app/backend/.env")
API = open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].split("\n")[0].strip() + "/api"
j = requests.post(f"{API}/auth/login", json={"email": "@viewerdos", "password": "Test1234!"}).json()
H, uid = {"Authorization": f"Bearer {j['access_token']}"}, j["user"]["id"]
n = int(sys.argv[1]) if len(sys.argv) > 1 else 1
async def go():
    db = AsyncIOMotorClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
    await db.credit_wallets.update_one({"user_id": uid}, {"$inc": {"balance_minor": 300 * n}}, upsert=True)
asyncio.run(go())
c = requests.post(f"{API}/cards", json={"card_type": "personal", "title": "TEST_UI Premium"}, headers=H).json()
print(c["id"])
