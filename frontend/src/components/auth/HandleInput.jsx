import React from "react";
import { Mail, Phone } from "lucide-react";
import { Input } from "@/components/ui/input";
import { normalizeHandle, normalizeIdentifier, looksLikeEmail, looksLikePhone } from "@/lib/handle";

/** Campo @usuario con la «@» fija como prefijo: la persona escribe solo su nombre; si pega «@nombre» se normaliza (nunca «@@»).
 *  allowContact: también acepta teléfono o correo (login / recuperación); el prefijo cambia de icono según lo escrito. */
export default function HandleInput({ value = "", onChange, allowContact = false, className = "", prefixTestId, ...inputProps }) {
  const contact = allowContact && (looksLikeEmail(value) || looksLikePhone(value));
  const Prefix = contact ? (looksLikeEmail(value) ? Mail : Phone) : null;
  return (
    <div className="relative">
      <span className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none select-none text-muted-foreground" aria-hidden="true" data-testid={prefixTestId || "handle-prefix"} data-prefix={contact ? "contact" : "at"}>
        {Prefix ? <Prefix className="w-5 h-5" /> : <span className="text-base font-semibold leading-none">@</span>}
      </span>
      <Input
        value={value}
        onChange={(e) => onChange?.(allowContact ? normalizeIdentifier(e.target.value) : normalizeHandle(e.target.value))}
        onPaste={(e) => { const txt = e.clipboardData?.getData("text"); if (txt == null) return; e.preventDefault(); onChange?.(allowContact ? normalizeIdentifier(txt) : normalizeHandle(txt)); }}
        className={`${contact ? "pl-10" : "pl-8"} ${className}`}
        autoCapitalize="none" autoCorrect="off" spellCheck={false}
        {...inputProps}
      />
    </div>
  );
}
