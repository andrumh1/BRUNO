"""B-ook · lectura, escucha y publicación dentro de BRUNO.

Tipos de publicación: libro, novela por capítulos (serie), revista, periódico, artículo científico, manga
(se lee de derecha a izquierda), cómic (izquierda a derecha) y audiolibro (voz NOVA o audio del autor).

- Descubrir: selección editorial + listas por tipo, con búsqueda y filtro de idioma/región del lector.
- Biblioteca: seguir leyendo, seguir escuchando, guardados, compras, marcadores y series que sigues.
- Publicar: borradores, publicados, capítulos, vista previa del autor y ganancias.
- Compras: las publicaciones gratuitas se agregan al instante. El cobro de las pagas NO está conectado aquí
  (en Android/iOS los productos digitales deben ir por la facturación de la tienda): el checkout responde 402
  con `payments_not_configured` hasta que se conecte el método de pago.
"""
import re
import uuid
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from models.user import User
from utils.database import db
from utils.security import get_current_user, get_current_user_optional

router = APIRouter(prefix="/book", tags=["b-ook"])

KINDS = ("book", "serial", "magazine", "newspaper", "research", "manga", "comic", "audiobook")
CH_KINDS = ("text", "pages", "audio")
MAX_TEXT = 200_000
MAX_PAGES = 400


def now() -> str:
    return datetime.now(timezone.utc).isoformat()


def https(u: Optional[str]) -> Optional[str]:
    if not u:
        return None
    u = str(u).strip()[:1000]
    if not re.match(r"^(https://|/)", u):
        raise HTTPException(status_code=400, detail="Las imágenes y audios deben ser enlaces https")
    return u


def clean_text(t: Optional[str]) -> str:
    """Texto del capítulo: se guarda como texto plano con párrafos (sin HTML ni scripts)."""
    t = (t or "")[:MAX_TEXT]
    t = re.sub(r"<[^>]{0,2000}>", "", t)
    return t.replace("\r\n", "\n")


class PubBody(BaseModel):
    title: str = Field(..., min_length=1, max_length=140)
    subtitle: Optional[str] = Field(None, max_length=200)
    kind: str = "book"
    description: Optional[str] = Field(None, max_length=4000)
    cover_url: Optional[str] = None
    price_usd: float = Field(0, ge=0, le=500)
    language: Optional[str] = Field(None, max_length=8)
    tags: List[str] = []
    reading_dir: Optional[str] = None  # rtl | ltr (manga por defecto rtl)
    issue: Optional[str] = Field(None, max_length=80)          # revista: «Volumen 1 · Número 4»
    page_layout: Optional[str] = None                          # revista: fixed | reflow
    sample_pages: Optional[int] = Field(None, ge=0, le=100)    # manga/cómic pago: páginas de muestra
    doi: Optional[str] = Field(None, max_length=120)           # investigación
    references: List[str] = []                                 # investigación: lista de referencias


class PubUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=140)
    subtitle: Optional[str] = Field(None, max_length=200)
    description: Optional[str] = Field(None, max_length=4000)
    cover_url: Optional[str] = None
    price_usd: Optional[float] = Field(None, ge=0, le=500)
    language: Optional[str] = Field(None, max_length=8)
    tags: Optional[List[str]] = None
    reading_dir: Optional[str] = None
    issue: Optional[str] = Field(None, max_length=80)
    page_layout: Optional[str] = None
    sample_pages: Optional[int] = Field(None, ge=0, le=100)
    doi: Optional[str] = Field(None, max_length=120)
    references: Optional[List[str]] = None


class ChapterBody(BaseModel):
    title: str = Field(..., min_length=1, max_length=160)
    kind: Optional[str] = None
    text: Optional[str] = None
    pages: List[str] = []
    audio_url: Optional[str] = None
    duration: Optional[float] = Field(None, ge=0, le=60 * 60 * 30)
    figures: List[dict] = []  # artículo científico / noticia: [{url, caption}]
    section: Optional[str] = Field(None, max_length=40)  # periódico: sección (mundo, negocios, tecnología…)
    published: bool = False


class ProgressBody(BaseModel):
    pub_id: str
    chapter_id: str
    pos: float = Field(0, ge=0)          # página, porcentaje del texto o segundos de audio
    total: Optional[float] = Field(None, ge=0)
    mode: str = "read"                   # read | listen
    para: Optional[int] = Field(None, ge=0, le=20000)  # párrafo exacto (BRUNO IA y «guardar dónde quedé»)


class BookmarkBody(BaseModel):
    pub_id: str
    chapter_id: str
    pos: float = Field(0, ge=0)
    note: Optional[str] = Field(None, max_length=500)


class CommentBody(BaseModel):
    text: str = Field(..., min_length=1, max_length=1000)
    parent_id: Optional[str] = None


class ReviewBody(BaseModel):
    rating: int = Field(..., ge=1, le=5)
    text: Optional[str] = Field(None, max_length=2000)


class ReportBody(BaseModel):
    reason: str = "other"   # spam | harassment | spoiler | other
    details: Optional[str] = Field(None, max_length=1000)


class ModerateBody(BaseModel):
    action: str             # keep | hide


class NotifyBody(BaseModel):
    on: bool = True


COMMISSION = 0.10  # comisión de la plataforma sobre ventas pagas confirmadas (Términos y Condiciones)
REASONS = ("spam", "harassment", "spoiler", "other")


def pub_out(p: dict, me: Optional[str] = None, extra: Optional[dict] = None) -> dict:
    o = {k: p.get(k) for k in ("id", "author_id", "author_name", "title", "subtitle", "kind", "description", "cover_url", "price_usd", "language", "tags", "reading_dir", "status", "chapters_count", "followers", "created_at", "updated_at", "published_at",
                                "issue", "page_layout", "sample_pages", "doi", "references", "rating_avg", "rating_count")}
    o["is_free"] = not p.get("price_usd")
    o["is_author"] = bool(me and me == p.get("author_id"))
    if extra:
        o.update(extra)
    return o


