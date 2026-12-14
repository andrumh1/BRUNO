"""Blindaje de la base Octo: libro mayor de solo anexar con sello HMAC, verificación/reconciliación, alertas por
movimientos anómalos (bloquean la operación) y ajustes administrativos auditados (siempre como asientos nuevos).
Nada de esto cambia precios ni reglas económicas: solo protege que los saldos no se desvíen ni se alteren.
"""
import hashlib
import hmac
import json
import logging
import os
import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional

from utils.database import db

logger = logging.getLogger("bruno.octo.guard")

SEAL_FIELDS = ("id", "idem", "user_id", "currency", "amount", "kind", "event", "ref", "created_at")

# Reglas por defecto (configurables desde admin en octo_config.guard sin tocar precios).
GUARD_DEFAULTS = {
    "burst_max": 10, "burst_window_min": 10,                     # ráfaga: > N transferencias en M minutos
    "single_max": {"A": 50_000, "B": 200_000, "C": 500_000},     # tope por operación (A: 50.000 Oro = US$500)
    "pattern_multiplier": 10, "pattern_min_history": 3, "pattern_floor": {"A": 5_000, "B": 20_000, "C": 50_000},
    "new_recipient_max": {"A": 20_000, "B": 100_000, "C": 200_000},  # primer envío a un @ nuevo
    "confirm_over": {"A": 1_000, "B": 2_000, "C": 5_000},          # desde este monto la transferencia pide la contraseña (A: 1.000 Oro = US$10)
}


def _now():
    return datetime.now(timezone.utc)


def _iso(dt=None):
    return (dt or _now()).isoformat()


def _key() -> bytes:
    return (os.environ.get("OCTO_LEDGER_KEY") or os.environ.get("SECRET_KEY") or "").encode()


def seal(doc: dict) -> str:
    """Sello HMAC-SHA256 del asiento (campos económicos canónicos). Editar monto/usuario/moneda rompe el sello."""
    body = {k: doc.get(k) for k in SEAL_FIELDS}
    raw = json.dumps(body, sort_keys=True, ensure_ascii=False, separators=(",", ":"), default=str).encode()
    return hmac.new(_key(), raw, hashlib.sha256).hexdigest()


def with_seal(doc: dict) -> dict:
    doc["seal"] = seal(doc)
    return doc


async def ensure_indexes():
    await db.octo_alerts.create_index([("status", 1), ("created_at", -1)])
    await db.octo_alerts.create_index([("user_id", 1), ("created_at", -1)])
    await db.octo_admin_adjustments.create_index([("created_at", -1)])


async def guard_config() -> dict:
    cfg = await db.money_settings.find_one({"key": "octo"}, {"_id": 0, "guard": 1}) or {}
    g = dict(GUARD_DEFAULTS)
    for k, v in (cfg.get("guard") or {}).items():
        g[k] = {**g[k], **v} if isinstance(v, dict) and isinstance(g.get(k), dict) else v
    return g


class Blocked(Exception):
    def __init__(self, rule: str, message: str, alert_id: str):
        super().__init__(message)
        self.rule, self.message, self.alert_id = rule, message, alert_id


async def _alert(user_id: str, rule: str, currency: str, amount: int, details: dict, op: str = "transfer") -> str:
    doc = {"id": str(uuid.uuid4()), "user_id": user_id, "op": op, "rule": rule, "currency": currency, "amount": int(amount), "details": details,
           "status": "open", "blocked": True, "created_at": _iso(), "resolved_at": None, "resolved_by": None, "resolution": None}
    await db.octo_alerts.insert_one(dict(doc))
    logger.warning(f"octo guard blocked {op} user={user_id} rule={rule} {currency} {amount}")
    return doc["id"]


async def check_transfer(sender_id: str, to_user_id: str, currency: str, amount: int):
    """Bloquea (y registra alerta) ráfagas, montos fuera de patrón y primeros envíos grandes a un @ nuevo."""
    g = await guard_config()
    amount = int(amount)
    since = _iso(_now() - timedelta(minutes=int(g["burst_window_min"])))
    recent = await db.octo_movements.count_documents({"user_id": sender_id, "kind": "transfer_out", "created_at": {"$gte": since}, "status": {"$nin": ["voided"]}})
    if recent >= int(g["burst_max"]):
        aid = await _alert(sender_id, "burst", currency, amount, {"recent_transfers": recent, "window_min": g["burst_window_min"]})
        raise Blocked("burst", "Demasiadas transferencias seguidas. Por seguridad, espera unos minutos antes de volver a enviar.", aid)
    single_max = int((g["single_max"] or {}).get(currency) or 0)
    if single_max and amount > single_max:
        aid = await _alert(sender_id, "single_max", currency, amount, {"limit": single_max})
        raise Blocked("single_max", "El monto supera el máximo permitido por operación. Divide el envío o contacta soporte.", aid)
    hist_since = _iso(_now() - timedelta(days=30))
    rows = await db.octo_movements.find({"user_id": sender_id, "kind": "transfer_out", "currency": currency, "created_at": {"$gte": hist_since}, "status": {"$nin": ["pending", "voided"]}}, {"_id": 0, "amount": 1}).to_list(500)
    if len(rows) >= int(g["pattern_min_history"]):
        avg = sum(abs(int(r["amount"])) for r in rows) / len(rows)
        floor = int((g["pattern_floor"] or {}).get(currency) or 0)
        if amount > floor and amount > avg * float(g["pattern_multiplier"]):
            aid = await _alert(sender_id, "pattern", currency, amount, {"avg_30d": round(avg), "multiplier": g["pattern_multiplier"], "history": len(rows)})
            raise Blocked("pattern", "Este monto está muy por encima de tu patrón habitual. Por seguridad quedó retenido para revisión.", aid)
    prior = await db.octo_movements.find_one({"user_id": sender_id, "kind": "transfer_out", "ref.to_user_id": to_user_id, "status": {"$nin": ["pending", "voided"]}}, {"_id": 0, "id": 1})
    new_max = int((g["new_recipient_max"] or {}).get(currency) or 0)
    if not prior and new_max and amount > new_max:
        aid = await _alert(sender_id, "new_recipient", currency, amount, {"to_user_id": to_user_id, "limit": new_max})
        raise Blocked("new_recipient", "Primer envío a este @usuario con un monto alto. Empieza con un monto menor o contacta soporte.", aid)


