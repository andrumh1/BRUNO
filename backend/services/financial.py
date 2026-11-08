"""Lógica financiera compartida entre routers/money.py y routers/credits.py (rompe el import circular)."""
import uuid
from datetime import datetime, timezone

from utils.database import db
from models.user import User

DEFAULT_FEES = {"live_ticket_pct": 15.0, "gift_pct": 20.0, "marketplace_pct": 5.0}
CREDIT_PACKS = {"c5": {"usd": 500, "name": "5 USD en créditos"}, "c10": {"usd": 1000, "name": "10 USD en créditos"}, "c20": {"usd": 2000, "name": "20 USD en créditos"}, "c50": {"usd": 5000, "name": "50 USD en créditos"}}


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def is_admin(user: User) -> bool:
    return getattr(user, "role", None) in ("admin", "superadmin") or getattr(user, "is_admin", False)


async def get_fees() -> dict:
    doc = await db.money_settings.find_one({"key": "fees"}, {"_id": 0})
    return {**DEFAULT_FEES, **{k: v for k, v in (doc or {}).items() if k in DEFAULT_FEES}}


async def wallet_of(user_id: str) -> dict:
    w = await db.credit_wallets.find_one({"user_id": user_id}, {"_id": 0})
    if not w:
        w = {"user_id": user_id, "balance_minor": 0, "currency": "usd", "created_at": now_iso()}
        await db.credit_wallets.update_one({"user_id": user_id}, {"$setOnInsert": w}, upsert=True)
    return w


async def credit_wallet(user_id: str, amount_minor: int, ledger_id: str, note: str) -> bool:
    """Abono idempotente (una compra verificada = un movimiento)."""
    if await db.credit_movements.find_one({"ledger_id": ledger_id, "kind": "purchase"}, {"_id": 0, "id": 1}):
        return False
    await wallet_of(user_id)
    await db.credit_wallets.update_one({"user_id": user_id}, {"$inc": {"balance_minor": int(amount_minor)}, "$set": {"updated_at": now_iso()}})
    await db.credit_movements.insert_one({"id": str(uuid.uuid4()), "user_id": user_id, "kind": "purchase", "amount_minor": int(amount_minor), "currency": "usd", "ledger_id": ledger_id, "note": note, "created_at": now_iso()})
    return True
