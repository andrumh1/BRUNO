/* eslint-disable react-hooks/exhaustive-deps */
import React, { useEffect, useRef, useState } from "react";
import { OfficialBadge } from "@/components/OfficialBadge";
import { RankingBadge } from "@/components/octo/RankingBadge";
import axios from "axios";
import { Heart, Send, Gift, Eye, X, Loader2 } from "lucide-react";
import { brunoToast } from "@/components/bruno/BrunoToast";

import LiveGiftSheet from "@/components/live/LiveGiftSheet";
import GiftCelebration from "@/components/live/plus/GiftCelebration";
import { t as __t } from "@/contexts/LanguageContext";
import { useMentionSuggest, MentionSuggestions, MentionText, resolverFor } from "@/components/mentions/Mentions";
const API = process.env.REACT_APP_BACKEND_URL + "/api";
const GIFTS = [
  { id: "rose", emoji: "🌹", label: __t("Rosa"), value: 1 },
  { id: "heart", emoji: "💖", label: __t("Corazón"), value: 5 },
  { id: "star", emoji: "⭐", label: __t("Estrella"), value: 10 },
  { id: "diamond", emoji: "💎", label: __t("Diamante"), value: 50 },
  { id: "rocket", emoji: "🚀", label: __t("Cohete"), value: 100 },
  { id: "crown", emoji: "👑", label: __t("Corona"), value: 500 },
];
const giftEmoji = (t, fallback) => fallback || GIFTS.find((g) => g.id === t)?.emoji || "🎁";
const GiftIcon = ({ e, className }) => e.image_url ? <img src={e.image_url} alt={e.name || ""} className={`inline-block object-contain align-middle ${className || "w-5 h-5"}`} /> : <span className={className}>{giftEmoji(e.gift_type, e.emoji)}</span>;

/** Regalos recientes volando por la pantalla con la animación elegida por el creador. */
const GiftBursts = ({ events }) => {
  const [items, setItems] = useState([]);
  const seen = useRef(new Set());
  useEffect(() => {
    const last = events[events.length - 1];
    if (!last || last.kind !== "gift" || seen.current.has(last.id)) return;
    seen.current.add(last.id);
    const it = { ...last, key: `${last.id}-${Date.now()}`, dx: Math.round(Math.random() * 120 - 60) };
    setItems((p) => [...p.slice(-5), it]);
    setTimeout(() => setItems((p) => p.filter((x) => x.key !== it.key)), 2800);
  }, [events]);
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-40 h-72 z-20 flex justify-center" data-testid="live-gift-bursts">
      {items.map((g) => (
        <div key={g.key} className={`absolute bottom-0 flex flex-col items-center gift-anim-${g.animation || "float"} motion-reduce:hidden`} style={{ marginLeft: g.dx }} data-testid="live-gift-burst">
          <GiftIcon e={g} className="text-5xl w-14 h-14 drop-shadow-lg" />
          <span className="text-[11px] font-bold text-white drop-shadow">{g.name || ""} {g.amount > 1 ? `×${g.amount}` : ""}</span>
        </div>
      ))}
    </div>
  );
};

