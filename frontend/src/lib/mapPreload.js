/* Precarga del B-Map: deja descargado el código del mapa (MapLibre) y, en la app real, abierta la conexión
 * con el servidor de teselas, para que al tocar «Mapa» se abra al instante. Se llama en reposo tras arrancar
 * y al empezar a tocar el botón del mapa. Es idempotente. */
let started = false;
const TILES = "https://tiles.openfreemap.org";

export function preloadMap() {
  if (started) return Promise.resolve();
  started = true;
  import("@/pages/MapPage").catch(() => { started = false; });
  if (process.env.REACT_APP_DEMO === "1" && process.env.REACT_APP_DEMO_LIVE !== "1") {
    [["demo/tiles.js", "__BRUNO_TILES"], ["demo/glyphs.js", "__BRUNO_GLYPHS"]].forEach(([src, key]) => { // demo: teselas listas en memoria
      if (window[key] || document.querySelector(`script[data-preload="${key}"]`)) return;
      const el = document.createElement("script"); el.src = src; el.async = true; el.dataset.preload = key; document.head.appendChild(el);
    });
    return Promise.resolve();
  }
  try {
    const pc = document.createElement("link"); pc.rel = "preconnect"; pc.href = TILES; pc.crossOrigin = "anonymous"; document.head.appendChild(pc);
    fetch(`${TILES}/planet`, { mode: "cors", credentials: "omit" }).catch(() => {}); // TileJSON en caché HTTP
  } catch { /* ignore */ }
  return Promise.resolve();
}

export function preloadMapWhenIdle(delay = 2500) {
  const go = () => (window.requestIdleCallback ? window.requestIdleCallback(preloadMap, { timeout: 4000 }) : preloadMap());
  setTimeout(go, delay);
}
