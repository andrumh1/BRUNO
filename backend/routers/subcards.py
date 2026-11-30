"""Motor de subtarjetas (Sección 2): instancias por tarjeta con configuración, estados (borrador · publicada · pausada · vencida · agotada · cerrada),
visibilidad, orden, auditoría (@usuario, fecha, acción) y vista pública con el estado real calculado en el servidor.
Ambas rutas de entrada (editor de la tarjeta y gestión del negocio) editan el mismo registro."""
import logging
import secrets
import uuid
from datetime import datetime, timezone
from typing import Optional, Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from models.user import User
from utils.database import db
from utils.security import get_current_user, get_current_user_optional
from utils import features as FEAT
from utils.subcards_catalog import catalog_for, kind_def, BY_TYPE

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/subcards", tags=["subcards"])

STATES = ("draft", "published", "paused", "closed")
BUSINESS_TYPES = ("negocio", "empresarial", "antesala")


def _now():
    return datetime.now(timezone.utc)


async def ensure_indexes():
    await db.subcards.create_index([("card_id", 1), ("order", 1)])
    await db.subcards.create_index("owner_id")


def _parse_dt(v):
    if not v:
        return None
    try:
        return datetime.fromisoformat(str(v).replace("Z", "+00:00"))
    except ValueError:
        return None


def effective_state(s: dict, now: Optional[datetime] = None) -> str:
    """Estado real: el servidor aplica vencimiento y cupos agotados aunque el dueño no haya tocado nada."""
    now = now or _now()
    st = s.get("status") or "draft"
    if st in ("draft", "paused", "closed"):
        return st
    cfg = s.get("config") or {}
    ends = _parse_dt(cfg.get("ends_at"))
    starts = _parse_dt(cfg.get("starts_at"))
    if ends and ends.tzinfo is None:
        ends = ends.replace(tzinfo=timezone.utc)
    if starts and starts.tzinfo is None:
        starts = starts.replace(tzinfo=timezone.utc)
    if ends and ends < now:
        return "expired"
    lim = cfg.get("limit")
    try:
        lim = int(lim) if lim not in (None, "") else None
    except (TypeError, ValueError):
        lim = None
    if lim is not None and int(s.get("used") or 0) >= lim:
        return "exhausted"
    if starts and starts > now:
        return "scheduled"
    return "active"


def _audit(user: User, action: str, extra: Optional[dict] = None) -> dict:
    return {"at": _now().isoformat(), "by": user.id, "by_handle": f"@{user.username}" if getattr(user, "username", None) else (user.name or user.id), "action": action, **(extra or {})}


async def _own_card(card_id: str, user: User) -> dict:
    c = await db.cards.find_one({"id": card_id, "user_id": user.id}, {"_id": 0, "id": 1, "card_type": 1, "title": 1, "user_id": 1, "is_draft": 1, "is_public": 1})
    if not c:
        raise HTTPException(status_code=404, detail="Tarjeta no encontrada")
    return c


def _validate(defn: dict, config: dict, publishing: bool) -> dict:
    """Normaliza por esquema. Al publicar, exige los campos obligatorios y un destino válido para el botón público."""
    clean = {}
    for f in defn["fields"]:
        v = config.get(f["key"])
        t = f["type"]
        if t == "number":
            if v in (None, ""):
                v = None
            else:
                try:
                    v = float(v)
                    v = int(v) if v.is_integer() else v
                except (TypeError, ValueError):
                    raise HTTPException(status_code=400, detail=f"«{f['label']['es']}» debe ser un número")
        elif t == "toggle":
            v = bool(v) if v is not None else f.get("default", False)
        elif t == "list":
            v = [str(x).strip() for x in (v or []) if str(x).strip()] if isinstance(v, list) else [s.strip() for s in str(v or "").split("\n") if s.strip()]
        elif t == "select":
            allowed = [o["value"] for o in f.get("options", [])]
            v = v if v in allowed else f.get("default", allowed[0] if allowed else None)
        else:
            v = str(v).strip() if v not in (None, "") else ""
            if t == "url" and v and not (v.startswith(("http://", "https://", "chat", "mailto:", "tel:", "wa.me", "https://wa.me")) or v == "chat"):
                raise HTTPException(status_code=400, detail=f"«{f['label']['es']}» debe ser un enlace válido o «chat»")
        if publishing and f.get("required") and (v in (None, "", []) ):
            raise HTTPException(status_code=400, detail={"code": "missing_field", "field": f["key"], "message": f"Completa «{f['label']['es']}» antes de publicar"})
        clean[f["key"]] = v
    if publishing and clean.get("cta_label") and not clean.get("cta_url"):
        raise HTTPException(status_code=400, detail={"code": "missing_field", "field": "cta_url", "message": "El botón necesita un destino (enlace, WhatsApp o «chat»)"})
    return clean


