"""Banca Octo: analítica, extractos, resumen fiscal y solicitudes de pago (pedir / aceptar Octo).

Todo lo de lectura se calcula sobre el MISMO historial que ya ve el usuario (services.octo.history), así los números
siempre cuadran con «Movimientos». Las solicitudes NO mueven dinero por su cuenta: al aceptarlas se ejecuta la
transferencia normal (mismas validaciones, topes, guardia antifraude, confirmación con contraseña e idempotencia).
"""
import logging
import uuid
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field

from models.user import User
from routers.sso import user_native_or_sso
from services import octo as O
from services import octo_guard as G
from services.financial import now_iso
from utils.database import db

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/octo/bank", tags=["octo-bank"])

HISTORY_CAP = 3000  # movimientos que se analizan (los más recientes)
REQUEST_TTL_DAYS = 7
MAX_OPEN_REQUESTS = 20

# categorías de la analítica (como un banco: ingresos, gastos, transferencias…)
CATEGORY_LABEL = {
    "income": "Ganancias", "rewards": "Premios y metas", "gifts_in": "Regalos recibidos", "gifts_out": "Regalos enviados",
    "transfers_in": "Transferencias recibidas", "transfers_out": "Transferencias enviadas", "topup": "Recargas de Oro",
    "shopping": "Compras en BRUNO", "refunds": "Reembolsos", "withdrawals": "Retiros a banco", "fees": "Comisiones", "other": "Otros",
}


def _category(kind: str, amount: int) -> str:
    k = kind or ""
    if k == "transfer_in":
        return "transfers_in"
    if k == "transfer_out":
        return "transfers_out"
    if k == "gift_received" or k == "earn_gift":
        return "gifts_in"
    if k in ("gift_sent",):
        return "gifts_out"
    if k in ("gift_fee", "earn_withdrawal_fee"):
        return "fees"
    if k in ("daily_goal", "points_level", "competition_prize"):
        return "rewards"
    if k == "purchase":
        return "topup"
    if k == "withdrawal":
        return "withdrawals"
    if k in ("marketplace_refund", "marketplace_discount_release", "earn_refund"):
        return "refunds"
    if k.startswith("marketplace") or k in ("template", "premium_template"):
        return "shopping"
    if k == "earn" or k.startswith("earn_"):
        return "income" if amount >= 0 else "fees"
    return "other"


def _parse(ts: str) -> datetime:
    try:
        d = datetime.fromisoformat(str(ts).replace("Z", "+00:00"))
        return d if d.tzinfo else d.replace(tzinfo=timezone.utc)
    except (TypeError, ValueError):
        return datetime(1970, 1, 1, tzinfo=timezone.utc)


def _counterpart(h: dict, me: str) -> Optional[str]:
    ref = h.get("ref") or {}
    if h.get("kind") == "transfer_out":
        return ref.get("to_username")
    if h.get("kind") == "transfer_in":
        return ref.get("from_username")
    return None


async def _rows(user: User) -> list:
    rows = await O.history(user.id, limit=HISTORY_CAP)
    for r in rows:
        r["_at"] = _parse(r.get("created_at"))
    return rows


async def _current(user_id: str) -> dict:
    b = await O.balances(user_id)
    return {c: int((b.get(c) or {}).get("amount") or 0) for c in O.CURRENCIES}


def _clean(h: dict) -> dict:
    return {k: v for k, v in h.items() if k != "_at"}


