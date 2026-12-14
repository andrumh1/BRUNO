/**
 * ScreenStudio — proyector y grabador de pantalla de B-Gamer.
 * Proyecta la pantalla (o la ventana del juego) con su sonido, sin recortar el marco (vista "contain"), graba en la mejor calidad
 * del dispositivo, guarda el video en el dispositivo o lo publica como Reel gamer (Feed de juegos) y permite salir en vivo (B-Live).
 * En PC/Mac los controles pueden ir en una ventana flotante aparte (Picture-in-Picture de documento) para no tapar el juego.
 */
import React, { useEffect, useRef, useState } from "react";
import axios from "axios";
import { MonitorUp, Circle, Square, Pause, Play, Download, Send, Radio, Mic, MicOff, PictureInPicture2, X, Loader2, Smartphone } from "lucide-react";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { captureSupport, getScreenStream, startRecording, saveToDevice, platform } from "@/lib/screenCapture";
import { uploadVideoDirect } from "@/lib/videoUpload";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export default function ScreenStudio({ token, games = [], communities = [], onLive, onPublished }) {
  const [support, setSupport] = useState(null);
  const [preview, setPreview] = useState(null);   // MediaStream proyectado (web)
  const [rec, setRec] = useState(null);           // grabación en curso
  const [paused, setPaused] = useState(false);
  const [mic, setMic] = useState(true);
  const [fps, setFps] = useState(60);
  const [secs, setSecs] = useState(0);
  const [result, setResult] = useState(null);     // { file, url, width, height, nativeUri }
  const [caption, setCaption] = useState("");
  const [gameId, setGameId] = useState("");
  const [communityId, setCommunityId] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(null);
  const videoRef = useRef(null);
  const pipRef = useRef(null);

  useEffect(() => { captureSupport().then(setSupport); }, []);
  useEffect(() => { if (videoRef.current) videoRef.current.srcObject = preview || null; }, [preview]);
  useEffect(() => {
    if (!rec || paused) return undefined;
    const t0 = Date.now() - secs * 1000;
    const iv = setInterval(() => setSecs((Date.now() - t0) / 1000), 250);
    return () => clearInterval(iv);
  }, [rec, paused]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { preview?.getTracks().forEach((t) => t.stop()); pipRef.current?.close?.(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const project = async () => {
    try {
      const s = await getScreenStream({ fps });
      s.getVideoTracks()[0]?.addEventListener("ended", () => setPreview(null));
      setPreview(s);
    } catch (e) { if (e?.name !== "NotAllowedError") brunoToast.error(__t("No se pudo proyectar la pantalla"), { description: e?.message }); }
  };
  const stopProject = () => { preview?.getTracks().forEach((t) => t.stop()); setPreview(null); };

  const record = async () => {
    try {
      setResult(null); setSecs(0); setPaused(false);
      const r = await startRecording({ fps, mic, stream: support?.native ? undefined : preview || undefined });
      if (!support?.native && !preview && r.stream) setPreview(r.stream);
      setRec(r);
    } catch (e) {
      if (e?.message !== "cancelled" && e?.name !== "NotAllowedError") brunoToast.error(__t("No se pudo empezar a grabar"), { description: e?.message });
    }
  };
  const stop = async () => {
    if (!rec) return;
    const r = rec;
    setRec(null);
    pipRef.current?.close?.();
    try {
      const out = await r.stop();
      setResult({ ...out, url: out.file ? URL.createObjectURL(out.file) : null });
      if (!preview || r.stream === preview) setPreview(null);
      if (out.nativeUri) brunoToast.success(__t("Video guardado en tu galería"), { description: "Películas/BRUNO" });
    } catch (e) { brunoToast.error(__t("No se pudo terminar la grabación"), { description: e?.message }); }
  };
  const togglePause = () => { if (!rec) return; if (paused) rec.resume(); else rec.pause(); setPaused(!paused); };

  // controles en una ventana flotante aparte (no se graban ni tapan el juego)
  const floatControls = async () => {
    if (!window.documentPictureInPicture) { brunoToast(__t("Tu navegador no permite controles flotantes; usa los de esta página.")); return; }
    const w = await window.documentPictureInPicture.requestWindow({ width: 260, height: 120 });
    pipRef.current = w;
    w.document.body.style.cssText = "margin:0;font:600 14px Inter,system-ui,sans-serif;background:#0b0f0c;color:#fff;display:flex;align-items:center;justify-content:center;gap:10px;height:100vh";
    const time = w.document.createElement("span");
    const btn = w.document.createElement("button");
    btn.textContent = "■ " + __t("Detener");
    btn.style.cssText = "background:#ef4444;color:#fff;border:0;border-radius:999px;padding:10px 16px;font:700 14px Inter,system-ui";
    btn.onclick = () => { stop(); };
    w.document.body.append("● ", time, btn);
    const started = Date.now() - secs * 1000;
    const iv = setInterval(() => { time.textContent = fmt((Date.now() - started) / 1000); }, 500);
    w.addEventListener("pagehide", () => clearInterval(iv));
  };

  const publish = async () => {
    if (!result?.file || busy) return;
    setBusy(true);
    try {
      const up = await uploadVideoDirect(result.file, { token, folder: "bruno/gamer", onProgress: setProgress });
      setProgress(null);
      const g = games.find((x) => x.id === gameId);
      await axios.post(`${API}/posts`, {
        content: caption || (g ? `${g.title} · #BGamer` : "#BGamer"), post_type: "video", visibility: "public", hashtags: ["BGamer"], area: "gamer",
        gamer_game_id: gameId || null, gamer_community_id: communityId || null,
        media: [{ type: "video", url: up.url, width: up.width || result.width || null, height: up.height || result.height || null, mp4_url: up.mp4_url || null, poster_url: up.poster_url || null, hls_url: up.hls_url || null, duration: up.duration || secs || null, original_url: up.original_url || up.url }],
      }, { headers: { Authorization: `Bearer ${token}` } });
      brunoToast.success(__t("Publicado en Reels de B-Gamer"));
      setResult(null); setCaption("");
      onPublished?.();
    } catch (e) { brunoToast.error(__t("No se pudo publicar"), { description: e?.response?.data?.detail || e?.message }); }
    finally { setBusy(false); setProgress(null); }
  };

  if (!support) return <div className="py-10 grid place-items-center"><Loader2 className="w-6 h-6 animate-spin text-emerald-400" /></div>;
  if (!support.ok) {
    return (
      <div className="rounded-3xl border border-emerald-500/30 bg-emerald-500/5 p-5 text-sm" data-testid="studio-unsupported">
        <p className="font-semibold mb-1 flex items-center gap-2"><Smartphone className="w-4 h-4 text-emerald-400" />{__t("Proyección no disponible en este navegador")}</p>
        <p className="text-muted-foreground">{support.reason === "ios" ? __t("En iPhone y iPad la grabación de pantalla funciona con la app de BRUNO (módulo nativo). Mientras tanto, graba con el control del sistema y súbelo como Reel.") : __t("Usa Chrome, Edge, Firefox o Safari en tu computador, o la app de BRUNO en Android.")}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3" data-testid="screen-studio">
      {/* vista de la proyección: el marco completo del juego, sin recortes */}
      <div className="relative rounded-3xl overflow-hidden bg-black aspect-video border border-emerald-500/30 shadow-[0_0_40px_rgba(34,197,94,.15)]">
        {preview ? <video ref={videoRef} autoPlay playsInline muted className="absolute inset-0 w-full h-full object-contain" data-testid="studio-preview" />
          : result?.url ? <video src={result.url} controls playsInline className="absolute inset-0 w-full h-full object-contain" data-testid="studio-result" />
          : <div className="absolute inset-0 grid place-items-center text-center px-6"><div><MonitorUp className="w-10 h-10 mx-auto text-emerald-400 mb-2" /><p className="text-sm text-white/80">{support.native ? __t("Graba tu pantalla del teléfono en su resolución real") : __t("Proyecta tu pantalla o la ventana de tu juego con su sonido")}</p></div></div>}
        {rec && <span className="absolute top-3 left-3 rounded-full bg-red-500 text-white text-xs font-bold px-2.5 py-1 flex items-center gap-1.5" data-testid="studio-rec"><Circle className="w-2.5 h-2.5 fill-current animate-pulse" />{paused ? __t("Pausa") : "REC"} {fmt(secs)}</span>}
        {(rec?.width || result?.width) && <span className="absolute top-3 right-3 rounded-full bg-black/60 text-white text-[11px] px-2 py-1">{(rec || result).width}×{(rec || result).height} · {fps} fps</span>}
      </div>

      {/* controles fuera del marco proyectado */}
      <div className="flex flex-wrap items-center gap-2">
        {!rec && !support.native && (preview
          ? <button type="button" onClick={stopProject} className="h-10 px-4 rounded-full bg-muted text-sm font-semibold flex items-center gap-2" data-testid="studio-stop-project"><X className="w-4 h-4" />{__t("Dejar de proyectar")}</button>
          : <button type="button" onClick={project} className="h-10 px-4 rounded-full bg-emerald-500 text-black text-sm font-bold flex items-center gap-2" data-testid="studio-project"><MonitorUp className="w-4 h-4" />{__t("Proyectar pantalla")}</button>)}
        {!rec
          ? <button type="button" onClick={record} className="h-10 px-4 rounded-full bg-red-500 text-white text-sm font-bold flex items-center gap-2" data-testid="studio-record"><Circle className="w-4 h-4 fill-current" />{__t("Grabar")}</button>
          : <>
            <button type="button" onClick={stop} className="h-10 px-4 rounded-full bg-red-500 text-white text-sm font-bold flex items-center gap-2" data-testid="studio-stop"><Square className="w-4 h-4 fill-current" />{__t("Detener")}</button>
            {!rec.native && <button type="button" onClick={togglePause} className="h-10 w-10 rounded-full bg-muted grid place-items-center" aria-label={paused ? __t("Reanudar") : __t("Pausar")}>{paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}</button>}
            {!rec.native && window.documentPictureInPicture && <button type="button" onClick={floatControls} className="h-10 px-3 rounded-full bg-muted text-sm font-semibold flex items-center gap-2"><PictureInPicture2 className="w-4 h-4" />{__t("Controles flotantes")}</button>}
          </>}
        <button type="button" onClick={() => setMic((m) => !m)} disabled={Boolean(rec)} className={`h-10 w-10 rounded-full grid place-items-center ${mic ? "bg-emerald-500/20 text-emerald-400" : "bg-muted text-muted-foreground"}`} aria-label={mic ? __t("Micrófono activado") : __t("Micrófono apagado")} title={__t("Tu voz en la grabación")}>{mic ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}</button>
        <div className="flex rounded-full bg-muted p-0.5 text-xs font-bold" role="radiogroup" aria-label="FPS">
          {[30, 60].map((f) => <button type="button" key={f} role="radio" aria-checked={fps === f} disabled={Boolean(rec)} onClick={() => setFps(f)} className={`h-9 px-3 rounded-full ${fps === f ? "bg-emerald-500 text-black" : ""}`}>{f} fps</button>)}
        </div>
        <button type="button" onClick={() => onLive?.()} className="h-10 px-4 rounded-full bg-gradient-to-r from-emerald-500 to-lime-400 text-black text-sm font-bold flex items-center gap-2 ml-auto" data-testid="studio-live"><Radio className="w-4 h-4" />{__t("En vivo con B-Live")}</button>
      </div>
      <p className="text-[11px] text-muted-foreground">
        {support.native ? __t("En Android se graba de forma nativa en la resolución real y queda en tu galería (Películas/BRUNO). El sonido sale del micrófono: tu voz y el del juego por el altavoz.")
          : platform() === "desktop" ? __t("Elige la ventana del juego o la pantalla completa y marca «Compartir audio» para incluir el sonido. BRUNO no aparece dentro de la grabación.")
          : __t("Elige qué compartir; la calidad depende de tu navegador.")}
      </p>

      {/* después de grabar: guardar o publicar como Reel gamer */}
      {result && (
        <div className="rounded-3xl border border-border/60 bg-card/60 p-4 space-y-3" data-testid="studio-after">
          <div className="flex flex-wrap gap-2">
            {result.file && !result.nativeUri && <button type="button" onClick={() => saveToDevice(result.file)} className="h-10 px-4 rounded-full bg-muted text-sm font-semibold flex items-center gap-2" data-testid="studio-save"><Download className="w-4 h-4" />{__t("Guardar en el dispositivo")}</button>}
            {result.nativeUri && <span className="h-10 px-4 rounded-full bg-emerald-500/15 text-emerald-400 text-sm font-semibold flex items-center gap-2"><Download className="w-4 h-4" />{__t("Guardado en tu galería")}</span>}
          </div>
          <input value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={300} placeholder={__t("Describe tu jugada… #BGamer")} className="w-full h-11 rounded-2xl bg-background border border-border/60 px-3 text-sm" />
          <div className="grid grid-cols-2 gap-2">
            <select value={gameId} onChange={(e) => setGameId(e.target.value)} className="h-10 rounded-xl bg-background border border-border/60 px-2 text-sm" aria-label={__t("Juego")}><option value="">{__t("Juego (opcional)")}</option>{games.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}</select>
            <select value={communityId} onChange={(e) => setCommunityId(e.target.value)} className="h-10 rounded-xl bg-background border border-border/60 px-2 text-sm" aria-label={__t("Comunidad")}><option value="">{__t("Comunidad (opcional)")}</option>{communities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          </div>
          <button type="button" onClick={publish} disabled={busy || !result.file} className="w-full h-11 rounded-full bg-emerald-500 text-black text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-60" data-testid="studio-publish">
            {busy ? <><Loader2 className="w-4 h-4 animate-spin" />{progress != null ? `${Math.round(progress)}%` : __t("Publicando…")}</> : <><Send className="w-4 h-4" />{__t("Publicar en Reels de B-Gamer")}</>}
          </button>
        </div>
      )}
    </div>
  );
}
