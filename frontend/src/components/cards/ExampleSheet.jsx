/**
 * ExampleSheet — desplegable de «Inspírate con ejemplos»: la B-Card de ejemplo con sus plantillas, sin salir de la galería.
 *  - La tarjeta se acerca y aleja con dos dedos (o con los botones / doble toque) y, acercada, se mueve con un dedo.
 *  - «Usar esta plantilla» cierra el desplegable y abre el editor ya con esa plantilla (el editor no vuelve a preguntar el estilo).
 *  - Se cierra deslizando hacia abajo desde cualquier parte (ley de desplegables de BRUNO), tocando afuera o con la X.
 */
import React, { useEffect, useRef, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { X, Loader2, Wand2, ZoomIn, ZoomOut, Maximize2 } from "lucide-react";
import CardRenderer from "@/components/cards/CardRenderer";
import { useAuth } from "@/contexts/AuthContext";
import { PRESETS } from "@/lib/cardDesign";
import { t as __t } from "@/contexts/LanguageContext";

const API = process.env.REACT_APP_BACKEND_URL + "/api";
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function Swatch({ id }) {
  const p = PRESETS.find((x) => x.id === id)?.patch || {};
  const bg = p.background?.type === "gradient" || p.background?.type === "animated" ? `linear-gradient(135deg, ${p.background.color}, ${p.background.color2})` : p.background?.color || "#F9F1EA";
  return <span className="block w-14 h-9 rounded-lg border border-black/10 shadow-sm" style={{ background: bg }}><span className="block mt-2 ml-2 w-6 h-1.5 rounded-full" style={{ background: p.colors?.text || "#333" }} /><span className="block mt-1 ml-2 w-4 h-1 rounded-full opacity-60" style={{ background: p.colors?.text || "#333" }} /></span>;
}

/** Zona de la tarjeta con zoom de dos dedos. */
function Zoomable({ children, resetKey }) {
  const [z, setZ] = useState({ s: 1, x: 0, y: 0 });
  const pts = useRef(new Map());
  const g = useRef(null);
  const lastTap = useRef(0);
  useEffect(() => { setZ({ s: 1, x: 0, y: 0 }); }, [resetKey]);
  const dist = () => { const [a, b] = [...pts.current.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const onDown = (e) => {
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.current.size === 2) { g.current = { d0: dist(), s0: z.s }; }
    else if (pts.current.size === 1) {
      const now = Date.now();
      if (now - lastTap.current < 280) setZ((v) => (v.s > 1 ? { s: 1, x: 0, y: 0 } : { s: 2, x: 0, y: 0 })); // doble toque
      lastTap.current = now;
      g.current = { px: e.clientX, py: e.clientY, x0: z.x, y0: z.y };
    }
  };
  const onMove = (e) => {
    if (!pts.current.has(e.pointerId)) return;
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.current.size === 2 && g.current?.d0) { const s = clamp(g.current.s0 * (dist() / g.current.d0), 1, 3.5); setZ((v) => ({ ...v, s, ...(s === 1 ? { x: 0, y: 0 } : {}) })); }
    else if (pts.current.size === 1 && z.s > 1 && g.current?.px != null) setZ((v) => ({ ...v, x: g.current.x0 + (e.clientX - g.current.px), y: g.current.y0 + (e.clientY - g.current.py) }));
  };
  const onUp = (e) => { pts.current.delete(e.pointerId); if (pts.current.size < 2 && g.current?.d0) g.current = null; };
  const zoomed = z.s > 1.01;
  return (
    <div className={`relative flex-1 min-h-0 ${zoomed ? "overflow-hidden" : "overflow-y-auto overscroll-contain"}`} style={{ touchAction: zoomed ? "none" : "pan-y" }}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} {...(zoomed ? { "data-no-swipe": "" } : {})} data-testid="example-zoom">
      <div className="origin-top transition-transform duration-75" style={{ transform: `translate(${z.x}px, ${z.y}px) scale(${z.s})` }}>{children}</div>
      <div className="sticky bottom-2 float-right mr-2 flex flex-col gap-1.5 z-10" onPointerDown={(e) => e.stopPropagation()}>
        <button type="button" onClick={() => setZ((v) => ({ ...v, s: clamp(v.s + 0.5, 1, 3.5) }))} className="w-9 h-9 rounded-full bg-black/55 text-white grid place-items-center backdrop-blur" aria-label={__t("Acercar")} data-testid="example-zoom-in"><ZoomIn className="w-4 h-4" /></button>
        <button type="button" onClick={() => setZ((v) => { const s = clamp(v.s - 0.5, 1, 3.5); return s === 1 ? { s, x: 0, y: 0 } : { ...v, s }; })} className="w-9 h-9 rounded-full bg-black/55 text-white grid place-items-center backdrop-blur" aria-label={__t("Alejar")} data-testid="example-zoom-out"><ZoomOut className="w-4 h-4" /></button>
        {zoomed && <button type="button" onClick={() => setZ({ s: 1, x: 0, y: 0 })} className="w-9 h-9 rounded-full bg-primary text-white grid place-items-center" aria-label={__t("Ver completa")}><Maximize2 className="w-4 h-4" /></button>}
      </div>
    </div>
  );
}