@router.get("/summary")
async def summary(days: int = Query(30, ge=7, le=366), current_user: User = Depends(user_native_or_sso)):
    """Analítica del periodo: entradas/salidas por moneda, saldo día a día, categorías y con quién más mueves Octo."""
    now = datetime.now(timezone.utc)
    since = (now - timedelta(days=days - 1)).replace(hour=0, minute=0, second=0, microsecond=0)
    rows = await _rows(current_user)
    bal = await _current(current_user.id)
    per = {c: {"in": 0, "out": 0, "net": 0, "count": 0} for c in O.CURRENCIES}
    prev = {c: {"in": 0, "out": 0} for c in O.CURRENCIES}  # periodo anterior del mismo largo (para «vs. antes»)
    prev_since = since - timedelta(days=days)
    daily = {c: defaultdict(lambda: [0, 0]) for c in O.CURRENCIES}
    cats = {c: defaultdict(lambda: [0, 0]) for c in O.CURRENCIES}
    people = {}
    after = {c: defaultdict(int) for c in O.CURRENCIES}  # neto por día (todo el historial cargado) para reconstruir el saldo
    for h in rows:
        cur = h.get("currency")
        if cur not in per:
            continue
        amt = int(h.get("amount") or 0)
        day = h["_at"].date().isoformat()
        if h.get("status") not in ("pending",):  # lo «en espera» no está en el saldo disponible
            after[cur][day] += amt
        if h["_at"] >= since:
            p = per[cur]
            p["count"] += 1
            if amt >= 0:
                p["in"] += amt
                daily[cur][day][0] += amt
            else:
                p["out"] += -amt
                daily[cur][day][1] += -amt
            p["net"] += amt
            ck = _category(h.get("kind"), amt)
            cats[cur][ck][0] += amt
            cats[cur][ck][1] += 1
            who = _counterpart(h, current_user.id)
            if who:
                k = (who, cur)
                e = people.setdefault(k, {"username": who, "currency": cur, "sent": 0, "received": 0, "count": 0, "last_at": h.get("created_at")})
                e["count"] += 1
                if amt < 0:
                    e["sent"] += -amt
                else:
                    e["received"] += amt
        elif h["_at"] >= prev_since:
            if amt >= 0:
                prev[cur]["in"] += amt
            else:
                prev[cur]["out"] += -amt
    series = {}
    for c in O.CURRENCIES:
        pts, running = [], bal[c]
        # saldo al final de cada día: saldo actual menos lo movido después de ese día
        day_list = [(now - timedelta(days=i)).date() for i in range(days)]
        for d in day_list:  # de hoy hacia atrás
            ds = d.isoformat()
            i_, o_ = daily[c].get(ds, (0, 0))
            pts.append({"date": ds, "in": i_, "out": o_, "balance": running})
            running -= after[c].get(ds, 0)
        series[c] = list(reversed(pts))
    categories = {c: sorted([{"key": k, "label": CATEGORY_LABEL.get(k, k), "amount": v[0], "count": v[1]} for k, v in cats[c].items()], key=lambda x: -abs(x["amount"])) for c in O.CURRENCIES}
    top = sorted(people.values(), key=lambda e: -(e["sent"] + e["received"]))[:8]
    return {"days": days, "since": since.isoformat(), "balances": bal, "totals": per, "previous": prev, "series": series, "categories": categories,
            "counterparts": top, "analyzed": len(rows), "truncated": len(rows) >= HISTORY_CAP}


@router.get("/contacts")
async def contacts(current_user: User = Depends(user_native_or_sso)):
    """Personas con las que transferiste hace poco (para enviar o pedir con un toque)."""
    seen, out = set(), []
    async for m in db.octo_movements.find({"user_id": current_user.id, "kind": {"$in": ["transfer_out", "transfer_in"]}, "status": {"$nin": ["pending", "voided"]}},
                                          {"_id": 0, "kind": 1, "ref": 1, "created_at": 1}).sort("created_at", -1).limit(200):
        who = _counterpart(m, current_user.id)
        if who and who not in seen:
            seen.add(who)
            out.append(who)
        if len(out) >= 12:
            break
    users = {u["username"]: u async for u in db.users.find({"username": {"$in": out}}, {"_id": 0, "username": 1, "name": 1, "avatar_url": 1, "profile_picture": 1})}
    return {"contacts": [{"username": u, "name": (users.get(u) or {}).get("name") or u, "avatar": (users.get(u) or {}).get("avatar_url") or (users.get(u) or {}).get("profile_picture") or ""} for u in out]}


