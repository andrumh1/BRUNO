/* eslint-disable react-hooks/exhaustive-deps */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Loader2, Users, Lock, Globe, LogOut, Settings2, Check, X, UserMinus, Ban, Share2, Archive } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { brunoToast } from "@/components/bruno/BrunoToast";
import PostCard from "@/components/PostCard";
import CreatePost from "@/components/CreatePost";
import { CommunityBadges } from "@/components/community/CommunityBadge";
import { shareContent } from "@/lib/share";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const errMsg = (e, fb) => { const d = e?.response?.data?.detail; return (typeof d === "string" ? d : d?.message) || fb; };

function MemberRow({ m, isOwner, onAction }) {
  return (
    <div className="flex items-center gap-3 py-2" data-testid={`group-member-${m.id}`}>
      <Link to={`/profile/${m.id}`} className="w-10 h-10 rounded-full overflow-hidden bg-muted grid place-items-center shrink-0">{m.avatar_url ? <img src={m.avatar_url} alt="" className="w-full h-full object-cover" /> : <Users className="w-4 h-4 text-muted-foreground" />}</Link>
      <Link to={`/profile/${m.id}`} className="flex-1 min-w-0">
        <p className="text-sm font-semibold truncate flex items-center gap-1.5">{m.name}{m.role === "owner" && <span className="text-[10px] rounded-full bg-primary/15 text-primary px-1.5 py-[1px] font-semibold">{__t("Creador")}</span>}<CommunityBadges badges={m.badges} max={2} testid={`group-member-badges-${m.id}`} /></p>
        {m.username && <p className="text-xs text-muted-foreground truncate">@{m.username}</p>}
      </Link>
      {isOwner && m.role !== "owner" && m.status === "pending" && (
        <div className="flex gap-1">
          <button onClick={() => onAction(m, "approve")} className="h-8 px-3 rounded-full bg-primary text-white text-xs font-semibold inline-flex items-center gap-1" data-testid={`group-approve-${m.id}`}><Check className="w-3.5 h-3.5" /> {__t("Aprobar")}</button>
          <button onClick={() => onAction(m, "reject")} className="h-8 w-8 rounded-full bg-foreground/[0.06] grid place-items-center" aria-label={__t("Rechazar")} data-testid={`group-reject-${m.id}`}><X className="w-3.5 h-3.5" /></button>
        </div>
      )}
      {isOwner && m.role !== "owner" && m.status === "active" && (
        <div className="flex gap-1">
          <button onClick={() => onAction(m, "remove")} className="h-8 w-8 rounded-full bg-foreground/[0.06] grid place-items-center" title={__t("Quitar del grupo")} data-testid={`group-remove-${m.id}`}><UserMinus className="w-3.5 h-3.5" /></button>
          <button onClick={() => onAction(m, "ban")} className="h-8 w-8 rounded-full bg-destructive/10 text-destructive grid place-items-center" title={__t("Expulsar y bloquear del grupo")} data-testid={`group-ban-${m.id}`}><Ban className="w-3.5 h-3.5" /></button>
        </div>
      )}
    </div>
  );
}

