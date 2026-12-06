/**
 * BrunoPublishMenu — bottom-sheet selector for the "+" / publish flow.
 *
 *  Step 1: Pick TYPE     (Story · Reel · Post · Estado)
 *  Step 2: Pick SOURCE   (Cámara en vivo · Galería del dispositivo · Carpeta privada)
 *
 *  When user picks, the menu fires onPick({ type, source, file? }).
 *  The parent decides how to handle each combination
 *  (e.g. open BrunoQuickCamera, open file picker, or open the private gallery).
 */
import React, { useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X, Camera, Image as ImageIcon, FolderLock, Sparkles,
  MessageSquare, Clapperboard, Lock, ChevronLeft, Radio } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";

const TYPES = [
  { id: "story",  label: __t("Historia"),    hint: __t("Visible 24h"),              Icon: Sparkles },
  { id: "reel",   label: __t("Reel"),        hint: __t("Video corto"),              Icon: Clapperboard },
  { id: "post",   label: __t("Publicación"), hint: __t("Aparece en el muro"),       Icon: MessageSquare },
  { id: "status", label: __t("Estado"),      hint: __t("Estado rápido"),            Icon: Lock },
  { id: "live",   label: __t("Transmitir en vivo"), hint: __t("Go Live · B-Live"),   Icon: Radio },
];

const SOURCES = [
  { id: "camera",  label: __t("Cámara Bruno"),     hint: __t("Foto o video en vivo"), Icon: Camera },
  { id: "gallery", label: __t("Galería"),          hint: __t("Elegir del dispositivo"), Icon: ImageIcon },
  { id: "private", label: __t("Carpeta privada"),  hint: __t("Solo tú la ves"),       Icon: FolderLock },
];