def _month_bounds(month: str):
    try:
        y, m = (int(x) for x in month.split("-"))
        start = datetime(y, m, 1, tzinfo=timezone.utc)
    except (ValueError, TypeError):
        raise HTTPException(status_code=400, detail="Mes no válido (usa AAAA-MM)")
    end = datetime(y + (m == 12), 1 if m == 12 else m + 1, 1, tzinfo=timezone.utc)
    return start, end


@router.get("/statement")
async def statement(month: Optional[str] = None, current_user: User = Depends(user_native_or_sso)):
    """Extracto mensual: saldo inicial, movimientos y saldo final por moneda (como el extracto de un banco)."""
    now = datetime.now(timezone.utc)
    month = month or now.strftime("%Y-%m")
    start, end = _month_bounds(month)
    rows = await _rows(current_user)
    bal = await _current(current_user.id)
    after_end = {c: 0 for c in O.CURRENCIES}
    inside = []
    tot = {c: {"in": 0, "out": 0} for c in O.CURRENCIES}
    months = set()
    for h in rows:
        cur = h.get("currency")
        if cur not in bal:
            continue
        months.add(h["_at"].strftime("%Y-%m"))
        amt = int(h.get("amount") or 0)
        settled = h.get("status") != "pending"
        if h["_at"] >= end:
            if settled:
                after_end[cur] += amt
        elif h["_at"] >= start:
            inside.append(h)
            if amt >= 0:
                tot[cur]["in"] += amt
            else:
                tot[cur]["out"] += -amt
    closing = {c: bal[c] - after_end[c] for c in O.CURRENCIES}
    net_in = {c: 0 for c in O.CURRENCIES}
    for h in inside:
        if h.get("status") != "pending":
            net_in[h["currency"]] += int(h.get("amount") or 0)
    opening = {c: closing[c] - net_in[c] for c in O.CURRENCIES}
    months.add(now.strftime("%Y-%m"))
    return {"month": month, "opening": opening, "closing": closing, "totals": tot, "movements": [{**_clean(h), "category": _category(h.get("kind"), int(h.get("amount") or 0))} for h in inside],
            "months": sorted(months, reverse=True)[:36], "username": getattr(current_user, "username", None), "generated_at": now_iso()}


TAX_INCOME = {"income", "gifts_in", "rewards"}


@router.get("/tax")
async def tax_summary(year: Optional[int] = None, current_user: User = Depends(user_native_or_sso)):
    """Resumen anual de Octo Oro (dinero real) para preparar tu declaración: ingresos por fuente y por mes, retiros y comisiones.
    Es informativo: BRUNO no calcula ni presenta impuestos por ti."""
    now = datetime.now(timezone.utc)
    year = year or now.year
    rows = await _rows(current_user)
    years = sorted({h["_at"].year for h in rows} | {now.year}, reverse=True)
    by_src = defaultdict(int)
    monthly = [{"month": f"{year}-{m:02d}", "income": 0, "withdrawn": 0} for m in range(1, 13)]
    t = {"income": 0, "withdrawn": 0, "fees": 0, "topups": 0, "spent": 0, "transfers_in": 0, "transfers_out": 0, "refunds": 0}
    for h in rows:
        if h.get("currency") != "A" or h["_at"].year != year:
            continue
        amt = int(h.get("amount") or 0)
        cat = _category(h.get("kind"), amt)
        mi = h["_at"].month - 1
        if cat in TAX_INCOME and amt > 0:
            t["income"] += amt
            monthly[mi]["income"] += amt
            by_src[(h.get("concept") or "").split(" · ")[0] or CATEGORY_LABEL[cat]] += amt
        elif cat == "withdrawals":
            t["withdrawn"] += -amt
            monthly[mi]["withdrawn"] += -amt
        elif cat == "fees":
            t["fees"] += abs(amt)
        elif cat == "topup":
            t["topups"] += amt
        elif cat in ("shopping", "gifts_out"):
            t["spent"] += abs(amt)
        elif cat == "transfers_in":
            t["transfers_in"] += amt
        elif cat == "transfers_out":
            t["transfers_out"] += -amt
        elif cat == "refunds":
            t["refunds"] += amt
    fees_w = 0
    async for w in db.withdrawals.find({"user_id": current_user.id, "status": {"$in": ["transferred", "processing"]}}, {"_id": 0, "fee_minor": 1, "created_at": 1}):
        if _parse(w.get("created_at")).year == year:
            fees_w += int(w.get("fee_minor") or 0)
    t["fees"] += fees_w
    return {"year": year, "years": years, "currency": "A", "unit": "Oro", "usd_per_100": 1, "totals": t, "monthly": monthly,
            "sources": sorted([{"label": k, "amount": v} for k, v in by_src.items()], key=lambda x: -x["amount"]),
            "notice": "Resumen informativo de tus Octo Oro (100 Oro = 1 USD). Las transferencias recibidas de personas pueden no ser ingreso gravable; consulta a un contador de tu país."}


