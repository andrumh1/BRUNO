// Reglas de compra según dónde corre BRUNO.
// Google Play exige su propio sistema de cobro para vender contenido digital dentro de una app instalada desde Play.
// Mientras eso no esté conectado, en la app nativa los productos digitales se ven pero no se compran;
// en la web (brunocard.com) se compran normal. Los productos físicos se compran en todos lados.
// REACT_APP_DIGITAL_IN_APP=1 lo habilita en la app (solo cuando el cobro de Play o un programa permitido esté listo).
import { Capacitor } from "@capacitor/core";

export function canBuyDigitalHere() {
  if (process.env.REACT_APP_DIGITAL_IN_APP === "1") return true;
  try { return !Capacitor.isNativePlatform(); } catch { return true; }
}
