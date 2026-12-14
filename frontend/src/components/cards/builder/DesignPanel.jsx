import React from "react";
import { RotateCcw, Sparkles, Coins, CreditCard, ChevronUp, ChevronDown, Eye, EyeOff } from "lucide-react";
import { EVENT_ITEM_LABELS, eventOrder } from "@/lib/eventStyles";
import { JOB_ITEM_LABELS, jobOrder } from "@/lib/jobStyles";
import { Section, Choice, ColorField, SliderField, ToggleRow } from "./controls";
import PresetPicker from "./PresetPicker";
import AntesalaTemplatePicker from "./AntesalaTemplatePicker";
import { premiumArrange, FONT_FAMILIES, FONT_LABELS } from "@/lib/cardDesign";
import { t as __t, dateLocale } from "@/contexts/LanguageContext";

const BRAND = [["Crema", "#F9F1EA", "#333333"], ["Naranja", "#FF7000", "#FFFFFF"], ["Gris", "#333333", "#F9F1EA"], ["Blanco", "#FFFFFF", "#333333"], ["Noche", "#111111", "#F9F1EA"], ["Marfil", "#F4EFE6", "#141414"], ["Champán", "#0E0E0E", "#E8D3A8"]];

// Quick + advanced design controls. Every control writes straight into cardDesign (live preview).
const ALIGN_OPTS = () => [{ value: "left", label: __t("Izquierda") }, { value: "center", label: __t("Centrado") }, { value: "right", label: __t("Derecha") }];

