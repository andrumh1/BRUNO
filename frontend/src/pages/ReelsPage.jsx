/* eslint-disable react-hooks/exhaustive-deps */
/**
 * ReelsPage — TikTok-class vertical video feed with BRUNO identity.
 *  Tabs: Siguiendo · Para ti · En vivo   ·   History sheet   ·   Create shortcut
 *  Engine: useReelsFeed (algorithmic, paginated, dedupe) + ReelsPager (arrastre 1:1 que sigue el dedo, encaje por
 *  distancia+velocidad) + ventana de montaje (solo activo ±1 montan <video>; ±2 muestran la miniatura).
 */
import { ReelSkeleton } from "@/components/bruno/Skeletons";
import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useShareHit } from "@/lib/shareStats";
import { useNavigate, useParams, useSearchParams, useLocation, Link } from "react-router-dom";
import axios from "axios";
import { Loader2, Radio, Film, Plus, ArrowLeft, Clock, Camera, ListVideo, Sparkles, Bookmark, UserPlus } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useNavScroll } from "@/contexts/NavScrollContext";
import { brunoToast } from "@/components/bruno/BrunoToast";
import ReelItem from "@/components/reels/ReelItem";
import { useReelsFeed, rememberFeedPosition } from "@/components/reels/useReelsFeed";
import LivesHub from "@/components/live/LivesHub";
import SeriesGrid from "@/components/series/SeriesGrid";
import BrunoLogo from "@/components/bruno/BrunoLogo";
import { ReelCommentsSheet, ReelShareSheet, ReelHistorySheet, ReelRemixSheet, ReelRemixesSheet, ReelSoundSheet, ReelLikersSheet, ReelOptionsSheet, ReelEditSheet } from "@/components/reels/ReelSheets";
import RemixStudio from "@/components/reels/RemixStudio";
import ReelsStoriesStrip from "@/components/reels/ReelsStoriesStrip";
import ContinueWatchingRow from "@/components/reels/ContinueWatchingRow";
import ReelsQuickRail from "@/components/reels/ReelsQuickRail";
import ReelsPager from "@/components/reels/ReelsPager";
import { useDiscoverShelves, DiscoverProvider, ShelfSlot } from "@/components/discover/FeedShelves";
import { ChaptersSheet, getChapters } from "@/components/reels/LongVideoExtras";
import { AnimatePresence, useMotionValue, animate } from "framer-motion";
import { getMutedPref, setMutedPref } from "@/lib/soundPref";
import { t as __t } from "@/contexts/LanguageContext";

const API = process.env.REACT_APP_BACKEND_URL + "/api";

