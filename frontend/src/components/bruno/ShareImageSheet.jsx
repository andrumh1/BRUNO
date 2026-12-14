import React, { useEffect, useState } from "react";
import axios from "axios";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, ImageDown, Sparkles, Trash2, Share2, Eye, RefreshCw, AlertTriangle } from "lucide-react";
import BrunoLogo from "@/components/bruno/BrunoLogo";
import { useAuth } from "@/contexts/AuthContext";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { SHARE_FORMATS } from "@/lib/shareFormats";
// El generador de imágenes (QR, rasterizado de tarjetas) se descarga solo al compartir: no pesa en el arranque de la app
const shareLib = () => import("@/lib/cardShareImage");
import { listHistory, saveToHistory, removeFromHistory } from "@/lib/shareHistory";
import { newShareRef, withRef, NETWORK_LABELS } from "@/lib/shareStats";
import MusicPicker from "@/components/bruno/MusicPicker";
import { Music2, CalendarClock, BarChart3 } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const PRESETS = [["#FF7000", "Naranja"], ["#F9F1EA", "Crema"], ["#333333", "Gris"], ["#FFFFFF", "Blanco"], ["#1F1F1F", "Noche"], ["#0EA5E9", "Cielo"], ["#16A34A", "Bosque"], ["#DB2777", "Fresa"]];

/** Sube la imagen y la publica como historia BRUNO. */
async function publishStory(blob, { token, caption, link, music, scheduledAt }) {
  const fd = new FormData(); fd.append("file", new File([blob], "bruno-story.png", { type: "image/png" }));
  const up = await axios.post(`${API}/upload/image?folder=bruno/stories&aspect=story`, fd, { headers: { Authorization: `Bearer ${token}` } });
  const body = { media_url: up.data.url, media_type: "image", caption: (caption || "").slice(0, 200), link_url: link || null, link_text: link ? __t("Ver en BRUNO") : null, duration: music ? 15 : 7 };
  if (music) body.music = { trackId: music.track.id, title: music.track.title, artist: music.track.artist, url: music.track.url || music.track.preview_url || music.track.audio_url, volume: music.volume, start: music.start, end: music.end };
  if (scheduledAt) body.scheduled_at = new Date(scheduledAt).toISOString();
  const r = await axios.post(`${API}/stories/`, body, { headers: { Authorization: `Bearer ${token}` } });
  return r.data;
}
const localMin = () => { const d = new Date(Date.now() + 10 * 60000); d.setSeconds(0, 0); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const GENERATE_TIMEOUT_MS = 40000; // la generación nunca se queda girando: pasado este tiempo se muestra un error con reintento
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error("timeout"), { code: "timeout" })), ms))]);

/**
 * ShareImageSheet — plantilla editable + compartir, publicar como historia BRUNO e historial.
 *  render({ format, bgColor, phrase }) → Promise<{ blob, name, text, link, label }>
 */
export const CARD_SHARE_FORMATS = Object.keys(SHARE_FORMATS); // story · square · portrait · profile · landscape
const FORMAT_SHORT = { story: "9:16", square: "1:1", portrait: "4:5", profile: "Perfil", landscape: "16:9" };
const previewBox = (f) => ({ story: "w-11 h-[76px]", square: "w-14 h-14", portrait: "w-12 h-[60px]", profile: "w-14 h-14 rounded-full", landscape: "w-20 h-[45px]" }[f] || "w-14 h-14");
const previewImg = (f) => ({ story: "w-[76px] h-[135px]", square: "w-28 h-28", portrait: "w-24 h-[120px]", profile: "w-28 h-28 rounded-full", landscape: "w-40 h-[90px]" }[f] || "w-28 h-28");

