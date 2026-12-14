/* Ubicación de la tarjeta: búsqueda (OpenStreetMap) + clic en el mapa. Los borradores "Por verificar" se publican al asignar una coordenada real. */
import React, { useState } from "react";
import axios from "axios";
import { MapPin, Search, Loader2, AlertTriangle, Check } from "lucide-react";
import { APIProvider, Map, AdvancedMarker } from "@vis.gl/react-google-maps";
import { Section } from "./controls";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t, getLanguage } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const KEY = process.env.REACT_APP_GOOGLE_MAPS_API_KEY;
const MAP_ID = process.env.REACT_APP_GOOGLE_MAPS_ID;

export default function LocationPanel({ card, update, token }) {
  const loc = card.location || {};
  const hasCoords = typeof loc.lat === "number" && typeof loc.lng === "number";
  const pending = !hasCoords && (card.verification_status === "por_verificar" || (card.is_draft && card.card_type === "lugares"));
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const center = hasCoords ? { lat: loc.lat, lng: loc.lng } : { lat: 6.2442, lng: -75.5812 };

  const setCoords = (lat, lng, extra = {}) => {
    const next = { ...loc, lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)), is_public_address: loc.is_public_address ?? true, place_name: loc.place_name || card.title, ...extra };
    delete next.pending_verification;
    update({ location: next, ...(pending ? { is_draft: false, is_public: true, show_in_feed: true } : {}) });
    brunoToast.success(pending ? __t("Coordenadas asignadas: la tarjeta pasará a publicada al guardar") : __t("Ubicación actualizada"));
  };

  const search = async (e) => {
    e?.preventDefault?.();
    if (q.trim().length < 2) return;
    setBusy(true);
    try {
      const { data } = await axios.get(`${API}/places/geocode`, { params: { q: q.trim(), limit: 6 }, headers: { Authorization: `Bearer ${token}` } });
      setResults(data.results || []);
      if (!(data.results || []).length) brunoToast.info(__t("Sin resultados. Prueba con ciudad o dirección."));
    } catch { brunoToast.error(__t("No se pudo buscar la dirección")); }
    finally { setBusy(false); }
  };

  return (
    <Section title={__t("Ubicación en el mapa")} defaultOpen={pending} testId="section-location">
      {pending && (
        <div className="flex items-start gap-2 rounded-xl bg-amber-500/10 text-amber-700 dark:text-amber-300 p-3 text-xs" data-testid="location-pending-banner">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <p>{__t("Por verificar: este lugar no tiene coordenadas reales. Búscalo o toca el mapa para asignarlas; hasta entonces sigue como borrador sin pin.")}</p>
        </div>
      )}
      <div className="flex items-center gap-2 text-xs" data-testid="location-status">
        <MapPin className={`w-4 h-4 ${hasCoords ? "text-primary" : "text-muted-foreground"}`} />
        {hasCoords ? <span>{loc.lat}, {loc.lng}{loc.address ? ` · ${loc.address}` : ""}</span> : <span className="text-muted-foreground">{__t("Sin coordenadas")}{loc.address ? ` · ${loc.address}` : ""}</span>}
      </div>
      <form onSubmit={search} className="flex gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={loc.address || __t("Buscar dirección o lugar…")} className="flex-1 min-w-0 h-9 rounded-full border border-border bg-background px-3 text-xs" data-testid="location-search-input" />
        <button type="submit" disabled={busy} className="h-9 px-3 shrink-0 rounded-full bg-primary text-primary-foreground text-xs font-semibold inline-flex items-center gap-1" data-testid="location-search-btn">
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}{__t("Buscar")}
        </button>
      </form>
      {results.length > 0 && (
        <ul className="divide-y rounded-xl border border-border overflow-hidden" data-testid="location-results">
          {results.map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => { setCoords(r.lat, r.lng, { address: r.display_name || r.name, city: r.city || loc.city }); setResults([]); }} className="w-full text-left px-3 py-2 text-xs hover:bg-muted/60" data-testid={`location-result-${r.id}`}>
                <span className="font-semibold">{r.name}</span><span className="block text-muted-foreground truncate">{r.display_name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" onClick={() => setShowMap((v) => !v)} className="text-xs text-primary font-semibold" data-testid="location-toggle-map">{showMap ? __t("Ocultar mapa") : __t("Elegir tocando el mapa")}</button>
      {showMap && KEY && (
        <div className="h-56 rounded-xl overflow-hidden border border-border" data-testid="location-map">
          <APIProvider apiKey={KEY} language={getLanguage()}>
            <Map defaultCenter={center} defaultZoom={hasCoords ? 15 : 11} mapId={MAP_ID} gestureHandling="greedy" disableDefaultUI onClick={(e) => { const ll = e.detail?.latLng; if (ll) setCoords(ll.lat, ll.lng); }} style={{ width: "100%", height: "100%" }}>
              {hasCoords && <AdvancedMarker position={{ lat: loc.lat, lng: loc.lng }} />}
            </Map>
          </APIProvider>
        </div>
      )}
      {hasCoords && !pending && <p className="text-[11px] text-muted-foreground inline-flex items-center gap-1"><Check className="w-3 h-3 text-primary" />{__t("Con coordenadas: la tarjeta aparece en el mapa.")}</p>}
    </Section>
  );
}
