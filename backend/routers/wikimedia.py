"""Búsqueda de imágenes en Wikimedia Commons (fotos verificadas con fuente y licencia)."""
import html
import logging
import re
import time
from typing import Optional

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query

from models.user import User
from utils.security import get_current_user

logger = logging.getLogger("bruno.wikimedia")
router = APIRouter(prefix="/media/wikimedia", tags=["media"])
COMMONS_API = "https://commons.wikimedia.org/w/api.php"
UA = "BRUNO/1.0 (https://brunocard.com; soporte@brunocard.com)"
_cache: dict = {}
ALLOWED_LICENSE = re.compile(r"^(cc0|cc[- ]by(?:[- ]sa)?(?:[- ]\d(\.\d)?)?|public domain|pd)", re.I)


def _strip(s: Optional[str]) -> str:
    return re.sub(r"<[^>]+>", "", html.unescape(s or "")).strip()


@router.get("/search")
async def wikimedia_search(q: str = Query(..., min_length=2, max_length=120), limit: int = Query(20, ge=1, le=40), user: User = Depends(get_current_user)):
    key = (q.strip().lower(), limit)
    hit = _cache.get(key)
    if hit and time.time() - hit[0] < 600:
        return hit[1]
    params = {"action": "query", "format": "json", "generator": "search", "gsrsearch": f"filetype:bitmap {q.strip()}", "gsrnamespace": 6, "gsrlimit": limit,
              "prop": "imageinfo", "iiprop": "url|size|extmetadata|mime", "iiurlwidth": 640, "iiextmetadatafilter": "Artist|LicenseShortName|LicenseUrl|Credit|ImageDescription|Attribution"}
    try:
        async with httpx.AsyncClient(timeout=12, headers={"User-Agent": UA}) as cl:
            r = await cl.get(COMMONS_API, params=params)
            r.raise_for_status()
            data = r.json()
    except Exception as e:  # noqa: BLE001
        logger.warning(f"wikimedia search failed: {e}")
        raise HTTPException(status_code=502, detail="Wikimedia Commons no respondió. Inténtalo de nuevo.")
    out = []
    for page in (data.get("query", {}).get("pages", {}) or {}).values():
        info = (page.get("imageinfo") or [{}])[0]
        meta = info.get("extmetadata") or {}
        lic = _strip((meta.get("LicenseShortName") or {}).get("value"))
        if not info.get("url") or not (info.get("mime") or "").startswith("image/") or not ALLOWED_LICENSE.match(lic or ""):
            continue
        author = _strip((meta.get("Artist") or {}).get("value")) or _strip((meta.get("Credit") or {}).get("value")) or "Autor desconocido"
        out.append({"title": (page.get("title") or "").replace("File:", ""), "thumb": info.get("thumburl") or info.get("url"), "url": info.get("url"),
                    "width": info.get("width"), "height": info.get("height"), "author": author[:120], "license": lic, "license_url": _strip((meta.get("LicenseUrl") or {}).get("value")),
                    "description": _strip((meta.get("ImageDescription") or {}).get("value"))[:200], "source_url": info.get("descriptionurl"), "source": "Wikimedia Commons"})
    res = {"results": out, "attribution": "Imágenes de Wikimedia Commons; cada foto conserva su autor y licencia."}
    _cache[key] = (time.time(), res)
    return res
