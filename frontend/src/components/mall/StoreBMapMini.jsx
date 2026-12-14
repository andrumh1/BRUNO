/* Mini ventana del B-Map (el mapa de BRUNO, mismo estilo 3D) con el punto de la tienda y su dirección.
   Se usa en la pestaña «Ubicación» y dentro de «Información». El motor del mapa se descarga solo al mostrarse. */
import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { MapPin, Navigation, Maximize2, Copy } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";
import { brunoToast } from "@/components/bruno/BrunoToast";

const pinEl = (logo, name, accent) => {
  const el = document.createElement("div");
  el.style.cssText = "display:flex;flex-direction:column;align-items:center;pointer-events:none";
  const safe = String(name || "").replace(/[<>&"]/g, "");
  const ini = safe.trim().slice(0, 1).toUpperCase() || "B";
  el.innerHTML = `
    <div style="width:52px;height:52px;border-radius:50%;padding:3px;background:radial-gradient(circle at 30% 25%,#fff8,${accent} 60%);box-shadow:0 0 0 6px ${accent}33,0 10px 24px rgba(0,0,0,.35);animation:bm-mini-bob 2.4s ease-in-out infinite">
      <div style="width:100%;height:100%;border-radius:50%;overflow:hidden;background:#1C1C1C;display:grid;place-items:center;color:#fff;font:800 20px Inter,system-ui,sans-serif">
        ${logo ? `<img src="${String(logo).replace(/"/g, "")}" alt="" style="width:100%;height:100%;object-fit:cover" />` : ini}
      </div>
    </div>
    <div style="width:3px;height:16px;background:${accent};border-radius:2px;margin-top:-2px"></div>
    <div style="width:18px;height:6px;border-radius:50%;background:rgba(0,0,0,.35);filter:blur(1px)"></div>
    <div style="margin-top:4px;max-width:150px;padding:3px 9px;border-radius:999px;background:rgba(20,20,20,.85);color:#fff;font:700 11px Inter,system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${safe}</div>`;
  return el;
};

export const StoreBMapMini = ({ store, height = 230, compact = false }) => {
  const navigate = useNavigate();
  const box = useRef(null);
  const [failed, setFailed] = useState(false);
  const g = store?.geo || (store?.lat != null && store?.lng != null ? { lat: store.lat, lng: store.lng } : null);
  const accent = store?.design?.accent || "#FF7000";
  const address = [store?.address, store?.location].filter(Boolean).join(" · ");
  const dark = typeof document !== "undefined" && document.documentElement.classList.contains("dark");

  useEffect(() => {
    if (!g || !box.current) return undefined;
    let map = null;
    let alive = true;
    Promise.all([import("maplibre-gl"), import("@/components/BrunoMap/brunoMapStyle"), import("maplibre-gl/dist/maplibre-gl.css")])
      .then(([ml, st]) => {
        if (!alive || !box.current) return;
        const maplibregl = ml.default || ml;
        map = new maplibregl.Map({
          container: box.current,
          style: st.brunoStyle(dark ? "dark" : "light"),
          center: [g.lng, g.lat], zoom: 16.2, pitch: 55, bearing: -18,
          attributionControl: { compact: true }, interactive: true, dragRotate: false, pitchWithRotate: false,
          cooperativeGestures: true, // un dedo desplaza la página; dos dedos mueven el mapa
          pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
        });
        new maplibregl.Marker({ element: pinEl(store.logo_url || store.logo, store.name, accent), anchor: "bottom" }).setLngLat([g.lng, g.lat]).addTo(map);
        map.on("error", () => { /* teselas no disponibles: el pin y la dirección siguen visibles abajo */ });
        // giro lento alrededor de la tienda para dar profundidad
        let raf = 0; let b = -18;
        const spin = () => { if (!alive) return; b += 0.04; map.setBearing(b); raf = requestAnimationFrame(spin); };
        map.once("load", () => { raf = requestAnimationFrame(spin); });
        map.on("touchstart", () => cancelAnimationFrame(raf));
        map.on("mousedown", () => cancelAnimationFrame(raf));
      })
      .catch(() => setFailed(true));
    return () => { alive = false; try { map?.remove(); } catch { /* nada */ } };
  }, [g?.lat, g?.lng, dark]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!g) return (
    <div className="rounded-2xl border border-dashed p-5 text-center text-sm text-muted-foreground" data-testid="store-map-empty">
      <MapPin className="w-6 h-6 mx-auto mb-1" />{address || __t("Esta tienda aún no publicó su ubicación en el mapa.")}
    </div>
  );
  const openBMap = () => navigate(`/map?lat=${g.lat}&lng=${g.lng}${store?.id ? `&store=${encodeURIComponent(store.id)}` : ""}`);
  const copy = async () => { try { await navigator.clipboard.writeText(address || `${g.lat}, ${g.lng}`); brunoToast.success(__t("Dirección copiada")); } catch { /* sin portapapeles */ } };
  return (
    <div className="space-y-2" data-testid="store-bmap-mini">
      <style>{"@keyframes bm-mini-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}"}</style>
      <div className="relative rounded-2xl overflow-hidden border no-glass bg-[#1C1C1C]" style={{ height }}>
        <div ref={box} className="absolute inset-0" />
        {failed && <div className="absolute inset-0 grid place-items-center text-xs text-white/70"><MapPin className="w-6 h-6" /></div>}
        <span className="absolute left-2 top-2 rounded-full bg-black/70 text-white text-[10px] font-bold px-2.5 py-1 pointer-events-none">B-Map</span>
        <button type="button" onClick={openBMap} className="absolute right-2 top-2 w-9 h-9 rounded-full bg-black/70 text-white grid place-items-center" aria-label={__t("Abrir en B-Map")} data-testid="store-bmap-open"><Maximize2 className="w-4 h-4" /></button>
      </div>
      <div className="rounded-2xl border bg-card/70 p-3 flex items-start gap-2.5" data-testid="store-bmap-address">
        <MapPin className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{__t("Dirección")}</p>
          <p className="text-sm break-words">{address || `${g.lat.toFixed(5)}, ${g.lng.toFixed(5)}`}</p>
        </div>
        <button type="button" onClick={copy} className="w-8 h-8 rounded-full border grid place-items-center shrink-0" aria-label={__t("Copiar dirección")}><Copy className="w-3.5 h-3.5" /></button>
      </div>
      {!compact && (
        <div className="flex gap-2">
          <button type="button" onClick={openBMap} className="flex-1 h-10 rounded-full bg-primary text-white text-xs font-bold inline-flex items-center justify-center gap-1.5" data-testid="store-open-bruno-map"><MapPin className="w-4 h-4" />{__t("Ver en el B-Map")}</button>
          <a href={`https://www.google.com/maps/dir/?api=1&destination=${g.lat},${g.lng}`} target="_blank" rel="noopener noreferrer" className="flex-1 h-10 rounded-full border text-xs font-bold inline-flex items-center justify-center gap-1.5" data-testid="store-directions"><Navigation className="w-4 h-4" />{__t("Cómo llegar")}</a>
        </div>
      )}
    </div>
  );
};

export default StoreBMapMini;
