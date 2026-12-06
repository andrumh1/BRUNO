/* Genera una imagen de una tarjeta/perfil BRUNO con el sello corporativo.
   format: "story" 1080×1920 (IG/WhatsApp) · "square" 1080×1080 (feed IG/Facebook/TikTok/LinkedIn). */
import QRCode from "qrcode";
import { getCustomSeal } from "@/lib/shareHistory";
import { rasterizeCard } from "@/lib/cardRasterize";
import { resolveDesign, deepMerge } from "@/lib/cardDesign";
import { isNative } from "@/native/capacitor";
import { saveToDevice } from "@/native/files";

/* Tamaños listos para redes: historia 9:16 · post 1:1 · post vertical 4:5 · perfil 1:1 (zona segura circular) · horizontal 16:9. */
export const SHARE_FORMATS = {
  story: { W: 1080, H: 1920, label: "Historia 9:16", hint: "1080×1920 · Instagram, WhatsApp, TikTok" },
  square: { W: 1080, H: 1080, label: "Post 1:1", hint: "1080×1080 · feed Instagram, Facebook, LinkedIn" },
  portrait: { W: 1080, H: 1350, label: "Post 4:5", hint: "1080×1350 · post vertical Instagram / Facebook" },
  profile: { W: 1080, H: 1080, label: "Perfil 1:1", hint: "1080×1080 · foto de perfil, zona segura circular", circle: true },
  landscape: { W: 1920, H: 1080, label: "Horizontal 16:9", hint: "1920×1080 · portadas y publicaciones horizontales", wide: true },
};
const FORMATS = SHARE_FORMATS;
export const ORANGE = "#ff6a00", CREAM = "#f9f1ea", GRAY = "#474747";

export const loadImg = (src) => new Promise((res) => {
  if (!src) return res(null);
  const im = new Image(); im.crossOrigin = "anonymous";
  im.onload = () => res(im); im.onerror = () => res(null); im.src = src;
});
export const lum = (hex) => { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ""); if (!m) return 0; const n = parseInt(m[1], 16); return (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255; };
export const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
export const wrap = (ctx, text, maxW, maxLines) => {
  const words = String(text || "").split(/\s+/), lines = []; let cur = "";
  for (const w of words) { const t = cur ? `${cur} ${w}` : w; if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = lines[maxLines - 1].replace(/\s?\S*$/, "…"); }
  return lines;
};
export const cover = (ctx, im, x, y, w, h) => { const s = Math.max(w / im.width, h / im.height); const dw = im.width * s, dh = im.height * s; ctx.drawImage(im, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh); };

