/**
 * OsmFallbackMap — free OpenStreetMap/Leaflet layer used automatically when
 * Google Maps cannot load (billing disabled, invalid key, offline quota...).
 * Mismos marcadores que la barra de tarjetas (pines PIUP + tarjetas con dirección), sin API keys.
 */
import React, { useEffect, useRef, useState } from "react";
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import axios from "axios";
import { ExternalLink } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const pinIcon = (pin, sz = 44) =>
  L.divIcon({
    className: "bruno-osm-pin",
    iconSize: [sz, sz + 8],
    iconAnchor: [sz / 2, sz + 8],
    popupAnchor: [0, -48],
    html: `<div style="display:flex;flex-direction:column;align-items:center">
      <div style="width:${sz}px;height:${sz}px;border-radius:9999px;border:3px solid #fff;background:${pin.category_color || "#FF6A00"};display:grid;place-items:center;font-size:18px;box-shadow:0 6px 16px rgba(0,0,0,.25)">${pin.category_icon || "📍"}</div>
      <div style="width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-top:8px solid ${pin.category_color || "#FF6A00"};margin-top:-2px"></div>
    </div>`,
  });

function MapBridge({ mapRef, onBounds, pendingRef, onIdle }) {
  const map = useMap();
  // Callbacks en refs: el efecto se suscribe una sola vez por mapa (evita bucles de recarga por cambios de identidad)
  const cbRef = useRef({ onBounds, onIdle });
  cbRef.current = { onBounds, onIdle };
  useEffect(() => {
    // Misma interfaz mínima que Google Maps (panTo/getCenter/getBounds/getZoom/setZoom/fitBounds) para el hook de exploración
    mapRef.current = {
      panTo: (c) => map.panTo([c.lat, c.lng]),
      getCenter: () => { const c = map.getCenter(); return { lat: () => c.lat, lng: () => c.lng }; },
      getZoom: () => map.getZoom(),
      setZoom: (z) => map.setZoom(z),
      getBounds: () => { const b = map.getBounds(); return { getNorthEast: () => ({ lat: () => b.getNorth(), lng: () => b.getEast() }), getSouthWest: () => ({ lat: () => b.getSouth(), lng: () => b.getWest() }) }; },
      fitBounds: (bb) => map.fitBounds([[bb.min_lat, bb.min_lng], [bb.max_lat, bb.max_lng]], { padding: [60, 60] }),
    };
    if (pendingRef?.current) { map.panTo([pendingRef.current.lat, pendingRef.current.lng]); pendingRef.current = null; }
    const bounds = () => {
      const b = map.getBounds();
      cbRef.current.onBounds({ min_lat: b.getSouth(), max_lat: b.getNorth(), min_lng: b.getWest(), max_lng: b.getEast() });
    };
    const fire = () => { bounds(); cbRef.current.onIdle?.(map.getZoom()); };
    map.on("moveend", fire);
    bounds();
    return () => map.off("moveend", fire);
  }, [map, mapRef, pendingRef]);
  return null;
}

const isLightHex = (hex) => { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ""); if (!m) return false; const v = parseInt(m[1], 16); const r = v >> 16, g = (v >> 8) & 255, b = v & 255; return (0.299 * r + 0.587 * g + 0.114 * b) > 200; };
const clusterIconCache = new Map();
const clusterIcon = (c) => {
  if (clusterIconCache.has(c.id)) return clusterIconCache.get(c.id);
  const d = c.count >= 100 ? 56 : c.count >= 20 ? 48 : 40;
  const icon = L.divIcon({ className: "bruno-osm-cluster", iconSize: [d, d], iconAnchor: [d / 2, d / 2],
    html: `<div data-testid="map-cluster" style="width:${d}px;height:${d}px;border-radius:9999px;border:3px solid #fff;background:radial-gradient(circle at 30% 30%,#FF8C42,#FF5A00);color:#fff;font-weight:700;font-size:12px;display:grid;place-items:center;box-shadow:0 6px 16px rgba(0,0,0,.25)">${c.count}</div>` });
  if (clusterIconCache.size > 500) clusterIconCache.clear();
  clusterIconCache.set(c.id, icon);
  return icon;
};
const userIcon = L.divIcon({ className: "bruno-osm-user", iconSize: [18, 18], iconAnchor: [9, 9],
  html: `<div data-testid="map-user-dot" style="width:18px;height:18px;border-radius:9999px;background:#0ea5e9;border:3px solid #fff;box-shadow:0 0 0 6px rgba(14,165,233,.25)"></div>` });

