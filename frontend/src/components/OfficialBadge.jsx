import React from "react";
import { BadgeCheck } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";

/** Insignia «Oficial» de la cuenta @bruno. `compact` = solo el icono (listas y tarjetas pequeñas). */
export const OfficialBadge = ({ show, compact = false, className = "" }) => {
  if (!show) return null;
  if (compact) {
    return <BadgeCheck className={`inline-block w-4 h-4 shrink-0 text-sky-500 ${className}`} fill="currentColor" stroke="white" title={__t("Cuenta oficial de BRUNO")} data-testid="official-badge" />;
  }
  return (
    <span className={`inline-flex items-center gap-1 rounded-full bg-sky-500 text-white text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 shrink-0 ${className}`} title={__t("Cuenta oficial de BRUNO")} data-testid="official-badge">
      <BadgeCheck className="w-3 h-3" />
      {__t("Oficial")}
    </span>
  );
};

export default OfficialBadge;
