import React from "react";
import { BadgeCheck } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";

/** Insignia informativa «Tienda confirmada»: solo se pinta si la tienda fue aprobada por un admin de BRUNO. No cambia comisiones ni dinero. */
export const ConfirmedBadge = ({ store, size = "sm", className = "", light = false }) => {
  if (!store?.is_confirmed) return null;
  if (size === "icon") return <BadgeCheck className={`w-3.5 h-3.5 shrink-0 ${light ? "text-white" : "text-sky-500"} ${className}`} aria-label={__t("Tienda confirmada")} data-testid={`confirmed-badge-${store.id}`} />;
  const cls = size === "xs" ? "text-[9px] px-1.5 py-0.5 gap-0.5" : "text-[11px] px-2 py-0.5 gap-1";
  return (
    <span className={`inline-flex items-center rounded-full font-semibold shrink-0 ${light ? "bg-sky-500 text-white shadow-sm" : "bg-sky-500/15 text-sky-700 dark:text-sky-300"} ${cls} ${className}`} data-testid={`confirmed-badge-${store.id}`}>
      <BadgeCheck className={size === "xs" ? "w-3 h-3" : "w-3.5 h-3.5"} />{__t("Tienda confirmada")}
    </span>
  );
};

export default ConfirmedBadge;
