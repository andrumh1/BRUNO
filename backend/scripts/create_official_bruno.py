"""Crea la cuenta oficial @bruno (handle reservado, solo asignable desde aquí). Uso: python3 scripts/create_official_bruno.py <email> <password>"""
import asyncio
import os
import sys
import uuid
from datetime import datetime, timezone

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from dotenv import load_dotenv  # noqa: E402

load_dotenv(os.path.join(os.path.dirname(__file__), "..", ".env"))

from utils.database import db  # noqa: E402
from utils.security import get_password_hash  # noqa: E402


async def main(email: str, password: str):
    email = email.strip().lower()
    now = datetime.now(timezone.utc).isoformat()
    if await db.users.find_one({"$or": [{"email": email}, {"username": "bruno"}]}, {"_id": 0, "id": 1}):
        r = await db.users.update_one({"username": "bruno"}, {"$set": {"role": "admin", "is_official": True, "is_verified": True}})
        await db.user_profiles.update_one({"username": "bruno"}, {"$set": {"is_official": True, "is_verified": True}})
        print(f"ya existía @bruno: rol admin + insignia Oficial aplicados (modificados={r.modified_count})")
        return
    doc = {"id": str(uuid.uuid4()), "email": email, "name": "BRUNO", "role": "admin", "company_id": None,
           "subscription_tier": "free", "subscription_expires_at": None, "is_verified": True, "is_official": True, "email_verified": False,
           "created_at": now, "is_active": True, "username": "bruno", "username_set_at": now, "email_login_disabled": True,
           "phone": None, "phone_verified": None, "avatar_url": None, "hashed_password": get_password_hash(password)}
    await db.users.insert_one(doc)
    await db.user_profiles.update_one({"user_id": doc["id"]}, {"$set": {"username": "bruno", "is_verified": True, "is_official": True}}, upsert=True)
    from routers import email_verify
    sent = await email_verify.send_verification(doc, "script")
    print(f"creada id={doc['id']} @bruno · correo de verificación enviado={sent}")


if __name__ == "__main__":
    asyncio.run(main(sys.argv[1], sys.argv[2]))
