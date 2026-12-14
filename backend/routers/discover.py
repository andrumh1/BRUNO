"""Descubrir: «minicuadros» que se intercalan en los Feeds de cada sub-app (Reels/Feed, B-ook, B-Gamer, B-Live, B-Series, B-Mall, Hive).

Cada estante (shelf) es una fila horizontal de un tipo: personas para seguir, reels listos para reproducir (en silencio),
historias, B-Cards, productos, almacenes y publicidad. El orden de los estantes y de sus tarjetas sale del algoritmo
de gustos del usuario desde el primer momento (likes, reels vistos completos o saltados, seguidos, amigos en común,
hashtags, tiendas guardadas), y se va afinando con cada interacción. El usuario puede quitar una tarjeta (no vuelve)
u ocultar un tipo de estante por 7 días.
"""
import math
import uuid
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel

from models.user import User
from utils.database import db
from utils.security import get_current_user, get_current_user_optional

router = APIRouter(prefix="/api/discover", tags=["discover"])

KINDS = ("people", "reels", "stories", "cards", "products", "stores", "ads")
TITLES = {
    "people": "Personas que quizá conozcas", "reels": "Reels para ti", "stories": "Historias que te pueden gustar", "cards": "B-Cards para descubrir",
    "products": "Productos que te pueden gustar", "stores": "Almacenes sugeridos para ti", "ads": "Patrocinado",
}
SUBTITLES = {"stores": "Guárdalos en tu B-Mall y recibe sus promociones.", "people": None, "cards": "Tarjetas de personas y negocios de BRUNO."}
# prioridad de estantes por sub-app (el algoritmo reordena dentro de lo razonable)
APP_ORDER = {
    "reels": ["people", "reels", "stories", "cards", "products", "stores", "ads"],
    "feed": ["people", "stories", "reels", "cards", "stores", "products", "ads"],
    "book": ["people", "stories", "reels", "cards", "products", "ads", "stores"],
    "gamer": ["people", "reels", "stories", "products", "cards", "ads", "stores"],
    "lives": ["reels", "people", "stories", "cards", "ads", "products", "stores"],
    "series": ["reels", "people", "stories", "cards", "ads", "products", "stores"],
    "mall": ["stores", "products", "ads", "people", "reels", "cards", "stories"],
    "hive": ["people", "stories", "reels", "cards", "stores", "products", "ads"],
}
HIDE_DAYS = 7


def _iso(d: datetime) -> str:
    return d.astimezone(timezone.utc).isoformat()


def _parse(ts) -> datetime:
    try:
        d = datetime.fromisoformat(str(ts).replace("Z", "+00:00"))
        return d if d.tzinfo else d.replace(tzinfo=timezone.utc)
    except (TypeError, ValueError):
        return datetime(1970, 1, 1, tzinfo=timezone.utc)


def _media(p: dict) -> tuple:
    m = (p.get("media") or [{}])
    m = m[0] if isinstance(m, list) and m else (m if isinstance(m, dict) else {})
    url = m.get("url") or p.get("video_url") or ""
    thumb = m.get("thumbnail_url") or m.get("thumbnail") or m.get("poster") or p.get("thumbnail_url") or ""
    return url, thumb, (m.get("type") or ("video" if p.get("video_url") else "image"))


