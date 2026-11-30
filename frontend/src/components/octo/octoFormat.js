import { t as __t, numberLocale } from "@/contexts/LanguageContext";
// Claves internas A/B/C → nombres definitivos visibles: Octo Oro (dinero real) · Octo Plata (interacción) · Octo Bronce (views).
export const OCTO_BRAND = "Octo";
export const GIFT_ANIMATIONS = { float: "Flota", burst: "Explota", rain: "Lluvia", bounce: "Rebota", spin: "Gira" };
export const OCTO_SHORT = { A: "Octo Oro", B: "Octo Plata", C: "Octo Bronce" };
export const OCTO_UNIT = { A: "Oro", B: "Plata", C: "Bronce" };
export const OCTO_NAMES = { A: "Octo Oro · Dinero real", B: "Octo Plata · Interacción", C: "Octo Bronce · Views" };
export const OCTO_HINT = { A: "100 Oro = 1 USD. Se compra, se gana vendiendo y se retira a banco.", B: "Se gana interactuando: videos, likes, comentarios, guardados, ventas y referidos.", C: "Se gana solo con views válidas. Se usa dentro de la app." };
export const octoHint = (cur) => __t(OCTO_HINT[cur] || "");
export const OCTO_COLOR = { A: "emerald", B: "amber", C: "sky" };

const isEn = () => numberLocale() === "en-US";
// Agrupa SIEMPRE los miles (3.032 Plata · 14.500 Oro en es · 3,032 / 14,500 en en), a diferencia de Intl "es" que deja los de 4 cifras sin punto.
const grp = (n) => { const neg = n < 0 ? "-" : ""; return neg + String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, isEn() ? "," : "."); };
// Oro se cuenta en unidades enteras (1 Oro = 1 centavo); Plata y Bronce son enteros.
export const fmtOcto = (n, cur) => `${grp(Math.round(n || 0))} ${__t(OCTO_UNIT[cur] || cur)}`;
export const usdOfA = (a) => { const v = Math.round(a || 0); const ent = Math.floor(Math.abs(v) / 100); const dec = String(Math.abs(v) % 100).padStart(2, "0"); const sign = v < 0 ? "-" : ""; return isEn() ? `${sign}US$${grp(ent)}.${dec}` : `${sign}${grp(ent)},${dec} US$`; };
