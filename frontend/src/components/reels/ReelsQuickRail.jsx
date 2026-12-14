/**
 * ReelsQuickRail — menú vertical de Reels bajo "Tu historia" (una sola columna):
 *   Tu historia (franja) → Feed → Explorar → Comunidad (varios reels en 2 columnas con reproducción automática)
 * Reutiliza las secciones existentes: historias (stories/feed + BrunoStoryViewer),
 * el Feed cronológico de publicaciones (ReelsFeedSheet) y Explorar tarjetas (CardsExplorer, antes en el Mapa).
 */
import React, { useState } from "react";
import { motion, AnimatePresence, useMotionValue, useTransform } from "framer-motion";
import { Film, Compass, X, LayoutGrid } from "lucide-react";
import ReelsCommunityGrid from "@/components/reels/ReelsCommunityGrid";
import CardsExplorer from "@/components/CardsExplorer";
import ReelsFeedSheet from "@/components/reels/ReelsFeedSheet";
import { t as __t } from "@/contexts/LanguageContext";


// Orden en pantalla: "Tu historia" (franja de historias) → Feed → Explorar
const ITEMS = [
  { id: "feed", label: __t("Feed"), Icon: Film },
  { id: "explore", label: __t("Explorar"), Icon: Compass },
  { id: "community", label: __t("Comunidad"), Icon: LayoutGrid },
];

function Sheet({ title, onClose, children, testid }) {
  return (
    <motion.div
      initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", damping: 28, stiffness: 260 }}
      data-swipe-sheet=""
      data-pager-ignore=""
      className="absolute inset-x-0 bottom-0 z-[70] bg-background/95 backdrop-blur-2xl rounded-t-[28px] border-t border-border/50 shadow-2xl flex flex-col text-foreground"
      style={{ top: "calc(var(--safe-top) + 64px)" }}
      data-testid={testid}
    >
      <div className="flex items-center justify-between px-4 pt-3 pb-2 touch-none cursor-grab" data-testid={`${testid}-handle`}>
        <div className="mx-auto absolute left-1/2 -translate-x-1/2 top-2 w-10 h-1 rounded-full bg-foreground/20" />
        <h2 className="font-bold text-base mt-2">{title}</h2>
        <button onClick={onClose} className="mt-2 w-8 h-8 rounded-full bg-muted grid place-items-center" data-testid={`${testid}-close`} aria-label={__t("Cerrar")}><X className="w-4 h-4" /></button>
      </div>
      {/* dentro solo se desplaza el contenido (no los reels de atrás); para cerrar se arrastra la parte de arriba */}
      <div className="flex-1 overflow-y-auto overscroll-contain touch-pan-y px-4" data-no-swipe="" style={{ paddingBottom: "calc(var(--nav-reserve, 88px) + 16px)", WebkitOverflowScrolling: "touch" }}>{children}</div>
    </motion.div>
  );
}

export default function ReelsQuickRail({ token, user, visible, reveal, onOpenChange, startOpen = null }) {
  // Al entrar a Reels el Feed ya está abierto; se baja con el dedo para seguir viendo los videos
  const [open, setOpenState] = useState(startOpen);
  const setOpen = (v) => { setOpenState(v); onOpenChange?.(!!v); };
  React.useEffect(() => { if (startOpen) onOpenChange?.(true); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const full = useMotionValue(1);
  const mv = reveal || full;
  const x = useTransform(mv, [0, 1], [-12, 0]);
  return (
    <>
      {visible && (
          <motion.nav
            className="absolute left-2 z-20 flex flex-col items-center gap-3 reel-chrome"
            style={{ top: "calc(var(--safe-top) + 140px)", opacity: mv, x }}
            aria-label={__t("Menú de Reels")}
            data-testid="reels-quick-rail"
          >
            {ITEMS.map(({ id, label, Icon }) => (
              <button
                key={id}
                onClick={() => setOpen(open === id ? null : id)}
                className="flex flex-col items-center gap-1 group"
                data-testid={`reels-rail-${id}`}
                aria-label={label}
              >
                <span className={`w-12 h-12 rounded-full grid place-items-center bubble-glass bubble-glass--media transition-transform active:scale-90 ${open === id ? "!bg-primary text-white" : "!bg-black/30 text-white"}`}>
                  <Icon className="w-[18px] h-[18px]" />
                </span>
                <span className="text-[12px] font-bold text-white [text-shadow:0_1px_6px_rgba(0,0,0,0.6)]">{label}</span>
              </button>
            ))}
          </motion.nav>
        )}
      <AnimatePresence>
        {open === "feed" && (
          <Sheet key="feed" title={__t("Feed")} onClose={() => setOpen(null)} testid="reels-feed-sheet">
            <ReelsFeedSheet token={token} user={user} onClose={() => setOpen(null)} />
          </Sheet>
        )}
        {open === "explore" && (
          <Sheet key="explore" title={__t("Explorar tarjetas")} onClose={() => setOpen(null)} testid="reels-explore-sheet">
            <CardsExplorer />
          </Sheet>
        )}
        {open === "community" && (
          <Sheet key="community" title={__t("Comunidad")} onClose={() => setOpen(null)} testid="reels-community-sheet">
            <ReelsCommunityGrid token={token} onClose={() => setOpen(null)} />
          </Sheet>
        )}
      </AnimatePresence>
    </>
  );
}
