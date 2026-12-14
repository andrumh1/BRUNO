/**
 * BrunoSheetPage — pantalla completa presentada como hoja desplegable, con el mismo diseño y colores
 * que las hojas «Feed» y «Explorar» de Reels (vidrio oscuro, esquinas de 28px, asa superior, título y X redonda).
 * Se cierra deslizando hacia abajo con el dedo (ley global de lib/swipeDismiss), tocando el fondo o con la X.
 * La usan Buscar y Notificaciones; cualquier pantalla nueva tipo panel debe usarla para mantener la misma ley.
 */
import React, { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { X } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";

export default function BrunoSheetPage({ title, icon = null, onClose, testid, actions = null, header = null, children, scrollRef, onScroll, contentClassName = "" }) {
  const sheetRef = useRef(null);
  const innerRef = useRef(null);
  const ref = scrollRef || innerRef;
  useEffect(() => {
    const el = sheetRef.current;
    const onSwipe = () => onClose?.();
    el?.addEventListener("bruno:swipe-close", onSwipe);
    return () => el?.removeEventListener("bruno:swipe-close", onSwipe);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[60]" data-testid={testid}>
      <motion.div className="absolute inset-0 bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={onClose} data-testid={testid ? `${testid}-backdrop` : undefined} />
      <motion.section
        ref={sheetRef}
        role="region"
        aria-label={typeof title === "string" ? title : undefined}
        data-swipe-sheet=""
        data-swipe-close="event"
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        transition={{ type: "spring", damping: 28, stiffness: 260 }}
        className="absolute inset-x-0 bottom-0 bg-background/95 backdrop-blur-2xl rounded-t-[28px] border-t border-border/50 shadow-2xl flex flex-col text-foreground"
        style={{ top: "calc(var(--safe-top, 0px) + 64px)" }}
      >
        <div className="relative flex items-center gap-2 px-4 pt-3 pb-2 shrink-0">
          <div className="absolute left-1/2 -translate-x-1/2 top-2 w-10 h-1 rounded-full bg-foreground/20" aria-hidden="true" />
          <h2 className="font-bold text-base mt-2 flex items-center gap-2 min-w-0 flex-1">{icon}<span className="truncate">{title}</span></h2>
          <div className="mt-2 flex items-center gap-1.5 shrink-0">
            {actions}
            <button onClick={onClose} className="w-8 h-8 rounded-full bg-muted grid place-items-center" data-testid={testid ? `${testid}-close` : undefined} aria-label={__t("Cerrar")}><X className="w-4 h-4" /></button>
          </div>
        </div>
        {header && <div className="shrink-0 px-4 pb-2">{header}</div>}
        <div ref={ref} onScroll={onScroll} className={`flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 ${contentClassName}`} style={{ paddingBottom: "calc(var(--nav-reserve, 88px) + 16px)" }}>{children}</div>
      </motion.section>
    </div>
  );
}