export default function ReelsPage() {
  const navigate = useNavigate();
  const { userId: profileUserId, videoId } = useParams();
  const [searchParams] = useSearchParams();
  useShareHit("reel");
  const routeLoc = useLocation();
  const longMode = !!videoId || routeLoc.pathname.startsWith("/video");
  const seriesId = longMode ? searchParams.get("series") : null;
  const initialReelIdRaw = videoId || searchParams.get("id");
  const initialMediaIndex = Math.max(0, parseInt(searchParams.get("m") || "0", 10) || 0);
  const initialStartAt = Math.max(0, parseFloat(searchParams.get("t") || "0") || 0); // «Continuar viendo»: reanudar en el punto guardado
  const [autoNext, setAutoNext] = useState(null); // { toIndex, secondsLeft }
  const profileMode = !!profileUserId;
  const [chaptersFor, setChaptersFor] = useState(null); // { reel, seek }
  const { token, user, isLoading: authLoading } = useAuth();
  const { addMinimizedItem } = useNavScroll();

  const [tab, setTab] = useState(() => { const qt = searchParams.get("tab") || new URLSearchParams(window.location.search).get("tab"); if (["lives", "series", "following", "for_you"].includes(qt)) return qt; return routeLoc.pathname.startsWith("/lives") ? "lives" : "for_you"; });
  // Al tocar Reels se abre el Feed (se baja con el dedo para ver los videos); no en enlaces a un video, perfil, lives o B-Series
  // Si llega ?tab=… estando ya en Reels (p. ej. B-Series desde el menú BRUNO), cambia de pestaña
  const qTab = searchParams.get("tab");
  useEffect(() => { if (["lives", "series", "following", "for_you"].includes(qTab)) setTab(qTab); }, [qTab]);
  // B-Live (/lives) abre directo «En vivo», también si ya estabas en Reels (misma pantalla, otra ruta)
  const onLivesPath = routeLoc.pathname.startsWith("/lives");
  useEffect(() => { if (onLivesPath && !qTab) setTab("lives"); }, [onLivesPath, qTab]);
  const [feedOnEnter] = useState(() => !longMode && !profileMode && (tab === "for_you" || tab === "following") && !searchParams.get("tab"));
  const initialReelId = tab === "following" ? null : initialReelIdRaw; // el deep link no se inyecta en "Siguiendo"
  const [activeIndex, setActiveIndex] = useState(0);
  // Sonido activo por defecto; si el usuario silencia, se respeta en los siguientes reels durante la sesión.
  const [globalMuted, setGlobalMutedState] = useState(getMutedPref);
  const setGlobalMuted = (next) => setGlobalMutedState((m) => { const v = typeof next === "function" ? next(m) : next; setMutedPref(v); return v; });
  const [commentsFor, setCommentsFor] = useState(null);
  const [shareFor, setShareFor] = useState(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [reelsMenu, setReelsMenu] = useState(false);
  const [remixFor, setRemixFor] = useState(null);      // reel → choose duet/stitch
  const [studio, setStudio] = useState(null);          // { reel, mode }
  const [remixesOf, setRemixesOf] = useState(null);    // source post id
  const [soundFor, setSoundFor] = useState(null);      // reel → sound sheet
  const [likersFor, setLikersFor] = useState(null);    // reel → who liked
  const [optionsFor, setOptionsFor] = useState(null);  // reel → "…" options
  const [editFor, setEditFor] = useState(null);        // reel → edit sheet
  const [railSheetOpen, setRailSheetOpen] = useState(false); // Feed/Explorar abiertos → el reel de fondo se pausa (sin doble audio)
  const highlightCommentId = searchParams.get("comment");
  const containerRef = useRef(null);

  const feedMode = longMode ? "long" : tab === "following" ? "following" : "for_you";
  const { reels, loading, loadingMore, loadMore, trackView, trackValidView, patchReel, removeReel, removeByAuthor, restoredIndex, cacheKey } = useReelsFeed({ token, viewerId: user?.id || null, authReady: !authLoading, mode: feedMode, profileUserId, initialReelId, seriesId, initialMediaIndex });
  // Serie: empezar en el video pedido (orden de la serie) y autoplay del siguiente con cuenta atrás cancelable
  const seriesStarted = useRef(false);
  useEffect(() => {
    if (!seriesId || loading || seriesStarted.current || !reels.length) return;
    seriesStarted.current = true;
    const idx = Math.max(0, reels.findIndex((r) => r.id === initialReelId));
    if (idx > 0) setActiveIndex(idx);
  }, [seriesId, loading, reels, initialReelId]);
  useEffect(() => {
    if (!autoNext) return;
    if (autoNext.secondsLeft <= 0) { setActiveIndex(autoNext.toIndex); setAutoNext(null); return; }
    const t = setTimeout(() => setAutoNext((a) => (a ? { ...a, secondsLeft: a.secondsLeft - 1 } : null)), 1000);
    return () => clearTimeout(t);
  }, [autoNext]);
  useEffect(() => { setAutoNext(null); }, [activeIndex]);
  const onEndedInSeries = (idx) => { if (seriesId && idx < reels.length - 1) setAutoNext({ toIndex: idx + 1, secondsLeft: 5 }); };
  const headers = token ? { Authorization: `Bearer ${token}` } : {};

  /* Restaurar la posición del feed al volver de un perfil / comentarios */
  const restoredRef = useRef(false);
  useEffect(() => {
    if (restoredRef.current || loading || !restoredIndex) return;
    restoredRef.current = true;
    setActiveIndex(Math.min(restoredIndex, Math.max(0, reels.length - 1)));
  }, [loading, restoredIndex]);
  useEffect(() => { if (restoredIndex && !restoredRef.current) return; rememberFeedPosition(cacheKey, activeIndex); }, [activeIndex, cacheKey]);
  useEffect(() => { if (reels.length && activeIndex > reels.length - 1) setActiveIndex(reels.length - 1); }, [reels.length]);

  useEffect(() => {
    const r = reels[activeIndex];
    if (r) trackView(r.id);
    if (activeIndex >= reels.length - 3) loadMore();
  }, [activeIndex, reels.length]);

  /* Minicuadros de Descubrir intercalados (personas, reels en miniatura, historias, B-Cards, productos, almacenes, publicidad):
     pantallas extra en el paginador después del 4.º reel y luego cada 7. `activeIndex` sigue siendo el índice del REEL;
     `pos` es la posición en el paginador (reels + estantes). */
  const shelvesOn = !profileMode && !longMode && !seriesId && (tab === "for_you" || tab === "following");
  const discover = useDiscoverShelves("reels", { enabled: shelvesOn });
  const slots = useMemo(() => {
    const out = []; let sh = 0;
    reels.forEach((r, i) => {
      out.push({ type: "reel", ri: i });
      if (shelvesOn && discover.shelves.length && (i + 1 === 4 || (i + 1 > 4 && (i + 1 - 4) % 7 === 0)) && i < reels.length - 1) out.push({ type: "shelf", ri: i, slot: sh++ });
    });
    return out;
  }, [reels, shelvesOn, discover.shelves.length]);
  const reelToSlot = useMemo(() => { const m = []; slots.forEach((x, k) => { if (x.type === "reel") m[x.ri] = k; }); return m; }, [slots]);
  const [pos, setPos] = useState(0);
  useEffect(() => { const cur = slots[pos]; if (!cur || cur.ri !== activeIndex) { const k = reelToSlot[activeIndex]; if (k != null && k !== pos) setPos(k); } }, [activeIndex, slots]); // eslint-disable-line react-hooks/exhaustive-deps
  const onPagerIndex = (k) => { setPos(k); const x = slots[k]; if (x) setActiveIndex(x.ri); };
  const onShelf = slots[pos]?.type === "shelf";

  /* Historias + rail + «Continuar viendo»: aparecen con el gesto de bajar (hacia el anterior) y se ocultan al avanzar */
  const reveal = useMotionValue(1);
  const [chromeOn, setChromeOn] = useState(true);
  const scrollMeta = useRef({ timer: null });
  const syncChrome = useCallback(() => { const on = reveal.get() > 0.02; setChromeOn((v) => (v === on ? v : on)); }, [reveal]);
  const onPagerDrag = (delta) => {
    const m = scrollMeta.current;
    reveal.set(Math.min(1, Math.max(0, reveal.get() + delta / 180)));
    syncChrome();
    clearTimeout(m.timer);
    m.timer = setTimeout(() => { const v = reveal.get(); if (v > 0 && v < 1) animate(reveal, v >= 0.5 ? 1 : 0, { duration: 0.18, onComplete: syncChrome }); }, 140);
  };
  useEffect(() => { if (activeIndex === 0) { reveal.set(1); setChromeOn(true); } }, [activeIndex]);
  useEffect(() => { if (onShelf) { reveal.set(0); setChromeOn(false); } }, [onShelf]); // en un estante de Descubrir no se superponen historias ni el rail

  const prevTab = useRef(tab);
  useEffect(() => { if (prevTab.current === tab) return; prevTab.current = tab; setActiveIndex(0); reveal.set(1); setChromeOn(true); }, [tab]);

  /* Deep-link from notifications: /reels?id=X&comments=1 opens the comments sheet */
  const openedCommentsRef = useRef(false);
  useEffect(() => {
    if (openedCommentsRef.current || loading || !initialReelId || (searchParams.get("comments") !== "1" && !highlightCommentId)) return;
    const r = reels.find((x) => x.id === initialReelId);
    if (r) { openedCommentsRef.current = true; setCommentsFor(r); }
  }, [loading, reels, initialReelId]);

  /* Keyboard for desktop */
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((i) => Math.max(0, Math.min(reels.length - 1, i + (e.key === "ArrowDown" ? 1 : -1))));
      } else if (e.key === "m") setGlobalMuted((m) => !m);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeIndex, reels.length]);

  /* Actions */
  const requireAuth = () => { if (!token) { brunoToast.error(__t("Inicia sesión para continuar")); navigate("/login"); return false; } return true; };
  const handleLike = useCallback(async (reel, next) => {
    if (!requireAuth()) return;
    patchReel(reel.id, (r) => ({ is_liked: next, likes_count: Math.max(0, (r.likes_count || 0) + (next ? 1 : -1)) }));
    try {
      // Estado deseado explícito: aunque la pantalla estuviera desactualizada, "me gusta" nunca quita un like real ni lo duplica.
      const res = await axios.post(`${API}/posts/${reel.id}/like`, { liked: next }, { headers });
      patchReel(reel.id, { is_liked: !!res.data?.liked, likes_count: res.data?.likes_count ?? 0 });
    }
    catch (_) { patchReel(reel.id, (r) => ({ is_liked: !next, likes_count: Math.max(0, (r.likes_count || 0) + (next ? -1 : 1)) })); }
  }, [token]);
  const handleFollow = useCallback(async (reel) => {
    if (!requireAuth()) return;
    const uid = reel.author?.id || reel.user_id;
    if (uid === user?.id) return brunoToast.info?.("Es tu propio reel") || null;
    const next = !reel.is_following;
    const setAll = (val) => reels.forEach((r) => { if ((r.author?.id || r.user_id) === uid) patchReel(r.id, { is_following: val }); });
    setAll(next);
    try {
      const res = await axios.post(`${API}/users/${uid}/follow`, {}, { headers });
      const following = !!res.data?.following;
      setAll(following);
      brunoToast.success(following ? `Ahora sigues a @${reel.author?.username || reel.author?.name || "este creador"}` : __t("Dejaste de seguir"));
    } catch (e) { setAll(!next); brunoToast.error(e?.response?.data?.detail || "No se pudo seguir al creador"); }
  }, [token, reels, user?.id]);
  const handleSave = useCallback(async (reel) => {
    if (!requireAuth()) return;
    patchReel(reel.id, { is_bookmarked: !reel.is_bookmarked });
    try { const r = await axios.post(`${API}/posts/${reel.id}/bookmark`, {}, { headers }); patchReel(reel.id, { is_bookmarked: !!r.data?.bookmarked }); brunoToast.success(r.data?.bookmarked ? __t("Guardado en favoritos") : __t("Quitado de favoritos")); }
    catch (_) { patchReel(reel.id, { is_bookmarked: reel.is_bookmarked }); }
  }, [token]);
  const handleMinimize = (reel, mode = "float") => {
    addMinimizedItem({ id: reel.id, itemType: "reel", title: (reel.content || "").slice(0, 30) || "Reel", thumbnail: reel.thumbnail_url || reel.poster_url || null, videoUrl: mode === "bar" ? null : reel.video_url });
    navigate(-1);
  };
  const swipeLeft = (reel) => { const uid = reel.author?.id || reel.user_id; if (uid) navigate(`/profile/${uid}/reels`); };
  const swipeRight = () => navigate(-1);
  const openFromHistory = (r) => { setHistoryOpen(false); navigate(r.resume_position > 0 && !r.completed ? `/reels?id=${r.id}&t=${Math.floor(r.resume_position)}` : `/reels?id=${r.id}`); };
  const cwVisible = chromeOn && !loading && reels.length > 0 && !(initialReelId && activeIndex === 0); // al abrir un reel concreto no se tapa con la franja

  const topPad = "calc(var(--safe-top) + 8px)";

  return (
    <div ref={containerRef} className="fixed inset-0 reels-surface overflow-hidden" data-testid="reels-page">
      {/* Header */}
      <div className="absolute top-0 inset-x-0 z-30 flex items-center justify-between px-3 pb-3 bg-gradient-to-b from-black/40 via-black/15 to-transparent reel-chrome pointer-events-none [&>*]:pointer-events-auto" style={{ paddingTop: topPad }} data-no-safe-top>
        {(profileMode || longMode) ? (
          <button onClick={() => navigate(-1)} className="w-9 h-9 grid place-items-center rounded-full bg-black/35 text-white" data-testid="reels-back-btn"><ArrowLeft className="w-5 h-5" /></button>
        ) : (
          <div className="relative">
            <button onClick={() => setReelsMenu((v) => !v)} className="w-11 h-11 grid place-items-center rounded-full text-white bubble-glass bubble-glass--media !bg-black/30" data-testid="reels-history-btn" aria-label={__t("Menú de reels")}><Clock className="w-5 h-5" /></button>
            {reelsMenu && (
              <div className="absolute left-0 top-12 w-52 rounded-2xl bg-[#1C1917]/95 backdrop-blur text-white shadow-2xl border border-white/10 p-1.5 z-40" data-testid="reels-menu">
                <button onClick={() => { setReelsMenu(false); window.dispatchEvent(new CustomEvent("bruno:open-algorithm")); }} className="w-full flex items-center gap-2.5 px-3 h-11 rounded-xl hover:bg-white/10 text-sm font-semibold" data-testid="reels-menu-algorithm"><Sparkles className="w-4 h-4" />{__t("Tu algoritmo")}</button>
                <button onClick={() => { setReelsMenu(false); navigate("/saved"); }} className="w-full flex items-center gap-2.5 px-3 h-11 rounded-xl hover:bg-white/10 text-sm font-semibold"><Bookmark className="w-4 h-4" />{__t("Guardado")}</button>
                <button onClick={() => { setReelsMenu(false); setHistoryOpen(true); }} className="w-full flex items-center gap-2.5 px-3 h-11 rounded-xl hover:bg-white/10 text-sm font-semibold" data-testid="reels-menu-history"><Clock className="w-4 h-4" />{__t("Historial")}</button>
                <button onClick={() => { setReelsMenu(false); navigate("/discover"); }} className="w-full flex items-center gap-2.5 px-3 h-11 rounded-xl hover:bg-white/10 text-sm font-semibold"><UserPlus className="w-4 h-4" />{__t("Descubrir personas")}</button>
              </div>
            )}
          </div>
        )}
        {longMode ? (
          <button onClick={() => seriesId && navigate(`/series/${seriesId}`)} className="text-white font-bold text-sm max-w-[60vw] truncate" data-testid="long-player-title">{seriesId && reels[activeIndex]?.series ? `${reels[activeIndex].series.title} · ${reels[activeIndex].series.index + 1}/${reels[activeIndex].series.count}` : "Videos largos"}</button>
        ) : profileMode ? (
          <span className="text-white font-bold text-sm">{__t("Reels del perfil")}</span>
        ) : (
          <div className="flex items-center gap-2.5 min-[400px]:gap-3.5 sm:gap-5 max-w-[calc(100vw-120px)] overflow-x-auto scrollbar-none" data-testid="reels-tabs">
            {[["following", __t("Siguiendo")], ["for_you", __t("Para ti")], ["lives", __t("En vivo")], ["series", __t("B-Series")]].map(([id, label]) => (
              <button key={id} onClick={() => setTab(id)} data-testid={`reels-tab-${id}`}
                className={`relative h-10 text-[14px] min-[400px]:text-[15px] sm:text-[16px] font-bold transition-colors flex items-center gap-1 shrink-0 [text-shadow:0_1px_8px_rgba(0,0,0,0.55)] ${tab === id ? "text-[#FF7000]" : "text-white/75"}`}>
                {id === "lives" && <Radio className="w-3.5 h-3.5" />}{id === "series" && <ListVideo className="w-3.5 h-3.5" />}{label}
                {tab === id && <span className="absolute bottom-0.5 inset-x-0 h-[2.5px] rounded-full bg-[#FF7000] shadow-[0_0_10px_rgba(255,112,0,0.8)]" />}
              </button>
            ))}
          </div>
        )}
        <button onClick={() => navigate(tab === "lives" ? "/lives/start" : tab === "series" ? "/series/new" : "/camera")} className="w-11 h-11 grid place-items-center rounded-full text-white bubble-glass bubble-glass--media !bg-black/30" data-testid="reels-create-btn" aria-label={__t("Crear")}>
          {tab === "lives" ? <Radio className="w-5 h-5" /> : tab === "series" ? <ListVideo className="w-5 h-5" /> : <Camera className="w-5 h-5" />}
        </button>
      </div>

      {!profileMode && !longMode && tab !== "lives" && tab !== "series" && <ReelsStoriesStrip token={token} user={user} visible={chromeOn && !loading && reels.length > 0} reveal={reveal} />}
      {!profileMode && !longMode && tab !== "lives" && tab !== "series" && <ContinueWatchingRow token={token} variant="reels" visible={cwVisible} reveal={reveal} />}
      <ReelsQuickRail token={token} user={user} visible={!profileMode && !longMode && tab !== "lives" && tab !== "series" && !loading && chromeOn} reveal={reveal} onOpenChange={setRailSheetOpen} startOpen={feedOnEnter ? "feed" : null} />

      {tab === "series" ? (
        <SeriesGrid token={token} />
      ) : tab !== "lives" ? (
        loading ? (
          <ReelSkeleton />
        ) : reels.length === 0 ? (
          <EmptyReels profileMode={profileMode} following={tab === "following"} onCreate={() => navigate("/camera")} onForYou={() => setTab("for_you")} />
        ) : (
          <>
            <DiscoverProvider value={discover}>
            <ReelsPager rootRef={containerRef} count={slots.length} index={pos} onIndexChange={onPagerIndex} onDrag={onPagerDrag}
              renderItem={(k, { isActive, isNear }) => {
                const sl = slots[k]; if (!sl) return null;
                if (sl.type === "shelf") return (
                  <div className="h-full w-full bg-[#0f0d0c] text-white overflow-hidden flex flex-col justify-center px-2.5 max-w-xl mx-auto" style={{ paddingTop: "calc(var(--safe-top, 0px) + 64px)", paddingBottom: "var(--content-bottom, 96px)" }} data-testid={`reels-shelf-${sl.slot}`}>
                    {(isActive || isNear) && <ShelfSlot slot={sl.slot} dark />}
                    <p className="mt-3 text-center text-[11px] text-white/50">{__t("Desliza para seguir viendo reels")}</p>
                  </div>
                );
                const index = sl.ri;
                const reel = reels[index]; if (!reel) return null;
                // Activo ±1 montan el <video> (el siguiente precargado, el anterior disponible); ±2 solo su miniatura → límite de memoria.
                return isActive || isNear ? (
                  <ReelItem
                    key={reel._key || reel.id}
                    reel={reel} isActive={isActive} isNear={isNear}
                    globalMuted={globalMuted} onToggleMute={() => setGlobalMuted((m) => !m)}
                    onLike={handleLike} onFollow={handleFollow} onShare={setShareFor} onSave={handleSave}
                    onOpenComments={setCommentsFor} onMinimize={handleMinimize}
                    onOpenRemixes={(r) => setRemixesOf(r.id)} onOpenSound={setSoundFor} onOpenLikers={setLikersFor} onOpenOptions={setOptionsFor}
                    onSwipeLeft={swipeLeft} onSwipeRight={swipeRight} currentUserId={user?.id}
                    longMode={longMode} token={token} onOpenChapters={(r, seek) => setChaptersFor({ reel: r, seek })}
                    noLoop={!!seriesId} onEnded={() => onEndedInSeries(index)} suspended={railSheetOpen} onValidView={trackValidView}
                    startAt={initialStartAt && reel.id === initialReelId ? initialStartAt : null}
                  />
                ) : (
                  <div className="h-full w-full reels-surface bg-center bg-cover opacity-70" style={{ backgroundImage: reel.poster_url || reel.thumbnail_url ? `url(${reel.poster_url || reel.thumbnail_url})` : undefined }} data-testid={`reel-poster-${reel.id}`} />
                );
              }} />
            </DiscoverProvider>
            {loadingMore && <div className="absolute bottom-24 inset-x-0 grid place-items-center pointer-events-none"><Loader2 className="w-5 h-5 text-white/70 animate-spin" /></div>}
          </>
        )
      ) : (
        <LivesHub token={token} navigate={navigate} />
      )}

      <ReelCommentsSheet reel={commentsFor} token={token} currentUserId={user?.id} highlightId={commentsFor?.id === initialReelId ? highlightCommentId : null} onClose={() => setCommentsFor(null)} onPosted={(id) => patchReel(id, (r) => ({ comments_count: (r.comments_count || 0) + 1 }))} onDeleted={(id, count) => patchReel(id, (r) => ({ comments_count: count ?? Math.max(0, (r.comments_count || 0) - 1) }))} />
      {optionsFor && <ReelOptionsSheet reel={optionsFor} token={token} currentUserId={user?.id} onClose={() => setOptionsFor(null)} onDeleted={(id) => removeReel(id)} onEdit={setEditFor} onHidden={(id) => removeReel(id)} onBlocked={(uid) => removeByAuthor(uid)} onSave={handleSave} onShare={setShareFor} onRemix={(r) => { if (requireAuth()) setRemixFor(r); }} />}
      {editFor && <ReelEditSheet reel={editFor} token={token} onClose={() => setEditFor(null)} onSaved={(id, patch) => patchReel(id, patch)} />}
      {autoNext && reels[autoNext.toIndex] && (
        <div className="absolute inset-x-4 z-40 rounded-2xl bg-black/80 backdrop-blur-md text-white p-3 flex items-center gap-3 reel-chrome" style={{ bottom: "calc(var(--nav-reserve, 64px) + 70px)" }} data-testid="series-autonext">
          <div className="w-16 h-10 rounded-lg overflow-hidden bg-white/10 shrink-0">{reels[autoNext.toIndex].thumbnail_url && <img src={reels[autoNext.toIndex].thumbnail_url} alt="" className="w-full h-full object-cover" />}</div>
          <div className="min-w-0 flex-1"><p className="text-[11px] text-white/70">{__t("Siguiente en")} {autoNext.secondsLeft} s</p><p className="text-sm font-semibold truncate">{(reels[autoNext.toIndex].content || "Siguiente video").split("\n")[0]}</p></div>
          <button onClick={() => setAutoNext((a) => ({ ...a, secondsLeft: 0 }))} className="h-8 px-3 rounded-full bg-white text-black text-xs font-bold" data-testid="series-autonext-now">{__t("Ver ya")}</button>
          <button onClick={() => setAutoNext(null)} className="h-8 px-3 rounded-full bg-white/15 text-xs font-semibold" data-testid="series-autonext-cancel">{__t("Cancelar")}</button>
        </div>
      )}
      {chaptersFor && <ChaptersSheet reel={chaptersFor.reel} chapters={getChapters(chaptersFor.reel)} currentTime={0} onSeek={chaptersFor.seek} isOwner={user?.id && user.id === (chaptersFor.reel.user_id || chaptersFor.reel.author?.id)} token={token} onSaved={(p) => patchReel(chaptersFor.reel.id, { chapters: p.chapters })} onClose={() => setChaptersFor(null)} />}
      {soundFor && <ReelSoundSheet reel={soundFor} token={token} onClose={() => setSoundFor(null)} onPick={(r) => { setSoundFor(null); navigate(`/reels?id=${r.id}`); }} />}
      <ReelLikersSheet reel={likersFor} token={token} onClose={() => setLikersFor(null)} onFollow={(uid, next) => reels.forEach((r) => { if ((r.author?.id || r.user_id) === uid) patchReel(r.id, { is_following: next }); })} />
      {shareFor && <ReelShareSheet reel={shareFor} token={token} onClose={() => setShareFor(null)} />}
      <ReelHistorySheet open={historyOpen} token={token} onClose={() => setHistoryOpen(false)} onPick={openFromHistory} />
      {remixFor && <ReelRemixSheet reel={remixFor} onClose={() => setRemixFor(null)} onPick={(m) => { const r = remixFor; setRemixFor(null); if (m === "list") setRemixesOf(r.id); else setStudio({ reel: r, mode: m }); }} />}
      <ReelRemixesSheet sourceId={remixesOf} token={token} onClose={() => setRemixesOf(null)} onPick={(r) => { setRemixesOf(null); navigate(`/reels?id=${r.id}`); }} />
      <AnimatePresence>
        {studio && (
          <RemixStudio reel={studio.reel} mode={studio.mode} token={token} onClose={() => setStudio(null)}
            onPublished={(post) => { setStudio(null); patchReel(studio.reel.id, (r) => ({ remix_count: (r.remix_count || 0) + 1 })); if (post?.id) navigate(`/reels?id=${post.id}`); }} />
        )}
      </AnimatePresence>
    </div>
  );
}

