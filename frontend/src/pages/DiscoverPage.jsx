/* «Descubrir» (Ver todas): lista completa de personas sugeridas por el algoritmo, con Seguir / Eliminar, para seguir rápido y crecer en seguidores. */
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { ArrowLeft, UserPlus, UserCheck, SlidersHorizontal } from "lucide-react";
import BrunoLoader from "@/components/bruno/BrunoLoader";
import { useAuth } from "@/contexts/AuthContext";
import { t as __t } from "@/contexts/LanguageContext";
import { useFollow } from "@/components/discover/FeedShelves";

const API = process.env.REACT_APP_BACKEND_URL + "/api";
const fmt = (n) => { n = Number(n || 0); return n >= 1e6 ? `${(n / 1e6).toFixed(1)} M` : n >= 1e3 ? `${(n / 1e3).toFixed(1).replace(/\.0$/, "")} mil` : String(n); };

export default function DiscoverPage() {
  const navigate = useNavigate();
  const { token } = useAuth();
  const [people, setPeople] = useState(null);
  const { following, toggle } = useFollow();
  const H = { headers: { Authorization: `Bearer ${token}` } };
  useEffect(() => { axios.get(`${API}/discover/people`, { ...H, params: { limit: 60 } }).then((r) => setPeople(r.data.people || [])).catch(() => setPeople([])); }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  const remove = (id) => { setPeople((p) => p.filter((x) => x.id !== id)); axios.post(`${API}/discover/dismiss`, { kind: "people", item_id: id }, H).catch(() => {}); };
  if (!people) return <BrunoLoader />;
  return (
    <div className="min-h-screen bg-background pb-28" data-testid="discover-page">
      <div className="sticky top-0 z-20 bg-[#FBF6F0]/90 dark:bg-[#1C1917]/90 backdrop-blur border-b" style={{ paddingTop: "var(--safe-top, 0px)" }}>
        <div className="max-w-2xl mx-auto h-14 px-2 flex items-center gap-2">
          <button type="button" onClick={() => navigate(-1)} className="w-10 h-10 grid place-items-center rounded-full hover:bg-muted" aria-label={__t("Volver")}><ArrowLeft className="w-5 h-5" /></button>
          <h1 className="flex-1 text-center font-extrabold text-lg">{__t("Descubrir")}</h1>
          <button type="button" onClick={() => window.dispatchEvent(new CustomEvent("bruno:open-algorithm"))} className="w-10 h-10 grid place-items-center rounded-full hover:bg-muted" aria-label={__t("Tu algoritmo")} data-testid="discover-algorithm"><SlidersHorizontal className="w-5 h-5" /></button>
        </div>
      </div>
      <div className="max-w-2xl mx-auto px-3 pt-2">
        {people.length === 0 && <p className="text-center text-sm text-muted-foreground py-16">{__t("Por ahora no hay más sugerencias. Vuelve pronto: el algoritmo aprende de lo que ves y te gusta.")}</p>}
        {people.map((p) => (
          <div key={p.id} className="flex items-start gap-3 py-3 border-b border-border/50 min-w-0" data-testid={`discover-person-${p.id}`}>
            <button type="button" onClick={() => navigate(`/profile/${p.id}`)} className="w-16 h-16 rounded-full overflow-hidden bg-muted shrink-0 grid place-items-center font-bold text-xl">{p.avatar ? <img src={p.avatar} alt="" className="w-full h-full object-cover" /> : (p.name || "?")[0]}</button>
            <div className="min-w-0 flex-1">
              <button type="button" onClick={() => navigate(`/profile/${p.id}`)} className="font-bold truncate block max-w-full text-left">{p.name}</button>
              <div className="text-xs text-muted-foreground flex items-center gap-1 min-w-0">
                {p.mutual?.length > 0 && <span className="flex -space-x-2 shrink-0">{p.mutual.slice(0, 2).map((m) => <span key={m.id} className="w-5 h-5 rounded-full overflow-hidden bg-muted ring-2 ring-background grid place-items-center text-[9px] font-bold">{m.avatar ? <img src={m.avatar} alt="" className="w-full h-full object-cover" /> : (m.name || "?")[0]}</span>)}</span>}
                <span className="truncate">{p.follows_you ? __t("Te sigue") : p.mutual?.length ? `${p.mutual.map((m) => m.name.split(" ")[0]).join(", ")} ${__t("y otros lo siguen")}` : `${fmt(p.followers_count)} ${__t("personas siguen esto")}`}</span>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button type="button" onClick={() => toggle(p.id)} className={`h-9 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-1.5 ${following[p.id] ? "bg-muted" : "bg-[#FF7000] text-white"}`} data-testid={`discover-follow-${p.id}`}>{following[p.id] ? <><UserCheck className="w-4 h-4" />{__t("Siguiendo")}</> : <><UserPlus className="w-4 h-4" />{p.follows_you ? __t("Seguir también") : __t("Seguir")}</>}</button>
                <button type="button" onClick={() => remove(p.id)} className="h-9 rounded-xl text-sm font-semibold bg-muted" data-testid={`discover-remove-${p.id}`}>{__t("Eliminar")}</button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
