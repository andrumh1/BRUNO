/**
 * Escaneo 360° de un producto físico (dueños de tienda con escáner en su plan).
 * 1) La cámara toma fotos mientras el vendedor rodea el producto; el anillo muestra qué ángulos faltan.
 * 2) Con suficientes ángulos se crea el modelo. Si hay servicio de reconstrucción 3D conectado, el servidor
 *    lo usa; si no, se publica la vista 360° hecha con las mismas fotos (y se dice así).
 * 3) El vendedor revisa, retoma ángulos, ajusta rotación, escala y altura, y lo coloca en la repisa.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import axios from "axios";
import { ArrowLeft, Camera, Check, RotateCcw, Sparkles, Box } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const SECTORS = 24;
const sectorOf = (a) => Math.floor((((a % 360) + 360) % 360) / (360 / SECTORS));
const errMsg = (e, fb) => { const d = e?.response?.data?.detail; return (typeof d === "string" ? d : d?.message) || fb; };

function CoverageRing({ covered, current, target, onPick, size = 210 }) {
  const r = size / 2 - 14;
  const c = size / 2;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="drop-shadow" aria-label={__t("Ángulos cubiertos")}>
      {Array.from({ length: SECTORS }, (_, i) => {
        const a0 = ((i * 360) / SECTORS - 90 + 1.5) * (Math.PI / 180);
        const a1 = (((i + 1) * 360) / SECTORS - 90 - 1.5) * (Math.PI / 180);
        const on = covered.has(i);
        const cur = current === i;
        const tg = target === i;
        return (
          <path key={i} d={`M ${c + r * Math.cos(a0)} ${c + r * Math.sin(a0)} A ${r} ${r} 0 0 1 ${c + r * Math.cos(a1)} ${c + r * Math.sin(a1)}`}
            stroke={on ? "#22c55e" : tg ? "#FF7000" : "rgba(255,255,255,.35)"} strokeWidth={cur ? 16 : 10} fill="none" strokeLinecap="butt"
            style={{ cursor: onPick ? "pointer" : "default" }} onClick={() => onPick?.(i)} />
        );
      })}
      <text x={c} y={c - 4} textAnchor="middle" fill="#fff" fontSize="30" fontWeight="800">{covered.size}/{SECTORS}</text>
      <text x={c} y={c + 20} textAnchor="middle" fill="rgba(255,255,255,.8)" fontSize="12">{__t("ángulos")}</text>
    </svg>
  );
}

export default function ProductScanPage() {
  const { productId } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { token } = useAuth();
  const H = { headers: { Authorization: `Bearer ${token}` } };
  const [product, setProduct] = useState(null);
  const [plan, setPlan] = useState(null);
  const [scan, setScan] = useState(null);
  const [covered, setCovered] = useState(new Set());
  const [frames, setFrames] = useState([]);
  const [step, setStep] = useState("intro"); // intro | camera | inspect | done
  const [model, setModel] = useState(null);
  const [busy, setBusy] = useState(false);
  const [heading, setHeading] = useState(null); // grados alrededor del producto (brújula del teléfono)
  const [target, setTarget] = useState(null);   // ángulo a retomar
  const [auto, setAuto] = useState(true);
  const [adj, setAdj] = useState({ rot: 0, scale: 1, y: 0 });
  const [spin, setSpin] = useState(0);
  const video = useRef(null);
  const stream = useRef(null);
  const base = useRef(null);
  const queue = useRef(Promise.resolve());
  const lastAuto = useRef(-1);
  const storeId = params.get("store") || product?.store_id;

  useEffect(() => {
    if (!token) return;
    axios.get(`${API}/marketplace/products/${productId}`, H).then((r) => setProduct(r.data)).catch(() => setProduct(false));
    axios.get(`${API}/mall/plan`, H).then((r) => setPlan(r.data)).catch(() => setPlan(null));
  }, [token, productId]); // eslint-disable-line react-hooks/exhaustive-deps

  const stopCamera = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; };
  useEffect(() => stopCamera, []);

  const onOrient = useCallback((e) => {
    const a = e.webkitCompassHeading != null ? e.webkitCompassHeading : e.alpha != null ? 360 - e.alpha : null;
    if (a == null) return;
    if (base.current == null) base.current = a;
    setHeading(((a - base.current) % 360 + 360) % 360);
  }, []);
  useEffect(() => () => window.removeEventListener("deviceorientation", onOrient), [onOrient]);

  const start = async () => {
    setBusy(true);
    try {
      const r = await axios.post(`${API}/mall/scans`, { product_id: productId }, H);
      setScan(r.data);
      setCovered(new Set());
      setFrames([]);
      await openCamera();
    } catch (e) { brunoToast.error(errMsg(e, __t("No se pudo iniciar el escaneo"))); }
    finally { setBusy(false); }
  };
  const openCamera = async () => {
    try {
      if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function") {
        try { await DeviceOrientationEvent.requestPermission(); } catch { /* sin brújula: modo guiado */ }
      }
      window.addEventListener("deviceorientation", onOrient);
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 } }, audio: false });
      setStep("camera");
      setTimeout(() => { if (video.current) { video.current.srcObject = stream.current; video.current.play().catch(() => {}); } }, 50);
    } catch {
      brunoToast.error(__t("Permite el uso de la cámara para escanear"));
      setStep("camera"); // sin cámara: igual puede subir fotos desde la galería
    }
  };

  // ángulo de la foto: la brújula si existe; si no, el siguiente ángulo que falta (guía paso a paso)
  const nextMissing = (set) => { for (let i = 0; i < SECTORS; i++) if (!set.has(i)) return i; return 0; };
  const angleNow = () => (target != null ? target * 15 + 7 : heading != null ? heading : nextMissing(covered) * 15 + 7);

  const sendFrame = (blob, angle) => {
    queue.current = queue.current.then(async () => {
      const fd = new FormData();
      fd.append("file", blob, `scan-${Math.round(angle)}.jpg`);
      const up = await axios.post(`${API}/upload/image?folder=bmall-scans`, fd, { headers: { ...H.headers, "Content-Type": "multipart/form-data" } });
      const url = up.data.url || up.data.secure_url;
      const r = await axios.post(`${API}/mall/scans/${scan.id}/frames`, { url, angle }, H);
      setCovered(new Set(r.data.coverage.covered));
      setFrames((f) => [...f.filter((x) => sectorOf(x.angle) !== sectorOf(angle)), { url, angle }]);
    }).catch((e) => brunoToast.error(errMsg(e, __t("No se pudo subir la foto"))));
  };
  const capture = () => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement("canvas");
    const w = Math.min(960, v.videoWidth);
    c.width = w; c.height = Math.round((v.videoHeight / v.videoWidth) * w);
    c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
    const a = angleNow();
    setCovered((s) => new Set([...s, sectorOf(a)]));
    if (target != null) setTarget(null);
    c.toBlob((b) => b && sendFrame(b, a), "image/jpeg", 0.84);
    if (navigator.vibrate) navigator.vibrate(18);
  };
  // captura automática al entrar a un ángulo que falta (con brújula)
  useEffect(() => {
    if (step !== "camera" || !auto || heading == null || !scan) return;
    const s = sectorOf(heading);
    if (!covered.has(s) && lastAuto.current !== s) { lastAuto.current = s; capture(); }
  }, [heading, auto, step, scan]); // eslint-disable-line react-hooks/exhaustive-deps
  const fromGallery = (e) => {
    const files = Array.from(e.target.files || []);
    let set = new Set(covered);
    for (const f of files) { const s = target != null ? target : nextMissing(set); set = new Set([...set, s]); setCovered(set); sendFrame(f, s * 15 + 7); setTarget(null); }
  };

  const reconstruct = async () => {
    setBusy(true);
    try {
      await queue.current;
      const r = await axios.post(`${API}/mall/scans/${scan.id}/reconstruct`, {}, H);
      setModel(r.data.model);
      stopCamera();
      setStep("inspect");
    } catch (e) {
      const d = e?.response?.data?.detail;
      if (d?.missing) { setTarget(d.missing[0]); brunoToast.error(d.message); } else brunoToast.error(errMsg(e, __t("No se pudo crear el modelo")));
    } finally { setBusy(false); }
  };
  const place = async () => {
    setBusy(true);
    try {
      await axios.put(`${API}/mall/scans/${scan.id}/model`, { position: [0, adj.y, 0], rotation: [0, (adj.rot * Math.PI) / 180, 0], scale: adj.scale, publish_ar: true }, H);
      brunoToast.success(__t("Modelo listo en la repisa"));
      setStep("done");
      navigate(storeId ? `/mall?store=${encodeURIComponent(storeId)}&enter=1` : `/mall/p/${productId}`);
    } catch (e) { brunoToast.error(errMsg(e, __t("No se pudo publicar el modelo"))); }
    finally { setBusy(false); }
  };

  const ready = covered.size >= 18;
  const missing = SECTORS - covered.size;
  const sortedFrames = [...frames].sort((a, b) => a.angle - b.angle);
  const spinFrames = model?.frames || sortedFrames.map((f) => f.url);

  if (product === false) return <div className="min-h-screen grid place-items-center p-6 text-center">{__t("Producto no encontrado")}</div>;
  return (
    <div className="min-h-screen bg-[#141414] text-white pb-10" data-testid="product-scan-page">
      <header className="sticky top-0 z-10 bg-[#141414]/90 backdrop-blur-xl">
        <div className="max-w-xl mx-auto px-3 h-14 flex items-center gap-2">
          <button type="button" onClick={() => { stopCamera(); navigate(-1); }} className="w-10 h-10 rounded-full grid place-items-center hover:bg-white/10" aria-label={__t("Volver")}><ArrowLeft className="w-5 h-5" /></button>
          <div className="flex-1 min-w-0">
            <h1 className="font-bold leading-tight">{__t("Escaneo 3D")}</h1>
            <p className="text-xs text-white/60 truncate">{product?.title || "…"}</p>
          </div>
        </div>
      </header>

      <main className="max-w-xl mx-auto px-4">
        {step === "intro" && (
          <section className="pt-6 space-y-5">
            <div className="rounded-3xl bg-white/5 border border-white/10 p-5 space-y-3">
              <Box className="w-9 h-9 text-[#FF7000]" />
              <h2 className="text-xl font-bold">{__t("Rodea el producto con la cámara")}</h2>
              <ol className="text-sm text-white/75 space-y-1.5 list-decimal pl-5">
                <li>{__t("Pon el producto sobre una mesa, con buena luz y fondo liso.")}</li>
                <li>{__t("Camina despacio a su alrededor a la misma distancia. La cámara toma fotos sola en cada ángulo.")}</li>
                <li>{__t("El anillo se pone verde en los ángulos cubiertos. Completa al menos 18 de 24.")}</li>
                <li>{__t("Revisa el resultado, retoma lo que falte y ajústalo antes de ponerlo en la repisa.")}</li>
              </ol>
            </div>
            {plan && !plan.plan.scanner ? (
              <div className="rounded-2xl border border-[#FF7000]/40 bg-[#FF7000]/10 p-4 text-sm" data-testid="scan-plan-needed">
                <p className="font-semibold">{__t("El escáner 3D está incluido desde el plan de $30")}</p>
                <p className="text-white/70 mt-1">{__t("$30: 250 productos + escáner AR + 20 productos AR · $50: 500 + 50 AR · $100: ilimitado + 100 AR.")}</p>
              </div>
            ) : (
              <Button className="w-full h-12 rounded-2xl text-base" onClick={start} disabled={busy || !product} data-testid="scan-start"><Camera className="w-5 h-5 mr-2" />{__t("Empezar escaneo")}</Button>
            )}
            {plan?.plan?.scanner && <p className="text-xs text-white/50 text-center">{__t("Modelos AR publicados")}: {plan.usage.ar_used} / {plan.plan.ar}</p>}
          </section>
        )}

        {step === "camera" && (
          <section className="pt-3 space-y-4">
            <div className="relative rounded-3xl overflow-hidden bg-black aspect-[3/4]">
              <video ref={video} playsInline muted className="absolute inset-0 w-full h-full object-cover" />
              <div className="absolute inset-0 grid place-items-center pointer-events-none">
                <div className="w-40 h-40 rounded-full border-2 border-dashed border-white/50" />
              </div>
              <div className="absolute left-0 right-0 bottom-3 flex justify-center">
                <div className="rounded-full bg-black/45 backdrop-blur px-3 py-1.5 text-xs">
                  {target != null ? `${__t("Retoma el ángulo")} ${target * 15}°` : heading != null ? `${__t("Ángulo")} ${Math.round(heading)}° · ${missing} ${__t("por cubrir")}` : `${__t("Toma una foto y da un paso a tu derecha")} · ${missing} ${__t("por cubrir")}`}
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between gap-3">
              <CoverageRing covered={covered} current={heading != null ? sectorOf(heading) : null} target={target} onPick={(i) => setTarget(i)} size={150} />
              <div className="flex-1 grid gap-2">
                <button type="button" onClick={capture} className="h-16 rounded-2xl bg-white text-black font-bold flex items-center justify-center gap-2 active:scale-[.98]" data-testid="scan-shutter"><Camera className="w-5 h-5" />{__t("Tomar foto")}</button>
                {heading != null && <label className="flex items-center gap-2 text-sm text-white/80"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> {__t("Captura automática")}</label>}
                <label className="text-xs text-white/70 underline cursor-pointer">{__t("Subir fotos de la galería")}<input type="file" accept="image/*" multiple className="hidden" onChange={fromGallery} /></label>
              </div>
            </div>
            <p className="text-xs text-white/60">{__t("Toca un segmento del anillo para retomar ese ángulo.")}</p>
            <Button className="w-full h-12 rounded-2xl text-base" disabled={!ready || busy} onClick={reconstruct} data-testid="scan-reconstruct"><Sparkles className="w-5 h-5 mr-2" />{ready ? __t("Crear modelo 3D") : `${__t("Faltan")} ${Math.max(0, 18 - covered.size)} ${__t("ángulos")}`}</Button>
          </section>
        )}

        {step === "inspect" && model && (
          <section className="pt-3 space-y-4">
            <div className="relative rounded-3xl overflow-hidden aspect-square bg-[radial-gradient(circle_at_50%_40%,#4a4440,#1f1d1b)] touch-none"
              onPointerMove={(e) => { if (e.buttons && spinFrames.length) setSpin((s) => (s + Math.sign(e.movementX) + spinFrames.length) % spinFrames.length); }}>
              {spinFrames.map((f, k) => <img key={f} src={f} alt="" draggable={false} className="absolute inset-0 w-full h-full object-contain" style={{ opacity: k === (spin + Math.round(adj.rot / (360 / Math.max(1, spinFrames.length)))) % spinFrames.length ? 1 : 0, transform: `scale(${adj.scale}) translateY(${-adj.y * 100}%)` }} />)}
              <span className="absolute left-3 top-3 text-[11px] rounded-full bg-black/45 px-2.5 py-1">{model.type === "mesh" ? __t("Modelo 3D en proceso") : __t("Vista 360° con tus fotos")}</span>
            </div>
            {!model.provider?.job && <p className="text-xs text-white/60">{__t("Se publica la vista 360° hecha con tus fotos. Cuando BRUNO conecte el servicio de reconstrucción con IA, el modelo 3D se generará con estas mismas fotos.")}</p>}
            <input type="range" min={0} max={Math.max(0, spinFrames.length - 1)} value={spin} onChange={(e) => setSpin(+e.target.value)} className="w-full accent-[#FF7000]" aria-label={__t("Girar")} />
            <div className="grid gap-3 rounded-2xl bg-white/5 border border-white/10 p-4 text-sm">
              <label className="grid gap-1">{__t("Rotación")} · {adj.rot}°<input type="range" min={0} max={345} step={15} value={adj.rot} onChange={(e) => setAdj({ ...adj, rot: +e.target.value })} className="accent-[#FF7000]" /></label>
              <label className="grid gap-1">{__t("Escala")} · {adj.scale.toFixed(2)}×<input type="range" min={0.5} max={2} step={0.05} value={adj.scale} onChange={(e) => setAdj({ ...adj, scale: +e.target.value })} className="accent-[#FF7000]" /></label>
              <label className="grid gap-1">{__t("Altura en la repisa")}<input type="range" min={-0.3} max={0.3} step={0.02} value={adj.y} onChange={(e) => setAdj({ ...adj, y: +e.target.value })} className="accent-[#FF7000]" /></label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Button variant="outline" className="h-12 rounded-2xl bg-transparent text-white border-white/40" onClick={openCamera} data-testid="scan-retake"><RotateCcw className="w-4 h-4 mr-2" />{__t("Retomar ángulos")}</Button>
              <Button className="h-12 rounded-2xl" onClick={place} disabled={busy} data-testid="scan-place"><Check className="w-4 h-4 mr-2" />{__t("Poner en la repisa")}</Button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
