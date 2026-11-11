/* Equipo BRUNO → Apps cliente OVC (SSO): registro administrable (nombre, redirect URIs exactas, scopes, activo). */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { Loader2, KeyRound, Save, Power } from "lucide-react";
import { Button } from "@/components/ui/button";
import { brunoToast } from "@/components/bruno/BrunoToast";
import BrunoLoginButton from "@/components/brand/BrunoLoginButton";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const ALL_SCOPES = ["openid", "profile", "email", "phone", "handle", "chat:read", "chat:write", "ai:read", "offline_access"];
const PENDING = { deal: ["Callback exacta (https://…/auth/callback) de Live y de Preview", "URL de logout (post_logout_redirect_uri)", "Secreto de cliente → SSO_DEAL_CLIENT_SECRET (Secrets)", "Logo (URL) y página de inicio"],
                  meow: ["Callback exacta (https://…/auth/callback) de Live y de Preview", "URL de logout (post_logout_redirect_uri)", "Secreto de cliente → SSO_MEOW_CLIENT_SECRET (Secrets)", "Logo (URL) y página de inicio"] };

function ClientRow({ c, token, onSaved }) {
  const [uris, setUris] = useState((c.redirect_uris || []).join("\n"));
  const [scopes, setScopes] = useState(c.scopes || []);
  const [busy, setBusy] = useState(false);
  const H = { headers: { Authorization: `Bearer ${token}` } };
  const save = async (extra = {}) => {
    setBusy(true);
    try {
      const body = { redirect_uris: uris.split(/\s+/).map((s) => s.trim()).filter(Boolean), scopes, ...extra };
      if (extra.active && body.redirect_uris.length === 0) { brunoToast.error(__t("Añade al menos una redirect URI antes de activar")); return; }
      const r = await axios.patch(`${API}/sso/admin/clients/${c.client_id}`, body, H);
      onSaved(r.data); brunoToast.success(`${c.name}: ${__t("guardado")}`);
    } catch (e) { brunoToast.error(typeof e.response?.data?.detail === "string" ? e.response.data.detail : __t("No se pudo guardar")); }
    finally { setBusy(false); }
  };
  return (
    <div className="rounded-2xl border border-border/60 p-3 space-y-2" data-testid={`sso-client-${c.client_id}`}>
      <div className="flex items-center gap-2">
        <KeyRound className="w-4 h-4 text-primary" />
        <p className="font-semibold text-sm flex-1">{c.name} <span className="text-muted-foreground font-mono text-xs">· {c.client_id}</span></p>
        <span className={`text-[10px] font-bold uppercase rounded-full px-2 py-0.5 ${c.active ? "bg-emerald-500/15 text-emerald-700" : "bg-muted text-muted-foreground"}`} data-testid={`sso-client-${c.client_id}-status`}>{c.active ? __t("Activo") : __t("Inactivo")}</span>
        {c.confidential && <span className="text-[10px] rounded-full bg-muted px-2 py-0.5">confidencial</span>}
      </div>
      <label className="text-[11px] text-muted-foreground">{__t("Redirect URIs (lista blanca exacta, una por línea)")}</label>
      <textarea value={uris} onChange={(e) => setUris(e.target.value)} rows={2} className="w-full text-xs font-mono rounded-lg bg-muted/60 p-2 outline-none" data-testid={`sso-client-${c.client_id}-uris`} />
      <div className="flex flex-wrap gap-1">
        {ALL_SCOPES.map((s) => (
          <button key={s} type="button" onClick={() => setScopes((a) => (a.includes(s) ? a.filter((x) => x !== s) : [...a, s]))}
                  className={`text-[11px] rounded-full px-2 py-0.5 border ${scopes.includes(s) ? "border-primary bg-primary/10 text-primary" : "border-border/60 text-muted-foreground"}`} data-testid={`sso-client-${c.client_id}-scope-${s}`}>{s}</button>
        ))}
      </div>
      {PENDING[c.client_id] && !c.active && (
        <div className="text-[11px] text-muted-foreground rounded-lg bg-amber-500/10 p-2" data-testid={`sso-client-${c.client_id}-pending`}>
          <p className="font-semibold text-amber-800 dark:text-amber-200">{__t("Pendiente para activar")}:</p>
          <ul className="list-disc pl-4">{PENDING[c.client_id].map((x) => <li key={x}>{x}</li>)}</ul>
        </div>
      )}
      <div className="flex gap-2">
        <Button size="sm" variant="outline" className="rounded-full" disabled={busy} onClick={() => save()} data-testid={`sso-client-${c.client_id}-save`}>{busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3 mr-1" />}{__t("Guardar")}</Button>
        {c.client_id !== "hive" && (
          <Button size="sm" variant={c.active ? "destructive" : "default"} className="rounded-full" disabled={busy} onClick={() => save({ active: !c.active })} data-testid={`sso-client-${c.client_id}-toggle`}><Power className="w-3 h-3 mr-1" />{c.active ? __t("Desactivar") : __t("Activar")}</Button>
        )}
      </div>
    </div>
  );
}

export default function SsoClientsAdmin({ token }) {
  const [data, setData] = useState(null);
  useEffect(() => {
    if (!token) return;
    axios.get(`${API}/sso/admin/clients`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => setData(r.data)).catch(() => setData({ clients: [], error: true }));
  }, [token]);
  if (!data) return <div className="py-3"><Loader2 className="w-4 h-4 animate-spin text-primary" /></div>;
  return (
    <div className="space-y-3" data-testid="sso-clients-admin">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold">{__t("Apps cliente OVC (BRUNO como identidad)")}</p>
        <span className="text-[10px] text-muted-foreground">SSO {data.sso_enabled ? "ON" : "OFF"} · kid {data.active_kid || "—"}</span>
      </div>
      {(data.clients || []).map((c) => <ClientRow key={c.client_id} c={c} token={token} onSaved={(u) => setData((d) => ({ ...d, clients: d.clients.map((x) => (x.client_id === u.client_id ? u : x)) }))} />)}
      <div className="rounded-2xl border border-dashed border-border/60 p-3 space-y-2">
        <p className="text-[11px] text-muted-foreground">{__t("Botón oficial para todas las apps cliente")}:</p>
        <div className="flex flex-wrap gap-3 items-center"><BrunoLoginButton href="#" onClick={(e) => e.preventDefault()} /><div className="rounded-xl bg-[#2B2B2B] p-2"><BrunoLoginButton dark href="#" onClick={(e) => e.preventDefault()} /></div></div>
      </div>
    </div>
  );
}
