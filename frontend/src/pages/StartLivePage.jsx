/* eslint-disable react-hooks/exhaustive-deps */
/**
 * StartLivePage — host flow: setup (title · categoría · privado + código) → EN VIVO.
 * Video goes out via WebRTC to each viewer (useLiveRTC). Private lives show the
 * access-code panel (copy / share / rotate) that only the host can see.
 */
import React, { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import axios from "axios";
import { motion } from "framer-motion";
import { ArrowLeft, Radio, Lock, Globe, ShieldCheck, Copy, Share2, RefreshCw, FlipHorizontal, Mic, MicOff, Loader2, KeyRound, Disc3, Square, MonitorUp, MonitorX, Wand2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { useLiveRTC } from "@/components/live/useLiveRTC";
import { useDailyLive } from "@/components/live/useDailyLive";
import LiveModerationSheet from "@/components/live/LiveModerationSheet";
import LiveInteractSheet, { LivePollCard, GuestTiles } from "@/components/live/LiveInteractSheet";
import { Shield, Wifi, WifiOff, Pin, Sparkles, CalendarClock } from "lucide-react";
import { LiveEvents, LiveInputRow, LiveTopBar } from "@/components/live/LiveOverlay";
import PrivacyShield from "@/components/live/PrivacyShield";
import LiveSetupCard from "@/components/live/LiveSetupCard";
import LiveHostStats from "@/components/live/LiveHostStats";
import LiveFilterStrip from "@/components/live/LiveFilterStrip";
import LivePlusLayer from "@/components/live/plus/LivePlusLayer";
import { t as __t } from "@/contexts/LanguageContext";
import BrunoCamera, { brunoCameraSupported } from "@/components/camera/BrunoCamera";

const API = process.env.REACT_APP_BACKEND_URL + "/api";

export default function StartLivePage() {
  const navigate = useNavigate();
  const { token, user } = useAuth();
  // B-Gamer: /lives/start?category=gamers&game=…&game_id=…&screen=1 → directo del área de juegos (también sale en el listado de B-Live)
  const qs = new URLSearchParams(useLocation().search);
  const gamerPreset = qs.get("category") === "gamers";
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState({ title: "", description: "", category: "general", is_private: false, ticket_mode: "free", ticket_price: "", ticket_currency: "usd", anti_capture: true, allow_comments: true, allow_gifts: true, allow_likes: true, allow_share: true, record: false, cover_url: null, card_id: null });
  const payload = () => ({ ...form, ticket_price: form.is_private && form.ticket_mode === "paid" ? Number(form.ticket_price) : null, category_meta: form.category_meta || {}, hashtags: (form.description || "").match(/#[\p{L}\p{N}_]+/gu) || [] });
  useEffect(() => {
    if (!gamerPreset) return;
    setForm((f) => ({ ...f, category: "gamers", anti_capture: false, category_meta: { ...(f.category_meta || {}), ...(qs.get("game") ? { game: qs.get("game") } : {}), ...(qs.get("game_id") ? { game_id: qs.get("game_id") } : {}), area: "gamer" } }));
  }, []);
  const [live, setLive] = useState(null);
  const [starting, setStarting] = useState(false);
  const [stream, setStream] = useState(null);
  // Cámara BRUNO: estudio con filtros/efectos que entrega el video ya procesado. Respaldo: la cámara directa de antes.
  const [v2, setV2] = useState(() => brunoCameraSupported());
  const [studio, setStudio] = useState(() => brunoCameraSupported());
  const camApi = useRef(null);
  const [facing, setFacing] = useState("user");
  const [muted, setMuted] = useState(false);
  const [camError, setCamError] = useState(null);
  const [codePanel, setCodePanel] = useState(false);
  const [endConfirm, setEndConfirm] = useState(false);
  const [modOpen, setModOpen] = useState(false);
  const [interactOpen, setInteractOpen] = useState(false);
  const [scheduleAt, setScheduleAt] = useState("");
  const [upcoming, setUpcoming] = useState([]);
  useEffect(() => { if (!token) return; axios.get(`${API}/lives/upcoming`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => setUpcoming((r.data || []).filter((l) => l.is_host))).catch(() => {}); }, [token]);
  const schedule = async () => {
    if (!form.title.trim()) return brunoToast.error(__t("Escribe un título"));
    if (!scheduleAt) return brunoToast.error(__t("Elige fecha y hora"));
    try { const r = await axios.post(`${API}/lives/schedule`, { ...payload(), scheduled_at: new Date(scheduleAt).toISOString() }, { headers: { Authorization: `Bearer ${token}` } }); setUpcoming((p) => [...p, { ...r.data, is_host: true }]); setScheduleAt(""); brunoToast.success(__t("Live programado"), { description: __t("Quienes toquen «Avisarme» recibirán recordatorio.") }); }
    catch (e) { brunoToast.error(e?.response?.data?.detail || "No se pudo programar"); }
  };
  const goLive = async (id) => {
    try { if (!v2) stream?.getTracks().forEach((t) => t.stop()); const r = await axios.post(`${API}/lives/${id}/go-live`, {}, { headers: { Authorization: `Bearer ${token}` } }); setLive(r.data); setUpcoming((p) => p.filter((l) => l.id !== id)); }
    catch (e) { brunoToast.error(e?.response?.data?.detail || "No se pudo iniciar"); openCamera(); }
  };
  const [elapsed, setElapsed] = useState(0);
  const videoRef = useRef(null);
  const headers = { Authorization: `Bearer ${token}` };

  useEffect(() => { axios.get(`${API}/lives/categories`).then((r) => setCategories(r.data || [])).catch(() => {}); }, []);

  // Resume an already running live (page refresh)
  useEffect(() => {
    if (!token) return;
    axios.get(`${API}/lives/mine/active`, { headers }).then((r) => { if (r.data?.id) setLive(r.data); }).catch(() => {});
  }, [token]);

  const openCamera = async (face = facing) => {
    if (v2) { if (!camApi.current?.isLive?.()) setStudio(true); return; }
    stream?.getTracks().forEach((t) => t.stop());
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: face, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: true });
      setStream(s); setCamError(null);
    } catch (e) { setCamError(e?.name === "NotAllowedError" ? __t("Permite el acceso a cámara y micrófono para transmitir") : __t("No se pudo acceder a la cámara")); }
  };
  useEffect(() => { if (!v2) openCamera(); return () => { if (!v2) stream?.getTracks().forEach((t) => t.stop()); }; }, [v2]);
  const rtc = useLiveRTC({ liveId: live?.id, token, role: "host", enabled: !!live });
  const [filterOpen, setFilterOpen] = useState(false);
  useEffect(() => { const on = () => setInteractOpen(true); window.addEventListener("bruno:live-open-interact", on); return () => window.removeEventListener("bruno:live-open-interact", on); }, []);
  const [liveFilter, setLiveFilter] = useState("none");
  const daily = useDailyLive({ url: live?.rtc?.url, token: live?.rtc?.token, role: "host", hostId: user?.id, enabled: !!live?.rtc, inputStream: v2 ? stream : null });
  const liveRef = useRef(null); liveRef.current = live;
  const studioLive = v2 ? {
    onLiveStart: (s) => { setStream(s); setCamError(null); setStudio(false); if (liveRef.current) daily.setInputStream(s); },
    // «Terminar» dentro del estudio: si ya estamos en directo, la cámara se rehace al instante para no cortar la transmisión.
    onLiveEnd: () => { if (liveRef.current) camApi.current?.startLive?.(); else setStream(null); },
    onCloseRequest: () => { if (camApi.current?.isLive?.()) setStudio(false); else if (!liveRef.current) navigate(-1); else setStudio(false); },
  } : null;

  useEffect(() => {
    const v = videoRef.current; if (!v) return;
    const src = live ? daily.localStream : stream;
    if (v.srcObject !== src) { v.srcObject = src || null; v.play?.().catch(() => {}); }
  }, [stream, live, daily.localStream, studio]);
  useEffect(() => { if (live && !v2) { stream?.getTracks().forEach((t) => t.stop()); } }, [live]);
  useEffect(() => { if (live) daily.setMic(!muted); else stream?.getAudioTracks().forEach((t) => (t.enabled = !muted)); }, [muted, stream, live, daily.state]);
  useEffect(() => {
    if (!live?.started_at) return;
    const t0 = new Date(live.started_at).getTime();
    const tick = () => setElapsed(Math.max(0, Math.floor((Date.now() - t0) / 1000)));
    tick(); const id = setInterval(tick, 1000); return () => clearInterval(id);
  }, [live?.started_at]);
  const fmtDur = (s) => `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

  const flip = () => { if (v2) { setStudio(true); return; } if (live) { setLiveFilter("none"); return daily.cycleCamera(); } const f = facing === "user" ? "environment" : "user"; setFacing(f); openCamera(f); };

  // Crear → sala en estado "preparando" → Daily confirma que publicamos → /start → EN DIRECTO. Nunca se lista antes.
  const start = async () => {
    if (!form.title.trim()) return brunoToast.error(__t("Ponle un título a tu live"));
    if (!stream) return brunoToast.error(__t("Activa la cámara primero"));
    setStarting(true);
    try { if (!v2) stream?.getTracks().forEach((t) => t.stop()); const r = await axios.post(`${API}/lives`, payload(), { headers }); setLive(r.data); if (r.data.is_private) setCodePanel(true); }
    catch (e) { brunoToast.error(e?.response?.data?.detail || "No se pudo preparar el live"); openCamera(); }
    setStarting(false);
  };
  const confirmedRef = useRef(false);
  useEffect(() => {
    if (!live || live.status !== "preparing" || daily.state !== "connected" || confirmedRef.current) return;
    confirmedRef.current = true;
    axios.post(`${API}/lives/${live.id}/start`, {}, { headers }).then((r) => { setLive((l) => ({ ...l, ...r.data, rtc: l.rtc })); brunoToast.success(__t("¡Estás en directo!")); if (form.record) toggleRecording(true); })
      .catch((e) => { confirmedRef.current = false; brunoToast.error(e?.response?.data?.detail || "No se pudo confirmar el inicio"); });
  }, [live?.status, daily.state]);
  useEffect(() => {
    if (!live?.id || !["live", "preparing"].includes(live.status)) return;
    const id = setInterval(() => axios.post(`${API}/lives/${live.id}/heartbeat`, {}, { headers }).catch(() => {}), 20000);
    return () => clearInterval(id);
  }, [live?.id, live?.status]);
  // Moderación detuvo el live (o el servidor lo cerró): liberar cámara y llevar al resumen.
  useEffect(() => {
    if (!rtc.ended || !live?.id || live.status !== "live") return;
    stream?.getTracks().forEach((t) => t.stop());
    brunoToast.error(rtc.endedReason === "admin_stopped" ? __t("Tu live fue detenido por moderación") : __t("El live terminó"), { description: rtc.endedMessage || undefined });
    navigate(`/lives/${live.id}/summary`, { replace: true });
  }, [rtc.ended]);
  const cancelPrep = async () => {
    try { await axios.post(`${API}/lives/${live.id}/cancel`, {}, { headers }); } catch (_) { /* ignore */ }
    confirmedRef.current = false; setLive(null); openCamera();
  };
  const end = async () => {
    const id = live.id;
    try { await axios.post(`${API}/lives/${id}/end`, {}, { headers }); } catch (_) { /* ignore */ }
    stream?.getTracks().forEach((t) => t.stop());
    daily.localStream?.getTracks?.().forEach((t) => t.stop());
    brunoToast.success(__t("Live finalizado"));
    navigate(`/lives/${id}/summary`, { replace: true });
  };
  const [recBusy, setRecBusy] = useState(false);
  const toggleRecording = async (forceStart = false) => {
    if (recBusy) return; setRecBusy(true);
    try {
      const r = await axios.post(`${API}/lives/${live.id}/recording/${rtc.recording && forceStart !== true ? "stop" : "start"}`, {}, { headers });
      rtc.setRecording(r.data?.status === "recording");
      brunoToast.success(r.data?.status === "recording" ? __t("Grabación iniciada") : __t("Grabación detenida"), { description: r.data?.status === "recording" ? __t("Los participantes ven el aviso REC. Al terminar podrás publicarla como video.") : __t("Puedes volver a grabar cuando quieras.") });
    } catch (e) { brunoToast.error(__t("No se pudo grabar"), { description: e?.response?.data?.detail || "Inténtalo de nuevo" }); }
    finally { setRecBusy(false); }
  };
  const rotate = async () => {
    try { const r = await axios.post(`${API}/lives/${live.id}/rotate-code`, {}, { headers }); setLive((l) => ({ ...l, access_code: r.data.access_code })); brunoToast.success(__t("Código renovado")); }
    catch (_) { brunoToast.error(__t("No se pudo renovar")); }
  };
  const copyCode = async () => { try { await navigator.clipboard.writeText(live.access_code); brunoToast.success(__t("Código copiado")); } catch (_) { /* ignore */ } };
  const shareInvite = async () => {
    const url = `${window.location.origin}/lives/${live.id}?code=${live.access_code}`;
    const text = `Únete a mi live privado en BRUNO · Código: ${live.access_code}`;
    if (navigator.share) { try { await navigator.share({ title: __t("Live privado BRUNO"), text, url }); } catch (_) { /* cancelled */ } }
    else { try { await navigator.clipboard.writeText(`${text}\n${url}`); brunoToast.success(__t("Invitación copiada")); } catch (_) { /* ignore */ } }
  };

  const stage = (
    <div className="live-stage absolute inset-0 bg-black">
      <video ref={videoRef} autoPlay playsInline muted className="absolute inset-0 w-full h-full object-cover" style={{ transform: facing === "user" && !v2 ? "scaleX(-1)" : undefined }} data-testid="live-host-video" />
      {v2 && !stream && !live && !studio && <button type="button" onClick={() => setStudio(true)} className="absolute inset-0 grid place-items-center text-white text-sm font-semibold" data-testid="live-open-studio">{__t("Activa la cámara primero")}</button>}
      {camError && !live && <div className="absolute inset-0 grid place-items-center text-white text-sm text-center px-8">{camError}</div>}
      {live && daily.error && <div className="absolute inset-0 grid place-items-center text-white text-sm text-center px-8" data-testid="live-host-error">{daily.error}</div>}
    </div>
  );

  /* ─── EN VIVO ─── */
  if (live) {
    return (
      <>
      {v2 && <BrunoCamera key="bruno-studio" mode="live" startWith="camera" apiRef={camApi} live={studioLive} hidden={!studio} onFail={() => { setV2(false); setStudio(false); }} onClose={() => navigate(-1)} />}
      <div className="fixed inset-0 bg-black overflow-hidden" data-testid="live-host-page">
        <PrivacyShield active={!!live.is_private && !!live.anti_capture} label={`BRUNO · ${user?.name || "host"} · anfitrión`}>
          {stage}
        </PrivacyShield>
        {/* Estado: duración + conexión */}
        <div className="absolute left-3 z-30 flex items-center gap-2" style={{ top: "calc(var(--safe-top) + 64px)" }} data-testid="live-host-status">
          <span className="h-7 px-2.5 rounded-full bg-black/50 text-white text-[11px] font-mono inline-flex items-center" data-testid="live-host-duration">{fmtDur(elapsed)}</span>
          {rtc.recording && <span className="h-7 px-2.5 rounded-full bg-red-600 text-white text-[11px] font-bold inline-flex items-center gap-1" data-testid="live-rec-badge"><span className="w-2 h-2 rounded-full bg-white animate-pulse" /> REC</span>}
          <span className={`h-7 px-2.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 ${daily.state === "connected" ? "bg-emerald-500/85 text-white" : daily.state === "error" ? "bg-red-500/85 text-white" : "bg-amber-500/90 text-black"}`} data-testid="live-host-connection" data-state={daily.state}>
            {daily.state === "connected" ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
            {live.status === "preparing" ? "Preparando…" : daily.state === "connected" ? (daily.quality === "good" ? __t("EN DIRECTO") : __t("Señal débil")) : daily.state === "interrupted" ? "Reconectando…" : daily.state === "error" ? __t("Sin conexión") : __t("Conectando…")}
          </span>
        </div>
        <LiveTopBar live={live} viewerCount={rtc.viewerCount} hostOnline={rtc.connected} onClose={() => setEndConfirm(true)}
          right={live.is_private && <button onClick={() => setCodePanel((v) => !v)} className="h-9 px-3 rounded-full bg-primary text-white text-xs font-bold inline-flex items-center gap-1" data-testid="live-code-toggle"><KeyRound className="w-3.5 h-3.5" /> {__t("Código")}</button>} />

        {live.status === "preparing" && (
          <div className="absolute inset-0 z-[55] bg-black/55 backdrop-blur-sm grid place-items-center p-6" data-testid="live-preparing">
            <div className="w-full max-w-xs rounded-3xl bg-card text-foreground p-5 text-center space-y-3">
              {daily.state === "error" ? <><p className="font-bold">{__t("No se pudo conectar la cámara al servidor")}</p><p className="text-xs text-muted-foreground">{daily.error}</p></> : <><Loader2 className="w-6 h-6 animate-spin mx-auto text-primary" /><p className="font-bold">{__t("Preparando tu live…")}</p><p className="text-xs text-muted-foreground">{__t("Conectando cámara y micrófono. Pasarás a EN DIRECTO solo cuando el servidor confirme la señal.")}</p></>}
              <div className="flex gap-2">
                <button onClick={cancelPrep} className="flex-1 h-10 rounded-full bg-foreground/[0.06] text-sm font-semibold" data-testid="live-prep-cancel">{__t("Cancelar")}</button>
                {daily.state === "error" && <button onClick={() => { const l = live; setLive(null); setTimeout(() => setLive({ ...l }), 50); }} className="flex-1 h-10 rounded-full bg-primary text-white text-sm font-semibold" data-testid="live-prep-retry">{__t("Reintentar")}</button>}
              </div>
            </div>
          </div>
        )}
        {endConfirm && (
          <div className="absolute inset-0 z-[60] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-4" data-testid="live-end-confirm" onClick={() => setEndConfirm(false)}>
            <div className="w-full max-w-sm rounded-3xl bg-card text-foreground p-5 space-y-3" style={{ marginBottom: "var(--safe-bottom)" }} onClick={(e) => e.stopPropagation()}>
              <h3 className="font-bold text-lg">{__t("¿Finalizar la transmisión?")}</h3>
              <p className="text-sm text-muted-foreground">{__t("Se cerrará para todos los espectadores")}{rtc.recording ? __t(", se detendrá la grabación") : ""} {__t("y se apagarán tu cámara y micrófono. Verás el resumen al terminar.")}</p>
              <div className="flex gap-2 pt-1">
                <button onClick={() => setEndConfirm(false)} className="flex-1 h-11 rounded-full bg-foreground/[0.06] text-sm font-semibold" data-testid="live-end-cancel">{__t("Cancelar")}</button>
                <button onClick={() => { setEndConfirm(false); end(); }} className="flex-1 h-11 rounded-full bg-destructive text-white text-sm font-semibold" data-testid="live-end-confirm-btn">{__t("Finalizar")}</button>
              </div>
            </div>
          </div>
        )}

        <LiveFilterStrip open={filterOpen} onClose={() => setFilterOpen(false)} current={liveFilter} onPick={async (f) => { const ok = await daily.setFilter(f.filter); if (ok !== false) setLiveFilter(f.id); return ok; }} />
        {/* Host controls */}
        <div className="absolute right-3 z-30 flex flex-col gap-2" style={{ top: "calc(var(--safe-top) + 64px)" }}>
          <button onClick={flip} className="w-10 h-10 rounded-full bg-black/45 text-white grid place-items-center" data-testid="live-flip-btn"><FlipHorizontal className="w-5 h-5" /></button>
          <button onClick={() => (v2 ? setStudio(true) : setFilterOpen((v) => !v))} className={`w-10 h-10 rounded-full grid place-items-center ${liveFilter !== "none" ? "bg-primary text-white" : "bg-black/45 text-white"}`} aria-label={__t("Filtros")} data-testid="live-filters-btn"><Wand2 className="w-5 h-5" /></button>
          {typeof navigator !== "undefined" && navigator.mediaDevices?.getDisplayMedia && (
            <button onClick={async () => { try { if (daily.screenOn) daily.stopScreen(); else await daily.startScreen(); } catch (e) { brunoToast.error(__t("No se pudo proyectar la pantalla"), { description: e?.message }); } }}
              className={`w-10 h-10 rounded-full grid place-items-center ${daily.screenOn ? "bg-emerald-500 text-white" : "bg-black/45 text-white"}`} aria-label={daily.screenOn ? __t("Dejar de proyectar") : __t("Proyectar pantalla")} title={daily.screenOn ? __t("Dejar de proyectar") : __t("Proyectar pantalla")} data-testid="live-screen-btn">
              {daily.screenOn ? <MonitorX className="w-5 h-5" /> : <MonitorUp className="w-5 h-5" />}
            </button>
          )}
          <button onClick={() => setMuted((m) => !m)} className={`w-10 h-10 rounded-full grid place-items-center ${muted ? "bg-red-500 text-white" : "bg-black/45 text-white"}`} data-testid="live-mute-btn">{muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}</button>
          <button onClick={toggleRecording} disabled={recBusy} className={`w-10 h-10 rounded-full grid place-items-center ${rtc.recording ? "bg-red-600 text-white" : "bg-black/45 text-white"}`} data-testid="live-record-btn" aria-label={rtc.recording ? __t("Detener grabación") : __t("Grabar live")} title={rtc.recording ? __t("Detener grabación") : __t("Grabar para publicar después")}>{recBusy ? <Loader2 className="w-5 h-5 animate-spin" /> : rtc.recording ? <Square className="w-4 h-4 fill-current" /> : <Disc3 className="w-5 h-5" />}</button>
          <button onClick={() => setModOpen(true)} className="w-10 h-10 rounded-full bg-black/45 text-white grid place-items-center" data-testid="live-moderation-btn" aria-label={__t("Moderación")}><Shield className="w-5 h-5" /></button>
          <button onClick={() => setInteractOpen(true)} className="relative w-10 h-10 rounded-full bg-black/45 text-white grid place-items-center" data-testid="live-interact-btn" aria-label={__t("Interacción")}><Sparkles className="w-5 h-5" />{rtc.guestRequests.length > 0 && <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-primary text-[10px] grid place-items-center" data-testid="live-guest-badge">{rtc.guestRequests.length}</span>}</button>
          {daily.devices.cameras.length > 1 && (
            <select onChange={(e) => daily.setVideoDevice(e.target.value)} className="w-10 h-10 rounded-full bg-black/45 text-white text-[0px] appearance-none text-center" title={__t("Elegir cámara")} data-testid="live-camera-select">
              {daily.devices.cameras.map((c) => <option key={c.deviceId} value={c.deviceId} className="text-sm text-black">{c.label || "Cámara"}</option>)}
            </select>
          )}
        </div>
        {live.status === "live" && !codePanel && <LiveHostStats liveId={live.id} token={token} elapsed={fmtDur(elapsed)} connection={daily.state === "connected" ? "estable" : daily.state} />}
        {rtc.pinned && <div className="absolute left-3 right-16 z-30 rounded-2xl bg-primary/90 text-white px-3 py-2 text-xs flex items-start gap-2" style={{ top: "calc(var(--safe-top) + 140px)" }} data-testid="live-pinned-bar"><Pin className="w-3.5 h-3.5 mt-0.5 shrink-0" /><span className="truncate"><b>{rtc.pinned.user_name}</b>: {rtc.pinned.text}</span></div>}
        <LivePlusLayer live={live} token={token} user={user} rtc={rtc} daily={daily} isHost hostStream={daily.localStream || stream} />
        {rtc.poll?.id && <LivePollCard poll={rtc.poll} liveId={live.id} token={token} canModerate onClose={() => rtc.setPoll(null)} />}
        {interactOpen && <LiveInteractSheet live={live} token={token} rtc={rtc} canModerate isHost userId={user?.id} onClose={() => setInteractOpen(false)} initialTab={rtc.guestRequests.length ? "guests" : "poll"} />}
        {modOpen && <LiveModerationSheet live={live} events={rtc.events} pinned={rtc.pinned} mutedIds={rtc.mutedIds} isHost token={token} onClose={() => setModOpen(false)} onLiveChange={(patch) => setLive((l) => ({ ...l, ...patch }))} />}

        {live.is_private && codePanel && (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="absolute left-3 right-3 z-30 bruno-glass rounded-[24px] border p-4" style={{ top: "calc(var(--safe-top) + 64px)", maxWidth: 420 }} data-testid="live-code-panel">
            <div className="flex items-center gap-2 mb-2"><Lock className="w-4 h-4 text-primary" /><p className="text-sm font-semibold">{__t("Live privado")}</p><span className="ml-auto text-[10px] text-muted-foreground inline-flex items-center gap-1"><ShieldCheck className="w-3 h-3 text-emerald-500" /> {__t("Anti-captura")}</span></div>
            <p className="text-[11px] text-muted-foreground mb-2">{__t("Solo quien tenga este código puede entrar. Compártelo únicamente con tus invitados.")}</p>
            <div className="flex items-center gap-2">
              <div className="flex-1 h-12 rounded-2xl bg-foreground/[0.06] grid place-items-center font-mono text-2xl tracking-[0.35em] font-bold" data-testid="live-access-code">{live.access_code}</div>
              <button onClick={copyCode} className="w-12 h-12 rounded-2xl bg-foreground/[0.06] grid place-items-center" data-testid="live-code-copy"><Copy className="w-5 h-5" /></button>
              <button onClick={shareInvite} className="w-12 h-12 rounded-2xl bg-primary text-white grid place-items-center" data-testid="live-code-share"><Share2 className="w-5 h-5" /></button>
            </div>
            <button onClick={rotate} className="mt-2 text-[11px] text-muted-foreground inline-flex items-center gap-1" data-testid="live-code-rotate"><RefreshCw className="w-3 h-3" /> {__t("Generar nuevo código (invalida el anterior)")}</button>
          </motion.div>
        )}

        <LiveEvents events={rtc.events} hearts={rtc.hearts} />
        <LiveInputRow liveId={live.id} token={token} allowGifts={false} isHost onHeart={rtc.sendHeart} />
      </div>
      </>
    );
  }

  /* ─── SETUP ─── */
  return (
    <>
      {v2 && <BrunoCamera key="bruno-studio" mode="live" startWith="camera" apiRef={camApi} live={studioLive} hidden={!studio} onFail={() => { setV2(false); setStudio(false); }} onClose={() => navigate(-1)} />}
    <div className="fixed inset-0 bg-black overflow-hidden" data-testid="live-setup-page">
      {stage}
      <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-transparent to-black/80 pointer-events-none" />
      <div className="absolute inset-x-0 z-30 flex items-center px-3" style={{ top: "calc(var(--safe-top) + 10px)" }}>
        <button onClick={() => navigate(-1)} className="w-10 h-10 rounded-full bg-black/45 text-white grid place-items-center" data-testid="live-setup-back"><ArrowLeft className="w-5 h-5" /></button>
        <p className="mx-auto text-white font-bold text-sm inline-flex items-center gap-1.5"><Radio className="w-4 h-4 text-red-500" /> {__t("Nuevo live")}</p>
        <button onClick={flip} className="w-10 h-10 rounded-full bg-black/45 text-white grid place-items-center" data-testid="live-setup-flip"><FlipHorizontal className="w-5 h-5" /></button>
      </div>

      <LiveSetupCard form={form} setForm={setForm} categories={categories} videoRef={videoRef} onStart={start} starting={starting} camError={camError} upcoming={upcoming} onGoLive={goLive} scheduleAt={scheduleAt} setScheduleAt={setScheduleAt} onSchedule={schedule} />
    </div>
    </>
  );
}
