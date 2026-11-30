import React, { useState } from "react";
import { t as __t } from "@/contexts/LanguageContext";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Plus, X, Palette, Ruler, Timer, Repeat } from "lucide-react";

const slug = (v) => (v || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "x";
const variantKey = (c, z) => [c && slug(c), z && slug(z)].filter(Boolean).join("|");

// Rebuilds the colours × sizes grid, keeping stock already typed for existing combinations.
export const buildVariants = (colors, sizes, prev = []) => {
  if (!colors.length && !sizes.length) return [];
  const byId = Object.fromEntries(prev.map((v) => [v.id, v]));
  const out = [];
  for (const c of colors.length ? colors : [null]) {
    for (const z of sizes.length ? sizes : [null]) {
      const id = variantKey(c, z);
      out.push({ id, color: c, size: z, name: [c, z].filter(Boolean).join(" / "), stock: byId[id]?.stock ?? "", active: byId[id]?.active ?? true });
    }
  }
  return out;
};

const ChipList = ({ icon: Icon, label, hint, values, onChange, testid }) => {
  const [draft, setDraft] = useState("");
  const add = () => {
    const v = draft.trim();
    if (v && !values.some((x) => x.toLowerCase() === v.toLowerCase()) && values.length < 20) onChange([...values, v]);
    setDraft("");
  };
  return (
    <div>
      <label className="text-sm font-medium mb-1 flex items-center gap-2"><Icon className="w-4 h-4 text-muted-foreground" />{label} <span className="text-muted-foreground font-normal">(opcional)</span></label>
      <p className="text-[11px] text-muted-foreground mb-2">{hint}</p>
      <div className="flex gap-2">
        <Input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), add())} placeholder={__t("Escribe y pulsa +")} data-testid={`${testid}-input`} />
        <Button type="button" variant="outline" onClick={add} data-testid={`${testid}-add`}><Plus className="w-4 h-4" /></Button>
      </div>
      {values.length > 0 && (
        <div className="flex flex-wrap gap-2 mt-2" data-testid={`${testid}-chips`}>
          {values.map((v) => (
            <span key={v} className="px-3 py-1 bg-muted rounded-full text-sm flex items-center gap-1">
              {v}
              <button type="button" onClick={() => onChange(values.filter((x) => x !== v))} aria-label={`Quitar ${v}`}><X className="w-3 h-3" /></button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
};

export const ProductOptionsEditor = ({ form, setForm }) => {
  const setColors = (colors) => setForm((f) => ({ ...f, colors, variants: buildVariants(colors, f.sizes, f.variants) }));
  const setSizes = (sizes) => setForm((f) => ({ ...f, sizes, variants: buildVariants(f.colors, sizes, f.variants) }));
  const setStock = (id, stock) => setForm((f) => ({ ...f, variants: f.variants.map((v) => (v.id === id ? { ...v, stock } : v)) }));
  const toggleActive = (id) => setForm((f) => ({ ...f, variants: f.variants.map((v) => (v.id === id ? { ...v, active: !v.active } : v)) }));

  return (
    <div className="space-y-5">
      <div className="p-4 bg-muted/50 rounded-xl space-y-4" data-testid="product-options-editor">
        <p className="font-medium text-sm">{__t("Opciones del producto")}</p>
        <ChipList icon={Palette} label="Colores" hint={__t("Ej.: Negro, Blanco, Rojo.")} values={form.colors} onChange={setColors} testid="colors" />
        <ChipList icon={Ruler} label={__t("Tallas / tamaños")} hint={__t("Ej.: S, M, L o 38, 40, 42.")} values={form.sizes} onChange={setSizes} testid="sizes" />
        {form.variants.length > 0 && (
          <div data-testid="variants-grid">
            <p className="text-sm font-medium mb-1">{__t("Disponibilidad por variante")}</p>
            <p className="text-[11px] text-muted-foreground mb-2">{__t("Deja el stock vacío para usar el stock general. Desactiva una combinación que no vendas.")}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {form.variants.map((v) => (
                <div key={v.id} className={`flex items-center gap-2 rounded-lg border bg-background px-3 py-2 ${v.active ? "" : "opacity-50"}`} data-testid={`variant-row-${v.id}`}>
                  <span className="text-sm flex-1 truncate">{v.name}</span>
                  <Input type="number" min="0" value={v.stock} onChange={(e) => setStock(v.id, e.target.value)} placeholder="∞" className="h-8 w-20 text-sm" disabled={!v.active} data-testid={`variant-stock-${v.id}`} />
                  <button type="button" onClick={() => toggleActive(v.id)} className="text-[11px] underline text-muted-foreground" data-testid={`variant-toggle-${v.id}`}>{v.active ? "quitar" : __t("activar")}</button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="p-4 bg-muted/50 rounded-xl space-y-3" data-testid="fulfillment-editor">
        <div className="flex items-center gap-2"><Timer className="w-5 h-5 text-muted-foreground" /><span className="font-medium">{__t("Tiempo de entrega")}</span></div>
        <div className="grid grid-cols-2 gap-2">
          {[["immediate", "Entrega inmediata", "Lo tienes listo para entregar o enviar."], ["prepared", "Con anticipación", "Necesitas días para prepararlo."]].map(([id, label, hint]) => (
            <button key={id} type="button" onClick={() => setForm((f) => ({ ...f, delivery_mode: id }))} data-testid={`delivery-mode-${id}`}
              className={`rounded-xl border p-3 text-left transition-colors ${form.delivery_mode === id ? "border-primary bg-primary/5" : "hover:border-primary/40"}`}>
              <span className="block text-sm font-medium">{label}</span>
              <span className="block text-[11px] text-muted-foreground">{hint}</span>
            </button>
          ))}
        </div>
        {form.delivery_mode === "prepared" && (
          <div>
            <label className="text-sm font-medium mb-1 block">{__t("Días de preparación")} <span className="text-red-500">*</span></label>
            <Input type="number" min="1" max="365" value={form.preparation_days} onChange={(e) => setForm((f) => ({ ...f, preparation_days: e.target.value }))} placeholder={__t("Ej.: 3")} data-testid="preparation-days-input" />
          </div>
        )}
      </div>

      <div className="p-4 bg-muted/50 rounded-xl space-y-3" data-testid="sale-type-editor">
        <div className="flex items-center gap-2"><Repeat className="w-5 h-5 text-muted-foreground" /><span className="font-medium">{__t("Tipo de venta")}</span></div>
        <div className="grid grid-cols-2 gap-2">
          {[["one_time", "Pago único", "Se cobra una sola vez."], ["subscription", "Suscripción", "Se cobra de forma recurrente."]].map(([id, label, hint]) => (
            <button key={id} type="button" onClick={() => setForm((f) => ({ ...f, sale_type: id }))} data-testid={`sale-type-${id}`}
              className={`rounded-xl border p-3 text-left transition-colors ${form.sale_type === id ? "border-primary bg-primary/5" : "hover:border-primary/40"}`}>
              <span className="block text-sm font-medium">{label}</span>
              <span className="block text-[11px] text-muted-foreground">{hint}</span>
            </button>
          ))}
        </div>
        {form.sale_type === "subscription" && (
          <div>
            <label className="text-sm font-medium mb-1 block">{__t("Se cobra cada")}</label>
            <div className="flex gap-2">
              {[["week", "semana"], ["month", "mes"], ["year", "año"]].map(([id, label]) => (
                <button key={id} type="button" onClick={() => setForm((f) => ({ ...f, subscription_interval: id }))} data-testid={`sub-interval-${id}`}
                  className={`px-3 py-1.5 rounded-full border text-sm ${form.subscription_interval === id ? "bg-primary text-primary-foreground border-primary" : ""}`}>{label}</button>
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground mt-2">{__t("El comprador paga el precio indicado en cada periodo y puede cancelar cuando quiera. La comisión de BRUNO se aplica a cada cobro.")}</p>
          </div>
        )}
      </div>
    </div>
  );
};
