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
export async function hiveAuthorizeUrl() {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const r = await fetch(`${HIVE_URL}/api/auth/bruno/start`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode: "redirect" }), signal: ctrl.signal });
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
