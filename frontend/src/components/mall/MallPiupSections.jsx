/* Secciones PIUP · OVC del MALL (pestaña PIUP, planes BRUNO y acceso a la sección oficial). Extraídas tal cual del Marketplace: la pestaña PIUP sigue intacta. */
import React, { useState } from "react";
import { Link } from "react-router-dom";
import { OvcMark } from "@/components/brand/OvcAttribution";
import PiupProductCard from "@/components/piup/PiupProductCard";
import BrunoLoader from "@/components/bruno/BrunoLoader";
import { Button } from "@/components/ui/button";
import { ChevronRight, ChevronDown, Crown, Sparkles, Zap, BadgeCheck } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";

export const PiupTab = ({ catalog, navigate }) => {
  const [cat, setCat] = useState("all");
  if (!catalog) return <BrunoLoader fullScreen={false} className="rounded-3xl min-h-[300px]" />;
  const items = catalog.products.filter((p) => cat === "all" || p.category === cat);
  return (
    <div className="space-y-4" data-testid="marketplace-piup-tab">
      <div className="rounded-2xl border border-orange-300/50 bg-gradient-to-br from-orange-50 to-amber-50 dark:from-orange-950/20 dark:to-amber-950/10 p-4 flex items-start gap-3">
        <OvcMark size={40} />
        <div className="flex-1 text-sm">
          <p className="font-bold flex items-center gap-2">{__t("PIUP")} <span className="inline-flex items-center gap-1 rounded-full bg-orange-500 text-white px-2 py-0.5 text-[10px] font-bold uppercase"><BadgeCheck className="w-3 h-3" /> {__t("Oficial OVC")}</span></p>
          <p className="text-xs text-muted-foreground mt-0.5">{__t("Productos NFC fabricados y enviados por Octopus Vision Company. Catálogo, inventario y pedidos gestionados por OVC, separados de los productos de usuarios.")}</p>
        </div>
        <Button size="sm" variant="outline" className="rounded-full shrink-0" onClick={() => navigate("/mall/piup")} data-testid="piup-open-section">{__t("Ver sección")}</Button>
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {[{ id: "all", label: __t("Todos") }, ...(catalog.categories || [])].map((c) => (
          <button key={c.id} onClick={() => setCat(c.id)} className={`px-4 h-8 rounded-full text-xs font-semibold whitespace-nowrap ${cat === c.id ? "bg-orange-500 text-white" : "bg-muted"}`} data-testid={`mkt-piup-cat-${c.id}`}>{c.label}</button>
        ))}
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3" data-testid="mkt-piup-grid">
        {items.map((p) => <PiupProductCard key={p.id} product={p} onOpen={() => navigate(`/mall/piup?product=${p.id}`)} />)}
      </div>
    </div>
  );
};

