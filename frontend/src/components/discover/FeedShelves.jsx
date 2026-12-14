/* Minicuadros de «Descubrir» que se intercalan en los Feeds de cada sub-app (Reels/Feed, B-ook, B-Gamer, B-Live, B-Series, B-Mall):
   personas para seguir, reels que se reproducen en silencio mientras se ven, historias, B-Cards, productos, almacenes y publicidad.
   El backend (/api/discover/shelves) ya los entrega ordenados por el algoritmo de gustos; aquí solo se muestran y se registran
   las acciones (seguir, quitar, ocultar estante) para que el algoritmo aprenda. */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { UserPlus, UserCheck, X, MoreHorizontal, Play, Eye, Heart, Store, Bookmark, BookmarkCheck, BookOpen, Film, CreditCard, ShoppingBag, Megaphone, Users, PartyPopper, Volume2, VolumeX } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { brunoToast } from "@/components/bruno/BrunoToast";
import BrunoStoryViewer from "@/components/bruno/LazyBrunoStoryViewer";
import { t as __t } from "@/contexts/LanguageContext";

const API = process.env.REACT_APP_BACKEND_URL + "/api";
const ICON = { people: Users, reels: Film, stories: BookOpen, cards: CreditCard, products: ShoppingBag, stores: Store, ads: Megaphone };
const fmt = (n) => { n = Number(n || 0); return n >= 1e6 ? `${(n / 1e6).toFixed(1).replace(/\.0$/, "")} M` : n >= 1e3 ? `${(n / 1e3).toFixed(1).replace(/\.0$/, "")} mil` : String(n); };
const money = (v, c = "USD") => { try { return new Intl.NumberFormat(undefined, { style: "currency", currency: String(c || "USD").toUpperCase() }).format(Number(v || 0)); } catch { return `${v} ${c}`; } };