function EditGroup({ g, onSaved, onClose }) {
  const { token } = useAuth();
  const [form, setForm] = useState({ name: g.name, description: g.description, join_mode: g.join_mode });
  const [busy, setBusy] = useState(false);
  const save = async (extra = {}) => {
    setBusy(true);
    try { const r = await axios.patch(`${API}/groups/${g.id}`, { ...form, ...extra }, { headers: { Authorization: `Bearer ${token}` } }); brunoToast.success(__t("Grupo actualizado")); onSaved(r.data); }
    catch (e) { brunoToast.error(errMsg(e, __t("No se pudo guardar"))); }
    finally { setBusy(false); }
  };
  return (
    <div className="fixed inset-0 z-[10500] bg-black/50 grid place-items-end sm:place-items-center p-0 sm:p-6" onClick={onClose} data-testid="group-edit-sheet">
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-background p-5 space-y-3 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <p className="font-bold inline-flex items-center gap-2"><Settings2 className="w-4 h-4 text-primary" /> {__t("Ajustes del grupo")}</p>
        <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={60} className="w-full h-11 rounded-xl bg-foreground/[0.06] px-3 text-sm outline-none" data-testid="group-edit-name" />
        <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={500} rows={3} className="w-full rounded-xl bg-foreground/[0.06] p-3 text-sm outline-none resize-none" data-testid="group-edit-description" />
        <div className="flex gap-2">
          <button type="button" onClick={() => setForm({ ...form, join_mode: "open" })} className={`flex-1 h-10 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${form.join_mode === "open" ? "bg-foreground text-background" : "bg-foreground/[0.06]"}`} data-testid="group-edit-join-open"><Globe className="w-3.5 h-3.5" /> {__t("Abierto")}</button>
          <button type="button" onClick={() => setForm({ ...form, join_mode: "approval" })} className={`flex-1 h-10 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${form.join_mode === "approval" ? "bg-primary text-white" : "bg-foreground/[0.06]"}`} data-testid="group-edit-join-approval"><Lock className="w-3.5 h-3.5" /> {__t("Con aprobación")}</button>
        </div>
        <div className="flex gap-2 pt-1">
          <Button variant="outline" className="rounded-full h-10 text-destructive" onClick={() => save({ status: g.status === "archived" ? "active" : "archived" })} disabled={busy} data-testid="group-edit-archive"><Archive className="w-4 h-4 mr-1" /> {g.status === "archived" ? __t("Reactivar") : __t("Archivar")}</Button>
          <Button className="rounded-full h-10 flex-1" onClick={() => save()} disabled={busy || form.name.trim().length < 3} data-testid="group-edit-save">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : __t("Guardar")}</Button>
        </div>
      </div>
    </div>
  );
}

