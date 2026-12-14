import React, { useState } from "react";
import axios from "axios";
import { Share2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { t as __t } from "@/contexts/LanguageContext";
import ShareImageSheet from "@/components/bruno/ShareImageSheet";
import { renderRankingCard } from "@/lib/rankingShareImage";

const API = process.env.REACT_APP_BACKEND_URL + "/api";
const fmt = (n) => String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");

/** Botón junto a la insignia semanal (solo el dueño): comparte la tarjeta con su puesto, Octo y premio de esa semana. */
export const RankingBadgeShare = ({ badge, profile }) => {
  const { user, token } = useAuth();
  const [open, setOpen] = useState(false);
  if (!badge || !badge.rank || !user) return null;
  const render = async ({ format = "story", bgColor, phrase, withRef } = {}) => {
    let wk = { rank: badge.rank, score: 0, participants: 0, prize: 0 };
    try {
      const r = await axios.get(`${API}/octo/ranking/history/${user.id}`, { headers: { Authorization: `Bearer ${token}` } });
      wk = (r.data.items || []).find((i) => i.week === badge.week) || wk;
    } catch { /* sin historial: la tarjeta sale con el puesto de la insignia */ }
    const base = `${window.location.origin}/u/${user.username || user.id}`;
    const link = withRef ? withRef(base) : base;
    const me = { rank: badge.rank, score: wk.score, name: profile?.name || profile?.display_name || user.name, username: user.username, avatar_url: profile?.avatar_url || user.avatar_url };
    const blob = await renderRankingCard(me, { week: badge.week, isCurrent: false, boardLabel: __t("Todo lo recibido"), participants: wk.participants, prize: wk.prize ? `${fmt(wk.prize)} Octo` : null }, { format, bgColor, phrase, url: link });
    return { blob, name: `bruno-insignia-${badge.week}-${format}.png`, text: `Quedé #${badge.rank} en el ranking semanal Octo de BRUNO 🏆`, link, label: __t("Insignia semanal"), targetId: `badge-${badge.week}` };
  };
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold text-muted-foreground hover:bg-muted transition-colors" title={__t("Compartir mi insignia")} data-testid="badge-share-btn">
        <Share2 className="w-3 h-3" />{__t("Compartir")}
      </button>
      <ShareImageSheet open={open} onClose={() => setOpen(false)} title={__t("Mi insignia semanal")} defaultColor="#FF7000" defaultPhrase="¡Gracias por cada Octo! 🐙" render={render} kind="ranking" />
    </>
  );
};

export default RankingBadgeShare;