async def _kind_rules(card: dict, kind: str, cfg: dict, publishing: bool) -> dict:
    """Reglas asíncronas por tipo de subtarjeta (Antesala: referencias validadas sin ciclos, destacada incluida, PIN presente)."""
    from utils.antesala import validate_refs, ref_to_id
    if kind == "tarjetas_incluidas" and (cfg.get("cards") or publishing):
        ids = await validate_refs({"id": card["id"], "user_id": card["user_id"]}, cfg.get("cards") or [])
        cfg["card_ids"] = ids
    elif kind == "destacada" and cfg.get("card"):
        from utils.antesala import included_ids
        fid = ref_to_id(cfg["card"])
        if not fid or (publishing and fid not in await included_ids(card["id"])):
            raise HTTPException(status_code=400, detail={"code": "not_included", "message": "La tarjeta destacada debe estar en «Tarjetas incluidas»"})
        cfg["card_id"] = fid
    elif kind == "acceso" and publishing and cfg.get("mode") == "pin" and not (cfg.get("pin") or "").strip():
        raise HTTPException(status_code=400, detail={"code": "missing_field", "field": "pin", "message": "Define el PIN de acceso antes de publicar"})
    return cfg


def _out(s: dict) -> dict:
    s = dict(s)
    s["state"] = effective_state(s)
    s["audit"] = (s.get("audit") or [])[-10:]
    return s


FLOW_KINDS = {"promocion", "combos", "cupon", "sellos_compra", "sellos_visita", "referidos", "catalogo", "reservas", "cotizacion", "credencial_empleado", "solicitud_inclusion", "avisos_antesala", "compartir", "membresia", "afiliados", "afiliaciones"}


def _public(s: dict, owner_handle: Optional[str]) -> dict:
    cfg = s.get("config") or {}
    cta = cfg.get("cta_url") or ""
    label = cfg.get("cta_label")
    if (not cta or cta == "chat") and owner_handle:  # sin destino propio, el visitante siempre puede escribir al dueño
        cta = f"/chat?to={owner_handle}"
        if not label and s["kind"] not in FLOW_KINDS:  # con flujo propio, la etiqueta la pone el cliente en su idioma
            label = "Escribir"
    return {"id": s["id"], "kind": s["kind"], "name": s.get("name"), "title": cfg.get("title"), "description": cfg.get("description"), "image": cfg.get("image"), "state": effective_state(s),
            "starts_at": cfg.get("starts_at"), "ends_at": cfg.get("ends_at"), "limit": cfg.get("limit"), "used": s.get("used", 0), "cta_label": label, "cta_url": cta, "action": s.get("action"),
            "public_fields": {k: v for k, v in cfg.items() if k not in ("title", "description", "image", "visibility", "starts_at", "ends_at", "limit", "cta_label", "cta_url", "exact_address", "pin", "card_ids", "card_id", "invited") and v not in (None, "", []) and not isinstance(v, bool)}}


# ───────────────────────── catálogo ─────────────────────────
@router.get("/catalog/{card_type}")
async def get_catalog(card_type: str):
    await FEAT.require("subcards")
    items = catalog_for(card_type)
    if not items:
        raise HTTPException(status_code=404, detail="Este tipo de tarjeta no tiene subtarjetas")
    return {"card_type": card_type, "items": items}


@router.get("/types")
async def types_summary():
    return {"types": {t: len(v) for t, v in BY_TYPE.items()}, "enabled": await FEAT.is_on("subcards")}


# ───────────────────────── entrada desde el negocio ─────────────────────────
@router.get("/business-cards")
async def business_cards(user: User = Depends(get_current_user)):
    """Tarjetas principales de Negocio/Empresa del usuario para elegir desde la gestión del negocio (misma edición, mismo registro)."""
    await FEAT.require("subcards")
    rows = await db.cards.find({"user_id": user.id, "card_type": {"$in": list(BUSINESS_TYPES)}}, {"_id": 0, "id": 1, "title": 1, "card_type": 1, "is_draft": 1, "avatar_url": 1, "store_id": 1}).sort("created_at", -1).to_list(50)
    counts = {r["_id"]: r["n"] async for r in db.subcards.aggregate([{"$match": {"card_id": {"$in": [c["id"] for c in rows]}, "status": {"$ne": "deleted"}}}, {"$group": {"_id": "$card_id", "n": {"$sum": 1}}}])}
    return {"items": [{**c, "subcards": counts.get(c["id"], 0)} for c in rows]}


