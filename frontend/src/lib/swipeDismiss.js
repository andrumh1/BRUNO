// Cerrar paneles deslizando hacia abajo con el dedo, en toda la app.
// Funciona con los paneles que ya existen sin cambiarlos uno por uno:
//  - Se activa al tocar cualquier parte de un panel (hoja inferior, diálogo, menú) y arrastrar hacia abajo,
//    siempre que su contenido ya esté arriba del todo (si no, primero se desplaza el contenido, como en Instagram).
//  - El panel sigue al dedo; al soltarlo, se cierra si bajó lo suficiente o si el gesto fue rápido. Si no, vuelve.
//  - Para cerrar usa lo que el panel ya tiene: su botón de cerrar, la tecla Escape (diálogos) o el fondo oscuro.
// Un panel o parte puede excluirse con data-no-swipe (por ejemplo un editor con stickers arrastrables o un mapa).
const SHEET_SEL = [
  '[data-swipe-sheet]',
  '[role="dialog"]',
  '.rounded-t-\\[28px\\]', '.rounded-t-\\[24px\\]', '.rounded-t-3xl', '.rounded-t-2xl',
  '[data-testid="publish-menu-sheet"]',
  // desplegables: misma ley que las hojas (siguen al dedo hacia abajo y se cierran con un gesto rápido)
  '[role="menu"]', '[role="listbox"]', '[data-dropdown]', '[data-radix-popper-content-wrapper]',
].join(',');
const SKIP_SEL = 'input, textarea, select, [contenteditable="true"], canvas, video[controls], .maplibregl-map, [data-no-swipe], [role="slider"], input[type="range"]';
const CLOSE_SEL = '[data-swipe-close], [data-testid$="-close"], [data-testid$="close-btn"], button[aria-label="Cerrar"], button[aria-label="Close"], button[aria-label="cerrar"]';

function scrollParent(node, stop) {
  for (let n = node; n && n !== stop.parentElement; n = n.parentElement) {
    const s = getComputedStyle(n);
    if (/(auto|scroll)/.test(s.overflowY) && n.scrollHeight > n.clientHeight + 2) return n;
  }
  return null;
}

function findSheet(target) {
  const el = target.closest?.(SHEET_SEL);
  if (!el) return null;
  // la parte que se mueve es el panel más externo que coincide (no una tarjeta redondeada dentro de él)
  let top = el;
  for (let p = el.parentElement; p; p = p.parentElement) if (p.matches?.(SHEET_SEL)) top = p;
  const cs = getComputedStyle(top);
  if (!/(fixed|absolute)/.test(cs.position) && !top.matches('[role="dialog"],[data-swipe-sheet],[role="menu"],[role="listbox"],[data-dropdown]')) return null;
  return top;
}

function requestClose(sheet) {
  if (sheet.dataset.swipeClose === 'event') { sheet.dispatchEvent(new CustomEvent('bruno:swipe-close', { bubbles: true })); return; }
  const btn = sheet.querySelector(CLOSE_SEL);
  if (btn) { btn.click(); return; }
  if (sheet.matches('[role="dialog"],[role="menu"],[role="listbox"],[data-dropdown],[data-radix-popper-content-wrapper]') || sheet.closest('[role="dialog"]')) {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
    return;
  }
  const backdrop = sheet.parentElement;
  if (backdrop && getComputedStyle(backdrop).position === 'fixed') backdrop.click();
}

export function installSwipeDismiss() {
  if (typeof window === 'undefined' || window.__brunoSwipe) return;
  window.__brunoSwipe = true;
  let g = null;

  const start = (e) => {
    const t = e.touches ? e.touches[0] : e;
    if (e.touches && e.touches.length > 1) return;
    if (!(e.target instanceof Element) || e.target.closest(SKIP_SEL)) return;
    const sheet = findSheet(e.target);
    if (!sheet) return;
    g = { sheet, x0: t.clientX, y0: t.clientY, t0: performance.now(), dy: 0, active: false, scroller: scrollParent(e.target, sheet), h: sheet.getBoundingClientRect().height };
  };
  const move = (e) => {
    if (!g) return;
    const t = e.touches ? e.touches[0] : e;
    const dx = t.clientX - g.x0;
    const dy = t.clientY - g.y0;
    if (!g.active) {
      if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)) { g = null; return; } // gesto horizontal: no es para cerrar
      if (dy < -6) { g = null; return; }
      if (dy > 10 && (!g.scroller || g.scroller.scrollTop <= 0)) {
        g.active = true;
        g.y0 = t.clientY; // arranca desde aquí: sin salto
        g.sheet.style.transition = 'none';
        g.sheet.style.willChange = 'transform';
      } else return;
    }
    g.dy = Math.max(0, t.clientY - g.y0);
    g.sheet.style.transform = `translate3d(0, ${g.dy}px, 0)`;
    if (e.cancelable) e.preventDefault();
  };
  const end = () => {
    if (!g) return;
    const { sheet, dy, active, t0, h } = g;
    g = null;
    if (!active) return;
    const v = dy / Math.max(1, performance.now() - t0); // px/ms
    const close = dy > Math.min(160, h * 0.28) || (v > 0.55 && dy > 30);
    sheet.style.transition = 'transform 220ms cubic-bezier(.2,.8,.2,1)';
    if (close) {
      sheet.style.transform = `translate3d(0, ${Math.max(h, window.innerHeight)}px, 0)`;
      setTimeout(() => {
        sheet.style.visibility = 'hidden';
        requestClose(sheet);
        // si el panel no se cerró (no tenía cómo), vuelve a su sitio
        setTimeout(() => {
          if (sheet.isConnected && sheet.getAttribute('data-state') !== 'closed') {
            sheet.style.visibility = '';
            sheet.style.transform = '';
          }
        }, 650);
      }, 180);
      import('@/native/nativeApis').then((m) => m.triggerHaptic?.('light')).catch(() => {});
    } else {
      sheet.style.transform = '';
    }
    setTimeout(() => { if (sheet.isConnected) { sheet.style.willChange = ''; if (!close) sheet.style.transition = ''; } }, 260);
  };

  document.addEventListener('touchstart', start, { passive: true, capture: true });
  document.addEventListener('touchmove', move, { passive: false, capture: true });
  document.addEventListener('touchend', end, { capture: true });
  document.addEventListener('touchcancel', end, { capture: true });
}
