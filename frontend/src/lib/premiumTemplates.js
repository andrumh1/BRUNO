/* Plantillas PREMIUM dinámicas (espejo de backend/utils/premium_templates.py).
   Licencia por tarjeta: línea premium US$ 3 / 300 Octo Oro · línea 3D US$ 5 / 500 Octo Oro; nunca Plata ni Bronce. */
export const PREMIUM_PRICE_USD = 3;
export const PREMIUM_PRICE_OCTO_A = 300;
export const TIER_PRICES = { premium: { usd: 3, octo: 300 }, "3d": { usd: 5, octo: 500 } };
export const BG_VIDEO_MAX_SECONDS = 8;
export const GALLERY_VIDEO_MAX = 3;
export const GALLERY_VIDEO_MAX_SECONDS = 30;
export const GALLERY_VIDEO_TOTAL_SECONDS = 90;

export const PREMIUM_TEMPLATES = [
  { id: "aurora", name: "Aurora", desc: "Cortinas de luz boreal en movimiento", kind: "aurora", entrance: "rise", decor: "glow", bg: { color: "#071022", color2: "#0B3A3F" }, colors: { text: "#F2FBFF", accent: "#7CF5D9" }, typography: { family: "modern", titleSize: 3, weight: 800, letterSpacing: -0.5 } },
  { id: "neon", name: "Neón", desc: "Trazos de neón que laten", kind: "neon", entrance: "flicker", decor: "frame", bg: { color: "#0A0012", color2: "#1B0033" }, colors: { text: "#FFFFFF", accent: "#FF2BD6" }, typography: { family: "creative", titleSize: 3, weight: 800, letterSpacing: 0 } },
  { id: "ocean", name: "Océano", desc: "Olas y destellos de agua", kind: "ocean", entrance: "wave", decor: "glow", bg: { color: "#022C43", color2: "#0A5C8A" }, colors: { text: "#F4FBFF", accent: "#7FDBFF" }, typography: { family: "minimal", titleSize: 2, weight: 700, letterSpacing: 0 } },
  { id: "gold", name: "Oro en partículas", desc: "Polvo dorado flotando", kind: "gold", entrance: "zoom", decor: "sparkles", bg: { color: "#141008", color2: "#2B1F0B" }, colors: { text: "#FFF8E7", accent: "#F2C14E" }, typography: { family: "elegant", titleSize: 3, weight: 700, letterSpacing: 0.5 } },
  { id: "cinematic", name: "Cinemática", desc: "Luz de cine, grano y fugas de luz", kind: "cinematic", entrance: "curtain", decor: "letterbox", bg: { color: "#0C0C0C", color2: "#241414" }, colors: { text: "#F5EDE8", accent: "#E8B4A0" }, typography: { family: "display", bodyFamily: "minimal", titleSize: 4, weight: 500, letterSpacing: 1 } },
  { id: "forest", name: "Bosque de luz", desc: "Luciérnagas y bokeh entre hojas", kind: "forest", entrance: "fade", decor: "sparkles", bg: { color: "#06180F", color2: "#0F3B22" }, colors: { text: "#F1FFF4", accent: "#B6F09C" }, typography: { family: "modern", titleSize: 2, weight: 700, letterSpacing: 0 } },
  { id: "snow", name: "Nieve", desc: "Copos cayendo con profundidad", kind: "snow", entrance: "fade", decor: "frost", bg: { color: "#0E1A2B", color2: "#2A3F5F" }, colors: { text: "#F7FBFF", accent: "#E6F2FF" }, typography: { family: "elegant", titleSize: 3, weight: 600, letterSpacing: 0.5 } },
  { id: "galaxy", name: "Galaxia", desc: "Estrellas que titilan y nebulosa lenta", kind: "galaxy", entrance: "zoom", decor: "sparkles", bg: { color: "#05030F", color2: "#1A0B3D" }, colors: { text: "#F3EEFF", accent: "#B388FF" }, typography: { family: "creative", titleSize: 3, weight: 800, letterSpacing: -0.5 } },
  // ── línea 3D (US$ 5): profundidad real, responde al dedo y al giroscopio ──
  { id: "prism", tier: "3d", name: "Prisma 3D", name_en: "3D Prism", desc: "Cristales facetados girando en el espacio", desc_en: "Faceted crystals spinning in space", kind: "prism", entrance: "zoom", decor: "glow", bg: { color: "#08060F", color2: "#1C1240" }, colors: { text: "#FFFFFF", accent: "#9EE7FF" }, typography: { family: "modern", titleSize: 3, weight: 800, letterSpacing: -0.5 } },
  { id: "warp", tier: "3d", name: "Hiperespacio", name_en: "Hyperspace", desc: "Túnel de estrellas a toda velocidad", desc_en: "A star tunnel at full speed", kind: "warp", entrance: "zoom", decor: "glow", bg: { color: "#02030A", color2: "#0B1638" }, colors: { text: "#F4F8FF", accent: "#7AA8FF" }, typography: { family: "display", bodyFamily: "minimal", titleSize: 3, weight: 600, letterSpacing: 1 } },
  { id: "synthwave", tier: "3d", name: "Synthwave", name_en: "Synthwave", desc: "Horizonte retro con montañas de neón en 3D", desc_en: "Retro horizon with 3D neon mountains", kind: "synthwave", entrance: "rise", decor: "frame", bg: { color: "#12002B", color2: "#3A0B4F" }, colors: { text: "#FFF3FD", accent: "#FF4FD8" }, typography: { family: "creative", titleSize: 3, weight: 800, letterSpacing: 0.5 } },
  { id: "orbit", tier: "3d", name: "Órbita", name_en: "Orbit", desc: "Planetas de cristal girando alrededor de tu foto", desc_en: "Glass planets orbiting your photo", kind: "orbit", entrance: "zoom", decor: "glow", bg: { color: "#050812", color2: "#132447" }, colors: { text: "#F2F6FF", accent: "#FFB347" }, typography: { family: "modern", titleSize: 3, weight: 700, letterSpacing: 0 } },
  { id: "hologram", tier: "3d", name: "Holograma", name_en: "Hologram", desc: "Globo holográfico, escaneo y destellos", desc_en: "Holographic globe, scan lines and glints", kind: "hologram", entrance: "flicker", decor: "frame", bg: { color: "#001418", color2: "#00303A" }, colors: { text: "#E9FFFF", accent: "#2EF2E0" }, typography: { family: "minimal", titleSize: 2, weight: 700, letterSpacing: 1 } },
  { id: "lava", tier: "3d", name: "Lava líquida", name_en: "Liquid lava", desc: "Gotas de luz que se funden y separan", desc_en: "Drops of light that merge and split", kind: "lava", entrance: "wave", decor: "glow", bg: { color: "#1A0303", color2: "#3D0A06" }, colors: { text: "#FFF4EC", accent: "#FF7A1A" }, typography: { family: "elegant", titleSize: 3, weight: 700, letterSpacing: 0 } },
  { id: "cubes", tier: "3d", name: "Cubos", name_en: "Cubes", desc: "Cubos de cristal flotando y girando en 3D", desc_en: "Glass cubes floating and spinning in 3D", kind: "cubes", entrance: "rise", decor: "sparkles", bg: { color: "#0B0B14", color2: "#1E2142" }, colors: { text: "#FFFFFF", accent: "#7CFFB2" }, typography: { family: "modern", titleSize: 3, weight: 800, letterSpacing: -0.3 } },
  { id: "silk", tier: "3d", name: "Seda", name_en: "Silk", desc: "Cintas de seda que ondulan con profundidad", desc_en: "Silk ribbons rippling with depth", kind: "silk", entrance: "fade", decor: "glow", bg: { color: "#140812", color2: "#3B1530" }, colors: { text: "#FFF5FA", accent: "#FFB3D9" }, typography: { family: "elegant", titleSize: 3, weight: 600, letterSpacing: 0.5 } },
];

