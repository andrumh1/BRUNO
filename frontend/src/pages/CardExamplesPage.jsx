import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Sparkles, Loader2, ChevronRight, CreditCard, LayoutGrid, Grid3x3, List } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { t as __t } from "@/contexts/LanguageContext";
import { ScaledPreview } from "@/components/cards/builder/PresetPicker";
import { DEFAULT_DESIGN, SAMPLE_DATA, applyPreset } from "@/lib/cardDesign";
import { PREMIUM_TEMPLATES, PREMIUM_PRICE_USD, PREMIUM_PRICE_OCTO_A } from "@/lib/premiumTemplates";
import ExampleSheet from "@/components/cards/ExampleSheet";

/** Sección PREMIUM de la galería pública: 8 plantillas dinámicas con su precio por tarjeta (las gratuitas de arriba no cambian). */
export function PremiumExamplesSection({ lang = "es", compact = false, view = "medium" }) {
  const en = lang === "en";
  const navigate = useNavigate();
  const sample = { ...SAMPLE_DATA, title: en ? "Your name" : "Tu nombre", subtitle: en ? "Premium card" : __t("Tarjeta premium") };
  const [sheet, setSheet] = useState(null);
  void navigate;
  return (
    <section className="rounded-3xl border border-amber-400/30 bg-gradient-to-b from-amber-400/10 to-transparent p-4" data-testid="premium-examples-section">
      <div className="flex items-start justify-between gap-2 mb-3">
        <div>
          <h2 className="text-base md:text-lg font-bold inline-flex items-center gap-2"><Sparkles className="w-4 h-4 text-amber-500" />{en ? "Premium dynamic templates" : __t("Plantillas Premium dinámicas")}</h2>
          <p className="text-xs text-muted-foreground mt-0.5">{en ? "Animated background or your own short video, gallery with videos, living decoration and animated entrance. One purchase per card." : __t("Fondo animado o con tu video corto, galería con videos, decoración viva y entrada animada. Una compra por tarjeta.")}</p>
        </div>
        <span className="shrink-0 rounded-full bg-amber-400 text-black text-[11px] font-bold px-2.5 py-1" data-testid="premium-examples-price">US$ {PREMIUM_PRICE_USD} · {PREMIUM_PRICE_OCTO_A} Oro</span>
      </div>
      <div className={`grid ${compact ? "gap-3 grid-cols-2 md:grid-cols-4" : view === "small" || view === "list" ? "gap-2 grid-cols-3 sm:grid-cols-4 lg:grid-cols-6" : "gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4"}`} data-testid="premium-examples-grid">
        {PREMIUM_TEMPLATES.map((t) => (
          <div key={t.id} role="button" tabIndex={0} onClick={() => setSheet(t.id)} onKeyDown={(e) => e.key === "Enter" && setSheet(t.id)} className="group cursor-pointer rounded-2xl border border-amber-400/40 bg-card/60 p-1.5 hover:-translate-y-0.5 transition-transform" data-testid={`premium-example-${t.id}`}>
            <div className="relative">
              <span className="absolute top-1.5 left-1.5 z-10 rounded-full bg-amber-400 text-black text-[9px] font-bold px-1.5 py-0.5 inline-flex items-center gap-0.5"><Sparkles className="w-2.5 h-2.5" />Premium</span>
              <ScaledPreview data={sample} design={applyPreset(DEFAULT_DESIGN, t.id)} className={`${!compact && (view === "small" || view === "list") ? "h-28" : "h-40"} rounded-xl bg-black/40`} />
            </div>
            <div className="px-1 pt-1.5 pb-0.5"><p className="text-xs font-semibold leading-tight">{__t(t.name)}</p><p className="text-[10px] text-muted-foreground leading-tight">{__t(t.desc)}</p></div>
          </div>
        ))}
      </div>
      {sheet && <ExampleSheet type="personal" template={sheet} language={lang} onClose={() => setSheet(null)} />}
      <p className="text-[10px] text-muted-foreground mt-3">{en ? "Free templates stay free. Pay in USD (Stripe) or 300 Octo Gold; Silver and Bronze are not accepted." : "Las plantillas gratuitas siguen gratis. Se paga en US$ (Stripe) o con 300 Octo Oro; no se acepta Plata ni Bronce."}</p>
    </section>
  );
}

const API = process.env.REACT_APP_BACKEND_URL + "/api";
const T = {
  es: { title: __t("Inspírate con ejemplos"), desc: __t("Explora tarjetas completas y elige cómo quieres presentarte."), see: "Ver ejemplos", fict: "Ejemplo ficticio", templates: "plantillas", back: "Volver", error: "No se pudieron cargar los ejemplos", retry: "Reintentar" },
  en: { title: __t("Get inspired by examples"), desc: __t("Explore complete cards and choose how you want to present yourself."), see: "See examples", fict: "Fictional example", templates: "templates", back: "Back", error: "Examples could not be loaded", retry: "Retry" },
};
export const exT = (lang) => T[lang] || Object.fromEntries(Object.entries(T.es).map(([k, v]) => [k, typeof v === "string" ? __t(v) : v]));

