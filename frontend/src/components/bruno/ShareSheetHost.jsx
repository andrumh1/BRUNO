import React, { useEffect, useState } from "react";
import { Link2, MessageSquare, Send, Layers, X as XIcon, Hexagon, Check } from "lucide-react";
import { BottomSheet } from "@/components/reels/ReelSheets";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { SHARE_EVENT, shareTargets } from "@/lib/share";
import { t as __t } from "@/contexts/LanguageContext";

const ICONS = { wa: MessageSquare, fb: Layers, x: XIcon, tg: Send, hive: Hexagon };

/** Hoja global de compartir: se abre con openShareSheet()/shareContent() cuando no hay compartir nativo. Montar una vez en App. */
export default function ShareSheetHost() {
  const [item, setItem] = useState(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const on = (e) => { setItem(e.detail); setCopied(false); };
    window.addEventListener(SHARE_EVENT, on);
    return () => window.removeEventListener(SHARE_EVENT, on);
  }, []);
  if (!item) return null;
  const close = () => setItem(null);
  const copy = async () => {
    try { await navigator.clipboard.writeText(item.url); setCopied(true); brunoToast.success(__t("Enlace copiado")); } catch { brunoToast.error(__t("No se pudo copiar el enlace")); }
  };
  const open = (tgt) => { if (tgt.id === "hive") copy(); window.open(tgt.href, "_blank", "noopener,noreferrer"); };
  return (
    <BottomSheet open onClose={close} title={__t("Compartir")} testid="share-sheet" height="auto">
      <div className="px-4 pb-6 pt-1 space-y-4">
        <div className="rounded-2xl bg-foreground/[0.04] px-3 py-2 text-xs" data-testid="share-sheet-preview">
          <p className="font-semibold truncate">{item.title}</p>
          <p className="text-muted-foreground truncate">{item.url}</p>
        </div>
        <div className="grid grid-cols-3 gap-2" data-testid="share-sheet-targets">
          {shareTargets(item).map((tgt) => { const Icon = ICONS[tgt.id] || Link2; return (
            <button key={tgt.id} type="button" onClick={() => open(tgt)} className="flex flex-col items-center gap-1.5 rounded-2xl p-3 active:scale-95 transition-transform hover:bg-foreground/[0.04]" data-testid={`share-${tgt.id}`}>
              <span className="w-11 h-11 rounded-full grid place-items-center text-white" style={{ background: tgt.color }}><Icon className="w-5 h-5" /></span>
              <span className="text-[11px] font-semibold">{tgt.label}</span>
            </button>
          ); })}
          <button type="button" onClick={copy} className="flex flex-col items-center gap-1.5 rounded-2xl p-3 active:scale-95 transition-transform hover:bg-foreground/[0.04]" data-testid="share-copy">
            <span className="w-11 h-11 rounded-full grid place-items-center bg-foreground text-background">{copied ? <Check className="w-5 h-5" /> : <Link2 className="w-5 h-5" />}</span>
            <span className="text-[11px] font-semibold">{copied ? __t("Copiado") : __t("Copiar enlace")}</span>
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}
