"""Plantillas PREMIUM dinámicas de tarjetas BRUNO (línea aparte de las gratuitas, que no cambian ni se cobran).
Licencia por tarjeta: línea premium US$ 3,00 / 300 Octo Oro; línea 3D US$ 5,00 / 500 Octo Oro; nunca Plata ni Bronce.
Espejo de frontend/src/lib/premiumTemplates.js."""

PRICE_USD_MINOR = 300  # línea premium (precio base, compatibilidad)
PRICE_OCTO_A = 300
TIER_PRICES = {"premium": {"usd_minor": 300, "octo_a": 300}, "3d": {"usd_minor": 500, "octo_a": 500}}

# id → ficha. `kind` = animación viva de BRUNO (aurora, neon, ocean, gold, cinematic, forest, snow, galaxy); `fallback` = versión fija de la misma plantilla.
PREMIUM_TEMPLATES = {
    "aurora": {"name": "Aurora", "desc": "Cortinas de luz boreal en movimiento", "kind": "aurora", "entrance": "rise", "decor": "glow",
               "bg": {"color": "#071022", "color2": "#0B3A3F"}, "colors": {"text": "#F2FBFF", "accent": "#7CF5D9"}, "typography": {"family": "modern", "titleSize": 3, "weight": 800, "letterSpacing": -0.5}},
    "neon": {"name": "Neón", "desc": "Trazos de neón que laten", "kind": "neon", "entrance": "flicker", "decor": "frame",
             "bg": {"color": "#0A0012", "color2": "#1B0033"}, "colors": {"text": "#FFFFFF", "accent": "#FF2BD6"}, "typography": {"family": "creative", "titleSize": 3, "weight": 800, "letterSpacing": 0}},
    "ocean": {"name": "Océano", "desc": "Olas y destellos de agua", "kind": "ocean", "entrance": "wave", "decor": "glow",
              "bg": {"color": "#022C43", "color2": "#0A5C8A"}, "colors": {"text": "#F4FBFF", "accent": "#7FDBFF"}, "typography": {"family": "minimal", "titleSize": 2, "weight": 700, "letterSpacing": 0}},
    "gold": {"name": "Oro en partículas", "desc": "Polvo dorado flotando", "kind": "gold", "entrance": "zoom", "decor": "sparkles",
             "bg": {"color": "#141008", "color2": "#2B1F0B"}, "colors": {"text": "#FFF8E7", "accent": "#F2C14E"}, "typography": {"family": "elegant", "titleSize": 3, "weight": 700, "letterSpacing": 0.5}},
    "cinematic": {"name": "Cinemática", "desc": "Luz de cine, grano y fugas de luz", "kind": "cinematic", "entrance": "curtain", "decor": "letterbox",
                  "bg": {"color": "#0C0C0C", "color2": "#241414"}, "colors": {"text": "#F5EDE8", "accent": "#E8B4A0"}, "typography": {"family": "display", "bodyFamily": "minimal", "titleSize": 4, "weight": 500, "letterSpacing": 1}},
    "forest": {"name": "Bosque de luz", "desc": "Luciérnagas y bokeh entre hojas", "kind": "forest", "entrance": "fade", "decor": "sparkles",
               "bg": {"color": "#06180F", "color2": "#0F3B22"}, "colors": {"text": "#F1FFF4", "accent": "#B6F09C"}, "typography": {"family": "modern", "titleSize": 2, "weight": 700, "letterSpacing": 0}},
    "snow": {"name": "Nieve", "desc": "Copos cayendo con profundidad", "kind": "snow", "entrance": "fade", "decor": "frost",
             "bg": {"color": "#0E1A2B", "color2": "#2A3F5F"}, "colors": {"text": "#F7FBFF", "accent": "#E6F2FF"}, "typography": {"family": "elegant", "titleSize": 3, "weight": 600, "letterSpacing": 0.5}},
    "galaxy": {"name": "Galaxia", "desc": "Estrellas que titilan y nebulosa lenta", "kind": "galaxy", "entrance": "zoom", "decor": "sparkles",
               "bg": {"color": "#05030F", "color2": "#1A0B3D"}, "colors": {"text": "#F3EEFF", "accent": "#B388FF"}, "typography": {"family": "creative", "titleSize": 3, "weight": 800, "letterSpacing": -0.5}},
    # ── línea 3D (US$ 5): profundidad real, cámara que responde al dedo/giroscopio y movimiento continuo ──
    "prism": {"name": "Prisma 3D", "desc": "Cristales facetados girando en el espacio", "kind": "prism", "entrance": "zoom", "decor": "glow", "tier": "3d",
              "bg": {"color": "#08060F", "color2": "#1C1240"}, "colors": {"text": "#FFFFFF", "accent": "#9EE7FF"}, "typography": {"family": "modern", "titleSize": 3, "weight": 800, "letterSpacing": -0.5}},
    "warp": {"name": "Hiperespacio", "desc": "Túnel de estrellas a toda velocidad", "kind": "warp", "entrance": "zoom", "decor": "glow", "tier": "3d",
             "bg": {"color": "#02030A", "color2": "#0B1638"}, "colors": {"text": "#F4F8FF", "accent": "#7AA8FF"}, "typography": {"family": "display", "bodyFamily": "minimal", "titleSize": 3, "weight": 600, "letterSpacing": 1}},
    "synthwave": {"name": "Synthwave", "desc": "Horizonte retro con montañas de neón en 3D", "kind": "synthwave", "entrance": "rise", "decor": "frame", "tier": "3d",
                  "bg": {"color": "#12002B", "color2": "#3A0B4F"}, "colors": {"text": "#FFF3FD", "accent": "#FF4FD8"}, "typography": {"family": "creative", "titleSize": 3, "weight": 800, "letterSpacing": 0.5}},
    "orbit": {"name": "Órbita", "desc": "Planetas de cristal girando alrededor de tu foto", "kind": "orbit", "entrance": "zoom", "decor": "glow", "tier": "3d",
              "bg": {"color": "#050812", "color2": "#132447"}, "colors": {"text": "#F2F6FF", "accent": "#FFB347"}, "typography": {"family": "modern", "titleSize": 3, "weight": 700, "letterSpacing": 0}},
    "hologram": {"name": "Holograma", "desc": "Globo holográfico, escaneo y destellos", "kind": "hologram", "entrance": "flicker", "decor": "frame", "tier": "3d",
                 "bg": {"color": "#001418", "color2": "#00303A"}, "colors": {"text": "#E9FFFF", "accent": "#2EF2E0"}, "typography": {"family": "minimal", "titleSize": 2, "weight": 700, "letterSpacing": 1}},
    "lava": {"name": "Lava líquida", "desc": "Gotas de luz que se funden y separan", "kind": "lava", "entrance": "wave", "decor": "glow", "tier": "3d",
             "bg": {"color": "#1A0303", "color2": "#3D0A06"}, "colors": {"text": "#FFF4EC", "accent": "#FF7A1A"}, "typography": {"family": "elegant", "titleSize": 3, "weight": 700, "letterSpacing": 0}},
    "cubes": {"name": "Cubos", "desc": "Cubos de cristal flotando y girando en 3D", "kind": "cubes", "entrance": "rise", "decor": "sparkles", "tier": "3d",
              "bg": {"color": "#0B0B14", "color2": "#1E2142"}, "colors": {"text": "#FFFFFF", "accent": "#7CFFB2"}, "typography": {"family": "modern", "titleSize": 3, "weight": 800, "letterSpacing": -0.3}},
    "silk": {"name": "Seda", "desc": "Cintas de seda que ondulan con profundidad", "kind": "silk", "entrance": "fade", "decor": "glow", "tier": "3d",
             "bg": {"color": "#140812", "color2": "#3B1530"}, "colors": {"text": "#FFF5FA", "accent": "#FFB3D9"}, "typography": {"family": "elegant", "titleSize": 3, "weight": 600, "letterSpacing": 0.5}},
}
PREMIUM_IDS = tuple(PREMIUM_TEMPLATES.keys())


