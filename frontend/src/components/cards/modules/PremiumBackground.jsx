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
    draw: (ctx, w, h, t, P, S) => {
      S.p.forEach((q) => {
        const sp = 0.03 + q.z * 0.08; q.y = (q.y + sp * 0.016) % 1; q.x = (q.x + Math.sin(t * 0.8 + q.ph) * 0.0006 + 1) % 1;
        ctx.fillStyle = `rgba(255,255,255,${0.35 + q.z * 0.55})`; ctx.beginPath(); ctx.arc(q.x * w, q.y * h, 0.8 + q.z * 2.4, 0, Math.PI * 2); ctx.fill();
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
};

const PremiumCanvas = ({ kind, palette }) => {
  const ref = useRef(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return undefined;
    const eng = ENGINES[kind] || ENGINES.aurora;
    const ctx = cv.getContext("2d", { alpha: true });
    if (!ctx) return undefined;
    let raf = 0, visible = true, hidden = document.hidden, w = 0, h = 0, S = null;
    const t0 = performance.now();
    const dpr = Math.min(window.innerWidth < 768 ? 1 : 1.5, window.devicePixelRatio || 1); // móvil: DPR 1 (memoria GPU)
    const size = () => { const r = cv.parentElement?.getBoundingClientRect(); w = Math.max(1, Math.round(r?.width || 390)); h = Math.max(1, Math.round(r?.height || 600)); cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); S = eng.init(w, h); };
    size();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(size) : null; ro?.observe(cv.parentElement || cv);
    const io = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !raf) loop(); }, { threshold: 0.01 }) : null; io?.observe(cv);
    const onVis = () => { hidden = document.hidden; if (!hidden && visible && !raf) loop(); }; document.addEventListener("visibilitychange", onVis);
    const loop = () => {
      if (!visible || hidden) { raf = 0; return; }
      ctx.clearRect(0, 0, w, h);
      try { eng.draw(ctx, w, h, (performance.now() - t0) / 1000, palette, S); } catch { raf = 0; return; }
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => { cancelAnimationFrame(raf); raf = 0; ro?.disconnect(); io?.disconnect(); document.removeEventListener("visibilitychange", onVis); try { cv.width = 0; cv.height = 0; } catch { /* ignore */ } }; // libera el buffer del canvas de inmediato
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
      {/* velo de legibilidad: la información de contacto siempre por encima de cualquier animación */}
      <div aria-hidden className="absolute inset-0 pointer-events-none" style={{ background: `linear-gradient(180deg, ${rgba("#000000", 0.08)} 0%, ${rgba("#000000", 0.3)} 55%, ${rgba("#000000", 0.5)} 100%)` }} />
      <span data-testid="premium-mode" data-mode={animate ? "animated" : "static"} data-video={showVideo ? "1" : "0"} hidden />
    </>
  );
};

export default PremiumBackground;
