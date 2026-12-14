import React from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Globe, Check } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";

const LABELS = { auto: "Automático según mi país", es: "Español", en: "English", pt: "Português", gn: "Avañe'ẽ (Guaraní)" };
const SHORT = { auto: "AUTO", es: "ES", en: "EN", pt: "PT", gn: "GN" };

/** Selector de idioma unificado (acceso, bienvenida, cabeceras y Ajustes). Lee y guarda la MISMA preferencia (auto | es | en | pt | gn).
 *  variants: pill (segmentado Auto/ES/EN) · segmented (3 botones anchos, Ajustes) · minimal · icon · default (menú desplegable) */
const LanguageSwitcher = ({ variant = "default", showLabel = false, className = "" }) => {
  const { language, pref, setPref, prefs = ["auto", "es", "en", "pt", "gn"], country } = useLanguage();
  const autoHint = country ? `${__t("Automático según mi país")} (${country} → ${language.toUpperCase()})` : __t("Automático según mi país");

  if (variant === "pill" || variant === "segmented") {
    const seg = variant === "segmented";
    return (
      <div role="radiogroup" aria-label={__t("Idioma")} className={seg ? `grid grid-cols-3 gap-2 ${className}` : `inline-flex items-center gap-0.5 rounded-full border border-border/60 bg-card/70 backdrop-blur-xl p-0.5 shadow-sm ${className}`} data-testid="language-pill">
        {!seg && <Globe className="w-3.5 h-3.5 text-muted-foreground ml-2 mr-1" aria-hidden="true" />}
        {prefs.map((opt) => (
          <button key={opt} type="button" role="radio" aria-checked={pref === opt} onClick={() => setPref(opt)}
                  className={seg
                    ? `py-2.5 px-2 rounded-xl text-xs font-medium transition-colors ${pref === opt ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"}`
                    : `px-3 h-7 rounded-full text-xs font-semibold transition-colors ${pref === opt ? "bg-primary text-primary-foreground shadow" : "text-muted-foreground hover:text-foreground"}`}
                  data-testid={`language-option-${opt}`} title={opt === "auto" ? autoHint : LABELS[opt]}>
            {seg ? (opt === "auto" ? __t("Automático") : LABELS[opt]) : SHORT[opt]}
          </button>
        ))}
      </div>
    );
  }

  const trigger = variant === "icon"
    ? <Button variant="ghost" size="icon" className={className} title={__t("Idioma")} data-testid="language-switcher-icon"><Globe className="w-5 h-5" /><span className="sr-only">{language.toUpperCase()}</span></Button>
    : variant === "minimal"
      ? <button type="button" className={`px-2 py-1 text-xs font-medium rounded-md bg-muted hover:bg-muted/80 transition-colors ${className}`} title={__t("Idioma")} data-testid="language-switcher-minimal">{pref === "auto" ? `${language.toUpperCase()}·A` : language.toUpperCase()}</button>
      : <Button variant="outline" size="sm" className={`gap-2 ${className}`} data-testid="language-switcher"><Globe className="w-4 h-4" />{showLabel ? <span>{__t(LABELS[pref])}</span> : <span className="font-medium">{language.toUpperCase()}</span>}</Button>;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[14rem]" data-testid="language-menu">
        {prefs.map((opt) => (
          <DropdownMenuItem key={opt} onClick={() => setPref(opt)} className="flex items-center justify-between gap-3" data-testid={`language-option-${opt}`}>
            <span>{opt === "auto" ? autoHint : LABELS[opt]}</span>{pref === opt && <Check className="w-4 h-4 text-primary" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default LanguageSwitcher;
