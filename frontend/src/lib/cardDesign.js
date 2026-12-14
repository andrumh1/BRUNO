// BRUNO Card Design System v2 — single source of truth for defaults, presets and style helpers.
import { PREMIUM_PRESETS, isPremiumPreset } from "@/lib/premiumTemplates";
import { t as __t } from "@/contexts/LanguageContext";
import { invitePresets } from "@/lib/inviteStyles";
import { eventPresets } from "@/lib/eventStyles";
import { jobPresets } from "@/lib/jobStyles";
export const DESIGN_VERSION = 2;
export { isPremiumPreset };

export const DEFAULT_DESIGN = {
  version: DESIGN_VERSION,
  preset: "custom",
  layout: { align: "left", spacing: "medium", radius: 24, header: "classic" },
  background: { type: "color", color: "#F9F1EA", color2: "#FF7000", angle: 135, imageUrl: null, overlay: 45, blur: 0, brightness: 100 },
  colors: { text: "#333333", accent: "#FF7000" },
  typography: { family: "modern", bodyFamily: null, titleSize: 2, weight: 700, letterSpacing: 0 },
  banner: { enabled: true, height: "md", style: "image" },
  avatar: { enabled: true, shape: "rounded", position: "overlap", size: 96 },
  hero: { height: "lg", fade: 70, focusX: 50, focusY: 30, zoom: 100, social: true },
  buttons: { style: "solid", radius: 16, size: "md", stack: false },
  socialStyle: "icons",
  glass: { enabled: false, opacity: 50, blur: 40 },
  effects: { depth: "soft", glow: false, reflection: true },
  animations: { enabled: false },
  components: { banner: true, avatar: true, bio: true, contact: true, social: true, gallery: true, location: true, typeFields: true, qr: false, cta: false, links: true, featured: true, pro: true, purposeContacts: true },
  componentOrder: ["bio", "contact", "social", "links", "featured", "pro", "purposeContacts", "gallery", "location", "typeFields", "qr", "cta"],
  cta: { label: "", url: "" },
};

// Showcase presets (glamour / noir / editorial / spotlight) use their own header composition and component order.
const SHOWCASE_ORDER = {
  glamour: ["links", "bio", "contact", "featured", "gallery", "purposeContacts", "pro", "location", "social", "typeFields", "qr", "cta"],
  noir: ["bio", "social", "links", "purposeContacts", "contact", "featured", "gallery", "pro", "location", "typeFields", "qr", "cta"],
  editorial: ["bio", "links", "pro", "gallery", "featured", "contact", "purposeContacts", "social", "location", "typeFields", "qr", "cta"],
  spotlight: ["bio", "social", "featured", "links", "contact", "gallery", "purposeContacts", "pro", "location", "typeFields", "qr", "cta"],
};

