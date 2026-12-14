"""Fase 2 · Tiendas (Apple IAP / Google Play): verificación server-side, notificaciones de la tienda y restaurar compras.
Compras: flag `native_store_billing` (apagado por defecto) + tienda configurada. Notificaciones: fail-closed (sin configuración → 503, sin firma válida → 4xx registrado)."""
import hashlib
import logging
from datetime import datetime, timezone
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from pymongo.errors import DuplicateKeyError

from models.user import User
from services import store_apple as APPLE
from services import store_billing as SB
from services import store_google as GOOGLE
from services.financial import is_admin
from utils import features as FEAT
from utils.database import db
from utils.security import get_current_user

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/iap", tags=["iap"])


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


async def _reject(request: Request, route: str, reason: str, body: bytes) -> None:
    try:
        await db.webhook_rejections.insert_one({"route": route, "reason": reason, "ip": (request.headers.get("x-forwarded-for") or (request.client.host if request.client else "") or "").split(",")[0].strip(),
                                                "body_sha256": hashlib.sha256(body or b"").hexdigest(), "body_len": len(body or b""), "at": _now()})
    except Exception as e:  # noqa: BLE001
        logger.warning("iap rejection log failed: %s", e)
    logger.warning("store notification rejected on %s: %s", route, reason)


def _store_ready(platform: str) -> None:
    ok = APPLE.configured() if platform == "ios" else GOOGLE.configured()
    if not ok:
        raise HTTPException(status_code=503, detail={"code": "store_not_configured", "message": "La tienda aún no está configurada en el servidor"})


async def _note(platform: str, notification_id: str, ntype: Optional[str], extra: dict) -> bool:
    """Registra la notificación antes de procesarla. Devuelve False solo si ya quedó PROCESADA; una entrega anterior que falló a medias se reprocesa (todo es idempotente)."""
    try:
        await db.store_notifications.insert_one({"id": f"{platform}:{notification_id}", "platform": platform, "notification_id": notification_id, "type": ntype, "status": "received", "at": _now(), **extra})
        return True
    except DuplicateKeyError:
        prev = await db.store_notifications.find_one({"id": f"{platform}:{notification_id}"}, {"_id": 0, "status": 1})
        if prev and prev.get("status") == "processed":
            return False
        await db.store_notifications.update_one({"id": f"{platform}:{notification_id}"}, {"$set": {"status": "retrying", "retried_at": _now()}})
        return True


class Claim(BaseModel):
    product: str = Field(..., pattern="^(premium_template|card_activation|avatar_body)$")
    card_id: str = Field(..., min_length=1, max_length=120)
    option: Optional[str] = Field(None, max_length=60)


class AppleVerifyBody(Claim):
    signed_transaction: str = Field(..., min_length=20, max_length=20000)


class GoogleVerifyBody(Claim):
    product_id: str = Field(..., min_length=1, max_length=120)
    purchase_token: str = Field(..., min_length=10, max_length=2048)


class GooglePurchase(BaseModel):
    product_id: str = Field(..., max_length=120)
    purchase_token: str = Field(..., min_length=10, max_length=2048)


class RestoreBody(BaseModel):
    platform: str = Field(..., pattern="^(ios|android)$")
    signed_transactions: List[str] = Field(default_factory=list, max_length=50)
    purchases: List[GooglePurchase] = Field(default_factory=list, max_length=50)
    claims: Dict[str, Claim] = Field(default_factory=dict)


# ───────────────────────── compras (flag + tienda configurada) ─────────────────────────
@router.get("/catalog")
async def catalog(current_user: User = Depends(get_current_user)):
    await FEAT.require(SB.FLAG)
    return {"items": await SB.catalog(), "stores": {"ios": APPLE.configured(), "android": GOOGLE.configured()},
            "rule": {"es": "En la app, las plantillas premium, las activaciones y los cuerpos premium del avatar se pagan con la tienda (Apple/Google). Plantillas y activaciones también con Octo Oro. Una compra = una tarjeta o un cuerpo.", "en": "In the app, premium templates, activations and premium avatar bodies are paid through the store (Apple/Google). Templates and activations can also be paid with Octo Gold. One purchase = one card or one body."}}


