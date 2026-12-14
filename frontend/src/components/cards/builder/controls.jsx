import React from "react";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { ChevronDown } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";

export const Field = ({ label, hint, children, testId }) => (
  <div className="space-y-1.5" data-testid={testId}>
    {label && <div className="flex items-baseline justify-between"><label className="text-xs font-semibold text-foreground/80">{label}</label>{hint && <span className="text-[10px] text-muted-foreground">{hint}</span>}</div>}
    {children}
  </div>
);

export const TextField = ({ label, value, onChange, placeholder, textarea, testId, ...rest }) => (
  <Field label={label}>
    {textarea ? (
      <textarea value={value || ""} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} rows={3} className="flex w-full rounded-xl border border-input bg-background/60 px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" data-testid={testId} {...rest} />
    ) : (
      <Input value={value || ""} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="rounded-xl bg-background/60" data-testid={testId} {...rest} />
    )}
  </Field>
);

// Elección como desplegable: muestra la opción elegida y se abre en línea (empuja el contenido, nunca se monta
// sobre otras opciones ni queda escondido). Al elegir se cierra y la tarjeta se actualiza al instante.
export const Choice = ({ label, value, options, onChange, testId }) => {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef(null);
  const cur = options.find((o) => o.value === value) || options[0];
  React.useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <Field label={label}>
      <div ref={ref} className="min-w-0" data-testid={testId}>
        <button type="button" onClick={() => setOpen((v) => !v)} aria-haspopup="listbox" aria-expanded={open}
          className={`w-full h-10 px-3 rounded-xl border text-sm font-medium flex items-center gap-2 transition-colors ${open ? "border-primary ring-2 ring-primary/20" : "border-input"} bg-background/60`}
          data-testid={testId ? `${testId}-toggle` : undefined}>
          <span className="min-w-0 flex-1 truncate text-left">{cur ? cur.label : "—"}</span>
          <ChevronDown className={`w-4 h-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
        {open && (
          <div role="listbox" className="mt-1.5 rounded-xl border border-border bg-card shadow-lg p-1 max-h-64 overflow-y-auto" data-dropdown="">
            {options.map((o) => (
              <button key={o.value} type="button" role="option" aria-selected={value === o.value} onClick={() => { onChange(o.value); setOpen(false); }}
                className={`w-full min-h-[40px] px-3 py-2 rounded-lg text-sm text-left flex items-center gap-2 ${value === o.value ? "bg-primary/10 text-primary font-semibold" : "hover:bg-muted"}`}
                data-testid={testId ? `${testId}-${o.value}` : undefined}>
                <span className="min-w-0 flex-1 break-words">{o.label}</span>
                {value === o.value && <span aria-hidden className="text-primary">✓</span>}
              </button>
            ))}
          </div>
        )}
      </div>
    </Field>
  );
};

export const ColorField = ({ label, value, onChange, testId }) => (
  <Field label={label}>
    <div className="flex items-center gap-2">
      <label className="relative w-10 h-10 rounded-xl border border-border overflow-hidden cursor-pointer shrink-0" style={{ backgroundColor: value }}>
        <input type="color" value={value || "#000000"} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 opacity-0 cursor-pointer" data-testid={testId} />
      </label>
      <Input value={value || ""} onChange={(e) => onChange(e.target.value)} className="h-10 rounded-xl font-mono text-xs uppercase bg-background/60" />
    </div>
  </Field>
);

export const SliderField = ({ label, value, onChange, min = 0, max = 100, step = 1, marks, testId }) => (
  <Field label={label} hint={`${value}`}>
    <Slider value={[value]} min={min} max={max} step={step} onValueChange={([v]) => onChange(v)} data-testid={testId} />
    {marks && <div className="flex justify-between text-[10px] text-muted-foreground px-0.5">{marks.map((m) => <span key={m}>{m}</span>)}</div>}
  </Field>
);

export const ToggleRow = ({ label, desc, checked, onChange, testId }) => (
  <label className="flex items-center justify-between gap-3 py-2 cursor-pointer">
    <div className="min-w-0"><div className="text-sm font-medium">{label}</div>{desc && <div className="text-xs text-muted-foreground">{desc}</div>}</div>
    <Switch checked={!!checked} onCheckedChange={onChange} data-testid={testId} />
  </label>
);

export const Section = ({ title, children, defaultOpen = true, advanced, testId }) => {
  const [open, setOpen] = React.useState(defaultOpen);
  return (
    <div className="rounded-2xl border border-border/70 bg-card/60 backdrop-blur-sm" data-testid={testId}>
      <button type="button" onClick={() => setOpen((o) => !o)} className="w-full flex items-center justify-between px-4 py-3 text-left">
        <span className="text-sm font-semibold flex items-center gap-2">{title}{advanced && <span className="text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-muted text-muted-foreground">{__t("Avanzado")}</span>}</span>
        <ChevronDown className={`w-4 h-4 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="px-4 pb-4 space-y-4">{children}</div>}
    </div>
  );
};
