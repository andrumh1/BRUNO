/**
 * MapPage — Mapa social BRUNO: marcadores = tarjetas guardadas (pines PIUP + tarjetas con dirección),
 * exactamente las mismas que muestra la barra de tarjetas. Recomendaciones cercanas en panel aparte.
 *
 *  Bottom layer: Google Maps JS (calles, barrios, POIs publicos como hospitales,
 *  policia, alcaldias — la base "completa de Google").
 *  Top layer: PIUP business pins owned by Bruno users (claimable), each
 *  styled with the BRUNO identity (orange ring + emoji por categoria) so
 *  they se destacan sobre los iconos genericos de Google.
 *
 *  Without REACT_APP_GOOGLE_MAPS_API_KEY → renders an informative fallback
 *  card so the user knows what to configure.
 */
/* eslint-disable */
import React, { useEffect, useState, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { APIProvider, Map, AdvancedMarker, useMap, InfoWindow } from "@vis.gl/react-google-maps";
import axios from "axios";
import { AnimatePresence } from "framer-motion";
import { useAuth } from "@/contexts/AuthContext";
import MapProfilesBar from "@/components/bruno/MapProfilesBar";
import MapPinClaimModal from "@/components/bruno/MapPinClaimModal";
import MapStyleSocial from "@/components/bruno/MapStyleSocial";
import SharedLocationsLayer from "@/components/bruno/SharedLocationsLayer";
import OsmFallbackMap from "@/components/bruno/OsmFallbackMap";
import NearbyPlacesPanel from "@/components/bruno/NearbyPlacesPanel";
import { useMapExplore } from "@/hooks/useMapExplore";
import MapExploreControls from "@/components/bruno/MapExploreControls";
import { MapStoreSheet, CoverageCircles } from "@/components/mall/MapStoreSheet";
import { ConfirmedBadge } from "@/components/mall/ConfirmedBadge";
import { Button } from "@/components/ui/button";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { ArrowLeft, MapPin as MapPinIcon, Plus, Bookmark, Crosshair, ExternalLink, KeyRound, Search, User as UserIcon, Flame, ShoppingBag } from "lucide-react";
import { t as __t, getLanguage, getGeoCountry } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const GOOGLE_KEY = process.env.REACT_APP_GOOGLE_MAPS_API_KEY;
const MAP_ID = process.env.REACT_APP_GOOGLE_MAPS_ID || "DEMO_MAP_ID";

const BOGOTA = { lat: 4.6097, lng: -74.0817 };

export default function MapPage() {
  const navigate = useNavigate();
  const { token } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const nearbyOpen = searchParams.get("nearby") === "1";
  const nearbyView = searchParams.get("view") === "popular" ? "popular" : "search";
  const setNearby = (open, view) => setSearchParams(open ? (view === "popular" ? { nearby: "1", view: "popular" } : { nearby: "1" }) : {}, { replace: true });
  const [initialCenter] = useState(BOGOTA);   // used only as the map's default center
  const [showClaim, setShowClaim] = useState(false);
  const [selectedPin, setSelectedPin] = useState(null);
  const [mallItem, setMallItem] = useState(null); // pin del MALL tocado → tarjeta de tienda
  const selectItem = (p) => { if (p?.kind === "mall") { setSelectedPin(null); setMallItem(p); } else setSelectedPin(p); };
  const mapRef = useRef(null);
  const pendingUserCenterRef = useRef(null);
  // Google failed (billing / key / network) → switch to free OSM layer automatically
  const [googleFailed, setGoogleFailed] = useState(() => sessionStorage.getItem("bruno-map-osm") === "1");
  const tilesOkRef = useRef(false);
  const lastPanRef = useRef(null); // último destino (GPS/foco) para re-aplicarlo si Google falla y entra OSM
  // Mapa limpio: nada al abrir; cercanos discretos; resultados solo al buscar/categoría; guardados bajo demanda
  const explore = useMapExplore({ mapRef, token });
  const [userPos, setUserPos] = useState(null);
  const [zoom, setZoom] = useState(14);
  const [storeFocus, setStoreFocus] = useState(null); // ?store=<id> (desde la tarjeta de tienda): pin centrado + hoja abierta
  const storeParam = searchParams.get("store");
  useEffect(() => {
    if (!storeParam) return;
    axios.get(`${process.env.REACT_APP_BACKEND_URL}/api/map/store/${storeParam}`).then((r) => { setStoreFocus(r.data); setMallItem(r.data); }).catch(() => setStoreFocus(null));
  }, [storeParam]);
  const mapCards = { items: storeFocus && !explore.markers.some((m) => m.id === storeFocus.id) ? [...explore.markers, storeFocus] : explore.markers };

  useEffect(() => {
    if (!GOOGLE_KEY || googleFailed) return;
    const fail = () => { sessionStorage.setItem("bruno-map-osm", "1"); if (lastPanRef.current) pendingUserCenterRef.current = lastPanRef.current; setGoogleFailed(true); };
    window.gm_authFailure = fail;
    const origErr = console.error;
    console.error = (...args) => {
      const msg = args.map((a) => (typeof a === "string" ? a : a?.message || "")).join(" ");
      if (/Google Maps JavaScript API error|BillingNotEnabled|InvalidKey|RefererNotAllowed|ApiNotActivated/i.test(msg)) fail();
      origErr(...args);
    };
    const t = setTimeout(() => { if (!tilesOkRef.current) fail(); }, 9000);
    return () => { console.error = origErr; clearTimeout(t); delete window.gm_authFailure; };
  }, [googleFailed]);

  // ?lat=&lng= (desde un lugar en una publicación/historia/chat): centrar ahí y no saltar al GPS
  const focusLat = storeFocus ? storeFocus.lat - 0.0012 : parseFloat(searchParams.get("lat")), focusLng = storeFocus ? storeFocus.lng : parseFloat(searchParams.get("lng")); // el pin queda sobre la hoja inferior
  const hasFocus = Number.isFinite(focusLat) && Number.isFinite(focusLng);
  useEffect(() => {
    if (!hasFocus) return;
    const c = { lat: focusLat, lng: focusLng };
    lastPanRef.current = c;
    if (mapRef.current) mapRef.current.panTo(c); else pendingUserCenterRef.current = c;
  }, [hasFocus, focusLat, focusLng]);

  const originFromMapCenter = () => {
    const c = mapRef.current?.getCenter?.();
    const o = c ? { lat: c.lat(), lng: c.lng(), source: "map" } : { ...initialCenter, source: "map" };
    explore.setOriginAndSuggest(o);
  };
  useEffect(() => {
    if (hasFocus || storeParam) { if (hasFocus) setTimeout(() => explore.setOriginAndSuggest({ lat: focusLat, lng: focusLng, source: "manual" }), 600); return; }
    if (!navigator.geolocation) { setTimeout(originFromMapCenter, 1200); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        // Pan to user location ONCE — without controlling `center` (which would
        // freeze the map). If the map isn't ready yet, queue it.
        const userCenter = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserPos(userCenter);
        lastPanRef.current = userCenter;
        if (mapRef.current) mapRef.current.panTo(userCenter);
        else pendingUserCenterRef.current = userCenter;
        explore.setOriginAndSuggest({ ...userCenter, source: "gps" });
      },
      () => { setTimeout(originFromMapCenter, 800); },
      { timeout: 5000, maximumAge: 60000, enableHighAccuracy: false }
    );
  }, []);

  if (!GOOGLE_KEY) {
    return <NoApiKeyFallback />;
  }

  const useOsm = googleFailed;

  return (
    <APIProvider apiKey={GOOGLE_KEY} libraries={["places"]} language={getLanguage()} region={getGeoCountry() || undefined}>
      <div className="fixed inset-0 z-0 bg-background" data-testid="map-page-google">
        <div className="absolute top-0 inset-x-0 z-20 pointer-events-none" style={{ paddingTop: "calc(var(--safe-top) + 8px)" }}>
          <div className="pointer-events-auto flex items-center gap-2 px-3 relative z-30">
            <button
              onClick={() => navigate(-1)}
              className="w-10 h-10 rounded-full bg-background/90 backdrop-blur-md shadow flex items-center justify-center"
              data-testid="map-back-btn"
              aria-label={__t("Back")}
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <MapExploreControls explore={explore} onOpenPlaces={() => setNearby(!nearbyOpen)} placesOpen={nearbyOpen} />
            <button
              onClick={() => setNearby(!(nearbyOpen && nearbyView === "popular"), "popular")}
              className={`w-10 h-10 rounded-full backdrop-blur-md shadow flex items-center justify-center ${nearbyOpen && nearbyView === "popular" ? "bg-primary text-white" : "bg-background/90 text-foreground"}`}
              data-testid="map-popular-btn"
              aria-label={__t("Lugares populares")}
              title={__t("Lugares más etiquetados esta semana")}
            >
              <Flame className="w-5 h-5" />
            </button>
            {token && (
              <button
                onClick={() => (explore.mode === "saved" ? explore.clear() : explore.showSaved())}
                className={`w-10 h-10 rounded-full backdrop-blur-md shadow flex items-center justify-center ${explore.mode === "saved" ? "bg-primary text-white" : "bg-background/90 text-foreground"}`}
                data-testid="map-toggle-piup-layer"
                aria-label={__t("Mis guardados")}
                title={__t("Mis tarjetas y lugares guardados")}
              >
                <Bookmark className="w-5 h-5" />
              </button>
            )}
          </div>
          <MapExploreControls.Chips explore={explore} onNearby={() => (userPos ? explore.showNearby({ ...userPos, source: "gps" }) : originFromMapCenter())} />
        </div>

        {useOsm ? (
          <OsmFallbackMap center={initialCenter} mapRef={mapRef} pendingRef={pendingUserCenterRef} showPins navigate={navigate} items={mapCards.items} clusters={explore.clusters} userPos={userPos}
            markerSize={markerSize(zoom, explore.mode === "nearby")} onIdle={(z) => { setZoom(z); explore.onIdle(); }} onSelect={selectItem}
            onCluster={(c) => zoomIntoCluster(mapRef.current, c, (m, b) => m.fitBounds(b))} />
        ) : (
        <Map
          mapId={MAP_ID}
          style={{ width: "100%", height: "100vh" }}
          defaultCenter={initialCenter}
          defaultZoom={14}
          gestureHandling="greedy"
          disableDefaultUI
          clickableIcons={false}
          colorScheme="LIGHT"
          mapTypeControl={false}
          streetViewControl={false}
          fullscreenControl={false}
          onTilesLoaded={() => { tilesOkRef.current = true; }}
          onIdle={(e) => { setZoom(e.map.getZoom?.() ?? 14); explore.onIdle(); }}
        >
          <MapInstanceCapture mapRef={mapRef} pendingUserCenterRef={pendingUserCenterRef} />
          {userPos && <AdvancedMarker position={userPos} zIndex={5}><div className="relative" data-testid="map-user-dot"><span className="absolute -inset-3 rounded-full bg-sky-400/25 animate-ping" /><span className="block w-4 h-4 rounded-full bg-sky-500 border-[3px] border-white shadow-lg" /></div></AdvancedMarker>}
          <CardMarkersLayer items={explore.markers} clusters={explore.clusters} zoom={zoom} discreet={explore.mode === "nearby"} onSelect={selectItem}
            onCluster={(c) => zoomIntoCluster(mapRef.current, c, (m, b) => m.fitBounds(new window.google.maps.LatLngBounds({ lat: b.min_lat, lng: b.min_lng }, { lat: b.max_lat, lng: b.max_lng }), 60))} />
          <CoverageCircles items={explore.markers} />
          <SharedLocationsLayer onSelect={(s) => mapRef.current?.panTo({ lat: s.last_lat, lng: s.last_lng })} />

          {selectedPin && (
            <InfoWindow
              position={{ lat: selectedPin.lat, lng: selectedPin.lng }}
              onCloseClick={() => setSelectedPin(null)}
            >
              <PinDetailCard pin={selectedPin} onClose={() => setSelectedPin(null)} navigate={navigate} />
            </InfoWindow>
          )}

          <MapStyleSocial />
        </Map>
        )}

        <div className="absolute right-3 flex flex-col gap-2 z-[60]" style={{ bottom: "calc(var(--nav-reserve, 96px) + 200px)" }}>
          <button
            onClick={() => {
              if (!navigator.geolocation) return;
              navigator.geolocation.getCurrentPosition(
                (pos) => {
                  const c = { lat: pos.coords.latitude, lng: pos.coords.longitude };
                  if (mapRef.current) mapRef.current.panTo(c);
                },
                () => brunoToast.error(__t("No pudimos obtener tu ubicacion"))
              );
            }}
            className="w-12 h-12 rounded-full bg-background/95 backdrop-blur-md shadow-lg flex items-center justify-center hover:bg-muted"
            data-testid="map-recenter-btn"
            aria-label={__t("Recenter")}
          >
            <Crosshair className="w-5 h-5" />
          </button>
          {token && (
            <button
              onClick={() => setShowClaim(true)}
              className="w-14 h-14 rounded-full bg-primary text-white shadow-xl flex items-center justify-center hover:scale-105 transition-transform"
              data-testid="map-claim-pin-btn"
              aria-label={__t("Crear PIUP en el mapa")}
            >
              <Plus className="w-7 h-7" />
            </button>
          )}
        </div>

        <MapStoreSheet item={mallItem} onClose={() => setMallItem(null)} />

        <MapProfilesBar cardItems={mapCards.items} onSelectMall={(it) => { setSelectedPin(null); setMallItem(it); }} emptyText={explore.mode === "saved" ? __t("Aún no has guardado tarjetas ni lugares.") : explore.mode === "search" ? __t("Sin resultados en esta zona: aleja el mapa o cambia la búsqueda.") : explore.mode === "nearby" ? __t("No hay tarjetas cerca de este punto todavía.") : __t("Busca, elige una categoría o activa tu ubicación.")} onSelect={(it) => { if (it?.lat != null && it?.lng != null) mapRef.current?.panTo({ lat: it.lat, lng: it.lng }); }} />

        <AnimatePresence>
          {nearbyOpen && (
            <NearbyPlacesPanel
              key={nearbyView}
              initialView={nearbyView}
              onClose={() => setNearby(false)}
              onPick={(p) => { if (p?.lat != null && p?.lng != null) mapRef.current?.panTo({ lat: p.lat, lng: p.lng }); }}
              mapCenter={() => { const c = mapRef.current?.getCenter?.(); return c ? { lat: c.lat(), lng: c.lng() } : initialCenter; }}
            />
          )}
        </AnimatePresence>

        {showClaim && (
          <MapPinClaimModal
            initialCenter={mapRef.current ? { lat: mapRef.current.getCenter()?.lat(), lng: mapRef.current.getCenter()?.lng() } : initialCenter}
            onClose={() => setShowClaim(false)}
            onClaimed={() => {
              setShowClaim(false);
              brunoToast.success(__t("Pin PIUP publicado en el mapa"));
            }}
          />
        )}
      </div>
    </APIProvider>
  );
}

