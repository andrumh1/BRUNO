"""Compras en tiendas (Apple IAP / Google Play) → capa única de derechos (services/entitlements). Fase 2: SOLO servidor, flag `native_store_billing` apagado.
Productos consumibles (una compra = un derecho para UNA tarjeta/tienda): bruno.template.premium (US$3) y bruno.activation.cardtype (US$5),
mismo id en ambas tiendas salvo override por entorno. Idempotente por (plataforma, id de transacción); una transacción pertenece a UNA cuenta."""
import logging
import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import HTTPException
from pymongo import ASCENDING
from pymongo.errors import DuplicateKeyError

from models.user import User
from services import entitlements as ENT
from services import store_apple as APPLE
from services import store_google as GOOGLE
from utils import features as FEAT
from utils import premium_templates as PT
from utils.database import db

logger = logging.getLogger(__name__)

FLAG = "native_store_billing"
PLATFORM_CHANNEL = {"ios": "apple_iap", "android": "google_play"}
PLATFORM_PI = {"ios": "apple", "android": "google"}  # prefijo del pseudo payment_intent en ledger_entries


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


async def ensure_indexes() -> None:
    await db.store_transactions.create_index([("platform", ASCENDING), ("tx_id", ASCENDING)], unique=True, name="uniq_store_tx")
    await db.store_transactions.create_index([("user_id", ASCENDING), ("created_at", ASCENDING)])
    await db.store_notifications.create_index([("platform", ASCENDING), ("notification_id", ASCENDING)], unique=True, name="uniq_store_notification")
    await db.store_notifications.create_index("at")


# ───────────────────────── catálogo ─────────────────────────
async def catalog() -> list:
    import os
    from routers.card_activation import get_pricing
    pricing = await get_pricing()
    from routers.card_activation import PAID_TYPES as CA_PAID, price_for  # noqa: PLC0415
    TYPE_PRICED = ("invitacion", "evento")
    inv_p = price_for(pricing, "invitacion")
    evt_p = price_for(pricing, "evento")
    return [
        {"product": "premium_template", "sku": ENT.PRODUCTS["premium_template"]["sku"], "ios_product_id": os.environ.get("APPLE_IAP_PRODUCT_PREMIUM") or "bruno.template.premium",
         "android_product_id": os.environ.get("GOOGLE_PLAY_PRODUCT_PREMIUM") or "bruno.template.premium", "price_usd_minor": PT.PRICE_USD_MINOR, "octo_a": PT.PRICE_OCTO_A, "consumable": True,
         "title": {"es": "Plantilla premium (una tarjeta)", "en": "Premium template (one card)"}, "claim": {"card_id": "id | store:<id> | gift:<id>", "option": "template_id"}, "tier": "premium"},
        {"product": "premium_template", "sku": "bruno.template.premium3d", "ios_product_id": os.environ.get("APPLE_IAP_PRODUCT_PREMIUM_3D") or "bruno.template.premium3d",
         "android_product_id": os.environ.get("GOOGLE_PLAY_PRODUCT_PREMIUM_3D") or "bruno.template.premium3d", "price_usd_minor": PT.TIER_PRICES["3d"]["usd_minor"], "octo_a": PT.TIER_PRICES["3d"]["octo_a"], "consumable": True,
         "title": {"es": "Plantilla 3D (una tarjeta)", "en": "3D template (one card)"}, "claim": {"card_id": "id | store:<id> | gift:<id>", "option": "template_id"}, "tier": "3d"},
        {"product": "card_activation", "sku": ENT.PRODUCTS["card_activation"]["sku"], "ios_product_id": os.environ.get("APPLE_IAP_PRODUCT_ACTIVATION") or "bruno.activation.cardtype",
         "android_product_id": os.environ.get("GOOGLE_PLAY_PRODUCT_ACTIVATION") or "bruno.activation.cardtype", "price_usd_minor": int(pricing["usd_minor"]), "octo_a": int(pricing["octo_a"]), "consumable": True,
         "title": {"es": "Activación de tarjeta (una tarjeta)", "en": "Card activation (one card)"}, "claim": {"card_id": "id", "option": None},
         "card_types": [t for t in CA_PAID if t not in TYPE_PRICED]},
        # Invitación: tarifa propia (envíos ilimitados + plantillas de invitación exclusivas)
        {"product": "card_activation", "sku": "bruno.activation.invitation", "ios_product_id": os.environ.get("APPLE_IAP_PRODUCT_INVITATION") or "bruno.activation.invitation",
         "android_product_id": os.environ.get("GOOGLE_PLAY_PRODUCT_INVITATION") or "bruno.activation.invitation", "price_usd_minor": inv_p["usd_minor"], "octo_a": inv_p["octo_a"], "consumable": True,
         "title": {"es": "Invitación BRUNO (envíos ilimitados)", "en": "BRUNO invitation (unlimited sends)"}, "claim": {"card_id": "id", "option": None}, "card_types": ["invitacion"]},
        {"product": "card_activation", "sku": "bruno.activation.event", "ios_product_id": os.environ.get("APPLE_IAP_PRODUCT_EVENT") or "bruno.activation.event",
         "android_product_id": os.environ.get("GOOGLE_PLAY_PRODUCT_EVENT") or "bruno.activation.event", "price_usd_minor": evt_p["usd_minor"], "octo_a": evt_p["octo_a"], "consumable": True,
         "title": {"es": "Evento BRUNO (plantillas de evento y publicación)", "en": "BRUNO event (event templates and publishing)"}, "claim": {"card_id": "id", "option": None}, "card_types": ["evento"]},
        # Cuerpo premium del avatar del B-Mall 3D: consumible de US$3; cada compra desbloquea UN cuerpo para siempre en la cuenta
        {"product": "avatar_body", "sku": ENT.PRODUCTS["avatar_body"]["sku"], "ios_product_id": os.environ.get("APPLE_IAP_PRODUCT_AVATAR_BODY") or "bruno.avatar.body",
         "android_product_id": os.environ.get("GOOGLE_PLAY_PRODUCT_AVATAR_BODY") or "bruno.avatar.body", "price_usd_minor": ENT.PRODUCTS["avatar_body"]["price_usd_minor"], "consumable": True,
         "title": {"es": "Cuerpo premium de avatar (uno)", "en": "Premium avatar body (one)"}, "claim": {"card_id": "me", "option": "body"}},
    ]


