/* eslint-disable react-hooks/exhaustive-deps */
/**
 * LiveViewerPage — watch a live (public or private-with-code).
 *  /lives/:liveId[?code=XXXXXX]   ·   /lives/join?code=XXXXXX (resolves the live by code)
 */
import React, { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import axios from "axios";
import { Loader2, Lock, KeyRound, Radio, VolumeX, Volume2, ArrowLeft, Share2, Flag, UserPlus, Check, Pin, WifiOff, Shield } from "lucide-react";
import { useDailyLive } from "@/components/live/useDailyLive";
import LiveModerationSheet from "@/components/live/LiveModerationSheet";
import LiveInteractSheet, { LivePollCard, GuestTiles } from "@/components/live/LiveInteractSheet";
import { Sparkles, Hand } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useBrunoCheckout } from "@/hooks/useBrunoCheckout";
import { QuoteCard } from "@/components/money/QuoteCard";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { useLiveRTC } from "@/components/live/useLiveRTC";
import { LiveEvents, LiveInputRow, LiveTopBar } from "@/components/live/LiveOverlay";
import PrivacyShield from "@/components/live/PrivacyShield";
import LiveWaitingRoom from "@/components/live/LiveWaitingRoom";
import { t as __t } from "@/contexts/LanguageContext";
import { shareContent } from "@/lib/share";
import LiveReportSheet from "@/components/live/LiveReportSheet";
import LivePlusLayer from "@/components/live/plus/LivePlusLayer";
import { PictureInPicture2 } from "lucide-react";
import { CategoryMetaView, RelatedByCategory, useLiveCategories, CATEGORY_ICONS } from "@/components/live/CategoryKit";

const API = process.env.REACT_APP_BACKEND_URL + "/api";

