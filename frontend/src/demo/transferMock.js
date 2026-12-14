/* DEMO: transferir / recibir B-Cards (sin NFC en el navegador: QR y enlaces simulados). */
import QRCode from "qrcode";

const qr = (text, color = "#FF7000") => {
  const q = QRCode.create(text, { errorCorrectionLevel: "M" });
  const n = q.modules.size; const d = q.modules.data; let path = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (d[y * n + x]) path += `M${x + 2} ${y + 2}h1v1h-1z`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 4} ${n + 4}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${path}" fill="${color}"/></svg>`;
  return "data:image/svg+xml;base64," + btoa(svg);
};
const tok = () => Math.random().toString(36).slice(2, 10);
const exp = (min) => new Date(Date.now() + min * 60000).toISOString();
const inboxes = {};

export function transferMock(p, method) {
  let m;
  if (method === "post" && (m = p.match(/^\/cards\/([^/]+)\/transfer-token$/))) {
    const t = tok(); const url = `https://brunocard.com/t/${t}`;
    return { token: t, url, expires_at: exp(15), ttl_seconds: 900, qr_code: qr(url) };
  }
  if (method === "get" && /^\/transfer\/[^/]+$/.test(p) && !p.startsWith("/transfer/inbox")) return { receivers: [] };
  if (method === "post" && p === "/transfer/inbox") {
    const t = tok(); const url = `https://brunocard.com/rx/${t}`;
    inboxes[t] = { token: t, expires_at: exp(10), deliveries: [] };
    return { token: t, url, expires_at: inboxes[t].expires_at, ttl_seconds: 600, qr_code: qr(url) };
  }
  if (method === "get" && (m = p.match(/^\/transfer\/inbox\/([^/]+)$/))) {
    const ib = inboxes[m[1]];
    if (ib) return { ...ib, mine: true, expired: false, receiver: { name: "Brayan Amaya" } };
    return { token: m[1], mine: false, expired: false, expires_at: exp(10), receiver: { name: "Laura Gómez" } };
  }
  if (method === "post" && (m = p.match(/^\/transfer\/inbox\/([^/]+)\/push$/))) return { ok: true, transfer_token: tok(), receiver: { name: "Laura Gómez" } };
  return undefined;
}
