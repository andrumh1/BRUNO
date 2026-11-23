/* Gesto global «arrastrar hacia abajo para cerrar» en todas las hojas inferiores de la app (Radix Sheet, hojas propias con
 * framer-motion o animate-in, menús fijos al borde inferior). No cambia el contenido de ningún menú: detecta la hoja por su
 * geometría (fija/absoluta, pegada al borde inferior, esquinas superiores redondeadas, dentro de un overlay o con botón de cierre),
 * la mueve con el dedo en tiempo real y, al soltar, la cierra (si pasó el umbral o la velocidad) o la devuelve a su sitio.
 * Solo táctil/lápiz: el ratón conserva su comportamiento. La X y el toque fuera siguen funcionando como siempre.
 * Opt-out: data-no-sheet-drag en la hoja o en el elemento tocado. Opt-in forzado: data-sheet-drag. */
import { useEffect } from "react";

const MIN_START = 8;            // px antes de tomar el gesto
const CLOSE_RATIO = 1 / 3;      // fracción de la altura para cerrar
const CLOSE_VELOCITY = 0.55;    // px/ms
const EXIT_MS = 220;
const SPRING = "transform 280ms cubic-bezier(.2,.8,.2,1)";

const isEditable = (el) => !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);

function hasCloseControl(sheet) {
  return !!sheet.querySelector('button[aria-label*="errar" i], button[aria-label*="close" i], [data-testid$="-close"], [data-testid*="close-"], svg.lucide-x');
}
function hasBackdrop(sheet) {
  const parent = sheet.parentElement;
  if (!parent || parent === document.body) return false;
  const r = parent.getBoundingClientRect(); const cs = getComputedStyle(parent);
  return (cs.position === "fixed" || cs.position === "absolute") && r.width >= window.innerWidth - 2 && r.height >= window.innerHeight * 0.9;
}

/** Hoja inferior más cercana al punto tocado, o null. */
function findSheet(target) {
  let el = target instanceof Element ? target : null;
  const vh = window.innerHeight, vw = window.innerWidth;
  while (el && el !== document.body) {
    if (el.hasAttribute("data-no-sheet-drag") || el.hasAttribute("data-vaul-drawer") || el.hasAttribute("data-vaul-drawer-wrapper")) return null;
    if (el.hasAttribute("data-sheet-drag")) return el;
    const cs = getComputedStyle(el);
    if (cs.position === "fixed" || cs.position === "absolute") {
      const r = el.getBoundingClientRect();
      const radius = Math.max(parseFloat(cs.borderTopLeftRadius) || 0, parseFloat(cs.borderTopRightRadius) || 0);
      const bottomAnchored = r.bottom >= vh - 4 && r.top > vh * 0.04;
      const sized = r.height >= 120 && r.height <= vh * 0.97 && r.width >= vw * 0.6;
      if (bottomAnchored && sized && radius >= 12 && (hasBackdrop(el) || hasCloseControl(el))) return el;
    }
    el = el.parentElement;
  }
  return null;
}

/** ¿Hay un contenedor con scroll ya desplazado entre el punto tocado y la hoja? Entonces el gesto es scroll, no arrastre. */
function scrolledInside(target, sheet) {
  let el = target instanceof Element ? target : null;
  while (el && el !== sheet) {
    if (el.scrollTop > 0 && el.scrollHeight > el.clientHeight + 1) return true;
    el = el.parentElement;
  }
  return false;
}

function requestClose(sheet) {
  // 1) botón de cierre de la propia hoja (igual que tocar la X)
  const btn = sheet.querySelector('button[aria-label*="errar" i], button[aria-label*="close" i], [data-testid$="-close"], [data-testid*="close-"]') || sheet.querySelector("svg.lucide-x")?.closest("button");
  if (btn) { btn.click(); return; }
  // 2) Radix / vaul y hojas que escuchan Escape
  sheet.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", keyCode: 27, bubbles: true, cancelable: true }));
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", keyCode: 27, bubbles: true, cancelable: true }));
  // 3) toque fuera: el fondo que hay justo encima de la hoja
  const r = sheet.getBoundingClientRect();
  const outside = document.elementFromPoint(Math.min(r.left + 12, window.innerWidth - 2), Math.max(r.top - 12, 2));
  if (outside && !sheet.contains(outside)) outside.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, clientX: r.left + 12, clientY: Math.max(r.top - 12, 2) }));
}

