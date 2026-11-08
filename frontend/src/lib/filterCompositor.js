/* Compositor en tiempo real: dibuja video + filtro CSS + overlay AR en un canvas y lo expone como MediaStream para grabar. */
export const canComposite = () => {
  if (typeof document === "undefined") return false;
  const c = document.createElement("canvas");
  return typeof c.captureStream === "function" && !!c.getContext("2d");
};

export function startCompositor({ video, overlay, filter = "", mirror = false, fps = 30 }) {
  const canvas = document.createElement("canvas");
  const w = video.videoWidth || 720;
  const h = video.videoHeight || 1280;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  const filterSupported = "filter" in ctx;
  let currentFilter = filter;
  let raf = 0;
  let last = 0;
  const frameMs = 1000 / fps;

  const draw = (ts) => {
    raf = requestAnimationFrame(draw);
    if (ts - last < frameMs) return;
    last = ts;
    if (video.readyState < 2) return;
    ctx.save();
    if (mirror) { ctx.translate(w, 0); ctx.scale(-1, 1); }
    if (filterSupported) ctx.filter = currentFilter || "none";
    ctx.drawImage(video, 0, 0, w, h);
    if (filterSupported) ctx.filter = "none";
    if (overlay && overlay.width && overlay.height) ctx.drawImage(overlay, 0, 0, w, h);
    ctx.restore();
  };
  raf = requestAnimationFrame(draw);

  const stream = canvas.captureStream(fps);
  return {
    stream,
    canvas,
    filterSupported,
    setFilter: (f) => { currentFilter = f || ""; },
    stop: () => { cancelAnimationFrame(raf); stream.getTracks().forEach((t) => t.stop()); },
  };
}
