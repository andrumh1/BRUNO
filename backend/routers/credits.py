"""Monedas BRUNO (saldo del espectador en centavos; 100 monedas = 1 USD por defecto, configurable) + catálogo de regalos con comisión y precio congelados por operación.
Cada regalo genera asientos en el libro contable inmutable: creador (70 % por defecto) y plataforma (30 %)."""
import logging
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from utils.security import get_current_user
from utils.database import db
from models.user import User
from services.financial import CREDIT_PACKS, now_iso, is_admin, get_fees, get_money_config, wallet_of, credit_wallet  # noqa: F401
from services import ledger as L

router = APIRouter(prefix="/api/credits", tags=["credits"])
logger = logging.getLogger(__name__)

DEFAULT_GIFTS = [
    ("heart", "Corazón BRUNO", "❤️", 50), ("rose", "Rosa", "🌹", 100), ("clap", "Aplausos", "👏", 200), ("coffee", "Café", "☕", 300), ("star", "Estrella", "⭐", 500),
    ("butterfly", "Mariposa", "🦋", 800), ("fire", "Fuego", "🔥", 1000), ("crown", "Corona", "👑", 1500), ("diamond", "Diamante", "💎", 2500), ("rocket", "Cohete", "🚀", 5000), ("octopus", "Pulpo Dorado", "🐙", 10000),
]


async def ensure_gift_catalog():
    if await db.gift_catalog.count_documents({}) == 0:
        await db.gift_catalog.insert_many([{"id": g[0], "name": g[1], "emoji": g[2], "image_url": None, "animation": "float", "price_minor": g[3], "currency": "usd", "active": True, "sort": i, "created_at": now_iso()} for i, g in enumerate(DEFAULT_GIFTS)])


async def _gift_fee_pct() -> float:
    return float((await get_fees()).get("gift_pct", 30.0))


async def _coins(minor: int) -> int:
    cfg = await get_money_config()
    return int(round(minor * int(cfg["coins_per_usd"]) / 100))



@router.get("/packs")
async def packs():
    cfg = await get_money_config()
    return [{"id": k, **v, "coins": await _coins(v["usd"])} for k, v in CREDIT_PACKS.items()] if cfg else []


@router.get("/gifts")
async def gifts():
    await ensure_gift_catalog()
    docs = await db.gift_catalog.find({"active": True}, {"_id": 0}).sort("sort", 1).to_list(100)
    cfg = await get_money_config()
    return {"gifts": [{**d, "coins": await _coins(d["price_minor"])} for d in docs], "bruno_fee_pct": await _gift_fee_pct(), "creator_pct": 100 - await _gift_fee_pct(), "currency": "usd", "coins_per_usd": int(cfg["coins_per_usd"])}


@router.get("/wallet")
async def wallet(current_user: User = Depends(get_current_user)):
    w = await wallet_of(current_user.id)
    moves = await db.credit_movements.find({"user_id": current_user.id}, {"_id": 0}).sort("created_at", -1).limit(30).to_list(30)
    bal = int(w.get("balance_minor") or 0)
    cfg = await get_money_config()
    return {"balance_minor": bal, "balance": bal / 100, "coins": await _coins(bal), "coins_per_usd": int(cfg["coins_per_usd"]), "currency": "usd", "movements": moves, "packs": [{"id": k, **v, "coins": await _coins(v["usd"])} for k, v in CREDIT_PACKS.items()]}


class GiftBody(BaseModel):
    live_id: str
    gift_id: str
    quantity: int = Field(1, ge=1, le=50)


