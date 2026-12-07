import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Sparkles, Loader2, ChevronRight } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { t as __t } from "@/contexts/LanguageContext";
import { ScaledPreview } from "@/components/cards/builder/PresetPicker";
import { DEFAULT_DESIGN, SAMPLE_DATA, applyPreset } from "@/lib/cardDesign";
import { PREMIUM_TEMPLATES, PREMIUM_PRICE_USD, PREMIUM_PRICE_OCTO_A } from "@/lib/premiumTemplates";

/** Sección PREMIUM de la galería pública: 8 plantillas dinámicas con su precio por tarjeta (las gratuitas de arriba no cambian). */
export function PremiumExamplesSection({ lang = "es", compact = false }) {
  const en = lang === "en";
  const navigate = useNavigate();
  const sample = { ...SAMPLE_DATA, title: en ? "Your name" : "Tu nombre", subtitle: en ? "Premium card" : __t("Tarjeta premium") };
  return (
    <section className="rounded-3xl border border-amber-400/30 bg-gradient-to-b from-amber-400/10 to-transparent p-4" data-testid="premium-examples-section">
      <div className="flex items-start justify-between gap-2 mb-3">
        <div>
          <h2 className="text-base md:text-lg font-bold inline-flex items-center gap-2"><Sparkles className="w-4 h-4 text-amber-500" />{en ? "Premium dynamic templates" : __t("Plantillas Premium dinámicas")}</h2>
          <p className="text-xs text-muted-foreground mt-0.5">{en ? "Animated background or your own short video, gallery with videos, living decoration and animated entrance. One purchase per card." : __t("Fondo animado o con tu video corto, galería con videos, decoración viva y entrada animada. Una compra por tarjeta.")}</p>
        </div>
        <span className="shrink-0 rounded-full bg-amber-400 text-black text-[11px] font-bold px-2.5 py-1" data-testid="premium-examples-price">US$ {PREMIUM_PRICE_USD} · {PREMIUM_PRICE_OCTO_A} Oro</span>
      </div>
      <div className={`grid gap-3 ${compact ? "grid-cols-2 md:grid-cols-4" : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4"}`} data-testid="premium-examples-grid">
        {PREMIUM_TEMPLATES.map((t) => (
          <div key={t.id} role="link" tabIndex={0} onClick={() => navigate(`/cards/examples/personal?template=${t.id}`)} onKeyDown={(e) => e.key === "Enter" && navigate(`/cards/examples/personal?template=${t.id}`)} className="group cursor-pointer rounded-2xl border border-amber-400/40 bg-card/60 p-1.5 hover:-translate-y-0.5 transition-transform" data-testid={`premium-example-${t.id}`}>
            <div className="relative">
              <span className="absolute top-1.5 left-1.5 z-10 rounded-full bg-amber-400 text-black text-[9px] font-bold px-1.5 py-0.5 inline-flex items-center gap-0.5"><Sparkles className="w-2.5 h-2.5" />Premium</span>
              <ScaledPreview data={sample} design={applyPreset(DEFAULT_DESIGN, t.id)} className="h-40 rounded-xl bg-black/40" />
            </div>
            <div className="px-1 pt-1.5 pb-0.5"><p className="text-xs font-semibold leading-tight">{__t(t.name)}</p><p className="text-[10px] text-muted-foreground leading-tight">{__t(t.desc)}</p></div>
          </div>
        ))}
      </div>
      <p className="text-[10px] text-muted-foreground mt-3">{en ? "Free templates stay free. Pay in USD (Stripe) or 300 Octo Gold; Silver and Bronze are not accepted." : "Las plantillas gratuitas siguen gratis. Se paga en US$ (Stripe) o con 300 Octo Oro; no se acepta Plata ni Bronce."}</p>
    </section>
  );
}

const API = process.env.REACT_APP_BACKEND_URL + "/api";
const T = {
  es: { title: __t("Inspírate con ejemplos"), desc: __t("Explora tarjetas completas y elige cómo quieres presentarte."), see: "Ver ejemplos", fict: "Ejemplo ficticio", templates: "plantillas", back: "Volver", error: "No se pudieron cargar los ejemplos", retry: "Reintentar" },
  en: { title: __t("Get inspired by examples"), desc: __t("Explore complete cards and choose how you want to present yourself."), see: "See examples", fict: "Fictional example", templates: "templates", back: "Back", error: "Examples could not be loaded", retry: "Retry" },
};
export const exT = (lang) => T[lang] || T.es;