// Captures the Google Map instance via useMap() and exposes it through a ref
// so parent components can call panTo()/getCenter() without forcing a controlled
// `center` prop (which would freeze the map and break panning).
function MapInstanceCapture({ mapRef, pendingUserCenterRef }) {
  const map = useMap();
  useEffect(() => {
    if (map && mapRef) {
      mapRef.current = map;
      if (pendingUserCenterRef?.current) {
        try { map.panTo(pendingUserCenterRef.current); } catch (_e) { /* ignore */ }
        pendingUserCenterRef.current = null;
      }
    }
  }, [map, mapRef, pendingUserCenterRef]);
  return null;
}

const markerSize = (zoom, discreet) => (discreet ? 34 : zoom < 11 ? 28 : zoom < 14 ? 36 : 44);

// Clic en un grupo: encuadra sus elementos; si están (casi) en el mismo punto, acerca 2 niveles (máx. 18)
function zoomIntoCluster(m, c, fit) {
  if (!m) return;
  const b = c.bbox;
  const span = b ? Math.max(b.max_lat - b.min_lat, b.max_lng - b.min_lng) : 0;
  if (b && span > 0.0005) { fit(m, b); return; }
  m.panTo({ lat: c.lat, lng: c.lng });
  m.setZoom(Math.min((m.getZoom?.() ?? 12) + 2, 18));
}