export const PRESETS = [
  { id: "custom", name: "Personalizado", desc: "Empieza desde cero", patch: {} },
  { id: "classic", name: "Clásico", desc: "Avatar centrado y limpio", patch: { layout: { align: "center" }, banner: { enabled: false }, avatar: { shape: "circle", position: "center", size: 112 }, buttons: { style: "solid", radius: 999 } } },
  { id: "minimal", name: "Minimalista", desc: "Aire, poco ruido", patch: { layout: { align: "left", spacing: "airy", radius: 16 }, banner: { enabled: false }, avatar: { shape: "circle", position: "left", size: 72 }, typography: { family: "minimal", titleSize: 1, weight: 600 }, buttons: { style: "minimal", radius: 12, size: "sm" }, socialStyle: "icons", effects: { depth: "flat", reflection: false } } },
  { id: "modern", name: "Moderno", desc: "Banner + avatar flotante", patch: { banner: { enabled: true, height: "md" }, avatar: { shape: "rounded", position: "overlap", size: 96 }, typography: { family: "modern" }, buttons: { style: "solid", radius: 16 }, effects: { depth: "soft" } } },
  { id: "glass", name: "Cristal", desc: "Bubble Glass BRUNO", patch: { background: { type: "gradient", color: "#FF7000", color2: "#333333", angle: 135 }, colors: { text: "#FFFFFF" }, avatar: { shape: "circle", position: "overlap", size: 96 }, buttons: { style: "bubble", radius: 999 }, socialStyle: "bubbles", glass: { enabled: true, opacity: 75, blur: 70 }, effects: { depth: "floating", reflection: true, glow: true } } },
  { id: "formal", name: "Formal", desc: "Sobrio y empresarial", patch: { layout: { align: "left", spacing: "medium", radius: 12 }, background: { type: "color", color: "#FFFFFF" }, colors: { text: "#2B2B2B", accent: "#B8860B" }, typography: { family: "elegant", titleSize: 2, weight: 600, letterSpacing: 0.5 }, banner: { enabled: true, height: "sm", style: "color" }, avatar: { shape: "rounded", position: "left", size: 88 }, buttons: { style: "outline", radius: 8 }, socialStyle: "iconsNames", effects: { depth: "flat", reflection: false } } },
  { id: "photo", name: "Foto", desc: "Imagen a pantalla completa", patch: { background: { type: "fullimage", overlay: 55 }, colors: { text: "#FFFFFF" }, banner: { enabled: false }, avatar: { shape: "circle", position: "center", size: 104 }, layout: { align: "center" }, buttons: { style: "glass", radius: 999 }, glass: { enabled: true, opacity: 70, blur: 50 }, effects: { depth: "deep" } } },
  { id: "animated", name: "Animado", desc: "Gradiente vivo y suave", patch: { background: { type: "animated", color: "#FF7000", color2: "#7C3AED", angle: 135 }, colors: { text: "#FFFFFF" }, banner: { enabled: false }, avatar: { shape: "bubble", position: "center", size: 104 }, layout: { align: "center" }, buttons: { style: "glass", radius: 999 }, glass: { enabled: true, opacity: 65, blur: 40 }, animations: { enabled: true }, effects: { depth: "floating", glow: true } } },
  // ─── Showcase: modelos, fotógrafos, creadores, fitness, marcas personales ───
  { id: "glamour", name: "Glamour", desc: "Fotografía protagonista", showcase: true, patch: { layout: { align: "left", spacing: "medium", radius: 28, header: "hero" }, background: { type: "color", color: "#0B0B0D", color2: "#1C1A1F" }, colors: { text: "#FFFFFF", accent: "#E9C2A6" }, typography: { family: "modern", titleSize: 3, weight: 800, letterSpacing: -0.5 }, banner: { enabled: false }, hero: { height: "xl", fade: 72, social: true }, buttons: { style: "glass", radius: 999, size: "lg", stack: true }, socialStyle: "icons", glass: { enabled: true, opacity: 72, blur: 60 }, effects: { depth: "deep", reflection: true, glow: false }, componentOrder: SHOWCASE_ORDER.glamour } },
  { id: "noir", name: "Noir", desc: "Retrato y atmósfera", showcase: true, patch: { layout: { align: "center", spacing: "airy", radius: 24, header: "portrait" }, background: { type: "fullimage", color: "#0A0A0A", color2: "#2C2C2E", angle: 160, overlay: 72, blur: 10, brightness: 80 }, colors: { text: "#F4F4F4", accent: "#F4F4F4" }, typography: { family: "minimal", titleSize: 2, weight: 500, letterSpacing: 1.5 }, banner: { enabled: false }, avatar: { shape: "circle", position: "center", size: 132 }, buttons: { style: "outline", radius: 999, size: "md", stack: false }, socialStyle: "outline", glass: { enabled: false }, effects: { depth: "flat", reflection: false, glow: false }, animations: { enabled: false }, componentOrder: SHOWCASE_ORDER.noir } },
  { id: "editorial", name: "Editorial", desc: "Portafolio de revista", showcase: true, patch: { layout: { align: "left", spacing: "medium", radius: 8, header: "editorial" }, background: { type: "color", color: "#F4EFE6", color2: "#E8D3A8" }, colors: { text: "#141414", accent: "#141414" }, typography: { family: "display", bodyFamily: "minimal", titleSize: 4, weight: 500, letterSpacing: 1 }, banner: { enabled: false }, hero: { fade: 0 }, buttons: { style: "solid", radius: 4, size: "lg", stack: true }, socialStyle: "iconsNames", glass: { enabled: false }, effects: { depth: "flat", reflection: false, glow: false }, componentOrder: SHOWCASE_ORDER.editorial } },
  { id: "spotlight", name: "Spotlight", desc: "Creador y fitness", showcase: true, patch: { layout: { align: "left", spacing: "medium", radius: 28, header: "hero" }, background: { type: "color", color: "#121114", color2: "#2A1B10" }, colors: { text: "#FFFFFF", accent: "#FF7000" }, typography: { family: "creative", titleSize: 3, weight: 800, letterSpacing: -0.5 }, banner: { enabled: false }, hero: { height: "lg", fade: 68, social: false }, buttons: { style: "bubble", radius: 999, size: "md", stack: false }, socialStyle: "brand", glass: { enabled: true, opacity: 68, blur: 50 }, effects: { depth: "floating", reflection: true, glow: true }, componentOrder: SHOWCASE_ORDER.spotlight } },
  // ─── Invitación: plantillas exclusivas con formato de invitación (solo tarjetas de tipo Invitación) ───
  ...invitePresets(),
  // ─── Evento: carteles dinámicos con piezas ordenables (solo tarjetas de tipo Evento) ───
  ...eventPresets(),
  // ─── Empleo: ofertas formales e informales con información legal por país (Oferta de trabajo, Búsqueda de personal, Solicitud de servicio) ───
  ...jobPresets(),
  // ─── PREMIUM dinámicas (línea aparte; licencia por tarjeta) ───
  ...PREMIUM_PRESETS,
];
export const FREE_PRESETS = PRESETS.filter((p) => !p.premium);

