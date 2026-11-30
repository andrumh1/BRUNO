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

// Idioma resuelto antes de pintar (país real en modo automático) → sin pantalla en español que luego salta a inglés.
resolveLanguageBeforeRender().finally(() => {
  const root = ReactDOM.createRoot(document.getElementById("root"));
  root.render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
});
