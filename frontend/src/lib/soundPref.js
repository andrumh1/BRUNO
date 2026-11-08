/* Preferencia de sonido de los videos (Reels, Feed, Series): con sonido por defecto;
 * si el usuario silencia, se respeta durante la sesión. Además detecta el primer gesto del usuario
 * para desbloquear el autoplay con sonido donde el navegador/WebView lo exige. */
const KEY = "bruno_video_muted";

export const getMutedPref = () => { try { return sessionStorage.getItem(KEY) === "1"; } catch { return false; } };
export const setMutedPref = (muted) => { try { sessionStorage.setItem(KEY, muted ? "1" : "0"); } catch { /* ignore */ } };

let unlocked = false;
const subs = new Set();
export const isSoundUnlocked = () => unlocked;
export const onSoundUnlock = (fn) => { subs.add(fn); return () => subs.delete(fn); };

if (typeof window !== "undefined") {
  const EVENTS = ["pointerdown", "touchend", "keydown"];
  const unlock = () => {
    if (unlocked) return;
    unlocked = true;
    subs.forEach((fn) => { try { fn(); } catch { /* ignore */ } });
    EVENTS.forEach((e) => window.removeEventListener(e, unlock, true));
  };
  EVENTS.forEach((e) => window.addEventListener(e, unlock, true));
}