async def product_for(platform: str, store_product_id: str) -> Optional[dict]:
    key = "ios_product_id" if platform == "ios" else "android_product_id"
    return next((p for p in await catalog() if p[key] == store_product_id), None)


# ───────────────────────── concesión desde una transacción verificada ─────────────────────────
RECLAIMABLE = ("rejected", "error", "already_entitled")
STALE_PROCESSING_SECONDS = 600


def reclaimable(rec: dict) -> bool:
    """La compra se pagó pero no dejó derecho: reclamo inválido, error del servidor, objetivo que ya tenía el derecho, o atascada en «processing»."""
    if rec.get("status") in RECLAIMABLE:
        return True
    if rec.get("status") == "processing":
        try:
            age = (datetime.now(timezone.utc) - datetime.fromisoformat(rec.get("updated_at") or rec.get("created_at"))).total_seconds()
        except (TypeError, ValueError):
            return True
        return age > STALE_PROCESSING_SECONDS
    return False


async def grant_store_purchase(*, user: User, platform: str, tx: dict, claim: dict) -> dict:
    """tx: transacción YA verificada con la tienda {tx_id, product_id, revoked, account_token, order_id?, environment?, quantity?}.
    claim: {product, card_id, option}. Idempotente: la misma transacción nunca concede dos veces ni cambia de cuenta."""
    channel = PLATFORM_CHANNEL[platform]
    existing = await db.store_transactions.find_one({"platform": platform, "tx_id": tx["tx_id"]}, {"_id": 0})
    if existing and existing["user_id"] != user.id:
        raise HTTPException(status_code=409, detail={"code": "tx_other_account", "message": "Esta compra ya está asociada a otra cuenta"})
    if existing and not reclaimable(existing):
        return {"status": "already_processed", "result": existing.get("status"), "product": existing.get("product"), "card_id": existing.get("card_id"), "option": existing.get("option"), "entitlement_id": existing.get("entitlement_id")}
    if tx.get("account_token") and tx["account_token"] != user.id:
        raise HTTPException(status_code=409, detail={"code": "tx_other_account", "message": "Esta compra pertenece a otra cuenta"})
    if tx.get("revoked"):
        raise HTTPException(status_code=409, detail={"code": "tx_revoked", "message": "Esta compra fue reembolsada o revocada por la tienda"})
    prod = await product_for(platform, tx["product_id"])
    if not prod or prod["product"] != claim.get("product"):
        raise HTTPException(status_code=400, detail={"code": "product_mismatch", "message": "El producto de la tienda no coincide con lo solicitado"})
    card_id, option = claim.get("card_id") or "", claim.get("option")
    ts = _now()
    rec = {"id": (existing or {}).get("id") or str(uuid.uuid4()), "platform": platform, "channel": channel, "tx_id": tx["tx_id"], "original_tx_id": tx.get("original_tx_id"), "order_id": tx.get("order_id"), "product_id": tx["product_id"],
           "product": prod["product"], "user_id": user.id, "card_id": card_id, "option": option, "environment": tx.get("environment"), "quantity": tx.get("quantity") or 1,
           "status": "processing", "ledger_id": None, "entitlement_id": None, "created_at": (existing or {}).get("created_at") or ts, "updated_at": ts}
    if existing:  # reclamo anterior rechazado / con error / ya tenía el derecho / atascado: se reintenta sobre el MISMO registro (nunca un segundo derecho)
        r = await db.store_transactions.update_one({"id": rec["id"], "status": existing["status"], "updated_at": existing.get("updated_at")}, {"$set": rec})
        if not r.modified_count:
            return await grant_store_purchase(user=user, platform=platform, tx=tx, claim=claim)
    else:
        try:  # reclamar la transacción primero: dos verificaciones simultáneas no conceden dos veces
            await db.store_transactions.insert_one(dict(rec))
        except DuplicateKeyError:
            return await grant_store_purchase(user=user, platform=platform, tx=tx, claim=claim)
    try:
        if prod["product"] == "premium_template":
            out = await _grant_premium(user, platform, channel, tx, card_id, option, prod)
        elif prod["product"] == "avatar_body":
            out = await _grant_avatar_body(user, platform, channel, tx, option, prod)
        else:
            out = await _grant_activation(user, platform, channel, tx, card_id, prod)
    except HTTPException as e:  # la tienda cobró pero el reclamo es inválido: queda «rejected» y el cliente puede reintentar con datos correctos
        await db.store_transactions.update_one({"id": rec["id"]}, {"$set": {"status": "rejected", "error": str(e.detail)[:200], "updated_at": _now()}})
        raise
    except Exception as e:  # noqa: BLE001
        await db.store_transactions.update_one({"id": rec["id"]}, {"$set": {"status": "error", "error": str(e)[:200], "updated_at": _now()}})
        logger.exception("store grant failed %s/%s: %s", platform, tx["tx_id"], e)
        raise HTTPException(status_code=500, detail="No pudimos registrar la compra; vuelve a intentar con «Restaurar compras»")
    await db.store_transactions.update_one({"id": rec["id"]}, {"$set": {"status": out["status"], "ledger_id": out.get("ledger_id"), "entitlement_id": out.get("entitlement_id"), "updated_at": _now()}})
    return {**out, "product": prod["product"], "card_id": card_id, "option": option}


