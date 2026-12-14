/* eslint-disable react-hooks/exhaustive-deps */
/* Celebraciones de regalos en pantalla. Entre más caro el regalo, más grande la presentación:
   s (< 50 Oro)  · sube flotando junto al chat
   m (50–499)    · aparece al centro con brillo
   l (500–2999)  · escena: el animal camina/corre/vuela/nada, la galaxia gira, llueven flores…
   xl (3k–9 999) · pantalla completa con partículas
   mega (≥ 10k)  · cine de 7 s, temblor y título dorado (y aviso en todos los lives)
   Además, cada envío aparece en una tira de combos a la izquierda (×N si se repite). */
import React, { useEffect, useRef, useState } from "react";
import { t as __t } from "@/contexts/LanguageContext";
import { runFx, presetFor } from "./giftFx";
import "./liveplus.css";

const DUR = { m: 2200, l: 3800, xl: 5200, mega: 7200 };
const SIZE = { m: "min(30vw, 150px)", l: "min(44vw, 230px)", xl: "min(60vw, 320px)", mega: "min(72vw, 400px)" };
const reduced = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

const Icon = ({ g, size }) => g.image_url
  ? <img src={g.image_url} alt="" style={{ width: size, height: size }} className="object-contain inline-block" />
  : <span style={{ fontSize: size }} className="leading-none inline-block">{g.emoji || "🎁"}</span>;

function ComboStrip({ combos }) {
  return (
    <div className="pointer-events-none absolute left-2 z-[56] flex flex-col gap-1.5" style={{ top: "calc(var(--safe-top) + 112px + min(46vh, 112vw) - 104px)" }} data-testid="gift-combos">
      {combos.map((c) => (
        <div key={c.key} className={`${c.out ? "lp-combo-out" : "lp-combo"} flex items-center gap-2 pl-1 pr-3 h-11 rounded-full`} style={{ background: c.tier === "s" ? "rgba(20,20,22,.55)" : "linear-gradient(90deg, rgba(255,112,0,.85), rgba(255,176,103,.55) 70%, rgba(255,176,103,0))", backdropFilter: "blur(8px)" }} data-testid="gift-combo">
          <div className="w-9 h-9 rounded-full overflow-hidden bg-white/20 ring-2 ring-white/60 shrink-0">{c.avatar ? <img src={c.avatar} alt="" className="w-full h-full object-cover" /> : <span className="w-full h-full grid place-items-center text-white text-sm font-bold">{(c.user || "?").slice(0, 1)}</span>}</div>
          <div className="leading-tight min-w-0 max-w-[40vw]">
            <p className="text-[12px] font-bold text-white truncate">{c.user}</p>
            <p className="text-[10px] text-white/85 truncate">{__t("envió")} {c.name}{c.to ? ` → ${c.to}` : ""}</p>
          </div>
          <Icon g={c} size="30px" />
          <span key={c.count} className="lp-combo-x lp-num text-2xl font-black italic">×{c.count}</span>
        </div>
      ))}
    </div>
  );
}