@router.post("/gift")
async def send_gift(body: GiftBody, current_user: User = Depends(get_current_user)):
    """Gasto de créditos: débito atómico (sin saldo negativo ni doble gasto) + regalo + ingreso del creador en una operación."""
    from routers.lives import _broadcast
    live = await db.lives.find_one({"id": body.live_id, "status": "live"}, {"_id": 0, "id": 1, "host_id": 1, "allow_gifts": 1, "banned_user_ids": 1, "is_private": 1})
    if not live:
        raise HTTPException(status_code=404, detail="El live no está activo")
    if live.get("allow_gifts") is False:
        raise HTTPException(status_code=403, detail="El anfitrión desactivó los regalos")
    if live["host_id"] == current_user.id:
        raise HTTPException(status_code=400, detail="No puedes regalarte a ti mismo")
    if current_user.id in (live.get("banned_user_ids") or []):
        raise HTTPException(status_code=403, detail="No puedes interactuar en este live")
    if live.get("is_private") and not await db.live_access.find_one({"live_id": live["id"], "user_id": current_user.id, "revoked": {"$ne": True}}, {"_id": 0, "id": 1}):
        raise HTTPException(status_code=403, detail="No tienes acceso a este live")
    await ensure_gift_catalog()
    g = await db.gift_catalog.find_one({"id": body.gift_id, "active": True}, {"_id": 0})
    if not g:
        raise HTTPException(status_code=404, detail="Regalo no disponible")
    total = int(g["price_minor"]) * body.quantity
    pct = await _gift_fee_pct()
    fee = int(round(total * pct / 100))
    w = await wallet_of(current_user.id)
    debited = await db.credit_wallets.find_one_and_update({"user_id": current_user.id, "balance_minor": {"$gte": total}}, {"$inc": {"balance_minor": -total}, "$set": {"updated_at": now_iso()}})
    if not debited:
        raise HTTPException(status_code=402, detail={"code": "credits_required", "message": "Saldo insuficiente", "balance_minor": int(w.get("balance_minor") or 0), "needed_minor": total, "currency": "usd"})
    ts = now_iso()
    ledger = {"id": str(uuid.uuid4()), "kind": "gift", "ref_id": live["id"], "buyer_id": current_user.id, "seller_id": live["host_id"], "seller_account": None, "currency": "usd", "subtotal_minor": total, "discount_minor": 0, "discount_code": None,
              "shipping_minor": 0, "total_minor": total, "fee_pct": pct, "fee_minor": fee, "seller_net_minor": total - fee, "platform_revenue_minor": fee, "refunded_minor": 0, "disputed": False, "status": "paid", "paid_via": "credits",
              "session_id": None, "payment_intent": f"credits:{uuid.uuid4().hex[:12]}", "meta": {"live_id": live["id"], "gift_id": g["id"], "quantity": body.quantity, "gift_price_minor": g["price_minor"]}, "name": f"{g['emoji']} {g['name']} ×{body.quantity}",
              "quantity": body.quantity, "created_at": ts, "paid_at": ts, "updated_at": ts}
    await db.ledger_entries.insert_one(dict(ledger))
    await db.credit_movements.insert_one({"id": str(uuid.uuid4()), "user_id": current_user.id, "kind": "gift", "amount_minor": -total, "currency": "usd", "ledger_id": ledger["id"], "live_id": live["id"], "note": ledger["name"], "created_at": ts})
    gift_doc = {"id": str(uuid.uuid4()), "live_id": live["id"], "from_user_id": current_user.id, "sender_name": current_user.name, "receiver_id": live["host_id"], "gift_id": g["id"], "gift_type": g["id"], "emoji": g["emoji"], "name": g["name"],
                "quantity": body.quantity, "amount_minor": total, "fee_pct": pct, "fee_minor": fee, "creator_net_minor": total - fee, "currency": "usd", "paid": True, "paid_via": "credits", "ledger_id": ledger["id"], "created_at": ts}
    await db.live_gifts.insert_one(dict(gift_doc))
    # Libro contable: el creador recibe su % y la plataforma el fee (la tarifa Stripe ya se absorbió al vender las monedas). Idempotente por regalo.
    try:
        await L.post_entry(idem_key=f"gift:{gift_doc['id']}:creator", user_id=live["host_id"], source="gift", gross_minor=total, stripe_fee_minor=0, bruno_fee_minor=fee, net_minor=total - fee, fee_pct=pct,
                           ref={"gift_id": gift_doc["id"], "live_id": live["id"], "buyer_id": current_user.id, "ledger_entry_id": ledger["id"], "payment_intent": ledger["payment_intent"]}, name=ledger["name"], meta={"coins": await _coins(total)})
        await L.post_entry(idem_key=f"gift:{gift_doc['id']}:platform", user_id=L.PLATFORM, source="gift", gross_minor=total, stripe_fee_minor=0, bruno_fee_minor=fee, net_minor=-(total - fee), fee_pct=pct,
                           ref={"gift_id": gift_doc["id"], "live_id": live["id"], "buyer_id": current_user.id, "seller_id": live["host_id"], "payment_intent": ledger["payment_intent"]}, name=f"Reparto regalo · {ledger['name']}", release_days=0)
        await L.check_withdraw_ready(live["host_id"])
    except Exception as e:
        logger.error(f"gift ledger failed {gift_doc['id']}: {e}")
    await db.lives.update_one({"id": live["id"]}, {"$inc": {"total_gifts": body.quantity, "paid_gift_revenue_minor": total, "gift_creator_net_minor": total - fee}})
    await _broadcast(live["id"], {"type": "gift", "gift_type": g["id"], "emoji": g["emoji"], "name": g["name"], "amount": body.quantity, "value": total / 100, "paid": True, "currency": "usd", "user_name": current_user.name or "Alguien", "animation": g.get("animation", "float")})
    new_bal = int(debited.get("balance_minor", 0)) - total
    return {"sent": True, "gift": {"id": g["id"], "name": g["name"], "emoji": g["emoji"]}, "quantity": body.quantity, "total_minor": total, "coins_spent": await _coins(total), "balance_minor": new_bal, "coins": await _coins(new_bal)}


class GiftPatch(BaseModel):
    name: Optional[str] = None
    emoji: Optional[str] = None
    image_url: Optional[str] = None
    animation: Optional[str] = None
    price: Optional[float] = Field(None, ge=0.5)
    active: Optional[bool] = None
    sort: Optional[int] = None


@router.get("/admin/gifts")
async def admin_gifts(current_user: User = Depends(get_current_user)):
    if not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Solo administración")
    await ensure_gift_catalog()
    return await db.gift_catalog.find({}, {"_id": 0}).sort("sort", 1).to_list(200)


@router.patch("/admin/gifts/{gift_id}")
async def admin_patch_gift(gift_id: str, body: GiftPatch, current_user: User = Depends(get_current_user)):
    if not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Solo administración")
    changes = {k: v for k, v in body.model_dump().items() if v is not None and k != "price"}
    if body.price is not None:
        changes["price_minor"] = int(round(body.price * 100))
    if not changes:
        raise HTTPException(status_code=400, detail="Nada que cambiar")
    changes["updated_at"] = now_iso()
    r = await db.gift_catalog.update_one({"id": gift_id}, {"$set": changes})
    if not r.matched_count:
        raise HTTPException(status_code=404, detail="Regalo no encontrado")
    return await db.gift_catalog.find_one({"id": gift_id}, {"_id": 0})