async def _profile(user: Optional[User]) -> dict:
    """Perfil de gustos: lo que el usuario ya mostró que le gusta (sirve desde la primera visita: sin señales usa popularidad + novedad)."""
    pr = {"uid": None, "follows": set(), "tags": Counter(), "authors": Counter(), "skip_authors": Counter(), "viewed": set(), "hidden": set(),
          "blocked": set(), "dismissed": defaultdict(set), "hidden_kinds": set(), "saved_stores": set(), "store_kinds": Counter(), "fresh": True}
    if not user:
        return pr
    uid = pr["uid"] = user.id
    async for f in db.follows.find({"follower_id": uid}, {"_id": 0, "following_id": 1}):
        pr["follows"].add(f["following_id"])
    async for b in db.blocks.find({"$or": [{"blocker_id": uid}, {"blocked_id": uid}]}, {"_id": 0, "blocker_id": 1, "blocked_id": 1}):
        pr["blocked"].add(b["blocked_id"] if b["blocker_id"] == uid else b["blocker_id"])
    async for h in db.hidden_posts.find({"user_id": uid}, {"_id": 0, "post_id": 1}):
        pr["hidden"].add(h["post_id"])
    liked = [x["target_id"] async for x in db.likes.find({"user_id": uid, "target_type": "post"}, {"_id": 0, "target_id": 1}).sort("created_at", -1).limit(150)]
    completed, skipped = [], []
    async for v in db.video_views.find({"user_id": uid}, {"_id": 0, "post_id": 1, "max_pct": 1, "watch_count": 1}).sort("created_at", -1).limit(600):
        pr["viewed"].add(v["post_id"])
        mp = v.get("max_pct")
        if mp is not None and mp < 15 and not v.get("watch_count"):
            skipped.append(v["post_id"])
        elif (mp or 0) >= 80 or (v.get("watch_count") or 0) >= 2:
            completed.append(v["post_id"])
    sig = list({*liked, *completed[:150], *skipped[:150]})
    if sig:
        good = set(liked) | set(completed)
        async for p in db.posts.find({"id": {"$in": sig}}, {"_id": 0, "id": 1, "user_id": 1, "hashtags": 1}):
            if p["id"] in good:
                w = 2 if p["id"] in liked else 1
                if p.get("user_id"):
                    pr["authors"][p["user_id"]] += w
                for t in (p.get("hashtags") or [])[:8]:
                    pr["tags"][str(t).lower()] += w
            elif p.get("user_id"):
                pr["skip_authors"][p["user_id"]] += 1
    async for t in db.discover_topic_prefs.find({"user_id": uid}, {"_id": 0, "tag": 1, "action": 1}):  # «Tu algoritmo»: más / menos de un tema
        pr["tags"][t["tag"]] = pr["tags"].get(t["tag"], 0) + 5 if t["action"] == "more" else -8
    async for d in db.discover_dismissed.find({"user_id": uid}, {"_id": 0, "kind": 1, "item_id": 1}):
        pr["dismissed"][d["kind"]].add(d["item_id"])
    now = _iso(datetime.now(timezone.utc))
    async for h in db.discover_hidden_shelves.find({"user_id": uid, "until": {"$gt": now}}, {"_id": 0, "kind": 1}):
        pr["hidden_kinds"].add(h["kind"])
    async for s in db.mall_saved_stores.find({"user_id": uid}, {"_id": 0, "store_id": 1}):
        pr["saved_stores"].add(s["store_id"])
    if pr["saved_stores"]:
        async for st in db.mall_stores.find({"id": {"$in": list(pr["saved_stores"])}}, {"_id": 0, "kind": 1, "category": 1}):
            pr["store_kinds"][st.get("category") or st.get("kind") or ""] += 1
    pr["fresh"] = not (pr["tags"] or pr["authors"] or pr["follows"])
    return pr


def _excluded_users(pr: dict) -> set:
    return pr["blocked"] | ({pr["uid"]} if pr["uid"] else set())


async def _users(ids) -> dict:
    out = {}
    async for u in db.users.find({"id": {"$in": list(ids)}}, {"_id": 0, "id": 1, "name": 1, "username": 1, "avatar_url": 1, "profile_picture": 1, "is_verified": 1}):
        out[u["id"]] = u
    async for p in db.user_profiles.find({"user_id": {"$in": list(ids)}}, {"_id": 0, "user_id": 1, "avatar_url": 1, "followers_count": 1, "profession": 1, "bio": 1}):
        if p["user_id"] in out:
            out[p["user_id"]]["_profile"] = p
    return out


def _user_out(u: dict) -> dict:
    p = u.get("_profile") or {}
    return {"id": u["id"], "name": u.get("name") or u.get("username") or "", "username": u.get("username"),
            "avatar": p.get("avatar_url") or u.get("avatar_url") or u.get("profile_picture") or "", "verified": bool(u.get("is_verified"))}


