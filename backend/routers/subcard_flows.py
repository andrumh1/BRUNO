"""Flujos de subtarjetas (Fase 3 Negocio + Fase 4 Antesala): acciones del visitante (con cuenta BRUNO o invitado con nombre y teléfono),
registros por subtarjeta (interés, cupón personal, tarjeta de sellos, referidos, pedido de catálogo, reserva, cotización, credencial,
solicitud de inclusión, seguir avisos), validación en punto de venta (dueño o empleado con credencial vigente) y bandeja del dueño."""
import logging
import re
import secrets
import uuid
from datetime import datetime, timezone, timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel

from models.user import User
from utils.database import db
from utils.security import get_current_user, get_current_user_optional
from utils import features as FEAT
from routers.subcards import effective_state

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/subcard-flows", tags=["subcard-flows"])

# subtarjeta → flujo
FLOW = {"promocion": "interest", "combos": "interest", "cupon": "coupon", "sellos_compra": "stamps", "sellos_visita": "stamps", "referidos": "referral", "catalogo": "catalog",
        "reservas": "booking", "cotizacion": "quote", "credencial_empleado": "credential", "solicitud_inclusion": "inclusion", "avisos_antesala": "follow",
        "membresia": "membership", "afiliados": "affiliate", "afiliaciones": "company"}
PREFIX = {"interest": "INT", "coupon": "CUP", "stamps": "SEL", "referral_link": "REF", "referral_claim": "RFC", "catalog": "CAT", "booking": "RES", "quote": "COT", "credential": "CRED", "inclusion": "INC", "follow": "SEG",
          "membership": "MEM", "affiliate": "AFF", "commission": "COM", "affiliation": "AFI"}
OPEN = {"interested", "issued", "active", "reward_ready", "pending", "confirmed", "requested", "received", "invited"}
PERMISSIONS = ("validar", "avisos", "reservas", "catalogo")  # lo que puede hacer un afiliado en las tarjetas de la empresa


def _now():
    return datetime.now(timezone.utc)


def _iso():
    return _now().isoformat()


def _phone(v: str) -> str:
    d = re.sub(r"[^\d+]", "", str(v or ""))
    return d if len(re.sub(r"\D", "", d)) >= 7 else ""


def _dt(v):
    try:
        d = datetime.fromisoformat(str(v).replace("Z", "+00:00"))
        return d if d.tzinfo else d.replace(tzinfo=timezone.utc)
    except (TypeError, ValueError):
        return None


async def ensure_indexes():
    await db.subcard_entries.create_index("code", unique=True)
    await db.subcard_entries.create_index([("subcard_id", 1), ("status", 1)])
    await db.subcard_entries.create_index([("card_id", 1), ("kind", 1)])
    await db.subcard_entries.create_index("user_id")
    await db.subcard_entries.create_index("guest.phone")


class Guest(BaseModel):
    name: str
    phone: str
    key: str = ""  # secreto por dispositivo (localStorage): el teléfono solo no sirve como contraseña


class ActBody(BaseModel):
    type: str
    guest: Optional[Guest] = None
    payload: dict = {}


class ActionBody(BaseModel):
    action: str
    payload: dict = {}


class CancelBody(BaseModel):
    phone: Optional[str] = None
    key: Optional[str] = None


class CodeBody(BaseModel):
    code: str


class CredentialIn(BaseModel):
    username: str
    role: str = ""
    location: str = ""
    validity_days: Optional[int] = None


class AffiliationIn(BaseModel):
    card: Optional[str] = None  # enlace /c/… de la tarjeta a afiliar
    username: Optional[str] = None  # o @usuario (sin tarjeta concreta)
    role: str = "Empleado"
    permissions: list = []
    note: str = ""


class RespondBody(BaseModel):
    accept: bool


# ───────────────────────── helpers ─────────────────────────
def _tz(name: Optional[str]):
    try:
        return ZoneInfo(str(name or "America/Bogota"))
    except (ZoneInfoNotFoundError, ValueError):
        return ZoneInfo("America/Bogota")


def _slot_label(e: dict) -> str:
    d = e.get("data") or {}
    return str(d.get("local_time") or d.get("starts_at") or "")[:16].replace("T", " ")


def _tiers(cfg: dict) -> list:
    """Niveles «Nombre · puntos · beneficio» ordenados por puntos (el primero es el nivel de entrada)."""
    out = []
    for raw in (cfg.get("tiers") or []):
        parts = [x.strip() for x in re.split(r"\s[·|]\s|·", str(raw or "")) if x.strip()]
        if not parts:
            continue
        pts = next((int(re.sub(r"\D", "", x) or 0) for x in parts[1:] if re.search(r"\d", x)), 0)
        benefit = next((x for x in parts[1:] if not re.fullmatch(r"[\d.,\s]+", x)), "")
        out.append({"name": parts[0], "points": pts, "benefit": benefit})
    out.sort(key=lambda t: t["points"])
    return out or [{"name": "Miembro", "points": 0, "benefit": cfg.get("welcome_benefit") or ""}]


def _tier_for(points: int, tiers: list) -> dict:
    cur = tiers[0]
    for t in tiers:
        if points >= t["points"]:
            cur = t
    nxt = next((t for t in tiers if t["points"] > cur["points"]), None)
    return {"tier": cur["name"], "benefit": cur["benefit"], "next_tier": (nxt or {}).get("name"), "next_points": (nxt or {}).get("points")}


def _commission(cfg: dict, amount: float) -> float:
    v = float(cfg.get("commission_value") or 0)
    return round(amount * v / 100, 2) if (cfg.get("commission_type") or "percent") == "percent" else v


def _ident(user: Optional[User], guest: Optional[Guest]) -> dict:
    if user:
        return {"user_id": user.id, "user_handle": f"@{user.username}" if getattr(user, "username", None) else None, "user_name": user.name}
    if guest and guest.name.strip() and _phone(guest.phone) and len(guest.key or "") >= 16:
        return {"guest": {"name": guest.name.strip()[:80], "phone": _phone(guest.phone), "key": guest.key[:64]}}
    raise HTTPException(status_code=401, detail={"code": "identity_required", "message": "Inicia sesión en BRUNO o indica tu nombre y teléfono para continuar"})


def _ident_q(ident: dict) -> dict:
    return {"user_id": ident["user_id"]} if ident.get("user_id") else {"guest.phone": ident["guest"]["phone"], "guest.key": ident["guest"]["key"]}


def _who(ident: dict) -> str:
    return ident.get("user_handle") or ident.get("user_name") or (ident.get("guest") or {}).get("name") or "Visitante"


async def _subcard(sid: str):
    s = await db.subcards.find_one({"id": sid, "status": {"$ne": "deleted"}}, {"_id": 0})
    if not s:
        raise HTTPException(status_code=404, detail="Subtarjeta no encontrada")
    card = await db.cards.find_one({"id": s["card_id"]}, {"_id": 0, "id": 1, "user_id": 1, "title": 1, "card_type": 1, "is_public": 1, "is_draft": 1})
    if not card:
        raise HTTPException(status_code=404, detail="Tarjeta no encontrada")
    return s, card


def _require_active(s: dict):
    st = effective_state(s)
    if st != "active":
        msgs = {"paused": "Esta opción está pausada por el momento", "expired": "Esta opción ya finalizó", "exhausted": "Se agotaron los cupos", "scheduled": "Estará disponible en la fecha indicada", "draft": "Esta opción aún no está publicada", "closed": "Esta opción está cerrada"}
        raise HTTPException(status_code=409, detail={"code": f"subcard_{st}", "state": st, "message": msgs.get(st, "No disponible")})


async def _consume(sid: str):
    """Reserva un cupo de forma atómica (protege el último)."""
    r = await db.subcards.find_one_and_update({"id": sid, "$or": [{"config.limit": None}, {"$expr": {"$lt": [{"$ifNull": ["$used", 0]}, "$config.limit"]}}]}, {"$inc": {"used": 1}})
    if not r:
        raise HTTPException(status_code=409, detail={"code": "subcard_exhausted", "state": "exhausted", "message": "Se agotaron los cupos"})


