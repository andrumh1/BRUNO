import React, { useEffect, useRef, useState } from "react";
import axios from "axios";
import { AtSign, CheckCircle2, Loader2, XCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
export const USERNAME_RULE = "3–20 caracteres, empieza con letra; minúsculas, números, _ o . (sin puntos seguidos ni al final)";

/** Campo @usuario con comprobación de disponibilidad en vivo y sugerencias a partir del nombre. onStatus(available|null) */
export default function UsernameField({ value, onChange, name = "", onStatus, autoFocus = false, testid = "username" }) {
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
        const r = await axios.get(`${API}/auth/username/check`, { params: { u: v } });
        const reason = r.data.reason === "reserved" ? __t("Ese @usuario está reservado") : r.data.reason === "invalid" ? USERNAME_RULE : r.data.available ? "" : __t("Ese @usuario ya está en uso");
        setState({ checking: false, available: !!r.data.available, reason });
        onStatus?.(!!r.data.available);
      } catch { setState({ checking: false, available: null, reason: "" }); onStatus?.(null); }
    }, 350);
    return () => clearTimeout(timer.current);
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  const Icon = state.checking ? Loader2 : state.available === true ? CheckCircle2 : state.available === false ? XCircle : null;
  return (
    <div className="space-y-2">
      <label className="text-sm font-medium">{__t("Tu @usuario")} <span className="text-muted-foreground font-normal">· {__t("único en BRUNO, HIVE, DEAL y MEOW")}</span></label>
      <div className="relative">
        <AtSign className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
        <Input value={value} onChange={(e) => onChange(e.target.value.toLowerCase().replace(/\s+/g, ""))} placeholder="juan.perez" className="pl-10 pr-10 lowercase" autoFocus={autoFocus}
               autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={21} required data-testid={`${testid}-input`} />
        {Icon && <Icon className={`absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 ${state.checking ? "animate-spin text-muted-foreground" : state.available ? "text-emerald-500" : "text-destructive"}`} />}
      </div>
      <p className={`text-xs ${state.available === false ? "text-destructive" : "text-muted-foreground"}`} data-testid={`${testid}-hint`}>
        {state.available === false ? state.reason : state.available ? __t("Disponible. Recuerda: el @ se elige una sola vez.") : USERNAME_RULE}
      </p>
      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-1.5" data-testid={`${testid}-suggestions`}>
          <span className="text-xs text-muted-foreground self-center">{__t("Sugerencias")}:</span>
          {suggestions.map((s) => (
            <button key={s} type="button" onClick={() => onChange(s)} className="text-xs rounded-full border border-border/70 bg-muted/60 px-2.5 py-1 hover:border-primary hover:text-primary transition-colors" data-testid={`${testid}-suggestion-${s}`}>@{s}</button>
          ))}
        </div>
      )}
    </div>
  );
}