# ───────────────────────── solicitudes de pago (pedir / aceptar) ─────────────────────────
class RequestBody(BaseModel):
    from_username: str = Field(..., min_length=1, max_length=40)
    currency: str
    amount: int
    note: Optional[str] = Field(None, max_length=140)


class AcceptBody(BaseModel):
    idem: str = Field(..., min_length=8, max_length=80)
    password: Optional[str] = Field(None, max_length=200)


def _req_out(r: dict, me: str) -> dict:
    return {k: r.get(k) for k in ("id", "currency", "amount", "note", "status", "created_at", "expires_at", "resolved_at", "transfer_id")} | {
        "requester": r.get("requester_username"), "payer": r.get("payer_username"), "incoming": r.get("payer_id") == me}


async def _expire_old():
    await db.octo_requests.update_many({"status": "pending", "expires_at": {"$lt": now_iso()}}, {"$set": {"status": "expired", "resolved_at": now_iso()}})


async def _notify(user_id: str, actor_id: str, rid: str, msg: str, kind: str):
    try:
        from utils.notification_realtime import emit_notification_ws  # noqa: PLC0415
        doc = {"id": str(uuid.uuid4()), "user_id": user_id, "actor_id": actor_id, "type": kind, "target_id": rid, "target_type": "octo", "url": "/octo?tab=solicitudes",
               "message": msg, "is_read": False, "created_at": now_iso()}
        await db.notifications.insert_one(dict(doc))
        await emit_notification_ws(doc)
    except Exception as e:  # noqa: BLE001
        logger.warning(f"octo request notify failed: {e}")


@router.post("/requests")
async def create_request(body: RequestBody, current_user: User = Depends(user_native_or_sso)):
    """Pide Octo a alguien. No se mueve nada hasta que esa persona lo acepte y confirme."""
    cur = (body.currency or "").upper()
    if cur not in O.CURRENCIES:
        raise HTTPException(status_code=400, detail="Moneda no válida")
    if not isinstance(body.amount, int) or body.amount <= 0:
        raise HTTPException(status_code=400, detail="La cantidad debe ser mayor que cero")
    cfg = await O.get_config()
    cap = int(((cfg.get("transfer") or {}).get("daily_caps") or {}).get(cur) or 0)
    if cap and body.amount > cap:
        raise HTTPException(status_code=400, detail=f"Supera el tope diario de transferencia ({O.fmt(cap, cur, cfg)})")
    from services import octo_goals as OG  # noqa: PLC0415
    if not await OG.is_active(current_user.id, cfg):  # para recibir Octo hay que tenerlos activados (igual que en una transferencia)
        raise HTTPException(status_code=403, detail={"code": "octo_inactive", "message": "Confirma tu cuenta bancaria para activar tus Octo y poder recibir pagos", "action_url": "/earnings"})
    handle = body.from_username.strip().lstrip("@").lower()
    payer = await db.users.find_one({"username": handle}, {"_id": 0, "id": 1, "username": 1, "name": 1})
    if not payer:
        raise HTTPException(status_code=404, detail="No existe ningún usuario con ese @")
    if payer["id"] == current_user.id:
        raise HTTPException(status_code=400, detail="No puedes pedirte Octo a ti mismo")
    await _expire_old()
    if await db.octo_requests.count_documents({"requester_id": current_user.id, "status": "pending"}) >= MAX_OPEN_REQUESTS:
        raise HTTPException(status_code=429, detail="Tienes demasiadas solicitudes abiertas; espera respuesta o cancela alguna")
    now = datetime.now(timezone.utc)
    doc = {"id": str(uuid.uuid4()), "requester_id": current_user.id, "requester_username": getattr(current_user, "username", None) or current_user.name,
           "payer_id": payer["id"], "payer_username": payer["username"], "currency": cur, "amount": body.amount, "note": (body.note or "").strip()[:140] or None,
           "status": "pending", "created_at": now.isoformat(), "expires_at": (now + timedelta(days=REQUEST_TTL_DAYS)).isoformat()}
    await db.octo_requests.insert_one(dict(doc))
    await _notify(payer["id"], current_user.id, doc["id"], f"@{doc['requester_username']} te pide {O.fmt(body.amount, cur, cfg)}" + (f": {doc['note']}" if doc["note"] else ""), "octo_request")
    return _req_out(doc, current_user.id)


