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
    try:  # regalos v2 por categorías (solo agrega los que falten)
        from routers.live_plus import ensure_gifts_v2
        await ensure_gifts_v2()
    except Exception as e:
        logger.warning(f"gifts v2: {e}")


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
async def gifts(live_id: Optional[str] = None):
    """Catálogo global + regalos personalizados del anfitrión del live (si se indica live_id)."""
    await ensure_gift_catalog()
    docs = await db.gift_catalog.find({"active": True}, {"_id": 0}).sort([("price_minor", 1), ("sort", 1)]).to_list(200)
    cfg = await get_money_config()
    from services import octo as O
    ocfg = await O.get_config()
    custom, host = [], None
    if live_id and ocfg["custom_gifts"].get("enabled", True):
        live = await db.lives.find_one({"id": live_id}, {"_id": 0, "host_id": 1})
        if live:
            host = await db.users.find_one({"id": live["host_id"]}, {"_id": 0, "id": 1, "username": 1, "name": 1})
            for g in await db.creator_gifts.find({"creator_id": live["host_id"], "active": True}, {"_id": 0}).sort([("featured", -1), ("sort", 1), ("created_at", 1)]).to_list(50):
                custom.append({**g, "custom": True, "featured": bool(g.get("featured")), "prices": {k: (v if k in g.get("accepted", []) else None) for k, v in O.prices_for_minor(g["price_minor"], ocfg).items()}})
    from routers.live_plus import tier_for, CATEGORIES
    recipients = []
    if live_id:
        lv = await db.lives.find_one({"id": live_id}, {"_id": 0})
        if lv:
            from routers.live_plus import gift_recipients
            recipients = list((await gift_recipients(lv)).values())
            from services import octo_goals as OG  # noqa: PLC0415
            for r in recipients:
                r["octo_active"] = await OG.is_active(r["id"])
    return {"gifts": [{**d, "tier": d.get("tier") or tier_for(d["price_minor"]), "category": d.get("category") or "bruno", "coins": await _coins(d["price_minor"]), "prices": O.prices_for_minor(d["price_minor"], ocfg), "accepted": list(O.CURRENCIES)} for d in docs], "custom": custom, "host": host,
            "categories": CATEGORIES, "recipients": recipients,
            "bruno_fee_pct": await _gift_fee_pct(), "creator_pct": 100 - await _gift_fee_pct(), "currency": "usd", "coins_per_usd": int(cfg["coins_per_usd"]), "octo_names": ocfg["names"], "octo_short": ocfg["short"], "octo_unit": ocfg["unit"], "octo_rates": ocfg["rates"]}


@router.get("/wallet")
async def wallet(current_user: User = Depends(get_current_user)):
    w = await wallet_of(current_user.id)
    moves = await db.credit_movements.find({"user_id": current_user.id}, {"_id": 0}).sort("created_at", -1).limit(30).to_list(30)
    bal = int(w.get("balance_minor") or 0)
    cfg = await get_money_config()
    from services import octo as O
    ob = await O.balances(current_user.id)
    return {"balance_minor": ob["A"]["amount"], "balance": ob["A"]["usd"], "coins": ob["A"]["amount"], "coins_per_usd": int(cfg["coins_per_usd"]), "currency": "usd", "movements": moves, "octo": ob,
            "packs": [{"id": k, **v, "coins": await _coins(v["usd"])} for k, v in CREDIT_PACKS.items()]}


class GiftBody(BaseModel):
    live_id: str
    gift_id: str
    quantity: int = Field(1, ge=1, le=50)
    to_user_id: Optional[str] = None  # invitado o rival de batalla; por defecto el anfitrión
    currency: str = "A"  # A=Octo Oro | B=Octo Plata | C=Octo Bronce — el creador recibe la MISMA moneda menos el corte de plataforma