async def get_pub(pub_id: str) -> dict:
    p = await db.book_pubs.find_one({"id": pub_id, "status": {"$ne": "deleted"}}, {"_id": 0})
    if not p:
        raise HTTPException(status_code=404, detail="Publicación no encontrada")
    return p


async def own_pub(pub_id: str, user: User) -> dict:
    p = await get_pub(pub_id)
    if p["author_id"] != user.id:
        raise HTTPException(status_code=403, detail="Solo el autor puede editar esta publicación")
    return p


async def owns(user_id: Optional[str], p: dict) -> bool:
    if not p.get("price_usd") or (user_id and user_id == p.get("author_id")):
        return True
    if not user_id:
        return False
    return bool(await db.book_purchases.find_one({"user_id": user_id, "pub_id": p["id"]}, {"_id": 1}))


# ───────────── Descubrir ─────────────
@router.get("/discover")
async def discover(kind: Optional[str] = None, q: Optional[str] = Query(None, max_length=80), lang: Optional[str] = Query(None, max_length=8),
                   language: Optional[str] = Query(None, max_length=8), access: Optional[str] = None,
                   user: Optional[User] = Depends(get_current_user_optional)):
    query: dict = {"status": "published"}
    if language:
        query["language"] = language.lower()[:2]
    if access == "free":
        query["price_usd"] = {"$in": [0, None]}
    elif access == "paid":
        query["price_usd"] = {"$gt": 0}
    if kind in KINDS:
        query["kind"] = kind
    if q:
        rx = {"$regex": re.escape(q.strip()), "$options": "i"}
        query["$or"] = [{"title": rx}, {"author_name": rx}, {"tags": rx}, {"description": rx}]
    rows = await db.book_pubs.find(query, {"_id": 0}).sort([("followers", -1), ("published_at", -1)]).to_list(120)
    # primero lo del idioma del lector; lo demás después (no se esconde, se ordena)
    if lang:
        rows.sort(key=lambda p: 0 if (p.get("language") or "").startswith(lang[:2]) else 1)
    me = user.id if user else None
    pick = next((p for p in rows if p.get("cover_url")), rows[0] if rows else None)
    return {"pick": pub_out(pick, me) if pick else None, "items": [pub_out(p, me) for p in rows], "kinds": list(KINDS)}


@router.get("/pubs/{pub_id}")
async def pub_detail(pub_id: str, user: Optional[User] = Depends(get_current_user_optional)):
    p = await get_pub(pub_id)
    me = user.id if user else None
    if p["status"] != "published" and me != p["author_id"]:
        raise HTTPException(status_code=404, detail="Publicación no encontrada")
    flt = {"pub_id": pub_id} if me == p["author_id"] else {"pub_id": pub_id, "published": True}
    chs = await db.book_chapters.find(flt, {"_id": 0}).sort("n", 1).to_list(2000)
    for c in chs:  # datos ligeros para la lista (resumen, imagen, figura) sin enviar el capítulo completo
        txt = (c.pop("text", "") or "").strip()
        figs = c.pop("figures", []) or []
        pages = c.pop("pages", []) or []
        c["summary"] = txt[:220]
        c["image"] = (figs[0]["url"] if figs else (pages[0] if pages else None))
        c["figure"] = figs[0]["url"] if figs else None
        c["figure_caption"] = figs[0].get("caption") if figs else None
        c["pages_count"] = len(pages)
    owned = await owns(me, p)
    prog = {}
    if me:
        prog = {x["chapter_id"]: x async for x in db.book_progress.find({"user_id": me, "pub_id": pub_id}, {"_id": 0})}
    following = bool(me and await db.book_follows.find_one({"user_id": me, "pub_id": pub_id}, {"_id": 1}))
    saved = bool(me and await db.book_saved.find_one({"user_id": me, "pub_id": pub_id}, {"_id": 1}))
    for i, c in enumerate(chs):
        c["locked"] = not owned and i > 0  # el primer capítulo siempre es vista previa gratis
        pr = prog.get(c["id"])
        c["progress"] = {"pos": pr.get("pos"), "total": pr.get("total"), "done": pr.get("done", False)} if pr else None
    return {"pub": pub_out(p, me, {"owned": owned, "following": following, "saved": saved}), "chapters": chs}


@router.get("/chapters/{chapter_id}")
async def chapter(chapter_id: str, user: Optional[User] = Depends(get_current_user_optional)):
    c = await db.book_chapters.find_one({"id": chapter_id}, {"_id": 0})
    if not c:
        raise HTTPException(status_code=404, detail="Capítulo no encontrado")
    p = await get_pub(c["pub_id"])
    me = user.id if user else None
    is_author = me == p["author_id"]
    if not c.get("published") and not is_author:
        raise HTTPException(status_code=404, detail="Capítulo no encontrado")
    first = await db.book_chapters.find_one({"pub_id": p["id"], "published": True}, {"_id": 0, "id": 1}, sort=[("n", 1)])
    if not is_author and not (first and first["id"] == chapter_id) and not await owns(me, p):
        raise HTTPException(status_code=402, detail="Compra la publicación para leer este capítulo")
    nav = await db.book_chapters.find({"pub_id": p["id"], **({} if is_author else {"published": True})}, {"_id": 0, "id": 1, "n": 1, "title": 1}).sort("n", 1).to_list(2000)
    idx = next((i for i, x in enumerate(nav) if x["id"] == chapter_id), 0)
    prog = await db.book_progress.find_one({"user_id": me, "chapter_id": chapter_id}, {"_id": 0}) if me else None
    return {"chapter": c, "pub": pub_out(p, me), "prev": nav[idx - 1] if idx > 0 else None, "next": nav[idx + 1] if idx + 1 < len(nav) else None,
            "toc": nav, "progress": prog}


