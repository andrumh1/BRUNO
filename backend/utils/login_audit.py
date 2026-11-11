"""Auditoría de inicios de sesión (BRUNO y apps cliente OVC) + bloqueo progresivo compartido."""
import hashlib
import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import Request

from utils.database import db
from utils.security import client_ip


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def ident_hash(identifier: str) -> str:
    return hashlib.sha256((identifier or "").strip().lower().encode()).hexdigest()[:24]


async def record_login(request: Optional[Request], *, user_id: Optional[str], identifier: str, method: str, success: bool, reason: Optional[str] = None,
                       client_id: str = "bruno") -> None:
    """method: password | phone | google | sso_code | credentials_grant | refresh. Nunca guarda el identificador en claro."""
    ua = request.headers.get("user-agent", "") if request is not None else ""
    await db.login_audit.insert_one({"id": str(uuid.uuid4()), "user_id": user_id, "identifier_hash": ident_hash(identifier), "identifier_kind": identifier_kind(identifier),
                                     "method": method, "client_id": client_id, "success": bool(success), "reason": reason, "ip": client_ip(request) if request is not None else "",
                                     "ua": ua[:200], "created_at": _now_iso(), "created_dt": datetime.now(timezone.utc)})


def identifier_kind(identifier: str) -> str:
    v = (identifier or "").strip()
    if "@" in v[1:]:
        return "email"
    if v.startswith("+") or (v.isdigit() and len(v) >= 8):
        return "phone"
    return "username"


async def ensure_indexes() -> None:
    await db.login_audit.create_index([("user_id", 1), ("created_at", -1)])
    await db.login_audit.create_index("created_dt", expireAfterSeconds=180 * 86400)
