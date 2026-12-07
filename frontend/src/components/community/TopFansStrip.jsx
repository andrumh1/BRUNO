/* eslint-disable react-hooks/exhaustive-deps */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { Flame, User } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { CommunityBadges } from "./CommunityBadge";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const MEDAL = ["bg-amber-400 text-amber-950", "bg-zinc-300 text-zinc-800", "bg-orange-300 text-orange-900"];

/** «Top fans de la semana»: top 3 seguidores por interacciones en 7 días. Visible para cualquiera que visite el perfil. */
export function TopFansStrip({ userId, className = "" }) {
  const { token } = useAuth();
  const [data, setData] = useState(null);
  useEffect(() => {
    if (!userId) return;
    axios.get(`${API}/community/top-fans/${userId}`, { params: { window: "week" }, headers: token ? { Authorization: `Bearer ${token}` } : {} }).then((r) => setData(r.data)).catch(() => setData({ fans: [] }));
  }, [userId, token]);
  if (!data || !data.fans?.length) return null;
  return (
    <div className={`rounded-2xl border border-border/60 bg-card/60 px-3 py-2.5 ${className}`} data-testid="top-fans-strip">
      <div className="flex items-center gap-2 mb-2">
        <Flame className="w-4 h-4 text-rose-500" />
        <span className="text-xs font-semibold">{__t("Top fans de la semana")}</span>
        <span className="text-[10px] text-muted-foreground ml-auto">{__t("últimos 7 días")}</span>
      </div>
      <div className="flex gap-2 overflow-x-auto no-scrollbar">
        {data.fans.map((f) => (
          <Link key={f.user_id} to={`/profile/${f.user_id}`} className="flex items-center gap-2 rounded-full bg-foreground/[0.05] pl-1 pr-3 h-10 shrink-0 hover:bg-foreground/[0.09] transition-colors" data-testid={`top-fan-${f.rank}`}>
            <span className="relative">
              <span className="w-8 h-8 rounded-full overflow-hidden bg-muted grid place-items-center block">{f.user?.avatar_url ? <img src={f.user.avatar_url} alt="" className="w-full h-full object-cover" /> : <User className="w-4 h-4 text-muted-foreground" />}</span>
              <span className={`absolute -top-1 -left-1 w-4 h-4 rounded-full text-[9px] font-black grid place-items-center ${MEDAL[f.rank - 1] || MEDAL[2]}`}>{f.rank}</span>
            </span>
            <span className="leading-tight">
              <span className="block text-xs font-semibold max-w-[110px] truncate">{f.user?.name || f.user?.username || "Fan"}</span>
              <span className="block text-[10px] text-muted-foreground">{f.score} {__t("pts")}</span>
            </span>
            <CommunityBadges badges={f.badges?.filter((b) => b !== "topfan")} max={1} testid={`top-fan-badges-${f.rank}`} />
          </Link>
        ))}
      </div>
    </div>
  );
}

export default TopFansStrip;