async def _release(sid: str):
    await db.subcards.update_one({"id": sid, "used": {"$gt": 0}}, {"$inc": {"used": -1}})


async def _code(prefix: str) -> str:
    for _ in range(8):
        c = f"{prefix}-{secrets.token_hex(3).upper()}"
        if not await db.subcard_entries.find_one({"code": c}, {"_id": 1}):
            return c
    return f"{prefix}-{secrets.token_hex(5).upper()}"


def _hist(by: str, action: str, note: str = "") -> dict:
    return {"at": _iso(), "by": by, "action": action, **({"note": note} if note else {})}


async def _new_entry(s: dict, card: dict, kind: str, ident: dict, status: str, data: dict) -> dict:
    e = {"id": str(uuid.uuid4()), "code": await _code(PREFIX[kind]), "subcard_id": s["id"], "subcard_kind": s["kind"], "subcard_title": (s.get("config") or {}).get("title"), "card_id": card["id"], "card_title": card.get("title"),
         "owner_id": s["owner_id"], "kind": kind, "status": status, "data": data, **ident, "created_at": _iso(), "updated_at": _iso(), "history": [_hist(_who(ident), "created")]}
    await db.subcard_entries.insert_one(dict(e))
    return e


def _public_entry(e: dict) -> dict:
    """Lo que ve el propio visitante (o quien tenga el código): sin datos de otros."""
    g = e.get("guest") or {}
    return {"id": e["id"], "code": e["code"], "kind": e["kind"], "status": e["status"], "data": e.get("data") or {}, "subcard_id": e["subcard_id"], "subcard_kind": e["subcard_kind"], "subcard_title": e.get("subcard_title"),
            "card_id": e["card_id"], "card_title": e.get("card_title"), "created_at": e["created_at"], "updated_at": e["updated_at"], "holder": e.get("user_handle") or e.get("user_name") or g.get("name"),
            "history": (e.get("history") or [])[-6:]}


def _owner_entry(e: dict) -> dict:
    out = _public_entry(e)
    out["guest"] = {k: v for k, v in (e.get("guest") or {}).items() if k != "key"} or None
    out["user_id"] = e.get("user_id")
    return out


async def _notify(user_id: Optional[str], ntype: str, title: str, body: str, url: str, data: Optional[dict] = None):
    if not user_id:
        return
    try:
        from routers.notifications import notify_user
        await notify_user(user_id, ntype, title, body, data or {}, url)
    except Exception as e:  # noqa: BLE001
        logger.warning("subcard notify failed: %s", e)


async def _dm(sender_id: Optional[str], recipient_id: str, text: str, key: str):
    if not sender_id:
        return
    from utils.chat_dm import send_dm
    await send_dm(sender_id, recipient_id, text, key)


async def _owner_handle(owner_id: str) -> Optional[str]:
    u = await db.users.find_one({"id": owner_id}, {"_id": 0, "username": 1})
    return (u or {}).get("username")


async def is_operator(card: dict, user: Optional[User]) -> bool:
    """Dueño de la tarjeta o @usuario con credencial de empleado vigente en esa tarjeta."""
    if not user:
        return False
    if user.id == card["user_id"]:
        return True
    if await db.subcard_entries.find_one({"card_id": card["id"], "kind": "affiliation", "status": "active", "user_id": user.id, "data.permissions": "validar"}, {"_id": 1}):
        return True  # afiliado de la empresa con permiso de validar
    c = await db.subcard_entries.find_one({"card_id": card["id"], "kind": "credential", "status": "active", "data.user_id": user.id}, {"_id": 0, "data.expires_at": 1})
    if not c:
        return False
    exp = _dt((c.get("data") or {}).get("expires_at"))
    return not exp or exp > _now()


async def _require_operator(card: dict, user: User):
    if not await is_operator(card, user):
        raise HTTPException(status_code=403, detail={"code": "not_operator", "message": "Solo el dueño o un empleado con credencial vigente puede hacer esto"})


def _parse_item(raw: str) -> dict:
    parts = [p.strip() for p in re.split(r"\s[·|]\s|·", str(raw or "")) if p.strip()]
    link = next((p for p in parts if p.startswith(("http://", "https://", "/"))), None)
    return {"raw": raw, "name": parts[0] if parts else raw, "price": next((p for p in parts[1:] if p != link), None), "link": link}


