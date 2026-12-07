/* Sign in with Apple.
 * iOS nativo: framework de Apple vía @capacitor-community/apple-sign-in (identityToken + nonce).
 * Web: SDK de Apple (appleid.auth) con el Services ID y la URL de retorno registradas en Apple Developer (popup).
 * El backend verifica el identity token contra las claves públicas de Apple y aplica las reglas de identidad
 * (apple_sub → entra; correo real ya registrado → vincular tras iniciar sesión; relay/nuevo → cuenta nueva que elige su @). */
import axios from "axios";
import { isNative, isIOS } from "@/native/capacitor";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const PENDING_LINK_KEY = "bruno_apple_link_pending";
const APPLE_JS = "https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/es_ES/appleid.auth.js";

export const APPLE_ERRORS = {
  cancelled: "Cancelaste el inicio de sesión con Apple.",
  unavailable: "Apple no está disponible en este dispositivo o navegador.",
  no_token: "Apple no devolvió un token de identidad. Inténtalo de nuevo.",
  network: "No se pudo conectar con BRUNO. Revisa tu internet e inténtalo de nuevo.",
};

let configCache = null;
export async function appleConfig() {
  if (configCache) return configCache;
  const r = await axios.get(`${API}/auth/apple/config`, { __skipAuthRetry: true, timeout: 8000 });
  configCache = r.data || {};
  return configCache;
}

// ¿Se muestra el botón? iOS nativo siempre que el backend tenga el bundle; web solo con Services ID + URL de retorno configurados.
export async function appleAvailable() {
  try {
    const c = await appleConfig();
    if (isNative()) return isIOS() && Boolean(c.native_enabled);
    return Boolean(c.web_enabled);
  } catch { return false; }
}

function loadAppleJs() {
  if (window.AppleID?.auth) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = APPLE_JS; s.async = true;
    s.onload = () => resolve(); s.onerror = () => reject(new Error("apple_js_failed"));
    document.head.appendChild(s);
  });
}

async function nativeAuthorize(nonce, clientId) {
  const { SignInWithApple } = await import("@capacitor-community/apple-sign-in");
  const res = await SignInWithApple.authorize({ clientId, redirectURI: "", scopes: "email name", nonce });
  const r = res?.response || {};
  if (!r.identityToken) throw new Error("no_token");
  return { id_token: r.identityToken, authorization_code: r.authorizationCode || null, given_name: r.givenName || null, family_name: r.familyName || null };
}

async function webAuthorize(nonce, state, cfg) {
  await loadAppleJs();
  window.AppleID.auth.init({ clientId: cfg.web_client_id, scope: "name email", redirectURI: `${window.location.origin}${cfg.web_callback_path || "/auth/apple/callback"}`, state, nonce, usePopup: true });
  const data = await window.AppleID.auth.signIn();
  const a = data?.authorization || {};
  if (!a.id_token) throw new Error("no_token");
  if (a.state !== state) throw new Error("bad_state");
  return { id_token: a.id_token, authorization_code: a.code || null, given_name: data.user?.name?.firstName || null, family_name: data.user?.name?.lastName || null };
}

/** Flujo completo. Devuelve la respuesta del backend: {status:"ok", user, access_token, refresh_token?} o {status:"link_required", ...}. */
export async function signInWithApple() {
  const platform = isNative() && isIOS() ? "ios" : "web";
  const cfg = await appleConfig();
  const ch = (await axios.post(`${API}/auth/apple/challenge`, { platform }, { __skipAuthRetry: true })).data;
  let cred;
  try {
    cred = platform === "ios" ? await nativeAuthorize(ch.nonce, cfg.native_client_id) : await webAuthorize(ch.nonce, ch.state, cfg);
  } catch (e) {
    const msg = String(e?.message || e?.code || e || "").toLowerCase();
    if (msg.includes("cancel") || msg.includes("1001") || msg.includes("popup_closed")) throw new Error("cancelled");
    throw e;
  }
  const r = await axios.post(`${API}/auth/apple/login`, { ...cred, nonce: ch.nonce, state: ch.state, platform }, { withCredentials: true, __skipAuthRetry: true, timeout: 20000 });
  if (r.data?.status === "link_required") sessionStorage.setItem(PENDING_LINK_KEY, JSON.stringify({ token: r.data.link_token, existing: r.data.existing, at: Date.now() }));
  return r.data;
}

export function pendingAppleLink() {
  try {
    const p = JSON.parse(sessionStorage.getItem(PENDING_LINK_KEY) || "null");
    if (!p || Date.now() - p.at > 10 * 60 * 1000) { sessionStorage.removeItem(PENDING_LINK_KEY); return null; }
    return p;
  } catch { return null; }
}

export function clearPendingAppleLink() { sessionStorage.removeItem(PENDING_LINK_KEY); }

/** Tras iniciar sesión en la cuenta existente: vincula Apple. Devuelve {ok} | null si no había nada pendiente. */
export async function completePendingAppleLink(accessToken) {
  const p = pendingAppleLink();
  if (!p) return null;
  try {
    const r = await axios.post(`${API}/auth/apple/link`, { link_token: p.token }, { headers: { Authorization: `Bearer ${accessToken}` }, withCredentials: true });
    clearPendingAppleLink();
    window.dispatchEvent(new CustomEvent("bruno:apple-linked", { detail: r.data }));
    return r.data;
  } catch (e) {
    clearPendingAppleLink();
    window.dispatchEvent(new CustomEvent("bruno:apple-link-failed", { detail: e?.response?.data?.detail || e.message }));
    return { ok: false, error: e?.response?.data?.detail || e.message };
  }
}

export function describeAppleError(e) {
  const code = String(e?.message || "");
  if (APPLE_ERRORS[code]) return APPLE_ERRORS[code];
  const d = e?.response?.data?.detail;
  if (typeof d === "string") return d;
  if (Array.isArray(d)) return d.map((x) => x?.msg || JSON.stringify(x)).join(" ");
  if (!e?.response && e?.request) return APPLE_ERRORS.network;
  return "No se pudo completar el inicio de sesión con Apple.";
}
