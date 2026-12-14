"""Capa ÚNICA de derechos de pago (Fase 1): plantilla premium y activación de tipo de tarjeta.

TODA concesión y revocación pasa por aquí, sin importar el canal (stripe_web | apple_iap | google_play | octo | legacy).
- `entitlements`        → registro unificado por compra (usuario, producto, canal, id de transacción del canal, monto, estado).
- `entitlement_events`  → bitácora auditable (grant / revoke / restore / migrate), idempotente por clave.
- `premium_licenses` y `card_entitlements` se mantienen como *read models* espejo (misma forma de siempre) para que
  ninguna lectura actual cambie; el espejo lo escribe SOLO este servicio.
Idempotencia: un derecho activo por (producto, objetivo[, opción]); índice único por (canal, tx, producto, objetivo, opción);
un mismo webhook/recibo procesado dos veces devuelve el derecho existente sin duplicar nada.
"""
import logging
import uuid
from datetime import datetime, timezone
from typing import Optional

from pymongo import ASCENDING
from pymongo.errors import DuplicateKeyError

from utils.database import db

logger = logging.getLogger(__name__)

PRODUCTS = {
    "premium_template": {"sku": "bruno.template.premium", "price_usd_minor": 300, "legacy_collection": "premium_licenses"},
    "card_activation": {"sku": "bruno.activation.cardtype", "price_usd_minor": 500, "legacy_collection": "card_entitlements"},
    # cuerpo premium del avatar del B-Mall 3D (oso, dino…): US$3 cada uno, para siempre en la cuenta (objetivo = el usuario, opción = el cuerpo)
    "avatar_body": {"sku": "bruno.avatar.body", "price_usd_minor": 300, "legacy_collection": "avatar_body_licenses"},
}
CHANNELS = ("stripe_web", "apple_iap", "google_play", "octo", "legacy")
# paid_via histórico ↔ canal unificado
PAID_VIA_TO_CHANNEL = {"stripe": "stripe_web", "octo_a": "octo", "legacy": "legacy", "qa_test": "legacy", "apple_iap": "apple_iap", "google_play": "google_play"}
CHANNEL_TO_PAID_VIA = {"stripe_web": "stripe", "octo": "octo_a", "legacy": "legacy", "apple_iap": "apple_iap", "google_play": "google_play"}


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


async def ensure_indexes() -> None:
    await db.entitlements.create_index("id", unique=True)
    await db.entitlements.create_index([("product", ASCENDING), ("target_kind", ASCENDING), ("target_id", ASCENDING), ("status", ASCENDING)])
    await db.entitlements.create_index([("channel", ASCENDING), ("channel_tx_id", ASCENDING), ("product", ASCENDING), ("target_kind", ASCENDING), ("target_id", ASCENDING), ("option", ASCENDING)],
                                       unique=True, partialFilterExpression={"channel_tx_id": {"$type": "string"}}, name="uniq_channel_tx")
    await db.entitlements.create_index("legacy_ref.id", unique=True, partialFilterExpression={"legacy_ref.id": {"$type": "string"}}, name="uniq_legacy_ref")
    await db.entitlements.create_index([("user_id", ASCENDING), ("status", ASCENDING)])
    await db.entitlements.create_index("ledger_id")
    await db.entitlement_events.create_index("idem", unique=True)
    await db.entitlement_events.create_index([("entitlement_id", ASCENDING), ("at", ASCENDING)])
    await db.webhook_rejections.create_index("at")


async def _log(action: str, ent: dict, *, idem: str, reason: Optional[str] = None, ref: Optional[dict] = None, actor: str = "system") -> bool:
    try:
        await db.entitlement_events.insert_one({"id": str(uuid.uuid4()), "idem": idem, "action": action, "entitlement_id": ent["id"], "user_id": ent.get("user_id"), "product": ent["product"],
                                                "channel": ent.get("channel"), "channel_tx_id": ent.get("channel_tx_id"), "reason": reason, "ref": ref or {}, "actor": actor, "at": _now()})
        return True
    except DuplicateKeyError:
        return False


def _target_query(product: str, target_kind: str, target_id: str, option: Optional[str]) -> dict:
    q = {"product": product, "target_kind": target_kind, "target_id": target_id, "status": "active"}
    if product in ("premium_template", "avatar_body"):  # una licencia por plantilla / por cuerpo; la activación es una sola por tarjeta
        q["option"] = option
    return q


async def active_for(product: str, target_kind: str, target_id: str, option: Optional[str] = None) -> Optional[dict]:
    return await db.entitlements.find_one(_target_query(product, target_kind, target_id, option), {"_id": 0})


