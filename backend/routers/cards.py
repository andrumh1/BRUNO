"""Cards CRUD + QR (extracted from server.py).

Handles the digital business cards of Bruno users: create, list mine,
list public, explore, reorder, get single, update, delete, and generate
a branded QR code that deep-links to `/c/{card_id}`.
"""
from fastapi import APIRouter, HTTPException, Depends, status
from pydantic import BaseModel, Field, ConfigDict
from typing import List, Optional
from datetime import datetime, timezone
import uuid
import io
import base64
import os
import logging
from pathlib import Path

import qrcode
from PIL import Image

import sys
sys.path.insert(0, '/app/backend')

from utils.database import db
from utils.security import get_current_user, get_current_user_optional
from utils.card_design import ensure_design, DESIGN_VERSION
from utils import premium_templates as PT
from models.user import User
from utils import search_sync

router = APIRouter(prefix="/cards", tags=["cards"])
logger = logging.getLogger(__name__)
ROOT_DIR = Path(__file__).parent.parent


# ─── Models (duplicated to keep the router self-contained) ─────────────

class SocialLink(BaseModel):
    type: str
    label: str
    url: str
    icon: Optional[str] = None


class ContactInfo(BaseModel):
    phone: Optional[str] = None
    email: Optional[str] = None
    whatsapp: Optional[str] = None
    website: Optional[str] = None
    company: Optional[str] = None
    address: Optional[str] = None
    city: Optional[str] = None
    country: Optional[str] = None


