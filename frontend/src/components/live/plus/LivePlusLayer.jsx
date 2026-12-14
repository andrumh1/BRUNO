/* eslint-disable react-hooks/exhaustive-deps */
/* Capa B-Live+ que se monta igual en el live del anfitrión y en el del espectador (público, privado y B-Gamer):
   escenario multipantalla, duelo, invitaciones, productos fijados, ranking, mega regalos y regalo a cualquier persona en pantalla. */
import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { Swords, LayoutGrid, Crown } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";
import { useDailyLive } from "@/components/live/useDailyLive";
import LiveGiftSheet from "@/components/live/LiveGiftSheet";
import { useLivePlus } from "./useLivePlus";
import LiveStage, { AudioSinks, stageActive } from "./LiveStage";
import { MegaBanner } from "./GiftCelebration";
import { BattleSheet, BattleInviteCard, ScreensSheet, ProductsShelf, TopGiftersSheet, JoinSheet } from "./LivePlusSheets";

const API = process.env.REACT_APP_BACKEND_URL + "/api";

function usePartner({ battle, liveId, token }) {
  const [info, setInfo] = useState(null);
  const active = battle?.kind === "lives" && battle.status === "active";
  useEffect(() => {
    if (!active) { setInfo(null); return; }
    axios.get(`${API}/battles/${battle.id}/rtc`, { params: { live_id: liveId }, headers: { Authorization: `Bearer ${token}` } }).then((r) => setInfo(r.data)).catch(() => setInfo(null));
  }, [active, battle?.id, liveId]);
  const daily = useDailyLive({ url: info?.rtc?.url, token: info?.rtc?.token, role: "viewer", hostId: info?.host_id, enabled: !!info?.rtc, key: "partner" });
  if (battle?.kind !== "lives") return null;
  const p = (battle.participants || []).find((x) => x.live_id !== liveId);
  return p ? { id: p.id, name: p.name, avatar: p.avatar, stream: daily.remoteStream, hasVideo: true } : null;
}

