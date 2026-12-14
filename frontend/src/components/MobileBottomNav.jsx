import React, { useEffect, useRef, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useNavScroll } from "@/contexts/NavScrollContext";
import { useBrunoCamera } from "@/contexts/BrunoCameraContext";
import BrunoPublishMenu from "@/components/bruno/BrunoPublishMenu";
import BrunoOptionsMenu from "@/components/bruno/BrunoOptionsMenu";
import { APP_BY_ID, getAppPrefs, syncAppPrefs } from "@/lib/brunoApps";
import axios from "axios";
import { isVideoFile, videoTooLarge, videoTooLargeMsg, setVideoLimit, sniffMediaKind, UNSUPPORTED_MEDIA_MSG } from "@/lib/media";
import { uploadVideoDirect, getUploadLimits } from "@/lib/videoUpload";
import { setPendingMedia } from "@/lib/pendingMedia";
import { triggerHaptic } from "@/native/nativeApis";
import { motion } from "framer-motion";
import { preloadMap as preloadBrunoMap } from "@/lib/mapPreload";
import { preloadBrunoMall } from "@/components/BrunoMall";
import { 
  Film, Map, ShoppingBag, User, Plus, Bell, Search,
  ChevronDown
} from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";

const API = process.env.REACT_APP_BACKEND_URL + "/api";

