"""Octo Coins · tareas programadas y ranking semanal.

- Ranking semanal de creadores por Octo RECIBIDO (semana ISO, lunes 00:00 UTC → domingo 23:59 UTC). Dos tablas: «all» (regalos + Plata por likes/comentarios/guardados
  + Bronce por views; todo 1:1) y «gifts» (solo regalos recibidos, en cualquier Octo). Al cerrar la semana el top 3 de la tabla configurada recibe un premio en Plata
  (idempotente por semana y puesto; queda en el historial y se notifica).
- Recordatorios de racha: a las horas UTC configuradas, aviso (campana + push) a quien tiene racha activa y aún no interactuó hoy; uno por usuario, día y hora.
Se ejecutan desde el cron horario existente (poll-reminders → hourly()) y pueden forzarse desde admin.
"""
import logging
import uuid
from datetime import datetime, timezone, timedelta
from typing import Optional

from pymongo import ASCENDING
from pymongo.errors import DuplicateKeyError

from utils.database import db
from services.financial import now_iso
from services import octo as O

logger = logging.getLogger(__name__)
CREATOR_EVENTS = ("like_received", "comment_received", "save_received", "view_received")


async def ensure_indexes():
    await db.octo_notified.create_index([("key", ASCENDING)], unique=True, name="octo_notified_key")
    await db.octo_weekly_results.create_index([("week", ASCENDING), ("board", ASCENDING)], unique=True, name="octo_week_board")
    await db.octo_weekly_placements.create_index([("user_id", ASCENDING), ("week", ASCENDING)], unique=True, name="octo_place_user_week")
    try:
        await backfill_placements()
    except Exception as e:  # noqa: BLE001
        logger.warning(f"placements backfill: {e}")


# ───────────────────────── semanas ─────────────────────────
def week_key(dt: Optional[datetime] = None) -> str:
    dt = dt or datetime.now(timezone.utc)
    y, w, _ = dt.isocalendar()
    return f"{y}-W{w:02d}"


def week_range(key: str) -> tuple:
    y, w = key.split("-W")
    start = datetime.fromisocalendar(int(y), int(w), 1).replace(tzinfo=timezone.utc)
    return start, start + timedelta(days=7)


def previous_week_key(dt: Optional[datetime] = None) -> str:
    return week_key((dt or datetime.now(timezone.utc)) - timedelta(days=7))


async def _profiles(ids: list) -> dict:
    users = {u["id"]: u async for u in db.users.find({"id": {"$in": ids}}, {"_id": 0, "id": 1, "username": 1, "name": 1})}
    profs = {p["user_id"]: p async for p in db.user_profiles.find({"user_id": {"$in": ids}}, {"_id": 0, "user_id": 1, "avatar_url": 1, "display_name": 1})}
    return {i: {"id": i, "username": (users.get(i) or {}).get("username"), "name": (profs.get(i) or {}).get("display_name") or (users.get(i) or {}).get("name"), "avatar_url": (profs.get(i) or {}).get("avatar_url")} for i in ids}


async def leaderboard(board: str = "all", week: Optional[str] = None, limit: int = 10, viewer_id: Optional[str] = None, with_all: bool = False) -> dict:
    """Suma por creador del Octo recibido en la semana (1:1 entre Oro/Plata/Bronce). Excluye la plataforma y cuentas de prueba."""
    cfg = await O.get_config()
    wk = week or week_key()
    start, end = week_range(wk)
    s_iso, e_iso = start.isoformat(), end.isoformat()
    kinds = ["gift_received"]
    match_mov = {"created_at": {"$gte": s_iso, "$lt": e_iso}, "amount": {"$gt": 0}, "user_id": {"$ne": O.PLATFORM}, "status": {"$ne": "pending"}}
    if board == "gifts":
        match_mov["kind"] = {"$in": kinds}
    else:
        match_mov["$or"] = [{"kind": {"$in": kinds}}, {"kind": "earn", "event": {"$in": list(CREATOR_EVENTS)}}]
    totals: dict = {}
    async for r in db.octo_movements.aggregate([{"$match": match_mov}, {"$group": {"_id": "$user_id", "s": {"$sum": "$amount"}, "n": {"$sum": 1}}}]):
        totals[r["_id"]] = totals.get(r["_id"], 0) + int(r["s"])
    # regalos pagados en Oro: el ingreso del creador va al libro de dinero (neto tras el 30 %)
    async for r in db.ledger.aggregate([{"$match": {"source": "gift", "created_at": {"$gte": s_iso, "$lt": e_iso}, "net_minor": {"$gt": 0}}}, {"$group": {"_id": "$user_id", "s": {"$sum": "$net_minor"}}}]):
        totals[r["_id"]] = totals.get(r["_id"], 0) + int(r["s"])
    test_ids = {u["id"] async for u in db.users.find({"is_test_account": True}, {"_id": 0, "id": 1})}
    ranked = sorted(((uid, sc) for uid, sc in totals.items() if sc > 0 and uid not in test_ids), key=lambda x: (-x[1], x[0]))
    top = ranked[:limit]
    profs = await _profiles([u for u, _ in top] + ([viewer_id] if viewer_id else []))
    prizes = list(cfg["weekly_ranking"].get("prizes") or [])
    items = [{"rank": i + 1, "score": sc, "prize": (prizes[i] if i < len(prizes) and board == cfg["weekly_ranking"].get("board", "all") else 0), **profs.get(uid, {"id": uid})} for i, (uid, sc) in enumerate(top)]
    me = None
    if viewer_id:
        pos = next((i + 1 for i, (uid, _) in enumerate(ranked) if uid == viewer_id), None)
        me = {"rank": pos, "score": totals.get(viewer_id, 0), "in_test_account": viewer_id in test_ids, **profs.get(viewer_id, {})}
    now = datetime.now(timezone.utc)
    return {"week": wk, "board": board, "starts_at": s_iso, "ends_at": e_iso, "is_current": start <= now < end, "seconds_to_close": max(0, int((end - now).total_seconds())) if start <= now < end else 0,
            "items": items, "me": me, "participants": len(ranked), "prizes": prizes, "prize_board": cfg["weekly_ranking"].get("board", "all"), "prize_currency": cfg["weekly_ranking"].get("currency", "B"),
            "enabled": bool(cfg["weekly_ranking"].get("enabled", True)), "unit": cfg["unit"], "short": cfg["short"], **({"all_ranked": ranked} if with_all else {})}


