"""Plantillas premium de tarjetas: catálogo, licencias por tarjeta y compra con Octo Oro (la compra con tarjeta va por /money/checkout kind=premium_template)."""
import logging
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from utils.database import db
from utils.security import get_current_user, get_current_user_optional
from models.user import User
from utils.premium_templates import PREMIUM_TEMPLATES, PRICE_USD_MINOR, PRICE_OCTO_A, usd_minor_of, octo_a_of, tier_of, is_premium, card_ref, is_gift_ref, GALLERY_VIDEO_MAX, GALLERY_VIDEO_MAX_SECONDS, GALLERY_VIDEO_TOTAL_SECONDS, BG_VIDEO_MAX_SECONDS
from services import octo as O

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/premium-templates", tags=["premium-templates"])


class OctoPurchase(BaseModel):
    template_id: str
    card_id: str  # id de tarjeta o "store:{id}" (perfil/tarjeta de tienda del MALL)
    currency: str = Field("A", max_length=1)  # solo Octo Oro


def _now():
    from services.mall import now_iso
    return now_iso()


def catalog_items() -> list:
    return [{"id": k, **{x: v[x] for x in ("name", "desc", "kind", "entrance", "decor")}, "tier": tier_of(k), "price_usd": usd_minor_of(k) / 100, "price_octo_a": octo_a_of(k), "palette": {**v["bg"], **v["colors"]}} for k, v in PREMIUM_TEMPLATES.items()]


async def owns_card_ref(card_id: str, user: User) -> dict:
    """Devuelve el objeto (tarjeta o tienda) si pertenece al usuario; 404 si no.
    Con prefijo gift: la tarjeta es de OTRA persona (pública): el pagador regala la plantilla y la licencia queda a nombre del dueño."""
    kind, ref = card_ref(card_id)
    if is_gift_ref(card_id):
        if kind != "card":
            raise HTTPException(status_code=400, detail="Solo se pueden regalar plantillas a tarjetas")
        c = await db.cards.find_one({"id": ref, "is_public": True, "is_draft": {"$ne": True}}, {"_id": 0, "id": 1, "title": 1, "card_design": 1, "card_type": 1, "user_id": 1})
        if not c:
            raise HTTPException(status_code=404, detail="Tarjeta no encontrada o no es pública")
        if c["user_id"] == user.id:
            raise HTTPException(status_code=400, detail="Esta tarjeta es tuya: cómprala desde el editor")
        return {"kind": "card", "id": ref, "name": c.get("title"), "doc": c, "owner_id": c["user_id"], "gift": True}
    if kind == "store":
        s = await db.mall_stores.find_one({"id": ref, "owner_id": user.id, "status": {"$ne": "deleted"}}, {"_id": 0, "id": 1, "name": 1, "design": 1})
        if not s:
            raise HTTPException(status_code=404, detail="Tienda no encontrada")
        return {"kind": "store", "id": ref, "name": s.get("name"), "doc": s}
    c = await db.cards.find_one({"id": ref, "user_id": user.id}, {"_id": 0, "id": 1, "title": 1, "card_design": 1, "card_type": 1})
    if not c:
        raise HTTPException(status_code=404, detail="Tarjeta no encontrada")
    return {"kind": "card", "id": ref, "name": c.get("title"), "doc": c, "owner_id": user.id, "gift": False}


async def notify_gift(owner_id: str, giver_id: str, card_id: str, template_id: str):
    """Aviso al dueño de la tarjeta: alguien le regaló una plantilla premium (queda lista en «Plantillas de esta tarjeta»)."""
    try:
        from routers.posts_feed import _push_notification
        giver = await db.users.find_one({"id": giver_id}, {"_id": 0, "name": 1, "username": 1})
        who = f"@{giver['username']}" if giver and giver.get("username") else (giver or {}).get("name") or "Alguien"
        await _push_notification(user_id=owner_id, actor_id=giver_id, ntype="premium_gift", target_id=card_id, target_type="card",
                                 message=f"{who} te regaló la plantilla premium {PREMIUM_TEMPLATES[template_id]['name']} para tu tarjeta. Actívala desde el editor.")
    except Exception as e:  # noqa: BLE001
        logger.warning("premium gift notification failed: %s", e)
    await send_gift_chat(owner_id, giver_id, card_id, template_id)


