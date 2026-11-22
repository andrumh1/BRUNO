/* Campos propios del tipo Restaurante: cocina, horario por día (ABIERTO/CERRADO automático), domicilios por zona y enlaces externos «Pedir también en». */
import React from "react";
import { Plus, Trash2, Link2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { t as __t } from "@/contexts/LanguageContext";

export const DAY_LABELS = { mon: "Lunes", tue: "Martes", wed: "Miércoles", thu: "Jueves", fri: "Viernes", sat: "Sábado", sun: "Domingo" };
export const emptyHours = () => Object.fromEntries(Object.keys(DAY_LABELS).map((d) => [d, d === "sun" ? [] : [{ open: "08:00", close: "20:00" }]]));
const Toggle = ({ on, onClick, testid }) => (
  <button type="button" onClick={onClick} className={`w-11 h-6 rounded-full transition-colors shrink-0 ${on ? "bg-primary" : "bg-gray-300"}`} data-testid={testid}><span className={`block w-5 h-5 bg-white rounded-full shadow-sm transition-transform ${on ? "translate-x-5" : "translate-x-0.5"}`} /></button>
);

export const HoursEditor = ({ hours, onChange }) => {
  const h = hours || emptyHours();
  const setDay = (d, ranges) => onChange({ ...h, [d]: ranges });
  return (
    <div className="space-y-2" data-testid="hours-editor">
      {Object.keys(DAY_LABELS).map((d) => (
        <div key={d} className="flex items-center gap-2 text-sm">
          <span className="w-20 shrink-0">{__t(DAY_LABELS[d])}</span>
          <Toggle on={(h[d] || []).length > 0} onClick={() => setDay(d, (h[d] || []).length ? [] : [{ open: "08:00", close: "20:00" }])} testid={`hours-toggle-${d}`} />
          {(h[d] || []).length ? (
            <div className="flex items-center gap-1 flex-1 min-w-0">
              <Input type="time" value={h[d][0].open} onChange={(e) => setDay(d, [{ ...h[d][0], open: e.target.value }])} className="h-8 text-xs px-2" data-testid={`hours-open-${d}`} />
              <span className="text-muted-foreground">–</span>
              <Input type="time" value={h[d][0].close} onChange={(e) => setDay(d, [{ ...h[d][0], close: e.target.value }])} className="h-8 text-xs px-2" data-testid={`hours-close-${d}`} />
            </div>
          ) : <span className="text-xs text-muted-foreground">{__t("Cerrado")}</span>}
        </div>
      ))}
      <p className="text-[11px] text-muted-foreground">{__t("Si la hora de cierre es menor que la de apertura, el turno cruza la medianoche. El estado ABIERTO/CERRADO se calcula solo.")}</p>
    </div>
  );
};

export const DeliveryZonesEditor = ({ zones, onChange }) => (
  <div className="space-y-2" data-testid="zones-editor">
    {(zones || []).length > 0 && <div className="grid grid-cols-[1fr_80px_90px_32px] gap-1.5 text-[10px] uppercase tracking-wide text-muted-foreground px-1"><span>{__t("Zona")}</span><span>{__t("Envío $")}</span><span>{__t("Pedido mín. $")}</span><span /></div>}
    {(zones || []).map((z, i) => (
      <div key={z.id || i} className="grid grid-cols-[1fr_80px_90px_32px] gap-1.5 items-center">
        <Input placeholder={__t("Zona (ej. Chapinero)")} value={z.name} onChange={(e) => onChange(zones.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} className="h-9 text-sm" data-testid={`zone-name-${i}`} />
        <Input type="number" min="0" step="0.5" placeholder={__t("Envío $")} value={z.fee} onChange={(e) => onChange(zones.map((x, j) => (j === i ? { ...x, fee: e.target.value } : x)))} className="h-9 text-sm px-2" data-testid={`zone-fee-${i}`} />
        <Input type="number" min="0" placeholder={__t("Mín. $")} value={z.min_order} onChange={(e) => onChange(zones.map((x, j) => (j === i ? { ...x, min_order: e.target.value } : x)))} className="h-9 text-sm px-2" data-testid={`zone-min-${i}`} />
        <button type="button" onClick={() => onChange(zones.filter((_, j) => j !== i))} className="text-destructive p-1"><Trash2 className="w-4 h-4" /></button>
      </div>
    ))}
    <Button type="button" size="sm" variant="outline" className="rounded-full" onClick={() => onChange([...(zones || []), { name: "", fee: "", min_order: "" }])} data-testid="zone-add"><Plus className="w-3.5 h-3.5 mr-1" />{__t("Agregar zona")}</Button>
  </div>
);

export const ExternalLinksEditor = ({ links, onChange }) => (
  <div className="space-y-2" data-testid="links-editor">
    {(links || []).map((l, i) => (
      <div key={i} className="grid grid-cols-[110px_1fr_32px] gap-1.5 items-center">
        <Input placeholder={__t("Nombre (Rappi…)")} value={l.name} onChange={(e) => onChange(links.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} className="h-9 text-sm" data-testid={`link-name-${i}`} />
        <Input placeholder="https://…" value={l.url} onChange={(e) => onChange(links.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} className="h-9 text-sm" data-testid={`link-url-${i}`} />
        <button type="button" onClick={() => onChange(links.filter((_, j) => j !== i))} className="text-destructive p-1"><Trash2 className="w-4 h-4" /></button>
      </div>
    ))}
    {(links || []).length < 8 && <Button type="button" size="sm" variant="outline" className="rounded-full" onClick={() => onChange([...(links || []), { name: "", url: "" }])} data-testid="link-add"><Link2 className="w-3.5 h-3.5 mr-1" />{__t("Agregar enlace")}</Button>}
    <p className="text-[11px] text-muted-foreground">{__t("Son enlaces salientes (Uber Eats, DoorDash, Rappi, WhatsApp, tu web): al tocarlos se abre la app o web externa.")}</p>
  </div>
);
