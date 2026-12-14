/* Fondo animado de las plantillas PREMIUM: animación viva de BRUNO por tipo (canvas ligero) + video corto opcional del dueño.
   Rendimiento obligatorio: DPR tope 1.5, pocas partículas, pausa fuera de pantalla/pestaña oculta; RESPALDO ESTÁTICO automático
   (misma paleta, sin errores) cuando el dispositivo o la conexión no acompañan. La información siempre queda legible sobre un velo. */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { rgba, safeHex } from "@/lib/cardDesign";

/** ¿Podemos animar aquí? false → versión fija de la misma plantilla. */
export const premiumMotionAllowed = () => {
  if (typeof window === "undefined") return false;
  try {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return false;
    const c = navigator.connection;
    if (c?.saveData) return false;
    if (c?.effectiveType && /(^|\b)(slow-2g|2g)\b/.test(c.effectiveType)) return false;
    if (navigator.deviceMemory && navigator.deviceMemory < 2) return false;
    if (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2) return false;
    if (window.__BRUNO_FORCE_STATIC__) return false;
  } catch { /* ignore */ }
  return true;
};

export const usePremiumMotion = () => {
  const [ok, setOk] = useState(() => premiumMotionAllowed());
  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const re = () => setOk(premiumMotionAllowed());
    mq?.addEventListener?.("change", re); navigator.connection?.addEventListener?.("change", re);
    return () => { mq?.removeEventListener?.("change", re); navigator.connection?.removeEventListener?.("change", re); };
  }, []);
  return ok;
};

const hexRgb = (hex) => { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ""); const n = m ? parseInt(m[1], 16) : 0xffffff; return [n >> 16, (n >> 8) & 255, n & 255]; };
const rnd = (a, b) => a + Math.random() * (b - a);


// ─── utilidades 3D (proyección en perspectiva, sin librerías) ───
const rotY = (p, a) => { const c = Math.cos(a), s = Math.sin(a); return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]; };
const rotX = (p, a) => { const c = Math.cos(a), s = Math.sin(a); return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c]; };
const proj = (p, w, h, f = 1.1, cz = 4) => { const z = p[2] + cz; const k = (f * Math.min(w, h)) / Math.max(0.2, z); return [w / 2 + p[0] * k, h / 2 + p[1] * k, z, k]; };
const OCTA = { v: [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], f: [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]] };
const CUBE = { v: [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], f: [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [4, 5, 1, 0], [3, 2, 6, 7]] };
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** Sólido facetado con luz: cada cara se ilumina según hacia dónde mira (se ve 3D de verdad). */
function drawSolid(ctx, mesh, pos, scale, ry, rx, w, h, P, alpha = 0.55) {
  const pts = mesh.v.map((v) => { let q = rotX(rotY([v[0] * scale, v[1] * scale, v[2] * scale], ry), rx); q = [q[0] + pos[0], q[1] + pos[1], q[2] + pos[2]]; return q; });
  const faces = mesh.f.map((f) => { const n = norm(cross(sub3(pts[f[1]], pts[f[0]]), sub3(pts[f[2]], pts[f[0]]))); const zc = f.reduce((a, i) => a + pts[i][2], 0) / f.length; return { f, n, zc }; }).sort((a, b) => b.zc - a.zc);
  const L = norm([-0.4, -0.7, -0.6]);
  faces.forEach(({ f, n }) => {
    if (n[2] > 0.05) return; // cara de atrás
    const lit = Math.max(0, -(n[0] * L[0] + n[1] * L[1] + n[2] * L[2]));
    const pr = f.map((i) => proj(pts[i], w, h));
    ctx.beginPath(); pr.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
    ctx.fillStyle = `rgba(${P.accent},${0.08 + lit * alpha})`; ctx.fill();
    ctx.strokeStyle = `rgba(255,255,255,${0.15 + lit * 0.5})`; ctx.lineWidth = 1; ctx.stroke();
  });
}