/** Planes BRUNO (minimizados) + acceso a la sección PIUP oficial, como en el Marketplace. */
export const PiupCommunitySections = ({ subscriptions, piupProducts, piupGroups, billing, setBilling, plansOpen, setPlansOpen, onOpenPiup, navigate }) => (
  <div className="space-y-6">
            {/* Subscriptions — minimizadas como la sección PIUP: una fila compacta que se despliega */}
            <div data-testid="plans-section">
              <button onClick={() => setPlansOpen((v) => !v)} aria-expanded={plansOpen} className="w-full rounded-2xl border border-yellow-400/40 bg-gradient-to-r from-yellow-50 to-amber-50/60 dark:from-yellow-950/20 dark:to-amber-950/10 p-4 flex items-center gap-3 text-left hover:shadow-md transition-shadow" data-testid="plans-section-toggle">
                <span className="w-9 h-9 rounded-full bg-yellow-500/15 grid place-items-center shrink-0"><Crown className="w-5 h-5 text-yellow-500" /></span>
                <div className="flex-1 min-w-0">
                  <p className="font-bold">{__t("Suscripciones BRUNO")}</p>
                  <p className="text-xs text-muted-foreground truncate" data-testid="plans-section-summary">
                    {subscriptions.length ? subscriptions.map((b) => `${b.icon} ${b.brand} desde $${Math.min(...b.plans.map((p) => p.monthly)).toLocaleString("en-US")}/mes`).join(" · ") : __t("Planes mensuales y anuales para tu BRUNO")}
                  </p>
                </div>
                <ChevronDown className={`w-5 h-5 text-muted-foreground shrink-0 transition-transform ${plansOpen ? "rotate-180" : ""}`} />
              </button>
              {plansOpen && (
              <div className="mt-4" data-testid="plans-section-body">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-1 p-1 rounded-full bg-muted w-fit" data-testid="billing-toggle">
                  {[{ id: "monthly", label: __t("Mensual") }, { id: "yearly", label: __t("Anual · 2 meses gratis") }].map((b) => (
                    <button key={b.id} onClick={() => setBilling(b.id)} className={`px-4 h-8 rounded-full text-xs font-semibold transition-colors ${billing === b.id ? "bg-primary text-white" : "text-muted-foreground"}`} data-testid={`billing-${b.id}`}>{b.label}</button>
                  ))}
                </div>
                <Link to="/store" className="text-sm text-primary hover:underline flex items-center gap-1" data-testid="plans-store-link">
                  {__t("Ver tienda")} <ChevronRight className="w-4 h-4" />
                </Link>
              </div>
              <div className="space-y-6">
                {subscriptions.map((brand) => (
                  <div key={brand.brand_id} data-testid={`plans-${brand.brand_id}`}>
                    <div className="flex items-center gap-2 mb-3">
                      <span className="text-xl">{brand.icon}</span>
                      <h3 className="font-bold" style={{ color: brand.color }}>{brand.brand}</h3>
                      <span className="text-xs text-muted-foreground">· {brand.tagline}</span>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      {brand.plans.map((sub) => (
                        <div key={sub.id} className={`relative p-4 rounded-2xl border-2 transition-all hover:shadow-lg cursor-pointer ${sub.popular ? "bg-primary/5" : "border-border"}`} style={sub.popular ? { borderColor: brand.color } : undefined} onClick={() => navigate("/store")} data-testid={`plan-${sub.id}`}>
                        {sub.popular && <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 text-white text-[10px] font-bold rounded-full" style={{ background: brand.color }}>{__t("POPULAR")}</div>}
                        <h4 className="font-bold">{sub.name}</h4>
                        <div className="text-2xl font-bold mt-1" style={{ color: brand.color }} data-testid={`plan-price-${sub.id}`}>
                          ${(billing === "monthly" ? sub.monthly : sub.yearly).toLocaleString("en-US")}<span className="text-xs text-muted-foreground font-medium">/{billing === "monthly" ? "mes" : "año"}</span>
                        </div>
                        {billing === "yearly" && <p className="text-[10px] text-muted-foreground">≈ ${Math.round(sub.yearly / 12)}/mes</p>}
                        <p className="text-xs text-muted-foreground mt-2 flex items-start gap-1.5"><Zap className="w-3 h-3 text-primary mt-0.5 shrink-0" />{sub.summary}</p>
                      </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              </div>
              )}
            </div>

            {/* Acceso a la sección PIUP oficial */}
            <button onClick={() => onOpenPiup()} className="w-full rounded-2xl border border-orange-300/60 bg-gradient-to-r from-orange-50 to-amber-50 dark:from-orange-950/30 dark:to-amber-950/10 p-4 flex items-center gap-3 text-left hover:shadow-md transition-shadow" data-testid="piup-section-cta">
              <OvcMark size={36} />
              <div className="flex-1 min-w-0">
                <p className="font-bold flex items-center gap-2">{__t("PIUP")} <span className="inline-flex items-center gap-1 rounded-full bg-orange-500 text-white px-2 py-0.5 text-[10px] font-bold uppercase"><BadgeCheck className="w-3 h-3" /> {__t("Oficial OVC")}</span></p>
                <p className="text-xs text-muted-foreground">{__t("Tags y tarjetas NFC de Octopus Vision Company · sección exclusiva, separada de las tiendas de la comunidad")}</p>
              </div>
              <ChevronRight className="w-5 h-5 text-muted-foreground shrink-0" />
            </button>

            {/* PIUP Products */}
            {false && piupProducts.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-bold flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-orange-500" />
                    {__t("Productos PIUP Oficiales")}
                  </h2>
                  <Link to="/store" className="text-sm text-primary hover:underline flex items-center gap-1">
                    {__t("Ver todos")} <ChevronRight className="w-4 h-4" />
                  </Link>
                </div>
                <p className="text-xs text-muted-foreground mb-3">{__t("Medidas:")} <b>C</b> {__t("círculo ·")} <b>U</b> {__t("cuadrado ·")} <b>R</b> {__t("rectángulo — 1 = 1x1 · 2 = 3x3 · 3 = 5x5 · 4 = 7x7 · 5 = 3x5 · 6 = 4x7 · 7 = tarjeta ID")}</p>
                <div className="space-y-5">
                  {piupGroups.map((g) => {
                    const items = piupProducts.filter((p) => p.group === g.id);
                    if (!items.length) return null;
                    return (
                      <div key={g.id} data-testid={`piup-group-${g.id}`}>
                        <h3 className="font-semibold text-sm mb-2 flex items-center gap-1.5"><span>{g.icon}</span>{g.name}<span className="text-xs text-muted-foreground font-normal">· {items.length} productos</span></h3>
                        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                          {items.map((product) => (
                            <div key={product.id} className="bg-gradient-to-br from-orange-50 to-orange-100 dark:from-orange-950/30 dark:to-orange-900/20 rounded-xl p-3 cursor-pointer hover:shadow-lg transition-all border border-orange-200 dark:border-orange-800 flex flex-col" onClick={() => navigate("/store")} data-testid={`piup-product-${product.id}`}>
                              <p className="font-semibold text-sm leading-snug line-clamp-2">{product.name.replace(/^PIUP /, "")}</p>
                              <p className="text-[11px] text-muted-foreground mt-1 line-clamp-3 flex-1">{product.description}</p>
                              <div className="flex flex-wrap gap-1 mt-2" data-testid={`piup-sizes-${product.id}`}>
                                {product.sizes.map((c) => <span key={c} className="px-1.5 h-5 rounded-md bg-white/70 dark:bg-black/30 text-[10px] font-bold tabular-nums border border-orange-300/60">{c}</span>)}
                              </div>
                              <div className="flex items-center justify-between mt-2">
                                <span className="text-primary font-bold text-sm">desde ${product.price}</span>
                                <span className="text-[10px] bg-orange-500 text-white px-2 py-0.5 rounded-full">{product.options_count} {product.options_count === 1 ? __t("opción") : "opciones"}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
  </div>
);
