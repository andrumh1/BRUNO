"""Vista previa de un enlace pegado en el compositor (título, descripción e imagen OG). Solo http(s) públicos, con tope de tamaño y tiempo."""
import html
import ipaddress
import logging
import re
import socket
from typing import Optional
from urllib.parse import urljoin, urlparse

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query

from models.user import User
from utils.security import get_current_user

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/link-preview", tags=["link-preview"])
MAX_BYTES = 400_000
_META = re.compile(r"<meta\s+[^>]*?(?:property|name)\s*=\s*[\"']([^\"']+)[\"'][^>]*?content\s*=\s*[\"']([^\"']*)[\"'][^>]*>|<meta\s+[^>]*?content\s*=\s*[\"']([^\"']*)[\"'][^>]*?(?:property|name)\s*=\s*[\"']([^\"']+)[\"'][^>]*>", re.I)
_TITLE = re.compile(r"<title[^>]*>(.*?)</title>", re.I | re.S)


def _public_host(host: str) -> bool:
    try:
        for info in socket.getaddrinfo(host, None):
            ip = ipaddress.ip_address(info[4][0])
            if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
                return False
        return True
    except Exception:  # noqa: BLE001
        return False


def _parse(body: str, base: str) -> dict:
    meta = {}
    for m in _META.finditer(body):
        k, v = (m.group(1), m.group(2)) if m.group(1) else (m.group(4), m.group(3))
        meta.setdefault((k or "").lower(), html.unescape(v or ""))
    title = meta.get("og:title") or meta.get("twitter:title")
    if not title:
        t = _TITLE.search(body)
        title = html.unescape(re.sub(r"\s+", " ", t.group(1)).strip()) if t else None
    img = meta.get("og:image") or meta.get("og:image:url") or meta.get("twitter:image")
    return {"title": (title or "")[:200] or None, "description": (meta.get("og:description") or meta.get("twitter:description") or meta.get("description") or "")[:400] or None,
            "image": urljoin(base, img) if img else None, "site": (meta.get("og:site_name") or urlparse(base).hostname or "")[:80] or None}


@router.get("")
async def link_preview(url: str = Query(..., min_length=8, max_length=800), user: User = Depends(get_current_user)):
    u = urlparse(url.strip())
    if u.scheme not in ("http", "https") or not u.hostname or not _public_host(u.hostname):
        raise HTTPException(status_code=400, detail={"code": "bad_url", "message": "Enlace no válido"})
    try:
        async with httpx.AsyncClient(timeout=6.0, follow_redirects=True, headers={"User-Agent": "Mozilla/5.0 (compatible; BRUNO-LinkPreview/1.0)", "Accept": "text/html,*/*"}) as c:
            async with c.stream("GET", url) as r:
                if r.status_code >= 400:
                    raise HTTPException(status_code=422, detail={"code": "unreachable", "message": "No pudimos abrir ese enlace"})
                ctype = r.headers.get("content-type", "")
                if ctype.startswith("image/"):
                    return {"url": str(r.url), "title": u.hostname, "description": None, "image": str(r.url), "site": u.hostname}
                buf = b""
                async for chunk in r.aiter_bytes():
                    buf += chunk
                    if len(buf) >= MAX_BYTES:
                        break
                body = buf.decode(r.encoding or "utf-8", errors="ignore")
                return {"url": str(r.url), **_parse(body, str(r.url))}
    except HTTPException:
        raise
    except Exception as e:  # noqa: BLE001
        logger.info("link preview failed %s: %s", url[:80], e)
        raise HTTPException(status_code=422, detail={"code": "unreachable", "message": "No pudimos abrir ese enlace"})