export default function ExampleSheet({ type, template: initialTemplate, language = "es", onClose }) {
  const navigate = useNavigate();
  const { token } = useAuth();
  const [template, setTemplate] = useState(initialTemplate || null);
  const [card, setCard] = useState(null);
  const [err, setErr] = useState(false);
  const sheetRef = useRef(null);
  const en = language === "en";

  useEffect(() => {
    let alive = true;
    setErr(false);
    axios.get(`${API}/card-examples/${type}`, { params: { template: template || undefined, lang: language } })
      .then((r) => { if (alive) { setCard(r.data); if (!template) setTemplate(r.data.example_preset); } })
      .catch(() => alive && setErr(true));
    return () => { alive = false; };
  }, [type, template, language]); // eslint-disable-line react-hooks/exhaustive-deps
  // mientras está abierto se ocultan las burbujas flotantes (no tapan «Usar esta plantilla»)
  useEffect(() => { const d = document.documentElement; const prev = d.dataset.world; d.dataset.world = "1"; return () => { if (prev) d.dataset.world = prev; else delete d.dataset.world; }; }, []);
  useEffect(() => {
    const el = sheetRef.current;
    const close = () => onClose?.();
    const key = (e) => { if (e.key === "Escape") close(); };
    el?.addEventListener("bruno:swipe-close", close);
    window.addEventListener("keydown", key);
    return () => { el?.removeEventListener("bruno:swipe-close", close); window.removeEventListener("keydown", key); };
  }, [onClose]);

  const use = () => {
    const preset = card?.example_preset || template;
    const sel = { type, template: preset, lang: language };
    try { localStorage.setItem("bruno_pending_template", JSON.stringify(sel)); } catch { /* ignore */ }
    const ct = card?.card_type || type;
    onClose?.();
    navigate(token ? (ct === "antesala" ? `/cards/new?type=antesala&antesala=${preset}` : `/cards/new?type=${type}&template=${preset}`) : "/login");
  };
  const presets = [...(card?.example_presets || []), ...(card?.example_premium_presets || [])];

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center" data-testid="example-sheet">
      <motion.div className="absolute inset-0 bg-black/50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={onClose} data-testid="example-sheet-backdrop" />
      <motion.section ref={sheetRef} role="region" aria-label={card?.type_name || __t("Ejemplo")} data-swipe-sheet="" data-swipe-close="event"
        initial={{ y: "100%" }} animate={{ y: 0 }} transition={{ type: "spring", damping: 30, stiffness: 300 }}
        className="relative w-full max-w-[600px] flex flex-col rounded-t-[28px] bg-background/95 backdrop-blur-2xl border-t border-border/50 shadow-2xl"
        style={{ height: "min(92dvh, 900px)", paddingBottom: "calc(var(--nav-reserve, 64px) + 6px)" }}>
        <div className="shrink-0 px-4 pt-2.5 pb-2">
          <div className="mx-auto w-10 h-1 rounded-full bg-foreground/20 mb-2" aria-hidden="true" />
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1"><p className="text-sm font-bold truncate" data-testid="example-sheet-type">{card?.type_name || "…"}</p><p className="text-[11px] text-muted-foreground truncate">{card?.preset_name} · {en ? "Fictional example · pinch to zoom" : __t("Ejemplo ficticio · acerca con dos dedos")}</p></div>
            <button type="button" onClick={onClose} className="w-8 h-8 rounded-full bg-muted grid place-items-center" aria-label={__t("Cerrar")} data-testid="example-sheet-close"><X className="w-4 h-4" /></button>
          </div>
        </div>
        {err ? <div className="flex-1 grid place-items-center text-sm text-muted-foreground">{en ? "The example could not be loaded" : __t("No se pudo cargar el ejemplo")}</div>
          : !card ? <div className="flex-1 grid place-items-center"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
          : <Zoomable resetKey={card.example_preset}><div className="px-3 pb-3 max-w-[480px] mx-auto pointer-events-auto" key={card.example_preset}><CardRenderer data={card} design={card.card_design} cardId={card.id} /></div></Zoomable>}
        <div className="shrink-0 border-t border-border/40 px-3 pt-2 space-y-2">
          <div className="flex gap-2 overflow-x-auto scrollbar-hide" role="tablist" aria-label={en ? "Templates" : __t("Plantillas")} data-testid="example-sheet-templates">
            {presets.map((p) => {
              const prem = (card?.example_premium_presets || []).includes(p);
              return (
                <button type="button" key={p} role="tab" aria-selected={p === card?.example_preset} onClick={() => setTemplate(p)}
                  className={`shrink-0 flex flex-col items-center gap-1 rounded-xl p-1 relative transition-colors ${p === card?.example_preset ? "bg-primary/15 ring-2 ring-primary" : "hover:bg-foreground/[0.05]"} ${prem ? "border border-amber-400/50" : ""}`} data-testid={`example-sheet-template-${p}`}>
                  {prem && <span className="absolute -top-1 -right-1 rounded-full bg-amber-400 text-black text-[8px] font-bold px-1 leading-4">✦</span>}
                  <Swatch id={p} /><span className="text-[10px] font-medium max-w-[64px] truncate">{PRESETS.find((x) => x.id === p)?.name || (card?.card_type === "antesala" && p === card?.example_preset ? card?.preset_name : p)}</span>
                </button>
              );
            })}
          </div>
          {card?.is_premium_preview && <p className="text-[11px] text-center text-amber-700 dark:text-amber-300 font-semibold">✦ Premium · US$ {card.premium_price_usd} · {card.premium_price_octo_a} Octo Oro {en ? "per card" : __t("por tarjeta")}</p>}
          <button type="button" onClick={use} disabled={!card} className="w-full h-11 rounded-full bg-primary text-white font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-60" data-testid="example-sheet-use"><Wand2 className="w-4 h-4" />{en ? "Use this template" : __t("Usar esta plantilla")}</button>
        </div>
      </motion.section>
    </div>
  );
}
