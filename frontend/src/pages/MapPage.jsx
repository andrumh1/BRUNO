/**
 * MapPage — B-Map: el mapa propio de BRUNO (MapLibre + teselas OpenStreetMap, sin Google).
 * Cada pin es un B-Card (PIUP, tarjetas con dirección y tiendas del B-MALL) con su logo o foto;
 * al abrirlo muestra lo conectado: Reels, En vivo, Historias, productos del B-Mall y Eventos.
 *
 * Enlaces que siguen funcionando: /map?pin=<id> · /map?store=<id> (tienda del MALL) · /map?lat=&lng= (lugar de una publicación).
 * El mapa anterior (Google, con panel de lugares cercanos) sigue disponible en /map/classic.
 */
import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import axios from "axios";
import BrunoMap, { normalizePin, normalizeStory } from "@/components/BrunoMap";
import { MAP_STRINGS_ES, MAP_STRINGS_PT, MAP_STRINGS_GN } from "@/components/BrunoMap/strings";
import MapPinClaimModal from "@/components/bruno/MapPinClaimModal";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeProvider";
import { useLanguage, t as __t } from "@/contexts/LanguageContext";
import { brunoToast } from "@/components/bruno/BrunoToast";
import "@/components/BrunoMap/bruno-app-theme.css";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
// Demo: datos del mapa como <script> (funciona aunque el visor aísle la página y bloquee fetch)
const loadDemoData = (src, key) => new Promise((ok, fail) => { if (window[key]) return ok(window[key]); const el = document.createElement("script"); el.src = src; el.onload = () => ok(window[key]); el.onerror = fail; document.head.appendChild(el); });
const box = (b) => ({ min_lat: b.south.toFixed(5), max_lat: b.north.toFixed(5), min_lng: b.west.toFixed(5), max_lng: b.east.toFixed(5) });
const item = (x) => ({ id: x.id, title: x.title, subtitle: x.subtitle || (x.price != null ? `$${Number(x.price).toLocaleString()} ${x.currency || ""}` : ""), thumb: x.thumb || "", price: x.price });

// Adaptador BRUNO → BrunoMap (axios lleva la sesión y los reintentos de la app)
const api = {
  fetchCategories: () => axios.get(`${API}/map-pins/categories`).then((r) => (r.data.categories || []).filter((c) => c.id !== "other")),
  fetchPins: (b, signal) => axios.get(`${API}/map/pins`, { params: box(b), signal }).then((r) => (r.data.pins || []).map(normalizePin).filter(Boolean)),
  fetchStories: (b, signal) => axios.get(`${API}/stories/located`, { params: box(b), signal }).then((r) => (r.data.stories || []).map(normalizeStory).filter(Boolean)),
  // Búsqueda en todo BRUNO (no solo lo visible): mismo estándar de sugerencias que el buscador global (scope=map)
  searchPlaces: (q) => axios.get(`${API}/search/suggest`, { params: { q, scope: "map" } }).then((r) => (Array.isArray(r.data) ? r.data : []).map((x) => ({ name: x.label, sub: x.sub || "", kind: x.kind, lat: x.lat, lng: x.lng, url: x.url }))),
  fetchCardItems: async (card) => {
    const raw = card.raw || {};
    if (!raw.source) return {};
    const { data } = await axios.get(`${API}/map/card-items`, { params: { kind: raw.source, id: raw.source_id } });
    return { reels: (data.reels || []).map(item), lives: (data.lives || []).map(item), stories: (data.stories || []).map(item), products: (data.products || []).map(item), events: (data.events || []).map(item) };
  },
};