/* ---------- datos: un pedido por Feed; las ranuras toman estantes en orden (rotan si hay más ranuras que estantes) ---------- */
const ShelvesCtx = createContext(null);
export function useDiscoverShelves(app, { enabled = true, exclude = "", kinds = "" } = {}) {
  const { token } = useAuth();
  const [shelves, setShelves] = useState([]);
  const [personalized, setPersonalized] = useState(false);
  const load = useCallback(() => {
    if (!enabled) return;
    axios.get(`${API}/discover/shelves`, { params: { app, ...(exclude ? { exclude } : {}), ...(kinds ? { kinds } : {}) }, headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then((r) => { setShelves(r.data?.shelves || []); setPersonalized(!!r.data?.personalized); }).catch(() => setShelves([]));
  }, [app, token, enabled]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);
  const hideKind = (kind) => setShelves((s) => s.filter((x) => x.kind !== kind));
  const dropItem = (kind, id) => setShelves((s) => s.map((x) => (x.kind === kind ? { ...x, items: x.items.filter((i) => i.id !== id) } : x)).filter((x) => x.items.length > 0));
  return { shelves, personalized, reload: load, hideKind, dropItem, app };
}
export function DiscoverProvider({ value, children }) { return <ShelvesCtx.Provider value={value}>{children}</ShelvesCtx.Provider>; }
const useShelves = () => useContext(ShelvesCtx);

/* Ranura: muestra el estante n.º `slot` (rota). `count` estantes seguidos si se pide (pantalla completa de Reels). */
export function ShelfSlot({ slot = 0, count = 1, dark = false, className = "" }) {
  const ctx = useShelves();
  if (!ctx || !ctx.shelves.length) return null;
  const n = ctx.shelves.length;
  const picked = Array.from({ length: Math.min(count, n) }, (_, i) => ctx.shelves[(slot * count + i) % n]);
  return <div className={`space-y-3 ${className}`} data-testid={`shelf-slot-${slot}`}>{picked.map((s) => <Shelf key={s.kind} shelf={s} dark={dark} />)}</div>;
}

/* Inserta ranuras de estantes en una lista: después del elemento `first` y luego cada `every`. */
export function withShelves(items, renderItem, { first = 3, every = 6, keyOf = (x, i) => x?.id ?? i, enabled = true, slotClassName = "", dark = false } = {}) {
  const out = []; let slot = 0;
  items.forEach((it, i) => {
    out.push(<React.Fragment key={`it-${keyOf(it, i)}`}>{renderItem(it, i)}</React.Fragment>);
    if (enabled && (i + 1 === first || (i + 1 > first && (i + 1 - first) % every === 0))) out.push(<ShelfSlot key={`shelf-${slot}`} slot={slot++} dark={dark} className={slotClassName} />);
  });
  return out;
}

function ShelfHeader({ shelf, dark, onSeeAll }) {
  const ctx = useShelves(); const { token } = useAuth();
  const [menu, setMenu] = useState(false);
  const I = ICON[shelf.kind] || Users;
  const hide = async () => {
    ctx?.hideKind(shelf.kind); setMenu(false);
    if (token) axios.post(`${API}/discover/hide-shelf`, { kind: shelf.kind }, { headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
    brunoToast.info(__t("No verás este tipo de sugerencias por 7 días"));
  };
  return (
    <div className="flex items-start gap-2 px-3 pt-3 min-w-0">
      <I className={`w-5 h-5 shrink-0 mt-0.5 ${shelf.kind === "ads" ? "text-[#FF7000]" : ""}`} />
      <div className="min-w-0 flex-1">
        <p className="font-bold text-[15px] leading-tight line-clamp-2">{__t(shelf.title)}</p>
        {shelf.subtitle && <p className={`text-xs mt-0.5 ${dark ? "text-white/60" : "text-muted-foreground"}`}>{__t(shelf.subtitle)}</p>}
      </div>
      {onSeeAll && <button type="button" onClick={onSeeAll} className="text-xs font-semibold text-[#FF7000] shrink-0 h-7 px-2" data-testid={`shelf-seeall-${shelf.kind}`}>{__t("Ver todo")}</button>}
      <div className="relative shrink-0">
        <button type="button" onClick={() => setMenu((m) => !m)} className="w-7 h-7 grid place-items-center rounded-full hover:bg-white/10" aria-label={__t("Opciones")}><MoreHorizontal className="w-4 h-4" /></button>
        {menu && <div className="absolute right-0 top-8 z-20 w-56 rounded-xl border bg-[#FBF6F0] dark:bg-[#1C1917] text-foreground shadow-xl p-1 text-sm">
          <button type="button" onClick={hide} className="w-full text-left px-3 py-2 rounded-lg hover:bg-muted">{__t("Ocultar estas sugerencias")}</button>
          <button type="button" onClick={() => { setMenu(false); window.dispatchEvent(new CustomEvent("bruno:open-algorithm")); }} className="w-full text-left px-3 py-2 rounded-lg hover:bg-muted">{__t("Tu algoritmo")}</button>
        </div>}
      </div>
      <button type="button" onClick={hide} className="w-7 h-7 grid place-items-center rounded-full hover:bg-white/10 shrink-0" aria-label={__t("Cerrar")} data-testid={`shelf-hide-${shelf.kind}`}><X className="w-4 h-4" /></button>
    </div>
  );
}

const Row = ({ children, testid }) => (
  <div className="flex gap-2 overflow-x-auto scrollbar-none px-3 pb-3 pt-2 snap-x snap-mandatory" style={{ touchAction: "pan-x", overscrollBehaviorX: "contain" }} data-testid={testid}>{children}</div>
);

export function Shelf({ shelf, dark = false }) {
  const navigate = useNavigate();
  const box = dark ? "bg-white/[0.06] text-white border-white/10" : "bg-card/80 backdrop-blur border";
  const seeAll = shelf.kind === "people" ? () => navigate("/discover") : shelf.kind === "stores" ? () => navigate("/mall?view=list") : shelf.kind === "products" ? () => navigate("/mall?view=list") : null;
  return (
    <section className={`rounded-2xl border overflow-hidden ${box}`} data-testid={`shelf-${shelf.kind}`}>
      <ShelfHeader shelf={shelf} dark={dark} onSeeAll={seeAll} />
      {shelf.kind === "people" && <PeopleRow items={shelf.items} dark={dark} />}
      {shelf.kind === "reels" && <ReelsRow items={shelf.items} />}
      {shelf.kind === "stories" && <StoriesRow items={shelf.items} />}
      {shelf.kind === "cards" && <CardsRow items={shelf.items} dark={dark} />}
      {shelf.kind === "products" && <ProductsRow items={shelf.items} dark={dark} />}
      {shelf.kind === "stores" && <StoresRow items={shelf.items} dark={dark} />}
      {shelf.kind === "ads" && <AdsRow items={shelf.items} />}
    </section>
  );
}

function useDismiss(kind) {
  const ctx = useShelves(); const { token } = useAuth();
  return (id) => { ctx?.dropItem(kind, id); if (token) axios.post(`${API}/discover/dismiss`, { kind, item_id: id }, { headers: { Authorization: `Bearer ${token}` } }).catch(() => {}); };
}

/* ---------- personas ---------- */
export function useFollow() {
  const { token } = useAuth(); const navigate = useNavigate();
  const [following, setFollowing] = useState({});
  const toggle = async (id) => {
    if (!token) { navigate("/login"); return; }
    const was = !!following[id]; setFollowing((f) => ({ ...f, [id]: !was }));
    try { const r = await axios.post(`${API}/users/${id}/follow`, {}, { headers: { Authorization: `Bearer ${token}` } }); setFollowing((f) => ({ ...f, [id]: !!r.data?.following })); }
    catch { setFollowing((f) => ({ ...f, [id]: was })); brunoToast.error(__t("No se pudo seguir")); }
  };
  return { following, toggle };
}
const Avatar = ({ u, size = "w-6 h-6" }) => <span className={`${size} rounded-full overflow-hidden bg-muted grid place-items-center text-[10px] font-bold ring-2 ring-[#1C1917] shrink-0`}>{u?.avatar ? <img src={u.avatar} alt="" className="w-full h-full object-cover" /> : (u?.name || "?")[0]}</span>;

function PeopleRow({ items, dark }) {
  const navigate = useNavigate(); const { following, toggle } = useFollow(); const dismiss = useDismiss("people");
  return (
    <Row testid="shelf-people-row">
      {items.map((p) => (
        <article key={p.id} className={`snap-start shrink-0 w-[36vw] max-w-[168px] min-w-[116px] rounded-2xl overflow-hidden border ${dark ? "border-white/10 bg-black/30" : "bg-background/60"}`} data-testid={`shelf-person-${p.id}`}>
          <div className="relative aspect-square bg-gradient-to-br from-[#FF7000]/40 to-[#8b5cf6]/40 cursor-pointer" onClick={() => navigate(`/profile/${p.id}`)}>
            {p.cover ? <img src={p.cover} alt="" className="absolute inset-0 w-full h-full object-cover" loading="lazy" /> : p.avatar ? <img src={p.avatar} alt="" className="absolute inset-0 w-full h-full object-cover" loading="lazy" /> : <span className="absolute inset-0 grid place-items-center text-4xl font-extrabold text-white/80">{(p.name || "?")[0]}</span>}
            <button type="button" onClick={(e) => { e.stopPropagation(); dismiss(p.id); }} className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/50 text-white grid place-items-center" aria-label={__t("Quitar")}><X className="w-3.5 h-3.5" /></button>
            {p.cover && p.avatar && <span className="absolute -bottom-4 left-2 w-9 h-9 rounded-full overflow-hidden ring-[2.5px] ring-[#FF7000] bg-muted"><img src={p.avatar} alt="" className="w-full h-full object-cover" /></span>}
          </div>
          <div className={`p-2 ${p.cover && p.avatar ? "pt-5" : ""}`}>
            <p className="font-bold text-[13px] leading-tight truncate">{p.name}</p>
            <p className={`text-[11px] truncate ${dark ? "text-white/60" : "text-muted-foreground"}`}>{p.username ? `@${p.username}` : p.subtitle}</p>
            <div className={`mt-1 flex items-center gap-1 text-[10px] min-h-[20px] ${dark ? "text-white/70" : "text-muted-foreground"}`}>
              {p.mutual?.length > 0 && <span className="flex -space-x-2">{p.mutual.slice(0, 3).map((m) => <Avatar key={m.id} u={m} />)}</span>}
              <span className="truncate">{p.follows_you ? __t("Te sigue") : p.mutual_count ? `${p.mutual_count} ${__t("en común")}` : p.followers_count ? `${fmt(p.followers_count)} ${__t("seguidores")}` : __t(p.reason)}</span>
            </div>
            <button type="button" onClick={() => toggle(p.id)} className={`mt-1.5 w-full h-8 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1 transition active:scale-[.98] ${following[p.id] ? (dark ? "bg-white/15 text-white" : "bg-muted") : "bg-[#FF7000] text-white"}`} data-testid={`shelf-follow-${p.id}`}>
              {following[p.id] ? <><UserCheck className="w-4 h-4" />{__t("Siguiendo")}</> : <><UserPlus className="w-4 h-4" />{p.follows_you ? __t("Seguir también") : __t("Seguir")}</>}
            </button>
          </div>
        </article>
      ))}
    </Row>
  );
}

/* ---------- reels que se reproducen en silencio mientras están a la vista ---------- */
function MiniReel({ r }) {
  const navigate = useNavigate(); const ref = useRef(null); const [muted, setMuted] = useState(true); const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const v = ref.current; if (!v || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => { if (e.intersectionRatio >= 0.6) { v.play().then(() => setPlaying(true)).catch(() => {}); } else { v.pause(); setPlaying(false); } }, { threshold: [0, 0.6, 1] });
    io.observe(v); return () => io.disconnect();
  }, []);
  return (
    <button type="button" onClick={() => navigate(`/reels?id=${r.id}`)} className="snap-start shrink-0 relative w-[36vw] max-w-[168px] min-w-[116px] aspect-[9/16] rounded-2xl overflow-hidden bg-black text-left" data-testid={`shelf-reel-${r.id}`}>
      <video ref={ref} src={r.video_url} poster={r.thumbnail || undefined} muted={muted} playsInline loop preload="metadata" className="absolute inset-0 w-full h-full object-cover" />
      <span className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/20 pointer-events-none" />
      {!playing && <Play className="absolute inset-0 m-auto w-9 h-9 text-white/90 drop-shadow pointer-events-none" />}
      <span role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); setMuted((m) => !m); }} className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/45 text-white grid place-items-center">{muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}</span>
      <div className="absolute bottom-2 inset-x-2 text-white">
        <p className="text-[11px] font-semibold truncate">{r.user?.name}</p>
        <p className="text-[10px] opacity-80 flex items-center gap-1"><Eye className="w-3 h-3" />{fmt(r.views)} · <Heart className="w-3 h-3" />{fmt(r.likes)}</p>
      </div>
    </button>
  );
}
function ReelsRow({ items }) { return <Row testid="shelf-reels-row">{items.map((r) => <MiniReel key={r.id} r={r} />)}</Row>; }