/** Cuadrícula de tipos con su ejemplo (reutilizable en «Crear tarjetas» y en /cards/examples). */
export function ExamplesGrid({ compact = false }) {
  const { language } = useLanguage();
  const t = exT(language);
  const [data, setData] = useState(null);
  const [err, setErr] = useState(false);
  const load = () => { setErr(false); axios.get(`${API}/card-examples`, { params: { lang: language } }).then((r) => setData(r.data)).catch(() => setErr(true)); };
  useEffect(load, [language]); // eslint-disable-line react-hooks/exhaustive-deps
  if (err) return <div className="text-center py-8 text-sm text-muted-foreground" data-testid="examples-error">{t.error} · <button onClick={load} className="text-primary font-semibold">{t.retry}</button></div>;
  if (!data) return <div className="py-10 grid place-items-center" data-testid="examples-loading"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>;
  return (
    <div className={`grid gap-3 ${compact ? "grid-cols-2 md:grid-cols-3" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"}`} data-testid="examples-grid">
      {data.items.map((it) => (
        <Link key={it.example_id || it.type} to={`/cards/examples/${it.example_id || it.type}`} data-testid={`example-tile-${it.example_id || it.type}`} onClick={() => { try { sessionStorage.setItem("bruno_examples_last", it.example_id || it.type); } catch { /* ignore */ } }} className="group relative rounded-2xl overflow-hidden border border-border/40 bg-card/55 backdrop-blur-md hover:-translate-y-0.5 transition-transform focus-visible:ring-2 focus-visible:ring-primary outline-none" aria-label={`${t.see}: ${it.name}`}>
          <div className="relative aspect-[16/10] bg-black/50"><img src={it.cover} alt="" className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" loading="lazy" /><img src={it.avatar} alt="" className="absolute -bottom-4 left-3 w-11 h-11 rounded-xl object-cover ring-2 ring-background shadow" loading="lazy" /><span className="absolute top-2 right-2 rounded-full bg-black/55 text-white text-[9px] font-semibold px-2 py-0.5">{t.fict}</span></div>
          <div className="pt-6 px-3 pb-3"><p className="text-sm font-bold leading-tight">{it.name}</p>{!compact && <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{it.description}</p>}<p className="text-[11px] text-primary font-semibold mt-1.5 inline-flex items-center gap-0.5" data-testid={`example-count-${it.type}`}>{t.see} · {it.template_count ?? it.presets.length} {(it.template_count ?? it.presets.length) === 1 ? t.templates.replace(/s$/, "") : t.templates}{it.premium_count ? <span className="text-amber-600 dark:text-amber-300 font-bold">&nbsp;· ✦ {it.premium_count} premium</span> : null}<ChevronRight className="w-3 h-3" /></p></div>
        </Link>
      ))}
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
  useEffect(() => { const last = sessionStorage.getItem("bruno_examples_last"); if (last) setTimeout(() => document.querySelector(`[data-testid="example-tile-${last}"]`)?.scrollIntoView({ block: "center" }), 150); }, []);
  return (
    <div className="min-h-screen bg-background" data-testid="card-examples-page" style={{ paddingBottom: "calc(var(--content-bottom, 96px) + 16px)" }}>
      <header className="sticky top-0 z-30 bruno-glass border-b border-border/40"><div className="max-w-5xl mx-auto h-14 px-3 flex items-center gap-2"><button onClick={() => navigate(-1)} className="w-10 h-10 rounded-full grid place-items-center hover:bg-foreground/[0.06]" aria-label={t.back} data-testid="examples-back"><ArrowLeft className="w-5 h-5" /></button><h1 className="text-base font-bold flex items-center gap-1.5"><Sparkles className="w-4 h-4 text-primary" />{t.title}</h1></div></header>
      <main className="max-w-5xl mx-auto px-4 pt-4 space-y-6"><p className="text-sm text-muted-foreground">{__t(t.desc)}</p><ExamplesGrid /><PremiumExamplesSection lang={language} /></main>
    </div>
  );
}