async def shelf_people(pr: dict, limit: int) -> list:
    excl = _excluded_users(pr) | pr["follows"] | pr["dismissed"]["people"]
    score, mutual = Counter(), defaultdict(list)
    for fid in list(pr["follows"])[:40]:  # amigos de amigos
        async for t in db.follows.find({"follower_id": fid}, {"_id": 0, "following_id": 1}).limit(60):
            c = t["following_id"]
            if c not in excl:
                score[c] += 3
                if fid not in mutual[c]:
                    mutual[c].append(fid)
    if pr["uid"]:  # quien me sigue y yo aún no (seguir de vuelta)
        async for t in db.follows.find({"following_id": pr["uid"]}, {"_id": 0, "follower_id": 1}).limit(200):
            if t["follower_id"] not in excl:
                score[t["follower_id"]] += 12
    for a, w in pr["authors"].most_common(30):  # creadores que ya te gustan
        if a not in excl:
            score[a] += 4 * w
    if pr["tags"]:  # autores de tus hashtags
        tags = [t for t, _ in pr["tags"].most_common(10)]
        async for p in db.posts.find({"hashtags": {"$in": tags}, "visibility": "public"}, {"_id": 0, "user_id": 1, "hashtags": 1}).sort("created_at", -1).limit(300):
            a = p.get("user_id")
            if a and a not in excl:
                score[a] += sum(pr["tags"].get(str(t).lower(), 0) for t in (p.get("hashtags") or [])[:8])
    async for d in db.follows.aggregate([{"$group": {"_id": "$following_id", "n": {"$sum": 1}}}, {"$sort": {"n": -1}}, {"$limit": 60}]):
        if d["_id"] and d["_id"] not in excl:
            score[d["_id"]] += 1 + math.log1p(d["n"])
    async for u in db.users.find({"id": {"$nin": list(excl)}}, {"_id": 0, "id": 1}).sort("created_at", -1).limit(30):  # creadores nuevos
        score[u["id"]] += 0.8
    for a, n in pr["skip_authors"].items():
        score[a] -= 2 * n
    ranked = [u for u, s in score.most_common(limit * 3) if s > 0]
    users = await _users(set(ranked) | {m for k in ranked for m in mutual[k][:3]})
    follows_me = set()
    if pr["uid"]:
        follows_me = {t["follower_id"] async for t in db.follows.find({"following_id": pr["uid"], "follower_id": {"$in": ranked}}, {"_id": 0, "follower_id": 1})}
    covers = {}
    async for p in db.posts.find({"user_id": {"$in": ranked}, "visibility": "public", "is_deleted": {"$ne": True}, "media.0": {"$exists": True}}, {"_id": 0, "user_id": 1, "media": 1, "video_url": 1, "thumbnail_url": 1}).sort("created_at", -1).limit(200):
        if p["user_id"] not in covers:
            url, thumb, typ = _media(p)
            covers[p["user_id"]] = thumb or (url if typ == "image" else "")
    out = []
    for uid in ranked:
        u = users.get(uid)
        if not u:
            continue
        o = _user_out(u)
        o["followers_count"] = int((u.get("_profile") or {}).get("followers_count") or 0)
        o["subtitle"] = (u.get("_profile") or {}).get("profession") or ""
        o["mutual_count"] = len(mutual[uid])
        o["mutual"] = [_user_out(users[m]) for m in mutual[uid][:3] if m in users]
        o["follows_you"] = uid in follows_me
        o["reason"] = "Te sigue" if o["follows_you"] else (f"{len(mutual[uid])} en común" if mutual[uid] else ("Por tus gustos" if pr["authors"].get(uid) or not pr["fresh"] else "Sugerencia para ti"))
        o["cover"] = covers.get(uid) or ""
        out.append(o)
        if len(out) >= limit:
            break
    return out


def _post_score(p: dict, pr: dict, now: datetime) -> float:
    s = 0.0
    tags = [str(t).lower() for t in (p.get("hashtags") or [])[:8]]
    s += 2.0 * sum(pr["tags"].get(t, 0) for t in tags)
    s += 3.0 * pr["authors"].get(p.get("user_id"), 0)
    s += 3.0 if p.get("user_id") in pr["follows"] else 0
    s -= 3.0 * pr["skip_authors"].get(p.get("user_id"), 0)
    s += 5.0 if p.get("id") not in pr["viewed"] else -4.0
    eng = (p.get("likes_count") or 0) + 2 * (p.get("comments_count") or 0)
    s += math.log1p(eng) + 0.3 * math.log1p(p.get("views_count") or 0)
    s += 1.5 if (p.get("views_count") or 0) < 50 else 0  # reparto justo: poco visto
    age_h = max(0.0, (now - _parse(p.get("created_at"))).total_seconds() / 3600)
    s += max(0.0, 3.0 - age_h / 24)
    return s