// ─── motores por tipo: cada uno recibe (ctx, w, h, t[s], P[paleta]) y pinta UN frame sobre el gradiente base ───
const ENGINES = {
  aurora: {
    init: (w, h) => ({ bands: Array.from({ length: 4 }, (_, i) => ({ y: 0.25 + i * 0.14, amp: rnd(18, 40), speed: rnd(0.12, 0.3), phase: rnd(0, 6), hueShift: i })) }),
    draw: (ctx, w, h, t, P, S) => {
      ctx.globalCompositeOperation = "lighter";
      S.bands.forEach((b, i) => {
        const col = i % 2 ? P.accent : P.accent2;
        const g = ctx.createLinearGradient(0, h * b.y - 60, 0, h * b.y + 90);
        g.addColorStop(0, `rgba(${col},0)`); g.addColorStop(0.5, `rgba(${col},0.22)`); g.addColorStop(1, `rgba(${col},0)`);
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 16) ctx.lineTo(x, h * b.y + Math.sin(x / 90 + t * b.speed + b.phase) * b.amp + Math.sin(x / 37 - t * b.speed * 1.7) * b.amp * 0.4);
        ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
      });
      ctx.globalCompositeOperation = "source-over";
    },
  },
  neon: {
    init: (w, h) => ({ lines: Array.from({ length: 7 }, () => ({ y: rnd(0.05, 0.95), speed: rnd(40, 110), len: rnd(0.2, 0.5), x: rnd(-0.5, 1), c: Math.random() > 0.5 })) }),
    draw: (ctx, w, h, t, P, S) => {
      ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round";
      S.lines.forEach((l) => {
        const x = ((l.x * w + t * l.speed) % (w * 1.6)) - w * 0.3;
        const col = l.c ? P.accent : P.accent2; const pulse = 0.5 + 0.5 * Math.sin(t * 2 + l.y * 10);
        ctx.strokeStyle = `rgba(${col},${0.25 + 0.5 * pulse})`; ctx.lineWidth = 2; ctx.shadowColor = `rgba(${col},0.9)`; ctx.shadowBlur = 14;
        ctx.beginPath(); ctx.moveTo(x, h * l.y); ctx.lineTo(x + w * l.len, h * l.y); ctx.stroke();
      });
      ctx.shadowBlur = 0; ctx.globalCompositeOperation = "source-over";
    },
  },
  ocean: {
    init: () => ({ waves: [0.55, 0.68, 0.8].map((y, i) => ({ y, amp: 10 + i * 6, k: 0.012 + i * 0.004, speed: 0.6 + i * 0.3 })), glints: Array.from({ length: 18 }, () => ({ x: Math.random(), y: rnd(0.1, 0.5), p: rnd(0, 6) })) }),
    draw: (ctx, w, h, t, P, S) => {
      S.waves.forEach((wv, i) => {
        ctx.fillStyle = `rgba(${P.accent},${0.08 + i * 0.05})`; ctx.beginPath(); ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 12) ctx.lineTo(x, h * wv.y + Math.sin(x * wv.k + t * wv.speed) * wv.amp + Math.cos(x * wv.k * 2.3 - t * wv.speed * 0.7) * wv.amp * 0.5);
        ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
      });
      S.glints.forEach((g) => { const a = Math.max(0, Math.sin(t * 1.6 + g.p)); ctx.fillStyle = `rgba(255,255,255,${a * 0.35})`; ctx.fillRect(g.x * w, g.y * h + Math.sin(t + g.p) * 6, 10 * a + 2, 1.5); });
    },
  },
  gold: {
    init: (w, h) => ({ p: Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), r: rnd(0.6, 2.2), vx: rnd(-0.02, 0.02), vy: rnd(-0.05, -0.012), tw: rnd(0, 6) })) }),
    draw: (ctx, w, h, t, P, S) => {
      ctx.globalCompositeOperation = "lighter";
      S.p.forEach((q) => {
        q.x = (q.x + q.vx * 0.016 + 1) % 1; q.y = (q.y + q.vy * 0.016 + 1) % 1;
        const a = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.3 + q.tw));
        ctx.fillStyle = `rgba(${P.accent},${a})`; ctx.shadowColor = `rgba(${P.accent},0.8)`; ctx.shadowBlur = 6;
        ctx.beginPath(); ctx.arc(q.x * w, q.y * h, q.r, 0, Math.PI * 2); ctx.fill();
      });
      ctx.shadowBlur = 0; ctx.globalCompositeOperation = "source-over";
    },
  },
  cinematic: {
    init: () => ({ leaks: Array.from({ length: 3 }, (_, i) => ({ x: rnd(0, 1), speed: rnd(0.04, 0.09) * (i % 2 ? 1 : -1), w: rnd(0.25, 0.5), c: i % 2 })), grain: 0 }),
    draw: (ctx, w, h, t, P, S) => {
      ctx.globalCompositeOperation = "screen";
      S.leaks.forEach((l) => {
        const cx = ((l.x + t * l.speed) % 1.4 - 0.2) * w; const col = l.c ? P.accent : P.accent2;
        const g = ctx.createRadialGradient(cx, h * 0.4, 0, cx, h * 0.4, w * l.w);
        g.addColorStop(0, `rgba(${col},0.28)`); g.addColorStop(1, `rgba(${col},0)`); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      });
      ctx.globalCompositeOperation = "source-over";
      // grano de película, barato: puntos aleatorios cada frame
      ctx.fillStyle = "rgba(255,255,255,0.06)";
      for (let i = 0; i < 90; i++) ctx.fillRect(Math.random() * w, Math.random() * h, 1, 1);
      ctx.fillStyle = "rgba(0,0,0,0.55)"; ctx.fillRect(0, 0, w, h * 0.06); ctx.fillRect(0, h * 0.94, w, h * 0.06); // letterbox
    },
  },
  forest: {
    init: () => ({ f: Array.from({ length: 34 }, () => ({ x: Math.random(), y: Math.random(), r: rnd(1.2, 3), vx: rnd(-0.03, 0.03), vy: rnd(-0.03, 0.02), ph: rnd(0, 6) })), bokeh: Array.from({ length: 8 }, () => ({ x: Math.random(), y: Math.random(), r: rnd(30, 70), ph: rnd(0, 6) })) }),
    draw: (ctx, w, h, t, P, S) => {
      ctx.globalCompositeOperation = "lighter";
      S.bokeh.forEach((b) => { const a = 0.05 + 0.05 * Math.sin(t * 0.5 + b.ph); const g = ctx.createRadialGradient(b.x * w, b.y * h, 0, b.x * w, b.y * h, b.r); g.addColorStop(0, `rgba(${P.accent},${a})`); g.addColorStop(1, `rgba(${P.accent},0)`); ctx.fillStyle = g; ctx.fillRect(b.x * w - b.r, b.y * h - b.r, b.r * 2, b.r * 2); });
      S.f.forEach((q) => {
        q.x = (q.x + q.vx * 0.016 + Math.sin(t + q.ph) * 0.0004 + 1) % 1; q.y = (q.y + q.vy * 0.016 + 1) % 1;
        const a = Math.max(0, Math.sin(t * 1.1 + q.ph)) * 0.9;
        ctx.fillStyle = `rgba(${P.accent},${a})`; ctx.shadowColor = `rgba(${P.accent},0.9)`; ctx.shadowBlur = 10;
        ctx.beginPath(); ctx.arc(q.x * w, q.y * h, q.r, 0, Math.PI * 2); ctx.fill();
      });
      ctx.shadowBlur = 0; ctx.globalCompositeOperation = "source-over";
    },
  },
  snow: {
    init: () => ({ p: Array.from({ length: 80 }, () => ({ x: Math.random(), y: Math.random(), z: Math.random(), ph: rnd(0, 6) })) }),
    draw: (ctx, w, h, t, P, S, M) => {
      S.mx = M?.x || 0;
      S.p.forEach((q) => {
        const sp = 0.03 + q.z * 0.08; q.y = (q.y + sp * 0.016) % 1; q.x = (q.x + Math.sin(t * 0.8 + q.ph) * 0.0006 + 1) % 1;
        ctx.fillStyle = `rgba(255,255,255,${0.35 + q.z * 0.55})`; ctx.beginPath(); ctx.arc(q.x * w + (S.mx || 0) * q.z * 30, q.y * h, 0.8 + q.z * 2.4, 0, Math.PI * 2); ctx.fill();
      });
    },
  },
  galaxy: {
    init: () => ({ stars: Array.from({ length: 110 }, () => ({ x: Math.random(), y: Math.random(), r: rnd(0.4, 1.6), ph: rnd(0, 6), sp: rnd(0.6, 2) })), neb: Array.from({ length: 3 }, (_, i) => ({ x: rnd(0.2, 0.8), y: rnd(0.2, 0.8), r: rnd(0.35, 0.6), c: i % 2, ph: rnd(0, 6) })) }),
    draw: (ctx, w, h, t, P, S) => {
      ctx.globalCompositeOperation = "lighter";
      S.neb.forEach((n) => { const cx = (n.x + Math.sin(t * 0.05 + n.ph) * 0.05) * w, cy = (n.y + Math.cos(t * 0.04 + n.ph) * 0.05) * h; const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, w * n.r); g.addColorStop(0, `rgba(${n.c ? P.accent : P.accent2},0.16)`); g.addColorStop(1, `rgba(${P.accent},0)`); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); });
      S.stars.forEach((s) => { const a = 0.3 + 0.7 * Math.abs(Math.sin(t * s.sp + s.ph)); ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.beginPath(); ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2); ctx.fill(); });
      ctx.globalCompositeOperation = "source-over";
    },
  },

  // ════════ línea 3D (US$ 5) ════════
  prism: {
    init: () => ({ s: Array.from({ length: 7 }, (_, i) => ({ p: [rnd(-1.6, 1.6), rnd(-1.4, 1.4), rnd(-0.6, 2.4)], sc: rnd(0.22, 0.5), sp: rnd(0.3, 0.9) * (i % 2 ? 1 : -1), ph: rnd(0, 6) })) }),
    draw: (ctx, w, h, t, P, S, M) => {
      h = Math.min(h, w * 1.75); // la escena se centra en la parte visible de la tarjeta (foto y nombre)
      ctx.globalCompositeOperation = "lighter";
      const g = ctx.createRadialGradient(w / 2, h * 0.4, 0, w / 2, h * 0.4, w * 0.8); g.addColorStop(0, `rgba(${P.accent},0.18)`); g.addColorStop(1, `rgba(${P.accent},0)`); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      [...S.s].sort((a, b) => b.p[2] - a.p[2]).forEach((o) => {
        const bob = Math.sin(t * 0.7 + o.ph) * 0.15;
        drawSolid(ctx, OCTA, [o.p[0] + M.x * 0.25 * (2.5 - o.p[2]) * 0.4, o.p[1] + bob + M.y * 0.2, o.p[2]], o.sc, t * o.sp + M.x * 0.6, t * o.sp * 0.6 + M.y * 0.4, w, h, P, 0.7);
      });
      ctx.globalCompositeOperation = "source-over";
    },
  },
  warp: {
    init: () => ({ st: Array.from({ length: 160 }, () => ({ x: rnd(-1, 1), y: rnd(-1, 1), z: rnd(0.05, 1) })) }),
    draw: (ctx, w, h, t, P, S, M) => {
      h = Math.min(h, w * 1.75); // la escena se centra en la parte visible de la tarjeta (foto y nombre)
      const cx = w / 2 + M.x * w * 0.12, cy = h * 0.42 + M.y * h * 0.1;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, w * 0.5); g.addColorStop(0, `rgba(${P.accent},0.25)`); g.addColorStop(1, `rgba(${P.accent},0)`); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.lineCap = "round";
      S.st.forEach((s) => {
        const z0 = s.z; s.z -= 0.006 + 0.004 * (1 + Math.sin(t * 0.4)); if (s.z <= 0.02) { s.z = 1; s.x = rnd(-1, 1); s.y = rnd(-1, 1); return; }
        const k0 = 0.35 / z0, k1 = 0.35 / s.z, sc = Math.min(w, h);
        const x0 = cx + s.x * k0 * sc, y0 = cy + s.y * k0 * sc, x1 = cx + s.x * k1 * sc, y1 = cy + s.y * k1 * sc;
        const a = Math.min(1, (1 - s.z) * 1.4);
        ctx.strokeStyle = `rgba(${s.x > 0 ? P.accent : "255,255,255"},${a})`; ctx.lineWidth = 0.6 + (1 - s.z) * 2.4;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      });
    },
  },
  synthwave: {
    init: () => ({ peaks: Array.from({ length: 24 }, () => rnd(0.2, 1)) }),
    draw: (ctx, w, h, t, P, S, M) => {
      const H = Math.min(h, w * 1.75);
      const hz = H * (0.42 + M.y * 0.04);
      // sol con franjas
      const sx = w / 2 + M.x * 20, sr = Math.min(w, h) * 0.2;
      const sg = ctx.createLinearGradient(0, hz - sr * 2, 0, hz); sg.addColorStop(0, "rgba(255,214,90,0.95)"); sg.addColorStop(1, `rgba(${P.accent},0.9)`);
      ctx.save(); ctx.beginPath(); ctx.arc(sx, hz - sr * 0.6, sr, 0, Math.PI * 2); ctx.clip(); ctx.fillStyle = sg; ctx.fillRect(sx - sr, hz - sr * 2, sr * 2, sr * 2);
      ctx.fillStyle = "rgba(18,0,43,0.9)"; for (let i = 0; i < 6; i++) { const yy = hz - sr * 0.6 + i * sr * 0.16 + ((t * 8) % (sr * 0.16)); ctx.fillRect(sx - sr, yy, sr * 2, 1.5 + i * 1.1); }
      ctx.restore();
      // montañas en perspectiva (alambre)
      ctx.strokeStyle = `rgba(${P.accent2},0.9)`; ctx.lineWidth = 1.2; ctx.beginPath();
      S.peaks.forEach((p, i) => { const x = (i / (S.peaks.length - 1)) * w; const y = hz - p * h * 0.12 * (0.6 + 0.4 * Math.sin(i * 1.7)); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
      ctx.stroke();
      // rejilla del piso que avanza hacia ti
      ctx.strokeStyle = `rgba(${P.accent},0.75)`; ctx.lineWidth = 1;
      const vx = w / 2 + M.x * w * 0.25;
      for (let i = -14; i <= 14; i++) { ctx.beginPath(); ctx.moveTo(vx + i * 6, hz); ctx.lineTo(w / 2 + i * w * 0.18, h); ctx.stroke(); }
      const off = (t * 0.6) % 1;
      for (let j = 0; j < 14; j++) { const z = (j + off) / 14; const y = hz + (h - hz) * z * z; ctx.globalAlpha = 0.2 + z * 0.8; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      ctx.globalAlpha = 1;
    },
  },
  orbit: {
    init: () => ({ pl: Array.from({ length: 6 }, (_, i) => ({ r: 1.1 + i * 0.32, sp: 0.5 / (1 + i * 0.35) * (i % 2 ? -1 : 1), ph: rnd(0, 6), sz: rnd(0.07, 0.16), tilt: rnd(0.25, 0.5) })) }),
    draw: (ctx, w, h, t, P, S, M) => {
      h = Math.min(h, w * 1.75); // la escena se centra en la parte visible de la tarjeta (foto y nombre)
      const cx = w / 2, cy = h * 0.32;
      const items = S.pl.map((p) => { const a = t * p.sp + p.ph; let q = [Math.cos(a) * p.r, 0, Math.sin(a) * p.r]; q = rotX(q, p.tilt + M.y * 0.4); q = rotY(q, M.x * 0.5); return { p, q }; });
      ctx.globalCompositeOperation = "lighter";
      S.pl.forEach((p) => { ctx.strokeStyle = `rgba(${P.accent},0.12)`; ctx.beginPath(); for (let k = 0; k <= 48; k++) { const a = (k / 48) * Math.PI * 2; let q = rotY(rotX([Math.cos(a) * p.r, 0, Math.sin(a) * p.r], p.tilt + M.y * 0.4), M.x * 0.5); const [x, y] = proj([q[0], q[1], q[2]], w, h * 0.66, 0.9, 4.2); if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y); } ctx.stroke(); });
      ctx.globalCompositeOperation = "source-over";
      items.sort((a, b) => b.q[2] - a.q[2]).forEach(({ p, q }) => {
        const [x, y, , k] = proj(q, w, h * 0.66, 0.9, 4.2); const r = p.sz * k;
        const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r); g.addColorStop(0, "rgba(255,255,255,0.95)"); g.addColorStop(0.35, `rgba(${P.accent},0.9)`); g.addColorStop(1, `rgba(${P.accent2},0.35)`);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y + (cy - h * 0.33), r, 0, Math.PI * 2); ctx.fill();
      });
    },
  },
  hologram: {
    init: () => ({}),
    draw: (ctx, w, h, t, P, S, M) => {
      const fullH = h; h = Math.min(h, w * 1.75);
      const R = 1.25, cx = 0, cy = -0.35;
      ctx.strokeStyle = `rgba(${P.accent},0.55)`; ctx.lineWidth = 1;
      const ry = t * 0.4 + M.x * 0.8, rx = 0.35 + M.y * 0.4;
      for (let lat = -60; lat <= 60; lat += 30) { ctx.beginPath(); for (let k = 0; k <= 40; k++) { const a = (k / 40) * Math.PI * 2, la = (lat * Math.PI) / 180; let q = [Math.cos(a) * Math.cos(la) * R, Math.sin(la) * R + cy, Math.sin(a) * Math.cos(la) * R]; q = rotX(rotY(q, ry), rx); const [x, y] = proj(q, w, h, 1, 4.5); if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y); } ctx.stroke(); }
      for (let lo = 0; lo < 180; lo += 30) { ctx.beginPath(); for (let k = 0; k <= 40; k++) { const b = (k / 40) * Math.PI * 2, a = (lo * Math.PI) / 180; let q = [Math.cos(b) * Math.cos(a) * R, Math.sin(b) * R + cy, Math.cos(b) * Math.sin(a) * R]; q = rotX(rotY(q, ry), rx); const [x, y] = proj(q, w, h, 1, 4.5); if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y); } ctx.stroke(); }
      const sy = ((t * 0.35) % 1) * h; const g = ctx.createLinearGradient(0, sy - 40, 0, sy + 4); g.addColorStop(0, `rgba(${P.accent},0)`); g.addColorStop(1, `rgba(${P.accent},0.35)`); ctx.fillStyle = g; ctx.fillRect(0, sy - 40, w, 44);
      ctx.fillStyle = "rgba(0,0,0,0.18)"; for (let y = 0; y < fullH; y += 3) ctx.fillRect(0, y, w, 1);
      if (Math.sin(t * 7) > 0.985) { ctx.fillStyle = `rgba(${P.accent},0.12)`; ctx.fillRect(0, rnd(0, h), w, rnd(4, 18)); }
    },
  },
  lava: {
    init: () => ({ b: Array.from({ length: 7 }, () => ({ x: rnd(0.2, 0.8), y: rnd(0.2, 0.9), vx: rnd(-0.05, 0.05), vy: rnd(-0.06, 0.06), r: rnd(0.08, 0.15) })), off: null }),
    draw: (ctx, w, h, t, P, S, M) => {
      const W = 64, H = Math.max(32, Math.round((64 * h) / w));
      if (!S.off) { S.off = document.createElement("canvas"); S.off.width = W; S.off.height = H; S.octx = S.off.getContext("2d"); S.img = S.octx.createImageData(W, H); }
      S.b.forEach((b) => { b.x += b.vx * 0.016 + M.x * 0.0008; b.y += b.vy * 0.016 + Math.sin(t * 0.5 + b.r * 40) * 0.0015; if (b.x < 0.1 || b.x > 0.9) b.vx *= -1; if (b.y < 0.1 || b.y > 0.95) b.vy *= -1; });
      const [ar, ag, ab] = P.accent.split(",").map(Number); const d = S.img.data;
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        let f = 0; const x = i / W, y = j / H * (h / w);
        for (const b of S.b) { const dx = x - b.x, dy = y - b.y * (h / w); f += (b.r * b.r) / (dx * dx + dy * dy + 1e-4); }
        const k = Math.min(1, Math.max(0, (f - 0.9) * 1.6)); const o = (j * W + i) * 4;
        d[o] = ar * k + 255 * k * k * 0.4; d[o + 1] = ag * k + 220 * k * k * 0.3; d[o + 2] = ab * k; d[o + 3] = 150 * Math.min(1, k * 1.2);
      }
      S.octx.putImageData(S.img, 0, 0);
      ctx.imageSmoothingEnabled = true; ctx.globalCompositeOperation = "lighter"; ctx.drawImage(S.off, 0, 0, w, h); ctx.globalCompositeOperation = "source-over";
    },
  },
  cubes: {
    init: () => ({ c: Array.from({ length: 9 }, () => ({ p: [rnd(-1.8, 1.8), rnd(-1.6, 2), rnd(-0.5, 2.5)], sc: rnd(0.12, 0.3), sp: rnd(0.2, 0.7), vy: rnd(0.05, 0.14), ph: rnd(0, 6) })) }),
    draw: (ctx, w, h, t, P, S, M) => {
      h = Math.min(h, w * 1.75); // la escena se centra en la parte visible de la tarjeta (foto y nombre)
      S.c.forEach((c) => { c.p[1] -= c.vy * 0.016; if (c.p[1] < -2.2) { c.p[1] = 2.2; c.p[0] = rnd(-1.8, 1.8); } });
      [...S.c].sort((a, b) => b.p[2] - a.p[2]).forEach((c) => drawSolid(ctx, CUBE, [c.p[0] + M.x * 0.3 * (1 - c.p[2] / 3), c.p[1] + M.y * 0.2, c.p[2]], c.sc, t * c.sp + c.ph + M.x, t * c.sp * 0.7 + M.y, w, h, P, 0.6));
    },
  },
  silk: {
    init: () => ({ r: Array.from({ length: 4 }, (_, i) => ({ y: -0.6 + i * 0.45, amp: rnd(0.18, 0.32), k: rnd(1.6, 2.6), sp: rnd(0.3, 0.6), ph: rnd(0, 6), c: i % 2 })) }),
    draw: (ctx, w, h, t, P, S, M) => {
      h = Math.min(h, w * 1.75); // la escena se centra en la parte visible de la tarjeta (foto y nombre)
      ctx.globalCompositeOperation = "lighter";
      S.r.forEach((rb) => {
        for (let s = 0; s < 14; s++) {
          const off = (s / 14 - 0.5) * 0.22; ctx.beginPath();
          for (let k = 0; k <= 40; k++) { const u = (k / 40) * 4 - 2; const z = Math.sin(u * 1.3 + t * rb.sp + rb.ph) * 0.9 + 1.2; let q = [u, rb.y + off + Math.sin(u * rb.k + t * rb.sp + rb.ph) * rb.amp, z]; q = rotY(q, M.x * 0.35); q = rotX(q, M.y * 0.25); const [x, y] = proj(q, w, h, 0.9, 3.4); if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
          ctx.strokeStyle = `rgba(${rb.c ? P.accent : P.accent2},${0.05 + 0.1 * Math.sin((s / 14) * Math.PI)})`; ctx.lineWidth = 2; ctx.stroke();
        }
      });
      ctx.globalCompositeOperation = "source-over";
    },
  },
};

