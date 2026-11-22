/* Sesiones activas (web + nativo, por familia de refresh) con revocación individual + últimos accesos (auditoría). */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { Loader2, Monitor, Smartphone, LogOut, History, CheckCircle2, XCircle } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const ago = (iso) => { const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000)); return m < 1 ? __t("ahora") : m < 60 ? `${m} min` : m < 1440 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} d`; };

export default function SessionsPanel() {
  const { token } = useAuth();
  const H = { headers: { Authorization: `Bearer ${token}` } };
  const [data, setData] = useState(null);
  const [history, setHistory] = useState([]);
  const [busy, setBusy] = useState(null);

  const load = () => Promise.all([axios.get(`${API}/auth/sessions`, H), axios.get(`${API}/auth/login-history?limit=8`, H)])
    .then(([s, h]) => { setData(s.data.sessions || []); setHistory(h.data.items || []); }).catch(() => { setData([]); });
  useEffect(() => { if (token) load(); }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  const revoke = async (s) => {
    setBusy(s.key || s.family_id);
    try {
      if (s.family_ids && s.family_ids.length > 1) await axios.post(`${API}/auth/sessions/revoke-group`, { family_ids: s.family_ids }, H);
      else await axios.delete(`${API}/auth/sessions/${s.family_id}`, H);
      brunoToast.success(s.sessions > 1 ? `${__t("Sesiones cerradas en ese dispositivo")}: ${s.sessions}` : __t("Sesión cerrada")); await load();
    }
    catch { brunoToast.error(__t("No se pudo cerrar la sesión")); }
    finally { setBusy(null); }
  };

  const revokeOthers = async () => {
    setBusy("__others__");
    try {
      const r = await axios.post(`${API}/auth/sessions/revoke-others`, {}, H);
      brunoToast.success(`${__t("Sesiones cerradas en los demás dispositivos")}: ${r.data.revoked}`);
      await load();
    } catch { brunoToast.error(__t("No se pudo cerrar las otras sesiones")); }
    finally { setBusy(null); }
  };

  if (data === null) return <div className="grid place-items-center py-6"><Loader2 className="w-5 h-5 animate-spin text-orange-500" /></div>;
  return (
    <div className="space-y-4" data-testid="sessions-panel">
      <div className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <p className="text-xs font-bold text-muted-foreground uppercase tracking-wide">{__t("Sesiones activas")} ({data.length})</p>
          {data.length > 1 && (
            <button onClick={revokeOthers} disabled={busy === "__others__"} className="inline-flex items-center gap-1 text-xs font-semibold rounded-full px-2.5 py-1.5 bg-red-50 text-red-600 hover:bg-red-100 dark:bg-red-500/10 dark:text-red-300" data-testid="sessions-revoke-others">
              {busy === "__others__" ? <Loader2 className="h-3 w-3 animate-spin" /> : <LogOut className="h-3 w-3" />} {__t("Cerrar las demás")}
            </button>
          )}
        </div>
        {data.length === 0 && <p className="text-xs text-muted-foreground px-1">{__t("No hay sesiones persistentes (inicia sesión con «Mantener sesión» para verlas aquí).")}</p>}
        {data.map((s) => {
          const Icon = s.platform === "native" || s.platform === "mobile" || /iphone|android|ipad|móvil|movil/i.test(s.device || "") ? Smartphone : Monitor;
          const id = s.key || s.family_id;
          return (
            <div key={id} className="flex items-center gap-3 rounded-2xl border border-border/60 bg-card px-3 py-2.5" data-testid={`session-${s.family_id}`}>
              <div className="grid place-items-center h-9 w-9 rounded-full bg-muted"><Icon className="h-4 w-4 text-muted-foreground" /></div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold truncate">{s.device} {s.current && <span className="ml-1 text-[10px] font-bold uppercase text-orange-500 bg-orange-500/15 rounded-full px-1.5 py-0.5">{__t("Actual")}</span>}</p>
                <p className="text-[11px] text-muted-foreground truncate">{s.ip || "—"} · {__t("último uso")} {ago(s.last_used_at)}</p>
                {s.sessions > 1 && <p className="text-[10px] font-semibold text-muted-foreground" data-testid={`session-count-${s.family_id}`}>{s.sessions} {__t("sesiones abiertas en este dispositivo")}</p>}
              </div>
              {!s.current && (
                <button onClick={() => revoke(s)} disabled={busy === id} className="inline-flex items-center gap-1 text-xs font-semibold rounded-full px-2.5 py-1.5 bg-red-50 text-red-600 hover:bg-red-100 dark:bg-red-500/10 dark:text-red-300" data-testid={`session-revoke-${s.family_id}`}>
                  {busy === id ? <Loader2 className="h-3 w-3 animate-spin" /> : <LogOut className="h-3 w-3" />} {__t("Cerrar")}
                </button>
              )}
            </div>
          );
        })}
      </div>
      <div className="space-y-2" data-testid="login-history">
        <p className="text-xs font-bold text-muted-foreground uppercase tracking-wide px-1 inline-flex items-center gap-1"><History className="h-3 w-3" /> {__t("Últimos accesos")}</p>
        {history.length === 0 && <p className="text-xs text-muted-foreground px-1">{__t("Sin registros todavía.")}</p>}
        {history.map((h) => (
          <div key={h.id} className="flex items-center gap-2 text-xs px-1" data-testid={`login-audit-${h.id}`}>
            {h.success ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" /> : <XCircle className="h-3.5 w-3.5 text-red-500 shrink-0" />}
            <span className="font-medium">{h.method}</span>
            <span className="text-muted-foreground truncate">{h.ip || "—"} · {ago(h.created_at)}{h.reason && !h.success ? ` · ${h.reason}` : ""}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
