import React from "react";
import { HiveLogo } from "@/components/hive/HiveLogo";
import { openHiveApp } from "@/lib/hive";
import { useHiveUnread } from "@/hooks/useHiveUnread";
import { t as __t } from "@/contexts/LanguageContext";

// Acceso directo a HIVE dentro del chat (lista de chats y ventana flotante) con el contador de respuestas desde HIVE sin leer.
export const HiveChatShortcut = ({ token, compact = false, testId = "chat-list-open-hive" }) => {
  const unread = useHiveUnread(token);
  return (
    <button
      type="button"
      onClick={() => openHiveApp()}
      className={`relative shrink-0 rounded-full flex items-center gap-1.5 bg-[#F4B701]/15 hover:bg-[#F4B701]/25 border border-[#F4B701]/40 backdrop-blur-md font-semibold text-foreground transition-[background-color,transform] duration-200 active:scale-95 ${compact ? "h-7 pl-1 pr-2 text-[10px]" : "h-10 pl-1.5 pr-3 text-xs"}`}
      title={__t("Abrir HIVE")}
      aria-label={__t("Abrir HIVE")}
      data-testid={testId}
    >
      <HiveLogo className={compact ? "w-5 h-5" : "w-7 h-7"} /> HIVE
      {unread > 0 && (
        <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#F4B701] text-[#2a2a2a] text-[9px] leading-none font-bold flex items-center justify-center shadow-[0_0_0_1.5px_rgba(255,255,255,0.9)] dark:shadow-[0_0_0_1.5px_rgba(0,0,0,0.6)]" title={__t("Respuestas nuevas desde HIVE")} data-testid={`${testId}-badge`}>{unread > 99 ? "99+" : unread}</span>
      )}
    </button>
  );
};
