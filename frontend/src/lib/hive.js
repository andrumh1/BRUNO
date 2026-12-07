// HIVE (hivemsn.com): accesos directos desde BRUNO. HIVE inicia sesión sola vía SSO de BRUNO (silent login) cuando
// el navegador ya tiene la sesión de BRUNO, así que basta con abrir su URL en una pestaña nueva.
export const HIVE_URL = "https://hivemsn.com";
// Icono 3D de HIVE (adaptado del archivo del dueño «hive icono 3d.png»: recorte al blob, fondo transparente, 128/512 px).
export const HIVE_LOGO = "/brand/hive-icon-3d-128.png";
export const HIVE_LOGO_LG = "/brand/hive-icon-3d.png";

// Abre en pestaña nueva sin perder la pestaña de BRUNO. Nota: window.open con «noopener» devuelve null por especificación,
// así que se abre sin esa feature y se anula el opener a mano; solo si el navegador bloquea el popup se navega en la misma pestaña.
export function openHiveApp(path = "/") {
  const url = `${HIVE_URL}${path}`;
  const win = window.open(url, "_blank");
  if (win) win.opener = null; else window.location.assign(url);
  return url;
}

// Reserva la pestaña DURANTE el gesto del usuario (evita el bloqueador de popups) y la apunta al destino cuando se conoce.
export function reserveHiveTab() {
  const win = window.open("", "_blank");
  if (win) win.opener = null;
  return win;
}

export function sendToHiveTab(win, url) {
  if (win && !win.closed) win.location.href = url; else window.location.assign(url);
}
