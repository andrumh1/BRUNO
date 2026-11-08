"""Indexación de series en el buscador (compartida por routers/series.py y utils/search_sync.py)."""
from datetime import datetime, timezone

from utils.search_sync import get_engine
from utils.search_text import normalize, tokens


def _now():
    return datetime.now(timezone.utc)

def index_series(s: dict):
    doc = {"key": f"series:{s['id']}", "kind": "series", "ref_id": s["id"], "owner_id": s["user_id"], "title": s.get("title") or "", "title_norm": normalize(s.get("title")), "body_norm": normalize(s.get("description")),
           "tokens": tokens(f"{s.get('title') or ''} {s.get('description') or ''}"), "created_at": s.get("created_at") or _now(), "popularity": len(s.get("video_ids") or []) * 2, "meta": {"count": len(s.get("video_ids") or []), "cover": s.get("cover_url")}}
    return get_engine().upsert([doc])
