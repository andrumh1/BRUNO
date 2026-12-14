// Plantillas EXCLUSIVAS de empleo (Oferta de trabajo · Búsqueda de personal · Solicitud de servicio): formales e informales,
// con piezas que el dueño reordena u oculta (empresa, puesto, etiquetas, salario, lugar, requisitos, beneficios, proceso,
// fecha límite, información legal del país y botón de postular).
export const JOB_TYPES = ["oferta_trabajo", "busqueda_personal", "solicitud_servicio"];
export const JOB_ITEMS = ["brand", "title", "tags", "salary", "place", "summary", "requirements", "benefits", "process", "deadline", "legal", "actions"];
export const JOB_ITEM_LABELS = {
  brand: "Empresa / empleador", title: "Puesto", tags: "Modalidad, jornada y contrato", salary: "Salario", place: "Lugar y horario", summary: "Funciones del cargo",
  requirements: "Requisitos", benefits: "Beneficios", process: "Cómo postular (pasos)", deadline: "Fecha límite", legal: "Información legal del país", actions: "Postular y compartir",
};

// tone: formal | informal (se muestra en el selector). title/body: familias de FONT_FAMILIES.
export const JOB_STYLES = {
  job_corporativo: { name: "Corporativo", desc: "Formal y sobrio para empresas", tone: "formal", bg: "#F8FAFC", bg2: "#E8EEF6", text: "#0B1B33", accent: "#1D4ED8", accent2: "#0EA5E9", title: "corporate", body: "corporate", fx: "lines", order: ["brand", "title", "tags", "salary", "place", "summary", "requirements", "benefits", "process", "deadline", "legal", "actions"] },
  job_ejecutivo: { name: "Ejecutivo", desc: "Negro y dorado para cargos directivos", tone: "formal", bg: "#0D0D0F", bg2: "#1C1A16", text: "#F5F1E8", accent: "#C9A24B", accent2: "#E8D7A6", title: "serif", body: "corporate", fx: "sheen", order: ["brand", "title", "tags", "summary", "salary", "place", "requirements", "benefits", "process", "deadline", "legal", "actions"] },
  job_institucional: { name: "Institucional", desc: "Sector público, ONG y educación", tone: "formal", bg: "#F4F7F2", bg2: "#E3ECDF", text: "#12261A", accent: "#1F7A4D", accent2: "#B7791F", title: "serif", body: "serif", fx: "seal", order: ["brand", "title", "tags", "place", "summary", "requirements", "salary", "benefits", "process", "deadline", "legal", "actions"] },
  job_salud: { name: "Salud y ciencia", desc: "Limpia para clínicas, laboratorios y tecnología", tone: "formal", bg: "#FFFFFF", bg2: "#E6F6F4", text: "#0F2A2E", accent: "#0F9488", accent2: "#38BDF8", title: "modern", body: "modern", fx: "pulse", order: ["brand", "title", "tags", "salary", "place", "requirements", "summary", "benefits", "process", "deadline", "legal", "actions"] },
  job_startup: { name: "Startup", desc: "Vibrante para equipos jóvenes y tecnología", tone: "informal", bg: "#1A0B2E", bg2: "#3B1170", text: "#FFFFFF", accent: "#FF7000", accent2: "#A78BFA", title: "display", body: "modern", fx: "blobs", order: ["title", "brand", "tags", "salary", "benefits", "summary", "requirements", "place", "process", "deadline", "legal", "actions"] },
  job_creativo: { name: "Creativo", desc: "Divertida para agencias, diseño y contenido", tone: "informal", bg: "#FFE66D", bg2: "#FFB4A2", text: "#1E1B18", accent: "#E4572E", accent2: "#2E86AB", title: "creative", body: "creative", fx: "confetti", order: ["title", "tags", "brand", "summary", "benefits", "salary", "requirements", "place", "process", "deadline", "legal", "actions"] },
  job_oficios: { name: "Oficios y campo", desc: "Cálida para construcción, taller, agro y servicios", tone: "informal", bg: "#2B2118", bg2: "#4A3626", text: "#FFF7ED", accent: "#F59E0B", accent2: "#84CC16", title: "display", body: "modern", fx: "stripes", order: ["title", "salary", "place", "tags", "requirements", "benefits", "brand", "summary", "process", "deadline", "legal", "actions"] },
  job_turnos: { name: "Turnos y temporada", desc: "Rápida para restaurantes, tiendas y eventos", tone: "informal", bg: "#B91C1C", bg2: "#7F1D1D", text: "#FFFFFF", accent: "#FDE047", accent2: "#FFFFFF", title: "display", body: "modern", fx: "tape", order: ["title", "salary", "tags", "place", "benefits", "requirements", "brand", "process", "deadline", "summary", "legal", "actions"] },
  job_ya: { name: "¡Se busca ya!", desc: "Urgente: vacante para empezar de inmediato", tone: "informal", bg: "#0B0B0B", bg2: "#1F1F1F", text: "#FFFFFF", accent: "#22C55E", accent2: "#FF7000", title: "display", body: "modern", fx: "siren", order: ["title", "deadline", "salary", "tags", "place", "requirements", "benefits", "brand", "process", "summary", "legal", "actions"] },
};

export const JOB_KEEP_CLASSIC = ["modern", "formal", "minimal"];
export const jobStyleOf = (d) => JOB_STYLES[d?.job?.style] || JOB_STYLES.job_corporativo;
export const jobOrder = (d) => {
  const base = d?.job?.order?.length ? d.job.order : jobStyleOf(d).order;
  return [...base.filter((k) => JOB_ITEMS.includes(k)), ...JOB_ITEMS.filter((k) => !base.includes(k))];
};

export const jobPresets = () => Object.entries(JOB_STYLES).map(([id, s]) => ({
  id, name: s.name, desc: s.desc, job: true, tone: s.tone,
  patch: {
    layout: { align: "left", spacing: "medium", radius: s.tone === "formal" ? 16 : 26, header: "job" },
    background: { type: "gradient", color: s.bg, color2: s.bg2, angle: 160 },
    colors: { text: s.text, accent: s.accent },
    typography: { family: s.title, bodyFamily: s.body, titleSize: 3, weight: 700, letterSpacing: 0 },
    banner: { enabled: true, height: "md", style: "image" }, avatar: { enabled: true, shape: s.tone === "formal" ? "rounded" : "circle", position: "left", size: 64 },
    buttons: { style: "solid", radius: s.tone === "formal" ? 10 : 16, size: "md", stack: false },
    effects: { depth: "soft", glow: s.tone !== "formal", reflection: false },
    job: { style: id, order: s.order, hidden: [] },
    components: { typeFields: false, featured: false, pro: false, purposeContacts: false, qr: true },
    componentOrder: ["bio", "subcards", "gallery", "location", "links", "contact", "social", "qr", "typeFields", "featured", "pro", "purposeContacts", "cta"],
  },
}));
