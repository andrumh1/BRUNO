/* Encabezado de tienda pintado por el MOTOR DE TARJETAS BRUNO con la plantilla + acento elegidos por el dueño.
   Se usa idéntico en el perfil de la tienda y en el frente de su tarjeta: lo que se ve en la tarjeta es lo que se ve en el perfil. */
import React from "react";
import { MapPin, UtensilsCrossed, Users } from "lucide-react";
import { ensureCardFonts } from "@/lib/fonts";
import { CardBackground } from "@/components/cards/modules/CardBackground";
import { CardHeader } from "@/components/cards/modules/CardHeader";
import { bodyFont, depthShadow, rgba, spacingPx } from "@/lib/cardDesign";
import { t as __t } from "@/contexts/LanguageContext";
import { ConfirmedBadge } from "./ConfirmedBadge";
import { RatingBadge } from "./StoreReviews";
import { storeDesign, storeToCardData } from "./storeDesign";

export const StoreHeader = ({ store, compact = false, children, className = "", design: designProp, radius }) => {
  ensureCardFonts();
  const [narrow, setNarrow] = React.useState(() => typeof window === "undefined" || window.innerWidth < 768);
  React.useEffect(() => { const mq = window.matchMedia("(max-width: 767px)"); const fn = () => setNarrow(mq.matches); fn(); mq.addEventListener("change", fn); return () => mq.removeEventListener("change", fn); }, []);
  const design = React.useMemo(() => {
    const d = designProp || storeDesign(store);
    if (!compact) return d;
    return { ...d, layout: { ...d.layout, header: "classic" }, banner: { ...d.banner, height: "sm" }, avatar: { ...d.avatar, size: Math.min(d.avatar.size, 64) }, typography: { ...d.typography, titleSize: 1 }, hero: { ...d.hero, height: "sm" } };
  }, [designProp, store, compact]);
  const data = storeToCardData(store);
  const pad = compact ? Math.min(spacingPx(design), 16) : spacingPx(design);
  const t = design.colors.text;
  const meta = [store?.location, store?.kind === "restaurant" && store?.cuisine ? `${__t("cocina")} ${store.cuisine}` : null].filter(Boolean);
  return (
    <div className={`relative overflow-hidden flex flex-col ${className}`} style={{ borderRadius: radius ?? design.layout.radius, color: t, fontFamily: bodyFont(design), boxShadow: compact ? "none" : depthShadow(design), border: `1px solid ${rgba(t, 0.08)}` }} data-testid="store-header" data-preset={design.preset}>
      <CardBackground design={design} data={data} />
      <div className="relative flex-1 flex flex-col">
        <CardHeader data={data} design={design} pad={pad} narrow={compact || narrow} />
        <div style={{ paddingLeft: pad, paddingRight: pad, paddingBottom: pad, paddingTop: pad * 0.6 }} className="flex flex-col gap-2 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]" style={{ color: rgba(t, 0.85) }}>
            <ConfirmedBadge store={store} size="xs" light />
            {compact && <RatingBadge store={store} />}
            {store?.is_open !== null && store?.is_open !== undefined && <span className={`rounded-full px-2 py-0.5 font-bold text-[10px] ${store.is_open ? "bg-emerald-500 text-white" : "bg-black/70 text-white"}`} data-testid="store-open-status">{store.is_open ? __t("ABIERTO") : __t("CERRADO")}</span>}
            {meta.length > 0 && <span className="inline-flex items-center gap-1 min-w-0">{store?.kind === "restaurant" ? <UtensilsCrossed className="w-3 h-3 shrink-0" /> : <MapPin className="w-3 h-3 shrink-0" />}<span className="truncate">{meta.join(" · ")}</span></span>}
            {!compact && store?.followers_count > 0 && <span className="inline-flex items-center gap-1"><Users className="w-3 h-3" />{store.followers_count}</span>}
          </div>
          {children}
        </div>
      </div>
    </div>
  );
};

export default StoreHeader;
