/* Motor de partículas de las celebraciones de regalos (canvas 2D, sin librerías).
   Cada efecto dura unos segundos y se limpia solo. Respeta "reducir movimiento" (no se llama si el usuario lo pide). */

const BRUNO = ["#FF7000", "#FFB067", "#F5E8D5", "#FFD23F", "#FFFFFF", "#1E8BFF"];
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

function makeParticle(kind, W, H, opts) {
  switch (kind) {
    case "confetti":
      return { x: rnd(0, W), y: rnd(-H * 0.4, -10), vx: rnd(-1.2, 1.2), vy: rnd(2, 5), r: rnd(4, 9), rot: rnd(0, 6.28), vr: rnd(-0.2, 0.2), c: pick(BRUNO), shape: Math.random() < 0.5 ? "rect" : "circle", life: 1 };
    case "petals":
      return { x: rnd(0, W), y: rnd(-H * 0.5, -20), vx: rnd(-0.8, 0.8), vy: rnd(1.2, 3), r: rnd(16, 30), rot: rnd(0, 6.28), vr: rnd(-0.05, 0.05), emoji: opts.emoji || "🌹", sway: rnd(0, 6.28), life: 1 };
    case "sparkle":
      return { x: opts.cx + rnd(-W * 0.35, W * 0.35), y: opts.cy + rnd(-H * 0.25, H * 0.25), vx: rnd(-0.6, 0.6), vy: rnd(-1.4, 0.2), r: rnd(1.5, 4), c: pick(["#FFFFFF", "#FFD23F", "#FFB067"]), life: 1, decay: rnd(0.008, 0.02) };
    case "stars": { // salto al hiperespacio (galaxia)
      const a = rnd(0, 6.28), d = rnd(4, 40);
      return { x: opts.cx + Math.cos(a) * d, y: opts.cy + Math.sin(a) * d, a, v: rnd(1, 4), r: rnd(0.6, 2.2), c: pick(["#FFFFFF", "#BFD9FF", "#FFD9B0", "#B9A6FF"]), life: 1 };
    }
    case "bubbles":
      return { x: rnd(0, W), y: H + rnd(0, 80), vx: rnd(-0.4, 0.4), vy: rnd(-1.5, -3.5), r: rnd(4, 14), life: 1 };
    case "coins":
      return { x: rnd(0, W), y: rnd(-H * 0.6, -20), vx: rnd(-0.5, 0.5), vy: rnd(2.5, 6), r: rnd(14, 24), rot: rnd(0, 6.28), vr: rnd(-0.15, 0.15), emoji: opts.emoji || "🪙", life: 1 };
    default:
      return null;
  }
}

function burst(W, H, cx, cy, n = 70) {
  const c = pick(BRUNO);
  return Array.from({ length: n }, () => { const a = rnd(0, 6.28), v = rnd(2, 7); return { kind: "spark", x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: rnd(1.5, 3), c: Math.random() < 0.7 ? c : "#FFFFFF", life: 1, decay: rnd(0.012, 0.022) }; });
}

/**
 * runFx(canvas, { preset, duration, emoji }) → función para cancelar.
 * presets: confetti · petals · sparkle · galaxy · fireworks · bubbles · coins · mixed
 */
