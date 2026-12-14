"""Activación de Octo + metas diarias.

Activación: para comprar, recibir o ganar Octo la persona confirma su cuenta bancaria (cuenta de cobros conectada con transferencias o pagos
habilitados). Desde ese momento todo lo que haga genera Octo. Antes de activarla sus acciones cuentan para las metas del día, pero no se acreditan.
Lo ya ganado o comprado antes de esta regla se puede seguir gastando; nada se borra.

Metas diarias: cada día (UTC) hay metas con premio propio; al cumplir todas se paga un bono que sube con los días seguidos completando todas
("y así sucesivamente"), hasta un máximo. Todo es idempotente (una vez por usuario, día y meta) y configurable desde /admin/octo (claves
`activation` y `daily_goals` de la configuración Octo).
"""
from datetime import datetime, timezone, timedelta
from typing import Optional

from utils.database import db

# Se fusionan dentro de OCTO_DEFAULTS (services/octo.py)
ACTIVATION_DEFAULTS = {"required": True}
GOALS_DEFAULTS = {
    "enabled": True,
    "goals": [
        {"id": "active", "label": "Entra y mantén tu racha", "event": "_active", "target": 1, "currency": "B", "amount": 2},
        {"id": "watch", "label": "Mira 10 videos completos", "event": "view_watched", "target": 10, "currency": "C", "amount": 10},
        {"id": "upload", "label": "Publica un video o reel", "event": "video_upload", "target": 1, "currency": "B", "amount": 5},
        {"id": "likes", "label": "Recibe 10 likes", "event": "like_received", "target": 10, "currency": "B", "amount": 5},
        {"id": "share", "label": "Comparte 2 productos", "event": "product_share", "target": 2, "currency": "B", "amount": 3},
    ],
    # Bono por cumplir TODAS las metas del día: base el primer día y +step por cada día seguido, hasta max
    "all_bonus": {"currency": "B", "base": 10, "step": 5, "max": 50},
}


def _day() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def _yesterday() -> str:
    return (datetime.now(timezone.utc) - timedelta(days=1)).strftime("%Y-%m-%d")


async def is_active(user_id: str, cfg: Optional[dict] = None) -> bool:
    """Octo activados = cuenta bancaria confirmada (cuenta de cobros con transferencias o pagos habilitados) o regla desactivada desde admin."""
    if not user_id:
        return False
    from services import octo as O  # noqa: PLC0415
    if user_id == O.PLATFORM:
        return True
    cfg = cfg or await O.get_config()
    if not (cfg.get("activation") or {}).get("required", True):
        return True
    acct = await db.connected_accounts.find_one({"user_id": user_id}, {"_id": 0, "transfers_active": 1, "payouts_enabled": 1})
    return bool(acct and (acct.get("transfers_active") or acct.get("payouts_enabled")))


async def is_bank_verified(user_id: str) -> bool:
    """Cuenta bancaria confirmada (independiente de la regla de Octo): una sola confirmación que activa muchas cosas en BRUNO."""
    acct = await db.connected_accounts.find_one({"user_id": user_id}, {"_id": 0, "transfers_active": 1, "payouts_enabled": 1})
    return bool(acct and (acct.get("transfers_active") or acct.get("payouts_enabled")))


# Lo que activa la confirmación de la cuenta bancaria (una sola vez)
UNLOCKS = [
    {"id": "octo", "label": "Comprar, recibir y ganar Octo", "url": "/octo"},
    {"id": "goals", "label": "Metas diarias que pagan Octo", "url": "/octo"},
    {"id": "gifts", "label": "Recibir regalos en tus lives", "url": "/lives/start"},
    {"id": "sales", "label": "Vender en el B-Mall y cobrar directo a tu banco", "url": "/mall/my-stores"},
    {"id": "store", "label": "Tienda confirmada al instante en el B-Mall", "url": "/mall/my-stores"},
    {"id": "tickets", "label": "Cobrar entradas de lives y eventos", "url": "/earnings"},
    {"id": "payouts", "label": "Retirar tus ganancias", "url": "/earnings"},
]


async def activation_status(user_id: str, cfg: Optional[dict] = None) -> dict:
    from services import octo as O  # noqa: PLC0415
    cfg = cfg or await O.get_config()
    acct = await db.connected_accounts.find_one({"user_id": user_id}, {"_id": 0, "account_id": 1, "transfers_active": 1, "payouts_enabled": 1}) or {}
    active = await is_active(user_id, cfg)
    return {"active": active, "required": bool((cfg.get("activation") or {}).get("required", True)), "bank_started": bool(acct.get("account_id")),
            "action_url": "/earnings", "message": None if active else "Confirma tu cuenta bancaria para comprar, recibir y ganar Octo.",
            "bank_verified": await is_bank_verified(user_id), "unlocks": [dict(u) for u in UNLOCKS]}


class OctoInactive(Exception):
    """La persona aún no confirmó su cuenta bancaria (Octo sin activar)."""
    def __init__(self, user_id: str, who: str = "self"):
        msg = "Confirma tu cuenta bancaria para activar tus Octo" if who == "self" else "Esta persona aún no activó sus Octo (falta confirmar su cuenta bancaria)"
        super().__init__(msg)
        self.user_id, self.who = user_id, who


