/* eslint-disable react-hooks/exhaustive-deps */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Loader2, Ban, Check, X, ShieldAlert, Save, Clock, Users } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { detailMsg } from "@/hooks/useBrunoCheckout";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const TARGET_URL = { post: (id) => `/post/${id}`, card: (id) => `/c/${id}`, product: (id) => `/mall/p/${id}`, event: (id) => `/e/${id}` };

function Held({ headers, onDone }) {
  const [list, setList] = useState(null);
  const load = () => axios.get(`${API}/community/admin/held-comments`, { headers }).then((r) => setList(r.data.items)).catch(() => setList([]));
  useEffect(() => { load(); }, []);
  const review = async (c, approve) => {
    try { await axios.post(`${API}/community/admin/held-comments/${c.id}/review`, { approve }, { headers }); brunoToast.success(approve ? __t("Comentario aprobado y publicado") : __t("Comentario rechazado")); setList((l) => l.filter((x) => x.id !== c.id)); onDone?.(); }
    catch (e) { brunoToast.error(detailMsg(e) || __t("No se pudo revisar")); }
  };
  const ban = async (c, duration) => {
    try { await axios.post(`${API}/community/admin/comment-ban`, { user_id: c.user_id, duration, reason: `Comentario retenido: ${c.held_reason || ""}` }, { headers }); brunoToast.success(__t("Suspensión de comentarios aplicada")); }
    catch (e) { brunoToast.error(detailMsg(e) || __t("No se pudo suspender")); }
  };
  if (list === null) return <div className="grid place-items-center py-16"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
  if (!list.length) return <p className="text-sm text-muted-foreground text-center py-16" data-testid="admin-held-empty">{__t("No hay comentarios retenidos.")}</p>;
  return list.map((c) => (
    <div key={c.id} className="rounded-2xl border border-border/60 p-3 text-sm space-y-2" data-testid={`held-${c.id}`}>
      <div className="flex items-start gap-2">
        <div className="w-9 h-9 rounded-xl bg-orange-500/10 text-orange-600 grid place-items-center shrink-0"><Clock className="w-4 h-4" /></div>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="font-semibold">{c.user?.display_name || c.user?.username || c.user_id}{c.user?.handle ? <span className="font-normal text-muted-foreground"> @{c.user.handle}</span> : null} · <span className="text-orange-600">{(c.held_reason || "").replace("banned_words:", __t("palabras: "))}</span></p>
          <p className="text-[11px] text-muted-foreground">{new Date(c.created_at).toLocaleString()} · {c.target_type} · <Link className="text-primary" to={(TARGET_URL[c.target_type] || TARGET_URL.post)(c.target_id)} data-testid={`held-open-${c.id}`}>{__t("abrir contenido")}</Link></p>
          <p className="text-xs mt-1 rounded-lg bg-foreground/[0.05] px-2 py-1 break-words" data-testid={`held-content-${c.id}`}>{c.content}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Button size="sm" className="rounded-full h-9" onClick={() => review(c, true)} data-testid={`held-approve-${c.id}`}><Check className="w-4 h-4 mr-1" /> {__t("Aprobar")}</Button>
        <Button size="sm" variant="outline" className="rounded-full h-9" onClick={() => review(c, false)} data-testid={`held-reject-${c.id}`}><X className="w-4 h-4 mr-1" /> {__t("Rechazar")}</Button>
        <Button size="sm" variant="ghost" className="rounded-full h-9 text-destructive" onClick={() => ban(c, "24h")} data-testid={`held-ban24-${c.id}`}><Ban className="w-4 h-4 mr-1" /> 24 h</Button>
        <Button size="sm" variant="ghost" className="rounded-full h-9 text-destructive" onClick={() => ban(c, "7d")} data-testid={`held-ban7d-${c.id}`}><Ban className="w-4 h-4 mr-1" /> 7 d</Button>
        <Button size="sm" variant="ghost" className="rounded-full h-9 text-destructive" onClick={() => ban(c, "permanent")} data-testid={`held-banperm-${c.id}`}><Ban className="w-4 h-4 mr-1" /> {__t("Permanente")}</Button>
      </div>
    </div>
  ));
}

