"""Lógica financiera compartida entre routers/money.py y routers/credits.py (rompe el import circular)."""
import uuid
from datetime import datetime, timezone

from utils.database import db
from models.user import User

MALL_FEE_PCT = 2.5  # comisión BRUNO en TODO el B-MALL (productos, servicios, arriendos, restaurantes y marketplace suelto): el vendedor recibe 97.5 % antes de la tarifa Stripe
DEFAULT_FEES = {"live_ticket_pct": 20.0, "gift_pct": 30.0, "marketplace_pct": MALL_FEE_PCT,
                # MALL · comisión por tipo de tienda (2.5 % en todo el B-MALL; editable en /admin/money)
                "mall_products_pct": MALL_FEE_PCT, "mall_services_pct": MALL_FEE_PCT, "mall_rentals_pct": MALL_FEE_PCT, "mall_restaurant_pct": MALL_FEE_PCT}
MALL_FEE_KEYS = ("marketplace_pct", "mall_products_pct", "mall_services_pct", "mall_rentals_pct", "mall_restaurant_pct")
MALL_FEE_BY_STORE_KIND = {"products": "mall_products_pct", "mixed": "mall_products_pct", "services": "mall_services_pct", "rentals": "mall_rentals_pct", "restaurant": "mall_restaurant_pct"}
MALL_FEE_BY_LISTING_TYPE = {"service": "mall_services_pct", "rental": "mall_rentals_pct", "dish": "mall_restaurant_pct"}  # producto suelto (sin tienda) → marketplace_pct


def mall_fee_pct(fees: dict, store_kind: str = None, listing_type: str = None) -> float:
    """% BRUNO de una publicación del MALL: por tipo de tienda si tiene tienda; si no, por tipo de publicación; si no, Marketplace."""
    key = MALL_FEE_BY_STORE_KIND.get(store_kind or "") or MALL_FEE_BY_LISTING_TYPE.get(listing_type or "") or "marketplace_pct"
    v = fees.get(key)
    return float(v if v is not None else fees.get("marketplace_pct", MALL_FEE_PCT))
# Monedas: 1 moneda = 1 ¢ (100 monedas = 1 USD). Los packs se cobran a la plataforma (venta propia); las monedas no son retirables.
CREDIT_PACKS = {"c100": {"usd": 100, "coins": 100, "name": "100 Octo Oro"}, "c500": {"usd": 500, "coins": 500, "name": "500 Octo Oro"}, "c1000": {"usd": 1000, "coins": 1000, "name": "1 000 Octo Oro"},
                "c5000": {"usd": 5000, "coins": 5000, "name": "5 000 Octo Oro"}, "c10000": {"usd": 10000, "coins": 10000, "name": "10 000 Octo Oro"}}
# Parámetros de monetización (valores iniciales confirmados por el dueño; editables desde el panel admin, nunca fijos en código)
MONETIZATION_DEFAULTS = {
    "stripe_fee_pct": 2.9, "stripe_fee_fixed_minor": 30, "stripe_fee_paid_by": "seller",  # seller | bruno
    "release_days": 0,                     # en espera → disponible (0 = al confirmarse el pago)
    "min_withdrawal_minor": 1000,          # retiro mínimo $10
    "withdrawal_fee_minor": 300,           # fee de retiro $3 (lo paga quien retira)
    "coins_per_usd": 100,                  # 100 monedas = $1
    "views_rate_per_1000_minor": 20,       # $0.20 por cada 1 000 views válidos
    "refund_policy": "negative_balance",   # negative_balance | reverse_transfer
    "onboarding_reminder_days": 7,         # cada cuántos días recordar a quien tiene ingresos sin cuenta de cobros (0 = desactivado)
    "onboarding_reminder_max": 6,          # máximo de recordatorios por usuario
    "currency": "usd",
}


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def is_admin(user: User) -> bool:
    return getattr(user, "role", None) in ("admin", "superadmin") or getattr(user, "is_admin", False)


async def get_fees() -> dict:
    doc = await db.money_settings.find_one({"key": "fees"}, {"_id": 0})
    return {**DEFAULT_FEES, **{k: v for k, v in (doc or {}).items() if k in DEFAULT_FEES}}


async def migrate_mall_fee_25() -> None:
    """Una sola vez: la comisión del B-MALL pasa del 5 % heredado al 2.5 % en todas las claves (si el admin no fijó otro valor distinto de 5)."""
    doc = await db.money_settings.find_one({"key": "fees"}, {"_id": 0}) or {}
    if doc.get("mall_fee_25_applied"):
        return
    upd = {k: MALL_FEE_PCT for k in MALL_FEE_KEYS if doc.get(k) is None or float(doc.get(k)) == 5.0}
    await db.money_settings.update_one({"key": "fees"}, {"$set": {**upd, "mall_fee_25_applied": True, "updated_at": now_iso()}}, upsert=True)


async def get_money_config() -> dict:
    """Porcentajes + parámetros de monetización vigentes (admin > defaults)."""
    fees = await get_fees()
    doc = await db.money_settings.find_one({"key": "monetization"}, {"_id": 0})
    return {**fees, **MONETIZATION_DEFAULTS, **{k: v for k, v in (doc or {}).items() if k in MONETIZATION_DEFAULTS}}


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
