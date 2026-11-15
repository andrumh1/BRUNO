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


async def canonical_base(base: str) -> str:
    """Origen final tras redirecciones (p. ej. https://www.dominio → https://dominio): Stripe no sigue 301/308 al entregar webhooks."""
    try:
        import httpx  # noqa: PLC0415
        async with httpx.AsyncClient(follow_redirects=True, timeout=8.0) as c:
            r = await c.head(base + WEBHOOK_PATH)
        u = r.url
        final = f"{u.scheme}://{u.host}" + (f":{u.port}" if u.port and u.port not in (80, 443) else "")
        if final != base:
            logger.info(f"stripe webhook base {base} → canonical {final}")
        return final
    except Exception as e:
        logger.warning(f"canonical_base({base}) failed: {e}")
        return base


async def stored_secrets() -> list[str]:
    out = [(os.environ.get("STRIPE_WEBHOOK_SECRET") or "").strip()]
    async for d in db.stripe_webhook_endpoints.find({}, {"_id": 0, "secret": 1}):
        out.append(d.get("secret") or "")
    return [s for s in out if s]


def _public(doc: dict | None) -> dict | None:
    if not doc:
        return None
    return {k: v for k, v in doc.items() if k != "secret"} | {"has_secret": bool(doc.get("secret"))}


def _managed(e) -> bool:
    return (e.get("metadata") or {}).get("managed_by") == "bruno"


def _origin(url: str) -> str:
    from urllib.parse import urlsplit  # noqa: PLC0415
    u = urlsplit(url)
    return f"{u.scheme}://{u.netloc}"


async def _delete(e, key: str, removed: list) -> None:
    try:
        await asyncio.to_thread(stripe.WebhookEndpoint.delete, e["id"], api_key=key)
        await db.stripe_webhook_endpoints.delete_many({"endpoint_id": e["id"]})
        removed.append({"id": e["id"], "url": e.get("url")})
    except stripe.error.StripeError as ex:
        logger.warning(f"stripe webhook delete {e['id']} failed: {ex}")


async def ensure_webhook_endpoint(base_url: str | None = None) -> dict:
    key = resolve_stripe_key()
    base = (base_url or public_base_url()).rstrip("/")
    if not key:
        return {"status": "no_key"}
    if not base.startswith("https://"):
        return {"status": "no_public_url", "base_url": base}
    base = await canonical_base(base)
    url = base + WEBHOOK_PATH
    live = is_live(key)
    stored = await db.stripe_webhook_endpoints.find_one({"url": url, "livemode": live}, {"_id": 0})
    try:
        remote = await asyncio.to_thread(lambda: list(stripe.WebhookEndpoint.list(limit=100, api_key=key).auto_paging_iter()))
    except stripe.error.StripeError as e:
        return {"status": "stripe_error", "error": str(e)[:200]}
    removed: list = []
    # 1) Alias obsoletos creados por BRUNO: misma URL canónica vía redirección (www → apex) o previews antiguas (solo modo test)
    for e in remote:
        if not _managed(e) or e.get("url") == url:
            continue
        alias = (await canonical_base(_origin(e["url"]))) + WEBHOOK_PATH == url
        stale_preview = (not live) and "preview.emergentagent.com" in e["url"]
        if alias or stale_preview:
            await _delete(e, key, removed)
    # 2) Endpoints en nuestra URL: conservamos solo el nuestro con secreto guardado; duplicados nuestros se eliminan
    ours = [e for e in remote if _managed(e) and e.get("url") == url]
    foreign = [{"id": e["id"], "status": e.get("status")} for e in remote if not _managed(e) and e.get("url") == url]
    keep = next((e for e in ours if stored and e["id"] == stored.get("endpoint_id")), None)
    for e in ours:
        if keep is None or e["id"] != keep["id"]:
            await _delete(e, key, removed)
    if removed:
        logger.info(f"stripe webhook endpoints removed: {removed}")
    if keep is not None:
        missing = set(WEBHOOK_EVENTS) - set(keep.get("enabled_events") or [])
        if missing or keep.get("status") != "enabled":
            await asyncio.to_thread(stripe.WebhookEndpoint.modify, keep["id"], enabled_events=WEBHOOK_EVENTS, disabled=False, api_key=key)
        await db.stripe_webhook_endpoints.update_one({"endpoint_id": keep["id"]}, {"$set": {"checked_at": _now(), "status": "enabled", "events": WEBHOOK_EVENTS}})
        return {"status": "ok", "action": "verified", "removed": removed, "foreign": foreign,
                "endpoint": _public(await db.stripe_webhook_endpoints.find_one({"endpoint_id": keep["id"]}, {"_id": 0}))}
    try:
        acct = await asyncio.to_thread(stripe.Account.retrieve, api_key=key)
        created = await asyncio.to_thread(stripe.WebhookEndpoint.create, url=url, enabled_events=WEBHOOK_EVENTS, api_version=stripe.api_version,
                                          description="BRUNO backend (auto)", metadata={"managed_by": "bruno", "env": "live" if live else "test"}, api_key=key)
    except stripe.error.StripeError as e:
        return {"status": "stripe_error", "error": str(e)[:200]}
    doc = {"endpoint_id": created["id"], "url": url, "livemode": live, "account_id": acct.get("id"), "secret": created["secret"], "events": WEBHOOK_EVENTS,
           "api_version": created.get("api_version"), "status": created.get("status"), "created_at": _now(), "checked_at": _now()}
    await db.stripe_webhook_endpoints.update_one({"url": url, "livemode": live}, {"$set": doc}, upsert=True)
    logger.info(f"stripe webhook endpoint created: {created['id']} → {url} (live={live}); foreign on same url: {foreign}")
    return {"status": "ok", "action": "created", "removed": removed, "foreign": foreign, "endpoint": _public(doc)}


async def webhook_status(base_url: str | None = None) -> dict:
    key = resolve_stripe_key()
    base = (base_url or public_base_url()).rstrip("/")
    if base.startswith("https://"):
        base = await canonical_base(base)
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
