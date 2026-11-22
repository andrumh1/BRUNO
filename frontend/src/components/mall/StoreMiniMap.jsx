/* Mapa embebido (OpenStreetMap, sin API key) con el pin de la tienda; zona de cobertura en oficinas de servicios. */
import React from "react";
import { MapContainer, TileLayer, Marker, Circle } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Navigation, MapPin } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";

const icon = (color = "#FF6A00", logo) => L.divIcon({
  className: "bruno-osm-pin", iconSize: [44, 52], iconAnchor: [22, 52],
  html: `<div style="display:flex;flex-direction:column;align-items:center"><div style="width:44px;height:44px;border-radius:14px;border:3px solid #fff;background:${color};display:grid;place-items:center;overflow:hidden;box-shadow:0 6px 16px rgba(0,0,0,.25)">${logo ? `<img src="${logo}" style="width:100%;height:100%;object-fit:cover" alt=""/>` : `<span style="font-size:18px">🛍</span>`}</div><div style="width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-top:8px solid ${color};margin-top:-2px"></div></div>`,
});

export const StoreMiniMap = ({ store, height = 220 }) => {
  const g = store?.geo;
  const accent = store?.design?.accent || "#FF6A00";
  if (!g) return (
    <div className="rounded-2xl border border-dashed p-5 text-center text-sm text-muted-foreground" data-testid="store-map-empty">
      <MapPin className="w-6 h-6 mx-auto mb-1" />{store?.address || store?.location ? `${store.address || ""}${store.address && store.location ? " · " : ""}${store.location || ""}` : __t("Esta tienda aún no publicó su ubicación en el mapa.")}
    </div>
  );
  const radius = store.kind === "services" && store.coverage_radius_km ? store.coverage_radius_km * 1000 : 0;
  return (
    <div className="space-y-2" data-testid="store-mini-map">
      <div className="rounded-2xl overflow-hidden border no-glass" style={{ height }}>
        <MapContainer center={[g.lat, g.lng]} zoom={radius ? Math.max(10, 14 - Math.log2(Math.max(radius / 1000, 1))) : 15} zoomControl={false} dragging={false} scrollWheelZoom={false} doubleClickZoom={false} touchZoom={false} style={{ width: "100%", height: "100%" }} attributionControl={false}>
          <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" subdomains="abc" maxZoom={19} className="bruno-osm-tiles" />
          {radius > 0 && <Circle center={[g.lat, g.lng]} radius={radius} pathOptions={{ color: accent, fillColor: accent, fillOpacity: 0.12, weight: 2 }} />}
          <Marker position={[g.lat, g.lng]} icon={icon(accent, store.logo_url)} />
        </MapContainer>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {(store.address || store.location) && <span className="inline-flex items-center gap-1 text-muted-foreground min-w-0"><MapPin className="w-3.5 h-3.5 shrink-0" /><span className="truncate">{[store.address, store.location].filter(Boolean).join(" · ")}</span></span>}
        {radius > 0 && <span className="rounded-full bg-muted px-2 py-0.5">{__t("Cobertura")} {store.coverage_radius_km} km</span>}
        <a className="ml-auto inline-flex items-center gap-1 rounded-full border px-3 py-1.5 font-semibold hover:bg-muted" href={`https://www.google.com/maps/dir/?api=1&destination=${g.lat},${g.lng}`} target="_blank" rel="noopener noreferrer" data-testid="store-directions"><Navigation className="w-3.5 h-3.5" />{__t("Cómo llegar")}</a>
        <a className="inline-flex items-center gap-1 rounded-full bg-primary text-white px-3 py-1.5 font-semibold" href={`/map?lat=${g.lat}&lng=${g.lng}`} data-testid="store-open-bruno-map">{__t("Ver en el mapa BRUNO")}</a>
      </div>
    </div>
  );
};

export default StoreMiniMap;
