"""Eliminación de cuenta dentro de la app (Apple 5.1.1(v)): irreversible, ejecutada de verdad.
Qué pasa: el perfil se convierte en una lápida (sin nombre, @, correo, foto ni credenciales), el contenido de la persona se borra o anonimiza,
todas sus sesiones (BRUNO + SSO HIVE/DEAL) se cierran y su @usuario queda bloqueado para siempre (`retired_handles`).
Qué se conserva (obligación legal/contable), sin asociarlo a ningún perfil público: libros contables, movimientos Octo, pagos, pedidos, derechos,
transacciones de tiendas, facturas/estados, auditoría de seguridad y moderación. Esos registros apuntan a un id de usuario que ya no tiene perfil."""
import hashlib
import logging
import uuid
from datetime import datetime, timezone

from utils.database import db

logger = logging.getLogger(__name__)

ANON_NAME = "Usuario eliminado"
ANON_ID = "deleted_user"

# Colecciones con datos/contenido de la persona → se BORRAN (campo que apunta al usuario)
DELETE = [
    ("cards", "user_id"), ("card_versions", "user_id"), ("received_cards", "user_id"), ("nfc_cards", "user_id"), ("share_refs", "owner_id"),
    ("posts", "user_id"), ("post_drafts", "user_id"), ("comments", "user_id"), ("comment_likes", "user_id"), ("likes", "user_id"), ("reactions", "user_id"),
    ("bookmarks", "user_id"), ("hidden_posts", "user_id"), ("feed_interactions", "user_id"), ("interactions", "user_id"), ("post_views", "user_id"),
    ("video_views", "user_id"), ("video_progress", "user_id"), ("watch_history", "user_id"), ("search_history", "user_id"), ("saved_places", "user_id"),
    ("map_pins", "user_id"), ("stories", "user_id"), ("scheduled_stories", "user_id"), ("story_highlights", "user_id"), ("albums", "owner_id"), ("album_media", "owner_id"),
    ("series", "user_id"), ("series_follows", "user_id"), ("polls", "created_by"), ("live_reminders", "user_id"), ("live_access", "user_id"),
    ("events", "organizer_id"), ("event_invitations", "linked_user_id"), ("event_photos", "uploader_id"), ("event_photo_comments", "user_id"), ("event_photo_reactions", "user_id"),
    ("subcards", "owner_id"), ("subcard_entries", "owner_id"), ("marketplace_products", "seller_id"), ("mall_store_follows", "user_id"), ("shopping_carts", "user_id"),
    ("product_favorites", "user_id"), ("promotions", "owner_id"), ("discount_codes", "owner_id"), ("mall_floor_prefs", "user_id"),
    ("group_members", "user_id"), ("hive_outbox", "sender_id"), ("notifications", "user_id"), ("notification_logs", "user_id"), ("push_subscriptions", "user_id"),
    ("push_log", "user_id"), ("mobile_devices", "user_id"), ("known_devices", "user_id"), ("biometric_credentials", "user_id"), ("biometric_challenges", "user_id"),
    ("user_preferences", "user_id"), ("notification_preferences", "user_id"), ("user_profiles", "user_id"), ("user_saved_data", "user_id"), ("user_points", "user_id"),
    ("point_transactions", "user_id"), ("ai_conversations", "user_id"), ("daily_digests", "user_id"), ("onboarding_reminders", "user_id"), ("search_index", "owner_id"),
    ("close_friends", "user_id"), ("close_friends", "friend_id"), ("blocks", "user_id"), ("blocks", "blocked_id"), ("follows", "follower_id"), ("follows", "following_id"),
    ("community_topfans", "fan_id"), ("community_topfans_week", "fan_id"), ("community_topfans", "creator_id"), ("community_topfans_week", "creator_id"),
    ("location_shares", "user_id"), ("octo_streaks", "user_id"), ("octo_notified", "user_id"), ("balance_alerts", "user_id"), ("earnings_goals", "user_id"),
    # credenciales / sesiones
    ("refresh_tokens", "user_id"), ("user_sessions", "user_id"), ("password_reset_tokens", "user_id"), ("email_verifications", "user_id"), ("phone_otps", "user_id"),
    ("login_attempts", "user_id"), ("native_auth_handoffs", "user_id"), ("connected_accounts", "user_id"), ("sso_consents", "user_id"), ("sso_codes", "user_id"),
    ("apple_link_tokens", "existing_user_id"),
]
# Arrays de los que se saca al usuario
PULL = [("chats", "participants"), ("chats", "muted_by"), ("lives", "participant_ids"), ("lives", "muted_user_ids"), ("lives", "banned_user_ids"), ("live_questions", "upvoters"), ("messages", "read_by")]
# Registros que se conservan (otros usuarios / ley) pero se desvinculan de la identidad
ANON = [
    ("messages", "sender_id", {"sender_name": ANON_NAME, "content": "Mensaje eliminado", "attachments": [], "is_deleted": True}),
    ("live_comments", "user_id", {"user_name": ANON_NAME, "username": None}), ("live_questions", "user_id", {"user_name": ANON_NAME}),
    ("mall_store_reviews", "user_id", {"user_name": ANON_NAME, "username": None, "avatar_url": None}), ("reports", "reporter_id", {}),
    ("notifications", "actor_id", {"actor_name": ANON_NAME, "actor_username": None, "actor_avatar": None}), ("card_transfers", "from_user_id", {}),
    ("card_transfers", "accepted_by", {}), ("video_calls", "participants", {}), ("live_gifts", "from_user_id", {"from_name": ANON_NAME}),
    ("creator_gifts", "from_user_id", {"from_name": ANON_NAME}), ("event_invitations", "invited_by", {}), ("group_members", "by", {}),
]
# Financiero / legal: se conservan tal cual (sin perfil público al que apuntar)
KEEP = ["ledger", "ledger_entries", "octo_wallets", "octo_movements", "credit_wallets", "credit_movements", "payment_transactions", "service_payments",
        "stripe_events", "entitlements", "entitlement_events", "premium_licenses", "card_entitlements", "store_transactions", "marketplace_orders", "store_orders",
        "deal_orders", "withdrawals", "withdrawal_receipts", "monthly_statements", "subscriptions", "audit_logs", "login_audit", "moderation_actions", "moderation_flags",
        "sso_audit", "account_deletions"]


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