/* ---------- historias ---------- */
function StoriesRow({ items }) {
  const { token } = useAuth(); const [viewing, setViewing] = useState(null);
  const groups = useMemo(() => items.filter((s) => s.user).map((s) => ({ user_id: s.user.id, user_name: s.user.name, avatar_url: s.user.avatar, stories: [{ id: s.id, media_url: s.media_url, media_type: s.media_type, caption: s.caption, user_id: s.user.id }] })), [items]);
  const open = async (s) => {
    const base = groups.find((g) => g.user_id === s.user?.id); if (!base) return;
    try { const r = await axios.get(`${API}/stories/user/${s.user.id}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} }); setViewing(r.data?.length ? { ...base, stories: r.data } : base); } catch { setViewing(base); }
  };
  return (
    <>
      <Row testid="shelf-stories-row">
        {items.map((s) => (
          <button key={s.id} type="button" onClick={() => open(s)} className="snap-start shrink-0 relative w-[36vw] max-w-[168px] min-w-[116px] aspect-[9/16] rounded-2xl overflow-hidden bg-muted text-left" data-testid={`shelf-story-${s.id}`}>
            {s.thumbnail ? <img src={s.thumbnail} alt="" className="absolute inset-0 w-full h-full object-cover" loading="lazy" /> : s.media_type === "video" ? <video src={s.media_url} muted playsInline preload="metadata" className="absolute inset-0 w-full h-full object-cover" /> : null}
            <span className="absolute inset-0 bg-gradient-to-b from-black/30 via-transparent to-black/70" />
            <span className={`absolute top-2 left-2 w-10 h-10 rounded-full overflow-hidden ring-[3px] ${s.seen ? "ring-white/50" : "ring-[#FF7000]"} bg-muted grid place-items-center text-white font-bold`}>{s.user?.avatar ? <img src={s.user.avatar} alt="" className="w-full h-full object-cover" /> : (s.user?.name || "?")[0]}</span>
            <p className="absolute bottom-2 inset-x-2 text-white text-xs font-bold leading-tight line-clamp-2">{s.user?.name}</p>
          </button>
        ))}
      </Row>
      {viewing && <BrunoStoryViewer userStories={viewing} allUsers={groups} onClose={() => setViewing(null)} onNavigate={(g) => setViewing(g)} />}
    </>
  );
}

/* ---------- B-Cards ---------- */
function CardsRow({ items, dark }) {
  const navigate = useNavigate(); const dismiss = useDismiss("cards");
  return (
    <Row testid="shelf-cards-row">
      {items.map((c) => (
        <article key={c.id} onClick={() => navigate(`/c/${c.id}`)} className="snap-start shrink-0 w-[36vw] max-w-[168px] min-w-[116px] aspect-[3/4] rounded-2xl overflow-hidden relative cursor-pointer shadow-lg text-white" style={{ background: c.banner ? `center/cover url(${c.banner})` : `linear-gradient(135deg, ${c.color}, #1C1917)` }} data-testid={`shelf-card-${c.id}`}>
          <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
          <button type="button" onClick={(e) => { e.stopPropagation(); dismiss(c.id); }} className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/45 grid place-items-center" aria-label={__t("Quitar")}><X className="w-4 h-4" /></button>
          <span className="absolute top-2 left-2 text-[9px] font-bold uppercase tracking-wide rounded-full bg-white/20 px-1.5 py-0.5">B-Card</span>
          <div className="absolute bottom-2 left-2 right-2 min-w-0">
            <span className="w-9 h-9 mb-1 rounded-full overflow-hidden ring-2 ring-white/80 bg-white/20 grid place-items-center font-bold">{c.avatar ? <img src={c.avatar} alt="" className="w-full h-full object-cover" /> : (c.title || "B")[0]}</span>
            <p className="font-bold text-[13px] leading-tight line-clamp-2">{c.title}</p><p className="text-[10px] opacity-80 truncate">{c.subtitle || c.user?.name}</p>
          </div>
        </article>
      ))}
      <span className={`sr-only ${dark ? "" : ""}`} />
    </Row>
  );
}

