/* Red de seguridad: si el render de una pantalla falla, nunca pantalla negra. Muestra logo, mensaje y Reintentar / Inicio. */
import React from "react";
import { t as __t } from "@/contexts/LanguageContext";

export default class AppErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { error: null }; this.lastRetry = 0; }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidMount() {
    // al cambiar de pantalla la red de seguridad se limpia sola: no hace falta recargar ni volver al inicio
    this.onRoute = () => { if (this.state.error) this.setState({ error: null }); };
    window.addEventListener("bruno:route-changed", this.onRoute);
  }
  componentWillUnmount() { window.removeEventListener("bruno:route-changed", this.onRoute); }
  retry = () => {
    const now = Date.now();
    if (now - this.lastRetry < 4000) { window.location.reload(); return; } // falló otra vez seguido: recarga completa
    this.lastRetry = now;
    this.setState({ error: null });
  };
  back = () => {
    if (this.props.inner) { window.dispatchEvent(new CustomEvent("bruno:nav-back")); setTimeout(() => this.setState({ error: null }), 30); return; }
    // red externa (el router también cayó): vuelve un paso en el historial y monta de nuevo
    if (process.env.REACT_APP_DEMO === "1") { try { const st = JSON.parse(sessionStorage.getItem("bruno_demo_stack") || "[]"); st.pop(); sessionStorage.setItem("bruno_demo_stack", JSON.stringify(st.length ? st : ["/mall"])); } catch { /* ignore */ } }
    else if (window.history.length > 1) window.history.back();
    setTimeout(() => this.setState({ error: null }), 60);
  };
  componentDidCatch(error, info) { console.error("[BRUNO] render error", error, info?.componentStack); }
  render() {
    if (!this.state.error) return this.props.children;
    const msg = String(this.state.error?.message || this.state.error || "").slice(0, 300);
    return (
      <div role="alert" data-testid="app-error-boundary" style={{ position: "fixed", inset: 0, zIndex: this.props.inner ? 40 : 100000, background: "hsl(var(--background, 0 0% 100%))", color: "hsl(var(--foreground, 0 0% 20%))", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14, padding: 24, textAlign: "center", fontFamily: "system-ui, sans-serif" }}>
        <img src="/bruno-app-icon-192.png" alt="BRUNO" width="72" height="72" style={{ borderRadius: 18 }} onError={(e) => { e.currentTarget.style.display = "none"; }} />
        <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0 }}>{__t("Algo salió mal al cargar esta pantalla")}</h1>
        <p style={{ fontSize: 13, opacity: 0.7, margin: 0 }}>{__t("Puedes volver a intentarlo o ir al inicio.")}</p>
        {msg ? <code data-testid="app-error-detail" style={{ fontSize: 11, opacity: 0.55, maxWidth: 360, wordBreak: "break-word" }}>{msg}</code> : null}
        <div style={{ display: "flex", gap: 10, marginTop: 8 }}>
          <button type="button" onClick={this.retry} data-testid="app-error-retry" style={{ background: "#FF7000", color: "#fff", border: 0, borderRadius: 999, padding: "10px 20px", fontWeight: 600, minHeight: 44 }}>{__t("Reintentar")}</button>
          <button type="button" onClick={this.back} data-testid="app-error-home" style={{ background: "hsl(var(--secondary, 35 64% 90%))", color: "hsl(var(--secondary-foreground, 0 0% 20%))", border: 0, borderRadius: 999, padding: "10px 20px", fontWeight: 600, minHeight: 44 }}>{__t("Volver")}</button>
        </div>
      </div>
    );
  }
}