export default function SheetDragGestures() {
  useEffect(() => {
    if (typeof window === "undefined" || !("ontouchstart" in window || navigator.maxTouchPoints > 0)) return undefined;
    let g = null; // gesto activo

    const onMove = (e) => {
      if (!g) return;
      const t = e.touches[0]; if (!t) return;
      const dy = t.clientY - g.y0, dx = t.clientX - g.x0;
      if (!g.dragging) {
        if (Math.abs(dy) < MIN_START && Math.abs(dx) < MIN_START) return;
        if (dy <= 0 || Math.abs(dx) > Math.abs(dy) || scrolledInside(g.target, g.sheet)) { g = null; return; } // scroll o gesto horizontal: no intervenir
        g.dragging = true;
        g.prevTransition = g.sheet.style.transition; g.prevTransform = g.sheet.style.transform;
        g.sheet.style.transition = "none"; g.sheet.style.willChange = "transform";
        g.sheet.setAttribute("data-sheet-dragging", "1");
      }
      e.preventDefault(); // el dedo mueve la hoja, no la página
      const y = Math.max(0, dy);
      g.sheet.style.transform = `translate3d(0, ${y}px, 0)`;
      const now = performance.now();
      g.v = (y - g.lastY) / Math.max(1, now - g.lastT); g.lastY = y; g.lastT = now;
    };

    const onEnd = () => {
      if (!g) return;
      const s = g.sheet, y = g.lastY, h = s.getBoundingClientRect().height || 1;
      const close = g.dragging && (y > Math.min(h * CLOSE_RATIO, 180) || g.v > CLOSE_VELOCITY);
      if (g.dragging) {
        if (close) {
          s.style.transition = `transform ${EXIT_MS}ms cubic-bezier(.4,0,1,1), opacity ${EXIT_MS}ms ease`;
          s.style.transform = `translate3d(0, ${h + 24}px, 0)`;
          s.style.opacity = "0.6";
          const target = s;
          setTimeout(() => { requestClose(target); }, 10);
          // Si la hoja no se cerró (sin control conocido), vuelve a su sitio.
          setTimeout(() => { if (target.isConnected) { target.style.transition = SPRING; target.style.transform = ""; target.style.opacity = ""; setTimeout(() => { if (target.isConnected) { target.style.transition = ""; target.style.willChange = ""; } }, 300); } }, EXIT_MS + 260);
        } else {
          s.style.transition = SPRING; s.style.transform = "translate3d(0, 0, 0)";
          const target = s;
          setTimeout(() => { if (target.isConnected) { target.style.transition = ""; target.style.transform = ""; target.style.willChange = ""; } }, 300);
        }
        s.removeAttribute("data-sheet-dragging");
      }
      window.removeEventListener("touchmove", onMove, true);
      window.removeEventListener("touchend", onEnd, true);
      window.removeEventListener("touchcancel", onEnd, true);
      g = null;
    };

    const onStart = (e) => {
      if (e.touches.length !== 1) return;
      const target = e.target;
      if (isEditable(target) || (target instanceof Element && target.closest("input[type=range], [data-no-drag], [data-no-sheet-drag]"))) return;
      const sheet = findSheet(target);
      if (!sheet) return;
      const t = e.touches[0];
      g = { sheet, target, x0: t.clientX, y0: t.clientY, lastY: 0, lastT: performance.now(), v: 0, dragging: false };
      window.addEventListener("touchmove", onMove, { capture: true, passive: false });
      window.addEventListener("touchend", onEnd, true);
      window.addEventListener("touchcancel", onEnd, true);
    };

    window.addEventListener("touchstart", onStart, { capture: true, passive: true });
    return () => { window.removeEventListener("touchstart", onStart, true); onEnd(); };
  }, []);
  return null;
}
