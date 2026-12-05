/* Compra de una plantilla PREMIUM para UNA tarjeta (o la tarjeta/perfil de una tienda): US$ 3 por Stripe o 300 Octo Oro. Nunca Plata ni Bronce. */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { CreditCard, Coins, Loader2, Sparkles, Check, Lock, ShoppingBag } from "lucide-react";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useBrunoCheckout, detailMsg } from "@/hooks/useBrunoCheckout";
import { useStoreBilling, storeErrorMsg } from "@/hooks/useStoreBilling";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { premiumTemplate, PREMIUM_PRICE_USD, PREMIUM_PRICE_OCTO_A } from "@/lib/premiumTemplates";
import { fmtOcto } from "@/components/octo/octoFormat";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export const PremiumPurchaseSheet = ({ open, onOpenChange, templateId, cardId: rawCardId, cardLabel, onPurchased, gift = false }) => {
  const { token } = useAuth();
  const cardId = gift && rawCardId && !String(rawCardId).startsWith("gift:") ? `gift:${rawCardId}` : rawCardId;
  const { pay, busy: stripeBusy } = useBrunoCheckout();
  const store = useStoreBilling();
  const [info, setInfo] = useState(null);
  const [busy, setBusy] = useState(false);
  const tpl = premiumTemplate(templateId);
  useEffect(() => {
    if (!open || !cardId) return;
    axios.get(`${API}/premium-templates`, { params: { card_id: cardId }, headers: { Authorization: `Bearer ${token}` } }).then((r) => setInfo(r.data)).catch(() => setInfo({ error: true, licensed: [], octo_a_balance: null }));
  }, [open, cardId, token]);
  if (!tpl) return null;
  const licensed = info?.licensed?.includes(templateId);
  const balance = info?.octo_a_balance ?? null;
  const enough = balance !== null && balance >= PREMIUM_PRICE_OCTO_A;
  const buyOcto = async () => {
    setBusy(true);
    try {
      const r = await axios.post(`${API}/premium-templates/purchase/octo`, { template_id: templateId, card_id: cardId, currency: "A" }, { headers: { Authorization: `Bearer ${token}` } });
      brunoToast.success(gift ? `${__t("Regalo enviado")} · ${__t(tpl.name)} · −${PREMIUM_PRICE_OCTO_A} Oro` : `${__t("Plantilla")} ${__t(tpl.name)} ${__t("activada en esta tarjeta")} · −${PREMIUM_PRICE_OCTO_A} Oro`);
      onPurchased?.(r.data.license); onOpenChange(false);
    } catch (e) { brunoToast.error(detailMsg(e) || __t("No se pudo completar la compra")); }
    finally { setBusy(false); }
  };
  const buyStore = async () => {
    try {
      const r = await store.buy({ product: "premium_template", cardId, option: templateId });
      if (r?.status === "already_entitled") { brunoToast.info(__t("Esta tarjeta ya tenía la plantilla; tu compra queda disponible para otra tarjeta")); onOpenChange(false); return; }
      brunoToast.success(gift ? `${__t("Regalo enviado")} · ${__t(tpl.name)}` : `${__t("Plantilla")} ${__t(tpl.name)} ${__t("activada en esta tarjeta")}`);
      onPurchased?.(r?.license || r); onOpenChange(false);
    } catch (e) { const m = storeErrorMsg(e, __t("No se pudo completar la compra en la tienda")); if (m) brunoToast.error(m); }
  };
  const buyStripe = () => { try { sessionStorage.setItem("bruno_premium_pending", JSON.stringify({ cardId, templateId })); } catch { /* ignore */ } pay({ kind: "premium_template", ref_id: cardId, option: templateId }); };
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="rounded-t-3xl p-5 pb-8 max-w-lg mx-auto" data-testid="premium-purchase-sheet">
        <div className="flex items-start gap-3">
          <span className="w-11 h-11 rounded-2xl grid place-items-center text-white shrink-0" style={{ background: `linear-gradient(135deg, ${tpl.bg.color}, ${tpl.bg.color2})`, boxShadow: `0 0 0 1px ${tpl.colors.accent}55` }}><Sparkles className="w-5 h-5" style={{ color: tpl.colors.accent }} /></span>
          <div className="min-w-0">
            <p className="text-base md:text-lg font-bold leading-tight" data-testid="premium-sheet-title">{gift ? __t("Regalar plantilla premium") : __t("Plantilla premium")} · {__t(tpl.name)}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{__t(tpl.desc)}. {gift ? <>{__t("El regalo desbloquea esta plantilla solo en")} <b>{cardLabel || __t("esta tarjeta")}</b>; {__t("su dueño la activa desde el editor y recibe un aviso")}.</> : <>{__t("La compra desbloquea esta plantilla solo para")} <b>{cardLabel || __t("esta tarjeta")}</b>; {__t("otra tarjeta tuya paga la suya")}.</>}</p>
          </div>
        </div>
        {licensed ? (
          <div className="mt-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm flex items-center gap-2" data-testid="premium-sheet-licensed"><Check className="w-4 h-4 text-emerald-600" />{gift ? __t("Esta tarjeta ya tiene esa plantilla") : __t("Ya está comprada para esta tarjeta")}</div>
        ) : (
          <div className="mt-4 grid gap-2">
            {store.available ? (
              <Button className="h-12 rounded-full justify-between px-4" onClick={buyStore} disabled={store.busy || busy || !cardId} data-testid="premium-buy-store">
                <span className="inline-flex items-center gap-2">{store.busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShoppingBag className="w-4 h-4" />}{__t("Comprar en")} {store.storeName}</span><span className="font-bold">{store.priceLabel("premium_template")}</span>
              </Button>
            ) : (
              <Button className="h-12 rounded-full justify-between px-4" onClick={buyStripe} disabled={stripeBusy || busy || !cardId} data-testid="premium-buy-card">
                <span className="inline-flex items-center gap-2"><CreditCard className="w-4 h-4" />{__t("Pagar con tarjeta")}</span><span className="font-bold">US$ {PREMIUM_PRICE_USD.toFixed(2)}</span>
              </Button>
            )}
            <Button variant="secondary" className="h-12 rounded-full justify-between px-4" onClick={buyOcto} disabled={busy || !cardId || !enough} data-testid="premium-buy-octo">
              <span className="inline-flex items-center gap-2">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Coins className="w-4 h-4 text-emerald-600" />}{__t("Pagar con Octo Oro")}</span><span className="font-bold">{PREMIUM_PRICE_OCTO_A} {__t("Oro")}</span>
            </Button>
            <p className="text-[11px] text-muted-foreground px-1" data-testid="premium-octo-balance">
              {info?.error ? __t("No pudimos consultar tu saldo de Octo Oro; inténtalo de nuevo") : balance === null ? __t("Consultando tu saldo…") : <>{__t("Tienes")} {fmtOcto(balance, "A")}{!enough && <> · <Link to="/octo" className="underline font-semibold">{__t("Comprar Octo Oro")}</Link></>}</>}
              {" · "}<span className="inline-flex items-center gap-1"><Lock className="w-3 h-3" />{__t("Solo Octo Oro: la Plata y el Bronce no sirven para premium")}</span>
            </p>
          </div>
        )}
        <p className="mt-3 text-[11px] text-muted-foreground">{gift ? __t("El regalo queda en «Plantillas de esta tarjeta» del dueño y en tu historial de pagos. No se aplica solo: la persona elige cuándo usarla.") : __t("Hasta que el pago esté confirmado, tu tarjeta pública sigue mostrando tu última plantilla gratuita. La compra queda en «Plantillas de esta tarjeta» y en tu historial de pagos.")}</p>
      </SheetContent>
    </Sheet>
  );
};

export default PremiumPurchaseSheet;
