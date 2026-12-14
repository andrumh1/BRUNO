/* eslint-disable react-hooks/exhaustive-deps */
/* Hojas de B-Live+ (todas siguen el gesto: arrastrar hacia abajo para cerrar):
   BattleSheet (anfitrión: duelo con invitados o reto a otro live) · BattleInviteCard (rival: aceptar/rechazar)
   ScreensSheet (anfitrión: distribución, invitados, comentaristas, productos) · ProductsShelf (espectador: comprar sin salir)
   TopGiftersSheet (ranking del live) · JoinSheet (espectador: unirse con cámara o como comentarista, con vista previa) */
import React, { useEffect, useRef, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { Swords, Users, Loader2, Check, X, Mic, Video, LayoutGrid, PanelRight, Maximize2, Sparkles, ShoppingBag, Trophy, UserPlus, Crown, Eye } from "lucide-react";
import { BottomSheet } from "@/components/reels/ReelSheets";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";
import { fmtPts } from "./useLivePlus";

const API = process.env.REACT_APP_BACKEND_URL + "/api";
const err = (e, f) => brunoToast.error((typeof e?.response?.data?.detail === "string" ? e.response.data.detail : e?.response?.data?.detail?.message) || f);
const DUR = [[60, "1 min"], [180, "3 min"], [300, "5 min"], [600, "10 min"]];
const Av = ({ src, name, c = "w-10 h-10" }) => <div className={`${c} rounded-full overflow-hidden bg-gradient-to-br from-[#FF7000] to-[#FFB067] grid place-items-center text-white font-bold shrink-0`}>{src ? <img src={src} alt="" className="w-full h-full object-cover" /> : (name || "?").slice(0, 1)}</div>;

export function BattleSheet({ token, plus, guests, onClose }) {
  const [tab, setTab] = useState("lives");
  const [dur, setDur] = useState(300);
  const [cands, setCands] = useState(null);
  const [busy, setBusy] = useState(null);
  const headers = { Authorization: `Bearer ${token}` };
  const videoGuests = (guests || []).filter((g) => (g.mode || "video") === "video");
  useEffect(() => { axios.get(`${API}/lives/battle/candidates`, { headers }).then((r) => setCands(r.data || [])).catch(() => setCands([])); }, []);
  const go = async (body, label) => { setBusy(label); try { const b = await plus.startBattle({ duration_s: dur, ...body }); brunoToast.success(b.status === "pending" ? __t("Reto enviado: esperando respuesta") : __t("¡Que empiece el duelo!")); onClose(); } catch (e) { err(e, __t("No se pudo iniciar la batalla")); } finally { setBusy(null); } };
  return (
    <BottomSheet open onClose={onClose} title={__t("Duelo BRUNO")} testid="battle-sheet" height="70vh">
      <div className="px-4 pb-8 space-y-4 overflow-y-auto">
        <p className="text-xs text-muted-foreground">{__t("Gana quien reciba más regalos en el tiempo. Cada regalo suma su valor en Oro, sin importar con qué Octo se pague.")}</p>
        <div className="flex gap-1.5">
          <button onClick={() => setTab("lives")} className={`flex-1 h-10 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${tab === "lives" ? "bg-primary text-white" : "bg-foreground/[0.06]"}`} data-testid="battle-tab-lives"><Swords className="w-4 h-4" />{__t("Retar a otro live")}</button>
          <button onClick={() => setTab("guests")} className={`flex-1 h-10 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${tab === "guests" ? "bg-primary text-white" : "bg-foreground/[0.06]"}`} data-testid="battle-tab-guests"><Users className="w-4 h-4" />{__t("Con mis invitados")}</button>
        </div>
        <div className="flex gap-1.5" data-testid="battle-durations">{DUR.map(([s, l]) => <button key={s} onClick={() => setDur(s)} className={`flex-1 h-9 rounded-xl text-xs font-bold ${dur === s ? "bg-foreground text-background" : "bg-foreground/[0.06]"}`} data-testid={`battle-dur-${s}`}>{l}</button>)}</div>
        {tab === "guests" ? (
          <div className="space-y-2">
            {videoGuests.length === 0 ? <p className="text-sm text-muted-foreground">{__t("Acepta al menos un invitado con cámara para hacer un duelo dentro de tu live.")}</p> : videoGuests.map((g) => <div key={g.id} className="flex items-center gap-2 rounded-2xl bg-foreground/[0.04] px-3 py-2"><Av src={g.avatar} name={g.name} c="w-8 h-8" /><span className="text-sm font-medium">{g.name}</span></div>)}
            <button onClick={() => go({ kind: "guests" }, "guests")} disabled={!videoGuests.length || !!busy} className="w-full h-12 rounded-full bg-primary text-white text-sm font-bold disabled:opacity-50" data-testid="battle-start-guests">{busy === "guests" ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : __t("Empezar duelo de invitados")}</button>
          </div>
        ) : (
          <div className="space-y-2" data-testid="battle-candidates">
            {cands === null ? <Loader2 className="w-5 h-5 animate-spin mx-auto" /> : cands.length === 0 ? <p className="text-sm text-muted-foreground">{__t("No hay otros lives disponibles para retar ahora.")}</p> : cands.map((c) => (
              <div key={c.live_id} className="flex items-center gap-2 rounded-2xl bg-foreground/[0.04] px-3 py-2" data-testid={`battle-cand-${c.live_id}`}>
                <Av src={c.host_avatar} name={c.host_name} />
                <div className="flex-1 min-w-0"><p className="text-sm font-semibold truncate">{c.host_name}</p><p className="text-[11px] text-muted-foreground truncate inline-flex items-center gap-1"><Eye className="w-3 h-3" />{c.viewer_count} · {c.title}</p></div>
                <button onClick={() => go({ kind: "lives", target_live_id: c.live_id }, c.live_id)} disabled={!!busy} className="h-9 px-3 rounded-full bg-primary text-white text-xs font-bold inline-flex items-center gap-1" data-testid={`battle-invite-${c.live_id}`}>{busy === c.live_id ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Swords className="w-3.5 h-3.5" />{__t("Retar")}</>}</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}

export function BattleInviteCard({ invite, plus }) {
  const [left, setLeft] = useState(30);
  const [busy, setBusy] = useState(false);
  useEffect(() => { const t0 = invite.receivedAt || Date.now(); const id = setInterval(() => { const l = Math.max(0, 30 - Math.floor((Date.now() - t0) / 1000)); setLeft(l); if (!l) plus.setBattleInvite(null); }, 250); return () => clearInterval(id); }, [invite?.id]);
  const act = async (accept) => { setBusy(true); try { await plus.respondBattle(invite.id, accept); if (accept) brunoToast.success(__t("¡Duelo aceptado!")); } catch (e) { err(e, __t("No se pudo responder")); plus.setBattleInvite(null); } finally { setBusy(false); } };
  return (
    <div className="absolute inset-x-3 z-[80] rounded-[24px] bg-[#141416]/95 text-white p-4 border border-white/10 shadow-2xl" style={{ top: "calc(var(--safe-top) + 70px)", maxWidth: 460, marginInline: "auto" }} data-testid="battle-invite-card">
      <div className="flex items-center gap-3">
        <div className="relative"><Av src={invite.from?.avatar} name={invite.from?.name} c="w-12 h-12" /><span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[#FF7000] grid place-items-center"><Swords className="w-3.5 h-3.5" /></span></div>
        <div className="flex-1 min-w-0"><p className="font-bold text-sm truncate">{invite.from?.name} {__t("te reta a un duelo")}</p><p className="text-[11px] text-white/60">{Math.round(invite.duration_s / 60)} min · {__t("responde en")} {left}s</p></div>
      </div>
      <div className="flex gap-2 mt-3">
        <button onClick={() => act(false)} disabled={busy} className="flex-1 h-10 rounded-full bg-white/10 text-sm font-semibold" data-testid="battle-decline"><X className="inline w-4 h-4 mr-1" />{__t("Ahora no")}</button>
        <button onClick={() => act(true)} disabled={busy} className="flex-1 h-10 rounded-full bg-[#FF7000] text-sm font-bold" data-testid="battle-accept">{busy ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : <><Check className="inline w-4 h-4 mr-1" />{__t("Aceptar")}</>}</button>
      </div>
    </div>
  );
}

const LAYOUTS = [["auto", LayoutGrid, "Automático"], ["grid", LayoutGrid, "Cuadrícula"], ["panel", PanelRight, "Panel lateral"], ["focus", Maximize2, "Foco"]];

export function ScreensSheet({ live, token, plus, rtc, onClose, onOpenInteract }) {
  const headers = { Authorization: `Bearer ${token}` };
  const [mine, setMine] = useState(null);
  const [picked, setPicked] = useState(plus.products.map((p) => p.id));
  const [q, setQ] = useState(""); const [found, setFound] = useState([]);
  useEffect(() => { axios.get(`${API}/lives/mine/products`, { headers }).then((r) => setMine(r.data || [])).catch(() => setMine([])); }, []);
  useEffect(() => { if (q.trim().length < 2) { setFound([]); return undefined; } const t = setTimeout(() => axios.get(`${API}/users/search`, { params: { q }, headers }).then((r) => setFound((Array.isArray(r.data) ? r.data : r.data?.users || []).slice(0, 6))).catch(() => setFound([])), 300); return () => clearTimeout(t); }, [q]);
  const lay = plus.layout?.mode || "auto";
  const setLay = (mode, focus_id) => plus.setLayout({ mode, focus_id: focus_id || null }).catch((e) => err(e, __t("No se pudo cambiar")));
  const invite = (u, mode) => axios.post(`${API}/lives/${live.id}/guest/invite`, { user_id: u.id, mode }, { headers }).then(() => brunoToast.success(`${__t("Invitación enviada a")} ${u.name || u.username}`)).catch((e) => err(e, __t("No se pudo invitar")));
  const savePins = () => plus.pinProducts(picked).then(() => brunoToast.success(__t("Productos fijados en tu live"))).catch((e) => err(e, __t("No se pudo guardar")));
  return (
    <BottomSheet open onClose={onClose} title={__t("Pantallas y tienda")} testid="screens-sheet" height="80vh">
      <div className="px-4 pb-10 space-y-5 overflow-y-auto">
        <section className="space-y-2">
          <p className="text-xs font-semibold">{__t("Distribución")}</p>
          <div className="grid grid-cols-4 gap-1.5" data-testid="layout-options">{LAYOUTS.map(([id, I, l]) => <button key={id} onClick={() => setLay(id)} className={`h-16 rounded-2xl text-[11px] font-semibold flex flex-col items-center justify-center gap-1 ${lay === id ? "bg-primary text-white" : "bg-foreground/[0.06]"}`} data-testid={`layout-${id}`}><I className="w-5 h-5" />{__t(l)}</button>)}</div>
          {lay === "focus" && <div className="flex gap-1.5 overflow-x-auto no-scrollbar">{[{ id: live.host_id, name: __t("Yo") }, ...rtc.guests].map((g) => <button key={g.id} onClick={() => setLay("focus", g.id)} className={`shrink-0 h-8 px-3 rounded-full text-xs ${plus.layout?.focus_id === g.id ? "bg-foreground text-background" : "bg-foreground/[0.06]"}`}>{g.name}</button>)}</div>}
          <p className="text-[11px] text-muted-foreground">{__t("Hasta 8 invitados en pantalla. Los comentaristas hablan sin cámara y aparecen como asientos sobre el chat.")}</p>
        </section>
        <section className="space-y-2">
          <div className="flex items-center"><p className="text-xs font-semibold">{__t("Invitados")} ({rtc.guests.length}/8)</p><button onClick={onOpenInteract} className="ml-auto text-xs text-primary font-semibold">{__t("Solicitudes")} ({rtc.guestRequests.length})</button></div>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={__t("Busca a alguien para invitar")} className="w-full h-10 rounded-xl bg-foreground/[0.06] px-3 text-sm outline-none" data-testid="screens-invite-search" />
          {found.map((u) => (
            <div key={u.id} className="flex items-center gap-2 rounded-2xl bg-foreground/[0.04] px-3 py-2"><Av src={u.avatar_url} name={u.name} c="w-8 h-8" /><span className="flex-1 text-sm truncate">{u.name || u.username}</span>
              <button onClick={() => invite(u, "video")} className="h-8 px-2.5 rounded-full bg-primary text-white text-[11px] font-semibold inline-flex items-center gap-1"><Video className="w-3.5 h-3.5" />{__t("Cámara")}</button>
              <button onClick={() => invite(u, "audio")} className="h-8 px-2.5 rounded-full bg-foreground/[0.08] text-[11px] font-semibold inline-flex items-center gap-1"><Mic className="w-3.5 h-3.5" />{__t("Voz")}</button></div>
          ))}
        </section>
        <section className="space-y-2" data-testid="screens-products">
          <p className="text-xs font-semibold inline-flex items-center gap-1"><ShoppingBag className="w-3.5 h-3.5" />{__t("Productos en vivo")} <span className="font-normal text-muted-foreground">({__t("máx. 6 de tu tienda B-Mall")})</span></p>
          {mine === null ? <Loader2 className="w-4 h-4 animate-spin" /> : mine.length === 0 ? <p className="text-[11px] text-muted-foreground">{__t("Aún no tienes productos en tu tienda.")}</p> : (
            <div className="grid grid-cols-3 gap-2">{mine.map((p) => { const on = picked.includes(p.id); return (
              <button key={p.id} onClick={() => setPicked((x) => (on ? x.filter((i) => i !== p.id) : x.length < 6 ? [...x, p.id] : x))} className={`relative rounded-2xl overflow-hidden text-left ${on ? "ring-2 ring-primary" : "ring-1 ring-border"}`} data-testid={`pin-product-${p.id}`}>
                <div className="aspect-square bg-foreground/[0.06]">{p.image && <img src={p.image} alt="" className="w-full h-full object-cover" />}</div>
                <p className="text-[10px] font-semibold px-1.5 pt-1 truncate">{p.title}</p><p className="text-[10px] text-primary font-bold px-1.5 pb-1">{p.price != null ? `$${p.price}` : ""}</p>
                {on && <span className="absolute top-1 right-1 w-5 h-5 rounded-full bg-primary text-white grid place-items-center"><Check className="w-3 h-3" /></span>}
              </button>); })}</div>
          )}
          {mine?.length > 0 && <button onClick={savePins} className="w-full h-11 rounded-full bg-primary text-white text-sm font-bold" data-testid="pin-products-save">{__t("Fijar en el live")}</button>}
        </section>
      </div>
    </BottomSheet>
  );
}

export function ProductsShelf({ products }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  if (!products?.length) return null;
  const first = products[0];
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="absolute right-3 z-[25] flex items-center gap-2 h-14 pl-1.5 pr-3 rounded-2xl bg-white/95 text-[#141416] shadow-xl max-w-[46vw]" style={{ bottom: "calc(var(--nav-reserve, 0px) + var(--safe-bottom) + 132px)" }} data-testid="live-products-chip">
        <div className="w-11 h-11 rounded-xl overflow-hidden bg-black/5 shrink-0">{first.image && <img src={first.image} alt="" className="w-full h-full object-cover" />}</div>
        <div className="min-w-0 text-left leading-tight"><p className="text-[11px] font-bold truncate">{first.title}</p><p className="text-[11px] font-black text-[#FF7000]">{first.price != null ? `$${first.price}` : ""}{products.length > 1 ? ` · +${products.length - 1}` : ""}</p></div>
        <ShoppingBag className="w-4 h-4 text-[#FF7000] shrink-0" />
      </button>
      {open && (
        <BottomSheet open onClose={() => setOpen(false)} title={__t("Productos del live")} testid="live-products-sheet" height="60vh">
          <div className="px-4 pb-8 grid grid-cols-2 gap-3 overflow-y-auto">
            {products.map((p) => (
              <button key={p.id} onClick={() => navigate(p.url)} className="rounded-2xl overflow-hidden ring-1 ring-border text-left" data-testid={`live-product-${p.id}`}>
                <div className="aspect-square bg-foreground/[0.06]">{p.image && <img src={p.image} alt="" className="w-full h-full object-cover" />}</div>
                <div className="p-2"><p className="text-xs font-semibold truncate">{p.title}</p><div className="flex items-center mt-1"><span className="text-sm font-black text-primary">{p.price != null ? `$${p.price}` : ""}</span><span className="ml-auto h-7 px-2.5 rounded-full bg-primary text-white text-[11px] font-bold grid place-items-center">{__t("Comprar")}</span></div></div>
              </button>
            ))}
          </div>
        </BottomSheet>
      )}
    </>
  );
}

export function TopGiftersSheet({ liveId, onClose }) {
  const [rows, setRows] = useState(null);
  useEffect(() => { axios.get(`${API}/lives/${liveId}/top-gifters`).then((r) => setRows(r.data || [])).catch(() => setRows([])); }, [liveId]);
  return (
    <BottomSheet open onClose={onClose} title={__t("Ranking del live")} testid="top-gifters-sheet" height="62vh">
      <div className="px-4 pb-8 space-y-2 overflow-y-auto">
        {rows === null ? <Loader2 className="w-5 h-5 animate-spin mx-auto" /> : rows.length === 0 ? <p className="text-sm text-muted-foreground text-center py-6">{__t("Aún no hay regalos. ¡El primero se lleva la corona!")}</p> : rows.map((r) => (
          <div key={r.user_id} className={`flex items-center gap-3 rounded-2xl px-3 py-2 ${r.rank <= 3 ? "bg-primary/10" : "bg-foreground/[0.04]"}`} data-testid={`top-gifter-${r.rank}`}>
            <span className={`w-7 text-center font-black ${r.rank === 1 ? "text-amber-500" : r.rank <= 3 ? "text-primary" : "text-muted-foreground"}`}>{r.rank <= 3 ? <Crown className="w-5 h-5 inline" /> : r.rank}</span>
            <Av src={r.avatar} name={r.name} />
            <span className="flex-1 text-sm font-semibold truncate">{r.name}</span>
            <span className="text-xs font-black text-primary tabular-nums">{fmtPts(r.total)} {__t("Oro")}</span>
          </div>
        ))}
      </div>
    </BottomSheet>
  );
}

/** Espectador: unirse al live con cámara (vista previa antes de pedir) o como comentarista de solo voz. */
export function JoinSheet({ live, token, rtc, invite, onClose }) {
  const [mode, setMode] = useState(invite?.mode || "video");
  const [busy, setBusy] = useState(false);
  const [prevStream, setPrevStream] = useState(null);
  const vref = useRef(null);
  const headers = { Authorization: `Bearer ${token}` };
  useEffect(() => {
    let s = null, cancelled = false;
    navigator.mediaDevices?.getUserMedia(mode === "video" ? { video: { facingMode: "user" }, audio: false } : { audio: true }).then((st) => { if (cancelled) { st.getTracks().forEach((t) => t.stop()); return; } s = st; setPrevStream(st); }).catch(() => setPrevStream(null));
    return () => { cancelled = true; s?.getTracks().forEach((t) => t.stop()); setPrevStream(null); };
  }, [mode]);
  useEffect(() => { if (vref.current && prevStream && mode === "video") { vref.current.srcObject = prevStream; vref.current.play?.().catch(() => {}); } }, [prevStream, mode]);
  const request = async () => {
    setBusy(true);
    try { const r = await axios.post(`${API}/lives/${live.id}/guest/request`, { mode }, { headers }); rtc.setGuestStatus(r.data?.accepted ? "pending" : "pending"); brunoToast.success(r.data?.accepted ? __t("¡Entrando al live!") : __t("Solicitud enviada")); onClose(); }
    catch (e) { err(e, __t("No se pudo enviar la solicitud")); } finally { setBusy(false); }
  };
  return (
    <BottomSheet open onClose={onClose} title={invite ? `${invite.host_name || ""} ${__t("te invitó")}` : __t("Unirme al live")} testid="join-sheet" height="76vh">
      <div className="px-4 pb-8 space-y-3 overflow-y-auto">
        <div className="flex gap-1.5">
          <button onClick={() => setMode("video")} className={`flex-1 h-11 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${mode === "video" ? "bg-primary text-white" : "bg-foreground/[0.06]"}`} data-testid="join-mode-video"><Video className="w-4 h-4" />{__t("Con cámara")}</button>
          <button onClick={() => setMode("audio")} className={`flex-1 h-11 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${mode === "audio" ? "bg-primary text-white" : "bg-foreground/[0.06]"}`} data-testid="join-mode-audio"><Mic className="w-4 h-4" />{__t("Comentarista (voz)")}</button>
        </div>
        <p className="text-sm font-bold text-center">{__t("¡Prepárate para salir en vivo!")}</p>
        <div className="mx-auto w-48 aspect-[3/4] rounded-[24px] overflow-hidden relative" style={{ background: "linear-gradient(160deg,#FF7000,#3a1d0a 60%,#141416)" }} data-testid="join-preview">
          {mode === "video" && prevStream ? <video ref={vref} autoPlay playsInline muted className="w-full h-full object-cover" style={{ transform: "scaleX(-1)" }} /> : (
            <div className="absolute inset-0 grid place-items-center text-white"><div className="text-center"><Mic className="w-10 h-10 mx-auto" /><p className="text-[11px] mt-2 opacity-80">{mode === "audio" ? __t("Solo tu voz y tu foto") : __t("Permite la cámara para ver tu vista previa")}</p></div></div>
          )}
        </div>
        <p className="text-[11px] text-muted-foreground text-center">{__t("Los espectadores te verán junto al anfitrión. Los regalos que te envíen son para ti y cuentan en los duelos.")}</p>
        <button onClick={request} disabled={busy} className="w-full h-12 rounded-full bg-primary text-white text-sm font-bold inline-flex items-center justify-center gap-2" data-testid="join-request">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <><UserPlus className="w-4 h-4" />{invite ? __t("Entrar ahora") : __t("Pedir unirme")}</>}</button>
      </div>
    </BottomSheet>
  );
}

export const LivePlusIcons = { Sparkles, Trophy };
