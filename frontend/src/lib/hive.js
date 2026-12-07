// HIVE (hivemsn.com): accesos directos desde BRUNO. HIVE inicia sesión sola vía SSO de BRUNO (silent login) cuando
// el navegador ya tiene la sesión de BRUNO, así que basta con abrir su URL en una pestaña nueva.
export const HIVE_URL = "https://hivemsn.com";
// Icono 3D de HIVE (adaptado del archivo del dueño «hive icono 3d.png»: recorte al blob, fondo transparente, 128/512 px).
export const HIVE_LOGO = "/brand/hive-icon-3d-128.png";
export const HIVE_LOGO_LG = "/brand/hive-icon-3d.png";

export function openHiveApp(path = "/") {
  const url = `${HIVE_URL}${path}`;
  const win = window.open(url, "_blank", "noopener,noreferrer");
  if (!win) window.location.assign(url);
  return url;
}
