export const OCTO_SHORT = { A: "Octo A", B: "Octo B", C: "Octo C" };
export const OCTO_NAMES = { A: "Octo A · Dinero real", B: "Octo B · Interacción", C: "Octo C · Views" };
export const OCTO_HINT = { A: "100 A = 1 USD. Se compra, se gana vendiendo y se retira a banco.", B: "Se gana interactuando: videos, likes, comentarios, guardados, ventas y referidos.", C: "Se gana solo con views válidas. Se usa dentro de la app." };
export const OCTO_COLOR = { A: "emerald", B: "amber", C: "sky" };

// Agrupa SIEMPRE los miles (3.032 B · 14.500 A), a diferencia de Intl "es" que deja los de 4 cifras sin punto.
const grp = (n) => { const neg = n < 0 ? "-" : ""; return neg + String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, "."); };
// A se cuenta en unidades enteras (1 A = 1 centavo); B y C son enteros.
export const fmtOcto = (n, cur) => `${grp(Math.round(n || 0))} ${cur}`;
export const usdOfA = (a) => `${(Math.round(a || 0) / 100).toLocaleString("es", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} US$`;
