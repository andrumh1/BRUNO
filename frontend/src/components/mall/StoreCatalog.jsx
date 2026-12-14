/* Pestaña «Catálogo / Menú»: grupos (colecciones o secciones del menú) con sus tarjetas y subcategorías; platos con disponibilidad para el dueño. */
import React, { useState } from "react";
import axios from "axios";
import { Power, Star, Plus, Loader2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";
import { MallCard } from "./MallCard";

const API = process.env.REACT_APP_BACKEND_URL + "/api";

const ListingCell = ({ p, store, onChanged, H, onAdded }) => {
  const navigate = useNavigate();
  const { token } = useAuth();
  const [adding, setAdding] = useState(false);
  const isRest = store.kind === "restaurant";
  const soldOut = isRest && p.available_today === false;
  const featured = (store.featured_ids || []).includes(p.id);
  const quickAdd = async () => {
    if (!token) return navigate("/login");
    setAdding(true);
    try { await axios.post(`${API}/marketplace/cart/add`, { product_id: p.id, quantity: 1 }, H); onAdded?.(); brunoToast.success(`${p.title} · ${__t("agregado al pedido")}`); }
    catch (e) { const d = e?.response?.data?.detail; brunoToast.error((d && (d.message || (typeof d === "string" ? d : null))) || __t("No se pudo agregar")); }
    finally { setAdding(false); }
  };
  const toggleDish = async () => { try { await axios.patch(`${API}/marketplace/products/${p.id}/availability`, null, { ...H, params: { available: soldOut } }); onChanged(); } catch { brunoToast.error(__t("No se pudo cambiar la disponibilidad")); } };
  const toggleFeatured = async () => { try { await axios.patch(`${API}/mall/stores/${store.id}/featured`, { listing_id: p.id, featured: !featured }, H); onChanged(); } catch { brunoToast.error(__t("No se pudo destacar")); } };
  return (
    <div className="flex flex-col gap-1.5 h-full" data-testid={`store-listing-${p.id}`}>
      <div className="relative flex-1">
        <MallCard product={p} className={soldOut ? "opacity-70" : ""} />
        {soldOut && <span className="absolute top-12 left-1/2 -translate-x-1/2 rounded-full bg-black/80 text-white text-[11px] font-bold px-3 py-1 pointer-events-none" data-testid={`dish-soldout-${p.id}`}>{__t("Agotado hoy")}</span>}
      </div>
      {isRest && !store.is_owner && (
        <button onClick={quickAdd} disabled={adding || soldOut || store.is_open === false} className="w-full mt-auto rounded-full bg-primary text-white text-[11px] font-bold py-1.5 inline-flex items-center justify-center gap-1 disabled:opacity-50" data-testid={`dish-add-${p.id}`}>{adding ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}{store.is_open === false ? __t("Cerrado") : soldOut ? __t("Agotado hoy") : __t("Agregar al pedido")}</button>
      )}
      {store.is_owner && (
        <div className="flex gap-1.5">
          {isRest && <button onClick={toggleDish} className={`flex-1 rounded-full px-2 py-1.5 text-[11px] font-bold inline-flex items-center justify-center gap-1 ${soldOut ? "bg-muted text-foreground" : "bg-emerald-500 text-white"}`} data-testid={`dish-toggle-${p.id}`}><Power className="w-3 h-3" />{soldOut ? __t("Activar") : __t("Disponible")}</button>}
          <button onClick={toggleFeatured} className={`flex-1 rounded-full px-2 py-1.5 text-[11px] font-semibold inline-flex items-center justify-center gap-1 border ${featured ? "bg-amber-400/20 border-amber-400 text-amber-700" : "bg-card"}`} data-testid={`store-feature-toggle-${p.id}`}><Star className={`w-3 h-3 ${featured ? "fill-amber-400 text-amber-500" : ""}`} />{featured ? __t("Destacado") : __t("Destacar")}</button>
        </div>
      )}
    </div>
  );
};

export const StoreCatalog = ({ store, onChanged, onAdded }) => {
  const { token } = useAuth();
  const [sub, setSub] = useState(null);
  const H = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
  const isRest = store.kind === "restaurant";
  const filt = (items = []) => (sub ? items.filter((p) => p.subcategory === sub) : items);
  const groups = store.groups || [];
  const ungrouped = store.ungrouped || [];
  const grid = (items) => <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">{items.map((p) => <ListingCell key={p.id} p={p} store={store} onChanged={onChanged} H={H} onAdded={onAdded} />)}</div>;
  return (
    <div data-testid="store-catalog">
      {store.subcategories?.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1 mb-5" data-testid="store-subcategories">
          <button onClick={() => setSub(null)} className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap ${!sub ? "bg-primary text-white" : "bg-card/70 backdrop-blur border"}`}>{__t("Todo")}</button>
          {store.subcategories.map((s) => <button key={s} onClick={() => setSub(sub === s ? null : s)} className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap ${sub === s ? "bg-primary text-white" : "bg-card/70 backdrop-blur border"}`}>{s}</button>)}
        </div>
      )}
      <div className="space-y-8">
        {groups.map((g) => { const items = filt(g.items || g.products || []); return items.length === 0 && sub ? null : (
          <section key={g.id} data-testid={`store-group-${g.id}`}>
            <div className="mb-3"><h2 className="text-base md:text-lg font-bold">{g.name}</h2>{g.description && <p className="text-xs text-muted-foreground">{g.description}</p>}{g.subcategories_used?.length > 0 && <p className="text-[11px] text-muted-foreground mt-0.5">{g.subcategories_used.join(" · ")}</p>}</div>
            {items.length === 0 ? <p className="text-sm text-muted-foreground">{__t("Sin publicaciones aún")}</p> : grid(items)}
          </section>
        ); })}
        {filt(ungrouped).length > 0 && (
          <section data-testid="store-ungrouped">
            {groups.length > 0 && <h2 className="text-base md:text-lg font-bold mb-3">{isRest ? __t("Otros platos") : __t("Más publicaciones")}</h2>}
            {grid(filt(ungrouped))}
          </section>
        )}
        {groups.length === 0 && ungrouped.length === 0 && <p className="text-center text-sm text-muted-foreground py-10">{__t("Esta tienda aún no tiene publicaciones.")}</p>}
      </div>
    </div>
  );
};

export default StoreCatalog;
