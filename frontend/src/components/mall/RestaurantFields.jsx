/* Campos propios del tipo Restaurante: cocina, horario por día (ABIERTO/CERRADO automático), domicilios por zona y enlaces externos «Pedir también en». */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { Plus, Trash2, Link2, CalendarX, Bike } from "lucide-react";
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
  const all24 = Object.keys(DAY_LABELS).every((d) => (h[d] || []).some((r) => r.open === "00:00" && r.close === "23:59"));
  return (
    <div className="space-y-2" data-testid="hours-editor">
      {/* Atajo: abierto 24 horas (en el B-Mall 3D la fachada muestra «24 H», luces y vendedor siempre) */}
      <div className="flex items-center justify-between gap-2 rounded-xl bg-muted/60 px-3 py-2 text-sm">
        <span className="font-medium">{__t("Abierto 24 horas, todos los días")}</span>
        <Toggle on={all24} onClick={() => onChange(all24 ? emptyHours() : Object.fromEntries(Object.keys(DAY_LABELS).map((d) => [d, [{ open: "00:00", close: "23:59" }]])))} testid="hours-24h" />
      </div>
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

const API = process.env.REACT_APP_BACKEND_URL + "/api";

/* «Pedir también en»: plataformas del catálogo BRUNO (Uber Eats, Rappi, DiDi Food…; las empresas locales las agrega el admin) o un enlace propio. */
export const ExternalLinksEditor = ({ links, onChange }) => {
  const [partners, setPartners] = useState([]);
  useEffect(() => { axios.get(`${API}/mall/delivery-partners`).then((r) => setPartners(r.data.partners || [])).catch(() => setPartners([])); }, []);
  const used = new Set((links || []).map((l) => l.partner_id).filter(Boolean));
  const pick = (p) => onChange([...(links || []), { name: p.name, url: p.url_hint || "https://", partner_id: p.id, color: p.color }]);
  return (
    <div className="space-y-2" data-testid="links-editor">
      {partners.length > 0 && (
        <div className="flex flex-wrap gap-1.5" data-testid="partner-picker">
          {partners.filter((p) => !used.has(p.id)).map((p) => <button key={p.id} type="button" onClick={() => pick(p)} className="rounded-full border px-2.5 py-1 text-[11px] font-semibold hover:bg-muted inline-flex items-center gap-1" style={p.color ? { borderColor: p.color, color: p.color } : undefined} data-testid={`partner-pick-${p.id}`}><Plus className="w-3 h-3" />{p.name}{p.type === "courier" ? ` · ${__t("domicilios")}` : ""}</button>)}
        </div>
      )}
      {(links || []).map((l, i) => (
        <div key={i} className="grid grid-cols-[110px_1fr_32px] gap-1.5 items-center">
          {l.partner_id ? <span className="h-9 rounded-md border px-2 text-xs font-semibold inline-flex items-center truncate" style={l.color ? { borderColor: l.color, color: l.color } : undefined} data-testid={`link-partner-${i}`}>{l.name}</span>
            : <Input placeholder={__t("Nombre (mi web…)")} value={l.name} onChange={(e) => onChange(links.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} className="h-9 text-sm" data-testid={`link-name-${i}`} />}
          <Input placeholder={l.partner_id ? __t("Enlace de tu restaurante en esa plataforma (https://…)") : "https://…"} value={l.url} onChange={(e) => onChange(links.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} className="h-9 text-sm" data-testid={`link-url-${i}`} />
          <button type="button" onClick={() => onChange(links.filter((_, j) => j !== i))} className="text-destructive p-1" data-testid={`link-remove-${i}`}><Trash2 className="w-4 h-4" /></button>
        </div>
      ))}
      {(links || []).length < 8 && <Button type="button" size="sm" variant="outline" className="rounded-full" onClick={() => onChange([...(links || []), { name: "", url: "" }])} data-testid="link-add"><Link2 className="w-3.5 h-3.5 mr-1" />{__t("Agregar enlace propio")}</Button>}
      <p className="text-[11px] text-muted-foreground">{__t("Son enlaces salientes: al tocarlos se abre la app o web externa. Los pedidos por esas plataformas no pasan por BRUNO.")}</p>
    </div>
  );
};

/* Fechas especiales: festivos, cierres puntuales u horario distinto un día concreto. Mandan sobre el horario semanal. */
export const SpecialHoursEditor = ({ items, onChange }) => {
  const list = items || [];
  const today = new Date().toISOString().slice(0, 10);
  const set = (i, patch) => onChange(list.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <div className="space-y-2" data-testid="special-hours-editor">
      {list.map((x, i) => (
        <div key={i} className="rounded-xl border p-2 space-y-1.5" data-testid={`special-${i}`}>
          <div className="flex items-center gap-2">
            <Input type="date" value={x.date || ""} min={today} onChange={(e) => set(i, { date: e.target.value })} className="h-9 w-40 text-sm" data-testid={`special-date-${i}`} />
            <label className="flex items-center gap-1.5 text-xs"><Toggle on={!!x.closed} onClick={() => set(i, { closed: !x.closed, ranges: x.closed ? [{ open: "10:00", close: "16:00" }] : [] })} testid={`special-closed-${i}`} />{x.closed ? __t("Cerrado todo el día") : __t("Horario especial")}</label>
            <button type="button" onClick={() => onChange(list.filter((_, j) => j !== i))} className="ml-auto text-destructive p-1" data-testid={`special-remove-${i}`}><Trash2 className="w-4 h-4" /></button>
          </div>
          {!x.closed && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {(x.ranges || []).map((r, k) => <span key={k} className="inline-flex items-center gap-1"><Input type="time" value={r.open} onChange={(e) => set(i, { ranges: x.ranges.map((y, m) => (m === k ? { ...y, open: e.target.value } : y)) })} className="h-8 w-[6.5rem] text-xs" data-testid={`special-open-${i}-${k}`} />–<Input type="time" value={r.close} onChange={(e) => set(i, { ranges: x.ranges.map((y, m) => (m === k ? { ...y, close: e.target.value } : y)) })} className="h-8 w-[6.5rem] text-xs" data-testid={`special-close-${i}-${k}`} />{x.ranges.length > 1 && <button type="button" onClick={() => set(i, { ranges: x.ranges.filter((_, m) => m !== k) })} className="text-destructive"><Trash2 className="w-3 h-3" /></button>}</span>)}
              {(x.ranges || []).length < 3 && <button type="button" onClick={() => set(i, { ranges: [...(x.ranges || []), { open: "18:00", close: "22:00" }] })} className="text-primary text-[11px] font-semibold inline-flex items-center gap-0.5"><Plus className="w-3 h-3" />{__t("turno")}</button>}
            </div>
          )}
          <Input value={x.note || ""} onChange={(e) => set(i, { note: e.target.value })} maxLength={80} placeholder={__t("Motivo (opcional): festivo, inventario, vacaciones…")} className="h-8 text-xs" data-testid={`special-note-${i}`} />
        </div>
      ))}
      {list.length < 60 && <Button type="button" size="sm" variant="outline" className="rounded-full" onClick={() => onChange([...list, { date: "", closed: true, ranges: [], note: "" }])} data-testid="special-add"><CalendarX className="w-3.5 h-3.5 mr-1" />{__t("Agregar fecha especial")}</Button>}
      <p className="text-[11px] text-muted-foreground">{__t("Ese día manda esta regla sobre el horario semanal: el ABIERTO/CERRADO automático y los pedidos la respetan.")}</p>
    </div>
  );
};


/** Mensajeros / empresas locales de domicilio de la tienda: propios (nombre + teléfono) o del catálogo común (admin). Se asignan a cada pedido y el cliente recibe quién lo lleva. */
export const CouriersEditor = ({ items, onChange }) => {
  const [catalog, setCatalog] = useState([]);
  useEffect(() => { axios.get(`${API}/mall/delivery-partners`).then((r) => setCatalog((r.data.partners || []).filter((p) => p.type === "courier"))).catch(() => setCatalog([])); }, []);
  const list = items || [];
  const used = new Set(list.map((c) => c.partner_id).filter(Boolean));
  const upd = (i, patch) => onChange(list.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <div className="space-y-2" data-testid="couriers-editor">
      {catalog.filter((p) => !used.has(p.id)).length > 0 && (
        <div className="flex flex-wrap gap-1.5" data-testid="courier-catalog">
          {catalog.filter((p) => !used.has(p.id)).map((p) => <button key={p.id} type="button" onClick={() => onChange([...list, { name: p.name, phone: p.phone || "", partner_id: p.id, color: p.color }])} className="rounded-full border px-2.5 py-1 text-[11px] font-semibold hover:bg-muted inline-flex items-center gap-1" style={p.color ? { borderColor: p.color, color: p.color } : undefined} data-testid={`courier-pick-${p.id}`}><Plus className="w-3 h-3" />{p.name}{p.country ? ` · ${p.country}` : ""}</button>)}
        </div>
      )}
      {list.map((c, i) => (
        <div key={c.id || i} className="grid grid-cols-[1fr_130px_32px] gap-1.5 items-center" data-testid={`courier-row-${i}`}>
          {c.partner_id ? <span className="h-9 rounded-md border px-2 text-xs font-semibold inline-flex items-center gap-1 truncate" style={c.color ? { borderColor: c.color, color: c.color } : undefined} title={catalog.length && !catalog.some((p) => p.id === c.partner_id) ? __t("Ya no está en el catálogo: se guardará como mensajero propio") : undefined} data-testid={`courier-partner-${i}`}><Bike className="w-3 h-3" />{c.name}{catalog.length > 0 && !catalog.some((p) => p.id === c.partner_id) && <span className="ml-1 text-[10px] font-normal text-amber-700" data-testid={`courier-stale-${i}`}>· {__t("fuera del catálogo")}</span>}</span>
            : <Input placeholder={__t("Nombre del mensajero o empresa")} value={c.name || ""} onChange={(e) => upd(i, { name: e.target.value })} className="h-9 text-sm" data-testid={`courier-name-${i}`} />}
          <Input placeholder={__t("Teléfono")} value={c.phone || ""} onChange={(e) => upd(i, { phone: e.target.value })} className="h-9 text-sm" data-testid={`courier-phone-${i}`} />
          <button type="button" onClick={() => onChange(list.filter((_, j) => j !== i))} className="text-destructive p-1" data-testid={`courier-remove-${i}`}><Trash2 className="w-4 h-4" /></button>
        </div>
      ))}
      {list.length < 20 && <Button type="button" size="sm" variant="outline" className="rounded-full" onClick={() => onChange([...list, { name: "", phone: "" }])} data-testid="courier-add"><Plus className="w-3.5 h-3.5 mr-1" />{__t("Agregar mensajero propio")}</Button>}
      <p className="text-[11px] text-muted-foreground">{__t("Al marcar un pedido en camino podrás elegir quién lo lleva: el cliente recibe el nombre y el teléfono. El pago sigue pasando por BRUNO.")}</p>
    </div>
  );
};
