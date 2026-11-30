import React from "react";
import ReactDOM from "react-dom/client";
import "@/index.css";
import "@/accents.css";
import App from "@/App";
import { setupHttp } from "@/lib/httpSetup";
import { setupPerfTelemetry } from "@/lib/perfTelemetry";
import { resolveLanguageBeforeRender } from "@/contexts/LanguageContext";

setupHttp();
setupPerfTelemetry();
// SW desde el inicio (PWA: BRUNO como destino de compartir aunque aún no se hayan activado las notificaciones).
if ("serviceWorker" in navigator && window.location.protocol === "https:") {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {}));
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
