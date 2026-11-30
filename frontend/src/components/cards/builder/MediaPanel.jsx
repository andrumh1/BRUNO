import React, { useState } from "react";
import axios from "axios";
import { Upload, Trash2, ImagePlus, Loader2, BadgeCheck, Film, Sparkles, Lock, Play } from "lucide-react";
import { BG_VIDEO_MAX_SECONDS, GALLERY_VIDEO_MAX, GALLERY_VIDEO_MAX_SECONDS, GALLERY_VIDEO_TOTAL_SECONDS } from "@/lib/premiumTemplates";
import WikimediaPicker from "./WikimediaPicker";
import ImageEditor from "@/components/ImageEditor";
import { Section, SliderField, TextField } from "./controls";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const Drop = ({ label, hint, url, onPick, onClear, uploading, shape = "wide", testId }) => (
  <div className="space-y-1.5">
    <div className="flex items-baseline justify-between"><label className="text-xs font-semibold text-foreground/80">{label}</label><span className="text-[10px] text-muted-foreground">{hint}</span></div>
    {url ? (
      <div className="relative group">
        <img src={url} alt={label} className={`${shape === "square" ? "w-24 h-24 rounded-2xl" : "w-full h-28 rounded-xl"} object-cover border border-border`} />
        <div className="mt-2 flex gap-2">
          <label className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-medium border border-border cursor-pointer hover:border-primary/50"><Upload className="w-3.5 h-3.5" />{__t("Cambiar")}<input type="file" accept="image/*" className="hidden" onChange={onPick} data-testid={`${testId}-input`} /></label>
          <button type="button" onClick={onClear} className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-medium border border-border hover:border-destructive/60 hover:text-destructive" data-testid={`${testId}-clear`}><Trash2 className="w-3.5 h-3.5" />{__t("Quitar")}</button>
        </div>
      </div>
    ) : (
      <label className={`flex flex-col items-center justify-center gap-1 border-2 border-dashed border-border rounded-xl cursor-pointer hover:border-primary/60 transition-colors ${shape === "square" ? "w-24 h-24" : "w-full h-24"}`} data-testid={testId}>
        <input type="file" accept="image/*" className="hidden" onChange={onPick} disabled={uploading} data-testid={`${testId}-input`} />
        {uploading ? <Loader2 className="w-5 h-5 animate-spin text-primary" /> : <ImagePlus className="w-5 h-5 text-muted-foreground" />}
        <span className="text-[11px] text-muted-foreground">{uploading ? __t("Subiendo…") : __t("Subir")}</span>
      </label>
    )}
  </div>
);

/** Aviso de función premium bloqueada (sin licencia pagada para esta tarjeta). */
const PremiumLock = ({ onBuy, text, testId }) => (
  <button type="button" onClick={onBuy} className="w-full rounded-xl border border-amber-400/50 bg-amber-400/10 px-3 py-2 text-xs text-left flex items-center gap-2" data-testid={testId}>
    <Lock className="w-4 h-4 text-amber-600 shrink-0" /><span className="flex-1">{text}</span><span className="font-bold">{__t("Comprar")}</span>
  </button>
);

/** Reduce la foto a ≤ 2048 px antes del editor: una foto de 12 MP como data-URL en memoria tumbaba WKWebView en iPhone. */
const shrinkForEditor = (file) => new Promise((resolve) => { // sin blob: URLs → funciona también sin red (WebKit)
  const r = new FileReader();
  r.onload = (ev) => {
    const dataUrl = ev.target.result; const img = new Image();
    img.onload = () => {
      const max = 2048, k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      if (k === 1 && file.size < 2.5 * 1024 * 1024) return resolve(dataUrl);
      const cv = document.createElement("canvas"); cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k);
      cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
      resolve(cv.toDataURL("image/jpeg", 0.92));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  };
  r.onerror = () => resolve(URL.createObjectURL(file));
  r.readAsDataURL(file);
});

/** Subida fallida: aviso en el sitio con «Reintentar»; lo demás del formulario no se toca. */
const UploadRetry = ({ failed, onRetry, onDismiss }) => failed ? (
  <div className="flex items-center gap-2 rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs" data-testid={`upload-failed-${failed.type}`}>
    <span className="flex-1 min-w-0 truncate">{__t("No se pudo subir")} · {failed.name}</span>
    <button type="button" onClick={onRetry} className="font-semibold text-primary" data-testid={`upload-retry-${failed.type}`}>{__t("Reintentar")}</button>
    <button type="button" onClick={onDismiss} className="text-muted-foreground" aria-label={__t("Descartar")}>✕</button>
  </div>
) : null;

const MediaPanel = ({ card, update, token, design, updateDesign, premium }) => {
  const [editing, setEditing] = useState(null); // {type, src}
  const [busy, setBusy] = useState("");
  const [failed, setFailed] = useState(null); // {type, file, kind, name}
  const [wiki, setWiki] = useState(null);
  const auth = { headers: { Authorization: `Bearer ${token}` } };
  const isPremium = design?.background?.type === "premium";
  const licensed = !!premium?.licensed;
  const videos = card.gallery_videos || [];
  const totalSec = videos.reduce((a, v) => a + (Number(v.duration) || 0), 0);
  const uploadVideo = async (file, kind) => {
    if (!file) return;
    if (!file.type.startsWith("video/")) { brunoToast.error(__t("Elige un archivo de video")); return; }
    if (file.size > 60 * 1024 * 1024) { brunoToast.error(__t("El video debe pesar menos de 60 MB")); return; }
    setBusy(kind); setFailed(null); window.__brunoLastAction = `upload_video:${kind}`;
    try {
      const fd = new FormData(); fd.append("file", file);
      const maxSec = kind === "bgvideo" ? BG_VIDEO_MAX_SECONDS : GALLERY_VIDEO_MAX_SECONDS;
      const { data } = await axios.post(`${API}/upload/image?folder=bruno/premium&trim_start=0&trim_end=${maxSec}`, fd, auth);
      const dur = Math.min(Number(data.duration) || maxSec, maxSec);
      if (kind === "bgvideo") updateDesign({ background: { videoUrl: data.mp4_url || data.url, videoPoster: data.poster_url || null } });
      else {
        if (videos.length >= GALLERY_VIDEO_MAX) { brunoToast.error(`${__t("Máximo")} ${GALLERY_VIDEO_MAX} ${__t("videos")}`); return; }
        if (totalSec + dur > GALLERY_VIDEO_TOTAL_SECONDS + 0.5) { brunoToast.error(`${__t("Los videos suman máximo")} ${GALLERY_VIDEO_TOTAL_SECONDS} s`); return; }
        update((p) => ({ ...p, gallery_videos: [...(p.gallery_videos || []), { url: data.mp4_url || data.url, poster: data.poster_url || null, duration: dur }] }));
      }
      brunoToast.success(__t("Video listo (comprimido y recortado al límite)"));
    } catch (e) { setFailed({ type: "video", kind, file, name: file.name }); brunoToast.error(e?.response?.data?.detail?.message || e?.response?.data?.detail || __t("No se pudo subir el video")); }
    finally { setBusy(""); }
  };
  const header = design?.layout?.header || "classic";
  const showcase = header !== "classic";
  const sc = card.showcase || {};
  const setSC = (k, v) => update((p) => ({ ...p, showcase: { ...(p.showcase || {}), [k]: v } }));

  const pick = (type) => async (e) => {
    const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
    window.__brunoLastAction = `pick_image:${type}`;
    setEditing({ type, src: await shrinkForEditor(f) });
  };
  const upload = async (file, forcedType) => {
    const type = forcedType || editing?.type; setEditing(null); setBusy(type); setFailed(null); window.__brunoLastAction = `upload_image:${type}`;
    try {
      const fd = new FormData(); fd.append("file", file);
      const ep = type === "avatar" ? "/upload/avatar" : type === "banner" ? (showcase ? "/upload/image?aspect=4:5" : "/upload/banner") : type === "featured" ? "/upload/image?aspect=free" : "/upload/image?aspect=1:1";
      const { data } = await axios.post(`${API}${ep}`, fd, auth);
      if (type === "gallery") update((p) => ({ ...p, gallery_photos: [...(p.gallery_photos || []), data.url] }));
      else if (type === "featured") setSC("featured_image", data.url);
      else update({ [`${type}_url`]: data.url });
    } catch { setFailed({ type, file, name: file.name || __t("imagen") }); brunoToast.error(__t("No se pudo subir la imagen. Puedes reintentar sin perder lo demás.")); }
    finally { setBusy(""); }
  };
  const retryFailed = () => { if (!failed) return; if (failed.type === "video") uploadVideo(failed.file, failed.kind); else upload(failed.file, failed.type); };

  return (
    <div className="space-y-3" data-testid="panel-media">
      <UploadRetry failed={failed} onRetry={retryFailed} onDismiss={() => setFailed(null)} />
      <Section title={showcase ? __t("Fotografía principal y avatar") : __t("Avatar y banner")} testId="section-images">
        <div className="flex gap-4 items-start">
          <Drop label={__t("Avatar")} hint="400×400" url={card.avatar_url} onPick={pick("avatar")} onClear={() => update({ avatar_url: "" })} uploading={busy === "avatar"} shape="square" testId="drop-avatar" />
          <div className="flex-1 min-w-0"><Drop label={showcase ? __t("Fotografía principal") : __t("Banner")} hint={showcase ? __t("Vertical 4:5 · tu foto") : "1200×400"} url={card.banner_url} onPick={pick("banner")} onClear={() => update({ banner_url: "" })} uploading={busy === "banner"} testId="drop-banner" /></div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setWiki("banner")} className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-medium border border-border hover:border-primary/50" data-testid="wikimedia-banner-btn"><BadgeCheck className="w-3.5 h-3.5 text-primary" />{__t("Foto verificada (Wikimedia Commons)")}</button>
          {card.banner_credit?.author && <span className="text-[10px] text-muted-foreground truncate" data-testid="banner-credit-label">{__t("Crédito")}: {card.banner_credit.author} · {card.banner_credit.license}</span>}
        </div>
        <WikimediaPicker open={!!wiki} onOpenChange={(o) => !o && setWiki(null)} token={token} initialQuery={card.title || ""} onPick={({ url, credit }) => { if (wiki === "gallery") update({ gallery_photos: [...(card.gallery_photos || []), url], gallery_credits: { ...(card.gallery_credits || {}), [url]: credit } }); else update({ banner_url: url, banner_credit: credit }); }} />
        {showcase && !card.banner_url && <p className="text-[11px] text-muted-foreground">{__t("Sin fotografía se muestra un fondo elegante. Nunca usamos fotos de otras personas.")}</p>}
      </Section>
      {design && (showcase || ["image", "fullimage"].includes(design.background.type)) && (
        <Section title={__t("Encuadre de la fotografía")} testId="section-framing">
          <p className="text-[11px] text-muted-foreground -mt-1">{__t("Mueve el punto de interés para que el rostro quede visible.")}</p>
          <div className="grid grid-cols-2 gap-3">
            <SliderField label={__t("Horizontal")} value={design.hero.focusX} onChange={(v) => updateDesign({ hero: { focusX: v } })} testId="focus-x" />
            <SliderField label={__t("Vertical")} value={design.hero.focusY} onChange={(v) => updateDesign({ hero: { focusY: v } })} testId="focus-y" />
          </div>
          <SliderField label={__t("Zoom")} value={design.hero.zoom} min={100} max={180} step={2} onChange={(v) => updateDesign({ hero: { zoom: v } })} testId="focus-zoom" />
        </Section>
      )}
      <Section title={__t("Bloque destacado")} defaultOpen={showcase || !!(sc.featured_title || sc.featured_image)} testId="section-featured">
        <p className="text-[11px] text-muted-foreground -mt-1">{__t("Un video, campaña o contenido con imagen, título y enlace. Si no tiene título ni imagen no se muestra.")}</p>
        <Drop label={__t("Imagen o portada")} hint={__t("16:9 recomendado")} url={sc.featured_image} onPick={pick("featured")} onClear={() => setSC("featured_image", "")} uploading={busy === "featured"} testId="drop-featured" />
        <div className="grid grid-cols-2 gap-3">
          <TextField label={__t("Título")} value={sc.featured_title} onChange={(v) => setSC("featured_title", v)} placeholder={__t("Nuevo video")} testId="input-featured-title" />
          <TextField label={__t("Enlace")} value={sc.featured_url} onChange={(v) => setSC("featured_url", v)} placeholder="https://" testId="input-featured-url" />
        </div>
      </Section>
      {isPremium && (
        <Section title={__t("Fondo premium · video propio (opcional)")} testId="section-premium-bg">
          <p className="text-[11px] text-muted-foreground -mt-1">{__t("La plantilla ya trae su animación viva. Si subes un video corto, se recorta a")} {BG_VIDEO_MAX_SECONDS} s, {__t("se comprime y se reproduce en bucle sin sonido. Si el dispositivo no lo soporta, se muestra la versión fija.")}</p>
          {!licensed ? <PremiumLock onBuy={premium?.onBuy} text={__t("El video de fondo es parte de la plantilla premium: cómprala para esta tarjeta")} testId="premium-lock-bgvideo" /> : design.background.videoUrl ? (
            <div className="flex items-center gap-3" data-testid="premium-bgvideo-current">
              <video src={design.background.videoUrl} poster={design.background.videoPoster || undefined} muted loop playsInline autoPlay className="w-24 h-16 rounded-xl object-cover border" />
              <div className="flex gap-2">
                <label className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-medium border border-border cursor-pointer hover:border-primary/50"><Upload className="w-3.5 h-3.5" />{__t("Cambiar")}<input type="file" accept="video/*" className="hidden" onChange={(e) => { uploadVideo(e.target.files?.[0], "bgvideo"); e.target.value = ""; }} data-testid="premium-bgvideo-input" /></label>
                <button type="button" onClick={() => updateDesign({ background: { videoUrl: null, videoPoster: null } })} className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-medium border border-border hover:text-destructive" data-testid="premium-bgvideo-clear"><Trash2 className="w-3.5 h-3.5" />{__t("Quitar")}</button>
              </div>
            </div>
          ) : (
            <label className="flex items-center justify-center gap-2 border-2 border-dashed border-border rounded-xl h-16 cursor-pointer hover:border-primary/60" data-testid="premium-bgvideo-drop">
              <input type="file" accept="video/*" className="hidden" onChange={(e) => { uploadVideo(e.target.files?.[0], "bgvideo"); e.target.value = ""; }} disabled={!!busy} data-testid="premium-bgvideo-input" />
              {busy === "bgvideo" ? <Loader2 className="w-4 h-4 animate-spin text-primary" /> : <Film className="w-4 h-4 text-muted-foreground" />}<span className="text-xs text-muted-foreground">{busy === "bgvideo" ? __t("Subiendo…") : `${__t("Subir video de fondo")} (≤ ${BG_VIDEO_MAX_SECONDS} s)`}</span>
            </label>
          )}
        </Section>
      )}
      <Section title={<span className="inline-flex items-center gap-1.5">{__t("Videos de la galería")} <Sparkles className="w-3.5 h-3.5 text-amber-500" /></span>} defaultOpen={isPremium || videos.length > 0} testId="section-gallery-videos">
        <p className="text-[11px] text-muted-foreground -mt-1">{__t("Función premium: hasta")} {GALLERY_VIDEO_MAX} {__t("clips de máximo")} {GALLERY_VIDEO_MAX_SECONDS} s ({GALLERY_VIDEO_TOTAL_SECONDS} s {__t("en total")}). {__t("Se comprimen a 720p y se cargan solo al llegar a la galería.")}</p>
        {!isPremium ? <p className="text-[11px] text-muted-foreground" data-testid="gallery-videos-needs-premium">{__t("Elige una plantilla premium en Diseño para habilitar videos en la galería.")}</p>
          : !licensed ? <PremiumLock onBuy={premium?.onBuy} text={__t("Los videos en la galería son parte de la plantilla premium: cómprala para esta tarjeta")} testId="premium-lock-gallery-videos" /> : (
            <div className="grid grid-cols-4 gap-2" data-testid="gallery-videos-grid">
              {videos.map((v, i) => (
                <div key={`${v.url}-${i}`} className="relative aspect-square rounded-xl overflow-hidden group bg-black/60" data-testid={`gallery-video-${i}`}>
                  {v.poster ? <img src={v.poster} alt="" className="w-full h-full object-cover" /> : <video src={v.url} muted playsInline preload="metadata" className="w-full h-full object-cover" />}
                  <span className="absolute inset-0 grid place-items-center text-white/90 pointer-events-none"><Play className="w-4 h-4" /></span>
                  <span className="absolute bottom-1 right-1 rounded-full bg-black/60 text-white text-[9px] px-1">{Math.round(v.duration || 0)} s</span>
                  <button type="button" onClick={() => update((c) => ({ ...c, gallery_videos: c.gallery_videos.filter((_, j) => j !== i) }))} className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity" data-testid={`gallery-video-remove-${i}`}><Trash2 className="w-4 h-4" /></button>
                </div>
              ))}
              {videos.length < GALLERY_VIDEO_MAX && (
                <label className="aspect-square rounded-xl border-2 border-dashed border-border flex flex-col items-center justify-center cursor-pointer hover:border-primary/60" data-testid="drop-gallery-video">
                  <input type="file" accept="video/*" className="hidden" onChange={(e) => { uploadVideo(e.target.files?.[0], "gvideo"); e.target.value = ""; }} disabled={!!busy} data-testid="drop-gallery-video-input" />
                  {busy === "gvideo" ? <Loader2 className="w-4 h-4 animate-spin text-primary" /> : <Film className="w-4 h-4 text-muted-foreground" />}<span className="text-[9px] text-muted-foreground mt-0.5">{Math.round(totalSec)}/{GALLERY_VIDEO_TOTAL_SECONDS} s</span>
                </label>
              )}
            </div>
          )}
      </Section>
      <Section title={__t("Galería")} defaultOpen={(card.gallery_photos || []).length > 0} testId="section-gallery">
        <div className="grid grid-cols-4 gap-2">
          {(card.gallery_photos || []).map((p, i) => (
            <div key={`${p}-${i}`} className="relative aspect-square rounded-xl overflow-hidden group">
              <img src={p} alt="" className="w-full h-full object-cover" />
              <button type="button" onClick={() => update((c) => ({ ...c, gallery_photos: c.gallery_photos.filter((_, j) => j !== i) }))} className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity" data-testid={`gallery-remove-${i}`}><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
          <label className="aspect-square rounded-xl border-2 border-dashed border-border flex items-center justify-center cursor-pointer hover:border-primary/60" data-testid="drop-gallery">
            <input type="file" accept="image/*" className="hidden" onChange={pick("gallery")} disabled={!!busy} data-testid="drop-gallery-input" />
            {busy === "gallery" ? <Loader2 className="w-4 h-4 animate-spin text-primary" /> : <ImagePlus className="w-4 h-4 text-muted-foreground" />}
          </label>
        </div>
      </Section>
      {editing && <ImageEditor imageUrl={editing.src} onSave={(file) => upload(file)} onCancel={() => setEditing(null)} />}
    </div>
  );
};

export default MediaPanel;
