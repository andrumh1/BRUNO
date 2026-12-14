/**
 * B-Gamer · páginas de detalle:
 *  /gamer/game/:id  — un juego (propio o externo): jugar (marco aislado), enlaces de tiendas, su comunidad, lives y reels.
 *  /gamer/c/:id     — una comunidad (temática → juego → comunidades): unirse, chat en HIVE, enlace de invitación, subcomunidades y reels.
 *  /gamer/join/:t   — entrar a un chat/comunidad de B-Gamer con un enlace.
 */
import React, { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import { ArrowLeft, Gamepad2, Radio, Users, MessageCircle, Link2, Plus, Play, X, Maximize2, LogOut, Loader2, Lock, Pencil, Trash2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { API, Cover, CommunityCard, LiveCard, ReelTile, CommunityForm, GameForm, StoreLinks, GENRE_ES, PLATFORM_ES, KIND_ES } from "@/components/gamer/gamerKit";
import { t as __t } from "@/contexts/LanguageContext";

function Shell({ title, children, right }) {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-background text-foreground" style={{ paddingBottom: "calc(var(--content-bottom, 96px) + 16px)" }}>
      <header className="sticky top-0 z-30 bg-background/85 backdrop-blur-xl border-b border-emerald-500/20">
        <div className="max-w-4xl mx-auto px-3 py-2 flex items-center gap-2">
          <button type="button" onClick={() => navigate(-1)} className="w-9 h-9 rounded-full grid place-items-center hover:bg-muted" aria-label={__t("Volver")}><ArrowLeft className="w-5 h-5" /></button>
          <span className="w-8 h-8 rounded-lg grid place-items-center bg-emerald-500 text-black"><Gamepad2 className="w-4 h-4" /></span>
          <h1 className="font-bold truncate flex-1">{title}</h1>{right}
        </div>
      </header>
      <main className="max-w-4xl mx-auto px-3 pt-3 space-y-4">{children}</main>
    </div>
  );
}

async function shareInvite(chatId, H) {
  const r = await axios.post(`${API}/gamer/chats/${chatId}/invite`, {}, H);
  const url = `${window.location.origin}${r.data.path}`;
  try { if (navigator.share) { await navigator.share({ title: "B-Gamer", url }); return; } } catch { /* cancelado */ }
  try { await navigator.clipboard.writeText(url); brunoToast.success(__t("Enlace copiado"), { description: __t("Vale por 7 días") }); } catch { brunoToast(url); }
}

export function GamerGamePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { token, user } = useAuth();
  const H = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  const [play, setPlay] = useState(false);
  const [edit, setEdit] = useState(false);
  const load = useCallback(() => axios.get(`${API}/gamer/games/${id}`, H).then((r) => setD(r.data)).catch((e) => setErr(e?.response?.data?.detail || __t("No se pudo cargar"))), [id, token]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);
  if (err) return <Shell title="B-Gamer"><p className="text-sm text-muted-foreground">{err}</p></Shell>;
  if (!d) return <Shell title="B-Gamer"><div className="py-16 grid place-items-center"><Loader2 className="w-6 h-6 animate-spin text-emerald-400" /></div></Shell>;
  const g = d.game;
  const c = d.community;
  const join = async () => { if (!token) { navigate("/login"); return; } await axios.post(`${API}/gamer/communities/${c.id}/join`, {}, H); load(); };
  const remove = async () => { if (!window.confirm(__t("¿Eliminar este juego de B-Gamer?"))) return; await axios.delete(`${API}/gamer/games/${g.id}`, H); navigate("/gamer?tab=games"); };
  return (
    <Shell title={g.title} right={g.mine && <><button type="button" onClick={() => setEdit(true)} className="w-9 h-9 rounded-full bg-muted grid place-items-center" aria-label={__t("Editar")}><Pencil className="w-4 h-4" /></button><button type="button" onClick={remove} className="w-9 h-9 rounded-full bg-muted grid place-items-center" aria-label={__t("Eliminar")}><Trash2 className="w-4 h-4" /></button></>}>
      <div className="grid sm:grid-cols-[220px_1fr] gap-4" data-testid="gamer-game-page">
        <Cover src={g.cover_url} title={g.title} className="w-full aspect-[4/3] rounded-3xl" />
        <div className="space-y-2 min-w-0">
          <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${g.kind === "own" ? "bg-emerald-500 text-black" : "bg-muted"}`}>{g.kind === "own" ? __t("Juego propio") : __t("Juego externo")}</span>
          <p className="text-sm text-muted-foreground">{__t(GENRE_ES[g.genre] || "Otros")}{g.platforms?.length ? ` · ${g.platforms.map((p) => PLATFORM_ES[p] || p).join(", ")}` : ""}{g.owner_name ? ` · ${__t("por")} ${g.owner_name}` : ""}</p>
          {g.description && <p className="text-sm">{g.description}</p>}
          <div className="flex flex-wrap gap-2">
            {g.play_url && <button type="button" onClick={() => setPlay(true)} className="h-10 px-4 rounded-full bg-emerald-500 text-black text-sm font-bold flex items-center gap-2" data-testid="gamer-play"><Play className="w-4 h-4 fill-current" />{__t("Jugar")}</button>}
            <button type="button" onClick={() => (token ? navigate(`/lives/start?category=gamers&game=${encodeURIComponent(g.title)}&game_id=${g.id}&screen=1`) : navigate("/login"))} className="h-10 px-4 rounded-full bg-red-500 text-white text-sm font-bold flex items-center gap-2"><Radio className="w-4 h-4" />{__t("Transmitir este juego")}</button>
          </div>
          <StoreLinks links={g.store_links} />
        </div>
      </div>
      {g.trailer_url && /\.(mp4|webm|mov)(\?|$)/i.test(g.trailer_url) && <video src={g.trailer_url} controls playsInline className="w-full rounded-3xl bg-black aspect-video" />}
      {c && (
        <section className="rounded-3xl border border-emerald-500/30 p-4 flex items-center gap-3">
          <Users className="w-5 h-5 text-emerald-400 shrink-0" />
          <div className="flex-1 min-w-0"><b className="text-sm block truncate">{__t("Comunidad de")} {g.title}</b><small className="text-xs text-muted-foreground">{c.members_count} {__t("miembros")}</small></div>
          {c.joined ? <button type="button" onClick={() => navigate(`/gamer/c/${c.id}`)} className="h-9 px-3 rounded-full bg-muted text-sm font-semibold">{__t("Abrir")}</button>
            : <button type="button" onClick={join} className="h-9 px-3 rounded-full bg-emerald-500 text-black text-sm font-bold" data-testid="gamer-game-join">{__t("Unirme")}</button>}
        </section>
      )}
      {d.lives?.length > 0 && <section><h2 className="font-bold mb-2">{__t("Jugando en vivo")}</h2><div className="grid grid-cols-2 md:grid-cols-3 gap-2">{d.lives.map((l) => <LiveCard key={l.id} l={l} />)}</div></section>}
      <section><h2 className="font-bold mb-2">{__t("Reels de este juego")}</h2>{d.reels?.length ? <div className="grid grid-cols-3 md:grid-cols-5 gap-1.5">{d.reels.map((r) => <ReelTile key={r.id} r={r} />)}</div> : <p className="text-sm text-muted-foreground">{__t("Aún no hay reels. Graba una partida desde el Estudio.")}</p>}</section>

      {/* el juego web se abre en un marco aislado: sin acceso a tu sesión de BRUNO */}
      {play && (
        <div className="fixed inset-0 z-[80] bg-black flex flex-col" data-testid="gamer-player">
          <div className="flex items-center gap-2 p-2 text-white"><b className="flex-1 truncate text-sm">{g.title}</b>
            <button type="button" onClick={() => document.getElementById("bgamer-frame")?.requestFullscreen?.()} className="w-9 h-9 rounded-full bg-white/10 grid place-items-center" aria-label={__t("Pantalla completa")}><Maximize2 className="w-4 h-4" /></button>
            <button type="button" onClick={() => setPlay(false)} className="w-9 h-9 rounded-full bg-white/10 grid place-items-center" aria-label={__t("Cerrar")}><X className="w-4 h-4" /></button></div>
          <iframe id="bgamer-frame" title={g.title} src={g.play_url} className="flex-1 w-full border-0 bg-black" allow="fullscreen; gamepad; autoplay; accelerometer; gyroscope" sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-popups allow-forms" referrerPolicy="no-referrer" />
        </div>
      )}
      {edit && <GameForm initial={g} onClose={() => setEdit(false)} onSubmit={async (v) => { await axios.put(`${API}/gamer/games/${g.id}`, v, H); setEdit(false); load(); }} />}
      {user && null}
    </Shell>
  );
}

export function GamerCommunityPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { token } = useAuth();
  const H = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  const [sub, setSub] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => axios.get(`${API}/gamer/communities/${id}`, H).then((r) => setD(r.data)).catch((e) => setErr(e?.response?.data?.detail || __t("No se pudo cargar"))), [id, token]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);
  if (err) return <Shell title="B-Gamer"><p className="text-sm text-muted-foreground">{err}</p></Shell>;
  if (!d) return <Shell title="B-Gamer"><div className="py-16 grid place-items-center"><Loader2 className="w-6 h-6 animate-spin text-emerald-400" /></div></Shell>;
  const c = d.community;
  const act = async (fn) => { if (!token) { navigate("/login"); return; } setBusy(true); try { await fn(); await load(); } catch (e) { brunoToast.error(e?.response?.data?.detail || __t("No se pudo completar")); } finally { setBusy(false); } };
  return (
    <Shell title={c.name}>
      <section className="rounded-3xl overflow-hidden border border-emerald-500/30" data-testid="gamer-community-page">
        <div className="relative h-28 bg-gradient-to-br from-emerald-600/50 to-black">{c.cover_url && <img src={c.cover_url} alt="" className="absolute inset-0 w-full h-full object-cover opacity-70" />}</div>
        <div className="p-4 space-y-2">
          {d.parent && <button type="button" onClick={() => navigate(`/gamer/c/${d.parent.id}`)} className="text-xs text-emerald-400 font-semibold">← {d.parent.name}</button>}
          <h2 className="text-lg font-black flex items-center gap-2">{c.visibility === "private" && <Lock className="w-4 h-4" />}{c.name}</h2>
          <p className="text-xs text-muted-foreground"><span className="text-emerald-400 font-semibold">{__t(KIND_ES[c.kind] || "Comunidad")}</span> · {c.members_count} {__t("miembros")}{c.owner_name ? ` · ${__t("creada por")} ${c.owner_name}` : ""}</p>
          {c.description && <p className="text-sm">{c.description}</p>}
          {d.private ? <p className="text-sm rounded-2xl bg-muted/50 p-3">{__t("Comunidad privada: entra con un enlace de invitación de un miembro.")}</p> : (
            <div className="flex flex-wrap gap-2 pt-1">
              {c.joined ? <>
                {c.chat_id && <button type="button" onClick={() => navigate(`/chat/${c.chat_id}`)} className="h-10 px-4 rounded-full bg-emerald-500 text-black text-sm font-bold flex items-center gap-2" data-testid="gamer-open-chat"><MessageCircle className="w-4 h-4" />{__t("Chat de la comunidad")}</button>}
                {c.chat_id && <button type="button" onClick={() => act(() => shareInvite(c.chat_id, H))} disabled={busy} className="h-10 px-4 rounded-full bg-muted text-sm font-semibold flex items-center gap-2" data-testid="gamer-invite"><Link2 className="w-4 h-4" />{__t("Invitar con enlace")}</button>}
                <button type="button" onClick={() => setSub(true)} className="h-10 px-4 rounded-full bg-muted text-sm font-semibold flex items-center gap-2" data-testid="gamer-new-sub"><Plus className="w-4 h-4" />{__t("Crear comunidad dentro")}</button>
                {c.role !== "owner" && <button type="button" onClick={() => act(() => axios.post(`${API}/gamer/communities/${c.id}/leave`, {}, H))} className="h-10 px-3 rounded-full bg-muted text-sm flex items-center gap-1.5"><LogOut className="w-4 h-4" />{__t("Salir")}</button>}
              </> : <button type="button" onClick={() => act(() => axios.post(`${API}/gamer/communities/${c.id}/join`, {}, H))} disabled={busy} className="h-10 px-5 rounded-full bg-emerald-500 text-black text-sm font-bold" data-testid="gamer-community-join">{__t("Unirme a la comunidad")}</button>}
            </div>
          )}
          {c.joined && <p className="text-[11px] text-muted-foreground">{__t("El chat de esta comunidad vive en HIVE, en su propio espacio de B-Gamer: no se mezcla con tus otros chats.")}</p>}
        </div>
      </section>
      {d.game && <section><button type="button" onClick={() => navigate(`/gamer/game/${d.game.id}`)} className="w-full rounded-2xl bg-card/70 border border-border/50 p-3 flex items-center gap-3 text-left"><Cover src={d.game.cover_url} title={d.game.title} className="w-12 h-12 rounded-xl" /><span className="flex-1 min-w-0"><b className="text-sm block truncate">{d.game.title}</b><small className="text-xs text-muted-foreground">{__t("Ver el juego")}</small></span><Gamepad2 className="w-4 h-4 text-emerald-400" /></button></section>}
      {d.children?.length > 0 && <section><h3 className="font-bold mb-2">{__t("Comunidades dentro")}</h3><div className="grid sm:grid-cols-2 gap-2">{d.children.map((x) => <CommunityCard key={x.id} c={x} onJoin={(cc) => act(() => axios.post(`${API}/gamer/communities/${cc.id}/join`, {}, H))} busy={busy} />)}</div></section>}
      {!d.private && <section><h3 className="font-bold mb-2">{__t("Reels de la comunidad")}</h3>{d.reels?.length ? <div className="grid grid-cols-3 md:grid-cols-5 gap-1.5">{d.reels.map((r) => <ReelTile key={r.id} r={r} />)}</div> : <p className="text-sm text-muted-foreground">{__t("Publica clips desde el Estudio eligiendo esta comunidad.")}</p>}</section>}
      {sub && <CommunityForm parent={c} onClose={() => setSub(false)} onSubmit={async (v) => { const r = await axios.post(`${API}/gamer/communities`, v, H); setSub(false); navigate(`/gamer/c/${r.data.id}`); }} />}
    </Shell>
  );
}

export function GamerJoinPage() {
  const { token: inviteToken } = useParams();
  const navigate = useNavigate();
  const { token } = useAuth();
  const [info, setInfo] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { axios.get(`${API}/gamer/join/${inviteToken}`).then((r) => setInfo(r.data)).catch((e) => setErr(e?.response?.data?.detail || __t("Enlace no válido"))); }, [inviteToken]);
  const join = async () => {
    if (!token) { navigate(`/login?next=${encodeURIComponent(`/gamer/join/${inviteToken}`)}`); return; }
    setBusy(true);
    try { const r = await axios.post(`${API}/gamer/join/${inviteToken}`, {}, { headers: { Authorization: `Bearer ${token}` } }); brunoToast.success(__t("¡Bienvenido!")); navigate(r.data.community_id ? `/gamer/c/${r.data.community_id}` : `/chat/${r.data.chat_id}`, { replace: true }); }
    catch (e) { setErr(e?.response?.data?.detail || __t("No se pudo entrar")); setBusy(false); }
  };
  return (
    <Shell title={__t("Invitación B-Gamer")}>
      <div className="max-w-sm mx-auto text-center py-8 space-y-3" data-testid="gamer-join-page">
        {err ? <p className="text-sm text-muted-foreground">{err}</p> : !info ? <Loader2 className="w-6 h-6 animate-spin text-emerald-400 mx-auto" /> : <>
          <Cover src={info.avatar_url} title={info.name} className="w-20 h-20 rounded-3xl mx-auto" />
          <h2 className="text-xl font-black">{info.name}</h2>
          <p className="text-sm text-muted-foreground">{info.members} {__t("miembros")} · {__t("chat de B-Gamer en HIVE")}</p>
          <button type="button" onClick={join} disabled={busy} className="h-11 px-6 rounded-full bg-emerald-500 text-black font-bold" data-testid="gamer-join-btn">{busy ? __t("Entrando…") : __t("Entrar")}</button>
        </>}
      </div>
    </Shell>
  );
}