def tier_of(template_id) -> str:
    return (PREMIUM_TEMPLATES.get(str(template_id or "").lower()) or {}).get("tier", "premium")


def usd_minor_of(template_id) -> int:
    return TIER_PRICES[tier_of(template_id)]["usd_minor"]


def octo_a_of(template_id) -> int:
    return TIER_PRICES[tier_of(template_id)]["octo_a"]
FALLBACK_PRESET = "glass"  # la versión fija conserva la paleta de la premium (ver static_fallback)

# Límites de rendimiento (obligatorios): video de fondo corto y comprimido; galería con videos cortos cargados al llegar a ella.
BG_VIDEO_MAX_SECONDS = 8
GALLERY_VIDEO_MAX = 3
GALLERY_VIDEO_MAX_SECONDS = 30
GALLERY_VIDEO_TOTAL_SECONDS = 90


def is_premium(preset) -> bool:
    return str(preset or "").lower() in PREMIUM_TEMPLATES


def premium_patch(template_id: str) -> dict:
    """Parche de diseño (sobre DEFAULT_DESIGN) de una plantilla premium: fondo `premium`, paleta oscura, botones de cristal y animación."""
    t = PREMIUM_TEMPLATES[template_id]
    return {"preset": template_id, "layout": {"align": "center", "spacing": "medium", "radius": 28, "header": "classic"},
            "background": {"type": "premium", "color": t["bg"]["color"], "color2": t["bg"]["color2"], "angle": 160, "videoUrl": None, "videoPoster": None},
            "colors": dict(t["colors"]), "typography": dict(t["typography"]), "banner": {"enabled": False},
            "avatar": {"shape": "circle", "position": "center", "size": 112}, "buttons": {"style": "glass", "radius": 999, "size": "md", "stack": False},
            "socialStyle": "bubbles", "glass": {"enabled": True, "opacity": 70, "blur": 50}, "effects": {"depth": "floating", "reflection": True, "glow": True},
            "animations": {"enabled": True}, "premium": {"kind": t["kind"], "entrance": t["entrance"], "decor": t["decor"]}}


def static_fallback(design: dict) -> dict:
    """Versión fija de la misma plantilla (misma paleta, sin video ni animación) — se usa como respaldo o cuando no hay licencia."""
    import copy
    d = copy.deepcopy(design or {})
    bg = dict(d.get("background") or {})
    d["background"] = {**bg, "type": "gradient", "videoUrl": None, "videoPoster": None}
    d["animations"] = {"enabled": False}
    d["premium"] = None
    d["preset"] = FALLBACK_PRESET
    return d


def card_ref(card_id: str) -> tuple[str, str]:
    """Referencia de licencia: ('card', id) para tarjetas, ('store', id) para el perfil/tarjeta de una tienda del MALL.
    El prefijo gift: (regalo a la tarjeta de otra persona) se resuelve a la misma tarjeta."""
    if card_id.startswith("gift:"):
        card_id = card_id.split(":", 1)[1]
    if card_id.startswith("store:"):
        return "store", card_id.split(":", 1)[1]
    return "card", card_id


def is_gift_ref(card_id: str) -> bool:
    return card_id.startswith("gift:")
