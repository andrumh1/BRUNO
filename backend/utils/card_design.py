"""Card design v2: default design, legacy template → design migration (non-destructive)."""
import copy

DESIGN_VERSION = 2

DEFAULT_DESIGN = {
    "version": DESIGN_VERSION,
    "preset": "custom",
    "layout": {"align": "left", "spacing": "medium", "radius": 24, "header": "classic"},
    "background": {"type": "color", "color": "#F9F1EA", "color2": "#FF6A00", "angle": 135, "imageUrl": None, "overlay": 45, "blur": 0, "brightness": 100},
    "colors": {"text": "#474747", "accent": "#FF6A00"},
    "typography": {"family": "modern", "titleSize": 2, "weight": 700, "letterSpacing": 0},
    "banner": {"enabled": True, "height": "md", "style": "image"},
    "avatar": {"enabled": True, "shape": "rounded", "position": "overlap", "size": 96},
    "hero": {"height": "lg", "fade": 70, "focusX": 50, "focusY": 30, "zoom": 100, "social": True},
    "buttons": {"style": "solid", "radius": 16, "size": "md", "stack": False},
    "socialStyle": "icons",
    "glass": {"enabled": False, "opacity": 50, "blur": 40},
    "effects": {"depth": "soft", "glow": False, "reflection": True},
    "animations": {"enabled": False},
    "components": {"banner": True, "avatar": True, "bio": True, "contact": True, "social": True, "gallery": True, "location": True, "typeFields": True, "qr": False, "cta": False, "links": True, "featured": True, "pro": True, "purposeContacts": True},
    "componentOrder": ["bio", "contact", "social", "links", "featured", "pro", "purposeContacts", "gallery", "location", "typeFields", "qr", "cta"],
    "cta": {"label": "", "url": ""},
}

