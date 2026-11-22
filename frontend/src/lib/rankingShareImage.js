/* Tarjeta compartible «Mi puesto en el ranking semanal Octo» (story 1080×1920 · square 1080×1080). */
import QRCode from "qrcode";
import { getCustomSeal } from "@/lib/shareHistory";
import { loadImg, lum, rr, wrap, cover, drawSeal, tint, ORANGE, CREAM, GRAY } from "@/lib/cardShareImage";

const MEDAL = { 1: ["#F5B301", "#7A4B00"], 2: ["#C9CED6", "#2F3640"], 3: ["#D98B4E", "#5A2E0B"] };
const fmt = (n) => String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");

/** me: { rank, score, name, username, avatar_url } · info: { week, isCurrent, boardLabel, participants, prize, badge } */
export async function renderRankingCard(me, info, { format = "story", bgColor, phrase, url } = {}) {
  const W = 1080, H = format === "square" ? 1080 : 1920;
  const c = document.createElement("canvas"); c.width = W; c.height = H; const ctx = c.getContext("2d");
  const bg = bgColor || ORANGE, dark = lum(bg) < 0.55, ink = dark ? "#ffffff" : GRAY, sub = dark ? "rgba(255,255,255,.78)" : "rgba(71,71,71,.72)";
  let qr = null; try { qr = await QRCode.toDataURL(url, { width: 480, margin: 1, color: { dark: GRAY, light: "#ffffff" } }); } catch { /* sin QR */ }
  const [avatar, bear, wordmark, qrImg, seal] = await Promise.all([loadImg(me.avatar_url), loadImg("/brand/icon-white.png"), loadImg("/brand/logo-h-white.png"), loadImg(qr), loadImg(getCustomSeal())]);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  // halo decorativo
  const g = ctx.createRadialGradient(W / 2, H * 0.32, 40, W / 2, H * 0.32, W * 0.75); g.addColorStop(0, dark ? "rgba(255,255,255,.16)" : "rgba(255,255,255,.55)"); g.addColorStop(1, "rgba(255,255,255,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (wordmark) { const lh = 56, lw = lh * wordmark.width / wordmark.height; ctx.drawImage(tint(wordmark, ink), (W - lw) / 2, format === "square" ? 56 : 110, lw, lh); }
  ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillStyle = sub; ctx.font = "600 34px Inter, system-ui, sans-serif";
  ctx.fillText(`RANKING SEMANAL OCTO · ${info.week}`, W / 2, format === "square" ? 136 : 200);
  // avatar
  const as = format === "square" ? 200 : 260, ax = (W - as) / 2, ay = format === "square" ? 200 : 300;
  ctx.save(); ctx.beginPath(); ctx.arc(W / 2, ay + as / 2, as / 2, 0, Math.PI * 2); ctx.fillStyle = CREAM; ctx.fill(); ctx.clip();
  if (avatar) cover(ctx, avatar, ax, ay, as, as); else if (bear) { const bw = as * .6, bh = bw * bear.height / bear.width; ctx.drawImage(tint(bear, ORANGE), ax + (as - bw) / 2, ay + (as - bh) / 2, bw, bh); }
  ctx.restore(); ctx.beginPath(); ctx.arc(W / 2, ay + as / 2, as / 2 + 6, 0, Math.PI * 2); ctx.lineWidth = 12; ctx.strokeStyle = (MEDAL[me.rank] || [ink])[0]; ctx.stroke();
  // posición
  const ry = ay + as + 40;
  ctx.fillStyle = ink;
  if (me.rank) { ctx.font = `900 ${format === "square" ? 150 : 210}px Inter, system-ui, sans-serif`; ctx.fillText(`#${me.rank}`, W / 2, ry); }
  else { ctx.font = `800 ${format === "square" ? 60 : 76}px Inter, system-ui, sans-serif`; ctx.fillText("¡Voy por el top!", W / 2, ry + (format === "square" ? 50 : 70)); }
  const nameY = ry + (format === "square" ? 170 : 240);
  ctx.font = "800 52px Inter, system-ui, sans-serif"; ctx.fillText(me.name || me.username || "Creador BRUNO", W / 2, nameY);
  ctx.font = "500 34px Inter, system-ui, sans-serif"; ctx.fillStyle = sub; ctx.fillText(me.username ? `@${me.username}` : "en BRUNO", W / 2, nameY + 66);
  // chip medalla / insignia
  const chipY = nameY + 130;
  if (me.rank && me.rank <= 3) {
    const [bgc, fgc] = MEDAL[me.rank]; const label = `TOP ${me.rank} ${info.isCurrent ? "ESTA SEMANA" : "DE LA SEMANA"}`;
    ctx.font = "800 30px Inter, system-ui, sans-serif"; const tw = ctx.measureText(label).width + 90;
    rr(ctx, (W - tw) / 2, chipY, tw, 64, 32); ctx.fillStyle = bgc; ctx.fill(); ctx.fillStyle = fgc; ctx.textBaseline = "middle"; ctx.fillText(label, W / 2, chipY + 33); ctx.textBaseline = "top";
  }
  // puntos
  const scoreY = chipY + (me.rank && me.rank <= 3 ? 100 : 20);
  ctx.fillStyle = ink; ctx.font = "800 64px Inter, system-ui, sans-serif"; ctx.fillText(`${fmt(me.score)} Octo`, W / 2, scoreY);
  ctx.fillStyle = sub; ctx.font = "500 32px Inter, system-ui, sans-serif";
  ctx.fillText(`recibidos ${info.isCurrent ? "esta semana" : "esa semana"} · ${info.boardLabel}${info.participants ? ` · ${info.participants} creadores` : ""}`, W / 2, scoreY + 78);
  if (info.prize) { ctx.fillStyle = (MEDAL[me.rank] || [ink])[0]; ctx.font = "700 34px Inter, system-ui, sans-serif"; ctx.fillText(`Premio: +${info.prize}`, W / 2, scoreY + 126); }
  // frase
  if (phrase) { ctx.fillStyle = ink; ctx.font = "600 40px Inter, system-ui, sans-serif"; let y = scoreY + (info.prize ? 190 : 150); for (const line of wrap(ctx, phrase, W - 180, 3)) { ctx.fillText(line, W / 2, y); y += 52; } }
  // QR + sello (abajo)
  ctx.textAlign = "left";
  const qs = format === "square" ? 170 : 240, qx = W - 70 - qs, qy = H - (format === "square" ? 90 : 200) - qs;
  if (qrImg) { ctx.save(); rr(ctx, qx - 16, qy - 16, qs + 32, qs + 32, 28); ctx.fillStyle = "#ffffff"; ctx.fill(); ctx.restore(); ctx.drawImage(qrImg, qx, qy, qs, qs); }
  ctx.save(); ctx.font = "700 28px Inter, system-ui, sans-serif"; const label = "Gana Octo en BRUNO"; const tw = ctx.measureText(label).width; const pw = tw + 110, px = 70, py = qy + qs - 60;
  rr(ctx, px, py, pw, 60, 30); ctx.fillStyle = dark ? "rgba(255,255,255,.18)" : "rgba(71,71,71,.12)"; ctx.fill();
  if (bear) { const bh = 32, bw = bh * bear.width / bear.height; ctx.drawImage(tint(bear, ink), px + 28, py + 14, bw, bh); }
  ctx.fillStyle = ink; ctx.textBaseline = "middle"; ctx.fillText(label, px + 78, py + 31); ctx.restore();
  drawSeal(ctx, seal, px + pw + 20, py - 6, 72, ink);
  ctx.font = "500 26px Inter, system-ui, sans-serif"; ctx.fillStyle = sub; ctx.textBaseline = "top";
  const short = (url || "").replace(/^https?:\/\//, ""); ctx.fillText(short.length > 40 ? `${short.slice(0, 39)}…` : short, 70, H - (format === "square" ? 50 : 70));
  return new Promise((res) => c.toBlob((b) => res(b), "image/png"));
}
