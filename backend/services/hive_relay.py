"""Relay saliente BRUNO → HIVE (contrato de sincronía 2026-12-06).

Cada mensaje enviado en el chat de BRUNO se encola en `hive_outbox` (una fila por mensaje: idempotente) y se entrega al
endpoint de entrada de HIVE con el MISMO contrato que BRUNO acepta en POST /api/ovc/inbound:
  {event_id, event:"message.created", source_app:"bruno", payload:{message_id, chat_id, sender_handle, to_handles,
   text, kind, attachment, attachments, created_at, reply_to_id, chat_name, is_group}, sent_at}
Firma: X-OVC-Signature: sha256=<hex HMAC-SHA256(body crudo)>; X-OVC-Idempotency-Key = message_id.
Configuración (solo entorno): HIVE_INBOUND_URL (endpoint de HIVE), HIVE_RELAY_SECRET (o SSO_WEBHOOK_SECRET_HIVE),
HIVE_WEB_URL (por defecto https://hivemsn.com). Sin URL, los envíos quedan registrados como `queued` y se entregan
en cuanto exista configuración (drenaje periódico) — nunca se pierden ni se duplican.
"""
import asyncio
import contextvars
import hashlib
import hmac
import json
import logging
import os
import uuid
from datetime import datetime, timedelta, timezone

import httpx
from pymongo.errors import DuplicateKeyError

from utils.database import db

logger = logging.getLogger("bruno.hive.relay")

SOURCE_BRUNO = "bruno"
EVENT = "message.created"
BACKOFF = [30, 120, 600, 3600, 21600]
MAX_ATTEMPTS = len(BACKOFF) + 1

# Mensajes que entran por la API SSO (origen HIVE) no se reenvían a HIVE.
suppress_relay: contextvars.ContextVar = contextvars.ContextVar("hive_relay_suppress", default=False)
_tasks: set = set()  # referencias vivas: una tarea sin referencia puede ser recolectada antes de terminar


def spawn(coro) -> asyncio.Task:
    t = asyncio.create_task(coro)
    _tasks.add(t)
    t.add_done_callback(_tasks.discard)
    return t


def _now():
    return datetime.now(timezone.utc)


def _iso(dt=None):
    return (dt or _now()).isoformat()


def config() -> dict:
    url = (os.environ.get("HIVE_INBOUND_URL") or "").strip()
    secret = (os.environ.get("HIVE_RELAY_SECRET") or os.environ.get("SSO_WEBHOOK_SECRET_HIVE") or "").strip()
    enabled = os.environ.get("HIVE_RELAY_ENABLED", "true").lower() in ("1", "true", "yes")
    return {"enabled": enabled, "url": url, "has_secret": bool(secret), "configured": bool(enabled and url and secret)}


def web_url() -> str:
    return (os.environ.get("HIVE_WEB_URL") or "https://hivemsn.com").rstrip("/")


def _secret() -> str:
    return (os.environ.get("HIVE_RELAY_SECRET") or os.environ.get("SSO_WEBHOOK_SECRET_HIVE") or "").strip()


async def ensure_indexes():
    await db.hive_outbox.create_index("message_id", unique=True)
    await db.hive_outbox.create_index([("status", 1), ("next_attempt_at", 1)])
    await db.hive_outbox.create_index([("sender_id", 1), ("created_at", -1)])


async def _handles(user_ids: list) -> dict:
    rows = await db.users.find({"id": {"$in": list(user_ids)}}, {"_id": 0, "id": 1, "username": 1}).to_list(len(user_ids) or 1)
    return {r["id"]: r.get("username") for r in rows}


def build_envelope(chat: dict, msg: dict, handles: dict) -> dict:
    sender = handles.get(msg.get("sender_id"))
    to = [h for uid, h in handles.items() if uid != msg.get("sender_id") and h]
    atts = [{"type": a.get("type"), "url": a.get("url"), "name": a.get("name") or a.get("filename"), "size": a.get("size")} for a in (msg.get("attachments") or []) if isinstance(a, dict)]
    created = msg.get("created_at")
    if isinstance(created, datetime):
        created = created.isoformat()
    return {
        "event_id": msg["id"],
        "event": EVENT,
        "source_app": SOURCE_BRUNO,
        "payload": {
            "message_id": msg["id"],
            "chat_id": chat["id"],
            "chat_name": chat.get("name") if chat.get("is_group") else None,
            "is_group": bool(chat.get("is_group")),
            "sender_handle": sender,
            "to_handles": to,
            "text": msg.get("content") or "",
            "kind": msg.get("message_type") or "text",
            "attachment": atts[0] if atts else None,
            "attachments": atts,
            "reply_to_id": msg.get("reply_to_id"),
            "created_at": created,
            "origin": "BRUNO",
        },
        "sent_at": _iso(),
    }