async def list_alerts(status: Optional[str] = None, limit: int = 100) -> list:
    q = {"status": status} if status else {}
    rows = await db.octo_alerts.find(q, {"_id": 0}).sort("created_at", -1).limit(limit).to_list(limit)
    ids = {r["user_id"] for r in rows}
    users = {u["id"]: u async for u in db.users.find({"id": {"$in": list(ids)}}, {"_id": 0, "id": 1, "username": 1, "name": 1})}
    return [{**r, "user": users.get(r["user_id"])} for r in rows]


async def resolve_alert(alert_id: str, admin: dict, resolution: str) -> Optional[dict]:
    r = await db.octo_alerts.find_one_and_update({"id": alert_id, "status": "open"}, {"$set": {"status": "resolved", "resolved_at": _iso(), "resolved_by": {"id": admin["id"], "username": admin.get("username")}, "resolution": resolution[:500]}}, return_document=True)
    if r:
        r.pop("_id", None)
    return r


async def verify_ledger(limit: int = 5000, user_id: Optional[str] = None) -> dict:
    """Recalcula sellos y reconcilia saldos Plata/Bronce y Oro contra la suma de asientos aplicados."""
    q = {"user_id": user_id} if user_id else {}
    rows = await db.octo_movements.find(q, {"_id": 0}).sort("created_at", -1).limit(limit).to_list(limit)
    bad, unsealed = [], 0
    for m in rows:
        if not m.get("seal"):
            unsealed += 1
            continue
        if not hmac.compare_digest(m["seal"], seal(m)):
            bad.append({"id": m["id"], "user_id": m["user_id"], "currency": m["currency"], "amount": m["amount"], "kind": m["kind"]})
    pipe = [{"$match": {"status": {"$nin": ["pending", "voided"]}, **({"user_id": user_id} if user_id else {})}},
            {"$group": {"_id": {"u": "$user_id", "c": "$currency"}, "total": {"$sum": "$amount"}}}]
    sums = {(r["_id"]["u"], r["_id"]["c"]): int(r["total"]) async for r in db.octo_movements.aggregate(pipe)}
    users = {u for (u, _c) in sums} if not user_id else {user_id}
    mismatches = []
    async for w in db.octo_wallets.find({"user_id": {"$in": list(users)}} if users else {"_id": None}, {"_id": 0}):
        for c in ("B", "C"):
            have, expect = int(w.get(c) or 0), sums.get((w["user_id"], c), 0)
            if have != expect:
                mismatches.append({"user_id": w["user_id"], "currency": c, "wallet": have, "ledger": expect})
    return {"checked": len(rows), "sealed_ok": len(rows) - unsealed - len(bad), "unsealed_legacy": unsealed, "broken_seals": bad,
            "wallet_mismatches": mismatches[:200], "mismatch_count": len(mismatches), "verified_at": _iso()}


async def admin_adjust(admin: dict, target_user_id: str, currency: str, amount: int, reason: str, octo_module) -> dict:
    """Ajuste manual: SIEMPRE un asiento nuevo (crédito o contra-asiento), con quién/cuándo/por qué. Nunca edita saldos ni asientos."""
    if len((reason or "").strip()) < 10:
        raise ValueError("Indica el motivo del ajuste (mínimo 10 caracteres)")
    amount = int(amount)
    if amount == 0:
        raise ValueError("El ajuste no puede ser cero")
    adj_id = str(uuid.uuid4())
    ref = {"adjustment_id": adj_id, "admin_id": admin["id"], "admin_username": admin.get("username"), "reason": reason.strip()[:500]}
    note = f"Ajuste administrativo · {reason.strip()[:120]}"
    if amount > 0:
        res = await octo_module.credit(target_user_id, currency, amount, idem=f"adjust:{adj_id}", kind="adjustment", ref=ref, note=note)
    else:
        res = await octo_module.spend(target_user_id, currency, -amount, idem=f"adjust:{adj_id}", kind="adjustment", ref=ref, note=note)
    log = {"id": adj_id, "user_id": target_user_id, "currency": currency, "amount": amount, "reason": reason.strip()[:500],
           "admin": {"id": admin["id"], "username": admin.get("username"), "name": admin.get("name")}, "created_at": _iso(), "movement": res}
    await db.octo_admin_adjustments.insert_one(dict(log))
    log.pop("_id", None)
    return log


async def list_adjustments(limit: int = 100) -> list:
    return await db.octo_admin_adjustments.find({}, {"_id": 0}).sort("created_at", -1).limit(limit).to_list(limit)
