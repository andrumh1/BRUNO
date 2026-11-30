/* Aviso discreto en la tarjeta pública: «View in English» / «Ver en español» con un toque (cambia el idioma de la interfaz de BRUNO, no el contenido del creador). */
import React, { useState } from "react";
import { Globe, X } from "lucide-react";
import { useLanguage, t as __t } from "@/contexts/LanguageContext";

const KEY = "bruno_visitor_lang_hint_dismissed";

export const VisitorLanguageHint = ({ hidden = false }) => {
  const { language, setPref } = useLanguage();
  const [dismissed, setDismissed] = useState(() => { try { return sessionStorage.getItem(KEY) === "1"; } catch { return false; } });
  if (hidden || dismissed) return null;
  const other = language === "en" ? "es" : "en";
  const label = other === "en" ? "View in English" : "Ver en español";
  const close = () => { try { sessionStorage.setItem(KEY, "1"); } catch { /* ignore */ } setDismissed(true); };
  return (
    <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-30 inline-flex items-center gap-1 rounded-full bg-card/90 backdrop-blur-xl border border-border/60 shadow-lg pl-3 pr-1 h-9 text-xs" role="status" data-testid="visitor-lang-hint">
      <Globe className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
      <button type="button" onClick={() => { setPref(other); close(); }} className="font-semibold hover:text-primary px-1" data-testid="visitor-lang-switch">{label}</button>
      <button type="button" onClick={close} className="w-7 h-7 rounded-full grid place-items-center hover:bg-muted" aria-label={__t("Cerrar")} data-testid="visitor-lang-dismiss"><X className="w-3.5 h-3.5" /></button>
    </div>
  );
};

export default VisitorLanguageHint;
