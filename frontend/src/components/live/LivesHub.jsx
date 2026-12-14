/* B-Live · pestaña Live dentro de /reels: Go Live, búsqueda, categorías, «En vivo ahora / Próximos / Anteriores», Siguiendo e Historial. */
import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import { Radio, Eye, Lock, KeyRound, Loader2, Search, CalendarClock, History, Heart, Play } from "lucide-react";
import { brunoToast } from "@/components/bruno/BrunoToast";
import UpcomingLives from "@/components/live/UpcomingLives";
import { CategoryPills, useLiveCategories, CATEGORY_ICONS } from "@/components/live/CategoryKit";
import { OfficialBadge } from "@/components/OfficialBadge";
import { t as __t } from "@/contexts/LanguageContext";
import { useDiscoverShelves, DiscoverProvider, ShelfSlot } from "@/components/discover/FeedShelves";

const API = process.env.REACT_APP_BACKEND_URL + "/api";
const fmtWhen = (iso) => { try { return new Date(iso).toLocaleString(undefined, { weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }); } catch { return ""; } };

export const LiveCard = ({ live, cats = [] }) => {
  const cat = cats.find((c) => c.id === live.category);
  const I = CATEGORY_ICONS[live.category] || Radio;
  const img = live.thumbnail_url || live.cover_url || live.host_avatar;
  const isLive = live.status === "live";
  const paused = isLive && live.host_online === false;
  return (
    <Link to={`/lives/${live.id}`} className="relative rounded-2xl overflow-hidden aspect-[3/4] bg-zinc-900 no-glass block" data-testid={`live-item-${live.id}`} data-status={live.status} data-host-online={String(live.host_online ?? "")}>
      {img ? <img src={img} alt="" className="w-full h-full object-cover opacity-85" loading="lazy" data-testid={`live-thumb-${live.id}`} /> : <div className="w-full h-full grid place-items-center bg-gradient-to-br from-zinc-800 to-zinc-950"><I className="w-10 h-10 text-white/40" /></div>}
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-black/10" />
      <div className="absolute top-2 left-2 flex items-center gap-1">
        {isLive ? <span className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-white text-[10px] font-bold ${paused ? "bg-zinc-600" : "bg-red-500"}`} data-testid={`live-badge-${live.id}`}>{!paused && <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />}{paused ? __t("EN PAUSA") : __t("EN VIVO")}</span>
          : live.status === "scheduled" ? <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary text-white text-[10px] font-bold" data-testid={`live-badge-${live.id}`}><CalendarClock className="w-3 h-3" />{__t("Próximo")}</span>
          : <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/60 text-white text-[10px] font-bold" data-testid={`live-badge-${live.id}`}><Play className="w-3 h-3" />{__t("Anterior")}</span>}
      </div>
      <div className="absolute top-2 right-2 flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/50 text-white text-[10px]" data-testid={`live-viewers-${live.id}`}><Eye className="w-2.5 h-2.5" /> {isLive ? (live.viewer_count || 0) : (live.peak_viewers || live.total_viewers || 0)}</div>
      {cat && <span className="absolute left-2 top-9 inline-flex items-center gap-1 rounded-full bg-white/15 backdrop-blur text-white text-[9px] font-semibold px-1.5 py-0.5" data-testid={`live-cat-${live.id}`}><I className="w-2.5 h-2.5" />{cat.name}</span>}
      <div className="absolute bottom-2 left-2 right-2">
        <div className="flex items-center gap-1.5 mb-1">
          <span className="w-7 h-7 rounded-full overflow-hidden bg-white/20 ring-2 ring-white/70 shrink-0 grid place-items-center" data-testid={`live-host-avatar-${live.id}`}>{live.host_avatar ? <img src={live.host_avatar} alt="" className="w-full h-full object-cover" /> : <span className="text-[10px] font-bold text-white">{(live.host_name || "?").charAt(0)}</span>}</span>
          <span className="text-white/80 text-[10px] truncate flex items-center gap-1">@{live.host_name || "usuario"}<OfficialBadge show={live.host_official} compact /></span>
        </div>
        <p className="text-white text-xs font-bold truncate">{live.title || __t("En vivo")}</p>
        {live.status === "scheduled" && live.scheduled_at && <p className="text-white/70 text-[10px] truncate">{fmtWhen(live.scheduled_at)}</p>}
        {live.status === "ended" && <p className="text-white/70 text-[10px] truncate inline-flex items-center gap-1"><Heart className="w-2.5 h-2.5" />{live.hearts_count || 0}{live.replay_post_id ? ` · ${__t("Repetición disponible")}` : ""}</p>}
      </div>
    </Link>
  );
};

const Section = ({ icon: I, title, items, cats, empty, testid }) => (
  <section className="mb-5" data-testid={testid}>
    <h2 className="text-white font-bold text-sm mb-2 flex items-center gap-1.5"><I className="w-4 h-4 text-primary" />{title}<span className="text-white/50 font-normal">({items.length})</span></h2>
    {items.length === 0 ? <p className="text-white/55 text-xs bruno-glass rounded-2xl border border-white/10 p-3" data-testid={`${testid}-empty`}>{empty}</p>
      : <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">{items.map((l) => <LiveCard key={l.id} live={l} cats={cats} />)}</div>}
  </section>
);

export default function LivesHub(props) {
  const discover = useDiscoverShelves("lives");
  return <DiscoverProvider value={discover}><LivesHubInner {...props} /></DiscoverProvider>;
}

function LivesHubInner({ token, navigate: nav }) {
  const navigate = nav || useNavigate(); // eslint-disable-line react-hooks/rules-of-hooks
  const cats = useLiveCategories();
  const [scope, setScope] = useState("all"); // all | following | history
  const [category, setCategory] = useState(() => new URLSearchParams(window.location.search).get("category") || null);
  const [q, setQ] = useState("");
  const [data, setData] = useState(null);
  const [code, setCode] = useState("");
  const headers = useMemo(() => (token ? { Authorization: `Bearer ${token}` } : {}), [token]);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        if (scope === "following") {
          if (!token) { setData({ live: [], upcoming: [], past: [] }); return; }
          const r = await axios.get(`${API}/lives/following`, { headers });
          const rows = (Array.isArray(r.data) ? r.data : []).filter((l) => !category || l.category === category).filter((l) => !q || `${l.title} ${l.host_name}`.toLowerCase().includes(q.toLowerCase()));
          if (alive) setData({ live: rows.filter((l) => l.status === "live"), upcoming: rows.filter((l) => l.status === "scheduled"), past: rows.filter((l) => l.status === "ended") });
          return;
        }
        if (scope === "history") {
          if (!token) { setData({ live: [], upcoming: [], past: [] }); return; }
          const r = await axios.get(`${API}/lives/history`, { headers });
          const rows = (Array.isArray(r.data) ? r.data : []).filter((l) => !category || l.category === category).filter((l) => !q || `${l.title} ${l.host_name}`.toLowerCase().includes(q.toLowerCase()));
          if (alive) setData({ live: rows.filter((l) => l.status === "live"), upcoming: [], past: rows.filter((l) => l.status !== "live") });
          return;
        }
        const r = await axios.get(`${API}/lives/search`, { headers, params: { q: q || "", category: category || undefined } });
        const d = r.data || {};
        const arr = (x) => (Array.isArray(x) ? x : []);
        if (alive) setData({ ...d, live: arr(d.live), upcoming: arr(d.upcoming), past: arr(d.past) });
      } catch { if (alive) setData({ live: [], upcoming: [], past: [] }); }
    };
    const t = setTimeout(load, q ? 300 : 0);
    const poll = setInterval(load, 15000);
    return () => { alive = false; clearTimeout(t); clearInterval(poll); };
  }, [scope, category, q, token, headers]);

  const joinPrivate = () => {
    const c = code.trim().toUpperCase();
    if (c.length < 6) return brunoToast.error(__t("Ingresa el código de 6 caracteres"));
    navigate(`/lives/join?code=${c}`);
  };
  const goLive = () => navigate(token ? "/lives/start" : "/login?next=%2Flives%2Fstart");

  return (
    <div className="h-full overflow-y-auto px-4 pb-32" style={{ paddingTop: "calc(var(--safe-top) + 64px)" }} data-testid="lives-grid">
      <div className="flex items-center gap-2 mb-3">
        <div className="flex-1 flex items-center gap-2 bruno-glass rounded-full border h-10 px-3 dark:bg-white/10 dark:border-white/15 dark:[&_input::placeholder]:text-white/60 dark:[&_input]:text-white"><Search className="w-4 h-4 text-muted-foreground shrink-0" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={__t("Buscar lives, anfitriones, #hashtags…")} className="flex-1 bg-transparent outline-none text-sm" data-testid="lives-search-input" /></div>
        <button onClick={goLive} className="h-10 px-4 rounded-full bg-red-500 text-white text-sm font-bold inline-flex items-center gap-1.5 shadow-lg shadow-red-500/30 active:scale-95 transition-transform" data-testid="lives-go-live-btn"><Radio className="w-4 h-4" />{__t("Transmitir en vivo")}</button>
      </div>
      <div className="flex items-center gap-1 p-1 rounded-full bg-white/10 w-fit mb-2" data-testid="lives-scope-tabs">
        {[["all", __t("Todos"), Radio], ["following", __t("Siguiendo"), Heart], ["history", __t("Historial"), History]].map(([id, label, I]) => (
          <button key={id} onClick={() => setScope(id)} className={`h-8 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1 ${scope === id ? "bg-white text-black" : "text-white/75"}`} data-testid={`lives-scope-${id}`}><I className="w-3.5 h-3.5" />{label}</button>
        ))}
      </div>
      <CategoryPills value={category} onChange={setCategory} testid="lives-category-filter" className="mb-3" />
      {scope === "all" && <UpcomingLives token={token} />}
      <div className="bruno-glass rounded-[22px] border p-3 mb-4 flex items-center gap-2 dark:bg-white/10 dark:border-white/15 dark:[&_input::placeholder]:text-white/60 dark:[&_input]:text-white" data-testid="lives-private-join">
        <Lock className="w-4 h-4 text-primary shrink-0" />
        <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 6))} placeholder={__t("Código de live privado")} maxLength={6} className="flex-1 bg-transparent outline-none text-sm tracking-[0.2em] font-mono placeholder:tracking-normal placeholder:font-sans" data-testid="lives-private-code-input" />
        <button onClick={joinPrivate} className="h-9 px-3 rounded-full bg-primary text-white text-xs font-semibold inline-flex items-center gap-1" data-testid="lives-private-join-btn"><KeyRound className="w-3.5 h-3.5" /> {__t("Entrar")}</button>
      </div>
      {!data ? <div className="grid place-items-center py-16"><Loader2 className="w-8 h-8 text-white animate-spin" /></div> : (
        <>
          {(scope === "following" || scope === "history") && !token && <p className="text-white/60 text-sm text-center py-6" data-testid="lives-scope-login">{__t("Inicia sesión para ver esta lista.")}</p>}
          <Section icon={Radio} title={__t("En vivo ahora")} items={data.live} cats={cats} testid="lives-section-live" empty={scope === "history" ? __t("No estás en ningún live ahora.") : scope === "following" ? __t("Nadie de quienes sigues está en vivo ahora.") : <>{__t("Nadie está en vivo ahora.")} <button onClick={goLive} className="text-primary font-semibold underline" data-testid="lives-empty-go-live">{__t("¡Sé el primero!")}</button></>} />
          {scope === "all" && <ShelfSlot slot={1} dark className="mb-4 text-white" />}
          {scope !== "history" && <Section icon={CalendarClock} title={__t("Próximos")} items={data.upcoming} cats={cats} testid="lives-section-upcoming" empty={__t("No hay lives programados todavía.")} />}
          {scope === "all" && <ShelfSlot slot={0} count={2} dark className="mb-4 text-white" />}
          <Section icon={History} title={scope === "history" ? __t("Lives que viste") : __t("Anteriores")} items={data.past} cats={cats} testid="lives-section-past" empty={scope === "history" ? __t("Aún no has entrado a ningún live.") : __t("Aún no hay lives anteriores.")} />
        </>
      )}
    </div>
  );
}
