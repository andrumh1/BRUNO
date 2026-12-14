// Plantillas EXCLUSIVAS de la tarjeta Evento: cartel dinámico (portada, fecha, cartel/lineup, precio y entradas, cuenta regresiva,
// cómo llegar) con piezas que el dueño reordena u oculta dentro de la plantilla. Sirven para cualquier evento que se quiera publicitar.
export const EVENT_TYPES = ["evento"];
export const EVENT_ITEMS = ["cover", "badge", "title", "info", "lineup", "price", "countdown", "actions"];
export const EVENT_ITEM_LABELS = { cover: "Portada con fecha", badge: "Tipo de evento", title: "Nombre del evento", info: "Fecha, hora y lugar", lineup: "Cartel / artistas / ponentes", price: "Precio y entradas", countdown: "Cuenta regresiva", actions: "Agendar, cómo llegar y compartir" };

// title/body: familias de FONT_FAMILIES. fx: efecto vivo de la plantilla.
export const EVENT_STYLES = {
  evt_neon: { name: "Neón concierto", desc: "Luces neón para conciertos y shows", bg: "#07070F", bg2: "#16102B", text: "#F5F3FF", accent: "#FF2E88", accent2: "#22D3EE", title: "display", body: "modern", fx: "beams", order: ["cover", "badge", "title", "info", "lineup", "price", "countdown", "actions"] },
  evt_festival: { name: "Festival atardecer", desc: "Degradado vivo para festivales al aire libre", bg: "#FF7000", bg2: "#7C3AED", text: "#FFFFFF", accent: "#FFE66D", accent2: "#FF4FA3", title: "display", body: "creative", fx: "rays", order: ["cover", "title", "badge", "lineup", "info", "countdown", "price", "actions"] },
  evt_conferencia: { name: "Conferencia", desc: "Limpia y profesional para charlas y congresos", bg: "#F8FAFC", bg2: "#E2E8F0", text: "#0F172A", accent: "#2563EB", accent2: "#0EA5E9", title: "corporate", body: "corporate", fx: "grid", order: ["badge", "title", "info", "cover", "lineup", "price", "countdown", "actions"] },
  evt_deportivo: { name: "Deportivo", desc: "Diagonales y velocidad para torneos y carreras", bg: "#0B0F0A", bg2: "#1A2414", text: "#F7FEE7", accent: "#A3E635", accent2: "#FACC15", title: "display", body: "modern", fx: "speed", order: ["cover", "title", "info", "countdown", "badge", "lineup", "price", "actions"] },
  evt_feria: { name: "Feria y mercado", desc: "Banderines de colores para ferias y bazares", bg: "#FFF8EC", bg2: "#FDEBD0", text: "#3A2414", accent: "#E4572E", accent2: "#29BF12", title: "creative", body: "creative", fx: "bunting", order: ["title", "badge", "cover", "info", "price", "lineup", "countdown", "actions"] },
  evt_club: { name: "Noche de club", desc: "Luces que laten para fiestas y discotecas", bg: "#14061F", bg2: "#2A0B3D", text: "#FCE7F3", accent: "#E879F9", accent2: "#FBBF24", title: "display", body: "modern", fx: "lights", order: ["cover", "badge", "title", "lineup", "info", "price", "countdown", "actions"] },
  evt_cultural: { name: "Cultural", desc: "Editorial de museo para arte, teatro y cine", bg: "#F3EEE6", bg2: "#E9E1D4", text: "#1C1917", accent: "#C2410C", accent2: "#1C1917", title: "serif", body: "serif", fx: "paper", order: ["badge", "title", "cover", "info", "lineup", "countdown", "price", "actions"] },
  evt_gastro: { name: "Gastronómico", desc: "Cálido para catas, ferias de comida y cenas", bg: "#24160F", bg2: "#3A2417", text: "#FFF7ED", accent: "#F59E0B", accent2: "#EF4444", title: "serif", body: "creative", fx: "glow", order: ["cover", "title", "badge", "info", "price", "lineup", "countdown", "actions"] },
};

export const EVENT_KEEP_CLASSIC = ["modern", "glass", "photo"];
export const eventStyleOf = (d) => EVENT_STYLES[d?.event?.style] || EVENT_STYLES.evt_neon;
export const eventOrder = (d) => {
  const base = d?.event?.order?.length ? d.event.order : eventStyleOf(d).order;
  return [...base.filter((k) => EVENT_ITEMS.includes(k)), ...EVENT_ITEMS.filter((k) => !base.includes(k))];
};

export const eventPresets = () => Object.entries(EVENT_STYLES).map(([id, s]) => ({
  id, name: s.name, desc: s.desc, event: true,
  patch: {
    layout: { align: "left", spacing: "medium", radius: 24, header: "event" },
    background: { type: s.fx === "rays" ? "animated" : "gradient", color: s.bg, color2: s.bg2, angle: 160 },
    colors: { text: s.text, accent: s.accent },
    typography: { family: s.title, bodyFamily: s.body, titleSize: 3, weight: 700, letterSpacing: 0 },
    banner: { enabled: true, height: "lg", style: "image" }, avatar: { enabled: true, shape: "circle", position: "left", size: 72 },
    buttons: { style: "solid", radius: 14, size: "md", stack: false },
    effects: { depth: "soft", glow: true, reflection: false },
    event: { style: id, order: s.order, hidden: [], countdown: true },
    components: { typeFields: false, featured: false, pro: false, purposeContacts: false, qr: true },
    componentOrder: ["bio", "subcards", "gallery", "location", "links", "contact", "social", "qr", "typeFields", "featured", "pro", "purposeContacts", "cta"],
  },
}));