@router.get("/requests")
async def list_requests(current_user: User = Depends(user_native_or_sso)):
    await _expire_old()
    me = current_user.id
    inc = await db.octo_requests.find({"payer_id": me}, {"_id": 0}).sort("created_at", -1).limit(50).to_list(50)
    out = await db.octo_requests.find({"requester_id": me}, {"_id": 0}).sort("created_at", -1).limit(50).to_list(50)
    return {"incoming": [_req_out(r, me) for r in inc], "outgoing": [_req_out(r, me) for r in out],
            "pending_incoming": sum(1 for r in inc if r["status"] == "pending")}


@router.post("/requests/{rid}/accept")
async def accept_request(rid: str, body: AcceptBody, request: Request, current_user: User = Depends(user_native_or_sso)):
    """Pagar una solicitud: se hace la transferencia normal (con todas sus protecciones). Una solicitud se paga una sola vez."""
    from routers.octo import TransferBody, _confirm_identity_if_needed  # noqa: PLC0415
    await _expire_old()
    r = await db.octo_requests.find_one({"id": rid, "payer_id": current_user.id}, {"_id": 0})
    if not r:
        raise HTTPException(status_code=404, detail="Solicitud no encontrada")
    if r["status"] == "accepted":
        return _req_out(r, current_user.id)
    if r["status"] != "pending":
        raise HTTPException(status_code=409, detail="Esta solicitud ya no está activa")
    tb = TransferBody(to_username=r["requester_username"], currency=r["currency"], amount=r["amount"], note=r.get("note"), idem=body.idem, password=body.password)
    await _confirm_identity_if_needed(current_user, tb, request)
    lock = await db.octo_requests.find_one_and_update({"id": rid, "status": "pending"}, {"$set": {"status": "paying"}})
    if not lock:
        raise HTTPException(status_code=409, detail="Esta solicitud ya se está pagando")
    sender = {"id": current_user.id, "username": getattr(current_user, "username", None), "name": current_user.name}
    note = f"Solicitud pagada" + (f" · {r['note']}" if r.get("note") else "")
    try:
        res = await O.transfer(sender, r["requester_username"], r["currency"], r["amount"], note, idem=f"{current_user.id}:req:{rid}")
    except G.Blocked as e:
        await db.octo_requests.update_one({"id": rid, "status": "paying"}, {"$set": {"status": "pending"}})
        raise HTTPException(status_code=423, detail={"code": "octo_blocked", "rule": e.rule, "message": e.message})
    except O.InsufficientFunds as e:
        await db.octo_requests.update_one({"id": rid, "status": "paying"}, {"$set": {"status": "pending"}})
        raise HTTPException(status_code=402, detail={"code": "octo_insufficient", "message": "Saldo insuficiente para pagar esta solicitud", "currency": e.currency, "balance": e.balance, "needed": e.needed})
    except ValueError as e:
        await db.octo_requests.update_one({"id": rid, "status": "paying"}, {"$set": {"status": "pending"}})
        raise HTTPException(status_code=400, detail=str(e))
    except Exception:
        await db.octo_requests.update_one({"id": rid, "status": "paying"}, {"$set": {"status": "pending"}})
        raise
    upd = {"status": "accepted", "resolved_at": now_iso(), "transfer_id": res.get("transfer_id")}
    await db.octo_requests.update_one({"id": rid}, {"$set": upd})
    return {**_req_out({**r, **upd}, current_user.id), "transfer": {k: res.get(k) for k in ("status", "transfer_id", "amount", "currency")}}


