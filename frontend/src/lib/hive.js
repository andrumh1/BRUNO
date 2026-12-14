// HIVE (hivemsn.com) dentro de BRUNO: icono oficial + accesos directos con la sesión viajando sola.
//
// Icono oficial: `public/brand/hive-icon.png` es el archivo del dueño TAL CUAL («hive ICONO.png», 1671×941, fondo transparente);
// `hive-icon-512.png` / `hive-icon-128.png` son el mismo icono recortado a sus bordes y reescalado (sin redibujar) para botones.
export const HIVE_URL = "https://hivemsn.com";
export const HIVE_LOGO = "/brand/hive-icon-128.png";
export const HIVE_LOGO_LG = "/brand/hive-icon-512.png";
export const HIVE_LOGO_ORIGINAL = "/brand/hive-icon.png";

// Cómo viaja la sesión: BRUNO pide a HIVE su URL de autorización (POST hivemsn.com/api/auth/bruno/start, CORS abierto a
// brunocard.com) y abre esa URL en la pestaña nueva. Es el flujo OIDC normal de HIVE: BRUNO reconoce al usuario activo y aprueba
// solo (consentimiento únicamente la primera vez) → HIVE recibe el code en /auth/callback y aterriza ya logueado con ese @usuario.
// Entrar desde BRUNO siempre manda al usuario activo en BRUNO (si HIVE tenía otro usuario, se sustituye); si no hay sesión en
// BRUNO, BRUNO pide iniciar sesión y continúa el flujo. Si HIVE no responde, se abre su pantalla de login como respaldo.
//
// Contrato de aterrizaje (lo envía BRUNO desde ya; HIVE lo honra cuando lo implemente — hoy lo ignora y aterriza en su bandeja):
//   body.return_to   ruta relativa dentro de HIVE a la que volver tras el callback (p. ej. "/").
//   body.open_handle "@usuario" cuyo hilo debe abrirse al aterrizar (HIVE ya soporta localStorage.hive_open_handle en su bandeja).
const cleanHandle = (h) => String(h || "").replace(/^@/, "").trim().toLowerCase().replace(/[^a-z0-9_.]/g, "");

export async function hiveAuthorizeUrl({ returnTo = "/", openHandle = null, openChatId = null, openAction = null } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  const body = { mode: "redirect", return_to: returnTo };
  const h = cleanHandle(openHandle);
  if (h) body.open_handle = `@${h}`;
  if (openChatId) body.open_chat_id = String(openChatId);       // hilo sincronizado exacto (mismo id en BRUNO y HIVE)
  if (openAction) body.open_action = String(openAction);        // video | call | voice | stickers | mail | octo | bcard | attach
  try {
    const r = await fetch(`${HIVE_URL}/api/auth/bruno/start`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: ctrl.signal });
    if (!r.ok) throw new Error(`hive start ${r.status}`);
    const data = await r.json();
    if (!data?.authorize_url) throw new Error("hive start: sin authorize_url");
    return data.authorize_url;
  } finally { clearTimeout(timer); }
}

// Reserva la pestaña DURANTE el gesto del usuario (evita el bloqueador de popups). window.open con «noopener» devuelve null por
// especificación, así que se abre sin esa feature y se anula el opener a mano.
export function reserveHiveTab() {
  const win = window.open("", "_blank");
  if (win) win.opener = null;
  return win;
}

export function sendToHiveTab(win, url) {
  if (win && !win.closed) win.location.href = url; else window.location.assign(url);
}

// Acceso directo genérico (barra, perfil, lista de chats): HIVE logueado con el usuario activo de BRUNO.
export async function openHiveApp() {
  const win = reserveHiveTab();
  try {
    sendToHiveTab(win, await hiveAuthorizeUrl());
  } catch {
    sendToHiveTab(win, `${HIVE_URL}/login`);
  }
}

// «Escribir en HIVE» a un @usuario: HIVE logueado y, cuando HIVE honre el contrato, con ese hilo abierto.
export async function openHiveChatWith(handle) {
  const win = reserveHiveTab();
  const h = cleanHandle(handle);
  try {
    sendToHiveTab(win, await hiveAuthorizeUrl({ returnTo: "/", openHandle: h }));
  } catch {
    sendToHiveTab(win, h ? `${HIVE_URL}/u/${h}` : `${HIVE_URL}/login`);
  }
}


// Funciones que viven completas en HIVE (las «mejores opciones»); los chats mini de BRUNO las abren en HIVE con la misma conversación.
export const HIVE_ACTIONS = ["open", "video", "call", "voice", "stickers", "mail", "octo", "bcard", "attach"];

// Abre en HIVE la MISMA conversación de BRUNO (si ya está sincronizada) o la bandeja con el @contacto, y opcionalmente una acción.
export async function openHiveThread({ chatId, token, action = null, api }) {
  const win = reserveHiveTab();
  let link = null;
  try {
    const r = await fetch(`${api}/ovc/hive/link?chat_id=${encodeURIComponent(chatId)}${action ? `&action=${encodeURIComponent(action)}` : ""}`, { headers: { Authorization: `Bearer ${token}` } });
    if (r.ok) link = await r.json();
  } catch { /* sin red: igual abrimos HIVE */ }
  try {
    sendToHiveTab(win, await hiveAuthorizeUrl({ returnTo: link?.return_to || "/", openHandle: link?.handle, openChatId: link?.mode === "conversation" ? chatId : null, openAction: action && action !== "open" ? action : null }));
  } catch {
    sendToHiveTab(win, link?.url || `${HIVE_URL}/chat`);
  }
  return link;
}