@router.get("/entitlements")
async def my_entitlements(current_user: User = Depends(get_current_user)):
    await FEAT.require(SB.FLAG)
    return {"items": await SB.user_entitlements(current_user.id)}


@router.post("/apple/verify", status_code=201)
async def apple_verify(body: AppleVerifyBody, current_user: User = Depends(get_current_user)):
    """JWS de StoreKit 2 → verificado con las raíces de Apple → derecho por la capa única (idempotente por transactionId)."""
    await FEAT.require(SB.FLAG)
    _store_ready("ios")
    try:
        tx = APPLE.verify_transaction(body.signed_transaction)
    except ValueError as e:
        raise HTTPException(status_code=400, detail={"code": "invalid_transaction", "message": "La transacción de Apple no es válida", "reason": str(e)[:80]})
    if (tx.get("type") or "").lower() != "consumable":
        raise HTTPException(status_code=400, detail={"code": "product_mismatch", "message": "Solo se aceptan productos consumibles"})
    return await SB.grant_store_purchase(user=current_user, platform="ios", tx=tx, claim=body.model_dump(include={"product", "card_id", "option"}))


def _google_tx(product_id: str, token: str, p: dict) -> dict:
    return {"tx_id": token, "original_tx_id": token, "order_id": p.get("orderId"), "product_id": product_id, "environment": "Test" if p.get("purchaseType") == 0 else "Production",
            "quantity": int(p.get("quantity") or 1), "account_token": p.get("obfuscatedExternalAccountId") or None, "revoked": p.get("purchaseState") == 1,
            "consumption_state": p.get("consumptionState"), "acknowledgement_state": p.get("acknowledgementState"), "purchase_state": p.get("purchaseState")}


@router.post("/google/verify", status_code=201)
async def google_verify(body: GoogleVerifyBody, current_user: User = Depends(get_current_user)):
    """purchases.products.get (servidor → Google) → derecho por la capa única (idempotente por purchaseToken) → consume."""
    await FEAT.require(SB.FLAG)
    _store_ready("android")
    try:
        p = await GOOGLE.get_product_purchase(body.product_id, body.purchase_token)
    except Exception as e:  # noqa: BLE001
        raise HTTPException(status_code=502, detail={"code": "google_verification_failed", "message": "Google no pudo verificar la compra", "reason": str(e)[:80]})
    if p.get("purchaseState") == 2:
        raise HTTPException(status_code=409, detail={"code": "purchase_pending", "message": "La compra aún está pendiente en Google Play"})
    tx = _google_tx(body.product_id, body.purchase_token, p)
    out = await SB.grant_store_purchase(user=current_user, platform="android", tx=tx, claim=body.model_dump(include={"product", "card_id", "option"}))
    if out.get("status") == "granted" and tx.get("consumption_state") == 0:  # si el objetivo ya tenía el derecho NO se consume: la compra queda reclamable para otra tarjeta
        try:
            await GOOGLE.consume(body.product_id, body.purchase_token)
            await db.store_transactions.update_one({"platform": "android", "tx_id": body.purchase_token}, {"$set": {"consumed": True, "updated_at": _now()}})
        except Exception as e:  # noqa: BLE001 — el derecho ya es firme; el consumo se reintenta en «Restaurar compras»
            await db.store_transactions.update_one({"platform": "android", "tx_id": body.purchase_token}, {"$set": {"consumed": False, "consume_error": str(e)[:160], "updated_at": _now()}})
            out["consume_pending"] = True
    return out