def _ledger(kind: str, *, platform: str, channel: str, tx: dict, user_id: str, ref_id: str, total_minor: int, name: str, meta: dict) -> dict:
    ts = _now()
    return {"id": str(uuid.uuid4()), "kind": kind, "ref_id": ref_id, "buyer_id": user_id, "seller_id": None, "seller_account": None, "currency": "usd", "status": "paid", "paid_via": channel,
            "session_id": None, "payment_intent": f"{PLATFORM_PI[platform]}:{tx['tx_id']}", "quantity": 1, "subtotal_minor": total_minor, "shipping_minor": 0, "discount_minor": 0, "discount_code": None, "total_minor": total_minor,
            "fee_minor": 0, "fee_pct": 0, "seller_net_minor": 0, "platform_revenue_minor": 0, "refunded_minor": 0, "disputed": False, "name": name,
            "store": {"platform": platform, "tx_id": tx["tx_id"], "original_tx_id": tx.get("original_tx_id"), "order_id": tx.get("order_id"), "product_id": tx["product_id"], "environment": tx.get("environment")},
            "meta": meta, "created_at": ts, "paid_at": ts, "updated_at": ts}


async def _grant_premium(user: User, platform: str, channel: str, tx: dict, card_id: str, option: Optional[str], prod: dict) -> dict:
    from routers import premium_templates as PTR
    if not option or not PT.is_premium(option):
        raise HTTPException(status_code=400, detail={"code": "bad_claim", "message": "Plantilla premium no válida"})
    if prod.get("tier", "premium") != PT.tier_of(option):  # el producto pagado en la tienda debe ser de la misma línea (US$3 o US$5)
        raise HTTPException(status_code=400, detail={"code": "bad_claim", "message": "Esta compra no corresponde a la línea de la plantilla elegida"})
    target = await PTR.owns_card_ref(card_id, user)
    if await PTR.has_license(card_id, option):
        return {"status": "already_entitled", "entitlement_id": None, "ledger_id": None}
    name = f"{'Regalo · ' if target.get('gift') else ''}Plantilla premium · {PT.PREMIUM_TEMPLATES[option]['name']} · {target['name'] or 'tarjeta'}"
    led = _ledger("premium_template", platform=platform, channel=channel, tx=tx, user_id=user.id, ref_id=card_id, total_minor=prod["price_usd_minor"], name=name,
                  meta={"card_id": card_id, "template_id": option, "target_kind": target["kind"], "gift": bool(target.get("gift")), "owner_id": target["owner_id"]})
    lic = await PTR.grant_license(user_id=target["owner_id"], card_id=card_id, template_id=option, paid_via=channel, ledger_id=led["id"], amount_minor=prod["price_usd_minor"],
                                  gifted_by=user.id if target.get("gift") else None, channel_tx_id=tx["tx_id"])
    await db.ledger_entries.insert_one(dict(led))  # el historial registra el pago SOLO cuando el derecho quedó concedido (sin filas huérfanas)
    return {"status": "granted", "entitlement_id": lic.get("unified_id") or lic.get("id"), "ledger_id": led["id"], "license": lic}


