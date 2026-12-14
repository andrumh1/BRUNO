/* Cámara BRUNO (filtros, efectos de cara, fondos, marcos, stickers, Boomerang, TEXTO, Diseño y B-Live).
   El motor vive en public/bruno-camera/bc.js y se descarga la primera vez que se abre: no pesa en el arranque.
   Los modelos de cara y fondo (MediaPipe) están en public/bruno-camera/mediapipe y solo se cargan al elegir un efecto que los usa.
   Este componente es la única puerta: Reels, Historias, chat HIVE, foto de perfil/B-Card y B-Live lo usan. */
import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import MusicPicker from "@/components/bruno/MusicPicker";

const BASE = `${process.env.PUBLIC_URL || ""}/bruno-camera`;
const VERSION = "2026-12-12";
// Los binarios sin SIMD (teléfonos viejos) no van en la app: si el teléfono los pide, se traen del CDN oficial de MediaPipe.
const CDN = { face_mesh: "https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh@0.4.1633559619/", selfie_segmentation: "https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation@0.1.1675465747/" };

let loading = null;
export function loadBrunoCamera() {
  if (typeof window === "undefined") return Promise.reject(new Error("no-window"));
  if (window.BrunoCam?.createBrunoCamera) return Promise.resolve(window.BrunoCam);
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = `${BASE}/bc.js?v=${VERSION}`;
      s.async = true;
      s.onload = () => (window.BrunoCam?.createBrunoCamera ? resolve(window.BrunoCam) : reject(new Error("bruno-camera-missing")));
      s.onerror = () => { loading = null; reject(new Error("bruno-camera-load")); };
      document.head.appendChild(s);
    });
  }
  return loading;
}

/** ¿Puede este dispositivo usar la cámara nueva? (necesita WebGL para los filtros) */
export function brunoCameraSupported() {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl") || c.getContext("experimental-webgl")); } catch { return false; }
}

// Solo en la demo publicada: los modelos (.data/.binarypb/.tflite) van en base64 dentro de mp-data.js porque ese hosting no sirve esas extensiones.
const DEMO = process.env.REACT_APP_DEMO === "1";
const demoBlobs = {};
const demoLocate = (file) => {
  const b64 = (window.__MP_FILES || {})[file];
  if (b64 == null) return null;
  if (!demoBlobs[file]) { const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); demoBlobs[file] = URL.createObjectURL(new Blob([u])); }
  return demoBlobs[file];
};
let demoData = null;
const loadDemoData = () => demoData || (demoData = new Promise((resolve) => { const s = document.createElement("script"); s.src = `${BASE}/mp-data.js?v=${VERSION}`; s.async = true; s.onload = resolve; s.onerror = resolve; document.head.appendChild(s); }));

const locate = (file, base) => {
  if (DEMO) { const d = demoLocate(file); if (d) return d; }
  if (/_wasm_bin\.(js|wasm|data)$/.test(file) && !/simd/.test(file)) {
    const pkg = base.includes("selfie_segmentation") ? "selfie_segmentation" : "face_mesh";
    return CDN[pkg] + file;
  }
  return null; // el resto sale de la carpeta local
};

const extFor = (type, mime = "") => (type === "photo" ? "jpg" : mime.includes("mp4") ? "mp4" : "webm");

/**
 * Props:
 *  mode: "story" | "reel" | "chat" | "bcard" | "live"
 *  startWith: "gallery" | "camera"
 *  onCapture(file: File, meta) — misma firma que la cámara anterior (meta.type "photo" | "video", meta.music, meta.effect…)
 *  onPickMultiple(files: File[], meta) — selección múltiple de la galería
 *  onClose()
 *  onFail(error) — si el motor no carga (sin WebGL, sin red): el que llama usa su cámara de respaldo
 *  live: { onLiveStart(stream, api), onLiveEnd(), onCloseRequest() } — solo B-Live
 *  hidden — oculta la interfaz sin apagar la cámara (B-Live sigue transmitiendo)
 *  apiRef — recibe { startLive, endLive, isLive, getLiveStream, openCamera, openGallery }
 */
