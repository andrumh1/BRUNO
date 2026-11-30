/* Carrito del MALL: elegir tarjeta (Stripe) u Octo Oro para el pedido completo, y aplicar Octo Plata como descuento parcial. */
import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CreditCard, Coins } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fmtMoney } from "@/hooks/useBrunoCheckout";
import { fmtOcto, usdOfA } from "@/components/octo/octoFormat";
import { t as __t } from "@/contexts/LanguageContext";

export const OctoPayBox = ({ octo, payWith, onPayWith, octoB, onOctoB, bMax, bApplied, bDiscount, charge, oroNeeded, oroEnough, currency }) => {
  const [val, setVal] = useState(String(octoB || ""));
  useEffect(() => { setVal(String(octoB || "")); }, [octoB]);
  const n = Math.max(0, Math.min(parseInt(val || "0", 10) || 0, bMax));
  return (
    <section className="space-y-2" data-testid="cart-pay-with">
      <p className="text-sm font-semibold">{__t("¿Cómo quieres pagar?")}</p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => onPayWith("stripe")} className={`rounded-xl border p-2.5 text-left text-xs transition-colors ${payWith === "stripe" ? "border-primary bg-primary/5" : "border-border"}`} data-testid="pay-with-stripe">
          <span className="flex items-center gap-1.5 font-semibold"><CreditCard className="w-3.5 h-3.5" /> {__t("Tarjeta")}</span>
          <span className="text-muted-foreground">{__t("Pago seguro con Stripe")}</span>
        </button>
        <button type="button" disabled={!octo.a_enabled} onClick={() => onPayWith("octo_a")} className={`rounded-xl border p-2.5 text-left text-xs transition-colors disabled:opacity-40 ${payWith === "octo_a" ? "border-emerald-500 bg-emerald-500/5" : "border-border"}`} data-testid="pay-with-octo-a">
          <span className="flex items-center gap-1.5 font-semibold"><Coins className="w-3.5 h-3.5 text-emerald-600" /> {__t("Octo Oro")}</span>
          <span className="text-muted-foreground block" data-testid="octo-a-balance">{__t("Tienes")} {fmtOcto(octo.a_balance, "A")} ≈ {usdOfA(octo.a_balance)}</span>
        </button>
      </div>
      {payWith === "octo_a" && !oroEnough && (
        <p className="text-[11px] text-amber-700 dark:text-amber-300" data-testid="octo-a-short">{__t("Te faltan")} {fmtOcto(oroNeeded - octo.a_balance, "A")} {__t("para este pedido")}. <Link to="/octo" className="underline font-semibold">{__t("Comprar Octo Oro")}</Link></p>
      )}
      {octo.b_balance > 0 && bMax > 0 && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-2.5 space-y-1.5" data-testid="cart-octo-b">
          <div className="flex items-center justify-between text-xs gap-2"><span className="font-semibold text-amber-700 dark:text-amber-300">{__t("Pagar parte con Octo Plata")}</span><span className="text-muted-foreground text-right">{__t("Tienes")} {fmtOcto(octo.b_balance, "B")} · {__t("máx.")} {fmtOcto(bMax, "B")} ({octo.b_pct} %)</span></div>
          <div className="flex gap-2">
            <Input type="number" min="0" max={bMax} value={val} onChange={(e) => setVal(e.target.value)} className="h-8 text-xs" placeholder="0" data-testid="cart-octo-b-input" />
            <Button type="button" size="sm" variant="secondary" className="h-8 rounded-full" disabled={n === bApplied} onClick={() => onOctoB(n)} data-testid="cart-octo-b-apply">{__t("Aplicar")}</Button>
            <Button type="button" size="sm" variant="ghost" className="h-8 rounded-full" disabled={bMax === bApplied} onClick={() => onOctoB(bMax)} data-testid="cart-octo-b-max">{__t("Máx.")}</Button>
          </div>
          {bApplied > 0 && <p className="text-[11px] text-amber-700 dark:text-amber-300" data-testid="cart-octo-b-applied">{__t("Aplicados")} {fmtOcto(bApplied, "B")} = −{fmtMoney(bDiscount, currency)}. {__t("Cada tienda cobra el valor completo; tu Plata se quema.")} {payWith === "stripe" ? `${__t("Pagas con tarjeta")} ${fmtMoney(charge, currency)}.` : `${__t("Pagas")} ${fmtOcto(oroNeeded, "A")}.`}</p>}
        </div>
      )}
    </section>
  );
};

export default OctoPayBox;
