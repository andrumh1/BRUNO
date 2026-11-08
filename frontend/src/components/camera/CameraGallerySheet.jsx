/* CameraGallerySheet — al deslizar hacia arriba dentro de la cámara: dos galerías de acceso rápido
 * (1) la del teléfono (selector nativo) y (2) la de BRUNO (fotos y videos ya publicados por el usuario). */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { motion } from "framer-motion";
import { Smartphone, Images, X, Loader2, Play } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";

const API = process.env.REACT_APP_BACKEND_URL + "/api";
const glass = "backdrop-blur-xl bg-white/[0.08] border border-white/30 text-white";

export default function CameraGallerySheet({ open, onClose, onPhone, onPickBruno, token, userId }) {
  const [tab, setTab] = useState("phone");
  const [items, setItems] = useState(null);
  useEffect(() => {
    if (!open || tab !== "bruno" || items || !token || !userId) return;
    axios.get(`${API}/posts?user_id=${userId}&media_only=true&limit=60`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => {
        const list = Array.isArray(r.data) ? r.data : r.data?.items || [];
        setItems(list.flatMap((p) => (p.media || []).filter((m) => m?.url).map((m, i) => ({ id: `${p.id}_${i}`, type: m.type === "video" ? "video" : "photo", url: m.url, thumb: m.poster_url || m.thumbnail_url || (m.type === "video" ? null : m.url) }))));
      })
      .catch(() => setItems([]));
  }, [open, tab, items, token, userId]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[10000] bg-black/50 backdrop-blur-sm flex items-end" onClick={onClose} data-testid="camera-gallery-sheet">
      <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", damping: 26, stiffness: 260 }}
        className="w-full rounded-t-[28px] bg-[#2a2a2a]/90 backdrop-blur-2xl border-t border-white/15 text-white p-4" style={{ paddingBottom: "calc(max(var(--nav-reserve, 0px), var(--safe-bottom, 0px)) + 16px)", maxHeight: "80vh", overflowY: "auto" }} onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto w-10 h-1 rounded-full bg-white/30 mb-3" />
        <div className="flex items-center justify-between mb-3">
          <div className={`flex p-1 rounded-full ${glass}`} role="tablist">
            {[["phone", Smartphone, __t("Teléfono")], ["bruno", Images, "BRUNO"]].map(([id, Icon, label]) => (
              <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`h-9 px-4 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${tab === id ? "bg-white text-black" : "text-white/80"}`} data-testid={`camera-gallery-tab-${id}`}><Icon className="w-3.5 h-3.5" />{label}</button>
            ))}
          </div>
          <button onClick={onClose} className={`w-9 h-9 rounded-full grid place-items-center ${glass}`} aria-label={__t("Cerrar")} data-testid="camera-gallery-close"><X className="w-4 h-4" /></button>
        </div>
        {tab === "phone" ? (
          <button onClick={() => { onClose(); onPhone(); }} className={`w-full h-24 rounded-2xl flex flex-col items-center justify-center gap-2 ${glass} active:scale-[0.98] transition-transform`} data-testid="camera-gallery-phone-open">
            <Smartphone className="w-6 h-6" /><span className="text-sm font-semibold">{__t("Abrir galería del teléfono")}</span>
            <span className="text-[11px] text-white/60">{__t("Fotos y videos guardados en tu dispositivo")}</span>
          </button>
        ) : items === null ? (
          <div className="h-24 grid place-items-center"><Loader2 className="w-6 h-6 animate-spin text-white/70" /></div>
        ) : items.length === 0 ? (
          <p className="h-24 grid place-items-center text-sm text-white/60" data-testid="camera-gallery-bruno-empty">{__t("Aún no tienes fotos ni videos publicados en BRUNO")}</p>
        ) : (
          <div className="grid grid-cols-4 gap-1.5 overflow-y-auto" style={{ maxHeight: "48vh" }} data-testid="camera-gallery-bruno-grid">
            {items.map((it) => (
              <button key={it.id} onClick={() => onPickBruno(it)} className="relative aspect-square rounded-xl overflow-hidden bg-white/10 active:scale-95 transition-transform" data-testid={`camera-gallery-bruno-${it.id}`}>
                {it.thumb ? <img src={it.thumb} alt="" className="w-full h-full object-cover" loading="lazy" /> : <video src={it.url} muted playsInline preload="metadata" className="w-full h-full object-cover" />}
                {it.type === "video" && <span className="absolute bottom-1 right-1 w-5 h-5 rounded-full bg-black/60 grid place-items-center"><Play className="w-3 h-3 fill-white" /></span>}
              </button>
            ))}
          </div>
        )}
      </motion.div>
    </div>
  );
}