# ───────────────────────── espejo legado (read models) ─────────────────────────
def _legacy_doc(ent: dict, extra: dict) -> dict:
    ts = ent["created_at"]
    paid_via = extra.get("legacy_paid_via") or CHANNEL_TO_PAID_VIA.get(ent["channel"], ent["channel"])
    base = {"id": ent["id"], "user_id": ent["user_id"], "status": ent["status"], "paid_via": paid_via, "ledger_id": ent.get("ledger_id"), "amount_minor": ent.get("amount_minor", 0),
            "created_at": ts, "unified_id": ent["id"], "channel": ent["channel"], "channel_tx_id": ent.get("channel_tx_id")}
    if ent["product"] == "avatar_body":
        base.update({"target_kind": ent["target_kind"], "target_id": ent["target_id"], "body": ent["option"], "currency": ent.get("currency") or "usd"})
    elif ent["product"] == "premium_template":
        base.update({"target_kind": ent["target_kind"], "target_id": ent["target_id"], "card_id": extra.get("card_id") or ent["target_id"], "template_id": ent["option"],
                     "template_name": extra.get("template_name") or ent["option"], "currency": "octo_a" if ent["channel"] == "octo" else "usd", "gifted_by": extra.get("gifted_by")})
    else:
        base.update({"card_id": ent["target_id"], "card_type": ent["option"], "currency": extra.get("currency", "usd"), "octo_a": extra.get("octo_a", 0), "market": extra.get("market", "US"),
                     "template_id": extra.get("template_id")})
    return base


async def _mirror_status(ent: dict, status: str, patch: dict) -> None:
    col = db[PRODUCTS[ent["product"]]["legacy_collection"]]
    legacy_id = (ent.get("legacy_ref") or {}).get("id") or ent["id"]
    await col.update_one({"id": legacy_id}, {"$set": {"status": status, **patch}})
    if ent["product"] == "premium_template" and ent["target_kind"] == "store":
        await db.mall_stores.update_one({"id": ent["target_id"], "design.preset": ent["option"]}, {"$set": {"design.licensed": status == "active", "updated_at": _now()}})


# ───────────────────────── concesión ─────────────────────────
async def grant(*, user_id: str, product: str, target_kind: str, target_id: str, option: Optional[str], channel: str, channel_tx_id: Optional[str],
                ledger_id: Optional[str] = None, amount_minor: int = 0, currency: str = "usd", meta: Optional[dict] = None, legacy_extra: Optional[dict] = None,
                review: Optional[str] = None, actor: str = "system") -> dict:
    """Concede (idempotente). Devuelve {"entitlement", "legacy", "created"}. Nunca duplica por objetivo ni por transacción del canal."""
    assert product in PRODUCTS, product
    assert channel in CHANNELS, channel
    existing = await active_for(product, target_kind, target_id, option)
    if existing:
        legacy = await db[PRODUCTS[product]["legacy_collection"]].find_one({"id": (existing.get("legacy_ref") or {}).get("id") or existing["id"]}, {"_id": 0})
        return {"entitlement": existing, "legacy": legacy, "created": False}
    if channel_tx_id:
        same_tx = await db.entitlements.find_one({"channel": channel, "channel_tx_id": channel_tx_id, "product": product, "target_kind": target_kind, "target_id": target_id, "option": option}, {"_id": 0})
        if same_tx:  # misma transacción ya procesada (p. ej. webhook repetido tras una revocación): no se re-concede ni se duplica
            legacy = await db[PRODUCTS[product]["legacy_collection"]].find_one({"id": same_tx["id"]}, {"_id": 0})
            return {"entitlement": same_tx, "legacy": legacy, "created": False}
    ts = _now()
    ent = {"id": str(uuid.uuid4()), "user_id": user_id, "product": product, "product_sku": PRODUCTS[product]["sku"], "target_kind": target_kind, "target_id": target_id, "option": option,
           "channel": channel, "channel_tx_id": channel_tx_id, "ledger_id": ledger_id, "amount_minor": int(amount_minor or 0), "currency": currency, "status": "active",
           "meta": meta or {}, "review": review, "created_at": ts, "updated_at": ts, "revoked_at": None, "revoke_reason": None, "revoke_ref": None}
    try:
        await db.entitlements.insert_one(dict(ent))
    except DuplicateKeyError:
        again = await active_for(product, target_kind, target_id, option) or await db.entitlements.find_one({"channel": channel, "channel_tx_id": channel_tx_id, "product": product, "target_id": target_id, "option": option}, {"_id": 0})
        legacy = await db[PRODUCTS[product]["legacy_collection"]].find_one({"id": again["id"]}, {"_id": 0}) if again else None
        return {"entitlement": again, "legacy": legacy, "created": False}
    legacy = _legacy_doc(ent, legacy_extra or {})
    try:
        await db[PRODUCTS[product]["legacy_collection"]].insert_one(dict(legacy))
    except DuplicateKeyError:
        pass
    if product == "premium_template" and target_kind == "store":
        await db.mall_stores.update_one({"id": target_id, "design.preset": option}, {"$set": {"design.licensed": True, "updated_at": ts}})
    await _log("grant", ent, idem=f"grant:{ent['id']}", ref={"ledger_id": ledger_id}, actor=actor)
    return {"entitlement": ent, "legacy": legacy, "created": True}


