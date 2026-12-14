import React, { useEffect, useState } from "react";
import axios from "axios";
import { HiveLogo } from "@/components/hive/HiveLogo";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
let cache = null;

// Estado del puente BRUNO ↔ HIVE en la lista de chats: sincronizados en ambos sentidos, o abrir en HIVE con tu sesión.
export const HiveSyncChip = () => {
  const [st, setSt] = useState(cache);
  useEffect(() => { if (cache) return; axios.get(`${API}/ovc/hive/status`).then((r) => { cache = r.data; setSt(r.data); }).catch(() => {}); }, []);
  if (!st) return null;
  const on = st.chat_sync_enabled && st.relay_enabled !== false;
  return (
    <span className={`mt-0.5 inline-flex items-center gap-1 text-[10px] font-semibold ${on ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"}`} data-testid="hive-sync-chip" data-on={on ? "1" : "0"}>
      <HiveLogo className="w-3 h-3" />{on ? __t("Sincronizado con HIVE") : __t("Se abre en HIVE con tu sesión")}
    </span>
  );
};
