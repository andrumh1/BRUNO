import React, { useRef, useState } from "react";
import { t as __t } from "@/contexts/LanguageContext";
import axios from "axios";
import { ImagePlus, Loader2, Trash2, Film } from "lucide-react";
import { brunoToast } from "@/components/bruno/BrunoToast";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
export const WELCOME_VIDEO_MAX_S = 30;
const MAX_MB = 40;

const probeDuration = (file) => new Promise((res) => {
  const v = document.createElement("video"); v.preload = "metadata";
  v.onloadedmetadata = () => { URL.revokeObjectURL(v.src); res(Number.isFinite(v.duration) ? v.duration : null); };
  v.onerror = () => res(null);
  v.src = URL.createObjectURL(file);
});

/** Adjunto (imagen o video ≤30 s) del mensaje de bienvenida de @bruno: se sube a BRUNO y se guarda en la config Octo. */
export const WelcomeMediaPicker = ({ media, onChange, token }) => {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const pick = async (e) => {
    const file = e.target.files?.[0]; e.target.value = "";
    if (!file) return;
    const isVideo = file.type.startsWith("video"), isImage = file.type.startsWith("image");
    if (!isVideo && !isImage) return brunoToast.error(__t("Solo imagen o video"));
    if (file.size > MAX_MB * 1024 * 1024) return brunoToast.error(`Máximo ${MAX_MB} MB`);
    let duration = null;
    if (isVideo) {
      duration = await probeDuration(file);
      if (duration !== null && duration > WELCOME_VIDEO_MAX_S + 0.5) return brunoToast.error(`El video debe durar máximo ${WELCOME_VIDEO_MAX_S} s (este dura ${Math.round(duration)} s)`);
    }
    setBusy(true);
    try {
      const fd = new FormData(); fd.append("file", file);
      const r = await axios.post(`${API}/upload/chat-file`, fd, { headers: { Authorization: `Bearer ${token}` } });
      const d = r.data;
      onChange({ type: isVideo ? "video" : "image", url: d.url, poster_url: d.poster_url || null, filename: file.name, size: file.size, duration: isVideo ? Math.round((d.duration ?? duration ?? 0) * 10) / 10 : null });
      brunoToast.success(__t("Adjunto listo · guarda los cambios para activarlo"));
    } catch (err) {
      brunoToast.error(err?.response?.data?.detail || "No se pudo subir el archivo");
    } finally { setBusy(false); }
  };
  return (
    <div className="space-y-2" data-testid="admin-welcome-media">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-muted-foreground">{__t("Adjunto del mensaje (imagen o video de hasta")} {WELCOME_VIDEO_MAX_S} s)</span>
        <div className="flex gap-1.5">
          <button type="button" onClick={() => input.current?.click()} disabled={busy} className="inline-flex items-center gap-1 rounded-full border px-2.5 h-7 text-[11px] font-semibold hover:bg-muted disabled:opacity-60" data-testid="admin-welcome-media-pick">
            {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <ImagePlus className="w-3 h-3" />}{media ? "Cambiar" : "Adjuntar"}
          </button>
          {media && <button type="button" onClick={() => onChange(null)} className="inline-flex items-center gap-1 rounded-full border px-2.5 h-7 text-[11px] font-semibold text-destructive hover:bg-destructive/10" data-testid="admin-welcome-media-remove"><Trash2 className="w-3 h-3" />Quitar</button>}
        </div>
        <input ref={input} type="file" accept="image/*,video/*" className="hidden" onChange={pick} data-testid="admin-welcome-media-input" />
      </div>
      {media && (
        <div className="flex items-center gap-3 rounded-xl border bg-muted/40 p-2" data-testid="admin-welcome-media-preview">
          {media.type === "video" ? <video src={media.url} poster={media.poster_url || undefined} className="w-20 h-20 rounded-lg object-cover bg-black" muted playsInline controls preload="metadata" /> : <img src={media.url} alt="" className="w-20 h-20 rounded-lg object-cover" />}
          <div className="min-w-0 text-xs">
            <p className="font-semibold truncate flex items-center gap-1">{media.type === "video" ? <Film className="w-3 h-3" /> : <ImagePlus className="w-3 h-3" />}{media.filename || media.type}</p>
            <p className="text-muted-foreground">{media.type === "video" ? `Video · ${media.duration ?? "?"} s` : "Imagen"}{media.size ? ` · ${(media.size / 1024 / 1024).toFixed(1)} MB` : ""}</p>
            <p className="text-[10px] text-muted-foreground mt-0.5">{__t("Llega en el chat junto al texto a cada usuario nuevo.")}</p>
          </div>
        </div>
      )}
    </div>
  );
};

export default WelcomeMediaPicker;