@router.post("/requests/{rid}/decline")
async def decline_request(rid: str, current_user: User = Depends(user_native_or_sso)):
    r = await db.octo_requests.find_one_and_update({"id": rid, "payer_id": current_user.id, "status": "pending"}, {"$set": {"status": "declined", "resolved_at": now_iso()}})
    if not r:
        raise HTTPException(status_code=404, detail="Solicitud no encontrada o ya resuelta")
    await _notify(r["requester_id"], current_user.id, rid, f"@{r['payer_username']} rechazó tu solicitud de {O.fmt(r['amount'], r['currency'])}", "octo_request")
    return {"ok": True, "status": "declined"}


@router.post("/requests/{rid}/cancel")
async def cancel_request(rid: str, current_user: User = Depends(user_native_or_sso)):
    r = await db.octo_requests.find_one_and_update({"id": rid, "requester_id": current_user.id, "status": "pending"}, {"$set": {"status": "cancelled", "resolved_at": now_iso()}})
    if not r:
        raise HTTPException(status_code=404, detail="Solicitud no encontrada o ya resuelta")
    return {"ok": True, "status": "cancelled"}


@router.get("/limits")
async def limits(current_user: User = Depends(user_native_or_sso)):
    """Límites de la cuenta (como en un banco): tope diario de envío, usado hoy, mínimo, máximo por operación y desde cuánto se pide contraseña."""
    cfg = await O.get_config()
    g = await G.guard_config()
    tr = cfg.get("transfer") or {}
    out = {}
    for c in O.CURRENCIES:
        cap = int((tr.get("daily_caps") or {}).get(c) or 0)
        used = int(await O.transferred_today(current_user.id, c))
        out[c] = {"daily_cap": cap, "used_today": used, "left_today": max(0, cap - used), "min": int((tr.get("min") or {}).get(c) or 1),
                  "single_max": int((g.get("single_max") or {}).get(c) or 0), "confirm_over": int((g.get("confirm_over") or {}).get(c) or 0)}
    from services import octo_goals as OG  # noqa: PLC0415
    return {"limits": out, "active": await OG.is_active(current_user.id, cfg), "day_reset": cfg.get("day_reset"),
            "burst": {"max": int(g.get("burst_max") or 0), "window_min": int(g.get("burst_window_min") or 0)}}


# ───────────────────────── centro de notificaciones Octo (campana de la Banca) ─────────────────────────
# Solo avisos de Octos: transferencias, solicitudes, ganancias, metas, rachas, ranking, premios, retiros y ventas,
# más noticias sobre Octo Oro, Plata y Bronce (las publica el admin).
OCTO_NOTIF_TYPES = ["octo_transfer", "octo_request", "earnings_ready", "connect_reminder", "points_level", "sale",
                    "octo_goal", "octo_goals", "octo_streak", "octo_rank", "octo_weekly", "octo_prize", "octo_reminder", "withdrawal", "payout"]
