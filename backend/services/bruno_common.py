"""Constantes y utilidades compartidas entre routers/bruno_service.py y routers/bruno_orders.py."""
import re
import time
from datetime import datetime, timezone
from typing import Optional
from urllib.parse import urlparse

import cloudinary.utils
from fastapi import Request

RECIPIENT = "bruno@brunocard.com"
OFFERS = {"CO": {"currency": "COP", "amount": 30000, "label": "COP $30.000"}, "US": {"currency": "USD", "amount": 30, "label": "US$30"}}
ALLOWED_HOSTS = {"brunocard.com", "www.brunocard.com", "localhost"}
STAFF_ROLES = ("admin", "superadmin", "super_admin", "produccion")


def _now():
    return datetime.now(timezone.utc)


def _origin_ok(request: Request) -> bool:
    origin = request.headers.get("origin") or request.headers.get("referer")
    if not origin:
        return False
    host = (urlparse(origin).hostname or "").lower()
    req_host = (request.headers.get("x-forwarded-host") or request.headers.get("host") or "").split(":")[0].lower()
    return host in ALLOWED_HOSTS or (req_host and host == req_host) or host.endswith(".emergentagent.com") or host.endswith(".emergent.host")


def _clean(v: Optional[str], n: int) -> str:
    return re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", (v or "")).strip()[:n]


def _signed_url(f: dict, expires_s: int = 900) -> str:
    return cloudinary.utils.private_download_url(f["public_id"], f.get("format") or "", resource_type=f["resource_type"], type="private", expires_at=int(time.time()) + expires_s, attachment=True)


def is_staff(user) -> bool:
    return bool(user) and (getattr(user, "role", None) in STAFF_ROLES or getattr(user, "is_admin", False))
