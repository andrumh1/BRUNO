import React, { useEffect } from "react";
import { Volume2, Loader2, Square } from "lucide-react";
import useSpeaker from "@/components/tts/useSpeaker";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";

/**
 * ListenButton — «Escuchar» cualquier texto con la voz de BRUNO.
 * `text` → POST /ai/speak · `path` (+ `query`) → endpoint propio (p. ej. tarjeta pública).
 * variant: "inline" (texto pequeño, junto a Traducir) | "pill" | "icon".
 */
export const ListenButton = ({ text, path, query, variant = "inline", tone = "muted", className = "", testId = "listen-btn", label, onStateChange, active = true }) => {
  const { toggle, stop, state } = useSpeaker();
  useEffect(() => { onStateChange?.(state); }, [state]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!active) stop(); }, [active, stop]);
  if (!path && (!text || text.trim().length < 12)) return null;
  const onClick = async (e) => {
    e.stopPropagation(); e.preventDefault();
    try { await toggle(path ? { path, query, body: {} } : { text }); } catch (err) {
      brunoToast?.error?.(String(err?.message || "").includes("429") ? __t("Has escuchado muchos textos seguidos. Prueba en un rato.") : __t("No se pudo reproducir la voz"));
    }
  };
  const Icon = state === "loading" ? Loader2 : state === "playing" ? Square : Volume2;
  const txt = state === "loading" ? __t("Generando voz…") : state === "playing" ? __t("Detener") : (label || __t("Escuchar"));
  const color = tone === "own" ? "text-primary-foreground/80" : "text-primary";
  if (variant === "icon") {
    return (
      <button type="button" onClick={onClick} aria-label={txt} title={txt} aria-pressed={state === "playing"} className={`h-11 w-11 rounded-full bg-card shadow-sm border inline-flex items-center justify-center shrink-0 ${state === "playing" ? "text-primary ring-2 ring-primary/40" : ""} ${className}`} data-testid={testId} data-state={state}>
        <Icon className={`w-4 h-4 ${state === "loading" ? "animate-spin" : ""}`} />
      </button>
    );
  }
  if (variant === "pill") {
    return (
      <button type="button" onClick={onClick} aria-pressed={state === "playing"} className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-semibold ${state === "playing" ? "bg-primary text-primary-foreground" : "bg-primary/10 text-primary"} ${className}`} data-testid={testId} data-state={state}>
        <Icon className={`w-3.5 h-3.5 ${state === "loading" ? "animate-spin" : ""}`} />{txt}
      </button>
    );
  }
  return (
    <button type="button" onClick={onClick} aria-pressed={state === "playing"} className={`mt-0.5 inline-flex items-center gap-1 text-[10px] font-medium underline-offset-2 hover:underline ${color} ${className}`} data-testid={testId} data-state={state} data-no-dbltap>
      <Icon className={`w-3 h-3 ${state === "loading" ? "animate-spin" : ""}`} />{txt}
    </button>
  );
};

export default ListenButton;