# ───────────────────────── acción del visitante ─────────────────────────
@router.post("/{sid}/act")
async def act(sid: str, body: ActBody, user: Optional[User] = Depends(get_current_user_optional)):
    await FEAT.require("subcards")
    s, card = await _subcard(sid)
    flow = FLOW.get(s["kind"])
    if not flow:
        raise HTTPException(status_code=400, detail="Esta subtarjeta no tiene acciones de visitante")
    owner = bool(user and user.id == card["user_id"])
    if not owner and (not card.get("is_public") or card.get("is_draft")):
        raise HTTPException(status_code=404, detail="Tarjeta no disponible")
    cfg = s.get("config") or {}
    if flow == "affiliate" and body.type == "click":  # visita por enlace de afiliado (anónima): cuenta un clic por sesión del visitante
        aff = await db.subcard_entries.find_one({"subcard_id": sid, "kind": "affiliate", "code": str(body.payload.get("aff") or "").upper(), "status": "active"}, {"_id": 0, "id": 1})
        if aff:
            await db.subcard_entries.update_one({"id": aff["id"]}, {"$inc": {"data.clicks": 1}, "$set": {"updated_at": _iso()}})
        return {"ok": bool(aff)}
    if flow in ("inclusion", "follow", "credential", "affiliate", "company") and not user:
        raise HTTPException(status_code=401, detail={"code": "login_required", "message": "Inicia sesión en BRUNO para continuar"})
    if body.type == "verify" and flow == "credential":
        return await verify_code(body.payload.get("code") or "")
    ident = _ident(user, body.guest)
    p = body.payload or {}
    if p.get("aff") and flow != "affiliate":  # llegó por enlace de afiliado: queda atribuido en el registro
        ident = {**ident, "aff": str(p["aff"]).upper()[:24]}
    oh = await _owner_handle(card["user_id"])
    chat_url = f"/chat?to={oh}" if oh and user and not owner else None
    title = cfg.get("title") or (s.get("name") or {}).get("es") or s["kind"]
    edit_url = f"/cards/{card['id']}/edit?tab=subcards"

    if flow == "interest" and body.type == "interest":
        ex = await db.subcard_entries.find_one({"subcard_id": sid, "kind": "interest", "status": "interested", **_ident_q(ident)}, {"_id": 0})
        if ex:
            return {"entry": _public_entry(ex), "chat_url": chat_url, "external_url": cfg.get("cta_url") if str(cfg.get("cta_url") or "").startswith("http") else None, "existing": True}
        _require_active(s); await _consume(sid)
        e = await _new_entry(s, card, "interest", ident, "interested", {"benefit": cfg.get("benefit") or cfg.get("price"), "note": str(p.get("note") or "")[:300]})
        await _notify(card["user_id"], "subcard_activity", "Nuevo interesado", f"{_who(ident)} quiere «{title}»", edit_url, {"card_id": card["id"], "subcard_id": sid, "entry_id": e["id"]})
        return {"entry": _public_entry(e), "chat_url": chat_url, "external_url": cfg.get("cta_url") if str(cfg.get("cta_url") or "").startswith("http") else None}

    if flow == "coupon" and body.type == "claim":
        mine = await db.subcard_entries.find({"subcard_id": sid, "kind": "coupon", "status": {"$ne": "cancelled"}, **_ident_q(ident)}, {"_id": 0}).sort("created_at", -1).to_list(20)
        per = int(cfg.get("per_user_limit") or 1)
        if len(mine) >= per:
            live = next((m for m in mine if m["status"] == "issued"), None)
            if live:
                return {"entry": _public_entry(live), "existing": True}
            raise HTTPException(status_code=409, detail={"code": "per_user_limit", "message": "Ya usaste este cupón el máximo de veces permitido"})
        _require_active(s); await _consume(sid)
        e = await _new_entry(s, card, "coupon", ident, "issued", {"discount": cfg.get("discount"), "business_code": cfg.get("code"), "ends_at": cfg.get("ends_at"), "eligibility": cfg.get("eligibility")})
        return {"entry": _public_entry(e)}

    if flow == "stamps" and body.type == "join":
        ex = await db.subcard_entries.find_one({"subcard_id": sid, "kind": "stamps", "status": {"$in": ["active", "reward_ready"]}, **_ident_q(ident)}, {"_id": 0})
        if ex:
            return {"entry": _public_entry(ex), "existing": True}
        _require_active(s); await _consume(sid)
        e = await _new_entry(s, card, "stamps", ident, "active", {"stamps": 0, "goal": int(cfg.get("goal") or 1), "reward": cfg.get("reward"), "cycles": 0, "mode": "visita" if s["kind"] == "sellos_visita" else "compra", "last_stamp_at": None})
        return {"entry": _public_entry(e)}

    if flow == "referral" and body.type == "join":
        ex = await db.subcard_entries.find_one({"subcard_id": sid, "kind": "referral_link", **_ident_q(ident)}, {"_id": 0})
        if not ex:
            _require_active(s)
            ex = await _new_entry(s, card, "referral_link", ident, "active", {"referred": 0, "released": 0, "reward_referrer": cfg.get("reward_referrer"), "reward_referred": cfg.get("reward_referred")})
        return {"entry": _public_entry(ex), "link": f"/c/{card['id']}?ref={ex['code']}"}

    if flow == "referral" and body.type == "claim":
        ref = await db.subcard_entries.find_one({"subcard_id": sid, "kind": "referral_link", "code": str(p.get("ref") or "").upper()}, {"_id": 0})
        if not ref:
            raise HTTPException(status_code=404, detail={"code": "bad_ref", "message": "El enlace de referido no es válido"})
        if _ident_q(ident) == _ident_q(ref):
            raise HTTPException(status_code=400, detail={"code": "self_referral", "message": "No puedes referirte a ti mismo"})
        ex = await db.subcard_entries.find_one({"subcard_id": sid, "kind": "referral_claim", **_ident_q(ident)}, {"_id": 0})
        if ex:
            return {"entry": _public_entry(ex), "existing": True}
        mx = cfg.get("max_per_user")
        if mx and int(ref["data"].get("referred") or 0) >= int(mx):
            raise HTTPException(status_code=409, detail={"code": "referrer_limit", "message": "Quien te recomendó ya alcanzó el máximo de referidos"})
        _require_active(s); await _consume(sid)
        e = await _new_entry(s, card, "referral_claim", ident, "pending", {"ref_code": ref["code"], "referrer_entry_id": ref["id"], "referrer": ref.get("user_handle") or (ref.get("guest") or {}).get("name"), "qualifying_action": cfg.get("qualifying_action"), "reward_referred": cfg.get("reward_referred")})
        await db.subcard_entries.update_one({"id": ref["id"]}, {"$inc": {"data.referred": 1}, "$set": {"updated_at": _iso()}})
        await _notify(card["user_id"], "subcard_activity", "Nuevo referido", f"{_who(ident)} llegó recomendado por {e['data']['referrer']} · confirma la {cfg.get('qualifying_action') or 'acción'} para liberar el premio", edit_url, {"card_id": card["id"], "subcard_id": sid, "entry_id": e["id"]})
        await _notify(ref.get("user_id"), "subcard_activity", "Alguien usó tu enlace", f"{_who(ident)} llegó por tu recomendación a «{card.get('title')}». El premio se libera cuando el negocio confirme.", "/mis-subtarjetas", {"entry_id": ref["id"]})
        return {"entry": _public_entry(e)}

    if flow == "catalog" and body.type == "request":
        item = _parse_item(p.get("item"))
        mode = cfg.get("mode") or "consultar"
        if mode == "comprar" and item.get("link"):
            return {"url": item["link"], "mode": mode}
        _require_active(s); await _consume(sid)
        e = await _new_entry(s, card, "catalog", ident, "requested", {"item": item, "mode": mode, "note": str(p.get("note") or "")[:300]})
        verb = "quiere reservar" if mode == "reservar" else "consulta por"
        await _notify(card["user_id"], "subcard_activity", "Pedido del catálogo", f"{_who(ident)} {verb} «{item['name']}»", edit_url, {"card_id": card["id"], "subcard_id": sid, "entry_id": e["id"]})
        await _dm(ident.get("user_id"), card["user_id"], f"Hola, {verb.replace('quiere ', 'quiero ').replace('consulta', 'consulto')} «{item['name']}» de tu catálogo «{title}»." + (f" {p.get('note')}" if p.get("note") else ""), f"catalog:{e['id']}")
        return {"entry": _public_entry(e), "chat_url": chat_url}

    if flow == "booking" and body.type == "book":
        tz = _tz(cfg.get("timezone"))
        if p.get("local_time"):  # hora de pared en la zona del negocio ("YYYY-MM-DDTHH:mm"), no la del visitante
            try:
                start = datetime.fromisoformat(str(p["local_time"])[:16]).replace(tzinfo=tz).astimezone(timezone.utc)
            except ValueError:
                start = None
        else:
            start = _dt(p.get("starts_at"))
        if not start or start < _now():
            raise HTTPException(status_code=400, detail={"code": "bad_slot", "message": "Elige una fecha y hora futuras"})
        _require_active(s)
        cap = int(cfg.get("capacity") or 1)
        key = start.isoformat()
        dup = await db.subcard_entries.find_one({"subcard_id": sid, "kind": "booking", "data.starts_at": key, "status": {"$in": ["pending", "confirmed"]}, **_ident_q(ident)}, {"_id": 0})
        if dup:
            return {"entry": _public_entry(dup), "existing": True}
        await _consume(sid)
        e = await _new_entry(s, card, "booking", ident, "pending", {"starts_at": key, "timezone": str(tz), "local_time": start.astimezone(tz).strftime("%Y-%m-%dT%H:%M"), "duration_min": cfg.get("duration_min") or 30, "location": cfg.get("location"), "note": str(p.get("note") or "")[:300], "people": int(p.get("people") or 1)})
        taken = await db.subcard_entries.count_documents({"subcard_id": sid, "kind": "booking", "data.starts_at": key, "status": {"$in": ["pending", "confirmed"]}})
        if taken > cap:  # el último cupo se protege: si dos piden a la vez, solo entra el primero
            await db.subcard_entries.update_one({"id": e["id"]}, {"$set": {"status": "cancelled", "updated_at": _iso()}, "$push": {"history": _hist("sistema", "slot_full")}}); await _release(sid)
            raise HTTPException(status_code=409, detail={"code": "slot_full", "message": "Ese horario ya no tiene cupo. Elige otro."})
        await _notify(card["user_id"], "subcard_activity", "Nueva reserva por confirmar", f"{_who(ident)} · {start.astimezone(tz).strftime('%d/%m %H:%M')} · «{title}»", edit_url, {"card_id": card["id"], "subcard_id": sid, "entry_id": e["id"]})
        return {"entry": _public_entry(e)}

    if flow == "quote" and body.type == "submit":
        answers = [{"q": str(a.get("q") or "")[:200], "a": str(a.get("a") or "")[:1000]} for a in (p.get("answers") or []) if isinstance(a, dict)]
        photos = [str(u) for u in (p.get("photos") or []) if str(u).startswith("http")][:6] if cfg.get("allow_photos", True) else []
        if not any(a["a"].strip() for a in answers) and not str(p.get("message") or "").strip():
            raise HTTPException(status_code=400, detail={"code": "empty", "message": "Cuéntanos qué necesitas cotizar"})
        _require_active(s); await _consume(sid)
        e = await _new_entry(s, card, "quote", ident, "received", {"answers": answers, "photos": photos, "message": str(p.get("message") or "")[:1000]})
        summary = "\n".join(f"• {a['q']}: {a['a']}" for a in answers if a["a"].strip())
        await _notify(card["user_id"], "subcard_activity", "Nueva solicitud de cotización", f"{_who(ident)} · «{title}»", edit_url, {"card_id": card["id"], "subcard_id": sid, "entry_id": e["id"]})
        await _dm(ident.get("user_id"), card["user_id"], f"Solicitud de cotización · «{title}»\n{summary}" + (f"\n{p.get('message')}" if p.get("message") else "") + (f"\nFotos: {' '.join(photos)}" if photos else ""), f"quote:{e['id']}")
        return {"entry": _public_entry(e), "chat_url": chat_url}

    if flow == "inclusion" and body.type == "submit":
        from utils.antesala import ref_to_id
        rid = ref_to_id(p.get("card"))
        mine_card = await db.cards.find_one({"id": rid, "user_id": user.id}, {"_id": 0, "id": 1, "title": 1, "card_type": 1, "is_public": 1}) if rid else None
        if not mine_card:
            raise HTTPException(status_code=400, detail={"code": "bad_card", "message": "Indica el enlace /c/… de una tarjeta tuya"})
        ex = await db.subcard_entries.find_one({"card_id": card["id"], "kind": "inclusion", "data.card_id": rid, "status": {"$in": ["pending", "approved"]}}, {"_id": 0})
        if ex:
            return {"entry": _public_entry(ex), "existing": True}
        _require_active(s)
        answers = [{"q": str(a.get("q") or "")[:200], "a": str(a.get("a") or "")[:500]} for a in (p.get("answers") or []) if isinstance(a, dict)]
        e = await _new_entry(s, card, "inclusion", ident, "pending", {"card_id": rid, "card_title": mine_card.get("title"), "card_type": mine_card.get("card_type"), "answers": answers})
        await _notify(card["user_id"], "subcard_activity", "Solicitud para entrar a tu antesala", f"{_who(ident)} pide incluir «{mine_card.get('title')}»", edit_url, {"card_id": card["id"], "subcard_id": sid, "entry_id": e["id"]})
        return {"entry": _public_entry(e)}

    if flow == "membership" and body.type == "join":
        ex = await db.subcard_entries.find_one({"subcard_id": sid, "kind": "membership", "status": {"$in": ["active", "suspended"]}, **_ident_q(ident)}, {"_id": 0})
        if ex:
            return {"entry": _public_entry(ex), "existing": True}
        _require_active(s); await _consume(sid)
        tiers = _tiers(cfg)
        e = await _new_entry(s, card, "membership", ident, "active", {"points": 0, "visits": 0, "spent": 0, **_tier_for(0, tiers), "tiers": tiers, "welcome_benefit": cfg.get("welcome_benefit"), "joined_at": _iso()})
        await _notify(card["user_id"], "subcard_activity", "Nuevo miembro", f"{_who(ident)} se afilió a «{title}»", edit_url, {"card_id": card["id"], "subcard_id": sid, "entry_id": e["id"]})
        return {"entry": _public_entry(e)}

    if flow == "affiliate" and body.type == "join":
        if owner:
            raise HTTPException(status_code=400, detail={"code": "owner", "message": "El dueño no puede ser afiliado de su propia tarjeta"})
        ex = await db.subcard_entries.find_one({"subcard_id": sid, "kind": "affiliate", **_ident_q(ident)}, {"_id": 0})
        if not ex:
            _require_active(s)
            ex = await _new_entry(s, card, "affiliate", ident, "active", {"clicks": 0, "conversions": 0, "commission_type": cfg.get("commission_type") or "percent", "commission_value": cfg.get("commission_value"), "conversion": cfg.get("conversion") or "venta", "terms": cfg.get("terms"), "hold_days": cfg.get("hold_days")})
            await _notify(card["user_id"], "subcard_activity", "Nuevo afiliado", f"{_who(ident)} se unió a tu programa de afiliados «{title}»", edit_url, {"card_id": card["id"], "subcard_id": sid, "entry_id": ex["id"]})
        return {"entry": _public_entry(ex), "link": f"/c/{card['id']}?aff={ex['code']}", "totals": await _commission_totals(ex["id"])}

    if flow == "company" and body.type == "apply":
        if (cfg.get("accept_requests") or "yes") != "yes":
            raise HTTPException(status_code=409, detail={"code": "requests_closed", "message": "Esta empresa no recibe solicitudes de afiliación por ahora"})
        from utils.antesala import ref_to_id
        rid = ref_to_id(p.get("card"))
        mine_card = await db.cards.find_one({"id": rid, "user_id": user.id}, {"_id": 0, "id": 1, "title": 1, "card_type": 1}) if rid else None
        if not mine_card:
            raise HTTPException(status_code=400, detail={"code": "bad_card", "message": "Indica el enlace /c/… de una tarjeta tuya"})
        ex = await db.subcard_entries.find_one({"card_id": card["id"], "kind": "affiliation", "data.card_id": rid, "status": {"$in": ["requested", "invited", "active"]}}, {"_id": 0})
        if ex:
            return {"entry": _public_entry(ex), "existing": True}
        _require_active(s)
        role = str(p.get("role") or (cfg.get("roles") or ["Empleado"])[0])[:60]
        e = await _new_entry(s, card, "affiliation", ident, "requested", {"card_id": rid, "card_title": mine_card.get("title"), "card_type": mine_card.get("card_type"), "role": role, "permissions": [], "note": str(p.get("note") or "")[:300]})
        await _notify(card["user_id"], "subcard_activity", "Solicitud de afiliación", f"{_who(ident)} pide afiliar «{mine_card.get('title')}» como {role}", edit_url, {"card_id": card["id"], "subcard_id": sid, "entry_id": e["id"]})
        return {"entry": _public_entry(e)}

    if flow == "follow" and body.type in ("follow", "unfollow"):
        ex = await db.subcard_entries.find_one({"card_id": card["id"], "kind": "follow", "user_id": user.id}, {"_id": 0})
        if body.type == "unfollow":
            if ex:
                await db.subcard_entries.update_one({"id": ex["id"]}, {"$set": {"status": "cancelled", "updated_at": _iso()}})
            return {"following": False}
        if ex:
            await db.subcard_entries.update_one({"id": ex["id"]}, {"$set": {"status": "active", "updated_at": _iso()}})
            return {"following": True, "entry": _public_entry({**ex, "status": "active"})}
        e = await _new_entry(s, card, "follow", ident, "active", {})
        return {"following": True, "entry": _public_entry(e)}

    raise HTTPException(status_code=400, detail="Acción no válida para esta subtarjeta")


