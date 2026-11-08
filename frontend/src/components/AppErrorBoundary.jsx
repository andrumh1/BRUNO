/* Red de seguridad: si el render de una pantalla falla, nunca pantalla negra. Muestra logo, mensaje y Reintentar / Inicio. */
import React from "react";
import { t as __t } from "@/contexts/LanguageContext";

export default class AppErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error, info) { console.error("[BRUNO] render error", error, info?.componentStack); }
  render() {
    if (!this.state.error) return this.props.children;
    const msg = String(this.state.error?.message || this.state.error || "").slice(0, 300);
    return (
      <div role="alert" data-testid="app-error-boundary" style={{ position: "fixed", inset: 0, zIndex: 100000, background: "#FAF8F3", color: "#2B2B2B", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14, padding: 24, textAlign: "center", fontFamily: "system-ui, sans-serif" }}>
        <img src="/bruno-app-icon-192.png" alt="BRUNO" width="72" height="72" style={{ borderRadius: 18 }} onError={(e) => { e.currentTarget.style.display = "none"; }} />
        <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0 }}>{__t("Algo salió mal al cargar esta pantalla")}</h1>
        <p style={{ fontSize: 13, opacity: 0.7, margin: 0 }}>{__t("Puedes volver a intentarlo o ir al inicio.")}</p>
        {msg ? <code data-testid="app-error-detail" style={{ fontSize: 11, opacity: 0.55, maxWidth: 360, wordBreak: "break-word" }}>{msg}</code> : null}
        <div style={{ display: "flex", gap: 10, marginTop: 8 }}>
          <button type="button" onClick={() => window.location.reload()} data-testid="app-error-retry" style={{ background: "#FF6A00", color: "#fff", border: 0, borderRadius: 999, padding: "10px 20px", fontWeight: 600 }}>{__t("Reintentar")}</button>
          <button type="button" onClick={() => { window.location.href = "/"; }} data-testid="app-error-home" style={{ background: "#474747", color: "#fff", border: 0, borderRadius: 999, padding: "10px 20px", fontWeight: 600 }}>{__t("Volver al inicio")}</button>
        </div>
      </div>
    );
  }
}
