/* Compartir unificado (salida): Web Share API nativo y, si no existe o falla, hoja con WhatsApp · Facebook · X · Telegram · Copiar · HIVE.
 * El enlace compartido es siempre el público con vista previa (OG) del servidor. */
const BACKEND = process.env.REACT_APP_BACKEND_URL;
export const SHARE_EVENT = "bruno:share";
/* HIVE (hivemsn.com) solo enruta "/", "/login", "/auth/callback" y "/u/:handle" (cualquier otra ruta redirige a "/" perdiendo la query).
 * Por eso el deep-link va en la raíz: HIVE recibe url + text en la propia dirección y, además, el enlace queda copiado al portapapeles. */
export const HIVE_SHARE_URL = "https://hivemsn.com/?share=1&url=";
/* El enlace viaja TRES veces para que llegue sí o sí: en `url`, dentro de `text` y copiado al portapapeles al abrir. */
export const hiveShareLink = (url, text = "") => `${HIVE_SHARE_URL}${encodeURIComponent(url)}&text=${encodeURIComponent(`${text ? `${text} ` : ""}${url}`)}&from=bruno&compose=1`;

export const shareUrlFor = {
  post: (id) => `${BACKEND}/api/share/p/${id}`,
  card: (id) => `${BACKEND}/api/share/c/${id}`,
  store: (id) => `${BACKEND}/api/share/s/${id}`,
  product: (id) => `${BACKEND}/api/share/m/${id}`,
  profile: (id) => `${BACKEND}/api/share/u/${id}`,
};

export const openShareSheet = (detail) => window.dispatchEvent(new CustomEvent(SHARE_EVENT, { detail }));

export const canNativeShare = () => typeof navigator !== "undefined" && typeof navigator.share === "function";

/** Comparte {title, text, url}. Devuelve "native" | "cancelled" | "sheet".
 *  Con `onImage` (tarjetas) la hoja BRUNO se abre siempre: incluye «Imagen» (9:16 / 1:1 con QR) y «Más apps» (compartir nativo) cuando existe. */
export async function shareContent({ title = "BRUNO", text = "", url, kind = "link", onImage, onQr }) {
  if (!url) return "sheet";
  if (!onImage && canNativeShare()) {
    try { await navigator.share({ title, text, url }); return "native"; } catch (e) { if (e?.name === "AbortError") return "cancelled"; }
  }
  openShareSheet({ title, text, url, kind, onImage, onQr });
  return "sheet";
}

export const shareTargets = ({ title, text, url }) => {
  const msg = [title, text].filter(Boolean).join(" · ").slice(0, 160);
  const enc = encodeURIComponent;
  return [
    { id: "wa", label: "WhatsApp", color: "#25D366", href: `https://wa.me/?text=${enc(`${msg} ${url}`)}` },
    { id: "fb", label: "Facebook", color: "#1877F2", href: `https://www.facebook.com/sharer/sharer.php?u=${enc(url)}` },
    { id: "x", label: "X", color: "#111111", href: `https://twitter.com/intent/tweet?url=${enc(url)}&text=${enc(msg)}` },
    { id: "tg", label: "Telegram", color: "#229ED9", href: `https://t.me/share/url?url=${enc(url)}&text=${enc(msg)}` },
    { id: "hive", label: "Abrir en HIVE", color: "#ff6a00", href: hiveShareLink(url, msg) },
  ];
};
