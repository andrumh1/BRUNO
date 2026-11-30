import React from "react";
import axios from "axios";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t as __t } from "@/contexts/LanguageContext";
import { getToken } from "@/lib/session";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

/** Límite de error del editor: si una sección falla, aviso + «Reintentar» DENTRO del editor; el estado del formulario (hook de la
 *  página) no se pierde. Registra tarjeta, paso y última acción para diagnóstico. */
export class EditorErrorBoundary extends React.Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error, info) {
    const ctx = this.props.getContext?.() || {};
    try {
      const token = getToken();
      axios.post(`${API}/client-errors`, { scope: `card_editor:${this.props.scope || "editor"}`, message: String(error?.message || error).slice(0, 500), stack: `${error?.stack || ""}\n${info?.componentStack || ""}`.slice(0, 4000),
        card_id: ctx.cardId || null, step: ctx.step || null, action: ctx.action || window.__brunoLastAction || null, url: window.location.href }, token ? { headers: { Authorization: `Bearer ${token}` } } : undefined).catch(() => {});
    } catch { /* el registro nunca debe romper el editor */ }
  }
  retry = () => { this.setState({ error: null }); this.props.onRetry?.(); };
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className={`rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm ${this.props.className || ""}`} role="alert" data-testid={`editor-error-${this.props.scope || "editor"}`}>
        <div className="flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="font-semibold">{__t("Esta sección tuvo un problema")}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{__t("Tu información sigue aquí y el borrador se conserva. Pulsa Reintentar para volver a mostrarla.")}</p>
            <Button size="sm" variant="outline" className="mt-2 rounded-full h-8" onClick={this.retry} data-testid={`editor-error-retry-${this.props.scope || "editor"}`}><RotateCcw className="w-3.5 h-3.5 mr-1" />{__t("Reintentar")}</Button>
          </div>
        </div>
      </div>
    );
  }
}

export default EditorErrorBoundary;
