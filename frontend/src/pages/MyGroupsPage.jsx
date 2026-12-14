/* eslint-disable react-hooks/exhaustive-deps */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Loader2, Plus, Users, Lock, Globe, Info } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { GroupCard } from "@/components/community/GroupsStrip";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const errMsg = (e, fb) => { const d = e?.response?.data?.detail; return (typeof d === "string" ? d : d?.message) || fb; };

export function CreateGroupForm({ onCreated, limits }) {
  const { token } = useAuth();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [joinMode, setJoinMode] = useState("open");
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await axios.post(`${API}/groups`, { name, description, join_mode: joinMode }, { headers: { Authorization: `Bearer ${token}` } });
      brunoToast.success(__t("Grupo creado"));
      onCreated?.(r.data);
    } catch (err) { brunoToast.error(errMsg(err, __t("No se pudo crear el grupo"))); }
    finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="rounded-2xl border border-border/60 p-4 space-y-3" data-testid="create-group-form">
      <p className="font-semibold inline-flex items-center gap-2"><Plus className="w-4 h-4 text-primary" /> {__t("Nuevo grupo")}</p>
      <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder={__t("Nombre del grupo")} className="w-full h-11 rounded-xl bg-foreground/[0.06] px-3 text-sm outline-none focus:ring-2 ring-primary/40" data-testid="create-group-name" />
      <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} rows={3} placeholder={__t("¿De qué va este grupo?")} className="w-full rounded-xl bg-foreground/[0.06] p-3 text-sm outline-none resize-none focus:ring-2 ring-primary/40" data-testid="create-group-description" />
      <div className="flex gap-2" data-testid="create-group-join-mode">
        <button type="button" onClick={() => setJoinMode("open")} className={`flex-1 h-10 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${joinMode === "open" ? "bg-foreground text-background" : "bg-foreground/[0.06]"}`} aria-pressed={joinMode === "open"} data-testid="create-group-join-open"><Globe className="w-3.5 h-3.5" /> {__t("Abierto: cualquiera se une")}</button>
        <button type="button" onClick={() => setJoinMode("approval")} className={`flex-1 h-10 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${joinMode === "approval" ? "bg-primary text-white" : "bg-foreground/[0.06]"}`} aria-pressed={joinMode === "approval"} data-testid="create-group-join-approval"><Lock className="w-3.5 h-3.5" /> {__t("Con tu aprobación")}</button>
      </div>
      {limits && <p className="text-[11px] text-muted-foreground inline-flex items-start gap-1"><Info className="w-3.5 h-3.5 shrink-0 mt-[1px]" /> {__t("Requiere")} {limits.groups_min_followers} {__t("seguidores")} ({__t("tienes")} {limits.followers}) · {limits.owned}/{limits.groups_max_per_user} {__t("grupos creados")}</p>}
      <Button type="submit" className="w-full rounded-full h-11" disabled={busy || name.trim().length < 3} data-testid="create-group-submit">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : __t("Crear grupo")}</Button>
    </form>
  );
}

export default function MyGroupsPage() {
  const { token } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [creating, setCreating] = useState(false);
  const load = () => axios.get(`${API}/groups/mine`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => { const d = r.data || {}; setData({ ...d, owned: Array.isArray(d.owned) ? d.owned : [], joined: Array.isArray(d.joined) ? d.joined : [], can_create: d.can_create !== false }); }).catch(() => setData({ owned: [], joined: [], can_create: false }));
  useEffect(() => { if (token) load(); }, [token]);
  return (
    <div className="min-h-screen bg-background" data-testid="my-groups-page">
      <div className="sticky top-0 z-30 bg-background/90 backdrop-blur-xl border-b border-border/40" style={{ paddingTop: "var(--safe-top, 0px)" }}>
        <div className="h-14 px-3 flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)} data-testid="my-groups-back"><ArrowLeft className="w-5 h-5" /></Button>
          <h1 className="text-base font-bold flex-1 inline-flex items-center gap-2"><Users className="w-4 h-4 text-primary" /> {__t("Mis grupos")}</h1>
          {data?.can_create && !creating && <Button size="sm" className="rounded-full h-9" onClick={() => setCreating(true)} data-testid="my-groups-create-btn"><Plus className="w-4 h-4 mr-1" /> {__t("Crear")}</Button>}
        </div>
      </div>
      <div className="max-w-2xl mx-auto p-4 space-y-5">
        {!data ? <div className="grid place-items-center py-16"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div> : (
          <>
            {creating && <CreateGroupForm limits={data.limits} onCreated={(g) => { setCreating(false); navigate(`/g/${g.id}`); }} />}
            {!data.can_create && !data.owned.length && (
              <div className="rounded-2xl border border-dashed border-border/70 p-4 text-sm text-muted-foreground" data-testid="my-groups-locked">
                <p className="font-semibold text-foreground mb-1">{__t("Crea tu propio grupo")}</p>
                <p>{__t("Necesitas al menos")} <b>{data.limits?.groups_min_followers}</b> {__t("seguidores para abrir un grupo")} ({__t("tienes")} {data.limits?.followers}). {__t("Mientras tanto puedes unirte a los grupos de los creadores que sigues.")}</p>
              </div>
            )}
            <section className="space-y-2" data-testid="my-groups-owned">
              <h2 className="text-sm font-semibold">{__t("Creados por mí")} · {data.owned.length}/{data.limits?.groups_max_per_user}</h2>
              {data.owned.length === 0 ? <p className="text-xs text-muted-foreground">{__t("Aún no has creado grupos.")}</p> : data.owned.map((g) => <GroupCard key={g.id} g={g} />)}
            </section>
            <section className="space-y-2" data-testid="my-groups-joined">
              <h2 className="text-sm font-semibold">{__t("Grupos a los que pertenezco")}</h2>
              {data.joined.length === 0 ? <p className="text-xs text-muted-foreground">{__t("Todavía no te has unido a ningún grupo. Los encontrarás en el perfil de cada creador.")}</p> : data.joined.map((g) => <GroupCard key={g.id} g={g} />)}
            </section>
          </>
        )}
        <div style={{ height: "var(--content-bottom)" }} />
      </div>
    </div>
  );
}
