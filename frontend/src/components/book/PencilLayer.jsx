/* Lápiz de B-ook: escribe y dibuja encima del libro para guardar notas a mano.
   Cada trazo se ancla al párrafo donde empieza (x e y relativos al ancho del texto), así sigue en su sitio aunque
   cambies el tamaño de letra o la pantalla. Un dedo dibuja; dos dedos desplazan la página. Herramientas: lápiz,
   rotulador (resaltador translúcido), borrador (toca un dibujo guardado para borrarlo), colores, deshacer. */
import React, { useEffect, useRef, useState } from "react";
import { Undo2, Check, X, Eraser, PenLine, Highlighter } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";

export const INK = { ink: "#2B2420", orange: "#FF7000", blue: "#2F6FD6", green: "#2E8B57", pink: "#D6336C", yellow: "#F2C230" };
const TOOLS = { pen: 0.006, marker: 0.03 };

function paraTops(root) {
  const out = {};
  if (!root) return out;
  const base = root.getBoundingClientRect().top;
  root.querySelectorAll("[data-para]").forEach((el) => { out[el.dataset.para] = el.getBoundingClientRect().top - base; });
  return out;
}
const path = (pts) => pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");

export default function PencilLayer({ rootRef, drawings = [], active, onSave, onDelete, onExit }) {
  const [box, setBox] = useState({ w: 0, h: 0, tops: {} });
  const [tool, setTool] = useState("pen");
  const [color, setColor] = useState("ink");
  const [pending, setPending] = useState([]); // [{para, c, w, m, p:[[x,y] rel]}]
  const cur = useRef(null);
  const pointers = useRef(new Map());
  const [, force] = useState(0);

  // useEffect (no layout): el ref del artículo padre se asigna después de los efectos de layout del hijo
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return undefined;
    const m = () => setBox({ w: el.clientWidth, h: el.scrollHeight, tops: paraTops(el) });
    m();
    const ro = new ResizeObserver(m);
    ro.observe(el);
    el.querySelectorAll("[data-para]").forEach((p) => ro.observe(p));
    return () => ro.disconnect();
  }, [rootRef, drawings.length, active]);

  const W = box.w || 1;
  const toAbs = (para, p) => [p[0] * W, (box.tops[para] || 0) + p[1] * W];
  const local = (e) => { const r = rootRef.current.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const paraAt = (y) => { let best = "0"; Object.entries(box.tops).forEach(([k, top]) => { if (top <= y + 2 && top >= (box.tops[best] ?? -1e9)) best = k; }); return best; };

  const down = (e) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    e.currentTarget.setPointerCapture?.(e.pointerId);
    if (pointers.current.size > 1) { cur.current = null; return; } // dos dedos: desplazar
    const [x, y] = local(e);
    if (tool === "eraser") {
      const hit = drawings.find((d) => (d.strokes || []).some((s) => s.p.some((p) => { const [ax, ay] = toAbs(d.para, p); return Math.hypot(ax - x, ay - y) < 18; })));
      if (hit) onDelete?.(hit);
      return;
    }
    const para = paraAt(y);
    const top = box.tops[para] || 0;
    cur.current = { para: Number(para), c: color, w: TOOLS[tool], m: tool === "marker", p: [[x / W, (y - top) / W]] };
    force((n) => n + 1);
  };
  const move = (e) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size > 1) { window.scrollBy(0, prev.y - e.clientY); return; }
    if (!cur.current) return;
    const [x, y] = local(e);
    const top = box.tops[cur.current.para] || 0;
    const last = cur.current.p[cur.current.p.length - 1];
    const np = [x / W, (y - top) / W];
    if (Math.hypot((np[0] - last[0]) * W, (np[1] - last[1]) * W) < 1.5) return;
    if (cur.current.p.length < 600) cur.current.p.push(np);
    force((n) => n + 1);
  };
  const up = (e) => {
    pointers.current.delete(e.pointerId);
    if (cur.current && cur.current.p.length > 0) {
      const s = cur.current;
      if (s.p.length === 1) s.p.push([s.p[0][0] + 0.002, s.p[0][1] + 0.002]); // un punto también se ve
      setPending((list) => [...list, s]);
    }
    cur.current = null;
  };

  useEffect(() => { if (!active) { setPending([]); cur.current = null; } }, [active]);

  const save = () => {
    if (!pending.length) { onExit?.(); return; }
    const byPara = {};
    pending.forEach((s) => { (byPara[s.para] = byPara[s.para] || []).push({ c: s.m ? `${s.c}` : s.c, w: s.w, p: s.p.map((q) => [Math.round(q[0] * 1e4) / 1e4, Math.round(q[1] * 1e4) / 1e4]) }); });
    onSave?.(Object.entries(byPara).map(([para, strokes]) => ({ para: Number(para), strokes })));
    setPending([]);
  };

  const strokeEl = (para, s, key, pend) => {
    const marker = s.m || s.w >= 0.02;
    return <path key={key} d={path(s.p.map((p) => toAbs(para, p)))} fill="none" stroke={INK[s.c] || INK.ink} strokeOpacity={marker ? 0.35 : 0.92}
      strokeWidth={Math.max(1.2, s.w * W)} strokeLinecap="round" strokeLinejoin="round" style={pend ? undefined : { mixBlendMode: marker ? "multiply" : undefined }} />;
  };
  return (
    <>
      <svg className="absolute left-0 top-0 pointer-events-none" width={box.w} height={box.h} style={{ zIndex: 5, overflow: "visible" }} aria-hidden data-testid="book-pencil-svg">
        {drawings.map((d) => (d.strokes || []).map((s, i) => strokeEl(d.para, s, `${d.id}-${i}`)))}
        {pending.map((s, i) => strokeEl(s.para, s, `p${i}`, true))}
        {cur.current && strokeEl(cur.current.para, cur.current, "cur", true)}
      </svg>
      {active && (
        <>
          <div className="absolute left-0 top-0" style={{ width: box.w, height: box.h, zIndex: 6, touchAction: "none", cursor: tool === "eraser" ? "cell" : "crosshair" }}
            onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} data-testid="book-pencil-pad" />
          <div className="fixed inset-x-0 bottom-0 z-[60] px-3 pb-[calc(env(safe-area-inset-bottom)+10px)]" data-testid="book-pencil-bar">
            <div className="bk-sheet !p-2.5 max-w-[560px] mx-auto !rounded-[22px]">
              <div className="flex items-center gap-1.5">
                {[["pen", PenLine, "Lápiz"], ["marker", Highlighter, "Rotulador"], ["eraser", Eraser, "Borrador"]].map(([k, Icon, l]) => (
                  <button key={k} type="button" onClick={() => setTool(k)} aria-label={__t(l)} title={__t(l)} className={`w-10 h-10 rounded-full grid place-items-center ${tool === k ? "bg-[#FF7000] text-[#1E1B18]" : "bg-white/10"}`} data-testid={`pencil-${k}`}><Icon className="w-4.5 h-4.5" /></button>
                ))}
                <span className="w-px h-7 bg-white/15 mx-0.5" />
                <div className="flex-1 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {Object.entries(INK).map(([k, v]) => <button key={k} type="button" onClick={() => { setColor(k); if (tool === "eraser") setTool("pen"); }} aria-label={k} className={`w-7 h-7 rounded-full shrink-0 border-2 ${color === k ? "border-white" : "border-transparent"}`} style={{ background: v }} />)}
                </div>
                <button type="button" onClick={() => setPending((l) => l.slice(0, -1))} disabled={!pending.length} aria-label={__t("Deshacer")} className="w-10 h-10 rounded-full bg-white/10 grid place-items-center disabled:opacity-40" data-testid="pencil-undo"><Undo2 className="w-4 h-4" /></button>
              </div>
              <div className="flex items-center gap-2 mt-2">
                <small className="flex-1 text-[11px] text-[#A89C8E] leading-tight">{__t("Un dedo escribe · dos dedos desplazan")}</small>
                <button type="button" onClick={() => { setPending([]); onExit?.(); }} className="h-9 px-3 rounded-full bg-white/10 text-[12px] inline-flex items-center gap-1" data-testid="pencil-cancel"><X className="w-3.5 h-3.5" />{__t("Salir")}</button>
                <button type="button" onClick={save} className="h-9 px-4 rounded-full bg-[#FF7000] text-[#1E1B18] text-[12px] font-bold inline-flex items-center gap-1" data-testid="pencil-save"><Check className="w-3.5 h-3.5" />{__t("Guardar notas")}{pending.length ? ` (${pending.length})` : ""}</button>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
}
