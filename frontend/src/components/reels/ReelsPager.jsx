/* eslint-disable react-hooks/exhaustive-deps */
/* ReelsPager — paginador vertical que sigue el dedo (sin scroll nativo): arrastre 1:1, cambio de dirección a mitad
 * del gesto, flicks encadenados, encaje por distancia+velocidad y vuelta suave si el gesto fue corto.
 * Solo monta la ventana [index−window, index+window]; los vecinos se precargan y los lejanos se descartan. */
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { motion, useMotionValue, animate } from "framer-motion";

const FLICK = 0.4;      // px/ms → velocidad mínima para pasar al siguiente aunque la distancia sea corta
const SNAP_FRAC = 0.25; // sin velocidad, hace falta arrastrar ≥25 % de la pantalla para cambiar de reel
const SPRING = { type: "spring", stiffness: 420, damping: 44, mass: 0.9, restDelta: 0.5, restSpeed: 5 };

export default function ReelsPager({ rootRef, count, index, onIndexChange, onDrag, renderItem, windowSize = 2, testid = "reels-scroller" }) {
  const viewRef = useRef(null);
  const [h, setH] = useState(() => (typeof window !== "undefined" ? window.innerHeight : 0));
  const y = useMotionValue(0);
  const anim = useRef(null);
  const g = useRef({ active: false, axis: null, sx: 0, sy: 0, base: 0, samples: [], moved: false, lastDy: 0, lastMoveAt: 0 });
  const hRef = useRef(h); hRef.current = h;
  const countRef = useRef(count); countRef.current = count;
  const indexRef = useRef(index); indexRef.current = index;
  const fromGesture = useRef(null);
  const cbs = useRef({}); cbs.current = { onIndexChange, onDrag };

  useLayoutEffect(() => {
    const el = viewRef.current; if (!el) return;
    const measure = () => { const nh = el.clientHeight || window.innerHeight; if (nh && nh !== hRef.current) { setH(nh); y.set(-indexRef.current * nh); } };
    measure();
    const ro = new ResizeObserver(measure); ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const settle = (target, velocity = 0) => {
    const H = hRef.current;
    target = Math.max(0, Math.min(countRef.current - 1, target));
    if (target !== indexRef.current) { fromGesture.current = target; indexRef.current = target; cbs.current.onIndexChange?.(target); }
    anim.current?.stop();
    anim.current = animate(y, -target * H, { ...SPRING, velocity });
  };

  /* Cambio externo de índice (teclado, restaurar posición, deep link, serie) */
  useEffect(() => {
    if (fromGesture.current === index) { fromGesture.current = null; return; }
    if (g.current.active) return;
    anim.current?.stop();
    const target = -index * h;
    if (Math.abs(y.get() - target) > h * 1.5) y.set(target); else anim.current = animate(y, target, SPRING);
  }, [index, h]);

  useEffect(() => {
    const root = rootRef?.current || viewRef.current; if (!root) return;
    const s = g.current;
    const ignore = (t) => !!(t && t.closest && t.closest("[data-pager-ignore]"));

    const start = (x, y0, target) => {
      if (ignore(target)) { s.active = false; return; }
      anim.current?.stop();
      Object.assign(s, { active: true, axis: null, sx: x, sy: y0, base: y.get(), samples: [{ t: performance.now(), y: y0 }], moved: false, lastDy: 0 });
    };
    const move = (x, y1, ev) => {
      if (!s.active) return;
      const dx = x - s.sx, dy = y1 - s.sy;
      if (!s.axis) { if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return; s.axis = Math.abs(dy) >= Math.abs(dx) ? "v" : "h"; }
      if (s.axis !== "v") return;
      if (ev.cancelable) ev.preventDefault();
      s.moved = true; s.lastMoveAt = performance.now();
      const H = hRef.current, min = -(countRef.current - 1) * H;
      let ny = s.base + dy;
      if (ny > 0) ny *= 0.3; else if (ny < min) ny = min + (ny - min) * 0.3; // goma en los extremos
      y.set(ny);
      s.samples.push({ t: s.lastMoveAt, y: y1 }); if (s.samples.length > 6) s.samples.shift();
      cbs.current.onDrag?.(dy - s.lastDy); s.lastDy = dy;
    };
    const end = (cancelled = false) => {
      if (!s.active) return;
      s.active = false;
      if (s.axis !== "v") return;
      const H = hRef.current, cur = y.get(), idx = indexRef.current;
      let v = 0;
      const smp = s.samples.filter((p) => performance.now() - p.t < 120);
      if (smp.length >= 2) { const a = smp[0], b = smp[smp.length - 1]; if (b.t > a.t) v = (b.y - a.y) / (b.t - a.t); }
      const raw = -cur / H;
      let target = idx;
      if (cancelled) target = idx;
      else if (Math.abs(v) > FLICK) target = v < 0 ? Math.max(idx + 1, Math.ceil(raw - 0.02)) : Math.min(idx - 1, Math.floor(raw + 0.02)); // flicks encadenados: cada uno avanza uno más aunque el anterior aún anime
      else { const frac = raw - idx; target = Math.abs(frac) > 1 ? Math.round(raw) : frac > SNAP_FRAC ? idx + 1 : frac < -SNAP_FRAC ? idx - 1 : idx; }
      settle(target, v * 1000);
    };

    const onTS = (e) => { if (e.touches.length !== 1) { end(true); return; } const t = e.touches[0]; start(t.clientX, t.clientY, e.target); };
    const onTM = (e) => { if (e.touches.length !== 1) { end(true); return; } const t = e.touches[0]; move(t.clientX, t.clientY, e); };
    const onTE = () => end(false);
    const onTC = () => end(true);
    const onPD = (e) => { if (e.pointerType !== "mouse" || e.button !== 0) return; start(e.clientX, e.clientY, e.target); };
    const onPM = (e) => { if (e.pointerType !== "mouse" || !s.active) return; move(e.clientX, e.clientY, e); };
    const onPU = (e) => { if (e.pointerType !== "mouse") return; end(false); };
    const onClick = (e) => { if (s.moved && performance.now() - s.lastMoveAt < 400) { e.stopPropagation(); e.preventDefault(); s.moved = false; } };
    let wheelLock = 0, acc = 0;
    const onWheel = (e) => {
      if (ignore(e.target) || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
      e.preventDefault();
      const now = performance.now(); if (now < wheelLock) return;
      acc += e.deltaY;
      if (Math.abs(acc) > 50) { const dir = acc > 0 ? 1 : -1; acc = 0; wheelLock = now + 450; settle(indexRef.current + dir); }
    };

    root.addEventListener("touchstart", onTS, { passive: true });
    root.addEventListener("touchmove", onTM, { passive: false });
    root.addEventListener("touchend", onTE, { passive: true });
    root.addEventListener("touchcancel", onTC, { passive: true });
    root.addEventListener("pointerdown", onPD);
    window.addEventListener("pointermove", onPM);
    window.addEventListener("pointerup", onPU);
    window.addEventListener("pointercancel", onPU);
    root.addEventListener("click", onClick, true);
    root.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      root.removeEventListener("touchstart", onTS); root.removeEventListener("touchmove", onTM); root.removeEventListener("touchend", onTE); root.removeEventListener("touchcancel", onTC);
      root.removeEventListener("pointerdown", onPD); window.removeEventListener("pointermove", onPM); window.removeEventListener("pointerup", onPU); window.removeEventListener("pointercancel", onPU);
      root.removeEventListener("click", onClick, true); root.removeEventListener("wheel", onWheel);
      anim.current?.stop();
    };
  }, []);

  const indices = [];
  for (let i = Math.max(0, index - windowSize); i <= Math.min(count - 1, index + windowSize); i += 1) indices.push(i);

  return (
    <div ref={viewRef} className="absolute inset-0 overflow-hidden" style={{ touchAction: "none", overscrollBehavior: "none" }} data-testid={testid} data-active-index={index}>
      <motion.div className="absolute inset-x-0 top-0" style={{ y, willChange: "transform" }} data-testid="reels-track">
        {indices.map((i) => (
          <div key={i} className="absolute inset-x-0" style={{ top: i * h, height: h }} data-index={i} data-testid={`reel-slot-${i}`}>
            {renderItem(i, { isActive: i === index, isNear: Math.abs(i - index) === 1 })}
          </div>
        ))}
      </motion.div>
    </div>
  );
}