const MobileBottomNav = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, token } = useAuth();
  const { minimized, setMinimized, touchHandlers, idle, bumpIdle } = useNavScroll();
  const { open: openCamera, isOpen: cameraOpen } = useBrunoCamera();
  const [publishMenuOpen, setPublishMenuOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  // Las 2 apps de la barra (por defecto B-Mall y B-Map) las elige cada persona en el menú BRUNO → Organizar
  const [navApps, setNavApps] = useState(() => getAppPrefs().nav);
  useEffect(() => {
    const on = (e) => setNavApps(e.detail?.nav || getAppPrefs().nav);
    window.addEventListener("bruno:apps-changed", on);
    return () => window.removeEventListener("bruno:apps-changed", on);
  }, []);
  useEffect(() => { if (token) syncAppPrefs(token); }, [token]);
  // Otras pantallas pueden abrir el menú de publicar (p. ej. «Publicar» dentro de las opciones BRUNO)
  useEffect(() => {
    const on = () => setPublishMenuOpen(true);
    window.addEventListener("bruno:open-publish", on);
    return () => window.removeEventListener("bruno:open-publish", on);
  }, []);
  const [unread, setUnread] = useState(0);

  // Contador real de notificaciones (se refresca al navegar, cada 30 s y con eventos realtime)
  // B-Map abre al instante: su código se descarga en segundo plano cuando la app queda libre
  useEffect(() => {
    const run = () => { preloadBrunoMap().catch(() => {}); };
    const id = window.requestIdleCallback ? window.requestIdleCallback(run, { timeout: 8000 }) : setTimeout(run, 4000);
    return () => (window.cancelIdleCallback ? window.cancelIdleCallback(id) : clearTimeout(id));
  }, []);
  useEffect(() => {
    if (!token) { setUnread(0); return; }
    let alive = true;
    const load = () => axios.get(`${API}/notifications/unread-count`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => { if (alive) setUnread(r.data?.count || 0); }).catch(() => {});
    load();
    const iv = setInterval(load, 30000);
    window.addEventListener("bruno:notification", load);
    return () => { alive = false; clearInterval(iv); window.removeEventListener("bruno:notification", load); };
  }, [token, location.pathname]);
  
  const hiddenPaths = ['/login', '/register', '/landing', '/website', '/bruno', '/sso/', '/choose-username', '/stories/', '/servicios/', '/settings/delete-account', '/cuenta-eliminada'];
  const shouldHide = hiddenPaths.some(path => location.pathname.startsWith(path)) || 
                     location.pathname.match(/^\/lives\/[^/]+$/) ||
                     location.pathname.startsWith('/chat/') || /^\/cards\/(new|[^/]+\/edit)/.test(location.pathname) ||
                     /^\/mall\/store\/[^/]+\/space/.test(location.pathname) || /^\/book\/(read|comments|report|terms)/.test(location.pathname) || /^\/book\/p\/[^/]+\/review$/.test(location.pathname);

  // Auto-minimize when camera opens to free up the capture button space
  const wasMinimizedBeforeCamera = useRef(null);
  useEffect(() => {
    if (cameraOpen) {
      if (wasMinimizedBeforeCamera.current === null) {
        wasMinimizedBeforeCamera.current = minimized;
        if (!minimized) setMinimized(true);
      }
    } else if (wasMinimizedBeforeCamera.current !== null) {
      if (wasMinimizedBeforeCamera.current === false) setMinimized(false);
      wasMinimizedBeforeCamera.current = null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraOpen]);

  // Sync nav reserved space to a CSS var so screens (camera, map, etc.) can offset above it
  useEffect(() => {
    if (shouldHide) {
      document.documentElement.style.setProperty("--nav-reserve", "0px");
      return;
    }
    document.documentElement.style.setProperty("--nav-reserve", minimized ? "calc(var(--safe-bottom) + 14px)" : "calc(var(--safe-bottom) + var(--nav-gap) + var(--nav-h))");
  }, [shouldHide, minimized]);

  if (shouldHide) return null;

  // Orden: Reels · Tienda · Mapa · Crear (+) · Buscar · Notificaciones · Perfil  (el acceso a HIVE vive dentro del chat)
  const navItems = [
    { id: 'reels', icon: Film, label: 'Reels', path: '/reels', matchPaths: ['/', '/feed', '/reels', '/lives', '/video'], hasIndicator: true },
    ...navApps.map((id) => {
      const a = APP_BY_ID[id];
      // se conservan los ids de siempre (nav-marketplace / nav-map) para B-Mall y B-Map
      const navId = id === 'mall' ? 'marketplace' : id;
      return { id: navId, icon: id === 'mall' ? ShoppingBag : id === 'map' ? Map : a.Icon, label: a.name, path: a.path, matchPaths: a.match || [a.path] };
    }),
    { id: 'create', icon: Plus, label: 'BRUNO', path: '/camera', isCreate: true },
    { id: 'search', icon: Search, label: 'Buscar', path: '/search', matchPaths: ['/search', '/hashtag'] },
    { id: 'notifications', icon: Bell, label: 'Notificaciones', path: '/notifications', matchPaths: ['/notifications', '/settings/notifications'], hasBadge: true },
    { id: 'profile', icon: User, label: 'Perfil', path: '/my-profile', matchPaths: ['/my-profile', '/dashboard'], showAvatar: true }
  ];

  // Pages that fill the viewport themselves (video/map/chat) must not get a trailing scroll reserve.
  const fixedViewport = ['/reels', '/video/', '/camera', '/chat', '/map', '/lives/', '/stories', '/call'].some((p) => location.pathname.startsWith(p));

  const isActive = (item) => {
    if (item.matchPaths) {
      return item.matchPaths.some(p => location.pathname === p || location.pathname.startsWith(p + '/'));
    }
    return location.pathname === item.path;
  };

  // MINIMIZED STATE — floating hairline pill at a comfortable middle
  // height: high enough to avoid the OS home-swipe zone, low enough that
  // the user still perceives it as "the bottom bar". Fades to 20% opacity
  // + blur when idle so it visually disappears without leaving the DOM.
  if (minimized) {
    return (
      <>
        {!fixedViewport && <div className="h-3" />}
        <div
          className={`kb-hide fixed left-0 right-0 ${cameraOpen ? "z-[125]" : "z-[9999]"}`}
          style={{
            bottom: 'calc(var(--safe-bottom) + 8px)',
            pointerEvents: 'none',
            isolation: 'isolate', // prevents Google Maps stacking-context bleed
          }}
          data-testid="mobile-bottom-nav"
        >
          {/* Misma base (safe-bottom + 8px) y mismo centro vertical (22px) que las burbujas BRUNO IA (izq.) y Chat (der.): 12px + 4px + 12px = 28px = alto de las burbujas */}
          <button
            onClick={(e) => { e.stopPropagation(); bumpIdle(); setMinimized(false); }}
            onTouchStart={(e) => { touchHandlers.onTouchStart(e); bumpIdle(); }}
            onTouchEnd={touchHandlers.onTouchEnd}
            className={`group block mx-auto outline-none focus:outline-none transition-all duration-500 ease-out ${
              idle ? 'opacity-20' : 'opacity-90'
            }`}
            style={{
              pointerEvents: 'auto',
              padding: '12px 20px',
              WebkitTapHighlightColor: 'transparent',
              willChange: 'opacity, transform',
            }}
            aria-label={__t("Mostrar barra de navegación")}
            data-testid="nav-expand-btn"
          >
            <div className={`flex items-center justify-center gap-1.5 w-32 h-1 transition-all duration-500 ${
              idle ? 'blur-[1px]' : ''
            }`}>
              <span className={`h-1 w-1 rounded-full transition-colors ${idle ? 'bg-foreground/30' : 'bg-foreground/60 animate-pulse'}`} />
              <span
                className="h-[3px] flex-1 rounded-full bg-foreground/25 group-hover:bg-foreground/40 group-active:bg-foreground/60 transition-colors"
              />
              <span className={`h-1 w-1 rounded-full transition-colors ${idle ? 'bg-foreground/30' : 'bg-foreground/60 animate-pulse'}`} />
            </div>
          </button>
        </div>
      </>
    );
  }

  // FULL STATE - floating bubble bar (lifted 24px from bottom to clear
  // the OS home indicator on iOS + Android).
  return (
    <>
      {/* Scroll reserve so the last rows/products are never hidden under the pill (not on fixed-viewport pages) */}
      {!fixedViewport && <div aria-hidden style={{ height: 'var(--content-bottom)' }} data-testid="nav-scroll-reserve" />}
      <nav 
        className={`kb-hide fixed left-3 right-3 animate-in slide-in-from-bottom-4 duration-300 ${cameraOpen ? "z-[125]" : "z-[9999]"}`}
        style={{ bottom: 'calc(var(--safe-bottom) + var(--nav-gap, 8px))', isolation: 'isolate' }}
        data-testid="mobile-bottom-nav"
        {...touchHandlers}
      >
        <div className="relative max-w-md mx-auto">
          {/* Fondo de la pill: vidrio ultra transparente */}
          <div className="absolute inset-0 bg-background/45 dark:bg-background/35 backdrop-blur-2xl rounded-2xl border border-white/40 dark:border-white/10 shadow-xl shadow-black/[0.08] pointer-events-none" />

          {/* Iconos: solo iconos, 7 celdas iguales, centrados */}
          <div className="relative grid grid-cols-7 items-center px-1" style={{ height: 'var(--nav-h, 48px)' }}>
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = !item.isCreate && isActive(item);
              const go = () => { triggerHaptic("light"); if (item.isCreate) setOptionsOpen(true); else navigate(item.path); };
              return (
                <button
                  key={item.id}
                  onClick={go}
                  onPointerEnter={item.id === 'map' ? preloadBrunoMap : item.id === 'marketplace' ? preloadBrunoMall : undefined}
                  onTouchStart={item.id === 'map' ? preloadBrunoMap : item.id === 'marketplace' ? preloadBrunoMall : undefined}
                  className="relative flex items-center justify-center h-11 w-full min-w-[40px] rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-foreground/30 transition-transform duration-200 active:scale-90"
                  data-testid={`nav-${item.id}`}
                  aria-label={__t(item.isCreate ? __t("Opciones BRUNO") : item.label)}
                  aria-current={active ? 'page' : undefined}
                  title={__t(item.isCreate ? __t("Opciones BRUNO") : item.label)}
                >
                  {active && (
                    <motion.span
                      layoutId="nav-active-bubble"
                      className="absolute inset-y-[5px] inset-x-[6px] rounded-[14px] bg-foreground/[0.09] dark:bg-white/[0.12] border border-white/50 dark:border-white/15 backdrop-blur-md shadow-[0_6px_14px_-8px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.45)] pointer-events-none"
                      transition={{ type: 'spring', stiffness: 560, damping: 30, mass: 0.75 }}
                      initial={false}
                      data-testid="nav-active-bubble"
                    >
                      <motion.span key={item.id} className="absolute inset-0 rounded-[14px]" initial={{ scale: 1.14, y: -3, opacity: 0.6 }} animate={{ scale: 1, y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 480, damping: 22 }} />
                    </motion.span>
                  )}
                  <span className="relative z-10 flex items-center justify-center">
                    {item.isCreate ? (
                      /* Botón de opciones BRUNO (antes «+»): apps internas + Publicar */
                      /* misma línea que los demás íconos: transparente, trazo en el color del texto */
                      <span className={`block w-[24px] h-[24px] transition-colors duration-200 ${optionsOpen ? 'text-zinc-700 dark:text-zinc-100' : 'text-muted-foreground/75'}`} data-testid="nav-bruno-options"
                        style={{ background: 'currentColor', WebkitMask: 'url(/brand/icon-white.png) center / contain no-repeat', mask: 'url(/brand/icon-white.png) center / contain no-repeat' }} />
                    ) : item.showAvatar && user?.avatar_url ? (
                      <span className={`block w-6 h-6 rounded-full overflow-hidden ${active ? 'ring-2 ring-zinc-600/70 dark:ring-zinc-200/70 ring-offset-1 ring-offset-background' : ''}`}>
                        <img src={user.avatar_url} alt="" className="w-full h-full object-cover" />
                      </span>
                    ) : (
                      <span className="relative">
                        <Icon
                          className={`w-[22px] h-[22px] transition-colors duration-200 ${active ? 'text-zinc-700 dark:text-zinc-100' : 'text-muted-foreground/75'}`}
                          strokeWidth={active ? 2.3 : 1.6}
                        />
                        {item.hasIndicator && !active && (
                          <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse" />
                        )}
                        {item.hasBadge && unread > 0 && (
                          <span className="absolute -top-1.5 -right-2 min-w-[14px] h-3.5 px-0.5 bg-red-500 rounded-full flex items-center justify-center text-[8px] leading-none text-white font-bold" data-testid="nav-notifications-badge">{unread > 99 ? "99+" : unread}</span>
                        )}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Minimize handle */}
          <button 
            onClick={() => setMinimized(true)}
            className="absolute -top-3 left-1/2 -translate-x-1/2 w-8 h-3 flex items-center justify-center rounded-t-lg bg-border/40 backdrop-blur-sm hover:bg-border/60 transition-colors"
            data-testid="nav-minimize-btn"
          >
            <ChevronDown className="w-3 h-3 text-muted-foreground" />
          </button>
        </div>
      </nav>

      <BrunoOptionsMenu open={optionsOpen} onClose={() => setOptionsOpen(false)} onPublish={() => setTimeout(() => setPublishMenuOpen(true), 180)} />
      <BrunoPublishMenu
        open={publishMenuOpen}
        onClose={() => setPublishMenuOpen(false)}
        onPick={async ({ type, source, file }) => {
          // Helper: publish a story given a file
          const publishStory = async (mediaFile, meta = {}) => {
            const { brunoToast } = await import("@/components/bruno/BrunoToast");
            const isVideo = isVideoFile(mediaFile);
            if (isVideo) { const lim = await getUploadLimits(token).catch(() => null); if (lim?.video_max_bytes) setVideoLimit(lim.video_max_bytes); }
            if (videoTooLarge(mediaFile)) { brunoToast.error(__t("Video demasiado grande"), { description: videoTooLargeMsg() }); return; }
            try {
              let upData;
              if (isVideo) upData = await uploadVideoDirect(mediaFile, { token, folder: "bruno/stories" });
              else {
                const form = new FormData();
                form.append("file", mediaFile);
                const up = await axios.post(`${API}/upload/image?aspect=9:16`, form, { headers: { Authorization: `Bearer ${token}`, "Content-Type": "multipart/form-data" }, timeout: 0 });
                upData = up.data;
              }
              const mediaUrl = upData.url || upData.secure_url;
              if (!mediaUrl) throw new Error("no url");
              await axios.post(`${API}/stories/`, {
                media_url: mediaUrl,
                media_type: isVideo ? "video" : "image",
                caption: null,
                duration: isVideo ? 15 : 5,
                visibility: "public",
                music: meta?.music || null,
              }, { headers: { Authorization: `Bearer ${token}` } });
              const { brunoToast } = await import("@/components/bruno/BrunoToast");
              brunoToast.publish("Publicado en Story", { description: __t("Disponible durante 24h.") });
            } catch (e) {
              brunoToast.error(__t("No se pudo publicar"), { description: e?.userMessage || e?.response?.data?.detail || "Revisa tu conexión e inténtalo de nuevo." });
            }
          };

          // Helper: publish a FEED POST / REEL (permanent) given a file
          const publishPost = async (mediaFile, meta = {}) => {
            const { brunoToast } = await import("@/components/bruno/BrunoToast");
            const isVideo = isVideoFile(mediaFile);
            if (isVideo) { const lim = await getUploadLimits(token).catch(() => null); if (lim?.video_max_bytes) setVideoLimit(lim.video_max_bytes); }
            if (videoTooLarge(mediaFile)) { brunoToast.error(__t("Video demasiado grande"), { description: videoTooLargeMsg() }); return; }
            const tid = `publish-${Date.now()}`;
            brunoToast.loading(isVideo ? __t("Subiendo tu video… 0%") : __t("Publicando…"), { id: tid, description: __t("No cierres la app.") });
            try {
              let u;
              if (isVideo) {
                u = await uploadVideoDirect(mediaFile, { token, onProgress: (p) => brunoToast.loading(p.phase === "process" ? __t("Procesando tu video…") : p.phase === "retry" ? `Reintentando… ${p.pct}%` : `Subiendo tu video… ${p.pct}%`, { id: tid, description: p.phase === "retry" ? __t("Se reanuda donde se quedó.") : __t("No cierres la app.") }) });
              } else {
                const form = new FormData();
                form.append("file", mediaFile);
                const up = await axios.post(`${API}/upload/image`, form, { headers: { Authorization: `Bearer ${token}`, "Content-Type": "multipart/form-data" }, timeout: 0 });
                u = up.data || {};
              }
              const mediaUrl = u.url || u.secure_url;
              if (!mediaUrl) throw new Error("no url");
              const r = await axios.post(`${API}/posts`, {
                content: meta?.caption || "",
                media: [{ type: isVideo ? "video" : "image", url: mediaUrl, mp4_url: u.mp4_url || null, poster_url: u.poster_url || null, f_auto_url: u.f_auto_url || null, hls_url: u.hls_url || null, duration: u.duration || null }],
                post_type: isVideo ? "video" : "image",
                visibility: "public",
                audio: meta?.music?.url ? { source_post_id: meta.music.trackId, name: meta.music.title, url: meta.music.url } : null,
              }, { headers: { Authorization: `Bearer ${token}` } });
              brunoToast.dismiss(tid);
              brunoToast.publish(isVideo ? __t("Reel publicado") : __t("Publicación creada"), { id: tid, description: __t("Ya aparece en tu perfil, el feed y Reels.") });
              navigate(isVideo ? `/reels?id=${r.data.id}` : `/post/${r.data.id}`);
            } catch (e) {
              brunoToast.dismiss(tid);
              brunoToast.error(__t("No se pudo publicar"), { id: tid, description: e?.userMessage || e?.response?.data?.detail || "Revisa tu conexión e inténtalo de nuevo." });
            }
          };

          // Route by type
          // Elegir un archivo NUNCA publica: va al editor (video) o al compositor (imagen) y se publica con un botón explícito.
          // Devuelve false para mantener el menú abierto y permitir reintentar (mismo archivo incluido).
          const toEditor = async (f) => {
            const { brunoToast } = await import("@/components/bruno/BrunoToast");
            const kind = await sniffMediaKind(f);
            if (!kind) { brunoToast.error(__t("Archivo no compatible"), { description: UNSUPPORTED_MEDIA_MSG }); return false; }
            if (kind === "video") {
              const lim = await getUploadLimits(token).catch(() => null); if (lim?.video_max_bytes) setVideoLimit(lim.video_max_bytes);
              if (videoTooLarge(f)) { brunoToast.error(__t("Video demasiado grande"), { description: videoTooLargeMsg() }); return false; }
            }
            const file = kind === "video" && !isVideoFile(f) ? new File([f], `${f.name || "video"}.mp4`, { type: "video/mp4", lastModified: f.lastModified }) : f;
            setPendingMedia(file, { type, kind });
            navigate(kind === "video" ? `/camera?import=${Date.now()}` : `/compose?import=${Date.now()}`);
            return true;
          };
          if (type === "post") {
            if (source === "gallery" && file) return toEditor(file);
            if (source === "camera") {
              openCamera({ mode: "both", surface: "reel", onCapture: async (capturedFile, meta) => publishPost(capturedFile, meta) });
              return;
            }
            navigate("/compose");
            return;
          }
          if (type === "status") {
            navigate("/my-profile?status=1");
            return;
          }
          if (type === "live") {
            navigate(token ? "/lives/start" : "/login?next=%2Flives%2Fstart");
            return;
          }
          if (type === "reel") {
            // Reels are permanent video posts (not 24h stories)
            if (source === "gallery" && file) return toEditor(file);
            openCamera({
              mode: "video",
              surface: "reel",
              onCapture: async (capturedFile, meta) => publishPost(capturedFile, meta),
            });
            return;
          }
          // type === "story"
          if (source === "gallery" && file) {
            await publishStory(file);
            return;
          }
          if (source === "private") {
            navigate("/my-profile?tab=stories&private=1");
            return;
          }
          // camera (live)
          openCamera({
            mode: "both",
            surface: "story",
            startWith: "camera",
            onCapture: async (capturedFile, meta) => publishStory(capturedFile, meta),
          });
        }}
      />
    </>
  );
};

export default MobileBottomNav;