@router.post("/restore")
async def restore(body: RestoreBody, current_user: User = Depends(get_current_user)):
    """Restaurar compras: re-verifica cada recibo con la tienda (estado autoritativo), concede lo reclamado y revoca lo reembolsado. Nunca re-activa desde el cliente."""
    await FEAT.require(SB.FLAG)
    _store_ready(body.platform)
    receipts, bad = [], []
    if body.platform == "ios":
        for jws in body.signed_transactions:
            try:
                tx = APPLE.verify_transaction(jws)
            except ValueError:
                bad.append("invalid_transaction")
                continue
            try:
                tx = await APPLE.transaction_info(tx["tx_id"])  # estado actual según Apple (reembolsos posteriores al recibo)
            except ValueError as e:
                logger.info("apple transaction_info unavailable for restore: %s", str(e)[:80])
            receipts.append(tx)
    else:
        for pr in body.purchases:
            try:
                p = await GOOGLE.get_product_purchase(pr.product_id, pr.purchase_token)
            except Exception:  # noqa: BLE001
                bad.append("google_verification_failed")
                continue
            if p.get("purchaseState") == 2:
                bad.append("purchase_pending")
                continue
            receipts.append(_google_tx(pr.product_id, pr.purchase_token, p))
    out = await SB.restore(current_user, body.platform, receipts, {k: v.model_dump() for k, v in body.claims.items()})
    out["invalid"] = bad
    return out


# ───────────────────────── notificaciones de la tienda (públicas, firmadas, fail-closed) ─────────────────────────
@router.post("/apple/notifications")
async def apple_notifications(request: Request):
    route = "/api/iap/apple/notifications"
    body = await request.body()
    if not APPLE.configured():
        await _reject(request, route, "store_not_configured", body)
        raise HTTPException(status_code=503, detail="Apple IAP no configurado")
    try:
        payload = await request.json()
        sp = payload.get("signedPayload") if isinstance(payload, dict) else None
        if not isinstance(sp, str) or sp.count(".") != 2:
            raise ValueError("missing_signed_payload")
        n = APPLE.verify_notification(sp)
    except ValueError as e:
        await _reject(request, route, str(e)[:60], body)
        raise HTTPException(status_code=400, detail="Notificación de Apple inválida")
    except Exception:  # noqa: BLE001
        await _reject(request, route, "malformed", body)
        raise HTTPException(status_code=400, detail="Notificación de Apple inválida")
    tx = n.get("transaction") or {}
    if not await _note("ios", n["notification_id"], n.get("type"), {"subtype": n.get("subtype"), "tx_id": tx.get("tx_id"), "environment": n.get("environment")}):
        return {"received": True, "duplicate": True}
    t = n.get("type")
    result = {}
    if t in ("REFUND", "REVOKE") and tx.get("tx_id"):
        result["revoked"] = await SB.revoke_store_tx("ios", tx["tx_id"], reason="refund" if t == "REFUND" else "revoke", ref={"notification_id": n["notification_id"], "revocation_reason": tx.get("revocation_reason"), "type": t})
    elif t == "REFUND_REVERSED" and tx.get("tx_id"):
        result["restored"] = await SB.restore_store_tx("ios", tx["tx_id"], reason="refund_reversed", ref={"notification_id": n["notification_id"]})
    elif t == "CONSUMPTION_REQUEST":
        result["consumption_request"] = True  # Apple pide datos de consumo (12 h): queda registrado para el admin; no se altera el derecho
    await db.store_notifications.update_one({"id": f"ios:{n['notification_id']}"}, {"$set": {"status": "processed", "result": result}})
    return {"received": True, **result}