export default function MapPage() {
  const navigate = useNavigate();
  const { token } = useAuth();
  const { resolved } = useTheme();
  const { language } = useLanguage();
  const [params] = useSearchParams();
  const [claim, setClaim] = useState(null); // { lat, lng, resolve }
  // Pantalla inmersiva: oculta las burbujas flotantes mientras está abierta
  useEffect(() => { document.documentElement.dataset.world = "1"; return () => { delete document.documentElement.dataset.world; }; }, []);


  // Foco inicial desde enlaces existentes
  const storeId = params.get("store");
  const pinParam = params.get("pin");
  const lat = parseFloat(params.get("lat")), lng = parseFloat(params.get("lng"));
  const [focus, setFocus] = useState(() => (Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null));
  const [ready, setReady] = useState(!storeId && !pinParam);
  useEffect(() => {
    if (storeId) {
      axios.get(`${API}/map/store/${storeId}`).then((r) => setFocus({ lat: r.data.lat, lng: r.data.lng })).catch(() => brunoToast.error(__t("Esta tienda no tiene ubicación en el mapa"))).finally(() => setReady(true));
    } else if (pinParam && !pinParam.includes("-")) {
      axios.get(`${API}/map-pins/${pinParam}`).then((r) => setFocus({ lat: r.data.pin.lat, lng: r.data.pin.lng })).catch(() => {}).finally(() => setReady(true));
    }
  }, [storeId, pinParam]);
  const initialPinId = storeId ? `mall-${storeId}` : pinParam ? (pinParam.includes("-") && /^(piup|card|mall)-/.test(pinParam) ? pinParam : `piup-${pinParam}`) : undefined;

  const strings = useMemo(() => ({ es: MAP_STRINGS_ES, pt: MAP_STRINGS_PT, gn: MAP_STRINGS_GN })[language], [language]);

  const openBCard = (card) => {
    const raw = card.raw || {};
    if (raw.source === "mall") return navigate(raw.url || `/mall/store/${raw.source_id}`);
    if (card.bcardId) return navigate(`/c/${card.bcardId}`);
    if (card.ownerId) return navigate(`/profile/${card.ownerId}`);
  };
  const openItem = (type, it, card) => {
    const raw = card?.raw || {};
    if (type === "reels") return navigate(`/reels/${it.id}`);
    if (type === "lives") return navigate(`/lives/${raw.live_id && it.id === card.id ? raw.live_id : it.id}`);
    if (type === "stories") return navigate(`/stories/${String(it.id).replace(/^story-/, "")}`);
    if (type === "products") return navigate(`/mall/p/${it.id}`);
    if (type === "events") return navigate(`/e/${it.id}`);
  };
  const addPin = ({ lat: la, lng: ln }) => {
    if (!token) { navigate("/login"); return Promise.resolve(null); }
    return new Promise((resolve) => setClaim({ lat: la, lng: ln, resolve }));
  };

  // Demo: teselas de BRUNO servidas desde la propia página (Mónaco), sin servidor de mapas
  const [demoMap, setDemoMap] = useState(null);
  useEffect(() => {
    if (process.env.REACT_APP_DEMO !== "1" || process.env.REACT_APP_DEMO_LIVE === "1") return;
    (async () => {
      const [{ default: maplibregl }, { registerOfflineMap }, tiles, glyphs] = await Promise.all([import("maplibre-gl"), import("@/demo/offlineMap"), loadDemoData("demo/tiles.js", "__BRUNO_TILES"), loadDemoData("demo/glyphs.js", "__BRUNO_GLYPHS")]);
      const b = tiles.meta.bounds;
      setDemoMap({ styleOptions: registerOfflineMap(maplibregl, tiles, glyphs), center: [7.4246, 43.7384], maxBounds: [[b[0] - 0.01, b[1] - 0.008], [b[2] + 0.01, b[3] + 0.008]] });
    })().catch(() => {});
  }, []);

  if (!ready || (process.env.REACT_APP_DEMO === "1" && process.env.REACT_APP_DEMO_LIVE !== "1" && !demoMap)) return <div className="fixed inset-0 bg-background" aria-busy="true" />;

  return (
    <div className="fixed inset-x-0 top-0 z-0 bruno-map-host" style={{ bottom: "var(--nav-reserve, 64px)" }} data-testid="map-page">
      <BrunoMap
        api={api}
        theme={resolved === "dark" ? "dark" : "light"}
        strings={strings}
        pinStyle="glass"
        getPinImage={(p) => p.logo || p.avatar || null}
        center={demoMap ? demoMap.center : focus ? [focus.lng, focus.lat] : undefined}
        zoom={focus || demoMap ? 16 : 14}
        autoLocate={!focus && !demoMap}
        styleOptions={demoMap?.styleOptions}
        maxBounds={demoMap?.maxBounds}
        initialPinId={initialPinId}
        onBack={() => (window.history.length > 1 ? navigate(-1) : navigate("/reels"))}
        onOpenBCard={openBCard}
        onOpenProfile={(card) => card.ownerId && navigate(`/profile/${card.ownerId}`)}
        onOpenItem={openItem}
        onAddPin={addPin}
      />
      {claim && (
        <MapPinClaimModal
          initialCenter={{ lat: claim.lat, lng: claim.lng }}
          onClose={() => { claim.resolve(null); setClaim(null); }}
          onClaimed={(pin) => {
            brunoToast.success(__t("Pin PIUP publicado en el mapa"));
            claim.resolve(pin ? normalizePin({ ...pin, id: `piup-${pin.id}`, source: "piup", source_id: pin.id, is_piup: true, logo: pin.avatar_url }) : null);
            setClaim(null);
          }}
        />
      )}
    </div>
  );
}
