"""Webhooks firmados (HMAC-SHA256) hacia las apps del OVC Universe, con reintentos e idempotencia."""
import asyncio
import hashlib
import hmac
import json
import logging
import os
import time
import uuid
from datetime import datetime, timezone
from typing import Iterable, Optional

import httpx

from utils.database import db

logger = logging.getLogger("bruno.sso.webhooks")
RETRY_DELAYS = [1, 5, 30, 120, 600]
EVENTS = ("message.created", "message.updated", "message.deleted", "message.read", "conversation.created", "call.incoming", "session.logout", "consent.revoked")


def enabled() -> bool:
    return os.environ.get("SSO_ENABLED", "false").lower() in ("1", "true", "yes")


def chat_sync_enabled() -> bool:
    return enabled() and os.environ.get("HIVE_CHAT_SYNC_ENABLED", "false").lower() in ("1", "true", "yes")


CHAT_EVENTS = ("message.created", "message.updated", "message.deleted", "message.read", "message.delivered", "conversation.created", "call.incoming")


def webhook_secret(client_id: str) -> Optional[str]:
    return os.environ.get(f"SSO_WEBHOOK_SECRET_{client_id.upper().replace('-', '_')}")


def signature(secret: str, ts: int, body: bytes) -> str:
    mac = hmac.new(secret.encode(), f"{ts}.".encode() + body, hashlib.sha256).hexdigest()
    return f"t={ts},v1={mac}"


def verify_signature(secret: str, header: str, body: bytes, max_age: int = 300) -> bool:
    try:
        parts = dict(p.split("=", 1) for p in header.split(","))
        ts = int(parts["t"])
    except Exception:
        return False
    if abs(time.time() - ts) > max_age:
        return False
    expected = hmac.new(secret.encode(), f"{ts}.".encode() + body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, parts.get("v1", ""))


async def _targets(user_ids: Iterable[str]) -> list:
    """Clientes activos con webhook configurado y con consentimiento vigente de alguno de los usuarios."""
    uids = [u for u in set(user_ids) if u]
    if not uids:
        return []
    out = []
    async for c in db.sso_clients.find({"active": True, "webhook_url": {"$nin": [None, ""]}}, {"_id": 0}):
        secret = webhook_secret(c["client_id"])
        if not secret:
            continue
        consented = await db.sso_consents.distinct("user_id", {"client_id": c["client_id"], "user_id": {"$in": uids}, "revoked_at": None})
        if consented:
            out.append((c, secret, consented))
    return out


async def emit(event: str, user_ids: Iterable[str], data: dict, idempotency_key: Optional[str] = None) -> None:
    if not enabled() or (event in CHAT_EVENTS and not chat_sync_enabled()):
        return
    try:
        targets = await _targets(user_ids)
    except Exception as e:
        logger.warning(f"webhook targets failed: {e}")
        return
    for client, secret, consented in targets:
        did = str(uuid.uuid4())
        doc = {"id": did, "client_id": client["client_id"], "event": event, "idempotency_key": idempotency_key or did,
               "payload": {"id": did, "event": event, "created_at": datetime.now(timezone.utc).isoformat(), "for_user_ids": consented, "data": data},
               "attempts": 0, "status": "pending", "created_at": datetime.now(timezone.utc).isoformat()}
        if idempotency_key and await db.sso_webhook_deliveries.find_one({"client_id": client["client_id"], "event": event, "idempotency_key": idempotency_key}, {"_id": 0, "id": 1}):
            continue
        await db.sso_webhook_deliveries.insert_one(dict(doc))
        asyncio.create_task(_deliver(did, client["webhook_url"], secret, doc["payload"]))


async def _deliver(did: str, url: str, secret: str, payload: dict) -> None:
    body = json.dumps(payload, ensure_ascii=False, default=str).encode()
    for attempt, delay in enumerate([0] + RETRY_DELAYS):
        if delay:
            await asyncio.sleep(delay)
        ts = int(time.time())
        headers = {"Content-Type": "application/json", "X-Bruno-Event": payload["event"], "X-Bruno-Delivery": did, "X-Bruno-Signature": signature(secret, ts, body), "User-Agent": "BRUNO-Webhooks/1.0"}
        try:
            async with httpx.AsyncClient(timeout=10) as cl:
                r = await cl.post(url, content=body, headers=headers)
            ok = 200 <= r.status_code < 300
            await db.sso_webhook_deliveries.update_one({"id": did}, {"$set": {"status": "delivered" if ok else "retrying", "last_status": r.status_code, "last_at": datetime.now(timezone.utc).isoformat()}, "$inc": {"attempts": 1}})
            if ok:
                return
        except Exception as e:
            await db.sso_webhook_deliveries.update_one({"id": did}, {"$set": {"status": "retrying", "last_error": str(e)[:200], "last_at": datetime.now(timezone.utc).isoformat()}, "$inc": {"attempts": 1}})
    await db.sso_webhook_deliveries.update_one({"id": did}, {"$set": {"status": "failed"}})
    logger.warning(f"webhook {did} failed after retries -> {url}")
