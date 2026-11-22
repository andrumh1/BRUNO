/* Página de una tienda del MALL: cabecera, colecciones/secciones con sus tarjetas, subcategorías; en restaurantes, ABIERTO/CERRADO, horario, domicilio y «Pedir también en». */
import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import { ArrowLeft, MapPin, Share2, Pencil, Plus, Store, Clock, Bike, ExternalLink, UtensilsCrossed, Layers, Power } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import BrunoLoader from "@/components/bruno/BrunoLoader";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";
import { MallCard } from "@/components/mall/MallCard";
import { DAY_LABELS } from "@/components/mall/RestaurantFields";

const API = process.env.REACT_APP_BACKEND_URL + "/api";

const DishRow = ({ p, isOwner, onToggle }) => (
  <div className="relative">
    <MallCard product={p} className={p.available_today === false ? "opacity-70" : ""} />
    {p.available_today === false && <span className="absolute top-12 left-1/2 -translate-x-1/2 rounded-full bg-black/80 text-white text-[11px] font-bold px-3 py-1 pointer-events-none" data-testid={`dish-soldout-${p.id}`}>{__t("Agotado hoy")}</span>}
    {isOwner && <button onClick={() => onToggle(p)} className={`absolute -top-2 -right-2 z-10 rounded-full px-2.5 py-1 text-[11px] font-bold shadow inline-flex items-center gap-1 ${p.available_today === false ? "bg-muted text-foreground" : "bg-emerald-500 text-white"}`} data-testid={`dish-toggle-${p.id}`}><Power className="w-3 h-3" />{p.available_today === false ? __t("Activar") : __t("Disponible")}</button>}
  </div>
);