@router.get("/{sid}/me")
async def my_entries_for(sid: str, phone: Optional[str] = None, key: Optional[str] = None, user: Optional[User] = Depends(get_current_user_optional)):
    """Registros del visitante en esta subtarjeta (cuenta o teléfono de invitado) → la hoja muestra su cupón/sellos/reserva al reabrir."""
    await FEAT.require("subcards")
    if not user and (not _phone(phone or "") or len(key or "") < 16):
        return {"items": []}
    q = {"subcard_id": sid, **({"user_id": user.id} if user else {"guest.phone": _phone(phone), "guest.key": key})}
    rows = await db.subcard_entries.find(q, {"_id": 0}).sort("created_at", -1).to_list(20)
    return {"items": [_public_entry(e) for e in rows]}


@router.post("/entries/{eid}/cancel")
async def cancel_entry(eid: str, body: CancelBody = CancelBody(), user: Optional[User] = Depends(get_current_user_optional)):
    e = await db.subcard_entries.find_one({"id": eid}, {"_id": 0})
    if not e:
        raise HTTPException(status_code=404, detail="Registro no encontrado")
    mine = (user and e.get("user_id") == user.id) or (e.get("guest") and body.phone and body.key and _phone(body.phone) == e["guest"]["phone"] and body.key == e["guest"].get("key"))
    if not mine:
        raise HTTPException(status_code=403, detail="Este registro no es tuyo")
    if e["kind"] == "affiliation" and e["status"] in ("requested", "invited", "active"):  # el afiliado se retira / rechaza
        pass
    elif e["status"] not in OPEN or e["kind"] in ("stamps", "referral_link", "credential", "affiliate"):
        raise HTTPException(status_code=409, detail="Este registro ya no se puede cancelar")
    await db.subcard_entries.update_one({"id": eid}, {"$set": {"status": "cancelled", "updated_at": _iso()}, "$push": {"history": _hist(_who(e), "cancelled")}})
    if e["kind"] in ("booking", "interest", "coupon", "catalog"):
        await _release(e["subcard_id"])
    if e["kind"] == "booking":
        await _notify(e["owner_id"], "subcard_activity", "Reserva cancelada", f"{_who(e)} canceló su reserva del {_slot_label(e)}", f"/cards/{e['card_id']}/edit?tab=subcards", {"entry_id": eid})
    return _public_entry(await db.subcard_entries.find_one({"id": eid}, {"_id": 0}))


