/* Cabecera en formato CARTEL DE EVENTO: piezas ordenables/ocultables por el dueño (design.event.order / hidden) dentro de cada plantilla.
   Portada con fecha, tipo de evento, nombre, fecha/hora/lugar, cartel (artistas/ponentes), precio con botón de entradas, cuenta regresiva
   y acciones (agendar, cómo llegar, compartir). Efecto vivo por plantilla (neón, rayos, velocidad, banderines, luces…). */
import React, { useEffect, useMemo, useState } from "react";
import { CalendarDays, Clock, MapPin, Ticket, CalendarPlus, Share2, Users } from "lucide-react";
import { FONT_FAMILIES, rgba } from "@/lib/cardDesign";
import { eventStyleOf, eventOrder } from "@/lib/eventStyles";
import { useCardLang, useCardT } from "@/lib/cardLabels";

const LOCALE = { es: "es", en: "en", pt: "pt-BR", fr: "fr", it: "it" };
const CAT_LABEL = { concierto: "Concierto", festival: "Festival", conferencia: "Conferencia", taller: "Taller", deportivo: "Deportivo", feria: "Feria", fiesta: "Fiesta", cultural: "Cultural", gastronomico: "Gastronómico", religioso: "Religioso", infantil: "Infantil", networking: "Networking", otro: "Evento" };

const when = (cf) => { if (!cf?.eventDate) return null; const d = new Date(`${cf.eventDate}T${cf.eventTime || "00:00"}:00`); return Number.isNaN(d.getTime()) ? null : d; };

function useCountdown(target) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (!target) return undefined; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [target]);
  if (!target) return null;
  const ms = target.getTime() - now;
  if (ms <= 0) return { done: true };
  return { d: Math.floor(ms / 864e5), h: Math.floor((ms / 36e5) % 24), m: Math.floor((ms / 6e4) % 60), s: Math.floor((ms / 1e3) % 60) };
}

const ics = (data, d) => {
  const cf = data.custom_fields || {};
  const p = (n) => String(n).padStart(2, "0");
  const f = (x) => `${x.getUTCFullYear()}${p(x.getUTCMonth() + 1)}${p(x.getUTCDate())}T${p(x.getUTCHours())}${p(x.getUTCMinutes())}00Z`;
  const end = cf.endDate ? new Date(`${cf.endDate}T23:00:00`) : new Date(d.getTime() + 3 * 36e5);
  const body = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//BRUNO//Evento//ES", "BEGIN:VEVENT", `UID:${data.id || "evt"}@brunocard.com`, `DTSTAMP:${f(new Date())}`, `DTSTART:${f(d)}`, `DTEND:${f(end)}`,
    `SUMMARY:${(data.title || "").replace(/[,;]/g, " ")}`, `LOCATION:${[cf.venue, cf.venueAddress].filter(Boolean).join(" - ").replace(/[,;]/g, " ")}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(body)}`;
};