/* ---------- productos ---------- */
function ProductsRow({ items, dark }) {
  const navigate = useNavigate(); const dismiss = useDismiss("products");
  return (
    <Row testid="shelf-products-row">
      {items.map((p) => (
        <article key={p.id} onClick={() => navigate(`/mall/p/${p.id}`)} className={`snap-start shrink-0 w-[36vw] max-w-[168px] min-w-[116px] rounded-2xl overflow-hidden border cursor-pointer ${dark ? "border-white/10 bg-black/30" : "bg-background/60"}`} data-testid={`shelf-product-${p.id}`}>
          <div className="relative aspect-square bg-muted">{p.image && <img src={p.image} alt="" className="w-full h-full object-cover" loading="lazy" />}
            <button type="button" onClick={(e) => { e.stopPropagation(); dismiss(p.id); }} className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/45 text-white grid place-items-center" aria-label={__t("Quitar")}><X className="w-3.5 h-3.5" /></button></div>
          <div className="p-2"><p className="text-xs font-semibold line-clamp-2 min-h-[32px]">{p.title}</p><p className="text-sm font-extrabold text-[#FF7000]">{money(p.price, p.currency)}</p><p className={`text-[10px] truncate ${dark ? "text-white/60" : "text-muted-foreground"}`}>{p.store?.name}</p></div>
        </article>
      ))}
    </Row>
  );
}

