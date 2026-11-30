/* Contenido recibido vía Web Share Target (sw.js guarda meta + archivos en la caché "bruno-share-target"). */
const CACHE = "bruno-share-target";

export async function takeSharedContent() {
  if (typeof caches === "undefined") return null;
  try {
    const cache = await caches.open(CACHE);
    const metaRes = await cache.match("/share-target/meta");
    if (!metaRes) return null;
    const meta = await metaRes.json();
    const files = [];
    for (const f of meta.files || []) {
      const r = await cache.match(f.key);
      if (!r) continue;
      const blob = await r.blob();
      files.push(new File([blob], f.name || "compartido", { type: f.type || blob.type }));
      await cache.delete(f.key);
    }
    await cache.delete("/share-target/meta");
    if (Date.now() - (meta.at || 0) > 10 * 60 * 1000) return null;
    return { title: meta.title || "", text: meta.text || "", url: meta.url || "", files };
  } catch { return null; }
}

export const firstUrlIn = (text = "") => { const m = String(text).match(/https?:\/\/[^\s<>"']+/i); return m ? m[0].replace(/[.,;:!?)]+$/, "") : null; };
