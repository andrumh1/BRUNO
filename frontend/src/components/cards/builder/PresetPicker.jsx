import React, { useEffect, useRef, useState } from "react";
import { Check, Sparkles } from "lucide-react";
import CardRenderer from "@/components/cards/CardRenderer";
import { DEFAULT_DESIGN, PRESETS, SAMPLE_DATA, SHOWCASE_SAMPLE, INVITE_SAMPLE, EVENT_SAMPLE, JOB_SAMPLE, applyPreset, CARD_TYPES } from "@/lib/cardDesign";
import { PREMIUM_PRICE_USD, PREMIUM_PRICE_OCTO_A, priceUsdOf, priceOctoOf } from "@/lib/premiumTemplates";
import { t as __t } from "@/contexts/LanguageContext";
import { INVITE_TYPES, INVITE_KEEP_CLASSIC } from "@/lib/inviteStyles";
import { EVENT_TYPES, EVENT_KEEP_CLASSIC } from "@/lib/eventStyles";
import { JOB_TYPES, JOB_KEEP_CLASSIC } from "@/lib/jobStyles";

// Renders a real card at 390px and scales it to fit its container (true WYSIWYG thumbnails).
// Memoria (iPhone/WKWebView): la miniatura se monta solo cuando está cerca del viewport y en modo «lite» (sin backdrop-filter,
// sombras, animaciones ni will-change: cada una de esas capas cuesta ~8 MB de GPU a DPR 3; 20 tarjetas × 15 capas tumbaban la página).
export const ScaledPreview = ({ data, design, width = 390, className = "", lazy = true }) => {
  const ref = useRef(null);
  const [scale, setScale] = useState(0.4);
  const [near, setNear] = useState(!lazy);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => setScale(e.contentRect.width / width));
    ro.observe(el);
    let io = null;
    if (lazy && typeof IntersectionObserver !== "undefined") { io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { rootMargin: "240px" }); io.observe(el); }
    else setNear(true);
    return () => { ro.disconnect(); io?.disconnect(); };
  }, [width, lazy]);
  const bg = design?.background || {};
  return (
    <div ref={ref} className={`relative overflow-hidden card-lite ${className}`} style={!near ? { background: `linear-gradient(${bg.angle || 135}deg, ${bg.color || "#eee"}, ${bg.color2 || bg.color || "#ddd"})` } : undefined} data-thumb-mounted={near ? "1" : "0"}>
      {near && (
        <div style={{ width, transform: `scale(${scale})`, transformOrigin: "top left", pointerEvents: "none" }}>
          <CardRenderer data={data} design={design} seal={false} thumb />
        </div>
      )}
    </div>
  );
};

/** Compatibilidad de cada plantilla con los tipos de tarjeta. ÚNICA regla, idéntica a backend utils/card_examples_seed.SHOWCASE_TYPES
 *  (la galería de ejemplos usa la misma lista: si Glamour dice ser compatible con Guardián, aparece en la tira de Guardián; y viceversa). */
export const SHOWCASE_TYPES = ["personal", "curriculum", "servicios", "mascotas", "guardian"];
export const compatFor = (p) => (p.invite ? INVITE_TYPES : p.event ? EVENT_TYPES : p.job ? JOB_TYPES : p.showcase ? SHOWCASE_TYPES : "all");
export const CompatChip = ({ preset, cardType, compact }) => {
  const c = compatFor(preset);
  const all = c === "all";
  const ok = all || !cardType || c.includes(cardType);
  const names = all ? __t("Todos los tipos") : c.map((t) => __t(CARD_TYPES.find((x) => x.value === t)?.label || t)).join(" · ");
  return <span className={`inline-block max-w-full truncate rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${ok ? "bg-muted text-muted-foreground" : "bg-amber-400/20 text-amber-800 dark:text-amber-200"}`} title={names} data-testid={`preset-compat-${preset.id}`} data-ok={ok ? "1" : "0"}>{compact ? (all ? __t("Todos") : ok ? __t("Compatible") : __t("Otro tipo")) : ok ? `${__t("Compatible")}: ${names}` : `${__t("Recomendada para")}: ${names}`}</span>;
};

