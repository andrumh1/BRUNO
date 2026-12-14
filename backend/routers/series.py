"""Series (listas de reproducción de videos largos) + capítulos automáticos con IA."""
from utils.locale import base_lang  # noqa: E402
import asyncio
import json
import logging
import os
import re
import tempfile
import uuid
from datetime import datetime, timezone
from typing import List, Optional

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from models.user import User
from utils.database import db
from utils.series_index import index_series as _index_series
from utils.security import get_current_user, get_current_user_optional
from utils.locale import current_lang
from services import live_categories as LC

router = APIRouter(tags=["series"])
logger = logging.getLogger("bruno.series")
LONG_MIN = 180


def _now():
    return datetime.now(timezone.utc).isoformat()


def _is_long(post: dict) -> bool:
    return any((m or {}).get("type") == "video" and (m.get("duration") or 0) >= LONG_MIN for m in post.get("media") or [])


async def _video_cards(ids: List[str], ep_meta: Optional[dict] = None) -> list:
    if not ids:
        return []
    ep_meta = ep_meta or {}
    posts = {p["id"]: p async for p in db.posts.find({"id": {"$in": ids}, "is_deleted": {"$ne": True}}, {"_id": 0, "id": 1, "content": 1, "media": 1, "user_id": 1, "likes_count": 1, "views_count": 1, "created_at": 1, "chapters": 1, "visibility": 1})}
    out = []
    for i in ids:
        p = posts.get(i)
        if not p:
            continue
        m = (p.get("media") or [{}])[0]
        em = ep_meta.get(p["id"]) or {}
        out.append({"id": p["id"], "title": (em.get("title") or (p.get("content") or "").split("\n")[0][:120]), "episode_description": em.get("description") or "", "auto_title": not em.get("title"), "thumb": m.get("poster_url") or m.get("thumbnail_url"), "duration": m.get("duration"), "likes": p.get("likes_count", 0), "views": p.get("views_count", 0), "created_at": p.get("created_at"), "visibility": p.get("visibility", "public")})
    return out


async def _series_out(s: dict, viewer_id: Optional[str]) -> dict:
    owner = await db.users.find_one({"id": s["user_id"]}, {"_id": 0, "id": 1, "name": 1, "avatar_url": 1})
    videos = await _video_cards(s.get("video_ids") or [], s.get("episodes_meta") or {})
    if viewer_id != s["user_id"]:
        videos = [v for v in videos if v["visibility"] == "public"]
    total = sum((v.get("duration") or 0) for v in videos)
    # Progreso del espectador por capítulo (misma colección que "Continuar viendo")
    watched, resume = 0, None
    if viewer_id and videos:
        prog = {p["post_id"]: p async for p in db.video_progress.find({"user_id": viewer_id, "post_id": {"$in": [v["id"] for v in videos]}}, {"_id": 0})}
        for v in videos:
            p = prog.get(v["id"])
            dur = (p or {}).get("duration") or v.get("duration") or 0
            pos = (p or {}).get("position") or 0
            done = bool((p or {}).get("completed"))
            v["progress"] = {"position": pos, "duration": dur, "pct": 100 if done else (round(min(100, pos / dur * 100)) if dur and pos else 0), "completed": done}
            if done:
                watched += 1
            elif pos > 3 and (resume is None or (p.get("updated_at") or "") > (resume.get("updated_at") or "")):
                resume = {"video_id": v["id"], "position": pos, "updated_at": p.get("updated_at")}
    featured = next((v for v in videos if v["id"] == s.get("featured_video_id")), None) or (videos[0] if videos else None)
    followers = await db.series_follows.count_documents({"series_id": s["id"]})
    is_following = bool(viewer_id and await db.series_follows.find_one({"series_id": s["id"], "user_id": viewer_id}, {"_id": 1}))
    return {**{k: v for k, v in s.items() if k != "video_ids"}, "videos": videos, "count": len(videos), "total_duration": total, "owner": owner or {"id": s["user_id"], "name": "Creador"},
            "cover_url": s.get("cover_url") or next((v["thumb"] for v in videos if v.get("thumb")), None), "is_owner": viewer_id == s["user_id"],
            "featured": featured, "watched_count": watched, "resume": resume, "followers_count": followers, "is_following": is_following,
            "category": LC.normalize(s.get("category")), "category_meta": s.get("category_meta") or {}, "hashtags": s.get("hashtags") or []}