function CardMarkersLayer({ items, clusters = [], zoom = 14, discreet = false, onSelect, onCluster }) {
  const size = markerSize(zoom, discreet);
  return (
    <>
      {clusters.map((c) => (
        <AdvancedMarker key={c.id} position={{ lat: c.lat, lng: c.lng }} onClick={() => onCluster?.(c)} title={`${c.count}`}>
          <ClusterBubble count={c.count} />
        </AdvancedMarker>
      ))}
      {items.map((p) => (
        <AdvancedMarker key={`${p.kind}-${p.id}`} position={{ lat: p.lat, lng: p.lng }} onClick={() => onSelect(p)} title={p.title || p.name}>
          {p.kind === "piup" ? <BrunoPin pin={p} size={size} /> : p.kind === "mall" ? <MallBubble item={p} size={size} /> : <CardBubble card={p} size={size} discreet={discreet} />}
        </AdvancedMarker>
      ))}
    </>
  );
}

function ClusterBubble({ count }) {
  const d = count >= 100 ? 56 : count >= 20 ? 48 : 40;
  return (
    <div className="grid place-items-center rounded-full text-white font-bold shadow-xl border-[3px] border-white cursor-pointer hover:scale-110 transition-transform"
         style={{ width: d, height: d, background: "radial-gradient(circle at 30% 30%, #FF8C42, #FF5A00)", fontSize: count >= 100 ? 13 : 12 }} data-testid="map-cluster">
      {count}
    </div>
  );
}