/** Acomodo libre (foto, texto, redes, botones): SOLO plantillas premium. En plantillas gratuitas no existe ni se ve. */
export const ARRANGE_DEFAULT = { avatar: "center", text: "center", social: "center", contact: "center" };
export const premiumArrange = (d) => (d?.background?.type === "premium" && isPremiumPreset(d?.preset) ? { ...ARRANGE_DEFAULT, ...(isObj(d.arrange) ? d.arrange : {}) } : null);
const JUSTIFY = { left: "justify-start", center: "justify-center", right: "justify-end" };
const TEXT_ALIGN = { left: "text-left", center: "text-center", right: "text-right" };
/** Clase de alineación para un bloque (redes/contacto); sin premium conserva la regla de siempre (layout.align). */
export const justifyFor = (d, key) => { const a = premiumArrange(d); if (!a) return d?.layout?.align === "center" ? "justify-center" : ""; return JUSTIFY[a[key]] || JUSTIFY.center; };
export const textAlignFor = (d) => { const a = premiumArrange(d); if (!a) return d?.layout?.align === "center" ? "text-center" : ""; return TEXT_ALIGN[a.text] || TEXT_ALIGN.center; };
export const isShowcaseHeader = (design) => (design?.layout?.header || "classic") !== "classic";

export const FONT_FAMILIES = {
  modern: "'Manrope', 'Inter', sans-serif",
  minimal: "'DM Sans', 'Inter', sans-serif",
  elegant: "'Playfair Display', Georgia, serif",
  corporate: "'IBM Plex Sans', 'Inter', sans-serif",
  creative: "'Outfit', 'Inter', sans-serif",
  display: "'Bebas Neue', 'Oswald', 'Impact', sans-serif",
  script: "'Great Vibes', 'Playfair Display', cursive",
  serif: "'Cormorant Garamond', 'Playfair Display', Georgia, serif",
  rounded: "'Fredoka', 'Outfit', sans-serif",
};
export const FONT_LABELS = { modern: "Moderna", minimal: "Minimal", elegant: "Elegante", corporate: "Corporativa", creative: "Creativa", display: "Display", script: "Caligrafía", serif: "Serif fina", rounded: "Redondeada" };

export const SAMPLE_DATA = {
  title: "Andrea Ruiz", subtitle: "Diseñadora de marca", description: "Creo identidades que se recuerdan. Hablemos de tu próximo proyecto.",
  avatar_url: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=300&q=60",
  banner_url: "https://images.unsplash.com/photo-1557683316-973673baf926?w=900&q=60",
  contact_info: { phone: "+34 600 000 000", email: "hola@andrea.co", whatsapp: "+34600000000", website: "andrea.co" },
  social_links: [{ type: "instagram", url: "#", label: "Instagram" }, { type: "linkedin", url: "#", label: "LinkedIn" }, { type: "tiktok", url: "#", label: "TikTok" }],
  gallery_photos: [], card_type: "personal",
  links: [{ title: "Ver portafolio", url: "#" }, { title: "Reservar sesión", url: "#" }, { title: "Contactar", url: "#" }],
  showcase: { specialty: "Model / Creator / Lifestyle", city: "Madrid", availability: "Disponible", featured_title: "Nuevo contenido", featured_url: "#", booking: "booking@andrea.co" },
};

