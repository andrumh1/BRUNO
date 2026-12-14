// B-Mall · paneles dentro de una tienda: ficha de producto (físico o digital), Girar 3D, vista previa digital
// y el editor de repisas del dueño. Usa los mismos botones de compra para los dos tipos de producto.
import React, { useEffect, useRef, useState } from 'react';
import { drawDigitalCover } from './boutiqueRoom';

const money = (v, c = 'USD') => { try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: c }).format(v); } catch { return `${c} ${v}`; } };
const isDigital = (p) => p?.product_kind === 'digital';
const has3D = (p) => !isDigital(p) && p?.model_3d && ((p.model_3d.type === 'spin' && p.model_3d.frames?.length) || (p.model_3d.type === 'mesh' && p.model_3d.url));

function Svg({ d, size = 18, sw = 2 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {d.split('|').map((x) => <path key={x} d={x} />)}
    </svg>
  );
}
const I = {
  megaphone: 'M3 11v2a1 1 0 0 0 1 1h3l6 4V6L7 10H4a1 1 0 0 0-1 1z|M16 9a4 4 0 0 1 0 6|M19 6.5a8 8 0 0 1 0 11',
  close: 'M6 6l12 12|M18 6L6 18',
  box: 'M21 8l-9-5-9 5 9 5 9-5z|M3 8v8l9 5 9-5V8|M12 13v8',
  download: 'M12 3v12|M7 10l5 5 5-5|M5 21h14',
  rotate: 'M21 12a9 9 0 1 1-3-6.7|M21 4v5h-5',
  check: 'M5 12l5 5L20 7',
  cart: 'M6 6h15l-1.5 9h-12z|M6 6L5 3H2|M9 20a1 1 0 1 0 0-2|M18 20a1 1 0 1 0 0-2',
  expand: 'M15 3h6v6|M9 21H3v-6|M21 3l-7 7|M3 21l7-7',
};

/** Portada del producto: imagen, o la portada generada para digitales (igual que en la repisa). */
export function ProductArt({ product, className = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    if (product.image || !ref.current) return;
    const c = ref.current;
    const x = c.getContext('2d');
    x.clearRect(0, 0, c.width, c.height);
    if (isDigital(product)) drawDigitalCover(x, c.width, c.height, product);
    else { x.fillStyle = '#F5E8D5'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#FF7000'; x.font = '800 140px Inter, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText((product.title || '?')[0].toUpperCase(), c.width / 2, c.height / 2 + 8); }
  }, [product]);
  return (
    <span className={`bml-art ${isDigital(product) ? 'is-digital' : ''} ${className}`}>
      {product.image ? <img src={product.image} alt="" loading="lazy" decoding="async" /> : <canvas ref={ref} width={300} height={isDigital(product) ? 400 : 300} />}
    </span>
  );
}

