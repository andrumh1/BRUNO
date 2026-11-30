/* Escáner de QR con la cámara (getUserMedia + jsQR): devuelve el texto del código al detectarlo. Funciona en web, PWA y WebView de Capacitor. */
import React, { useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Camera, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t as __t } from "@/contexts/LanguageContext";

export const QrScanner = ({ onCode, className = "" }) => {
  const videoRef = useRef(null); const canvasRef = useRef(null); const rafRef = useRef(null); const streamRef = useRef(null);
  const [open, setOpen] = useState(false); const [error, setError] = useState("");
  const stop = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current); rafRef.current = null;
    streamRef.current?.getTracks().forEach((tr) => tr.stop()); streamRef.current = null; setOpen(false);
  }, []);
  useEffect(() => () => stop(), [stop]);
  const loop = useCallback(() => {
    const v = videoRef.current, c = canvasRef.current;
    if (v && c && v.readyState === 4) {
      c.width = v.videoWidth; c.height = v.videoHeight;
      const ctx = c.getContext("2d", { willReadFrequently: true }); ctx.drawImage(v, 0, 0, c.width, c.height);
      const img = ctx.getImageData(0, 0, c.width, c.height);
      const found = jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" });
      if (found?.data) { stop(); onCode(found.data.trim()); return; }
    }
    rafRef.current = requestAnimationFrame(loop);
  }, [onCode, stop]);
  const start = async () => {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } }, audio: false });
      streamRef.current = stream; setOpen(true);
      requestAnimationFrame(async () => { if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play().catch(() => {}); } rafRef.current = requestAnimationFrame(loop); });
    } catch { setError(__t("No pudimos acceder a la cámara. Permite el acceso o escribe el código.")); }
  };
  return (
    <div className={className} data-testid="qr-scanner">
      {!open ? <Button type="button" variant="secondary" className="w-full rounded-full" onClick={start} data-testid="qr-scan-btn"><Camera className="w-4 h-4 mr-1.5" />{__t("Escanear QR con la cámara")}</Button>
        : <div className="relative rounded-2xl overflow-hidden bg-black aspect-square max-h-72 mx-auto" data-testid="qr-scan-live">
          <video ref={videoRef} className="w-full h-full object-cover" playsInline muted />
          <canvas ref={canvasRef} className="hidden" />
          <div className="absolute inset-6 rounded-2xl border-2 border-white/80 pointer-events-none" />
          <button type="button" onClick={stop} className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/60 text-white grid place-items-center" aria-label={__t("Cerrar cámara")} data-testid="qr-scan-close"><X className="w-4 h-4" /></button>
          <p className="absolute bottom-2 inset-x-0 text-center text-[11px] text-white/90">{__t("Apunta al QR del cupón, sellos o credencial")}</p>
        </div>}
      {error && <p className="text-xs text-destructive mt-1" data-testid="qr-scan-error">{error}</p>}
    </div>
  );
};

export default QrScanner;
