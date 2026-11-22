import React from "react";
import { Trophy } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";

const STYLE = {
  1: "bg-amber-400 text-amber-950",
  2: "bg-slate-300 text-slate-900",
  3: "bg-orange-300 text-orange-950",
};

/** Insignia del ranking semanal Octo (top 3 de la semana anterior, visible la semana siguiente). */
export const RankingBadge = ({ badge, compact = false, className = "" }) => {
  if (!badge || !badge.rank) return null;
  const title = `${__t("Top")} ${badge.rank} ${__t("del ranking semanal Octo")} (${badge.week})`;
  const cls = STYLE[badge.rank] || STYLE[3];
  if (compact) {
    return (
      <span className={`inline-flex items-center justify-center w-4 h-4 rounded-full shrink-0 ${cls} ${className}`} title={title} data-testid="ranking-badge">
        <Trophy className="w-2.5 h-2.5" />
      </span>
    );
  }
  return (
    <span className={`inline-flex items-center gap-1 rounded-full text-[10px] font-bold px-2 py-0.5 shrink-0 ${cls} ${className}`} title={title} data-testid="ranking-badge">
      <Trophy className="w-3 h-3" />#{badge.rank} {__t("semanal")}
    </span>
  );
};

export default RankingBadge;
