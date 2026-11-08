"""Admin maintenance routes — owner/superadmin only.

Currently exposes a single helper:

    POST /api/admin/migrate-videos
        Iterates ALL videos under the configured Cloudinary cloud and applies
        an `explicit()` call with the same eager derivatives that new uploads
        get (MP4 H.264+AAC 720p + poster JPG). This brings the historical
        catalogue up to par for cross-platform playback.
"""
import sys
import logging
import asyncio
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
import cloudinary
import cloudinary.api
import cloudinary.uploader

sys.path.insert(0, "/app/backend")
from utils.database import db
from utils.security import get_current_user
from models.user import User


router = APIRouter(prefix="/admin", tags=["admin"])
logger = logging.getLogger("bruno.admin")


def _is_admin(user: User) -> bool:
    return getattr(user, "role", None) in ("admin", "superadmin") or getattr(user, "is_admin", False)


EAGER = [
    {"format": "mp4", "video_codec": "h264", "audio_codec": "aac",
     "bit_rate": "1500k", "width": 720, "crop": "limit"},
    {"format": "jpg", "width": 720, "crop": "limit", "start_offset": "auto"},
]


def _migrate_one(public_id: str) -> dict:
    """Run cloudinary.uploader.explicit on a single video public_id."""
    try:
        res = cloudinary.uploader.explicit(
            public_id,
            type="upload",
            resource_type="video",
            eager=EAGER,
            eager_async=True,
        )
        mp4_url = None
        poster = None
        for d in res.get("eager", []) or []:
            if d.get("format") == "mp4" and not mp4_url:
                mp4_url = d.get("secure_url")
            elif d.get("format") == "jpg" and not poster:
                poster = d.get("secure_url")
        return {"public_id": public_id, "ok": True, "mp4_url": mp4_url, "poster_url": poster}
    except Exception as e:
        return {"public_id": public_id, "ok": False, "error": str(e)[:200]}


async def _run_migration(prefix: Optional[str], limit: int):
    """Background task — iterates all videos and triggers explicit() on each.
    Records progress on `db.admin_jobs`."""
    job_id = f"video_migration_{asyncio.get_event_loop().time():.0f}"
    await db.admin_jobs.insert_one({"id": job_id, "type": "video_migration", "status": "running",
                                    "processed": 0, "errors": 0, "limit": limit})
    processed = 0
    errors = 0
    next_cursor = None
    try:
        while processed < limit:
            params = {
                "resource_type": "video",
                "max_results": min(100, limit - processed),
            }
            if prefix:
                params["prefix"] = prefix
            if next_cursor:
                params["next_cursor"] = next_cursor
            page = cloudinary.api.resources(**params)
            for r in page.get("resources", []):
                if processed >= limit:
                    break
                result = _migrate_one(r["public_id"])
                if not result["ok"]:
                    errors += 1
                processed += 1
                # Update DB record (best-effort)
                if r.get("public_id"):
                    try:
                        await db.posts.update_many(
                            {"media.public_id": r["public_id"]},
                            {"$set": {"media.$.mp4_url": result.get("mp4_url"),
                                      "media.$.poster_url": result.get("poster_url")}},
                        )
                    except Exception:
                        pass
            next_cursor = page.get("next_cursor")
            if not next_cursor:
                break
        await db.admin_jobs.update_one(
            {"id": job_id},
            {"$set": {"status": "completed", "processed": processed, "errors": errors}},
        )
    except Exception as e:
        logging.error(f"Video migration job failed: {e}")
        await db.admin_jobs.update_one(
            {"id": job_id},
            {"$set": {"status": "failed", "error": str(e)[:300],
                      "processed": processed, "errors": errors}},
        )


@router.post("/migrate-videos")
async def migrate_videos(
    background: BackgroundTasks,
    prefix: Optional[str] = None,
    limit: int = 500,
    current_user: User = Depends(get_current_user),
):
    """Trigger the Cloudinary video migration in the background.

    Query params:
      • prefix — restrict to a folder (e.g. ``bruno/videos/``)
      • limit  — max number of videos to process (default 500, max 5000)

    Returns immediately with a job id. Poll /api/admin/jobs to see status.
    """
    if not _is_admin(current_user):
        raise HTTPException(status_code=403, detail="Admin only")
    limit = max(1, min(limit, 5000))
    background.add_task(_run_migration, prefix, limit)
    return {"status": "started", "limit": limit, "prefix": prefix}