# Preset overrides (mirror of frontend/src/lib/cardDesign.js PRESETS)
PRESETS = {
    "classic": {"preset": "classic", "layout": {"align": "center"}, "banner": {"enabled": False}, "avatar": {"shape": "circle", "position": "center", "size": 112}, "buttons": {"style": "solid", "radius": 999}},
    "minimal": {"preset": "minimal", "layout": {"align": "left", "spacing": "airy", "radius": 16}, "banner": {"enabled": False}, "avatar": {"shape": "circle", "position": "left", "size": 72}, "typography": {"family": "minimal", "titleSize": 1, "weight": 600}, "buttons": {"style": "minimal", "radius": 12, "size": "sm"}, "socialStyle": "icons", "effects": {"depth": "flat", "reflection": False}},
    "modern": {"preset": "modern", "banner": {"enabled": True, "height": "md"}, "avatar": {"shape": "rounded", "position": "overlap", "size": 96}, "typography": {"family": "modern"}, "buttons": {"style": "solid", "radius": 16}, "effects": {"depth": "soft"}},
    "glass": {"preset": "glass", "background": {"type": "gradient", "color": "#FF6A00", "color2": "#474747", "angle": 135}, "colors": {"text": "#FFFFFF"}, "avatar": {"shape": "circle", "position": "overlap", "size": 96}, "buttons": {"style": "bubble", "radius": 999}, "socialStyle": "bubbles", "glass": {"enabled": True, "opacity": 75, "blur": 70}, "effects": {"depth": "floating", "reflection": True, "glow": True}},
    "formal": {"preset": "formal", "layout": {"align": "left", "spacing": "medium", "radius": 12}, "background": {"type": "color", "color": "#FFFFFF"}, "colors": {"text": "#2B2B2B", "accent": "#B8860B"}, "typography": {"family": "elegant", "titleSize": 2, "weight": 600, "letterSpacing": 0.5}, "banner": {"enabled": True, "height": "sm", "style": "color"}, "avatar": {"shape": "rounded", "position": "left", "size": 88}, "buttons": {"style": "outline", "radius": 8}, "socialStyle": "iconsNames", "effects": {"depth": "flat", "reflection": False}},
    "photo": {"preset": "photo", "background": {"type": "fullimage", "overlay": 55}, "colors": {"text": "#FFFFFF"}, "banner": {"enabled": False}, "avatar": {"shape": "circle", "position": "center", "size": 104}, "layout": {"align": "center"}, "buttons": {"style": "glass", "radius": 999}, "glass": {"enabled": True, "opacity": 70, "blur": 50}, "effects": {"depth": "deep"}},
    # Showcase presets (glamour / noir / editorial / spotlight) — new stable ids, never applied to legacy cards automatically.
    "glamour": {"preset": "glamour", "layout": {"align": "left", "radius": 28, "header": "hero"}, "background": {"type": "color", "color": "#0B0B0D", "color2": "#1C1A1F"}, "colors": {"text": "#FFFFFF", "accent": "#E9C2A6"}, "typography": {"family": "modern", "titleSize": 3, "weight": 800, "letterSpacing": -0.5}, "banner": {"enabled": False}, "hero": {"height": "xl", "fade": 72, "social": True}, "buttons": {"style": "glass", "radius": 999, "size": "lg", "stack": True}, "glass": {"enabled": True, "opacity": 72, "blur": 60}, "effects": {"depth": "deep"}},
    "noir": {"preset": "noir", "layout": {"align": "center", "spacing": "airy", "header": "portrait"}, "background": {"type": "fullimage", "color": "#0A0A0A", "color2": "#2C2C2E", "overlay": 72, "blur": 10, "brightness": 80}, "colors": {"text": "#F4F4F4", "accent": "#F4F4F4"}, "typography": {"family": "minimal", "weight": 500, "letterSpacing": 1.5}, "banner": {"enabled": False}, "avatar": {"shape": "circle", "position": "center", "size": 132}, "buttons": {"style": "outline", "radius": 999}, "socialStyle": "outline", "effects": {"depth": "flat", "reflection": False}},
    "editorial": {"preset": "editorial", "layout": {"align": "left", "radius": 8, "header": "editorial"}, "background": {"type": "color", "color": "#F4EFE6", "color2": "#E8D3A8"}, "colors": {"text": "#141414", "accent": "#141414"}, "typography": {"family": "display", "bodyFamily": "minimal", "titleSize": 4, "weight": 500, "letterSpacing": 1}, "banner": {"enabled": False}, "buttons": {"style": "solid", "radius": 4, "size": "lg", "stack": True}, "socialStyle": "iconsNames", "effects": {"depth": "flat", "reflection": False}},
    "spotlight": {"preset": "spotlight", "layout": {"align": "left", "radius": 28, "header": "hero"}, "background": {"type": "color", "color": "#121114", "color2": "#2A1B10"}, "colors": {"text": "#FFFFFF", "accent": "#FF6A00"}, "typography": {"family": "creative", "titleSize": 3, "weight": 800, "letterSpacing": -0.5}, "banner": {"enabled": False}, "hero": {"height": "lg", "fade": 68, "social": False}, "buttons": {"style": "bubble", "radius": 999}, "socialStyle": "brand", "glass": {"enabled": True, "opacity": 68, "blur": 50}, "effects": {"depth": "floating", "glow": True}},
    "animated": {"preset": "animated", "background": {"type": "animated", "color": "#FF6A00", "color2": "#7C3AED", "angle": 135}, "colors": {"text": "#FFFFFF"}, "banner": {"enabled": False}, "avatar": {"shape": "bubble", "position": "center", "size": 104}, "layout": {"align": "center"}, "buttons": {"style": "glass", "radius": 999}, "glass": {"enabled": True, "opacity": 65, "blur": 40}, "animations": {"enabled": True}, "effects": {"depth": "floating", "glow": True}},
}