@router.get("/entries/by-code/{code}")
async def entry_by_code(code: str):
    """Billetera del invitado: quien tiene el código ve el estado de su cupón, sellos o credencial."""
    e = await db.subcard_entries.find_one({"code": code.upper().strip()}, {"_id": 0})
    if not e:
        raise HTTPException(status_code=404, detail="Código no encontrado")
    out = _public_entry(e)
    s = await db.subcards.find_one({"id": e["subcard_id"]}, {"_id": 0})
    out["subcard_state"] = effective_state(s) if s else None
    return out


@router.get("/mine")
async def mine(user: User = Depends(get_current_user)):
    """Mis subtarjetas: cupones, sellos, reservas, referidos y credenciales del usuario + tarjetas donde puede validar."""
    rows = await db.subcard_entries.find({"$or": [{"user_id": user.id}, {"kind": "credential", "data.user_id": user.id}], "kind": {"$ne": "follow"}}, {"_id": 0}).sort("updated_at", -1).to_list(200)
    sids = list({e["subcard_id"] for e in rows})
    states = {s["id"]: effective_state(s) async for s in db.subcards.find({"id": {"$in": sids}}, {"_id": 0, "id": 1, "status": 1, "config": 1, "used": 1})}
    items = []
    for e in rows:
        o = _public_entry(e); o["subcard_state"] = states.get(e["subcard_id"])
        if e["kind"] == "affiliate":
            o["totals"] = await _commission_totals(e["id"]); o["link"] = f"/c/{e['card_id']}?aff={e['code']}"
        items.append(o)
    return {"items": items, "operator_cards": await operator_cards_of(user)}


async def _commission_totals(affiliate_entry_id: str) -> dict:
    out = {"pending": 0.0, "approved": 0.0, "paid": 0.0, "rejected": 0.0, "count": 0}
    async for c in db.subcard_entries.find({"kind": "commission", "data.affiliate_entry_id": affiliate_entry_id}, {"_id": 0, "status": 1, "data.commission": 1}):
        out[c["status"]] = round(out.get(c["status"], 0.0) + float((c.get("data") or {}).get("commission") or 0), 2); out["count"] += 1
    return out


async def operator_cards_of(user: User) -> list:
    own = await db.cards.find({"user_id": user.id, "card_type": {"$in": ["negocio", "empresarial"]}}, {"_id": 0, "id": 1, "title": 1, "card_type": 1}).to_list(50)
    creds = await db.subcard_entries.find({"kind": "credential", "status": "active", "data.user_id": user.id}, {"_id": 0, "card_id": 1, "card_title": 1, "data.expires_at": 1, "data.role": 1}).to_list(50)
    out = {c["id"]: {**c, "role": "owner"} for c in own}
    async for a in db.subcard_entries.find({"kind": "affiliation", "status": "active", "user_id": user.id, "data.permissions": "validar"}, {"_id": 0, "card_id": 1, "card_title": 1, "data.role": 1}):
        out.setdefault(a["card_id"], {"id": a["card_id"], "title": a.get("card_title"), "card_type": "empresarial", "role": (a.get("data") or {}).get("role") or "afiliado"})
    for c in creds:
        exp = _dt((c.get("data") or {}).get("expires_at"))
        if (not exp or exp > _now()) and c["card_id"] not in out:
            out[c["card_id"]] = {"id": c["card_id"], "title": c.get("card_title"), "card_type": None, "role": (c.get("data") or {}).get("role") or "empleado"}
    return list(out.values())


@router.get("/operator/cards")
async def operator_cards(user: User = Depends(get_current_user)):
    return {"items": await operator_cards_of(user)}


# ───────────────────────── credenciales ─────────────────────────
@router.post("/{sid}/credentials", status_code=201)
async def add_credential(sid: str, body: CredentialIn, user: User = Depends(get_current_user)):
    await FEAT.require("subcards")
    s, card = await _subcard(sid)
    if s["kind"] != "credencial_empleado" or card["user_id"] != user.id:
        raise HTTPException(status_code=403, detail="Solo el dueño emite credenciales de esta tarjeta")
    handle = body.username.strip().lstrip("@").lower()
    emp = await db.users.find_one({"username": {"$regex": f"^{re.escape(handle)}$", "$options": "i"}}, {"_id": 0, "id": 1, "username": 1, "name": 1})
    if not emp:
        raise HTTPException(status_code=404, detail={"code": "user_not_found", "message": f"No existe el @usuario {handle}"})
    if await db.subcard_entries.find_one({"card_id": card["id"], "kind": "credential", "status": "active", "data.user_id": emp["id"]}, {"_id": 1}):
        raise HTTPException(status_code=409, detail={"code": "already_credentialed", "message": f"@{emp['username']} ya tiene una credencial vigente en esta tarjeta"})
    cfg = s.get("config") or {}
    days = int(body.validity_days or cfg.get("validity_days") or 365)
    data = {"user_id": emp["id"], "username": emp["username"], "name": emp.get("name"), "role": body.role.strip()[:80], "location": body.location.strip()[:120], "issued_at": _iso(), "expires_at": (_now() + timedelta(days=days)).isoformat(), "business": card.get("title")}
    e = await _new_entry(s, card, "credential", {"user_id": emp["id"], "user_handle": f"@{emp['username']}", "user_name": emp.get("name")}, "active", data)
    await db.subcard_entries.update_one({"id": e["id"]}, {"$push": {"history": _hist(f"@{user.username}" if user.username else user.id, "issued")}})
    await _notify(emp["id"], "subcard_activity", "Nueva credencial de empleado", f"«{card.get('title')}» te acreditó como {data['role'] or 'parte del equipo'}. Ya puedes validar cupones y sellos.", "/mis-subtarjetas", {"entry_id": e["id"]})
    return _owner_entry(e)


@router.get("/verify/{code}")
async def verify_code(code: str):
    """Verificación pública por QR/código de una credencial de empleado."""
    e = await db.subcard_entries.find_one({"code": code.upper().strip(), "kind": "credential"}, {"_id": 0})
    if not e:
        return {"valid": False, "reason": "not_found"}
    d = e.get("data") or {}
    exp = _dt(d.get("expires_at"))
    valid = e["status"] == "active" and (not exp or exp > _now())
    return {"valid": valid, "reason": None if valid else ("revoked" if e["status"] != "active" else "expired"), "name": d.get("name"), "username": d.get("username"), "role": d.get("role"), "location": d.get("location"),
            "business": d.get("business") or e.get("card_title"), "card_id": e["card_id"], "issued_at": d.get("issued_at"), "expires_at": d.get("expires_at"), "code": e["code"]}


# ───────────────────────── bandeja del dueño / operador ─────────────────────────
@router.get("/{sid}/entries")
async def entries(sid: str, status: Optional[str] = None, user: User = Depends(get_current_user)):
    await FEAT.require("subcards")
    s, card = await _subcard(sid)
    await _require_operator(card, user)
    q = {"subcard_id": sid, **({"status": status} if status else {})}
    rows = await db.subcard_entries.find(q, {"_id": 0}).sort("created_at", -1).to_list(300)
    summary = {}
    for e in rows:
        summary[e["status"]] = summary.get(e["status"], 0) + 1
    return {"items": [_owner_entry(e) for e in rows], "summary": summary, "state": effective_state(s), "used": s.get("used", 0), "limit": (s.get("config") or {}).get("limit"), "is_owner": user.id == card["user_id"]}


OWNER_ONLY = {("affiliation", "permissions"), ("affiliation", "revoke"), ("affiliation", "approve"), ("affiliation", "reject"),
              ("commission", "approve"), ("commission", "reject"), ("commission", "mark_paid"), ("credential", "revoke"), ("inclusion", "approve"), ("inclusion", "reject")}


