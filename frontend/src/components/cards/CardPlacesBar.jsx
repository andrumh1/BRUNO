/* Atajos de una B-Card hacia el B-Mall y el B-Map.
   - B-Mall: si el dueño tiene su tienda o negocio en el B-Mall, se abre directo dentro de la tienda (3D). Cualquiera puede
     entrar a mirar con un avatar general; solo para comprar se pide crear el perfil o iniciar sesión.
   - B-Map: abre el mapa de BRUNO en el punto de la tarjeta (o de su tienda). */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { Store, MapPin, ChevronRight } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";

const API = process.env.REACT_APP_BACKEND_URL + "/api";

export default function CardPlacesBar({ cardId, card }) {
  const navigate = useNavigate();
  const [links, setLinks] = useState(null);
  useEffect(() => {
    if (!cardId || card?.is_example) { setLinks(null); return; }
    axios.get(`${API}/mall/by-card/${cardId}`).then((r) => setLinks(r.data)).catch(() => setLinks(null));
  }, [cardId, card?.is_example]);
  const store = links?.store;
  const pt = links?.map || (card?.location?.lat != null ? { lat: card.location.lat, lng: card.location.lng } : null);
  if (!store && !pt) return null;
  return (
    <div className={`mt-4 grid gap-2.5 ${store && pt ? "grid-cols-2" : "grid-cols-1"}`} data-testid="card-places-bar">
      {store && (
        <button type="button" onClick={() => navigate(`/mall?view=3d&store=${encodeURIComponent(store.id)}&enter=1`)}
          className="group relative overflow-hidden rounded-2xl p-3 text-left text-white bg-gradient-to-br from-[#FF7000] to-[#C2410C] shadow-lg active:scale-[.98] transition-transform" data-testid="card-open-bmall">
          <span className="absolute -right-6 -top-6 w-20 h-20 rounded-full bg-white/15" aria-hidden />
          <span className="flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-xl bg-white/20 grid place-items-center overflow-hidden shrink-0">
              {store.logo_url ? <img src={store.logo_url} alt="" className="w-full h-full object-cover" /> : <Store className="w-5 h-5" />}
            </span>
            <span className="min-w-0 flex-1">
              <b className="block text-[13px] leading-tight">B-Mall</b>
              <span className="block text-[11.5px] opacity-90 truncate">{__t("Entrar a")} {store.name}</span>
            </span>
            <ChevronRight className="w-4 h-4 opacity-80 shrink-0" />
          </span>
        </button>
      )}
      {pt && (
        <button type="button" onClick={() => navigate(`/map?lat=${pt.lat}&lng=${pt.lng}`)}
          className="group relative overflow-hidden rounded-2xl p-3 text-left bg-[#1C1C1C] text-white border border-white/10 shadow-lg active:scale-[.98] transition-transform" data-testid="card-open-bmap">
          <span className="absolute -right-6 -top-6 w-20 h-20 rounded-full bg-[#FF7000]/25" aria-hidden />
          <span className="flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-xl bg-[#FF7000] grid place-items-center shrink-0"><MapPin className="w-5 h-5" /></span>
            <span className="min-w-0 flex-1">
              <b className="block text-[13px] leading-tight">B-Map</b>
              <span className="block text-[11.5px] opacity-80 truncate">{__t("Ver en el mapa")}</span>
            </span>
            <ChevronRight className="w-4 h-4 opacity-80 shrink-0" />
          </span>
        </button>
      )}
    </div>
  );
}
