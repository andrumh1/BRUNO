/* Controles del mapa limpio: buscador BRUNO (área visible) + chips de categoría / Cerca de mí / Limpiar. */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { Search, X, Loader2, LocateFixed, Globe2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { t as __t } from "@/contexts/LanguageContext";
import { useLiveSuggest, SuggestDropdown } from "@/components/search/SuggestDropdown";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function MapExploreControls({ explore, onOpenPlaces, placesOpen }) {
  const navigate = useNavigate();
  const [text, setText] = useState(explore.query || "");
  const [sugOpen, setSugOpen] = useState(false);
  const suggest = useLiveSuggest(text, { scope: "map" });
  useEffect(() => { setText(explore.query || ""); }, [explore.query]);
  const submit = (e) => { e?.preventDefault?.(); setSugOpen(false); suggest.clear(); explore.search(text, null); };
  const pick = (it) => {
    setSugOpen(false); suggest.clear();
    if (it.kind === "place" && Number.isFinite(it.lat) && Number.isFinite(it.lng)) { setText(it.label); explore.search(it.label, null); navigate(it.url, { replace: true }); return; }
    if (it.kind === "store" && it.url) { navigate(it.url); return; }
    setText(it.label); explore.search(it.label, null);
  };
  return (
    <form onSubmit={submit} className="relative flex-1 h-10 rounded-full bg-background/90 backdrop-blur-md shadow flex items-center pl-3 pr-1 gap-2 min-w-0" data-testid="map-search-form">
      <Search className="w-4 h-4 shrink-0 text-muted-foreground" />
      <input value={text} onChange={(e) => { setText(e.target.value); setSugOpen(true); }} onFocus={() => setSugOpen(true)} onBlur={() => setTimeout(() => setSugOpen(false), 150)} placeholder={__t("Buscar negocios, servicios o lugares aquí")} className="flex-1 min-w-0 bg-transparent outline-none text-xs font-medium placeholder:text-muted-foreground" data-testid="map-search-input" enterKeyHint="search" />
      {explore.loading ? <Loader2 className="w-4 h-4 animate-spin text-primary shrink-0" /> : text ? (
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { setText(""); suggest.clear(); setSugOpen(false); explore.clear(); }} className="w-7 h-7 rounded-full grid place-items-center hover:bg-muted shrink-0" aria-label={__t("Limpiar búsqueda")} data-testid="map-search-clear"><X className="w-3.5 h-3.5" /></button>
      ) : null}
      {sugOpen && suggest.hasAny && <div className="absolute left-0 right-0 top-full mt-1 z-[60] pointer-events-auto"><SuggestDropdown groups={suggest.groups} testid="map-suggestions" onPick={pick} /></div>}
      <button type="button" onClick={onOpenPlaces} className={`h-8 px-2.5 rounded-full text-[10px] font-semibold inline-flex items-center gap-1 shrink-0 ${placesOpen ? "bg-primary text-white" : "bg-muted text-muted-foreground"}`} title={__t("Lugares del mundo (OpenStreetMap)")} data-testid="map-nearby-btn">
        <Globe2 className="w-3.5 h-3.5" />{__t("Lugares")}
      </button>
    </form>
  );
}

function Chips({ explore, onNearby }) {
  const [cats, setCats] = useState([]);
  useEffect(() => { axios.get(`${API}/map-pins/categories`).then((r) => { const list = r.data?.categories || Object.entries(r.data || {}).map(([id, v]) => ({ id, ...v })); setCats([{ id: "places", label: "Lugares", icon: "🏞", color: "#10B981" }, ...list.filter((c) => c.id !== "other")]); }).catch(() => {}); }, []);
  const active = explore.mode;
  const summary = active === "nearby" ? `${explore.items.length} ${__t("cerca de ti")}` : active === "search" ? (explore.total === 0 && !explore.loading ? __t("Sin resultados aquí") : `${explore.total} ${__t("resultados en esta zona")}`) : active === "saved" ? `${explore.items.length} ${__t("guardados")}` : "";
  return (
    <div className="pointer-events-auto mt-2 px-3 flex items-center gap-1.5 overflow-x-auto scrollbar-none" data-testid="map-chips">
      {summary && <span className="shrink-0 max-w-[55vw] truncate text-[10px] font-semibold text-foreground/80 bg-background/80 backdrop-blur-md rounded-full px-2 h-6 inline-flex items-center shadow" data-testid="map-summary">{summary}</span>}
      <button type="button" onClick={onNearby} className={`h-8 px-3 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 backdrop-blur-md shadow ${active === "nearby" ? "bg-primary text-white" : "bg-background/90 text-foreground"}`} data-testid="map-chip-nearby">
        <LocateFixed className="w-3.5 h-3.5" />{__t("Cerca de mí")}
      </button>
      {cats.map((c) => (
        <button key={c.id} type="button" onClick={() => (explore.category === c.id ? explore.clear() : explore.search("", c.id))}
                className={`h-8 px-3 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 backdrop-blur-md shadow ${explore.category === c.id ? "bg-primary text-white" : "bg-background/90 text-foreground"}`} data-testid={`map-chip-${c.id}`}>
          <span aria-hidden="true">{c.icon}</span>{c.label}
        </button>
      ))}
      {(active === "search" || active === "saved") && (
        <button type="button" onClick={() => explore.clear()} className="h-8 px-3 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 bg-background/90 backdrop-blur-md shadow text-muted-foreground" data-testid="map-chip-clear"><X className="w-3.5 h-3.5" />{__t("Limpiar")}</button>
      )}
    </div>
  );
}
MapExploreControls.Chips = Chips;
