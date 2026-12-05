"""Admin · capa única de derechos: auditoría de solo lectura (agregados, sin datos de usuarios), migración legado→unificada
y reversa de una compra con Octo (revoca el derecho por la misma capa)."""
import logging
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from models.user import User
from services import entitlements as ENT
from services import octo as O
from services import stripe_webhooks as SW
from services.financial import is_admin
from utils.database import db
from utils.security import get_current_user
from utils.stripe_webhook_guard import secret_configured

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/admin/entitlements", tags=["admin-entitlements"])


def _admin(user: User) -> None:
    if not is_admin(user):
        raise HTTPException(status_code=403, detail="Solo administradores")


async def _subscriptions_summary() -> dict:
    rows = await db.subscriptions.aggregate([{"$match": {"status": {"$in": ["active", "trialing", "past_due"]}}}, {"$group": {"_id": {"p": "$plan", "s": "$status"}, "n": {"$sum": 1}}}]).to_list(50)
    by_plan: dict = {}
    for r in rows:
        by_plan.setdefault(r["_id"]["p"] or "unknown", {})[r["_id"]["s"]] = r["n"]
    legacy_tier = await db.users.count_documents({"subscription_tier": {"$exists": True, "$nin": [None, "", "free"]}})
    return {"billing_active_by_plan": by_plan, "billing_active_total": sum(sum(v.values()) for v in by_plan.values()), "legacy_users_with_tier": legacy_tier}


@router.get("/audit")
async def audit(current_user: User = Depends(get_current_user)):
    """SOLO LECTURA · solo admin · agregados. Pase de verificación para Preview y producción."""
    _admin(current_user)
    out = {"counts": await ENT.counts(), "stripe_webhook_secret_configured": secret_configured(), "webhook_endpoint_registered": False, "webhook_endpoint": None,
           "subscriptions": await _subscriptions_summary(), "webhook_rejections_total": await db.webhook_rejections.count_documents({}),
           "webhook_rejections_by_reason": {r["_id"]: r["n"] for r in await db.webhook_rejections.aggregate([{"$group": {"_id": "$reason", "n": {"$sum": 1}}}]).to_list(20)}}
    try:
        st = await SW.webhook_status()
        stored = st.get("stored") or {}
        out["webhook_endpoint_registered"] = bool(stored.get("endpoint_id"))
        out["webhook_endpoint"] = {"url": st.get("url"), "livemode": stored.get("livemode"), "api_version": stored.get("api_version"), "events": len(stored.get("events") or [])}
    except Exception as e:  # noqa: BLE001 — sin acceso a Stripe el resto del pase sigue valiendo
        out["webhook_endpoint_error"] = str(e)[:160]
    try:
        from services import store_billing as SB
        out["stores"] = await SB.status_summary()
    except Exception as e:  # noqa: BLE001
        out["stores_error"] = str(e)[:160]
    return out


class MigrateBody(BaseModel):
    dry_run: bool = True
    confirm: Optional[str] = None  # "MIGRAR" para ejecutar de verdad


@router.post("/migrate")
async def migrate(body: MigrateBody, current_user: User = Depends(get_current_user)):
    """Migración legado → capa unificada (idempotente). Sin confirm="MIGRAR" solo simula."""
    _admin(current_user)
    real = (not body.dry_run) and body.confirm == "MIGRAR"
    rep = await ENT.migrate_legacy(dry_run=not real)
    logger.info("entitlements migration by %s dry_run=%s → %s", current_user.id, not real, {k: rep[k] for k in ("migrated", "skipped_already")})
    return rep


class OctoReverseBody(BaseModel):
    idem: str
    reason: str = "octo_reversal"
    note: str = "Reverso de compra con Octo"


@router.post("/octo-reverse")
async def octo_reverse(body: OctoReverseBody, current_user: User = Depends(get_current_user)):
    """Revierte un gasto de Octo (devuelve el Oro) y revoca el derecho ligado a ese movimiento por la capa única."""
    _admin(current_user)
    mv = await db.octo_movements.find_one({"idem": body.idem}, {"_id": 0})
    if not mv or mv.get("amount", 0) >= 0:
        raise HTTPException(status_code=404, detail="Movimiento de gasto no encontrado")
    refunded = False
    if mv.get("status") != "reversed":
        refunded = await O.credit(mv["user_id"], mv["currency"], abs(int(mv["amount"])), idem=f"{body.idem}:reversal", kind=f"{mv.get('kind')}_refund", ref=mv.get("ref") or {}, note=body.note)
        await db.octo_movements.update_one({"idem": body.idem}, {"$set": {"status": "reversed", "reversed_by": current_user.id}})
    revoked = await ENT.revoke_for_channel_tx("octo", body.idem, reason=body.reason, ref={"idem": body.idem, "by": current_user.id})
    # Historial de compras del usuario: la entrada pagada con Octo queda como reembolsada (igual que un reembolso de Stripe)
    ts = datetime.now(timezone.utc).isoformat()
    ledger_ids = [e["ledger_id"] async for e in db.entitlements.find({"channel": "octo", "channel_tx_id": body.idem, "ledger_id": {"$type": "string"}}, {"_id": 0, "ledger_id": 1})]
    if ledger_ids:
        await db.ledger_entries.update_many({"id": {"$in": ledger_ids}, "status": "paid"}, [{"$set": {"status": "refunded", "refunded_minor": "$total_minor", "octo_a_refunded": "$octo_a_spent", "refunded_at": ts, "updated_at": ts}}])
    return {"octo_refunded": refunded, "entitlements_revoked": revoked, "ledger_refunded": len(ledger_ids)}