export function ProductPanel({ product: p, S, onClose, onAddToCart, onBuyNow, onOpenPage, onRotate, onPreview, canBuyDigital = true, onPromote, isOwner = false }) {
  const [state, setState] = useState('idle'); // idle | busy | added | error
  const [err, setErr] = useState('');
  useEffect(() => { setState('idle'); setErr(''); }, [p?.id]);
  if (!p) return null;
  const digital = isDigital(p);
  const soldOut = !digital && p.available === false;
  const add = async () => {
    if (state === 'busy') return;
    setState('busy'); setErr('');
    try { await onAddToCart?.(p); setState('added'); setTimeout(() => setState((s) => (s === 'added' ? 'idle' : s)), 2600); }
    catch (e) { setState('error'); setErr(e?.message || ''); }
  };
  return (
    <aside className="bml-pp bml-glass" role="dialog" aria-label={p.title} data-testid="mall-product-panel">
      <span className="bml-pp__grab" aria-hidden="true" />
      <button type="button" className="bml-ib bml-ib--sm bml-pp__x" onClick={onClose} aria-label="Close"><Svg d={I.close} size={16} /></button>
      <div className="bml-pp__main">
        <button type="button" className="bml-pp__art" onClick={() => (digital ? onPreview?.(p) : has3D(p) ? onRotate?.(p) : onPreview?.(p))} aria-label={digital ? S.preview : S.rotate3d}>
          <ProductArt product={p} />
          {digital && <span className="bml-pp__zoom"><Svg d={I.expand} size={14} /></span>}
        </button>
        <div className="bml-pp__info">
          <h3 className="bml-pp__title">{p.title}</h3>
          <span className={`bml-kind ${digital ? 'is-digital' : ''}`}><Svg d={digital ? I.download : I.box} size={14} /> {digital ? S.digitalProduct : S.physicalProduct}</span>
          {Number.isFinite(p.price) && <b className="bml-pp__price">{money(p.price, p.currency)}</b>}
          {p.description && <p className="bml-pp__desc">{p.description}</p>}
          {digital ? (
            <div className="bml-pp__facts">
              {p.digital_format && <span className="bml-fmt">{p.digital_format}</span>}
              {p.digital_access && <span className="bml-fact">{S.access[p.digital_access] || p.digital_access}</span>}
              {p.digital_includes && <p className="bml-pp__get"><b>{S.youGet}:</b> {p.digital_includes}</p>}
            </div>
          ) : (
            <div className="bml-pp__facts">
              <span className={`bml-fact ${soldOut ? 'is-no' : 'is-ok'}`}>{soldOut ? S.soldOut : S.inStock(p.stock)}</span>
              <span className="bml-fact">{p.shipping_available ? S.ships : S.pickup}</span>
            </div>
          )}
        </div>
      </div>
      {has3D(p) && <button type="button" className="bml-b bml-b--wide bml-pp__rot" onClick={() => onRotate?.(p)}><Svg d={I.rotate} size={16} /> {S.rotate3d}</button>}
      {err && <p className="bml-pp__err" role="alert">{err}</p>}
      {isOwner && p.source !== 'piup' ? (
        <button type="button" className="bml-b bml-b--primary bml-b--wide" onClick={() => onOpenPage?.(p)} data-testid="mall-owner-manage">{S.manageProduct || 'Administrar producto'}</button>
      ) : p.source !== 'piup' && (p.has_options || p.sale_type === 'subscription') && !(digital && !canBuyDigital) ? (
        <button type="button" className="bml-b bml-b--primary bml-b--wide" onClick={() => onBuyNow?.(p)} disabled={soldOut} data-testid="mall-choose-option">{p.has_options ? (S.chooseAndBuy || 'Elegir opción y comprar') : S.buyNow}</button>
      ) : p.source === 'piup' ? (
        <button type="button" className="bml-b bml-b--primary bml-b--wide" onClick={() => onOpenPage?.(p)} data-testid="mall-piup-open">{S.piupOpen}</button>
      ) : digital && !canBuyDigital ? (
        <p className="bml-pp__note" data-testid="mall-digital-not-in-app">{S.digitalNotInApp}</p>
      ) : (
      <div className="bml-pp__actions">
        <button type="button" className="bml-b bml-b--outline" onClick={() => onBuyNow?.(p)} disabled={soldOut}>{S.buyNow}</button>
        <button type="button" className={`bml-b bml-b--primary ${state === 'added' ? 'is-done' : ''}`} onClick={add} disabled={soldOut || state === 'busy'} data-testid="mall-add-to-cart">
          {state === 'added' ? <><Svg d={I.check} size={16} sw={3} /> {S.added}</> : <><Svg d={I.cart} size={16} /> {S.addToCart}</>}
        </button>
      </div>
      )}
      {onPromote && p.source !== 'piup' && <button type="button" className="bml-b bml-b--wide bml-pp__promote" onClick={() => onPromote(p)} data-testid="mall-promote-btn"><Svg d={I.megaphone} size={16} /> {S.promote}</button>}
      {onOpenPage && p.source !== 'piup' && !isOwner && <button type="button" className="bml-pp__link" onClick={() => onOpenPage(p)}>{S.moreDetails}</button>}
    </aside>
  );
}

/** Vista previa grande de un producto (portada digital o foto). */
export function PreviewModal({ product, S, onClose }) {
  if (!product) return null;
  return (
    <div className="bml-modal" role="dialog" aria-label={S.preview} onClick={onClose}>
      <div className="bml-modal__card" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="bml-ib bml-ib--sm bml-modal__x" onClick={onClose} aria-label="Close"><Svg d={I.close} size={16} /></button>
        <ProductArt product={product} className="bml-art--big" />
        <b>{product.title}</b>
        {product.digital_format && <span className="bml-fmt">{product.digital_format}</span>}
      </div>
    </div>
  );
}