export const EventFx = ({ design }) => {
  const s = eventStyleOf(design);
  const dots = useMemo(() => Array.from({ length: 14 }, (_, i) => ({ l: (i * 41) % 100, d: (i % 6) * 0.5 })), []);
  const wrap = (children, extra = {}) => <div aria-hidden className="absolute inset-0 overflow-hidden pointer-events-none" data-testid="event-fx" style={extra}>{children}</div>;
  switch (s.fx) {
    case "beams": return wrap(<>{[0, 1, 2].map((i) => <span key={i} className="absolute -top-24 evt-beam" style={{ left: `${15 + i * 32}%`, width: 120, height: 520, background: `linear-gradient(180deg, ${rgba(i % 2 ? s.accent2 : s.accent, 0.35)}, transparent 75%)`, animationDelay: `${i * 1.3}s` }} />)}</>);
    case "rays": return wrap(<span className="absolute evt-rays" style={{ left: "50%", top: 140, width: 900, height: 900, marginLeft: -450, marginTop: -450, background: `repeating-conic-gradient(${rgba("#FFFFFF", 0.12)} 0 8deg, transparent 8deg 22deg)`, borderRadius: "50%" }} />);
    case "grid": return wrap(null, { backgroundImage: `linear-gradient(${rgba(s.accent, 0.07)} 1px, transparent 1px), linear-gradient(90deg, ${rgba(s.accent, 0.07)} 1px, transparent 1px)`, backgroundSize: "28px 28px" });
    case "speed": return wrap(<>{dots.map((p, i) => <span key={i} className="absolute evt-speed" style={{ top: `${(i * 23) % 100}%`, left: "-30%", width: 140, height: 2, background: rgba(s.accent, 0.5), animationDelay: `${p.d}s` }} />)}</>, { backgroundImage: `repeating-linear-gradient(115deg, ${rgba(s.accent, 0.05)} 0 18px, transparent 18px 46px)` });
    case "bunting": return wrap(<svg className="absolute top-0 left-0 w-full" height="46" viewBox="0 0 400 46" preserveAspectRatio="none"><path d="M0 4 Q200 30 400 4" stroke={rgba(s.text, 0.4)} fill="none" />{Array.from({ length: 12 }, (_, i) => { const x = 12 + i * 33; const y = 4 + Math.sin((x / 400) * Math.PI) * 13; return <path key={i} className="evt-flag" style={{ animationDelay: `${i * 0.15}s`, transformOrigin: `${x}px ${y}px` }} d={`M${x - 10} ${y} L${x + 10} ${y} L${x} ${y + 22} Z`} fill={["#E4572E", "#29BF12", "#FFC914", "#2E86AB", "#F18F01"][i % 5]} />; })}</svg>);
    case "lights": return wrap(<>{dots.slice(0, 8).map((p, i) => <span key={i} className="absolute rounded-full evt-pulse" style={{ left: `${p.l}%`, top: `${(i * 37) % 90}%`, width: 120, height: 120, background: `radial-gradient(circle, ${rgba(i % 2 ? s.accent : s.accent2, 0.35)}, transparent 70%)`, animationDelay: `${p.d}s` }} />)}</>);
    case "paper": return wrap(null, { backgroundImage: `radial-gradient(${rgba(s.text, 0.05)} 1px, transparent 1px)`, backgroundSize: "6px 6px" });
    case "glow": return wrap(<span className="absolute evt-pulse rounded-full" style={{ left: "50%", top: 60, width: 420, height: 420, marginLeft: -210, background: `radial-gradient(circle, ${rgba(s.accent, 0.28)}, transparent 70%)` }} />);
    default: return null;
  }
};