# ───────────────────────── CRUD del dueño ─────────────────────────
class SubcardIn(BaseModel):
    kind: str
    config: dict = {}
    status: Optional[str] = None


class SubcardPatch(BaseModel):
    config: Optional[dict] = None
    status: Optional[str] = None


class ReorderBody(BaseModel):
    ids: list


@router.get("/cards/{card_id}")
async def list_mine(card_id: str, user: User = Depends(get_current_user)):
    await FEAT.require("subcards")
    card = await _own_card(card_id, user)
    rows = await db.subcards.find({"card_id": card_id, "status": {"$ne": "deleted"}}, {"_id": 0}).sort("order", 1).to_list(200)
    return {"card": card, "items": [_out(s) for s in rows], "catalog": catalog_for(card["card_type"])}


@router.post("/cards/{card_id}", status_code=201)
async def create_subcard(card_id: str, body: SubcardIn, user: User = Depends(get_current_user)):
    await FEAT.require("subcards")
    card = await _own_card(card_id, user)
    defn = kind_def(card["card_type"], body.kind)
    if not defn:
        raise HTTPException(status_code=400, detail="Esa subtarjeta no está disponible para este tipo de tarjeta")
    if not defn["multi"] and await db.subcards.find_one({"card_id": card_id, "kind": body.kind, "status": {"$nin": ["closed", "deleted"]}}, {"_id": 0, "id": 1}):
        raise HTTPException(status_code=409, detail={"code": "single_instance", "message": f"«{defn['name']['es']}» solo admite una instancia por tarjeta"})
    publishing = body.status == "published"
    cfg = _validate(defn, body.config or {}, publishing)
    cfg = await _kind_rules(card, body.kind, cfg, publishing)
    if not cfg.get("title"):
        cfg["title"] = defn["name"]["es"]
    if body.kind == "cupon" and not cfg.get("code"):
        cfg["code"] = f"BRUNO-{secrets.token_hex(3).upper()}"
    for f in defn["fields"]:
        if cfg.get(f["key"]) in (None, "", []) and f.get("default") is not None:
            cfg[f["key"]] = f["default"]
    n = await db.subcards.count_documents({"card_id": card_id, "status": {"$ne": "deleted"}})
    ts = _now().isoformat()
    s = {"id": str(uuid.uuid4()), "card_id": card_id, "owner_id": user.id, "card_type": card["card_type"], "kind": body.kind, "name": defn["name"], "action": defn["action"], "config": cfg,
         "status": "published" if publishing else "draft", "used": 0, "order": n, "created_at": ts, "updated_at": ts, "created_by": user.id, "updated_by": user.id,
         "audit": [_audit(user, "created"), *([_audit(user, "published")] if publishing else [])]}
    await db.subcards.insert_one(dict(s))
    if publishing and body.kind == "avisos_antesala":
        await _notice_followers(card_id, cfg)
    return _out(s)


async def _notice_followers(card_id: str, cfg: dict):
    from routers.subcard_flows import notify_followers
    card = await db.cards.find_one({"id": card_id}, {"_id": 0, "title": 1})
    await notify_followers(card_id, f"Aviso de {(card or {}).get('title') or 'la antesala'}", f"{cfg.get('title') or 'Novedad'}" + (f" · {cfg.get('description')}" if cfg.get("description") else ""))


async def _own_subcard(sid: str, user: User) -> dict:
    s = await db.subcards.find_one({"id": sid, "status": {"$ne": "deleted"}}, {"_id": 0})
    if not s:
        raise HTTPException(status_code=404, detail="Subtarjeta no encontrada")
    if s["owner_id"] != user.id:
        raise HTTPException(status_code=403, detail="No puedes editar esta subtarjeta")
    return s


@router.get("/{sid}")
async def get_subcard(sid: str, user: User = Depends(get_current_user)):
    await FEAT.require("subcards")
    return _out(await _own_subcard(sid, user))


