/* Pasar página arrastrando el dedo (B-ook): la hoja se dobla SIGUIENDO el dedo, de derecha a izquierda para avanzar y de
   izquierda a derecha para volver. Al soltar termina de pasar (si se arrastró lo suficiente o con un gesto rápido) o regresa
   a su sitio con una animación suave. Sirve para texto paginado y para páginas ilustradas (manga/cómic, con sentido invertido). */

// Pliegue a lo largo de x + slope·y = c; la parte doblada se refleja sobre él (curl.js del paquete B-ook).
export function bookCurl(front, back, shade, t, w, h) {
  const slope = 0.24;
  const c = (w + slope * h) * (1 - t) - w * t;
  const s = 1 + slope * slope;
  const edge = c - slope * h;
  front.style.clipPath = `polygon(0 0,${c}px 0,${edge}px 100%,0 100%)`;
  back.style.clipPath = `polygon(${c}px 0,100% 0,100% 100%,${edge}px 100%)`;
  back.style.transform = `matrix(${[1 - 2 / s, (-2 * slope) / s, (-2 * slope) / s, 1 - (2 * slope * slope) / s, (2 * c) / s, (2 * c * slope) / s].join(",")})`;
  const angle = 90 + (Math.atan(slope) * 180) / Math.PI;
  const d = c / Math.sqrt(s);
  back.style.backgroundImage = `linear-gradient(${angle}deg, #47290777 ${d}px, #fff9 ${d + 15}px, transparent ${d + 65}px, #492b1744), var(--bk-paper-img, none)`;
  shade.style.transform = `translateX(${c}px) rotate(${Math.atan(slope)}rad)`;
  shade.style.opacity = Math.min(1, t * 20, (1 - t) * 10);
}

/**
 * Controlador de arrastre con pliegue.
 * opts: { getSize(): {w,h}, getPos(), getPages(), layers(): {front, back, shade}, prepare(first), done(next|null), reduce(), invert }
 *  - prepare(first): coloca las capas para el par de páginas (first, first+1) y las muestra.
 *  - done(next): oculta las capas; next = nueva página o null si el gesto se canceló.
 *  - invert: sentido derecha→izquierda (manga): avanzar es arrastrar hacia la derecha.
 */
export function createCurlDrag(opts) {
  let g = null;      // gesto en curso
  let anim = 0;      // id de animación
  let busy = false;

  const apply = (t) => {
    const { front, back, shade } = opts.layers();
    const { w, h } = opts.getSize();
    if (front && back && shade) bookCurl(front, back, shade, Math.min(1, Math.max(0, t)), w, h);
  };
  const animate = (from, to, ms, onEnd) => {
    cancelAnimationFrame(anim);
    const begin = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - begin) / Math.max(1, ms));
      const e = 1 - Math.pow(1 - k, 3); // desacelera como papel real
      apply(from + (to - from) * e);
      if (k < 1) anim = requestAnimationFrame(step);
      else onEnd();
    };
    anim = requestAnimationFrame(step);
  };
  const instantOrAnimated = () => opts.reduce?.() || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  // Pasar página con botón/tecla/toque en el borde (animación completa).
  const turn = (dir) => {
    if (busy || g) return false;
    const pos = opts.getPos();
    const next = pos + dir;
    if (next < 0 || next >= opts.getPages()) return false;
    if (instantOrAnimated()) { opts.done(next); return true; }
    busy = true;
    opts.prepare(Math.min(pos, next));
    const from = dir > 0 ? 0 : 1;
    const to = dir > 0 ? 1 : 0;
    apply(from);
    animate(from, to, 620, () => { busy = false; opts.done(next); });
    return true;
  };

  const down = (e) => {
    if (busy || e.button > 0) return;
    g = { x0: e.clientX, y0: e.clientY, active: false, id: e.pointerId, samples: [{ x: e.clientX, t: performance.now() }] };
  };
  const move = (e) => {
    if (!g) return;
    const sx = (typeof opts.invert === "function" ? opts.invert() : opts.invert) ? -1 : 1;
    const dx = (e.clientX - g.x0) * sx;
    const dy = e.clientY - g.y0;
    if (!g.active) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return;
      const dir = dx < 0 ? 1 : -1;
      const pos = opts.getPos();
      const next = pos + dir;
      if (next < 0 || next >= opts.getPages()) { g = null; return; }
      if (instantOrAnimated()) { g = null; opts.done(next); return; }
      g.active = true; g.dir = dir; g.next = next;
      try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* sin captura */ }
      try { window.getSelection()?.removeAllRanges(); } catch { /* sin selección */ }
      opts.prepare(Math.min(pos, next));
    }
    e.preventDefault?.();
    g.samples.push({ x: e.clientX, t: performance.now() });
    if (g.samples.length > 5) g.samples.shift();
    const { w } = opts.getSize();
    const p = Math.min(1, Math.max(0, (g.dir > 0 ? -dx : dx) / (w * 0.92)));
    g.p = p;
    apply(g.dir > 0 ? p : 1 - p);
  };
  const up = (e) => {
    if (!g) return { tap: true };
    const was = g;
    g = null;
    if (!was.active) return { tap: Math.hypot(e.clientX - was.x0, e.clientY - was.y0) < 10 };
    const sx = (typeof opts.invert === "function" ? opts.invert() : opts.invert) ? -1 : 1;
    const a = was.samples[0];
    const b = was.samples[was.samples.length - 1];
    const v = ((b.x - a.x) * sx) / Math.max(1, b.t - a.t); // px/ms; negativo = hacia la izquierda
    const fast = was.dir > 0 ? v < -0.45 : v > 0.45;
    const back = was.dir > 0 ? v > 0.45 : v < -0.45;
    const finish = !back && (fast || (was.p || 0) > 0.33);
    const cur = was.dir > 0 ? was.p || 0 : 1 - (was.p || 0);
    const target = finish ? (was.dir > 0 ? 1 : 0) : (was.dir > 0 ? 0 : 1);
    busy = true;
    animate(cur, target, 120 + Math.abs(target - cur) * 420, () => { busy = false; opts.done(finish ? was.next : null); });
    return { tap: false };
  };
  const stop = () => cancelAnimationFrame(anim);
  return { down, move, up, turn, stop, isDragging: () => !!g?.active };
}
