"""Galería de tarjetas de ejemplo: listado, ejemplo renderizable por plantilla/idioma, QR y siembra idempotente."""
import copy
import io
import os
from datetime import datetime, timezone
from typing import Optional

import qrcode
from fastapi import APIRouter, HTTPException, Response

from utils.card_design import DEFAULT_DESIGN, PRESETS, _deep_merge
from utils.card_examples_seed import CONTACT, EXAMPLES, EXAMPLE_USER_ID, LOC, PRESET_NAMES, PREMIUM_NAMES, SOCIAL, TYPE_NAMES, SHOWCASE_TYPES, compat_for
from utils.premium_templates import PREMIUM_TEMPLATES, PRICE_USD_MINOR, PRICE_OCTO_A, is_premium, usd_minor_of, octo_a_of, tier_of
from utils.database import db

router = APIRouter(prefix="/card-examples", tags=["card-examples"])
LANGS = ("es", "en")


def _lang(l: Optional[str]) -> str:
    return l if l in LANGS else "es"


def _design_for(preset: str) -> dict:
    d = _deep_merge(copy.deepcopy(DEFAULT_DESIGN), PRESETS.get(preset) or {})
    d["version"] = 2
    d["preset"] = preset
    d["components"] = {**d.get("components", {}), "qr": True, "typeFields": d["layout"].get("header") not in ("invite", "event", "job"), "gallery": True, "links": True}  # la invitación ya muestra fecha y lugar en su cabecera
    return d


def build_card(ex: dict, preset: str, lang: str) -> dict:
    """Devuelve la misma forma que GET /cards/{id} para que el renderizador público la pinte sin adaptadores."""
    if preset not in ex["presets"] and not is_premium(preset):
        preset = ex["presets"][0]
    txt = ex["i18n"][lang]
    design = _design_for(preset)
    if design["background"].get("type") == "fullimage":
        design["background"]["imageUrl"] = ex["banner"]
    return {
        "id": f"example-{ex['type']}", "user_id": EXAMPLE_USER_ID, "card_type": ex["type"], "title": ex["title"], "subtitle": txt["subtitle"], "description": txt["description"],
        "avatar_url": ex["avatar"], "banner_url": ex["banner"], "gallery_photos": ex["gallery"], "social_links": [dict(s) for s in SOCIAL],
        "contact_info": dict(CONTACT), "location": dict(LOC), "locations": [],
        "template_id": preset, "legacy_template": preset, "custom_fields": txt["custom_fields"], "links": [{"type": l["type"], "label": l["label"][lang], "url": l["url"]} for l in ex.get("links", [])],
        "is_public": True, "show_in_feed": False, "is_animated": preset == "animated", "is_draft": False, "card_design": design, "card_design_version": 2,
        "is_example": True, "example_lang": lang, "example_preset": preset, "example_presets": ex["presets"], "example_premium_presets": list(PREMIUM_TEMPLATES.keys()), "type_name": TYPE_NAMES[ex["type"]][lang], "preset_name": (PRESET_NAMES.get(preset) or PREMIUM_NAMES[preset])[lang],
        "is_premium_preview": is_premium(preset), "premium_price_usd": usd_minor_of(preset) / 100, "premium_price_octo_a": octo_a_of(preset), "premium_tier": tier_of(preset) if is_premium(preset) else None,
        "views": 0, "created_at": "2026-01-01T00:00:00+00:00", "updated_at": "2026-01-01T00:00:00+00:00",
    }


ANTESALA_TEMPLATES = {"vestibulo": {"preset": "glass", "layout": "grid", "name": {"es": "Vestíbulo", "en": "Lobby"}},
                      "directorio": {"preset": "minimal", "layout": "list", "name": {"es": "Directorio", "en": "Directory"}},
                      "vitrina": {"preset": "modern", "layout": "grid", "name": {"es": "Vitrina", "en": "Showcase"}},
                      "recepcion": {"preset": "formal", "layout": "list", "name": {"es": "Recepción", "en": "Reception"}},
                      "nocturna": {"preset": "classic", "layout": "grid", "name": {"es": "Nocturna", "en": "Night"}}}
