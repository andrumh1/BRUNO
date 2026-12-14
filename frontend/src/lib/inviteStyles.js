// Plantillas EXCLUSIVAS de la tarjeta Invitación: formato de invitación real (papelería), sobre que se abre, fecha protagonista,
// cuenta regresiva, confirmación, calendario y cómo llegar. Cada estilo sirve para varios tipos de evento (boda, XV, cumpleaños,
// bautizo, baby shower, graduación, gala, fiesta, evento corporativo), publicados en BRUNO o externos.
export const INVITE_TYPES = ["invitacion"];

// title/body: familias de FONT_FAMILIES (lib/cardDesign). frame: marco de papelería. decor: decoración viva sobre la tarjeta.
export const INVITE_STYLES = {
  inv_dorada: { name: "Dorada clásica", desc: "Marfil y oro, para bodas y aniversarios", bg: "#FBF6EC", bg2: "#F3E7CF", text: "#3B2F22", accent: "#B08A3E", title: "script", body: "serif", frame: "double", decor: "flourish", seal: "#9C2B2B", envelope: "#EFE3C8" },
  inv_floral: { name: "Floral acuarela", desc: "Flores suaves en las esquinas", bg: "#FFF7F4", bg2: "#FCE9E4", text: "#4A3A3A", accent: "#C46D7E", title: "script", body: "serif", frame: "thin", decor: "floral", seal: "#C46D7E", envelope: "#F7DCD6" },
  inv_noche: { name: "Noche estrellada", desc: "Azul profundo con estrellas que brillan", bg: "#0E1730", bg2: "#1D2C55", text: "#F5EBD3", accent: "#E2BE6A", title: "script", body: "serif", frame: "double", decor: "stars", seal: "#E2BE6A", envelope: "#18264A" },
  inv_minimal: { name: "Minimal editorial", desc: "Tipografía grande y mucho aire", bg: "#FFFFFF", bg2: "#F4F4F2", text: "#141414", accent: "#141414", title: "serif", body: "minimal", frame: "none", decor: "none", seal: "#141414", envelope: "#F1EFEA" },
  inv_fiesta: { name: "Fiesta", desc: "Confeti y color para cumpleaños y celebraciones", bg: "#FFF4E6", bg2: "#FFE1C2", text: "#2A1A3A", accent: "#FF7000", title: "display", body: "creative", frame: "rounded", decor: "confetti", seal: "#FF7000", envelope: "#FFD6A8" },
  inv_infantil: { name: "Infantil", desc: "Globos pastel para niños, baby shower y bautizos", bg: "#F2F8FF", bg2: "#FDEFF7", text: "#2D3A5A", accent: "#6C8CFF", title: "rounded", body: "rounded", frame: "dashed", decor: "balloons", seal: "#FF8FB1", envelope: "#DCEBFF" },
  inv_gala: { name: "Gala", desc: "Negro y oro art déco, para galas y eventos corporativos", bg: "#0C0C0E", bg2: "#1A1712", text: "#F2E6C9", accent: "#C9A44C", title: "serif", body: "corporate", frame: "deco", decor: "deco", seal: "#C9A44C", envelope: "#1C1914" },
  inv_arco: { name: "Arco con foto", desc: "Tu foto en un arco, estilo boho", bg: "#F6EEE6", bg2: "#EADBCB", text: "#4B3427", accent: "#B4643C", title: "script", body: "serif", frame: "arch", decor: "botanical", seal: "#B4643C", envelope: "#E9D7C4" },
  inv_quince: { name: "Quince brillos", desc: "Rosa y lila con destellos, para XV años", bg: "#FFF1F7", bg2: "#EFE3FF", text: "#4A2A4F", accent: "#C25BB0", title: "script", body: "serif", frame: "double", decor: "sparkle", seal: "#C25BB0", envelope: "#F6D9EC" },
};

export const isInviteDesign = (d) => (d?.layout?.header || "") === "invite";

// Plantillas de siempre que se conservan para la Invitación (pocas, como pidió el dueño)
export const INVITE_KEEP_CLASSIC = ["classic", "photo", "animated"];

export const invitePresets = () => Object.entries(INVITE_STYLES).map(([id, s]) => ({
  id, name: s.name, desc: s.desc, invite: true,
  patch: {
    layout: { align: "center", spacing: "medium", radius: 26, header: "invite" },
    background: { type: "gradient", color: s.bg, color2: s.bg2, angle: 180 },
    colors: { text: s.text, accent: s.accent },
    typography: { family: s.title, bodyFamily: s.body, titleSize: 3, weight: 400, letterSpacing: 0 },
    banner: { enabled: false }, avatar: { enabled: true, shape: "circle", position: "center", size: 96 },
    buttons: { style: "outline", radius: 999, size: "md", stack: true },
    effects: { depth: "soft", glow: false, reflection: false },
    invite: { style: id, envelope: true, countdown: true },
    components: { typeFields: false, contact: false, social: false, featured: false, pro: false, purposeContacts: false, qr: true },
    componentOrder: ["bio", "subcards", "gallery", "location", "links", "qr", "contact", "social", "typeFields", "featured", "pro", "purposeContacts", "cta"],
  },
}));