async def shelf_reels(pr: dict, limit: int, exclude: set) -> list:
    q = {"visibility": "public", "is_deleted": {"$ne": True}, "$or": [{"media.type": "video"}, {"post_type": "video"}, {"video_url": {"$exists": True, "$ne": None}}],
         "media.duration": {"$not": {"$gte": 180}}}
    banned = _excluded_users(pr)
    now = datetime.now(timezone.utc)
    rows = []
    async for p in db.posts.find(q, {"_id": 0, "id": 1, "user_id": 1, "media": 1, "video_url": 1, "thumbnail_url": 1, "hashtags": 1, "likes_count": 1, "comments_count": 1, "views_count": 1, "created_at": 1, "content": 1}).sort("created_at", -1).limit(400):
        if p["id"] in exclude or p["id"] in pr["hidden"] or p["id"] in pr["dismissed"]["reels"] or p.get("user_id") in banned:
            continue
        url, thumb, _ = _media(p)
        if not url:
            continue
        rows.append((_post_score(p, pr, now), p, url, thumb))
    rows.sort(key=lambda x: -x[0])
    picked, per_author = [], Counter()
    for _, p, url, thumb in rows:
        if per_author[p.get("user_id")] >= 2:  # variedad
            continue
        per_author[p.get("user_id")] += 1
        picked.append((p, url, thumb))
        if len(picked) >= limit:
            break
    users = await _users({p.get("user_id") for p, _, _ in picked})
    return [{"id": p["id"], "video_url": url, "thumbnail": thumb, "caption": (p.get("content") or "")[:90], "views": int(p.get("views_count") or 0), "likes": int(p.get("likes_count") or 0),
             "user": _user_out(users[p["user_id"]]) if p.get("user_id") in users else None} for p, url, thumb in picked]


async def shelf_stories(pr: dict, limit: int) -> list:
    now = _iso(datetime.now(timezone.utc))
    banned = _excluded_users(pr) | pr["dismissed"]["stories"]
    best = {}
    async for s in db.stories.find({"expires_at": {"$gt": now}, "visibility": "public"}, {"_id": 0, "id": 1, "user_id": 1, "media_url": 1, "media_type": 1, "thumbnail_url": 1, "created_at": 1, "views": 1, "caption": 1}).sort("created_at", -1).limit(400):
        u = s.get("user_id")
        if not u or u in banned or u in best:
            continue
        seen = bool(pr["uid"] and pr["uid"] in (s.get("views") or []))
        sc = 3.0 * pr["authors"].get(u, 0) + (2.0 if u in pr["follows"] else 0) + (0 if seen else 2.5) + math.log1p(len(s.get("views") or []))
        best[u] = (sc, s, seen)
    ranked = sorted(best.values(), key=lambda x: -x[0])[:limit]
    users = await _users({s["user_id"] for _, s, _ in ranked})
    return [{"id": s["id"], "media_url": s.get("media_url"), "media_type": s.get("media_type") or "image", "thumbnail": s.get("thumbnail_url") or (s.get("media_url") if (s.get("media_type") or "image") == "image" else ""),
             "caption": (s.get("caption") or "")[:60], "seen": seen, "user": _user_out(users[s["user_id"]]) if s["user_id"] in users else None} for _, s, seen in ranked]


async def shelf_cards(pr: dict, limit: int) -> list:
    banned = _excluded_users(pr)
    rows = []
    async for c in db.cards.find({"is_public": True, "is_draft": {"$ne": True}, "production_hidden": {"$ne": True}},
                                 {"_id": 0, "id": 1, "user_id": 1, "card_type": 1, "title": 1, "subtitle": 1, "avatar_url": 1, "banner_url": 1, "background_color": 1, "views": 1}).sort("views", -1).limit(150):
        if c.get("user_id") in banned or c["id"] in pr["dismissed"]["cards"]:
            continue
        sc = math.log1p(c.get("views") or 0) + 3.0 * pr["authors"].get(c.get("user_id"), 0) + (1.5 if c.get("user_id") in pr["follows"] else 0)
        rows.append((sc, c))
    rows.sort(key=lambda x: -x[0])
    users = await _users({c["user_id"] for _, c in rows[:limit]})
    return [{"id": c["id"], "title": c.get("title") or "", "subtitle": c.get("subtitle") or "", "card_type": c.get("card_type"), "avatar": c.get("avatar_url") or "",
             "banner": c.get("banner_url") or "", "color": c.get("background_color") or "#FF6B35", "user": _user_out(users[c["user_id"]]) if c["user_id"] in users else None} for _, c in rows[:limit]]


