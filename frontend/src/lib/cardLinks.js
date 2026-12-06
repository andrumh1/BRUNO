/* Única fuente de verdad para los href de una tarjeta pública: nunca un valor crudo que el navegador resuelva como /c/<valor>. */
export const ensureHttp = (u) => { const s = String(u || "").trim(); if (!s) return "#"; return /^(https?:|mailto:|tel:|sms:|geo:)/i.test(s) ? s : `https://${s.replace(/^\/+/, "")}`; };

export const digits = (s) => String(s || "").replace(/[^\d+]/g, "");

/** Valor libre (texto de un campo): correo → mailto:, número → tel:, resto → https:// */
export const hrefFor = (v) => {
  const s = String(v || "").trim();
  if (!s) return null;
  if (/^(mailto:|tel:|sms:|https?:)/i.test(s)) return s;
  if (s.includes("@") && !s.includes("/")) return `mailto:${s}`;
  if (/^\+?[\d\s()-]{7,}$/.test(s)) return `tel:${digits(s)}`;
  return ensureHttp(s);
};

/** Enlace social {type, url}: el tipo decide el esquema aunque el usuario haya escrito solo el número o el correo. */
export const socialHref = (l) => {
  const raw = String(l?.url || "").trim();
  if (!raw) return "#";
  if (/^(mailto:|tel:|sms:|https?:)/i.test(raw)) return raw;
  switch (l?.type) {
    case "email": return `mailto:${raw}`;
    case "phone": return `tel:${digits(raw)}`;
    case "whatsapp": return `https://wa.me/${digits(raw).replace(/^\+/, "")}`;
    case "location": return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(raw)}`;
    default: return hrefFor(raw);
  }
};

export const isExternal = (href) => /^https?:/i.test(href || "");