@router.get("/jobs")
async def list_admin_jobs(current_user: User = Depends(get_current_user)):
    if not _is_admin(current_user):
        raise HTTPException(status_code=403, detail="Admin only")
    jobs = []
    async for j in db.admin_jobs.find({}, {"_id": 0}).sort("id", -1).limit(20):
        jobs.append(j)
    return {"jobs": jobs}


# ─── Diseño seguro de tarjetas: crema BRUNO (#FAF8F3 / #2B2B2B / #474747), nunca "transparent" ───────────────
from pydantic import BaseModel as _BM
from datetime import datetime as _dt, timezone as _tz

CREAM_BG, CREAM_TEXT, CREAM_ACCENT = "#FAF8F3", "#2B2B2B", "#474747"



def _cream_design(existing: Optional[dict]) -> dict:
    d = dict(existing or {})
    d["background"] = {**(d.get("background") or {}), "type": "color", "color": CREAM_BG, "color2": CREAM_BG}
    d["colors"] = {**(d.get("colors") or {}), "text": CREAM_TEXT, "accent": CREAM_ACCENT}
    d.setdefault("version", 2)
    return d


class CreamFixBody(_BM):
    card_ids: list[str] = []
    fix_transparent: bool = True


@router.post("/cards/fix-cream-design")
async def fix_cream_design(body: CreamFixBody, current_user: User = Depends(get_current_user)):
    """Migración puntual: pone el diseño crema seguro en las tarjetas indicadas y sanea cualquier tarjeta con color
    "transparent"/inválido. Solo toca background_color, text_color, template_id y card_design (nunca título, fotos ni visibilidad)."""
    if not _is_admin(current_user):
        raise HTTPException(status_code=403, detail="Admin only")
    now = _dt.now(_tz.utc).isoformat()
    fixed = []
    targets = list(body.card_ids)
    if body.fix_transparent:
        bad_vals = ["transparent", "", None]
        bad = {"$or": [{"background_color": {"$in": bad_vals}}, {"card_design.background.color": {"$in": bad_vals}}]}
        async for c in db.cards.find(bad, {"id": 1}):
            if c["id"] not in targets:
                targets.append(c["id"])
    for cid in targets:
        card = await db.cards.find_one({"id": cid}, {"_id": 0, "id": 1, "card_design": 1})
        if not card:
            continue
        await db.cards.update_one({"id": cid}, {"$set": {
            "template_id": "glass", "background_color": CREAM_BG, "text_color": CREAM_TEXT,
            "card_design": _cream_design(card.get("card_design")), "card_design_version": 2, "updated_at": now,
        }})
        fixed.append(cid)
    return {"fixed": fixed, "count": len(fixed)}


# ---------------------------------------------------------------------------
# Siembra masiva de tarjetas "lugares" desde los CSV de backend/data (idempotente)
# ---------------------------------------------------------------------------
import csv as _csv
import os as _os
import uuid as _uuid

SEED_FILES = {
    "USA": ("BRUNO-Lugares-USA-500.csv", "Montana, Estados Unidos"),
    "Colombia": ("BRUNO-Lugares-Colombia-500.csv", "Medellín, Colombia"),
}


class SeedPlacesBody(_BM):
    owner_email: str = "bruno@brunocard.com"
    countries: list[str] = ["USA", "Colombia"]
    dry_run: bool = False


def _seed_row(row: dict, country: str, region: str) -> Optional[dict]:
    name = (row.get("nombre") or "").strip()
    if not name:
        return None
    zone = (row.get("ciudad_zona") or row.get("comuna_barrio_area") or "").strip()
    desc = (row.get("descripcion_es") or row.get("descripcion") or "").strip()
    kind = (row.get("tipo") or "").strip()
    lat = lng = None
    try:
        lat = float(row.get("latitud")) if (row.get("latitud") or "").strip() else None
        lng = float(row.get("longitud")) if (row.get("longitud") or "").strip() else None
    except ValueError:
        lat = lng = None
    has_coords = lat is not None and lng is not None and -90 <= lat <= 90 and -180 <= lng <= 180
    address = ", ".join([p for p in (zone, region) if p])
    return {"name": name, "kind": kind, "zone": zone, "desc": desc, "lat": lat if has_coords else None, "lng": lng if has_coords else None,
            "address": address, "country": country, "source": (row.get("fuente") or "").strip(), "ref": (row.get("#") or "").strip()}