const PresetPicker = ({ value, onPick, data, compact = false, licenses = [], showPremium = true }) => {
  const own = data?.title ? { title: data.title, subtitle: data.subtitle, avatar_url: data.avatar_url || SAMPLE_DATA.avatar_url, banner_url: data.banner_url || undefined } : {};
  const sampleFor = (p) => { const base = p.job ? { ...JOB_SAMPLE, card_type: data?.card_type && JOB_TYPES.includes(data.card_type) ? data.card_type : JOB_SAMPLE.card_type } : p.event ? EVENT_SAMPLE : p.invite ? INVITE_SAMPLE : p.showcase ? SHOWCASE_SAMPLE : SAMPLE_DATA; return { ...base, ...Object.fromEntries(Object.entries(own).filter(([, v]) => v !== undefined)), __premiumStatic: true }; };
  const isInvite = INVITE_TYPES.includes(data?.card_type);
  const invites = PRESETS.filter((p) => p.invite);
  const isEvent = EVENT_TYPES.includes(data?.card_type);
  const isJob = JOB_TYPES.includes(data?.card_type);
  const jobs = PRESETS.filter((p) => p.job);
  const events = PRESETS.filter((p) => p.event);
  const keep = isInvite ? INVITE_KEEP_CLASSIC : isEvent ? EVENT_KEEP_CLASSIC : isJob ? JOB_KEEP_CLASSIC : null;
  const classic = PRESETS.filter((p) => !p.showcase && !p.premium && !p.invite && !p.event && !p.job && (!keep || keep.includes(p.id) || p.id === "custom")); const showcase = PRESETS.filter((p) => p.showcase); const premium = PRESETS.filter((p) => p.premium && p.tier !== "3d"); const premium3d = PRESETS.filter((p) => p.premium && p.tier === "3d");
  const tile = (p) => {
    const active = value === p.id;
    const owned = p.premium && licenses.includes(p.id);
    return (
      <button key={p.id} type="button" onClick={() => onPick(p.id)} className={`group text-left rounded-2xl border-2 p-1.5 transition-all hover:-translate-y-0.5 ${active ? "border-primary shadow-lg shadow-primary/20" : p.premium ? "border-amber-400/50 hover:border-amber-400" : "border-border/60 hover:border-primary/40"}`} data-testid={`preset-${p.id}`} aria-pressed={active} data-premium={p.premium ? "1" : undefined} data-licensed={owned ? "1" : undefined}>
        <div className="relative">
          {active && <div className="absolute top-1.5 right-1.5 z-10 w-5 h-5 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow"><Check className="w-3 h-3" /></div>}
          {p.premium && <span className={`absolute top-1.5 left-1.5 z-10 rounded-full px-1.5 py-0.5 text-[9px] font-bold inline-flex items-center gap-0.5 ${owned ? "bg-emerald-500 text-white" : "bg-amber-400 text-black"}`} data-testid={`preset-premium-tag-${p.id}`}>{owned ? <><Check className="w-2.5 h-2.5" />{__t("Comprada")}</> : <><Sparkles className="w-2.5 h-2.5" />Premium</>}</span>}
          <ScaledPreview data={sampleFor(p)} design={applyPreset(DEFAULT_DESIGN, p.id)} className={`${p.showcase || p.invite || p.event || p.job ? "aspect-[3/4]" : compact ? "h-20" : "h-36"} rounded-xl bg-muted`} />
        </div>
        <div className="px-1 pt-1.5 pb-0.5">
          <div className="text-xs font-semibold leading-tight line-clamp-2 break-words" title={__t(p.name)}>{__t(p.name)}</div>
          {!compact && <div className="text-[10px] text-muted-foreground leading-tight">{__t(p.desc)}</div>}
          <div className="mt-1"><CompatChip preset={p} cardType={data?.card_type} compact={compact} /></div>
          {p.premium && !compact && <div className="text-[10px] font-semibold mt-0.5 text-amber-700 dark:text-amber-300" data-testid={`preset-premium-price-${p.id}`}>{owned ? __t("Activa en esta tarjeta") : `US$ ${priceUsdOf(p.id)} · ${priceOctoOf(p.id)} Oro`}</div>}
        </div>
      </button>
    );
  };
  const grid = `grid gap-3 items-start ${compact ? "grid-cols-3 min-[480px]:grid-cols-4" : "grid-cols-2 sm:grid-cols-4"}`;
  return (
    <div data-testid="preset-picker">
      {!compact && (
        <div className="mb-4">
          <h2 className="text-base md:text-lg font-bold">{__t("Comienza con un estilo")}</h2>
          <p className="text-xs text-muted-foreground mt-0.5">{__t("Elige un estilo inicial o comienza desde cero. Podrás personalizarlo completamente después.")}</p>
        </div>
      )}
      {isInvite && (
        <>
          <div className={`${compact ? "mb-1.5" : "mb-3"}`} data-testid="preset-invite-heading">
            <h3 className={`${compact ? "text-xs" : "text-sm"} font-bold inline-flex items-center gap-1.5`}>💌 {__t("Invitaciones exclusivas")}</h3>
            {!compact && <p className="text-xs text-muted-foreground mt-0.5">{__t("Formato de invitación con sobre que se abre, fecha protagonista, cuenta regresiva, confirmación y cómo llegar. Para bodas, XV años, cumpleaños, bautizos, galas y más.")}</p>}
          </div>
          <div className={grid} data-testid="preset-invite-grid">{invites.map(tile)}</div>
          <div className={`${compact ? "mt-3 mb-1.5" : "mt-6 mb-3"}`}><h3 className={`${compact ? "text-xs" : "text-sm"} font-bold`}>{__t("Otros estilos")}</h3></div>
        </>
      )}
      {isEvent && (
        <>
          <div className={`${compact ? "mb-1.5" : "mb-3"}`} data-testid="preset-event-heading">
            <h3 className={`${compact ? "text-xs" : "text-sm"} font-bold inline-flex items-center gap-1.5`}>🎟️ {__t("Plantillas de evento")} <span className="text-[10px] font-semibold rounded-full bg-[#FF7000]/15 text-[#FF7000] px-1.5 py-0.5">{__t("Dinámicas")}</span></h3>
            {!compact && <p className="text-xs text-muted-foreground mt-0.5">{__t("Carteles con movimiento: portada con fecha, cartel de artistas, precio y entradas, cuenta regresiva y cómo llegar. Reordena u oculta cada pieza en Diseño.")}</p>}
          </div>
          <div className={grid} data-testid="preset-event-grid">{events.map(tile)}</div>
          <div className={`${compact ? "mt-3 mb-1.5" : "mt-6 mb-3"}`}><h3 className={`${compact ? "text-xs" : "text-sm"} font-bold`}>{__t("Otros estilos")}</h3></div>
        </>
      )}
      {isJob && (
        <>
          {[["formal", "💼 Formales"], ["informal", "✨ Informales"]].map(([tone, h]) => (
            <div key={tone}>
              <div className={`${compact ? "mb-1.5" : "mb-3"} ${tone === "informal" ? (compact ? "mt-3" : "mt-6") : ""}`} data-testid={`preset-job-heading-${tone}`}>
                <h3 className={`${compact ? "text-xs" : "text-sm"} font-bold`}>{__t(h)} <span className="text-[10px] font-semibold rounded-full bg-[#FF7000]/15 text-[#FF7000] px-1.5 py-0.5 ml-1">{__t("Empleo")}</span></h3>
                {!compact && tone === "formal" && <p className="text-xs text-muted-foreground mt-0.5">{__t("Plantillas de oferta de empleo con salario, requisitos, beneficios, pasos para postular e información legal según el país. Reordena u oculta cada pieza en Diseño.")}</p>}
              </div>
              <div className={grid} data-testid={`preset-job-grid-${tone}`}>{jobs.filter((p) => p.tone === tone).map(tile)}</div>
            </div>
          ))}
          <div className={`${compact ? "mt-3 mb-1.5" : "mt-6 mb-3"}`}><h3 className={`${compact ? "text-xs" : "text-sm"} font-bold`}>{__t("Otros estilos")}</h3></div>
        </>
      )}
      <div className={grid}>{classic.map(tile)}</div>
      {!isInvite && !isEvent && !isJob && <>
      <div className={`${compact ? "mt-3 mb-1.5" : "mt-6 mb-3"}`} data-testid="preset-showcase-heading">
        <h3 className={`${compact ? "text-xs" : "text-sm"} font-bold`}>{__t("Glamour y presentación personal")}</h3>
        {!compact && <p className="text-xs text-muted-foreground mt-0.5">{__t("Para modelos, fotógrafos, creadores, fitness y marcas personales. La fotografía es la protagonista.")}</p>}
      </div>
      <div className={grid}>{showcase.map(tile)}</div>
      </>}
      {showPremium && (
        <>
          <div className={`${compact ? "mt-3 mb-1.5" : "mt-6 mb-3"}`} data-testid="preset-premium-heading">
            <h3 className={`${compact ? "text-xs" : "text-sm"} font-bold inline-flex items-center gap-1.5`}><Sparkles className="w-3.5 h-3.5 text-amber-500" />{__t("Premium dinámicas")} <span className="text-[10px] font-semibold rounded-full bg-amber-400/20 text-amber-700 dark:text-amber-300 px-2 py-0.5">{__t("Premium")} US$ {PREMIUM_PRICE_USD} · 3D US$ 5 {__t("por tarjeta")}</span></h3>
            {!compact && <p className="text-xs text-muted-foreground mt-0.5">{__t("Fondo animado o con tu video, galería con videos, decoración viva y entrada animada. Las gratuitas siguen gratis; cada premium se compra por tarjeta.")}</p>}
          </div>
          <div className={grid}>{premium.map(tile)}</div>
          <div className={`${compact ? "mt-3 mb-1.5" : "mt-6 mb-3"}`} data-testid="preset-3d-heading">
            <h3 className={`${compact ? "text-xs" : "text-sm"} font-bold inline-flex items-center gap-1.5 flex-wrap`}><Sparkles className="w-3.5 h-3.5 text-fuchsia-500" />{__t("Efectos 3D")} <span className="text-[10px] font-semibold rounded-full bg-fuchsia-400/20 text-fuchsia-700 dark:text-fuchsia-300 px-2 py-0.5">US$ 5 · 500 {__t("Oro")} {__t("por tarjeta")}</span></h3>
            {!compact && <p className="text-xs text-muted-foreground mt-0.5">{__t("Escenas con profundidad real que se mueven al tocar la tarjeta o inclinar el teléfono: cristales, hiperespacio, synthwave, órbitas, holograma, lava, cubos y seda.")}</p>}
          </div>
          <div className={grid}>{premium3d.map(tile)}</div>
        </>
      )}
    </div>
  );
};

export default PresetPicker;
