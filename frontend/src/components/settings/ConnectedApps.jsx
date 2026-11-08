/* Configuración › Apps conectadas (SSO del OVC Universe) */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link2, LogOut, Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { brunoToast as toast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";

const API = process.env.REACT_APP_BACKEND_URL + "/api";

export default function ConnectedApps({ token }) {
  const [apps, setApps] = useState(null);
  const [busy, setBusy] = useState(null);
  const auth = { headers: { Authorization: `Bearer ${token}` } };

  const load = async () => {
    try { const { data } = await axios.get(`${API}/sso/connected-apps`, auth); setApps(data.apps || []); }
    catch { setApps([]); }
  };
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const revoke = async (clientId) => {
    setBusy(clientId);
    try { await axios.delete(`${API}/sso/connected-apps/${clientId}`, auth); toast.success(__t("Acceso revocado")); await load(); }
    catch { toast.error(__t("No se pudo revocar el acceso")); }
    finally { setBusy(null); }
  };
  const logoutAll = async () => {
    setBusy("all");
    try { const { data } = await axios.post(`${API}/sso/connected-apps/logout-all`, {}, auth); toast.success(`${__t("Sesiones cerradas")}: ${data.sessions_closed}`); await load(); }
    catch { toast.error(__t("No se pudo cerrar sesión en las apps")); }
    finally { setBusy(null); }
  };

  if (apps === null) return <div className="py-8 flex justify-center text-muted-foreground"><Loader2 className="w-5 h-5 animate-spin" /></div>;
  return (
    <div className="space-y-4" data-testid="connected-apps">
      <p className="text-sm text-muted-foreground">{__t("Apps del universo OVC que entran con tu cuenta de BRUNO. Puedes revocar el acceso cuando quieras.")}</p>
      {apps.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground" data-testid="connected-apps-empty">
          <Link2 className="w-6 h-6 mx-auto mb-2 opacity-60" />{__t("Todavía no has conectado ninguna app.")}
        </div>
      ) : (
        <ul className="divide-y">
          {apps.map((a) => (
            <li key={a.client_id} className="py-3 flex items-start gap-3" data-testid={`connected-app-${a.client_id}`}>
              <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary grid place-items-center shrink-0">
                {a.logo_url ? <img src={a.logo_url} alt="" className="w-8 h-8 rounded-lg object-cover" /> : <ShieldCheck className="w-5 h-5" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{a.name}</p>
                <p className="text-xs text-muted-foreground">{a.scopes.map((s) => __t(s.label)).join(" · ")}</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {a.active_sessions > 0 ? `${a.active_sessions} ${__t("sesión activa")}` : __t("Sin sesión activa")}
                  {a.last_used_at ? ` · ${__t("Último uso")}: ${new Date(a.last_used_at).toLocaleDateString()}` : ""}
                </p>
              </div>
              <Button size="sm" variant="outline" className="rounded-full" disabled={busy === a.client_id} onClick={() => revoke(a.client_id)} data-testid={`connected-app-revoke-${a.client_id}`}>
                {busy === a.client_id ? <Loader2 className="w-4 h-4 animate-spin" /> : __t("Revocar")}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {apps.length > 0 && (
        <Button variant="ghost" className="w-full rounded-full text-destructive" disabled={busy === "all"} onClick={logoutAll} data-testid="connected-apps-logout-all">
          <LogOut className="w-4 h-4 mr-2" />{__t("Cerrar sesión en todas las apps")}
        </Button>
      )}
    </div>
  );
}