@router.post("/google/rtdn")
async def google_rtdn(request: Request):
    route = "/api/iap/google/rtdn"
    body = await request.body()
    if not GOOGLE.rtdn_configured():
        await _reject(request, route, "store_not_configured", body)
        raise HTTPException(status_code=503, detail="Google Play RTDN no configurado")
    try:
        GOOGLE.verify_pubsub_oidc(request.headers.get("authorization"))
    except ValueError as e:
        await _reject(request, route, str(e)[:60], body)
        raise HTTPException(status_code=401, detail="Push no autenticado")
    try:
        mid, event = GOOGLE.decode_rtdn(await request.json())
    except Exception as e:  # noqa: BLE001
        await _reject(request, route, str(e)[:60] or "malformed", body)
        raise HTTPException(status_code=400, detail="Mensaje RTDN inválido")
    if event.get("packageName") != GOOGLE.package():
        return {"received": True, "ignored": "package"}
    one, voided = event.get("oneTimeProductNotification"), event.get("voidedPurchaseNotification")
    ntype = "oneTimeProduct" if one else "voidedPurchase" if voided else "test" if event.get("testNotification") else "other"
    if not await _note("android", mid, ntype, {"tx_id": (one or voided or {}).get("purchaseToken"), "sub_type": (one or {}).get("notificationType") or (voided or {}).get("refundType")}):
        return {"received": True, "duplicate": True}
    result = {}
    if one and one.get("purchaseToken"):
        if one.get("notificationType") == 2:  # CANCELED
            result["revoked"] = await SB.revoke_store_tx("android", one["purchaseToken"], reason="refund", ref={"notification_id": mid, "type": "one_time_canceled"})
        else:  # PURCHASED: la concesión la hace la app con /iap/google/verify (RTDN no trae el reclamo)
            result["pending_claim"] = not bool(await db.store_transactions.find_one({"platform": "android", "tx_id": one["purchaseToken"]}, {"_id": 1}))
    elif voided and voided.get("purchaseToken"):
        result["revoked"] = await SB.revoke_store_tx("android", voided["purchaseToken"], reason="refund", ref={"notification_id": mid, "order_id": voided.get("orderId"), "refund_type": voided.get("refundType"), "type": "voided"})
    await db.store_notifications.update_one({"id": f"android:{mid}"}, {"$set": {"status": "processed", "result": result}})
    return {"received": True, **result}


# ───────────────────────── admin ─────────────────────────
def _admin(user: User) -> None:
    if not is_admin(user):
        raise HTTPException(status_code=403, detail="Solo administradores")


@router.get("/admin/status")
async def admin_status(current_user: User = Depends(get_current_user)):
    _admin(current_user)
    return await SB.status_summary()


@router.post("/admin/apple/test-notification")
async def admin_apple_test(current_user: User = Depends(get_current_user)):
    _admin(current_user)
    _store_ready("ios")
    try:
        return {"token": await APPLE.request_test_notification()}
    except ValueError as e:
        raise HTTPException(status_code=502, detail=str(e)[:160])


@router.get("/admin/apple/test-notification/{token}")
async def admin_apple_test_status(token: str, current_user: User = Depends(get_current_user)):
    _admin(current_user)
    _store_ready("ios")
    try:
        return await APPLE.test_notification_status(token)
    except ValueError as e:
        raise HTTPException(status_code=502, detail=str(e)[:160])


@router.post("/admin/google/reconcile-voided")
async def admin_google_reconcile(current_user: User = Depends(get_current_user)):
    """Conciliación: purchases.voidedpurchases.list (30 días) → revoca lo reembolsado que aún estuviera activo."""
    _admin(current_user)
    _store_ready("android")
    try:
        voided = await GOOGLE.voided_purchases()
    except Exception as e:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=f"Google: {str(e)[:120]}")
    n = 0
    for v in voided:
        if v.get("purchaseToken"):
            n += await SB.revoke_store_tx("android", v["purchaseToken"], reason="refund", ref={"idem": f"voided:{v.get('orderId') or v['purchaseToken'][:24]}", "order_id": v.get("orderId"), "refund_type": v.get("voidedReason"), "type": "reconcile"})
    return {"voided_seen": len(voided), "revoked": n}
