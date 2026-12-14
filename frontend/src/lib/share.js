import { playSound } from "@/lib/sounds";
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

/* Enlaces cortos para publicar: …/api/share/c/<id-largo> → …/api/x/<7 letras>. Misma vista previa y mismo destino;
 * el enlace largo sigue funcionando. Se guarda en caché y, si el servidor tarda, se comparte el largo (nunca se pierde). */
const SHORT_RE = /\/api\/share\/(c|u|p|s|m)\/([^/?#]+)/;
const shortCache = (() => { try { return JSON.parse(localStorage.getItem("bruno_short_links") || "{}"); } catch { return {}; } })();
export async function shortenShareUrl(url, { timeout = 1500 } = {}) {
  const m = typeof url === "string" && url.match(SHORT_RE);
  if (!m || !BACKEND || !url.startsWith(BACKEND)) return url;
  const key = `${m[1]}:${m[2]}`;
  const tail = url.slice(url.indexOf(m[0]) + m[0].length); // conserva ?ref=… si lo hay
  if (shortCache[key]) return `${BACKEND}/api/x/${shortCache[key]}${tail}`;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeout);
    const r = await fetch(`${BACKEND}/api/share/short`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: m[1], id: m[2] }), signal: ctrl.signal });
    clearTimeout(t);
    const j = r.ok ? await r.json() : null;
    if (!j?.code) return url;
    shortCache[key] = j.code;
    try { localStorage.setItem("bruno_short_links", JSON.stringify(shortCache)); } catch { /* ignore */ }
    return `${BACKEND}/api/x/${j.code}${tail}`;
  } catch { return url; }
}
/** Deja listo el enlace corto antes del toque (para que «Compartir» no espere). */
export const warmShortLink = (url) => { shortenShareUrl(url).catch(() => {}); };

/** Comparte {title, text, url}. Devuelve "native" | "cancelled" | "sheet".
 *  Con `onImage` (tarjetas) la hoja BRUNO se abre siempre: incluye «Imagen» (9:16 / 1:1 con QR) y «Más apps» (compartir nativo) cuando existe. */
export async function shareContent({ title = "BRUNO", text = "", url, kind = "link", onImage, onQr }) {
  if (!url) return "sheet";
  url = await shortenShareUrl(url);
  if (kind === "card") playSound("compartirBCard"); // sonido de marca al compartir una B-Card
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
    { id: "hive", label: "Abrir en HIVE", color: "#ff7000", href: hiveShareLink(url, msg) },
  ];
};
