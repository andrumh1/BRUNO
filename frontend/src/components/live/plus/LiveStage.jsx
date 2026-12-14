/* eslint-disable react-hooks/exhaustive-deps */
/* Escenario multipantalla de B-Live (tema BRUNO):
   · Batalla entre lives: pantalla partida anfitrión | rival con barra de puntos naranja vs azul Octo.
   · Varios en el mismo live: cuadrícula automática (2, 3, 4, 6, 9), cuadrícula fija, panel lateral de asientos o foco.
   · Comentaristas de solo voz: asientos con su foto sobre el chat.
   El audio de cada invitado suena aparte (los videos de los cuadros van en silencio para no duplicarlo). */
import React, { useEffect, useRef } from "react";
import { Mic, Plus, Swords, Crown, Flame, Trophy } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";
import { useCountdown, fmtClock, fmtPts } from "./useLivePlus";
import "./liveplus.css";

const BAND_TOP = "calc(var(--safe-top) + 112px)";
const BAND_H = "min(46vh, 112vw)";

function Video({ stream, mirror, className = "" }) {
  const ref = useRef(null);
  useEffect(() => { const v = ref.current; if (v && v.srcObject !== stream) { v.srcObject = stream || null; v.play?.().catch(() => {}); } }, [stream]);
  return <video ref={ref} autoPlay playsInline muted className={`w-full h-full object-cover ${className}`} style={mirror ? { transform: "scaleX(-1)" } : undefined} />;
}

export function AudioSinks({ tiles, muted }) {
  return <div className="hidden">{tiles.filter((t) => t.stream && !t.isMe && !t.isHostAudioElsewhere).map((t) => <AudioEl key={t.id} stream={t.stream} muted={muted} />)}</div>;
}
function AudioEl({ stream, muted }) {
  const ref = useRef(null);
  useEffect(() => { const a = ref.current; if (a && a.srcObject !== stream) { a.srcObject = stream; a.play?.().catch(() => {}); } }, [stream]);
  useEffect(() => { if (ref.current) { ref.current.muted = !!muted; if (!muted) ref.current.play?.().catch(() => {}); } }, [muted]);
  return <audio ref={ref} autoPlay muted={muted} />;
}

const Avatar = ({ src, name, className = "w-full h-full" }) => (
  <div className={`${className} rounded-full overflow-hidden bg-gradient-to-br from-[#FF7000] to-[#FFB067] grid place-items-center text-white font-bold`}>
    {src ? <img src={src} alt="" className="w-full h-full object-cover" /> : (name || "?").slice(0, 1).toUpperCase()}
  </div>
);

function Tile({ t, onTap, battleP, rankColors, compact }) {
  const rank = battleP?.rank;
  return (
    <button type="button" onClick={() => onTap?.(t)} className="relative w-full h-full overflow-hidden bg-[#141416] text-left" data-testid={`stage-tile-${t.id}`}>
      {t.stream && t.hasVideo !== false ? <Video stream={t.stream} mirror={t.mirror} /> : (
        <div className="absolute inset-0 grid place-items-center" style={{ background: "radial-gradient(circle at 50% 40%, #3a2a1e, #141416)" }}><Avatar src={t.avatar} name={t.name} className="w-16 h-16" /></div>
      )}
      {battleP && (
        <span className={`absolute left-1.5 top-1.5 h-6 pl-1 pr-2 rounded-full text-[11px] font-black text-white inline-flex items-center gap-1 lp-tile-rank ${rankColors[rank] || "bg-black/55"}`} data-testid={`stage-rank-${t.id}`}>
          <span className="w-4 h-4 rounded-full bg-white/25 grid place-items-center text-[10px]">{rank}</span>{fmtPts(battleP.score)}
        </span>
      )}
      {(battleP?.streak > 0) && <span className="absolute right-1.5 top-1.5 h-6 px-2 rounded-full bg-black/55 text-[10px] font-black text-amber-300 inline-flex items-center gap-0.5"><Flame className="w-3 h-3" />x{battleP.streak}</span>}
      <span className={`absolute left-1.5 right-1.5 bottom-1.5 flex items-center gap-1 ${compact ? "" : ""}`}>
        <span className="min-w-0 h-6 px-2 rounded-full bg-black/45 backdrop-blur text-[11px] font-semibold text-white inline-flex items-center gap-1 truncate">{t.isHost && <Crown className="w-3 h-3 text-amber-300 shrink-0" />}<span className="truncate">{t.isMe ? __t("Tú") : t.name}</span></span>
        {!t.isMe && !t.isHost && <span className="ml-auto w-6 h-6 rounded-full bg-white text-[#FF7000] grid place-items-center shrink-0"><Plus className="w-3.5 h-3.5" strokeWidth={3} /></span>}
      </span>
    </button>
  );
}

