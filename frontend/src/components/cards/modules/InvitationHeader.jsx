/* Cabecera en formato INVITACIÓN (papelería real): ornamentos, nombres en caligrafía, fecha protagonista, hora y lugar,
   cuenta regresiva, confirmación (RSVP), calendario y cómo llegar. Si la tarjeta se abre desde un enlace personal,
   saluda al invitado por su nombre y le deja confirmar sin cuenta. Decoración viva y sobre de apertura por estilo. */
import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { CalendarPlus, MapPin, Check, X } from "lucide-react";
import { FONT_FAMILIES, rgba } from "@/lib/cardDesign";
import { INVITE_STYLES } from "@/lib/inviteStyles";
import { useCardLang, useCardT } from "@/lib/cardLabels";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const LOCALE = { es: "es", en: "en", pt: "pt-BR", fr: "fr", it: "it" };

export const inviteStyleOf = (design) => INVITE_STYLES[design?.invite?.style] || INVITE_STYLES.inv_dorada;

function eventDate(cf) {
  if (!cf?.eventDate) return null;
  const d = new Date(`${cf.eventDate}T${cf.eventTime || "00:00"}:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/* ───── ornamentos SVG (sin imágenes externas) ───── */
const Flourish = ({ c, w = 180 }) => (
  <svg width={w} height="22" viewBox="0 0 180 22" fill="none" aria-hidden>
    <path d="M2 11h58M120 11h58" stroke={c} strokeWidth="1" strokeLinecap="round" />
    <path d="M60 11c8-9 18-9 22 0-4 9-14 9-22 0Zm60 0c-8-9-18-9-22 0 4 9 14 9 22 0Z" stroke={c} strokeWidth="1" />
    <circle cx="90" cy="11" r="3.2" fill={c} />
  </svg>
);
const DecoLine = ({ c }) => (
  <svg width="200" height="18" viewBox="0 0 200 18" fill="none" aria-hidden>
    <path d="M0 9h70l10-7 10 7 10-7 10 7 10-7 10 7h70" stroke={c} strokeWidth="1.2" />
  </svg>
);
const Petal = ({ x, y, r, c, rot }) => <ellipse cx={x} cy={y} rx={r} ry={r * 0.55} fill={c} transform={`rotate(${rot} ${x} ${y})`} />;
const FlowerCorner = ({ s, flip = false, bottom = false }) => {
  const leaf = "#8FB59A";
  return (
    <svg className="absolute pointer-events-none" width="150" height="150" viewBox="0 0 150 150" aria-hidden
      style={{ [bottom ? "bottom" : "top"]: -10, [flip ? "right" : "left"]: -10, transform: `scale(${flip ? -1 : 1}, ${bottom ? -1 : 1})`, opacity: 0.9 }}>
      <path d="M10 140C30 90 60 60 120 40" stroke={leaf} strokeWidth="2" fill="none" />
      <Petal x={60} y={86} r={14} c={leaf} rot={-35} /><Petal x={92} y={56} r={12} c={leaf} rot={-20} /><Petal x={34} y={112} r={11} c={leaf} rot={-60} />
      {[[40, 40, 18], [78, 26, 12], [22, 74, 12]].map(([cx, cy, r], i) => (
        <g key={i}>{[0, 72, 144, 216, 288].map((a) => <Petal key={a} x={cx + Math.cos((a * Math.PI) / 180) * r * 0.55} y={cy + Math.sin((a * Math.PI) / 180) * r * 0.55} r={r * 0.62} c={rgba(s.accent, 0.55 + i * 0.12)} rot={a} />)}<circle cx={cx} cy={cy} r={r * 0.25} fill="#F4D58D" /></g>
      ))}
    </svg>
  );
};

export const InviteDecor = ({ design }) => {
  const s = inviteStyleOf(design);
  const dots = useMemo(() => Array.from({ length: 26 }, (_, i) => ({ l: (i * 37) % 100, t: (i * 53) % 100, d: (i % 7) * 0.6, z: 2 + (i % 4) })), []);
  if (s.decor === "floral" || s.decor === "botanical") return (
    <div aria-hidden className="absolute inset-0 overflow-hidden pointer-events-none" data-testid="invite-decor">
      <FlowerCorner s={s} /><FlowerCorner s={s} flip /><FlowerCorner s={s} bottom /><FlowerCorner s={s} flip bottom />
    </div>
  );
  if (s.decor === "stars" || s.decor === "sparkle") return (
    <div aria-hidden className="absolute inset-0 overflow-hidden pointer-events-none" data-testid="invite-decor">
      {dots.map((p, i) => <span key={i} className="absolute inv-twinkle" style={{ left: `${p.l}%`, top: `${p.t}%`, width: p.z, height: p.z, borderRadius: 99, background: s.decor === "stars" ? s.accent : (i % 2 ? s.accent : "#FFFFFF"), boxShadow: `0 0 ${p.z * 3}px ${s.accent}`, animationDelay: `${p.d}s` }} />)}
    </div>
  );
  if (s.decor === "confetti") return (
    <div aria-hidden className="absolute inset-0 overflow-hidden pointer-events-none" data-testid="invite-decor">
      {dots.map((p, i) => <span key={i} className="absolute inv-confetti" style={{ left: `${p.l}%`, top: `-6%`, width: 6, height: 10, borderRadius: 2, background: ["#FF7000", "#1E8BFF", "#FFD23F", "#FF4FA3", "#22C55E"][i % 5], animationDelay: `${p.d * 1.7}s`, animationDuration: `${7 + (i % 5)}s` }} />)}
    </div>
  );
  if (s.decor === "balloons") return (
    <div aria-hidden className="absolute inset-0 overflow-hidden pointer-events-none" data-testid="invite-decor">
      {[["#FF8FB1", 6, 0], ["#6C8CFF", 84, 1.2], ["#FFD166", 14, 2.4], ["#7ED6C0", 76, 3.1]].map(([c, l, d], i) => (
        <span key={i} className="absolute inv-balloon" style={{ left: `${l}%`, bottom: -40, animationDelay: `${d}s` }}>
          <span className="block w-9 h-11 rounded-[50%]" style={{ background: c, boxShadow: `inset -5px -6px 0 ${rgba("#000000", 0.08)}` }} /><span className="block mx-auto w-px h-10" style={{ background: rgba(s.text, 0.3) }} />
        </span>
      ))}
    </div>
  );
  if (s.decor === "deco") return (
    <div aria-hidden className="absolute inset-0 pointer-events-none" data-testid="invite-decor" style={{ backgroundImage: `repeating-linear-gradient(135deg, ${rgba(s.accent, 0.05)} 0 2px, transparent 2px 14px)` }} />
  );
  if (s.decor === "flourish") return (
    <div aria-hidden className="absolute inset-0 pointer-events-none" data-testid="invite-decor" style={{ background: `radial-gradient(120% 60% at 50% 0%, ${rgba(s.accent, 0.12)}, transparent 60%)` }} />
  );
  return null;
};

/* ───── marco de papelería ───── */
const frameStyle = (s) => {
  const c = rgba(s.accent, 0.75);
  switch (s.frame) {
    case "double": return { border: `1.5px solid ${c}`, outline: `1px solid ${rgba(s.accent, 0.45)}`, outlineOffset: 5, borderRadius: 10 };
    case "thin": return { border: `1px solid ${rgba(s.accent, 0.5)}`, borderRadius: 14 };
    case "rounded": return { border: `2px solid ${c}`, borderRadius: 28 };
    case "dashed": return { border: `2px dashed ${rgba(s.accent, 0.55)}`, borderRadius: 26 };
    case "deco": return { border: `1px solid ${c}`, boxShadow: `inset 0 0 0 6px transparent, inset 0 0 0 7px ${rgba(s.accent, 0.5)}`, borderRadius: 2 };
    default: return {};
  }
};

function useCountdown(target) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (!target) return undefined; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [target]);
  if (!target) return null;
  const ms = target.getTime() - now;
  if (ms <= 0) return { done: true };
  return { d: Math.floor(ms / 864e5), h: Math.floor((ms / 36e5) % 24), m: Math.floor((ms / 6e4) % 60), s: Math.floor((ms / 1e3) % 60) };
}

const icsHref = (data, date) => {
  const cf = data.custom_fields || {};
  const pad = (n) => String(n).padStart(2, "0");
  const fmt = (d) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`;
  const end = new Date(date.getTime() + 4 * 36e5);
  const body = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//BRUNO//Invitacion//ES", "BEGIN:VEVENT", `UID:${data.id || "inv"}@brunocard.com`, `DTSTAMP:${fmt(new Date())}`, `DTSTART:${fmt(date)}`, `DTEND:${fmt(end)}`,
    `SUMMARY:${(data.title || "").replace(/[,;]/g, " ")}${data.subtitle ? ` · ${data.subtitle.replace(/[,;]/g, " ")}` : ""}`, `LOCATION:${[cf.venue, cf.venueAddress].filter(Boolean).join(" - ").replace(/[,;]/g, " ")}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(body)}`;
};

export const InvitationHeader = ({ data, design, pad }) => {
  const s = inviteStyleOf(design);
  const lang = useCardLang();
  const tr = useCardT();
  const cf = data.custom_fields || {};
  const date = eventDate(cf);
  const cd = useCountdown(design.invite?.countdown === false ? null : date);
  const guest = data.__guest || null;
  const [rsvp, setRsvp] = useState(guest?.rsvp || null);
  const [busy, setBusy] = useState(false);
  const loc = LOCALE[lang] || "es";
  const parts = (data.subtitle || "").split("·").map((x) => x.trim()).filter(Boolean);
  const eyebrow = parts[0] || tr("Estás invitado");
  const titleFont = FONT_FAMILIES[design.typography.family] || FONT_FAMILIES.script;
  const isScript = design.typography.family === "script";
  const mapUrl = cf.venueAddress || cf.venue ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([cf.venue, cf.venueAddress].filter(Boolean).join(", "))}` : null;
  const accent = s.accent;
  const muted = rgba(s.text, 0.7);
  const respond = async (v) => {
    if (!guest?.token || busy) return;
    setBusy(true);
    try { await axios.post(`${API}/card-invites/open/${guest.token}/rsvp`, { rsvp: v }); setRsvp(v); } catch { /* sin conexión: el invitado puede reintentar */ }
    setBusy(false);
  };
  const openRsvpSubcard = (e) => {
    const a = document.querySelector('[data-testid="subcard-public-confirmar_asistencia"] a');
    if (a) { e.preventDefault(); a.click(); return; }
    const blk = document.querySelector('[data-testid="card-subcards-block"]');
    if (blk) { e.preventDefault(); blk.scrollIntoView({ behavior: "smooth", block: "start" }); }
  };
  const btn = { border: `1px solid ${rgba(accent, 0.6)}`, color: s.text, background: rgba(accent, 0.06) };
  return (
    <div style={{ padding: `${pad + 6}px ${pad}px ${pad * 0.4}px` }} data-testid="invite-header" data-invite-style={design.invite?.style}>
      <div className="relative text-center px-4 pt-7 pb-6" style={frameStyle(s)}>
        {s.frame === "arch" && (data.banner_url || data.avatar_url) && (
          <div className="mx-auto mb-5 w-44 h-56 overflow-hidden" style={{ borderRadius: "999px 999px 14px 14px", border: `3px solid ${rgba(accent, 0.7)}`, boxShadow: `0 0 0 6px ${rgba(accent, 0.15)}` }} data-testid="invite-arch-photo">
            <img src={data.banner_url || data.avatar_url} alt="" className="w-full h-full object-cover" />
          </div>
        )}
        {s.frame !== "arch" && data.avatar_url && design.avatar?.enabled !== false && s.decor !== "none" && (
          <div className="mx-auto mb-4 w-20 h-20 rounded-full overflow-hidden" style={{ border: `2px solid ${rgba(accent, 0.7)}`, boxShadow: `0 0 0 4px ${rgba(accent, 0.12)}` }}>
            <img src={data.avatar_url} alt="" className="w-full h-full object-cover" />
          </div>
        )}
        {guest && <p className="text-[13px] italic mb-2" style={{ color: muted, fontFamily: FONT_FAMILIES.serif }} data-testid="invite-guest-name">{tr("Para")} <b style={{ color: s.text }}>{guest.name}</b>{guest.seats > 1 ? ` · ${guest.seats} ${tr("lugares")}` : ""}</p>}
        <p className="uppercase tracking-[0.32em] text-[11px] font-semibold" style={{ color: accent }} data-testid="invite-eyebrow">{eyebrow}</p>
        <div className="flex justify-center my-2.5">{s.frame === "deco" ? <DecoLine c={accent} /> : s.decor === "none" ? <span className="block w-12 h-px" style={{ background: s.text }} /> : <Flourish c={accent} />}</div>
        <h1 className="leading-[1.05] break-words [overflow-wrap:anywhere]" style={{ fontFamily: titleFont, fontSize: isScript ? "clamp(44px, 12vw, 64px)" : "clamp(34px, 9vw, 52px)", fontWeight: isScript ? 400 : design.typography.family === "display" ? 400 : 600, color: s.text, letterSpacing: design.typography.family === "display" ? 1 : 0 }} data-testid="invite-title">{data.title}</h1>
        {cf.host && parts.length < 2 && <p className="mt-1 text-sm" style={{ color: muted }}>{cf.host}</p>}
        {date && (
          <div className="mt-5 flex items-center justify-center gap-3" style={{ fontFamily: FONT_FAMILIES.serif }} data-testid="invite-date">
            <span className="w-24 text-right uppercase tracking-[0.2em] text-[11px] py-2" style={{ borderTop: `1px solid ${rgba(accent, 0.6)}`, borderBottom: `1px solid ${rgba(accent, 0.6)}` }}>{date.toLocaleDateString(loc, { weekday: "long" })}</span>
            <span className="text-[54px] leading-none font-semibold" style={{ color: accent }}>{date.getDate()}</span>
            <span className="w-24 text-left uppercase tracking-[0.2em] text-[11px] py-2" style={{ borderTop: `1px solid ${rgba(accent, 0.6)}`, borderBottom: `1px solid ${rgba(accent, 0.6)}` }}>{date.toLocaleDateString(loc, { month: "long" })} {date.getFullYear()}</span>
          </div>
        )}
        {cf.eventTime && <p className="mt-2 text-sm tracking-[0.15em]" style={{ color: muted }} data-testid="invite-time">{date ? date.toLocaleTimeString(loc, { hour: "numeric", minute: "2-digit" }) : cf.eventTime}</p>}
        {(cf.venue || cf.venueAddress) && (
          <div className="mt-4" data-testid="invite-venue">
            {cf.venue && <p className="text-base font-semibold" style={{ fontFamily: FONT_FAMILIES.serif }}>{cf.venue}</p>}
            {cf.venueAddress && <p className="text-xs" style={{ color: muted }}>{cf.venueAddress}</p>}
          </div>
        )}
        {cd && !cd.done && (
          <div className="mt-5 grid grid-cols-4 gap-2 max-w-[280px] mx-auto" data-testid="invite-countdown">
            {[["d", "días"], ["h", "horas"], ["m", "min"], ["s", "seg"]].map(([k, l]) => (
              <div key={k} className="rounded-xl py-1.5" style={{ background: rgba(accent, 0.08), border: `1px solid ${rgba(accent, 0.25)}` }}>
                <p className="text-xl font-semibold tabular-nums leading-none" style={{ color: accent, fontFamily: FONT_FAMILIES.serif }}>{cd[k]}</p>
                <p className="text-[9px] uppercase tracking-[0.18em] mt-1" style={{ color: muted }}>{tr(l)}</p>
              </div>
            ))}
          </div>
        )}
        {(cf.dressCode || cf.rsvpDeadline) && (
          <div className="mt-4 flex flex-wrap justify-center gap-2 text-[11px]" style={{ color: muted }}>
            {cf.dressCode && <span className="rounded-full px-3 py-1" style={{ border: `1px solid ${rgba(accent, 0.35)}` }} data-testid="invite-dress">{tr("Vestimenta")}: <b style={{ color: s.text }}>{cf.dressCode}</b></span>}
            {cf.rsvpDeadline && <span className="rounded-full px-3 py-1" style={{ border: `1px solid ${rgba(accent, 0.35)}` }}>{tr("Confirma antes del")} <b style={{ color: s.text }}>{new Date(`${cf.rsvpDeadline}T12:00:00`).toLocaleDateString(loc, { day: "numeric", month: "long" })}</b></span>}
          </div>
        )}
        {guest ? (
          <div className="mt-5" data-testid="invite-guest-rsvp">
            {rsvp ? (
              <p className="text-sm font-semibold" style={{ color: accent }} data-testid="invite-rsvp-done">{rsvp === "yes" ? tr("¡Gracias! Confirmaste tu asistencia.") : tr("Gracias por avisar. Te extrañaremos.")} <button type="button" className="underline text-xs ml-1" style={{ color: muted }} onClick={() => setRsvp(null)}>{tr("Cambiar")}</button></p>
            ) : (
              <div className="flex justify-center gap-2">
                <button type="button" disabled={busy} onClick={() => respond("yes")} className="h-11 px-5 rounded-full text-sm font-semibold inline-flex items-center gap-1.5" style={{ background: accent, color: s.bg }} data-testid="invite-rsvp-yes"><Check className="w-4 h-4" />{tr("Asistiré")}</button>
                <button type="button" disabled={busy} onClick={() => respond("no")} className="h-11 px-5 rounded-full text-sm font-semibold inline-flex items-center gap-1.5" style={btn} data-testid="invite-rsvp-no"><X className="w-4 h-4" />{tr("No podré ir")}</button>
              </div>
            )}
          </div>
        ) : (
          <a href="#rsvp" onClick={openRsvpSubcard} className="mt-5 inline-flex h-11 px-6 rounded-full text-sm font-semibold items-center" style={{ background: accent, color: s.bg }} data-testid="invite-rsvp-btn">{tr("Confirmar asistencia")}</a>
        )}
        <div className="mt-3 flex justify-center gap-2 flex-wrap">
          {date && <a href={icsHref(data, date)} download={`${(data.title || "invitacion").replace(/[^\w-]+/g, "_")}.ics`} className="h-9 px-4 rounded-full text-xs font-semibold inline-flex items-center gap-1.5" style={btn} data-testid="invite-calendar"><CalendarPlus className="w-3.5 h-3.5" />{tr("Agendar")}</a>}
          {mapUrl && <a href={mapUrl} target="_blank" rel="noreferrer" className="h-9 px-4 rounded-full text-xs font-semibold inline-flex items-center gap-1.5" style={btn} data-testid="invite-map"><MapPin className="w-3.5 h-3.5" />{tr("Cómo llegar")}</a>}
        </div>
        <div className="flex justify-center mt-5">{s.frame === "deco" ? <DecoLine c={accent} /> : s.decor === "none" ? null : <Flourish c={accent} w={120} />}</div>
      </div>
    </div>
  );
};

/* ───── sobre de apertura (solo vista pública) ───── */
export const InviteEnvelope = ({ data, design, onOpen }) => {
  const s = inviteStyleOf(design);
  const tr = useCardT();
  const [phase, setPhase] = useState("closed");
  const initials = (data.title || "B").split(/[&y+,]| and /i).map((w) => w.trim()[0]).filter(Boolean).slice(0, 2).join(" & ").toUpperCase();
  const open = () => { if (phase !== "closed") return; setPhase("opening"); setTimeout(() => setPhase("out"), 1100); setTimeout(() => onOpen?.(), 1700); };
  useEffect(() => { if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) onOpen?.(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={`absolute inset-0 z-30 ${phase === "out" ? "inv-env-out" : ""}`} style={{ background: `radial-gradient(120% 80% at 50% 30%, ${s.bg2}, ${s.bg})` }} onClick={open} role="button" tabIndex={0} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && open()} aria-label={tr("Abrir invitación")} data-testid="invite-envelope">
      <div className="sticky top-0 grid place-items-center" style={{ height: 520 }}>
      <div className="relative" style={{ width: 280, height: 190, perspective: 900 }}>
        <div className={`absolute left-4 right-4 top-3 h-40 rounded-md shadow-md ${phase !== "closed" ? "inv-letter-up" : ""}`} style={{ background: s.bg, border: `1px solid ${rgba(s.accent, 0.4)}` }}>
          <p className="text-center mt-8" style={{ fontFamily: FONT_FAMILIES.script, fontSize: 30, color: s.text }}>{data.title}</p>
        </div>
        <div className="absolute inset-0 rounded-lg" style={{ background: s.envelope, boxShadow: `0 18px 40px ${rgba("#000000", 0.25)}` }} />
        <div className="absolute inset-0 rounded-lg" style={{ background: `linear-gradient(160deg, transparent 49.5%, ${rgba("#000000", 0.06)} 50%), linear-gradient(200deg, transparent 49.5%, ${rgba("#000000", 0.06)} 50%)` }} />
        <div className={`absolute left-0 right-0 top-0 h-[110px] origin-top ${phase !== "closed" ? "inv-flap-open" : ""}`} style={{ background: s.envelope, clipPath: "polygon(0 0, 100% 0, 50% 100%)", filter: "brightness(0.96)", zIndex: phase === "closed" ? 3 : 0 }} />
        <div className={`absolute left-1/2 top-[86px] -translate-x-1/2 w-16 h-16 rounded-full grid place-items-center ${phase !== "closed" ? "inv-seal-off" : "inv-seal"}`} style={{ background: s.seal, boxShadow: `inset 0 0 0 4px ${rgba("#FFFFFF", 0.18)}, 0 4px 10px ${rgba("#000000", 0.25)}`, zIndex: 4 }}>
          <span style={{ fontFamily: FONT_FAMILIES.serif, color: "#FFFFFF", fontSize: 15, fontWeight: 600 }}>{initials}</span>
        </div>
      </div>
      <p className="absolute bottom-10 left-0 right-0 text-center text-xs uppercase tracking-[0.3em]" style={{ color: rgba(s.text, 0.7) }}>{tr("Toca para abrir")}</p>
      </div>
    </div>
  );
};

export const INVITE_CSS = `
@keyframes invTw{0%,100%{opacity:.25;transform:scale(.7)}50%{opacity:1;transform:scale(1.15)}}
.inv-twinkle{animation:invTw 2.6s ease-in-out infinite}
@keyframes invConf{0%{transform:translateY(0) rotate(0)}100%{transform:translateY(110vh) rotate(540deg)}}
.inv-confetti{animation:invConf 8s linear infinite;opacity:.85}
@keyframes invBal{0%{transform:translateY(0)}100%{transform:translateY(-120vh)}}
.inv-balloon{animation:invBal 14s linear infinite}
@keyframes invFlap{to{transform:rotateX(180deg)}}
.inv-flap-open{animation:invFlap .55s ease forwards}
@keyframes invUp{to{transform:translateY(-110px)}}
.inv-letter-up{animation:invUp .7s .45s cubic-bezier(.2,.8,.2,1) forwards}
@keyframes invSeal{0%,100%{transform:translateX(-50%) scale(1)}50%{transform:translateX(-50%) scale(1.06)}}
.inv-seal{animation:invSeal 1.8s ease-in-out infinite}
@keyframes invSealOff{to{transform:translateX(-50%) scale(.2);opacity:0}}
.inv-seal-off{animation:invSealOff .3s ease forwards}
@keyframes invOut{to{opacity:0;transform:scale(1.04)}}
.inv-env-out{animation:invOut .6s ease forwards;pointer-events:none}
.card-lite .inv-twinkle,.card-lite .inv-confetti,.card-lite .inv-balloon{animation:none}
@media (prefers-reduced-motion: reduce){.inv-twinkle,.inv-confetti,.inv-balloon{animation:none}}
`;