export async function renderCardImage(card, { qr, url, dark = false, format = "story", bgColor, phrase, design, handle } = {}) {
  // Diseño real de la tarjeta (ONE CARD ENGINE) + overrides de la plantilla de compartir.
  let d = design || resolveDesign(card);
  if (bgColor) d = deepMerge(d, { background: { color: bgColor, type: ["image", "fullimage"].includes(d.background.type) ? d.background.type : d.background.type === "animated" ? "gradient" : d.background.type }, colors: { text: lum(bgColor) > 0.72 ? GRAY : "#ffffff" } });
  if (phrase) card = { ...card, description: phrase };
  const F = FORMATS[format] || FORMATS.story; const W = F.W, H = F.H;
  if (!qr && url) { try { qr = await QRCode.toDataURL(url, { width: 520, margin: 1, color: { dark: "#474747", light: "#ffffff" } }); } catch { /* sin QR */ } }
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const ctx = c.getContext("2d");
  const bg = d.background.color || ORANGE;
  const fg = d.colors.text || "#ffffff";
  // Composición por formato: en 16:9 la tarjeta va a la izquierda y QR/enlace/@ a la derecha; en perfil todo cabe dentro del círculo seguro.
  const sq = format !== "story";
  const wide = !!F.wide, circle = !!F.circle;
  const cx = wide ? 90 : circle ? 250 : 90, cw = wide ? Math.round(W * 0.5) - 120 : circle ? W - 500 : W - 180;
  const [cardCanvas, bear, wordmark, qrImg, seal, avatarImg, bannerImg] = await Promise.all([
    rasterizeCard(card, d, { width: 390, pixelRatio: cw / 390 }).catch(() => null), loadImg("/brand/icon-white.png"), loadImg("/brand/logo-h-white.png"), loadImg(qr), loadImg(getCustomSeal()),
    loadImg(card.avatar_url), loadImg(card.banner_url),
  ]);

  // Fondo: gris/crema corporativo con glow del color de la tarjeta
  ctx.fillStyle = dark ? "#333333" : CREAM; ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W / 2, H * 0.4, 80, W / 2, H * 0.4, W * 0.85); glow.addColorStop(0, `${bg}66`); glow.addColorStop(1, `${bg}00`);
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);

  // Zonas: tarjeta real arriba (o a la izquierda en 16:9) · fila QR + sello · pie con logotipo
  const qs = circle ? 150 : sq ? 170 : 230, footerH = circle ? 150 : sq ? 120 : 190, rowH = qs + 32, gap = circle ? 20 : sq ? 28 : 44;
  const top = circle ? 150 : sq ? 60 : 170;
  const avail = wide ? H - 90 - footerH - 30 : H - top - footerH - rowH - gap * 2;
  const r = (d.layout?.radius ?? 24) * (cw / 390);
  let drawW = cw, drawH = Math.min(avail, 600);
  if (cardCanvas) { const scale = Math.min(1, avail / cardCanvas.height); drawW = cw * scale; drawH = cardCanvas.height * scale; }
  const dx = cx + (cw - drawW) / 2, cy = wide ? 90 + (avail - drawH) / 2 : top + (avail - drawH) / 2;
  if (circle) { // zona segura circular (lo que las redes recortan queda fuera del círculo)
    ctx.save(); ctx.beginPath(); ctx.arc(W / 2, H / 2, Math.min(W, H) / 2 - 4, 0, Math.PI * 2); ctx.lineWidth = 6; ctx.setLineDash([22, 16]); ctx.strokeStyle = `${bg}aa`; ctx.stroke(); ctx.restore();
  }
  ctx.save(); ctx.shadowColor = "rgba(71,71,71,.35)"; ctx.shadowBlur = 60; ctx.shadowOffsetY = 24;
  rr(ctx, dx, cy, drawW, drawH, r); ctx.fillStyle = bg; ctx.fill(); ctx.restore();
  ctx.save(); rr(ctx, dx, cy, drawW, drawH, r); ctx.clip();
  if (cardCanvas) ctx.drawImage(cardCanvas, dx, cy, drawW, drawH);
  else drawFallbackCard(ctx, card, { x: dx, y: cy, w: drawW, h: drawH, bg, fg, avatarImg, bannerImg, bear });
  ctx.restore();

  // Fila: QR (pastilla blanca) + URL + sello "Hecho con BRUNO" (en 16:9 la fila vive en la columna derecha, a la altura de la tarjeta)
  const rowX = wide ? cx + cw + 120 : cx, rowW = wide ? W - rowX - 90 : cw;
  const rowY = wide ? Math.max(90, cy + drawH / 2 - 110) : cy + drawH + gap, sealFg = dark ? CREAM : GRAY;
  let tx = rowX;
  if (qrImg) { ctx.save(); ctx.shadowColor = "rgba(0,0,0,.18)"; ctx.shadowBlur = 24; rr(ctx, rowX, rowY, qs + 32, qs + 32, 28); ctx.fillStyle = "#ffffff"; ctx.fill(); ctx.restore(); ctx.drawImage(qrImg, rowX + 16, rowY + 16, qs, qs); tx = rowX + qs + 32 + 36; }
  const maxW = rowX + rowW - tx;
  if (url) {
    ctx.font = `600 ${sq ? 26 : 30}px Inter, system-ui, sans-serif`; ctx.textBaseline = "middle"; ctx.textAlign = "left";
    const shown = url.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\?.*$/, ""); // enlace corto legible (el QR conserva el ?ref= de estadísticas)
    let short = shown;
    while (short.length > 4 && ctx.measureText(`${short}…`).width > maxW - 48) short = short.slice(0, -1);
    const label = short === shown ? short : `${short}…`; const tw = ctx.measureText(label).width;
    ctx.save(); rr(ctx, tx, rowY + 8, tw + 48, 56, 28); ctx.fillStyle = dark ? "rgba(255,255,255,.12)" : "rgba(255,255,255,.9)"; ctx.fill(); ctx.restore();
    ctx.fillStyle = sealFg; ctx.fillText(label, tx + 24, rowY + 36);
  }
  ctx.save(); ctx.font = "700 26px Inter, system-ui, sans-serif"; ctx.textAlign = "left"; const label = "Hecho con BRUNO"; const tw = ctx.measureText(label).width; const pw = tw + 110, px = tx + (seal ? 90 : 0), py = rowY + (url ? 80 : 8);
  rr(ctx, px, py, pw, 56, 28); ctx.fillStyle = `${sealFg}22`; ctx.fill();
  if (bear) { const bh = 30, bw = bh * bear.width / bear.height; ctx.drawImage(tint(bear, ORANGE), px + 28, py + 13, bw, bh); }
  ctx.fillStyle = sealFg; ctx.textBaseline = "middle"; ctx.fillText(label, px + 78, py + 29); ctx.restore();
  drawSeal(ctx, seal, tx, py - 6, 68, sealFg);
  // Quién: título · @usuario (siempre que haya handle) · subtítulo — misma fila en 9:16 y 1:1
  const at = handle ? `@${String(handle).replace(/^@/, "")}` : (card.owner_username ? `@${card.owner_username}` : "");
  if (card.subtitle || card.title || at) { ctx.font = `500 ${sq ? 24 : 28}px Inter, system-ui, sans-serif`; ctx.fillStyle = sealFg; ctx.globalAlpha = .75; ctx.textBaseline = "top"; ctx.textAlign = "left"; const who = [card.title || "", at, card.subtitle || ""].filter(Boolean).join(" · "); ctx.fillText(wrap(ctx, who, maxW, 1)[0] || "", tx, py + 72); ctx.globalAlpha = 1; }

  // Pie: logotipo
  const fy = H - footerH + (circle ? 10 : 0);
  if (wordmark) { const lh = sq ? 52 : 64, lw = lh * wordmark.width / wordmark.height; ctx.drawImage(tint(wordmark, ORANGE), (W - lw) / 2, fy, lw, lh); }
  ctx.font = `500 ${sq ? 26 : 30}px Inter, system-ui, sans-serif`; ctx.fillStyle = sealFg; ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.globalAlpha = .8;
  ctx.fillText(card.footer_text || "Tarjetas digitales NFC · brunocard.com", W / 2, fy + (sq ? 66 : 90)); ctx.globalAlpha = 1;

  return new Promise((res) => c.toBlob((b) => res(b), "image/png"));
}

