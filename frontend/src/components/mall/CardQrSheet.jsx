/* Hoja de código QR reutilizable (tarjetas de tienda, producto y servicio): carga el QR del backend, permite descargar y copiar el enlace. */
import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import { Download, Copy, X, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { saveToDevice } from "@/native/files";
import { t as __t } from "@/contexts/LanguageContext";

export const CardQrSheet = ({ open, onClose, endpoint, title, fileName = "bruno-qr.png" }) => {
  const [qr, setQr] = useState(null);
  const [err, setErr] = useState(false);
  useEffect(() => { if (!open) return; setQr(null); setErr(false); axios.get(endpoint).then((r) => setQr(r.data)).catch(() => setErr(true)); }, [open, endpoint]);
  useEffect(() => { if (!open) return; const k = (e) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [open, onClose]);
  if (!open) return null;
  const copy = async () => { try { await navigator.clipboard.writeText(qr.url); brunoToast.success(__t("Enlace copiado")); } catch { brunoToast.error(__t("No se pudo copiar el enlace")); } };
  return createPortal(
    <div className="fixed inset-0 z-[10001] bg-black/55 backdrop-blur-sm grid place-items-center p-4" onClick={(e) => { e.stopPropagation(); onClose(); }} data-testid="qr-sheet">
      <div className="w-full max-w-xs rounded-3xl bg-card/90 backdrop-blur-xl border border-white/20 shadow-2xl p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3"><h3 className="font-bold text-sm truncate pr-2">{title || __t("Código QR")}</h3><button onClick={onClose} className="p-1 rounded-full hover:bg-muted" aria-label={__t("Cerrar")} data-testid="qr-close"><X className="w-4 h-4" /></button></div>
        <div className="aspect-square rounded-2xl bg-white grid place-items-center overflow-hidden">
          {err ? <p className="text-xs text-muted-foreground px-4 text-center">{__t("No se pudo generar el QR")}</p> : qr ? <img src={qr.qr_code} alt="QR" className="w-full h-full object-contain p-2" data-testid="qr-image" /> : <Loader2 className="w-6 h-6 animate-spin text-primary" />}
        </div>
        {qr && <p className="text-[10px] text-muted-foreground break-all text-center mt-2" data-testid="qr-url">{qr.url}</p>}
        {qr && (
          <div className="grid grid-cols-2 gap-2 mt-3">
            <Button variant="outline" size="sm" className="rounded-full" onClick={copy} data-testid="qr-copy"><Copy className="w-3.5 h-3.5 mr-1" />{__t("Copiar")}</Button>
            <Button size="sm" className="rounded-full" onClick={() => saveToDevice(qr.qr_code, fileName, { title }).catch(() => {})} data-testid="qr-download"><Download className="w-3.5 h-3.5 mr-1" />{__t("Descargar")}</Button>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};

export default CardQrSheet;
