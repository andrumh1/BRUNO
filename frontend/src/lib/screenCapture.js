/**
 * B-Gamer · proyector y grabador de pantalla.
 *  - App Android (Capacitor): plugin nativo BrunoScreenCapture (MediaProjection) → resolución real del teléfono, hasta 60 fps,
 *    se guarda en la galería (Películas/BRUNO).
 *  - Web en PC/Mac (Chrome, Edge, Firefox, Safari): getDisplayMedia + MediaRecorder con el mejor códec disponible
 *    (MP4/H.264 si el navegador lo graba; si no, WebM VP9/Opus) y una tasa de bits acorde a la resolución.
 *  - iPhone/iPad: Safari en iOS no permite capturar la pantalla desde la web; hace falta el módulo nativo (ReplayKit).
 * La captura excluye la pestaña de BRUNO (selfBrowserSurface: "exclude") para no meter los controles dentro del video.
 */
import { Capacitor, registerPlugin } from "@capacitor/core";

const isNative = () => { try { return Capacitor.isNativePlatform(); } catch { return false; } };
const NativeCapture = isNative() ? registerPlugin("BrunoScreenCapture") : null;

export const platform = () => (isNative() ? Capacitor.getPlatform() : /iphone|ipad|ipod/i.test(navigator.userAgent) ? "ios-web" : /android/i.test(navigator.userAgent) ? "android-web" : "desktop");

/** ¿Se puede grabar/proyectar en este dispositivo? */
export async function captureSupport() {
  if (NativeCapture) {
    try { const r = await NativeCapture.isAvailable(); return { ok: Boolean(r?.available), native: true, internalAudio: Boolean(r?.internalAudio) }; } catch { return { ok: Capacitor.getPlatform() === "android", native: true, internalAudio: false }; }
  }
  const ok = Boolean(navigator.mediaDevices?.getDisplayMedia) && typeof window.MediaRecorder !== "undefined";
  return { ok, native: false, internalAudio: ok, reason: ok ? null : platform() === "ios-web" ? "ios" : "browser" };
}

/** Mejor formato de grabación del navegador (calidad primero). */
export function bestMime() {
  const list = [
    "video/mp4;codecs=avc1.640033,mp4a.40.2", "video/mp4;codecs=avc1.4D401F,mp4a.40.2", "video/mp4",
    "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm",
  ];
  return list.find((m) => window.MediaRecorder?.isTypeSupported?.(m)) || "";
}

/** Tasa de bits por resolución y cuadros (≈ 0.12 bits por píxel por cuadro, entre 6 y 40 Mbps). */
export function bitrateFor(w, h, fps) { return Math.round(Math.min(40e6, Math.max(6e6, w * h * fps * 0.12))); }

/** Pide la pantalla (o una ventana / pestaña del juego) con su sonido, a 60 fps cuando el equipo lo permite. */
export async function getScreenStream({ fps = 60, audio = true } = {}) {
  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: { frameRate: { ideal: fps, max: fps }, width: { ideal: 2560 }, height: { ideal: 1440 }, cursor: "always" },
    audio: audio ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false, sampleRate: 48000 } : false,
    selfBrowserSurface: "exclude", surfaceSwitching: "include", systemAudio: "include", preferCurrentTab: false, monitorTypeSurfaces: "include",
  });
  const v = stream.getVideoTracks()[0];
  if (v) v.contentHint = "motion"; // prioriza fluidez (videojuegos) sobre nitidez de texto
  return stream;
}

/** Mezcla el sonido del juego con el micrófono (opcional) en una sola pista. */
async function withMic(screen, mic) {
  if (!mic) return { stream: screen, cleanup: () => {} };
  let micStream = null;
  try { micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch { return { stream: screen, cleanup: () => {} }; }
  const ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 48000 });
  const dest = ctx.createMediaStreamDestination();
  if (screen.getAudioTracks().length) ctx.createMediaStreamSource(new MediaStream(screen.getAudioTracks())).connect(dest);
  ctx.createMediaStreamSource(micStream).connect(dest);
  const out = new MediaStream([...screen.getVideoTracks(), ...dest.stream.getAudioTracks()]);
  return { stream: out, cleanup: () => { micStream.getTracks().forEach((t) => t.stop()); ctx.close().catch(() => {}); } };
}

/**
 * Empieza a grabar. Devuelve { stop(): Promise<{ blob?, file?, mime, width, height, nativePath?, nativeUri? }>, pause(), resume(), stream }.
 * En la app Android graba de forma nativa (sin pasar por el navegador) para no perder cuadros.
 */
export async function startRecording({ fps = 60, mic = true, stream: given } = {}) {
  if (NativeCapture && !given) {
    const info = await NativeCapture.start({ fps, mic });
    return {
      native: true, stream: null, info,
      pause: () => {}, resume: () => {},
      async stop() {
        const r = await NativeCapture.stop();
        let file = null;
        try { const res = await fetch(Capacitor.convertFileSrc(r.path)); const blob = await res.blob(); file = new File([blob], `bgamer-${Date.now()}.mp4`, { type: "video/mp4" }); } catch { /* el archivo sigue en la galería */ }
        return { file, mime: "video/mp4", width: r.width, height: r.height, nativePath: r.path, nativeUri: r.uri };
      },
    };
  }
  const screen = given || await getScreenStream({ fps });
  const { stream, cleanup } = await withMic(screen, mic);
  const s = screen.getVideoTracks()[0]?.getSettings?.() || {};
  const width = s.width || 1920;
  const height = s.height || 1080;
  const mime = bestMime();
  const rec = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: bitrateFor(width, height, s.frameRate || fps), audioBitsPerSecond: 192000 });
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
  rec.start(1000);
  let stopped = false;
  const done = new Promise((resolve) => { rec.onstop = () => resolve(); });
  // si la persona deja de compartir desde el navegador, se cierra la grabación
  screen.getVideoTracks()[0]?.addEventListener("ended", () => { if (!stopped && rec.state !== "inactive") rec.stop(); });
  return {
    native: false, stream: screen, mime, width, height,
    pause: () => rec.state === "recording" && rec.pause(),
    resume: () => rec.state === "paused" && rec.resume(),
    get state() { return rec.state; },
    async stop() {
      stopped = true;
      if (rec.state !== "inactive") rec.stop();
      await done;
      cleanup();
      if (!given) screen.getTracks().forEach((t) => t.stop());
      const type = (mime || "video/webm").split(";")[0];
      const blob = new Blob(chunks, { type });
      const ext = type.includes("mp4") ? "mp4" : "webm";
      return { blob, file: new File([blob], `bgamer-${Date.now()}.${ext}`, { type }), mime: type, width, height };
    },
  };
}

/** Guarda el video en el dispositivo (en la app ya quedó en la galería; en la web se descarga). */
export function saveToDevice(file) {
  if (!file) return;
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
