/* Sesión BRUNO (única fuente de verdad fuera de React):
 *  - access token corto (en memoria; en nativo también cifrado en Keychain/Keystore para arrancar sin red),
 *  - refresh token rotatorio (web: cookie httpOnly que el navegador envía solo a /api/auth; nativo: Keychain/Keystore),
 *  - renovación única en vuelo con reintentos ante fallos de red; solo un 401/403 real cierra la sesión. */
import axios from "axios";
import { secureStorage } from "@/utils/secureStorage";
import { isNative } from "@/native/capacitor";
import { dropAccountToken, syncAccountToken } from "@/lib/rememberedAccounts";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const USER_KEY = "user";
const ACCESS_KEY = "token";
const REFRESH_KEY = "refresh";
export const SESSION_PERSISTENT_KEY = "bruno_session_persistent";

const native = () => { try { return isNative(); } catch { return false; } };
const state = { user: null, token: null, refreshToken: null, tokenAt: 0, expiresIn: 0 };
const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn({ user: state.user, token: state.token }));

export const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const getToken = () => state.token;
export const getUser = () => state.user;
export const hasSession = () => !!(state.user || state.token || state.refreshToken);
export const decodeExp = (jwt) => { try { return (JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).exp || 0) * 1000; } catch { return 0; } };
/** Milisegundos hasta que caduque el access token, medidos con el reloj LOCAL desde que se recibió (expires_in del servidor):
 *  un reloj del dispositivo adelantado o atrasado nunca provoca renovaciones en bucle. */
export const tokenRemainingMs = () => {
  if (!state.token) return 0;
  if (state.tokenAt && state.expiresIn) return state.tokenAt + state.expiresIn * 1000 - Date.now();
  return decodeExp(state.token) - Date.now();
};
export const expiresWithin = (ms) => tokenRemainingMs() < ms;

/* Coordinación entre pestañas (misma cuenta, misma cookie de refresh): una sola renovación a la vez (Web Locks) y el access token
 * recién emitido se comparte por BroadcastChannel, así dos pestañas nunca rotan el mismo refresh token en paralelo. */
const LAST_REFRESH_KEY = "bruno_session_refreshed_at";
let channel = null;
try { channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("bruno-session") : null; } catch { channel = null; }
let lastShared = null;
if (channel) {
  channel.onmessage = (ev) => {
    const m = ev.data || {};
    if (m.type !== "refreshed" || !m.access_token) return;
    lastShared = { ...m, receivedAt: Date.now() };
    if (state.user && m.user?.id === state.user.id) { state.token = m.access_token; state.tokenAt = Date.now(); state.expiresIn = m.expires_in || state.expiresIn; emit(); }
  };
}
const withTabLock = async (fn) => {
  if (typeof navigator !== "undefined" && navigator.locks?.request) return navigator.locks.request("bruno-session-refresh", fn);
  return fn();
};

/** Carga lo guardado en el dispositivo al arrancar (usuario en caché; tokens solo en nativo). */
export async function loadStored() {
  const legacy = localStorage.getItem("bruno_token");
  if (legacy) { if (native()) await secureStorage.setItem(ACCESS_KEY, legacy); localStorage.removeItem("bruno_token"); localStorage.removeItem("bruno_user"); }
  const [user, token, refresh] = await Promise.all([secureStorage.getItem(USER_KEY), secureStorage.getItem(ACCESS_KEY), native() ? secureStorage.getItem(REFRESH_KEY) : null]);
  try { state.user = user ? JSON.parse(user) : null; } catch { state.user = null; }
  state.refreshToken = refresh || null;
  if (native()) state.token = token || null;
  else { state.token = null; secureStorage.removeItem(ACCESS_KEY); sessionStorage.removeItem(ACCESS_KEY); } // web: nunca tokens en el navegador
  return { user: state.user, token: state.token, refreshToken: state.refreshToken };
}

export async function setSession({ user, access_token, refresh_token, expires_in } = {}) {
  const prevId = state.user?.id;
  // Misma identidad de objeto si el usuario no cambió: los efectos que dependen de `user` no se vuelven a ejecutar (ni muestran loaders) en cada renovación.
  if (user && !(state.user && JSON.stringify(state.user) === JSON.stringify(user))) state.user = user;
  const changed = (user && state.user === user) || (access_token && access_token !== state.token) || false;
  if (access_token) { state.token = access_token; state.tokenAt = Date.now(); state.expiresIn = Number(expires_in) || state.expiresIn || 3600; }
  if (refresh_token) state.refreshToken = refresh_token;
  if (user) await secureStorage.setItem(USER_KEY, JSON.stringify(user));
  if (native()) {
    if (access_token) await secureStorage.setItem(ACCESS_KEY, access_token);
    if (refresh_token) { await secureStorage.setItem(REFRESH_KEY, refresh_token); await syncAccountToken(state.user?.id, refresh_token); }
  }
  if (user && prevId && user.id !== prevId) accountChanged(prevId, user.id);
  if (changed) emit();
}