# Invitación: plantillas exclusivas con formato de invitación (espejo de frontend/src/lib/inviteStyles.js)
INVITE_STYLES = {
    "inv_dorada": ("Dorada clásica", "Golden classic", "#FBF6EC", "#F3E7CF", "#3B2F22", "#B08A3E", "script", "serif"),
    "inv_floral": ("Floral acuarela", "Watercolor floral", "#FFF7F4", "#FCE9E4", "#4A3A3A", "#C46D7E", "script", "serif"),
    "inv_noche": ("Noche estrellada", "Starry night", "#0E1730", "#1D2C55", "#F5EBD3", "#E2BE6A", "script", "serif"),
    "inv_minimal": ("Minimal editorial", "Minimal editorial", "#FFFFFF", "#F4F4F2", "#141414", "#141414", "serif", "minimal"),
    "inv_fiesta": ("Fiesta", "Party", "#FFF4E6", "#FFE1C2", "#2A1A3A", "#FF7000", "display", "creative"),
    "inv_infantil": ("Infantil", "Kids", "#F2F8FF", "#FDEFF7", "#2D3A5A", "#6C8CFF", "rounded", "rounded"),
    "inv_gala": ("Gala", "Gala", "#0C0C0E", "#1A1712", "#F2E6C9", "#C9A44C", "serif", "corporate"),
    "inv_arco": ("Arco con foto", "Photo arch", "#F6EEE6", "#EADBCB", "#4B3427", "#B4643C", "script", "serif"),
    "inv_quince": ("Quince brillos", "Sweet fifteen", "#FFF1F7", "#EFE3FF", "#4A2A4F", "#C25BB0", "script", "serif"),
}
INVITE_IDS = list(INVITE_STYLES)
INVITE_KEEP_CLASSIC = ["classic", "photo", "animated"]
for _iid, (_n, _ne, _bg, _bg2, _tx, _ac, _tf, _bf) in INVITE_STYLES.items():
    PRESETS[_iid] = {"preset": _iid, "layout": {"align": "center", "spacing": "medium", "radius": 26, "header": "invite"},
                     "background": {"type": "gradient", "color": _bg, "color2": _bg2, "angle": 180}, "colors": {"text": _tx, "accent": _ac},
                     "typography": {"family": _tf, "bodyFamily": _bf, "titleSize": 3, "weight": 400, "letterSpacing": 0}, "banner": {"enabled": False},
                     "avatar": {"enabled": True, "shape": "circle", "position": "center", "size": 96}, "buttons": {"style": "outline", "radius": 999, "size": "md", "stack": True},
                     "effects": {"depth": "soft", "glow": False, "reflection": False}, "invite": {"style": _iid, "envelope": True, "countdown": True},
                     "components": {"typeFields": False, "contact": False, "social": False, "featured": False, "pro": False, "purposeContacts": False, "qr": True},
                     "componentOrder": ["bio", "subcards", "gallery", "location", "links", "qr", "contact", "social", "typeFields", "featured", "pro", "purposeContacts", "cta"]}

# Evento: carteles dinámicos con piezas ordenables (espejo de frontend/src/lib/eventStyles.js)
EVENT_STYLES = {
    "evt_neon": ("Neón concierto", "Neon concert", "#07070F", "#16102B", "#F5F3FF", "#FF2E88", "display", "modern", "gradient", ["cover", "badge", "title", "info", "lineup", "price", "countdown", "actions"]),
    "evt_festival": ("Festival atardecer", "Sunset festival", "#FF7000", "#7C3AED", "#FFFFFF", "#FFE66D", "display", "creative", "animated", ["cover", "title", "badge", "lineup", "info", "countdown", "price", "actions"]),
    "evt_conferencia": ("Conferencia", "Conference", "#F8FAFC", "#E2E8F0", "#0F172A", "#2563EB", "corporate", "corporate", "gradient", ["badge", "title", "info", "cover", "lineup", "price", "countdown", "actions"]),
    "evt_deportivo": ("Deportivo", "Sports", "#0B0F0A", "#1A2414", "#F7FEE7", "#A3E635", "display", "modern", "gradient", ["cover", "title", "info", "countdown", "badge", "lineup", "price", "actions"]),
    "evt_feria": ("Feria y mercado", "Fair & market", "#FFF8EC", "#FDEBD0", "#3A2414", "#E4572E", "creative", "creative", "gradient", ["title", "badge", "cover", "info", "price", "lineup", "countdown", "actions"]),
    "evt_club": ("Noche de club", "Club night", "#14061F", "#2A0B3D", "#FCE7F3", "#E879F9", "display", "modern", "gradient", ["cover", "badge", "title", "lineup", "info", "price", "countdown", "actions"]),
    "evt_cultural": ("Cultural", "Cultural", "#F3EEE6", "#E9E1D4", "#1C1917", "#C2410C", "serif", "serif", "gradient", ["badge", "title", "cover", "info", "lineup", "countdown", "price", "actions"]),
    "evt_gastro": ("Gastronómico", "Food & drink", "#24160F", "#3A2417", "#FFF7ED", "#F59E0B", "serif", "creative", "gradient", ["cover", "title", "badge", "info", "price", "lineup", "countdown", "actions"]),
}
EVENT_IDS = list(EVENT_STYLES)
EVENT_KEEP_CLASSIC = ["modern", "glass", "photo"]
for _eid, (_n, _ne, _bg, _bg2, _tx, _ac, _tf, _bf, _bt, _ord) in EVENT_STYLES.items():
    PRESETS[_eid] = {"preset": _eid, "layout": {"align": "left", "spacing": "medium", "radius": 24, "header": "event"},
                     "background": {"type": _bt, "color": _bg, "color2": _bg2, "angle": 160}, "colors": {"text": _tx, "accent": _ac},
                     "typography": {"family": _tf, "bodyFamily": _bf, "titleSize": 3, "weight": 700, "letterSpacing": 0}, "banner": {"enabled": True, "height": "lg", "style": "image"},
                     "avatar": {"enabled": True, "shape": "circle", "position": "left", "size": 72}, "buttons": {"style": "solid", "radius": 14, "size": "md", "stack": False},
                     "effects": {"depth": "soft", "glow": True, "reflection": False}, "event": {"style": _eid, "order": list(_ord), "hidden": [], "countdown": True},
                     "components": {"typeFields": False, "featured": False, "pro": False, "purposeContacts": False, "qr": True},
                     "componentOrder": ["bio", "subcards", "gallery", "location", "links", "contact", "social", "qr", "typeFields", "featured", "pro", "purposeContacts", "cta"]}