function CardBubble({ card, size = 44, discreet = false }) {
  const avatar = card.avatar_url || card.banner_url;
  const light = (card.background_color || "").toLowerCase() === "#faf8f3";
  return (
    <div data-testid={`map-card-marker-${card.id}`} className={`relative flex flex-col items-center cursor-pointer group ${discreet ? "opacity-90" : ""}`}>
      <div className="rounded-full border-[3px] border-white shadow-xl overflow-hidden grid place-items-center group-hover:scale-110 transition-transform" style={{ width: size, height: size, backgroundColor: card.background_color || "#FF5A00" }}>
        {avatar ? <img src={avatar} alt="" className="w-full h-full object-cover" /> : card.kind === "saved" ? <Bookmark className="w-4 h-4 text-white" /> : <UserIcon className={`w-5 h-5 ${light ? "text-[#474747]" : "text-white"}`} />}
      </div>
      <div className="w-0 h-0 -mt-1" style={{ borderLeft: "6px solid transparent", borderRight: "6px solid transparent", borderTop: `8px solid ${card.background_color || "#FF5A00"}`, filter: "drop-shadow(0 1px 1px rgba(0,0,0,.25))" }} />
    </div>
  );
}

function MallBubble({ item, size = 44 }) {
  const color = item.category_color || item.background_color || "#FF6A00";
  const isStore = item.mall_kind === "store";
  return (
    <div data-testid={`map-mall-marker-${item.id}`} className="relative flex flex-col items-center cursor-pointer group" title={item.category_label}>
      <div className="rounded-xl border-[3px] border-white shadow-xl overflow-hidden grid place-items-center group-hover:scale-110 transition-transform" style={{ width: size, height: size, backgroundColor: color }}>
        {item.avatar_url ? <img src={item.avatar_url} alt="" className="w-full h-full object-cover" /> : <span className="text-base leading-none">{item.category_icon || "🛍"}</span>}
      </div>
      {isStore && item.is_confirmed && <span className="absolute -top-1.5 -right-1.5 rounded-full bg-white p-px shadow" data-testid={`map-mall-confirmed-${item.id}`}><ConfirmedBadge store={item} size="icon" /></span>}
      {!isStore && <span className="absolute -top-2 -right-2 rounded-full bg-black text-white text-[8px] font-bold px-1.5 py-0.5">MALL</span>}
      <div className="w-0 h-0 -mt-1" style={{ borderLeft: "6px solid transparent", borderRight: "6px solid transparent", borderTop: `8px solid ${color}` }} />
    </div>
  );
}

