/* Hoja del visitante para una subtarjeta: identidad (cuenta BRUNO o invitado con nombre y teléfono), estado real y flujo por tipo. */
import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2, LogIn, X } from "lucide-react";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { t as __t } from "@/contexts/LanguageContext";
import { useSubcardFlow } from "./useSubcardFlow";
import { FLOWS, NEEDS_IDENTITY, InfoFlow } from "./SubcardFlows";

const GuestForm = ({ onDone }) => {
  const [name, setName] = useState(""); const [phone, setPhone] = useState("");
  const ok = name.trim().length >= 2 && phone.replace(/\D/g, "").length >= 7;
  return (
    <div className="space-y-3 rounded-2xl border border-border bg-background/70 p-3" data-testid="guest-form">
      <p className="text-sm font-semibold">{__t("¿Cómo te llamas?")}</p>
      <p className="text-xs text-muted-foreground">{__t("Con tu cuenta BRUNO tus cupones y sellos quedan guardados en «Mis subtarjetas». Sin cuenta, conserva el código que recibirás.")}</p>
      <Button asChild variant="secondary" className="w-full rounded-full"><Link to={`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`} data-testid="guest-login-link"><LogIn className="w-4 h-4 mr-1.5" />{__t("Iniciar sesión en BRUNO")}</Link></Button>
      <div className="flex items-center gap-2 text-[11px] text-muted-foreground"><span className="flex-1 h-px bg-border" />{__t("o continúa como invitado")}<span className="flex-1 h-px bg-border" /></div>
      <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={__t("Nombre")} className="rounded-xl bg-background/60" data-testid="guest-name" />
      <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={__t("Teléfono (WhatsApp)")} inputMode="tel" className="rounded-xl bg-background/60" data-testid="guest-phone" />
      <Button className="w-full rounded-full" disabled={!ok} onClick={() => onDone({ name: name.trim(), phone: phone.trim() })} data-testid="guest-continue">{__t("Continuar")}</Button>
    </div>
  );
};

export const SubcardActionSheet = ({ open, onClose, subcard, cardId, cardTitle, ownerHandle, refCode, following, onFollowChange }) => {
  const flow = useSubcardFlow(subcard || {});
  const [mine, setMine] = useState(null);
  useEffect(() => {
    if (!open || !subcard) return;
    let alive = true; setMine(null);
    flow.mine().then((l) => alive && setMine(l)).catch(() => alive && setMine([]));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, subcard?.id, flow.user, flow.guest]);
  if (!subcard) return null;
  const Flow = FLOWS[subcard.kind] || InfoFlow;
  const s = { ...subcard, owner_chat: ownerHandle ? `/chat?to=${ownerHandle}` : null, card_title: cardTitle };
  const live = subcard.state === "active";
  const askIdentity = NEEDS_IDENTITY.has(subcard.kind) && flow.needsIdentity;
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="bottom" className="rounded-t-3xl p-5 pb-8 max-w-lg mx-auto max-h-[92vh] overflow-y-auto" data-testid={`subcard-sheet-${subcard.kind}`}>
        <button type="button" onClick={onClose} className="absolute right-4 top-4 w-8 h-8 rounded-full grid place-items-center hover:bg-muted" aria-label={__t("Cerrar")} data-testid="subcard-sheet-close"><X className="w-4 h-4" /></button>
        <div className="flex items-start gap-3 pr-8">
          {subcard.image && <img src={subcard.image} alt="" className="w-14 h-14 rounded-xl object-cover" />}
          <div className="min-w-0"><p className="font-bold leading-tight" data-testid="subcard-sheet-title">{subcard.title}</p><p className="text-xs text-muted-foreground">{cardTitle}</p></div>
        </div>
        {subcard.description && <p className="text-sm mt-3 whitespace-pre-line text-foreground/85">{subcard.description}</p>}
        <div className="mt-4">
          {!live && subcard.kind !== "compartir" && subcard.kind !== "credencial_empleado" ? <p className="text-sm text-muted-foreground rounded-2xl border border-border p-3" data-testid="subcard-sheet-unavailable">{subcard.state === "paused" ? __t("Esta opción está pausada por el momento.") : subcard.state === "scheduled" ? __t("Estará disponible en la fecha indicada.") : subcard.state === "exhausted" ? __t("Se agotaron los cupos.") : __t("Esta opción ya finalizó.")}</p>
            : askIdentity ? <GuestForm onDone={flow.identify} />
              : mine === null && NEEDS_IDENTITY.has(subcard.kind) ? <div className="py-6 grid place-items-center"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
                : <Flow s={s} flow={flow} mine={mine || []} refCode={refCode} cardId={cardId} title={cardTitle} following={following} onChange={onFollowChange} />}
        </div>
        {flow.user && NEEDS_IDENTITY.has(subcard.kind) && <p className="mt-4 text-center text-xs"><Link to="/mis-subtarjetas" className="text-primary font-semibold" data-testid="link-my-subcards">{__t("Ver mis cupones, sellos y reservas")}</Link></p>}
        {!flow.user && flow.guest && NEEDS_IDENTITY.has(subcard.kind) && <p className="mt-4 text-center text-[11px] text-muted-foreground">{__t("Invitado")}: {flow.guest.name} · {flow.guest.phone} · <button type="button" className="text-primary font-semibold" onClick={() => { localStorage.removeItem("bruno_subcard_guest"); window.location.reload(); }} data-testid="guest-change">{__t("cambiar")}</button></p>}
      </SheetContent>
    </Sheet>
  );
};

export default SubcardActionSheet;