class Card(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    card_type: str
    title: str = ""
    subtitle: Optional[str] = None
    description: Optional[str] = None
    avatar_url: Optional[str] = None
    banner_url: Optional[str] = None
    banner_credit: Optional[dict] = None
    verification_status: Optional[str] = None
    gallery_photos: List[str] = []
    gallery_credits: Optional[dict] = None
    background_color: str = "#FF6B35"
    text_color: str = "#FFFFFF"
    social_links: Optional[List[SocialLink]] = []
    contact_info: Optional[ContactInfo] = None
    location: Optional[dict] = None
    locations: List[dict] = []
    template_id: str = "default"
    custom_fields: Optional[dict] = None
    is_public: bool = True
    show_in_feed: bool = True
    is_animated: bool = True
    is_draft: bool = False
    card_design: Optional[dict] = None
    card_design_version: int = 1
    gallery_videos: List[dict] = []
    links: List[dict] = []
    showcase: Optional[dict] = None
    legacy_template: Optional[str] = None
    gallery_videos: List[dict] = []  # premium: [{url, poster, duration}] ≤ 3 clips · ≤ 30 s cada uno · ≤ 90 s en total
    card_design_free_backup: Optional[dict] = None  # última plantilla gratuita (se muestra al público mientras la premium no esté pagada)
    premium_locked: bool = False  # la plantilla premium elegida aún no está pagada para esta tarjeta
    premium_template: Optional[str] = None
    premium_licensed: bool = False
    store_id: Optional[str] = None  # tienda del MALL vinculada (botón «Ver tienda»); None = todas las tiendas activas del dueño
    has_draft: bool = False  # tarjeta publicada con cambios sin publicar (copia de trabajo en `draft`)
    draft_updated_at: Optional[str] = None
    editor_pos: Optional[dict] = None  # {tab, step}: dónde iba el dueño en el editor
    owner_username: Optional[str] = None  # @usuario del dueño (solo lectura; para la imagen de compartir)
    short_code: Optional[str] = None  # enlace corto /l/<code> (se crea bajo demanda)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    views: int = 0


class CardCreate(BaseModel):
    card_type: str
    title: str = ""
    subtitle: Optional[str] = None
    description: Optional[str] = None
    avatar_url: Optional[str] = None
    banner_url: Optional[str] = None
    banner_credit: Optional[dict] = None
    verification_status: Optional[str] = None
    gallery_photos: List[str] = []
    gallery_credits: Optional[dict] = None
    background_color: str = "#FF6B35"
    text_color: str = "#FFFFFF"
    social_links: Optional[List[SocialLink]] = []
    contact_info: Optional[ContactInfo] = None
    location: Optional[dict] = None
    locations: List[dict] = []
    template_id: str = "default"
    custom_fields: Optional[dict] = None
    is_public: bool = True
    show_in_feed: bool = True
    is_animated: bool = True
    is_draft: bool = False
    card_design: Optional[dict] = None
    card_design_version: int = 1
    links: List[dict] = []
    showcase: Optional[dict] = None


class CardUpdate(BaseModel):
    title: Optional[str] = None
    subtitle: Optional[str] = None
    description: Optional[str] = None
    avatar_url: Optional[str] = None
    banner_url: Optional[str] = None
    banner_credit: Optional[dict] = None
    verification_status: Optional[str] = None
    gallery_photos: Optional[List[str]] = None
    gallery_credits: Optional[dict] = None
    background_color: Optional[str] = None
    text_color: Optional[str] = None
    social_links: Optional[List[SocialLink]] = None
    contact_info: Optional[ContactInfo] = None
    location: Optional[dict] = None
    locations: Optional[List[dict]] = None
    template_id: Optional[str] = None
    custom_fields: Optional[dict] = None
    is_public: Optional[bool] = None
    show_in_feed: Optional[bool] = None
    is_animated: Optional[bool] = None
    is_draft: Optional[bool] = None
    card_design: Optional[dict] = None
    card_design_version: Optional[int] = None
    gallery_videos: Optional[List[dict]] = None
    store_id: Optional[str] = None
    card_type: Optional[str] = None
    links: Optional[List[dict]] = None
    showcase: Optional[dict] = None


class ReorderRequest(BaseModel):
    card_ids: List[str]


class DraftUpdate(CardUpdate):
    editor_pos: Optional[dict] = None


# ─── Helpers ──────────────────────────────────────────────────────────

NOT_DRAFT = {"is_draft": {"$ne": True}}


def _owner_view(card: dict) -> dict:
    """Vista del dueño en el editor: la copia de trabajo (`draft`) sobre la versión publicada + banderas."""
    draft = card.pop("draft", None)
    if isinstance(draft, dict) and draft:
        card = {**card, **{k: v for k, v in draft.items() if k != "editor_pos"}, "has_draft": True}
        card["editor_pos"] = draft.get("editor_pos") or card.get("editor_pos")
    else:
        card["has_draft"] = False
    return card


def _public_view(card: dict) -> dict:
    """Vista pública: nunca expone la copia de trabajo."""
    card.pop("draft", None); card.pop("draft_updated_at", None); card.pop("editor_pos", None)
    card["has_draft"] = False
    return card


def _deserialize(card: dict) -> dict:
    """Convert stored ISO strings back to datetimes for Pydantic hydration."""
    if isinstance(card.get('created_at'), str):
        card['created_at'] = datetime.fromisoformat(card['created_at'])
    if isinstance(card.get('updated_at'), str):
        card['updated_at'] = datetime.fromisoformat(card['updated_at'])
    ensure_design(card)
    return card


# ─── Premium (licencia por tarjeta) ──────────────────────────────────

def _preset_of(card: dict) -> str:
    return str(((card.get("card_design") or {}).get("preset")) or "")


async def _premium_licensed_map(card_ids: List[str]) -> dict:
    """{card_id: set(template_ids)} con licencia activa."""
    out = {cid: set() for cid in card_ids}
    if not card_ids:
        return out
    async for r in db.premium_licenses.find({"target_kind": "card", "target_id": {"$in": card_ids}, "status": "active"}, {"_id": 0, "target_id": 1, "template_id": 1}):
        out.setdefault(r["target_id"], set()).add(r["template_id"])
    return out


def _apply_premium_gate(card: dict, licensed: set, owner_preview: bool = False) -> dict:
    """Plantilla premium sin pagar → el público ve la última plantilla gratuita (o la versión fija) y sin videos; el dueño en el editor la ve completa con sello."""
    preset = _preset_of(card)
    if not PT.is_premium(preset):
        card["premium_locked"], card["premium_template"], card["premium_licensed"] = False, None, False
        return card
    card["premium_template"] = preset
    if preset in licensed:
        card["premium_locked"], card["premium_licensed"] = False, True
        return card
    card["premium_locked"], card["premium_licensed"] = True, False
    if owner_preview:
        return card
    backup = card.get("card_design_free_backup")
    card["card_design"] = backup if isinstance(backup, dict) and backup.get("preset") and not PT.is_premium(backup.get("preset")) else PT.static_fallback(card["card_design"])
    card["gallery_videos"] = []
    return card


async def _gate_one(card: dict, viewer_id: Optional[str] = None, preview: bool = False) -> dict:
    lic = (await _premium_licensed_map([card["id"]])).get(card["id"], set())
    return _apply_premium_gate(card, lic, owner_preview=bool(preview and viewer_id and viewer_id == card.get("user_id")))


async def _gate_many(cards: list) -> list:
    lic = await _premium_licensed_map([c["id"] for c in cards])
    return [_apply_premium_gate(c, lic.get(c["id"], set())) for c in cards]


def _validate_gallery_videos(videos) -> list:
    out, total = [], 0.0
    for v in (videos or [])[: PT.GALLERY_VIDEO_MAX + 1]:
        v = v if isinstance(v, dict) else {"url": v}
        url = str(v.get("url") or "").strip()
        if not url.startswith("https://"):
            raise HTTPException(status_code=400, detail="Los videos de la galería deben subirse a BRUNO (https)")
        dur = float(v.get("duration") or 0)
        if dur > PT.GALLERY_VIDEO_MAX_SECONDS + 0.5:
            raise HTTPException(status_code=400, detail=f"Cada video de la galería dura máximo {PT.GALLERY_VIDEO_MAX_SECONDS} s")
        total += dur
        out.append({"url": url, "poster": (str(v.get("poster") or "").strip() or None), "duration": round(dur, 2)})
    if len(out) > PT.GALLERY_VIDEO_MAX:
        raise HTTPException(status_code=400, detail=f"Máximo {PT.GALLERY_VIDEO_MAX} videos en la galería")
    if total > PT.GALLERY_VIDEO_TOTAL_SECONDS + 0.5:
        raise HTTPException(status_code=400, detail=f"Los videos de la galería suman máximo {PT.GALLERY_VIDEO_TOTAL_SECONDS} s")
    return out


async def _premium_write_rules(card_id: Optional[str], existing: Optional[dict], data: dict) -> dict:
    """Al guardar: respaldo de la última plantilla gratuita; videos (galería y fondo) solo con licencia pagada de la plantilla premium elegida."""
    design = data.get("card_design") if isinstance(data.get("card_design"), dict) else (existing or {}).get("card_design")
    preset = str((design or {}).get("preset") or "")
    prev = (existing or {}).get("card_design") or {}
    if PT.is_premium(preset):
        if prev.get("preset") and not PT.is_premium(prev.get("preset")):
            data["card_design_free_backup"] = prev
        elif not (existing or {}).get("card_design_free_backup") and not prev.get("preset"):
            data["card_design_free_backup"] = None
    licensed = bool(card_id and PT.is_premium(preset) and await db.premium_licenses.find_one({"target_kind": "card", "target_id": card_id, "template_id": preset, "status": "active"}, {"_id": 0, "id": 1}))
    if "gallery_videos" in data and data["gallery_videos"]:
        data["gallery_videos"] = _validate_gallery_videos(data["gallery_videos"])
        if not licensed:
            raise HTTPException(status_code=402, detail={"code": "premium_required", "message": "Los videos en la galería son parte de las plantillas premium: compra la plantilla para esta tarjeta (US$ 3 o 300 Octo Oro)."})
    if isinstance(data.get("card_design"), dict):
        bg = data["card_design"].get("background") or {}
        if bg.get("videoUrl"):
            if not str(bg["videoUrl"]).startswith("https://"):
                raise HTTPException(status_code=400, detail="El video de fondo debe subirse a BRUNO (https)")
            if not licensed:
                raise HTTPException(status_code=402, detail={"code": "premium_required", "message": "El video de fondo es parte de la plantilla premium: compra la plantilla para esta tarjeta."})
    return data


# ─── Endpoints ────────────────────────────────────────────────────────

@router.post("", response_model=Card, status_code=status.HTTP_201_CREATED)
async def create_card(card_input: CardCreate, current_user: User = Depends(get_current_user)):
    card_dict = card_input.model_dump()
    card_dict['user_id'] = current_user.id
    if card_dict.get('card_design'):
        card_dict['card_design_version'] = DESIGN_VERSION
    card_dict = await _premium_write_rules(None, None, card_dict)
    card_obj = Card(**card_dict)
    needs_activation = not card_obj.is_draft and await _activation_gate({"id": card_obj.id, "card_type": card_obj.card_type})
    if needs_activation:
        card_obj.is_draft = True  # se conserva como borrador; el cliente abre la activación

    card_doc = card_obj.model_dump()
    card_doc['created_at'] = card_doc['created_at'].isoformat()
    card_doc['updated_at'] = card_doc['updated_at'].isoformat()

    await db.cards.insert_one(card_doc)
    try:  # Puntos (una vez por cuenta, con tope diario)
        from routers.points import award_points  # noqa: PLC0415
        await award_points(current_user.id, "first_card", ref=None)
    except Exception:  # noqa: BLE001
        pass
    try:
        await search_sync.index_card(card_doc); await search_sync.index_user(current_user.id)
    except Exception:
        pass
    if needs_activation:
        raise HTTPException(status_code=402, detail={"code": "activation_required", "card_id": card_obj.id, "card_type": card_obj.card_type, "message": "Esta tarjeta necesita su activación única (US$5 o 500 Octo Oro) antes de publicarse. Se guardó como borrador."})
    return card_obj


PUBLIC_VISIBLE = {"is_public": True, **NOT_DRAFT, "production_hidden": {"$ne": True}}


async def _activation_gate(card: dict) -> bool:
    """Tipos de pago (Sección 1): publicar exige el derecho de activación de ESA tarjeta; con el interruptor apagado no cambia nada."""
    from routers.card_activation import requires_activation
    return await requires_activation(card)


async def _cards_of_user(user_id: str, viewer_id: Optional[str], skip: int = 0, limit: int = 50) -> list:
    """Tarjetas de `user_id`: el dueño ve todas las suyas (menos las de producción ocultas); cualquier otro, solo las públicas."""
    q = {"user_id": user_id, "production_hidden": {"$ne": True}} if viewer_id == user_id else {"user_id": user_id, **PUBLIC_VISIBLE}
    cards = await db.cards.find(q, {"_id": 0}).sort([("sort_order", 1), ("created_at", -1)]).skip(skip).limit(limit).to_list(limit)
    cards = [(_owner_view(c) if viewer_id == user_id else _public_view(c)) for c in cards]
    return [Card(**_deserialize(c)) for c in await _gate_many(cards)]


@router.get("")
async def get_my_cards(
    current_user: User = Depends(get_current_user),
    skip: int = 0,
    limit: int = 50,
    user_id: Optional[str] = None,
):
    """User's own cards for panel & management. Si se pide `user_id` de OTRA persona, solo se devuelven sus tarjetas públicas
    (nunca las del usuario autenticado bajo un perfil ajeno)."""
    return await _cards_of_user(user_id or current_user.id, current_user.id, skip, limit)


@router.get("/explore")
async def explore_cards(limit: int = 20, offset: int = 0):
    """Public cards for discovery."""
    query = {
        "is_public": True,
        **NOT_DRAFT,
        "$or": [
            {"show_in_feed": True},
            {"show_in_feed": {"$exists": False}},
        ],
    }
    cards = await db.cards.find(query, {"_id": 0}).sort("created_at", -1).skip(offset).limit(limit).to_list(limit)
    return [Card(**_deserialize(c)) for c in await _gate_many(cards)]


@router.put("/reorder")
async def reorder_cards(req: ReorderRequest, current_user: User = Depends(get_current_user)):
    """Reorder user's cards by array position."""
    for i, card_id in enumerate(req.card_ids):
        await db.cards.update_one(
            {"id": card_id, "user_id": current_user.id},
            {"$set": {"sort_order": i}},
        )
    return {"status": "ok", "count": len(req.card_ids)}


@router.get("/{card_id}")
async def get_card(
    card_id: str,
    template: Optional[str] = None,
    lang: str = "es",
    preview: int = 0,
    inv: Optional[str] = None,
    current_user: Optional[User] = Depends(get_current_user_optional),
):
    if card_id.startswith("example-"):
        # Tarjeta de ejemplo (ficticia): pública, no editable, sin contar vistas ni analítica
        from routers.card_examples import build_antesala, build_card, find_antesala_example, find_example
        ax = find_antesala_example(card_id)
        if ax:
            return build_antesala(ax, lang if lang in ("es", "en") else "es")
        ex = find_example(card_id)
        if not ex:
            raise HTTPException(status_code=404, detail="Card not found")
        return build_card(ex, template or ex["presets"][0], lang if lang in ("es", "en") else "es")
    card_dict = await db.cards.find_one({"id": card_id}, {"_id": 0})
    if not card_dict:
        raise HTTPException(status_code=404, detail="Card not found")

    if not card_dict.get('is_public', False) or card_dict.get('is_draft'):
        if not current_user or card_dict['user_id'] != current_user.id:
            # Invitado con enlace personal (?inv=…): puede ver la invitación aunque el dueño la mantenga privada
            invited = bool(inv) and await db.card_invites.find_one({"card_id": card_id, "token": inv}, {"_id": 1}) is not None
            if not invited:
                raise HTTPException(status_code=403, detail="Access denied")

    card_dict, migrated = ensure_design(card_dict)
    if migrated:
        await db.cards.update_one({"id": card_id}, {"$set": {
            "card_design": card_dict["card_design"],
            "card_design_version": DESIGN_VERSION,
            "legacy_template": card_dict["legacy_template"],
        }})

    is_owner = bool(current_user and card_dict['user_id'] == current_user.id)
    if not (is_owner and preview):
        await db.cards.update_one({"id": card_id}, {"$inc": {"views": 1}})
        card_dict['views'] = card_dict.get('views', 0) + 1
    card_dict = _owner_view(card_dict) if (is_owner and preview) else _public_view(card_dict)
    card_dict = await _gate_one(card_dict, current_user.id if current_user else None, preview=bool(preview))
    owner = await db.users.find_one({"id": card_dict.get("user_id")}, {"_id": 0, "username": 1})
    card_dict["owner_username"] = (owner or {}).get("username")
    return Card(**_deserialize(card_dict))


_SHORT_ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789"  # sin 0/o/1/l para leerse bien


async def _ensure_short_code(card: dict) -> str:
    """Código corto estable por tarjeta (7 chars); se genera una vez y se guarda en la tarjeta."""
    import secrets
    if card.get("short_code"):
        return card["short_code"]
    for _ in range(8):
        code = "".join(secrets.choice(_SHORT_ALPHABET) for _ in range(7))
        if await db.cards.find_one({"short_code": code}, {"_id": 0, "id": 1}):
            continue
        r = await db.cards.update_one({"id": card["id"], "$or": [{"short_code": {"$exists": False}}, {"short_code": None}]}, {"$set": {"short_code": code}})
        if r.modified_count:
            return code
        fresh = await db.cards.find_one({"id": card["id"]}, {"_id": 0, "short_code": 1})
        if fresh and fresh.get("short_code"):
            return fresh["short_code"]
    raise HTTPException(status_code=500, detail="No se pudo generar el enlace corto")


@router.get("/l/{code}")
async def resolve_short_link(code: str):
    """Resuelve /l/<code> → id de la tarjeta (solo tarjetas públicas y publicadas)."""
    card = await db.cards.find_one({"short_code": code.lower()}, {"_id": 0, "id": 1, "is_public": 1, "is_draft": 1, "title": 1})
    if not card or not card.get("is_public") or card.get("is_draft"):
        raise HTTPException(status_code=404, detail="Enlace no encontrado")
    return {"card_id": card["id"], "path": f"/c/{card['id']}", "title": card.get("title")}


@router.get("/{card_id}/short")
async def get_card_short_link(card_id: str, current_user: Optional[User] = Depends(get_current_user_optional)):
    """Enlace corto de la tarjeta (brunocard.com/l/<code>). Lo crea la primera vez que se pide."""
    card = await db.cards.find_one({"id": card_id}, {"_id": 0, "id": 1, "user_id": 1, "is_public": 1, "is_draft": 1, "short_code": 1})
    if not card:
        raise HTTPException(status_code=404, detail="Card not found")
    if (not card.get("is_public", False) or card.get("is_draft")) and (not current_user or card["user_id"] != current_user.id):
        raise HTTPException(status_code=403, detail="Access denied")
    code = await _ensure_short_code(card)
    base = (os.environ.get("PUBLIC_BASE_URL") or os.environ.get("FRONTEND_URL") or "").rstrip("/")
    return {"code": code, "path": f"/l/{code}", "url": f"{base}/l/{code}" if base else f"/l/{code}"}


@router.put("/{card_id}", response_model=Card)
async def update_card(
    card_id: str,
    card_input: CardUpdate,
    current_user: User = Depends(get_current_user),
):
    existing = await db.cards.find_one({"id": card_id, "user_id": current_user.id})
    if not existing:
        raise HTTPException(status_code=404, detail="Card not found")

    update_data = {k: v for k, v in card_input.model_dump().items() if v is not None}
    loc = update_data.get("location")
    if isinstance(loc, dict) and isinstance(loc.get("lat"), (int, float)) and isinstance(loc.get("lng"), (int, float)) and -90 <= loc["lat"] <= 90 and -180 <= loc["lng"] <= 180:
        loc.pop("pending_verification", None)
        if existing.get("verification_status") == "por_verificar":
            update_data.update({"is_draft": False, "is_public": True, "show_in_feed": True, "verification_status": None})
    if "card_design" in update_data:
        update_data["card_design_version"] = DESIGN_VERSION
        if not existing.get("legacy_template"):
            update_data["legacy_template"] = existing.get("template_id") or "default"
    update_data = await _premium_write_rules(card_id, existing, update_data)
    will_publish = update_data.get("is_draft") is False or (not existing.get("is_draft") and update_data.get("is_draft") is None)
    new_type = update_data.get("card_type") or existing.get("card_type")
    needs_activation = will_publish and (update_data.get("is_draft") is False or new_type != existing.get("card_type")) and await _activation_gate({"id": card_id, "card_type": new_type})
    if needs_activation:
        update_data["is_draft"] = True  # los cambios se guardan, pero la tarjeta no se publica hasta activarla
    if "store_id" in update_data:
        sid = update_data["store_id"]
        if sid == "":
            update_data["store_id"] = None
        elif not await db.mall_stores.find_one({"id": sid, "owner_id": current_user.id, "status": {"$ne": "deleted"}}, {"_id": 0, "id": 1}):
            raise HTTPException(status_code=400, detail="Solo puedes vincular una tienda tuya del B-MALL")
    update_data['updated_at'] = datetime.now(timezone.utc).isoformat()

    await db.cards.update_one({"id": card_id}, {"$set": update_data})
    updated = await db.cards.find_one({"id": card_id}, {"_id": 0})
    try:
        await search_sync.index_card(updated)
    except Exception:
        pass
    if needs_activation:
        raise HTTPException(status_code=402, detail={"code": "activation_required", "card_id": card_id, "card_type": new_type, "message": "Esta tarjeta necesita su activación única (US$5 o 500 Octo Oro) antes de publicarse. Tus cambios siguen guardados como borrador."})
    if will_publish and not updated.get("is_draft"):
        await _snapshot_version(updated, current_user.id)
    updated = await _gate_one(_owner_view(updated), current_user.id, preview=True)
    return Card(**_deserialize(updated))


# ─── Historial de versiones publicadas (últimas 5 por tarjeta) ───────────────
VERSION_KEEP = 5
VERSION_SKIP = {"is_draft", "is_public", "show_in_feed", "store_id", "editor_pos"}


def _version_payload(card: dict) -> dict:
    return {k: card.get(k) for k in CardUpdate.model_fields if k not in VERSION_SKIP and card.get(k) is not None}


async def _snapshot_version(card: dict, user_id: str):
    """Guarda la versión publicada (si cambió respecto a la última) y conserva solo las 5 más recientes."""
    import hashlib, json
    payload = _version_payload(card)
    digest = hashlib.sha1(json.dumps(payload, sort_keys=True, default=str).encode()).hexdigest()
    last = await db.card_versions.find_one({"card_id": card["id"]}, {"_id": 0, "digest": 1, "no": 1}, sort=[("no", -1)])
    if last and last.get("digest") == digest:
        return
    ts = datetime.now(timezone.utc).isoformat()
    await db.card_versions.insert_one({"id": str(uuid.uuid4()), "card_id": card["id"], "user_id": user_id, "no": int((last or {}).get("no") or 0) + 1, "digest": digest, "published_at": ts,
                                       "title": card.get("title"), "preset": _preset_of(card), "snapshot": payload})
    old = await db.card_versions.find({"card_id": card["id"]}, {"_id": 0, "id": 1}).sort("no", -1).skip(VERSION_KEEP).to_list(50)
    if old:
        await db.card_versions.delete_many({"card_id": card["id"], "id": {"$in": [o["id"] for o in old]}})  # solo se conservan las 5 últimas


@router.get("/{card_id}/versions")
async def list_versions(card_id: str, current_user: User = Depends(get_current_user)):
    if not await db.cards.find_one({"id": card_id, "user_id": current_user.id}, {"_id": 1}):
        raise HTTPException(status_code=404, detail="Card not found")
    rows = await db.card_versions.find({"card_id": card_id}, {"_id": 0, "snapshot": 0, "digest": 0}).sort("no", -1).to_list(VERSION_KEEP)
    return {"items": rows, "keep": VERSION_KEEP}


@router.post("/{card_id}/versions/{version_id}/restore", response_model=Card)
async def restore_version(card_id: str, version_id: str, current_user: User = Depends(get_current_user)):
    """«Volver a esta versión»: la carga como copia de trabajo (borrador) para revisar; el público no cambia hasta «Actualizar»."""
    existing = await db.cards.find_one({"id": card_id, "user_id": current_user.id}, {"_id": 0})
    if not existing:
        raise HTTPException(status_code=404, detail="Card not found")
    v = await db.card_versions.find_one({"id": version_id, "card_id": card_id}, {"_id": 0})
    if not v:
        raise HTTPException(status_code=404, detail="Versión no encontrada")
    snap = {k: val for k, val in (v.get("snapshot") or {}).items() if k not in DRAFT_SKIP}
    now = datetime.now(timezone.utc).isoformat()
    if existing.get("is_draft", False):
        await db.cards.update_one({"id": card_id}, {"$set": {**snap, "updated_at": now}})
    else:
        await db.cards.update_one({"id": card_id}, {"$set": {"draft": {**(existing.get("draft") or {}), **snap}, "draft_updated_at": now}})
    updated = await db.cards.find_one({"id": card_id}, {"_id": 0})
    updated = await _gate_one(_owner_view(updated), current_user.id, preview=True)
    return Card(**_deserialize(updated))


# ─── Borrador (copia de trabajo) ─────────────────────────────────────
DRAFT_SKIP = {"is_draft", "is_public", "show_in_feed", "store_id"}


@router.put("/{card_id}/draft", response_model=Card)
async def save_draft(card_id: str, body: DraftUpdate, current_user: User = Depends(get_current_user)):
    """Autoguardado del editor. Tarjeta nunca publicada → se escribe directo (no es pública). Tarjeta publicada → copia de trabajo
    en `draft`: el enlace y el QR siguen mostrando la versión publicada hasta «Actualizar». Nunca publica ni cobra."""
    existing = await db.cards.find_one({"id": card_id, "user_id": current_user.id})
    if not existing:
        raise HTTPException(status_code=404, detail="Card not found")
    data = {k: v for k, v in body.model_dump().items() if v is not None and k not in DRAFT_SKIP and k != "editor_pos"}
    now = datetime.now(timezone.utc).isoformat()
    if existing.get("is_draft", False):
        if "card_design" in data:
            data["card_design_version"] = DESIGN_VERSION
            if not existing.get("legacy_template"):
                data["legacy_template"] = existing.get("template_id") or "default"
        data = await _premium_write_rules(card_id, existing, data)
        data["is_draft"] = True
        data["updated_at"] = now
        if body.editor_pos is not None:
            data["editor_pos"] = body.editor_pos
        await db.cards.update_one({"id": card_id}, {"$set": data})
    else:
        draft = {**(existing.get("draft") or {}), **data}
        if body.editor_pos is not None:
            draft["editor_pos"] = body.editor_pos
        await db.cards.update_one({"id": card_id}, {"$set": {"draft": draft, "draft_updated_at": now}})
    updated = await db.cards.find_one({"id": card_id}, {"_id": 0})
    updated = await _gate_one(_owner_view(updated), current_user.id, preview=True)
    return Card(**_deserialize(updated))


@router.post("/{card_id}/publish", response_model=Card)
async def publish_card(card_id: str, current_user: User = Depends(get_current_user)):
    """Publicar / Actualizar: aplica la copia de trabajo a la versión pública con TODAS las reglas del PUT (premium, activación,
    tienda, índice) y la consume. Si falta la activación (402) el borrador se conserva intacto."""
    existing = await db.cards.find_one({"id": card_id, "user_id": current_user.id}, {"_id": 0})
    if not existing:
        raise HTTPException(status_code=404, detail="Card not found")
    draft = dict(existing.get("draft") or {})
    draft.pop("editor_pos", None)
    payload = CardUpdate(**{**{k: v for k, v in draft.items() if k in CardUpdate.model_fields}, "is_draft": False})
    result = await update_card(card_id, payload, current_user)
    await db.cards.update_one({"id": card_id}, {"$unset": {"draft": "", "draft_updated_at": "", "editor_pos": ""}})
    result.has_draft, result.draft_updated_at, result.editor_pos = False, None, None
    return result


@router.delete("/{card_id}/draft", response_model=Card)
async def discard_draft(card_id: str, current_user: User = Depends(get_current_user)):
    """Descartar la copia de trabajo: vuelve la última versión publicada (una tarjeta nunca publicada se elimina con DELETE /cards/{id})."""
    existing = await db.cards.find_one({"id": card_id, "user_id": current_user.id}, {"_id": 0})
    if not existing:
        raise HTTPException(status_code=404, detail="Card not found")
    await db.cards.update_one({"id": card_id}, {"$unset": {"draft": "", "draft_updated_at": "", "editor_pos": ""}})
    updated = await db.cards.find_one({"id": card_id}, {"_id": 0})
    updated = await _gate_one(_public_view(updated), current_user.id, preview=True)
    return Card(**_deserialize(updated))


@router.delete("/{card_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_card(card_id: str, current_user: User = Depends(get_current_user)):
    result = await db.cards.delete_one({"id": card_id, "user_id": current_user.id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Card not found")
    try:
        await search_sync.remove_card(card_id)
    except Exception:
        pass
    return None


@router.get("/{card_id}/qr")
async def get_card_qr(card_id: str, template: Optional[str] = None, lang: Optional[str] = None):
    """Generate a branded QR code (PNG data-URL) that deep-links to the card."""
    frontend_url = os.environ.get('PUBLIC_BASE_URL') or os.environ.get('FRONTEND_URL')
    if card_id.startswith("example-"):
        from routers.card_examples import find_antesala_example, find_example
        ax = find_antesala_example(card_id)
        ex = find_example(card_id)
        if not ex and not ax:
            raise HTTPException(status_code=404, detail="Card not found")
        card_dict = {"background_color": "#474747"}
        card_url = f"{frontend_url}/c/{card_id}?lang={lang if lang in ('es', 'en') else 'es'}" if ax else f"{frontend_url}/c/{card_id}?template={template or ex['presets'][0]}&lang={lang if lang in ('es', 'en') else 'es'}"
    else:
        card_dict = await db.cards.find_one({"id": card_id}, {"_id": 0})
        if not card_dict:
            raise HTTPException(status_code=404, detail="Card not found")
        card_url = f"{frontend_url}/c/{card_id}"
        # Tarjeta pública y publicada → el QR y «Copiar enlace» usan el mismo enlace corto (/l/<code>): mismo destino, más fácil de escanear
        if card_dict.get("is_public") and not card_dict.get("is_draft"):
            try:
                card_url = f"{frontend_url}/l/{await _ensure_short_code(card_dict)}"
            except HTTPException:
                pass
    fill_color = card_dict.get('background_color', '#FF5A00')

    qr = qrcode.QRCode(
        version=2,
        error_correction=qrcode.constants.ERROR_CORRECT_H,
        box_size=12,
        border=3,
    )
    qr.add_data(card_url)
    qr.make(fit=True)
    img = qr.make_image(fill_color=fill_color, back_color="white").convert('RGB')

    # Overlay BRUNO logo in center (best-effort).
    try:
        logo_path = ROOT_DIR.parent / 'frontend' / 'public' / 'bruno-qr-logo.png'
        if not logo_path.exists():
            logo_path = ROOT_DIR.parent / 'frontend' / 'public' / 'bruno-mascot.png'
        if logo_path.exists():
            logo = Image.open(logo_path)
            qr_w, qr_h = img.size
            max_w = int(qr_w * 0.30)
            max_h = int(qr_h * 0.15)
            lw, lh = logo.size
            ratio = min(max_w / lw, max_h / lh)
            logo = logo.resize((int(lw * ratio), int(lh * ratio)), Image.Resampling.LANCZOS)
            if logo.mode != 'RGBA':
                logo = logo.convert('RGBA')
            pad = 10
            bg = Image.new('RGBA', (logo.size[0] + pad * 2, logo.size[1] + pad * 2), (255, 255, 255, 255))
            bg.paste(logo, (pad, pad), logo)
            pos = ((qr_w - bg.size[0]) // 2, (qr_h - bg.size[1]) // 2)
            final = Image.new('RGB', bg.size, (255, 255, 255))
            final.paste(bg, mask=bg.split()[3])
            img.paste(final, pos)
    except Exception as e:
        logger.warning(f"Could not add logo to QR code: {e}")

    buffer = io.BytesIO()
    img.save(buffer, format='PNG', optimize=True)
    buffer.seek(0)
    img_base64 = base64.b64encode(buffer.getvalue()).decode()

    return {
        "qr_code": f"data:image/png;base64,{img_base64}",
        "card_url": card_url,
        "long_url": f"{frontend_url}/c/{card_id}",
        "color": fill_color,
        "note": "QR optimizado para miniatura - funciona incluso impreso pequeño",
    }


# ─── Public-cards endpoint (uses different prefix) ─────────────────────
# Registered as a separate small router in server.py because the path
# is `/public/cards`, outside the `/cards` prefix.

public_router = APIRouter(prefix="/public", tags=["cards"])
users_cards_router = APIRouter(prefix="/users", tags=["cards"])


@users_cards_router.get("/{user_id}/cards")
async def get_user_cards(user_id: str, skip: int = 0, limit: int = 50, current_user: Optional[User] = Depends(get_current_user_optional)):
    """Tarjetas de un perfil: públicas para visitantes; el dueño autenticado ve también las privadas y borradores."""
    return await _cards_of_user(user_id, current_user.id if current_user else None, skip, max(1, min(limit, 100)))


@public_router.get("/cards")
async def get_public_cards(skip: int = 0, limit: int = 50, q: Optional[str] = None, card_type: Optional[str] = None,
                           lat: Optional[float] = None, lng: Optional[float] = None, radius_km: float = 5.0, sort: str = "recent"):
    """Public cards for the Feed/Explorar. Sin filtros devuelve solo una muestra (limit); con q / card_type / lat,lng filtra en servidor."""
    limit = max(1, min(limit, 60))
    query = {
        "is_public": True,
        **NOT_DRAFT,
        "$or": [
            {"show_in_feed": True},
            {"show_in_feed": {"$exists": False}},
        ],
    }
    if q and q.strip():
        import re as _re
        rx = {"$regex": _re.escape(q.strip()), "$options": "i"}
        query = {"$and": [query, {"$or": [{"title": rx}, {"subtitle": rx}, {"description": rx}, {"tags": rx}, {"location.address": rx}, {"location.city": rx}]}]}
    if card_type and card_type != "all":
        query = {"$and": [query, {"card_type": card_type}]}
    near = lat is not None and lng is not None
    if near:
        import math as _m
        dlat = radius_km / 111.32
        dlng = radius_km / (111.32 * max(_m.cos(_m.radians(lat)), 0.01))
        query = {"$and": [query, {"location.lat": {"$gte": lat - dlat, "$lte": lat + dlat}, "location.lng": {"$gte": lng - dlng, "$lte": lng + dlng}}]}
    order = [("views", -1), ("created_at", -1)] if sort == "popular" else [("created_at", -1)]
    fetch = limit * 4 if near else limit
    cards = await db.cards.find(query, {"_id": 0}).sort(order).skip(skip).limit(fetch).to_list(fetch)
    if near:
        import math as _m
        def _km(c):
            loc = c.get("location") or {}
            p1, p2 = _m.radians(lat), _m.radians(loc.get("lat", 0))
            dp, dl = _m.radians(loc.get("lat", 0) - lat), _m.radians(loc.get("lng", 0) - lng)
            a = _m.sin(dp / 2) ** 2 + _m.cos(p1) * _m.cos(p2) * _m.sin(dl / 2) ** 2
            return 2 * 6371 * _m.asin(_m.sqrt(a))
        cards = sorted([c for c in cards if _km(c) <= radius_km], key=_km)[:limit]
    return [Card(**_deserialize(c)) for c in await _gate_many(cards)]