const DesignPanel = ({ card, design, setPreset, updateDesign, resetDesign, premium }) => {
  const d = design;
  const lics = premium?.licenses || [];
  const arr = premiumArrange(d); // solo existe con plantilla premium
  return (
    <div className="space-y-3" data-testid="panel-design">
      {card?.card_type === "antesala" && (
        <Section title={__t("Plantillas de Antesala")} testId="section-antesala-templates">
          <AntesalaTemplatePicker design={d} setPreset={setPreset} updateDesign={updateDesign} />
        </Section>
      )}
      <Section title={card?.card_type === "antesala" ? __t("Más estilos") : __t("Estilo inicial")} testId="section-preset" defaultOpen={card?.card_type !== "antesala"}>
        <PresetPicker value={d.preset} onPick={setPreset} data={card} compact licenses={lics.map((l) => l.template_id)} />
        {premium?.active && !premium.licensed && <button type="button" onClick={premium.onBuy} className="w-full rounded-xl border border-amber-400/50 bg-amber-400/10 px-3 py-2 text-xs text-left flex items-center gap-2" data-testid="design-premium-buy"><Sparkles className="w-4 h-4 text-amber-600 shrink-0" /><span className="flex-1">{__t("Plantilla premium en vista previa: cómprala para publicarla en esta tarjeta")}</span><span className="font-bold">{__t("Comprar")}</span></button>}
        <button type="button" onClick={resetDesign} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground" data-testid="reset-design-btn"><RotateCcw className="w-3.5 h-3.5" />{__t("Restablecer diseño (conserva tu información)")}</button>
      </Section>

      {d.layout?.header === "invite" && (
        <Section title={__t("Invitación")} testId="section-invite-options" defaultOpen>
          <ToggleRow label={__t("Sobre que se abre al entrar")} desc={__t("Tus invitados tocan el sello para abrir la invitación.")} checked={d.invite?.envelope !== false} onChange={(v) => updateDesign({ invite: { envelope: v } })} testId="invite-envelope-toggle" />
          <ToggleRow label={__t("Cuenta regresiva en vivo")} checked={d.invite?.countdown !== false} onChange={(v) => updateDesign({ invite: { countdown: v } })} testId="invite-countdown-toggle" />
        </Section>
      )}
      {d.layout?.header === "job" && (() => {
        const order = jobOrder(d);
        const hidden = new Set(d.job?.hidden || []);
        const move = (i, dir) => { const o = [...order]; const j = i + dir; if (j < 0 || j >= o.length) return; [o[i], o[j]] = [o[j], o[i]]; updateDesign({ job: { order: o } }); };
        const toggle = (k) => updateDesign({ job: { hidden: hidden.has(k) ? [...hidden].filter((x) => x !== k) : [...hidden, k] } });
        return (
          <Section title={__t("Acomodo de la oferta")} testId="section-job-arrange" defaultOpen>
            <p className="text-[11px] text-muted-foreground -mt-1">{__t("Ordena las piezas de la oferta dentro de la plantilla y oculta las que no uses.")}</p>
            <ul className="space-y-1.5" data-testid="job-arrange-list">
              {order.map((k, i) => (
                <li key={k} className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 ${hidden.has(k) ? "opacity-50" : ""}`} data-testid={`job-arrange-${k}`}>
                  <span className="text-[11px] font-bold text-muted-foreground w-4">{i + 1}</span>
                  <span className="flex-1 text-xs font-medium">{__t(JOB_ITEM_LABELS[k])}</span>
                  <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="w-7 h-7 rounded-lg hover:bg-muted grid place-items-center disabled:opacity-30" aria-label={__t("Subir")}><ChevronUp className="w-4 h-4" /></button>
                  <button type="button" onClick={() => move(i, 1)} disabled={i === order.length - 1} className="w-7 h-7 rounded-lg hover:bg-muted grid place-items-center disabled:opacity-30" aria-label={__t("Bajar")}><ChevronDown className="w-4 h-4" /></button>
                  <button type="button" onClick={() => toggle(k)} className="w-7 h-7 rounded-lg hover:bg-muted grid place-items-center" aria-label={hidden.has(k) ? __t("Mostrar") : __t("Ocultar")}>{hidden.has(k) ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button>
                </li>
              ))}
            </ul>
          </Section>
        );
      })()}
      {d.layout?.header === "event" && (() => {
        const order = eventOrder(d);
        const hidden = new Set(d.event?.hidden || []);
        const move = (i, dir) => { const o = [...order]; const j = i + dir; if (j < 0 || j >= o.length) return; [o[i], o[j]] = [o[j], o[i]]; updateDesign({ event: { order: o } }); };
        const toggle = (k) => updateDesign({ event: { hidden: hidden.has(k) ? [...hidden].filter((x) => x !== k) : [...hidden, k] } });
        return (
          <Section title={__t("Acomodo del cartel")} testId="section-event-arrange" defaultOpen>
            <p className="text-[11px] text-muted-foreground -mt-1">{__t("Ordena las piezas del evento dentro de la plantilla y oculta las que no uses.")}</p>
            <ul className="space-y-1.5" data-testid="event-arrange-list">
              {order.map((k, i) => (
                <li key={k} className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 ${hidden.has(k) ? "opacity-50" : ""}`} data-testid={`event-arrange-${k}`}>
                  <span className="text-[11px] font-bold text-muted-foreground w-4">{i + 1}</span>
                  <span className="flex-1 text-xs font-medium">{__t(EVENT_ITEM_LABELS[k])}</span>
                  <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="w-7 h-7 rounded-lg hover:bg-muted grid place-items-center disabled:opacity-30" aria-label={__t("Subir")} data-testid={`event-up-${k}`}><ChevronUp className="w-4 h-4" /></button>
                  <button type="button" onClick={() => move(i, 1)} disabled={i === order.length - 1} className="w-7 h-7 rounded-lg hover:bg-muted grid place-items-center disabled:opacity-30" aria-label={__t("Bajar")}><ChevronDown className="w-4 h-4" /></button>
                  <button type="button" onClick={() => toggle(k)} className="w-7 h-7 rounded-lg hover:bg-muted grid place-items-center" aria-label={hidden.has(k) ? __t("Mostrar") : __t("Ocultar")} data-testid={`event-eye-${k}`}>{hidden.has(k) ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button>
                </li>
              ))}
            </ul>
            <ToggleRow label={__t("Cuenta regresiva en vivo")} checked={d.event?.countdown !== false} onChange={(v) => updateDesign({ event: { countdown: v } })} testId="event-countdown-toggle" />
          </Section>
        );
      })()}
      {arr && (
        <Section title={__t("Acomodo premium")} testId="section-premium-arrange" defaultOpen>
          <p className="text-[11px] text-muted-foreground -mt-1">{__t("Exclusivo de plantillas premium: elige dónde va cada cosa.")}</p>
          <Choice label={__t("Foto de perfil")} value={arr.avatar} onChange={(v) => updateDesign({ arrange: { avatar: v } })} testId="arrange-avatar" options={[{ value: "center", label: __t("Centro") }, { value: "left", label: __t("A la izquierda") }, { value: "right", label: __t("A la derecha") }, { value: "corner-left", label: __t("Esquina superior izquierda") }, { value: "corner-right", label: __t("Esquina superior derecha") }]} />
          <Choice label={__t("Nombre, cargo y descripción")} value={arr.text} onChange={(v) => updateDesign({ arrange: { text: v } })} testId="arrange-text" options={ALIGN_OPTS()} />
          <Choice label={__t("Redes sociales")} value={arr.social} onChange={(v) => updateDesign({ arrange: { social: v } })} testId="arrange-social" options={ALIGN_OPTS()} />
          <Choice label={__t("Botones de contacto")} value={arr.contact} onChange={(v) => updateDesign({ arrange: { contact: v } })} testId="arrange-contact" options={ALIGN_OPTS()} />
        </Section>
      )}

      <Section key={lics.length ? "has" : "none"} title={__t("Plantillas de esta tarjeta")} defaultOpen={lics.length > 0} testId="section-card-licenses">
        {lics.length === 0 ? <p className="text-[11px] text-muted-foreground" data-testid="card-licenses-empty">{__t("Aún no has comprado plantillas premium para esta tarjeta. Cada compra vale solo para esta tarjeta.")}</p> : (
          <ul className="space-y-1.5" data-testid="card-licenses">
            {lics.map((l) => <li key={l.id} className="flex items-center gap-2 text-xs rounded-xl border px-3 py-2" data-testid={`card-license-${l.template_id}`}><Sparkles className="w-3.5 h-3.5 text-amber-500" /><span className="font-semibold flex-1">{l.template_name}{l.gifted_by_name && <span className="ml-1 font-normal text-muted-foreground" data-testid={`card-license-gift-${l.template_id}`}>· {__t("Regalo de")} {l.gifted_by_name}</span>}</span>{l.paid_via === "octo_a" ? <span className="inline-flex items-center gap-1 text-emerald-700"><Coins className="w-3 h-3" />{__t("300 Oro")}</span> : <span className="inline-flex items-center gap-1"><CreditCard className="w-3 h-3" />US$ {(l.amount_minor / 100).toFixed(2)}</span>}<span className="text-muted-foreground">{new Date(l.created_at).toLocaleDateString(dateLocale())}</span>{d.preset !== l.template_id && <button type="button" onClick={() => setPreset(l.template_id)} className="underline" data-testid={`card-license-use-${l.template_id}`}>{__t("Usar")}</button>}</li>)}
          </ul>
        )}
      </Section>

      <Section title={__t("Colores")} testId="section-colors">
        <div className="flex flex-wrap gap-2" data-testid="brand-color-presets">
          {BRAND.map(([label, bg, fg]) => (
            <button key={label} type="button" onClick={() => updateDesign({ background: { color: bg }, colors: { text: fg } })} className={`inline-flex items-center gap-2 rounded-full border px-3 h-8 text-xs font-medium hover:scale-105 transition-transform ${d.background.color.toUpperCase() === bg ? "border-primary ring-2 ring-primary/30" : "border-border"}`} data-testid={`brand-${bg.slice(1).toLowerCase()}`}>
              <span className="w-3.5 h-3.5 rounded-full border border-black/10" style={{ backgroundColor: bg }} />{__t(label)}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-3">
          <ColorField label={__t("Fondo")} value={d.background.color} onChange={(v) => updateDesign({ background: { color: v } })} testId="color-bg" />
          <ColorField label={__t("Texto")} value={d.colors.text} onChange={(v) => updateDesign({ colors: { text: v } })} testId="color-text" />
          <ColorField label={__t("Acento")} value={d.colors.accent} onChange={(v) => updateDesign({ colors: { accent: v } })} testId="color-accent" />
        </div>
        <p className="text-[11px] text-muted-foreground mt-2" data-testid="accent-hint">{__t("El acento también colorea los botones y controles de la página al ver tu tarjeta, sin cambiar el color de la app de quien la mira.")}</p>
      </Section>

      <Section title={__t("Fondo")} testId="section-background">
        <Choice label={__t("Tipo")} value={d.background.type} onChange={(v) => updateDesign({ background: { type: v } })} testId="bg-type" options={[{ value: "color", label: __t("Color") }, { value: "gradient", label: __t("Gradiente") }, { value: "image", label: __t("Imagen") }, { value: "fullimage", label: __t("Imagen completa") }, { value: "animated", label: __t("Animado") }]} />
        {["gradient", "animated"].includes(d.background.type) && (
          <div className="grid grid-cols-2 gap-3">
            <ColorField label={__t("Segundo color")} value={d.background.color2} onChange={(v) => updateDesign({ background: { color2: v } })} testId="color-bg2" />
            <SliderField label={__t("Ángulo")} value={d.background.angle} min={0} max={360} onChange={(v) => updateDesign({ background: { angle: v } })} testId="bg-angle" />
          </div>
        )}
        {["image", "fullimage"].includes(d.background.type) && (
          <div className="space-y-3">
            <p className="text-[11px] text-muted-foreground">{__t("Usa el banner como imagen de fondo. Súbelo en Multimedia.")}</p>
            <SliderField label={__t("Oscurecer (overlay)")} value={d.background.overlay} onChange={(v) => updateDesign({ background: { overlay: v } })} testId="bg-overlay" />
            <SliderField label={__t("Desenfoque")} value={d.background.blur} max={30} onChange={(v) => updateDesign({ background: { blur: v } })} testId="bg-blur" />
            <SliderField label={__t("Brillo")} value={d.background.brightness} min={40} max={140} onChange={(v) => updateDesign({ background: { brightness: v } })} testId="bg-brightness" />
          </div>
        )}
      </Section>

      <Section title={__t("Cabecera, avatar y banner")} testId="section-avatar">
        <Choice label={__t("Composición de la cabecera")} value={d.layout.header || "classic"} onChange={(v) => updateDesign({ layout: { header: v } })} testId="header-mode" options={[{ value: "classic", label: __t("Clásica") }, { value: "hero", label: __t("Foto protagonista") }, { value: "portrait", label: __t("Retrato centrado") }, { value: "editorial", label: __t("Editorial") }]} />
        {d.layout.header === "hero" && (
          <div className="space-y-4" data-testid="hero-controls">
            <Choice label={__t("Altura de la portada")} value={d.hero.height} onChange={(v) => updateDesign({ hero: { height: v } })} testId="hero-height" options={[{ value: "md", label: __t("Media") }, { value: "lg", label: __t("Alta") }, { value: "xl", label: __t("Pantalla") }]} />
            <SliderField label={__t("Degradado inferior")} value={d.hero.fade} onChange={(v) => updateDesign({ hero: { fade: v } })} testId="hero-fade" />
            <ToggleRow label={__t("Redes sobre la foto")} desc="Fila de iconos debajo del nombre, dentro de la portada" checked={d.hero.social} onChange={(v) => updateDesign({ hero: { social: v } })} testId="toggle-hero-social" />
          </div>
        )}
        {(d.layout.header || "classic") !== "hero" && <>
        <Choice label={__t("Forma del avatar")} value={d.avatar.shape} onChange={(v) => updateDesign({ avatar: { shape: v } })} testId="avatar-shape" options={[{ value: "circle", label: __t("Circular") }, { value: "rounded", label: __t("Redondeado") }, { value: "bubble", label: __t("Burbuja") }]} />
        {(d.layout.header || "classic") === "classic" && !arr && <Choice label={__t("Posición")} value={d.avatar.position} onChange={(v) => updateDesign({ avatar: { position: v } })} testId="avatar-position" options={[{ value: "center", label: __t("Centro") }, { value: "left", label: __t("Izquierda") }, { value: "right", label: __t("Derecha") }, { value: "overlap", label: __t("Sobre banner") }, { value: "floating", label: __t("Flotante") }, { value: "inBanner", label: __t("Dentro del banner") }]} />}
        <SliderField label={__t("Tamaño")} value={d.avatar.size} min={56} max={160} step={4} onChange={(v) => updateDesign({ avatar: { size: v } })} testId="avatar-size" />
        </>}
        {(d.layout.header || "classic") === "classic" && <>
        <ToggleRow label={__t("Banner")} desc="Franja superior con imagen, color o gradiente" checked={d.banner.enabled} onChange={(v) => updateDesign({ banner: { enabled: v } })} testId="toggle-banner" />
        {d.banner.enabled && (
          <div className="grid grid-cols-2 gap-3">
            <Choice label={__t("Estilo")} value={d.banner.style} onChange={(v) => updateDesign({ banner: { style: v } })} testId="banner-style" options={[{ value: "image", label: __t("Imagen") }, { value: "color", label: __t("Color") }, { value: "gradient", label: __t("Gradiente") }]} />
            <Choice label={__t("Altura")} value={d.banner.height} onChange={(v) => updateDesign({ banner: { height: v } })} testId="banner-height" options={[{ value: "sm", label: __t("Baja") }, { value: "md", label: __t("Media") }, { value: "lg", label: __t("Alta") }]} />
          </div>
        )}
        </>}
      </Section>

      <Section title={__t("Tipografía")} testId="section-typography">
        <div className="grid grid-cols-3 min-[420px]:grid-cols-6 gap-1.5" data-testid="font-family">
          {Object.keys(FONT_FAMILIES).map((f) => (
            <button key={f} type="button" onClick={() => updateDesign({ typography: { family: f } })} className={`rounded-xl border px-1 py-2 text-center transition-all ${d.typography.family === f ? "border-primary bg-primary/5" : "border-border hover:border-primary/40"}`} data-testid={`font-${f}`}>
              <div className="text-lg leading-none" style={{ fontFamily: FONT_FAMILIES[f] }}>{__t("Aa")}</div><div className="text-[9px] text-muted-foreground mt-1 leading-tight break-words hyphens-auto max-w-full">{FONT_LABELS[f]}</div>
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Choice label={__t("Tamaño del título")} value={d.typography.titleSize} onChange={(v) => updateDesign({ typography: { titleSize: v } })} testId="title-size" options={[{ value: 1, label: "S" }, { value: 2, label: "M" }, { value: 3, label: "L" }, { value: 4, label: "XL" }]} />
          <Choice label={__t("Peso")} value={d.typography.weight} onChange={(v) => updateDesign({ typography: { weight: v } })} testId="title-weight" options={[{ value: 500, label: __t("Normal") }, { value: 700, label: __t("Bold") }, { value: 800, label: __t("Black") }]} />
        </div>
        <SliderField label={__t("Espaciado de letras")} value={d.typography.letterSpacing} min={-1} max={4} step={0.5} onChange={(v) => updateDesign({ typography: { letterSpacing: v } })} testId="letter-spacing" />
      </Section>

      <Section title={__t("Botones y redes")} testId="section-buttons">
        <Choice label={__t("Estilo de botones")} value={d.buttons.style} onChange={(v) => updateDesign({ buttons: { style: v } })} testId="button-style" options={[{ value: "bubble", label: __t("Burbuja") }, { value: "glass", label: __t("Cristal") }, { value: "solid", label: __t("Sólido") }, { value: "outline", label: __t("Contorno") }, { value: "minimal", label: __t("Mínimo") }]} />
        <div className="grid grid-cols-2 gap-3">
          <SliderField label={__t("Redondeo")} value={d.buttons.radius} max={999} step={1} onChange={(v) => updateDesign({ buttons: { radius: v } })} testId="button-radius" />
          <Choice label={__t("Tamaño")} value={d.buttons.size} onChange={(v) => updateDesign({ buttons: { size: v } })} testId="button-size" options={[{ value: "sm", label: "S" }, { value: "md", label: "M" }, { value: "lg", label: "L" }]} />
        </div>
        <ToggleRow label={__t("Botones apilados")} desc="Enlaces destacados a todo el ancho, uno debajo de otro" checked={d.buttons.stack} onChange={(v) => updateDesign({ buttons: { stack: v } })} testId="toggle-button-stack" />
        <Choice label={__t("Redes sociales")} value={d.socialStyle} onChange={(v) => updateDesign({ socialStyle: v })} testId="social-style" options={[{ value: "icons", label: __t("Iconos") }, { value: "iconsNames", label: __t("Iconos + nombre") }, { value: "buttons", label: __t("Botones") }, { value: "bubbles", label: __t("Burbujas") }, { value: "bar", label: __t("Barra") }, { value: "outline", label: __t("Contorno") }, { value: "brand", label: __t("Colores de marca") }]} />
      </Section>

      <Section title={__t("Distribución")} defaultOpen={false} advanced testId="section-layout">
        <Choice label={__t("Alineación")} value={d.layout.align} onChange={(v) => updateDesign({ layout: { align: v } })} testId="layout-align" options={[{ value: "left", label: __t("Izquierda") }, { value: "center", label: __t("Centro") }]} />
        <Choice label={__t("Espaciado")} value={d.layout.spacing} onChange={(v) => updateDesign({ layout: { spacing: v } })} testId="layout-spacing" options={[{ value: "compact", label: __t("Compacto") }, { value: "medium", label: __t("Medio") }, { value: "airy", label: __t("Aireado") }]} />
        <SliderField label={__t("Bordes de la tarjeta")} value={d.layout.radius} max={48} onChange={(v) => updateDesign({ layout: { radius: v } })} testId="layout-radius" />
      </Section>
    </div>
  );
};

export default DesignPanel;