export default function GroupPage() {
  const { gid } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, token } = useAuth();
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const [g, setG] = useState(null);
  const [err, setErr] = useState(null);
  const [tab, setTab] = useState(params.get("tab") === "members" ? "members" : "posts");
  const [posts, setPosts] = useState(null);
  const [members, setMembers] = useState(null);
  const [pending, setPending] = useState(null);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const highlightPost = params.get("post");

  const load = () => axios.get(`${API}/groups/${gid}`, { headers }).then((r) => { setG(r.data); setErr(null); }).catch((e) => setErr(e?.response?.status === 404 ? __t("Grupo no encontrado") : errMsg(e, __t("No disponible"))));
  useEffect(() => { load(); }, [gid, token]);
  useEffect(() => {
    if (!g) return;
    if (g.can_view_posts) axios.get(`${API}/groups/${gid}/posts`, { headers }).then((r) => setPosts(r.data)).catch(() => setPosts([]));
    else setPosts([]);
    if (g.can_view_posts || g.join_mode === "open") axios.get(`${API}/groups/${gid}/members`, { headers, params: { limit: 100 } }).then((r) => setMembers(r.data.items)).catch(() => setMembers([]));
    else setMembers([]);
    if (g.is_owner) axios.get(`${API}/groups/${gid}/members`, { headers, params: { status: "pending", limit: 100 } }).then((r) => setPending(r.data.items)).catch(() => setPending([]));
  }, [g?.id, g?.my_status, g?.members_count]);
  useEffect(() => {
    if (!highlightPost || !posts?.length) return;
    const t = setTimeout(() => document.getElementById(`group-post-${highlightPost}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 300);
    return () => clearTimeout(t);
  }, [highlightPost, posts]);

  const join = async () => {
    if (!token) { navigate("/login"); return; }
    setBusy(true);
    try { const r = await axios.post(`${API}/groups/${gid}/join`, {}, { headers }); brunoToast.success(r.data.status === "pending" ? __t("Solicitud enviada al creador") : __t("¡Ya eres miembro!")); load(); }
    catch (e) { brunoToast.error(errMsg(e, __t("No se pudo unir"))); }
    finally { setBusy(false); }
  };
  const leave = async () => {
    setBusy(true);
    try { await axios.post(`${API}/groups/${gid}/leave`, {}, { headers }); brunoToast.success(__t("Has salido del grupo")); load(); }
    catch (e) { brunoToast.error(errMsg(e, __t("No se pudo salir"))); }
    finally { setBusy(false); }
  };
  const memberAction = async (m, action) => {
    try {
      await axios.post(`${API}/groups/${gid}/members/${m.id}/${action}`, {}, { headers });
      brunoToast.success({ approve: __t("Miembro aprobado"), reject: __t("Solicitud rechazada"), remove: __t("Miembro retirado"), ban: __t("Expulsado del grupo") }[action]);
      load();
    } catch (e) { brunoToast.error(errMsg(e, __t("No se pudo aplicar"))); }
  };

  if (err) return <div className="min-h-screen grid place-items-center p-6 text-center" data-testid="group-error"><div><Users className="w-10 h-10 mx-auto text-muted-foreground" /><p className="font-bold mt-2">{err}</p><Button className="rounded-full mt-4" onClick={() => navigate(-1)}>{__t("Volver")}</Button></div></div>;
  if (!g) return <div className="min-h-screen grid place-items-center"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
  const isMember = g.my_status === "active";
  return (
    <div className="min-h-screen bg-background" data-testid="group-page">
      <div className="sticky top-0 z-30 bg-background/90 backdrop-blur-xl border-b border-border/40" style={{ paddingTop: "var(--safe-top, 0px)" }}>
        <div className="h-14 px-3 flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)} data-testid="group-back"><ArrowLeft className="w-5 h-5" /></Button>
          <h1 className="text-base font-bold flex-1 truncate" data-testid="group-name">{g.name}</h1>
          <Button variant="ghost" size="icon" onClick={() => shareContent({ title: g.name, text: g.description, url: `${window.location.origin}/g/${g.id}`, kind: "group" })} data-testid="group-share"><Share2 className="w-5 h-5" /></Button>
          {g.is_owner && <Button variant="ghost" size="icon" onClick={() => setEditing(true)} data-testid="group-edit-btn"><Settings2 className="w-5 h-5" /></Button>}
        </div>
      </div>
      <div className="max-w-2xl mx-auto p-4 space-y-4">
        <section className="rounded-3xl border border-border/60 bg-card/70 overflow-hidden" data-testid="group-header">
          <div className="h-24 bg-gradient-to-br from-primary/30 via-primary/10 to-transparent relative">{g.cover_url && <img src={g.cover_url} alt="" className="absolute inset-0 w-full h-full object-cover" />}</div>
          <div className="p-4 -mt-8">
            <div className="w-16 h-16 rounded-2xl bg-background border border-border/60 grid place-items-center shadow"><Users className="w-7 h-7 text-primary" /></div>
            <div className="mt-2 flex items-start gap-3">
              <div className="flex-1 min-w-0">
                <h2 className="text-lg font-bold leading-tight">{g.name}</h2>
                <p className="text-xs text-muted-foreground flex items-center gap-1.5 flex-wrap mt-0.5" data-testid="group-meta">
                  {g.join_mode === "approval" ? <><Lock className="w-3 h-3" /> {__t("Con aprobación")}</> : <><Globe className="w-3 h-3" /> {__t("Abierto")}</>}
                  · <b className="text-foreground">{g.members_count}</b> {__t("miembros")} · {g.posts_count} {__t("publicaciones")}
                  {g.status === "archived" && <span className="text-amber-600 font-semibold">· {__t("Archivado")}</span>}
                </p>
                {g.owner && <Link to={`/profile/${g.owner.id}`} className="text-xs text-muted-foreground mt-1 inline-flex items-center gap-1.5">{__t("Creado por")} <span className="font-semibold text-foreground">{g.owner.name}</span>{g.owner.handle && <span>@{g.owner.handle}</span>}</Link>}
              </div>
              {!g.is_owner && (
                g.my_status === "active" ? <Button variant="outline" className="rounded-full h-9" onClick={leave} disabled={busy} data-testid="group-leave-btn"><LogOut className="w-4 h-4 mr-1" /> {__t("Salir")}</Button>
                : g.my_status === "pending" ? <Button variant="outline" className="rounded-full h-9" onClick={leave} disabled={busy} data-testid="group-pending-btn">{__t("Solicitud enviada")}</Button>
                : <Button className="rounded-full h-9" onClick={join} disabled={busy || g.status !== "active"} data-testid="group-join-btn">{g.join_mode === "approval" ? __t("Solicitar unirme") : __t("Unirme")}</Button>
              )}
            </div>
            {g.description && <p className="text-sm mt-3 whitespace-pre-wrap" data-testid="group-description">{g.description}</p>}
          </div>
        </section>

        <div className="flex gap-1.5" data-testid="group-tabs">
          <button onClick={() => { setTab("posts"); setParams({}); }} className={`h-9 px-4 rounded-full text-xs font-semibold ${tab === "posts" ? "bg-primary text-white" : "bg-foreground/[0.06]"}`} data-testid="group-tab-posts">{__t("Publicaciones")}</button>
          <button onClick={() => { setTab("members"); setParams({ tab: "members" }); }} className={`h-9 px-4 rounded-full text-xs font-semibold ${tab === "members" ? "bg-primary text-white" : "bg-foreground/[0.06]"}`} data-testid="group-tab-members">{__t("Miembros")}{g.is_owner && pending?.length ? <span className="ml-1.5 rounded-full bg-amber-500 text-white px-1.5 text-[10px]" data-testid="group-pending-count">{pending.length}</span> : null}</button>
        </div>

        {tab === "posts" ? (
          !g.can_view_posts ? (
            <div className="rounded-2xl border border-dashed border-border/70 p-6 text-center text-sm text-muted-foreground" data-testid="group-posts-locked">
              <Lock className="w-6 h-6 mx-auto mb-2" />
              {g.my_status === "pending" ? __t("Tu solicitud está pendiente. Cuando el creador la apruebe verás las publicaciones.") : __t("Las publicaciones de este grupo son solo para sus miembros.")}
            </div>
          ) : (
            <div className="space-y-4" data-testid="group-posts">
              {g.status === "active" && <CreatePost groupId={g.id} groupName={g.name} onPostCreated={(p) => { if (p?.id) setPosts((prev) => [p, ...(prev || [])]); load(); }} />}
              {posts === null ? <div className="grid place-items-center py-10"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
                : posts.length === 0 ? <p className="text-center text-sm text-muted-foreground py-10" data-testid="group-posts-empty">{__t("Aún no hay publicaciones. ¡Sé el primero!")}</p>
                : posts.map((p) => <div key={p.id} id={`group-post-${p.id}`} className={highlightPost === p.id ? "ring-2 ring-primary/40 rounded-2xl" : ""}><PostCard post={{ ...p, user: p.user || { id: p.user_id } }} defaultShowComments={highlightPost === p.id} highlightCommentId={highlightPost === p.id ? params.get("comment") : null} onDelete={(id) => setPosts((prev) => prev.filter((x) => x.id !== id))} /></div>)}
            </div>
          )
        ) : (
          <div className="space-y-4" data-testid="group-members">
            {g.is_owner && pending && pending.length > 0 && (
              <section className="rounded-2xl border border-amber-500/40 bg-amber-500/5 p-3" data-testid="group-pending">
                <p className="text-xs font-semibold text-amber-700 dark:text-amber-300 mb-1">{__t("Solicitudes pendientes")} · {pending.length}</p>
                {pending.map((m) => <MemberRow key={m.id} m={m} isOwner onAction={memberAction} />)}
              </section>
            )}
            {members === null ? <div className="grid place-items-center py-10"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
              : members.length === 0 ? <p className="text-center text-sm text-muted-foreground py-10" data-testid="group-members-locked">{__t("La lista de miembros es solo para miembros del grupo.")}</p>
              : <section className="rounded-2xl border border-border/60 p-3">{members.map((m) => <MemberRow key={m.id} m={m} isOwner={g.is_owner} onAction={memberAction} />)}</section>}
          </div>
        )}
        <div style={{ height: "var(--content-bottom)" }} />
      </div>
      {editing && <EditGroup g={g} onClose={() => setEditing(false)} onSaved={(ng) => { setEditing(false); setG((prev) => ({ ...prev, ...ng })); }} />}
    </div>
  );
}