# ───────────── Biblioteca ─────────────
@router.get("/library")
async def library(user: User = Depends(get_current_user)):
    prog = await db.book_progress.find({"user_id": user.id}, {"_id": 0}).sort("updated_at", -1).to_list(200)
    seen, reading, listening = set(), [], []
    pub_ids = list({x["pub_id"] for x in prog})
    saved = [x["pub_id"] async for x in db.book_saved.find({"user_id": user.id}, {"_id": 0, "pub_id": 1}).sort("at", -1)]
    bought = [x["pub_id"] async for x in db.book_purchases.find({"user_id": user.id}, {"_id": 0, "pub_id": 1}).sort("at", -1)]
    follows = [x["pub_id"] async for x in db.book_follows.find({"user_id": user.id}, {"_id": 0, "pub_id": 1})]
    marks = await db.book_bookmarks.find({"user_id": user.id}, {"_id": 0}).sort("at", -1).to_list(200)
    ids = list(set(pub_ids + saved + bought + follows + [m["pub_id"] for m in marks]))
    pubs = {p["id"]: p async for p in db.book_pubs.find({"id": {"$in": ids}, "status": "published"}, {"_id": 0})} if ids else {}
    ch_ids = list({x["chapter_id"] for x in prog} | {m["chapter_id"] for m in marks})
    chs = {c["id"]: c async for c in db.book_chapters.find({"id": {"$in": ch_ids}}, {"_id": 0, "id": 1, "n": 1, "title": 1})} if ch_ids else {}
    for x in prog:
        key = (x["pub_id"], x.get("mode"))
        if key in seen or x["pub_id"] not in pubs:
            continue
        seen.add(key)
        item = {"pub": pub_out(pubs[x["pub_id"]], user.id), "chapter": chs.get(x["chapter_id"]), "pos": x.get("pos"), "total": x.get("total"),
                "pct": round(min(100, (x.get("pos") or 0) / x["total"] * 100)) if x.get("total") else 0, "updated_at": x.get("updated_at")}
        (listening if x.get("mode") == "listen" else reading).append(item)
    # series seguidas: ¿hay capítulo nuevo después del último leído?
    following = []
    for pid in follows:
        if pid not in pubs:
            continue
        last = await db.book_chapters.find_one({"pub_id": pid, "published": True}, {"_id": 0, "id": 1, "n": 1, "title": 1}, sort=[("n", -1)])
        read = await db.book_progress.find_one({"user_id": user.id, "chapter_id": last["id"]}, {"_id": 1}) if last else True
        following.append({"pub": pub_out(pubs[pid], user.id), "new_chapter": bool(last and not read), "last": last})
    return {
        "reading": reading[:30], "listening": listening[:30], "following": following,
        "saved": [pub_out(pubs[i], user.id) for i in saved if i in pubs],
        "purchases": [pub_out(pubs[i], user.id) for i in bought if i in pubs],
        "bookmarks": [{**m, "pub": pub_out(pubs[m["pub_id"]], user.id) if m["pub_id"] in pubs else None, "chapter": chs.get(m["chapter_id"])} for m in marks],
    }


@router.put("/progress")
async def progress(body: ProgressBody, user: User = Depends(get_current_user)):
    c = await db.book_chapters.find_one({"id": body.chapter_id, "pub_id": body.pub_id}, {"_id": 0, "id": 1})
    if not c:
        raise HTTPException(status_code=404, detail="Capítulo no encontrado")
    done = bool(body.total and body.pos >= body.total * 0.97)
    mode = "listen" if body.mode == "listen" else "read"
    await db.book_progress.update_one({"user_id": user.id, "chapter_id": body.chapter_id, "mode": mode},
                                      {"$set": {"pub_id": body.pub_id, "pos": body.pos, "total": body.total, "done": done, "updated_at": now(),
                                                **({"para": body.para} if body.para is not None else {})}}, upsert=True)
    return {"ok": True, "done": done}


@router.post("/saved/{pub_id}")
async def save_pub(pub_id: str, user: User = Depends(get_current_user)):
    await get_pub(pub_id)
    await db.book_saved.update_one({"user_id": user.id, "pub_id": pub_id}, {"$setOnInsert": {"at": now()}}, upsert=True)
    return {"saved": True}


@router.delete("/saved/{pub_id}")
async def unsave_pub(pub_id: str, user: User = Depends(get_current_user)):
    await db.book_saved.delete_one({"user_id": user.id, "pub_id": pub_id})
    return {"saved": False}


@router.post("/follow/{pub_id}")
async def follow(pub_id: str, user: User = Depends(get_current_user)):
    await get_pub(pub_id)
    r = await db.book_follows.update_one({"user_id": user.id, "pub_id": pub_id}, {"$setOnInsert": {"at": now()}}, upsert=True)
    if r.upserted_id:
        await db.book_pubs.update_one({"id": pub_id}, {"$inc": {"followers": 1}})
    return {"following": True}


@router.delete("/follow/{pub_id}")
async def unfollow(pub_id: str, user: User = Depends(get_current_user)):
    r = await db.book_follows.delete_one({"user_id": user.id, "pub_id": pub_id})
    if r.deleted_count:
        await db.book_pubs.update_one({"id": pub_id, "followers": {"$gt": 0}}, {"$inc": {"followers": -1}})
    return {"following": False}


@router.post("/bookmarks", status_code=201)
async def add_bookmark(body: BookmarkBody, user: User = Depends(get_current_user)):
    await get_pub(body.pub_id)
    m = {"id": str(uuid.uuid4()), "user_id": user.id, "pub_id": body.pub_id, "chapter_id": body.chapter_id, "pos": body.pos, "note": (body.note or "").strip(), "at": now()}
    await db.book_bookmarks.insert_one(m)
    m.pop("_id", None)
    return m


