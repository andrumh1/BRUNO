import React from "react";
import { ArrowUpRight } from "lucide-react";
import { HiveLogo } from "@/components/hive/HiveLogo";
import { openHiveApp } from "@/lib/hive";
import { triggerHaptic } from "@/native/nativeApis";
import { t as __t } from "@/contexts/LanguageContext";

// Tarjeta «Abrir HIVE» del perfil: cristal BRUNO + logo oficial. Abre HIVE con la sesión iniciada vía SSO de BRUNO.
export const HiveQuickCard = ({ className = "", variant }) => variant === "icon" ? (
  <button type="button" onClick={() => { triggerHaptic("light"); openHiveApp(); }} className={`inline-flex items-center justify-center w-10 h-10 rounded-full border border-[#F4B701]/50 bg-[#F4B701]/10 shrink-0 ${className}`} title={__t("Abrir HIVE")} aria-label={__t("Abrir HIVE")} data-testid="profile-open-hive-btn">
    <HiveLogo className="w-7 h-7" />
  </button>
) : (
  <button
    type="button"
    onClick={() => { triggerHaptic("light"); openHiveApp(); }}
    className={`group w-full flex items-center gap-3 px-3.5 py-3 rounded-2xl text-left bg-[#F4B701]/10 dark:bg-[#F4B701]/[0.08] border border-[#F4B701]/40 backdrop-blur-xl shadow-[0_8px_24px_-14px_rgba(244,183,1,0.6)] transition-[transform,box-shadow,background-color] duration-200 hover:bg-[#F4B701]/15 hover:shadow-[0_12px_28px_-14px_rgba(244,183,1,0.8)] active:scale-[0.99] ${className}`}
    aria-label={__t("Abrir HIVE")}
    data-testid="profile-open-hive-card"
  >
    <span className="shrink-0 w-12 h-12 rounded-2xl bg-white/70 dark:bg-white/10 border border-white/60 dark:border-white/10 flex items-center justify-center shadow-inner">
      <HiveLogo large className="w-10 h-10 drop-shadow-[0_3px_6px_rgba(244,183,1,0.35)]" />
    </span>
    <span className="flex-1 min-w-0">
      <span className="block text-sm font-semibold leading-tight">HIVE</span>
      <span className="block text-xs text-muted-foreground truncate">{__t("Tus chats de BRUNO, también en HIVE · entras con tu sesión")}</span>
    </span>
    <span className="shrink-0 inline-flex items-center gap-1 h-8 px-3 rounded-full text-xs font-semibold text-[#3f3f3f] bg-[#F4B701] group-hover:bg-[#ffc81a] transition-colors" data-testid="profile-open-hive-btn">
      {__t("Abrir HIVE")} <ArrowUpRight className="w-3.5 h-3.5" />
    </span>
  </button>
);