@router.post("/gift")
async def send_gift(body: GiftBody, current_user: User = Depends(get_current_user)):
    """Regalo pagado con Octo Oro, Plata o Bronce: débito atómico (sin saldo negativo ni doble gasto) + regalo + ingreso del creador en la MISMA moneda menos el corte (30 %).
    Sin tarifa Stripe en ningún caso (la de Oro ya se absorbió al comprarlo); el corte usa la regla única de redondeo de la configuración Octo y siempre cuadra."""
    from routers.lives import _broadcast
    from services import octo as O
    cur = (body.currency or "A").upper()
    if cur not in O.CURRENCIES:
        raise HTTPException(status_code=400, detail="Moneda no válida (Octo Oro, Plata o Bronce)")
    live = await db.lives.find_one({"id": body.live_id, "status": "live"}, {"_id": 0, "id": 1, "host_id": 1, "host_name": 1, "allow_gifts": 1, "banned_user_ids": 1, "is_private": 1, "guests": 1})
    if not live:
        raise HTTPException(status_code=404, detail="El live no está activo")
    if live.get("allow_gifts") is False:
        raise HTTPException(status_code=403, detail="El anfitrión desactivó los regalos")
    from routers import live_plus as LP
    receiver_id = live["host_id"]
    if body.to_user_id and body.to_user_id != live["host_id"]:
        rec = await LP.gift_recipients(live)
        if body.to_user_id not in rec:
            raise HTTPException(status_code=400, detail="Esa persona no puede recibir regalos en este live")
        receiver_id = body.to_user_id
    if receiver_id == current_user.id:
        raise HTTPException(status_code=400, detail="No puedes regalarte a ti mismo")
    from services import octo_goals as OG  # noqa: PLC0415
    if not await OG.is_active(receiver_id):
        raise HTTPException(status_code=403, detail=OG.inactive_detail(OG.OctoInactive(receiver_id, "recipient")))
    if current_user.id in (live.get("banned_user_ids") or []):
        raise HTTPException(status_code=403, detail="No puedes interactuar en este live")
    if live.get("is_private") and not await db.live_access.find_one({"live_id": live["id"], "user_id": current_user.id, "revoked": {"$ne": True}}, {"_id": 0, "id": 1}):
        raise HTTPException(status_code=403, detail="No tienes acceso a este live")
    await ensure_gift_catalog()
    ocfg = await O.get_config()
    g = await db.gift_catalog.find_one({"id": body.gift_id, "active": True}, {"_id": 0})
    is_custom = False
    if not g:  # regalo personalizado: solo los del anfitrión de ESTE live
        g = await db.creator_gifts.find_one({"id": body.gift_id, "creator_id": live["host_id"], "active": True}, {"_id": 0})
        is_custom = bool(g)
        if is_custom and not ocfg["custom_gifts"].get("enabled", True):
            g = None
    if not g:
        raise HTTPException(status_code=404, detail="Regalo no disponible")
    if is_custom and cur not in (g.get("accepted") or []):
        raise HTTPException(status_code=400, detail=f"Este regalo solo acepta {', '.join(O.short(x, ocfg) for x in g.get('accepted') or [])}")
    g["emoji"] = g.get("emoji") or "🎁"; g.setdefault("animation", "float")
    total_minor = int(g["price_minor"]) * body.quantity
    total = O.prices_for_minor(total_minor, ocfg)[cur]  # precio en la moneda elegida (equivalencia de configuración)
    pct = await _gift_fee_pct()
    fee, _net = O.split_cut(total, pct, ocfg)  # regla única de redondeo: fee + neto == total
    gift_doc_id = str(uuid.uuid4())
    name = f"{g['emoji']} {g['name']} ×{body.quantity}"
    try:
        sp = await O.spend(current_user.id, cur, total, idem=f"gift:{gift_doc_id}:spend", kind="gift_sent", ref={"gift_id": gift_doc_id, "live_id": live["id"], "to_user_id": receiver_id}, note=f"Regalo {name}")
    except O.InsufficientFunds as e:
        raise HTTPException(status_code=402, detail={"code": "credits_required", "message": f"Saldo insuficiente en {O.short(cur, ocfg)}: tienes {O.fmt(e.balance, cur, ocfg)} y necesitas {O.fmt(e.needed, cur, ocfg)}", "currency": cur, "balance": e.balance, "needed": e.needed,
                                                     "balance_minor": e.balance if cur == "A" else None, "needed_minor": e.needed if cur == "A" else None})
    ts = now_iso()
    ledger_id = None
    if cur == "A":
        ledger = {"id": str(uuid.uuid4()), "kind": "gift", "ref_id": live["id"], "buyer_id": current_user.id, "seller_id": receiver_id, "seller_account": None, "currency": "usd", "subtotal_minor": total, "discount_minor": 0, "discount_code": None,
                  "shipping_minor": 0, "total_minor": total, "fee_pct": pct, "fee_minor": fee, "seller_net_minor": total - fee, "platform_revenue_minor": fee, "refunded_minor": 0, "disputed": False, "status": "paid", "paid_via": "octo_a",
                  "session_id": None, "payment_intent": f"credits:{uuid.uuid4().hex[:12]}", "meta": {"live_id": live["id"], "gift_id": g["id"], "quantity": body.quantity, "gift_price_minor": g["price_minor"], "octo_currency": "A"}, "name": name,
                  "quantity": body.quantity, "created_at": ts, "paid_at": ts, "updated_at": ts}
        await db.ledger_entries.insert_one(dict(ledger))
        ledger_id = ledger["id"]
    gift_doc = {"id": gift_doc_id, "live_id": live["id"], "from_user_id": current_user.id, "sender_name": current_user.name, "receiver_id": receiver_id, "gift_id": g["id"], "gift_type": g["id"], "emoji": g["emoji"], "name": g["name"],
                "quantity": body.quantity, "amount_minor": total_minor if cur == "A" else 0, "amount": total, "octo_currency": cur, "fee_pct": pct, "fee_minor": fee, "creator_net_minor": total - fee, "currency": "usd" if cur == "A" else f"octo_{cur.lower()}",
                "paid": True, "paid_via": f"octo_{cur.lower()}", "ledger_id": ledger_id, "custom": is_custom, "image_url": g.get("image_url"), "animation": g.get("animation", "float"), "created_at": ts}
    await db.live_gifts.insert_one(dict(gift_doc))
    if cur == "A":
        # Libro contable (dinero): el creador recibe su % y la plataforma el fee (la tarifa Stripe ya se absorbió al vender Octo A). Idempotente por regalo.
        try:
            await L.post_entry(idem_key=f"gift:{gift_doc_id}:creator", user_id=receiver_id, source="gift", gross_minor=total, stripe_fee_minor=0, bruno_fee_minor=fee, net_minor=total - fee, fee_pct=pct,
                               ref={"gift_id": gift_doc_id, "live_id": live["id"], "buyer_id": current_user.id, "ledger_entry_id": ledger_id, "payment_intent": ledger["payment_intent"]}, name=name, meta={"octo": "A"})
            await L.post_entry(idem_key=f"gift:{gift_doc_id}:platform", user_id=L.PLATFORM, source="gift", gross_minor=total, stripe_fee_minor=0, bruno_fee_minor=fee, net_minor=-(total - fee), fee_pct=pct,
                               ref={"gift_id": gift_doc_id, "live_id": live["id"], "buyer_id": current_user.id, "seller_id": receiver_id, "payment_intent": ledger["payment_intent"]}, name=f"Reparto regalo · {name}", release_days=0)
            await L.check_withdraw_ready(receiver_id)
        except Exception as e:
            logger.error(f"gift ledger failed {gift_doc_id}: {e}")
        await db.lives.update_one({"id": live["id"]}, {"$inc": ({"total_gifts": body.quantity, "paid_gift_revenue_minor": total, "gift_creator_net_minor": total - fee} if receiver_id == live["host_id"] else {"total_gifts": body.quantity, "guest_gift_revenue_minor": total})})
    else:
        # B/C: el creador recibe la misma moneda menos el corte; el corte queda registrado a nombre de la plataforma (fuera de circulación de usuarios).
        await O.credit(receiver_id, cur, total - fee, idem=f"gift:{gift_doc_id}:creator", kind="gift_received", ref={"gift_id": gift_doc_id, "live_id": live["id"], "from_user_id": current_user.id, "gross": total, "fee": fee, "fee_pct": pct}, note=f"Regalo {name} de {current_user.name or 'alguien'}")
        if fee:
            await O.credit(O.PLATFORM, cur, fee, idem=f"gift:{gift_doc_id}:platform", kind="gift_fee", ref={"gift_id": gift_doc_id, "live_id": live["id"], "from_user_id": current_user.id, "to_user_id": receiver_id}, note=f"Corte {pct:g} % · {name}")
        await db.lives.update_one({"id": live["id"]}, {"$inc": ({"total_gifts": body.quantity, f"octo_{cur.lower()}_gift_total": total, f"octo_{cur.lower()}_gift_creator_net": total - fee} if receiver_id == live["host_id"] else {"total_gifts": body.quantity, f"octo_{cur.lower()}_guest_gift_total": total})})
    sender = {"id": current_user.id, "name": current_user.name, "avatar_url": getattr(current_user, "avatar_url", None)}
    extra = {}
    try:
        extra = await LP.on_gift(live, receiver_id, sender, g, body.quantity)
    except Exception as e:
        logger.error(f"on_gift {gift_doc_id}: {e}")
    rec_name = None
    if receiver_id != live["host_id"]:
        ru = await db.users.find_one({"id": receiver_id}, {"_id": 0, "name": 1})
        rec_name = (ru or {}).get("name")
    payload = {"type": "new_gift", "gift": {"id": gift_doc_id, "gift_type": g["id"], "emoji": g["emoji"], "name": g["name"], "image_url": g.get("image_url"), "amount": body.quantity, "value": total / 100 if cur == "A" else total, "paid": True,
               "currency": "usd" if cur == "A" else f"octo_{cur.lower()}", "octo_currency": cur, "sender_name": current_user.name or "Alguien", "sender_id": current_user.id, "sender_avatar": sender["avatar_url"],
               "animation": g.get("animation", "float"), "custom": is_custom, "price_minor": int(g["price_minor"]), "tier": g.get("tier") or LP.tier_for(g["price_minor"]), "category": g.get("category"),
               "receiver_id": receiver_id, "receiver_name": rec_name, "points": extra.get("points")}}
    await _broadcast(live["id"], payload)
    b = await LP.active_battle_for(live["id"])
    if b and b.get("kind") == "lives":
        for lid in b["live_ids"]:
            if lid != live["id"]:
                await _broadcast(lid, payload)
    bal = await O.balances(current_user.id)
    return {"sent": True, "gift": {"id": g["id"], "name": g["name"], "emoji": g["emoji"]}, "quantity": body.quantity, "currency": cur, "total": total, "total_minor": total_minor if cur == "A" else None,
            "coins_spent": total if cur == "A" else None, "balance_minor": bal["A"]["amount"], "coins": bal["A"]["amount"], "balances": {k: bal[k]["amount"] for k in ("A", "B", "C")}, "creator_received": total - fee}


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