def inactive_detail(e: "OctoInactive") -> dict:
    return {"code": "octo_inactive" if e.who == "self" else "octo_recipient_inactive", "message": str(e), "action_url": "/earnings" if e.who == "self" else None}


async def require_active(user_id: str, who: str = "self"):
    if not await is_active(user_id):
        raise OctoInactive(user_id, who)


def _bonus(days: int, b: dict) -> int:
    return int(min(int(b.get("max", 50)), int(b.get("base", 10)) + int(b.get("step", 5)) * max(0, days - 1)))


async def _progress(user_id: str, goal: dict, today: str) -> int:
    if goal["event"] == "_active":
        st = await db.octo_streaks.find_one({"user_id": user_id}, {"_id": 0, "last_day": 1})
        return 1 if (st or {}).get("last_day") == today else 0
    # cuentan todas las acciones del día por esa vía (también las que no se acreditaron por tope o por Octo sin activar)
    return int(await db.octo_movements.count_documents({"user_id": user_id, "event": goal["event"], "day": today, "kind": "earn"}))


async def _goal_days(user_id: str) -> dict:
    return await db.octo_goal_streaks.find_one({"user_id": user_id}, {"_id": 0}) or {}


async def evaluate(user_id: str, cfg: Optional[dict] = None) -> list:
    """Revisa las metas de hoy y acredita (una sola vez) las cumplidas y el bono de todas. Devuelve lo acreditado ahora."""
    from services import octo as O  # noqa: PLC0415
    if not user_id or user_id == O.PLATFORM:
        return []
    cfg = cfg or await O.get_config()
    g = cfg.get("daily_goals") or {}
    if not g.get("enabled", True) or not await is_active(user_id, cfg):
        return []
    today, paid = _day(), []
    goals = g.get("goals") or []
    done_all = bool(goals)
    for goal in goals:
        if await _progress(user_id, goal, today) < int(goal.get("target") or 1):
            done_all = False
            continue
        if await O.credit(user_id, goal.get("currency", "B"), int(goal.get("amount") or 0), idem=f"goal:{user_id}:{today}:{goal['id']}", kind="daily_goal",
                          ref={"goal": goal["id"], "day": today}, note=f"Meta diaria: {goal.get('label') or goal['id']}", event="daily_goal"):
            paid.append({"goal": goal["id"], "currency": goal.get("currency", "B"), "amount": int(goal.get("amount") or 0)})
    if done_all:
        st = await _goal_days(user_id)
        if st.get("last_day") != today:
            days = int(st.get("current") or 0) + 1 if st.get("last_day") == _yesterday() else 1
            r = await db.octo_goal_streaks.update_one({"user_id": user_id, "last_day": {"$ne": today}},
                                                      {"$set": {"user_id": user_id, "last_day": today, "current": days}, "$max": {"best": days}}, upsert=False)
            if not r.matched_count:
                if st:
                    days = None  # otra petición ya lo marcó hoy
                else:
                    try:
                        await db.octo_goal_streaks.insert_one({"user_id": user_id, "last_day": today, "current": 1, "best": 1})
                        days = 1
                    except Exception:  # noqa: BLE001 — carrera: ya existe
                        days = None
            if days:
                b = g.get("all_bonus") or {}
                amt = _bonus(days, b)
                if amt > 0 and await O.credit(user_id, b.get("currency", "B"), amt, idem=f"goal_all:{user_id}:{today}", kind="daily_goal",
                                              ref={"goal": "all", "day": today, "days": days}, note=f"Todas las metas del día · {days} día(s) seguidos", event="daily_goal_all"):
                    paid.append({"goal": "all", "currency": b.get("currency", "B"), "amount": amt, "days": days})
    return paid


async def status(user_id: str, cfg: Optional[dict] = None) -> dict:
    from services import octo as O  # noqa: PLC0415
    cfg = cfg or await O.get_config()
    g = cfg.get("daily_goals") or {}
    today = _day()
    active = await is_active(user_id, cfg)
    items = []
    for goal in g.get("goals") or []:
        prog = await _progress(user_id, goal, today)
        target = int(goal.get("target") or 1)
        mv = await db.octo_movements.find_one({"idem": f"goal:{user_id}:{today}:{goal['id']}"}, {"_id": 0, "amount": 1})
        items.append({"id": goal["id"], "label": goal.get("label"), "progress": min(prog, target), "target": target, "done": prog >= target,
                      "paid": bool(mv), "currency": goal.get("currency", "B"), "amount": int(goal.get("amount") or 0)})
    st = await _goal_days(user_id)
    streak = int(st.get("current") or 0) if st.get("last_day") in (today, _yesterday()) else 0
    today_all = st.get("last_day") == today
    b = g.get("all_bonus") or {}
    return {"enabled": bool(g.get("enabled", True)), "active": active, "unlocks": [dict(u) for u in UNLOCKS], "day": today, "day_reset": "00:00 UTC", "goals": items,
            "all_done": bool(items) and all(i["done"] for i in items), "all_streak": streak, "all_paid_today": today_all,
            "all_bonus": {"currency": b.get("currency", "B"), "today": _bonus(streak if today_all else streak + 1, b), "max": int(b.get("max", 50))}}


async def ensure_indexes():
    await db.octo_goal_streaks.create_index("user_id", unique=True, name="octo_goal_streak_user")
