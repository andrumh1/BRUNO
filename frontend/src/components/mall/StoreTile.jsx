import React from "react";
import { useNavigate } from "react-router-dom";
import { Store, MapPin, UtensilsCrossed, Wrench, KeyRound, Bike } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";

const KIND_ICON = { restaurant: UtensilsCrossed, services: Wrench, rentals: KeyRound };

/** Ficha de tienda para el directorio (centro comercial): logo, nombre, tipo, ubicación y, en restaurantes, cocina + ABIERTO/CERRADO. */
export const StoreTile = ({ store, compact = false }) => {
  const navigate = useNavigate();
  const Icon = KIND_ICON[store.kind] || Store;
  const isRest = store.kind === "restaurant";
  return (
    <button onClick={() => navigate(`/mall/store/${store.id}`)} className={`text-left rounded-2xl border bg-card hover:shadow-lg transition-shadow overflow-hidden ${compact ? "w-40 shrink-0" : "w-full"}`} data-testid={`store-tile-${store.id}`}>
      <div className="h-16 bg-muted relative">
        {store.banner_url ? <img src={store.banner_url} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full" style={{ background: "linear-gradient(120deg, #FF6A00, #ffb37a)" }} />}
        <div className="absolute -bottom-5 left-3 w-11 h-11 rounded-full border-2 border-background bg-background overflow-hidden grid place-items-center">
          {store.logo_url ? <img src={store.logo_url} alt="" className="w-full h-full object-cover" /> : <Icon className="w-5 h-5 text-primary" />}
        </div>
        {isRest && store.is_open !== null && store.is_open !== undefined && (
          <span className={`absolute top-2 right-2 rounded-full px-2 py-0.5 text-[10px] font-bold ${store.is_open ? "bg-emerald-500 text-white" : "bg-black/70 text-white"}`} data-testid={`store-open-${store.id}`}>{store.is_open ? __t("ABIERTO") : __t("CERRADO")}</span>
        )}
      </div>
      <div className="pt-6 px-3 pb-3">
        <p className="font-bold text-sm truncate">{store.name}</p>
        <p className="text-[11px] text-muted-foreground truncate">{isRest && store.cuisine ? `${__t("Cocina")} ${store.cuisine}` : store.kind_label}{store.listings_count ? ` · ${store.listings_count} ${isRest ? __t("platos") : __t("publicaciones")}` : ""}</p>
        <div className="flex items-center gap-2 mt-1 text-[11px] text-muted-foreground min-w-0">
          {store.location && <span className="inline-flex items-center gap-0.5 min-w-0"><MapPin className="w-3 h-3 shrink-0" /><span className="truncate">{store.location}</span></span>}
          {isRest && store.delivery_enabled && <span className="inline-flex items-center gap-0.5 text-emerald-600 shrink-0"><Bike className="w-3 h-3" />{__t("Domicilio")}</span>}
        </div>
      </div>
    </button>
  );
};

export default StoreTile;
