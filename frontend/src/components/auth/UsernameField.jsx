import React, { useEffect, useRef, useState } from "react";
import axios from "axios";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { normalizeHandle } from "@/lib/handle";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
export const USERNAME_RULE_ES = "3–20 caracteres, empieza con letra; minúsculas, números, _ o . (sin puntos seguidos ni al final)";
export const USERNAME_RULE = USERNAME_RULE_ES;

/** Mensaje legible para la respuesta del backend (check / register 409 / claim). */
export function usernameReasonText(reason) {
  if (reason === "reserved") return __t("Ese @usuario está reservado");
  if (reason === "invalid") return __t(USERNAME_RULE_ES);
  if (reason === "taken") return __t("Ese @usuario ya está en uso");
  if (reason === "already_set") return __t("Esta cuenta ya tiene un @usuario");
  return "";
}

/** Campo @usuario. La comprobación en vivo es solo una AYUDA: quien decide es el backend al registrar/confirmar.
 *  onStatus(true|false|null): null = aún sin comprobar o no se pudo comprobar (nunca bloquea el envío). */
export default function UsernameField({ value, onChange, name = "", email = "", onStatus, autoFocus = false, testid = "username", serverError = "", serverSuggestions = [] }) {
  const [state, setState] = useState({ checking: false, available: null, reason: "" });
  const [suggestions, setSuggestions] = useState([]);
  const timer = useRef(null);

  useEffect(() => {
    if (!name || name.trim().length < 2) return undefined;
    const id = setTimeout(() => {
      axios.get(`${API}/auth/username/suggest`, { params: { name } }).then((r) => setSuggestions(r.data.suggestions || [])).catch(() => {});
    }, 500);
    return () => clearTimeout(id);
  }, [name]);

  useEffect(() => {
    clearTimeout(timer.current);
    const v = (value || "").trim().replace(/^@/, "");
    if (!v) { setState({ checking: false, available: null, reason: "" }); onStatus?.(null); return undefined; }
    setState((s) => ({ ...s, checking: true }));
    timer.current = setTimeout(async () => {
      try {
        const r = await axios.get(`${API}/auth/username/check`, { params: { u: v, ...(email ? { email } : {}) } });
        setState({ checking: false, available: !!r.data.available, reason: r.data.available ? "" : usernameReasonText(r.data.reason) });
        onStatus?.(!!r.data.available);
      } catch { setState({ checking: false, available: null, reason: "" }); onStatus?.(null); }
    }, 350);
    return () => clearTimeout(timer.current);
  }, [value, email]); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = serverSuggestions.length ? serverSuggestions : suggestions;
  const hasError = !!serverError || state.available === false;
  const Icon = state.checking ? Loader2 : state.available === true && !serverError ? CheckCircle2 : hasError ? XCircle : null;
  return (
    <div className="space-y-2">
      <label className="text-sm font-medium">{__t("Tu @usuario")} <span className="text-muted-foreground font-normal">· {__t("único en BRUNO, HIVE, DEAL y MEOW")}</span></label>
      <div className="relative">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-base font-semibold text-muted-foreground pointer-events-none select-none" aria-hidden="true" data-testid={`${testid}-prefix`}>@</span>
        <Input value={value} onChange={(e) => onChange(normalizeHandle(e.target.value))} onPaste={(e) => { const txt = e.clipboardData?.getData("text"); if (txt == null) return; e.preventDefault(); onChange(normalizeHandle(txt)); }} placeholder="juan.perez" className="pl-8 pr-10 lowercase" autoFocus={autoFocus}
               autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={21} required data-testid={`${testid}-input`} />
        {Icon && <Icon className={`absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 ${state.checking ? "animate-spin text-muted-foreground" : hasError ? "text-destructive" : "text-emerald-500"}`} />}
      </div>
      <p className={`text-xs ${hasError ? "text-destructive" : "text-muted-foreground"}`} data-testid={`${testid}-hint`}>
        {serverError || (state.available === false ? state.reason : state.available ? __t("Disponible. Recuerda: el @ se elige una sola vez.") : __t(USERNAME_RULE_ES))}
      </p>
      {shown.length > 0 && (
        <div className="flex flex-wrap gap-1.5" data-testid={`${testid}-suggestions`}>
          <span className="text-xs text-muted-foreground self-center">{__t("Sugerencias")}:</span>
          {shown.map((s) => (
            <button key={s} type="button" onClick={() => onChange(s)} className="text-xs rounded-full border border-border/70 bg-muted/60 px-2.5 py-1 hover:border-primary hover:text-primary transition-colors" data-testid={`${testid}-suggestion-${s}`}>@{s}</button>
          ))}
        </div>
      )}
    </div>
  );
}
