import React, { useCallback, useEffect, useState } from "react";
import BrunoSheetPage from "@/components/bruno/BrunoSheetPage";
import { useDiscoverShelves, DiscoverProvider, ShelfSlot, useFollow } from "@/components/discover/FeedShelves";
import { ListSkeleton } from "@/components/bruno/Skeletons";
import BrunoLogo from "@/components/bruno/BrunoLogo";
import { useNavigate, useLocation, Link } from "react-router-dom";
import axios from "axios";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  Bell,
  BellRing,
  BellOff,
  Settings,
  Check,
  CheckCheck,
  MessageCircle,
  Heart,
  UserPlus,
  Phone,
  ShoppingCart,
  Star,
  Camera,
  AtSign,
  Package,
  Tag,
  Loader2,
  Sparkles, QrCode, ListVideo, Wallet, Pin, Lock, ShieldAlert, Users, SmilePlus } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useRealtimeNotifications } from "@/contexts/RealtimeNotificationContext";
import { usePushNotifications } from "@/hooks/usePushNotifications";
import { brunoToast } from "@/components/bruno/BrunoToast";
import MissedCallsToday from "@/components/MissedCallsToday";
import { t as __t } from "@/contexts/LanguageContext";

const API = process.env.REACT_APP_BACKEND_URL + "/api";

const NOTIFICATION_ICONS = {
  comment_reaction: SmilePlus,
  group_post: Users,
  group_join_request: Users,
  group_joined: Users,
  group_approved: Users,
  comment_pinned: Pin,
  comment_hearted: Heart,
  comment_featured: Star,
  creator_post_followers: Lock,
  moderation: ShieldAlert,
  scheduled_published: Sparkles,
  share_scan: QrCode,
  like: Heart,
  comment: MessageCircle,
  reply: MessageCircle,
  live_started: Camera,
  live_replay: Camera,
  follow: UserPlus,
  repost: Sparkles,
  remix: Sparkles,
  moderation_warning: Bell,
  earnings_ready: Wallet,
  connect_reminder: Wallet,
  incoming_call: Phone,
  new_message: MessageCircle,
  new_follower: UserPlus,
  post_like: Heart,
  post_comment: MessageCircle,
  product_favorited: Star,
  product_cart_added: ShoppingCart,
  new_story: Camera,
  mention: AtSign,
  order_update: Package,
  promotion: Tag,
  deal_commission: Sparkles,
  series_episode: ListVideo,
};

const NOTIFICATION_COLORS = {
  comment_reaction: "text-rose-500 bg-rose-500/10",
  group_post: "text-primary bg-primary/10",
  group_join_request: "text-amber-600 bg-amber-500/10",
  group_joined: "text-primary bg-primary/10",
  group_approved: "text-emerald-600 bg-emerald-500/10",
  comment_pinned: "text-primary bg-primary/10",
  comment_hearted: "text-rose-500 bg-rose-500/10",
  comment_featured: "text-amber-500 bg-amber-500/10",
  creator_post_followers: "text-primary bg-primary/10",
  moderation: "text-red-600 bg-red-500/10",
  scheduled_published: "text-amber-500 bg-amber-500/10",
  share_scan: "text-primary bg-primary/10",
  like: "text-pink-500 bg-pink-500/10",
  comment: "text-blue-500 bg-blue-500/10",
  reply: "text-blue-500 bg-blue-500/10",
  live_started: "text-red-500 bg-red-500/10",
  live_replay: "text-red-500 bg-red-500/10",
  follow: "text-purple-500 bg-purple-500/10",
  repost: "text-orange-500 bg-orange-500/10",
  remix: "text-orange-500 bg-orange-500/10",
  moderation_warning: "text-red-500 bg-red-500/10",
  earnings_ready: "text-emerald-600 bg-emerald-500/10",
  connect_reminder: "text-amber-600 bg-amber-500/10",
  incoming_call: "text-emerald-500 bg-emerald-500/10",
  new_message: "text-blue-500 bg-blue-500/10",
  new_follower: "text-purple-500 bg-purple-500/10",
  post_like: "text-pink-500 bg-pink-500/10",
  post_comment: "text-blue-500 bg-blue-500/10",
  mention: "text-orange-500 bg-orange-500/10",
  product_favorited: "text-amber-500 bg-amber-500/10",
  product_cart_added: "text-amber-500 bg-amber-500/10",
  new_story: "text-purple-500 bg-purple-500/10",
  order_update: "text-cyan-500 bg-cyan-500/10",
  promotion: "text-orange-500 bg-orange-500/10",
  deal_commission: "text-orange-500 bg-orange-500/10",
  series_episode: "text-primary bg-primary/10",
};

