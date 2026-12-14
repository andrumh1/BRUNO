import { CARD_THEME } from "@/components/octo/bank/bankUtils";
import React, { useEffect, useState } from "react";
import { Loader2, ShieldCheck, Ticket, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fmtMoney } from "@/hooks/useBrunoCheckout";
import { fmtOcto } from "@/components/octo/octoFormat";
import { t as __t } from "@/contexts/LanguageContext";

// Coupon box: only for creator/seller sales. The server validates the code and re-quotes.
const CouponBox = ({ quote, busy, couponError, onApply }) => {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  if (quote.discount_code) {
    return (
      <div className="flex items-center justify-between rounded-xl bg-emerald-500/10 px-3 py-2 text-xs" data-testid="coupon-applied">
        <span className="flex items-center gap-1.5 font-semibold text-emerald-700"><Ticket className="w-3.5 h-3.5" /> {__t("Cupón")} {quote.discount_code} aplicado</span>
        <button onClick={() => { setCode(""); onApply(""); }} className="text-muted-foreground hover:text-foreground" aria-label={__t("Quitar cupón")} data-testid="coupon-remove-btn"><X className="w-3.5 h-3.5" /></button>
      </div>
    );
  }
  if (!open) return <button onClick={() => setOpen(true)} className="text-xs font-semibold text-primary flex items-center gap-1.5" data-testid="coupon-toggle-btn"><Ticket className="w-3.5 h-3.5" /> {__t("¿Tienes un cupón del creador?")}</button>;
  return (
    <div className="space-y-1">
      <div className="flex gap-2">
        <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} onKeyDown={(e) => { if (e.key === "Enter" && code.trim()) onApply(code); }} placeholder={__t("CÓDIGO")} maxLength={24}
          className="flex-1 h-9 rounded-xl border bg-background px-3 text-sm uppercase tracking-wider" data-testid="coupon-input" />
        <Button size="sm" variant="secondary" className="rounded-xl h-9" onClick={() => onApply(code)} disabled={busy || !code.trim()} data-testid="coupon-apply-btn">{__t("Aplicar")}</Button>
      </div>
      {couponError && <p className="text-[11px] text-destructive" role="alert" data-testid="coupon-error">{couponError}</p>}
    </div>
  );
};

// Transparent split shown before confirming any purchase (who pays what, who funds discounts and processor fees).
const SUB_LABEL = { week: "semana", month: "mes", year: "año" };

const OctoBBox = ({ quote, busy, onApply }) => {
  const ob = quote.octo_b;
  const [val, setVal] = useState(String(ob.applied_b || ""));
  useEffect(() => { setVal(String(ob.applied_b || "")); }, [ob.applied_b]);
  if (!ob || ob.balance_b <= 0) return null;
  const n = Math.max(0, Math.min(parseInt(val || "0", 10) || 0, ob.max_b));
  return (
    <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-2.5 space-y-1.5" data-testid="quote-octo-b">
      <div className="flex items-center justify-between gap-2 text-xs"><span className="font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-2"><span className="relative w-11 h-7 rounded-md shrink-0 shadow-sm overflow-hidden" style={{ background: CARD_THEME.B.bg }} aria-hidden="true" data-testid="quote-octo-b-card"><span className="absolute left-1 top-0.5 text-[6px] font-black tracking-wider text-[#24292f]">BRUNO</span><span className="absolute left-1 bottom-0.5 w-2.5 h-2 rounded-[2px]" style={{ background: "linear-gradient(135deg,#fff3c4,#d9ae4b,#8a6418)" }} /><span className="absolute right-1 bottom-0.5 text-[5px] font-bold tracking-widest text-[#24292f]/70">SILVER</span></span>{__t("Pagar parte con tu tarjeta Octo Plata")}</span><span className="text-muted-foreground">Tienes {fmtOcto(ob.balance_b, "B")} {__t("· máx.")} {fmtOcto(ob.max_b, "B")} ({ob.pct} %)</span></div>
      <div className="flex gap-2">
        <Input type="number" min="0" max={ob.max_b} value={val} onChange={(e) => setVal(e.target.value)} className="h-8 text-xs" placeholder="0" data-testid="quote-octo-b-input" />
        <Button type="button" size="sm" variant="secondary" className="h-8 rounded-full" disabled={busy || n === (ob.applied_b || 0)} onClick={() => onApply(n)} data-testid="quote-octo-b-apply">Aplicar</Button>
        <Button type="button" size="sm" variant="ghost" className="h-8 rounded-full" disabled={busy || ob.max_b === (ob.applied_b || 0)} onClick={() => onApply(ob.max_b)} data-testid="quote-octo-b-max">{__t("Máx.")}</Button>
      </div>
      {ob.applied_b > 0 && <p className="text-[11px] text-amber-700 dark:text-amber-300" data-testid="quote-octo-b-applied">Aplicados {fmtOcto(ob.applied_b, "B")} = −{fmtMoney(ob.applied, quote.currency)}. El vendedor cobra el valor completo; tu Plata se quema.</p>}
    </div>
  );
};