export const EventHeader = ({ data, design, pad }) => {
  const s = eventStyleOf(design);
  const lang = useCardLang();
  const tr = useCardT();
  const loc = LOCALE[lang] || "es";
  const cf = data.custom_fields || {};
  const date = when(cf);
  const hidden = new Set(design.event?.hidden || []);
  const cd = useCountdown(design.event?.countdown === false ? null : date);
  const titleFont = FONT_FAMILIES[design.typography.family] || FONT_FAMILIES.display;
  const display = design.typography.family === "display";
  const lineup = (Array.isArray(cf.lineup) ? cf.lineup : String(cf.lineup || "").split("\n")).map((x) => String(x).trim()).filter(Boolean);
  const mapUrl = cf.venueAddress || cf.venue ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([cf.venue, cf.venueAddress].filter(Boolean).join(", "))}` : null;
  const cover = data.banner_url || data.avatar_url;
  const muted = rgba(s.text, 0.72);
  const chip = { background: rgba(s.text, 0.08), border: `1px solid ${rgba(s.text, 0.14)}` };
  const openTickets = (e) => {
    if (cf.ticketUrl && /^https?:\/\//.test(cf.ticketUrl)) return; // enlace externo: abre normal
    e.preventDefault();
    const a = document.querySelector('[data-testid="subcard-public-entrada_qr"] a, [data-testid="subcard-public-registro_asistentes"] a');
    if (a) { a.click(); return; }
    document.querySelector('[data-testid="card-subcards-block"]')?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const share = () => { const url = typeof window !== "undefined" ? window.location.href.split("?")[0] : ""; if (navigator.share) navigator.share({ title: data.title, url }).catch(() => {}); else navigator.clipboard?.writeText(url); };

  const items = {
    cover: () => cover && (
      <div key="cover" className="relative -mx-1 overflow-hidden rounded-2xl" style={{ aspectRatio: "16 / 10", boxShadow: `0 18px 40px ${rgba("#000000", 0.35)}` }} data-testid="event-cover">
        <img src={cover} alt="" className="absolute inset-0 w-full h-full object-cover" />
        <div className="absolute inset-0" style={{ background: `linear-gradient(180deg, transparent 45%, ${rgba(s.bg, 0.85)})` }} />
        {date && (
          <div className="absolute top-3 left-3 rounded-xl px-3 py-2 text-center leading-none" style={{ background: s.accent, color: s.bg, boxShadow: `0 0 24px ${rgba(s.accent, 0.6)}` }} data-testid="event-date-badge">
            <p className="text-[10px] font-bold uppercase tracking-widest">{date.toLocaleDateString(loc, { month: "short" }).replace(".", "")}</p>
            <p className="text-2xl font-black">{date.getDate()}</p>
          </div>
        )}
        {cf.ticketPrice && <span className="absolute top-3 right-3 rounded-full px-3 py-1 text-xs font-bold" style={{ background: rgba("#000000", 0.55), color: "#FFFFFF" }}>{cf.ticketPrice}</span>}
      </div>
    ),
    badge: () => (cf.eventCategory || cf.host) && (
      <div key="badge" className="flex flex-wrap items-center gap-2" data-testid="event-badge">
        {cf.eventCategory && <span className="rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-widest" style={{ background: rgba(s.accent, 0.16), color: s.accent, border: `1px solid ${rgba(s.accent, 0.4)}` }}>{tr(CAT_LABEL[cf.eventCategory] || cf.eventCategory)}</span>}
        {cf.host && <span className="text-xs" style={{ color: muted }}>{tr("Organiza")} <b style={{ color: s.text }}>{cf.host}</b></span>}
      </div>
    ),
    title: () => (
      <div key="title" data-testid="event-title-block">
        <h1 className={`leading-[0.95] break-words [overflow-wrap:anywhere] ${display ? "uppercase" : ""}`} style={{ fontFamily: titleFont, fontSize: display ? "clamp(40px, 11vw, 64px)" : "clamp(30px, 8vw, 46px)", fontWeight: display ? 400 : 700, color: s.text, textShadow: s.fx === "beams" || s.fx === "lights" ? `0 0 18px ${rgba(s.accent, 0.55)}` : undefined, letterSpacing: display ? 1 : -0.5 }} data-testid="event-title">{data.title}</h1>
        {data.subtitle && <p className="mt-1.5 text-sm" style={{ color: muted }}>{data.subtitle}</p>}
      </div>
    ),
    info: () => (date || cf.venue) && (
      <div key="info" className="grid gap-2" data-testid="event-info">
        {date && <div className="flex items-center gap-2.5 text-sm"><CalendarDays className="w-4 h-4 shrink-0" style={{ color: s.accent }} /><span>{(() => { const t = date.toLocaleDateString(loc, { weekday: "long", day: "numeric", month: "long", year: "numeric" }); return t.charAt(0).toUpperCase() + t.slice(1); })()}{cf.endDate && cf.endDate !== cf.eventDate ? ` – ${new Date(`${cf.endDate}T12:00:00`).toLocaleDateString(loc, { day: "numeric", month: "long" })}` : ""}</span></div>}
        {cf.eventTime && <div className="flex items-center gap-2.5 text-sm"><Clock className="w-4 h-4 shrink-0" style={{ color: s.accent }} />{date ? date.toLocaleTimeString(loc, { hour: "numeric", minute: "2-digit" }) : cf.eventTime}</div>}
        {(cf.venue || cf.venueAddress) && <div className="flex items-start gap-2.5 text-sm"><MapPin className="w-4 h-4 shrink-0 mt-0.5" style={{ color: s.accent }} /><span><b>{cf.venue}</b>{cf.venueAddress ? <span className="block text-xs" style={{ color: muted }}>{cf.venueAddress}</span> : null}</span></div>}
        {cf.capacity && <div className="flex items-center gap-2.5 text-sm"><Users className="w-4 h-4 shrink-0" style={{ color: s.accent }} />{tr("Cupos")}: {cf.capacity}</div>}
      </div>
    ),
    lineup: () => lineup.length > 0 && (
      <div key="lineup" data-testid="event-lineup">
        <p className="text-[10px] uppercase tracking-[0.25em] font-bold mb-2" style={{ color: s.accent }}>{tr("Cartel")}</p>
        <div className="flex flex-wrap gap-1.5">{lineup.map((l, i) => <span key={i} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${i === 0 ? "text-sm" : ""}`} style={i === 0 ? { background: s.accent, color: s.bg } : chip}>{l}</span>)}</div>
      </div>
    ),
    price: () => (
      <div key="price" className="flex items-center gap-3 rounded-2xl p-3" style={chip} data-testid="event-price">
        <div className="min-w-0 flex-1"><p className="text-[10px] uppercase tracking-widest" style={{ color: muted }}>{tr("Entrada")}</p><p className="text-lg font-black truncate">{cf.ticketPrice || tr("Consulta disponibilidad")}</p></div>
        <a href={cf.ticketUrl && /^https?:\/\//.test(cf.ticketUrl) ? cf.ticketUrl : "#tickets"} target={cf.ticketUrl ? "_blank" : undefined} rel="noreferrer" onClick={openTickets} className="h-11 px-5 rounded-xl text-sm font-bold inline-flex items-center gap-1.5 shrink-0 evt-cta" style={{ background: s.accent, color: s.bg, boxShadow: `0 8px 24px ${rgba(s.accent, 0.45)}` }} data-testid="event-tickets-btn"><Ticket className="w-4 h-4" />{/gratis|free|libre/i.test(cf.ticketPrice || "") ? tr("Registrarme") : tr("Entradas")}</a>
      </div>
    ),
    countdown: () => cd && !cd.done && (
      <div key="countdown" className="grid grid-cols-4 gap-2" data-testid="event-countdown">
        {[["d", "días"], ["h", "horas"], ["m", "min"], ["s", "seg"]].map(([k, l]) => (
          <div key={k} className="rounded-xl py-2 text-center" style={{ background: rgba(s.accent, 0.12), border: `1px solid ${rgba(s.accent, 0.3)}` }}>
            <p className="text-2xl font-black tabular-nums leading-none" style={{ color: s.accent, fontFamily: titleFont }}>{cd[k]}</p>
            <p className="text-[9px] uppercase tracking-[0.18em] mt-1" style={{ color: muted }}>{tr(l)}</p>
          </div>
        ))}
      </div>
    ),
    actions: () => (
      <div key="actions" className="flex flex-wrap gap-2" data-testid="event-actions">
        {date && <a href={ics(data, date)} download={`${(data.title || "evento").replace(/[^\w-]+/g, "_")}.ics`} className="h-9 px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5" style={chip} data-testid="event-calendar"><CalendarPlus className="w-3.5 h-3.5" />{tr("Agendar")}</a>}
        {mapUrl && <a href={mapUrl} target="_blank" rel="noreferrer" className="h-9 px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5" style={chip}><MapPin className="w-3.5 h-3.5" />{tr("Cómo llegar")}</a>}
        <button type="button" onClick={share} className="h-9 px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5" style={chip}><Share2 className="w-3.5 h-3.5" />{tr("Compartir")}</button>
      </div>
    ),
  };
  return (
    <div className="flex flex-col" style={{ padding: `${pad + 4}px ${pad}px ${pad * 0.3}px`, gap: pad * 0.75, paddingTop: s.fx === "bunting" ? pad + 34 : pad + 4 }} data-testid="event-header" data-event-style={design.event?.style}>
      {eventOrder(design).filter((k) => !hidden.has(k)).map((k) => items[k]?.()).filter(Boolean)}
    </div>
  );
};

