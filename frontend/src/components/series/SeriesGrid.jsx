/**
 * SeriesGrid — pestaña "Series" de Reels: series públicas (solo publicadas y con capítulos públicos)
 * + "Mis series" del creador (incluye borradores privados, solo visibles para él). Reutiliza /series/* y SeriesPage.
 */
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { ListVideo, Plus, Loader2, Lock, Play, BellRing, Search } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";
import { CategoryPills } from "@/components/live/CategoryKit";
import { useDiscoverShelves, DiscoverProvider, ShelfSlot } from "@/components/discover/FeedShelves";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
// La API devuelve una lista; si llega otra forma (p. ej. {series: [...]}) no se rompe la pantalla
const asList = (d) => (Array.isArray(d) ? d : Array.isArray(d?.series) ? d.series : Array.isArray(d?.items) ? d.items : []);
const fmt = (s) => (!s ? "" : s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min` : `${Math.max(1, Math.round(s / 60))} min`);

function SeriesCard({ s, onOpen }) {
  const pct = s.count ? Math.round(((s.watched_count || 0) / s.count) * 100) : 0;
  return (
    <button onClick={() => onOpen(s)} className="text-left rounded-2xl overflow-hidden bruno-glass border border-border/40 group" data-testid={`series-card-${s.id}`}>
      <div className="relative aspect-[16/10] bg-black/70">
        {s.cover_url ? <img src={s.cover_url} alt="" className="w-full h-full object-cover" loading="lazy" /> : <div className="w-full h-full grid place-items-center"><ListVideo className="w-8 h-8 text-white/60" /></div>}
        <span className="absolute left-2 bottom-2.5 text-[10px] font-semibold bg-black/70 text-white rounded-full px-2 py-0.5">{s.count} cap.{s.total_duration ? ` · ${fmt(s.total_duration)}` : ""}</span>
        {s.visibility !== "public" && <span className="absolute right-2 top-2 inline-flex items-center gap-1 text-[10px] font-semibold bg-black/70 text-white rounded-full px-2 py-0.5" data-testid={`series-draft-${s.id}`}><Lock className="w-3 h-3" />{__t("Borrador")}</span>}
        {s.is_following && <span className="absolute right-2 top-2 inline-flex items-center gap-1 text-[10px] font-semibold bg-primary text-white rounded-full px-2 py-0.5" data-testid={`series-following-${s.id}`}><BellRing className="w-3 h-3" />{__t("Siguiendo")}</span>}
        {(s.watched_count > 0 || s.resume) && <span className="absolute right-2 bottom-2.5 text-[10px] font-semibold bg-black/70 text-white rounded-full px-2 py-0.5" data-testid={`series-watched-count-${s.id}`}>{s.watched_count >= s.count ? "Completa" : `${s.watched_count}/${s.count} vistos`}</span>}
        {pct > 0 && <span className="absolute inset-x-0 bottom-0 h-1 bg-white/25" data-testid={`series-progress-${s.id}`}><span className="block h-full bg-primary" style={{ width: `${pct}%` }} /></span>}
        <span className="absolute inset-0 grid place-items-center opacity-0 group-hover:opacity-100 transition-opacity"><span className="w-11 h-11 rounded-full bg-white/90 grid place-items-center"><Play className="w-5 h-5 text-black ml-0.5" /></span></span>
      </div>
      <div className="p-2.5">
        <p className="text-sm font-semibold line-clamp-1">{s.title}</p>
        <p className="text-[11px] text-muted-foreground line-clamp-1">{s.owner?.name || "Creador"}{s.description ? ` · ${s.description}` : ""}</p>
      </div>
    </button>
  );
}

export default function SeriesGrid(props) {
  const discover = useDiscoverShelves("series");
  return <DiscoverProvider value={discover}><SeriesGridInner {...props} /></DiscoverProvider>;
}

function SeriesGridInner({ token }) {
  const navigate = useNavigate();
  const [pub, setPub] = useState(null);
  const [mine, setMine] = useState([]);
  const [following, setFollowing] = useState([]);
  const [error, setError] = useState(false);
  const [category, setCategory] = useState(() => new URLSearchParams(window.location.search).get("category") || null);
  const [q, setQ] = useState("");

  useEffect(() => {
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    if (token) {
      axios.get(`${API}/series/mine`, { headers }).then((r) => setMine(asList(r.data))).catch(() => {});
      axios.get(`${API}/series/following`, { headers }).then((r) => setFollowing(asList(r.data))).catch(() => {});
    }
  }, [token]);
  useEffect(() => {
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    setPub(null); setError(false);
    const t = setTimeout(() => axios.get(`${API}/series/public`, { headers, params: { category: category || undefined, q: q || undefined } }).then((r) => setPub(asList(r.data))).catch(() => { setPub([]); setError(true); }), q ? 300 : 0);
    return () => clearTimeout(t);
  }, [token, category, q]);

  const open = (s) => navigate(`/series/${s.id}`);
  const ql = q.trim().toLowerCase();
  const followingShown = following.filter((s) => (!category || (s.category || "general") === category) && (!ql || `${s.title || ""} ${s.description || ""} ${s.owner?.username || ""} ${(s.hashtags || []).join(" ")}`.toLowerCase().includes(ql)));

  return (
    <div className="h-full overflow-y-auto px-4 pb-32" style={{ paddingTop: "calc(var(--safe-top) + 64px)" }} data-testid="series-grid">
      <div className="flex items-center gap-2 bruno-glass rounded-full border h-10 px-3 mb-2 dark:bg-white/10 dark:border-white/15 dark:[&_input::placeholder]:text-white/60 dark:[&_input]:text-white"><Search className="w-4 h-4 text-muted-foreground shrink-0" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={__t("Buscar series…")} className="flex-1 bg-transparent outline-none text-sm" data-testid="series-search-input" /></div>
      <CategoryPills value={category} onChange={setCategory} testid="series-category-filter" className="mb-3" />
      {token && followingShown.length > 0 && (
        <section className="mb-5" data-testid="series-following-section">
          <h2 className="text-base font-bold mb-2 flex items-center gap-1.5"><BellRing className="w-4 h-4 text-primary" />{__t("B-Series que sigo")}</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">{followingShown.map((s) => <SeriesCard key={s.id} s={s} onOpen={open} />)}</div>
        </section>
      )}
      {token && (
        <section className="mb-5" data-testid="series-mine">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-base font-bold">{__t("Mis series")}</h2>
            <button onClick={() => navigate("/series/new")} className="h-9 px-3 rounded-full bg-primary text-primary-foreground text-xs font-semibold inline-flex items-center gap-1.5 shadow-md shadow-primary/25" data-testid="series-create-btn"><Plus className="w-4 h-4" />{__t("Crear serie")}</button>
          </div>
          {mine.length === 0 ? (
            <div className="bruno-glass rounded-2xl border border-border/40 p-4 text-center" data-testid="series-mine-empty">
              <ListVideo className="w-8 h-8 mx-auto text-muted-foreground mb-1.5" />
              <p className="text-sm font-semibold">{__t("Aún no tienes series")}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{__t("Organiza tus videos en capítulos ordenados y publícalos como serie. Los borradores solo los ves tú.")}</p>
              <button onClick={() => navigate("/series/new")} className="mt-3 h-9 px-4 rounded-full bg-primary text-white text-xs font-semibold inline-flex items-center gap-1.5" data-testid="series-create-first"><Plus className="w-4 h-4" />{__t("Crear mi primera serie")}</button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">{mine.map((s) => <SeriesCard key={s.id} s={s} onOpen={open} />)}</div>
          )}
        </section>
      )}
      <ShelfSlot slot={0} className="mb-5" />
      <section data-testid="series-public">
        <h2 className="text-base font-bold mb-2">{__t("B-Series publicadas")}</h2>
        {pub === null ? <div className="grid place-items-center py-16" data-testid="series-loading"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
          : error ? <p className="text-sm text-muted-foreground text-center py-10" data-testid="series-error">{__t("No pudimos cargar las series. Inténtalo de nuevo.")}</p>
          : pub.length === 0 ? <p className="text-sm text-muted-foreground text-center py-10" data-testid="series-empty">{category || q ? __t("No hay series con ese filtro.") : <>{__t("Aún no hay series publicadas.")} {token ? __t("¡Crea la primera!") : __t("Inicia sesión para crear la tuya.")}</>}</p>
          : <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">{pub.map((s) => <SeriesCard key={s.id} s={s} onOpen={open} />)}</div>}
      </section>
      <ShelfSlot slot={1} count={2} className="mt-5" />
    </div>
  );
}