/** Girar 3D: vista 360° con las fotos del escaneo (arrastrar) o el modelo 3D (GLB) con órbita. */
export function Rotate3DModal({ product, S, onClose }) {
  const m = product?.model_3d;
  const [i, setI] = useState(0);
  const drag = useRef(null);
  const meshRef = useRef(null);
  useEffect(() => {
    if (!m || m.type !== 'mesh' || !meshRef.current) return undefined;
    let stop = false;
    let cleanup = () => {};
    (async () => {
      const THREE = await import('three');
      const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
      const { OrbitControls } = await import('three/examples/jsm/controls/OrbitControls.js');
      if (stop) return;
      const el = meshRef.current;
      const r = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      r.setSize(el.clientWidth, el.clientHeight);
      el.appendChild(r.domElement);
      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2.2));
      const cam = new THREE.PerspectiveCamera(35, el.clientWidth / el.clientHeight, 0.01, 100);
      cam.position.set(0, 0.6, 2.4);
      const ctl = new OrbitControls(cam, r.domElement);
      ctl.enableDamping = true; ctl.autoRotate = true; ctl.autoRotateSpeed = 2;
      new GLTFLoader().load(m.url, (g) => {
        const box = new THREE.Box3().setFromObject(g.scene);
        const size = box.getSize(new THREE.Vector3()).length() || 1;
        g.scene.scale.setScalar(1.4 / size);
        const c = new THREE.Box3().setFromObject(g.scene).getCenter(new THREE.Vector3());
        g.scene.position.sub(c);
        scene.add(g.scene);
      });
      let raf = 0;
      const tick = () => { ctl.update(); r.render(scene, cam); raf = requestAnimationFrame(tick); };
      tick();
      cleanup = () => { cancelAnimationFrame(raf); ctl.dispose(); r.dispose(); r.domElement.remove(); };
    })();
    return () => { stop = true; cleanup(); };
  }, [m]);
  if (!product || !m) return null;
  const frames = m.frames || [];
  const onDown = (e) => { drag.current = { x: e.clientX, i }; e.currentTarget.setPointerCapture(e.pointerId); };
  const onMove = (e) => {
    if (!drag.current || !frames.length) return;
    const step = Math.round((e.clientX - drag.current.x) / 14);
    setI(((drag.current.i - step) % frames.length + frames.length) % frames.length);
  };
  return (
    <div className="bml-modal" role="dialog" aria-label={S.rotate3d} onClick={onClose}>
      <div className="bml-modal__card bml-modal__card--3d" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="bml-ib bml-ib--sm bml-modal__x" onClick={onClose} aria-label="Close"><Svg d={I.close} size={16} /></button>
        {m.type === 'mesh' ? <div ref={meshRef} className="bml-3d" /> : (
          <div className="bml-3d bml-3d--spin" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
            {frames.map((f, k) => <img key={f} src={f} alt="" draggable={false} style={{ opacity: k === i ? 1 : 0 }} loading={k < 3 ? 'eager' : 'lazy'} />)}
          </div>
        )}
        <b>{product.title}</b>
        <small>{m.type === 'mesh' ? S.dragToRotate : `${S.view360} · ${S.dragToRotate}`}</small>
        {frames.length > 1 && <input type="range" min={0} max={frames.length - 1} value={i} onChange={(e) => setI(+e.target.value)} aria-label={S.rotate3d} className="bml-3d__range" />}
      </div>
    </div>
  );
}

/** Editor de repisas (dueño): elegir el producto de cada espacio, orden automático, rótulos y estilo. */
export function ShelfEditor({ S, sel, products, layout, capacity, onAssign, onAuto, onLabel, onStyle, onDone, onAddProduct, onScan }) {
  const used = new Set(Object.values(layout?.slots || {}));
  const current = sel?.pid ? products.find((p) => String(p.id) === String(sel.pid)) : null;
  const [label, setLabel] = useState(sel?.label || '');
  useEffect(() => { setLabel(sel?.label || ''); }, [sel?.unit, sel?.label]);
  return (
    <section className="bml-editor bml-glass bml-editor--shelf" aria-label={S.editTitle} data-testid="mall-shelf-editor">
      <header className="bml-editor__head">
        <b>{S.editTitle}</b>
        <small>{sel ? S.chooseProduct : S.slotHint}</small>
        <button type="button" className="bml-b bml-b--primary" onClick={onDone}>{S.done}</button>
      </header>
      {sel ? (
        <div className="bml-editor__rows">
          <div className="bml-opt"><span>{S.slotTitle(sel.label)}</span>
            {current && !isDigital(current) && onScan && <button type="button" className="bml-chip" onClick={() => onScan(current)}>◎ {S.scan3d}</button>}
            {current && <button type="button" className="bml-chip" onClick={() => onAssign(null)}>{S.clearSlot}</button>}
          </div>
          <div className="bml-prow bml-prow--pick">
            {products.map((p) => {
              const on = current && String(current.id) === String(p.id);
              return (
                <button type="button" key={p.id} className={`bml-pick ${on ? 'is-on' : ''} ${used.has(String(p.id)) && !on ? 'is-used' : ''}`} onClick={() => onAssign(p.id)} aria-pressed={on}>
                  <ProductArt product={p} />
                  <b>{p.title}</b>
                  <small>{isDigital(p) ? S.digital : S.physical}</small>
                </button>
              );
            })}
            {onAddProduct && <button type="button" className="bml-pick bml-pick--add" onClick={onAddProduct}><span>＋</span><b>{S.addProduct}</b></button>}
          </div>
          <form className="bml-opt" onSubmit={(e) => { e.preventDefault(); onLabel(sel.unit, label.trim()); }}>
            <span>{S.shelfLabel}</span>
            <input className="bml-input" value={label} maxLength={28} onChange={(e) => setLabel(e.target.value)} onBlur={() => onLabel(sel.unit, label.trim())} />
          </form>
        </div>
      ) : (
        <div className="bml-editor__rows">
          <div className="bml-opt">
            <button type="button" className="bml-chip" onClick={onAuto}>✦ {S.autoArrange}</button>
            {onAddProduct && <button type="button" className="bml-chip" onClick={onAddProduct}>＋ {S.addProduct}</button>}
            {capacity && <span className="bml-cap">{S.capacity(capacity.used, capacity.limit)}</span>}
          </div>
          <div className="bml-opt"><span>{S.storeStyle}</span>
            <button type="button" className="bml-chip is-on" aria-pressed="true">{S.boutique}</button>
            <button type="button" className="bml-chip" onClick={() => onStyle('classic')}>{S.classic}</button>
          </div>
        </div>
      )}
    </section>
  );
}
