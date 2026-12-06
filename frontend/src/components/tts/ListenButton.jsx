import React, { useEffect, useState } from "react";
import { Volume2, Loader2, Square, RotateCcw } from "lucide-react";
import useSpeaker from "@/components/tts/useSpeaker";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";

/**
 * ListenButton — «Escuchar» cualquier texto con la voz de BRUNO.
 * `text` → POST /ai/speak · `path` (+ `query`) → endpoint propio (p. ej. tarjeta pública).
 * variant: "inline" (texto pequeño, junto a Traducir) | "pill" | "icon".
 * Si la voz no llega (timeout/error) el botón pasa a estado "error" visible y un toque reintenta.
 */
const errorMessage = (err) => {
  const m = String(err?.message || "");
  if (m.includes("429")) return __t("Has escuchado muchos textos seguidos. Prueba en un rato.");
  if (m.includes("timeout") || m.includes("504")) return __t("La voz tardó demasiado en generarse. Toca para reintentar.");
  if (m.includes("403") || m.includes("404")) return __t("Esta tarjeta no está disponible para escuchar.");
  return __t("No se pudo reproducir la voz. Toca para reintentar.");
};

export const ListenButton = ({ text, path, query, variant = "inline", tone = "muted", className = "", testId = "listen-btn", label, onStateChange, active = true }) => {
  const { toggle, stop, state: playState } = useSpeaker();
  const [err, setErr] = useState("");
  const state = err && playState === "idle" ? "error" : playState;
  useEffect(() => { onStateChange?.(state); }, [state]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!active) stop(); }, [active, stop]);
  useEffect(() => { if (playState !== "idle") setErr(""); }, [playState]);
  if (!path && (!text || text.trim().length < 12)) return null;
  const onClick = async (e) => {
    e.stopPropagation(); e.preventDefault();
    setErr("");
    try { await toggle(path ? { path, query, body: {} } : { text }); } catch (error) {
      const msg = errorMessage(error);
      setErr(msg);
      brunoToast?.error?.(msg, { action: { label: __t("Reintentar"), onClick: () => { setErr(""); toggle(path ? { path, query, body: {} } : { text }).catch((e2) => setErr(errorMessage(e2))); } } });
    }
  };
  const Icon = state === "loading" ? Loader2 : state === "playing" ? Square : state === "error" ? RotateCcw : Volume2;
  const txt = state === "loading" ? __t("Generando voz…") : state === "playing" ? __t("Detener") : state === "error" ? err : (label || __t("Escuchar"));
  const color = tone === "own" ? "text-primary-foreground/80" : "text-primary";
  const errCls = state === "error" ? "text-destructive ring-2 ring-destructive/40" : "";
  if (variant === "icon") {
    return (
      <button type="button" onClick={onClick} aria-label={txt} title={txt} aria-pressed={state === "playing"} className={`h-11 w-11 rounded-full bg-card shadow-sm border inline-flex items-center justify-center shrink-0 ${state === "playing" ? "text-primary ring-2 ring-primary/40" : ""} ${errCls} ${className}`} data-testid={testId} data-state={state}>
        <Icon className={`w-4 h-4 ${state === "loading" ? "animate-spin" : ""}`} />
      </button>
    );
  }
  if (variant === "pill") {
    return (
      <button type="button" onClick={onClick} aria-pressed={state === "playing"} className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-semibold ${state === "playing" ? "bg-primary text-primary-foreground" : state === "error" ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"} ${className}`} data-testid={testId} data-state={state}>
        <Icon className={`w-3.5 h-3.5 ${state === "loading" ? "animate-spin" : ""}`} />{state === "error" ? __t("Reintentar voz") : txt}
      </button>
    );
  }
  return (
    <button type="button" onClick={onClick} aria-pressed={state === "playing"} className={`mt-0.5 inline-flex items-center gap-1 text-[10px] font-medium underline-offset-2 hover:underline ${state === "error" ? "text-destructive" : color} ${className}`} data-testid={testId} data-state={state} data-no-dbltap>
      <Icon className={`w-3 h-3 ${state === "loading" ? "animate-spin" : ""}`} />{state === "error" ? __t("Reintentar voz") : txt}
    </button>
  );
};

export default ListenButton;