async def enqueue_message(chat: dict, msg: dict) -> dict | None:
    """Registra la salida de un mensaje (una sola vez por id) y dispara la entrega. Nunca reenvía lo que llegó de HIVE."""
    if not chat or not msg or (msg.get("source_app") or "").lower() == "hive" or suppress_relay.get():
        return None
    try:
        handles = await _handles(chat.get("participants") or [])
        env = build_envelope(chat, msg, handles)
        cfg = config()
        doc = {
            "id": str(uuid.uuid4()), "message_id": msg["id"], "chat_id": chat["id"], "sender_id": msg.get("sender_id"),
            "sender_handle": env["payload"]["sender_handle"], "to_handles": env["payload"]["to_handles"],
            "envelope": env, "status": "queued", "attempts": 0, "attempts_log": [], "last_error": None,
            "endpoint": cfg["url"] or None, "created_at": _iso(), "next_attempt_at": _iso(), "delivered_at": None,
        }
        await db.hive_outbox.insert_one(doc)
    except DuplicateKeyError:
        return await db.hive_outbox.find_one({"message_id": msg["id"]}, {"_id": 0})
    except Exception as e:  # noqa: BLE001
        logger.warning(f"hive relay enqueue failed: {e}")
        return None
    spawn(deliver(doc["id"]))
    doc.pop("_id", None)
    return doc


def sign(body: bytes, secret: str) -> str:
    return "sha256=" + hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()


async def deliver(outbox_id: str, url: str | None = None, secret: str | None = None) -> dict:
    """Entrega una fila del outbox. Si no hay endpoint configurado la deja `queued` (sin perderla)."""
    doc = await db.hive_outbox.find_one({"id": outbox_id}, {"_id": 0})
    if not doc or doc.get("status") == "delivered":
        return doc or {}
    cfg = config()
    target = url or cfg["url"]
    key = secret or _secret()
    if not target or not key or not cfg["enabled"]:
        await db.hive_outbox.update_one({"id": outbox_id}, {"$set": {"status": "queued", "last_error": "HIVE_INBOUND_URL / HIVE_RELAY_SECRET sin configurar", "endpoint": target or None}})
        return {**doc, "status": "queued"}
    body = json.dumps(doc["envelope"], ensure_ascii=False, separators=(",", ":")).encode()
    headers = {
        "Content-Type": "application/json",
        "X-OVC-Event": EVENT,
        "X-OVC-Source": SOURCE_BRUNO,
        "X-OVC-Delivery": doc["id"],
        "X-OVC-Idempotency-Key": doc["message_id"],
        "X-OVC-Timestamp": str(int(_now().timestamp())),
        "X-OVC-Signature": sign(body, key),
        "User-Agent": "BRUNO-HIVE-Relay/1.0",
    }
    attempts = int(doc.get("attempts") or 0) + 1
    code, err = None, None
    try:
        async with httpx.AsyncClient(timeout=8.0) as cli:
            r = await cli.post(target, content=body, headers=headers)
        code = r.status_code
        if r.status_code >= 400 and r.status_code != 409:
            err = f"HTTP {r.status_code}: {r.text[:200]}"
    except Exception as e:  # noqa: BLE001
        err = str(e)[:200]
    log_entry = {"at": _iso(), "code": code, "error": err}
    if not err:
        await db.hive_outbox.update_one({"id": outbox_id}, {"$set": {"status": "delivered", "delivered_at": _iso(), "attempts": attempts, "last_error": None, "endpoint": target, "response_code": code}, "$push": {"attempts_log": {"$each": [log_entry], "$slice": -10}}})
        return {**doc, "status": "delivered", "attempts": attempts, "response_code": code}
    status = "retrying" if attempts < MAX_ATTEMPTS else "failed"
    nxt = _now() + timedelta(seconds=BACKOFF[min(attempts - 1, len(BACKOFF) - 1)])
    await db.hive_outbox.update_one({"id": outbox_id}, {"$set": {"status": status, "attempts": attempts, "last_error": err, "endpoint": target, "next_attempt_at": _iso(nxt), "response_code": code}, "$push": {"attempts_log": {"$each": [log_entry], "$slice": -10}}})
    return {**doc, "status": status, "attempts": attempts, "last_error": err}


async def drain(limit: int = 50) -> dict:
    cfg = config()
    if not cfg["configured"]:
        return {"configured": False, "processed": 0}
    rows = await db.hive_outbox.find({"status": {"$in": ["queued", "retrying"]}, "next_attempt_at": {"$lte": _iso()}}, {"_id": 0, "id": 1}).sort("created_at", 1).limit(limit).to_list(limit)
    out = {"configured": True, "processed": 0, "delivered": 0}
    for r in rows:
        res = await deliver(r["id"])
        out["processed"] += 1
        out["delivered"] += 1 if res.get("status") == "delivered" else 0
    return out


async def stats() -> dict:
    pipe = [{"$group": {"_id": "$status", "n": {"$sum": 1}}}]
    by = {r["_id"]: r["n"] async for r in db.hive_outbox.aggregate(pipe)}
    last = await db.hive_outbox.find_one({}, {"_id": 0, "created_at": 1, "status": 1}, sort=[("created_at", -1)])
    return {**config(), "web_url": web_url(), "by_status": by, "total": sum(by.values()), "last": last}


async def loop():
    await ensure_indexes()
    while True:
        try:
            await drain()
        except Exception as e:  # noqa: BLE001
            logger.warning(f"hive relay drain failed: {e}")
        await asyncio.sleep(60)
