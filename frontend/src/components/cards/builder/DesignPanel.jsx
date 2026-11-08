import React from "react";
import { RotateCcw } from "lucide-react";
import { Section, Choice, ColorField, SliderField, ToggleRow } from "./controls";
import PresetPicker from "./PresetPicker";
import { FONT_FAMILIES, FONT_LABELS } from "@/lib/cardDesign";
import { t } from "@/contexts/LanguageContext";

const BRAND = [["Crema", "#F9F1EA", "#474747"], ["Naranja", "#FF6A00", "#FFFFFF"], ["Gris", "#474747", "#F9F1EA"], ["Blanco", "#FFFFFF", "#474747"], ["Noche", "#111111", "#F9F1EA"], ["Marfil", "#F4EFE6", "#141414"], ["Champán", "#0E0E0E", "#E8D3A8"]];

// Quick + advanced design controls. Every control writes straight into cardDesign (live preview).
const DesignPanel = ({ card, design, setPreset, updateDesign, resetDesign }) => {
  const d = design;
  return (
    <div className="space-y-3" data-testid="panel-design">
      <Section title={t("Estilo inicial")} testId="section-preset">
        <PresetPicker value={d.preset} onPick={setPreset} data={card} compact />
        <button type="button" onClick={resetDesign} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground" data-testid="reset-design-btn"><RotateCcw className="w-3.5 h-3.5" />{t("Restablecer diseño (conserva tu información)")}</button>
      </Section>

      <Section title={t("Colores")} testId="section-colors">
        <div className="flex flex-wrap gap-2" data-testid="brand-color-presets">
          {BRAND.map(([label, bg, fg]) => (
            <button key={label} type="button" onClick={() => updateDesign({ background: { color: bg }, colors: { text: fg } })} className={`inline-flex items-center gap-2 rounded-full border px-3 h-8 text-xs font-medium hover:scale-105 transition-transform ${d.background.color.toUpperCase() === bg ? "border-primary ring-2 ring-primary/30" : "border-border"}`} data-testid={`brand-${bg.slice(1).toLowerCase()}`}>
              <span className="w-3.5 h-3.5 rounded-full border border-black/10" style={{ backgroundColor: bg }} />{label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-3">
          <ColorField label={t("Fondo")} value={d.background.color} onChange={(v) => updateDesign({ background: { color: v } })} testId="color-bg" />
          <ColorField label={t("Texto")} value={d.colors.text} onChange={(v) => updateDesign({ colors: { text: v } })} testId="color-text" />
          <ColorField label={t("Acento")} value={d.colors.accent} onChange={(v) => updateDesign({ colors: { accent: v } })} testId="color-accent" />
        </div>
        <p className="text-[11px] text-muted-foreground mt-2" data-testid="accent-hint">{t("El acento también colorea los botones y controles de la página al ver tu tarjeta, sin cambiar el color de la app de quien la mira.")}</p>
      </Section>

      <Section title={t("Fondo")} testId="section-background">
        <Choice label={t("Tipo")} value={d.background.type} onChange={(v) => updateDesign({ background: { type: v } })} testId="bg-type" options={[{ value: "color", label: t("Color") }, { value: "gradient", label: t("Gradiente") }, { value: "image", label: t("Imagen") }, { value: "fullimage", label: t("Imagen completa") }, { value: "animated", label: t("Animado") }]} />
        {["gradient", "animated"].includes(d.background.type) && (
          <div className="grid grid-cols-2 gap-3">
            <ColorField label={t("Segundo color")} value={d.background.color2} onChange={(v) => updateDesign({ background: { color2: v } })} testId="color-bg2" />
            <SliderField label={t("Ángulo")} value={d.background.angle} min={0} max={360} onChange={(v) => updateDesign({ background: { angle: v } })} testId="bg-angle" />
          </div>
        )}
        {["image", "fullimage"].includes(d.background.type) && (
          <div className="space-y-3">
            <p className="text-[11px] text-muted-foreground">{t("Usa el banner como imagen de fondo. Súbelo en Multimedia.")}</p>
            <SliderField label={t("Oscurecer (overlay)")} value={d.background.overlay} onChange={(v) => updateDesign({ background: { overlay: v } })} testId="bg-overlay" />
            <SliderField label={t("Desenfoque")} value={d.background.blur} max={30} onChange={(v) => updateDesign({ background: { blur: v } })} testId="bg-blur" />
            <SliderField label={t("Brillo")} value={d.background.brightness} min={40} max={140} onChange={(v) => updateDesign({ background: { brightness: v } })} testId="bg-brightness" />
          </div>
        )}
      </Section>

      <Section title={t("Cabecera, avatar y banner")} testId="section-avatar">
        <Choice label={t("Composición de la cabecera")} value={d.layout.header || "classic"} onChange={(v) => updateDesign({ layout: { header: v } })} testId="header-mode" options={[{ value: "classic", label: t("Clásica") }, { value: "hero", label: t("Foto protagonista") }, { value: "portrait", label: t("Retrato centrado") }, { value: "editorial", label: t("Editorial") }]} />
        {d.layout.header === "hero" && (
          <div className="space-y-4" data-testid="hero-controls">
            <Choice label={t("Altura de la portada")} value={d.hero.height} onChange={(v) => updateDesign({ hero: { height: v } })} testId="hero-height" options={[{ value: "md", label: t("Media") }, { value: "lg", label: t("Alta") }, { value: "xl", label: t("Pantalla") }]} />
            <SliderField label={t("Degradado inferior")} value={d.hero.fade} onChange={(v) => updateDesign({ hero: { fade: v } })} testId="hero-fade" />
            <ToggleRow label={t("Redes sobre la foto")} desc="Fila de iconos debajo del nombre, dentro de la portada" checked={d.hero.social} onChange={(v) => updateDesign({ hero: { social: v } })} testId="toggle-hero-social" />
          </div>
        )}
        {(d.layout.header || "classic") !== "hero" && <>
        <Choice label={t("Forma del avatar")} value={d.avatar.shape} onChange={(v) => updateDesign({ avatar: { shape: v } })} testId="avatar-shape" options={[{ value: "circle", label: t("Circular") }, { value: "rounded", label: t("Redondeado") }, { value: "bubble", label: t("Burbuja") }]} />
        {(d.layout.header || "classic") === "classic" && <Choice label={t("Posición")} value={d.avatar.position} onChange={(v) => updateDesign({ avatar: { position: v } })} testId="avatar-position" options={[{ value: "center", label: t("Centro") }, { value: "left", label: t("Izquierda") }, { value: "right", label: t("Derecha") }, { value: "overlap", label: t("Sobre banner") }, { value: "floating", label: t("Flotante") }, { value: "inBanner", label: t("Dentro del banner") }]} />}
        <SliderField label={t("Tamaño")} value={d.avatar.size} min={56} max={160} step={4} onChange={(v) => updateDesign({ avatar: { size: v } })} testId="avatar-size" />
        </>}
        {(d.layout.header || "classic") === "classic" && <>
        <ToggleRow label={t("Banner")} desc="Franja superior con imagen, color o gradiente" checked={d.banner.enabled} onChange={(v) => updateDesign({ banner: { enabled: v } })} testId="toggle-banner" />
        {d.banner.enabled && (
          <div className="grid grid-cols-2 gap-3">
            <Choice label={t("Estilo")} value={d.banner.style} onChange={(v) => updateDesign({ banner: { style: v } })} testId="banner-style" options={[{ value: "image", label: t("Imagen") }, { value: "color", label: t("Color") }, { value: "gradient", label: t("Gradiente") }]} />
            <Choice label={t("Altura")} value={d.banner.height} onChange={(v) => updateDesign({ banner: { height: v } })} testId="banner-height" options={[{ value: "sm", label: t("Baja") }, { value: "md", label: t("Media") }, { value: "lg", label: t("Alta") }]} />
          </div>
        )}
        </>}
      </Section>

      <Section title={t("Tipografía")} testId="section-typography">
        <div className="grid grid-cols-6 gap-1.5" data-testid="font-family">
          {Object.keys(FONT_FAMILIES).map((f) => (
            <button key={f} type="button" onClick={() => updateDesign({ typography: { family: f } })} className={`rounded-xl border px-1 py-2 text-center transition-all ${d.typography.family === f ? "border-primary bg-primary/5" : "border-border hover:border-primary/40"}`} data-testid={`font-${f}`}>
              <div className="text-lg leading-none" style={{ fontFamily: FONT_FAMILIES[f] }}>{t("Aa")}</div><div className="text-[9px] text-muted-foreground mt-1">{FONT_LABELS[f]}</div>
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Choice label={t("Tamaño del título")} value={d.typography.titleSize} onChange={(v) => updateDesign({ typography: { titleSize: v } })} testId="title-size" options={[{ value: 1, label: "S" }, { value: 2, label: "M" }, { value: 3, label: "L" }, { value: 4, label: "XL" }]} />
          <Choice label={t("Peso")} value={d.typography.weight} onChange={(v) => updateDesign({ typography: { weight: v } })} testId="title-weight" options={[{ value: 500, label: t("Normal") }, { value: 700, label: t("Bold") }, { value: 800, label: t("Black") }]} />
        </div>
        <SliderField label={t("Espaciado de letras")} value={d.typography.letterSpacing} min={-1} max={4} step={0.5} onChange={(v) => updateDesign({ typography: { letterSpacing: v } })} testId="letter-spacing" />
      </Section>

      <Section title={t("Botones y redes")} testId="section-buttons">
        <Choice label={t("Estilo de botones")} value={d.buttons.style} onChange={(v) => updateDesign({ buttons: { style: v } })} testId="button-style" options={[{ value: "bubble", label: t("Burbuja") }, { value: "glass", label: t("Cristal") }, { value: "solid", label: t("Sólido") }, { value: "outline", label: t("Contorno") }, { value: "minimal", label: t("Mínimo") }]} />
        <div className="grid grid-cols-2 gap-3">
          <SliderField label={t("Redondeo")} value={d.buttons.radius} max={999} step={1} onChange={(v) => updateDesign({ buttons: { radius: v } })} testId="button-radius" />
          <Choice label={t("Tamaño")} value={d.buttons.size} onChange={(v) => updateDesign({ buttons: { size: v } })} testId="button-size" options={[{ value: "sm", label: "S" }, { value: "md", label: "M" }, { value: "lg", label: "L" }]} />
        </div>
        <ToggleRow label={t("Botones apilados")} desc="Enlaces destacados a todo el ancho, uno debajo de otro" checked={d.buttons.stack} onChange={(v) => updateDesign({ buttons: { stack: v } })} testId="toggle-button-stack" />
        <Choice label={t("Redes sociales")} value={d.socialStyle} onChange={(v) => updateDesign({ socialStyle: v })} testId="social-style" options={[{ value: "icons", label: t("Iconos") }, { value: "iconsNames", label: t("Iconos + nombre") }, { value: "buttons", label: t("Botones") }, { value: "bubbles", label: t("Burbujas") }, { value: "bar", label: t("Barra") }, { value: "outline", label: t("Contorno") }, { value: "brand", label: t("Colores de marca") }]} />
      </Section>

      <Section title={t("Distribución")} defaultOpen={false} advanced testId="section-layout">
        <Choice label={t("Alineación")} value={d.layout.align} onChange={(v) => updateDesign({ layout: { align: v } })} testId="layout-align" options={[{ value: "left", label: t("Izquierda") }, { value: "center", label: t("Centro") }]} />
        <Choice label={t("Espaciado")} value={d.layout.spacing} onChange={(v) => updateDesign({ layout: { spacing: v } })} testId="layout-spacing" options={[{ value: "compact", label: t("Compacto") }, { value: "medium", label: t("Medio") }, { value: "airy", label: t("Aireado") }]} />
        <SliderField label={t("Bordes de la tarjeta")} value={d.layout.radius} max={48} onChange={(v) => updateDesign({ layout: { radius: v } })} testId="layout-radius" />
      </Section>
    </div>
  );
};

export default DesignPanel;