class SeriesBody(BaseModel):
    title: str
    description: Optional[str] = ""
    cover_url: Optional[str] = None
    visibility: Optional[str] = "public"
    video_ids: Optional[List[str]] = None
    featured_video_id: Optional[str] = None
    category: Optional[str] = None
    category_meta: Optional[dict] = None
    hashtags: Optional[List[str]] = None
    episodes_meta: Optional[dict] = None  # {post_id: {title, description}}


def _clean_episodes_meta(meta: Optional[dict], ids: List[str]) -> dict:
    out = {}
    for pid, m in (meta or {}).items():
        if pid in ids and isinstance(m, dict):
            t, d = str(m.get("title") or "").strip()[:120], str(m.get("description") or "").strip()[:500]
            if t or d:
                out[pid] = {"title": t, "description": d}
    return out


@router.post("/series")
async def create_series(body: SeriesBody, current_user: User = Depends(get_current_user)):
    title = body.title.strip()
    if not 2 <= len(title) <= 80:
        raise HTTPException(status_code=400, detail="El título debe tener entre 2 y 80 caracteres")
    ids = await _own_long_ids(current_user.id, body.video_ids or [])
    s = {"id": str(uuid.uuid4()), "user_id": current_user.id, "title": title, "description": (body.description or "")[:500], "cover_url": body.cover_url, "visibility": body.visibility if body.visibility in ("public", "private") else "public", "video_ids": ids,
         "featured_video_id": body.featured_video_id if body.featured_video_id in ids else None, "created_at": _now(), "updated_at": _now(),
         "category": LC.normalize(body.category), "category_meta": LC.clean_meta(body.category, body.category_meta), "hashtags": LC.clean_hashtags(body.hashtags), "episodes_meta": _clean_episodes_meta(body.episodes_meta, ids)}
    await db.series.insert_one(s)
    s.pop("_id", None)
    await _index_series(s)
    return await _series_out(s, current_user.id)


async def _own_long_ids(user_id: str, ids: List[str]) -> List[str]:
    if not ids:
        return []
    ok = {p["id"] async for p in db.posts.find({"id": {"$in": ids}, "user_id": user_id, "is_deleted": {"$ne": True}}, {"_id": 0, "id": 1, "media": 1}) if (p.get("media") or [{}])[0].get("type") == "video" or _is_long(p)}
    seen, out = set(), []
    for i in ids:
        if i in ok and i not in seen:
            seen.add(i); out.append(i)
    return out


@router.get("/series/public")
async def public_series(skip: int = 0, limit: int = 30, category: Optional[str] = None, q: Optional[str] = None, current_user: Optional[User] = Depends(get_current_user_optional)):
    """Series publicadas (visibilidad pública) con al menos un capítulo público; filtro por categoría/búsqueda y ranking v1 por afinidad."""
    viewer = current_user.id if current_user else None
    query: dict = {"visibility": "public", "video_ids.0": {"$exists": True}}
    if category:
        query["category"] = LC.normalize(category)
    if (q or "").strip():
        rx = {"$regex": re.escape(q.strip()), "$options": "i"}
        query["$or"] = [{"title": rx}, {"description": rx}, {"hashtags": rx}]
    rows = await db.series.find(query, {"_id": 0}).sort("updated_at", -1).skip(max(0, skip)).limit(max(1, min(limit, 60))).to_list(60)
    out = [await _series_out(s, viewer) for s in rows]
    return LC.rank_by_affinity([s for s in out if s["count"]], await LC.affinity_for_user(db, viewer))


@router.get("/series/mine")
async def my_series(current_user: User = Depends(get_current_user)):
    rows = await db.series.find({"user_id": current_user.id}, {"_id": 0}).sort("updated_at", -1).to_list(100)
    return [await _series_out(s, current_user.id) for s in rows]


