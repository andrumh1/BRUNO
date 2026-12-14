import React from "react";
import ReactDOM from "react-dom/client";
import "@/index.css";
import "@/accents.css";
import App from "@/App";
import { setupHttp } from "@/lib/httpSetup";
import { setupPerfTelemetry } from "@/lib/perfTelemetry";
import { resolveLanguageBeforeRender } from "@/contexts/LanguageContext";

if (process.env.REACT_APP_DEMO === "1") require("@/demo/mockBackend").installMockBackend();
setupHttp();
setupPerfTelemetry();
require("@/lib/sounds").installSoundHooks();
require("@/lib/swipeDismiss").installSwipeDismiss(); // cerrar paneles deslizando hacia abajo, en toda la app
// SW desde el inicio (PWA: BRUNO como destino de compartir aunque aún no se hayan activado las notificaciones).
if (process.env.REACT_APP_DEMO !== "1" && "serviceWorker" in navigator && window.location.protocol === "https:") {
  // Tras publicar una versión nueva: el SW nuevo toma el control → recargamos una vez para no quedarnos con pantallas viejas en memoria.
  let swReloaded = false;
  const hadController = !!navigator.serviceWorker.controller; // primera visita: no recargar
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (swReloaded || !hadController || !navigator.serviceWorker.controller) return;
    swReloaded = true;
    window.location.reload();
  });
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).then((reg) => {
    const check = () => reg.update().catch(() => {});
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") check(); });
    setInterval(check, 15 * 60 * 1000);
  }).catch(() => {}));
}

// Idioma resuelto antes de pintar (país real en modo automático) → sin pantalla en español que luego salta a inglés.
resolveLanguageBeforeRender().finally(() => {
  const root = ReactDOM.createRoot(document.getElementById("root"));
  root.render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
});