function Settings({ headers }) {
  const [s, setS] = useState(null);
  const [words, setWords] = useState("");
  const [limits, setLimits] = useState({});
  const [saving, setSaving] = useState(false);
  useEffect(() => { axios.get(`${API}/community/admin/settings`, { headers }).then((r) => { setS(r.data); setWords((r.data.banned_words || []).join("\n")); setLimits(r.data.limits || {}); }).catch(() => setS({})); }, []);
  const save = async () => {
    setSaving(true);
    try {
      const r = await axios.put(`${API}/community/admin/settings`, { banned_words: words.split(/[\n,]/).map((w) => w.trim()).filter(Boolean), limits: Object.fromEntries(Object.entries(limits).map(([k, v]) => [k, k === "new_account_links" ? !!v : Number(v)])) }, { headers });
      setS(r.data); setWords((r.data.banned_words || []).join("\n")); setLimits(r.data.limits || {}); brunoToast.success(__t("Ajustes de comunidad guardados"));
    } catch (e) { brunoToast.error(detailMsg(e) || __t("No se pudo guardar")); }
    finally { setSaving(false); }
  };
  if (!s) return <div className="grid place-items-center py-16"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
  const F = ({ k, label }) => <label className="flex items-center justify-between gap-3 text-sm"><span>{label}</span><input type="number" min={0} value={limits[k] ?? ""} onChange={(e) => setLimits((l) => ({ ...l, [k]: e.target.value }))} className="w-24 h-9 rounded-xl bg-foreground/[0.06] px-3 text-sm text-right outline-none" data-testid={`community-limit-${k}`} /></label>;
  return (
    <div className="space-y-4" data-testid="community-settings">
      <div className="rounded-2xl border border-border/60 p-3 space-y-2">
        <p className="text-sm font-semibold">{__t("Palabras prohibidas")}</p>
        <p className="text-[11px] text-muted-foreground">{__t("Un comentario que contenga alguna queda retenido «En revisión»: solo lo ve su autor hasta que lo apruebes o rechaces aquí. Una por línea.")}</p>
        <textarea value={words} onChange={(e) => setWords(e.target.value)} rows={6} className="w-full rounded-xl bg-foreground/[0.05] p-3 text-sm outline-none resize-y font-mono" data-testid="community-banned-words" />
      </div>
      <div className="rounded-2xl border border-border/60 p-3 space-y-2">
        <p className="text-sm font-semibold">{__t("Límites anti-spam y grupos")}</p>
        {F({ k: "per_minute", label: __t("Comentarios por minuto (cuentas estándar)") })}
        {F({ k: "new_account_per_minute", label: __t("Comentarios por minuto (cuentas nuevas)") })}
        {F({ k: "new_account_hours", label: __t("Horas para considerar una cuenta «nueva»") })}
        {F({ k: "groups_min_followers", label: __t("Seguidores mínimos para crear un grupo") })}
        {F({ k: "groups_max_per_user", label: __t("Grupos máximos por usuario") })}
        <label className="flex items-center justify-between gap-3 text-sm"><span>{__t("Permitir enlaces en cuentas nuevas")}</span><input type="checkbox" checked={!!limits.new_account_links} onChange={(e) => setLimits((l) => ({ ...l, new_account_links: e.target.checked }))} className="w-5 h-5 accent-[var(--primary)]" data-testid="community-limit-new_account_links" /></label>
      </div>
      {s.updated_at && <p className="text-[11px] text-muted-foreground">{__t("Última actualización")}: {new Date(s.updated_at).toLocaleString()}</p>}
      <Button className="rounded-full w-full h-11" onClick={save} disabled={saving} data-testid="community-settings-save">{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Save className="w-4 h-4 mr-2" /> {__t("Guardar ajustes")}</>}</Button>
    </div>
  );
}

export default function AdminCommunityPage() {
  const { token } = useAuth();
  const navigate = useNavigate();
  const headers = { Authorization: `Bearer ${token}` };
  const [tab, setTab] = useState("held");
  const [forbidden, setForbidden] = useState(false);
  useEffect(() => { if (token) axios.get(`${API}/community/admin/settings`, { headers }).catch((e) => { if (e?.response?.status === 403) setForbidden(true); }); }, [token]);
  if (forbidden) return <div className="min-h-screen grid place-items-center p-6 text-center" data-testid="admin-community-forbidden"><div><Ban className="w-10 h-10 mx-auto text-destructive" /><p className="font-bold mt-2">{__t("Solo administración")}</p><Button className="rounded-full mt-4" onClick={() => navigate(-1)}>{__t("Volver")}</Button></div></div>;
  return (
    <div className="min-h-screen bg-background" data-testid="admin-community-page">
      <div className="sticky top-0 z-30 bg-background/90 backdrop-blur-xl border-b border-border/40" style={{ paddingTop: "var(--safe-top, 0px)" }}>
        <div className="h-14 px-3 flex items-center gap-2"><Button variant="ghost" size="icon" onClick={() => navigate(-1)} data-testid="admin-community-back"><ArrowLeft className="w-5 h-5" /></Button><h1 className="text-base font-bold flex-1 inline-flex items-center gap-2"><Users className="w-4 h-4 text-primary" /> {__t("Comunidad · moderación")}</h1><Link to="/admin/reports" className="h-9 px-3 rounded-full bg-foreground/[0.06] text-xs font-semibold inline-flex items-center gap-1" data-testid="admin-community-reports-link"><ShieldAlert className="w-3.5 h-3.5" /> {__t("Reportes")}</Link></div>
        <div className="flex gap-1.5 px-3 pb-2">{[["held", __t("Retenidos")], ["settings", __t("Palabras y límites")]].map(([id, label]) => <button key={id} onClick={() => setTab(id)} className={`h-8 px-3 rounded-full text-xs font-semibold ${tab === id ? "bg-primary text-white" : "bg-foreground/[0.06]"}`} data-testid={`admin-community-tab-${id}`}>{label}</button>)}</div>
      </div>
      <div className="max-w-2xl mx-auto p-4 space-y-3">
        {tab === "held" ? <Held headers={headers} /> : <Settings headers={headers} />}
        <div style={{ height: "var(--content-bottom)" }} />
      </div>
    </div>
  );
}