const cardIcon = (card, sz = 44) =>
  L.divIcon({
    className: "bruno-osm-pin",
    iconSize: [sz, sz + 8],
    iconAnchor: [sz / 2, sz + 8],
    popupAnchor: [0, -48],
    html: `<div style="display:flex;flex-direction:column;align-items:center">
      <div data-testid="map-card-marker-${card.id}" style="width:${sz}px;height:${sz}px;border-radius:9999px;border:3px solid ${isLightHex(card.background_color) ? "#FF5A00" : "#fff"};background:${card.background_color || "#FF5A00"};overflow:hidden;display:grid;place-items:center;box-shadow:0 6px 16px rgba(0,0,0,.25)">${card.avatar_url || card.banner_url ? `<img src="${card.avatar_url || card.banner_url}" style="width:100%;height:100%;object-fit:cover" alt="" />` : `<span style="color:${isLightHex(card.background_color) ? "#474747" : "#fff"};font-weight:700;font-size:${Math.round(sz * 0.38)}px">${(card.title || card.name || "B").charAt(0).toUpperCase()}</span>`}</div>
      <div style="width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-top:8px solid ${card.background_color || "#FF5A00"};margin-top:-2px"></div>
    </div>`,
  });

const mallIcon = (item, sz = 44) => {
  const color = item.category_color || item.background_color || "#FF6A00";
  return L.divIcon({
    className: "bruno-osm-pin", iconSize: [sz, sz + 8], iconAnchor: [sz / 2, sz + 8],
    html: `<div style="display:flex;flex-direction:column;align-items:center;position:relative">
      <div data-testid="map-mall-marker-${item.id}" style="width:${sz}px;height:${sz}px;border-radius:14px;border:3px solid #fff;background:${color};overflow:hidden;display:grid;place-items:center;box-shadow:0 6px 16px rgba(0,0,0,.25)">${item.avatar_url ? `<img src="${item.avatar_url}" style="width:100%;height:100%;object-fit:cover" alt="" />` : `<span style="font-size:18px">${item.category_icon || "🛍"}</span>`}</div>
      ${item.is_confirmed ? `<span data-testid="map-mall-confirmed-${item.id}" style="position:absolute;top:-6px;right:-6px;width:16px;height:16px;border-radius:9999px;background:#0ea5e9;border:2px solid #fff;color:#fff;font-size:10px;display:grid;place-items:center">✓</span>` : ""}
      <div style="width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-top:8px solid ${color};margin-top:-2px"></div>
    </div>`,
  });
};

export default function OsmFallbackMap({ center, mapRef, pendingRef, showPins, navigate, items, clusters = [], userPos = null, onIdle, onCluster, onSelect, markerSize = 44 }) {
  const [fetched, setFetched] = useState([]);
  const lastRef = useRef(0);
  const pins = items || fetched;

  const fetchPins = async (bounds) => {
    if (items) return; // el padre ya provee la lista (misma que la barra)
    const now = Date.now();
    if (now - lastRef.current < 500) return;
    lastRef.current = now;
    try {
      const res = await axios.get(`${API}/map-pins`, { params: { ...bounds, limit: 200 } });
      setFetched(res.data?.pins || []);
    } catch (_) { /* ignore */ }
  };

  return (
    <div className="absolute inset-0 no-glass" data-testid="map-osm-fallback">
      <MapContainer center={[center.lat, center.lng]} zoom={14} zoomControl={false} style={{ width: "100%", height: "100%" }} attributionControl={false}>
        <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" subdomains="abc" maxZoom={19} className="bruno-osm-tiles" />
        <MapBridge mapRef={mapRef} onBounds={fetchPins} pendingRef={pendingRef} onIdle={onIdle} />
        {userPos && <Marker position={[userPos.lat, userPos.lng]} icon={userIcon} interactive={false} />}
        {clusters.map((c) => (
          <Marker key={c.id} position={[c.lat, c.lng]} icon={clusterIcon(c)} eventHandlers={{ click: () => onCluster?.(c) }} />
        ))}
        {showPins && pins.filter((p) => p.kind === "mall").map((p) => (
          <React.Fragment key={`mall-${p.id}`}>
            {p.radius_m > 0 && <Circle center={[p.lat, p.lng]} radius={p.radius_m} pathOptions={{ color: p.category_color || "#FF6A00", fillColor: p.category_color || "#FF6A00", fillOpacity: 0.12, weight: 2 }} />}
            <Marker position={[p.lat, p.lng]} icon={mallIcon(p, markerSize)} eventHandlers={{ click: () => onSelect?.(p) }} />
          </React.Fragment>
        ))}
        {showPins && pins.filter((p) => p.kind !== "mall").map((p) => (
          <Marker key={`${p.kind || "piup"}-${p.id}`} position={[p.lat, p.lng]} icon={p.kind === "card" ? cardIcon(p, markerSize) : pinIcon(p, markerSize)}>
            <Popup>
              <div className="w-[220px]" data-testid={p.kind === "card" ? `map-card-detail-${p.id}` : `map-piup-detail-${p.id}`}>
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-full grid place-items-center text-sm shrink-0 overflow-hidden" style={{ backgroundColor: p.category_color || p.background_color || "#FF5A00" }}>{p.kind === "card" && p.avatar_url ? <img src={p.avatar_url} alt="" className="w-full h-full object-cover" /> : (p.category_icon || "📍")}</span>
                  <div className="min-w-0">
                    <h3 className="font-semibold text-sm truncate">{p.title || p.name}</h3>
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{p.category_label || (p.kind === "card" ? __t("Tarjeta BRUNO") : "")}</p>
                  </div>
                </div>
                {p.subtitle && <p className="text-xs text-muted-foreground mt-1.5 line-clamp-2">{p.subtitle}</p>}
                <button
                  onClick={() => navigate(`/c/${p.card_id || p.id}`)}
                  className="mt-3 w-full inline-flex items-center justify-center gap-1 h-8 text-xs rounded-md bg-primary text-white"
                  data-testid={`map-piup-view-card-${p.id}`}
                >
                  <ExternalLink className="w-3 h-3" /> {__t("Ver tarjeta")}
                </button>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
      <div className="absolute bottom-1 left-1 text-[9px] text-foreground/60 bg-background/70 px-1.5 rounded pointer-events-none">{__t("© OpenStreetMap contributors")}</div>
    </div>
  );
}