function BrunoPin({ pin, size = 44 }) {
  return (
    <div
      data-testid={`map-piup-pin-${pin.id}`}
      className="relative flex flex-col items-center group cursor-pointer"
    >
      <div
        className="rounded-full border-[3px] border-white shadow-xl grid place-items-center text-base group-hover:scale-110 transition-transform"
        style={{ width: size, height: size, backgroundColor: pin.category_color || "#FF6A00" }}
      >
        <span className="leading-none">{pin.category_icon || "📍"}</span>
      </div>
      <div
        className="w-0 h-0 -mt-1"
        style={{
          borderLeft: "6px solid transparent",
          borderRight: "6px solid transparent",
          borderTop: `8px solid ${pin.category_color || "#FF6A00"}`,
          filter: "drop-shadow(0 1px 1px rgba(0,0,0,.25))",
        }}
      />
    </div>
  );
}

function PinDetailCard({ pin, navigate, onClose }) {
  return (
    <div className="w-[260px]" data-testid={`map-piup-detail-${pin.id}`}>
      {pin.banner_url && (
        <div
          className="h-20 -mx-3 -mt-3 mb-2 rounded-t-md"
          style={{
            background: `linear-gradient(180deg, transparent, rgba(0,0,0,.4)), url(${pin.banner_url}) center/cover`,
          }}
        />
      )}
      <div className="flex items-center gap-2">
        <span
          className="w-8 h-8 rounded-full grid place-items-center text-sm shrink-0 overflow-hidden"
          style={{ backgroundColor: pin.category_color || pin.background_color || "#FF5A00" }}
        >
          {pin.kind === "card" && pin.avatar_url ? <img src={pin.avatar_url} alt="" className="w-full h-full object-cover" /> : (pin.category_icon || "📍")}
        </span>
        <div className="min-w-0">
          <h3 className="font-semibold text-sm truncate">{pin.title || pin.name}</h3>
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
            {pin.category_label || (pin.kind === "card" ? __t("Tarjeta BRUNO") : "")}
          </p>
        </div>
      </div>
      {pin.subtitle && <p className="text-xs text-muted-foreground mt-1.5 line-clamp-2">{pin.subtitle}</p>}
      {pin.address && (
        <p className="text-[11px] text-muted-foreground mt-1.5 flex items-start gap-1">
          <MapPinIcon className="w-3 h-3 mt-0.5 shrink-0" />
          <span className="truncate">{pin.address}</span>
        </p>
      )}

      <div className="mt-3 grid grid-cols-2 gap-1.5">
        <Button
          size="sm"
          className="h-8 text-xs bg-primary"
          onClick={() => {
            onClose();
            navigate(pin.kind === "mall" && pin.url ? pin.url : `/c/${pin.card_id || pin.id}`);
          }}
          data-testid={`map-piup-view-card-${pin.id}`}
        >
          <ExternalLink className="w-3 h-3 mr-1" />
          {__t("Ver tarjeta")}
        </Button>
        {pin.lat && pin.lng && (
          <a
            className="inline-flex items-center justify-center h-8 text-xs rounded-md border border-border hover:bg-muted gap-1"
            href={`https://www.google.com/maps/dir/?api=1&destination=${pin.lat},${pin.lng}`}
            target="_blank"
            rel="noopener noreferrer"
            data-testid={`map-piup-directions-${pin.id}`}
          >
            {__t("Como llegar")}
          </a>
        )}
      </div>
    </div>
  );
}