export default function MallStorePage() {
  const { storeId } = useParams();
  const navigate = useNavigate();
  const { token } = useAuth();
  const [store, setStore] = useState(null);
  const [sub, setSub] = useState(null);
  const [err, setErr] = useState(false);
  const H = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
  const load = () => axios.get(`${API}/mall/stores/${storeId}`, H).then((r) => setStore(r.data)).catch(() => setErr(true));
  useEffect(() => { load(); }, [storeId, token]); // eslint-disable-line react-hooks/exhaustive-deps

  if (err) return <div className="min-h-screen grid place-items-center p-6 text-center"><div><Store className="w-10 h-10 mx-auto text-muted-foreground mb-2" /><p className="font-semibold">{__t("Tienda no disponible")}</p><Button variant="outline" className="mt-3 rounded-full" onClick={() => navigate("/mall")}>{__t("Volver al MALL")}</Button></div></div>;
  if (!store) return <BrunoLoader />;
  const isRest = store.kind === "restaurant";
  const share = async () => { const url = `${window.location.origin}/mall/store/${store.slug || store.id}`; try { if (navigator.share) await navigator.share({ title: store.name, url }); else { await navigator.clipboard.writeText(url); brunoToast.success(__t("Enlace copiado")); } } catch { /* cancel */ } };
  const toggleDish = async (p) => {
    try { await axios.patch(`${API}/marketplace/products/${p.id}/availability`, null, { ...H, params: { available: p.available_today === false } }); load(); } catch { brunoToast.error(__t("No se pudo cambiar la disponibilidad")); }
  };
  const filt = (items) => (sub ? items.filter((p) => p.subcategory === sub) : items);
  const Card = (p) => (isRest ? <DishRow key={p.id} p={p} isOwner={store.is_owner} onToggle={toggleDish} /> : <MallCard key={p.id} product={p} />);
  const todayKey = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"][new Date().getDay()];

  return (
    <div className="min-h-screen bg-background pb-24" data-testid="store-page">
      <div className="relative h-40 md:h-56 bg-muted">
        {store.banner_url ? <img src={store.banner_url} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full" style={{ background: "linear-gradient(120deg, #FF6A00, #ffb37a)" }} />}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
          <Button variant="secondary" size="icon" className="rounded-full" onClick={() => navigate(-1)}><ArrowLeft className="w-5 h-5" /></Button>
          <div className="flex gap-2">
            <Button variant="secondary" size="icon" className="rounded-full" onClick={share} data-testid="store-share-btn"><Share2 className="w-4 h-4" /></Button>
            {store.is_owner && <Button variant="secondary" size="icon" className="rounded-full" onClick={() => navigate(`/mall/store/${store.id}/edit`)} data-testid="store-edit-btn"><Pencil className="w-4 h-4" /></Button>}
          </div>
        </div>
      </div>
      <div className="max-w-5xl mx-auto px-4">
        <div className="-mt-10 flex items-end gap-3">
          <div className="w-20 h-20 rounded-2xl border-4 border-background bg-background overflow-hidden grid place-items-center shadow">{store.logo_url ? <img src={store.logo_url} alt="" className="w-full h-full object-cover" /> : isRest ? <UtensilsCrossed className="w-8 h-8 text-primary" /> : <Store className="w-8 h-8 text-primary" />}</div>
          <div className="pb-1 min-w-0 flex-1">
            <h1 className="text-xl font-bold truncate" data-testid="store-name">{store.name}</h1>
            <p className="text-xs text-muted-foreground truncate">{store.kind_label}{isRest && store.cuisine ? ` · ${__t("cocina")} ${store.cuisine}` : ""}{store.owner?.username ? ` · @${store.owner.username}` : ""}</p>
          </div>
          {isRest && store.is_open !== null && store.is_open !== undefined && <span className={`mb-2 rounded-full px-3 py-1 text-xs font-bold ${store.is_open ? "bg-emerald-500 text-white" : "bg-black/80 text-white"}`} data-testid="store-open-status">{store.is_open ? __t("ABIERTO") : __t("CERRADO")}</span>}
        </div>
        {store.description && <p className="text-sm mt-3 whitespace-pre-line">{store.description}</p>}
        <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-xs text-muted-foreground">
          {(store.address || store.location) && <span className="inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5" />{[store.address, store.location].filter(Boolean).join(" · ")}</span>}
          {isRest && store.hours && <span className="inline-flex items-center gap-1" data-testid="store-hours-today"><Clock className="w-3.5 h-3.5" />{__t("Hoy")}: {(store.hours[todayKey] || []).length ? store.hours[todayKey].map((r) => `${r.open}–${r.close}`).join(", ") : __t("cerrado")}</span>}
          {isRest && store.delivery_enabled && <span className="inline-flex items-center gap-1 text-emerald-600"><Bike className="w-3.5 h-3.5" />{__t("Domicilio")}{store.delivery_coverage ? `: ${store.delivery_coverage}` : ""}</span>}
        </div>
        {isRest && store.hours && (
          <details className="mt-2 text-xs"><summary className="cursor-pointer text-primary">{__t("Horario completo")}</summary>
            <ul className="mt-1 grid grid-cols-2 gap-x-4 text-muted-foreground">{Object.keys(DAY_LABELS).map((d) => <li key={d} className={d === todayKey ? "font-semibold text-foreground" : ""}>{__t(DAY_LABELS[d])}: {(store.hours[d] || []).length ? store.hours[d].map((r) => `${r.open}–${r.close}`).join(", ") : __t("cerrado")}</li>)}</ul>
          </details>
        )}
        {isRest && store.delivery_enabled && store.delivery_zones?.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5" data-testid="store-delivery-zones">{store.delivery_zones.map((z) => <span key={z.id} className="rounded-full bg-muted px-2.5 py-1 text-[11px]">{z.name} · {__t("envío")} ${z.fee}{z.min_order ? ` · ${__t("mín.")} $${z.min_order}` : ""}</span>)}</div>
        )}
        {store.external_links?.length > 0 && (
          <div className="mt-3" data-testid="store-external-links">
            <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide mb-1.5">{__t("Pedir también en")}</p>
            <div className="flex flex-wrap gap-2">{store.external_links.map((l, i) => <a key={i} href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold hover:bg-muted" data-testid={`store-ext-link-${i}`}><ExternalLink className="w-3.5 h-3.5" />{l.name}</a>)}</div>
          </div>
        )}
        {isRest && store.is_open === false && <div className="mt-3 rounded-xl bg-muted p-3 text-xs text-muted-foreground" data-testid="store-closed-notice">{__t("El restaurante está cerrado ahora: puedes ver el menú, pero no acepta pedidos hasta su próximo horario.")}</div>}

        {store.is_owner && (
          <div className="mt-4 flex flex-wrap gap-2">
            <Button size="sm" className="rounded-full" onClick={() => navigate(`/mall/new?store=${store.id}`)} data-testid="store-add-listing-btn"><Plus className="w-4 h-4 mr-1" />{isRest ? __t("Agregar plato") : __t("Publicar en esta tienda")}</Button>
            <Button size="sm" variant="outline" className="rounded-full" onClick={() => navigate(`/mall/store/${store.id}/edit#collections`)} data-testid="store-manage-collections-btn"><Layers className="w-4 h-4 mr-1" />{isRest ? __t("Secciones del menú") : __t("Colecciones")}</Button>
            {store.status === "pending_payment" && <span className="text-xs text-amber-600 self-center">{__t("Pago pendiente: solo tú la ves")}</span>}
          </div>
        )}

        {store.subcategories?.length > 0 && (
          <div className="flex gap-2 overflow-x-auto mt-5 pb-1" data-testid="store-subcategories">
            <button onClick={() => setSub(null)} className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap ${!sub ? "bg-primary text-white" : "bg-muted"}`}>{__t("Todo")}</button>
            {store.subcategories.map((s) => <button key={s} onClick={() => setSub(sub === s ? null : s)} className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap ${sub === s ? "bg-primary text-white" : "bg-muted"}`}>{s}</button>)}
          </div>
        )}

        <div className="mt-6 space-y-8">
          {store.groups.map((g) => { const items = filt(g.items); return items.length === 0 && sub ? null : (
            <section key={g.id} data-testid={`store-group-${g.id}`}>
              <div className="mb-3"><h2 className="text-base md:text-lg font-bold">{g.name}</h2>{g.description && <p className="text-xs text-muted-foreground">{g.description}</p>}{g.subcategories_used?.length > 0 && <p className="text-[11px] text-muted-foreground mt-0.5">{g.subcategories_used.join(" · ")}</p>}</div>
              {items.length === 0 ? <p className="text-sm text-muted-foreground">{__t("Sin publicaciones aún")}</p> : <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">{items.map(Card)}</div>}
            </section>
          ); })}
          {filt(store.ungrouped).length > 0 && (
            <section data-testid="store-ungrouped">
              {store.groups.length > 0 && <h2 className="text-base md:text-lg font-bold mb-3">{isRest ? __t("Otros platos") : __t("Más publicaciones")}</h2>}
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">{filt(store.ungrouped).map(Card)}</div>
            </section>
          )}
          {store.groups.length === 0 && store.ungrouped.length === 0 && <p className="text-center text-sm text-muted-foreground py-10">{__t("Esta tienda aún no tiene publicaciones.")}</p>}
        </div>
      </div>
    </div>
  );
}
