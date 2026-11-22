import React, { useEffect, useState } from "react";
import axios from "axios";
import { Trophy } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { t as __t } from "@/contexts/LanguageContext";

const API = process.env.REACT_APP_BACKEND_URL + "/api";
const TONE = { 1: "bg-amber-400 text-amber-950", 2: "bg-slate-300 text-slate-900", 3: "bg-orange-300 text-orange-950" };
const fmt = (n) => String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");

/** Línea de progreso: puestos semanales anteriores del ranking Octo (pública en el perfil). */
export const RankingHistoryStrip = ({ userId, className = "" }) => {
  const { token } = useAuth();
  const [items, setItems] = useState(null);
  useEffect(() => {
    if (!userId || !token) return;
    let alive = true;
    axios.get(`${API}/octo/ranking/history/${userId}`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => { if (alive) setItems(r.data.items || []); })
      .catch(() => { if (alive) setItems([]); });
    return () => { alive = false; };
  }, [userId, token]);
  if (!items || items.length === 0) return null;
  const best = Math.min(...items.map((i) => i.rank));
  return (
    <div className={`mt-3 rounded-2xl border bg-muted/30 px-3 py-2.5 ${className}`} data-testid="ranking-history">
      <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground mb-1.5">
        <Trophy className="w-3.5 h-3.5 text-amber-500" />
        <span className="font-semibold text-foreground">{__t("Puestos semanales")}</span>
        <span>· {__t("mejor")} #{best} · {items.length} {items.length === 1 ? __t("semana") : __t("semanas")}</span>
      </div>
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1">
        {[...items].reverse().map((it) => (
          <div key={it.week} className="shrink-0 rounded-xl bg-background border px-2 py-1 text-center min-w-[64px]" title={`${fmt(it.score)} Octo · ${it.participants} ${__t("creadores")}`} data-testid={`ranking-history-${it.week}`}>
            <p className="text-[9px] text-muted-foreground leading-none">{it.week.replace(/^\d{4}-/, "")}</p>
            <p className={`mt-0.5 text-xs font-extrabold leading-none inline-block rounded-full px-1.5 py-0.5 ${TONE[it.rank] || ""}`}>#{it.rank}</p>
          </div>
        ))}
      </div>
    </div>
  );
};

export default RankingHistoryStrip;