async def send_gift_chat(owner_id: str, giver_id: str, card_id: str, template_id: str) -> Optional[str]:
    """Mensaje de chat de quien regala al dueño: la tarjeta (adjunto «card») + la plantilla regalada. Un solo mensaje por regalo."""
    try:
        from routers.posts_feed import ChatRoom, Message, MessageAttachment
        from utils.chat_notify import notify_chat_message
        if owner_id == giver_id:
            return None
        idem = f"premium_gift:{card_id}:{template_id}:{giver_id}"
        if await db.messages.find_one({"gift_key": idem}, {"_id": 1}):
            return None
        card = await db.cards.find_one({"id": card_id}, {"_id": 0, "title": 1, "subtitle": 1, "card_type": 1, "background_color": 1})
        tpl = PREMIUM_TEMPLATES[template_id]
        chat = await db.chats.find_one({"type": "direct", "participants": {"$all": [giver_id, owner_id], "$size": 2}}, {"_id": 0})
        if not chat:
            chat = ChatRoom(type="direct", participants=[giver_id, owner_id], created_by=giver_id).model_dump()
            chat["created_at"], chat["updated_at"] = chat["created_at"].isoformat(), chat["updated_at"].isoformat()
            await db.chats.insert_one(dict(chat))
        title = (card or {}).get("title") or "tu tarjeta"
        content = f"🎁 Te regalé la plantilla premium «{tpl['name']}» para tu tarjeta «{title}». Ya está lista en «Plantillas de esta tarjeta»: actívala desde el editor."
        att = MessageAttachment(type="card", card_id=card_id, card_title=(card or {}).get("title"), card_subtitle=(card or {}).get("subtitle"), card_type=(card or {}).get("card_type"),
                                primary_color=(card or {}).get("background_color"), secondary_color=(card or {}).get("background_color"), kind="premium_gift", share_type="premium_template", share_id=template_id, label=tpl["name"])
        msg = Message(chat_id=chat["id"], sender_id=giver_id, content=content, message_type="card", attachments=[att], read_by=[giver_id]).model_dump()
        msg["created_at"], msg["updated_at"] = msg["created_at"].isoformat(), msg["updated_at"].isoformat()
        msg["gift_key"], msg["mentions"], msg["mentions_map"] = idem, [], {}
        await db.messages.insert_one(dict(msg))
        await db.chats.update_one({"id": chat["id"]}, {"$set": {"last_message_id": msg["id"], "last_message_at": msg["created_at"], "updated_at": msg["updated_at"]}})
        giver = await db.users.find_one({"id": giver_id}, {"_id": 0, "name": 1, "username": 1})
        await notify_chat_message(chat, giver_id, (giver or {}).get("name") or (f"@{giver['username']}" if giver and giver.get("username") else "Alguien"), content, [], True)
        return msg["id"]
    except Exception as e:  # noqa: BLE001
        logger.warning("premium gift chat failed: %s", e)
        return None


async def licensed_ids(card_id: str) -> set:
    kind, ref = card_ref(card_id)
    rows = await db.premium_licenses.find({"target_kind": kind, "target_id": ref, "status": "active"}, {"_id": 0, "template_id": 1}).to_list(50)
    return {r["template_id"] for r in rows}


async def has_license(card_id: str, template_id: str) -> bool:
    kind, ref = card_ref(card_id)
    return bool(await db.premium_licenses.find_one({"target_kind": kind, "target_id": ref, "template_id": template_id, "status": "active"}, {"_id": 0, "id": 1}))