/** Distribución: cuántas columnas/filas y qué cuadro va grande. */
function gridFor(n, mode) {
  if (mode === "grid") return n <= 2 ? { cols: 2, rows: 1 } : n <= 4 ? { cols: 2, rows: 2 } : n <= 6 ? { cols: 3, rows: 2 } : { cols: 3, rows: 3 };
  if (n === 2) return { cols: 2, rows: 1 };
  if (n === 3) return { cols: 2, rows: 2, bigFirst: true }; // anfitrión grande a la izquierda + 2 a la derecha
  if (n === 4) return { cols: 2, rows: 2 };
  if (n <= 6) return { cols: 3, rows: 2 };
  return { cols: 3, rows: 3 };
}

export function BattleHeader({ battle, skew, tiles }) {
  const left = useCountdown(battle?.status === "active" ? battle.ends_at : null, skew);
  const resLeft = useCountdown(battle?.status === "ended" ? new Date(new Date(battle.ended_at).getTime() + (battle.result_seconds || 30) * 1000).toISOString() : null, skew);
  if (!battle) return null;
  const parts = battle.participants || [];
  const two = parts.length === 2;
  const [a, b] = two ? parts : [];
  const total = two ? (a.score + b.score) : 0;
  const pct = two ? (total ? Math.min(92, Math.max(8, (a.score / total) * 100)) : 50) : 50;
  const leader = [...parts].sort((x, y) => y.score - x.score)[0];
  return (
    <div className="absolute inset-x-0 z-[31] px-2" style={{ top: `calc(${BAND_TOP} - 34px)` }} data-testid="battle-header" data-status={battle.status}>
      {two ? (
        <div className="lp-bar" data-testid="battle-bar">
          <i className="lp-a" style={{ width: `${pct}%` }} /><i className="lp-b" style={{ width: `${100 - pct}%` }} />
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-white text-sm font-black drop-shadow" data-testid="battle-score-a">{fmtPts(a.score)}</span>
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-white text-sm font-black drop-shadow" data-testid="battle-score-b">{fmtPts(b.score)}</span>
          <span className="lp-spark" style={{ left: `${pct}%` }}>🐙</span>
        </div>
      ) : (
        <div className="flex justify-center"><span className="h-7 px-3 rounded-full bg-black/55 text-white text-[11px] font-bold inline-flex items-center gap-1.5"><Crown className="w-3.5 h-3.5 text-amber-300" />{leader?.name} · {fmtPts(leader?.score || 0)}</span></div>
      )}
      <div className="flex justify-center -mt-0.5">
        {battle.status === "active"
          ? <span className="relative z-10 h-8 px-3 rounded-b-2xl bg-[#141416]/90 text-white text-sm font-black inline-flex items-center gap-1.5 tabular-nums" data-testid="battle-timer"><Swords className="w-4 h-4 text-[#FF7000]" />{fmtClock(left)}</span>
          : <span className="relative z-10 h-8 px-3 rounded-b-2xl bg-[#141416]/90 text-amber-300 text-xs font-black inline-flex items-center gap-1.5 tabular-nums" data-testid="battle-punish">{__t("Ronda de castigo")} · {fmtClock(resLeft)}</span>}
      </div>
    </div>
  );
}

function BattleResult({ battle, side }) {
  if (battle?.status !== "ended") return null;
  const p = side;
  const won = battle.winner_id && battle.winner_id === p.id;
  const tie = !battle.winner_id;
  return (
    <div className="absolute inset-0 grid place-items-center pointer-events-none" data-testid={`battle-result-${p.id}`}>
      <div className="lp-win text-center">
        {won ? <Trophy className="w-14 h-14 mx-auto text-amber-300 drop-shadow-[0_4px_12px_rgba(0,0,0,.6)]" /> : null}
        <p className={`text-3xl font-black italic drop-shadow-[0_3px_10px_rgba(0,0,0,.7)] ${won ? "lp-mega-title" : tie ? "text-white" : "text-white/70"}`}>{tie ? __t("Empate") : won ? __t("¡Victoria!") : __t("Derrota")}</p>
        {won && (battle.streaks?.[p.id] || 0) > 1 && <p className="text-xs font-black text-amber-300">{__t("Racha")} x{battle.streaks[p.id]}</p>}
      </div>
    </div>
  );
}

function MvpRow({ p, align }) {
  if (!p?.top_gifters?.length) return null;
  return (
    <div className={`absolute bottom-1.5 ${align === "left" ? "left-1.5" : "right-1.5"} flex gap-1`} data-testid={`battle-mvp-${p.id}`}>
      {p.top_gifters.map((g, i) => <div key={g.id} className="relative w-7 h-7"><Avatar src={g.avatar} name={g.name} /><span className={`absolute -bottom-1 left-1/2 -translate-x-1/2 text-[8px] font-black px-1 rounded-full ${i === 0 ? "bg-amber-400 text-black" : "bg-white text-black"}`}>{i + 1}</span></div>)}
    </div>
  );
}

/**
 * tiles: [{ id, name, avatar, stream, hasVideo, isHost, isMe, mirror }]  (el primero es el anfitrión de este live)
 * partner: { id, name, avatar, stream } — rival en batalla entre lives
 */