async def _grant_activation(user: User, platform: str, channel: str, tx: dict, card_id: str, prod: dict) -> dict:
    from routers import card_activation as CA
    card = await CA._own_card(card_id, user)
    if card["card_type"] not in CA.PAID_TYPES:
        raise HTTPException(status_code=400, detail={"code": "bad_claim", "message": "Este tipo de tarjeta no requiere activación"})
    if prod.get("card_types") and card["card_type"] not in prod["card_types"]:
        raise HTTPException(status_code=400, detail={"code": "bad_claim", "message": "Este producto no corresponde a este tipo de tarjeta"})
    if await CA.entitlement_of(card_id):
        return {"status": "already_entitled", "entitlement_id": None, "ledger_id": None}
    tname = next((t["name"]["es"] for t in CA.TYPE_CATALOG if t["id"] == card["card_type"]), card["card_type"])
    led = _ledger("card_activation", platform=platform, channel=channel, tx=tx, user_id=user.id, ref_id=card_id, total_minor=prod["price_usd_minor"], name=f"Activación de tarjeta {tname} · {card.get('title') or 'tarjeta'}",
                  meta={"card_id": card_id, "card_type": card["card_type"], "template_id": None})
    ent = await CA.grant_entitlement(user_id=user.id, card_id=card_id, card_type=card["card_type"], paid_via=channel, ledger_id=led["id"], amount_minor=prod["price_usd_minor"], currency="usd", channel_tx_id=tx["tx_id"])
    await db.ledger_entries.insert_one(dict(led))  # historial solo tras conceder el derecho
    return {"status": "granted", "entitlement_id": ent.get("unified_id") or ent.get("id"), "ledger_id": led["id"], "entitlement": ent}


async def _grant_avatar_body(user: User, platform: str, channel: str, tx: dict, option: Optional[str], prod: dict) -> dict:
    from services import avatar_bodies as AB
    if not AB.is_premium(option):
        raise HTTPException(status_code=400, detail={"code": "bad_claim", "message": "Cuerpo de avatar no válido"})
    if await AB.owns(user.id, option):
        return {"status": "already_entitled", "entitlement_id": None, "ledger_id": None}
    led = _ledger("avatar_body", platform=platform, channel=channel, tx=tx, user_id=user.id, ref_id=user.id, total_minor=prod["price_usd_minor"],
                  name=f"Avatar BRUNO · cuerpo {AB.NAMES.get(option, option)}", meta={"body": option, "owner_id": user.id})
    g = await AB.grant(user_id=user.id, body=option, channel=channel, channel_tx_id=tx["tx_id"], ledger_id=led["id"], amount_minor=prod["price_usd_minor"])
    await db.ledger_entries.insert_one(dict(led))  # historial solo tras conceder el derecho
    return {"status": "granted", "entitlement_id": (g.get("entitlement") or {}).get("id"), "ledger_id": led["id"]}


# ───────────────────────── revocación / restauración por la tienda ─────────────────────────
async def revoke_store_tx(platform: str, tx_id: str, *, reason: str, ref: dict) -> int:
    """Reembolso/revocación de la tienda → revoca el derecho de ESA transacción (idempotente) y marca la compra como reembolsada en el historial."""
    n = await ENT.revoke_for_channel_tx(PLATFORM_CHANNEL[platform], tx_id, reason=reason, ref=ref)
    ts = _now()
    await db.store_transactions.update_one({"platform": platform, "tx_id": tx_id, "status": {"$ne": "revoked"}}, {"$set": {"status": "revoked", "revoke_reason": reason, "revoke_ref": ref, "updated_at": ts}})
    await db.ledger_entries.update_many({"payment_intent": f"{PLATFORM_PI[platform]}:{tx_id}", "status": "paid"}, [{"$set": {"status": "refunded", "refunded_minor": "$total_minor", "refunded_at": ts, "updated_at": ts}}])
    return n


