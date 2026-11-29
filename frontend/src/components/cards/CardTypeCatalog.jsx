/* «Crear tarjeta»: catálogo de tipos con lo que incluye cada uno, su precio real (servidor) y las subtarjetas disponibles (Sección 1). */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { User, Store, Building2, CalendarDays, Mail, Briefcase, Users, Wrench, Hammer, MapPin, FileText, ShieldCheck, PawPrint, Layers, Check, Loader2, Sparkles } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const ICONS = { personal: User, negocio: Store, empresarial: Building2, evento: CalendarDays, invitacion: Mail, oferta_trabajo: Briefcase, busqueda_personal: Users, solicitud_servicio: Wrench, servicios: Hammer, lugares: MapPin, curriculum: FileText, guardian: ShieldCheck, mascotas: PawPrint, antesala: Layers };

export const PriceBadge = ({ item, market }) => {
  if (!item.paid) return <span className="rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 text-[11px] font-bold" data-testid={`type-price-${item.id}`}>{item.note ? __t(item.note.es) : __t("Gratis")}</span>;
  const local = item.price?.local;
  return (
    <span className="rounded-full bg-primary/15 text-primary px-2 py-0.5 text-[11px] font-bold" data-testid={`type-price-${item.id}`}>
      {market === "CO" && local ? local.label : item.price?.usd_label} · {item.price?.octo_a} {__t("Oro")}
    </span>
  );
};

export default function CardTypeCatalog({ onPick, market: marketProp }) {
  const navigate = useNavigate();
  const { language } = useLanguage();
  const [data, setData] = useState(null);
  const [market, setMarket] = useState(marketProp || "US");
  useEffect(() => { axios.get(`${API}/card-activation/catalog`, { params: { market } }).then((r) => setData(r.data)).catch(() => setData({ items: [], error: true })); }, [market]);
  const L = (o) => (o ? o[language === "en" ? "en" : "es"] || o.es : "");
  const go = (item) => {
    if (item.route === "events") return navigate("/events");
    if (item.route === "antesala") return navigate("/cards/new?type=antesala");
    onPick ? onPick(item.id) : navigate(`/cards/new?type=${item.id}`);
  };
  if (!data) return <div className="py-16 grid place-items-center" data-testid="type-catalog-loading"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
  const paidOn = data.features?.paid_cards;
  return (
    <div data-testid="card-type-catalog">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{__t("Crear tarjeta")}</h1>
          <p className="text-sm text-muted-foreground mt-1">{__t("Elige un tipo: verás qué incluye, cuánto cuesta y qué subtarjetas puedes activar.")}</p>
        </div>
        {paidOn && (
          <div className="inline-flex rounded-full border border-border bg-background/70 p-1 text-xs" data-testid="type-catalog-market">
            {[["US", "US$"], ["CO", "COP"]].map(([m, l]) => <button key={m} type="button" onClick={() => setMarket(m)} className={`px-3 h-7 rounded-full font-semibold ${market === m ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`} data-testid={`type-catalog-market-${m}`}>{l}</button>)}
          </div>
        )}
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {data.items.map((item) => {
          const Icon = ICONS[item.id] || Layers;
          return (
            <button key={item.id} type="button" onClick={() => go(item)} className="group text-left rounded-2xl border border-border/70 bg-background/60 backdrop-blur p-4 hover:border-primary/50 hover:-translate-y-0.5 transition-all" data-testid={`type-card-${item.id}`}>
              <div className="flex items-start gap-3">
                <span className="w-11 h-11 rounded-2xl bg-primary/10 text-primary grid place-items-center shrink-0"><Icon className="w-5 h-5" /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap"><span className="font-bold">{L(item.name)}</span><PriceBadge item={item} market={market} /></div>
                  <p className="text-xs text-muted-foreground mt-1 leading-snug">{L(item.desc)}</p>
                </div>
              </div>
              <ul className="mt-3 space-y-1 text-[11px] text-muted-foreground">
                <li className="flex items-center gap-1.5"><Check className="w-3 h-3 text-emerald-500" />{__t("Plantilla base incluida")} · {__t("todas las plantillas gratuitas")}</li>
                {item.subcards > 0 && <li className="flex items-center gap-1.5" data-testid={`type-subcards-${item.id}`}><Check className="w-3 h-3 text-emerald-500" />{item.subcards} {__t("subtarjetas incluidas sin cobro adicional")}</li>}
                <li className="flex items-center gap-1.5"><Sparkles className="w-3 h-3 text-amber-500" />{__t("Plantillas premium opcionales: US$3 o 300 Oro")}</li>
              </ul>
              {item.paid && market === "CO" && !item.price?.local && <p className="mt-2 text-[10px] text-amber-700 dark:text-amber-300" data-testid={`type-foreign-${item.id}`}>{__t("Sin tarifa en COP todavía: se cobra US$5 (dólares) con tarjeta, o 500 Octo Oro. Puedes guardar el borrador.")}</p>}
            </button>
          );
        })}
      </div>
      {data.rule && <p className="mt-5 text-xs text-muted-foreground" data-testid="type-catalog-rule">{L(data.rule)}</p>}
    </div>
  );
}