export default function BrunoPublishMenu({ open, onClose, onPick }) {
  const [step, setStep] = useState(1);
  const [type, setType] = useState(null);
  const fileInputRef = useRef(null);

  const pickedFileRef = useRef(null);

  // Reset state whenever the sheet is reopened
  React.useEffect(() => {
    if (open) {
      setStep(1);
      setType(null);
    }
  }, [open]);

  const handleTypeSelect = (t) => {
    setType(t);
    // Fast-path: post and status don't need a media source picker
    if (t.id === "post" || t.id === "status" || t.id === "live") {
      onPick?.({ type: t.id });
      onClose?.();
      return;
    }
    setStep(2);
  };

  const waitToastRef = useRef(null);
  const dismissWait = () => {
    if (!waitToastRef.current) return;
    const id = waitToastRef.current; waitToastRef.current = null;
    import("@/components/bruno/BrunoToast").then(({ brunoToast }) => brunoToast.dismiss(id));
  };

  const handleSourceSelect = (s) => {
    if (!type) return;
    if (s.id === "gallery") {
      // Trigger native file picker; result fires onPick with the file attached.
      const accept = type.id === "reel" ? "video/*"
        : type.id === "story" ? "image/*,video/*"
        : "image/*,video/*";
      if (fileInputRef.current) {
        fileInputRef.current.accept = accept;
        fileInputRef.current.click();
        // Feedback mientras el sistema prepara el archivo (iPhone exporta los videos antes de entregarlos).
        const id = `pick-${Date.now()}`; waitToastRef.current = id;
        import("@/components/bruno/BrunoToast").then(({ brunoToast }) => { if (waitToastRef.current === id) brunoToast.loading("Esperando tu selección…", { id, description: __t("Los videos largos pueden tardar unos segundos en prepararse.") }); });
        setTimeout(() => { if (waitToastRef.current === id) dismissWait(); }, 90_000);
      }
      return;
    }
    onPick?.({ type: type.id, source: s.id });
    onClose?.();
  };

  const handleFileChosen = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    dismissWait();
    if (!file) return;
    pickedFileRef.current = file;
    const keep = await onPick?.({ type: type.id, source: "gallery", file });
    if (keep !== false) onClose?.();
  };

  // El usuario cerró la galería sin elegir: quitar la espera y dejar el menú listo para reintentar (mismo archivo incluido).
  React.useEffect(() => {
    const el = fileInputRef.current;
    if (!el || !open) return undefined;
    const onCancel = () => dismissWait();
    el.addEventListener("cancel", onCancel);
    return () => { el.removeEventListener("cancel", onCancel); dismissWait(); };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[10500] bg-black/25 backdrop-blur-[6px]"
          onClick={onClose}
          data-testid="publish-menu-backdrop"
        >
          <motion.div
            initial={{ y: "100%", opacity: 0.6 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: "100%", opacity: 0 }}
            transition={{ type: "spring", stiffness: 420, damping: 34 }}
            className="absolute inset-x-3 bottom-3 rounded-[28px] overflow-hidden border border-white/20 dark:border-white/10"
            style={{
              // iOS-26 style translucent glass, respects dark mode.
              background: "hsl(var(--card) / 0.6)",
              backdropFilter: "blur(28px) saturate(180%)",
              WebkitBackdropFilter: "blur(28px) saturate(180%)",
              boxShadow: "0 12px 40px -8px rgba(0,0,0,0.25), inset 0 1px 0 0 rgba(255,255,255,0.4)",
              paddingBottom: "calc(var(--safe-bottom) + 8px)",
              maxWidth: "480px",
              marginInline: "auto",
              left: 12, right: 12,
            }}
            onClick={(e) => e.stopPropagation()}
            data-testid="publish-menu-sheet"
          >
            {/* Grabber */}
            <div className="flex justify-center pt-2 pb-1">
              <div className="h-1 w-9 rounded-full bg-foreground/20" />
            </div>

            {/* Header — tighter, iOS-like */}
            <div className="flex items-center justify-between px-4 pb-1">
              {step === 2 ? (
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="grid place-items-center w-8 h-8 rounded-full bg-foreground/[0.06] text-foreground/70 active:scale-90 transition-transform"
                  data-testid="publish-menu-back"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              ) : (
                <div className="w-8 h-8" />
              )}

              <div className="text-center">
                <h2 className="text-[15px] font-semibold text-foreground tracking-tight">
                  {step === 1 ? __t("Publicar") : type?.label}
                </h2>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="grid place-items-center w-8 h-8 rounded-full bg-foreground/[0.06] text-foreground/70 active:scale-90 transition-transform"
                data-testid="publish-menu-close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body — condensed */}
            <div className="px-3 pt-2 pb-3">
              {step === 1 && (
                <div className="grid grid-cols-2 gap-2" data-testid="publish-menu-types">
                  {TYPES.map((t) => (
                    <motion.button
                      key={t.id}
                      whileTap={{ scale: 0.96 }}
                      onClick={() => handleTypeSelect(t)}
                      data-testid={`publish-menu-type-${t.id}`}
                      className="flex items-center gap-2.5 rounded-2xl p-2.5 bg-foreground/[0.04] hover:bg-foreground/[0.07] transition-colors text-left"
                    >
                      <div className="grid place-items-center w-8 h-8 rounded-xl bg-foreground/[0.06]">
                        <t.Icon className="w-4 h-4 text-foreground/80" strokeWidth={1.8} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-foreground truncate">{t.label}</div>
                        <div className="text-[10px] text-muted-foreground truncate">{t.hint}</div>
                      </div>
                    </motion.button>
                  ))}
                </div>
              )}

              {step === 2 && (
                <div className="space-y-1.5" data-testid="publish-menu-sources">
                  {SOURCES.map((s) => (
                    <motion.button
                      key={s.id}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => handleSourceSelect(s)}
                      data-testid={`publish-menu-source-${s.id}`}
                      className="w-full flex items-center gap-3 rounded-2xl p-2.5 bg-foreground/[0.04] hover:bg-foreground/[0.07] transition-colors"
                    >
                      <div className="grid place-items-center w-9 h-9 rounded-xl bg-foreground/[0.06]">
                        <s.Icon className="w-4 h-4 text-foreground/80" strokeWidth={1.8} />
                      </div>
                      <div className="flex-1 text-left min-w-0">
                        <div className="text-[13px] font-medium text-foreground">{s.label}</div>
                        <div className="text-[10px] text-muted-foreground truncate">{s.hint}</div>
                      </div>
                    </motion.button>
                  ))}
                </div>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              onChange={handleFileChosen}
              data-testid="publish-menu-file-input"
            />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