/* ---------- almacenes (guardar = hacerse cliente; el dueño recibe aviso) ---------- */
function StoresRow({ items, dark }) {
  const navigate = useNavigate(); const { token } = useAuth(); const [saved, setSaved] = useState({}); const dismiss = useDismiss("stores");
  const save = async (s) => {
    if (!token) { navigate("/login"); return; }
    const on = !saved[s.id]; setSaved((x) => ({ ...x, [s.id]: on }));
    try { if (on) await axios.post(`${API}/mall/saved-stores/${s.id}`, {}, { headers: { Authorization: `Bearer ${token}` } }); else await axios.delete(`${API}/mall/saved-stores/${s.id}`, { headers: { Authorization: `Bearer ${token}` } }); if (on) brunoToast.success(__t("Guardada en Mi B-Mall")); }
    catch { setSaved((x) => ({ ...x, [s.id]: !on })); }
  };
  return (
    <Row testid="shelf-stores-row">
      {items.map((s) => (
        <article key={s.id} className={`snap-start shrink-0 w-[36vw] max-w-[168px] min-w-[116px] rounded-2xl overflow-hidden border ${dark ? "border-white/10 bg-black/30" : "bg-background/60"}`} data-testid={`shelf-store-${s.id}`}>
          <div className="relative h-20 bg-gradient-to-br from-[#FF7000] to-[#ff9a3d] cursor-pointer" onClick={() => navigate(`/mall/store/${s.id}`)} style={s.cover ? { background: `center/cover url(${s.cover})` } : undefined}>
            {s.is_inaugurating && <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-white/90 text-[#FF7000] text-[10px] font-extrabold px-2 py-0.5"><PartyPopper className="w-3 h-3" />{__t("Inauguración")}</span>}
            <button type="button" onClick={(e) => { e.stopPropagation(); dismiss(s.id); }} className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/45 text-white grid place-items-center" aria-label={__t("Quitar")}><X className="w-3.5 h-3.5" /></button>
            <span className="absolute -bottom-5 left-2 w-10 h-10 rounded-xl overflow-hidden bg-white shadow grid place-items-center">{s.logo ? <img src={s.logo} alt="" className="w-full h-full object-cover" /> : <Store className="w-6 h-6 text-[#FF7000]" />}</span>
          </div>
          <div className="p-2 pt-6">
            <p className="font-bold text-[13px] truncate">{s.name}</p>
            <p className={`text-[11px] truncate ${dark ? "text-white/60" : "text-muted-foreground"}`}>{s.category || __t("Almacén")} · {fmt(s.followers_count)} {__t("seguidores")}</p>
            <div className="mt-2 flex gap-1.5">
              <button type="button" onClick={() => save(s)} className={`flex-1 h-8 rounded-xl text-[11px] font-bold inline-flex items-center justify-center gap-1 ${saved[s.id] ? (dark ? "bg-white/15" : "bg-muted") : "bg-[#FF7000] text-white"}`} data-testid={`shelf-store-save-${s.id}`}>{saved[s.id] ? <BookmarkCheck className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}{saved[s.id] ? __t("Guardada") : __t("Guardar")}</button>
              <button type="button" onClick={() => navigate(`/mall/store/${s.id}`)} className={`h-8 px-2 rounded-xl text-[11px] font-semibold ${dark ? "bg-white/10" : "bg-muted"}`}>{__t("Ver")}</button>
            </div>
          </div>
        </article>
      ))}
    </Row>
  );
}

/* ---------- publicidad (B-Promotion) ---------- */
function AdsRow({ items }) {
  const navigate = useNavigate(); const dismiss = useDismiss("ads");
  const go = (a) => (a.product_id ? navigate(`/mall/p/${a.product_id}`) : a.store_id ? navigate(`/mall/store/${a.store_id}`) : a.url ? window.open(a.url, "_blank", "noopener") : null);
  return (
    <Row testid="shelf-ads-row">
      {items.map((a) => (
        <article key={a.id} onClick={() => go(a)} className="snap-start shrink-0 w-[36vw] max-w-[168px] min-w-[116px] aspect-[3/4] rounded-2xl overflow-hidden relative cursor-pointer text-white" data-testid={`shelf-ad-${a.id}`}>
          {a.media_type === "video" ? <video src={a.image} muted playsInline autoPlay loop className="absolute inset-0 w-full h-full object-cover" /> : <img src={a.image} alt="" className="absolute inset-0 w-full h-full object-cover" loading="lazy" />}
          <span className="absolute inset-0 bg-gradient-to-t from-black/75 to-transparent" />
          <span className="absolute top-2 left-2 text-[10px] font-bold uppercase rounded-full bg-black/50 px-2 py-0.5">{__t("Patrocinado")}</span>
          <button type="button" onClick={(e) => { e.stopPropagation(); dismiss(a.id); }} className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/45 grid place-items-center" aria-label={__t("Quitar")}><X className="w-3.5 h-3.5" /></button>
          <div className="absolute bottom-2 inset-x-2 flex flex-col items-start gap-1"><p className="font-bold text-xs flex-1 line-clamp-3">{a.title}</p>{a.price != null && <span className="shrink-0 rounded-full bg-[#FF7000] px-2 py-0.5 text-[11px] font-extrabold">{money(a.price, a.currency)}</span>}</div>
        </article>
      ))}
    </Row>
  );
}