async def restore_store_tx(platform: str, tx_id: str, *, reason: str, ref: dict) -> int:
    """Reembolso revertido por la tienda (REFUND_REVERSED): vuelve a activar lo que la tienda había revocado. Solo por notificación verificada."""
    n = 0
    async for ent in db.entitlements.find({"channel": PLATFORM_CHANNEL[platform], "channel_tx_id": tx_id, "status": "revoked", "revoke_reason": {"$in": ["refund", "revoke"]}}, {"_id": 0}):
        if await ENT.restore(ent, reason=reason, ref=ref):
            n += 1
    if n:
        ts = _now()
        await db.store_transactions.update_one({"platform": platform, "tx_id": tx_id}, {"$set": {"status": "granted", "restored_at": ts, "updated_at": ts}})
        await db.ledger_entries.update_many({"payment_intent": f"{PLATFORM_PI[platform]}:{tx_id}", "status": "refunded"}, {"$set": {"status": "paid", "refunded_minor": 0, "refunded_at": None, "updated_at": ts}})
    return n


# ───────────────────────── restaurar compras ─────────────────────────
async def restore(user: User, platform: str, receipts: list, claims: dict) -> dict:
    """receipts: [{tx (verificado, estado autoritativo de la tienda)}]; claims: {tx_id: {product, card_id, option}} para transacciones aún no reclamadas.
    Nunca re-activa desde un recibo del cliente: solo la tienda (notificación o consulta servidor→tienda) puede revertir una revocación."""
    out = {"processed": 0, "granted": 0, "revoked": 0, "unclaimed": [], "skipped": []}
    for tx in receipts:
        out["processed"] += 1
        existing = await db.store_transactions.find_one({"platform": platform, "tx_id": tx["tx_id"]}, {"_id": 0})
        if existing and existing["user_id"] != user.id:
            out["skipped"].append({"tx_id": tx["tx_id"], "reason": "other_account"})
            continue
        if existing and tx.get("revoked") and existing.get("status") != "revoked":
            out["revoked"] += await revoke_store_tx(platform, tx["tx_id"], reason="refund", ref={"idem": f"restore:{tx['tx_id']}", "source": "restore", "revocation_reason": tx.get("revocation_reason")})
            continue
        if existing and not reclaimable(existing):
            continue
        claim = claims.get(tx["tx_id"])
        if not claim:  # pagada pero sin derecho (o nunca reclamada): la app debe pedir a qué tarjeta aplicarla
            out["unclaimed"].append({"tx_id": tx["tx_id"], "product_id": tx["product_id"], "revoked": bool(tx.get("revoked")), "previous_status": (existing or {}).get("status")})
            continue
        try:
            r = await grant_store_purchase(user=user, platform=platform, tx=tx, claim=claim)
            if r.get("status") == "granted":
                out["granted"] += 1
        except HTTPException as e:
            out["skipped"].append({"tx_id": tx["tx_id"], "reason": e.detail.get("code") if isinstance(e.detail, dict) else str(e.detail)})
    out["entitlements"] = await user_entitlements(user.id)
    return out


async def user_entitlements(user_id: str) -> list:
    rows = await db.entitlements.find({"user_id": user_id, "status": "active"}, {"_id": 0, "id": 1, "product": 1, "target_kind": 1, "target_id": 1, "option": 1, "channel": 1, "created_at": 1}).sort("created_at", -1).to_list(500)
    return rows


# ───────────────────────── estado (admin / auditoría) ─────────────────────────
async def status_summary() -> dict:
    async def group(col: str, keys: list) -> dict:
        rows = await db[col].aggregate([{"$group": {"_id": {k: f"${k}" for k in keys}, "n": {"$sum": 1}}}]).to_list(100)
        return {" · ".join(str(r["_id"].get(k) or "-") for k in keys): r["n"] for r in rows}
    return {"flag": FLAG, "enabled": await FEAT.is_on(FLAG), "apple": APPLE.config_status(), "google": GOOGLE.config_status(),
            "transactions": await group("store_transactions", ["platform", "status"]), "notifications": await group("store_notifications", ["platform", "type"]),
            "rejections": {r["_id"]: r["n"] for r in await db.webhook_rejections.aggregate([{"$match": {"route": {"$regex": "^/api/iap/"}}}, {"$group": {"_id": "$reason", "n": {"$sum": 1}}}]).to_list(20)}}