# ───────────────────────── revocación / restauración ─────────────────────────
async def revoke(ent: dict, *, reason: str, ref: Optional[dict] = None, actor: str = "system") -> bool:
    """Revoca un derecho (idempotente por entitlement+motivo+referencia). Espejo legado y bitácora incluidos."""
    ref = ref or {}
    ref_key = ref.get("refund_id") or ref.get("dispute_id") or ref.get("notification_id") or ref.get("idem") or "-"
    if not await _log("revoke", ent, idem=f"revoke:{ent['id']}:{reason}:{ref_key}", reason=reason, ref=ref, actor=actor):
        return False
    ts = _now()
    await db.entitlements.update_one({"id": ent["id"]}, {"$set": {"status": "revoked", "revoked_at": ts, "revoke_reason": reason, "revoke_ref": ref, "updated_at": ts}})
    await _mirror_status({**ent, "status": "revoked"}, "revoked", {"revoked_at": ts, "revoke_reason": reason, "revoke_ref": ref})
    return True


async def restore(ent: dict, *, reason: str, ref: Optional[dict] = None, actor: str = "system") -> bool:
    ref = ref or {}
    ref_key = ref.get("dispute_id") or ref.get("notification_id") or "-"
    if not await _log("restore", ent, idem=f"restore:{ent['id']}:{reason}:{ref_key}", reason=reason, ref=ref, actor=actor):
        return False
    ts = _now()
    await db.entitlements.update_one({"id": ent["id"]}, {"$set": {"status": "active", "revoked_at": None, "revoke_reason": None, "revoke_ref": None, "restored_at": ts, "updated_at": ts}})
    await _mirror_status({**ent, "status": "active"}, "active", {"revoked_at": None, "revoke_reason": None, "revoke_ref": None, "restored_at": ts})
    return True


async def _for_payment_intent(payment_intent: str) -> list:
    """Derechos ligados a un pago de Stripe: por id de transacción del canal o por la(s) entrada(s) del libro con ese payment_intent."""
    if not payment_intent:
        return []
    ledger_ids = [e["id"] async for e in db.ledger_entries.find({"payment_intent": payment_intent}, {"_id": 0, "id": 1})]
    q = {"$or": [{"channel": "stripe_web", "channel_tx_id": payment_intent}] + ([{"ledger_id": {"$in": ledger_ids}}] if ledger_ids else [])}
    return [e async for e in db.entitlements.find(q, {"_id": 0})]


async def revoke_for_payment_intent(payment_intent: str, *, reason: str, ref: Optional[dict] = None) -> int:
    n = 0
    for ent in await _for_payment_intent(payment_intent):
        if ent["status"] == "active" and await revoke(ent, reason=reason, ref=ref):
            n += 1
    return n


async def restore_for_payment_intent(payment_intent: str, *, reason: str, ref: Optional[dict] = None) -> int:
    n = 0
    for ent in await _for_payment_intent(payment_intent):
        if ent["status"] == "revoked" and (ent.get("revoke_reason") == "dispute") and await restore(ent, reason=reason, ref=ref):
            n += 1
    return n


async def revoke_for_channel_tx(channel: str, channel_tx_id: str, *, reason: str, ref: Optional[dict] = None) -> int:
    n = 0
    async for ent in db.entitlements.find({"channel": channel, "channel_tx_id": channel_tx_id, "status": "active"}, {"_id": 0}):
        if await revoke(ent, reason=reason, ref=ref):
            n += 1
    return n


# ───────────────────────── migración sin pérdida ─────────────────────────
async def _channel_tx_for_legacy(doc: dict) -> Optional[str]:
    if not doc.get("ledger_id"):
        return None
    e = await db.ledger_entries.find_one({"id": doc["ledger_id"]}, {"_id": 0, "payment_intent": 1})
    return (e or {}).get("payment_intent")


