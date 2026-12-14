/* Modo «Pasar página» de B-ook (referencia 11 + curl.js del paquete BRUNO · B-ook).
   El texto se pagina con columnas CSS del tamaño de la pantalla; al pasar, la hoja se dobla sobre un pliegue
   inclinado y deja ver la tinta del reverso (efecto de papel translúcido). Desliza, toca los bordes o usa las
   flechas. La hoja SIGUE AL DEDO mientras arrastras y al soltar termina de pasar o regresa. Respeta «menos movimiento»
   (cambio instantáneo). La copia del reverso se oculta a los lectores de pantalla. */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { createCurlDrag } from "@/components/book/curlDrag";

export default function PageTurn({ children, paper, fontSize, lineHeight, reduceMotion, startPct = 0, onPage }) {
  const box = useRef(null);
  const front = useRef(null);
  const under = useRef(null);
  const back = useRef(null);
  const shade = useRef(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [pages, setPages] = useState(1);
  const [pos, setPos] = useState(0);
  const pctRef = useRef(startPct); // posición relativa: se conserva al cambiar tamaño de letra o pantalla
  const GAP = 48;

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // paginar: cuántas columnas ocupa el texto
  useLayoutEffect(() => {
    const inner = front.current?.firstChild;
    if (!inner || !size.w) return;
    const n = Math.max(1, Math.round((inner.scrollWidth + GAP) / (size.w + GAP)));
    setPages(n);
    setPos(Math.min(n - 1, Math.round((pctRef.current / 100) * (n - 1))));
  }, [size, fontSize, lineHeight, children]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (pages > 1) pctRef.current = (pos / (pages - 1)) * 100; onPage?.(pos, pages); }, [pos]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { onPage?.(pos, pages); }, [pages]); // eslint-disable-line react-hooks/exhaustive-deps

  const sizeRef = useRef(size);
  sizeRef.current = size;
  const place = (layer, page) => { const inner = layer?.firstChild; if (inner) inner.style.transform = `translateX(${-page * (sizeRef.current.w + GAP)}px)`; };
  useLayoutEffect(() => { place(front.current, pos); front.current.style.clipPath = "none"; }, [pos, size, pages]); // eslint-disable-line react-hooks/exhaustive-deps

  // Arrastre con el dedo: la hoja se dobla siguiendo el dedo (derecha→izquierda avanza, izquierda→derecha vuelve).
  const live = useRef({});
  live.current = { pos, pages, size, reduceMotion };
  const curl = useMemo(() => createCurlDrag({
    getSize: () => live.current.size,
    getPos: () => live.current.pos,
    getPages: () => live.current.pages,
    reduce: () => live.current.reduceMotion,
    layers: () => ({ front: front.current, back: back.current, shade: shade.current }),
    prepare: (first) => {
      place(under.current, first + 1);
      place(front.current, first);
      place(back.current, first);
      under.current.hidden = back.current.hidden = shade.current.hidden = false;
    },
    done: (next) => {
      under.current.hidden = back.current.hidden = shade.current.hidden = true;
      if (next == null) { place(front.current, live.current.pos); front.current.style.clipPath = "none"; } else setPos(next);
    },
  }), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => curl.stop(), [curl]);
  const turn = (dir) => curl.turn(dir);
  useEffect(() => {
    const k = (e) => { if (e.key === "ArrowRight") turn(1); if (e.key === "ArrowLeft") turn(-1); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [turn]);

  const col = { columnWidth: `${size.w}px`, columnGap: `${GAP}px`, columnFill: "auto", height: `${size.h}px`, fontSize, lineHeight, width: `${size.w}px` };
  const layer = (ref, extra = {}, hide = false) => (
    <article ref={ref} className="absolute inset-0 overflow-hidden" style={{ ...paper, ...extra }} hidden={hide} aria-hidden={hide || undefined}>
      <div className="bk-read" style={col}>{children}</div>
    </article>
  );
  return (
    <section ref={box} className="relative overflow-hidden" style={{ height: "100%", touchAction: "pan-y", userSelect: "none", WebkitUserSelect: "none", "--bk-paper-img": paper.backgroundImage || "none" }}
      onPointerDown={curl.down}
      onPointerMove={curl.move}
      onPointerUp={(e) => {
        const r0 = curl.up(e);
        if (!r0.tap || window.getSelection()?.toString()) return;
        const r = box.current.getBoundingClientRect(); const x = e.clientX - r.left;
        if (x > r.width * 0.75) turn(1); else if (x < r.width * 0.25) turn(-1);
      }}
      onPointerCancel={(e) => curl.up(e)}
      data-testid="book-pageturn">
      {layer(under, {}, true)}
      {layer(front)}
      <div ref={shade} hidden className="absolute top-0 left-0 h-[125%] w-[20%] pointer-events-none" style={{ background: "linear-gradient(90deg,#39211355,transparent)", transformOrigin: "left top" }} />
      <article ref={back} hidden aria-hidden className="absolute inset-0 overflow-hidden" style={{ ...paper, backgroundSize: "100% 100%, 480px auto" }}>
        <div className="bk-read" style={{ ...col, opacity: 0.074, filter: "blur(.7px)" }}>{children}</div>
      </article>
      <span className="sr-only" aria-live="polite">{pos + 1} / {pages}</span>
    </section>
  );
}