def _allowed_actions(e: dict, is_owner: bool = True) -> list:
    k, st = e["kind"], e["status"]
    table = {
        "interest": {"interested": ["attend", "close"]}, "catalog": {"requested": ["attend", "close"]}, "quote": {"received": ["attend", "close"]},
        "coupon": {"issued": ["redeem", "cancel"]}, "stamps": {"active": ["stamp"], "reward_ready": ["reward"]},
        "referral_claim": {"pending": ["release", "reject"]}, "booking": {"pending": ["confirm", "cancel"], "confirmed": ["complete", "cancel"]},
        "credential": {"active": ["revoke"]}, "inclusion": {"pending": ["approve", "reject"]},
        "membership": {"active": ["add_points", "suspend"], "suspended": ["reactivate"]},
        "affiliate": {"active": ["register_sale", "suspend"], "suspended": ["reactivate"]},
        "commission": {"pending": ["approve", "reject"], "approved": ["mark_paid"]},
        "affiliation": {"invited": ["revoke"], "requested": ["approve", "reject"], "active": ["permissions", "revoke"]},
    }
    acts = table.get(k, {}).get(st, [])
    return acts if is_owner else [a for a in acts if (k, a) not in OWNER_ONLY]


@router.post("/validate")
async def validate_code(body: CodeBody, user: User = Depends(get_current_user)):
    """Punto de venta: el operador escribe o escanea el código del visitante y recibe el registro con sus acciones posibles."""
    e = await db.subcard_entries.find_one({"code": body.code.upper().strip()}, {"_id": 0})
    if not e:
        raise HTTPException(status_code=404, detail={"code": "not_found", "message": "Código no encontrado"})
    card = await db.cards.find_one({"id": e["card_id"]}, {"_id": 0, "id": 1, "user_id": 1, "title": 1})
    await _require_operator(card, user)
    s = await db.subcards.find_one({"id": e["subcard_id"]}, {"_id": 0})
    return {"entry": _owner_entry(e), "actions": _allowed_actions(e, user.id == card["user_id"]), "subcard": {"title": (s.get("config") or {}).get("title"), "kind": s["kind"], "state": effective_state(s), "config": {k: v for k, v in (s.get("config") or {}).items() if k in ("discount", "goal", "reward", "min_amount", "interval_hours", "conditions", "eligibility")}} if s else None}