/** Realtime chat column + floating hearts + input row (viewer or host). */
export function LiveEvents({ events, hearts }) {
  const ref = useRef(null);
  useEffect(() => { ref.current?.scrollTo({ top: ref.current.scrollHeight, behavior: "smooth" }); }, [events.length]);
  return (
    <>
      <GiftCelebration events={events} />
      <div className="pointer-events-none absolute right-6 bottom-32 w-16 h-72 z-20">
        {hearts.map((h) => (
          <Heart key={h.id} className="live-heart absolute bottom-0 left-4 w-7 h-7 text-red-500 fill-red-500" style={{ "--dx": `${h.dx}px` }} />
        ))}
      </div>
      <div ref={ref} className="absolute left-3 right-20 z-20 max-h-56 overflow-y-auto scrollbar-none space-y-1.5 pointer-events-auto flex flex-col" style={{ bottom: "calc(var(--nav-reserve, 0px) + var(--safe-bottom) + 76px)", maskImage: "linear-gradient(to bottom, transparent, black 18%)" }} data-testid="live-events" data-count={events.length}>
        {events.length === 0 && <div className="inline-flex max-w-full items-start gap-2 rounded-2xl bg-black/35 backdrop-blur-sm px-3 py-1.5 text-white/70 text-[12px]" data-testid="live-events-empty">{__t("Aún no hay mensajes. ¡Saluda al anfitrión!")}</div>}
        {events.map((e) => (
          <div key={e.id} className="inline-flex max-w-full items-start gap-2 rounded-2xl bg-black/35 backdrop-blur-sm px-3 py-1.5 text-white text-[12px]" data-testid={e.kind === "comment" ? `live-msg-${e.id}` : undefined}>
            {e.kind === "join" && <span className="text-white/70">{e.user_name || "Alguien"} {__t("se unió 👋")}</span>}
            {e.kind === "gift" && <span><b className="text-amber-300">{e.user_name}</b> {__t("envió")} <GiftIcon e={e} className="w-4 h-4 mx-0.5" /> {e.name || ""} ×{e.amount}{e.receiver_name ? <> · {__t("para")} <b>{e.receiver_name}</b></> : null}</span>}
            {e.kind === "comment" && <span className="break-words pointer-events-auto">{e.fan?.rank && <span className="inline-flex items-center h-4 px-1.5 mr-1 rounded-full bg-gradient-to-r from-[#FF7000] to-[#FFB067] text-[9px] font-black text-white align-middle" data-testid="live-msg-rank">👑 N.º{e.fan.rank}</span>}{e.fan?.level > 0 && <span className="inline-flex items-center h-4 px-1.5 mr-1 rounded-full bg-[#1E8BFF]/85 text-[9px] font-black text-white align-middle" data-testid="live-msg-fan">🐙 {e.fan.level}</span>}<b className="text-white/80 mr-1">{e.user_name}</b><MentionText text={e.text} resolve={resolverFor(e.mentions_map, [])} linkClass="font-semibold text-amber-300 underline decoration-1 underline-offset-2" /></span>}
          </div>
        ))}
      </div>
    </>
  );
}

export function LiveInputRow({ liveId, token, allowGifts, allowComments = true, allowLikes = true, onHeart, isHost, heartsCount }) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [giftsOpen, setGiftsOpen] = useState(false);
  const headers = { Authorization: `Bearer ${token}` };
  const mention = useMentionSuggest(text, token, [], {});

  const send = async () => {
    if (!text.trim()) return;
    if (mention.results.length) { mention.insert(mention.results[0], setText); return; }
    setSending(true);
    try { await axios.post(`${API}/lives/${liveId}/comment`, { text: text.trim(), mentions: mention.collect(text), mentions_map: mention.collectMap(text) }, { headers }); setText(""); mention.reset(); }
    catch (e) { brunoToast.error(e?.response?.data?.detail || "No se pudo enviar"); }
    setSending(false);
  };

  return (
    <div className="absolute inset-x-0 z-[60] px-3" style={{ bottom: "calc(var(--nav-reserve, 0px) + var(--safe-bottom) + 14px)" }} data-testid="live-input-row">
      {giftsOpen && <LiveGiftSheet liveId={liveId} onClose={() => setGiftsOpen(false)} />}
      {mention.results.length > 0 && <div className="mb-1"><MentionSuggestions results={mention.results} onPick={(u) => mention.insert(u, setText)} testid="live-comment-mention-picker" /></div>}
      <div className="flex items-center gap-2">
        <div className="flex-1 flex items-center bruno-glass rounded-full border h-11 px-4 bg-black/45 border-white/20 [&_input]:text-white [&_input::placeholder]:text-white/65">
          <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} placeholder={allowComments === false && !isHost ? __t("Comentarios desactivados por el anfitrión") : __t("Di algo… @ para mencionar")} disabled={allowComments === false && !isHost} className="flex-1 bg-transparent outline-none text-sm disabled:opacity-60" data-testid="live-comment-input" />
          <button onClick={send} disabled={sending || !text.trim()} className="text-primary disabled:opacity-40" data-testid="live-comment-send">{sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}</button>
        </div>
        {!isHost && allowGifts && (
          <button onClick={() => setGiftsOpen((v) => !v)} className="w-11 h-11 rounded-full bruno-glass border grid place-items-center" data-testid="live-gift-btn" aria-label={__t("Regalos")}>{giftsOpen ? <X className="w-5 h-5" /> : <Gift className="w-5 h-5 text-amber-500" />}</button>
        )}
        {allowLikes && <button onClick={onHeart} className="relative w-11 h-11 rounded-full bg-red-500 text-white grid place-items-center active:scale-90 transition-transform shadow-lg shadow-red-500/40" data-testid="live-heart-btn" aria-label={__t("Corazón")}><Heart className="w-5 h-5 fill-white" />{heartsCount != null && <span className="absolute -top-2 -right-1 min-w-[20px] h-5 px-1.5 rounded-full bg-white text-red-600 text-[10px] font-bold grid place-items-center tabular-nums" data-testid="live-heart-count">{heartsCount >= 1000 ? `${(heartsCount / 1000).toFixed(1)}K` : heartsCount}</span>}</button>}
      </div>
    </div>
  );
}

