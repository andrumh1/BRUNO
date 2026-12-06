"""Categorías vivas de B-Live y B-Series: catálogo, kits (hashtags + campos propios), normalización de categorías heredadas
y ranking por afinidad (v1, explicable). Las categorías son las mismas para lives y series."""
from __future__ import annotations

from typing import Iterable, Optional

CATEGORIES: list[dict] = [
    {"id": "education", "name": {"es": "Educación", "en": "Education"}, "icon": "graduation-cap",
     "hashtags": ["#aprende", "#tutorial", "#clases"],
     "fields": [{"key": "level", "type": "select", "label": {"es": "Nivel", "en": "Level"}, "options": ["basico", "intermedio", "avanzado"]},
                {"key": "resources", "type": "links", "label": {"es": "Recursos (enlaces o archivos)", "en": "Resources (links or files)"}}]},
    {"id": "gamers", "name": {"es": "Gamers", "en": "Gamers"}, "icon": "gamepad-2",
     "hashtags": ["#gaming", "#gameplay", "#streamer"],
     "fields": [{"key": "game", "type": "text", "label": {"es": "Juego", "en": "Game"}},
                {"key": "platform", "type": "select", "label": {"es": "Plataforma", "en": "Platform"}, "options": ["PC", "PlayStation", "Xbox", "Nintendo", "Móvil"]},
                {"key": "costream", "type": "bool", "label": {"es": "Co-stream / jugar con seguidores", "en": "Co-stream / play with followers"}}]},
    {"id": "beauty", "name": {"es": "Belleza", "en": "Beauty"}, "icon": "sparkles",
     "hashtags": ["#makeup", "#beautytips", "#skincare"],
     "fields": [{"key": "products", "type": "links", "label": {"es": "Productos usados (nombre + enlace)", "en": "Products used (name + link)"}}]},
    {"id": "music", "name": {"es": "Música", "en": "Music"}, "icon": "music",
     "hashtags": ["#musica", "#envivo", "#cover"],
     "fields": [{"key": "setlist", "type": "list", "label": {"es": "Setlist (canciones)", "en": "Setlist (songs)"}}]},
    {"id": "sports", "name": {"es": "Deportes", "en": "Sports"}, "icon": "trophy",
     "hashtags": ["#deporte", "#entrenamiento", "#fitness"],
     "fields": [{"key": "sport", "type": "text", "label": {"es": "Deporte", "en": "Sport"}},
                {"key": "score", "type": "text", "label": {"es": "Marcador / resultado", "en": "Score / result"}}]},
    {"id": "cooking", "name": {"es": "Cocina", "en": "Cooking"}, "icon": "chef-hat",
     "hashtags": ["#receta", "#cocina", "#foodie"],
     "fields": [{"key": "recipe", "type": "textarea", "label": {"es": "Receta (ingredientes)", "en": "Recipe (ingredients)"}}]},
    {"id": "business", "name": {"es": "Negocios", "en": "Business"}, "icon": "briefcase",
     "hashtags": ["#negocios", "#emprender", "#marketing"],
     "fields": [{"key": "contact_url", "type": "url", "label": {"es": "Enlace de contacto / tienda", "en": "Contact / store link"}}]},
    {"id": "comedy", "name": {"es": "Comedia", "en": "Comedy"}, "icon": "laugh", "hashtags": ["#comedia", "#humor", "#risas"], "fields": []},
    {"id": "pets", "name": {"es": "Mascotas", "en": "Pets"}, "icon": "paw-print", "hashtags": ["#mascotas", "#perros", "#gatos"], "fields": []},
    {"id": "general", "name": {"es": "General", "en": "General"}, "icon": "radio", "hashtags": ["#envivo", "#bruno"], "fields": []},
]
IDS = [c["id"] for c in CATEGORIES]
BY_ID = {c["id"]: c for c in CATEGORIES}
# Categorías heredadas de la versión anterior de B-Live → nuevas (los enlaces/IDs de lives no cambian).
LEGACY = {"gaming": "gamers", "fitness": "sports", "talk": "general", "art": "general", "technology": "education", "educacion": "education", "belleza": "beauty", "musica": "music", "deportes": "sports", "cocina": "cooking", "negocios": "business", "comedia": "comedy", "mascotas": "pets"}


def normalize(cat: Optional[str]) -> str:
    c = (cat or "general").strip().lower()
    c = LEGACY.get(c, c)
    return c if c in BY_ID else "general"


def catalog(lang: str = "es") -> list[dict]:
    lang = lang if lang in ("es", "en") else "es"
    return [{"id": c["id"], "name": c["name"][lang], "icon": c["icon"], "hashtags": c["hashtags"],
             "fields": [{**f, "label": f["label"][lang]} for f in c["fields"]]} for c in CATEGORIES]


