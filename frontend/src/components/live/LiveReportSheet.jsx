/* Formulario de reporte de un live: motivo + detalle, envío a /reports y cierre fácil. */
import React, { useState } from "react";
import axios from "axios";
import { Flag, Loader2, X } from "lucide-react";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";

const API = process.env.REACT_APP_BACKEND_URL + "/api";
const REASONS = [["spam", "Spam o publicidad engañosa"], ["harassment", "Acoso o incitación al odio"], ["inappropriate", "Contenido sexual o inapropiado"], ["violence", "Violencia o actividades peligrosas"], ["minor", "Menor de edad en riesgo"], ["other", "Otro motivo"]];

export default function LiveReportSheet({ liveId, contentType = "live", token, onClose }) {
  const [reason, setReason] = useState("");
  const [detail, setDetail] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!reason) return brunoToast.error(__t("Elige un motivo"));
    setBusy(true);
    try {
      const label = REASONS.find((r) => r[0] === reason)?.[1] || reason;
      await axios.post(`${API}/reports`, { content_type: contentType, content_id: liveId, reason: `${label}${detail.trim() ? ` · ${detail.trim().slice(0, 300)}` : ""}` }, { headers: { Authorization: `Bearer ${token}` } });
      brunoToast.success(__t("Reporte enviado. Gracias por ayudar a cuidar BRUNO"));
      onClose();
    } catch (e) { brunoToast.error(e?.response?.data?.detail || __t("No se pudo enviar el reporte")); }
    finally { setBusy(false); }
  };
  return (
    <div className="fixed inset-0 z-[120] bg-black/60 flex items-end sm:items-center justify-center" onClick={onClose} role="dialog" aria-modal="true" data-testid="live-report-sheet">
      <div className="w-full sm:max-w-md bg-background text-foreground rounded-t-[28px] sm:rounded-[28px] p-5 space-y-3" onClick={(e) => e.stopPropagation()} style={{ paddingBottom: "calc(var(--safe-bottom, 0px) + 20px)" }}>
        <div className="flex items-center gap-2">
          <Flag className="w-5 h-5 text-destructive" />
          <h2 className="font-bold text-base flex-1" data-testid="live-report-title">{__t("Reportar este live")}</h2>
          <button onClick={onClose} className="w-9 h-9 rounded-full bg-foreground/[0.06] grid place-items-center" aria-label={__t("Cerrar")} data-testid="live-report-close"><X className="w-4 h-4" /></button>
        </div>
        <p className="text-xs text-muted-foreground">{__t("Tu reporte es anónimo. El equipo de BRUNO lo revisará.")}</p>
        <div className="space-y-1.5" role="radiogroup" data-testid="live-report-reasons">
          {REASONS.map(([id, label]) => (
            <label key={id} className={`flex items-center gap-3 rounded-2xl border px-3 h-11 cursor-pointer ${reason === id ? "border-primary bg-primary/5" : "border-border/50"}`} data-testid={`live-report-reason-${id}`}>
              <input type="radio" name="live-report-reason" value={id} checked={reason === id} onChange={() => setReason(id)} className="accent-primary" />
              <span className="text-sm">{__t(label)}</span>
            </label>
          ))}
        </div>
        <textarea value={detail} onChange={(e) => setDetail(e.target.value)} rows={2} maxLength={300} placeholder={__t("Detalles (opcional)")} className="w-full rounded-2xl bg-foreground/[0.05] px-3 py-2 text-sm outline-none" data-testid="live-report-detail" />
        <div className="flex gap-2">
          <button onClick={onClose} className="flex-1 h-11 rounded-full bg-foreground/[0.06] text-sm font-semibold" data-testid="live-report-cancel">{__t("Cancelar")}</button>
          <button onClick={submit} disabled={busy || !reason} className="flex-1 h-11 rounded-full bg-destructive text-white text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50" data-testid="live-report-submit">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Flag className="w-4 h-4" />}{__t("Enviar reporte")}</button>
        </div>
      </div>
    </div>
  );
}