export default function LiveStage({ tiles, partner, layout, battle, skew, onTileTap, hostId }) {
  const video = tiles.filter((t) => t.hasVideo !== false || t.isHost);
  const audio = tiles.filter((t) => t.hasVideo === false && !t.isHost);
  const mode = layout?.mode || "auto";
  const bp = (id) => { const p = battle?.participants?.find((x) => x.id === id); return p ? { ...p, streak: battle.streaks?.[id] || 0 } : null; };
  const rankColors = { 1: "bg-gradient-to-r from-[#FF7000] to-[#FFB067]", 2: "bg-gradient-to-r from-[#1E8BFF] to-[#7FD3FF]", 3: "bg-gradient-to-r from-[#8a5cff] to-[#c1a8ff]" };
  const vsLives = battle?.kind === "lives" && partner;
  const showBand = vsLives || (mode !== "panel" && video.length > 1);

  let body = null;
  if (vsLives) {
    const mine = video[0];
    const pa = battle.participants.find((p) => p.id === mine?.id) || battle.participants[0];
    const pb = battle.participants.find((p) => p.id !== pa.id);
    body = (
      <div className="grid grid-cols-2 gap-[2px] h-full" data-testid="stage-battle">
        <div className="relative"><Tile t={mine} onTap={onTileTap} /><MvpRow p={pa} align="left" /><BattleResult battle={battle} side={pa} /></div>
        <div className="relative"><Tile t={{ ...partner, isHost: true }} onTap={onTileTap} /><MvpRow p={pb} align="right" /><BattleResult battle={battle} side={pb} /></div>
      </div>
    );
  } else if (showBand) {
    let list = video;
    if (mode === "focus" && layout?.focus_id) list = [...video.filter((t) => t.id === layout.focus_id), ...video.filter((t) => t.id !== layout.focus_id)];
    const g = gridFor(list.length, mode);
    body = (
      <div className="grid gap-[2px] h-full" style={{ gridTemplateColumns: `repeat(${g.cols}, minmax(0,1fr))`, gridTemplateRows: `repeat(${g.rows}, minmax(0,1fr))` }} data-testid="stage-grid" data-count={list.length} data-mode={mode}>
        {list.map((t, i) => (
          <div key={t.id} className="relative min-h-0" style={(g.bigFirst || mode === "focus") && i === 0 ? { gridRow: `span ${g.rows}` } : undefined}>
            <Tile t={t} onTap={onTileTap} battleP={battle?.kind === "guests" ? bp(t.id) : null} rankColors={rankColors} compact={list.length > 4} />
            {battle?.kind === "guests" && battle.status === "ended" && bp(t.id) && <BattleResult battle={battle} side={bp(t.id)} />}
          </div>
        ))}
      </div>
    );
  }

  return (
    <>
      {body && <div className="absolute inset-x-0 z-[15] overflow-hidden rounded-[18px] mx-0" style={{ top: BAND_TOP, height: BAND_H }} data-testid="live-stage-band">{body}</div>}
      {mode === "panel" && !vsLives && video.length > 1 && (
        <div className="absolute right-2 z-[22] flex flex-col gap-1.5" style={{ top: "calc(var(--safe-top) + 120px)" }} data-testid="stage-panel">
          {video.filter((t) => !t.isHost || t.id !== hostId).slice(0, 8).map((t) => (
            <div key={t.id} className="relative w-[84px] h-[96px] rounded-2xl overflow-hidden border border-white/15 bg-[#1b1b1e]"><Tile t={t} onTap={onTileTap} battleP={battle?.kind === "guests" ? bp(t.id) : null} rankColors={rankColors} compact /></div>
          ))}
        </div>
      )}
      {audio.length > 0 && (
        <div className="absolute right-2 z-[21] flex flex-col items-center gap-1.5 overflow-y-auto no-scrollbar rounded-2xl bg-black/35 backdrop-blur-sm py-1.5" style={{ top: body ? `calc(${BAND_TOP} + 64px)` : "calc(var(--safe-top) + 176px)", maxHeight: body ? `calc(${BAND_H} - 110px)` : "36vh" }} data-testid="stage-commentators" aria-label={__t("Comentaristas")}>
          <Mic className="w-3.5 h-3.5 text-[#FF7000] shrink-0" />
          {audio.map((t) => (
            <button key={t.id} type="button" onClick={() => onTileTap?.(t)} className="shrink-0 flex flex-col items-center gap-0.5 w-12" data-testid={`stage-commentator-${t.id}`}>
              <div className="relative w-11 h-11 rounded-full lp-speaking"><Avatar src={t.avatar} name={t.name} /><span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#FF7000] grid place-items-center"><Mic className="w-2.5 h-2.5 text-white" /></span></div>
              <span className="text-[9px] text-white font-semibold truncate max-w-full px-0.5">{t.isMe ? __t("Tú") : (t.name || "").split(" ")[0]}</span>
            </button>
          ))}
        </div>
      )}
      {battle && <BattleHeader battle={battle} skew={skew} tiles={tiles} />}
    </>
  );
}

export const stageActive = ({ tiles, partner, battle, layout }) => (battle?.kind === "lives" && !!partner) || (battle?.kind === "guests" && battle.status === "active") || ((layout?.mode || "auto") !== "panel" && tiles.filter((t) => t.hasVideo !== false || t.isHost).length > 1);