NEWS_TAGS = ("general", "oro", "plata", "bronce")
DEFAULT_NEWS = [  # noticias base (siempre visibles; el admin puede publicar más)
    {"id": "news-banca", "tag": "general", "title": "Nueva Banca Octo", "body": "Cada Octo tiene su tarjeta Octo: Oro, Plata y Bronce. Paga con tu tarjeta Octo, mira tu analítica, pide y recibe Octos, descarga tu extracto y revisa tus límites.", "url": "/octo", "created_at": "2026-12-13T12:00:00+00:00"},
    {"id": "news-oro", "tag": "oro", "title": "Octo Oro es dinero real", "body": "100 Oro = 1 USD. Lo ganas vendiendo, con regalos en tus lives y entradas; lo que ganas se puede retirar a tu banco.", "url": "/octo?tab=reportes", "created_at": "2026-12-12T12:00:00+00:00"},
    {"id": "news-plata", "tag": "plata", "title": "Octo Plata paga parte de tus compras", "body": "Gana Plata interactuando y úsala para pagar hasta una parte del precio en el B-Mall, con tu tarjeta Octo Plata.", "url": "/mall", "created_at": "2026-12-11T12:00:00+00:00"},
    {"id": "news-bronce", "tag": "bronce", "title": "Octo Bronce por tus views", "body": "Cada view válida de tus videos suma Bronce. Cumple tus metas diarias para ganar todavía más.", "url": "/octo", "created_at": "2026-12-10T12:00:00+00:00"},
]


def _is_octo_notif():
    return {"$or": [{"type": {"$in": OCTO_NOTIF_TYPES}}, {"target_type": "octo"}, {"type": {"$regex": "^octo_"}}]}


def _unread(n: dict) -> bool:
    return not (n.get("read") or n.get("is_read"))


async def _news_list(limit: int = 30) -> list:
    rows = await db.octo_news.find({"active": {"$ne": False}}, {"_id": 0}).sort("created_at", -1).limit(limit).to_list(limit)
    ids = {r["id"] for r in rows}
    out = rows + [n for n in DEFAULT_NEWS if n["id"] not in ids]
    out.sort(key=lambda n: n.get("created_at") or "", reverse=True)
    return out[:limit]


@router.get("/inbox")
async def inbox(limit: int = Query(40, ge=1, le=100), current_user: User = Depends(user_native_or_sso)):
    """Campana de la Banca Octo: avisos de Octos del usuario + noticias de Octo, con conteo de no leídos."""
    q = {"user_id": current_user.id, **_is_octo_notif()}
    rows = await db.notifications.find(q, {"_id": 0}).sort("created_at", -1).limit(limit).to_list(limit)
    avisos = [{"id": n["id"], "type": n.get("type"), "title": n.get("title"), "message": n.get("message") or n.get("body") or "", "url": n.get("url") or "/octo",
               "created_at": n.get("created_at"), "read": not _unread(n)} for n in rows]
    unread_avisos = await db.notifications.count_documents({**q, "read": {"$ne": True}, "is_read": {"$ne": True}})
    st = await db.octo_inbox_state.find_one({"user_id": current_user.id}, {"_id": 0}) or {}
    seen = st.get("news_seen_at") or ""
    news = [{**n, "read": (n.get("created_at") or "") <= seen} for n in await _news_list()]
    unread_news = sum(1 for n in news if not n["read"])
    pending_req = await db.octo_requests.count_documents({"payer_id": current_user.id, "status": "pending"})
    return {"avisos": avisos, "news": news, "pending_requests": pending_req,
            "unread": {"avisos": unread_avisos, "news": unread_news, "total": unread_avisos + unread_news + pending_req}}


class ReadBody(BaseModel):
    scope: str = "all"  # all | avisos | news


@router.post("/inbox/read")
async def inbox_read(body: ReadBody, current_user: User = Depends(user_native_or_sso)):
    now = now_iso()
    if body.scope in ("all", "avisos"):
        await db.notifications.update_many({"user_id": current_user.id, **_is_octo_notif(), "$and": [{"read": {"$ne": True}}, {"is_read": {"$ne": True}}]},
                                           {"$set": {"read": True, "is_read": True, "read_at": now}})
    if body.scope in ("all", "news"):
        await db.octo_inbox_state.update_one({"user_id": current_user.id}, {"$set": {"user_id": current_user.id, "news_seen_at": now}}, upsert=True)
    return {"ok": True}


class NewsBody(BaseModel):
    title: str = Field(..., min_length=3, max_length=90)
    body: str = Field(..., min_length=3, max_length=600)
    tag: str = "general"
    url: Optional[str] = Field(None, max_length=200)


@router.get("/news")
async def news_list(current_user: User = Depends(user_native_or_sso)):
    return {"news": await _news_list(50)}