/** Cuadrícula de tipos con su ejemplo (reutilizable en «Crear tarjetas» y en /cards/examples). */
/** Tamaños de vista: ID (forma de tarjeta), medianos, pequeños y lista alargada. */
export const EXAMPLE_VIEWS = [["id", "Tamaño ID", CreditCard], ["medium", "Medianos", LayoutGrid], ["small", "Pequeños", Grid3x3], ["list", "Lista", List]];
const GRID_BY_VIEW = { id: "gap-3 grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-3", medium: "gap-3 grid-cols-2 min-[480px]:grid-cols-3 lg:grid-cols-4", small: "gap-2 grid-cols-3 min-[480px]:grid-cols-4 sm:grid-cols-5 lg:grid-cols-6", list: "gap-2 grid-cols-1 lg:grid-cols-2" };
const IMG_BY_VIEW = { id: "aspect-[1.586/1]", medium: "aspect-[4/3]", small: "aspect-square" };

export function ExamplesGrid({ compact = false, view: viewProp }) {
  const view = compact ? "medium" : viewProp || "medium";
  const { language } = useLanguage();
  const t = exT(language);
  const [data, setData] = useState(null);
  const [err, setErr] = useState(false);
  const [sheet, setSheet] = useState(null);
  const load = () => { setErr(false); axios.get(`${API}/card-examples`, { params: { lang: language } }).then((r) => setData(r.data)).catch(() => setErr(true)); };
  useEffect(load, [language]); // eslint-disable-line react-hooks/exhaustive-deps
  if (err) return <div className="text-center py-8 text-sm text-muted-foreground" data-testid="examples-error">{t.error} · <button onClick={load} className="text-primary font-semibold">{t.retry}</button></div>;
  if (!data) return <div className="py-10 grid place-items-center" data-testid="examples-loading"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>;
  // tocar un ejemplo abre el desplegable (la página propia queda para enlaces y QR)
  const remember = (it, e) => { try { sessionStorage.setItem("bruno_examples_last", it.example_id || it.type); } catch { /* ignore */ } if (e && !e.metaKey && !e.ctrlKey) { e.preventDefault(); setSheet(it.example_id || it.type); } };
  const count = (it) => it.template_count ?? it.presets.length;
  const meta = (it) => <>{t.see} · {count(it)} {count(it) === 1 ? t.templates.replace(/s$/, "") : t.templates}{it.premium_count ? <span className="text-amber-600 dark:text-amber-300 font-bold">&nbsp;· ✦ {it.premium_count}</span> : null}</>;
  return (
    <div className={`grid ${compact ? "gap-3 grid-cols-2 md:grid-cols-3" : GRID_BY_VIEW[view]}`} data-testid="examples-grid" data-view={view}>
      {data.items.map((it) => view === "list" ? (
        // lista alargada: miniatura a la izquierda y la información a la derecha
        <Link key={it.example_id || it.type} to={`/cards/examples/${it.example_id || it.type}`} data-testid={`example-tile-${it.example_id || it.type}`} onClick={(e) => remember(it, e)} className="group flex items-center gap-3 rounded-2xl border border-border/40 bg-card/55 backdrop-blur-md p-2 pr-3 hover:bg-card/80 transition-colors focus-visible:ring-2 focus-visible:ring-primary outline-none" aria-label={`${t.see}: ${it.name}`}>
          <span className="relative w-28 shrink-0 aspect-[1.586/1] rounded-xl overflow-hidden bg-black/50"><img src={it.cover} alt="" className="w-full h-full object-cover" loading="lazy" /><img src={it.avatar} alt="" className="absolute bottom-1 left-1 w-7 h-7 rounded-lg object-cover ring-2 ring-background" loading="lazy" /></span>
          <span className="min-w-0 flex-1"><b className="block text-sm leading-tight truncate">{__t(it.name)}</b><span className="block text-xs text-muted-foreground line-clamp-1">{__t(it.description)}</span><span className="text-[11px] text-primary font-semibold mt-0.5 inline-flex items-center gap-0.5" data-testid={`example-count-${it.type}`}>{meta(it)}</span></span>
          <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
        </Link>
      ) : (
        <Link key={it.example_id || it.type} to={`/cards/examples/${it.example_id || it.type}`} data-testid={`example-tile-${it.example_id || it.type}`} onClick={(e) => remember(it, e)} className="group relative rounded-2xl overflow-hidden border border-border/40 bg-card/55 backdrop-blur-md hover:-translate-y-0.5 transition-transform focus-visible:ring-2 focus-visible:ring-primary outline-none flex flex-col" aria-label={`${t.see}: ${it.name}`}>
          <div className={`relative ${compact ? "aspect-[16/10]" : IMG_BY_VIEW[view]} bg-black/50`}><img src={it.cover} alt="" className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" loading="lazy" />
            <img src={it.avatar} alt="" className={`absolute left-2 rounded-lg object-cover ring-2 ring-background shadow ${view === "small" ? "-bottom-3 w-8 h-8" : "-bottom-4 w-10 h-10"}`} loading="lazy" />
            {view !== "small" && <span className="absolute top-1.5 right-1.5 rounded-full bg-black/55 text-white text-[9px] font-semibold px-2 py-0.5">{t.fict}</span>}</div>
          <div className={view === "small" ? "pt-4 px-2 pb-2" : "pt-5 px-2.5 pb-2.5"}>
            <p className={`${view === "small" ? "text-[12px]" : "text-sm"} font-bold leading-tight line-clamp-1`}>{__t(it.name)}</p>
            {view === "medium" && !compact && <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{__t(it.description)}</p>}
            {view !== "small" ? <p className="text-[11px] text-primary font-semibold mt-1 inline-flex items-center gap-0.5 flex-wrap" data-testid={`example-count-${it.type}`}>{meta(it)}<ChevronRight className="w-3 h-3" /></p>
              : <p className="text-[10px] text-primary font-semibold mt-0.5" data-testid={`example-count-${it.type}`}>{count(it)} {t.templates}</p>}
          </div>
        </Link>
      ))}
      {sheet && <ExampleSheet type={sheet} language={language} onClose={() => setSheet(null)} />}
    </div>
  );
}

