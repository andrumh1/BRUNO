/* eslint-disable react-hooks/exhaustive-deps */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { Users, Lock, Globe, ChevronRight } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export function GroupCard({ g, compact = false }) {
  const status = g.my_status;
  return (
    <Link to={`/g/${g.id}`} className={`flex items-center gap-3 rounded-2xl border border-border/60 bg-card/70 hover:bg-card transition-colors ${compact ? "p-2 pr-3" : "p-3"}`} data-testid={`group-card-${g.id}`}>
      <div className={`${compact ? "w-10 h-10" : "w-12 h-12"} rounded-xl overflow-hidden bg-primary/10 grid place-items-center shrink-0`}>
        {g.cover_url ? <img src={g.cover_url} alt="" className="w-full h-full object-cover" /> : <Users className="w-5 h-5 text-primary" />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold truncate">{g.name}</p>
        <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
          {g.join_mode === "approval" ? <Lock className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
          {g.members_count} {__t("miembros")} · {g.posts_count} {__t("publicaciones")}
          {status === "active" && g.my_role !== "owner" && <span className="text-primary font-semibold">· {__t("Miembro")}</span>}
          {g.my_role === "owner" && <span className="text-primary font-semibold">· {__t("Tu grupo")}</span>}
          {status === "pending" && <span className="text-amber-600 font-semibold">· {__t("Solicitud enviada")}</span>}
        </p>
      </div>
      <ChevronRight className="w-4 h-4 text-muted-foreground" />
    </Link>
  );
}

/** Grupos públicos de un creador (en su perfil). */
export function GroupsStrip({ userId, className = "" }) {
  const { token } = useAuth();
  const [items, setItems] = useState(null);
  useEffect(() => {
    if (!userId) return;
    axios.get(`${API}/groups/by/${userId}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} }).then((r) => setItems(r.data.items || [])).catch(() => setItems([]));
  }, [userId, token]);
  if (!items || !items.length) return null;
  return (
    <div className={`space-y-2 ${className}`} data-testid="groups-strip">
      <div className="flex items-center gap-2"><Users className="w-4 h-4 text-primary" /><span className="text-xs font-semibold">{__t("Grupos del creador")}</span></div>
      {items.slice(0, 3).map((g) => <GroupCard key={g.id} g={g} compact />)}
    </div>
  );
}

export default GroupsStrip;