async def close_week(week: Optional[str] = None, force: bool = False) -> dict:
    """Cierra la semana indicada (por defecto la anterior): premia al top 3 de la tabla configurada. Idempotente: una sola vez por semana."""
    cfg = await O.get_config()
    wr = cfg["weekly_ranking"]
    wk = week or previous_week_key()
    start, end = week_range(wk)
    if datetime.now(timezone.utc) < end and not force:
        return {"week": wk, "closed": False, "reason": "week_open"}
    existing = await db.octo_weekly_results.find_one({"week": wk, "board": wr.get("board", "all")}, {"_id": 0})
    if existing:
        return {"week": wk, "closed": True, "duplicate": True, "result": existing}
    board = await leaderboard(wr.get("board", "all"), wk, limit=10, with_all=True)
    all_ranked = board.pop("all_ranked", [])
    prizes, cur = list(wr.get("prizes") or []), wr.get("currency", "B")
    winners = []
    for it in board["items"][: len(prizes)]:
        prize = int(prizes[it["rank"] - 1])
        if prize <= 0 or not wr.get("enabled", True):
            continue
        from services import octo_goals as OG  # noqa: PLC0415
        if not await OG.is_active(it["id"], cfg):
            winners.append({**it, "prize": prize, "credited": False, "reason": "octo_inactive"})
            continue
        ok = await O.credit(it["id"], cur, prize, idem=f"weekly_prize:{wk}:{it['rank']}", kind="earn", event="weekly_prize", ref={"week": wk, "rank": it["rank"], "score": it["score"], "board": board["board"]},
                            note=f"Premio ranking semanal {wk} · puesto {it['rank']}")
        winners.append({**it, "prize": prize, "credited": ok})
        if ok:
            await _notify(it["id"], "octo_ranking", f"¡Quedaste #{it['rank']} en el ranking semanal! Recibiste {O.fmt(prize, cur, cfg)} de premio.", "/ranking", {"week": wk, "rank": it["rank"]})
    doc = {"id": str(uuid.uuid4()), "week": wk, "board": board["board"], "starts_at": board["starts_at"], "ends_at": board["ends_at"], "top": board["items"], "winners": winners, "participants": board["participants"], "closed_at": now_iso()}
    try:
        await db.octo_weekly_results.insert_one(dict(doc))
    except DuplicateKeyError:
        return {"week": wk, "closed": True, "duplicate": True}
    await _store_placements(wk, board["board"], all_ranked, prizes, winners)
    try:
        from services import ranking_badge
        await ranking_badge.award(wk, end, [w for w in winners if w.get("credited")])
    except Exception as e:  # noqa: BLE001
        logger.warning(f"ranking badge award failed {wk}: {e}")
    return {"week": wk, "closed": True, "winners": winners, "participants": board["participants"]}


async def _store_placements(wk: str, board: str, ranked: list, prizes: list, winners: list) -> int:
    """Puesto de CADA creador con Octo esa semana (no solo el top 10): alimenta el historial del perfil. Idempotente por semana."""
    if await db.octo_weekly_placements.find_one({"week": wk}, {"_id": 0, "week": 1}):
        return 0
    credited = {w["id"] for w in winners if w.get("credited")}
    docs = [{"week": wk, "board": board, "user_id": uid, "rank": i + 1, "score": int(sc), "participants": len(ranked),
             "prize": int(prizes[i]) if i < len(prizes) and uid in credited else 0, "created_at": now_iso()} for i, (uid, sc) in enumerate(ranked)]
    if docs:
        await db.octo_weekly_placements.insert_many(docs)
    return len(docs)