@router.delete("/bookmarks/{bookmark_id}")
async def del_bookmark(bookmark_id: str, user: User = Depends(get_current_user)):
    await db.book_bookmarks.delete_one({"id": bookmark_id, "user_id": user.id})
    return {"ok": True}


@router.get("/chapters/{chapter_id}/comments")
async def comments(chapter_id: str):
    rows = await db.book_comments.find({"chapter_id": chapter_id, "hidden": {"$ne": True}}, {"_id": 0}).sort("at", -1).to_list(200)
    return {"comments": rows}


@router.post("/chapters/{chapter_id}/comments", status_code=201)
async def add_comment(chapter_id: str, body: CommentBody, user: User = Depends(get_current_user)):
    c = await db.book_chapters.find_one({"id": chapter_id, "published": True}, {"_id": 0, "pub_id": 1})
    if not c:
        raise HTTPException(status_code=404, detail="Capítulo no encontrado")
    parent = None
    if body.parent_id:
        parent = await db.book_comments.find_one({"id": body.parent_id, "chapter_id": chapter_id}, {"_id": 0, "id": 1, "user_name": 1})
        if not parent:
            raise HTTPException(status_code=404, detail="Comentario no encontrado")
    doc = {"id": str(uuid.uuid4()), "chapter_id": chapter_id, "pub_id": c["pub_id"], "user_id": user.id, "user_name": user.name or user.username, "text": body.text.strip(), "at": now(),
           "parent_id": parent["id"] if parent else None, "reply_to": parent["user_name"] if parent else None}
    await db.book_comments.insert_one(doc)
    doc.pop("_id", None)
    return doc


# ───────────── Compra ─────────────
@router.post("/checkout/{pub_id}")
async def checkout(pub_id: str, user: User = Depends(get_current_user)):
    p = await get_pub(pub_id)
    if p["status"] != "published":
        raise HTTPException(status_code=404, detail="Publicación no encontrada")
    if await owns(user.id, p) and p.get("price_usd"):
        return {"status": "owned"}
    if not p.get("price_usd"):
        await db.book_purchases.update_one({"user_id": user.id, "pub_id": pub_id}, {"$setOnInsert": {"at": now(), "price_usd": 0}}, upsert=True)
        return {"status": "added"}
    raise HTTPException(status_code=402, detail="payments_not_configured")


# ───────────── Publicar ─────────────
@router.get("/mine")
async def mine(user: User = Depends(get_current_user)):
    rows = await db.book_pubs.find({"author_id": user.id, "status": {"$ne": "deleted"}}, {"_id": 0}).sort("updated_at", -1).to_list(200)
    sales = {r["_id"]: r for r in await db.book_purchases.aggregate([{"$match": {"pub_id": {"$in": [p["id"] for p in rows]}}}, {"$group": {"_id": "$pub_id", "n": {"$sum": 1}, "usd": {"$sum": "$price_usd"}}}]).to_list(200)} if rows else {}
    return {"drafts": [pub_out(p, user.id) for p in rows if p["status"] == "draft"], "published": [pub_out(p, user.id, {"sales": sales.get(p["id"], {}).get("n", 0)}) for p in rows if p["status"] == "published"],
            "earnings_usd": round(sum(v.get("usd") or 0 for v in sales.values()), 2), "payouts_connected": False}


@router.post("/pubs", status_code=201)
async def create_pub(body: PubBody, user: User = Depends(get_current_user)):
    if body.kind not in KINDS:
        raise HTTPException(status_code=400, detail="Tipo de publicación no válido")
    rd = body.reading_dir if body.reading_dir in ("rtl", "ltr") else ("rtl" if body.kind == "manga" else "ltr")
    p = {"id": str(uuid.uuid4()), "author_id": user.id, "author_name": user.name or user.username, "title": body.title.strip(), "subtitle": (body.subtitle or "").strip(),
         "kind": body.kind, "description": (body.description or "").strip(), "cover_url": https(body.cover_url), "price_usd": round(body.price_usd, 2),
         "language": (body.language or "").lower() or None, "tags": [t.strip().lower()[:30] for t in body.tags[:12] if t.strip()], "reading_dir": rd,
         "status": "draft", "chapters_count": 0, "followers": 0, "created_at": now(), "updated_at": now(), "published_at": None,
         "issue": (body.issue or "").strip() or None, "page_layout": body.page_layout if body.page_layout in ("fixed", "reflow") else None,
         "sample_pages": body.sample_pages, "doi": (body.doi or "").strip() or None, "references": [r.strip()[:400] for r in body.references[:300] if r.strip()]}
    await db.book_pubs.insert_one(p)
    p.pop("_id", None)
    return pub_out(p, user.id)


@router.put("/pubs/{pub_id}")
async def update_pub(pub_id: str, body: PubUpdate, user: User = Depends(get_current_user)):
    await own_pub(pub_id, user)
    upd = {k: v for k, v in body.model_dump(exclude_unset=True).items() if v is not None}
    if "cover_url" in upd:
        upd["cover_url"] = https(upd["cover_url"])
    if "reading_dir" in upd and upd["reading_dir"] not in ("rtl", "ltr"):
        upd.pop("reading_dir")
    if "tags" in upd:
        upd["tags"] = [t.strip().lower()[:30] for t in upd["tags"][:12] if t.strip()]
    if "references" in upd:
        upd["references"] = [r.strip()[:400] for r in upd["references"][:300] if r.strip()]
    if "page_layout" in upd and upd["page_layout"] not in ("fixed", "reflow"):
        upd.pop("page_layout")
    upd["updated_at"] = now()
    await db.book_pubs.update_one({"id": pub_id}, {"$set": upd})
    return pub_out(await get_pub(pub_id), user.id)


