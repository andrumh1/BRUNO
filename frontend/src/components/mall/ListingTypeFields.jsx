/* Selector de tipo (producto / servicio / arriendo / plato) + campos obligatorios por tipo + tienda y grupo/sección donde se publica. */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { Input } from "@/components/ui/input";
import { t as __t } from "@/contexts/LanguageContext";
import { MALL_TYPES } from "./mallCatalog";

const API = process.env.REACT_APP_BACKEND_URL + "/api";
const Toggle = ({ on, onClick, testid }) => <button type="button" onClick={onClick} className={`w-12 h-6 rounded-full transition-colors shrink-0 ${on ? "bg-primary" : "bg-gray-300"}`} data-testid={testid}><span className={`block w-5 h-5 bg-white rounded-full shadow-sm transition-transform ${on ? "translate-x-6" : "translate-x-0.5"}`} /></button>;
const Req = () => <span className="text-red-500"> *</span>;

export const useMyStores = (token) => {
  const [stores, setStores] = useState([]);
  useEffect(() => { if (!token) return; axios.get(`${API}/mall/my-stores`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => setStores((r.data.stores || []).filter((s) => s.status !== "pending_payment"))).catch(() => {}); }, [token]);
  return stores;
};

export const StorePicker = ({ form, setForm, stores, errors }) => {
  const store = stores.find((s) => s.id === form.store_id);
  if (!stores.length) return null;
  return (
    <div className="p-4 bg-muted/50 rounded-xl space-y-3" data-testid="store-picker">
      <div>
        <label className="text-sm font-medium mb-1.5 block">{__t("Publicar en")}</label>
        <select value={form.store_id || ""} onChange={(e) => { const s = stores.find((x) => x.id === e.target.value); setForm({ ...form, store_id: e.target.value || null, collection_id: null, listing_type: s?.kind === "restaurant" ? "dish" : form.listing_type === "dish" ? "product" : form.listing_type, category: s?.kind === "restaurant" ? "food" : form.category }); }} className="w-full p-2 rounded-lg bg-background border text-sm" data-testid="store-select">
          <option value="">{__t("Publicación independiente (sin tienda)")}</option>
          {stores.map((s) => <option key={s.id} value={s.id}>{s.kind === "restaurant" ? "🍽️ " : ""}{s.name}</option>)}
        </select>
      </div>
      {store && (
        <div>
          <label className="text-sm font-medium mb-1.5 block">{store.kind === "restaurant" ? __t("Sección del menú") : __t("Grupo / colección")}</label>
          <select value={form.collection_id || ""} onChange={(e) => setForm({ ...form, collection_id: e.target.value || null })} className="w-full p-2 rounded-lg bg-background border text-sm" data-testid="collection-select">
            <option value="">{__t("Sin grupo")}</option>
            {(store.collections || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          {store.collections?.find((c) => c.id === form.collection_id)?.subcategories?.length > 0 && (
            <div className="mt-2"><label className="text-xs font-medium mb-1 block">{__t("Subcategoría")}</label>
              <div className="flex flex-wrap gap-1.5">{store.collections.find((c) => c.id === form.collection_id).subcategories.map((s) => <button type="button" key={s} onClick={() => setForm({ ...form, subcategory: form.subcategory === s ? "" : s })} className={`px-2.5 py-1 rounded-full text-xs ${form.subcategory === s ? "bg-primary text-white" : "bg-background border"}`} data-testid={`subcategory-${s}`}>{s}</button>)}</div>
            </div>
          )}
        </div>
      )}
      {errors?.store && <p className="text-xs text-red-500">{errors.store}</p>}
    </div>
  );
};

export const ListingTypeSelector = ({ form, setForm, isRestaurant }) => {
  if (isRestaurant) return <div className="rounded-xl bg-orange-50 dark:bg-orange-950/20 border border-orange-300/50 p-3 text-sm" data-testid="listing-type-dish">🍽️ <b>{__t("Plato del menú")}</b> · {__t("foto real, nombre, ingredientes, precio, tiempo de preparación y disponibilidad.")}</div>;
  return (
    <div>
      <label className="text-sm font-medium mb-2 block">{__t("¿Qué publicas?")}<Req /></label>
      <div className="grid grid-cols-3 gap-2">{MALL_TYPES.map((t) => <button type="button" key={t.id} onClick={() => setForm({ ...form, listing_type: t.id })} className={`p-3 rounded-xl text-sm font-medium flex flex-col items-center gap-1 ${form.listing_type === t.id ? "bg-primary text-white" : "bg-muted hover:bg-muted/80"}`} data-testid={`listing-type-${t.id}`}><span className="text-xl">{t.icon}</span>{__t(t.name)}</button>)}</div>
    </div>
  );
};

/** Campos propios de servicios, arriendos y platos (los de producto —stock, condición, envío— ya están en el formulario). */
export const ListingTypeFields = ({ form, setForm, errors }) => {
  const set = (k, v) => setForm({ ...form, [k]: v });
  if (form.listing_type === "service") return (
    <div className="p-4 bg-muted/50 rounded-xl space-y-3" data-testid="service-fields">
      <div className="flex items-center justify-between"><div><p className="text-sm font-medium">{__t("Precio «desde»")}</p><p className="text-[11px] text-muted-foreground">{__t("El precio final se acuerda según el trabajo")}</p></div><Toggle on={form.price_from} onClick={() => set("price_from", !form.price_from)} testid="toggle-price-from" /></div>
      <div><label className="text-sm font-medium mb-1 block">{__t("Zona de cobertura")}<Req /></label><Input value={form.coverage_zone} onChange={(e) => set("coverage_zone", e.target.value)} placeholder={__t("Ej. Medellín y área metropolitana")} data-testid="service-coverage-input" />{errors.coverage_zone && <p className="text-xs text-red-500 mt-1">{errors.coverage_zone}</p>}</div>
      <div><label className="text-sm font-medium mb-1 block">{__t("Tiempo estimado")}<Req /></label><Input value={form.eta} onChange={(e) => set("eta", e.target.value)} placeholder={__t("Ej. mismo día · 2 a 3 días")} data-testid="service-eta-input" />{errors.eta && <p className="text-xs text-red-500 mt-1">{errors.eta}</p>}</div>
    </div>
  );
  if (form.listing_type === "rental") return (
    <div className="p-4 bg-muted/50 rounded-xl space-y-3" data-testid="rental-fields">
      <div><label className="text-sm font-medium mb-1 block">{__t("Precio por")}<Req /></label><div className="flex gap-2">{[["day", "Día"], ["month", "Mes"]].map(([id, l]) => <button type="button" key={id} onClick={() => set("rental_period", id)} className={`flex-1 py-2 rounded-lg text-sm font-medium ${form.rental_period === id ? "bg-primary text-white" : "bg-background border"}`} data-testid={`rental-period-${id}`}>{__t(l)}</button>)}</div>{errors.rental_period && <p className="text-xs text-red-500 mt-1">{errors.rental_period}</p>}</div>
      <div><label className="text-sm font-medium mb-1 block">{__t("Depósito")} <span className="text-muted-foreground text-xs">({__t("si aplica")})</span></label><Input type="number" min="0" value={form.deposit} onChange={(e) => set("deposit", e.target.value)} placeholder="0" data-testid="rental-deposit-input" /></div>
      <div><label className="text-sm font-medium mb-1 block">{__t("Disponibilidad")}<Req /></label><Input value={form.availability} onChange={(e) => set("availability", e.target.value)} placeholder={__t("Ej. Desde el 1 de diciembre · fines de semana")} data-testid="rental-availability-input" />{errors.availability && <p className="text-xs text-red-500 mt-1">{errors.availability}</p>}</div>
    </div>
  );
  if (form.listing_type === "dish") return (
    <div className="p-4 bg-muted/50 rounded-xl space-y-3" data-testid="dish-fields">
      <div><label className="text-sm font-medium mb-1 block">{__t("Ingredientes")}</label><textarea value={form.ingredients} onChange={(e) => set("ingredients", e.target.value)} rows={2} maxLength={600} className="w-full p-3 bg-background border rounded-lg resize-none text-sm" placeholder={__t("Ej. pollo, papa criolla, guascas, alcaparras")} data-testid="dish-ingredients-input" /></div>
      <div><label className="text-sm font-medium mb-1 block">{__t("Tiempo de preparación (minutos)")}<Req /></label><Input type="number" min="1" max="600" value={form.prep_minutes} onChange={(e) => set("prep_minutes", e.target.value)} placeholder="20" data-testid="dish-prep-input" />{errors.prep_minutes && <p className="text-xs text-red-500 mt-1">{errors.prep_minutes}</p>}</div>
      <div className="flex items-center justify-between"><div><p className="text-sm font-medium">{__t("Disponible hoy")}</p><p className="text-[11px] text-muted-foreground">{__t("Apágalo cuando se agote; lo puedes cambiar en un toque desde tu restaurante")}</p></div><Toggle on={form.available_today !== false} onClick={() => set("available_today", form.available_today === false)} testid="toggle-available-today" /></div>
    </div>
  );
  return null;
};
