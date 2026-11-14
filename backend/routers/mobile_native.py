"""Mobile-native API surface.

Two pillars for the native (Capacitor) client. La autenticación (login, Google, refresh, logout, biometría local)
vive ÚNICAMENTE en /api/auth/* (server.py + utils/security.py): aquí no se emiten tokens.

1. PUSH NOTIFICATIONS ARCHITECTURE
   - Register / unregister mobile device tokens (FCM Android / APNs iOS / Expo).
   - Per-device metadata (platform, model, locale, app version).
   - Test endpoint to send a notification to a single device.

2. OFFLINE MODE — CATALOG SYNC
   - Sync manifest with per-collection timestamps & counts so the client
     can decide what to pull.
   - Delta endpoints (cards, store products, deal orders, profile) using
     `since` (ISO timestamp) + cursor pagination for large catalogs.
   - Bulk-pull endpoint for first install hydration.
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from models.user import User
from utils.database import db
from utils.security import get_current_user

router = APIRouter(prefix="/mobile", tags=["mobile-native"])

VALID_PLATFORMS = {"ios", "android", "expo", "huawei"}


# ─── Models ───────────────────────────────────────────────────────────────────


class DeviceRegisterRequest(BaseModel):
    device_token: str = Field(..., min_length=8, description="FCM/APNs/Expo token")
    platform: str = Field(..., description="ios | android | expo | huawei")
    device_id: Optional[str] = Field(None, description="Stable hardware-side device id")
    device_name: Optional[str] = None
    device_model: Optional[str] = None
    os_version: Optional[str] = None
    app_version: Optional[str] = None
    locale: Optional[str] = None
    timezone: Optional[str] = None


class DeviceOut(BaseModel):
    id: str
    device_id: Optional[str] = None
    platform: str
    device_name: Optional[str] = None
    device_model: Optional[str] = None
    app_version: Optional[str] = None
    locale: Optional[str] = None
    last_used_at: str
    created_at: str


class SyncManifestOut(BaseModel):
    server_time: str
    collections: dict


class SyncEnvelope(BaseModel):
    server_time: str
    next_cursor: Optional[str] = None
    has_more: bool
    count: int
    items: List[dict]


# ─── Helpers ──────────────────────────────────────────────────────────────────


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).isoformat()


# ─── 1. PUSH NOTIFICATIONS — DEVICE REGISTRATION ──────────────────────────────


@router.post("/devices/register", response_model=DeviceOut)
async def register_device(
    req: DeviceRegisterRequest,
    current_user: User = Depends(get_current_user),
):
    if req.platform not in VALID_PLATFORMS:
        raise HTTPException(status_code=400, detail=f"platform must be one of {sorted(VALID_PLATFORMS)}")

    now = _iso(_now())
    # Un token FCM identifica un teléfono: si otro usuario lo tenía registrado en este mismo dispositivo se le da de baja,
    # para que nunca reciba los avisos del usuario que acaba de iniciar sesión.
    await db.mobile_devices.update_many(
        {"device_token": req.device_token, "user_id": {"$ne": current_user.id}, "is_active": True},
        {"$set": {"is_active": False, "released_at": now}},
    )
    # Upsert by (user_id, device_token) — re-registration just refreshes metadata.
    existing = await db.mobile_devices.find_one(
        {"user_id": current_user.id, "device_token": req.device_token},
        {"_id": 0},
    )
    if existing:
        await db.mobile_devices.update_one(
            {"id": existing["id"]},
            {"$set": {
                "platform": req.platform,
                "device_id": req.device_id,
                "device_name": req.device_name,
                "device_model": req.device_model,
                "os_version": req.os_version,
                "app_version": req.app_version,
                "locale": req.locale,
                "timezone": req.timezone,
                "last_used_at": now,
                "is_active": True,
            }},
        )
        device_id = existing["id"]
        created_at = existing.get("created_at", now)
    else:
        device_id = str(uuid.uuid4())
        await db.mobile_devices.insert_one({
            "id": device_id,
            "user_id": current_user.id,
            "device_token": req.device_token,
            "platform": req.platform,
            "device_id": req.device_id,
            "device_name": req.device_name,
            "device_model": req.device_model,
            "os_version": req.os_version,
            "app_version": req.app_version,
            "locale": req.locale,
            "timezone": req.timezone,
            "created_at": now,
            "last_used_at": now,
            "is_active": True,
        })
        created_at = now

    await db.users.update_one(
        {"id": current_user.id},
        {"$set": {"push_notifications_enabled": True}},
    )

    return DeviceOut(
        id=device_id,
        device_id=req.device_id,
        platform=req.platform,
        device_name=req.device_name,
        device_model=req.device_model,
        app_version=req.app_version,
        locale=req.locale,
        last_used_at=now,
        created_at=created_at,
    )


class DeviceUnregisterRequest(BaseModel):
    device_token: str = Field(..., min_length=8)


@router.post("/devices/unregister")
async def release_device_token(req: DeviceUnregisterRequest, current_user: User = Depends(get_current_user)):
    """Cierre de sesión en la app: el token FCM deja de pertenecer a este usuario (no se envían más push a ese teléfono)."""
    r = await db.mobile_devices.update_many(
        {"user_id": current_user.id, "device_token": req.device_token, "is_active": True},
        {"$set": {"is_active": False, "released_at": _iso(_now())}},
    )
    return {"ok": True, "released": r.modified_count}



@router.get("/devices", response_model=List[DeviceOut])
async def list_devices(current_user: User = Depends(get_current_user)):
    devices = await db.mobile_devices.find(
        {"user_id": current_user.id, "is_active": True},
        {"_id": 0, "device_token": 0},
    ).sort("last_used_at", -1).to_list(50)
    return [
        DeviceOut(
            id=d["id"],
            device_id=d.get("device_id"),
            platform=d["platform"],
            device_name=d.get("device_name"),
            device_model=d.get("device_model"),
            app_version=d.get("app_version"),
            locale=d.get("locale"),
            last_used_at=d.get("last_used_at", ""),
            created_at=d.get("created_at", ""),
        )
        for d in devices
    ]


@router.delete("/devices/{device_id}")
async def unregister_device(device_id: str, current_user: User = Depends(get_current_user)):
    result = await db.mobile_devices.update_one(
        {"id": device_id, "user_id": current_user.id},
        {"$set": {"is_active": False, "unregistered_at": _iso(_now())}},
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Device not found")
    remaining = await db.mobile_devices.count_documents(
        {"user_id": current_user.id, "is_active": True}
    )
    if remaining == 0:
        # Also check web push subscriptions before flipping the flag.
        web_subs = await db.push_subscriptions.count_documents({"user_id": current_user.id})
        if web_subs == 0:
            await db.users.update_one(
                {"id": current_user.id},
                {"$set": {"push_notifications_enabled": False}},
            )
    return {"status": "unregistered", "device_id": device_id}


# ─── 3. OFFLINE MODE — CATALOG SYNC ───────────────────────────────────────────


def _parse_since(since: Optional[str]) -> Optional[datetime]:
    if not since:
        return None
    try:
        dt = datetime.fromisoformat(since.replace("Z", "+00:00"))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=f"Invalid 'since' timestamp: {e}") from e
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt


def _doc_updated_at(doc: dict) -> str:
    """Return an ISO timestamp the client can use as next-cursor anchor."""
    val = doc.get("updated_at") or doc.get("created_at")
    if isinstance(val, datetime):
        return _iso(val)
    return val or _iso(_now())


async def _max_updated(collection: str, query: dict) -> Optional[str]:
    cursor = db[collection].find(query, {"_id": 0, "updated_at": 1, "created_at": 1}).sort(
        [("updated_at", -1), ("created_at", -1)]
    ).limit(1)
    docs = await cursor.to_list(1)
    if not docs:
        return None
    return _doc_updated_at(docs[0])


@router.get("/sync/manifest", response_model=SyncManifestOut)
async def sync_manifest(current_user: User = Depends(get_current_user)):
    """Lightweight manifest the client polls to decide which collections need pulling."""
    uid = current_user.id

    cards_count = await db.cards.count_documents({"user_id": uid})
    store_count = await db.store_products.count_documents({"is_active": True})
    orders_count = await db.deal_orders.count_documents({"user_id": uid})

    collections = {
        "cards": {
            "count": cards_count,
            "last_modified": await _max_updated("cards", {"user_id": uid}),
            "endpoint": "/api/mobile/sync/cards",
        },
        "store_products": {
            "count": store_count,
            "last_modified": await _max_updated("store_products", {"is_active": True}),
            "endpoint": "/api/mobile/sync/store",
        },
        "deal_orders": {
            "count": orders_count,
            "last_modified": await _max_updated("deal_orders", {"user_id": uid}),
            "endpoint": "/api/mobile/sync/deal-orders",
        },
        "profile": {
            "count": 1,
            "last_modified": _iso(_now()),
            "endpoint": "/api/mobile/sync/profile",
        },
    }
    return SyncManifestOut(server_time=_iso(_now()), collections=collections)


async def _paginated_delta(
    collection: str,
    base_query: dict,
    since: Optional[str],
    cursor: Optional[str],
    limit: int,
    projection: Optional[dict] = None,
) -> SyncEnvelope:
    proj = projection if projection is not None else {"_id": 0}
    query = dict(base_query)

    # Cursor wins over `since` for pagination continuity.
    anchor = cursor or since
    anchor_dt = _parse_since(anchor)
    if anchor_dt:
        query["$or"] = [
            {"updated_at": {"$gt": _iso(anchor_dt)}},
            {"$and": [
                {"updated_at": {"$exists": False}},
                {"created_at": {"$gt": _iso(anchor_dt)}},
            ]},
        ]

    docs = await db[collection].find(query, proj).sort(
        [("updated_at", 1), ("created_at", 1)]
    ).limit(limit + 1).to_list(limit + 1)

    has_more = len(docs) > limit
    items = docs[:limit]
    next_cursor = _doc_updated_at(items[-1]) if has_more and items else None

    return SyncEnvelope(
        server_time=_iso(_now()),
        next_cursor=next_cursor,
        has_more=has_more,
        count=len(items),
        items=items,
    )


@router.get("/sync/cards", response_model=SyncEnvelope)
async def sync_cards(
    current_user: User = Depends(get_current_user),
    since: Optional[str] = Query(None, description="ISO timestamp — only changes after this"),
    cursor: Optional[str] = Query(None, description="next_cursor from previous page"),
    limit: int = Query(100, ge=1, le=500),
):
    return await _paginated_delta(
        "cards", {"user_id": current_user.id}, since, cursor, limit
    )


@router.get("/sync/store", response_model=SyncEnvelope)
async def sync_store(
    current_user: User = Depends(get_current_user),  # noqa: ARG001
    since: Optional[str] = Query(None),
    cursor: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
):
    return await _paginated_delta(
        "store_products", {"is_active": True}, since, cursor, limit
    )


@router.get("/sync/deal-orders", response_model=SyncEnvelope)
async def sync_deal_orders(
    current_user: User = Depends(get_current_user),
    since: Optional[str] = Query(None),
    cursor: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
):
    return await _paginated_delta(
        "deal_orders", {"user_id": current_user.id}, since, cursor, limit
    )


@router.get("/sync/profile")
async def sync_profile(current_user: User = Depends(get_current_user)):
    user_doc = await db.users.find_one(
        {"id": current_user.id},
        {"_id": 0, "hashed_password": 0, "password": 0},
    )
    if not user_doc:
        raise HTTPException(status_code=404, detail="Profile not found")
    return {"server_time": _iso(_now()), "profile": user_doc}


@router.get("/sync/bootstrap")
async def sync_bootstrap(
    current_user: User = Depends(get_current_user),
    cards_limit: int = Query(200, ge=0, le=500),
    store_limit: int = Query(200, ge=0, le=500),
    orders_limit: int = Query(100, ge=0, le=500),
):
    """One-shot hydration endpoint for first-run installs.

    Mobile clients call this once after login to fill local SQLite/Realm cache
    instead of paginating each collection.
    """
    cards = await db.cards.find(
        {"user_id": current_user.id}, {"_id": 0}
    ).sort([("sort_order", 1), ("created_at", -1)]).limit(cards_limit).to_list(cards_limit)

    store = await db.store_products.find(
        {"is_active": True}, {"_id": 0}
    ).sort("created_at", -1).limit(store_limit).to_list(store_limit)

    orders = await db.deal_orders.find(
        {"user_id": current_user.id}, {"_id": 0}
    ).sort("created_at", -1).limit(orders_limit).to_list(orders_limit)

    profile = await db.users.find_one(
        {"id": current_user.id}, {"_id": 0, "hashed_password": 0, "password": 0}
    )

    return {
        "server_time": _iso(_now()),
        "profile": profile,
        "cards": cards,
        "store_products": store,
        "deal_orders": orders,
        "counts": {
            "cards": len(cards),
            "store_products": len(store),
            "deal_orders": len(orders),
        },
    }


class OfflineCardChange(BaseModel):
    op: str = Field(..., description="create | update | delete")
    id: Optional[str] = None
    data: Optional[dict] = None
    client_updated_at: Optional[str] = None


class OfflinePushRequest(BaseModel):
    cards: List[OfflineCardChange] = []


@router.post("/sync/push")
async def sync_push(
    req: OfflinePushRequest,
    current_user: User = Depends(get_current_user),
):
    """Apply changes the client made while offline.

    Conflict resolution uses last-write-wins by `updated_at`. The response
    enumerates each change so the client can reconcile its local cache.
    """
    results = []
    now = _iso(_now())
    for change in req.cards:
        op = (change.op or "").lower()
        if op == "create" and change.data:
            new_id = change.data.get("id") or str(uuid.uuid4())
            doc = {
                **change.data,
                "id": new_id,
                "user_id": current_user.id,
                "created_at": change.data.get("created_at") or now,
                "updated_at": now,
            }
            try:
                await db.cards.insert_one(doc)
                results.append({"op": op, "id": new_id, "status": "created"})
            except Exception as e:  # noqa: BLE001
                results.append({"op": op, "id": new_id, "status": "error", "error": str(e)})
        elif op == "update" and change.id and change.data:
            existing = await db.cards.find_one(
                {"id": change.id, "user_id": current_user.id}, {"_id": 0}
            )
            if not existing:
                results.append({"op": op, "id": change.id, "status": "not_found"})
                continue
            # Last-write-wins.
            server_updated = existing.get("updated_at")
            client_updated = change.client_updated_at
            if server_updated and client_updated and server_updated > client_updated:
                results.append({
                    "op": op, "id": change.id, "status": "conflict",
                    "server": existing,
                })
                continue
            update_doc = {**change.data, "updated_at": now}
            update_doc.pop("id", None)
            update_doc.pop("user_id", None)
            await db.cards.update_one(
                {"id": change.id, "user_id": current_user.id},
                {"$set": update_doc},
            )
            results.append({"op": op, "id": change.id, "status": "updated"})
        elif op == "delete" and change.id:
            result = await db.cards.delete_one(
                {"id": change.id, "user_id": current_user.id}
            )
            results.append({
                "op": op, "id": change.id,
                "status": "deleted" if result.deleted_count else "not_found",
            })
        else:
            results.append({"op": op, "id": change.id, "status": "invalid"})

    return {"server_time": now, "results": results}


# ─── Public utility — VAPID key & app config for native bootstrap ─────────────


@router.get("/config")
async def mobile_config():
    """Public config the mobile app reads on startup."""
    import os as _os
    return {
        "min_app_version": "1.0.0",
        "vapid_public_key": _os.environ.get("VAPID_PUBLIC_KEY", ""),
        "supports": {
            "biometric": "local",
            "fcm": True,
            "apns": True,
            "expo": True,
            "offline_sync": True,
            "stripe": True,
            "deal_integration": True,
        },
        "endpoints": {
            "auth_login": "/api/auth/login",
            "auth_google": "/api/auth/google",
            "auth_refresh": "/api/auth/refresh",
            "auth_logout": "/api/auth/logout",
            "device_register": "/api/mobile/devices/register",
            "sync_manifest": "/api/mobile/sync/manifest",
            "sync_bootstrap": "/api/mobile/sync/bootstrap",
        },
    }