export default function ShareImageSheet({ open, onClose, title = "Imagen para redes", defaultColor = "#FF7000", defaultPhrase = "", formats = ["story", "square"], render, kind = "card" }) {
  const { token } = useAuth();
  const [format, setFormat] = useState(formats[0]);
  const [bgColor, setBgColor] = useState(defaultColor);
  const [phrase, setPhrase] = useState(defaultPhrase);
  const [busy, setBusy] = useState(null);
  const [history, setHistory] = useState([]);
  const [stats, setStats] = useState(null);
  const [music, setMusic] = useState(null);
  const [musicOpen, setMusicOpen] = useState(false);
  const [schedule, setSchedule] = useState(false);
  const [when, setWhen] = useState(localMin());
  const [preview, setPreview] = useState(null); // { out, src, format, bgColor, phrase } — imagen ya generada, lista para descargar/compartir
  const [error, setError] = useState(null);
  useEffect(() => {
    if (!open) return;
    listHistory().then(setHistory);
    if (token) axios.get(`${API}/share-stats/mine`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => setStats(r.data)).catch(() => {});
  }, [open, token]);
  useEffect(() => { if (!open) { setPreview(null); setError(null); setBusy(null); } }, [open]);
  useEffect(() => () => { if (preview?.src) URL.revokeObjectURL(preview.src); }, [preview]);
  const scansFor = (id) => stats?.refs?.find((r) => r.ref === id);
  const previewStale = preview && (preview.format !== format || preview.bgColor !== bgColor || preview.phrase !== phrase.trim());

  const produce = async () => {
    if (preview && !previewStale) return preview.out;
    const ref = newShareRef();
    const out = await withTimeout(render({ format, bgColor, phrase: phrase.trim(), ref, withRef: (u) => withRef(u, ref) }), GENERATE_TIMEOUT_MS);
    if (!out?.blob) throw new Error("empty");
    setPreview((prev) => { if (prev?.src) URL.revokeObjectURL(prev.src); return { out, src: URL.createObjectURL(out.blob), format, bgColor, phrase: phrase.trim() }; });
    const item = await saveToHistory({ ...out, id: ref, kind }).catch(() => null);
    if (item) setHistory((h) => [item, ...h.filter((x) => x.id !== item.id)].slice(0, 12));
    if (token) axios.post(`${API}/share-stats/register`, { ref, kind, target_id: out.targetId || null, label: out.label || null }, { headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
    return out;
  };
  const describeError = (e) => e?.code === "timeout" || /timeout/i.test(e?.message || "") ? __t("La generación tardó demasiado. Revisa tu conexión e inténtalo de nuevo.") : (e?.response?.data?.detail || e?.message || __t("Error desconocido"));
  const doShare = async (out) => {
    const res = await (await shareLib()).shareBlob(out.blob, out.name, out.text);
    if (res === "downloaded") brunoToast.success(__t("Imagen lista"), { description: __t("Guardada para Instagram, WhatsApp o LinkedIn.") });
    else if (res === "shared") brunoToast.publish("Imagen compartida");
  };
  const doStory = async (out) => {
    if (!token) { brunoToast.error(__t("Inicia sesión para publicar historias")); return; }
    const scheduledAt = schedule ? when : null;
    if (scheduledAt && new Date(scheduledAt).getTime() < Date.now() + 60000) { brunoToast.error(__t("Elige una hora futura para programar")); throw new Error("hora"); }
    const res = await publishStory(out.blob, { token, caption: out.text, link: out.link, music, scheduledAt });
    if (res?.scheduled) brunoToast.success(__t("Historia programada"), { description: `Se publicará el ${new Date(res.scheduled_at).toLocaleString()}` });
    else brunoToast.publish("¡Historia publicada en BRUNO!", { description: music ? `Con “${music.track.title}” de fondo.` : __t("Ya la pueden ver tus seguidores.") });
  };
  const doDownload = async (out) => {
    await (await shareLib()).downloadBlob(out.blob, out.name, { title: out.label || out.text, text: out.link || out.text });
    brunoToast.success(__t("Imagen descargada"), { description: __t("Con QR, enlace corto y tu @usuario.") });
  };
  const run = async (mode) => {
    if (busy) return; setBusy(mode); setError(null);
    try {
      const out = await produce();
      if (mode === "preview") return; // solo vista previa: la imagen queda lista para descargar o compartir
      if (mode === "story") await doStory(out); else if (mode === "download") await doDownload(out); else await doShare(out);
      if (mode !== "download") onClose();
    } catch (e) {
      if (e?.message === "hora") return;
      const msg = describeError(e);
      setError({ mode, message: msg });
      brunoToast.error(__t("No se pudo generar la imagen"), { description: msg });
    } finally { setBusy(null); }
  };
  const reuse = async (item, mode) => {
    if (busy) return; setBusy(`${mode}-${item.id}`);
    try { if (mode === "story") await doStory(item); else await doShare(item); onClose(); }
    catch (e) { brunoToast.error(__t("No se pudo compartir"), { description: e?.message }); }
    finally { setBusy(null); }
  };

  return (
    <Sheet open={open} onOpenChange={(o) => { if (!o && !musicOpen) onClose(); }}>
      <SheetContent side="bottom" className="rounded-t-3xl max-h-[90vh] overflow-y-auto" data-testid="share-image-sheet">
        <SheetHeader className="text-left"><SheetTitle className="flex items-center gap-2"><BrunoLogo variant="icon" tone="orange" className="h-5" />{title}</SheetTitle></SheetHeader>
        <div className="space-y-5 pt-3" style={{ paddingBottom: "calc(var(--nav-reserve, 64px) + var(--safe-bottom) + 16px)" }}>
          {formats.length > 1 && (
            <div data-testid="share-format">
              <div className="flex gap-2 flex-wrap">
                {formats.map((f) => (
                  <button key={f} onClick={() => setFormat(f)} aria-pressed={format === f} data-testid={`share-format-${f}`}
                    className={`flex-1 min-w-[30%] rounded-2xl py-2.5 px-2 text-xs font-semibold transition ${format === f ? "bg-primary text-primary-foreground shadow-md shadow-primary/25" : "bg-muted text-muted-foreground"}`}>
                    {__t(SHARE_FORMATS[f]?.label || f)}
                  </button>
                ))}
              </div>
              {SHARE_FORMATS[format]?.hint && <p className="text-[11px] text-muted-foreground mt-1.5" data-testid="share-format-hint">{__t(SHARE_FORMATS[format].hint)}</p>}
            </div>
          )}
          <div>
            <p className="text-sm font-medium mb-2">{__t("Color de fondo")}</p>
            <div className="flex flex-wrap gap-2 items-center" data-testid="share-colors">
              {PRESETS.map(([hex, label]) => (
                <button key={hex} title={label} onClick={() => setBgColor(hex)} aria-pressed={bgColor.toUpperCase() === hex} data-testid={`share-color-${hex.slice(1).toLowerCase()}`}
                  className={`w-9 h-9 rounded-full border-2 transition-transform hover:scale-110 ${bgColor.toUpperCase() === hex ? "border-primary ring-2 ring-primary/30 scale-110" : "border-black/10"}`} style={{ backgroundColor: hex }} />
              ))}
              <label className="w-9 h-9 rounded-full border-2 border-dashed border-border grid place-items-center cursor-pointer text-[10px] font-bold text-muted-foreground" title={__t("Color personalizado")}>
                +<input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} className="sr-only" data-testid="share-color-custom" />
              </label>
            </div>
          </div>
          <div>
            <p className="text-sm font-medium mb-2">{__t("Frase")}</p>
            <Input value={phrase} onChange={(e) => setPhrase(e.target.value.slice(0, 120))} placeholder={__t("Escribe una frase para la imagen…")} data-testid="share-phrase" />
            <p className="text-[11px] text-muted-foreground mt-1">{phrase.length}/120 · vacío usa el texto original</p>
          </div>
          {error && (
            <div className="rounded-2xl border border-destructive/40 bg-destructive/5 p-3 flex items-start gap-2" role="alert" data-testid="share-error">
              <AlertTriangle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
              <div className="flex-1 text-xs"><p className="font-semibold text-destructive">{__t("No se pudo generar la imagen")}</p><p className="text-muted-foreground">{error.message}</p></div>
              <Button size="sm" variant="outline" className="rounded-full h-8 shrink-0" onClick={() => run(error.mode)} data-testid="share-retry-btn"><RefreshCw className="w-3.5 h-3.5 mr-1" />{__t("Reintentar")}</Button>
            </div>
          )}
          <div className="flex items-center gap-3">
            {preview && !previewStale ? (
              <div className="rounded-2xl border border-border/60 overflow-hidden shrink-0 bg-muted" data-testid="share-preview-ready">
                <img src={preview.src} alt={__t("Vista previa")} className={`${previewImg(format)} object-cover`} data-testid="share-preview-image" />
              </div>
            ) : (
              <div className="rounded-2xl border border-border/60 p-2 shrink-0" style={{ backgroundColor: bgColor }} data-testid="share-preview">
                <div className={`${previewBox(format)} rounded-lg bg-white/85 grid place-items-center`}>{busy ? <Loader2 className="w-5 h-5 animate-spin text-primary" /> : <BrunoLogo variant="icon" tone="orange" className="w-6" />}</div>
              </div>
            )}
            <div className="flex-1 grid gap-2">
              {(!preview || previewStale) && (
                <Button onClick={() => run("preview")} disabled={!!busy} variant="secondary" className="rounded-full h-11" data-testid="share-preview-btn">
                  {busy === "preview" ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Eye className="w-4 h-4 mr-2" />} {busy ? __t("Generando imagen…") : __t("Ver vista previa")}
                </Button>
              )}
              <Button onClick={() => run("download")} disabled={!!busy} className="rounded-full h-11 shadow-lg shadow-primary/25" data-testid="share-download-btn">
                {busy === "download" ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <ImageDown className="w-4 h-4 mr-2" />} {busy === "download" ? __t("Generando imagen…") : __t("Descargar imagen")} · {FORMAT_SHORT[format] || format}
              </Button>
              <Button onClick={() => run("share")} disabled={!!busy} variant="outline" className="rounded-full h-11" data-testid="share-generate-btn">
                {busy === "share" ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Share2 className="w-4 h-4 mr-2" />} {__t("Generar y compartir")}
              </Button>
              {format === "story" && (
                <Button onClick={() => run("story")} disabled={!!busy} variant="outline" className="rounded-full h-11 border-primary/40 text-primary hover:bg-primary/10" data-testid="share-story-btn">
                  {busy === "story" ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Sparkles className="w-4 h-4 mr-2" />} {schedule ? __t("Programar historia BRUNO") : __t("Publicar como historia BRUNO")}
                </Button>
              )}
            </div>
          </div>
          {format === "story" && (
            <div className="rounded-2xl border border-border/60 bg-card/60 p-3 space-y-3" data-testid="story-options">
              <div className="flex items-center justify-between gap-2">
                <button onClick={() => setMusicOpen(true)} className="flex items-center gap-2 text-sm font-medium" data-testid="story-music-btn">
                  <span className="w-8 h-8 rounded-full bg-primary/10 text-primary grid place-items-center"><Music2 className="w-4 h-4" /></span>
                  <span className="text-left"><span className="block">{__t("Música de fondo")}</span><span className="block text-[11px] text-muted-foreground truncate max-w-[180px]" data-testid="story-music-label">{music ? `${music.track.title}${music.track.artist ? ` · ${music.track.artist}` : ""}` : __t("Elige una canción del catálogo")}</span></span>
                </button>
                {music && <button onClick={() => setMusic(null)} className="text-[11px] text-muted-foreground underline" data-testid="story-music-remove">{__t("Quitar")}</button>}
              </div>
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
                  <span className="w-8 h-8 rounded-full bg-primary/10 text-primary grid place-items-center"><CalendarClock className="w-4 h-4" /></span>
                  <span>{__t("Programar publicación")}</span>
                </label>
                <input type="checkbox" checked={schedule} onChange={(e) => setSchedule(e.target.checked)} className="w-5 h-5 accent-[#ff7000]" data-testid="story-schedule-toggle" />
              </div>
              {schedule && <Input type="datetime-local" value={when} min={localMin()} onChange={(e) => setWhen(e.target.value)} data-testid="story-schedule-input" />}
            </div>
          )}
          {stats?.totals?.scans > 0 && (
            <div className="rounded-2xl border border-border/60 p-3" data-testid="share-stats">
              <div className="flex items-center gap-2 text-sm font-medium mb-2"><BarChart3 className="w-4 h-4 text-primary" /> {stats.totals.scans} escaneo{stats.totals.scans === 1 ? "" : "s"} {__t("de tus imágenes")}</div>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(stats.totals.networks).sort((a, b) => b[1] - a[1]).map(([n, c]) => (
                  <span key={n} className="text-[11px] px-2 py-0.5 rounded-full bg-muted text-foreground" data-testid={`share-stats-${n}`}>{NETWORK_LABELS[n] || n} · {c}</span>
                ))}
              </div>
            </div>
          )}
          <MusicPicker open={musicOpen} onClose={() => setMusicOpen(false)} onApply={setMusic} current={music} />
          {history.length > 0 && (
            <div data-testid="share-history">
              <p className="text-sm font-medium mb-2">{__t("Recientes")} <span className="text-muted-foreground font-normal text-xs">{__t("· vuelve a compartir sin regenerar")}</span></p>
              <div className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1">
                {history.map((h) => (
                  <HistoryThumb key={h.id} item={h} busy={busy} stat={scansFor(h.id)} onShare={() => reuse(h, "share")} onStory={() => reuse(h, "story")} onRemove={async () => { await removeFromHistory(h.id); setHistory((l) => l.filter((x) => x.id !== h.id)); }} />
                ))}
              </div>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function HistoryThumb({ item, busy, stat, onShare, onStory, onRemove }) {
  const top = stat?.networks ? Object.entries(stat.networks).sort((a, b) => b[1] - a[1])[0] : null;
  const [src, setSrc] = useState(null);
  useEffect(() => { const u = URL.createObjectURL(item.blob); setSrc(u); return () => URL.revokeObjectURL(u); }, [item.blob]);
  const story = item.name?.includes("story") || item.name?.startsWith("bruno-reel");
  return (
    <div className="shrink-0 w-24 flex flex-col gap-1.5" data-testid="share-history-item">
      <div className={`relative rounded-xl overflow-hidden border border-border/60 bg-muted ${story ? "h-40" : "h-24"}`}>
        {src && <img src={src} alt="" className="w-full h-full object-cover" />}
        <button onClick={onRemove} className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/50 text-white grid place-items-center" aria-label={__t("Quitar")} data-testid="share-history-remove"><Trash2 className="w-3 h-3" /></button>
        <span className="absolute bottom-1 left-1 right-1 rounded-full bg-black/55 text-white text-[9px] font-semibold px-1.5 py-0.5 truncate" data-testid="share-history-scans">{stat?.scans || 0} escaneo{(stat?.scans || 0) === 1 ? "" : "s"}{top ? ` · ${NETWORK_LABELS[top[0]] || top[0]}` : ""}</span>
      </div>
      <div className="flex gap-1">
        <button onClick={onShare} disabled={!!busy} className="flex-1 h-7 rounded-full bg-primary text-primary-foreground grid place-items-center" title={__t("Compartir")} data-testid="share-history-share">{busy === `share-${item.id}` ? <Loader2 className="w-3 h-3 animate-spin" /> : <Share2 className="w-3 h-3" />}</button>
        {story && <button onClick={onStory} disabled={!!busy} className="flex-1 h-7 rounded-full bg-muted text-primary grid place-items-center" title={__t("Publicar como historia")} data-testid="share-history-story">{busy === `story-${item.id}` ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}</button>}
      </div>
    </div>
  );
}
