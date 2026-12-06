import React from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { toCanvas } from "html-to-image";
import CardRenderer from "@/components/cards/CardRenderer";

const IMG_WAIT_MS = 4000, RENDER_MS = 15000, RENDER_NOFONTS_MS = 10000;
const withTimeout = (p, ms, label) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(`${label || "render"} timeout`)), ms))]);

/* Espera las imágenes del host, pero nunca para siempre: las lazy se fuerzan a cargar (fuera de pantalla nunca cargarían) y hay tope de tiempo. */
const settled = (host) => withTimeout(Promise.all([...host.querySelectorAll("img")].map((im) => {
  if (im.loading === "lazy") im.loading = "eager";
  if (im.complete) return null;
  return new Promise((r) => { im.onload = im.onerror = r; });
})), IMG_WAIT_MS, "images").catch(() => null);

// Rasteriza la tarjeta REAL (CardRenderer) fuera de pantalla → canvas. WYSIWYG para imágenes de redes.
// Con tope de tiempo en cada paso y reintento sin fuentes incrustadas: si algo se cuelga, rechaza (quien llama dibuja el respaldo) en vez de girar para siempre.
export async function rasterizeCard(card, design, { width = 900, pixelRatio = 1 } = {}) {
  const host = document.createElement("div");
  Object.assign(host.style, { position: "fixed", left: "-20000px", top: "0", width: `${width}px`, pointerEvents: "none", zIndex: "-1" });
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    // MemoryRouter: los bloques de la tarjeta usan <Link>; fuera de un Router romperían el render offscreen
    await new Promise((r) => { root.render(<MemoryRouter><CardRenderer data={card} design={design} cardId={card?.id} seal={false} /></MemoryRouter>); requestAnimationFrame(() => requestAnimationFrame(r)); });
    await Promise.all([withTimeout(document.fonts?.ready || Promise.resolve(), 3000, "fonts").catch(() => null), settled(host)]);
    // bloques que cargan datos (Antesala, subtarjetas): espera a que dejen de girar, con tope, y vuelve a esperar sus imágenes
    for (let i = 0; i < 12 && host.querySelector(".animate-spin"); i++) await new Promise((r) => setTimeout(r, 250));
    await settled(host);
    host.querySelectorAll("video").forEach((v) => { try { v.pause(); } catch { /* nada */ } });
    const node = host.firstElementChild;
    const opts = { pixelRatio, cacheBust: true, width, height: node.offsetHeight, style: { animation: "none" }, imagePlaceholder: "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" };
    try {
      return await withTimeout(toCanvas(node, opts), RENDER_MS, "html-to-image");
    } catch (e) {
      // fuentes externas o recursos lentos: segundo intento sin incrustar fuentes (texto con tipografía del sistema, pero la imagen sale)
      return await withTimeout(toCanvas(node, { ...opts, skipFonts: true }), RENDER_NOFONTS_MS, "html-to-image (sin fuentes)");
    }
  } finally {
    root.unmount(); host.remove();
  }
}