ANTESALA_EXAMPLES = [
    {"id": "antesala-vestibulo", "template": "vestibulo", "title": "Familia Rojas", "cards": ["personal", "mascotas", "evento", "lugares"], "featured": "personal",
     "i18n": {"es": {"subtitle": "Todas nuestras tarjetas en un solo enlace", "description": "Una antesala familiar: perfil, la mascota, el próximo evento y nuestro lugar favorito.", "cover": "Antesala · Vestíbulo: cuadrícula luminosa con varias tarjetas en un solo QR."},
              "en": {"subtitle": "All our cards in a single link", "description": "A family lobby: profile, the pet, the next event and our favourite place.", "cover": "Lobby antesala: bright grid with several cards behind one QR."}}},
    {"id": "antesala-directorio", "template": "directorio", "title": "Grupo Andina", "cards": ["empresarial", "negocio", "servicios", "oferta_trabajo", "busqueda_personal"], "featured": "empresarial",
     "i18n": {"es": {"subtitle": "Directorio de sedes y equipos", "description": "Una antesala corporativa en lista: la empresa, su cafetería, servicios y vacantes abiertas.", "cover": "Antesala · Directorio: lista ordenada para equipos, sedes y vacantes."},
              "en": {"subtitle": "Branches and teams directory", "description": "A corporate antesala as a list: the company, its café, services and open roles.", "cover": "Directory antesala: ordered list for teams, branches and openings."}}},
    {"id": "antesala-vitrina", "template": "vitrina", "title": "Estudio Creativo Sur", "cards": ["negocio", "curriculum", "invitacion", "solicitud_servicio"], "featured": "negocio",
     "i18n": {"es": {"subtitle": "Nuestra vitrina en un QR", "description": "Una antesala moderna con banner: el negocio destacado en grande y el resto en cuadrícula.", "cover": "Antesala · Vitrina: moderna, con banner y una tarjeta destacada en grande."},
              "en": {"subtitle": "Our showcase in one QR", "description": "A modern antesala with banner: the business featured large and the rest in a grid.", "cover": "Showcase antesala: modern, with banner and one large featured card."}}},
]
TYPE_NAMES.setdefault("antesala", {"es": "Antesala", "en": "Antesala"})


def _antesala_cards(ax: dict, lang: str) -> list:
    out = []
    for t in ax["cards"]:
        e = next((e for e in EXAMPLES if e["type"] == t), None)
        if e:
            out.append({"id": f"example-{t}", "card_type": t, "title": e["title"], "subtitle": e["i18n"][lang]["subtitle"], "avatar_url": e["avatar"], "banner_url": e["banner"], "url": f"/c/example-{t}?lang={lang}"})
    return out


def build_antesala(ax: dict, lang: str) -> dict:
    tpl = ANTESALA_TEMPLATES[ax["template"]]
    design = _design_for(tpl["preset"])
    design["antesala"] = {"template": ax["template"], "layout": tpl["layout"]}
    txt = ax["i18n"][lang]
    first = next(e for e in EXAMPLES if e["type"] == ax["cards"][0])
    return {"id": f"example-{ax['id']}", "user_id": EXAMPLE_USER_ID, "card_type": "antesala", "title": ax["title"], "subtitle": txt["subtitle"], "description": txt["description"],
            "avatar_url": first["avatar"], "banner_url": first["banner"], "gallery_photos": [], "social_links": [dict(s) for s in SOCIAL], "contact_info": dict(CONTACT), "location": dict(LOC), "locations": [],
            "template_id": tpl["preset"], "legacy_template": tpl["preset"], "custom_fields": {}, "links": [], "is_public": True, "show_in_feed": False, "is_animated": False, "is_draft": False,
            "card_design": design, "card_design_version": 2, "is_example": True, "example_lang": lang, "example_preset": ax["template"], "example_presets": [ax["template"]], "example_premium_presets": [],
            "type_name": TYPE_NAMES["antesala"][lang], "preset_name": tpl["name"][lang], "is_premium_preview": False, "antesala_published": True,
            "example_antesala": {"enabled": True, "layout": tpl["layout"], "featured": f"example-{ax['featured']}", "featured_reason": None, "cards": _antesala_cards(ax, lang)},
            "views": 0, "created_at": "2026-01-01T00:00:00+00:00", "updated_at": "2026-01-01T00:00:00+00:00"}


def find_antesala_example(type_or_id: str) -> Optional[dict]:
    t = type_or_id.replace("example-", "")
    return next((a for a in ANTESALA_EXAMPLES if a["id"] == t), None)


def find_example(type_or_id: str) -> Optional[dict]:
    t = type_or_id.replace("example-", "")
    return next((e for e in EXAMPLES if e["type"] == t), None)