// Muestra para las miniaturas de Empleo
export const JOB_SAMPLE = { ...SAMPLE_DATA, card_type: "oferta_trabajo", title: "Diseñador/a UX", subtitle: "Nébula Labs", description: "Diseña experiencias móviles para miles de usuarios.", avatar_url: "https://images.unsplash.com/photo-1560179707-f14e90ef3623?w=200&q=70", custom_fields: { job_details: { country: "CO", company_name: "Nébula Labs", position: "Diseñador/a UX", salary_min: "4500000", salary_max: "6000000", salary_currency: "COP", salary_period: "month", contract_type: "indefinite", remote_option: "hybrid", schedule: "full", city: "Medellín", vacancies: 2, requirements: ["2 años diseñando apps", "Portafolio"], benefits: ["Medicina prepagada", "Home office 3 días"], application_deadline: "2027-02-28", apply_method: "chat" } } };

// Muestra para las miniaturas de Evento
export const EVENT_SAMPLE = { ...SAMPLE_DATA, card_type: "evento", title: "Noche Norte Fest", subtitle: "Música en vivo · 3 escenarios", description: "La gran noche de la ciudad.", banner_url: "https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?w=700&q=60", avatar_url: "https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?w=300&q=60", custom_fields: { eventDate: "2027-03-14", eventTime: "20:00", venue: "Parque Central", venueAddress: "Av. Principal 100", eventCategory: "concierto", ticketPrice: "Desde $20", lineup: ["DJ Nova", "La Banda del Sur", "Mar Azul"], host: "Norte Live" } };

// Muestra para las miniaturas de Invitación
export const INVITE_SAMPLE = { ...SAMPLE_DATA, card_type: "invitacion", title: "Ana & Carlos", subtitle: "Nuestra boda · 6 de junio", description: "Nos casamos y queremos celebrarlo contigo.", avatar_url: "https://images.unsplash.com/photo-1519741497674-611481863552?w=400&q=60", banner_url: "https://images.unsplash.com/photo-1519741497674-611481863552?w=700&q=60", custom_fields: { eventDate: "2027-06-06", eventTime: "17:30", venue: "Finca La Esperanza", venueAddress: "Camino Real 3", dressCode: "Formal", rsvpDeadline: "2027-05-15" } };

// Sample used for showcase thumbnails: the cover photo is the person, not a landscape.
export const SHOWCASE_SAMPLE = { ...SAMPLE_DATA, subtitle: "@andrea.ruiz", banner_url: "https://images.unsplash.com/photo-1529626455594-4ff0802cfb7e?w=900&q=60", description: "Modelo y creadora. Sesiones, campañas y colaboraciones." };

export const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
export const deepMerge = (base, patch) => {
  const out = { ...base };
  Object.entries(patch || {}).forEach(([k, v]) => { out[k] = isObj(v) && isObj(out[k]) ? deepMerge(out[k], v) : v; });
  return out;
};

export const applyPreset = (design, presetId) => {
  const p = PRESETS.find((x) => x.id === presetId) || PRESETS[0];
  const { componentOrder: presetOrder, components: presetComponents, ...patch } = p.patch;
  const prevOrder = design.componentOrder || DEFAULT_DESIGN.componentOrder;
  const order = presetOrder ? [...presetOrder, ...prevOrder.filter((k) => !presetOrder.includes(k))] : prevOrder;
  const out = deepMerge(deepMerge(DEFAULT_DESIGN, patch), { preset: p.id, components: { ...design.components, ...(presetComponents || {}) }, componentOrder: order, cta: design.cta });
  if (!p.premium) out.premium = null; // al volver a una gratuita no queda rastro de la animación premium
  return out;
};

/** Versión fija de una premium (misma paleta, sin video ni animación): respaldo visual y vista pública sin licencia. */
export const staticFallback = (design) => ({ ...design, background: { ...design.background, type: "gradient", videoUrl: null, videoPoster: null }, animations: { enabled: false }, premium: null, preset: "glass" });

const LEGACY = [["premium_glass", "glass"], ["modern_glass", "glass"], ["glass", "glass"], ["fullimg", "photo"], ["animated", "animated"], ["premium_formal", "formal"], ["elegant", "formal"], ["formal", "formal"], ["full_banner_bubble", "modern"], ["edge_actions", "modern"], ["minimal", "minimal"], ["friend", "minimal"], ["clean", "minimal"], ["modern", "modern"], ["pro", "modern"], ["showcase", "modern"], ["tour", "modern"], ["bold", "modern"], ["promo", "modern"], ["gallery", "modern"], ["portfolio", "modern"], ["blocks", "modern"], ["classic", "classic"], ["default", "classic"]];

