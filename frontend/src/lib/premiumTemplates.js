/* Plantillas PREMIUM dinámicas (espejo de backend/utils/premium_templates.py). Licencia por tarjeta: US$ 3 o 300 Octo Oro; nunca Plata ni Bronce. */
export const PREMIUM_PRICE_USD = 3;
export const PREMIUM_PRICE_OCTO_A = 300;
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
];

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
export const PREMIUM_PRESETS = PREMIUM_TEMPLATES.map((t) => ({ id: t.id, name: t.name, desc: t.desc, premium: true, patch: premiumPatch(t) }));

export const premiumPriceLabel = () => `US$ ${PREMIUM_PRICE_USD} · ${PREMIUM_PRICE_OCTO_A} Octo Oro`;