@router.post("/entries/{eid}/action")
async def entry_action(eid: str, body: ActionBody, user: User = Depends(get_current_user)):
    await FEAT.require("subcards")
    e = await db.subcard_entries.find_one({"id": eid}, {"_id": 0})
    if not e:
        raise HTTPException(status_code=404, detail="Registro no encontrado")
    card = await db.cards.find_one({"id": e["card_id"]}, {"_id": 0, "id": 1, "user_id": 1, "title": 1})
    await _require_operator(card, user)
    is_owner = user.id == card["user_id"]
    if not is_owner and (e["kind"], body.action) in OWNER_ONLY:
        raise HTTPException(status_code=403, detail={"code": "owner_only", "message": "Solo el dueño de la tarjeta puede hacer esto"})
    if body.action not in _allowed_actions(e, is_owner):
        raise HTTPException(status_code=409, detail={"code": "not_allowed", "message": f"«{body.action}» no aplica a un registro en estado «{e['status']}»"})
    s = await db.subcards.find_one({"id": e["subcard_id"]}, {"_id": 0})
    cfg = (s or {}).get("config") or {}
    by = f"@{user.username}" if getattr(user, "username", None) else user.id
    upd, push, note = {}, [], str(body.payload.get("note") or "")[:300]
    a = body.action
    if a == "redeem":
        if effective_state(s) in ("expired", "closed", "paused"):
            raise HTTPException(status_code=409, detail={"code": "coupon_unavailable", "message": "El cupón ya no está vigente"})
        upd = {"status": "redeemed", "data.redeemed_at": _iso(), "data.redeemed_by": by}
    elif a == "stamp":
        d = e["data"]
        if d.get("mode") == "visita" and cfg.get("interval_hours") and d.get("last_stamp_at"):
            last = _dt(d["last_stamp_at"])
            if last and _now() - last < timedelta(hours=float(cfg["interval_hours"])):
                raise HTTPException(status_code=409, detail={"code": "too_soon", "message": f"Debe pasar al menos {cfg['interval_hours']} h entre visitas"})
        if d.get("mode") == "compra" and cfg.get("min_amount"):
            amt = float(body.payload.get("amount") or 0)
            if amt < float(cfg["min_amount"]):
                raise HTTPException(status_code=409, detail={"code": "below_min", "message": f"La compra mínima para sellar es {cfg['min_amount']}"})
        n = int(d.get("stamps") or 0) + 1
        upd = {"data.stamps": n, "data.last_stamp_at": _iso(), "status": "reward_ready" if n >= int(d.get("goal") or 1) else "active"}
        note = note or (f"compra {body.payload.get('amount')}" if body.payload.get("amount") else "")
    elif a == "reward":
        upd = {"status": "active", "data.stamps": 0, "data.cycles": int(e["data"].get("cycles") or 0) + 1, "data.last_reward_at": _iso()}
        await _notify(e.get("user_id"), "subcard_activity", "¡Recompensa entregada!", f"Canjeaste «{e['data'].get('reward')}» en {card.get('title')}. Tu tarjeta de sellos empieza de nuevo.", "/mis-subtarjetas", {"entry_id": eid})
    elif a == "release":
        upd = {"status": "released", "data.released_at": _iso()}
        await db.subcard_entries.update_one({"id": e["data"].get("referrer_entry_id")}, {"$inc": {"data.released": 1}, "$set": {"updated_at": _iso()}})
        ref = await db.subcard_entries.find_one({"id": e["data"].get("referrer_entry_id")}, {"_id": 0, "user_id": 1, "data": 1})
        if ref:
            await _notify(ref.get("user_id"), "subcard_activity", "¡Tu recomendación fue confirmada!", f"{card.get('title')} liberó tu premio: {ref['data'].get('reward_referrer') or 'beneficio de referidos'}. Muéstralo con tu código {e['data'].get('ref_code')}.", "/mis-subtarjetas", {"entry_id": ref.get("id")})
        await _notify(e.get("user_id"), "subcard_activity", "Beneficio de referido liberado", f"{card.get('title')} confirmó tu {e['data'].get('qualifying_action') or 'acción'}." + (f" Tu beneficio: {e['data'].get('reward_referred')}." if e['data'].get('reward_referred') else ""), "/mis-subtarjetas", {"entry_id": eid})
    elif a == "add_points":
        d = e["data"]
        pts = int(body.payload.get("points") or 0)
        amt = float(body.payload.get("amount") or 0)
        if not pts:
            pts = int(cfg.get("points_per_visit") or 0) + (int(amt / 1000 * float(cfg.get("points_per_amount") or 0)) if amt else 0)
        if pts <= 0:
            raise HTTPException(status_code=400, detail={"code": "no_points", "message": "Indica puntos o un monto de compra"})
        total = int(d.get("points") or 0) + pts
        lvl = _tier_for(total, d.get("tiers") or _tiers(cfg))
        upd = {"data.points": total, "data.visits": int(d.get("visits") or 0) + 1, "data.spent": round(float(d.get("spent") or 0) + amt, 2), "data.last_visit_at": _iso(), **{f"data.{k}": v for k, v in lvl.items()}}
        note = note or f"+{pts} pts" + (f" · compra {amt:g}" if amt else "")
        if lvl["tier"] != d.get("tier"):
            await _notify(e.get("user_id"), "subcard_activity", "¡Subiste de nivel!", f"Ya eres {lvl['tier']} en {card.get('title')}" + (f": {lvl['benefit']}" if lvl.get("benefit") else "") + ".", "/mis-subtarjetas", {"entry_id": eid})
    elif a == "suspend":
        upd = {"status": "suspended"}
    elif a == "reactivate":
        upd = {"status": "active"}
    elif a == "register_sale":
        amt = float(body.payload.get("amount") or 0)
        if amt <= 0 and (cfg.get("commission_type") or "percent") == "percent":
            raise HTTPException(status_code=400, detail={"code": "no_amount", "message": "Indica el monto de la venta"})
        com = _commission(cfg, amt)
        c = await _new_entry(s, card, "commission", {"user_id": e.get("user_id"), "user_handle": e.get("user_handle"), "user_name": e.get("user_name")}, "pending",
                             {"affiliate_entry_id": eid, "affiliate_code": e["code"], "amount": amt, "commission": com, "commission_type": cfg.get("commission_type") or "percent", "commission_value": cfg.get("commission_value"), "conversion": cfg.get("conversion") or "venta", "note": note,
                              "approve_after": (_now() + timedelta(days=int(cfg.get("hold_days") or 0))).isoformat(), "registered_by": by})
        upd = {"data.conversions": int(e["data"].get("conversions") or 0) + 1, "data.last_conversion_at": _iso()}
        await _notify(e.get("user_id"), "subcard_activity", "Nueva comisión registrada", f"{card.get('title')} registró una {cfg.get('conversion') or 'venta'} por tu enlace: comisión {com:g}. Queda pendiente de aprobación.", "/mis-subtarjetas", {"entry_id": c["id"]})
    elif a == "mark_paid":
        upd = {"status": "paid", "data.paid_at": _iso(), "data.paid_by": by}
        await _notify(e.get("user_id"), "subcard_activity", "Comisión pagada", f"{card.get('title')} marcó como pagada tu comisión de {float(e['data'].get('commission') or 0):g}." + (f" {note}" if note else ""), "/mis-subtarjetas", {"entry_id": eid})
    elif a == "permissions":
        perms = [x for x in (body.payload.get("permissions") or []) if x in PERMISSIONS]
        role = str(body.payload.get("role") or e["data"].get("role") or "")[:60]
        upd = {"data.permissions": perms, "data.role": role}
    elif a == "reject":
        upd = {"status": "rejected"}
        if e["kind"] == "affiliation":
            await _notify(e.get("user_id"), "subcard_activity", "Afiliación no aceptada", f"«{card.get('title')}» no aceptó la afiliación de «{e['data'].get('card_title')}» por ahora.", f"/c/{card['id']}", {"entry_id": eid})
        if e["kind"] == "inclusion":
            await _notify(e.get("user_id"), "subcard_activity", "Solicitud no aceptada", f"«{card.get('title')}» no incluyó «{e['data'].get('card_title')}» por ahora.", f"/c/{card['id']}", {"entry_id": eid})
    elif a == "approve" and e["kind"] == "commission":
        upd = {"status": "approved", "data.approved_at": _iso()}
        await _notify(e.get("user_id"), "subcard_activity", "Comisión aprobada", f"{card.get('title')} aprobó tu comisión de {float(e['data'].get('commission') or 0):g}.", "/mis-subtarjetas", {"entry_id": eid})
    elif a == "approve" and e["kind"] == "affiliation":
        perms = [x for x in (body.payload.get("permissions") or []) if x in PERMISSIONS]
        upd = {"status": "active", "data.permissions": perms or e["data"].get("permissions") or [], "data.accepted_at": _iso()}
        await _notify(e.get("user_id"), "subcard_activity", "¡Afiliación aceptada!", f"«{e['data'].get('card_title') or 'Tu tarjeta'}» ya es {e['data'].get('role') or 'parte'} de «{card.get('title')}».", f"/c/{card['id']}", {"entry_id": eid})
    elif a == "approve":
        from utils.antesala import validate_refs
        inc = await db.subcards.find_one({"card_id": card["id"], "kind": "tarjetas_incluidas", "status": {"$nin": ["deleted", "closed"]}}, {"_id": 0})
        if not inc:
            raise HTTPException(status_code=409, detail={"code": "no_included_subcard", "message": "Crea primero la subtarjeta «Tarjetas incluidas» de la antesala"})
        cards = list((inc.get("config") or {}).get("cards") or [])
        link = f"/c/{e['data']['card_id']}"
        if not any(e["data"]["card_id"] in str(c) for c in cards):
            cards.append(link)
        ids = await validate_refs({"id": card["id"], "user_id": card["user_id"]}, cards)
        await db.subcards.update_one({"id": inc["id"]}, {"$set": {"config.cards": cards, "config.card_ids": ids, "updated_at": _iso()}, "$push": {"audit": {"at": _iso(), "by": user.id, "by_handle": by, "action": "edited", "fields": ["cards"], "note": f"inclusión aprobada {link}"}}})
        upd = {"status": "approved", "data.approved_at": _iso()}
        await _notify(e.get("user_id"), "subcard_activity", "¡Tu tarjeta entró a la antesala!", f"«{e['data'].get('card_title')}» ya aparece en «{card.get('title')}».", f"/c/{card['id']}", {"entry_id": eid})
    elif a == "confirm":
        upd = {"status": "confirmed", "data.confirmed_at": _iso()}
        await _notify(e.get("user_id"), "subcard_activity", "Reserva confirmada", f"{card.get('title')} confirmó tu reserva del {_slot_label(e)}.", "/mis-subtarjetas", {"entry_id": eid})
    elif a == "complete":
        upd = {"status": "completed", "data.completed_at": _iso()}
    elif a == "cancel":
        upd = {"status": "cancelled"}
        if e["kind"] in ("booking", "coupon"):
            await _release(e["subcard_id"])
        if e["kind"] == "booking":
            await _notify(e.get("user_id"), "subcard_activity", "Reserva cancelada", f"{card.get('title')} canceló tu reserva del {_slot_label(e)}." + (f" {note}" if note else ""), "/mis-subtarjetas", {"entry_id": eid})
    elif a == "revoke":
        upd = {"status": "revoked", "data.revoked_at": _iso()}
        if e["kind"] == "affiliation":
            await _notify(e.get("user_id"), "subcard_activity", "Afiliación retirada", f"«{card.get('title')}» retiró la afiliación de «{e['data'].get('card_title') or 'tu tarjeta'}».", "/mis-subtarjetas", {"entry_id": eid})
        else:
            await _notify(e["data"].get("user_id"), "subcard_activity", "Credencial retirada", f"Tu credencial en «{card.get('title')}» fue retirada.", "/mis-subtarjetas", {"entry_id": eid})
    elif a == "attend":
        upd = {"status": "attended"}
    elif a == "close":
        upd = {"status": "closed"}
    upd["updated_at"] = _iso()
    push.append(_hist(by, a, note))
    await db.subcard_entries.update_one({"id": eid}, {"$set": upd, "$push": {"history": {"$each": push}}})
    out = await db.subcard_entries.find_one({"id": eid}, {"_id": 0})
    return {"entry": _owner_entry(out), "actions": _allowed_actions(out)}


# ───────────────────────── avisos de antesala → seguidores ─────────────────────────
async def notify_followers(card_id: str, title: str, body: str):
    rows = await db.subcard_entries.find({"card_id": card_id, "kind": "follow", "status": "active"}, {"_id": 0, "user_id": 1}).to_list(2000)
    for r in rows:
        await _notify(r.get("user_id"), "subcard_notice", title, body, f"/c/{card_id}", {"card_id": card_id})
    return len(rows)


@router.get("/antesala/{card_id}")
async def antesala_public(card_id: str, pin: Optional[str] = Query(None), user: Optional[User] = Depends(get_current_user_optional)):
    """Vista pública de una antesala: acceso, tarjetas incluidas resueltas y destacada."""
    if not await FEAT.is_on("antesala"):
        return {"enabled": False, "cards": [], "locked": False}
    from utils.antesala import resolve_public
    card = await db.cards.find_one({"id": card_id, "card_type": "antesala"}, {"_id": 0, "id": 1, "user_id": 1, "is_public": 1, "is_draft": 1})
    if not card:
        raise HTTPException(status_code=404, detail="Antesala no encontrada")
    if not (user and user.id == card["user_id"]) and (not card.get("is_public") or card.get("is_draft")):
        raise HTTPException(status_code=404, detail="Antesala no disponible")
    out = await resolve_public(card_id, user.id if user else None, pin)
    following = bool(user and await db.subcard_entries.find_one({"card_id": card_id, "kind": "follow", "user_id": user.id, "status": "active"}, {"_id": 1}))
    return {"enabled": True, **out, "following": following}