def clean_meta(cat: str, meta: Optional[dict]) -> dict:
    """Solo conserva los campos definidos para la categoría, con tipos saneados y tamaños acotados."""
    out: dict = {}
    for f in BY_ID[normalize(cat)]["fields"]:
        v = (meta or {}).get(f["key"])
        if v in (None, "", [], False) and f["type"] != "bool":
            continue
        if f["type"] in ("text", "url", "textarea"):
            out[f["key"]] = str(v)[: 1000 if f["type"] == "textarea" else 300]
        elif f["type"] == "select":
            if str(v) in f["options"]:
                out[f["key"]] = str(v)
        elif f["type"] == "bool":
            out[f["key"]] = bool(v)
        elif f["type"] == "list":
            out[f["key"]] = [str(x)[:120] for x in (v if isinstance(v, list) else str(v).split("\n")) if str(x).strip()][:40]
        elif f["type"] == "links":
            items = v if isinstance(v, list) else []
            out[f["key"]] = [{"label": str((i or {}).get("label") or "")[:120], "url": str((i or {}).get("url") or "")[:500]} for i in items if isinstance(i, dict) and ((i.get("label") or i.get("url")))][:20]
    return out


def clean_hashtags(tags: Optional[Iterable[str]]) -> list[str]:
    out: list[str] = []
    for t in tags or []:
        t = str(t).strip().lstrip("#").replace(" ", "")
        if t and len(t) <= 40 and f"#{t.lower()}" not in out:
            out.append(f"#{t.lower()}")
    return out[:15]


# ───────────── Ranking por afinidad (v1) ─────────────
# Afinidad por categoría = señales explícitas del usuario, ponderadas de forma simple y transparente:
#   seguir a un creador que publica en la categoría  → +3 por live/serie de ese creador (tope 15 por creador)
#   haber visto un live / un capítulo de serie        → +2 por vista
#   haber dado like / regalo / seguir una serie        → +4 por like
# El resultado se normaliza a 0..1 por categoría. Se usa en rank_by_affinity.
W_FOLLOW, W_WATCH, W_LIKE = 3.0, 2.0, 4.0
EXPLORE_EVERY = 4  # cada 4 ítems rankeados se intercala 1 ítem de descubrimiento (otra categoría)


async def affinity_for_user(db, user_id: Optional[str]) -> dict[str, float]:
    if not user_id or db is None:
        return {}
    score: dict[str, float] = {}
    # 1) creadores seguidos → categorías de sus lives/series recientes
    followed = [f["following_id"] async for f in db.follows.find({"follower_id": user_id}, {"_id": 0, "following_id": 1}).limit(500)]
    if followed:
        async for lv in db.lives.find({"host_id": {"$in": followed}}, {"_id": 0, "category": 1, "host_id": 1}).sort("created_at", -1).limit(300):
            score[normalize(lv.get("category"))] = score.get(normalize(lv.get("category")), 0) + W_FOLLOW
        async for s in db.series.find({"user_id": {"$in": followed}}, {"_id": 0, "category": 1}).limit(300):
            score[normalize(s.get("category"))] = score.get(normalize(s.get("category")), 0) + W_FOLLOW
    # 2) historial: lives donde participó + capítulos de series vistos
    async for lv in db.lives.find({"participant_ids": user_id}, {"_id": 0, "category": 1}).sort("created_at", -1).limit(200):
        score[normalize(lv.get("category"))] = score.get(normalize(lv.get("category")), 0) + W_WATCH
    seen_posts = [w["post_id"] async for w in db.watch_history.find({"user_id": user_id}, {"_id": 0, "post_id": 1}).limit(300)]
    if seen_posts:
        async for s in db.series.find({"video_ids": {"$in": seen_posts}}, {"_id": 0, "category": 1}).limit(200):
            score[normalize(s.get("category"))] = score.get(normalize(s.get("category")), 0) + W_WATCH
    # 3) likes: series seguidas + regalos enviados en lives
    async for f in db.series_follows.find({"user_id": user_id}, {"_id": 0, "series_id": 1}).limit(200):
        s = await db.series.find_one({"id": f["series_id"]}, {"_id": 0, "category": 1})
        if s:
            score[normalize(s.get("category"))] = score.get(normalize(s.get("category")), 0) + W_LIKE
    async for g in db.live_gifts.find({"sender_id": user_id}, {"_id": 0, "live_id": 1}).limit(200):
        lv = await db.lives.find_one({"id": g["live_id"]}, {"_id": 0, "category": 1})
        if lv:
            score[normalize(lv.get("category"))] = score.get(normalize(lv.get("category")), 0) + W_LIKE
    top = max(score.values(), default=0)
    return {k: round(v / top, 3) for k, v in score.items()} if top else {}


def rank_by_affinity(items: list[dict], affinity: dict[str, float], key: str = "category") -> list[dict]:
    """Ordena por afinidad de categoría (desc) conservando el orden base dentro de cada nivel,
    e intercala 1 ítem de descubrimiento (afinidad 0) cada EXPLORE_EVERY ítems para que siempre aparezca algo nuevo.
    Sin afinidad (usuario nuevo/anónimo) devuelve el orden general tal cual."""
    if not affinity:
        return items
    scored = sorted(((affinity.get(normalize(it.get(key)), 0.0), i, it) for i, it in enumerate(items)), key=lambda x: (-x[0], x[1]))
    liked = [it for a, _, it in scored if a > 0]
    explore = [it for a, _, it in scored if a == 0]
    out: list[dict] = []
    while liked or explore:
        out.extend(liked[:EXPLORE_EVERY]); liked = liked[EXPLORE_EVERY:]
        if explore:
            out.append(explore.pop(0))
    return out
