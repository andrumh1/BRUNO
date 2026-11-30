/* Compartir unificado (salida): Web Share API nativo y, si no existe o falla, hoja con WhatsApp · Facebook · X · Telegram · Copiar · HIVE.
 * El enlace compartido es siempre el público con vista previa (OG) del servidor. */
const BACKEND = process.env.REACT_APP_BACKEND_URL;
export const SHARE_EVENT = "bruno:share";
export const HIVE_SHARE_URL = "https://hivemsn.com/share?url=";

export const shareUrlFor = {
  post: (id) => `${BACKEND}/api/share/p/${id}`,
  card: (id) => `${BACKEND}/api/share/c/${id}`,
  store: (id) => `${BACKEND}/api/share/s/${id}`,
  product: (id) => `${BACKEND}/api/share/m/${id}`,
  profile: (id) => `${BACKEND}/api/share/u/${id}`,
};

export const openShareSheet = (detail) => window.dispatchEvent(new CustomEvent(SHARE_EVENT, { detail }));

/** Comparte {title, text, url}. Devuelve "native" | "cancelled" | "sheet". */
export async function shareContent({ title = "BRUNO", text = "", url, kind = "link" }) {
  if (!url) return "sheet";
  if (typeof navigator !== "undefined" && navigator.share) {
    try { await navigator.share({ title, text, url }); return "native"; } catch (e) { if (e?.name === "AbortError") return "cancelled"; }
  }
  openShareSheet({ title, text, url, kind });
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
    { id: "hive", label: "HIVE", color: "#ff6a00", href: `${HIVE_SHARE_URL}${enc(url)}&text=${enc(msg)}` },
  ];
};
