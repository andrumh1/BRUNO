"""Insignia de ranking semanal Octo: el top 3 la luce en perfil y lives durante la semana siguiente."""
from datetime import datetime, timedelta, timezone
from typing import Optional

from utils.database import db

LABELS = {1: "#1 semanal", 2: "#2 semanal", 3: "#3 semanal"}


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _alive(badge: Optional[dict]) -> Optional[dict]:
    if not badge or not badge.get("until"):
        return None
    try:
        until = datetime.fromisoformat(badge["until"])
    except ValueError:
        return None
    return badge if until > _now() else None


async def award(week: str, week_end: datetime, winners: list) -> int:
    """Se llama al cerrar la semana: la insignia dura hasta el cierre de la semana siguiente."""
    until = (week_end + timedelta(days=7)).isoformat()
    n = 0
    for w in winners:
        rank = int(w.get("rank") or 0)
        if rank < 1 or rank > 3:
            continue
        badge = {"week": week, "rank": rank, "label": LABELS[rank], "since": week_end.isoformat(), "until": until}
        await db.user_profiles.update_one({"user_id": w["id"]}, {"$set": {"ranking_badge": badge}}, upsert=True)
        n += 1
    return n


async def badge_for(user_id: str) -> Optional[dict]:
    p = await db.user_profiles.find_one({"user_id": user_id}, {"_id": 0, "ranking_badge": 1})
    return _alive((p or {}).get("ranking_badge"))


async def badges_for(user_ids: list) -> dict:
    ids = list({i for i in user_ids if i})
    if not ids:
        return {}
    out = {}
    async for p in db.user_profiles.find({"user_id": {"$in": ids}, "ranking_badge": {"$ne": None}}, {"_id": 0, "user_id": 1, "ranking_badge": 1}):
        b = _alive(p.get("ranking_badge"))
        if b:
            out[p["user_id"]] = b
    return out