@router.get("")
async def list_examples(lang: str = "es"):
    lang = _lang(lang)
    return {"lang": lang, "items": [{"type": e["type"], "id": f"example-{e['type']}", "name": TYPE_NAMES[e["type"]][lang], "title": e["title"], "description": e["cover_desc"][lang], "cover": e["banner"], "avatar": e["avatar"],
                                     "presets": [{"id": p, "name": PRESET_NAMES[p][lang]} for p in e["presets"]], "premium_count": len(PREMIUM_TEMPLATES),
                                     "template_count": len(e["presets"]) + len(PREMIUM_TEMPLATES), "modules": _modules(e)} for e in EXAMPLES]
            + [{"type": "antesala", "example_id": a["id"], "id": f"example-{a['id']}", "name": f"{TYPE_NAMES['antesala'][lang]} · {ANTESALA_TEMPLATES[a['template']]['name'][lang]}", "title": a["title"], "description": a["i18n"][lang]["cover"],
                "cover": next(e for e in EXAMPLES if e["type"] == a["cards"][0])["banner"], "avatar": next(e for e in EXAMPLES if e["type"] == a["cards"][0])["avatar"],
                "presets": [{"id": a["template"], "name": ANTESALA_TEMPLATES[a["template"]]["name"][lang]}], "premium_count": 0, "template_count": 1, "modules": ["antesala", "qr", "contact", "social"]} for a in ANTESALA_EXAMPLES],
            "presets": [{"id": p, "name": PRESET_NAMES[p][lang], "compat": compat_for(p)} for p in PRESET_NAMES], "showcase_types": SHOWCASE_TYPES,
            "premium": [{"id": k, "name": PREMIUM_NAMES[k][lang], "desc": v["desc"], "kind": v["kind"], "tier": tier_of(k), "price_usd": usd_minor_of(k) / 100, "price_octo_a": octo_a_of(k), "palette": {**v["bg"], **v["colors"]}} for k, v in PREMIUM_TEMPLATES.items()]}


def _modules(e: dict) -> list:
    cf = e["i18n"]["es"]["custom_fields"]
    mods = ["bio", "contact", "social", "location", "qr"]
    if e["gallery"]:
        mods.append("gallery")
    if e.get("links"):
        mods.append("links")
    mods += [k for k in ("services", "products", "team", "schedule", "experience", "education", "skills", "languages", "job_details", "attractions", "emergencyContacts", "ownerContacts") if cf.get(k)]
    return mods


@router.get("/{type}")
async def get_example(type: str, template: Optional[str] = None, lang: str = "es"):
    ax = find_antesala_example(type)
    if ax:
        return build_antesala(ax, _lang(lang))
    ex = find_example(type)
    if not ex:
        raise HTTPException(status_code=404, detail="Ejemplo no encontrado")
    return build_card(ex, template or ex["presets"][0], _lang(lang))


@router.get("/{type}/qr")
async def example_qr(type: str, template: Optional[str] = None, lang: str = "es"):
    ax = find_antesala_example(type)
    ex = find_example(type)
    if not ex and not ax:
        raise HTTPException(status_code=404, detail="Ejemplo no encontrado")
    base = os.environ.get("PUBLIC_BASE_URL") or os.environ.get("FRONTEND_URL")
    if not base:
        raise HTTPException(status_code=503, detail="URL pública no configurada")
    url = f"{base.rstrip('/')}/c/example-{ax['id']}?lang={_lang(lang)}" if ax else f"{base.rstrip('/')}/c/example-{ex['type']}?template={template or ex['presets'][0]}&lang={_lang(lang)}"
    qr = qrcode.QRCode(version=1, error_correction=qrcode.constants.ERROR_CORRECT_H, box_size=10, border=2)
    qr.add_data(url); qr.make(fit=True)
    buf = io.BytesIO(); qr.make_image(fill_color="#474747", back_color="white").save(buf, format="PNG")
    return Response(content=buf.getvalue(), media_type="image/png", headers={"X-Card-Url": url, "Cache-Control": "public, max-age=3600"})


async def seed_examples() -> dict:
    """Siembra idempotente en `card_examples` (separada de `cards`); detecta tipos/presets sin ejemplo."""
    now = datetime.now(timezone.utc).isoformat()
    for e in EXAMPLES:
        await db.card_examples.update_one({"id": f"example-{e['type']}"}, {"$set": {"id": f"example-{e['type']}", "card_type": e["type"], "title": e["title"], "presets": e["presets"], "is_example": True, "user_id": EXAMPLE_USER_ID, "updated_at": now}, "$setOnInsert": {"created_at": now}}, upsert=True)
    types = set(TYPE_NAMES)
    covered = {e["type"] for e in EXAMPLES}
    presets_covered = {p for e in EXAMPLES for p in e["presets"]}
    return {"examples": len(EXAMPLES), "missing_types": sorted(types - covered), "missing_presets": sorted(set(PRESETS) - presets_covered - set(PREMIUM_TEMPLATES))}


@router.get("/coverage/report")
async def coverage():
    return await seed_examples()
