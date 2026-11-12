/* Editor de foto (perfil): recorte circular/cuadrado con arrastre, zoom (pellizco, rueda, slider), rotación 90° y orientación EXIF.
   Mismo comportamiento en táctil y escritorio; exporta JPEG cuadrado listo para subir. */
import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Minus, Plus, RotateCw, RefreshCcw, Check, X, Loader2 } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";

const MIN_ZOOM = 1, MAX_ZOOM = 5;

async function decode(file) {
  // createImageBitmap aplica la orientación EXIF; si no está disponible (o falla: HEIC en Chrome) probamos con <img>
  try {
    if (window.createImageBitmap) return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch (_) { /* fallback */ }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("decode")); };
    img.src = url;
  });
}

export default function PhotoEditor({ file, onDone, onCancel, shape = "circle", outputSize = 640, title }) {
  const [img, setImg] = useState(null);
  const [error, setError] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [rot, setRot] = useState(0);        // 0 | 90 | 180 | 270
  const [pos, setPos] = useState({ x: 0, y: 0 }); // desplazamiento en px de la vista
  const [busy, setBusy] = useState(false);
  const [box, setBox] = useState(320);
  const canvasRef = useRef(null);
  const pointers = useRef(new Map());
  const gesture = useRef(null);

  useEffect(() => {
    let alive = true;
    setImg(null); setError(false); setZoom(1); setRot(0); setPos({ x: 0, y: 0 });
    if (!file) return undefined;
    decode(file).then((b) => { if (alive) setImg(b); }).catch(() => alive && setError(true));
    return () => { alive = false; };
  }, [file]);

  // Oculta burbujas y barra inferior mientras el editor está abierto (mismo mecanismo que el teclado)
  useEffect(() => {
    if (!file) return undefined;
    const prev = document.documentElement.dataset.overlay;
    document.documentElement.dataset.overlay = "open";
    return () => { if (prev) document.documentElement.dataset.overlay = prev; else delete document.documentElement.dataset.overlay; };
  }, [file]);

  const [wide, setWide] = useState(false); // apaisado: controles a la derecha del lienzo
  useEffect(() => {
    const fit = () => {
      const landscape = window.innerWidth > window.innerHeight && window.innerHeight < 600;
      setWide(landscape);
      setBox(landscape ? Math.min(360, window.innerHeight - 88, window.innerWidth - 320) : Math.min(360, window.innerWidth - 32, window.innerHeight - 300));
    };
    fit(); window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  // Dimensiones de la imagen ya rotada
  const iw = img ? (rot % 180 ? img.height : img.width) : 1;
  const ih = img ? (rot % 180 ? img.width : img.height) : 1;
  const base = Math.max(box / iw, box / ih); // escala mínima que cubre el recorte
  const scale = base * zoom;

  const clamp = (p, z = zoom) => {
    const s = base * z;
    const maxX = Math.max(0, (iw * s - box) / 2), maxY = Math.max(0, (ih * s - box) / 2);
    return { x: Math.min(maxX, Math.max(-maxX, p.x)), y: Math.min(maxY, Math.max(-maxY, p.y)) };
  };
  const setZoomAt = (z, cx = 0, cy = 0) => {
    const nz = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
    const k = nz / zoom;
    setPos((p) => clamp({ x: cx - (cx - p.x) * k, y: cy - (cy - p.y) * k }, nz));
    setZoom(nz);
  };

  // Dibujo de la vista previa
  useEffect(() => {
    const c = canvasRef.current; if (!c || !img) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = box * dpr; c.height = box * dpr;
    const ctx = c.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, box, box);
    ctx.fillStyle = "#111"; ctx.fillRect(0, 0, box, box);
    ctx.save();
    ctx.translate(box / 2 + pos.x, box / 2 + pos.y);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.scale(scale, scale);
    ctx.drawImage(img, -img.width / 2, -img.height / 2);
    ctx.restore();
  }, [img, box, pos, rot, scale]);

  // Gestos: arrastre con 1 puntero, pellizco con 2 (táctil y ratón por igual)
  const local = (e) => { const r = canvasRef.current.getBoundingClientRect(); return { x: e.clientX - r.left - box / 2, y: e.clientY - r.top - box / 2 }; };
  const onPointerDown = (e) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, local(e));
    const pts = [...pointers.current.values()];
    gesture.current = pts.length === 2
      ? { dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), zoom, mid: { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 }, pos }
      : { start: pts[0], pos };
  };
  const onPointerMove = (e) => {
    if (!pointers.current.has(e.pointerId) || !gesture.current) return;
    pointers.current.set(e.pointerId, local(e));
    const pts = [...pointers.current.values()];
    const g = gesture.current;
    if (pts.length >= 2 && g.dist) {
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const nz = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, g.zoom * (d / g.dist)));
      const k = nz / g.zoom;
      setZoom(nz);
      setPos(clamp({ x: g.mid.x - (g.mid.x - g.pos.x) * k, y: g.mid.y - (g.mid.y - g.pos.y) * k }, nz));
    } else if (g.start) {
      setPos(clamp({ x: g.pos.x + pts[0].x - g.start.x, y: g.pos.y + pts[0].y - g.start.y }));
    }
  };
  const onPointerUp = (e) => {
    pointers.current.delete(e.pointerId);
    const pts = [...pointers.current.values()];
    gesture.current = pts.length === 1 ? { start: pts[0], pos } : null;
  };
  // Rueda (escritorio): listener nativo no pasivo para poder evitar el scroll de la página
  const zoomRef = useRef(zoom); zoomRef.current = zoom;
  useEffect(() => {
    const c = canvasRef.current; if (!c || !img) return undefined;
    const onWheel = (e) => { e.preventDefault(); const p = local(e); setZoomAt(zoomRef.current * (e.deltaY < 0 ? 1.08 : 0.92), p.x, p.y); };
    c.addEventListener("wheel", onWheel, { passive: false });
    return () => c.removeEventListener("wheel", onWheel);
  }); // eslint-disable-line react-hooks/exhaustive-deps
  const onKey = (e) => {
    const step = 10;
    if (e.key === "ArrowLeft") setPos((p) => clamp({ ...p, x: p.x + step }));
    else if (e.key === "ArrowRight") setPos((p) => clamp({ ...p, x: p.x - step }));
    else if (e.key === "ArrowUp") setPos((p) => clamp({ ...p, y: p.y + step }));
    else if (e.key === "ArrowDown") setPos((p) => clamp({ ...p, y: p.y - step }));
    else if (e.key === "+" || e.key === "=") setZoomAt(zoom * 1.1);
    else if (e.key === "-") setZoomAt(zoom / 1.1);
    else return;
    e.preventDefault();
  };

  const rotate = () => { setRot((r) => (r + 90) % 360); setPos({ x: 0, y: 0 }); };
  const reset = () => { setRot(0); setZoom(1); setPos({ x: 0, y: 0 }); };

  const exportBlob = async () => {
    if (!img) return;
    setBusy(true);
    try {
      const out = document.createElement("canvas");
      out.width = outputSize; out.height = outputSize;
      const ctx = out.getContext("2d");
      const k = outputSize / box;
      ctx.fillStyle = "#000"; ctx.fillRect(0, 0, outputSize, outputSize);
      ctx.translate(outputSize / 2 + pos.x * k, outputSize / 2 + pos.y * k);
      ctx.rotate((rot * Math.PI) / 180);
      ctx.scale(scale * k, scale * k);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, -img.width / 2, -img.height / 2);
      const blob = await new Promise((res) => out.toBlob(res, "image/jpeg", 0.9));
      const name = (file?.name || "foto").replace(/\.[^.]+$/, "") + ".jpg";
      onDone(new File([blob], name, { type: "image/jpeg" }));
    } finally { setBusy(false); }
  };

  const controls = (
  <div className={`shrink-0 space-y-3 w-full ${wide ? "max-w-xs px-2" : "max-w-md mx-auto px-6 pb-6 pt-3"}`} data-testid="photo-editor-controls">
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => setZoomAt(zoom / 1.15)} className="w-9 h-9 rounded-full bg-white/10 grid place-items-center" aria-label={__t("Alejar")} data-testid="photo-editor-zoom-out"><Minus className="w-4 h-4" /></button>
        <input type="range" min={MIN_ZOOM} max={MAX_ZOOM} step={0.01} value={zoom} onChange={(e) => setZoomAt(parseFloat(e.target.value))} className="flex-1 accent-orange-500" aria-label={__t("Zoom")} data-testid="photo-editor-zoom" />
        <button type="button" onClick={() => setZoomAt(zoom * 1.15)} className="w-9 h-9 rounded-full bg-white/10 grid place-items-center" aria-label={__t("Acercar")} data-testid="photo-editor-zoom-in"><Plus className="w-4 h-4" /></button>
    </div>
      <div className="flex items-center justify-center gap-6 text-xs">
        <button type="button" onClick={rotate} className="inline-flex flex-col items-center gap-1 text-white/90" data-testid="photo-editor-rotate"><span className="w-10 h-10 rounded-full bg-white/10 grid place-items-center"><RotateCw className="w-4 h-4" /></span>{__t("Girar")}</button>
        <button type="button" onClick={reset} className="inline-flex flex-col items-center gap-1 text-white/90" data-testid="photo-editor-reset"><span className="w-10 h-10 rounded-full bg-white/10 grid place-items-center"><RefreshCcw className="w-4 h-4" /></span>{__t("Restablecer")}</button>
    </div>
      <p className="text-center text-[11px] text-white/60">{__t("Arrastra para encuadrar · pellizca o usa la rueda para acercar")}</p>
  </div>
  );

  if (!file) return null;
  return createPortal(
    <div className="fixed inset-0 z-[200] bg-black/90 backdrop-blur-sm flex flex-col text-white" style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }} data-testid="photo-editor">
      <div className="flex items-center justify-between px-4 h-14 shrink-0">
        <button type="button" onClick={onCancel} className="w-10 h-10 rounded-full grid place-items-center hover:bg-white/10" aria-label={__t("Cancelar")} data-testid="photo-editor-cancel"><X className="w-5 h-5" /></button>
        <h2 className="text-base font-semibold">{title || __t("Ajustar foto")}</h2>
        <button type="button" onClick={exportBlob} disabled={!img || busy} className="h-10 px-4 rounded-full bg-orange-500 text-white font-semibold inline-flex items-center gap-1.5 disabled:opacity-50" data-testid="photo-editor-done">
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}{__t("Listo")}
        </button>
      </div>

      <div className={`flex-1 min-h-0 ${wide ? "flex items-center justify-center gap-6 px-4" : "grid place-items-center px-4"}`}>
        <div className="relative select-none shrink-0" style={{ width: box, height: box }}>
          {error ? (
            <div className="absolute inset-0 grid place-items-center text-center text-sm text-white/80 px-6" data-testid="photo-editor-error">{__t("No se pudo abrir esta imagen. Usa JPG, PNG o WebP.")}</div>
          ) : !img ? (
            <div className="absolute inset-0 grid place-items-center"><Loader2 className="w-6 h-6 animate-spin" /></div>
          ) : (
            <canvas ref={canvasRef} style={{ width: box, height: box, touchAction: "none", cursor: "grab" }} className="rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-orange-400" tabIndex={0}
              onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onKeyDown={onKey}
              aria-label={__t("Arrastra para mover, pellizca o usa la rueda para acercar")} data-testid="photo-editor-canvas" />
          )}
          {/* Máscara del recorte (no bloquea los gestos) */}
          <div className="absolute inset-0 pointer-events-none rounded-2xl overflow-hidden">
            <div className={`absolute inset-0 ${shape === "circle" ? "rounded-full" : "rounded-xl"} border-2 border-white/90`} style={{ boxShadow: "0 0 0 9999px rgba(0,0,0,.55)" }} />
          </div>
        </div>
        {wide && controls}
      </div>

      {!wide && controls}
    </div>,
    document.body,
  );
}