async def migrate_legacy(dry_run: bool = True) -> dict:
    """Lleva cada premium_licenses / card_entitlements a la capa unificada tal cual (mismo estado, canal según paid_via;
    sin ledger_id → legacy; qa_test → review: cleanup). Idempotente: lo ya migrado (unified_id / legacy_ref) se salta."""
    report = {"dry_run": dry_run, "before": await counts(), "migrated": {"premium_template": 0, "card_activation": 0}, "skipped_already": 0, "errors": []}
    for product, col in (("premium_template", "premium_licenses"), ("card_activation", "card_entitlements")):
        async for doc in db[col].find({}, {"_id": 0}):
            if doc.get("unified_id") or await db.entitlements.find_one({"legacy_ref.id": doc["id"]}, {"_id": 1}):
                report["skipped_already"] += 1
                continue
            paid_via = doc.get("paid_via") or "legacy"
            channel = PAID_VIA_TO_CHANNEL.get(paid_via, "legacy")
            if not doc.get("ledger_id"):
                channel = "legacy"
            tx = await _channel_tx_for_legacy(doc)
            ent = {"id": str(uuid.uuid4()), "user_id": doc.get("user_id"), "product": product, "product_sku": PRODUCTS[product]["sku"],
                   "target_kind": doc.get("target_kind") or "card", "target_id": doc.get("target_id") or doc.get("card_id"), "option": doc.get("template_id") if product == "premium_template" else doc.get("card_type"),
                   "channel": channel, "channel_tx_id": tx, "ledger_id": doc.get("ledger_id"), "amount_minor": int(doc.get("amount_minor") or 0),
                   "currency": doc.get("currency") or ("octo_a" if channel == "octo" else "usd"), "status": doc.get("status") or "active",
                   "meta": {"legacy_paid_via": paid_via, "migrated_at": _now()}, "review": "cleanup" if paid_via == "qa_test" else None,
                   "created_at": doc.get("created_at") or _now(), "updated_at": _now(), "revoked_at": doc.get("revoked_at"), "revoke_reason": doc.get("revoke_reason"), "revoke_ref": doc.get("revoke_ref"),
                   "legacy_ref": {"collection": col, "id": doc["id"]}}
            if dry_run:
                report["migrated"][product] += 1
                continue
            try:
                await db.entitlements.insert_one(dict(ent))
                await db[col].update_one({"id": doc["id"]}, {"$set": {"unified_id": ent["id"], "channel": channel, "channel_tx_id": tx, **({"review": "cleanup"} if paid_via == "qa_test" else {})}})
                await _log("migrate", ent, idem=f"migrate:{ent['id']}", ref={"legacy_id": doc["id"], "paid_via": paid_via}, actor="migration")
                report["migrated"][product] += 1
            except DuplicateKeyError as e:
                report["errors"].append({"legacy_id": doc["id"], "error": "duplicate", "detail": str(e)[:120]})
    report["after"] = await counts()
    return report


# ───────────────────────── conteos agregados (sin datos de usuario) ─────────────────────────
async def counts() -> dict:
    async def group(col: str, key: str, match: Optional[dict] = None):
        rows = await db[col].aggregate([{"$match": match or {}}, {"$group": {"_id": {"k": f"${key}", "s": "$status"}, "n": {"$sum": 1}}}]).to_list(200)
        out: dict = {}
        for r in rows:
            out.setdefault(r["_id"]["s"] or "unknown", {})[r["_id"]["k"] or "unknown"] = r["n"]
        return out
    return {
        "premium_licenses": {"total": await db.premium_licenses.count_documents({}), "active": await db.premium_licenses.count_documents({"status": "active"}), "by_status_paid_via": await group("premium_licenses", "paid_via")},
        "card_entitlements": {"total": await db.card_entitlements.count_documents({}), "active": await db.card_entitlements.count_documents({"status": "active"}), "by_status_paid_via": await group("card_entitlements", "paid_via")},
        "legacy_active_total": await db.premium_licenses.count_documents({"status": "active"}) + await db.card_entitlements.count_documents({"status": "active"}),
        "unified": {
            "total": await db.entitlements.count_documents({}), "active": await db.entitlements.count_documents({"status": "active"}), "revoked": await db.entitlements.count_documents({"status": "revoked"}),
            "by_product_status_channel": {p: await group("entitlements", "channel", {"product": p}) for p in PRODUCTS},
            "review_cleanup": await db.entitlements.count_documents({"review": "cleanup"}),
            "legacy_not_migrated": await db.premium_licenses.count_documents({"unified_id": {"$exists": False}}) + await db.card_entitlements.count_documents({"unified_id": {"$exists": False}}),
        },
        "events": {r["_id"]: r["n"] for r in await db.entitlement_events.aggregate([{"$group": {"_id": "$action", "n": {"$sum": 1}}}]).to_list(20)},
    }