/* La cuenta activa cambió (otra pestaña inició sesión, cambio de cuenta, cierre): ningún caché en memoria o del navegador
 * puede sobrevivir al cambio. Los módulos con cachés propias escuchan `bruno:account-changed`. */
export function accountChanged(fromId, toId) {
  clearPrivateCaches();
  try { window.dispatchEvent(new CustomEvent("bruno:account-changed", { detail: { from: fromId || null, to: toId || null } })); } catch { /* ignore */ }
}

/* Cachés privadas por cuenta (borradores, outbox, preferencias de traducción): nunca sobreviven a un cambio de cuenta. */
export function clearPrivateCaches() {
  try {
    const doomed = [];
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && /^bruno_(draft_|outbox_|autotranslate_)/.test(k)) doomed.push(k); }
    doomed.forEach((k) => localStorage.removeItem(k));
  } catch { /* ignore */ }
}

export function clearSession() {
  const uid = state.user?.id;
  state.user = null; state.token = null; state.refreshToken = null; state.tokenAt = 0; state.expiresIn = 0;
  [USER_KEY, ACCESS_KEY, REFRESH_KEY].forEach((k) => secureStorage.removeItem(k));
  sessionStorage.removeItem(ACCESS_KEY); localStorage.removeItem("bruno_token"); localStorage.removeItem("bruno_user");
  dropAccountToken(uid);
  accountChanged(uid, null);
  emit();
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let inflight = null;

/** Renueva access (+ rota refresh). Nunca lanza: { ok, token, user } | { ok:false, fatal } — fatal = la sesión ya no es válida. */
/** Aviso «tu sesión fue cerrada desde otro dispositivo»: lo guarda el refresh fallido y lo muestra (una vez) la pantalla de login. */
export const SESSION_CLOSED_KEY = "bruno_session_closed_remote";
export function takeSessionClosedNotice() {
  try {
    const raw = localStorage.getItem(SESSION_CLOSED_KEY);
    if (!raw) return null;
    localStorage.removeItem(SESSION_CLOSED_KEY);
    const n = JSON.parse(raw);
    return Date.now() - (n.seen_at || 0) < 7 * 86400000 ? n : null;
  } catch { return null; }
}

export function refreshSession({ attempts = 3 } = {}) {
  if (inflight) return inflight;
  inflight = withTabLock(async () => {
    // Otra pestaña acaba de renovar (y compartió el token): se adopta sin volver a rotar el refresh token.
    if (!native() && lastShared && Date.now() - lastShared.receivedAt < 20000 && (!state.user || lastShared.user?.id === state.user.id)) {
      await setSession({ user: lastShared.user, access_token: lastShared.access_token, expires_in: lastShared.expires_in });
      return { ok: true, token: lastShared.access_token, user: lastShared.user };
    }
    for (let i = 0; i < attempts; i++) {
      try {
        let body;
        if (native()) {
          if (!state.refreshToken) return { ok: false, fatal: true, code: "no_session" };
          body = { platform: "native", refresh_token: state.refreshToken };
        } else {
          body = { platform: "web", remember: localStorage.getItem(SESSION_PERSISTENT_KEY) !== "false" };
        }
        const r = await axios.post(`${API}/auth/refresh`, body, { withCredentials: true, timeout: 15000, __skipAuthRetry: true });
        const prevId = state.user?.id;
        await setSession(r.data);
        try { localStorage.setItem(LAST_REFRESH_KEY, String(Date.now())); } catch { /* ignore */ }
        if (!native()) channel?.postMessage({ type: "refreshed", access_token: r.data.access_token, user: r.data.user, expires_in: r.data.expires_in });
        if (prevId && r.data.user?.id && r.data.user.id !== prevId && !native()) {
          // Otra pestaña cambió de cuenta: esta vista aún muestra datos de la cuenta anterior → recarga limpia.
          try { window.location.replace("/feed"); } catch { /* ignore */ }
        }
        return { ok: true, token: r.data.access_token, user: r.data.user };
      } catch (e) {
        const st = e.response?.status;
        if (st === 401 || st === 403) {
          const detail = e.response?.data?.detail;
          if (detail?.code === "session_closed_remote") { try { localStorage.setItem(SESSION_CLOSED_KEY, JSON.stringify({ ...detail, seen_at: Date.now() })); } catch { /* ignore */ } }
          return { ok: false, fatal: true, code: detail?.code };
        }
        if (i < attempts - 1) await sleep(700 * 2 ** i);
      }
    }
    return { ok: false, fatal: false };
  }).finally(() => { inflight = null; });
  return inflight;
}

export async function logoutRemote() {
  const headers = state.token ? { Authorization: `Bearer ${state.token}` } : {};
  await axios.post(`${API}/auth/logout`, { refresh_token: state.refreshToken || undefined }, { headers, withCredentials: true, timeout: 8000, __skipAuthRetry: true }).catch(() => {});
}