async def preview(user_id: str) -> dict:
    """Qué se va a borrar (para la pantalla de explicación)."""
    counts = {
        "cards": await db.cards.count_documents({"user_id": user_id}),
        "posts": await db.posts.count_documents({"user_id": user_id, "is_deleted": {"$ne": True}}),
        "stories": await db.stories.count_documents({"user_id": user_id}),
        "comments": await db.comments.count_documents({"user_id": user_id}),
        "products": await db.marketplace_products.count_documents({"seller_id": user_id}),
        "stores": await db.mall_stores.count_documents({"owner_id": user_id}),
        "groups_owned": await db.groups.count_documents({"owner_id": user_id}),
        "chats": await db.chats.count_documents({"participants": user_id}),
        "followers": await db.follows.count_documents({"following_id": user_id}),
        "following": await db.follows.count_documents({"follower_id": user_id}),
    }
    wallet = await db.octo_wallets.find_one({"user_id": user_id}, {"_id": 0, "balance_a": 1, "gold_a": 1, "balance": 1})
    ent_active = await db.entitlements.count_documents({"user_id": user_id, "status": "active"})
    return {"counts": counts, "octo_wallet": wallet or None, "active_entitlements": ent_active,
            "kept": ["Registros de pagos, Octo y derechos (obligación contable), sin nombre ni @ ni foto", "Auditoría de seguridad y moderación"],
            "handle_rule": "El @usuario queda bloqueado para siempre: nadie podrá volver a registrarlo en BRUNO ni en las apps del ecosistema (HIVE, DEAL)."}


async def _end_sessions(user_id: str) -> None:
    from utils import security as _sec  # noqa: PLC0415
    await _sec.revoke_all_user_tokens(user_id)
    await db.refresh_tokens.delete_many({"user_id": user_id})
    try:
        from routers.sso import end_sso_sessions  # noqa: PLC0415
        await end_sso_sessions(user_id, None, "account_deleted")
    except Exception as exc:  # las apps SSO se avisan en el mejor esfuerzo; nunca bloquea el borrado
        logger.warning("account_deletion: sso end failed user=%s err=%s", user_id, exc)
    await db.sso_sessions.update_many({"user_id": user_id, "active": True}, {"$set": {"active": False, "ended_at": _now(), "reason": "account_deleted"}})
    await db.sso_refresh.update_many({"user_id": user_id, "revoked_at": None}, {"$set": {"revoked_at": _now(), "reason": "account_deleted"}})