@router.post("/cards/seed-places")
async def seed_place_cards(body: SeedPlacesBody, current_user: User = Depends(get_current_user)):
    """Crea UNA tarjeta 'lugares' por fila de los CSV en la cuenta indicada. Idempotente: salta (nombre + país) ya existentes.
    Con coordenadas → publicada y con pin; sin coordenadas → borrador 'Por verificar' (nunca se inventan coordenadas ni fotos)."""
    if not _is_admin(current_user):
        raise HTTPException(status_code=403, detail="Admin only")
    owner = await db.users.find_one({"email": body.owner_email.lower().strip()}, {"_id": 0, "id": 1, "email": 1})
    if not owner:
        raise HTTPException(status_code=404, detail=f"Cuenta propietaria no encontrada: {body.owner_email}")
    base = _os.path.join(_os.path.dirname(_os.path.dirname(__file__)), "data")
    report = {"owner": owner["email"], "created": 0, "existing": 0, "drafts": 0, "failed": 0, "failures": [], "dry_run": body.dry_run, "per_country": {}}
    now = _dt.now(_tz.utc).isoformat()
    for country in body.countries:
        if country not in SEED_FILES:
            report["failures"].append({"country": country, "reason": "país desconocido"}); report["failed"] += 1
            continue
        fname, region = SEED_FILES[country]
        path = _os.path.join(base, fname)
        if not _os.path.exists(path):
            report["failures"].append({"country": country, "reason": f"archivo no encontrado: {fname}"}); report["failed"] += 1
            continue
        stats = {"created": 0, "existing": 0, "drafts": 0, "failed": 0}
        with open(path, encoding="utf-8-sig", newline="") as fh:
            for row in _csv.DictReader(fh):
                try:
                    r = _seed_row(row, country, region)
                    if not r:
                        continue
                    exists = await db.cards.find_one(
                        {"user_id": owner["id"], "card_type": "lugares", "title": r["name"],
                         "$or": [{"seed_country": country}, {"seed_country": {"$exists": False}}]},
                        {"_id": 0, "id": 1})
                    if exists:
                        stats["existing"] += 1
                        continue
                    is_draft = r["lat"] is None
                    doc = {
                        "id": str(_uuid.uuid4()), "user_id": owner["id"], "card_type": "lugares", "title": r["name"],
                        "subtitle": r["kind"] or None, "description": r["desc"] or None,
                        "avatar_url": None, "banner_url": None, "gallery_photos": [],
                        "background_color": CREAM_BG, "text_color": CREAM_TEXT, "accent_color": CREAM_ACCENT,
                        "template_id": "glass", "card_design": _cream_design(None), "card_design_version": 2,
                        "social_links": [], "contact_info": None, "links": [], "custom_fields": None, "showcase": None, "legacy_template": None,
                        "location": ({"lat": r["lat"], "lng": r["lng"], "address": r["address"], "place_name": r["name"], "city": r["zone"], "is_public_address": True}
                                     if not is_draft else {"lat": None, "lng": None, "address": r["address"], "place_name": r["name"], "city": r["zone"], "is_public_address": True, "pending_verification": True}),
                        "locations": [],
                        "is_public": not is_draft, "is_draft": is_draft, "show_in_feed": not is_draft, "is_animated": True,
                        "verification_status": "por_verificar" if is_draft else None,
                        "seed_country": country, "seed_ref": r["ref"], "seed_source": r["source"],
                        "created_at": now, "updated_at": now, "views": 0, "views_count": 0,
                    }
                    if not body.dry_run:
                        await db.cards.insert_one(doc)
                    stats["created"] += 1
                    if is_draft:
                        stats["drafts"] += 1
                except Exception as e:  # noqa: BLE001
                    stats["failed"] += 1
                    report["failures"].append({"country": country, "row": row.get("#"), "name": row.get("nombre"), "reason": str(e)[:160]})
        report["per_country"][country] = stats
        for k in ("created", "existing", "drafts", "failed"):
            report[k] += stats[k]
    logger.info(f"seed-places by {current_user.email}: {report}")
    return report