export function runFx(canvas, { preset = "sparkle", duration = 3000, emoji, intensity = 1 } = {}) {
  if (!canvas) return () => {};
  const ctx = canvas.getContext("2d");
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const fit = () => { canvas.width = canvas.clientWidth * dpr; canvas.height = canvas.clientHeight * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
  fit();
  const W = canvas.clientWidth, H = canvas.clientHeight, cx = W / 2, cy = H * 0.45;
  const opts = { emoji, cx, cy };
  const kinds = preset === "galaxy" ? ["stars"] : preset === "mixed" ? ["confetti", "sparkle"] : preset === "fireworks" ? [] : [preset];
  const per = Math.round((preset === "galaxy" ? 9 : preset === "petals" || preset === "coins" ? 1.2 : 4) * intensity);
  let parts = [];
  let raf = 0, stopped = false, nextBoom = 0;
  const t0 = performance.now();
  const step = (now) => {
    if (stopped) return;
    const el = now - t0;
    ctx.clearRect(0, 0, W, H);
    if (preset === "galaxy") { // fondo cósmico
      const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.max(W, H) * 0.8);
      const a = Math.min(1, el / 600) * Math.min(1, (duration - el) / 600);
      g.addColorStop(0, `rgba(80,40,140,${0.55 * a})`); g.addColorStop(0.5, `rgba(20,20,60,${0.6 * a})`); g.addColorStop(1, `rgba(0,0,0,${0.7 * a})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    if (el < duration - 700) {
      for (const k of kinds) for (let i = 0; i < per; i++) { const p = makeParticle(k, W, H, opts); if (p) parts.push({ kind: k, ...p }); }
      if (preset === "fireworks" && el > nextBoom) { parts.push(...burst(W, H, rnd(W * 0.15, W * 0.85), rnd(H * 0.15, H * 0.5), Math.round(70 * intensity))); nextBoom = el + rnd(260, 520); }
    }
    parts = parts.filter((p) => p.life > 0 && p.y < H + 60 && p.y > -H && p.x > -80 && p.x < W + 80);
    if (parts.length > 900) parts = parts.slice(-900);
    for (const p of parts) {
      switch (p.kind) {
        case "confetti":
          p.x += p.vx; p.y += p.vy; p.rot += p.vr; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.c;
          if (p.shape === "rect") ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); else { ctx.beginPath(); ctx.arc(0, 0, p.r / 3, 0, 6.28); ctx.fill(); }
          ctx.restore(); break;
        case "petals": case "coins":
          p.sway = (p.sway || 0) + 0.04; p.x += p.vx + Math.sin(p.sway) * 0.6; p.y += p.vy; p.rot += p.vr;
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.font = `${p.r}px serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(p.emoji, 0, 0); ctx.restore(); break;
        case "sparkle": case "spark":
          p.x += p.vx; p.y += p.vy; if (p.kind === "spark") { p.vy += 0.05; p.vx *= 0.985; } p.life -= p.decay || 0.015;
          ctx.globalAlpha = Math.max(0, p.life); ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.28); ctx.fill(); ctx.globalAlpha = 1; break;
        case "stars": {
          p.v *= 1.045; const ox = p.x, oy = p.y; p.x += Math.cos(p.a) * p.v; p.y += Math.sin(p.a) * p.v;
          ctx.strokeStyle = p.c; ctx.lineWidth = p.r; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(p.x, p.y); ctx.stroke(); break;
        }
        case "bubbles":
          p.x += p.vx; p.y += p.vy; ctx.strokeStyle = "rgba(190,230,255,.85)"; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.28); ctx.stroke();
          ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.beginPath(); ctx.arc(p.x - p.r / 3, p.y - p.r / 3, p.r / 4, 0, 6.28); ctx.fill(); break;
        default: break;
      }
    }
    if (el < duration + 1500) raf = requestAnimationFrame(step); else ctx.clearRect(0, 0, W, H);
  };
  raf = requestAnimationFrame(step);
  return () => { stopped = true; cancelAnimationFrame(raf); try { ctx.clearRect(0, 0, W, H); } catch { /* ignore */ } };
}

/** Efecto de partículas que acompaña a cada regalo según su categoría y animación. */
export function presetFor(g) {
  const a = g.animation, c = g.category;
  if (a === "warp" || c === "galaxia") return "galaxy";
  if (a === "burst") return "fireworks";
  if (a === "rain" || c === "flores") return "petals";
  if (a === "swim") return "bubbles";
  if (c === "bruno") return "coins";
  if (g.tier === "mega" || g.tier === "xl") return "mixed";
  return "sparkle";
}
