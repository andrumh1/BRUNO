import React from "react";
import { useNavigate } from "react-router-dom";
import { Store, MapPin, UtensilsCrossed, Wrench, KeyRound, Bike } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";
import { ConfirmedBadge } from "./ConfirmedBadge";
import { RatingBadge } from "./StoreReviews";
import { STORE_KIND_LABELS } from "./mallCatalog";
import { MallLocationBadge } from "./MallBuilding";

const KIND_ICON = { restaurant: UtensilsCrossed, services: Wrench, rentals: KeyRound };

/** Ficha de tienda para el directorio (centro comercial): portada con el acento de su plantilla, logo, nombre, @, insignia, tipo y ubicación; en restaurantes cocina + ABIERTO/CERRADO. */
export const StoreTile = ({ store, compact = false }) => {
  const navigate = useNavigate();
  const Icon = KIND_ICON[store.kind] || Store;
  const isRest = store.kind === "restaurant";
  const accent = store.design?.accent || "#FF6A00";
  const kindLabel = store.kind_label && store.kind_label !== store.kind ? store.kind_label : (STORE_KIND_LABELS[store.kind] || __t("Tienda"));
  return (
    <button onClick={() => navigate(`/mall/store/${store.id}`)} className={`text-left rounded-2xl border border-white/30 bg-card/70 backdrop-blur-md hover:shadow-lg hover:-translate-y-0.5 transition-all overflow-hidden ${compact ? "w-44 shrink-0" : "w-full"}`} data-testid={`store-tile-${store.id}`}>
      <div className="h-16 bg-muted relative">
        {store.banner_url ? <img src={store.banner_url} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full" style={{ background: `linear-gradient(120deg, ${accent}, ${accent}99)` }} />}
        <div className="absolute -bottom-5 left-3 w-11 h-11 rounded-full border-2 border-background bg-background overflow-hidden grid place-items-center shadow">
          {store.logo_url ? <img src={store.logo_url} alt="" className="w-full h-full object-cover" /> : <Icon className="w-5 h-5" style={{ color: accent }} />}
        </div>
        {store.is_open !== null && store.is_open !== undefined && (
          <span className={`absolute top-2 right-2 rounded-full px-2 py-0.5 text-[10px] font-bold ${store.is_open ? "bg-emerald-500 text-white" : "bg-black/70 text-white"}`} data-testid={`store-open-${store.id}`}>{store.is_open ? __t("ABIERTO") : __t("CERRADO")}</span>
        )}
      </div>
      <div className="pt-6 px-3 pb-3">
        <p className="font-bold text-sm flex items-center gap-1 min-w-0"><span className="truncate min-w-0">{store.name}</span><ConfirmedBadge store={store} size="icon" /><RatingBadge store={store} /></p>
        <p className="text-[11px] text-muted-foreground truncate">@{store.handle || store.slug}{isRest && store.cuisine ? ` · ${store.cuisine}` : ` · ${kindLabel}`}</p>
        <MallLocationBadge store={store} className="mt-1 max-w-full truncate" />
        <div className="flex items-center gap-2 mt-1 text-[11px] text-muted-foreground min-w-0">
          {store.listings_count ? <span className="shrink-0">{store.listings_count} {isRest ? (store.listings_count === 1 ? __t("plato") : __t("platos")) : (store.listings_count === 1 ? __t("publicación") : __t("publicaciones"))}</span> : null}
          {store.location && <span className="inline-flex items-center gap-0.5 min-w-0"><MapPin className="w-3 h-3 shrink-0" /><span className="truncate">{store.location}</span></span>}
          {isRest && store.delivery_enabled && <span className="inline-flex items-center gap-0.5 text-emerald-600 shrink-0"><Bike className="w-3 h-3" />{__t("Domicilio")}</span>}
        </div>
      </div>
    </button>
  );
};

export default StoreTile;
