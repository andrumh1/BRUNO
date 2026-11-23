/* Conexión tarjeta de NEGOCIO → tienda en el MALL: si el dueño de la tarjeta tiene tiendas activas, un botón lleva a su tienda (1 toque). */
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { Store, ChevronRight, UtensilsCrossed } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";
import { ConfirmedBadge } from "./ConfirmedBadge";

const API = process.env.REACT_APP_BACKEND_URL + "/api";

export const CardStoreLink = ({ userId, preferredStoreId = null, className = "" }) => {
  const navigate = useNavigate();
  const [all, setAll] = useState([]);
  useEffect(() => { if (!userId) return; axios.get(`${API}/mall/users/${userId}/stores`).then((r) => setAll(r.data.stores || [])).catch(() => setAll([])); }, [userId]);
  const linked = preferredStoreId ? all.filter((s) => s.id === preferredStoreId) : [];
  const stores = linked.length ? linked : all; // tarjeta con tienda vinculada → solo esa (1 toque); si no, todas las del dueño
  if (!stores.length) return null;
  return (
    <div className={`space-y-2 ${className}`} data-testid="card-store-links">
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground px-1">{stores.length > 1 ? __t("Sus tiendas en el MALL") : __t("Su tienda en el MALL")}</p>
      {stores.map((s) => (
        <button key={s.id} onClick={() => navigate(`/mall/store/${s.id}`)} className="w-full flex items-center gap-3 p-3 rounded-2xl border border-white/30 bg-card/70 backdrop-blur-md hover:shadow-lg transition-shadow text-left" data-testid={`card-store-link-${s.id}`}>
          <div className="w-11 h-11 rounded-xl overflow-hidden grid place-items-center shrink-0" style={{ backgroundColor: `${s.design?.accent || "#FF6A00"}22` }}>{s.logo_url ? <img src={s.logo_url} alt="" className="w-full h-full object-cover" /> : s.kind === "restaurant" ? <UtensilsCrossed className="w-5 h-5" style={{ color: s.design?.accent || "#FF6A00" }} /> : <Store className="w-5 h-5" style={{ color: s.design?.accent || "#FF6A00" }} />}</div>
          <div className="flex-1 min-w-0"><p className="font-semibold text-sm flex items-center gap-1.5 min-w-0"><span className="truncate min-w-0">{s.name}</span><ConfirmedBadge store={s} size="icon" /></p><p className="text-xs text-muted-foreground truncate">@{s.handle} · {__t(s.kind_label)}{s.listings_count ? ` · ${s.listings_count} ${s.kind === "restaurant" ? __t("platos") : __t("publicaciones")}` : ""}</p></div>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary shrink-0">{__t("Ver tienda")}<ChevronRight className="w-4 h-4" /></span>
        </button>
      ))}
    </div>
  );
};

export default CardStoreLink;