export default function LivePlusLayer({ live, token, user, rtc, daily, isHost, muted = false, asGuest = false, hostStream = null, onStageChange, joinOpen, setJoinOpen }) {
  const navigate = useNavigate();
  const liveId = live?.id;
  const plus = useLivePlus({ liveId, token, live, enabled: !!liveId });
  const partner = usePartner({ battle: plus.battle, liveId, token });
  const [battleOpen, setBattleOpen] = useState(false);
  const [screensOpen, setScreensOpen] = useState(false);
  const [topOpen, setTopOpen] = useState(false);
  const [giftTo, setGiftTo] = useState(null);

  // invitados ya presentes al entrar
  useEffect(() => { if (live?.guests?.length && rtc.setGuests) rtc.setGuests((p) => { const ids = new Set(p.map((g) => g.id)); return [...p, ...live.guests.filter((g) => !ids.has(g.id))]; }); }, [liveId]);
  // invitación del anfitrión para unirse → abre la hoja de unirse
  useEffect(() => { if (plus.guestInvite && !isHost) setJoinOpen?.(true); }, [plus.guestInvite]);

  const info = (id) => rtc.guests.find((g) => g.id === id) || {};
  const tiles = useMemo(() => {
    const host = isHost
      ? { id: user?.id, name: user?.name, avatar: user?.avatar_url, stream: hostStream || daily?.localStream, isHost: true, isMe: true, hasVideo: true }
      : { id: live?.host_id, name: live?.host_name, avatar: live?.host_avatar, stream: daily?.remoteStream, isHost: true, isHostAudioElsewhere: true, hasVideo: true };
    const others = (daily?.remoteParticipants || []).map((p) => ({ id: p.id, name: info(p.id).name || p.name, avatar: info(p.id).avatar, stream: p.stream, hasVideo: (info(p.id).mode || "video") === "video" && p.hasVideo !== false }));
    const me = asGuest && !isHost ? [{ id: user?.id, name: user?.name, avatar: user?.avatar_url, stream: daily?.localStream, isMe: true, mirror: true, hasVideo: (rtc.guestRtc?.mode || "video") === "video" }] : [];
    // comentaristas aceptados que aún no tienen pista (se muestran con su foto)
    const known = new Set([host.id, ...others.map((o) => o.id), ...me.map((m) => m.id)]);
    const pendingAudio = rtc.guests.filter((g) => !known.has(g.id)).map((g) => ({ id: g.id, name: g.name, avatar: g.avatar, hasVideo: g.mode !== "audio", connecting: g.mode !== "audio" }));
    return [host, ...others, ...me, ...pendingAudio];
  }, [isHost, user?.id, live?.host_id, daily?.localStream, daily?.remoteStream, daily?.remoteParticipants, hostStream, rtc.guests, asGuest, rtc.guestRtc]);

  const on = stageActive({ tiles, partner, battle: plus.battle, layout: plus.layout });
  useEffect(() => { onStageChange?.(on); }, [on]);

  const tapTile = (t) => { if (isHost) { if (!t.isMe) setScreensOpen(true); return; } if (!t.isMe && live?.allow_gifts !== false) setGiftTo(t.id); };

  return (
    <>
      {on && <div className="absolute inset-0 z-[14] bg-[#0c0c0e]" data-testid="live-stage-backdrop" />}
      <LiveStage tiles={tiles} partner={partner} layout={plus.layout} battle={plus.battle} skew={plus.skew} onTileTap={tapTile} hostId={live?.host_id} />
      <AudioSinks tiles={tiles.filter((t) => !t.isHost)} muted={muted && !isHost} />
      {partner?.stream && <AudioSinks tiles={[{ ...partner, id: `p-${partner.id}` }]} muted={muted} />}
      <MegaBanner gift={plus.megaBanner} onOpen={() => plus.megaBanner?.live_id && navigate(`/lives/${plus.megaBanner.live_id}`)} />
      {/* ranking del live (corona) */}
      {!isHost && <button type="button" onClick={() => setTopOpen(true)} className="absolute right-3 z-30 h-7 px-2.5 rounded-full bg-black/45 text-white text-[11px] font-semibold inline-flex items-center gap-1" style={{ top: plus.battle?.status === "active" ? "calc(var(--safe-top) + 136px)" : "calc(var(--safe-top) + 64px)" }} data-testid="live-ranking-chip"><Crown className="w-3.5 h-3.5 text-amber-300" />{__t("Ranking")}</button>}
      {isHost && (
        <div className="absolute left-3 z-30 flex flex-col gap-2" style={{ top: "calc(var(--safe-top) + 100px)" }} data-testid="live-plus-host-tools">
          <button onClick={() => (plus.battle?.status === "active" ? plus.endBattle(plus.battle.id) : setBattleOpen(true))} className={`h-10 px-3 rounded-full text-xs font-bold inline-flex items-center gap-1.5 ${plus.battle?.status === "active" ? "bg-red-500 text-white" : "bg-gradient-to-r from-[#FF7000] to-[#1E8BFF] text-white"}`} data-testid="live-battle-btn"><Swords className="w-4 h-4" />{plus.battle?.status === "active" ? __t("Terminar duelo") : __t("Duelo")}</button>
          <button onClick={() => setTopOpen(true)} className="h-10 px-3 rounded-full bg-black/45 text-white text-xs font-bold inline-flex items-center gap-1.5" data-testid="live-ranking-chip"><Crown className="w-4 h-4 text-amber-300" />{__t("Ranking")}</button>
          <button onClick={() => setScreensOpen(true)} className="h-10 px-3 rounded-full bg-black/45 text-white text-xs font-bold inline-flex items-center gap-1.5" data-testid="live-screens-btn"><LayoutGrid className="w-4 h-4" />{__t("Pantallas")}</button>
        </div>
      )}
      {isHost && plus.battleInvite && <BattleInviteCard invite={plus.battleInvite} plus={plus} />}
      {!isHost && <ProductsShelf products={plus.products} />}
      {isHost && plus.products.length > 0 && <div className="absolute right-3 z-[25] h-8 px-3 rounded-full bg-white/90 text-[#141416] text-[11px] font-bold inline-flex items-center" style={{ bottom: "calc(var(--nav-reserve, 0px) + var(--safe-bottom) + 150px)" }} data-testid="host-products-pill">🛍 {plus.products.length} {__t("productos fijados")}</div>}
      {battleOpen && <BattleSheet token={token} plus={plus} guests={rtc.guests} onClose={() => setBattleOpen(false)} />}
      {screensOpen && <ScreensSheet live={live} token={token} plus={plus} rtc={rtc} onClose={() => setScreensOpen(false)} onOpenInteract={() => { setScreensOpen(false); window.dispatchEvent(new CustomEvent("bruno:live-open-interact")); }} />}
      {topOpen && <TopGiftersSheet liveId={liveId} onClose={() => setTopOpen(false)} />}
      {joinOpen && !isHost && <JoinSheet live={live} token={token} rtc={rtc} invite={plus.guestInvite} onClose={() => { setJoinOpen(false); plus.setGuestInvite(null); }} />}
      {giftTo && <LiveGiftSheet liveId={liveId} initialRecipient={giftTo} onClose={() => setGiftTo(null)} />}
    </>
  );
}
