import React, { useEffect, useState } from "react";
import { Link2, MessageSquare, Send, Layers, X as XIcon, Hexagon, Check, ImageDown, Share2, QrCode } from "lucide-react";
import { BottomSheet } from "@/components/reels/ReelSheets";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { SHARE_EVENT, shareTargets, canNativeShare } from "@/lib/share";
import { t as __t } from "@/contexts/LanguageContext";

const ICONS = { wa: MessageSquare, fb: Layers, x: XIcon, tg: Send, hive: Hexagon };

const Target = ({ id, label, color, Icon, onClick, className = "" }) => (
  <button type="button" onClick={onClick} className="flex flex-col items-center gap-1 rounded-2xl p-2 active:scale-95 transition-transform hover:bg-foreground/[0.04]" data-testid={`share-${id}`}>
    <span className={`w-11 h-11 rounded-full grid place-items-center text-white ${className}`} style={color ? { background: color } : undefined}><Icon className="w-5 h-5" /></span>
    <span className="text-[11px] font-semibold">{label}</span>
  </button>
);

/** Hoja global de compartir: se abre con openShareSheet()/shareContent() cuando no hay compartir nativo (o siempre, para tarjetas). Montar una vez en App. */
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
  const copy = async (silent) => {
    try { await navigator.clipboard.writeText(item.url); setCopied(true); if (!silent) brunoToast.success(__t("Enlace copiado")); return true; } catch { if (!silent) brunoToast.error(__t("No se pudo copiar el enlace")); return false; }
  };
  const open = async (tgt) => {
    if (tgt.id === "hive") { const ok = await copy(true); brunoToast.success(__t("Abriendo HIVE con tu enlace"), { description: ok ? __t("También quedó copiado: pégalo en el chat si HIVE no lo muestra.") : undefined }); }
    window.open(tgt.href, "_blank", "noopener,noreferrer");
  };
  const native = async () => {
    try { await navigator.share({ title: item.title, text: item.text || "", url: item.url }); close(); } catch (e) { if (e?.name !== "AbortError") brunoToast.error(__t("No se pudo abrir el menú de compartir")); }
  };
  return (
    <BottomSheet open onClose={close} title={__t("Compartir")} testid="share-sheet" height="auto">
      <div className="px-4 pb-6 pt-1 space-y-3 max-h-[70vh] overflow-y-auto">
        <div className="rounded-2xl bg-foreground/[0.04] px-3 py-2 text-xs" data-testid="share-sheet-preview">
          <p className="font-semibold truncate">{item.title}</p>
          <p className="text-muted-foreground truncate">{item.url}</p>
        </div>
        <div className="grid grid-cols-4 gap-1.5" data-testid="share-sheet-targets">
          {shareTargets(item).map((tgt) => <Target key={tgt.id} id={tgt.id} label={tgt.label} color={tgt.color} Icon={ICONS[tgt.id] || Link2} onClick={() => open(tgt)} />)}
          <Target id="copy" label={copied ? __t("Copiado") : __t("Copiar enlace")} Icon={copied ? Check : Link2} onClick={() => copy(false)} className="bg-foreground text-background" />
          {item.onImage && <Target id="image" label={__t("Imagen")} Icon={ImageDown} onClick={() => { close(); item.onImage(); }} className="bg-primary" />}
          {item.onQr && <Target id="qr" label={__t("QR")} Icon={QrCode} onClick={() => { close(); item.onQr(); }} className="bg-foreground text-background" />}
          {canNativeShare() && <Target id="native" label={__t("Más apps")} Icon={Share2} onClick={native} className="bg-foreground/70 text-background" />}
        </div>
        {item.onImage && <p className="text-[11px] text-muted-foreground text-center" data-testid="share-sheet-image-hint">{__t("Imagen: historia 9:16 o cuadrada 1:1 con QR, enlace y tu @usuario.")}{item.onQr ? ` ${__t("QR: elige si lleva a esta tarjeta o a tu Antesala.")}` : ""}</p>}
      </div>
    </BottomSheet>
  );
}