/* Respaldo cuando la tarjeta real no se pudo rasterizar a tiempo: portada, avatar, título, subtítulo y descripción con los colores de la plantilla. */
function drawFallbackCard(ctx, card, { x, y, w, h, bg, fg, avatarImg, bannerImg, bear }) {
  const bh = Math.min(h * 0.38, 420);
  if (bannerImg) { ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, bh); ctx.clip(); cover(ctx, bannerImg, x, y, w, bh); const g = ctx.createLinearGradient(0, y, 0, y + bh); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, `${bg}cc`); ctx.fillStyle = g; ctx.fillRect(x, y, w, bh); ctx.restore(); }
  const as = Math.min(220, w * 0.3), ax = x + 70, ay = y + (bannerImg ? bh - as / 2 : 90);
  ctx.save(); ctx.beginPath(); ctx.arc(ax + as / 2, ay + as / 2, as / 2, 0, Math.PI * 2); ctx.fillStyle = "#ffffff"; ctx.fill(); ctx.clip();
  if (avatarImg) cover(ctx, avatarImg, ax, ay, as, as); else if (bear) { const bw = as * 0.6, bhh = bw * bear.height / bear.width; ctx.drawImage(tint(bear, ORANGE), ax + (as - bw) / 2, ay + (as - bhh) / 2, bw, bhh); }
  ctx.restore(); ctx.beginPath(); ctx.arc(ax + as / 2, ay + as / 2, as / 2 + 5, 0, Math.PI * 2); ctx.lineWidth = 10; ctx.strokeStyle = "#ffffff"; ctx.stroke();
  let ty = ay + as + 50;
  ctx.fillStyle = fg; ctx.textBaseline = "top"; ctx.textAlign = "left";
  ctx.font = "800 72px Inter, system-ui, sans-serif";
  for (const line of wrap(ctx, card.title || "BRUNO", w - 140, 2)) { ctx.fillText(line, x + 70, ty); ty += 84; }
  if (card.subtitle) { ctx.font = "500 40px Inter, system-ui, sans-serif"; ctx.globalAlpha = 0.85; for (const line of wrap(ctx, card.subtitle, w - 140, 2)) { ctx.fillText(line, x + 70, ty + 6); ty += 52; } ctx.globalAlpha = 1; }
  if (card.description && ty + 60 < y + h - 60) { ctx.font = "400 32px Inter, system-ui, sans-serif"; ctx.globalAlpha = 0.8; ty += 24; for (const line of wrap(ctx, card.description, w - 140, 4)) { if (ty + 44 > y + h - 50) break; ctx.fillText(line, x + 70, ty); ty += 44; } ctx.globalAlpha = 1; }
}

