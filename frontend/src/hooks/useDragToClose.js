import { useRef } from "react";

/* Arrastrar hacia abajo para cerrar (móvil): devuelve handlers touch para el contenedor de una hoja/menú.
 * Solo empieza si el contenido no está desplazado (scrollTop 0); sigue al dedo con translateY y cierra al soltar pasado el umbral. */
export const CLOSE_THRESHOLD = 72;

export default function useDragToClose(onClose, { threshold = CLOSE_THRESHOLD, enabled = true } = {}) {
  const st = useRef(null);
  const reset = (el) => { if (el) { el.style.transition = "transform .22s ease"; el.style.transform = ""; setTimeout(() => { if (el) el.style.transition = ""; }, 240); } };
  const scrolledParent = (target, root) => {
    let n = target;
    while (n && n !== root) { if (n.scrollTop > 0) return true; n = n.parentElement; }
    return false;
  };
  const onTouchStart = (e) => {
    if (!enabled || e.touches.length !== 1) return;
    const root = e.currentTarget;
    if (scrolledParent(e.target, root)) { st.current = null; return; }
    st.current = { y: e.touches[0].clientY, x: e.touches[0].clientX, dy: 0, root, t: Date.now() };
  };
  const onTouchMove = (e) => {
    const s = st.current; if (!s) return;
    const dy = e.touches[0].clientY - s.y, dx = e.touches[0].clientX - s.x;
    if (dy <= 0 || Math.abs(dx) > Math.abs(dy) * 1.2) { if (!s.dragging) { st.current = null; } return; }
    s.dragging = true; s.dy = dy;
    s.root.style.transition = "none"; s.root.style.transform = `translateY(${dy}px)`;
    if (e.cancelable) e.preventDefault();
  };
  const onTouchEnd = () => {
    const s = st.current; st.current = null; if (!s || !s.dragging) return;
    const fast = s.dy > 36 && Date.now() - s.t < 260;
    if (s.dy > threshold || fast) { s.root.style.transition = "transform .18s ease"; s.root.style.transform = "translateY(110%)"; setTimeout(() => { onClose?.(); reset(s.root); }, 160); }
    else reset(s.root);
  };
  return { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel: onTouchEnd, "data-drag-close": "1" };
}