# ───────────────────────── Fase 5 · afiliaciones de empresa ─────────────────────────
async def _mini_card(c: dict) -> dict:
    return {"id": c["id"], "title": c.get("title"), "subtitle": c.get("subtitle"), "card_type": c.get("card_type"), "avatar_url": c.get("avatar_url"), "banner_url": c.get("banner_url"),
            "color": ((c.get("card_design") or {}).get("background") or {}).get("color") or c.get("background_color"), "url": f"/c/{c['id']}"}


@router.post("/{sid}/affiliations", status_code=201)
async def invite_affiliation(sid: str, body: AffiliationIn, user: User = Depends(get_current_user)):
    """La empresa invita a una tarjeta (enlace /c/…) o a un @usuario como empleado, sede o aliado, con permisos."""
    await FEAT.require("subcards")
    s, card = await _subcard(sid)
    if s["kind"] != "afiliaciones" or card["user_id"] != user.id:
        raise HTTPException(status_code=403, detail="Solo el dueño de la empresa invita afiliados")
    from utils.antesala import ref_to_id
    target_card, target_user = None, None
    if body.card:
        target_card = await db.cards.find_one({"id": ref_to_id(body.card)}, {"_id": 0, "id": 1, "title": 1, "card_type": 1, "user_id": 1})
        if not target_card:
            raise HTTPException(status_code=404, detail={"code": "card_not_found", "message": "No encontramos esa tarjeta"})
        target_user = await db.users.find_one({"id": target_card["user_id"]}, {"_id": 0, "id": 1, "username": 1, "name": 1})
    elif body.username:
        handle = body.username.strip().lstrip("@").lower()
        target_user = await db.users.find_one({"username": {"$regex": f"^{re.escape(handle)}$", "$options": "i"}}, {"_id": 0, "id": 1, "username": 1, "name": 1})
        if not target_user:
            raise HTTPException(status_code=404, detail={"code": "user_not_found", "message": f"No existe el @usuario {handle}"})
    else:
        raise HTTPException(status_code=400, detail="Indica el enlace de una tarjeta o un @usuario")
    if target_user["id"] == user.id:
        raise HTTPException(status_code=400, detail={"code": "self", "message": "No puedes afiliar tu propia cuenta"})
    dup_q = {"card_id": card["id"], "kind": "affiliation", "status": {"$in": ["invited", "requested", "active"]}, **({"data.card_id": target_card["id"]} if target_card else {"user_id": target_user["id"], "data.card_id": None})}
    if await db.subcard_entries.find_one(dup_q, {"_id": 1}):
        raise HTTPException(status_code=409, detail={"code": "already_affiliated", "message": "Ya existe una afiliación o invitación para esa tarjeta"})
    perms = [x for x in body.permissions if x in PERMISSIONS]
    data = {"card_id": (target_card or {}).get("id"), "card_title": (target_card or {}).get("title") or target_user.get("name") or f"@{target_user.get('username')}", "card_type": (target_card or {}).get("card_type"), "role": body.role.strip()[:60] or "Empleado", "permissions": perms, "note": body.note.strip()[:300], "invited_by": f"@{user.username}" if user.username else user.id}
    ident = {"user_id": target_user["id"], "user_handle": f"@{target_user['username']}" if target_user.get("username") else None, "user_name": target_user.get("name")}
    e = await _new_entry(s, card, "affiliation", ident, "invited", data)
    await _notify(target_user["id"], "subcard_activity", "Invitación de afiliación", f"«{card.get('title')}» te invita como {data['role']}" + (f" con «{target_card['title']}»" if target_card else "") + ". Acepta o rechaza en Mis subtarjetas.", "/mis-subtarjetas", {"entry_id": e["id"]})
    return _owner_entry(e)


@router.post("/entries/{eid}/respond")
async def respond_affiliation(eid: str, body: RespondBody, user: User = Depends(get_current_user)):
    """El invitado acepta o rechaza la afiliación."""
    e = await db.subcard_entries.find_one({"id": eid, "kind": "affiliation"}, {"_id": 0})
    if not e or e.get("user_id") != user.id:
        raise HTTPException(status_code=404, detail="Invitación no encontrada")
    if e["status"] != "invited":
        raise HTTPException(status_code=409, detail={"code": "not_invited", "message": "Esta invitación ya fue respondida"})
    st = "active" if body.accept else "declined"
    await db.subcard_entries.update_one({"id": eid}, {"$set": {"status": st, "updated_at": _iso(), **({"data.accepted_at": _iso()} if body.accept else {})}, "$push": {"history": _hist(_who(e), st)}})
    await _notify(e["owner_id"], "subcard_activity", "Afiliación aceptada" if body.accept else "Afiliación rechazada", f"{_who(e)} {'aceptó' if body.accept else 'rechazó'} ser {e['data'].get('role')} de «{e.get('card_title')}»", f"/cards/{e['card_id']}/edit?tab=subcards", {"entry_id": eid})
    return _public_entry(await db.subcard_entries.find_one({"id": eid}, {"_id": 0}))


@router.get("/affiliations/{card_id}")
async def affiliations_public(card_id: str, user: Optional[User] = Depends(get_current_user_optional)):
    """Directorio público de afiliados de una empresa (tarjetas activas agrupadas por rol)."""
    await FEAT.require("subcards")
    card = await db.cards.find_one({"id": card_id}, {"_id": 0, "id": 1, "user_id": 1, "is_public": 1, "is_draft": 1, "title": 1})
    if not card:
        raise HTTPException(status_code=404, detail="Tarjeta no encontrada")
    owner = bool(user and user.id == card["user_id"])
    if not owner and (not card.get("is_public") or card.get("is_draft")):
        raise HTTPException(status_code=404, detail="Tarjeta no disponible")
    sub = await db.subcards.find_one({"card_id": card_id, "kind": "afiliaciones", "status": {"$nin": ["deleted", "closed"]}}, {"_id": 0})
    cfg = (sub or {}).get("config") or {}
    if not sub or ((cfg.get("public_directory") or "yes") != "yes" and not owner):
        return {"enabled": bool(sub), "public": False, "roles": [], "groups": [], "accept_requests": (cfg.get("accept_requests") or "yes") == "yes"}
    rows = await db.subcard_entries.find({"card_id": card_id, "kind": "affiliation", "status": "active"}, {"_id": 0}).sort("created_at", 1).to_list(300)
    ids = [r["data"].get("card_id") for r in rows if r["data"].get("card_id")]
    cards = {c["id"]: c async for c in db.cards.find({"id": {"$in": ids}, "is_public": True, "is_draft": {"$ne": True}}, {"_id": 0, "id": 1, "title": 1, "subtitle": 1, "card_type": 1, "avatar_url": 1, "banner_url": 1, "card_design.background.color": 1, "background_color": 1})}
    groups: dict = {}
    for r in rows:
        d = r["data"]; c = cards.get(d.get("card_id"))
        item = {"id": r["id"], "role": d.get("role") or "Afiliado", "handle": r.get("user_handle"), "name": r.get("user_name"), "card": await _mini_card(c) if c else None, "permissions": d.get("permissions") if owner else None}
        groups.setdefault(item["role"], []).append(item)
    roles = list(cfg.get("roles") or []) or list(groups.keys())
    for k in groups:
        if k not in roles:
            roles.append(k)
    my_request = None
    if user and not owner:
        mine_ = await db.subcard_entries.find_one({"card_id": card_id, "kind": "affiliation", "user_id": user.id, "status": {"$in": ["requested", "invited", "active"]}}, {"_id": 0})
        my_request = _public_entry(mine_) if mine_ else None
    return {"enabled": True, "public": True, "subcard_id": sub["id"], "roles": roles, "groups": [{"role": r, "items": groups.get(r, [])} for r in roles if groups.get(r)], "total": len(rows), "accept_requests": (cfg.get("accept_requests") or "yes") == "yes", "my_request": my_request}