/* Sello personalizado (Premium): logo del usuario en una pastilla blanca junto al sello BRUNO. */
export function drawSeal(ctx, seal, x, y, size, ringColor) {
  if (!seal) return;
  ctx.save(); rr(ctx, x, y, size, size, size * 0.3); ctx.fillStyle = "#ffffff"; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = `${ringColor}55`; ctx.stroke(); ctx.clip();
  const s = Math.min((size - 12) / seal.width, (size - 12) / seal.height); const w = seal.width * s, h = seal.height * s;
  ctx.drawImage(seal, x + (size - w) / 2, y + (size - h) / 2, w, h); ctx.restore();
}

export function tint(img, color) {
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
  const x = c.getContext("2d"); x.drawImage(img, 0, 0); x.globalCompositeOperation = "source-in"; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
  return c;
}

export async function shareCardImage(card, opts) {
  const blob = await renderCardImage(card, opts);
  if (!blob) throw new Error("render");
  const file = new File([blob], `bruno-${(card.title || "tarjeta").replace(/[^\w-]+/g, "_")}-${opts?.format === "square" ? "feed" : "story"}.png`, { type: "image/png" });
  if (isNative()) return saveToDevice(blob, file.name, { title: card.title, text: opts?.url || "" });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: card.title, text: opts?.url || "" }); return "shared"; } catch (e) { if (e?.name === "AbortError") return "cancelled"; }
  }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return "downloaded";
}

