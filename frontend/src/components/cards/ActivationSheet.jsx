/* Activación única de una tarjeta de pago (Sección 1): resumen validado en servidor (tipo, plantilla, cargos opcionales, total)
   y pago con tarjeta (Stripe, US$) o con Octo Oro. El derecho se concede solo cuando Stripe confirma (webhook) o el gasto en Oro se registra. */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { CreditCard, Coins, Loader2, Check, Rocket, AlertTriangle, ShoppingBag } from "lucide-react";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useBrunoCheckout, detailMsg } from "@/hooks/useBrunoCheckout";
import { useStoreBilling, storeErrorMsg } from "@/hooks/useStoreBilling";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { fmtOcto } from "@/components/octo/octoFormat";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export const ActivationSheet = ({ open, onOpenChange, cardId, onActivated }) => {
  const { token } = useAuth();
  const { language } = useLanguage();
  const { pay, busy: stripeBusy } = useBrunoCheckout();
  const store = useStoreBilling();
  const [q, setQ] = useState(null);
  const [withTemplate, setWithTemplate] = useState(true);
  const [market, setMarket] = useState("US");
  const [busy, setBusy] = useState(false);
  const L = (o) => (o ? o[language === "en" ? "en" : "es"] || o.es : "");
  useEffect(() => {
    if (!open || !cardId) return;
    setQ(null);
    axios.get(`${API}/card-activation/cards/${cardId}`, { params: { market, with_template: withTemplate ? 1 : 0 }, headers: { Authorization: `Bearer ${token}` } }).then((r) => setQ(r.data)).catch(() => setQ({ error: true }));
  }, [open, cardId, token, market, withTemplate]);
  const buyOcto = async () => {
    setBusy(true);
    try {
      const r = await axios.post(`${API}/card-activation/cards/${cardId}/purchase/octo`, { with_template: !!q?.with_template, market }, { headers: { Authorization: `Bearer ${token}` } });
      brunoToast.success(`${__t("Tarjeta activada")} · −${r.data.octo_a_spent} ${__t("Oro")}`);
      onActivated?.(r.data.entitlement); onOpenChange(false);
    } catch (e) { brunoToast.error(detailMsg(e) || __t("No se pudo completar la activación")); }
    finally { setBusy(false); }
  };
  const buyStripe = () => pay({ kind: "card_activation", ref_id: cardId, option: q?.with_template ? "with_template" : undefined });
  const buyStore = async () => {  // en la tienda cada producto es una compra: aquí solo la activación; la plantilla premium se compra aparte desde el diseño
    try {
      const r = await store.buy({ product: "card_activation", cardId });
      if (r?.status === "already_entitled") { brunoToast.info(__t("Esta tarjeta ya estaba activada; tu compra queda disponible para otra tarjeta")); onOpenChange(false); return; }
      brunoToast.success(__t("Tarjeta activada"));
      onActivated?.(r?.entitlement || r); onOpenChange(false);
    } catch (e) { const m = storeErrorMsg(e, __t("No se pudo completar la activación en la tienda")); if (m) brunoToast.error(m); }
  };
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="rounded-t-3xl p-5 pb-8 max-w-lg mx-auto" data-testid="activation-sheet">
        <div className="flex items-start gap-3">
          <span className="w-11 h-11 rounded-2xl grid place-items-center text-white shrink-0 bg-primary"><Rocket className="w-5 h-5" /></span>
          <div className="min-w-0">
            <p className="text-base md:text-lg font-bold leading-tight" data-testid="activation-title">{__t("Activar esta tarjeta")}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{__t("Pago único por esta tarjeta. Crear, editar o pausar sus subtarjetas incluidas no genera cobros adicionales.")}</p>
          </div>
        </div>
        {!q ? <div className="py-8 grid place-items-center"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div> : q.error ? (
          <p className="mt-4 text-sm text-destructive" data-testid="activation-error">{__t("No pudimos calcular el resumen. Inténtalo de nuevo.")}</p>
        ) : q.entitled ? (
          <div className="mt-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm flex items-center gap-2" data-testid="activation-already"><Check className="w-4 h-4 text-emerald-600" />{__t("Esta tarjeta ya está activada: puedes publicarla cuando quieras.")}</div>
        ) : (
          <>
            <div className="mt-4 rounded-2xl border border-border/70 bg-background/60 p-3 text-sm" data-testid="activation-summary">
              <div className="flex items-center justify-between text-xs text-muted-foreground mb-2"><span>{__t("Resumen")}</span>
                <span className="inline-flex rounded-full border border-border p-0.5">{[["US", "US$"], ["CO", "COP"]].map(([m, l]) => <button key={m} type="button" onClick={() => setMarket(m)} className={`px-2 h-6 rounded-full text-[11px] font-semibold ${market === m ? "bg-foreground text-background" : ""}`} data-testid={`activation-market-${m}`}>{l}</button>)}</span>
              </div>
              {q.lines.map((l) => (
                <div key={l.id} className="flex items-center justify-between gap-2 py-1" data-testid={`activation-line-${l.id}`}>
                  <span className="min-w-0 truncate">{l.optional && <input type="checkbox" className="mr-2 align-middle" checked={withTemplate} onChange={(e) => setWithTemplate(e.target.checked)} data-testid="activation-template-toggle" />}{L(l.label)}{l.optional && <span className="text-[10px] text-muted-foreground"> · {__t("opcional")}</span>}</span>
                  <span className="font-semibold shrink-0">US$ {(l.usd_minor / 100).toFixed(2)}</span>
                </div>
              ))}
              {q.premium_pending && !q.with_template && <label className="flex items-center gap-2 text-xs text-muted-foreground py-1"><input type="checkbox" checked={withTemplate} onChange={(e) => setWithTemplate(e.target.checked)} data-testid="activation-template-toggle" />{__t("Incluir la plantilla premium elegida (US$3 · 300 Oro)")}</label>}
              <div className="flex items-center justify-between border-t border-border/60 mt-2 pt-2 font-bold"><span>{__t("Total")}</span><span data-testid="activation-total">{q.totals.usd_label} · {q.totals.octo_a} {__t("Oro")}</span></div>
              {market === "CO" && q.totals.local && <p className="text-[11px] text-muted-foreground mt-1" data-testid="activation-local">{__t("Tarifa local")}: {q.totals.local.label} {q.providers.local ? "" : `· ${__t("el pago en COP aún no está habilitado; puedes pagar en US$ o con Octo Oro, o guardar el borrador y te avisamos")}`}</p>}
              {market === "CO" && q.foreign_currency_notice && <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-1 inline-flex items-start gap-1" data-testid="activation-foreign-notice"><AlertTriangle className="w-3 h-3 mt-0.5 shrink-0" />{__t("Este tipo aún no tiene tarifa en COP: el cobro con tarjeta se hace en dólares (US$). También puedes pagar con Octo Oro o guardar el borrador.")}</p>}
            </div>
            <div className="mt-3 grid gap-2">
              {store.available ? (
                <>
                  <Button className="h-12 rounded-full justify-between px-4" onClick={buyStore} disabled={store.busy || busy} data-testid="activation-buy-store">
                    <span className="inline-flex items-center gap-2">{store.busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShoppingBag className="w-4 h-4" />}{__t("Comprar en")} {store.storeName}</span><span className="font-bold">{store.priceLabel("card_activation")}</span>
                  </Button>
                  {q.with_template && <p className="text-[11px] text-muted-foreground px-1" data-testid="activation-store-template-note">{__t("En la tienda la plantilla premium se compra aparte, desde el diseño de la tarjeta. Con Octo Oro puedes pagar ambas juntas.")}</p>}
                </>
              ) : (
                <Button className="h-12 rounded-full justify-between px-4" onClick={buyStripe} disabled={stripeBusy || busy || !q.providers.stripe} data-testid="activation-buy-card">
                  <span className="inline-flex items-center gap-2"><CreditCard className="w-4 h-4" />{__t("Pagar con tarjeta")}</span><span className="font-bold">{q.totals.usd_label}</span>
                </Button>
              )}
              <Button variant="secondary" className="h-12 rounded-full justify-between px-4" onClick={buyOcto} disabled={busy || !q.octo_enough} data-testid="activation-buy-octo">
                <span className="inline-flex items-center gap-2">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Coins className="w-4 h-4 text-emerald-600" />}{__t("Pagar con Octo Oro")}</span><span className="font-bold">{q.totals.octo_a} {__t("Oro")}</span>
              </Button>
              <p className="text-[11px] text-muted-foreground px-1" data-testid="activation-octo-balance">{__t("Tienes")} {fmtOcto(q.octo_a_balance, "A")}{!q.octo_enough && <> · <Link to="/octo" className="underline font-semibold">{__t("Comprar Octo Oro")}</Link></>}</p>
            </div>
            <p className="mt-3 text-[11px] text-muted-foreground">{__t("Si cancelas o el pago falla, tu borrador se conserva y puedes volver a intentarlo. La activación se confirma solo cuando el pago está verificado; nunca se cobra dos veces por la misma tarjeta.")}</p>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
};

export default ActivationSheet;