export const tierOf = (id) => (PREMIUM_TEMPLATES.find((t) => t.id === id)?.tier === "3d" ? "3d" : "premium");
export const priceUsdOf = (id) => TIER_PRICES[tierOf(id)].usd;
export const priceOctoOf = (id) => TIER_PRICES[tierOf(id)].octo;

export const PREMIUM_IDS = PREMIUM_TEMPLATES.map((t) => t.id);
export const isPremiumPreset = (id) => PREMIUM_IDS.includes(String(id || "").toLowerCase());
export const premiumName = (t, lang) => (lang === "en" && t?.name_en) || t?.name;
export const premiumDesc = (t, lang) => (lang === "en" && t?.desc_en) || t?.desc;
export const premiumTemplate = (id) => PREMIUM_TEMPLATES.find((t) => t.id === id);

/** Parche de diseño de una premium (mismo contenido que premium_patch en el backend). */
export const premiumPatch = (t) => ({
  layout: { align: "center", spacing: "medium", radius: 28, header: "classic" },
  background: { type: "premium", color: t.bg.color, color2: t.bg.color2, angle: 160, videoUrl: null, videoPoster: null },
  colors: { ...t.colors }, typography: { ...t.typography }, banner: { enabled: false },
  avatar: { shape: "circle", position: "center", size: 112 }, buttons: { style: "glass", radius: 999, size: "md", stack: false },
  socialStyle: "bubbles", glass: { enabled: true, opacity: 70, blur: 50 }, effects: { depth: "floating", reflection: true, glow: true },
  animations: { enabled: true }, premium: { kind: t.kind, entrance: t.entrance, decor: t.decor },
});

/** Entradas para la lista PRESETS del motor (flag premium). */
export const PREMIUM_PRESETS = PREMIUM_TEMPLATES.map((t) => ({ id: t.id, name: t.name, desc: t.desc, premium: true, tier: t.tier || "premium", patch: premiumPatch(t) }));

export const premiumPriceLabel = (id) => `US$ ${priceUsdOf(id)} · ${priceOctoOf(id)} Octo Oro`;