/* Portada de reel 1080×1920: fotograma/portada de fondo, autor, texto, QR y sello BRUNO. */
export async function renderReelCover(reel, { url, phrase, bgColor } = {}) {
  const W = 1080, H = 1920;
  const c = document.createElement("canvas"); c.width = W; c.height = H; const ctx = c.getContext("2d");
  let qr = null; try { qr = await QRCode.toDataURL(url, { width: 520, margin: 1, color: { dark: "#474747", light: "#ffffff" } }); } catch { /* sin QR */ }
  const [coverImg, avatar, bear, wordmark, qrImg, seal] = await Promise.all([
    loadImg(reel.thumbnail_url || reel.poster_url || reel.image_url), loadImg(reel.user?.avatar_url || reel.avatar_url), loadImg("/brand/icon-white.png"), loadImg("/brand/logo-h-white.png"), loadImg(qr), loadImg(getCustomSeal()),
  ]);
  ctx.fillStyle = bgColor || GRAY; ctx.fillRect(0, 0, W, H);
  if (coverImg) cover(ctx, coverImg, 0, 0, W, H);
  const g = ctx.createLinearGradient(0, H * 0.35, 0, H); g.addColorStop(0, "rgba(71,71,71,0)"); g.addColorStop(0.55, `${bgColor || GRAY}cc`); g.addColorStop(1, bgColor || GRAY); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const top = ctx.createLinearGradient(0, 0, 0, 300); top.addColorStop(0, "rgba(0,0,0,.45)"); top.addColorStop(1, "rgba(0,0,0,0)"); ctx.fillStyle = top; ctx.fillRect(0, 0, W, 300);
  if (wordmark) { const lh = 56, lw = lh * wordmark.width / wordmark.height; ctx.drawImage(tint(wordmark, "#ffffff"), 70, 80, lw, lh); }
  // autor
  const ax = 70, ay = H - 640, as = 120;
  ctx.save(); ctx.beginPath(); ctx.arc(ax + as / 2, ay + as / 2, as / 2, 0, Math.PI * 2); ctx.fillStyle = CREAM; ctx.fill(); ctx.clip();
  if (avatar) cover(ctx, avatar, ax, ay, as, as); else if (bear) { const bw = as * .6, bh = bw * bear.height / bear.width; ctx.drawImage(tint(bear, ORANGE), ax + (as - bw) / 2, ay + (as - bh) / 2, bw, bh); }
  ctx.restore(); ctx.beginPath(); ctx.arc(ax + as / 2, ay + as / 2, as / 2 + 4, 0, Math.PI * 2); ctx.lineWidth = 8; ctx.strokeStyle = ORANGE; ctx.stroke();
  ctx.fillStyle = "#ffffff"; ctx.textBaseline = "top"; ctx.font = "800 44px Inter, system-ui, sans-serif";
  const name = reel.user?.name || reel.user_name || reel.author_name || "BRUNO"; ctx.fillText(name, ax + as + 30, ay + 18);
  ctx.font = "500 32px Inter, system-ui, sans-serif"; ctx.globalAlpha = .8; ctx.fillText(reel.user?.username ? `@${reel.user.username}` : "en BRUNO", ax + as + 30, ay + 72); ctx.globalAlpha = 1;
  // frase / caption
  const text = phrase || reel.content || "Mira este reel en BRUNO";
  ctx.font = "600 46px Inter, system-ui, sans-serif"; let y = ay + as + 50;
  for (const line of wrap(ctx, text, W - 140 - 300, 4)) { ctx.fillText(line, 70, y); y += 60; }
  // QR
  const qs = 240, qx = W - 70 - qs, qy = H - 200 - qs;
  if (qrImg) { ctx.save(); rr(ctx, qx - 16, qy - 16, qs + 32, qs + 32, 28); ctx.fillStyle = "#ffffff"; ctx.fill(); ctx.restore(); ctx.drawImage(qrImg, qx, qy, qs, qs); }
  // sello
  ctx.save(); ctx.font = "700 28px Inter, system-ui, sans-serif"; const label = "Hecho con BRUNO"; const tw = ctx.measureText(label).width; const pw = tw + 110, px = 70, py = H - 150;
  rr(ctx, px, py, pw, 60, 30); ctx.fillStyle = "rgba(255,255,255,.18)"; ctx.fill();
  if (bear) { const bh = 32, bw = bh * bear.width / bear.height; ctx.drawImage(bear, px + 28, py + 14, bw, bh); }
  ctx.fillStyle = "#ffffff"; ctx.textBaseline = "middle"; ctx.fillText(label, px + 78, py + 31); ctx.restore();
  drawSeal(ctx, seal, px + pw + 20, py - 6, 72, "#ffffff");
  ctx.font = "500 26px Inter, system-ui, sans-serif"; ctx.fillStyle = "#ffffff"; ctx.globalAlpha = .75; ctx.textBaseline = "top";
  const short = (url || "").replace(/^https?:\/\//, ""); ctx.fillText(short.length > 40 ? `${short.slice(0, 39)}…` : short, 70, H - 70); ctx.globalAlpha = 1;
  return new Promise((res) => c.toBlob((b) => res(b), "image/png"));
}

/** Descarga directa (sin menú nativo): en app guarda en el dispositivo; en web dispara la descarga del PNG. */
export async function downloadBlob(blob, name, { title, text } = {}) {
  if (isNative()) return saveToDevice(blob, name, { title, text });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return "downloaded";
}

export async function shareBlob(blob, name, text) {
  const file = new File([blob], name, { type: blob.type || "image/png" });
  if (isNative()) return saveToDevice(blob, name, { text });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], text }); return "shared"; } catch (e) { if (e?.name === "AbortError") return "cancelled"; }
  }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return "downloaded";
}