export default function GiftCelebration({ events }) {
  const [combos, setCombos] = useState([]);
  const [floats, setFloats] = useState([]);
  const [show, setShow] = useState(null);
  const queue = useRef([]);
  const seen = useRef(new Set());
  const canvasRef = useRef(null);
  const busy = useRef(false);
  const stageRef = useRef(null);

  const playNext = () => {
    if (busy.current) return;
    const g = queue.current.shift();
    if (!g) return;
    busy.current = true;
    setShow({ ...g, key: `${g.id}-${Date.now()}` });
    setTimeout(() => { setShow(null); busy.current = false; setTimeout(playNext, 120); }, (DUR[g.tier] || 2200) + 150);
  };

  useEffect(() => {
    const last = events[events.length - 1];
    if (!last || last.kind !== "gift" || seen.current.has(last.id)) return;
    seen.current.add(last.id);
    const tier = last.tier || ((last.price_minor || 0) >= 10000 ? "mega" : (last.price_minor || 0) >= 3000 ? "xl" : (last.price_minor || 0) >= 500 ? "l" : (last.price_minor || 0) >= 50 ? "m" : "s");
    const g = { ...last, tier };
    // tira de combos (misma persona + mismo regalo en 4 s → suma)
    setCombos((prev) => {
      const k = `${g.user_id || g.user_name}|${g.gift_type}|${g.receiver_id || ""}`;
      const hit = prev.find((c) => c.k === k && !c.out);
      let next;
      if (hit) next = prev.map((c) => (c === hit ? { ...c, count: c.count + (g.amount || 1), at: Date.now() } : c));
      else next = [...prev.filter((c) => !c.out).slice(-2), { key: `${k}-${Date.now()}`, k, user: g.user_name || "Alguien", avatar: g.user_avatar, name: g.name, emoji: g.emoji, image_url: g.image_url, to: g.receiver_name, tier, count: g.amount || 1, at: Date.now() }];
      return next;
    });
    if (tier === "s" || reduced()) {
      const f = { ...g, key: `${g.id}-${Date.now()}`, dx: Math.round(Math.random() * 60 - 30) };
      setFloats((p) => [...p.slice(-6), f]);
      setTimeout(() => setFloats((p) => p.filter((x) => x.key !== f.key)), 2700);
      if (tier === "s") return;
      if (reduced()) return;
    }
    queue.current.push(g);
    if (queue.current.length > 12) queue.current.splice(0, queue.current.length - 12);
    playNext();
  }, [events]);

  // limpia combos inactivos
  useEffect(() => {
    const id = setInterval(() => setCombos((p) => {
      const now = Date.now();
      const marked = p.map((c) => (!c.out && now - c.at > 4000 ? { ...c, out: true, outAt: now } : c));
      return marked.filter((c) => !c.out || now - c.outAt < 400);
    }), 500);
    return () => clearInterval(id);
  }, []);

  // partículas de la escena actual
  useEffect(() => {
    if (!show) return undefined;
    if (show.tier === "m") return runFx(canvasRef.current, { preset: show.animation === "burst" ? "fireworks" : "sparkle", duration: DUR.m, intensity: 0.5 });
    const stop = runFx(canvasRef.current, { preset: presetFor(show), duration: DUR[show.tier] || 3000, emoji: show.category === "flores" ? show.emoji : show.category === "bruno" ? "🪙" : undefined, intensity: show.tier === "mega" ? 1.6 : show.tier === "xl" ? 1.2 : 0.8 });
    let shake;
    if (show.tier === "mega" || show.animation === "stomp" || show.animation === "roar") {
      const el = stageRef.current?.closest("[data-testid=live-viewer-page],[data-testid=live-host-page]");
      if (el) { el.classList.add("lp-shake"); shake = setTimeout(() => el.classList.remove("lp-shake"), 1100); }
    }
    return () => { stop(); clearTimeout(shake); };
  }, [show?.key]);

  const anim = show ? (show.tier === "m" ? "pop" : show.animation || "pop") : "";
  return (
    <>
      <ComboStrip combos={combos} />
      <div className="pointer-events-none absolute right-16 bottom-40 h-72 w-20 z-[56]" data-testid="gift-floats">
        {floats.map((f) => <div key={f.key} className="absolute bottom-0 lp-float-s flex flex-col items-center" style={{ left: 20 + f.dx }} data-testid="live-gift-burst"><Icon g={f} size="44px" /></div>)}
      </div>
      <div ref={stageRef} className="lp-stage" data-testid="gift-stage" data-tier={show?.tier || ""}>
        <canvas ref={canvasRef} />
        {show && (
          <>
            {(show.tier === "xl" || show.tier === "mega") && <div className="lp-dim" style={{ "--d": `${DUR[show.tier]}ms` }} />}
            {show.tier !== "m" && <div className="lp-glow" style={{ width: SIZE[show.tier], height: SIZE[show.tier] }} />}
            <div key={show.key} className={`lp-hero lp-a-${anim}`} style={{ "--d": `${DUR[show.tier]}ms` }} data-testid="gift-hero"><Icon g={show} size={SIZE[show.tier] || SIZE.m} /></div>
            <div className="lp-ribbon text-center" style={{ top: show.tier === "m" ? "56%" : "64%" }}>
              {show.tier === "mega" && <p className="lp-mega-title text-3xl md:text-4xl" data-testid="gift-mega-title">{__t("¡MEGA REGALO!")}</p>}
              <p className={`font-black text-white drop-shadow-[0_2px_8px_rgba(0,0,0,.7)] ${show.tier === "m" ? "text-base" : "text-xl"}`}>{show.user_name || "Alguien"}</p>
              <p className="text-sm font-semibold text-white/90 drop-shadow">{__t("envió")} {show.name}{show.amount > 1 ? ` ×${show.amount}` : ""}{show.receiver_name ? ` · ${__t("para")} ${show.receiver_name}` : ""}</p>
            </div>
          </>
        )}
      </div>
    </>
  );
}

/** Aviso que cruza la pantalla cuando alguien envía un mega regalo en OTRO live. */
export function MegaBanner({ gift, onOpen }) {
  if (!gift) return null;
  return (
    <button type="button" onClick={onOpen} className="absolute inset-x-0 z-[57] overflow-hidden" style={{ top: "calc(var(--safe-top) + 58px)" }} data-testid="mega-banner">
      <div className="lp-marquee mx-3 h-10 rounded-full flex items-center gap-2 px-3 text-white text-xs font-bold" style={{ background: "linear-gradient(90deg,#3a1d6e,#FF7000 60%,#FFB067)", boxShadow: "0 8px 22px rgba(0,0,0,.4)" }}>
        <span className="text-xl">{gift.emoji}</span>
        <span className="truncate">{gift.sender_name} {__t("envió")} {gift.name} {__t("en el live de")} {gift.host_name || "BRUNO"}</span>
        <span className="ml-auto shrink-0 px-2 h-6 rounded-full bg-white/25 grid place-items-center">{__t("Ver")}</span>
      </div>
    </button>
  );
}
