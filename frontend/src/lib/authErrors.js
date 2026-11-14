/* Un solo traductor de errores de autenticación (registro, @usuario, Google, login) → mensaje claro + campo afectado.
 * Nunca deja un fallo sin explicación: si la respuesta no viene de BRUNO (p. ej. un 403 del borde/CDN) lo dice. */
import { USERNAME_RULE } from "@/components/auth/UsernameField";
import { t as __t } from "@/contexts/LanguageContext";

const FIELD_422 = {
  email: () => __t("Escribe un correo válido (ejemplo: nombre@dominio.com)"),
  username: () => USERNAME_RULE,
  password: () => __t("La contraseña debe tener al menos 6 caracteres"),
  name: () => __t("Escribe tu nombre completo"),
  identifier: () => __t("Escribe tu @usuario o teléfono"),
  session_id: () => __t("Falta el identificador de sesión de Google"),
};

const fromBruno = (res) => String(res?.headers?.["content-type"] || "").includes("application/json");

export function describeAuthError(err, fallback) {
  const res = err?.response;
  if (!res) {
    if (err?.code === "ERR_CANCELED") return { message: "" };
    return { message: __t("No se pudo conectar con BRUNO. Revisa tu internet e inténtalo de nuevo."), code: "network" };
  }
  const { status, data } = res;
  const d = data?.detail;
  if (status === 422 && Array.isArray(d)) {
    const first = d[0] || {};
    const field = (first.loc || []).filter((x) => x !== "body")[0];
    const text = FIELD_422[field]?.() || first.msg || __t("Revisa los datos del formulario");
    return { message: text, field, code: "validation" };
  }
  if (d && typeof d === "object") {
    const field = d.error === "username_taken" || d.error === "taken" || d.error === "reserved" || d.error === "invalid" || d.error === "already_set" ? "username" : d.field;
    return { message: d.message || d.error || fallback, field, suggestions: d.suggestions || [], code: d.error };
  }
  if (typeof d === "string") {
    if (/email already registered/i.test(d)) return { message: __t("Ese correo ya tiene una cuenta. Inicia sesión o recupera tu contraseña."), field: "email", code: "email_taken" };
    return { message: d, code: status === 429 ? "rate_limited" : "detail" };
  }
  if (!fromBruno(res)) {
    return { message: `${__t("La solicitud fue bloqueada antes de llegar a BRUNO")} (HTTP ${status}${res.headers?.server ? ` · ${res.headers.server}` : ""}). ${__t("Inténtalo de nuevo en unos segundos; si persiste, avísanos.")}`, code: "edge", status };
  }
  return { message: `${fallback} (HTTP ${status})`, code: "unknown", status };
}