# Empleo: ofertas formales e informales con información legal por país (espejo de frontend/src/lib/jobStyles.js)
JOB_STYLES = {
    "job_corporativo": ("Corporativo", "Corporate", "formal", "#F8FAFC", "#E8EEF6", "#0B1B33", "#1D4ED8", "corporate", "corporate", ["brand", "title", "tags", "salary", "place", "summary", "requirements", "benefits", "process", "deadline", "legal", "actions"]),
    "job_ejecutivo": ("Ejecutivo", "Executive", "formal", "#0D0D0F", "#1C1A16", "#F5F1E8", "#C9A24B", "serif", "corporate", ["brand", "title", "tags", "summary", "salary", "place", "requirements", "benefits", "process", "deadline", "legal", "actions"]),
    "job_institucional": ("Institucional", "Institutional", "formal", "#F4F7F2", "#E3ECDF", "#12261A", "#1F7A4D", "serif", "serif", ["brand", "title", "tags", "place", "summary", "requirements", "salary", "benefits", "process", "deadline", "legal", "actions"]),
    "job_salud": ("Salud y ciencia", "Health & science", "formal", "#FFFFFF", "#E6F6F4", "#0F2A2E", "#0F9488", "modern", "modern", ["brand", "title", "tags", "salary", "place", "requirements", "summary", "benefits", "process", "deadline", "legal", "actions"]),
    "job_startup": ("Startup", "Startup", "informal", "#1A0B2E", "#3B1170", "#FFFFFF", "#FF7000", "display", "modern", ["title", "brand", "tags", "salary", "benefits", "summary", "requirements", "place", "process", "deadline", "legal", "actions"]),
    "job_creativo": ("Creativo", "Creative", "informal", "#FFE66D", "#FFB4A2", "#1E1B18", "#E4572E", "creative", "creative", ["title", "tags", "brand", "summary", "benefits", "salary", "requirements", "place", "process", "deadline", "legal", "actions"]),
    "job_oficios": ("Oficios y campo", "Trades & field", "informal", "#2B2118", "#4A3626", "#FFF7ED", "#F59E0B", "display", "modern", ["title", "salary", "place", "tags", "requirements", "benefits", "brand", "summary", "process", "deadline", "legal", "actions"]),
    "job_turnos": ("Turnos y temporada", "Shifts & seasonal", "informal", "#B91C1C", "#7F1D1D", "#FFFFFF", "#FDE047", "display", "modern", ["title", "salary", "tags", "place", "benefits", "requirements", "brand", "process", "deadline", "summary", "legal", "actions"]),
    "job_ya": ("¡Se busca ya!", "Hiring now!", "informal", "#0B0B0B", "#1F1F1F", "#FFFFFF", "#22C55E", "display", "modern", ["title", "deadline", "salary", "tags", "place", "requirements", "benefits", "brand", "process", "summary", "legal", "actions"]),
}
JOB_IDS = list(JOB_STYLES)
JOB_KEEP_CLASSIC = ["modern", "formal", "minimal"]
for _jid, (_n, _ne, _tone, _bg, _bg2, _tx, _ac, _tf, _bf, _ord) in JOB_STYLES.items():
    _f = _tone == "formal"
    PRESETS[_jid] = {"preset": _jid, "layout": {"align": "left", "spacing": "medium", "radius": 16 if _f else 26, "header": "job"},
                     "background": {"type": "gradient", "color": _bg, "color2": _bg2, "angle": 160}, "colors": {"text": _tx, "accent": _ac},
                     "typography": {"family": _tf, "bodyFamily": _bf, "titleSize": 3, "weight": 700, "letterSpacing": 0}, "banner": {"enabled": True, "height": "md", "style": "image"},
                     "avatar": {"enabled": True, "shape": "rounded" if _f else "circle", "position": "left", "size": 64}, "buttons": {"style": "solid", "radius": 10 if _f else 16, "size": "md", "stack": False},
                     "effects": {"depth": "soft", "glow": not _f, "reflection": False}, "job": {"style": _jid, "order": list(_ord), "hidden": []},
                     "components": {"typeFields": False, "featured": False, "pro": False, "purposeContacts": False, "qr": True},
                     "componentOrder": ["bio", "subcards", "gallery", "location", "links", "contact", "social", "qr", "typeFields", "featured", "pro", "purposeContacts", "cta"]}