export const designFromLegacy = (card = {}) => {
  const template = (card.template_id || "default").toLowerCase();
  const preset = (LEGACY.find(([k]) => template.includes(k)) || [null, "modern"])[1];
  let d = applyPreset(DEFAULT_DESIGN, preset);
  if (card.background_color && preset !== "photo") {
    d.background.color = card.background_color;
    if (!["#FFFFFF", "#F9F1EA"].includes(card.background_color.toUpperCase())) d.colors.accent = card.background_color;
  }
  if (card.text_color && !["photo", "animated", "glass"].includes(preset)) d.colors.text = card.text_color;
  if (template === "full_banner_bubble") d = deepMerge(d, { banner: { enabled: true, height: "lg" }, avatar: { position: "inBanner" }, glass: { enabled: true, opacity: 40, blur: 50 } });
  if (template === "edge_actions") d.components.qr = true;
  if (!card.banner_url) { d.banner.enabled = d.banner.enabled && ["modern", "formal"].includes(preset); if (d.banner.enabled) d.banner.style = "gradient"; }
  return d;
};

export const SAFE_BG = "#FAF8F3";
export const isHex = (v) => /^#?[0-9a-f]{6}$/i.test(v || "");
// "transparent", vacío o cualquier valor no hex → crema opaco BRUNO. Nunca tratar un color inválido como oscuro.
export const safeHex = (v, fallback = SAFE_BG) => (isHex(v) ? (v.startsWith("#") ? v : `#${v}`) : fallback);
export const sanitizeDesign = (d) => {
  const bg = d?.background || {};
  const colors = d?.colors || {};
  return {
    ...d,
    background: { ...bg, color: safeHex(bg.color), color2: safeHex(bg.color2, safeHex(bg.color)) },
    colors: { ...colors, text: safeHex(colors.text, "#2B2B2B"), accent: safeHex(colors.accent, "#333333") },
  };
};
export const resolveDesign = (card) => sanitizeDesign(deepMerge(DEFAULT_DESIGN, card?.card_design?.version ? card.card_design : designFromLegacy(card)));