export default function BrunoCamera({ mode = "story", startWith, onCapture, onPickMultiple, onClose, onFail, live, hidden = false, apiRef, zIndex = 10000 }) {
  const { user } = useAuth() || {};
  const { language } = useLanguage();
  const hostRef = useRef(null);
  const camRef = useRef(null);
  const cbRef = useRef({});
  cbRef.current = { onCapture, onPickMultiple, onClose, onFail, live };
  const [musicOpen, setMusicOpen] = useState(false);
  const musicResolve = useRef(null);
  const musicRef = useRef(null); // última canción elegida en MusicPicker (con volumen y recorte)

  useEffect(() => {
    let cancelled = false;
    const host = hostRef.current;
    if (!brunoCameraSupported()) { cbRef.current.onFail?.(new Error("no-webgl")); return undefined; }
    Promise.all([loadBrunoCamera(), DEMO ? loadDemoData() : null]).then(([BC]) => {
      if (cancelled || !host) return;
      const lang = ["es", "en", "pt", "gn"].includes(language) ? language : "es";
      const name = user?.name || user?.username || "";
      const handle = user?.username ? `@${user.username}` : "";
      try {
        camRef.current = BC.createBrunoCamera(host, {
          mode, lang, inline: false,
          startWith: startWith || (mode === "live" || mode === "bcard" ? "camera" : "gallery"),
          mediapipeBase: `${BASE}/mediapipe`, mediapipeLocate: locate,
          autoPicker: false, allowSave: mode !== "live",
          info: { name, handle, place: user?.city || user?.location || "" },
          assets: {},
          // Música: la biblioteca de BRUNO (la misma de Reels). El motor la suena en vivo y la mezcla en el video.
          pickSound: () => new Promise((resolve) => { musicResolve.current = resolve; setMusicOpen(true); }),
          onCapture: (res) => {
            if (!res) return;
            if (res.type === "multi") {
              const files = (res.items || []).map((it) => it.file).filter(Boolean);
              if (cbRef.current.onPickMultiple) cbRef.current.onPickMultiple(files, res.meta || {});
              else if (files[0]) cbRef.current.onCapture?.(files[0], { type: (files[0].type || "").startsWith("video") ? "video" : "photo", ...(res.meta || {}) });
              return;
            }
            const type = res.type === "photo" ? "photo" : "video";
            const mime = res.mime || (type === "photo" ? "image/jpeg" : "video/webm");
            const file = new File([res.blob], `bruno_${Date.now()}.${extFor(type, mime)}`, { type: mime, lastModified: Date.now() });
            const m = musicRef.current;
            cbRef.current.onCapture?.(file, {
              ...(res.meta || {}), type, width: res.width, height: res.height, duration: res.duration,
              filterId: res.meta?.filter, aspectRatio: res.width && res.height ? `${res.width}:${res.height}` : undefined,
              music: m?.track ? { trackId: m.track.id, title: m.track.title, url: m.track.url, volume: m.volume, start: m.start, end: m.end } : null,
              camera: "bruno-v2",
            });
          },
          onClose: () => cbRef.current.onClose?.(),
          onCloseRequest: live?.onCloseRequest ? () => cbRef.current.live?.onCloseRequest?.() : undefined,
          onLiveStart: live ? (stream, api) => cbRef.current.live?.onLiveStart?.(stream, api) : undefined,
          onLiveEnd: live ? () => cbRef.current.live?.onLiveEnd?.() : undefined,
          onError: () => {},
        });
        if (apiRef) apiRef.current = camRef.current;
      } catch (e) { cbRef.current.onFail?.(e); }
    }).catch((e) => { if (!cancelled) cbRef.current.onFail?.(e); });
    return () => {
      cancelled = true;
      try { camRef.current?.destroy(); } catch { /* ignore */ }
      camRef.current = null;
      if (apiRef) apiRef.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const applyMusic = (sel) => {
    musicRef.current = sel || null;
    setMusicOpen(false);
    const r = musicResolve.current; musicResolve.current = null;
    r?.(sel?.track ? { title: sel.track.title, url: sel.track.url } : null);
  };

  return createPortal(
    <>
      <div ref={hostRef} data-testid={`bruno-camera-${mode}`} style={{ position: "fixed", inset: 0, zIndex, visibility: hidden ? "hidden" : "visible", pointerEvents: hidden ? "none" : "auto" }} />
      {musicOpen && (
        <div style={{ position: "fixed", inset: 0, zIndex: zIndex + 2 }}>
          <MusicPicker open current={musicRef.current} onClose={() => applyMusic(musicRef.current)} onApply={applyMusic} />
        </div>
      )}
    </>,
    document.body
  );
}