@router.post("/news")
async def news_create(body: NewsBody, current_user: User = Depends(user_native_or_sso)):
    from services.financial import is_admin  # noqa: PLC0415
    if not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Solo administradores")
    tag = body.tag if body.tag in NEWS_TAGS else "general"
    url = (body.url or "").strip()
    if url and not (url.startswith("/") or url.startswith("https://")):
        raise HTTPException(status_code=400, detail="El enlace debe empezar por / o https://")
    doc = {"id": str(uuid.uuid4()), "tag": tag, "title": body.title.strip(), "body": body.body.strip(), "url": url or "/octo", "active": True, "created_at": now_iso(), "by": current_user.id}
    await db.octo_news.insert_one(dict(doc))
    return doc


@router.delete("/news/{nid}")
async def news_delete(nid: str, current_user: User = Depends(user_native_or_sso)):
    from services.financial import is_admin  # noqa: PLC0415
    if not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Solo administradores")
    r = await db.octo_news.update_one({"id": nid}, {"$set": {"active": False}})
    if not r.matched_count:
        raise HTTPException(status_code=404, detail="Noticia no encontrada (las noticias base no se borran)")
    return {"ok": True}


# ───────────────────────── aceptación de los Términos de Octo (una sola vez por versión) ─────────────────────────
# La primera vez que se abre la Banca Octo se muestra «Cómo funciona» + Términos con casilla de aceptación.
# Si cambia el texto, se sube la versión (en /admin/octo → clave octo_terms_version de money_settings) y se pide de nuevo.
OCTO_TERMS_VERSION_DEFAULT = "2026-12-06"


async def _terms_version() -> str:
    doc = await db.money_settings.find_one({"key": "octo_terms_version"}, {"_id": 0, "value": 1}) or {}
    return str(doc.get("value") or OCTO_TERMS_VERSION_DEFAULT)


@router.get("/terms")
async def terms_status(current_user: User = Depends(user_native_or_sso)):
    ver = await _terms_version()
    acc = await db.octo_terms_acceptances.find_one({"user_id": current_user.id, "version": ver}, {"_id": 0, "accepted_at": 1})
    return {"version": ver, "accepted": bool(acc), "accepted_at": (acc or {}).get("accepted_at"), "terms_url": "/octo/terminos", "faq_url": "/octocoins"}


class TermsBody(BaseModel):
    version: str = Field(..., min_length=1, max_length=40)
    accept: bool


@router.post("/terms/accept")
async def terms_accept(body: TermsBody, request: Request, current_user: User = Depends(user_native_or_sso)):
    ver = await _terms_version()
    if not body.accept:
        raise HTTPException(status_code=400, detail="Debes marcar la casilla para aceptar los Términos de Octo")
    if body.version != ver:
        raise HTTPException(status_code=409, detail={"code": "terms_version_changed", "message": "Los Términos de Octo se actualizaron; revísalos de nuevo.", "version": ver})
    await db.octo_terms_acceptances.update_one(
        {"user_id": current_user.id, "version": ver},
        {"$setOnInsert": {"user_id": current_user.id, "version": ver, "accepted_at": now_iso(),
                          "user_agent": (request.headers.get("user-agent") or "")[:200]}}, upsert=True)
    return {"ok": True, "version": ver, "accepted": True}


class TermsVersionBody(BaseModel):
    version: str = Field(..., min_length=4, max_length=40)


@router.post("/terms/version")
async def terms_set_version(body: TermsVersionBody, current_user: User = Depends(user_native_or_sso)):
    """Admin: nueva versión de los Términos de Octo → a cada usuario se le vuelve a pedir la aceptación una vez."""
    from services.financial import is_admin  # noqa: PLC0415
    if not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Solo administradores")
    v = body.version.strip()
    await db.money_settings.update_one({"key": "octo_terms_version"}, {"$set": {"key": "octo_terms_version", "value": v, "updated_at": now_iso(), "updated_by": current_user.id}}, upsert=True)
    return {"ok": True, "version": v}