@router.post("/pubs/{pub_id}/publish")
async def publish(pub_id: str, user: User = Depends(get_current_user)):
    p = await own_pub(pub_id, user)
    n = await db.book_chapters.count_documents({"pub_id": pub_id, "published": True})
    if not n:
        raise HTTPException(status_code=400, detail="Publica al menos un capítulo antes de publicar la obra")
    await db.book_pubs.update_one({"id": pub_id}, {"$set": {"status": "published", "published_at": p.get("published_at") or now(), "updated_at": now(), "chapters_count": n}})
    return pub_out(await get_pub(pub_id), user.id)


@router.delete("/pubs/{pub_id}")
async def delete_pub(pub_id: str, user: User = Depends(get_current_user)):
    await own_pub(pub_id, user)
    await db.book_pubs.update_one({"id": pub_id}, {"$set": {"status": "deleted", "updated_at": now()}})
    return {"ok": True}


def chapter_doc(body: ChapterBody, kind_default: str) -> dict:
    kind = body.kind if body.kind in CH_KINDS else kind_default
    pages = [https(u) for u in body.pages[:MAX_PAGES] if u]
    figs = [{"url": https(f.get("url")), "caption": str(f.get("caption") or "")[:300]} for f in body.figures[:40] if isinstance(f, dict) and f.get("url")]
    if kind == "pages" and not pages:
        raise HTTPException(status_code=400, detail="Agrega las páginas del capítulo")
    if kind == "audio" and not body.audio_url and not (body.text or "").strip():
        raise HTTPException(status_code=400, detail="Agrega el audio o el texto para la voz NOVA")
    return {"title": body.title.strip(), "kind": kind, "text": clean_text(body.text), "pages": pages, "audio_url": https(body.audio_url),
            "duration": body.duration, "figures": figs, "section": (body.section or "").strip().lower() or None, "published": bool(body.published), "updated_at": now()}


KIND_TO_CH = {"manga": "pages", "comic": "pages", "audiobook": "audio"}


@router.post("/pubs/{pub_id}/chapters", status_code=201)
async def add_chapter(pub_id: str, body: ChapterBody, user: User = Depends(get_current_user)):
    p = await own_pub(pub_id, user)
    last = await db.book_chapters.find_one({"pub_id": pub_id}, {"_id": 0, "n": 1}, sort=[("n", -1)])
    c = {"id": str(uuid.uuid4()), "pub_id": pub_id, "n": (last["n"] + 1) if last else 1, "created_at": now(), **chapter_doc(body, KIND_TO_CH.get(p["kind"], "text"))}
    await db.book_chapters.insert_one(c)
    c.pop("_id", None)
    await db.book_pubs.update_one({"id": pub_id}, {"$set": {"updated_at": now(), "chapters_count": await db.book_chapters.count_documents({"pub_id": pub_id, "published": True})}})
    return c


@router.put("/chapters/{chapter_id}")
async def update_chapter(chapter_id: str, body: ChapterBody, user: User = Depends(get_current_user)):
    c = await db.book_chapters.find_one({"id": chapter_id}, {"_id": 0})
    if not c:
        raise HTTPException(status_code=404, detail="Capítulo no encontrado")
    p = await own_pub(c["pub_id"], user)
    await db.book_chapters.update_one({"id": chapter_id}, {"$set": chapter_doc(body, KIND_TO_CH.get(p["kind"], "text"))})
    await db.book_pubs.update_one({"id": p["id"]}, {"$set": {"updated_at": now(), "chapters_count": await db.book_chapters.count_documents({"pub_id": p["id"], "published": True})}})
    return await db.book_chapters.find_one({"id": chapter_id}, {"_id": 0})


# ───────────── Reseñas de la publicación ─────────────
@router.get("/pubs/{pub_id}/reviews")
async def reviews(pub_id: str):
    p = await get_pub(pub_id)
    rows = await db.book_reviews.find({"pub_id": pub_id, "hidden": {"$ne": True}}, {"_id": 0}).sort("at", -1).to_list(200)
    return {"avg": p.get("rating_avg") or 0, "count": p.get("rating_count") or 0, "reviews": rows}


@router.post("/pubs/{pub_id}/reviews", status_code=201)
async def add_review(pub_id: str, body: ReviewBody, user: User = Depends(get_current_user)):
    p = await get_pub(pub_id)
    if p["status"] != "published":
        raise HTTPException(status_code=404, detail="Publicación no encontrada")
    if p["author_id"] == user.id:
        raise HTTPException(status_code=400, detail="No puedes reseñar tu propia obra")
    await db.book_reviews.update_one({"pub_id": pub_id, "user_id": user.id},
                                     {"$set": {"rating": body.rating, "text": (body.text or "").strip(), "user_name": user.name or user.username, "at": now()}, "$setOnInsert": {"id": str(uuid.uuid4())}}, upsert=True)
    agg = await db.book_reviews.aggregate([{"$match": {"pub_id": pub_id, "hidden": {"$ne": True}}}, {"$group": {"_id": None, "avg": {"$avg": "$rating"}, "n": {"$sum": 1}}}]).to_list(1)
    avg, n = (round(agg[0]["avg"], 1), agg[0]["n"]) if agg else (0, 0)
    await db.book_pubs.update_one({"id": pub_id}, {"$set": {"rating_avg": avg, "rating_count": n}})
    return {"avg": avg, "count": n}


# ───────────── Reportes y moderación ─────────────
@router.post("/comments/{comment_id}/report", status_code=201)
async def report_comment(comment_id: str, body: ReportBody, user: User = Depends(get_current_user)):
    c = await db.book_comments.find_one({"id": comment_id}, {"_id": 0})
    if not c:
        raise HTTPException(status_code=404, detail="Comentario no encontrado")
    reason = body.reason if body.reason in REASONS else "other"
    ch = await db.book_chapters.find_one({"id": c["chapter_id"]}, {"_id": 0, "title": 1, "n": 1})
    await db.book_reports.update_one({"comment_id": comment_id, "reporter_id": user.id},
                                     {"$set": {"reason": reason, "details": (body.details or "").strip(), "at": now()},
                                      "$setOnInsert": {"id": str(uuid.uuid4()), "pub_id": c["pub_id"], "chapter_id": c["chapter_id"], "chapter_title": (ch or {}).get("title"),
                                                       "chapter_n": (ch or {}).get("n"), "comment_user": c.get("user_name"), "comment_text": c.get("text"), "status": "open"}}, upsert=True)
    return {"ok": True}


