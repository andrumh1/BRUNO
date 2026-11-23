/* Al tocar un pin del MALL en el mapa se abre la TARJETA de la tienda (misma tarjeta BRUNO): desde ahí, el perfil completo o cómo llegar / comprar.
   Incluye el círculo de cobertura (Google Maps) para oficinas de servicios con zona definida. */
import React, { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useMap } from "@vis.gl/react-google-maps";
import { motion } from "framer-motion";
import { X, Store, Navigation, ShoppingBag } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";
import { StoreCard } from "@/components/mall/StoreCard";
import { Button } from "@/components/ui/button";

/** Convierte un ítem del explorador de mapa en la tienda que entiende StoreCard. */
const itemToStore = (it) => ({ id: it.id, name: it.name || it.title, handle: it.handle, slug: it.handle, logo_url: it.logo_url || it.avatar_url, banner_url: it.banner_url, kind: it.store_kind, kind_label: it.category_label,
  description: it.subtitle, location: it.location, address: it.address, geo: { lat: it.lat, lng: it.lng }, design: it.design, is_confirmed: it.is_confirmed, cuisine: it.cuisine, is_open: it.is_open,
  followers_count: it.followers_count, delivery_enabled: it.delivery_enabled, coverage_radius_km: it.radius_m ? it.radius_m / 1000 : null, hours: null, contact: null, listings_count: it.listings_count, rating_avg: it.rating_avg, rating_count: it.rating_count });

export const MapStoreSheet = ({ item, onClose }) => {
  const navigate = useNavigate();
  useEffect(() => { // la hoja ocupa el pie de pantalla: las burbujas flotantes se esconden mientras esté abierta
    if (!item) return undefined;
    document.body.setAttribute("data-bruno-overlay", "map-store");
    return () => { if (document.body.getAttribute("data-bruno-overlay") === "map-store") document.body.removeAttribute("data-bruno-overlay"); };
  }, [item]);
  if (!item) return null;
  const isStore = item.mall_kind === "store";
  return (
    <div className="fixed inset-0 z-[10000]" data-testid="map-store-sheet">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <motion.div initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="absolute inset-x-0 bottom-0 mx-auto max-w-md p-3 max-h-full overflow-y-auto" style={{ paddingBottom: "calc(var(--nav-reserve, 96px) + env(safe-area-inset-bottom, 0px) + 12px)" }}>
        <div className="rounded-3xl bg-background/85 backdrop-blur-2xl border border-white/30 shadow-2xl p-3 space-y-3">
          <div className="flex items-center justify-between px-1"><p className="text-[11px] uppercase tracking-wide text-muted-foreground">{isStore ? __t("Tienda en el MALL") : item.category_label}</p><button onClick={onClose} className="p-1.5 rounded-full hover:bg-muted" aria-label={__t("Cerrar")} data-testid="map-store-sheet-close"><X className="w-4 h-4" /></button></div>
          {isStore ? <StoreCard store={itemToStore(item)} /> : (
            <div className="rounded-2xl border bg-card p-3 flex items-center gap-3"><div className="w-12 h-12 rounded-xl bg-muted overflow-hidden grid place-items-center shrink-0">{item.avatar_url ? <img src={item.avatar_url} alt="" className="w-full h-full object-cover" /> : <ShoppingBag className="w-5 h-5 text-primary" />}</div><div className="min-w-0 flex-1"><p className="font-semibold text-sm truncate">{item.title}</p><p className="text-xs text-muted-foreground truncate">{item.subtitle}{item.address ? ` · ${item.address}` : ""}</p></div></div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button className="rounded-full" onClick={() => { onClose(); navigate(item.url || `/mall/store/${item.id}`); }} data-testid="map-store-open-profile"><Store className="w-4 h-4 mr-1.5" />{isStore ? __t("Perfil en el MALL") : __t("Ver en el MALL")}</Button>
            <a className="inline-flex items-center justify-center rounded-full border h-10 text-sm font-semibold hover:bg-muted" href={`https://www.google.com/maps/dir/?api=1&destination=${item.lat},${item.lng}`} target="_blank" rel="noopener noreferrer" data-testid="map-store-directions"><Navigation className="w-4 h-4 mr-1.5" />{__t("Cómo llegar")}</a>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

/** Círculos de cobertura en Google Maps para servicios con zona (radius_m). */
export const CoverageCircles = ({ items }) => {
  const map = useMap();
  useEffect(() => {
    if (!map || !window.google?.maps?.Circle) return;
    const circles = (items || []).filter((i) => i.radius_m > 0).map((i) => new window.google.maps.Circle({ map, center: { lat: i.lat, lng: i.lng }, radius: i.radius_m, strokeColor: i.background_color || "#FF6A00", strokeOpacity: 0.8, strokeWeight: 2, fillColor: i.background_color || "#FF6A00", fillOpacity: 0.12, clickable: false }));
    return () => circles.forEach((c) => c.setMap(null));
  }, [map, items]);
  return null;
};

export default MapStoreSheet;