@router.get("/series/following")
async def following_series(current_user: User = Depends(get_current_user)):
    """Series que el usuario sigue (solo públicas), con su progreso."""
    ids = [f["series_id"] async for f in db.series_follows.find({"user_id": current_user.id}, {"_id": 0, "series_id": 1}).sort("created_at", -1).limit(100)]
    if not ids:
        return []
    rows = {s["id"]: s async for s in db.series.find({"id": {"$in": ids}, "visibility": "public"}, {"_id": 0})}
    return [await _series_out(rows[i], current_user.id) for i in ids if i in rows]


@router.post("/series/{series_id}/follow")
async def toggle_follow_series(series_id: str, current_user: User = Depends(get_current_user)):
    """Seguir / dejar de seguir una serie publicada: avisa cuando el creador añada un capítulo."""
    s = await db.series.find_one({"id": series_id}, {"_id": 0, "id": 1, "user_id": 1, "visibility": 1})
    if not s or (s.get("visibility") == "private" and s["user_id"] != current_user.id):
        raise HTTPException(status_code=404, detail="Serie no encontrada")
    if s["user_id"] == current_user.id:
        raise HTTPException(status_code=400, detail="Es tu propia serie")
    existing = await db.series_follows.find_one({"series_id": series_id, "user_id": current_user.id}, {"_id": 1})
    if existing:
        await db.series_follows.delete_one({"_id": existing["_id"]})
    else:
        await db.series_follows.insert_one({"id": str(uuid.uuid4()), "series_id": series_id, "user_id": current_user.id, "created_at": _now()})
    count = await db.series_follows.count_documents({"series_id": series_id})
    return {"following": not existing, "followers_count": count}


async def _notify_new_chapters(s: dict, new_ids: List[str]):
    """Aviso (centro de notificaciones + push) a los seguidores de la serie por cada publicación de capítulos."""
    if s.get("visibility") != "public" or not new_ids:
        return
    pub = [p async for p in db.posts.find({"id": {"$in": new_ids}, "visibility": "public", "is_deleted": {"$ne": True}}, {"_id": 0, "id": 1, "content": 1})]
    if not pub:
        return
    followers = [f["user_id"] async for f in db.series_follows.find({"series_id": s["id"]}, {"_id": 0, "user_id": 1})]
    if not followers:
        return
    owner = await db.users.find_one({"id": s["user_id"]}, {"_id": 0, "name": 1})
    first = pub[0]
    n = len(pub)
    idx = (s.get("video_ids") or []).index(first["id"]) + 1 if first["id"] in (s.get("video_ids") or []) else None
    title = (first.get("content") or "").split("\n")[0][:60] or "Nuevo capítulo"
    msg = f"{(owner or {}).get('name') or 'Un creador'} publicó {n} capítulos nuevos en «{s['title']}»" if n > 1 else f"{(owner or {}).get('name') or 'Un creador'} publicó el capítulo {idx or ''} de «{s['title']}»: {title}".replace("capítulo  de", "capítulo de")
    url = f"/video/{first['id']}?series={s['id']}"
    from utils.notification_realtime import emit_notification_ws
    from routers.push_notifications import send_push_notification, NotificationPayload
    for uid in followers:
        if uid == s["user_id"]:
            continue
        doc = {"id": str(uuid.uuid4()), "user_id": uid, "actor_id": s["user_id"], "type": "series_episode", "message": msg, "target_id": s["id"], "target_type": "series", "url": url, "is_read": False, "created_at": _now()}
        await db.notifications.insert_one(doc)
        doc.pop("_id", None)
        try:
            await emit_notification_ws(doc)
            await send_push_notification(uid, NotificationPayload(title=f"Nuevo capítulo · {s['title']}", body=msg, url=url, tag=f"series_{s['id']}", data={"series_id": s["id"], "url": url, "kind": "series_episode"}))
        except Exception as e:  # noqa: BLE001
            logger.warning("series notify failed for %s: %s", uid, e)


@router.get("/series/candidates")
async def series_candidates(current_user: User = Depends(get_current_user)):
    """Videos largos del creador disponibles para añadir a una serie."""
    ids = [p["id"] async for p in db.posts.find({"user_id": current_user.id, "is_deleted": {"$ne": True}, "is_draft": {"$ne": True}, "media.type": "video"}, {"_id": 0, "id": 1}).sort("created_at", -1).limit(200)]
    return await _video_cards(ids)