async def shelf_products(pr: dict, limit: int) -> list:
    rows = []
    async for p in db.marketplace_products.find({"status": "active", "is_test": {"$ne": True}, "store_id": {"$nin": [None, ""]}},
                                                {"_id": 0, "id": 1, "title": 1, "price": 1, "currency": 1, "images": 1, "image": 1, "store_id": 1, "category": 1, "views": 1, "seller_id": 1, "created_at": 1}).sort("created_at", -1).limit(300):
        if p["id"] in pr["dismissed"]["products"] or p.get("seller_id") in _excluded_users(pr):
            continue
        sc = (4.0 if p.get("store_id") in pr["saved_stores"] else 0) + 2.0 * pr["store_kinds"].get(p.get("category") or "", 0) + math.log1p(p.get("views") or 0) + 1.5 * pr["authors"].get(p.get("seller_id"), 0)
        rows.append((sc, p))
    rows.sort(key=lambda x: -x[0])
    rows = rows[:limit]
    stores = {s["id"]: s async for s in db.mall_stores.find({"id": {"$in": list({p["store_id"] for _, p in rows})}}, {"_id": 0, "id": 1, "name": 1, "logo": 1})}
    return [{"id": p["id"], "title": p.get("title") or "", "price": p.get("price"), "currency": p.get("currency") or "USD", "image": (p.get("images") or [p.get("image") or ""])[0],
             "store": {"id": p["store_id"], "name": (stores.get(p["store_id"]) or {}).get("name") or "", "logo": (stores.get(p["store_id"]) or {}).get("logo") or ""}} for _, p in rows]


async def shelf_stores(pr: dict, limit: int) -> list:
    from services import mall as M  # noqa: PLC0415
    rows = []
    async for s in db.mall_stores.find({"status": "active"}, {"_id": 0, "id": 1, "name": 1, "logo": 1, "cover": 1, "kind": 1, "category": 1, "followers_count": 1, "owner_id": 1, "paid_at": 1, "created_at": 1, "rating_avg": 1}).limit(300):
        if s["id"] in pr["saved_stores"] or s["id"] in pr["dismissed"]["stores"] or s.get("owner_id") in _excluded_users(pr):
            continue
        inaug = M.inauguration_fields(s)
        sc = 2.0 * pr["store_kinds"].get(s.get("category") or s.get("kind") or "", 0) + math.log1p(s.get("followers_count") or 0) + (2.5 if inaug["is_inaugurating"] else 0) + (s.get("rating_avg") or 0) / 2
        rows.append((sc, s, inaug))
    rows.sort(key=lambda x: -x[0])
    return [{"id": s["id"], "name": s.get("name") or "", "logo": s.get("logo") or "", "cover": s.get("cover") or "", "kind": s.get("kind"), "category": s.get("category") or "",
             "followers_count": int(s.get("followers_count") or 0), "is_inaugurating": inaug["is_inaugurating"], "rating_avg": s.get("rating_avg")} for _, s, inaug in rows[:limit]]


async def shelf_ads(pr: dict, limit: int) -> list:
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S")
    rows = await db.promotions.find({"kind": "mall_ad", "status": "active", "ends_at": {"$gt": now}}, {"_id": 0}).sort("starts_at", -1).to_list(40)
    pids = [r["product_id"] for r in rows if r.get("product_id")]
    prods = {p["id"]: p async for p in db.marketplace_products.find({"id": {"$in": pids}}, {"_id": 0, "id": 1, "title": 1, "price": 1, "currency": 1, "images": 1})} if pids else {}
    out = []
    for r in rows:
        if r["id"] in pr["dismissed"]["ads"]:
            continue
        p = prods.get(r.get("product_id")) or {}
        img = r.get("media_url") or (p.get("images") or [""])[0]
        if not img:
            continue
        out.append({"id": r["id"], "title": r.get("title") or p.get("title") or "", "image": img, "media_type": r.get("media_type") or "image", "price": p.get("price"), "currency": p.get("currency") or "USD",
                    "store_id": r.get("store_id"), "product_id": r.get("product_id"), "url": r.get("url") or ""})
        if len(out) >= limit:
            break
    return out


async def build_shelf(kind: str, pr: dict, limit: int, exclude: set) -> list:
    if kind == "people":
        return await shelf_people(pr, limit)
    if kind == "reels":
        return await shelf_reels(pr, limit, exclude)
    if kind == "stories":
        return await shelf_stories(pr, limit)
    if kind == "cards":
        return await shelf_cards(pr, limit)
    if kind == "products":
        return await shelf_products(pr, limit)
    if kind == "stores":
        return await shelf_stores(pr, limit)
    if kind == "ads":
        return await shelf_ads(pr, limit)
    return []