export default function LiveViewerPage() {
  const { liveId } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { token, user, isLoading: authLoading } = useAuth();
  const [live, setLive] = useState(null);
  const [loading, setLoading] = useState(true);
  const [code, setCode] = useState((params.get("code") || "").toUpperCase());
  const [joined, setJoined] = useState(false);
  const [joining, setJoining] = useState(false);
  const [ticket, setTicket] = useState(null);
  const checkout = useBrunoCheckout();
  const [muted, setMuted] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [rtcInfo, setRtcInfo] = useState(null);
  const [following, setFollowing] = useState(false);
  const [isMod, setIsMod] = useState(false);
  // El anfitrión puede nombrarte/quitarte como moderador en caliente
  useEffect(() => {
    const on = (e) => { setIsMod(!!e.detail?.is_moderator); brunoToast.success(e.detail?.is_moderator ? __t("Ahora eres moderador de este live") : __t("Ya no eres moderador")); };
    window.addEventListener("bruno:live-mod-status", on);
    return () => window.removeEventListener("bruno:live-mod-status", on);
  }, []);
  const [modOpen, setModOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [relatedOpen, setRelatedOpen] = useState(false);
  const cats = useLiveCategories();
  const [interactOpen, setInteractOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [stageOn, setStageOn] = useState(false);
  const [needsGesture, setNeedsGesture] = useState(false);
  const videoRef = useRef(null);
  const tapRef = useRef(0);
  const [bursts, setBursts] = useState([]);
  const tapBurst = (e) => { const id = `${Date.now()}-${Math.random()}`; setBursts((b) => [...b.slice(-12), { id, x: e.clientX, y: e.clientY }]); setTimeout(() => setBursts((b) => b.filter((x) => x.id !== id)), 900); };
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const isJoinRoute = liveId === "join";

  // Resolve by code when arriving via /lives/join?code=
  useEffect(() => {
    if (!isJoinRoute) return;
    const c = (params.get("code") || "").toUpperCase();
    if (!c) { navigate("/lives"); return; }
    axios.get(`${API}/lives/by-code/${c}`).then((r) => navigate(`/lives/${r.data.id}?code=${c}`, { replace: true })).catch(() => { brunoToast.error(__t("Código inválido o live finalizado")); navigate("/lives"); });
  }, [isJoinRoute]);

  useEffect(() => {
    if (isJoinRoute || authLoading) return;
    if (!token) { navigate(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`); return; }
    axios.get(`${API}/lives/${liveId}`, { headers }).then((r) => {
      setLive(r.data); setIsMod(!!r.data.is_moderator);
      if (r.data.is_host) navigate("/lives/start", { replace: true });
      if (r.data.host_id) axios.get(`${API}/users/${r.data.host_id}/profile`, { headers }).then((p) => setFollowing(!!p.data?.is_following)).catch(() => {});
    }).catch(() => setNotFound(true)).finally(() => setLoading(false));
  }, [liveId, token, authLoading]);

  // Auto-join when public or when the code came in the URL
  useEffect(() => {
    if (!live || joined || joining) return;
    if (!live.requires_code || code.length === 6) join();
  }, [live]);

  const [ageGate, setAgeGate] = useState(null); // null | "ask" | "blocked"
  const [birth, setBirth] = useState("");
  const [gateError, setGateError] = useState(null);
  const saveBirth = async () => {
    try { const r = await axios.post(`${API}/users/me/birth-date`, { birth_date: birth }, { headers }); if (!r.data.is_adult) return setAgeGate("blocked"); setAgeGate(null); join(); }
    catch (e) { const d = e?.response?.data?.detail; brunoToast.error(typeof d === "string" ? d : d?.message || "Fecha no válida"); }
  };
  const join = async () => {
    setJoining(true); setGateError(null);
    try {
      const r = await axios.post(`${API}/lives/${liveId}/join`, { access_code: code || null }, { headers });
      setLive((l) => ({ ...l, ...r.data.live }));
      setIsMod(!!r.data.is_moderator);
      setRtcInfo(r.data.rtc || null);
      setJoined(true);
    } catch (e) {
      const d = e?.response?.data?.detail;
      if (e?.response?.status === 402 && d?.code === "ticket_required") { setLive((l) => ({ ...l, requires_code: false })); setTicket({ price_minor: d.price_minor, currency: d.currency }); const q = await checkout.getQuote({ kind: "live_ticket", ref_id: liveId }); if (!q) setTicket(null); }
      else if (d?.code === "birth_date_required") setAgeGate("ask");
      else if (d?.code === "underage") setAgeGate("blocked");
      else { setGateError((typeof d === "string" ? d : d?.message) || "No se pudo entrar al live"); if (d?.code !== "pin_invalid" && d?.code !== "pin_locked") brunoToast.error((typeof d === "string" ? d : d?.message) || "No se pudo entrar al live"); }
    }
    setJoining(false);
  };
  // Paid live: show the ticket gate straight away (code alone never grants access)
  useEffect(() => { if (live?.requires_ticket && !joined && !ticket && params.get("paid") !== "1") { setTicket({ price: live.ticket_price }); checkout.getQuote({ kind: "live_ticket", ref_id: liveId }); } /* eslint-disable-next-line */ }, [live?.id, live?.requires_ticket]);
  // Auto-join after returning from a paid ticket checkout
  useEffect(() => { if (params.get("paid") === "1" && live && !joined) { join(); } /* eslint-disable-next-line */ }, [live?.id]);

  const rtc = useLiveRTC({ liveId, token, role: "viewer", accessCode: live?.requires_code ? code : null, enabled: joined && !!live });
  const asGuest = rtc.guestStatus === "accepted" && !!rtc.guestRtc?.token;
  const daily = useDailyLive({ url: asGuest ? rtc.guestRtc.url : rtcInfo?.url, token: asGuest ? rtc.guestRtc.token : rtcInfo?.token, role: asGuest ? "guest" : "viewer", audioOnly: asGuest && rtc.guestRtc?.mode === "audio", hostId: live?.host_id, enabled: joined && !!(asGuest || rtcInfo) });
  useEffect(() => { if (rtc.guestStatus === "accepted") brunoToast.success(__t("¡Estás en el live!"), { description: __t("Tu cámara y micrófono ahora se transmiten.") }); if (rtc.guestStatus === "rejected") brunoToast.info?.("El anfitrión no aceptó tu solicitud"); }, [rtc.guestStatus]);
  const remoteStream = daily.remoteStream;
  const liveStatus = !rtc.hostOnline ? "paused" : (remoteStream || stageOn) ? "live" : (joined && !rtcInfo && !asGuest) ? "unavailable" : "connecting";

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.srcObject = remoteStream || null;
    if (!remoteStream) return;
    const kick = () => v.play().then(() => setNeedsGesture(false)).catch(() => setNeedsGesture(true));
    kick();
    const t = setTimeout(kick, 400);
    v.addEventListener("loadedmetadata", kick);
    return () => { clearTimeout(t); v.removeEventListener("loadedmetadata", kick); };
  }, [remoteStream, muted]);
  useEffect(() => { if (rtc.ended) { brunoToast.info?.("El live ha terminado"); setTimeout(() => navigate("/lives"), 1200); } }, [rtc.ended]);
  useEffect(() => { if (rtc.kicked) { setJoined(false); } }, [rtc.kicked]);

  const toggleFollow = async () => {
    if (!live?.host_id) return;
    const next = !following; setFollowing(next);
    try { await axios.post(`${API}/users/${live.host_id}/follow`, {}, { headers }); brunoToast.success(next ? `Ahora sigues a ${live.host_name}` : __t("Dejaste de seguir")); }
    catch (_) { setFollowing(!next); brunoToast.error(__t("No se pudo actualizar")); }
  };
  const shareLive = () => {
    const url = `${window.location.origin}/lives/${liveId}${live?.requires_code && code ? `?code=${code}` : ""}`;
    shareContent({ title: live?.title || "Live en BRUNO", text: `${live?.host_name} ${__t("está en vivo en BRUNO")}`, url, kind: "live" });
  };
  const reportLive = () => setReportOpen(true);
  const openHost = () => { if (live?.host_id) navigate(`/profile/${live.host_id}`); };
  // Historial del chat del live al entrar (los nuevos llegan por WS)
  useEffect(() => {
    if (!joined || !liveId) return;
    axios.get(`${API}/lives/${liveId}/comments`, { params: { limit: 50 }, headers }).then((r) => {
      rtc.seedEvents((Array.isArray(r.data) ? r.data : []).map((c) => ({ kind: "comment", ...c })));
    }).catch(() => {});
  }, [joined, liveId]);
  useEffect(() => { if (live?.hearts_count != null && rtc.heartsCount == null) rtc.setHeartsCount(live.hearts_count); }, [live?.hearts_count]);
  useEffect(() => { if (rtc.denied) { setJoined(false); brunoToast.error(__t("Código de acceso rechazado")); } }, [rtc.denied]);
  useEffect(() => () => { if (joined && token) axios.post(`${API}/lives/${liveId}/leave`, {}, { headers }).catch(() => {}); }, [joined]);
  // Salir: detiene la reproducción de inmediato (audio incluido) y vuelve a la pantalla anterior o a /lives.
  const leaveLive = () => {
    const v = videoRef.current;
    if (v) { try { v.pause(); v.srcObject = null; v.removeAttribute("src"); } catch (_) { /* ignore */ } }
    if (window.history.length > 1) navigate(-1); else navigate("/lives", { replace: true });
  };

  if (isJoinRoute || loading || authLoading) return <div className="fixed inset-0 bg-black grid place-items-center"><Loader2 className="w-8 h-8 text-white animate-spin" /></div>;

  if (rtc.kicked) {
    return (
      <div className="fixed inset-0 bg-black grid place-items-center text-white p-8" data-testid="live-kicked-page">
        <div className="text-center"><Shield className="w-10 h-10 mx-auto mb-3 text-white/60" /><p className="font-bold">{__t("El anfitrión te expulsó de este live")}</p>
          <button onClick={() => navigate("/lives")} className="mt-4 px-5 h-10 rounded-full bg-white text-black text-sm font-semibold">{__t("Ver otros lives")}</button></div>
      </div>
    );
  }

  if (notFound || (live && live.status !== "live")) {
    return (
      <div className="fixed inset-0 bg-black grid place-items-center text-white p-8" data-testid="live-ended-page">
        <div className="text-center"><Radio className="w-10 h-10 mx-auto mb-3 text-white/60" /><p className="font-bold">{__t("Este live ha terminado")}</p>
          <button onClick={() => navigate("/lives")} className="mt-4 px-5 h-10 rounded-full bg-white text-black text-sm font-semibold">{__t("Ver otros lives")}</button></div>
      </div>
    );
  }

  /* Paid ticket gate — access is only granted server-side after the payment is confirmed */
  if (ticket && !joined) {
    return (
      <div className="fixed inset-0 bg-black overflow-hidden" data-testid="live-ticket-gate">
        <button onClick={() => navigate(-1)} className="absolute left-3 z-10 w-10 h-10 rounded-full bg-black/45 text-white grid place-items-center" style={{ top: "calc(var(--safe-top) + 10px)" }} aria-label={__t("Volver")}><ArrowLeft className="w-5 h-5" /></button>
        <div className="absolute inset-x-4 top-1/2 -translate-y-1/2 bruno-glass rounded-[28px] border p-5 text-center space-y-3" style={{ maxWidth: 420, marginInline: "auto" }}>
          <div className="w-14 h-14 mx-auto rounded-full bg-primary/15 grid place-items-center"><Lock className="w-6 h-6 text-primary" /></div>
          <p className="font-bold">{__t("Live privado de pago")}</p>
          <p className="text-sm text-muted-foreground">{live?.host_name} {__t("cobra entrada para este live. El acceso se activa solo cuando el pago está confirmado.")}</p>
          <QuoteCard quote={checkout.quote} busy={checkout.busy} error={checkout.error} couponError={checkout.couponError} onApplyCoupon={checkout.applyCoupon} cta={__t("Comprar entrada")} onPay={() => checkout.pay({ kind: "live_ticket", ref_id: liveId })} />
        </div>
      </div>
    );
  }

  /* Private gate */
  if (live?.requires_code && !joined) {
    if (ageGate) {
      return (
        <div className="fixed inset-0 bg-black overflow-hidden" data-testid="live-age-gate">
          <button onClick={() => navigate(-1)} className="absolute left-3 z-10 w-10 h-10 rounded-full bg-black/45 text-white grid place-items-center" style={{ top: "calc(var(--safe-top) + 10px)" }} data-testid="live-gate-back"><ArrowLeft className="w-5 h-5" /></button>
          <div className="absolute inset-x-4 top-1/2 -translate-y-1/2 bruno-glass rounded-[28px] border p-6 text-center" style={{ maxWidth: 400, marginInline: "auto" }}>
            <div className="w-14 h-14 mx-auto rounded-full bg-primary/15 grid place-items-center mb-3"><Shield className="w-6 h-6 text-primary" /></div>
            {ageGate === "blocked" ? (
              <><p className="font-bold">{__t("Solo para mayores de 18")}</p><p className="text-sm text-muted-foreground mt-1" data-testid="live-age-blocked">{__t("Según tu fecha de nacimiento no puedes entrar a lives privados.")}</p></>
            ) : (
              <>
                <p className="font-bold">{__t("Confirma tu fecha de nacimiento")}</p>
                <p className="text-sm text-muted-foreground mt-1">{__t("Los lives privados son para mayores de 18. Se guarda una sola vez y no se muestra a nadie.")}</p>
                <input type="date" value={birth} onChange={(e) => setBirth(e.target.value)} max={new Date().toISOString().slice(0, 10)} className="mt-4 w-full h-12 rounded-2xl bg-foreground/[0.06] px-4 text-sm outline-none" data-testid="live-birth-input" />
                <button onClick={saveBirth} disabled={!birth} className="mt-3 w-full h-12 rounded-full bg-primary text-white font-semibold text-sm disabled:opacity-50" data-testid="live-birth-save">{__t("Continuar")}</button>
              </>
            )}
          </div>
        </div>
      );
    }
    return (
      <div className="fixed inset-0 bg-black overflow-hidden" data-testid="live-code-gate">
        <div className="absolute inset-0 bg-center bg-cover opacity-30" style={{ backgroundImage: live.host_avatar ? `url(${live.host_avatar})` : undefined, filter: "blur(28px)" }} />
        <button onClick={() => navigate(-1)} className="absolute left-3 z-10 w-10 h-10 rounded-full bg-black/45 text-white grid place-items-center" style={{ top: "calc(var(--safe-top) + 10px)" }} data-testid="live-gate-back"><ArrowLeft className="w-5 h-5" /></button>
        <div className="absolute inset-x-4 top-1/2 -translate-y-1/2 bruno-glass rounded-[28px] border p-6 text-center" style={{ maxWidth: 400, marginInline: "auto" }}>
          <div className="w-14 h-14 mx-auto rounded-full bg-primary/15 grid place-items-center mb-3"><Lock className="w-6 h-6 text-primary" /></div>
          <p className="font-bold">{__t("Live privado")}</p>
          <p className="text-sm text-muted-foreground mt-1">{live.host_name} {__t("está transmitiendo en privado (18+). Ingresa el PIN que te compartió.")}{live.requires_ticket ? __t(" Después verás el precio de la entrada.") : ""}</p>
          {gateError && <p className="mt-2 text-xs text-destructive font-medium" role="alert" data-testid="live-gate-error">{gateError}</p>}
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))} maxLength={6} placeholder="••••••"
            className="mt-4 w-full h-14 rounded-2xl bg-foreground/[0.06] text-center font-mono text-2xl tracking-[0.4em] outline-none focus:ring-2 ring-primary/40" data-testid="live-gate-code-input" />
          <button onClick={join} disabled={joining || code.length !== 6} className="mt-3 w-full h-12 rounded-full bg-primary text-white font-semibold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50" data-testid="live-gate-join-btn">
            {joining ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />} Entrar al live
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black overflow-hidden" data-testid="live-viewer-page">
      <PrivacyShield active={!!live?.is_private && !!live?.anti_capture} label={`BRUNO · ${user?.name || user?.email || "viewer"} · ${new Date().toLocaleTimeString()}`}>
        <div className="live-stage absolute inset-0 bg-black" data-testid="live-stage" onClick={(e) => {
          // Tap-tap: toques rápidos repetidos lanzan corazones gratuitos; un toque aislado alterna el sonido.
          const now = Date.now(); const prev = tapRef.current; tapRef.current = now;
          if (now - prev < 350) { if (live?.allow_likes !== false) { rtc.sendHeart(); tapBurst(e); } return; }
          setTimeout(() => { if (tapRef.current === now) setMuted((m) => !m); }, 360);
        }}>
          <video ref={videoRef} autoPlay playsInline muted={muted} className={`absolute inset-0 w-full h-full ${daily.remoteCamStream ? "object-contain bg-black" : "object-cover"}`} disablePictureInPicture={!!live?.is_private} controlsList="nodownload noremoteplayback" data-testid="live-remote-video" />
          {/* partida proyectada: la pantalla completa sin recortes y la cámara del gamer en un recuadro */}
          {daily.remoteCamStream && <video autoPlay playsInline muted ref={(el) => { if (el && el.srcObject !== daily.remoteCamStream) el.srcObject = daily.remoteCamStream; }} className="absolute right-3 z-10 w-24 h-32 rounded-2xl object-cover ring-2 ring-emerald-400 shadow-xl" style={{ bottom: "calc(var(--content-bottom, 96px) + 90px)" }} data-testid="live-host-cam-pip" />}
          {bursts.map((b) => <span key={b.id} className="pointer-events-none fixed text-4xl select-none animate-[tapheart_.9s_ease-out_forwards] motion-reduce:hidden" style={{ left: b.x - 18, top: b.y - 18 }} aria-hidden>❤️</span>)}
          {!remoteStream && !stageOn && <LiveWaitingRoom live={live} viewerCount={rtc.viewerCount} hostOnline={rtc.hostOnline && daily.state !== "error"} status={liveStatus}>
            <CategoryMetaView category={live?.category} meta={live?.category_meta} className="mt-4 text-left max-w-xs w-full bg-black/40 border-white/15 text-white" testid="live-category-meta" />
          </LiveWaitingRoom>}
          {liveStatus === "unavailable" && <div className="absolute inset-x-6 z-20 rounded-2xl bg-black/60 text-white text-xs p-3 text-center" style={{ bottom: "calc(var(--nav-reserve, 0px) + var(--safe-bottom) + 150px)" }} data-testid="live-unavailable">{__t("Este live no está disponible por ahora. El chat sigue abierto.")}</div>}
        </div>
      </PrivacyShield>
      {rtc.recording && <div className="absolute left-3 z-30 h-7 px-2.5 rounded-full bg-red-600 text-white text-[11px] font-bold inline-flex items-center gap-1.5" style={{ top: "calc(var(--safe-top) + 64px)" }} data-testid="live-viewer-rec-banner"><span className="w-2 h-2 rounded-full bg-white animate-pulse" /> {__t("REC · Este live se está grabando")}</div>}

      <LiveTopBar live={live} viewerCount={rtc.viewerCount} hostOnline={rtc.hostOnline} status={liveStatus} onClose={leaveLive} onHost={openHost}
        right={<div className="flex items-center gap-1.5">
          {live?.host_id !== user?.id && <button onClick={toggleFollow} className={`h-9 px-3 rounded-full text-xs font-bold inline-flex items-center gap-1 ${following ? "bg-white/20 text-white" : "bg-primary text-white"}`} data-testid="live-follow-btn" aria-pressed={following}>{following ? <Check className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}{following ? __t("Siguiendo") : __t("Seguir")}</button>}
          {live?.allow_share !== false && <button onClick={shareLive} className="w-9 h-9 rounded-full bg-black/45 text-white grid place-items-center" data-testid="live-share-btn" aria-label={__t("Compartir")}><Share2 className="w-4 h-4" /></button>}
          {isMod && <button onClick={() => setModOpen(true)} className="w-9 h-9 rounded-full bg-black/45 text-white grid place-items-center" data-testid="live-viewer-moderation-btn" aria-label={__t("Moderación")}><Shield className="w-4 h-4" /></button>}
          {!live?.is_private && typeof document !== "undefined" && document.pictureInPictureEnabled && <button onClick={() => { const v = videoRef.current; if (!v) return; (document.pictureInPictureElement ? document.exitPictureInPicture() : v.requestPictureInPicture()).catch(() => brunoToast.error(__t("Tu navegador no permite la ventana flotante"))); }} className="w-9 h-9 rounded-full bg-black/45 text-white grid place-items-center" data-testid="live-pip-btn" aria-label={__t("Ver en ventana flotante")}><PictureInPicture2 className="w-4 h-4" /></button>}
          <button onClick={reportLive} className="w-9 h-9 rounded-full bg-black/45 text-white grid place-items-center" data-testid="live-report-btn" aria-label={__t("Reportar")}><Flag className="w-4 h-4" /></button>
          <button onClick={() => setMuted((m) => !m)} className="w-9 h-9 rounded-full bg-black/45 text-white grid place-items-center" data-testid="live-viewer-mute">{muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}</button>
        </div>} />
      {(daily.state === "interrupted" || rtc.reconnecting) && <div className="absolute inset-x-0 z-30 flex justify-center" style={{ top: "calc(var(--safe-top) + 60px)" }}><span className="inline-flex items-center gap-1.5 px-3 h-8 rounded-full bg-amber-500/90 text-black text-xs font-semibold" data-testid="live-reconnecting"><WifiOff className="w-3.5 h-3.5" /> {__t("Conexión inestable · reconectando…")}</span></div>}
      {live?.category && cats.length > 0 && (() => { const c = cats.find((x) => x.id === live.category); const I = CATEGORY_ICONS[live.category] || Radio; return c ? (
        <button onClick={() => setRelatedOpen((v) => !v)} className="absolute left-3 z-20 h-7 px-2.5 rounded-full bg-black/45 text-white text-[11px] font-semibold inline-flex items-center gap-1" style={{ top: "calc(var(--safe-top) + 64px)" }} data-testid="live-category-chip" aria-expanded={relatedOpen}><I className="w-3.5 h-3.5" />{c.name} · {__t("Más")}</button>
      ) : null; })()}
      {relatedOpen && <div className="absolute left-3 right-3 z-30 rounded-2xl bg-black/75 backdrop-blur p-3 max-h-[46vh] overflow-y-auto" style={{ top: "calc(var(--safe-top) + 98px)" }} data-testid="live-related-panel"><RelatedByCategory url={`${API}/lives/${liveId}/related`} token={token} dark testid="live-related" onFollow={async (c) => { try { await axios.post(`${API}/users/${c.id}/follow`, {}, { headers }); brunoToast.success(`${__t("Ahora sigues a")} ${c.name}`); } catch { brunoToast.error(__t("No se pudo actualizar")); } }} /></div>}
      {rtc.pinned && <div className="absolute left-3 right-3 z-20 rounded-2xl bg-primary/90 text-white px-3 py-2 text-xs flex items-start gap-2" style={{ top: "calc(var(--safe-top) + 96px)" }} data-testid="live-pinned-bar"><Pin className="w-3.5 h-3.5 mt-0.5 shrink-0" /><span className="truncate"><b>{rtc.pinned.user_name}</b>: {rtc.pinned.text}</span></div>}
      {remoteStream && (muted || needsGesture) && <button onClick={(e) => { e.stopPropagation(); setMuted(false); videoRef.current?.play().catch(() => {}); }} className="absolute inset-x-0 top-1/2 z-20 text-center" data-testid="live-enable-audio"><span className="px-4 py-2 rounded-full bg-black/60 text-white text-xs font-semibold inline-flex items-center gap-1.5"><Volume2 className="w-3.5 h-3.5" /> {__t("Toca para activar el sonido")}</span></button>}
      <LivePlusLayer live={live} token={token} user={user} rtc={rtc} daily={daily} isHost={false} muted={muted} asGuest={asGuest} onStageChange={setStageOn} joinOpen={joinOpen} setJoinOpen={setJoinOpen} />
      {rtc.poll?.id && <LivePollCard poll={rtc.poll} liveId={liveId} token={token} canModerate={isMod} onClose={() => rtc.setPoll(null)} />}
      <button onClick={() => setInteractOpen(true)} className="absolute right-3 z-30 h-10 px-3 rounded-full bg-black/55 text-white text-xs font-semibold inline-flex items-center gap-1.5" style={{ bottom: "calc(var(--nav-reserve, 0px) + var(--safe-bottom) + 76px)" }} data-testid="live-interact-btn">{rtc.guestStatus === "pending" ? <Hand className="w-4 h-4 animate-pulse" /> : <Sparkles className="w-4 h-4" />}{rtc.guestStatus === "pending" ? __t("Esperando…") : __t("Participar")}</button>
      {interactOpen && <LiveInteractSheet live={live} token={token} rtc={rtc} canModerate={isMod} isHost={false} userId={user?.id} onClose={() => setInteractOpen(false)} onJoin={() => setJoinOpen(true)} initialTab="guests" />}
      <LiveEvents events={rtc.events} hearts={rtc.hearts} />
      <LiveInputRow liveId={liveId} token={token} allowGifts={live?.allow_gifts} allowComments={rtc.settings.allow_comments ?? live?.allow_comments} allowLikes={live?.allow_likes !== false} onHeart={(e) => { rtc.sendHeart(); if (e?.clientX) tapBurst(e); }} heartsCount={rtc.heartsCount} />
      {reportOpen && <LiveReportSheet liveId={liveId} token={token} onClose={() => setReportOpen(false)} />}
      {modOpen && <LiveModerationSheet live={live} events={rtc.events} pinned={rtc.pinned} mutedIds={rtc.mutedIds} isHost={false} token={token} onClose={() => setModOpen(false)} onLiveChange={(patch) => setLive((l) => ({ ...l, ...patch }))} />}
    </div>
  );
}