@router.get("/moderation")
async def moderation(status: str = "open", user: User = Depends(get_current_user)):
    mine = [p["id"] async for p in db.book_pubs.find({"author_id": user.id}, {"_id": 0, "id": 1})]
    rows = await db.book_reports.find({"pub_id": {"$in": mine}, "status": "resolved" if status == "resolved" else "open"}, {"_id": 0}).sort("at", -1).to_list(200)
    return {"reports": rows}


@router.post("/reports/{report_id}")
async def moderate(report_id: str, body: ModerateBody, user: User = Depends(get_current_user)):
    r = await db.book_reports.find_one({"id": report_id}, {"_id": 0})
    if not r:
        raise HTTPException(status_code=404, detail="Reporte no encontrado")
    await own_pub(r["pub_id"], user)
    if body.action == "hide":
        await db.book_comments.update_one({"id": r["comment_id"]}, {"$set": {"hidden": True}})
    await db.book_reports.update_many({"comment_id": r["comment_id"]}, {"$set": {"status": "resolved", "action": "hide" if body.action == "hide" else "keep", "resolved_at": now()}})
    return {"ok": True}


# ───────────── Actualizaciones de lo que sigues ─────────────
@router.get("/updates")
async def updates(user: User = Depends(get_current_user)):
    follows = await db.book_follows.find({"user_id": user.id}, {"_id": 0}).to_list(300)
    out = []
    for f in follows:
        p = await db.book_pubs.find_one({"id": f["pub_id"], "status": "published"}, {"_id": 0})
        if not p:
            continue
        last = await db.book_chapters.find_one({"pub_id": p["id"], "published": True}, {"_id": 0, "id": 1, "n": 1, "title": 1, "updated_at": 1}, sort=[("n", -1)])
        read = await db.book_progress.find_one({"user_id": user.id, "chapter_id": last["id"]}, {"_id": 1}) if last else True
        out.append({"pub": pub_out(p, user.id), "last": last, "new": bool(last and not read), "notify": f.get("notify", True)})
    authors = {}
    for u in out:
        a = u["pub"]["author_id"]
        if a not in authors:
            authors[a] = {"id": a, "name": u["pub"]["author_name"], "updated_at": u["pub"].get("updated_at")}
    return {"works": out, "authors": list(authors.values())}


@router.put("/follow/{pub_id}/notify")
async def follow_notify(pub_id: str, body: NotifyBody, user: User = Depends(get_current_user)):
    r = await db.book_follows.update_one({"user_id": user.id, "pub_id": pub_id}, {"$set": {"notify": bool(body.on)}})
    if not r.matched_count:
        raise HTTPException(status_code=404, detail="Primero sigue la obra")
    return {"notify": bool(body.on)}


# ───────────── Ganancias del creador ─────────────
@router.get("/earnings")
async def earnings(user: User = Depends(get_current_user)):
    pubs = {p["id"]: p async for p in db.book_pubs.find({"author_id": user.id}, {"_id": 0, "id": 1, "title": 1, "cover_url": 1})}
    rows = await db.book_purchases.find({"pub_id": {"$in": list(pubs)}, "price_usd": {"$gt": 0}}, {"_id": 0}).sort("at", -1).to_list(500)
    tx = []
    for r in rows:
        sale = round(float(r.get("price_usd") or 0), 2)
        fee = round(sale * COMMISSION, 2)
        tx.append({"pub_id": r["pub_id"], "title": pubs[r["pub_id"]]["title"], "cover_url": pubs[r["pub_id"]].get("cover_url"), "at": r.get("at"), "sale": sale, "fee": fee, "proceeds": round(sale - fee, 2)})
    return {"currency": "USD", "commission": COMMISSION, "proceeds": round(sum(t["proceeds"] for t in tx), 2), "transactions": tx, "payouts_connected": False}


# ───────────── BRUNO IA · lectura interactiva ─────────────
# BRUNO IA lee el capítulo con el usuario y, cuando él pausa, le explica dudas SOLO con base en lo leído hasta ese punto
# (sin adelantar lo que viene). Mismo control de acceso que el capítulo; tope por usuario para cuidar costos.
AI_READ_LIMIT = 40          # preguntas por usuario por hora
_ai_hits: dict = {}
LANG_NAME = {"es": "español", "en": "inglés", "pt": "portugués", "gn": "guaraní (si no puedes, español sencillo)", "fr": "francés", "it": "italiano"}


class AskBody(BaseModel):
    question: str = Field(..., min_length=1, max_length=600)
    paragraph: int = Field(0, ge=0, le=20000)          # párrafo donde va la lectura (0 = inicio)
    mode: Optional[str] = Field(None, pattern="^(ask|explain|summary|check)$")
    lang: Optional[str] = Field(None, max_length=8)
    history: List[dict] = Field(default_factory=list, max_length=6)   # [{q, a}] últimas preguntas de esta sesión


def _ai_rate(user_id: str):
    import time  # noqa: PLC0415
    now_s = time.time()
    hits = [t for t in _ai_hits.get(user_id, []) if now_s - t < 3600]
    if len(hits) >= AI_READ_LIMIT:
        raise HTTPException(status_code=429, detail="Hiciste muchas preguntas en poco tiempo. Intenta de nuevo en un rato.")
    hits.append(now_s)
    _ai_hits[user_id] = hits