export const QuoteCard = ({ quote, busy, error, couponError, onApplyCoupon, onOctoB, onPay, onCancel, cta = "Pagar con tarjeta" }) => {
  if (!quote) return null;
  const c = quote.currency;
  return (
    <div className="rounded-2xl border border-border/60 bg-card p-4 space-y-2 text-sm" data-testid="checkout-quote">
      <p className="font-semibold leading-tight" data-testid="quote-name">{quote.name}</p>
      {(quote.quantity > 1 || quote.variant) && (
        <p className="text-xs text-muted-foreground" data-testid="quote-selection">
          {quote.quantity > 1 && <>Cantidad: {quote.quantity}</>}{quote.quantity > 1 && quote.variant && " · "}{quote.variant && <>{__t("Opción:")} {quote.variant.name}</>}
        </p>
      )}
      {quote.sale_type === "subscription" && <p className="text-xs font-medium text-primary" data-testid="quote-subscription">{__t("Suscripción · se cobra cada")} {SUB_LABEL[quote.subscription_interval] || quote.subscription_interval}. Puedes cancelarla cuando quieras.</p>}
      {quote.delivery_mode === "prepared" && quote.preparation_days && <p className="text-xs text-muted-foreground" data-testid="quote-preparation">{__t("Tiempo de preparación:")} {quote.preparation_days} {__t("día")}{quote.preparation_days === 1 ? "" : "s"} {__t("antes de la entrega/envío.")}</p>}
      {quote.collects_shipping_address && <p className="text-xs text-muted-foreground">{__t("La dirección de envío se pide en el pago seguro.")}</p>}
      <div className="flex justify-between"><span className="text-muted-foreground">{__t("Importe")}</span><span>{fmtMoney(quote.subtotal, c)}</span></div>
      {quote.discount > 0 && <div className="flex justify-between text-emerald-600" data-testid="quote-discount"><span>Descuento ({quote.discount_code}) · lo financia el vendedor</span><span>−{fmtMoney(quote.discount, c)}</span></div>}
      {quote.shipping > 0 && <div className="flex justify-between"><span className="text-muted-foreground">{__t("Envío")}</span><span>{fmtMoney(quote.shipping, c)}</span></div>}
      {quote.octo_b?.applied_b > 0 && <div className="flex justify-between text-amber-700 dark:text-amber-300" data-testid="quote-octo-b-line"><span>Octo Plata aplicados ({fmtOcto(quote.octo_b.applied_b, "B")})</span><span>−{fmtMoney(quote.octo_b.applied, c)}</span></div>}
      <div className="flex justify-between font-bold text-base border-t pt-2"><span>{quote.octo_b?.applied_b > 0 ? __t("Total con tarjeta") : __t("Total")}</span><span data-testid="quote-total">{fmtMoney(quote.total, c)}</span></div>
      {!!quote.octo_b && onOctoB && <OctoBBox quote={quote} busy={busy} onApply={onOctoB} />}
      {quote.accepts_coupons && onApplyCoupon && <CouponBox quote={quote} busy={busy} couponError={couponError} onApply={onApplyCoupon} />}
      {!quote.is_platform_sale && (
        <p className="text-[11px] text-muted-foreground leading-snug" data-testid="quote-split">Reparto: {fmtMoney(quote.seller_net, c)} {__t("para el creador/vendedor ·")} {fmtMoney(quote.bruno_fee, c)} comisión BRUNO ({quote.bruno_fee_pct} %). {quote.processor_fees_paid_by === "seller" ? `La tarifa del procesador de pago (≈ ${fmtMoney(quote.stripe_fee_estimate, c)}) la asume el vendedor.` : __t("BRUNO asume las comisiones del procesador de pago.")} {__t("Impuestos y envío no llevan comisión.")}</p>
      )}
      {quote.is_platform_sale && <p className="text-[11px] text-muted-foreground">{__t("Venta directa de BRUNO. Pago seguro procesado por Stripe.")}</p>}
      <p className="text-[11px] text-muted-foreground">{__t("Recibirás el recibo por correo al confirmarse el pago.")}</p>
      {error && <p className="text-xs text-destructive bg-destructive/10 rounded-lg p-2" role="alert" data-testid="quote-error">{error}</p>}
      <div className="flex gap-2 pt-1">
        {onCancel && <Button variant="outline" className="flex-1 rounded-full" onClick={onCancel} data-testid="quote-cancel-btn">{__t("Cancelar")}</Button>}
        <Button className="flex-1 rounded-full" onClick={onPay} disabled={busy} data-testid="quote-pay-btn">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <><ShieldCheck className="w-4 h-4 mr-1.5" />{cta}</>}</Button>
      </div>
    </div>
  );
};
