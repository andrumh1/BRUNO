/* Compra de un cuerpo premium del avatar (B-Mall 3D): US$3, para siempre en tu cuenta.
   Web → Stripe. App (iOS / Android) → App Store / Google Play cuando la tienda está disponible (las tiendas lo exigen para bienes digitales). */
import React, { useState } from "react";
import { CreditCard, Loader2, ShoppingBag, Check, Sparkles } from "lucide-react";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useBrunoCheckout } from "@/hooks/useBrunoCheckout";
import { useStoreBilling, storeErrorMsg } from "@/hooks/useStoreBilling";
import { isNative } from "@/native/capacitor";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";

const EMOJI = { alien: "👽", robot: "🤖", felino: "🐱", oso: "🐻", conejo: "🐰", dino: "🦖", zombi: "🧟" };
const NAMES = { alien: "Extraterrestre", robot: "Robot", felino: "Felino", oso: "Oso", conejo: "Conejo", dino: "Dinosaurio", zombi: "Zombi" };
export const PENDING_AVATAR_KEY = "bruno_avatar_pending";

export default function AvatarBodySheet({ open, onOpenChange, body, owned = [], priceMinor = 300, pendingStyle, onPurchased }) {
  const { pay, busy: stripeBusy } = useBrunoCheckout();
  const store = useStoreBilling();
  const [busy, setBusy] = useState(false);
  if (!body) return null;
  const has = owned.includes(body);
  const price = `US$ ${(priceMinor / 100).toFixed(2)}`;
  const remember = () => { try { if (pendingStyle) sessionStorage.setItem(PENDING_AVATAR_KEY, JSON.stringify(pendingStyle)); } catch { /* sin almacenamiento */ } };
  const buyStore = async () => {
    setBusy(true); remember();
    try {
      const r = await store.buy({ product: "avatar_body", cardId: "me", option: body });
      if (r?.status === "already_entitled") brunoToast.info(__t("Ya tenías este cuerpo; tu compra queda disponible para otro cuerpo"));
      else brunoToast.success(`${__t("Cuerpo desbloqueado")} · ${__t(NAMES[body] || body)}`);
      onPurchased?.(body); onOpenChange(false);
    } catch (e) { const m = storeErrorMsg(e, __t("No se pudo completar la compra en la tienda")); if (m) brunoToast.error(m); }
    finally { setBusy(false); }
  };
  const buyStripe = async () => {
    remember();
    await pay({ kind: "avatar_body", ref_id: "me", option: body });
    onPurchased?.(body, { redirect: true }); // en la web se sale a Stripe; si vuelve (o en la demo) se refrescan los cuerpos
  };
  // En la app los bienes digitales van por la tienda; sin tienda disponible no se ofrece la tarjeta dentro de la app.
  const nativeNoStore = isNative() && !store.available;
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="rounded-t-3xl p-5 pb-8 max-w-lg mx-auto" data-testid="avatar-body-sheet">
        <div className="flex items-start gap-3">
          <span className="w-12 h-12 rounded-2xl grid place-items-center text-2xl bg-primary/10 shrink-0">{EMOJI[body] || "✨"}</span>
          <div className="min-w-0">
            <p className="text-base md:text-lg font-bold leading-tight">{__t("Cuerpo premium")} · {__t(NAMES[body] || body)}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{__t("Un solo pago y es tuyo para siempre, con todas sus variaciones. Hombre y mujer siguen siendo gratis.")}</p>
          </div>
        </div>
        {has ? (
          <div className="mt-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm flex items-center gap-2" data-testid="avatar-body-owned"><Check className="w-4 h-4 text-emerald-600" />{__t("Ya es tuyo: guarda tu avatar")}</div>
        ) : (
          <div className="mt-4 grid gap-2">
            {store.available ? (
              <Button className="h-12 rounded-full justify-between px-4" onClick={buyStore} disabled={store.busy || busy} data-testid="avatar-body-buy-store">
                <span className="inline-flex items-center gap-2">{store.busy || busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShoppingBag className="w-4 h-4" />}{__t("Comprar en")} {store.storeName}</span><span className="font-bold">{store.priceLabel("avatar_body") || price}</span>
              </Button>
            ) : nativeNoStore ? (
              <p className="text-sm text-muted-foreground rounded-2xl border p-3" data-testid="avatar-body-store-missing">{__t("La compra en la tienda de tu teléfono aún no está disponible. Puedes probar el cuerpo y comprarlo pronto.")}</p>
            ) : (
              <Button className="h-12 rounded-full justify-between px-4" onClick={buyStripe} disabled={stripeBusy} data-testid="avatar-body-buy-card">
                <span className="inline-flex items-center gap-2">{stripeBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CreditCard className="w-4 h-4" />}{__t("Pagar con tarjeta")}</span><span className="font-bold">{price}</span>
              </Button>
            )}
          </div>
        )}
        <p className="mt-3 text-[11px] text-muted-foreground inline-flex items-start gap-1"><Sparkles className="w-3 h-3 mt-0.5 shrink-0" />{__t("Puedes probar cualquier cuerpo en el editor. Para guardarlo en tu avatar necesitas comprarlo. La compra queda en tu historial de pagos y se puede restaurar.")}</p>
      </SheetContent>
    </Sheet>
  );
}
