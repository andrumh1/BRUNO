/* Regalar una plantilla PREMIUM a la tarjeta de otra persona: eliges la plantilla y pagas US$3 o 300 Octo Oro por ella. */
import React, { useState } from "react";
import { Gift, Sparkles } from "lucide-react";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { t as __t } from "@/contexts/LanguageContext";
import { PREMIUM_TEMPLATES, PREMIUM_PRICE_USD, PREMIUM_PRICE_OCTO_A } from "@/lib/premiumTemplates";
import { PremiumPurchaseSheet } from "./PremiumPurchaseSheet";

export const PremiumGiftButton = ({ card, className = "" }) => {
  const [open, setOpen] = useState(false);
  const [tpl, setTpl] = useState(null);
  return (
    <>
      <Button variant="outline" size="sm" className={`h-11 rounded-full px-4 bg-card shadow-sm shrink-0 ${className}`} onClick={() => setOpen(true)} data-testid="premium-gift-btn">
        <Gift className="w-4 h-4 mr-1.5 text-amber-500" /> {__t("Regalar plantilla")}
      </Button>
      <Sheet open={open && !tpl} onOpenChange={(o) => !o && setOpen(false)}>
        <SheetContent side="bottom" className="rounded-t-3xl p-5 pb-8 max-w-lg mx-auto" data-testid="premium-gift-sheet">
          <p className="text-base md:text-lg font-bold inline-flex items-center gap-2"><Sparkles className="w-4 h-4 text-amber-500" />{__t("Regalar una plantilla premium")}</p>
          <p className="text-xs text-muted-foreground mt-1">{__t("Elige la plantilla para la tarjeta")} <b>{card.title}</b>. {__t("Pagas tú")} ({__t("Premium")} US$ {PREMIUM_PRICE_USD} · {PREMIUM_PRICE_OCTO_A} {__t("Oro")} · 3D US$ 5 · 500 {__t("Oro")}) {__t("y su dueño la recibe lista para activar")}.</p>
          <div className="mt-4 grid grid-cols-4 gap-2" data-testid="premium-gift-grid">
            {PREMIUM_TEMPLATES.map((t) => (
              <button key={t.id} type="button" onClick={() => setTpl(t.id)} className="rounded-2xl p-1.5 border border-amber-400/40 hover:-translate-y-0.5 transition-transform text-left" data-testid={`premium-gift-${t.id}`}>
                <span className="block h-14 rounded-xl" style={{ background: `linear-gradient(135deg, ${t.bg.color}, ${t.bg.color2})`, boxShadow: `inset 0 0 0 1px ${t.colors.accent}55` }} />
                <span className="block text-[11px] font-semibold mt-1 leading-tight truncate">{__t(t.name)}</span>
              </button>
            ))}
          </div>
        </SheetContent>
      </Sheet>
      <PremiumPurchaseSheet open={!!tpl} onOpenChange={(o) => { if (!o) { setTpl(null); setOpen(false); } }} templateId={tpl} cardId={card.id} cardLabel={card.title} gift onPurchased={() => { setTpl(null); setOpen(false); }} />
    </>
  );
};

export default PremiumGiftButton;