export function LiveTopBar({ live, viewerCount, hostOnline, status, onClose, right, onHost }) {
  // Un solo estado verdadero: live (video llegando) · connecting (anfitrión conectado, sin video aún) · paused (anfitrión desconectado)
  const st = status || (hostOnline ? "live" : "paused");
  const label = st === "live" ? __t("EN VIVO") : st === "connecting" ? __t("CONECTANDO") : __t("EN PAUSA");
  return (
    <div className="absolute inset-x-0 z-30 flex items-center gap-2 px-3" style={{ top: "calc(var(--safe-top) + 10px)" }}>
      <button type="button" onClick={onHost} className="flex items-center gap-2 bruno-glass rounded-full border pl-1 pr-3 h-10 min-w-0 text-left active:scale-[0.98] transition-transform" data-testid="live-host-pill" aria-label={__t("Ver perfil del anfitrión")}>
        <div className="w-8 h-8 rounded-full overflow-hidden bg-foreground/10 shrink-0">{live?.host_avatar && <img src={live.host_avatar} alt="" className="w-full h-full object-cover" />}</div>
        <div className="min-w-0 leading-tight">
          <p className="text-[12px] font-semibold truncate flex items-center gap-1">{live?.host_name || "Anfitrión"}<OfficialBadge show={live?.host_official} compact className="w-3.5 h-3.5" /><RankingBadge badge={live?.host_badge} compact /></p>
          <p className="text-[10px] text-muted-foreground truncate">{live?.title}</p>
        </div>
      </button>
      <span className={`inline-flex items-center gap-1 h-7 px-2 rounded-full text-white text-[10px] font-bold ${st === "live" ? "bg-red-500" : st === "connecting" ? "bg-amber-500" : "bg-zinc-600"}`} data-testid="live-status-badge" data-status={st}>
        {st === "live" && <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />}{label}
      </span>
      <span className="inline-flex items-center gap-1 h-7 px-2 rounded-full bg-black/45 text-white text-[10px]" data-testid="live-viewer-count"><Eye className="w-3 h-3" /> {viewerCount}</span>
      <div className="ml-auto flex items-center gap-2">{right}
        <button onClick={onClose} className="w-11 h-11 rounded-full bg-black/65 border border-white/40 text-white grid place-items-center shadow-lg active:scale-95 transition-transform" data-testid="live-close-btn" aria-label={__t("Salir del live")}><X className="w-5 h-5" strokeWidth={2.5} /></button>
      </div>
    </div>
  );
}
