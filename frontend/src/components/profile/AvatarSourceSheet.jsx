/* Cambiar foto de perfil: primero se despliega la galería; si la deslizas hacia abajo sin elegir ninguna foto, se abre la cámara. */
import React, { useRef } from "react";
import { createPortal } from "react-dom";
import { motion, useDragControls } from "framer-motion";
import { Image as ImageIcon, Camera, X } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";

const mediaOf = (p) => { const m = (p?.media || [])[0] || {}; return (m.type || "image") === "image" ? m.url : m.thumbnail_url || m.thumbnail || null; };

export default function AvatarSourceSheet({ posts = [], onPickFile, onPickUrl, onCamera, onClose }) {
  const fileRef = useRef(null);
  const drag = useDragControls();
  const pics = posts.map(mediaOf).filter(Boolean).slice(0, 24);
  const done = useRef(false);
  const toCamera = () => { if (done.current) return; done.current = true; onCamera(); };
  return createPortal(
    <div className="fixed inset-0 z-[10000] flex items-end justify-center bg-black/50" onClick={onClose} data-testid="avatar-source-sheet">
      <motion.div className="w-full sm:max-w-lg rounded-t-3xl bg-[#FBF6F0] dark:bg-[#1C1917] max-h-[78vh] flex flex-col"
        initial={{ y: "100%" }} animate={{ y: 0 }} transition={{ type: "spring", damping: 30, stiffness: 320 }}
        drag="y" dragListener={false} dragControls={drag} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.9 }}
        onDragEnd={(_, info) => { if (info.offset.y > 110 || info.velocity.y > 600) toCamera(); }}
        onClick={(e) => e.stopPropagation()} style={{ paddingBottom: "max(12px, var(--content-bottom, 0px))" }}>
        <div className="pt-2 pb-1 cursor-grab touch-none" onPointerDown={(e) => drag.start(e)} data-testid="avatar-source-handle">
          <div className="mx-auto h-1.5 w-12 rounded-full bg-muted-foreground/40" />
          <p className="mt-1.5 text-center text-[11px] text-muted-foreground flex items-center justify-center gap-1"><Camera className="w-3.5 h-3.5" />{__t("Desliza hacia abajo para abrir la cámara")}</p>
        </div>
        <div className="px-4 pb-2 flex items-center gap-2 touch-none" onPointerDown={(e) => drag.start(e)}>
          <p className="font-extrabold flex-1">{__t("Galería")}</p>
          <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={onClose} className="w-9 h-9 rounded-full grid place-items-center hover:bg-muted" aria-label={__t("Cerrar")}><X className="w-5 h-5" /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-3 grid grid-cols-3 gap-1.5 content-start">
          <button type="button" onClick={() => fileRef.current?.click()} className="aspect-square rounded-xl bg-[#FF7000]/12 border-2 border-dashed border-[#FF7000]/50 text-[#FF7000] flex flex-col items-center justify-center gap-1 text-xs font-bold" data-testid="avatar-source-device">
            <ImageIcon className="w-7 h-7" />{__t("Tu galería")}
          </button>
          <button type="button" onClick={toCamera} className="aspect-square rounded-xl bg-card border flex flex-col items-center justify-center gap-1 text-xs font-bold" data-testid="avatar-source-camera">
            <Camera className="w-7 h-7" />{__t("Cámara")}
          </button>
          {pics.map((u, i) => (
            <button key={`${u}-${i}`} type="button" onClick={() => onPickUrl(u)} className="aspect-square rounded-xl overflow-hidden bg-muted" data-testid={`avatar-source-pic-${i}`}>
              <img src={u} alt="" className="w-full h-full object-cover" loading="lazy" />
            </button>
          ))}
        </div>
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onPickFile(f); }} />
      </motion.div>
    </div>,
    document.body,
  );
}
