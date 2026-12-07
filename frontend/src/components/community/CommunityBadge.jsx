import React from "react";
import { Sparkles, ShieldCheck, Flame, Star, BadgeCheck } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";

export const BADGE_META = {
  founder: { label: __t("Fundador"), hint: __t("Entre los primeros 100 seguidores"), Icon: Sparkles, cls: "bg-amber-500/15 text-amber-700 dark:text-amber-300" },
  loyal: { label: __t("Fiel"), hint: __t("Más de 30 días siguiendo"), Icon: ShieldCheck, cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
  topfan: { label: __t("Top fan"), hint: __t("Top 3 en interacciones del mes"), Icon: Flame, cls: "bg-rose-500/15 text-rose-600 dark:text-rose-300" },
  close_friend: { label: __t("Cercano"), hint: __t("Amigo cercano del creador"), Icon: Star, cls: "bg-primary/15 text-primary" },
  my_close_friend: { label: __t("Tu cercano"), hint: __t("Está en tus amigos cercanos"), Icon: Star, cls: "bg-primary/10 text-primary" },
  owner: { label: __t("Autor"), hint: __t("Autor del contenido"), Icon: BadgeCheck, cls: "bg-foreground/[0.08] text-foreground" },
};

export function CommunityBadges({ badges = [], owner = false, size = "xs", max = 3, testid = "community-badges" }) {
  const list = [...(owner ? ["owner"] : []), ...badges.filter((b) => BADGE_META[b] && b !== "owner")].slice(0, max);
  if (!list.length) return null;
  const sz = size === "sm" ? "h-6 px-2 text-[11px] gap-1" : "h-[18px] px-1.5 text-[10px] gap-0.5";
  const ic = size === "sm" ? "w-3.5 h-3.5" : "w-2.5 h-2.5";
  return (
    <span className="inline-flex items-center gap-1 flex-wrap align-middle" data-testid={testid}>
      {list.map((b) => { const m = BADGE_META[b]; return (
        <span key={b} title={m.hint} className={`inline-flex items-center rounded-full font-semibold leading-none ${sz} ${m.cls}`} data-testid={`${testid}-${b}`}>
          <m.Icon className={ic} /> {m.label}
        </span>
      ); })}
    </span>
  );
}

export default CommunityBadges;