@router.get("/users/{user_id}/series")
async def user_series(user_id: str, current_user: Optional[User] = Depends(get_current_user_optional)):
    viewer = current_user.id if current_user else None
    q = {"user_id": user_id} if viewer == user_id else {"user_id": user_id, "visibility": "public"}
    rows = await db.series.find(q, {"_id": 0}).sort("updated_at", -1).to_list(100)
    out = [await _series_out(s, viewer) for s in rows]
    return [s for s in out if s["count"] or s["is_owner"]]


@router.get("/series/{series_id}")
async def get_series(series_id: str, current_user: Optional[User] = Depends(get_current_user_optional)):
    s = await db.series.find_one({"id": series_id}, {"_id": 0})
    viewer = current_user.id if current_user else None
    if not s or (s.get("visibility") == "private" and viewer != s["user_id"]):
        raise HTTPException(status_code=404, detail="Serie no encontrada")
    return await _series_out(s, viewer)


@router.get("/series/{series_id}/play")
async def play_series(series_id: str, current_user: Optional[User] = Depends(get_current_user_optional)):
    """Lista ordenada para el reproductor (misma forma que recommended-videos)."""
    s = await db.series.find_one({"id": series_id}, {"_id": 0})
    viewer = current_user.id if current_user else None
    if not s or (s.get("visibility") == "private" and viewer != s["user_id"]):
        raise HTTPException(status_code=404, detail="Serie no encontrada")
    ids = s.get("video_ids") or []
    q = {"id": {"$in": ids}, "is_deleted": {"$ne": True}}
    if viewer != s["user_id"]:
        q["visibility"] = "public"
    posts = {p["id"]: p async for p in db.posts.find(q, {"_id": 0})}
    ordered = [posts[i] for i in ids if i in posts]
    author = await db.users.find_one({"id": s["user_id"]}, {"_id": 0, "id": 1, "name": 1, "avatar_url": 1})
    from routers.posts_feed import _hydrate_video_posts  # noqa: PLC0415
    await _hydrate_video_posts(ordered, viewer)  # is_liked / is_bookmarked / is_following del espectador (nunca "sin like" por defecto)
    for idx, p in enumerate(ordered):
        p["author"] = author
        p["series"] = {"id": s["id"], "title": s["title"], "index": idx, "count": len(ordered)}
    return ordered


@router.put("/series/{series_id}")
async def update_series(series_id: str, body: SeriesBody, current_user: User = Depends(get_current_user)):
    s = await db.series.find_one({"id": series_id, "user_id": current_user.id}, {"_id": 0})
    if not s:
        raise HTTPException(status_code=404, detail="Serie no encontrada")
    upd = {"updated_at": _now()}
    if body.title and 2 <= len(body.title.strip()) <= 80:
        upd["title"] = body.title.strip()
    if body.description is not None:
        upd["description"] = body.description[:500]
    if body.cover_url is not None:
        upd["cover_url"] = body.cover_url or None
    if body.visibility in ("public", "private"):
        upd["visibility"] = body.visibility
    if body.video_ids is not None:
        upd["video_ids"] = await _own_long_ids(current_user.id, body.video_ids)
    ids_after = upd.get("video_ids", s.get("video_ids") or [])
    if body.featured_video_id is not None:
        upd["featured_video_id"] = body.featured_video_id if body.featured_video_id in ids_after else None
    elif s.get("featured_video_id") and s["featured_video_id"] not in ids_after:
        upd["featured_video_id"] = None
    if body.category is not None:
        upd["category"] = LC.normalize(body.category)
        upd["category_meta"] = LC.clean_meta(body.category, body.category_meta if body.category_meta is not None else s.get("category_meta"))
    elif body.category_meta is not None:
        upd["category_meta"] = LC.clean_meta(s.get("category"), body.category_meta)
    if body.hashtags is not None:
        upd["hashtags"] = LC.clean_hashtags(body.hashtags)
    if body.episodes_meta is not None:
        upd["episodes_meta"] = _clean_episodes_meta(body.episodes_meta, ids_after)
    await db.series.update_one({"id": series_id}, {"$set": upd})
    fresh = await db.series.find_one({"id": series_id}, {"_id": 0})
    await _index_series(fresh)
    # Capítulos nuevos en una serie pública → aviso a seguidores. Si pasa de privada a pública, todos sus capítulos cuentan como nuevos.
    was_public = s.get("visibility") == "public"
    new_ids = [i for i in ids_after if i not in (s.get("video_ids") or [])] if was_public else (ids_after if fresh.get("visibility") == "public" else [])
    if new_ids:
        asyncio.create_task(_notify_new_chapters(fresh, new_ids))
    return await _series_out(fresh, current_user.id)