async def backfill_placements() -> int:
    """Semanas ya cerradas antes de existir el historial: recalcula sus puestos una sola vez (arranque del servidor)."""
    n = 0
    async for res in db.octo_weekly_results.find({}, {"_id": 0, "week": 1, "board": 1, "winners": 1}):
        if await db.octo_weekly_placements.find_one({"week": res["week"]}, {"_id": 0, "week": 1}):
            continue
        cfg = await O.get_config()
        board = await leaderboard(res.get("board", "all"), res["week"], limit=1, with_all=True)
        n += await _store_placements(res["week"], res.get("board", "all"), board.get("all_ranked", []), list(cfg["weekly_ranking"].get("prizes") or []), res.get("winners") or [])
    return n


async def user_history(user_id: str, limit: int = 8) -> list:
    cur = db.octo_weekly_placements.find({"user_id": user_id}, {"_id": 0, "week": 1, "rank": 1, "score": 1, "participants": 1, "prize": 1}).sort("week", -1).limit(limit)
    return [i async for i in cur]


async def results_history(limit: int = 8) -> list:
    return await db.octo_weekly_results.find({}, {"_id": 0}).sort("week", -1).limit(limit).to_list(limit)


# ───────────────────────── recordatorios de racha ─────────────────────────
async def _notify(user_id: str, ntype: str, message: str, url: str, data: Optional[dict] = None, title: Optional[str] = None):
    try:
        from utils.notification_realtime import emit_notification_ws  # noqa: PLC0415
        doc = {"id": str(uuid.uuid4()), "user_id": user_id, "actor_id": None, "type": ntype, "target_id": (data or {}).get("week") or O._day(), "target_type": "octo", "url": url, "message": message, "is_read": False, "created_at": now_iso()}
        await db.notifications.insert_one(dict(doc))
        await emit_notification_ws(doc)
    except Exception as e:  # noqa: BLE001
        logger.warning(f"octo notify (in-app) failed: {e}")
    try:
        from routers.notifications import notify_user  # noqa: PLC0415
        await notify_user(user_id=user_id, notification_type=ntype, title=title or "Octo", body=message, data=data or {}, url=url)
    except Exception as e:  # noqa: BLE001
        logger.warning(f"octo notify (push) failed: {e}")


async def streak_reminders(hour: Optional[int] = None, force: bool = False) -> dict:
    """Aviso a quien tiene racha activa (ayer sí, hoy todavía no). Uno por usuario, día y hora; solo en las horas UTC configuradas salvo `force`."""
    cfg = await O.get_config()
    sr = cfg["streak_reminders"]
    now = datetime.now(timezone.utc)
    h = now.hour if hour is None else int(hour)
    if not sr.get("enabled", True) or (not force and h not in [int(x) for x in sr.get("hours_utc", [])]):
        return {"hour": h, "sent": 0, "skipped": "not_scheduled"}
    today, yday = O._day(), O._yesterday()
    mins_left = (24 - h) * 60 - now.minute if hour is None else (24 - h) * 60
    hours_left = max(1, round(mins_left / 60))
    sent, already = 0, 0
    async for st in db.octo_streaks.find({"last_day": yday, "current": {"$gte": 1}}, {"_id": 0, "user_id": 1, "current": 1}):
        key = f"streak_reminder:{st['user_id']}:{today}:{h}"
        try:
            await db.octo_notified.insert_one({"key": key, "user_id": st["user_id"], "day": today, "hour": h, "at": now_iso()})
        except DuplicateKeyError:
            already += 1
            continue
        days = int(st["current"])
        nxt = O.streak_bonus(days + 1, cfg)
        unit = O.unit((cfg["earn"].get("streak") or {}).get("currency", "B"), cfg)
        last_call = h == max(int(x) for x in sr.get("hours_utc", [h]))
        msg = (f"Última llamada: tu racha de {days} {'día' if days == 1 else 'días'} se pierde en ~{hours_left} h. " if last_call else f"Tu racha de {days} {'día' if days == 1 else 'días'} está en juego: quedan ~{hours_left} h. ") + \
              (f"Interactúa hoy y mañana ganas +{nxt} {unit}." if nxt > 0 else "Interactúa hoy para mantenerla.")
        await _notify(st["user_id"], "octo_streak", msg, "/octo", {"days": days, "hour": h}, title="Tu racha Octo")
        sent += 1
    return {"hour": h, "sent": sent, "already": already}


async def hourly() -> dict:
    """Entrada del cron horario: recordatorios de racha (si toca) + cierre de la semana anterior (si aún no se cerró)."""
    out = {}
    try:
        out["streak_reminders"] = await streak_reminders()
    except Exception as e:  # noqa: BLE001
        logger.error(f"octo hourly streak_reminders: {e}"); out["streak_reminders"] = {"error": str(e)}
    try:
        out["weekly_close"] = await close_week()
    except Exception as e:  # noqa: BLE001
        logger.error(f"octo hourly close_week: {e}"); out["weekly_close"] = {"error": str(e)}
    logger.info(f"octo hourly: {out}")
    return out