from utils.premium_templates import PREMIUM_IDS, premium_patch  # noqa: E402
for _pid in PREMIUM_IDS:
    PRESETS[_pid] = premium_patch(_pid)

LEGACY_MAP = [
    ("premium_glass", "glass"), ("modern_glass", "glass"), ("glass", "glass"),
    ("premium_fullimg", "photo"), ("fullimg", "photo"),
    ("premium_animated", "animated"), ("animated", "animated"),
    ("premium_formal", "formal"), ("elegant", "formal"), ("formal", "formal"),
    ("full_banner_bubble", "modern"), ("edge_actions", "modern"),
    ("minimal", "minimal"), ("friend", "minimal"), ("clean", "minimal"),
    ("modern", "modern"), ("pro", "modern"), ("showcase", "modern"), ("tour", "modern"), ("bold", "modern"), ("promo", "modern"), ("gallery", "modern"), ("portfolio", "modern"), ("blocks", "modern"),
    ("classic", "classic"), ("default", "classic"),
]


def _deep_merge(base: dict, patch: dict) -> dict:
    out = copy.deepcopy(base)
    for k, v in (patch or {}).items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = _deep_merge(out[k], v)
        else:
            out[k] = copy.deepcopy(v)
    return out


def legacy_preset(template_id: str) -> str:
    t = (template_id or "default").lower()
    for key, preset in LEGACY_MAP:
        if key in t:
            return preset
    return "modern"


def design_from_legacy(card: dict) -> dict:
    """Build a v2 design from legacy fields (template_id, background_color, text_color)."""
    template = card.get("template_id") or "default"
    preset = legacy_preset(template)
    design = _deep_merge(DEFAULT_DESIGN, PRESETS.get(preset, {}))
    bg = card.get("background_color")
    fg = card.get("text_color")
    if bg and preset not in ("photo",):
        design["background"]["color"] = bg
        design["colors"]["accent"] = bg if bg.upper() not in ("#FFFFFF", "#F9F1EA") else design["colors"]["accent"]
    if fg and preset not in ("photo", "animated", "glass"):
        design["colors"]["text"] = fg
    if template == "full_banner_bubble":
        design["banner"] = {"enabled": True, "height": "lg", "style": "image"}
        design["avatar"]["position"] = "inBanner"
        design["glass"] = {"enabled": True, "opacity": 40, "blur": 50}
    if template == "edge_actions":
        design["components"]["qr"] = True
    if not card.get("banner_url"):
        design["banner"]["enabled"] = design["banner"]["enabled"] and preset in ("modern", "formal")
        if design["banner"]["enabled"]:
            design["banner"]["style"] = "gradient"
    return design


def ensure_design(card: dict) -> tuple[dict, bool]:
    """Return (card, migrated). Adds card_design if missing; never removes legacy fields."""
    cd = card.get("card_design")
    if isinstance(cd, dict) and (cd.get("version") or cd.get("preset")):
        if not cd.get("version"):
            cd["version"] = DESIGN_VERSION
        return card, False
    card["card_design"] = design_from_legacy(card)
    card["card_design_version"] = DESIGN_VERSION
    card["legacy_template"] = card.get("template_id") or "default"
    return card, True
