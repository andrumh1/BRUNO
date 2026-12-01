/* Un solo video y un solo audio en toda la app: quien reclama la reproducción pausa a los demás.
 * También unifica «la app se fue al fondo / volvió» para web (visibilitychange/pagehide) y Capacitor (appStateChange). */
import { isNative } from "@/native/capacitor";

let activeEl = null;
let appActive = true;
const subs = new Set();

const pauseOthers = (except) => {
  try { document.querySelectorAll("video").forEach((v) => { if (v !== except && !v.paused) v.pause(); }); } catch { /* SSR */ }
};

export const playback = {
  claim(el) {
    if (!el) return;
    if (activeEl && activeEl !== el) { try { activeEl.pause(); } catch { /* ignore */ } }
    activeEl = el;
    pauseOthers(el);
  },
  isActive(el) { return activeEl === el; },
  release(el) { if (activeEl === el) activeEl = null; },
  pauseAll() { pauseOthers(null); },
  get appActive() { return appActive; },
};

export function subscribeAppState(cb) { subs.add(cb); return () => subs.delete(cb); }

const emit = (on) => {
  if (appActive === on) return;
  appActive = on;
  if (!on) playback.pauseAll();
  subs.forEach((cb) => { try { cb(on); } catch { /* ignore */ } });
};

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => emit(!document.hidden));
  window.addEventListener("pagehide", () => emit(false));
  window.addEventListener("pageshow", () => emit(!document.hidden));
  if (isNative()) import("@capacitor/app").then(({ App }) => App.addListener("appStateChange", ({ isActive }) => emit(!!isActive))).catch(() => {});
}