async def grant_license(*, user_id: str, card_id: str, template_id: str, paid_via: str, ledger_id: Optional[str], amount_minor: int, gifted_by: Optional[str] = None, channel_tx_id: Optional[str] = None) -> dict:
    """Crea (idempotente) la licencia de UNA plantilla para UNA tarjeta/tienda a través de la capa única de derechos (services/entitlements).
    Devuelve el documento espejo `premium_licenses` (misma forma de siempre)."""
    from services import entitlements as ENT
    kind, ref = card_ref(card_id)
    existing = await db.premium_licenses.find_one({"target_kind": kind, "target_id": ref, "template_id": template_id, "status": "active"}, {"_id": 0})
    if existing:
        return existing
    channel = ENT.PAID_VIA_TO_CHANNEL.get(paid_via, "legacy")
    res = await ENT.grant(user_id=user_id, product="premium_template", target_kind=kind, target_id=ref, option=template_id, channel=channel, channel_tx_id=channel_tx_id,
                          ledger_id=ledger_id, amount_minor=amount_minor, currency="octo_a" if paid_via == "octo_a" else "usd",
                          meta={"card_id": card_id, "gifted_by": gifted_by}, legacy_extra={"card_id": card_id, "template_name": PREMIUM_TEMPLATES[template_id]["name"], "gifted_by": gifted_by, "legacy_paid_via": paid_via if paid_via not in ENT.PAID_VIA_TO_CHANNEL else None})
    lic = res["legacy"] or res["entitlement"]
    if res["created"] and gifted_by:
        await notify_gift(user_id, gifted_by, ref, template_id)
    return lic


@router.get("")
async def get_catalog(card_id: Optional[str] = None, current_user: Optional[User] = Depends(get_current_user_optional)):
    """Catálogo premium (público). Con `card_id` y sesión del dueño, marca cuáles ya están compradas para esa tarjeta."""
    items = catalog_items()
    lic = set()
    if card_id and current_user:
        try:
            await owns_card_ref(card_id, current_user)
            lic = await licensed_ids(card_id)
        except HTTPException:
            lic = set()
    for it in items:
        it["licensed"] = it["id"] in lic
    bal = None
    if current_user:
        try:
            bal = await O.balance_of(current_user.id, "A")
        except Exception:  # noqa: BLE001
            bal = None
    return {"items": items, "price_usd": PRICE_USD_MINOR / 100, "price_octo_a": PRICE_OCTO_A, "licensed": sorted(lic), "octo_a_balance": bal,
            "limits": {"bg_video_seconds": BG_VIDEO_MAX_SECONDS, "gallery_videos": GALLERY_VIDEO_MAX, "gallery_video_seconds": GALLERY_VIDEO_MAX_SECONDS, "gallery_total_seconds": GALLERY_VIDEO_TOTAL_SECONDS},
            "tiers": {"premium": {"price_usd": 3, "price_octo_a": 300}, "3d": {"price_usd": 5, "price_octo_a": 500}},
            "rule": "Cada compra desbloquea esa plantilla solo para esa tarjeta. Premium: US$ 3 o 300 Octo Oro · 3D: US$ 5 o 500 Octo Oro; no se acepta Plata ni Bronce."}


@router.get("/licenses")
async def my_licenses(card_id: Optional[str] = None, current_user: User = Depends(get_current_user)):
    """«Plantillas de esta tarjeta» (con card_id) o todas las licencias del usuario."""
    q = {"user_id": current_user.id, "status": "active"}
    if card_id:
        kind, ref = card_ref(card_id)
        q.update({"target_kind": kind, "target_id": ref})
    rows = await db.premium_licenses.find(q, {"_id": 0}).sort("created_at", -1).to_list(200)
    givers = {g["id"]: g async for g in db.users.find({"id": {"$in": [r["gifted_by"] for r in rows if r.get("gifted_by")]}}, {"_id": 0, "id": 1, "name": 1, "username": 1})}
    for r in rows:
        g = givers.get(r.get("gifted_by") or "")
        r["gifted_by_name"] = (f"@{g['username']}" if g and g.get("username") else (g or {}).get("name")) if g else None
    return {"licenses": rows}


