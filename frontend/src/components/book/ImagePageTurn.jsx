/* Páginas ilustradas (manga/cómic) que se pasan ARRASTRANDO el dedo con pliegue de papel real.
   Cómic (LTR): arrastra de derecha a izquierda para avanzar. Manga (RTL): el escenario se refleja, así que avanzas
   arrastrando de izquierda a derecha y la hoja se dobla desde el lado correcto. Toque en los bordes también pasa. */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createCurlDrag } from "@/components/book/curlDrag";
import { t as __t } from "@/contexts/LanguageContext";

export default function ImagePageTurn({ pages, index, onIndex, rtl, paper, reduceMotion, disabled }) {
  const box = useRef(null);
  const front = useRef(null);
  const under = useRef(null);
  const back = useRef(null);
  const shade = useRef(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [pair, setPair] = useState(null); // {front, under} índices mientras se dobla
  const live = useRef({});
  live.current = { index, size, n: pages.length, reduceMotion, rtl };

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const m = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    m();
    const ro = new ResizeObserver(m);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => { if (front.current) front.current.style.clipPath = "none"; }, [index]);

  const curl = useMemo(() => createCurlDrag({
    invert: () => live.current.rtl, // manga: el escenario está reflejado, el dedo en pantalla va al revés
    getSize: () => live.current.size,
    getPos: () => live.current.index,
    getPages: () => live.current.n,
    reduce: () => live.current.reduceMotion,
    layers: () => ({ front: front.current, back: back.current, shade: shade.current }),
    prepare: (first) => { setPair({ front: first, under: first + 1 }); },
    done: (next) => {
      setPair(null);
      if (front.current) front.current.style.clipPath = "none";
      if (next != null) onIndex(next);
    },
  }), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => curl.stop(), [curl]);
  useEffect(() => {
    const k = (e) => { if (e.key === "ArrowRight") curl.turn(rtl ? -1 : 1); if (e.key === "ArrowLeft") curl.turn(rtl ? 1 : -1); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [curl, rtl]);

  const fi = pair ? pair.front : index;
  const flip = rtl ? { transform: "scaleX(-1)" } : undefined; // manga: escenario reflejado, imágenes al derecho
  const img = (i, extra) => pages[i] ? <img src={pages[i]} alt={`${__t("Página")} ${i + 1}`} draggable={false} className="w-full h-full object-contain select-none" style={{ ...flip, ...extra }} /> : null;
  const layer = { position: "absolute", inset: 0, overflow: "hidden", ...paper };
  return (
    <section ref={box} className="relative w-full h-full overflow-hidden" style={{ touchAction: "pan-y", userSelect: "none", WebkitUserSelect: "none", "--bk-paper-img": paper?.backgroundImage || "none", ...flip }}
      onPointerDown={disabled ? undefined : curl.down}
      onPointerMove={disabled ? undefined : curl.move}
      onPointerUp={disabled ? undefined : (e) => {
        const r0 = curl.up(e);
        if (!r0.tap) return;
        const r = box.current.getBoundingClientRect();
        let x = (e.clientX - r.left) / r.width;
        if (rtl) x = 1 - x; // coordenadas del escenario reflejado
        if (x > 0.7) curl.turn(1); else if (x < 0.3) curl.turn(-1);
      }}
      onPointerCancel={disabled ? undefined : (e) => curl.up(e)}
      data-testid="book-image-pageturn">
      <div style={layer} hidden={!pair}>{pair && img(pair.under)}</div>
      <div ref={front} style={layer}>{img(fi)}</div>
      <div ref={shade} hidden={!pair} className="absolute top-0 left-0 h-[125%] w-[20%] pointer-events-none" style={{ background: "linear-gradient(90deg,#39211355,transparent)", transformOrigin: "left top" }} />
      <div ref={back} hidden={!pair} aria-hidden style={{ ...layer, backgroundSize: "100% 100%, 480px auto" }}>{pair && img(pair.front, { opacity: 0.12, filter: "blur(.6px)" })}</div>
    </section>
  );
}