def _reading_context(text: str, upto: int, limit: int = 9000) -> tuple:
    """Lo leído hasta el párrafo actual (+1 de margen), priorizando lo más reciente si es muy largo."""
    paras = [x.strip() for x in re.split(r"\n{2,}|\n", text or "") if x.strip()]
    upto = max(0, min(upto, len(paras) - 1)) if paras else 0
    seen = paras[: upto + 2]
    current = paras[upto] if paras else ""
    out, size = [], 0
    for i in range(len(seen) - 1, -1, -1):
        piece = f"[{i + 1}] {seen[i]}"
        if size + len(piece) > limit:
            break
        out.append(piece)
        size += len(piece)
    return "\n".join(reversed(out)), current, len(paras)


@router.post("/chapters/{chapter_id}/ask")
async def ask_reader(chapter_id: str, body: AskBody, user: User = Depends(get_current_user)):
    c = await db.book_chapters.find_one({"id": chapter_id}, {"_id": 0})
    if not c:
        raise HTTPException(status_code=404, detail="Capítulo no encontrado")
    p = await get_pub(c["pub_id"])
    is_author = user.id == p["author_id"]
    if not c.get("published") and not is_author:
        raise HTTPException(status_code=404, detail="Capítulo no encontrado")
    first = await db.book_chapters.find_one({"pub_id": p["id"], "published": True}, {"_id": 0, "id": 1}, sort=[("n", 1)])
    if not is_author and not (first and first["id"] == chapter_id) and not await owns(user.id, p):
        raise HTTPException(status_code=402, detail="Compra la publicación para leer este capítulo")
    if c.get("kind") == "pages" and not (c.get("text") or "").strip():
        raise HTTPException(status_code=400, detail="BRUNO IA explica capítulos con texto; este capítulo es de páginas ilustradas")
    _ai_rate(user.id)
    ctx, current, total = _reading_context(c.get("text") or "", body.paragraph)
    lang = LANG_NAME.get((body.lang or p.get("language") or "es")[:2], "español")
    system = (
        f"Eres BRUNO IA, un guía de lectura amable dentro de B-ook. El lector está leyendo «{p.get('title')}» de {p.get('author_name') or 'su autor'} "
        f"({p.get('kind')}), capítulo {c.get('n')}: «{c.get('title') or ''}». Va en el párrafo {body.paragraph + 1} de {total}.\n"
        f"Responde SIEMPRE en {lang}, claro y breve (máximo 120 palabras salvo que pida más), como si se lo explicaras en voz alta.\n"
        "Básate en el texto que te paso; si algo no está en el texto, dilo y explica con conocimiento general sin inventar datos del libro.\n"
        "NO adelantes lo que pasa después del punto de lectura (nada de spoilers). Define palabras difíciles con ejemplos simples.\n"
        "Termina invitando a seguir la lectura. No uses markdown ni listas largas: tu respuesta se leerá en voz alta."
    )
    task = {"explain": "Explícame con palabras sencillas el párrafo actual.", "summary": "Hazme un resumen breve de lo leído hasta aquí.",
            "check": "Hazme una pregunta corta para comprobar que entendí lo leído hasta aquí, y dime en una línea de qué trataba."}.get(body.mode or "", "")
    hist = "\n".join(f"Lector: {str(h.get('q', ''))[:300]}\nBRUNO IA: {str(h.get('a', ''))[:500]}" for h in body.history[-6:] if isinstance(h, dict))
    prompt = (f"TEXTO LEÍDO HASTA AHORA (párrafos numerados):\n{ctx}\n\nPÁRRAFO ACTUAL:\n{current}\n\n"
              + (f"CONVERSACIÓN PREVIA:\n{hist}\n\n" if hist else "")
              + f"PREGUNTA DEL LECTOR: {body.question.strip()}" + (f"\n({task})" if task else ""))
    from routers.chat_ai import _llm  # noqa: PLC0415
    try:
        answer = await _llm(system, prompt, model="gpt-4o-mini")
    except HTTPException:
        raise
    except Exception:  # noqa: BLE001
        raise HTTPException(status_code=503, detail="BRUNO IA no está disponible en este momento")
    await db.book_ai_log.insert_one({"user_id": user.id, "pub_id": p["id"], "chapter_id": chapter_id, "mode": body.mode or "ask",
                                     "paragraph": body.paragraph, "at": now()})
    return {"answer": answer, "paragraph": body.paragraph, "total": total}


# ───────────── Notas del lector: resaltados, notas, dibujos a lápiz ─────────────
# Privadas de cada lector. Los dibujos se anclan al párrafo (coordenadas relativas al ancho) para seguir en su sitio
# aunque cambie el tamaño de letra o la pantalla.
NOTE_TYPES = ("highlight", "note", "drawing")
NOTE_COLORS = ("yellow", "orange", "green", "blue", "pink", "ink")
MAX_NOTES_PER_CHAPTER = 500


class Stroke(BaseModel):
    c: str = Field("ink", max_length=12)
    w: float = Field(0.006, gt=0, le=0.05)
    p: List[List[float]] = Field(..., min_length=1, max_length=600)


class NoteBody(BaseModel):
    type: str = Field(..., pattern="^(highlight|note|drawing)$")
    para: int = Field(0, ge=0, le=20000)
    quote: Optional[str] = Field(None, max_length=600)
    text: Optional[str] = Field(None, max_length=2000)
    color: Optional[str] = Field(None, max_length=12)
    strokes: List[Stroke] = Field(default_factory=list, max_length=80)


async def _readable_chapter(chapter_id: str, user: User) -> dict:
    c = await db.book_chapters.find_one({"id": chapter_id}, {"_id": 0, "id": 1, "pub_id": 1, "published": 1, "n": 1})
    if not c:
        raise HTTPException(status_code=404, detail="Capítulo no encontrado")
    p = await get_pub(c["pub_id"])
    if not c.get("published") and user.id != p["author_id"]:
        raise HTTPException(status_code=404, detail="Capítulo no encontrado")
    return c