@router.put("/{sid}")
async def update_subcard(sid: str, body: SubcardPatch, user: User = Depends(get_current_user)):
    await FEAT.require("subcards")
    s = await _own_subcard(sid, user)
    defn = kind_def(s["card_type"], s["kind"])
    new_status = body.status if body.status in STATES else None
    publishing = (new_status or s["status"]) == "published"
    cfg = _validate(defn, {**(s.get("config") or {}), **(body.config or {})}, publishing) if body.config is not None or publishing else s.get("config") or {}
    if body.config is not None or publishing:
        cfg = await _kind_rules({"id": s["card_id"], "user_id": s["owner_id"]}, s["kind"], cfg, publishing)
    changed = sorted(k for k in cfg if cfg.get(k) != (s.get("config") or {}).get(k))
    upd = {"config": cfg, "updated_at": _now().isoformat(), "updated_by": user.id}
    audit = []
    if changed:
        audit.append(_audit(user, "edited", {"fields": changed}))
    if new_status and new_status != s["status"]:
        upd["status"] = new_status
        audit.append(_audit(user, new_status))
    await db.subcards.update_one({"id": sid}, {"$set": upd, **({"$push": {"audit": {"$each": audit}}} if audit else {})})
    return _out(await db.subcards.find_one({"id": sid}, {"_id": 0}))


class StatusBody(BaseModel):
    action: str  # publish | pause | resume | close | reopen


@router.post("/{sid}/status")
async def set_status(sid: str, body: StatusBody, user: User = Depends(get_current_user)):
    await FEAT.require("subcards")
    s = await _own_subcard(sid, user)
    target = {"publish": "published", "resume": "published", "pause": "paused", "close": "closed", "reopen": "draft"}.get(body.action)
    if not target:
        raise HTTPException(status_code=400, detail="Acción no válida")
    if target == "published":
        _validate(kind_def(s["card_type"], s["kind"]), s.get("config") or {}, True)
        await _kind_rules({"id": s["card_id"], "user_id": s["owner_id"]}, s["kind"], dict(s.get("config") or {}), True)
    await db.subcards.update_one({"id": sid}, {"$set": {"status": target, "updated_at": _now().isoformat(), "updated_by": user.id}, "$push": {"audit": _audit(user, body.action)}})
    if body.action == "publish" and s["kind"] == "avisos_antesala":
        await _notice_followers(s["card_id"], s.get("config") or {})
    return _out(await db.subcards.find_one({"id": sid}, {"_id": 0}))


@router.delete("/{sid}", status_code=204)
async def delete_subcard(sid: str, user: User = Depends(get_current_user)):
    await FEAT.require("subcards")
    s = await _own_subcard(sid, user)
    if int(s.get("used") or 0) > 0:
        raise HTTPException(status_code=409, detail={"code": "has_history", "message": "Esta subtarjeta ya tiene uso registrado: ciérrala en vez de borrarla para conservar el historial"})
    await db.subcards.update_one({"id": sid}, {"$set": {"status": "deleted", "updated_at": _now().isoformat(), "updated_by": user.id}, "$push": {"audit": _audit(user, "deleted")}})
    return None


@router.put("/cards/{card_id}/reorder")
async def reorder(card_id: str, body: ReorderBody, user: User = Depends(get_current_user)):
    await FEAT.require("subcards")
    await _own_card(card_id, user)
    for i, sid in enumerate(body.ids):
        await db.subcards.update_one({"id": sid, "card_id": card_id}, {"$set": {"order": i}})
    rows = await db.subcards.find({"card_id": card_id, "status": {"$ne": "deleted"}}, {"_id": 0}).sort("order", 1).to_list(200)
    return {"items": [_out(s) for s in rows]}


# ───────────────────────── vista pública ─────────────────────────
@router.get("/public/{card_id}")
async def public_list(card_id: str, current_user: Optional[User] = Depends(get_current_user_optional)):
    """Subtarjetas publicadas de una tarjeta pública, con su estado real. Las privadas solo las ve el dueño."""
    if not await FEAT.is_on("subcards"):
        return {"items": [], "enabled": False}
    card = await db.cards.find_one({"id": card_id}, {"_id": 0, "id": 1, "user_id": 1, "is_public": 1, "is_draft": 1, "card_type": 1})
    if not card:
        return {"items": [], "enabled": True}
    owner = bool(current_user and current_user.id == card["user_id"])
    if not owner and (not card.get("is_public") or card.get("is_draft")):
        return {"items": [], "enabled": True}
    u = await db.users.find_one({"id": card["user_id"]}, {"_id": 0, "username": 1})
    q: dict[str, Any] = {"card_id": card_id, "status": {"$in": ["published", "paused"]}}
    if not owner:
        q["config.visibility"] = {"$ne": "private"}
    if card.get("card_type") == "antesala":
        q["kind"] = {"$nin": ["tarjetas_incluidas", "destacada", "acceso"]}  # las dibuja el bloque Antesala, no la lista genérica
    rows = await db.subcards.find(q, {"_id": 0}).sort("order", 1).to_list(100)
    return {"items": [_public(s, (u or {}).get("username")) for s in rows], "enabled": True, "owner": owner, "owner_handle": (u or {}).get("username")}
