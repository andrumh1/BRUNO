import React, { useEffect, useState } from "react";
import axios from "axios";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { t as __t } from "@/contexts/LanguageContext";
import { MALL_TYPES } from "./mallCatalog";

const API = process.env.REACT_APP_BACKEND_URL + "/api";
const Chip = ({ on, onClick, children, testid }) => (
  <button type="button" onClick={onClick} aria-pressed={on} className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${on ? "bg-primary text-white shadow" : "bg-muted text-foreground hover:bg-muted/80"}`} data-testid={testid}>{children}</button>
);

/** Panel de filtros transversales del MALL: tipo, categoría, tienda, precio, ubicación; condición (productos) y período (arriendos). */
export const MallFilters = ({ isOpen, onClose, filters, setFilters, categories, stores = [] }) => {
  const [cities, setCities] = useState([]);
  useEffect(() => {
    if (!isOpen) return;
    axios.get(`${API}/mall/locations`, { params: { q: "" } }).then((r) => setCities(r.data.cities || [])).catch(() => {});
  }, [isOpen]);
  if (!isOpen) return null;
  const set = (k, v) => setFilters({ ...filters, [k]: filters[k] === v ? null : v });
  return (
    <div className="fixed inset-0 z-[10000] bg-black/50" onClick={onClose} data-testid="mall-filters">
      <div className="absolute right-0 top-0 bottom-0 w-[86vw] max-w-sm bg-card/95 backdrop-blur-xl shadow-xl animate-in slide-in-from-right flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="p-4 border-b flex items-center justify-between" style={{ paddingTop: "calc(var(--safe-top, 0px) + 16px)" }}><h2 className="font-bold">{__t("Filtros")}</h2><Button variant="ghost" size="icon" onClick={onClose} data-testid="filters-close"><X className="w-5 h-5" /></Button></div>
        <div className="p-4 space-y-6 overflow-y-auto flex-1">
          <div>
            <label className="text-sm font-medium mb-2 block">{__t("Tipo")}</label>
            <div className="flex flex-wrap gap-2">{MALL_TYPES.map((t) => <Chip key={t.id} on={filters.type === t.id} onClick={() => set("type", t.id)} testid={`filter-type-${t.id}`}>{t.icon} {__t(t.name)}</Chip>)}<Chip on={filters.type === "dish"} onClick={() => set("type", "dish")} testid="filter-type-dish">🍽️ {__t("Restaurantes")}</Chip></div>
          </div>
          <div>
            <label className="text-sm font-medium mb-2 block">{__t("Categoría")}</label>
            <div className="grid grid-cols-2 gap-2 pb-1">{categories.map((c) => <button key={c.id} type="button" onClick={() => set("category", c.id)} className={`p-2 rounded-lg text-sm flex items-center gap-2 ${filters.category === c.id ? "bg-primary text-white" : "bg-muted hover:bg-muted/80"}`}><span>{c.icon}</span><span className="truncate">{c.name}</span></button>)}</div>
          </div>
          {stores.length > 0 && (
            <div>
              <label className="text-sm font-medium mb-2 block">{__t("Tienda")}</label>
              <select value={filters.store || ""} onChange={(e) => setFilters({ ...filters, store: e.target.value || null })} className="w-full p-2 rounded-lg bg-muted border-0 text-sm" data-testid="filter-store">
                <option value="">{__t("Todas las tiendas")}</option>
                {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
          )}
          <div>
            <label className="text-sm font-medium mb-2 block">{__t("Rango de precios")}</label>
            <div className="flex gap-2"><Input type="number" placeholder={__t("Mín")} value={filters.minPrice || ""} onChange={(e) => setFilters({ ...filters, minPrice: e.target.value })} data-testid="filter-min-price" /><Input type="number" placeholder={__t("Máx")} value={filters.maxPrice || ""} onChange={(e) => setFilters({ ...filters, maxPrice: e.target.value })} data-testid="filter-max-price" /></div>
          </div>
          <div>
            <label className="text-sm font-medium mb-2 block">{__t("Ubicación")}</label>
            <select value={cities.includes(filters.location) ? filters.location : (filters.location ? "__custom" : "")} onChange={(e) => setFilters({ ...filters, location: e.target.value === "__custom" ? filters.location : (e.target.value || null) })} className="w-full p-2 rounded-lg bg-muted border-0 text-sm mb-2" data-testid="filter-location-select">
              <option value="">{__t("Todas las ubicaciones")}</option>
              {cities.map((c) => <option key={c} value={c}>{c}</option>)}
              {filters.location && !cities.includes(filters.location) && <option value="__custom">{filters.location}</option>}
            </select>
            <Input list="mall-cities" placeholder={__t("Otra ciudad o país")} value={filters.location || ""} onChange={(e) => setFilters({ ...filters, location: e.target.value })} data-testid="filter-location" />
            <datalist id="mall-cities">{cities.map((c) => <option key={c} value={c} />)}</datalist>
          </div>
          {(!filters.type || filters.type === "product") && (
            <div>
              <label className="text-sm font-medium mb-2 block">{__t("Condición")}</label>
              <div className="flex gap-2">{[["new", "Nuevo"], ["used", "Usado"], ["refurbished", "Reacondicionado"]].map(([id, l]) => <Chip key={id} on={filters.condition === id} onClick={() => set("condition", id)}>{__t(l)}</Chip>)}</div>
            </div>
          )}
          {filters.type === "rental" && (
            <div>
              <label className="text-sm font-medium mb-2 block">{__t("Período")}</label>
              <div className="flex gap-2">{[["day", "Por día"], ["month", "Por mes"]].map(([id, l]) => <Chip key={id} on={filters.period === id} onClick={() => set("period", id)} testid={`filter-period-${id}`}>{__t(l)}</Chip>)}</div>
            </div>
          )}
          <div>
            <label className="text-sm font-medium mb-2 block">{__t("Ordenar por")}</label>
            <select value={filters.sort || "newest"} onChange={(e) => setFilters({ ...filters, sort: e.target.value })} className="w-full p-2 rounded-lg bg-muted border-0 text-sm">
              <option value="newest">{__t("Más recientes")}</option><option value="price_asc">{__t("Precio: menor a mayor")}</option><option value="price_desc">{__t("Precio: mayor a menor")}</option><option value="popular">{__t("Más populares")}</option>
            </select>
          </div>
        </div>
        <div className="p-4 border-t bg-card flex gap-2" style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 16px)" }}><Button variant="outline" className="flex-1" onClick={() => setFilters({ sort: "newest" })} data-testid="filters-clear">{__t("Limpiar")}</Button><Button className="flex-1" onClick={onClose} data-testid="filters-apply">{__t("Aplicar")}</Button></div>
      </div>
    </div>
  );
};

export default MallFilters;