@router.get("/shelves")
async def shelves(app: str = "feed", limit: int = Query(10, ge=3, le=20), kinds: Optional[str] = None, exclude: Optional[str] = None,
                  current_user: Optional[User] = Depends(get_current_user_optional)):
    """Estantes para intercalar en el Feed de una sub-app, ya ordenados por el algoritmo. Los vacíos no se envían."""
    pr = await _profile(current_user)
    order = list(APP_ORDER.get(app, APP_ORDER["feed"]))
    if kinds:
        want = [k for k in kinds.split(",") if k in KINDS]
        order = [k for k in order if k in want] or want
    order = [k for k in order if k not in pr["hidden_kinds"]]
    if not current_user:
        order = [k for k in order if k != "people"] + (["people"] if "people" in order else [])
    ex = {x for x in (exclude or "").split(",") if x}
    out = []
    for k in order:
        items = await build_shelf(k, pr, limit, ex)
        if len(items) >= (1 if k == "ads" else 2):
            out.append({"kind": k, "title": TITLES[k], "subtitle": SUBTITLES.get(k), "items": items})
    return {"app": app, "shelves": out, "personalized": not pr["fresh"]}


@router.get("/people")
async def discover_people(limit: int = Query(40, ge=5, le=100), current_user: User = Depends(get_current_user)):
    """«Descubrir»: lista completa de personas sugeridas (Ver todas)."""
    pr = await _profile(current_user)
    return {"people": await shelf_people(pr, limit)}


class DismissBody(BaseModel):
    kind: str
    item_id: str


@router.post("/dismiss")
async def dismiss(body: DismissBody, current_user: User = Depends(get_current_user)):
    """«Eliminar / X» en una tarjeta: no vuelve a sugerirse."""
    if body.kind not in KINDS:
        raise HTTPException(status_code=400, detail="Tipo no válido")
    await db.discover_dismissed.update_one({"user_id": current_user.id, "kind": body.kind, "item_id": body.item_id},
                                           {"$setOnInsert": {"id": str(uuid.uuid4()), "user_id": current_user.id, "kind": body.kind, "item_id": body.item_id, "at": _iso(datetime.now(timezone.utc))}}, upsert=True)
    return {"ok": True}


class HideBody(BaseModel):
    kind: str


@router.post("/hide-shelf")
async def hide_shelf(body: HideBody, current_user: User = Depends(get_current_user)):
    """«X» en el encabezado del estante: ese tipo deja de aparecer por 7 días."""
    if body.kind not in KINDS:
        raise HTTPException(status_code=400, detail="Tipo no válido")
    until = _iso(datetime.now(timezone.utc) + timedelta(days=HIDE_DAYS))
    await db.discover_hidden_shelves.update_one({"user_id": current_user.id, "kind": body.kind}, {"$set": {"user_id": current_user.id, "kind": body.kind, "until": until}}, upsert=True)
    return {"ok": True, "until": until}


@router.get("/algorithm")
async def my_algorithm(current_user: User = Depends(get_current_user)):
    """«Tu algoritmo»: qué está aprendiendo BRUNO de tus gustos (para que el usuario lo vea y lo ajuste)."""
    pr = await _profile(current_user)
    users = await _users([a for a, _ in pr["authors"].most_common(8)])
    hidden = sorted(pr["hidden_kinds"])
    return {"topics": [{"tag": t, "weight": w} for t, w in pr["tags"].most_common(15)], "creators": [_user_out(users[a]) for a, _ in pr["authors"].most_common(8) if a in users],
            "follows": len(pr["follows"]), "videos_seen": len(pr["viewed"]), "hidden_shelves": hidden, "dismissed": sum(len(v) for v in pr["dismissed"].values())}


class TopicBody(BaseModel):
    tag: str
    action: str = "less"  # less | more


@router.post("/algorithm/topic")
async def algorithm_topic(body: TopicBody, current_user: User = Depends(get_current_user)):
    """Ajuste manual: ver más o menos de un tema (se guarda como preferencia y pesa en el feed)."""
    tag = body.tag.strip().lower().lstrip("#")[:40]
    if not tag or body.action not in ("less", "more"):
        raise HTTPException(status_code=400, detail="Tema no válido")
    await db.discover_topic_prefs.update_one({"user_id": current_user.id, "tag": tag}, {"$set": {"user_id": current_user.id, "tag": tag, "action": body.action, "at": _iso(datetime.now(timezone.utc))}}, upsert=True)
    return {"ok": True}


@router.delete("/algorithm/hidden-shelves")
async def reset_hidden(current_user: User = Depends(get_current_user)):
    await db.discover_hidden_shelves.delete_many({"user_id": current_user.id})
    return {"ok": True}