function NoApiKeyFallback() {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-background p-6 pb-32" data-testid="map-no-api-key">
      <div className="max-w-md mx-auto rounded-3xl border border-border bg-card p-6 shadow-xl">
        <div className="flex items-center gap-3 mb-3">
          <button
            onClick={() => navigate(-1)}
            className="w-9 h-9 rounded-full bg-muted hover:bg-muted/70 grid place-items-center"
            data-testid="map-no-key-back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h2 className="font-bold text-lg">{__t("Mapa social BRUNO")}</h2>
        </div>

        <div className="rounded-2xl bg-primary/10 p-4 flex items-start gap-3">
          <KeyRound className="w-5 h-5 text-primary shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-semibold mb-1">{__t("Falta tu Google Maps API key")}</p>
            <p className="text-muted-foreground text-xs leading-relaxed">
              {__t("Para activar el mapa híbrido con calles, hospitales y POIs reales, configura tu API key en")}{" "}
              <code className="px-1 py-0.5 rounded bg-background">
                REACT_APP_GOOGLE_MAPS_API_KEY
              </code>
              {__t(". Habilita Maps JavaScript API + Places API en Google Cloud Console.")}
            </p>
          </div>
        </div>

        <div className="mt-4 text-xs text-muted-foreground leading-relaxed">
          {__t("Mientras tanto, la barra de burbujas PIUP/Stories que veras abajo ya esta operativa — lista para tu nuevo mapa cuando agregues la key.")}
        </div>
      </div>

      {/* Pill bar works without the map — useful for verification & UX preview */}
      <MapProfilesBar />
    </div>
  );
}
