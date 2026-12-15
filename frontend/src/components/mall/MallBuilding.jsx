/* Vista temática del B-MALL: pisos → pasillos → vitrinas. Se navega como un centro comercial real. */
import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import { ChevronRight, Building2, Store, BadgeCheck, GripVertical, Lock, Unlock, RotateCcw, ChevronUp, ChevronDown } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";
import { useAuth } from "@/contexts/AuthContext";
import { brunoToast } from "@/components/bruno/BrunoToast";
import BrunoLoader from "@/components/bruno/BrunoLoader";

const API = process.env.REACT_APP_BACKEND_URL + "/api";
const LS_KEY = "bruno_mall_floor_order";

export const useMallBuilding = () => {
  const { token } = useAuth();
  const [data, setData] = useState(null);
  const reload = () => axios.get(`${API}/mall/building`, { headers: token ? { Authorization: `Bearer ${token}` } : {} }).then((r) => {
    const d = r.data;
    // Sin sesión: orden personal guardado en este dispositivo
    if (!token) { try { const loc = JSON.parse(localStorage.getItem(LS_KEY) || "null"); if (loc?.order?.length === d.floors.length) { const pos = Object.fromEntries(loc.order.map((f, i) => [f, i])); d.floors = [...d.floors].sort((a, b) => pos[a.floor] - pos[b.floor]).map((f, i) => ({ ...f, position: i + 1 })); d.floor_order = { ...d.floor_order, order: loc.order, locked: !!loc.locked, custom: loc.order.join() !== d.floor_order.default.join() }; } } catch { /* ignore */ } }
    setData(d);
  }).catch(() => setData({ floors: [], featured: [], stores_total: 0, floor_order: { order: [], locked: false, custom: false, default: [] } }));
  useEffect(() => { reload(); }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  return data ? { ...data, reload } : null;
};

const AisleChip = ({ floor, aisle }) => (
  <Link to={`/mall/floor/${floor}/${aisle.id}`} className="group flex items-center gap-2 rounded-2xl border bg-card/80 backdrop-blur px-3 py-2.5 hover:border-primary/60 hover:shadow transition-all min-w-0" data-testid={`aisle-${floor}-${aisle.id}`}>
    <span className="text-xl leading-none shrink-0">{aisle.icon}</span>
    <span className="min-w-0 flex-1">
      <span className="block text-sm font-semibold truncate">{aisle.name}</span>
      <span className="block text-[11px] text-muted-foreground truncate">
        {aisle.kind === "featured" ? __t("Lo más visto del B-MALL") : `${aisle.stores_count} ${aisle.stores_count === 1 ? __t("tienda") : __t("tiendas")}`}
        {aisle.confirmed_count ? <span className="inline-flex items-center gap-0.5 ml-1 text-sky-600"><BadgeCheck className="w-3 h-3" />{aisle.confirmed_count}</span> : null}
      </span>
    </span>
    <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-primary shrink-0" />
  </Link>
);

/** Edificio: plantas en el orden personal del usuario (arrastrar como una lista de reproducción), fijar y restablecer. Tocar la planta abre su pantalla completa. */
export const MallBuilding = ({ building }) => {
  const { token } = useAuth();
  const navigate = useNavigate();
  const [drag, setDrag] = useState(null); // floor que se arrastra
  const [over, setOver] = useState(null);
  if (!building) return <BrunoLoader fullScreen={false} className="rounded-3xl min-h-[160px]" />;
  const prefs = building.floor_order || { order: [], locked: false, custom: false, default: [] };
  const floors = [...(building.floors || [])].sort((a, b) => (a.position || a.floor) - (b.position || b.floor));
  const H = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
  const persist = async (order, locked) => {
    if (token) {
      try { await axios.put(`${API}/mall/floor-order`, { order, locked }, H); }
      catch (e) { brunoToast.error(e?.response?.data?.detail || __t("No se pudo guardar el orden")); return false; }
    } else { try { localStorage.setItem(LS_KEY, JSON.stringify({ order, locked: !!locked })); } catch { /* ignore */ } }
    building.reload?.();
    return true;
  };
  const move = async (from, to) => {
    if (prefs.locked) { brunoToast.info?.(__t("El orden está fijado. Desbloquéalo para moverlo.")); return; }
    const order = floors.map((f) => f.floor);
    const i = order.indexOf(from), j = Math.max(0, Math.min(order.length - 1, to));
    if (i < 0 || i === j) return;
    order.splice(j, 0, order.splice(i, 1)[0]);
    if (await persist(order, prefs.locked)) brunoToast.success(__t("Orden de pisos guardado"));
  };
  const toggleLock = async () => { if (await persist(floors.map((f) => f.floor), !prefs.locked)) brunoToast.success(!prefs.locked ? __t("Orden fijado") : __t("Orden desbloqueado")); };
  const reset = async () => {
    if (token) { try { await axios.delete(`${API}/mall/floor-order`, H); } catch { brunoToast.error(__t("No se pudo restablecer")); return; } }
    else { try { localStorage.removeItem(LS_KEY); } catch { /* ignore */ } }
    building.reload?.(); brunoToast.success(__t("Orden oficial restablecido"));
  };
  return (
    <section data-testid="mall-building" className="space-y-3" data-locked={prefs.locked ? "1" : "0"} data-custom={prefs.custom ? "1" : "0"}>
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h2 className="text-base md:text-lg font-bold flex items-center gap-2"><Building2 className="w-5 h-5 text-primary" />{__t("Recorre el B-MALL por pisos")}</h2>
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-muted-foreground inline-flex items-center gap-1 mr-1"><Store className="w-3.5 h-3.5" />{building.stores_total || 0} {__t("tiendas")}</span>
          <button type="button" onClick={toggleLock} aria-pressed={prefs.locked} className={`h-8 px-2.5 rounded-full text-xs font-semibold inline-flex items-center gap-1 ${prefs.locked ? "bg-primary text-white" : "bg-muted"}`} data-testid="floor-order-lock" title={prefs.locked ? __t("Orden fijado") : __t("Fijar orden")}>{prefs.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}{prefs.locked ? __t("Fijado") : __t("Fijar")}</button>
          {prefs.custom && <button type="button" onClick={reset} className="h-8 px-2.5 rounded-full text-xs font-semibold bg-muted inline-flex items-center gap-1" data-testid="floor-order-reset" title={__t("Restablecer orden original")}><RotateCcw className="w-3.5 h-3.5" />{__t("Restablecer")}</button>}
        </div>
      </div>
      <p className="text-[11px] text-muted-foreground -mt-1" data-testid="floor-order-hint">{prefs.locked ? __t("Orden fijado: los pisos no se mueven por accidente.") : __t("Arrastra un piso (o usa las flechas) para ordenarlos a tu gusto. Es solo tu vista: no cambia la ubicación real de las tiendas.")}</p>
      <div className="space-y-3" data-testid="mall-floor-list">
        {floors.map((f, idx) => (
          <div key={f.floor} draggable={!prefs.locked} onDragStart={(e) => { setDrag(f.floor); e.dataTransfer.effectAllowed = "move"; }} onDragOver={(e) => { if (drag != null) { e.preventDefault(); setOver(f.floor); } }} onDragLeave={() => setOver(null)} onDrop={(e) => { e.preventDefault(); if (drag != null) move(drag, idx); setDrag(null); setOver(null); }} onDragEnd={() => { setDrag(null); setOver(null); }}
            className={`rounded-3xl border bg-gradient-to-br from-card to-muted/40 p-3 sm:p-4 transition-shadow ${over === f.floor && drag !== f.floor ? "ring-2 ring-primary shadow-lg" : ""} ${drag === f.floor ? "opacity-60" : ""}`} data-testid={`mall-floor-${f.floor}`} data-position={idx + 1}>
            <div className="flex items-center gap-2 sm:gap-3 mb-2.5">
              {!prefs.locked && <span className="text-muted-foreground cursor-grab active:cursor-grabbing hidden sm:block" aria-hidden><GripVertical className="w-4 h-4" /></span>}
              <button type="button" onClick={() => navigate(`/mall/floor/${f.floor}`)} className="flex items-center gap-3 min-w-0 flex-1 text-left rounded-2xl hover:bg-foreground/[0.04] -m-1 p-1 transition-colors" data-testid={`mall-floor-open-${f.floor}`}>
                <span className="w-10 h-10 rounded-2xl bg-primary text-white font-black grid place-items-center text-base shrink-0" aria-hidden data-testid={`mall-floor-position-${f.floor}`}>{idx + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold truncate">{__t("Piso")} {idx + 1} · {f.name}{idx + 1 !== f.floor && <span className="text-[10px] text-muted-foreground font-normal ml-1">({__t("oficial")} {f.floor})</span>}</span>
                  <span className="block text-[11px] text-muted-foreground">{f.stores_count} {f.stores_count === 1 ? __t("tienda") : __t("tiendas")} · {f.aisles.length} {f.aisles.length === 1 ? __t("pasillo") : __t("pasillos")} · <span className="text-primary font-semibold">{__t("Abrir piso")} ›</span></span>
                </span>
                <span className="text-2xl" aria-hidden>{f.icon}</span>
              </button>
              {!prefs.locked && (
                <span className="flex flex-col gap-0.5 shrink-0">
                  <button type="button" onClick={() => move(f.floor, idx - 1)} disabled={idx === 0} className="w-7 h-7 rounded-full bg-muted grid place-items-center disabled:opacity-30" aria-label={__t("Subir")} data-testid={`mall-floor-up-${f.floor}`}><ChevronUp className="w-4 h-4" /></button>
                  <button type="button" onClick={() => move(f.floor, idx + 1)} disabled={idx === floors.length - 1} className="w-7 h-7 rounded-full bg-muted grid place-items-center disabled:opacity-30" aria-label={__t("Bajar")} data-testid={`mall-floor-down-${f.floor}`}><ChevronDown className="w-4 h-4" /></button>
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">{f.aisles.map((a) => <AisleChip key={a.id} floor={f.floor} aisle={a} />)}</div>
          </div>
        ))}
      </div>
    </section>
  );
};

/** Selector piso/pasillo para la tienda (editor): sugerencia automática por tipo/categoría + lista de opciones válidas. */
export const MallLocationPicker = ({ kind, category, value, onChange }) => {
  const [opts, setOpts] = useState(null);
  const [sug, setSug] = useState(null);
  useEffect(() => {
    axios.get(`${API}/mall/building/suggest`, { params: { kind: kind || "products", category: category || undefined } }).then((r) => { setOpts(r.data.options || []); setSug(r.data); }).catch(() => setOpts([]));
  }, [kind, category]);
  const cur = value?.floor && value?.aisle ? `${value.floor}:${value.aisle}` : "";
  const sugKey = sug ? `${sug.floor}:${sug.aisle}` : "";
  return (
    <div data-testid="store-location-picker">
      <label className="text-sm font-medium mb-1.5 block">{__t("Ubicación en el B-MALL (piso y pasillo)")}</label>
      <select value={cur} onChange={(e) => { const [fl, ai] = e.target.value.split(":"); onChange(e.target.value ? { floor: Number(fl), aisle: ai } : null); }} className="w-full p-2.5 rounded-xl bg-muted border-0 text-sm" data-testid="store-location-select">
        <option value="">{sug ? `${__t("Automática")} · ${sug.label}` : __t("Automática según tipo y categoría")}</option>
        {(opts || []).map((o) => <option key={`${o.floor}:${o.aisle}`} value={`${o.floor}:${o.aisle}`}>{o.label}{`${o.floor}:${o.aisle}` === sugKey ? ` · ${__t("sugerido")}` : ""}</option>)}
      </select>
      <p className="text-[11px] text-muted-foreground mt-1">{__t("Tu tienda aparece en ese pasillo del recorrido por pisos. Puedes cambiarlo cuando quieras.")}</p>
    </div>
  );
};

export const MallLocationBadge = ({ store, className = "" }) => {
  const navigate = useNavigate();
  if (!store?.mall_location) return null;
  return (
    <span role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); navigate(`/mall/floor/${store.floor}/${store.aisle}`); }} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); navigate(`/mall/floor/${store.floor}/${store.aisle}`); } }} className={`inline-flex items-center gap-1 rounded-full bg-primary/10 text-primary px-2 py-0.5 text-[11px] font-semibold hover:bg-primary/20 ${className}`} data-testid={`store-location-${store.id}`}>
      <Building2 className="w-3 h-3" />{store.mall_location}
    </span>
  );
};

export default MallBuilding;
