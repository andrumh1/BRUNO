/* Selector de plantillas propio de la Antesala: estilo base + presentación (cuadrícula / lista) de las tarjetas incluidas. */
import React from "react";
import { Check, LayoutGrid, List } from "lucide-react";
import { ANTESALA_TEMPLATES } from "@/lib/antesala";
import { applyPreset, DEFAULT_DESIGN } from "@/lib/cardDesign";
import { t as __t } from "@/contexts/LanguageContext";

const Mini = ({ tpl }) => {
  const d = applyPreset(DEFAULT_DESIGN, tpl.preset);
  const bg = d.background?.color || tpl.swatch[0];
  const fg = d.colors?.text || "#fff";
  const cells = tpl.layout === "grid" ? [0, 1, 2, 3] : [0, 1, 2];
  return (
    <div className="h-24 rounded-xl p-2 flex flex-col gap-1.5 overflow-hidden" style={{ background: bg, color: fg }}>
      <div className="h-2 w-1/2 rounded-full" style={{ background: `${fg}55` }} />
      <div className={tpl.layout === "grid" ? "grid grid-cols-2 gap-1 flex-1" : "flex flex-col gap-1 flex-1"}>
        {cells.map((i) => <div key={i} className={`rounded-md ${tpl.layout === "grid" ? "" : "h-3"}`} style={{ background: `${fg}22`, border: `1px solid ${fg}33` }} />)}
      </div>
    </div>
  );
};

export default function AntesalaTemplatePicker({ design, setPreset, updateDesign }) {
  const current = design?.antesala?.template;
  const pick = (tpl) => { setPreset(tpl.preset); updateDesign({ antesala: { template: tpl.id, layout: tpl.layout } }); };
  const setLayout = (layout) => updateDesign({ antesala: { ...(design?.antesala || {}), layout } });
  const layout = design?.antesala?.layout || "grid";
  return (
    <div className="space-y-3" data-testid="antesala-template-picker">
      <p className="text-[11px] text-muted-foreground">{__t("Plantillas pensadas para mostrar varias tarjetas en un solo enlace y QR.")}</p>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {ANTESALA_TEMPLATES.map((tpl) => { const active = current === tpl.id; return (
          <button key={tpl.id} type="button" onClick={() => pick(tpl)} className={`relative text-left rounded-2xl border-2 p-1.5 transition-all hover:-translate-y-0.5 ${active ? "border-primary shadow-lg shadow-primary/20" : "border-border/60"}`} data-testid={`antesala-template-${tpl.id}`} aria-pressed={active}>
            {active && <span className="absolute top-2.5 right-2.5 z-10 w-5 h-5 rounded-full bg-primary text-primary-foreground grid place-items-center"><Check className="w-3 h-3" /></span>}
            <Mini tpl={tpl} />
            <p className="text-xs font-semibold mt-1.5 px-0.5">{__t(tpl.name)}</p>
            <p className="text-[10px] text-muted-foreground px-0.5 leading-tight">{__t(tpl.desc)}</p>
          </button>
        ); })}
      </div>
      <div className="flex items-center gap-2" data-testid="antesala-layout">
        <span className="text-xs font-semibold text-foreground/80">{__t("Presentación")}</span>
        {[["grid", LayoutGrid, __t("Cuadrícula")], ["list", List, __t("Lista")]].map(([id, Icon, label]) => (
          <button key={id} type="button" onClick={() => setLayout(id)} className={`inline-flex items-center gap-1 h-8 px-3 rounded-full text-xs font-medium border ${layout === id ? "bg-primary text-primary-foreground border-primary" : "bg-background/60 border-border"}`} data-testid={`antesala-layout-${id}`}><Icon className="w-3.5 h-3.5" />{label}</button>
        ))}
      </div>
    </div>
  );
}
