// Normalización única de @usuario: nunca «@@», sin espacios, minúsculas. El @ visible lo pone la UI, no el valor.
export const normalizeHandle = (v = "") => String(v || "").replace(/\s+/g, "").replace(/^@+/, "").toLowerCase();
export const looksLikeEmail = (v = "") => /^[^@\s]+@[^@\s]+$/.test(String(v || "").trim());
export const looksLikePhone = (v = "") => { const s = String(v || "").trim(); return /^\+?[\d\s().-]+$/.test(s) && s.replace(/\D/g, "").length >= 3; };
// Identificador de acceso: @usuario (normalizado), teléfono o correo (se respetan tal cual, sin espacios).
export const normalizeIdentifier = (v = "") => { const s = String(v || "").replace(/\s+/g, ""); return looksLikeEmail(s) || looksLikePhone(s) ? s : normalizeHandle(s); };
export const isContactIdentifier = (v = "") => looksLikeEmail(v) || looksLikePhone(v);
export const withAt = (v = "") => { const h = normalizeHandle(v); return h ? `@${h}` : ""; };