// ─── más vida para la línea premium original: capas extra que se suman a cada motor ───
const EXTRA = {
  aurora: (ctx, w, h, t, P, S) => { S.st = S.st || Array.from({ length: 40 }, () => ({ x: Math.random(), y: Math.random() * 0.5, p: rnd(0, 6) })); S.st.forEach((s) => { ctx.fillStyle = `rgba(255,255,255,${0.2 + 0.6 * Math.abs(Math.sin(t * 1.5 + s.p))})`; ctx.fillRect(s.x * w, s.y * h, 1.4, 1.4); }); },
  neon: (ctx, w, h, t, P) => { ctx.globalCompositeOperation = "lighter"; for (let i = 0; i < 3; i++) { const r = ((t * 60 + i * 120) % 360); ctx.strokeStyle = `rgba(${P.accent},${Math.max(0, 0.5 - r / 720)})`; ctx.lineWidth = 2; ctx.shadowColor = `rgba(${P.accent},0.9)`; ctx.shadowBlur = 12; ctx.beginPath(); ctx.arc(w / 2, h * 0.3, r, 0, Math.PI * 2); ctx.stroke(); } ctx.shadowBlur = 0; ctx.globalCompositeOperation = "source-over"; },
  ocean: (ctx, w, h, t, P, S) => { S.bb = S.bb || Array.from({ length: 22 }, () => ({ x: Math.random(), y: Math.random(), r: rnd(1, 3.5), v: rnd(0.02, 0.06) })); S.bb.forEach((b) => { b.y -= b.v * 0.016; if (b.y < -0.05) { b.y = 1.05; b.x = Math.random(); } ctx.strokeStyle = "rgba(255,255,255,0.45)"; ctx.beginPath(); ctx.arc(b.x * w + Math.sin(t * 2 + b.r) * 4, b.y * h, b.r, 0, Math.PI * 2); ctx.stroke(); }); },
  gold: (ctx, w, h, t, P) => { const x = ((t * 0.12) % 1.6 - 0.3) * w; const g = ctx.createLinearGradient(x - 80, 0, x + 80, h); g.addColorStop(0, `rgba(${P.accent},0)`); g.addColorStop(0.5, `rgba(255,245,210,0.18)`); g.addColorStop(1, `rgba(${P.accent},0)`); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); },
  cinematic: (ctx, w, h, t, P, S) => { const a = Math.sin(t * 0.3) * 0.5; ctx.save(); ctx.translate(w * 0.5, -20); ctx.rotate(a * 0.4); const g = ctx.createLinearGradient(0, 0, 0, h * 1.1); g.addColorStop(0, "rgba(255,240,220,0.22)"); g.addColorStop(1, "rgba(255,240,220,0)"); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-20, 0); ctx.lineTo(20, 0); ctx.lineTo(w * 0.35, h * 1.1); ctx.lineTo(-w * 0.35, h * 1.1); ctx.closePath(); ctx.fill(); ctx.restore(); },
  forest: (ctx, w, h, t, P, S) => { S.lv = S.lv || Array.from({ length: 10 }, () => ({ x: Math.random(), y: Math.random(), r: rnd(0, 6), s: rnd(4, 8) })); S.lv.forEach((l) => { l.y += 0.0012; l.x += Math.sin(t + l.r) * 0.0008; if (l.y > 1.05) { l.y = -0.05; l.x = Math.random(); } ctx.save(); ctx.translate(l.x * w, l.y * h); ctx.rotate(t + l.r); ctx.fillStyle = `rgba(${P.accent},0.55)`; ctx.beginPath(); ctx.ellipse(0, 0, l.s, l.s * 0.45, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }); },
  snow: () => {},
  galaxy: (ctx, w, h, t, P, S) => { S.sh = S.sh || { t: 0, x: 0, y: 0 }; if (t - S.sh.t > 3.5) { S.sh = { t, x: rnd(0.1, 0.9) * w, y: rnd(0, 0.4) * h }; } const k = (t - S.sh.t) / 0.8; if (k < 1) { ctx.strokeStyle = `rgba(255,255,255,${1 - k})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(S.sh.x + k * 160, S.sh.y + k * 70); ctx.lineTo(S.sh.x + k * 160 - 50, S.sh.y + k * 70 - 22); ctx.stroke(); } },
};
// capas por profundidad (paralaje): el fondo se mueve menos que el frente al inclinar o tocar
const DEPTH = { aurora: 18, neon: 10, ocean: 14, gold: 22, cinematic: 8, forest: 20, snow: 26, galaxy: 16 };

const PremiumCanvas = ({ kind, palette }) => {
  const ref = useRef(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return undefined;
    const eng = ENGINES[kind] || ENGINES.aurora;
    const ctx = cv.getContext("2d", { alpha: true });
    if (!ctx) return undefined;
    let raf = 0, visible = true, hidden = document.hidden, w = 0, h = 0, S = null;
    const t0 = performance.now();
    // dedo / mouse / giroscopio → la escena se inclina y tiene profundidad
    const M = { x: 0, y: 0, tx: 0, ty: 0 };
    const host = cv.parentElement?.parentElement || cv.parentElement || cv;
    const onPt = (e) => { const r = host.getBoundingClientRect(); const p = e.touches ? e.touches[0] : e; if (!p) return; M.tx = Math.max(-1, Math.min(1, ((p.clientX - r.left) / r.width) * 2 - 1)); M.ty = Math.max(-1, Math.min(1, ((p.clientY - r.top) / r.height) * 2 - 1)); };
    const onLeave = () => { M.tx = 0; M.ty = 0; };
    const onTilt = (e) => { if (e.gamma == null) return; M.tx = Math.max(-1, Math.min(1, e.gamma / 30)); M.ty = Math.max(-1, Math.min(1, ((e.beta || 0) - 45) / 30)); };
    host.addEventListener("pointermove", onPt, { passive: true }); host.addEventListener("touchmove", onPt, { passive: true }); host.addEventListener("pointerleave", onLeave);
    window.addEventListener("deviceorientation", onTilt, { passive: true });
    const dpr = Math.min(window.innerWidth < 768 ? 1 : 1.5, window.devicePixelRatio || 1); // móvil: DPR 1 (memoria GPU)
    const size = () => { const r = cv.parentElement?.getBoundingClientRect(); w = Math.max(1, Math.round(r?.width || 390)); h = Math.max(1, Math.round(r?.height || 600)); cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); S = eng.init(w, h); };
    size();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(size) : null; ro?.observe(cv.parentElement || cv);
    const io = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !raf) loop(); }, { threshold: 0.01 }) : null; io?.observe(cv);
    const onVis = () => { hidden = document.hidden; if (!hidden && visible && !raf) loop(); }; document.addEventListener("visibilitychange", onVis);
    const loop = () => {
      if (!visible || hidden) { raf = 0; return; }
      ctx.clearRect(0, 0, w, h);
      M.x += (M.tx - M.x) * 0.06; M.y += (M.ty - M.y) * 0.06;
      const tt = (performance.now() - t0) / 1000;
      try {
        const d = DEPTH[kind];
        if (d) { ctx.save(); ctx.translate(M.x * d, M.y * d * 0.7); }
        eng.draw(ctx, w, h, tt, palette, S, M);
        if (d) { ctx.translate(M.x * d * 0.6, M.y * d * 0.4); EXTRA[kind]?.(ctx, w, h, tt, palette, S, M); ctx.restore(); }
      } catch (err) { if (!S.__warned) { S.__warned = true; console.warn('[premium]', kind, err?.message); } raf = 0; return; }
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => { cancelAnimationFrame(raf); raf = 0; ro?.disconnect(); io?.disconnect(); document.removeEventListener("visibilitychange", onVis);
      host.removeEventListener("pointermove", onPt); host.removeEventListener("touchmove", onPt); host.removeEventListener("pointerleave", onLeave); window.removeEventListener("deviceorientation", onTilt); try { cv.width = 0; cv.height = 0; } catch { /* ignore */ } }; // libera el buffer del canvas de inmediato
  }, [kind, palette]);
  return <canvas ref={ref} aria-hidden className="absolute inset-0 w-full h-full" style={{ display: "block" }} data-testid="premium-canvas" />;
};

/** Libera el decodificador al desmontar (WebKit/iOS retiene memoria de video si solo se quita el nodo). */
export const releaseVideo = (v) => { try { v.pause(); v.removeAttribute("src"); v.load(); } catch { /* ignore */ } };

/** Video corto del dueño (≤ 8 s, sin sonido, en bucle). Si no carga en 4 s o falla → se queda la animación/estático sin errores. */
const PremiumVideo = ({ url, poster, onFail }) => {
  const ref = useRef(null);
  const [ready, setReady] = useState(false);
  const [visible, setVisible] = useState(false);
  useEffect(() => { // solo se carga y reproduce cuando la tarjeta está en pantalla; fuera de pantalla se pausa (un único video activo)
    const v = ref.current; if (!v || typeof IntersectionObserver === "undefined") { setVisible(true); return undefined; }
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.05 }); io.observe(v);
    return () => { io.disconnect(); releaseVideo(v); };
  }, []);
  useEffect(() => {
    const v = ref.current; if (!v) return undefined;
    if (!visible) { try { v.pause(); } catch { /* ignore */ } return undefined; }
    const timer = setTimeout(() => { if (!ready) onFail?.(); }, 6000);
    const play = () => v.play().catch(() => onFail?.());
    if (!v.getAttribute("src")) v.setAttribute("src", url);
    if (v.readyState >= 3) play(); else v.addEventListener("canplay", play, { once: true });
    return () => { clearTimeout(timer); v.removeEventListener("canplay", play); };
  }, [url, visible]); // eslint-disable-line react-hooks/exhaustive-deps
  return <video ref={ref} poster={poster || undefined} muted loop playsInline preload="none" aria-hidden onPlaying={() => setReady(true)} onError={() => onFail?.()} className="absolute inset-0 w-full h-full object-cover" style={{ opacity: ready ? 0.85 : 0, transition: "opacity .6s ease" }} data-testid="premium-video" />;
};

const DECOR = {
  glow: (P) => <div aria-hidden className="absolute inset-0 pointer-events-none" style={{ boxShadow: `inset 0 0 80px rgba(${P.accent},0.18)` }} />,
  frame: (P) => <div aria-hidden className="absolute inset-[6px] rounded-[inherit] pointer-events-none premium-frame" style={{ border: `1.5px solid rgba(${P.accent},0.55)`, boxShadow: `0 0 18px rgba(${P.accent},0.45), inset 0 0 18px rgba(${P.accent},0.2)` }} />,
  sparkles: (P) => <div aria-hidden className="absolute inset-0 pointer-events-none premium-sparkles" style={{ "--spark": `rgba(${P.accent},0.9)` }} />,
  letterbox: () => <div aria-hidden className="absolute inset-0 pointer-events-none" style={{ boxShadow: "inset 0 0 120px rgba(0,0,0,0.65)" }} />,
  frost: () => <div aria-hidden className="absolute inset-0 pointer-events-none" style={{ background: "radial-gradient(ellipse at 50% 120%, rgba(255,255,255,0.14), transparent 60%)" }} />,
};

export const PremiumBackground = ({ design, data }) => {
  const motion = usePremiumMotion();
  const [videoFailed, setVideoFailed] = useState(false);
  const bg = design.background || {};
  const prem = design.premium || {};
  const color = safeHex(bg.color), color2 = safeHex(bg.color2, color);
  const palette = useMemo(() => ({ accent: hexRgb(design.colors?.accent).join(","), accent2: hexRgb(color2).join(","), text: hexRgb(design.colors?.text).join(",") }), [design.colors?.accent, design.colors?.text, color2]);
  const showVideo = motion && bg.videoUrl && !videoFailed && !data?.__premiumStatic;
  const animate = motion && !data?.__premiumStatic;
  return (
    <>
      <div aria-hidden className="absolute inset-0" style={{ background: `linear-gradient(${bg.angle || 160}deg, ${color}, ${color2})` }} data-testid="premium-static-base" />
      {animate && <PremiumCanvas kind={prem.kind || "aurora"} palette={palette} />}
      {showVideo && <PremiumVideo url={bg.videoUrl} poster={bg.videoPoster} onFail={() => setVideoFailed(true)} />}
      {animate && DECOR[prem.decor]?.(palette)}
      {animate && <div aria-hidden className="absolute inset-0 pointer-events-none premium-sheen" style={{ "--sheen": `rgba(${palette.accent},0.16)` }} />}
      {/* velo de legibilidad: la información de contacto siempre por encima de cualquier animación */}
      <div aria-hidden className="absolute inset-0 pointer-events-none" style={{ background: `linear-gradient(180deg, ${rgba("#000000", 0.08)} 0%, ${rgba("#000000", 0.3)} 55%, ${rgba("#000000", 0.5)} 100%)` }} />
      <span data-testid="premium-mode" data-mode={animate ? "animated" : "static"} data-video={showVideo ? "1" : "0"} hidden />
    </>
  );
};

export default PremiumBackground;
