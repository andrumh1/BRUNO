/* eslint-disable react-hooks/exhaustive-deps */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { Star, Cake, Users } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { CommunityBadges, BADGE_META } from "./CommunityBadge";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

/** Franja de comunidad en el perfil de un creador: tus insignias con él, antigüedad (aviso de 1 año) y «Amigo cercano». */
export function CommunityPanel({ userId, isFollowing, refreshKey = 0 }) {
  const { token } = useAuth();
  const [info, setInfo] = useState(null);
  useEffect(() => {
    if (!userId) return;
    axios.get(`${API}/community/profile/${userId}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} }).then((r) => setInfo(r.data)).catch(() => setInfo(null));
  }, [userId, token, isFollowing, refreshKey]);
  if (!info || !token) return null;
  const badges = Array.isArray(info.viewer_badges) ? info.viewer_badges : [];
  const rel = info.relationship || {};
  const yearsI = rel.i_follow?.years || 0;
  const yearsMe = rel.follows_me?.years || 0;
  const toggleClose = async () => {
    try {
      const r = await axios.post(`${API}/community/close-friends`, { user_id: userId, on: !info.in_my_close_friends }, { headers: { Authorization: `Bearer ${token}` } });
      setInfo((i) => ({ ...i, in_my_close_friends: r.data.close_friend }));
      brunoToast.success(r.data.close_friend ? __t("Añadido a tus amigos cercanos") : __t("Quitado de tus amigos cercanos"));
    } catch (e) { brunoToast.error(e?.response?.data?.detail || __t("No se pudo actualizar")); }
  };
  const show = isFollowing || badges.length || info.i_am_close_friend || yearsMe || info.in_my_close_friends;
  if (!show) return null;
  return (
    <div className="mb-3 rounded-2xl border border-border/60 bg-card/60 px-3 py-2.5 space-y-1.5" data-testid="community-panel">
      <div className="flex items-center gap-2 flex-wrap">
        <Users className="w-4 h-4 text-primary" />
        <span className="text-xs font-semibold">{__t("Tu lugar en esta comunidad")}</span>
        <CommunityBadges badges={badges} size="sm" max={4} testid="community-panel-badges" />
        {!badges.length && isFollowing && <span className="text-[11px] text-muted-foreground" data-testid="community-panel-nobadge">{info.founder_slots_left > 0 ? `${__t("Seguidor")} · ${info.founder_slots_left} ${__t("plazas de fundador libres")}` : __t("Seguidor")}</span>}
      </div>
      {(yearsI >= 1 || yearsMe >= 1) && (
        <p className="text-[11px] text-amber-700 dark:text-amber-300 inline-flex items-center gap-1" data-testid="community-panel-anniversary">
          <Cake className="w-3.5 h-3.5" /> {yearsI >= 1 ? `${__t("Lo sigues desde hace")} ${yearsI} ${yearsI === 1 ? __t("año") : __t("años")}` : ""}{yearsI >= 1 && yearsMe >= 1 ? " · " : ""}{yearsMe >= 1 ? `${__t("Te sigue desde hace")} ${yearsMe} ${yearsMe === 1 ? __t("año") : __t("años")}` : ""}
        </p>
      )}
      <div className="flex items-center gap-2 flex-wrap text-[11px]">
        {info.i_am_close_friend && <span className="inline-flex items-center gap-1 text-primary font-semibold" data-testid="community-panel-close-of-them"><Star className="w-3 h-3 fill-current" /> {__t("Te tiene en sus amigos cercanos")}</span>}
        <button type="button" onClick={toggleClose} className={`ml-auto h-7 px-3 rounded-full font-semibold inline-flex items-center gap-1 ${info.in_my_close_friends ? "bg-primary text-white" : "bg-foreground/[0.06]"}`} aria-pressed={!!info.in_my_close_friends} data-testid="community-close-friend-toggle">
          <Star className={`w-3 h-3 ${info.in_my_close_friends ? "fill-current" : ""}`} /> {info.in_my_close_friends ? BADGE_META.my_close_friend.label : __t("Marcar como amigo cercano")}
        </button>
      </div>
    </div>
  );
}

export default CommunityPanel;