@router.delete("/series/{series_id}")
async def delete_series(series_id: str, current_user: User = Depends(get_current_user)):
    r = await db.series.delete_one({"id": series_id, "user_id": current_user.id})
    if not r.deleted_count:
        raise HTTPException(status_code=404, detail="Serie no encontrada")
    from utils.search_sync import get_engine
    await get_engine().remove([f"series:{series_id}"])
    return {"deleted": True}


# ───────────────────────── capítulos automáticos con IA ─────────────────────────

def _audio_url(video_url: str) -> str:
    """Cloudinary: pide el audio en MP3 a 48 kbps para que quepa en el límite de Whisper (25 MB ≈ 70 min)."""
    if "res.cloudinary.com" in video_url and "/video/upload/" in video_url:
        base = re.sub(r"\.[a-zA-Z0-9]+(\?.*)?$", "", video_url)
        return base.replace("/video/upload/", "/video/upload/br_48k,f_mp3/") + ".mp3"
    return video_url


async def generate_chapters(post: dict) -> list:
    api_key = os.environ.get("EMERGENT_LLM_KEY")
    if not api_key:
        raise HTTPException(status_code=503, detail="BRUNO IA no está configurada")
    media = next((m for m in post.get("media") or [] if (m or {}).get("type") == "video"), None)
    if not media or not media.get("url"):
        raise HTTPException(status_code=400, detail="El post no tiene video")
    duration = media.get("duration") or 0
    from emergentintegrations.llm.openai import OpenAISpeechToText
    from emergentintegrations.llm.chat import LlmChat, UserMessage
    url = _audio_url(media["url"])
    async with httpx.AsyncClient(timeout=180, follow_redirects=True) as client:
        r = await client.get(url)
        if r.status_code != 200:
            r = await client.get(media["url"])
        if r.status_code != 200:
            raise HTTPException(status_code=502, detail="No se pudo descargar el audio del video")
        data = r.content
    if len(data) > 25 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="El audio supera 25 MB; acorta el video o escribe los capítulos a mano")
    suffix = ".mp3" if url.endswith(".mp3") else ".mp4"
    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
        tmp.write(data); path = tmp.name
    try:
        stt = OpenAISpeechToText(api_key=api_key)
        with open(path, "rb") as f:
            res = await stt.transcribe(file=f, model="whisper-1", response_format="verbose_json", language="es", timestamp_granularities=["segment"])
    finally:
        try:
            os.remove(path)
        except OSError:
            pass
    segments = getattr(res, "segments", None) or (res.get("segments") if isinstance(res, dict) else None) or []
    lines = []
    for sg in segments:
        start = sg.get("start") if isinstance(sg, dict) else getattr(sg, "start", 0)
        text = (sg.get("text") if isinstance(sg, dict) else getattr(sg, "text", "")) or ""
        lines.append(f"[{int(start // 60):02d}:{int(start % 60):02d}] {text.strip()}")
    if not lines:
        text = getattr(res, "text", "") or ""
        if not text.strip():
            raise HTTPException(status_code=422, detail="No se detectó voz en el video")
        lines = [f"[00:00] {text[:4000]}"]
    transcript = "\n".join(lines)[:60000]
    spoken = " ".join(l.split("] ", 1)[-1] for l in lines)
    if len(spoken.split()) < 15 or re.search(r"amara\.org|subt[ií]tulos realizados", spoken, re.I):
        raise HTTPException(status_code=422, detail="No se detectó suficiente voz en el video para proponer capítulos")
    n = max(3, min(12, int(duration // 150) if duration else 6))
    system = ("Eres BRUNO IA. A partir de una transcripción con marcas de tiempo [mm:ss], propone capítulos para el video. "
              f"Devuelve SOLO JSON: {{\"summary\":\"resumen de 2 o 3 frases en español de qué trata el video\",\"chapters\":[{{\"time\":segundos_enteros,\"title\":\"título corto en español (máx 6 palabras)\"}}]}}. "
              f"Entre 3 y {n} capítulos, el primero en 0, en orden, sin inventar contenido que no esté en la transcripción.")
    chat = LlmChat(api_key=api_key, session_id=f"chapters_{uuid.uuid4()}", system_message=system).with_model("openai", "gpt-5.4-mini")
    answer = await chat.send_message(UserMessage(text=f"Duración: {int(duration)} s\n\nTranscripción:\n{transcript}"))
    m = re.search(r"\{.*\}", answer, re.S)
    try:
        parsed = json.loads(m.group(0) if m else answer)
    except json.JSONDecodeError:
        raise HTTPException(status_code=502, detail="BRUNO IA devolvió un formato inesperado")
    out = []
    for c in parsed.get("chapters", [])[:20]:
        try:
            t = max(0, int(float(c.get("time", 0)))); title = str(c.get("title") or "").strip()[:80]
        except (TypeError, ValueError, AttributeError):
            continue
        if title and (not duration or t < duration):
            out.append({"time": t, "title": title})
    out.sort(key=lambda c: c["time"])
    if out and out[0]["time"] > 0:
        out.insert(0, {"time": 0, "title": "Inicio"})
    summary = str(parsed.get("summary") or "").strip()[:600]
    if summary:
        await db.posts.update_one({"id": post["id"]}, {"$set": {"ai_summary": summary, "ai_summary_at": _now()}})
    return out


@router.post("/posts/{post_id}/chapters/ai")
async def ai_chapters(post_id: str, current_user: User = Depends(get_current_user)):
    """Transcribe el audio del video largo y propone capítulos. El creador los revisa antes de guardar."""
    post = await db.posts.find_one({"id": post_id, "user_id": current_user.id}, {"_id": 0})
    if not post:
        raise HTTPException(status_code=404, detail="Video no encontrado")
    if not _is_long(post):
        raise HTTPException(status_code=400, detail="Solo disponible para videos de más de 3 minutos")
    chapters = await generate_chapters(post)
    await db.posts.update_one({"id": post_id}, {"$set": {"chapters_suggested": chapters, "chapters_suggested_at": _now()}})
    return {"chapters": chapters, "generated": True}


@router.post("/posts/{post_id}/summary/ai")
async def ai_summary(post_id: str, current_user: User = Depends(get_current_user)):
    """Genera (o regenera) el resumen BRUNO IA de un video largo; se muestra a los espectadores antes de reproducir."""
    post = await db.posts.find_one({"id": post_id, "user_id": current_user.id}, {"_id": 0})
    if not post:
        raise HTTPException(status_code=404, detail="Video no encontrado")
    if not _is_long(post):
        raise HTTPException(status_code=400, detail="Solo disponible para videos de más de 3 minutos")
    chapters = await generate_chapters(post)
    fresh = await db.posts.find_one({"id": post_id}, {"_id": 0, "ai_summary": 1})
    if not post.get("chapters"):
        await db.posts.update_one({"id": post_id}, {"$set": {"chapters_suggested": chapters, "chapters_suggested_at": _now()}})
    return {"summary": (fresh or {}).get("ai_summary"), "chapters": chapters}


@router.delete("/posts/{post_id}/summary")
async def delete_summary(post_id: str, current_user: User = Depends(get_current_user)):
    res = await db.posts.update_one({"id": post_id, "user_id": current_user.id}, {"$unset": {"ai_summary": "", "ai_summary_at": ""}})
    if not res.matched_count:
        raise HTTPException(status_code=404, detail="Video no encontrado")
    return {"deleted": True}


async def suggest_chapters_background(post_id: str):
    """Al subir un video largo: genera una sugerencia (no se aplica sola; el creador la revisa en el editor)."""
    try:
        post = await db.posts.find_one({"id": post_id}, {"_id": 0})
        if not post or not _is_long(post) or post.get("chapters"):
            return
        chapters = await generate_chapters(post)
        await db.posts.update_one({"id": post_id}, {"$set": {"chapters_suggested": chapters, "chapters_suggested_at": _now()}})
        await db.notifications.insert_one({"id": str(uuid.uuid4()), "user_id": post["user_id"], "actor_id": post["user_id"], "type": "system", "message": "BRUNO IA preparó capítulos para tu video largo. Revísalos en el reproductor.", "target_id": post_id, "target_type": "post", "is_read": False, "created_at": _now()})
    except Exception as e:  # noqa: BLE001
        logger.warning("auto chapters failed for %s: %s", post_id, e)


@router.get("/series/{series_id}/related")
async def series_related(series_id: str, current_user: Optional[User] = Depends(get_current_user_optional)):
    """«Más de esta categoría» para una serie: otras series y lives de la misma categoría + creadores destacados."""
    s = await db.series.find_one({"id": series_id}, {"_id": 0, "category": 1, "user_id": 1})
    if not s:
        raise HTTPException(status_code=404, detail="Serie no encontrada")
    cat = LC.normalize(s.get("category"))
    rows = await db.series.find({"id": {"$ne": series_id}, "category": cat, "visibility": "public", "video_ids.0": {"$exists": True}}, {"_id": 0, "id": 1, "title": 1, "cover_url": 1, "user_id": 1, "video_ids": 1}).sort("updated_at", -1).limit(8).to_list(8)
    for r in rows:
        r["count"] = len(r.pop("video_ids", []) or [])
    lives = await db.lives.find({"category": cat, "is_private": {"$ne": True}, "status": {"$in": ["live", "scheduled"]}}, {"_id": 0, "id": 1, "title": 1, "host_name": 1, "host_avatar": 1, "status": 1, "cover_url": 1, "viewer_count": 1, "scheduled_at": 1}).limit(6).to_list(6)
    pipe = [{"$match": {"category": cat, "visibility": "public"}}, {"$group": {"_id": "$user_id", "n": {"$sum": 1}}}, {"$sort": {"n": -1}}, {"$limit": 10}]
    owners = [r async for r in db.series.aggregate(pipe)]
    ids = [o["_id"] for o in owners if o["_id"] != s["user_id"]][:6]
    users = {u["id"]: u async for u in db.users.find({"id": {"$in": ids}}, {"_id": 0, "id": 1, "name": 1, "avatar_url": 1, "username": 1, "is_official": 1})}
    following = set()
    if current_user and ids:
        following = {f["following_id"] async for f in db.follows.find({"follower_id": current_user.id, "following_id": {"$in": ids}}, {"_id": 0, "following_id": 1})}
    creators = [{**users[i], "series_count": next(o["n"] for o in owners if o["_id"] == i), "is_following": i in following} for i in ids if i in users]
    lang = current_lang() if current_lang() in ("es", "en") else "es"
    return {"category": cat, "category_name": LC.BY_ID[cat]["name"][base_lang(lang)], "series": rows, "lives": lives, "creators": creators}


class MediaDurationBody(BaseModel):
    duration: float


@router.post("/posts/{post_id}/media-duration")
async def set_media_duration(post_id: str, body: MediaDurationBody, current_user: Optional[User] = Depends(get_current_user_optional)):
    """Completa la duración real del video (metadatos leídos por el reproductor) cuando el post no la tiene guardada."""
    dur = float(body.duration or 0)
    if not (0.5 <= dur <= 86400):
        raise HTTPException(status_code=400, detail="Duración inválida")
    p = await db.posts.find_one({"id": post_id, "is_deleted": {"$ne": True}}, {"_id": 0, "media": 1})
    if not p:
        raise HTTPException(status_code=404, detail="Video no encontrado")
    media = p.get("media") or []
    idx = next((i for i, m in enumerate(media) if (m or {}).get("type") == "video"), None)
    if idx is None:
        raise HTTPException(status_code=400, detail="El post no tiene video")
    if (media[idx].get("duration") or 0) > 0:
        return {"updated": False, "duration": media[idx]["duration"]}
    await db.posts.update_one({"id": post_id}, {"$set": {f"media.{idx}.duration": round(dur, 2)}})
    return {"updated": True, "duration": round(dur, 2)}