@router.get("/chapters/{chapter_id}/notes")
async def list_notes(chapter_id: str, user: User = Depends(get_current_user)):
    items = await db.book_notes.find({"user_id": user.id, "chapter_id": chapter_id}, {"_id": 0, "user_id": 0}).sort("at", 1).to_list(MAX_NOTES_PER_CHAPTER)
    return {"items": items}


@router.post("/chapters/{chapter_id}/notes", status_code=201)
async def add_note(chapter_id: str, body: NoteBody, user: User = Depends(get_current_user)):
    c = await _readable_chapter(chapter_id, user)
    if body.type == "note" and not (body.text or "").strip():
        raise HTTPException(status_code=400, detail="Escribe tu nota")
    if body.type == "drawing" and not body.strokes:
        raise HTTPException(status_code=400, detail="El dibujo está vacío")
    if await db.book_notes.count_documents({"user_id": user.id, "chapter_id": chapter_id}) >= MAX_NOTES_PER_CHAPTER:
        raise HTTPException(status_code=400, detail="Llegaste al máximo de notas en este capítulo")
    color = body.color if body.color in NOTE_COLORS else ("ink" if body.type == "drawing" else "yellow")
    n = {"id": str(uuid.uuid4()), "user_id": user.id, "pub_id": c["pub_id"], "chapter_id": chapter_id, "type": body.type, "para": body.para,
         "quote": (body.quote or "").strip()[:600], "text": (body.text or "").strip(), "color": color,
         "strokes": [{"c": s.c if s.c in NOTE_COLORS else "ink", "w": s.w, "p": [[round(float(x), 4) for x in pt[:2]] for pt in s.p if len(pt) >= 2]} for s in body.strokes] if body.type == "drawing" else [],
         "at": now()}
    await db.book_notes.insert_one(n)
    n.pop("_id", None)
    n.pop("user_id", None)
    return n


@router.delete("/notes/{note_id}")
async def del_note(note_id: str, user: User = Depends(get_current_user)):
    r = await db.book_notes.delete_one({"id": note_id, "user_id": user.id})
    if not r.deleted_count:
        raise HTTPException(status_code=404, detail="Nota no encontrada")
    return {"ok": True}


# ───────────── Tu actividad con esta obra (resumen privado para el lector) ─────────────
@router.get("/pubs/{pub_id}/activity")
async def my_activity(pub_id: str, user: User = Depends(get_current_user)):
    p = await get_pub(pub_id)
    q = {"user_id": user.id, "pub_id": pub_id}
    chapters = await db.book_chapters.find({"pub_id": pub_id, "published": True}, {"_id": 0, "id": 1, "n": 1, "title": 1}).sort("n", 1).to_list(2000)
    names = {c["id"]: c for c in chapters}
    prog = await db.book_progress.find(q, {"_id": 0}).sort("updated_at", -1).to_list(4000)
    read_ids = {x["chapter_id"] for x in prog if x.get("mode") != "listen"}
    done_ids = {x["chapter_id"] for x in prog if x.get("done")}
    last = next((x for x in prog if x.get("chapter_id") in names), None)
    notes = await db.book_notes.find(q, {"_id": 0, "user_id": 0, "strokes": 0}).sort("at", -1).to_list(2000)
    counts = {t: sum(1 for n in notes if n["type"] == t) for t in NOTE_TYPES}
    marks = await db.book_bookmarks.find(q, {"_id": 0, "user_id": 0}).sort("at", -1).to_list(500)
    ai_n = await db.book_ai_log.count_documents(q)
    ai_last = await db.book_ai_log.find(q, {"_id": 0, "user_id": 0}).sort("at", -1).to_list(5)
    review = await db.book_reviews.find_one({"pub_id": pub_id, "user_id": user.id}, {"_id": 0, "rating": 1, "at": 1})
    comments = await db.book_comments.count_documents({"user_id": user.id, "chapter_id": {"$in": list(names)}}) if names else 0
    owned = await owns(user.id, p)
    saved = bool(await db.book_saved.find_one(q, {"_id": 1}))
    following = bool(await db.book_follows.find_one(q, {"_id": 1}))

    def ch(cid):
        c = names.get(cid) or {}
        return {"id": cid, "n": c.get("n"), "title": c.get("title")}
    timeline = []
    for x in prog[:20]:
        if x.get("chapter_id") in names:
            timeline.append({"kind": "listen" if x.get("mode") == "listen" else ("done" if x.get("done") else "read"), "at": x.get("updated_at"), "chapter": ch(x["chapter_id"])})
    for n in notes[:20]:
        timeline.append({"kind": n["type"], "at": n.get("at"), "chapter": ch(n["chapter_id"]), "text": (n.get("text") or n.get("quote") or "")[:140]})
    for m in marks[:20]:
        timeline.append({"kind": "bookmark", "at": m.get("at"), "chapter": ch(m.get("chapter_id")), "text": (m.get("note") or "")[:140]})
    for a in ai_last:
        timeline.append({"kind": "ai", "at": a.get("at"), "chapter": ch(a.get("chapter_id")), "mode": a.get("mode")})
    timeline.sort(key=lambda e: str(e.get("at") or ""), reverse=True)
    total = len(chapters)
    return {
        "pub_id": pub_id, "owned": owned, "saved": saved, "following": following,
        "chapters_total": total, "chapters_read": len(read_ids & set(names)), "chapters_done": len(done_ids & set(names)),
        "percent": round(100 * len(done_ids & set(names)) / total) if total else 0,
        "last": {"chapter": ch(last["chapter_id"]), "pos": last.get("pos"), "para": last.get("para"), "at": last.get("updated_at")} if last else None,
        "notes": counts, "bookmarks": len(marks), "ai_questions": ai_n, "comments": comments,
        "review": review, "timeline": timeline[:30],
    }
