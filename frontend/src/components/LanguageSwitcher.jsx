import React from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { Globe } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";

const LABELS = { es: "Español", en: "English" };

/** Selector de idioma unificado (Ajustes, acceso, bienvenida). variants: pill (segmentado ES/EN) · minimal · icon · default */
const LanguageSwitcher = ({ variant = "default", showLabel = false, className = "" }) => {
  const { language, toggleLanguage, setLanguage, supported = ["es", "en"] } = useLanguage();

  if (variant === "pill") {
    return (
      <div role="radiogroup" aria-label={__t("Idioma")} className={`inline-flex items-center gap-0.5 rounded-full border border-border/60 bg-card/70 backdrop-blur-xl p-0.5 shadow-sm ${className}`} data-testid="language-pill">
        <Globe className="w-3.5 h-3.5 text-muted-foreground ml-2 mr-1" aria-hidden="true" />
        {supported.map((opt) => (
          <button key={opt} type="button" role="radio" aria-checked={language === opt} onClick={() => setLanguage(opt)}
                  className={`px-3 h-7 rounded-full text-xs font-semibold transition-colors ${language === opt ? "bg-primary text-primary-foreground shadow" : "text-muted-foreground hover:text-foreground"}`}
                  data-testid={`language-pill-${opt}`} title={LABELS[opt]}>
            {opt.toUpperCase()}
          </button>
        ))}
      </div>
    );
  }

  if (variant === "minimal") {
    return (
      <button
        onClick={toggleLanguage}
        className={`px-2 py-1 text-xs font-medium rounded-md bg-muted hover:bg-muted/80 transition-colors ${className}`}
        title={language === "es" ? __t("Switch to English") : __t("Cambiar a Español")}
        data-testid="language-switcher-minimal"
      >
        {language === "es" ? "EN" : "ES"}
      </button>
    );
  }

  if (variant === "icon") {
    return (
      <Button variant="ghost" size="icon" onClick={toggleLanguage} className={className} title={language === "es" ? __t("Switch to English") : __t("Cambiar a Español")} data-testid="language-switcher-icon">
        <Globe className="w-5 h-5" />
        <span className="sr-only">{language === "es" ? "EN" : "ES"}</span>
      </Button>
    );
  }

  return (
    <Button variant="outline" size="sm" onClick={toggleLanguage} className={`gap-2 ${className}`} data-testid="language-switcher">
      <Globe className="w-4 h-4" />
      {showLabel ? <span>{language === "es" ? __t("English") : __t("Español")}</span> : <span className="font-medium">{language === "es" ? "EN" : "ES"}</span>}
    </Button>
  );
};

export default LanguageSwitcher;
