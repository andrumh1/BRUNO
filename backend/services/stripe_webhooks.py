"""Alta idempotente del endpoint de webhook de Stripe para ESTE despliegue (la plataforma ya no lo hace tras desvincular el sandbox).

El signing secret solo lo devuelve Stripe al crear el endpoint; se guarda en `stripe_webhook_endpoints` (Mongo) y el webhook lo
usa como alternativa a STRIPE_WEBHOOK_SECRET. Nunca se devuelve por la API.
"""
import asyncio
import logging
import os
from datetime import datetime, timezone

import stripe

from utils.database import db
from utils.stripe_env import resolve_stripe_key, is_live

logger = logging.getLogger(__name__)

WEBHOOK_PATH = "/api/stripe/webhook"
WEBHOOK_EVENTS = [
    "checkout.session.completed", "checkout.session.async_payment_succeeded", "checkout.session.async_payment_failed", "checkout.session.expired",
    "payment_intent.payment_failed", "charge.refunded", "charge.dispute.created", "charge.dispute.closed",
    "transfer.created", "transfer.updated", "transfer.paid", "transfer.reversed",
    "account.updated", "payout.paid", "payout.failed",
    "invoice.paid", "invoice.payment_succeeded", "customer.subscription.updated", "customer.subscription.deleted",
]


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def public_base_url() -> str:
    return (os.environ.get("FRONTEND_URL") or "").strip().rstrip("/")


async def stored_secrets() -> list[str]:
    out = [(os.environ.get("STRIPE_WEBHOOK_SECRET") or "").strip()]
    async for d in db.stripe_webhook_endpoints.find({}, {"_id": 0, "secret": 1}):
        out.append(d.get("secret") or "")
    return [s for s in out if s]


def _public(doc: dict | None) -> dict | None:
    if not doc:
        return None
    return {k: v for k, v in doc.items() if k != "secret"} | {"has_secret": bool(doc.get("secret"))}


async def ensure_webhook_endpoint(base_url: str | None = None) -> dict:
    key = resolve_stripe_key()
    base = (base_url or public_base_url()).rstrip("/")
    if not key:
        return {"status": "no_key"}
    if not base.startswith("https://"):
        return {"status": "no_public_url", "base_url": base}
    url = base + WEBHOOK_PATH
    live = is_live(key)
    stored = await db.stripe_webhook_endpoints.find_one({"url": url, "livemode": live}, {"_id": 0})
    try:
        remote = await asyncio.to_thread(lambda: list(stripe.WebhookEndpoint.list(limit=100, api_key=key).auto_paging_iter()))
    except stripe.error.StripeError as e:
        return {"status": "stripe_error", "error": str(e)[:200]}
    match = next((e for e in remote if e.get("url") == url), None)
    # Limpieza: endpoints de prueba de otras previews (solo los creados por BRUNO)
    if not live:
        for e in remote:
            if (e.get("metadata") or {}).get("managed_by") == "bruno" and e.get("url") != url and "preview.emergentagent.com" in (e.get("url") or ""):
                try:
                    await asyncio.to_thread(stripe.WebhookEndpoint.delete, e["id"], api_key=key)
                    await db.stripe_webhook_endpoints.delete_many({"endpoint_id": e["id"]})
                except stripe.error.StripeError:
                    pass
    if match and stored and stored.get("endpoint_id") == match["id"]:
        missing = set(WEBHOOK_EVENTS) - set(match.get("enabled_events") or [])
        if missing or match.get("status") != "enabled":
            await asyncio.to_thread(stripe.WebhookEndpoint.modify, match["id"], enabled_events=WEBHOOK_EVENTS, disabled=False, api_key=key)
        await db.stripe_webhook_endpoints.update_one({"endpoint_id": match["id"]}, {"$set": {"checked_at": _now(), "status": "enabled", "events": WEBHOOK_EVENTS}})
        return {"status": "ok", "action": "verified", "endpoint": _public(await db.stripe_webhook_endpoints.find_one({"endpoint_id": match["id"]}, {"_id": 0}))}
    if match and (match.get("metadata") or {}).get("managed_by") != "bruno":
        # Existe pero no lo creamos nosotros: no tenemos su secreto; solo sirve si STRIPE_WEBHOOK_SECRET (env) es el suyo.
        return {"status": "exists_foreign", "endpoint_id": match["id"], "url": url, "livemode": live,
                "note": "Endpoint creado fuera de BRUNO: su whsec debe estar en STRIPE_WEBHOOK_SECRET o bórralo para que BRUNO cree el suyo"}
    if match:  # nuestro, pero sin secreto guardado (p. ej. BD distinta): se recrea para obtener un secreto válido
        await asyncio.to_thread(stripe.WebhookEndpoint.delete, match["id"], api_key=key)
        await db.stripe_webhook_endpoints.delete_many({"endpoint_id": match["id"]})
    try:
        acct = await asyncio.to_thread(stripe.Account.retrieve, api_key=key)
        created = await asyncio.to_thread(stripe.WebhookEndpoint.create, url=url, enabled_events=WEBHOOK_EVENTS, api_version=stripe.api_version,
                                          description="BRUNO backend (auto)", metadata={"managed_by": "bruno", "env": "live" if live else "test"}, api_key=key)
    except stripe.error.StripeError as e:
        return {"status": "stripe_error", "error": str(e)[:200]}
    doc = {"endpoint_id": created["id"], "url": url, "livemode": live, "account_id": acct.get("id"), "secret": created["secret"], "events": WEBHOOK_EVENTS,
           "api_version": created.get("api_version"), "status": created.get("status"), "created_at": _now(), "checked_at": _now()}
    await db.stripe_webhook_endpoints.update_one({"url": url, "livemode": live}, {"$set": doc}, upsert=True)
    logger.info(f"stripe webhook endpoint created: {created['id']} → {url} (live={live})")
    return {"status": "ok", "action": "created", "endpoint": _public(doc)}


async def webhook_status(base_url: str | None = None) -> dict:
    key = resolve_stripe_key()
    base = (base_url or public_base_url()).rstrip("/")
    url = base + WEBHOOK_PATH
    stored = await db.stripe_webhook_endpoints.find_one({"url": url, "livemode": is_live(key)}, {"_id": 0})
    remote = None
    if key and stored:
        try:
            r = await asyncio.to_thread(stripe.WebhookEndpoint.retrieve, stored["endpoint_id"], api_key=key)
            remote = {"id": r["id"], "status": r.get("status"), "url": r.get("url"), "livemode": r.get("livemode"), "enabled_events": len(r.get("enabled_events") or []), "api_version": r.get("api_version")}
        except stripe.error.StripeError as e:
            remote = {"error": str(e)[:160]}
    return {"url": url, "stored": _public(stored), "stripe": remote, "env_secret_set": bool((os.environ.get("STRIPE_WEBHOOK_SECRET") or "").strip())}
