/* Compartir HACIA BRUNO desde otras apps (Capacitor iOS/Android): fotos, videos, enlaces y texto → compositor.
 *  Android: @capgo/capacitor-share-target (intent-filters SEND / SEND_MULTIPLE en AndroidManifest.xml).
 *  iOS:     plugin local BrunoShareTarget (ios/App/App/BrunoShareTargetPlugin.swift) que lee lo que la Share Extension
 *           (ios/App/ShareExtension) dejó en el App Group «group.com.brunocard.app».
 *  En web no hace nada (ahí funciona el Web Share Target del service worker). */
import { Capacitor, registerPlugin } from "@capacitor/core";
import { CapacitorShareTarget } from "@capgo/capacitor-share-target";
import { setNativeShared, firstUrlIn } from "@/lib/shareTarget";

const BrunoShareTarget = registerPlugin("BrunoShareTarget");

const toSrc = (uri = "") => {
  if (/^(https?|capacitor|data):/i.test(uri)) return uri;
  const normalized = uri.startsWith("/") ? `file://${uri}` : uri;
  return Capacitor.convertFileSrc(normalized);
};

async function toFiles(list = []) {
  const out = [];
  for (const f of list) {
    try {
      const blob = await fetch(toSrc(f.uri)).then((r) => (r.ok ? r.blob() : null));
      if (!blob) continue;
      const type = f.mimeType && f.mimeType !== "application/octet-stream" ? f.mimeType : blob.type;
      out.push(new File([blob], f.name || `compartido-${Date.now()}`, { type: type || blob.type }));
    } catch { /* archivo inaccesible: se omite y el resto sigue */ }
  }
  return out;
}

/** Devuelve una función de limpieza. `go(path)` navega dentro de la SPA. */
export function initNativeShareTarget(go) {
  if (!Capacitor.isNativePlatform()) return null;
  const plugin = Capacitor.getPlatform() === "ios" ? BrunoShareTarget : CapacitorShareTarget;
  let busy = false;
  const handle = async (ev) => {
    if (busy) return; busy = true;
    try {
      const texts = (ev?.texts || []).filter(Boolean);
      const files = await toFiles(ev?.files || []);
      const text = texts.join("\n");
      if (!files.length && !text && !ev?.title) return;
      setNativeShared({ title: ev?.title || "", text, url: firstUrlIn(text) || "", files });
      go("/compose?shared=1");
    } finally { busy = false; }
  };
  const sub = plugin.addListener("shareReceived", handle);
  if (Capacitor.getPlatform() === "ios") BrunoShareTarget.check?.().catch(() => {});
  return () => { Promise.resolve(sub).then((h) => h?.remove?.()).catch(() => {}); };
}