function EmptyReels({ profileMode, following, onCreate, onForYou }) {
  return (
    <div className="h-full flex flex-col items-center justify-center text-foreground p-8 relative bruno-watermark" data-testid="reels-empty">
      <div className="relative w-24 h-24 rounded-[28px] bg-card border border-border/60 shadow-sm grid place-items-center mb-5">
        <span className="absolute inset-0 rounded-[28px] bg-primary/10 blur-xl" />
        <BrunoLogo variant="icon" tone="orange" className="relative w-14 bubble-float" />
      </div>
      <h2 className="text-xl font-bold mb-2">{profileMode ? __t("Sin reels todavía") : following ? __t("Sigue a creadores") : __t("No hay reels")}</h2>
      <p className="text-muted-foreground text-sm text-center mb-6">{profileMode ? __t("Este perfil aún no publicó videos") : following ? __t("Los reels de quienes sigues aparecerán aquí") : __t("Sé el primero en compartir un video corto")}</p>
      {!profileMode && (following
        ? <button onClick={onForYou} className="px-5 h-10 rounded-full bg-foreground text-background text-sm font-semibold" data-testid="reels-goto-foryou">{__t("Explorar Para ti")}</button>
        : <button onClick={onCreate} className="px-5 h-10 rounded-full bg-primary text-white text-sm font-semibold inline-flex items-center gap-2 shadow-lg shadow-primary/25" data-testid="reels-create-first"><Plus className="w-4 h-4" /> {__t("Crear Reel")}</button>)}
    </div>
  );
}

