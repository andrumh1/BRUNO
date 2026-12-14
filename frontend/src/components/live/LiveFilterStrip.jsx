import React, { useEffect, useRef, useState } from "react";
import { X, Loader2 } from "lucide-react";
import { cameraFilters } from "@/lib/cameraFilters";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";

/** Tira de filtros del anfitrión en B-Live: el filtro se aplica al video transmitido (lo ven los espectadores). Se cierra deslizando hacia abajo. */
const LiveFilterStrip = ({ open, onClose, current, onPick }) => {
  const [busy, setBusy] = useState(null);
  const ref = useRef(null);
  useEffect(() => { const el = ref.current; if (!el) return undefined; const h = () => onClose(); el.addEventListener("bruno:swipe-close", h); return () => el.removeEventListener("bruno:swipe-close", h); }, [open, onClose]);
  if (!open) return null;
  const pick = async (f) => {
    setBusy(f.id);
    try { const ok = await onPick(f); if (ok === false) brunoToast.error(__t("Este dispositivo no permite filtros en vivo")); }
    catch (e) { brunoToast.error(__t("No se pudo aplicar el filtro"), { description: e?.message }); }
    finally { setBusy(null); }
  };
  return (
    <div className="absolute inset-x-0 z-40 px-3" style={{ bottom: "calc(var(--safe-bottom) + 84px)" }} data-swipe-sheet data-swipe-close="event" data-testid="live-filter-strip"
         onClick={(e) => e.stopPropagation()} ref={ref}>
      <div className="rounded-3xl bg-black/60 backdrop-blur-xl border border-white/10 p-2.5">
        <div className="flex items-center justify-between px-1 pb-1.5">
          <span className="text-white text-xs font-semibold">{__t("Filtros en vivo")} · <span className="text-white/60 font-normal">{__t("tus espectadores lo ven")}</span></span>
          <button type="button" onClick={onClose} className="w-7 h-7 rounded-full bg-white/10 text-white grid place-items-center" aria-label={__t("Cerrar")}><X className="w-4 h-4" /></button>
        </div>
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {cameraFilters().map((f) => (
            <button key={f.id} type="button" onClick={() => pick(f)} className="shrink-0 flex flex-col items-center gap-1 w-14" data-testid={`live-filter-${f.id}`} aria-pressed={current === f.id}>
              <span className={`w-12 h-12 rounded-full grid place-items-center border-2 ${current === f.id ? "border-primary" : "border-white/20"}`} style={{ background: f.color, filter: f.filter || undefined }}>
                {busy === f.id && <Loader2 className="w-4 h-4 animate-spin text-white" />}
              </span>
              <span className={`text-[10px] truncate w-full text-center ${current === f.id ? "text-primary font-semibold" : "text-white/80"}`}>{f.name}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export default LiveFilterStrip;