@router.post("/purchase/octo", status_code=201)
async def purchase_with_octo(body: OctoPurchase, current_user: User = Depends(get_current_user)):
    """Compra con Octo Oro (300). Solo Oro: la Plata y el Bronce no sirven para premium."""
    if body.currency.upper() != "A":
        raise HTTPException(status_code=400, detail={"code": "octo_currency", "message": "Las plantillas premium solo se pagan con Octo Oro (o con tarjeta). No se acepta Octo Plata ni Bronce."})
    if not is_premium(body.template_id):
        raise HTTPException(status_code=404, detail="Plantilla premium no encontrada")
    target = await owns_card_ref(body.card_id, current_user)
    if await has_license(body.card_id, body.template_id):
        raise HTTPException(status_code=409, detail="Esta plantilla ya está comprada para esta tarjeta")
    idem = f"premium:{target['kind']}:{target['id']}:{body.template_id}" + (f":gift:{current_user.id}" if target.get("gift") else "")
    note = f"Plantilla premium {PREMIUM_TEMPLATES[body.template_id]['name']} · {target['name'] or 'tarjeta'}"
    try:
        res = await O.spend(current_user.id, "A", octo_a_of(body.template_id), idem=idem, kind="premium_template", ref={"card_id": body.card_id, "template_id": body.template_id}, note=note)
        if res.get("duplicate"):  # intento anterior revertido (no hay licencia): cobrar con una clave nueva
            idem = f"{idem}:{uuid.uuid4().hex[:8]}"
            await O.spend(current_user.id, "A", octo_a_of(body.template_id), idem=idem, kind="premium_template", ref={"card_id": body.card_id, "template_id": body.template_id}, note=note)
    except O.InsufficientFunds as e:
        raise HTTPException(status_code=402, detail={"code": "octo_insufficient", "currency": "A", "balance": e.balance, "needed": e.needed, "message": f"Saldo de Octo Oro insuficiente: tienes {O.fmt(e.balance, 'A')} y necesitas {O.fmt(e.needed, 'A')}"})
    try:
        ts = _now()
        ledger_id = str(uuid.uuid4())
        # Historial de pagos del usuario (misma lista que Stripe), sin tarifa ni cuenta de vendedor
        await db.ledger_entries.insert_one({"id": ledger_id, "kind": "premium_template", "ref_id": body.card_id, "buyer_id": current_user.id, "seller_id": None, "seller_account": None, "currency": "usd", "status": "paid", "paid_via": "octo_a",
                                            "session_id": None, "payment_intent": f"octo:{ledger_id}", "quantity": 1, "subtotal_minor": usd_minor_of(body.template_id), "shipping_minor": 0, "discount_minor": 0, "discount_code": None, "total_minor": usd_minor_of(body.template_id),
                                            "fee_minor": 0, "fee_pct": 0, "seller_net_minor": 0, "platform_revenue_minor": 0, "refunded_minor": 0, "disputed": False, "octo_a_spent": octo_a_of(body.template_id),
                                            "name": f"{'Regalo · ' if target.get('gift') else ''}Plantilla premium · {PREMIUM_TEMPLATES[body.template_id]['name']} · {target['name'] or 'tarjeta'}", "meta": {"card_id": body.card_id, "template_id": body.template_id, "target_kind": target["kind"], "gift": bool(target.get("gift")), "owner_id": target["owner_id"]},
                                            "created_at": ts, "paid_at": ts, "updated_at": ts})
        lic = await grant_license(user_id=target["owner_id"], card_id=body.card_id, template_id=body.template_id, paid_via="octo_a", ledger_id=ledger_id, amount_minor=usd_minor_of(body.template_id), gifted_by=current_user.id if target.get("gift") else None, channel_tx_id=idem)
    except Exception as e:  # noqa: BLE001 — si no pudimos registrar la compra, devolvemos el Oro
        await O.credit(current_user.id, "A", octo_a_of(body.template_id), idem=f"{idem}:refund", kind="premium_template_refund", ref={"card_id": body.card_id, "template_id": body.template_id}, note="Reverso: compra premium no registrada")
        await db.octo_movements.update_one({"idem": idem}, {"$set": {"status": "reversed"}})
        logger.exception("premium octo purchase failed after spend: %s", e)
        raise HTTPException(status_code=500, detail="No pudimos registrar la compra; te devolvimos los 300 Octo Oro. Intenta de nuevo.")
    bal = await O.balances(current_user.id)
    return {"license": lic, "balances": {k: bal[k]["amount"] for k in ("A", "B", "C")}, "paid_via": "octo_a", "octo_a_spent": octo_a_of(body.template_id)}
