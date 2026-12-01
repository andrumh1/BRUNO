/* Ajustes del historial privado de reproducción (Reels): retención 3/6 días, apagar, borrar. */
import React, { useState } from "react";
import axios from "axios";
import { Loader2, Trash2 } from "lucide-react";
import { brunoToast as toast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function WatchHistorySettings({ token, prefs, savePrefs }) {
  const wh = { enabled: true, retention_days: 3, ...(prefs?.watch_history || {}) };
  const [clearing, setClearing] = useState(false);
  const save = (patch) => savePrefs({ watch_history: { ...wh, ...patch } });
  const clear = async () => {
    setClearing(true);
    try {
      await axios.delete(`${API}/posts/history/videos`, { headers: { Authorization: `Bearer ${token}` } });
      window.dispatchEvent(new Event("bruno:watch-history-changed"));
      toast.success(__t("Historial borrado"));
    } catch { toast.error(__t("No se pudo borrar el historial")); }
    finally { setClearing(false); }
  };
  return (
    <div className="py-3 space-y-3" data-testid="watch-history-settings">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm">{__t("Historial de reproducción")}</p>
          <p className="text-[11px] text-muted-foreground">{__t("Privado: solo tú lo ves. Un video entra cuando lo reproduces de verdad (más del 75 %) y alimenta «Continuar viendo».")}</p>
        </div>
        <button type="button" onClick={() => save({ enabled: !wh.enabled })} className={`relative shrink-0 w-11 h-6 rounded-full transition-colors ${wh.enabled ? "bg-primary" : "bg-muted"}`} role="switch" aria-checked={wh.enabled} data-testid="watch-history-toggle">
          <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${wh.enabled ? "translate-x-5" : ""}`} />
        </button>
      </div>
      {wh.enabled && (
        <div>
          <span className="text-xs text-muted-foreground block mb-2">{__t("Borrar automáticamente después de")}</span>
          <div className="flex gap-2">
            {[3, 6].map((d) => (
              <button key={d} type="button" onClick={() => save({ retention_days: d })} className={`flex-1 py-2 rounded-xl text-xs font-medium transition-all ${wh.retention_days === d ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`} data-testid={`watch-history-days-${d}`} aria-pressed={wh.retention_days === d}>
                {d} {__t("días")}
              </button>
            ))}
          </div>
        </div>
      )}
      <button type="button" onClick={clear} disabled={clearing} className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full bg-muted text-xs font-semibold text-foreground disabled:opacity-60" data-testid="watch-history-clear">
        {clearing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />} {__t("Borrar historial ahora")}
      </button>
    </div>
  );
}
