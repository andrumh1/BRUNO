/* Captura nativa (Capacitor) con fallback web. Solo activa en Android/iOS. */
import { Capacitor } from "@capacitor/core";

const PREF_KEY = "bruno_cam_native";

export const isNativePlatform = () => Capacitor.isNativePlatform() || window.__brunoForceNative === true;

export const nativeCaptureEnabled = () => {
  if (!isNativePlatform()) return false;
  try { return localStorage.getItem(PREF_KEY) !== "0"; } catch { return true; }
};

export const setNativeCaptureEnabled = (on) => {
  try { localStorage.setItem(PREF_KEY, on ? "1" : "0"); } catch {}
};

export class CaptureCancelled extends Error {
  constructor() { super("cancelled"); this.cancelled = true; }
}

const isCancel = (e) => /cancel|No image picked|User denied|dismiss/i.test(String(e?.message || e || ""));

export async function captureNativePhoto(facing = "environment") {
  const { Camera, CameraResultType, CameraSource, CameraDirection } = await import("@capacitor/camera");
  let photo;
  try {
    photo = await Camera.getPhoto({
      source: CameraSource.Camera,
      resultType: CameraResultType.Uri,
      quality: 90,
      correctOrientation: true,
      saveToGallery: false,
      direction: facing === "user" ? CameraDirection.Front : CameraDirection.Rear,
    });
  } catch (e) {
    if (isCancel(e)) throw new CaptureCancelled();
    throw e;
  }
  const uri = photo.webPath || (photo.path ? Capacitor.convertFileSrc(photo.path) : null);
  if (!uri) throw new Error("La cámara no devolvió ningún archivo");
  const res = await fetch(uri);
  if (!res.ok) throw new Error(`No se pudo leer la foto (${res.status})`);
  const blob = await res.blob();
  return new File([blob], `photo-${Date.now()}.jpg`, { type: blob.type || "image/jpeg" });
}

/* Graba video con la app de cámara del sistema (input capture → Android/iOS abren la cámara nativa). */
export function captureNativeVideo(facing = "environment") {
  return new Promise((resolve, reject) => {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = "video/*";
    inp.setAttribute("capture", facing === "user" ? "user" : "environment");
    inp.style.display = "none";
    let settled = false;
    const finish = (fn) => { if (settled) return; settled = true; inp.remove(); window.removeEventListener("focus", onFocus); fn(); };
    const onFocus = () => setTimeout(() => { if (!inp.files?.length) finish(() => reject(new CaptureCancelled())); }, 1200);
    inp.onchange = () => {
      const f = inp.files?.[0];
      finish(() => (f ? resolve(f) : reject(new CaptureCancelled())));
    };
    inp.addEventListener("cancel", () => finish(() => reject(new CaptureCancelled())));
    document.body.appendChild(inp);
    window.addEventListener("focus", onFocus);
    inp.click();
  });
}