export const EVENT_CSS = `
@keyframes evtBeam{0%,100%{transform:rotate(-14deg);opacity:.55}50%{transform:rotate(14deg);opacity:1}}
.evt-beam{animation:evtBeam 6s ease-in-out infinite;transform-origin:top center;filter:blur(6px)}
@keyframes evtRays{to{transform:rotate(360deg)}}
.evt-rays{animation:evtRays 40s linear infinite}
@keyframes evtSpeed{to{transform:translateX(180vw)}}
.evt-speed{animation:evtSpeed 2.6s linear infinite}
@keyframes evtFlag{0%,100%{transform:rotate(-6deg)}50%{transform:rotate(6deg)}}
.evt-flag{animation:evtFlag 2.4s ease-in-out infinite}
@keyframes evtPulse{0%,100%{opacity:.35;transform:scale(.9)}50%{opacity:1;transform:scale(1.15)}}
.evt-pulse{animation:evtPulse 3.2s ease-in-out infinite}
@keyframes evtCta{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}
.evt-cta{animation:evtCta 2.2s ease-in-out infinite}
.card-lite .evt-beam,.card-lite .evt-rays,.card-lite .evt-speed,.card-lite .evt-flag,.card-lite .evt-pulse,.card-lite .evt-cta{animation:none}
@media (prefers-reduced-motion: reduce){.evt-beam,.evt-rays,.evt-speed,.evt-flag,.evt-pulse,.evt-cta{animation:none}}
`;