function timeAgo(iso) {
  if (!iso) return "";
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return "ahora";
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d`;
  return new Date(iso).toLocaleDateString();
}

const FILTERS = [
  { id: "all", label: __t("Todas") },
  { id: "unread", label: __t("No leídas") },
  { id: "mentions", label: __t("Menciones"), types: ["mention"] },
  { id: "social", label: __t("Social"), types: ["like", "comment", "reply", "follow", "repost", "remix", "live_started", "live_replay", "post_like", "post_comment", "new_follower", "new_story", "series_episode", "comment_pinned", "comment_hearted", "comment_featured", "creator_post_followers", "comment_reaction", "group_post", "group_join_request", "group_joined", "group_approved"] },
  { id: "deal", label: __t("DEAL"), types: ["deal_commission", "order_update", "product_favorited", "product_cart_added"] },
];

function NotificationRow({ notif, onMark, onClick }) {
  const Icon = NOTIFICATION_ICONS[notif.type] || Bell;
  const color = NOTIFICATION_COLORS[notif.type] || "text-zinc-500 bg-zinc-500/10";
  const isUnread = !notif.is_read && !notif.read;

  return (
    <motion.button
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: -40 }}
      whileTap={{ scale: 0.98 }}
      onClick={() => {
        if (isUnread) onMark?.(notif.ids || [notif.id]);
        onClick?.(notif);
      }}
      data-testid={`notif-${notif.id}`}
      className={`w-full flex items-start gap-3 p-3 rounded-2xl text-left transition-colors ${
        isUnread ? "bg-orange-500/[0.06] hover:bg-orange-500/10" : "hover:bg-muted/50"
      }`}
    >
      {notif.actors?.length > 1 ? (
        <div className="shrink-0 relative h-10 w-12" data-testid={`notif-stack-${notif.id}`}>
          {notif.actors.slice(0, 3).map((a, i) => (
            <div key={a.id || i} className="absolute top-0 h-8 w-8 rounded-full ring-2 ring-background overflow-hidden bg-primary/15 grid place-items-center text-[10px] font-bold text-primary" style={{ left: i * 12, zIndex: 3 - i }}>
              {a.avatar_url ? <img src={a.avatar_url} alt="" className="h-full w-full object-cover" /> : (a.username || "?").slice(0, 1).toUpperCase()}
            </div>
          ))}
          <span className={`absolute -bottom-1 -right-0.5 grid place-items-center h-5 w-5 rounded-full ${color} ring-2 ring-background`}><Icon className="h-3 w-3" /></span>
        </div>
      ) : (
        <div className={`shrink-0 grid place-items-center h-10 w-10 rounded-xl ${color}`}>
          <Icon className="h-5 w-5" />
        </div>
      )}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <p className="text-sm font-semibold truncate">
            {notif.actors?.length > 1
              ? `${notif.actors[0]?.username || "Alguien"}${notif.count > 2 ? ` y ${notif.count - 1} más` : notif.actors[1] ? ` y ${notif.actors[1].username}` : ""}`
              : notif.actor?.username || notif.title || "Bruno"}
          </p>
          {isUnread && <span className="h-1.5 w-1.5 rounded-full bg-orange-500 shrink-0" />}
        </div>
        <p className="text-xs text-muted-foreground line-clamp-2">
          {notif.body || notif.message || notif.title || ""}
        </p>
        <p className="text-[10px] text-muted-foreground/70 mt-0.5">{timeAgo(notif.created_at)}</p>
      </div>
      {["follow", "new_follower"].includes(notif.type) && (notif.actor?.id || notif.actor_id) && !(notif.actors?.length > 1) && <FollowBackChip uid={notif.actor?.id || notif.actor_id} />}
      {notif.preview_url && (
        <img src={notif.preview_url} alt="" className="shrink-0 w-12 h-12 rounded-lg object-cover bg-muted" data-testid={`notif-preview-${notif.id}`} />
      )}
    </motion.button>
  );
}

/* «Seguir también» en la notificación de un nuevo seguidor (sin salir de la lista). */
function FollowBackChip({ uid }) {
  const { following, toggle } = useFollow();
  const on = !!following[uid];
  return (
    <span role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); toggle(uid); }} onKeyDown={(e) => { if (e.key === "Enter") { e.stopPropagation(); toggle(uid); } }}
      className={`shrink-0 self-center h-8 px-3 rounded-full text-xs font-bold inline-flex items-center ${on ? "bg-muted" : "bg-[#FF7000] text-white"}`} data-testid={`notif-followback-${uid}`}>
      {on ? __t("Siguiendo") : __t("Seguir también")}
    </span>
  );
}

/* Agrupa por fecha como «Hoy», «Ayer», «Esta semana», «Antes». */
function dayGroup(iso) {
  const d = new Date(iso); if (Number.isNaN(d.getTime())) return "Antes";
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const diff = (start - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5;
  return diff <= 0 ? "Hoy" : diff === 1 ? "Ayer" : diff < 7 ? "Esta semana" : "Antes";
}

export default function NotificationsPage() {
  const discover = useDiscoverShelves("feed", { kinds: "people" });
  const navigate = useNavigate();
  const location = useLocation();
  // Cerrar la hoja: vuelve a la pantalla anterior (o al inicio si se abrió directo)
  const closeSheet = useCallback(() => {
    if (location.key && location.key !== "default") navigate(-1); else navigate("/", { replace: true });
  }, [navigate, location.key]);
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") closeSheet(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeSheet]);
  const { token } = useAuth();
  const { subscribe: subscribeRealtime, connected: realtimeConnected } = useRealtimeNotifications();
  const { isSubscribed, permission, subscribe, unsubscribe, isSupported } = usePushNotifications();

  const [notifs, setNotifs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [showSettings, setShowSettings] = useState(false);
  const [marking, setMarking] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await axios.get(`${API}/notifications?limit=50`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setNotifs(Array.isArray(res.data) ? res.data : []);
    } catch (_) {
      setNotifs([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!token) return;
    load();
    // Realtime subscription — new notifications appear instantly
    const unsubscribe = subscribeRealtime((notif) => {
      setNotifs((arr) => {
        // Optimistic insert; the grouped list is re-fetched right after so stacks stay coherent
        if (notif.id && arr.some((n) => n.id === notif.id || n.ids?.includes(notif.id))) return arr;
        return [{ ...notif, is_read: false }, ...arr];
      });
      clearTimeout(window.__notifReload);
      window.__notifReload = setTimeout(load, 800);
    });
    return () => unsubscribe?.();
  }, [token, subscribeRealtime]);

  const handleMark = async (ids) => {
    const list = Array.isArray(ids) ? ids : [ids];
    setNotifs((arr) =>
      arr.map((n) => (list.includes(n.id) ? { ...n, is_read: true, read: true } : n))
    );
    try {
      await axios.put(`${API}/notifications/read-many`, { ids: list }, { headers: { Authorization: `Bearer ${token}` } });
    } catch (_) {
      /* ignore */
    }
  };

  const handleMarkAll = async () => {
    setMarking(true);
    try {
      await axios.put(`${API}/notifications/read`, {}, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setNotifs((arr) => arr.map((n) => ({ ...n, is_read: true, read: true })));
      brunoToast.success(__t("Todas marcadas como leídas"));
    } catch (_) {
      brunoToast.error(__t("No se pudo marcar todas"));
    } finally {
      setMarking(false);
    }
  };

  const handleClick = (n) => {
    const url = n.url || n.action_url || (n.type === "premium_gift" && n.target_id ? `/cards/${n.target_id}/edit?tab=design` : n.type === "scheduled_published" && n.target_id ? `/reels?id=${n.target_id}` : n.target_type === "post" && n.target_id ? `/post/${n.target_id}` : n.target_type === "user" && n.target_id ? `/profile/${n.target_id}` : null);
    if (url) navigate(url);
  };

  const togglePush = async () => {
    try {
      if (isSubscribed) await unsubscribe();
      else await subscribe();
    } catch (_) {
      brunoToast.error(__t("Error en notificaciones push"));
    }
  };

  // Apply filter
  const filtered = (() => {
    const f = FILTERS.find((x) => x.id === filter);
    if (!f) return notifs;
    if (filter === "all") return notifs;
    if (filter === "unread") return notifs.filter((n) => !(n.is_read || n.read));
    if (f.types) return notifs.filter((n) => f.types.includes(n.type));
    return notifs;
  })();

  const unreadCount = notifs.filter((n) => !(n.is_read || n.read)).length;

  return (
    <DiscoverProvider value={discover}>
    <BrunoSheetPage
      testid="notifications-page"
      onClose={closeSheet}
      icon={unreadCount > 0 ? <BellRing className="w-4 h-4 text-primary shrink-0" /> : <Bell className="w-4 h-4 text-primary shrink-0" />}
      title={<span className="inline-flex items-center gap-2 min-w-0"><span className="truncate">{__t("Notificaciones")}</span>
        {realtimeConnected && (
          <span title={__t("Conectado en tiempo real")} data-testid="realtime-status" className="hidden min-[360px]:inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-600 bg-emerald-500/15 rounded-full px-1.5 py-0.5">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />{__t("LIVE")}
          </span>
        )}
        {unreadCount > 0 && <span className="text-[10px] font-bold uppercase tracking-wider text-white bg-primary rounded-full px-2 py-0.5">{unreadCount}</span>}
      </span>}
      actions={<>
        {unreadCount > 0 && (
          <button onClick={handleMarkAll} disabled={marking} data-testid="notifs-mark-all" aria-label={__t("Marcar todas")} title={__t("Marcar todas")} className="h-8 rounded-full bg-muted px-2.5 text-xs font-semibold text-primary inline-flex items-center gap-1 disabled:opacity-50 shrink-0 whitespace-nowrap">
            {marking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCheck className="h-3.5 w-3.5" />}<span className="hidden min-[400px]:inline">{__t("Marcar todas")}</span>
          </button>
        )}
        <button onClick={() => setShowSettings((v) => !v)} data-testid="notif-settings-toggle" aria-label={__t("Configuración de notificaciones")} aria-expanded={showSettings} title={__t("Configuración de notificaciones")}
          className={`relative w-8 h-8 rounded-full grid place-items-center shrink-0 transition-colors ${showSettings ? "bg-primary text-white" : "bg-muted"}`}>
          <Settings className="h-4 w-4" />
          {isSupported && <span className={`absolute top-0.5 right-0.5 h-2 w-2 rounded-full ring-2 ring-background ${isSubscribed ? "bg-emerald-500" : "bg-zinc-400"}`} aria-hidden="true" />}
        </button>
      </>}
      contentClassName="!px-0"
    >
      <MissedCallsToday token={token} />

      <div className="px-3 py-3">
        {/* Configuración: se abre con el botón pequeño ⚙ del encabezado */}
        <motion.div layout className="mb-3 empty:mb-0">
          <AnimatePresence initial={false}>
            {showSettings && (
              <motion.div
                key="settings-panel"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.3 }}
                className="overflow-hidden"
                data-testid="notif-settings-panel"
              >
                <div className="mt-2 rounded-2xl bg-card border border-border/60 p-3 space-y-2.5">
                  {isSupported && (
                    <button
                      onClick={togglePush}
                      className="w-full flex items-center gap-3 rounded-xl p-2.5 hover:bg-muted/60 text-left"
                    >
                      <span className="grid place-items-center h-9 w-9 rounded-lg bg-orange-500/10 text-orange-500">
                        {isSubscribed ? <BellRing className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
                      </span>
                      <div className="flex-1">
                        <p className="text-sm font-semibold">
                          {isSubscribed ? __t("Push activadas") : __t("Activar push")}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {__t("Recibe alertas instantáneas en este navegador")}
                        </p>
                      </div>
                      <span className={`text-[10px] font-bold rounded-full px-2 py-0.5 ${isSubscribed ? "bg-emerald-500/15 text-emerald-600" : "bg-zinc-500/15 text-zinc-500"}`}>
                        {isSubscribed ? "ON" : "OFF"}
                      </span>
                    </button>
                  )}
                  <Link
                    to="/settings/notifications"
                    className="w-full flex items-center gap-3 rounded-xl p-2.5 hover:bg-muted/60"
                  >
                    <span className="grid place-items-center h-9 w-9 rounded-lg bg-blue-500/10 text-blue-500">
                      <Settings className="h-4 w-4" />
                    </span>
                    <div className="flex-1">
                      <p className="text-sm font-semibold">{__t("Preferencias detalladas")}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {__t("Activa/desactiva cada tipo de notificación")}
                      </p>
                    </div>
                    <ArrowLeft className="h-4 w-4 text-muted-foreground rotate-180" />
                  </Link>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        {/* Filter chips */}
        <div className="overflow-x-auto scrollbar-none mb-3 -mx-3 px-3">
          <div className="flex gap-2 w-max">
            {FILTERS.map((f) => {
              const active = filter === f.id;
              return (
                <button
                  key={f.id}
                  onClick={() => setFilter(f.id)}
                  data-testid={`notif-filter-${f.id}`}
                  className={`shrink-0 text-xs font-semibold rounded-full px-3 py-1.5 border transition-colors ${
                    active
                      ? "bg-orange-500 border-orange-500 text-white"
                      : "bg-card border-border/60 text-foreground hover:bg-muted/60"
                  }`}
                >
                  {f.label}
                  {f.id === "unread" && unreadCount > 0 && (
                    <span className={`ml-1.5 text-[10px] font-bold rounded-full px-1.5 py-px ${active ? "bg-white/20" : "bg-orange-500/20 text-orange-500"}`}>
                      {unreadCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Notifications list */}
        {loading ? (
          <ListSkeleton rows={8} />
        ) : filtered.length === 0 ? (
          <>
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center py-16 px-4"
          >
            <div className="mx-auto h-16 w-16 rounded-2xl bg-card border border-border/60 grid place-items-center mb-3">
              <BrunoLogo variant="icon" tone="orange" className="w-9 bubble-float" />
            </div>
            <p className="font-semibold text-sm">
              {filter === "all" ? __t("Sin notificaciones") : __t("Nada por aquí")}
            </p>
            <p className="text-xs text-muted-foreground mt-1 max-w-xs mx-auto">
              {filter === "all"
                ? __t("Cuando ocurra algo importante te avisaremos aquí.")
                : __t("No hay notificaciones que coincidan con este filtro.")}
            </p>
          </motion.div>
          {filter === "all" && <div className="mt-2"><ShelfSlot slot={0} /></div>}
          </>
        ) : (
          <div className="space-y-1.5" data-testid="notifs-list">
            <AnimatePresence initial={false}>
              {filtered.map((n, i) => (
                <React.Fragment key={n.id}>
                  {(i === 0 || dayGroup(filtered[i - 1].created_at) !== dayGroup(n.created_at)) && <h3 className="px-2 pt-3 pb-1 text-sm font-extrabold" data-testid={`notif-group-${dayGroup(n.created_at)}`}>{__t(dayGroup(n.created_at))}</h3>}
                  <NotificationRow notif={n} onMark={handleMark} onClick={handleClick} />
                  {i === Math.min(5, filtered.length - 1) && <div className="py-2"><ShelfSlot slot={0} /></div>}
                </React.Fragment>
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>
    </BrunoSheetPage>
    </DiscoverProvider>
  );
}