async def _owned_structures(user_id: str, stats: dict) -> None:
    """Tiendas, grupos y lives de la persona: lo suyo desaparece; lo compartido se cierra limpiamente."""
    r = await db.mall_stores.update_many({"owner_id": user_id}, {"$set": {"status": "deleted", "is_active": False, "deleted_at": _now(), "name": ANON_NAME, "slug": None, "logo_url": None}})
    stats["mall_stores_closed"] = r.modified_count
    owned = [g["id"] async for g in db.groups.find({"owner_id": user_id}, {"_id": 0, "id": 1})]
    if owned:
        await db.group_members.delete_many({"group_id": {"$in": owned}})
        await db.groups.delete_many({"id": {"$in": owned}})
    stats["groups_deleted"] = len(owned)
    r = await db.lives.update_many({"host_id": user_id, "status": {"$in": ["live", "scheduled", "waiting"]}}, {"$set": {"status": "ended", "ended_at": _now(), "ended_reason": "account_deleted"}})
    stats["lives_ended"] = r.modified_count
    await db.lives.update_many({"host_id": user_id}, {"$set": {"host_name": ANON_NAME, "host_handle": None, "host_avatar": None, "is_deleted": True}})
    cards = [c["id"] async for c in db.cards.find({"user_id": user_id}, {"_id": 0, "id": 1})]
    if cards:
        await db.card_views.delete_many({"card_id": {"$in": cards}})
        await db.card_analytics.delete_many({"card_id": {"$in": cards}})
        await db.nfc_cards.update_many({"card_id": {"$in": cards}}, {"$set": {"card_id": None, "unlinked_at": _now(), "unlink_reason": "account_deleted"}})
    stats["cards"] = len(cards)


async def execute(user_doc: dict, reason: str = "user_request") -> dict:
    """Borra de verdad. Idempotente: una cuenta ya eliminada devuelve el registro existente."""
    user_id = user_doc["id"]
    prev = await db.account_deletions.find_one({"user_id": user_id, "status": "completed"}, {"_id": 0})
    if prev:
        return prev
    username = (user_doc.get("username") or "").lower() or None
    email = (user_doc.get("email") or "").lower()
    rec = {"id": str(uuid.uuid4()), "user_id": user_id, "username": username, "email_hash": hashlib.sha256(email.encode()).hexdigest() if email else None,
           "requested_at": _now(), "status": "running", "reason": reason, "stats": {}}
    await db.account_deletions.update_one({"user_id": user_id}, {"$set": rec}, upsert=True)
    stats: dict = {}

    await _end_sessions(user_id)
    await _owned_structures(user_id, stats)
    for coll, field in DELETE:
        try:
            r = await db[coll].delete_many({field: user_id})
            if r.deleted_count:
                stats[f"{coll}.{field}"] = r.deleted_count
        except Exception as exc:
            logger.warning("account_deletion: delete %s.%s failed: %s", coll, field, exc)
    for coll, field in PULL:
        await db[coll].update_many({field: user_id}, {"$pull": {field: user_id}})
    for coll, field, extra in ANON:
        if field == "participants":
            await db[coll].update_many({field: user_id}, {"$set": {"participants.$[p]": ANON_ID, "anonymized_at": _now()}}, array_filters=[{"p": user_id}])
            continue
        await db[coll].update_many({field: user_id}, {"$set": {field: ANON_ID, "anonymized_at": _now(), **extra}})
    # el @ queda bloqueado para siempre
    if username:
        await db.retired_handles.update_one({"username": username}, {"$setOnInsert": {"username": username, "user_id": user_id, "retired_at": _now(), "reason": "account_deleted"}}, upsert=True)
    # lápida: sin perfil, sin credenciales, sin forma de iniciar sesión
    await db.users.update_one({"id": user_id}, {"$set": {
        "name": ANON_NAME, "email": f"deleted+{user_id}@deleted.brunocard.com", "username": None, "avatar_url": None, "bio": None, "phone": None, "phone_verified": False,
        "hashed_password": "", "apple_sub": None, "google_sub": None, "auth_providers": [], "is_active": False, "is_deleted": True, "deleted_at": _now(),
        "email_login_disabled": True, "tokens_valid_after": _now(), "deleted_username": username}})
    await db.account_deletions.update_one({"user_id": user_id}, {"$set": {"status": "completed", "completed_at": _now(), "stats": stats}})
    out = await db.account_deletions.find_one({"user_id": user_id}, {"_id": 0})
    logger.info("account_deletion: completed user=%s stats=%s", user_id, stats)
    return out