// ─── colour helpers ───────────────────────────────────────────────────
export const rgba = (hex, a) => { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ""); if (!m) return rgba(SAFE_BG, a); const n = parseInt(m[1], 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
export const luminance = (hex) => { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ""); if (!m) return 1; const n = parseInt(m[1], 16); return (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255; };
export const contrastText = (hex) => (luminance(hex) > 0.6 ? "#333333" : "#FFFFFF");

const SHADOWS = { flat: "none", soft: "0 8px 24px -12px rgba(0,0,0,0.25)", deep: "0 18px 40px -14px rgba(0,0,0,0.45)", floating: "0 24px 60px -18px rgba(0,0,0,0.5), 0 2px 6px rgba(0,0,0,0.08)" };
export const depthShadow = (design) => SHADOWS[design.effects?.depth] || SHADOWS.soft;
export const spacingPx = (design) => ({ compact: 12, medium: 20, airy: 32 }[design.layout?.spacing] || 20);

// Bubble Glass surface: gradient + border highlight + inner light + depth. Not a flat rgba blur.
export const surfaceStyle = (design, { strong = false } = {}) => {
  const t = design.colors.text;
  const light = luminance(t) > 0.6; // light text → dark background → white glass
  const base = light ? "255,255,255" : "0,0,0";
  if (!design.glass.enabled) {
    return { backgroundColor: rgba(t, strong ? 0.12 : 0.07), border: `1px solid ${rgba(t, 0.1)}`, boxShadow: design.effects.depth === "flat" ? "none" : "0 4px 14px -8px rgba(0,0,0,0.18)" };
  }
  const a = 1 - design.glass.opacity / 100; // 0 = crystal, 1 = solid
  const blur = Math.round((design.glass.blur / 100) * 36);
  const top = (light ? 0.45 : 0.22) * a + (light ? 0.1 : 0.04);
  const mid = (light ? 0.14 : 0.06) * a + 0.02;
  return {
    background: `linear-gradient(145deg, rgba(${base},${top}) 0%, rgba(${base},${mid}) 45%, rgba(${base},${mid * 0.5}) 100%)`,
    backdropFilter: `blur(${blur}px) saturate(1.35)`, WebkitBackdropFilter: `blur(${blur}px) saturate(1.35)`,
    border: `1px solid rgba(${base},${0.12 + 0.3 * a})`,
    boxShadow: `inset 0 1px 0 rgba(255,255,255,${light ? 0.35 + 0.35 * a : 0.08}), inset 0 -1px 0 rgba(0,0,0,0.06), ${depthShadow(design)}${design.effects.glow ? `, 0 0 32px -6px ${rgba(design.colors.accent, 0.45)}` : ""}`,
  };
};

export const buttonStyle = (design, { primary = false } = {}) => {
  const { buttons, colors } = design; const t = colors.text; const acc = colors.accent;
  const radius = `${buttons.radius}px`;
  const common = { borderRadius: radius, color: t, transition: "transform .18s ease, box-shadow .18s ease, background-color .18s ease" };
  switch (buttons.style) {
    case "solid": return { ...common, backgroundColor: primary ? acc : rgba(t, 0.14), color: primary ? contrastText(acc) : t, boxShadow: design.effects.depth === "flat" ? "none" : "0 6px 16px -8px rgba(0,0,0,0.3)" };
    case "outline": return { ...common, backgroundColor: "transparent", border: `1.5px solid ${primary ? acc : rgba(t, 0.45)}`, color: primary ? acc : t };
    case "minimal": return { ...common, backgroundColor: "transparent", color: primary ? acc : t };
    case "glass": return { ...common, ...surfaceStyle({ ...design, glass: { ...design.glass, enabled: true } }, { strong: true }) };
    case "bubble": default: return { ...common, ...surfaceStyle({ ...design, glass: { ...design.glass, enabled: true } }, { strong: true }), borderRadius: "999px", boxShadow: `${surfaceStyle({ ...design, glass: { ...design.glass, enabled: true } }).boxShadow}` };
  }
};

// Display faces (Bebas) are for titles only; body text falls back to a readable family.
export const bodyFont = (design) => { const t = design.typography; return FONT_FAMILIES[t.bodyFamily || (t.family === "display" ? "minimal" : t.family)] || FONT_FAMILIES.modern; };

export const buttonSizeClass = (design) => ({ sm: "h-9 px-3 text-xs gap-1.5", md: "h-11 px-4 text-sm gap-2", lg: "h-[52px] px-5 text-base gap-2.5" }[design.buttons.size] || "h-11 px-4 text-sm gap-2");

// Framing of the main photo (cover/hero/editorial/fullimage) — keeps the face visible.
export const coverFocus = (design) => { const h = design.hero || DEFAULT_DESIGN.hero; const z = Math.max(100, h.zoom || 100) / 100; return { objectPosition: `${h.focusX}% ${h.focusY}%`, transform: z > 1 ? `scale(${z})` : undefined, transformOrigin: `${h.focusX}% ${h.focusY}%` }; };
export const coverImage = (data, design) => design.background?.imageUrl || data.banner_url || data.avatar_url || null;

export const cardTypeLabel = (type) => __t(({ personal: "Personal", empresarial: "Empresarial", negocio: "Negocio", servicios: "Servicios", lugares: "Lugar", guardian: "Guardian", curriculum: "CV", mascotas: "Mascota", evento: "Evento", invitacion: "Invitación", antesala: "Antesala", oferta_trabajo: "Oferta de trabajo", busqueda_personal: "Búsqueda de personal", solicitud_servicio: "Solicitud de servicio" }[type] || type || ""));

export const CARD_TYPES = [
  { value: "personal", label: "Personal" }, { value: "empresarial", label: "Empresarial" }, { value: "negocio", label: "Negocio" }, { value: "servicios", label: "Servicios" },
  { value: "lugares", label: "Lugares" }, { value: "guardian", label: "Guardian" }, { value: "curriculum", label: "Currículum" }, { value: "mascotas", label: "Mascotas" },
  { value: "evento", label: "Evento" }, { value: "invitacion", label: "Invitación" }, { value: "antesala", label: "Antesala" },
  { value: "oferta_trabajo", label: "Oferta de trabajo" }, { value: "busqueda_personal", label: "Búsqueda de personal" }, { value: "solicitud_servicio", label: "Solicitud de servicio" },
];

export const EMPTY_CUSTOM_FIELDS = {
  experience: [], education: [], skills: [], languages: [], certifications: [], documents: [], references: [],
  job_details: { salary_min: "", salary_max: "", salary_currency: "USD", contract_type: "", remote_option: "", experience_required: "", vacancies: 1, urgency: "normal", benefits: [], requirements: [], application_deadline: "" },
};