export default function CardExamplesPage() {
  const { language } = useLanguage();
  const t = exT(language);
  const navigate = useNavigate();
  // Ejemplo premium sin tipo elegido (/cards/examples?template=aurora o #premium-aurora) → tarjeta de PERSONA por defecto
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("template") || (window.location.hash.match(/^#premium-([a-z]+)$/i) || [])[1];
    if (q) navigate(`/cards/examples/personal?template=${encodeURIComponent(q)}`, { replace: true });
  }, [navigate]);
  const [view, setView] = useState(() => { try { const v = localStorage.getItem("bruno_examples_view"); return EXAMPLE_VIEWS.some(([k]) => k === v) ? v : "medium"; } catch { return "medium"; } });
  const pickView = (v) => { setView(v); try { localStorage.setItem("bruno_examples_view", v); } catch { /* ignore */ } };
  useEffect(() => { const last = sessionStorage.getItem("bruno_examples_last"); if (last) setTimeout(() => document.querySelector(`[data-testid="example-tile-${last}"]`)?.scrollIntoView({ block: "center" }), 150); }, []);
  return (
    <div className="min-h-screen bg-background" data-testid="card-examples-page" style={{ paddingBottom: "calc(var(--content-bottom, 96px) + 16px)" }}>
      <header className="sticky top-0 z-30 bruno-glass border-b border-border/40"><div className="max-w-5xl mx-auto h-14 px-3 flex items-center gap-2"><button onClick={() => navigate(-1)} className="w-10 h-10 rounded-full grid place-items-center hover:bg-foreground/[0.06]" aria-label={t.back} data-testid="examples-back"><ArrowLeft className="w-5 h-5" /></button><h1 className="text-base font-bold flex items-center gap-1.5 min-w-0 flex-1 truncate"><Sparkles className="w-4 h-4 text-primary shrink-0" />{t.title}</h1>
        {/* tamaño de los cuadros: ID · medianos · pequeños · lista */}
        <div className="flex rounded-full bg-muted/70 p-0.5 shrink-0" role="radiogroup" aria-label={__t("Tamaño de los cuadros")} data-testid="examples-view">
          {EXAMPLE_VIEWS.map(([k, label, Icon]) => <button type="button" key={k} role="radio" aria-checked={view === k} onClick={() => pickView(k)} title={__t(label)} aria-label={__t(label)} className={`w-8 h-8 rounded-full grid place-items-center transition-colors ${view === k ? "bg-primary text-white" : "text-muted-foreground hover:text-foreground"}`} data-testid={`examples-view-${k}`}><Icon className="w-4 h-4" /></button>)}
        </div></div></header>
      <main className="max-w-5xl mx-auto px-4 pt-4 space-y-6"><p className="text-sm text-muted-foreground">{__t(t.desc)}</p><ExamplesGrid view={view} /><PremiumExamplesSection lang={language} view={view} /></main>
    </div>
  );
}
