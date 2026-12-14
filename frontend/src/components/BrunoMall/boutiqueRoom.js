// B-Mall · interior de tienda «boutique» (lo que ve el visitante al entrar a una tienda de negocio).
// Sala rectangular con piso de concreto, repisas iluminadas a ambos lados (izquierda: productos físicos,
// derecha: digitales, por defecto), mostrador curvo con luz naranja, letrero de la tienda, cielo raso con
// panel de luz y rieles de spots. Los productos van en espacios de las repisas que el dueño organiza.
//
// Misma interfaz que buildStoreRoom (storeRoom.js) para que el motor no cambie, más:
//   constrain(p) · camOffset · assign(pid) · autoArrange() · setLabel(unit, text)
import {
  AdditiveBlending, BoxGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, DoubleSide, Group,
  LatheGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, NormalBlending, PlaneGeometry, PointLight,
  RepeatWrapping, Shape, ShapeGeometry, SphereGeometry, SRGBColorSpace, TextureLoader, TorusGeometry, Vector2, Vector3,
} from 'three';
import { applyPbr } from './materials';

const FONT = 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
// Tamaño contratado (Personalizar tienda → Tamaño): por fuera todos los locales son iguales; por dentro crece.
export const ROOM_SIZES = { compacta: { w: 9.8, d: 23, units: 3 }, ampliada: { w: 12.2, d: 29.2, units: 4 }, showroom: { w: 14.6, d: 35.4, units: 5 } };
export let B_W = 9.8;    // ancho (x): pasillo angosto como una boutique
export let B_D = 23;     // fondo (z); la entrada está en z = +B_D/2
export const B_H = 6;      // alto
let WALL_X = B_W / 2 - 0.5;
let UNITS_Z = [-6.9, -2.3, 2.3];   // muebles por lado (3, 4 o 5 según el tamaño)
const UNIT_LEN = 4.3;
const LEVELS = [0.62, 1.58, 2.54, 3.5]; // alturas de las repisas
const PER_LEVEL = 3;
const DEPTH = 0.95;
let COUNTER = { z: -8.6, r: 2.3 };
const MAX_UNITS = 5;
/** Ajusta las medidas del local al tamaño contratado (compacta · ampliada · showroom). */
export function setRoomSize(size) {
  const S = ROOM_SIZES[size] || ROOM_SIZES.compacta;
  B_W = S.w; B_D = S.d; WALL_X = B_W / 2 - 0.5;
  UNITS_Z = Array.from({ length: S.units }, (_, i) => -B_D / 2 + 4.6 + i * 4.6);
  COUNTER = { z: -B_D / 2 + 2.9, r: 2.3 };
  return S;
}
const unitOf = (id) => Number(String(id).split('-')[1]);

export const slotId = (side, unit, level, k) => `${side}-${unit}-${level}-${k}`;
export const ALL_SLOTS = (() => {
  const out = [];
  for (const side of ['L', 'R']) for (let u = 0; u < MAX_UNITS; u++) for (let l = LEVELS.length - 1; l >= 0; l--) for (let k = 0; k < PER_LEVEL; k++) out.push(slotId(side, u, l, k));
  return out;
})();
const kindOf = (p) => (p?.product_kind === 'digital' ? 'digital' : 'physical');

function tex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
const cover = (x, img, X, Y, w, h) => {
  const s = Math.max(w / img.width, h / img.height);
  x.drawImage(img, X + (w - img.width * s) / 2, Y + (h - img.height * s) / 2, img.width * s, img.height * s);
};
const hash = (s) => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) | 0; return Math.abs(h); };

/** Orden automático: físicos a la izquierda, digitales a la derecha, agrupados por categoría (y si un lado se llena, sigue en el otro). */
// orden de llenado: primero a la altura de los ojos y en los muebles más cerca de la entrada
const FILL = (side) => {
  const out = [];
  for (const l of [2, 1, 3, 0]) for (let u = UNITS_Z.length - 1; u >= 0; u--) for (let k = 0; k < PER_LEVEL; k++) out.push(slotId(side, u, l, k));
  return out;
};
export function autoSlots(products) {
  const order = (list) => [...list].sort((a, b) => String(a.category || '').localeCompare(String(b.category || '')));
  const left = FILL('L');
  const right = FILL('R');
  const phys = order(products.filter((p) => kindOf(p) === 'physical'));
  const dig = order(products.filter((p) => kindOf(p) === 'digital'));
  const slots = {};
  const place = (list, primary, secondary) => {
    for (const p of list) {
      const s = primary.find((x) => !slots[x]) || secondary.find((x) => !slots[x]);
      if (!s) break;
      slots[s] = String(p.id);
    }
  };
  place(phys, left, right);
  place(dig, right, left);
  return slots;
}

/** Diseño boutique válido para los productos actuales (quita los que ya no están, agrega los nuevos). */
export function fixBoutique(layout, products) {
  const ids = new Set(products.map((p) => String(p.id)));
  const base = layout && layout.style === 'boutique' && layout.slots ? layout : null;
  let slots = {};
  if (!base) slots = autoSlots(products);
  else {
    const used = new Set();
    for (const [k, v] of Object.entries(base.slots)) {
      if (ALL_SLOTS.includes(k) && unitOf(k) < UNITS_Z.length && ids.has(String(v)) && !used.has(String(v))) { slots[k] = String(v); used.add(String(v)); }
    }
    // productos nuevos: al primer espacio libre de su lado (físicos a la izquierda, digitales a la derecha)
    for (const p of products) {
      if (used.has(String(p.id))) continue;
      const side = kindOf(p) === 'digital' ? 'R' : 'L';
      const s = FILL(side).find((x) => !slots[x]) || FILL(side === 'L' ? 'R' : 'L').find((x) => !slots[x]);
      if (!s) break;
      slots[s] = String(p.id);
      used.add(String(p.id));
    }
  }
  return { v: 2, style: 'boutique', slots, labels: { ...(base?.labels || {}) }, accent: base?.accent || '#FF7000' };
}

/** Portada generada para un producto digital sin imagen (la misma en la repisa y en el panel). */
export function drawDigitalCover(x, w, hh, p) {
  const h = hash(p.id);
  const pal = [['#FF7000', '#FFB070'], ['#2E2B28', '#FF7000'], ['#F5E8D5', '#FF7000'], ['#3B3F58', '#E9A07A'], ['#E8E1D6', '#3A3632']][h % 5];
  const k = w / 300;
  x.save(); x.scale(k, k); w = 300; hh = hh / k;
  x.fillStyle = pal[0]; x.beginPath(); x.roundRect(0, 0, w, hh, 22); x.fill();
  x.fillStyle = pal[1]; x.globalAlpha = 0.9;
  const v = h % 3;
  if (v === 0) { x.beginPath(); x.arc(w, hh, w * 0.8, Math.PI, Math.PI * 1.5); x.lineTo(w, hh); x.fill(); x.beginPath(); x.arc(w * 0.42, hh, w * 0.42, Math.PI, 0); x.fill(); }
  else if (v === 1) { for (let i = 0; i < 5; i++) { x.beginPath(); x.arc(w * 0.5, hh * 0.62, 30 + i * 22, 0, Math.PI * 2); x.lineWidth = 6; x.strokeStyle = pal[1]; x.stroke(); } }
  else { x.beginPath(); x.moveTo(0, hh * 0.75); for (let i = 0; i <= 10; i++) x.lineTo((w / 10) * i, hh * 0.68 + Math.sin(i) * 26); x.lineTo(w, hh); x.lineTo(0, hh); x.fill(); }
  x.globalAlpha = 1; x.fillStyle = pal[0] === '#F5E8D5' || pal[0] === '#E8E1D6' ? '#2E2B28' : '#FFF4E8';
  x.font = `800 44px ${FONT}`; x.textBaseline = 'top';
  const words = String(p.title || '').split(' ');
  let line = ''; let y = 26;
  for (const wd of words) { const tl = line ? `${line} ${wd}` : wd; if (x.measureText(tl).width > w - 44 && line) { x.fillText(line, 22, y); y += 48; line = wd; } else line = tl; if (y > 150) break; }
  if (line && y <= 150) x.fillText(line, 22, y);
  x.restore();
}

export function buildBoutiqueRoom(store, products, { theme = 'dark', labels = {}, logoTex, layout: layoutIn }) {
  setRoomSize(store?.space?.size);
  const dark = theme !== 'light';
  const room = new Group();
  const owned = [];
  const own = (o) => { owned.push(o); return o; };
  const byPid = new Map(products.map((p) => [String(p.id), p]));
  let layout = fixBoutique(layoutIn, products);
  let editing = false;
  const loader = new TextureLoader();
  loader.setCrossOrigin('anonymous');

  // ---------- materiales ----------
  const C = dark
    ? { wall: '#3A3632', wall2: '#2E2B28', shelf: '#45403B', ceil: '#2F2C29', floor: '#8E857B', counter: '#3C3834', cream: '#F2E6D6' }
    : { wall: '#5A544E', wall2: '#4C4742', shelf: '#625B54', ceil: '#4A4540', floor: '#B4AA9E', counter: '#55504A', cream: '#F7EDE0' };
  const M = {
    wall: own(new MeshStandardMaterial({ color: C.wall, roughness: 0.85, metalness: 0.02 })),
    slats: own(new MeshStandardMaterial({ color: C.wall2, roughness: 0.7, metalness: 0.05, map: own(tex(256, 64, (x, w, h) => {
      x.fillStyle = '#b8b2ab'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? '#8f8983' : '#cfc9c2'; x.fillRect(i * 16, 0, 2, h); }
    }, [6, 1])) })),
    shelf: own(new MeshStandardMaterial({ color: C.shelf, roughness: 0.55, metalness: 0.12 })),
    shelfBack: own(new MeshStandardMaterial({ color: C.shelf, roughness: 0.7, emissive: new Color('#ffffff'), emissiveIntensity: dark ? 0.55 : 0.3, emissiveMap: own(tex(16, 256, (x, w, h) => {
      x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
      for (const ly of LEVELS) { // luz que cae de cada repisa sobre el fondo
        const top = h - ((ly + 0.92) / 4.25) * h; const g = x.createLinearGradient(0, top, 0, top + h * 0.2);
        g.addColorStop(0, 'rgba(255,196,140,.75)'); g.addColorStop(1, 'rgba(255,170,110,0)'); x.fillStyle = g; x.fillRect(0, top, w, h * 0.2);
      }
    })) })),
    ceil: own(new MeshStandardMaterial({ color: C.ceil, roughness: 0.9 })),
    counter: own(new MeshStandardMaterial({ color: C.counter, roughness: 0.45, metalness: 0.25 })),
    top: own(new MeshStandardMaterial({ color: '#2A2724', roughness: 0.3, metalness: 0.4 })),
    led: own(new MeshBasicMaterial({ color: '#FFE2BF' })),
    orange: own(new MeshBasicMaterial({ color: '#FF7A1A' })),
    black: own(new MeshStandardMaterial({ color: '#141414', roughness: 0.4, metalness: 0.6 })),
    ceramic: own(new MeshStandardMaterial({ color: C.cream, roughness: 0.55 })),
    leaf: own(new MeshStandardMaterial({ color: '#3E7B3A', roughness: 0.75 })),
    leaf2: own(new MeshStandardMaterial({ color: '#5C9A45', roughness: 0.75 })),
    fabric: own(new MeshStandardMaterial({ color: '#CFC2B0', roughness: 1 })),
    stand: own(new MeshStandardMaterial({ color: '#232120', roughness: 0.5, metalness: 0.3 })),
    hit: own(new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false })),
  };

  // ---------- piso ----------
  const floorMap = own(tex(1024, 1024, (x, w, h) => {
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      const cx = Math.random() * w; const cy = Math.random() * h; const r = 60 + Math.random() * 220;
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); const a = 0.03 + Math.random() * 0.05;
      g.addColorStop(0, Math.random() < 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    const img = x.getImageData(0, 0, w, h); const d = img.data;
    for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 18; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    x.putImageData(img, 0, 0);
  }));
  // charcos de luz de los spots y reflejo cálido del mostrador
  const floorGlow = own(tex(512, 736, (x, w, h) => {
    x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'lighter';
    const spot = (px, pz, r, a) => {
      const cx = ((px + B_W / 2) / B_W) * w; const cy = ((pz + B_D / 2) / B_D) * h; const rr = (r / B_W) * w;
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, rr); g.addColorStop(0, `rgba(255,214,170,${a})`); g.addColorStop(1, 'rgba(255,170,100,0)');
      x.fillStyle = g; x.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
    };
    for (let z = -B_D / 2 + 3.5; z <= B_D / 2 - 3.5; z += 4) { spot(-2.3, z, 2.0, 0.34); spot(2.3, z, 2.0, 0.34); }
    spot(0, COUNTER.z + 3.4, 4.2, 0.42);
    // bandas cálidas al pie de las repisas
    const gl = x.createLinearGradient(0, 0, w, 0);
    gl.addColorStop(0, 'rgba(255,160,80,0.35)'); gl.addColorStop(0.12, 'rgba(0,0,0,0)'); gl.addColorStop(0.88, 'rgba(0,0,0,0)'); gl.addColorStop(1, 'rgba(255,160,80,0.35)');
    x.fillStyle = gl; x.fillRect(0, 0, w, h);
  }));
  floorGlow.colorSpace = SRGBColorSpace;
  const floor = new Mesh(own(new PlaneGeometry(B_W, B_D).rotateX(-Math.PI / 2)), own(new MeshStandardMaterial({
    color: C.floor, map: floorMap, emissive: new Color('#ffffff'), emissiveMap: floorGlow, emissiveIntensity: dark ? 0.9 : 0.45, roughness: 0.32, metalness: 0.05,
  })));
  floor.userData = { floor: true };
  room.add(floor);
  // material real del piso según «Personalizar tienda → Materiales» (mármol por defecto) + madera en repisas
  const FLOOR_MAT = { marmol: ['cc0-marble-01', 1.5], madera: ['04-light-ash', 0.9], concreto: ['cc0-concrete-floor', 2.08], vidrio: ['01-ivory-travertine-tile', 1.2] };
  const [fid, ft] = FLOOR_MAT[store?.space?.material] || FLOOR_MAT.marmol;
  applyPbr(floor.material, fid, { repeat: [B_W / ft, B_D / ft], tint: C.floor }).then(() => { floor.material.roughness = 0.5; floor.material.needsUpdate = true; });
  applyPbr(M.shelf, store?.space?.furniture === 'calido' ? '06-warm-walnut' : store?.space?.furniture === 'industrial' ? '08-satin-aluminum' : '04-light-ash', { repeat: [1, 2] });
  applyPbr(M.counter, '03-graphite-limestone', { repeat: [2, 1] });
  applyPbr(M.slats, '05-fluted-ash', { repeat: [3, 1], maps: ['normal', 'roughness'] });

  // ---------- paredes, cielo raso, luces ----------
  const wallGeo = own(new PlaneGeometry(B_D, B_H));
  const lw = new Mesh(wallGeo, M.wall); lw.rotation.y = Math.PI / 2; lw.position.set(-B_W / 2, B_H / 2, 0);
  const rw = new Mesh(wallGeo, M.wall); rw.rotation.y = -Math.PI / 2; rw.position.set(B_W / 2, B_H / 2, 0);
  const bw = new Mesh(own(new PlaneGeometry(B_W, B_H)), M.wall); bw.position.set(0, B_H / 2, -B_D / 2);
  const slat = new Mesh(own(new PlaneGeometry(5.0, 4.6)), M.slats); slat.position.set(0, 2.3, -B_D / 2 + 0.03);
  const ceil = new Mesh(own(new PlaneGeometry(B_W, B_D).rotateX(Math.PI / 2)), M.ceil); ceil.position.y = B_H;
  room.add(lw, rw, bw, slat, ceil);
  // panel de luz con contorno naranja
  const rrShape = (w, d, r) => {
    const s = new Shape(); const hw = w / 2; const hd = d / 2;
    s.moveTo(-hw + r, -hd); s.lineTo(hw - r, -hd); s.quadraticCurveTo(hw, -hd, hw, -hd + r); s.lineTo(hw, hd - r); s.quadraticCurveTo(hw, hd, hw - r, hd);
    s.lineTo(-hw + r, hd); s.quadraticCurveTo(-hw, hd, -hw, hd - r); s.lineTo(-hw, -hd + r); s.quadraticCurveTo(-hw, -hd, -hw + r, -hd); return s;
  };
  const panelO = new Mesh(own(new ShapeGeometry(rrShape(3.3, 8.4, 1.1), 12).rotateX(Math.PI / 2)), M.orange); panelO.position.set(0, B_H - 0.02, -1);
  const panel = new Mesh(own(new ShapeGeometry(rrShape(3.0, 8.1, 0.95), 12).rotateX(Math.PI / 2)), own(new MeshBasicMaterial({ color: '#FFE9D2' }))); panel.position.set(0, B_H - 0.03, -1);
  room.add(panelO, panel);
  // rieles con spots
  const rail = own(new BoxGeometry(0.08, 0.06, B_D - 3));
  const spotBody = own(new CylinderGeometry(0.11, 0.13, 0.36, 12));
  const spotLens = own(new CircleGeometry(0.1, 12).rotateX(Math.PI / 2));
  for (const sx of [-2.3, 2.3]) {
    const r = new Mesh(rail, M.black); r.position.set(sx, B_H - 0.05, 0); room.add(r);
    for (let z = -B_D / 2 + 2.5; z <= B_D / 2 - 2.5; z += 2.25) {
      const b = new Mesh(spotBody, M.black); b.position.set(sx, B_H - 0.28, z); b.rotation.z = sx < 0 ? -0.5 : 0.5;
      const l = new Mesh(spotLens, M.led); l.position.set(0, -0.19, 0); b.add(l);
      room.add(b);
    }
  }
  // tiras naranjas en la unión pared–cielo
  const strip = own(new BoxGeometry(0.06, 0.06, B_D - 0.6));
  for (const sx of [-B_W / 2 + 0.05, B_W / 2 - 0.05]) { const s = new Mesh(strip, M.orange); s.position.set(sx, B_H - 0.12, 0); room.add(s); }
  // marco de la entrada
  const post = own(new BoxGeometry(0.14, B_H, 0.14));
  const beam = own(new BoxGeometry(B_W, 0.14, 0.14));
  for (const sx of [-B_W / 2 + 0.07, B_W / 2 - 0.07]) { const p = new Mesh(post, M.orange); p.position.set(sx, B_H / 2, B_D / 2 - 0.07); room.add(p); }
  const top = new Mesh(beam, M.orange); top.position.set(0, B_H - 0.07, B_D / 2 - 0.07); room.add(top);
  // entrada de vidrio: vitrinas fijas a los lados y dos puertas corredizas que se abren al acercarte (simula la salida al pasillo)
  const GH = 3.0;
  const gMat = own(new MeshStandardMaterial({ color: '#DCEEF4', transparent: true, opacity: 0.16, roughness: 0.03, metalness: 0.2, depthWrite: false }));
  const steel = own(new MeshStandardMaterial({ color: '#BFC7CC', roughness: 0.28, metalness: 0.9 }));
  const sideW = B_W / 2 - 1.45;
  for (const sx of [-1, 1]) {
    const pane = new Mesh(own(new PlaneGeometry(sideW, GH)), gMat);
    pane.position.set(sx * (1.45 + sideW / 2), GH / 2, B_D / 2 - 0.12);
    pane.renderOrder = 3;
    room.add(pane);
  }
  const head = new Mesh(own(new BoxGeometry(B_W - 0.2, 0.12, 0.12)), steel); head.position.set(0, GH + 0.06, B_D / 2 - 0.12); room.add(head);
  const sill = new Mesh(own(new BoxGeometry(B_W - 0.2, 0.04, 0.16)), steel); sill.position.set(0, 0.02, B_D / 2 - 0.12); room.add(sill);
  const leafGeo = own(new PlaneGeometry(1.4, GH - 0.1));
  const railGeo = own(new BoxGeometry(0.05, GH - 0.1, 0.06));
  const knobGeo = own(new BoxGeometry(0.035, 0.7, 0.06));
  const exitLeaves = [-1, 1].map((sx) => {
    const lg = new Group();
    const pane = new Mesh(leafGeo, gMat); pane.renderOrder = 3;
    const edge = new Mesh(railGeo, steel); edge.position.x = -sx * 0.68;
    const edge2 = new Mesh(railGeo, steel); edge2.position.x = sx * 0.68;
    const knob = new Mesh(knobGeo, steel); knob.position.set(-sx * 0.55, -0.25, -0.05);
    lg.add(pane, edge, edge2, knob);
    lg.position.set(sx * 0.72, GH / 2, B_D / 2 - 0.2);
    lg.userData.sx = sx;
    room.add(lg);
    return lg;
  });
  // letrero de salida sobre la puerta y luz del pasillo del Mall detrás del vidrio (solo se ve desde adentro)
  const exitT = own(tex(512, 128, (c, w, h) => {
    c.fillStyle = '#1E1D1C'; c.beginPath(); c.roundRect(0, 0, w, h, 26); c.fill();
    c.fillStyle = '#22C55E'; c.font = `900 60px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(`${labels.exit || 'Exit'}  →`, w / 2, h / 2 + 4, w - 40);
  }));
  const exitSign = new Mesh(own(new PlaneGeometry(1.6, 0.4)), own(new MeshBasicMaterial({ map: exitT, transparent: true })));
  exitSign.position.set(0, GH + 0.45, B_D / 2 - 0.16);
  exitSign.rotation.y = Math.PI;
  room.add(exitSign);
  const outT = own(tex(256, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#FFE9CC'); g.addColorStop(0.62, '#F4D2A8'); g.addColorStop(0.63, '#D8C3A5'); g.addColorStop(1, '#BFA889');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  }));
  const outside = new Mesh(own(new PlaneGeometry(B_W + 4, B_H)), own(new MeshBasicMaterial({ map: outT })));
  outside.position.set(0, B_H / 2, B_D / 2 + 1.4);
  outside.rotation.y = Math.PI; // mira hacia adentro: desde afuera (cámara en tercera persona) no tapa la vista
  room.add(outside);
  let exitK = 0;
  let visitor = null;
  // luz cálida propia de la tienda
  const l1 = new PointLight(0xffd6a8, dark ? 30 : 20, 26, 1.5); l1.position.set(0, B_H - 1, -1);
  const l3 = new PointLight(0xffd6a8, dark ? 16 : 10, 16, 1.6); l3.position.set(0, B_H - 1.2, 6.5); room.add(l3);
  const l2 = new PointLight(0xffc690, dark ? 18 : 12, 18, 1.8); l2.position.set(0, 4.2, COUNTER.z + 1.5);
  room.add(l1, l2);

  // ---------- muebles (repisas) ----------
  const G = {
    back: own(new BoxGeometry(0.08, 4.25, UNIT_LEN)),
    side: own(new BoxGeometry(DEPTH, 4.25, 0.08)),
    board: own(new BoxGeometry(DEPTH, 0.06, UNIT_LEN - 0.08)),
    capBand: own(new BoxGeometry(DEPTH + 0.06, 0.55, UNIT_LEN + 0.06)),
    ledBar: own(new BoxGeometry(0.04, 0.02, UNIT_LEN - 0.2)),
    kick: own(new BoxGeometry(0.03, 0.03, UNIT_LEN - 0.1)),
  };
  const unitLabelMat = new Map();
  function unitLabelTexture(text) {
    return own(tex(512, 96, (x, w, h) => {
      x.clearRect(0, 0, w, h);
      x.font = `700 46px ${FONT}`; x.textBaseline = 'middle'; x.fillStyle = '#F5E8D5'; x.textAlign = 'left';
      x.fillText(text, 24, 42, w - 48);
      x.fillStyle = '#FF7000'; x.fillRect(24, 74, Math.min(110, x.measureText(text).width * 0.5), 5);
    }));
  }
  const unitGroups = [];
  for (const side of ['L', 'R']) {
    const sgn = side === 'L' ? -1 : 1;
    const wx = sgn * WALL_X;
    UNITS_Z.forEach((uz, u) => {
      const g = new Group();
      g.position.set(wx, 0, uz);
      const back = new Mesh(G.back, M.shelfBack); back.position.set(sgn * 0.42, 2.12, 0);
      g.add(back);
      for (const dz of [-UNIT_LEN / 2, UNIT_LEN / 2]) { const s = new Mesh(G.side, M.shelf); s.position.set(0, 2.12, dz); g.add(s); }
      LEVELS.forEach((ly) => {
        const b = new Mesh(G.board, M.shelf); b.position.set(0, ly - 0.03, 0); g.add(b);
        const led = new Mesh(G.ledBar, M.led); led.position.set(-sgn * 0.4, ly + 0.92 - 0.06, 0); g.add(led); // luz bajo la repisa de arriba
      });
      const cap = new Mesh(G.capBand, M.wall); cap.position.set(0, 4.52, 0); g.add(cap);
      const kick = new Mesh(G.kick, M.orange); kick.position.set(-sgn * 0.48, 0.08, 0); g.add(kick);
      // rótulo del mueble
      const lab = new Mesh(own(new PlaneGeometry(2.6, 0.49)), own(new MeshBasicMaterial({ transparent: true, depthWrite: false })));
      lab.position.set(-sgn * 0.52, 4.55, 0);
      lab.rotation.y = -sgn * Math.PI / 2;
      g.add(lab);
      unitLabelMat.set(`${side}-${u}`, lab.material);
      room.add(g);
      unitGroups.push(g);
    });
  }
  function unitText(unit) {
    if (layout.labels[unit]) return layout.labels[unit];
    const ps = Object.entries(layout.slots).filter(([k]) => k.startsWith(`${unit}-`)).map(([, v]) => byPid.get(v)).filter(Boolean);
    if (!ps.length) return unit[0] === 'L' ? (labels.physical || 'Physical') : (labels.digital || 'Digital');
    const cats = {};
    for (const p of ps) { const c = p.category || kindOf(p); cats[c] = (cats[c] || 0) + 1; }
    const top = Object.entries(cats).sort((a, b) => b[1] - a[1])[0][0];
    if (top === 'physical') return labels.physical || 'Physical';
    if (top === 'digital') return labels.digital || 'Digital';
    return labels.categories?.[top] || (top[0].toUpperCase() + top.slice(1));
  }
  function applyLabels() {
    for (const [unit, mat] of unitLabelMat) {
      mat.map?.dispose();
      mat.map = unitLabelTexture(unitText(unit));
      mat.needsUpdate = true;
    }
  }

  // ---------- mostrador, letrero y decoración ----------
  const counter = new Group(); counter.position.set(0, 0, COUNTER.z);
  const body = new Mesh(own(new CylinderGeometry(COUNTER.r, COUNTER.r, 1.12, 48, 1, false, -Math.PI / 2, Math.PI)), M.counter); body.position.y = 0.6;
  const cTop = new Mesh(own(new CylinderGeometry(COUNTER.r + 0.08, COUNTER.r + 0.08, 0.07, 48, 1, false, -Math.PI / 2, Math.PI)), M.top); cTop.position.y = 1.18;
  const ledArc = new Mesh(own(new TorusGeometry(COUNTER.r + 0.01, 0.025, 6, 64, Math.PI).rotateX(Math.PI / 2)), M.orange); ledArc.position.y = 0.98;
  const baseArc = new Mesh(own(new TorusGeometry(COUNTER.r - 0.05, 0.03, 6, 64, Math.PI).rotateX(Math.PI / 2)), M.orange); baseArc.position.y = 0.05;
  const monitor = new Mesh(own(new BoxGeometry(0.9, 0.55, 0.05)), M.black); monitor.position.set(-0.3, 1.62, -0.6); monitor.rotation.x = -0.12;
  const mStand = new Mesh(own(new BoxGeometry(0.08, 0.3, 0.08)), M.black); mStand.position.set(-0.3, 1.32, -0.62);
  const vase = new Mesh(own(new LatheGeometry([new Vector2(0, 0), new Vector2(0.16, 0.02), new Vector2(0.2, 0.2), new Vector2(0.12, 0.42), new Vector2(0.06, 0.5)], 18)), M.ceramic); vase.position.set(1.05, 1.21, -0.3);
  counter.add(body, cTop, ledArc, baseArc, monitor, mStand, vase);
  const twig = own(new SphereGeometry(0.035, 6, 6));
  for (let i = 0; i < 26; i++) { const t = new Mesh(twig, M.orange); const a = Math.random() * Math.PI * 2; const r = Math.random() * 0.3; t.position.set(1.05 + Math.cos(a) * r, 1.8 + Math.random() * 0.45, -0.3 + Math.sin(a) * r); counter.add(t); }
  room.add(counter);
  // letrero: logo + nombre + «B-Mall»
  const signT = own(tex(1024, 512, (x, w, h) => {
    x.clearRect(0, 0, w, h); x.textAlign = 'center'; x.textBaseline = 'middle';
    x.shadowColor = 'rgba(255,190,130,.75)'; x.shadowBlur = 26;
    x.fillStyle = '#FFE6CC'; x.font = `800 112px ${FONT}`;
    const name = store.name || 'B-Mall';
    const words = name.split(' ');
    if (name.length > 14 && words.length > 1) { const mid = Math.ceil(words.length / 2); x.fillText(words.slice(0, mid).join(' '), w / 2, 210, w - 60); x.fillText(words.slice(mid).join(' '), w / 2, 330, w - 60); } else x.fillText(name, w / 2, 260, w - 60);
    x.shadowBlur = 0; x.fillStyle = 'rgba(245,232,213,.85)'; x.font = `600 40px ${FONT}`; x.fillText('B-Mall', w / 2, 440);
  }));
  const sign = new Mesh(own(new PlaneGeometry(4.4, 2.2)), own(new MeshBasicMaterial({ map: signT, transparent: true, depthWrite: false })));
  sign.position.set(0, 3.2, -B_D / 2 + 0.06);
  const logo = new Mesh(own(new CircleGeometry(0.42, 40)), own(new MeshBasicMaterial({ map: logoTex, transparent: true })));
  logo.position.set(0, 4.6, -B_D / 2 + 0.07);
  const logoRing = new Mesh(own(new TorusGeometry(0.47, 0.03, 8, 48)), M.orange); logoRing.position.copy(logo.position);
  room.add(sign, logo, logoRing);
  // nichos con objetos a los lados del letrero
  const niche = own(new BoxGeometry(1.2, 0.05, 0.5));
  for (const sx of [-3.55, 3.55]) {
    for (const y of [1.3, 2.4, 3.5]) {
      const b = new Mesh(niche, M.shelf); b.position.set(sx, y, -B_D / 2 + 0.3); room.add(b);
      const l = new Mesh(own(new BoxGeometry(1.1, 0.015, 0.03)), M.led); l.position.set(sx, y + 1.0, -B_D / 2 + 0.52); room.add(l);
    }
    const pot = new Mesh(own(new CylinderGeometry(0.16, 0.12, 0.3, 14)), M.ceramic); pot.position.set(sx - 0.3, 1.48, -B_D / 2 + 0.3);
    const ball = new Mesh(own(new SphereGeometry(0.17, 16, 12)), M.led); ball.position.set(sx + 0.25, 2.6, -B_D / 2 + 0.3);
    room.add(pot, ball);
  }
  // plantas colgantes sobre los muebles de la izquierda y una planta junto al mostrador
  const leafG = own(new SphereGeometry(0.12, 6, 5));
  const hang = (x, z) => {
    const g = new Group(); g.position.set(x, 4.62, z);
    for (let i = 0; i < 40; i++) { const m = new Mesh(leafG, i % 3 ? M.leaf : M.leaf2); const a = Math.random() * Math.PI * 2; const r = Math.random() * 0.55; m.position.set(Math.cos(a) * r * 0.6, -Math.random() * 1.6 * (1 - r), Math.sin(a) * r); m.scale.set(1, 0.6, 1.4); g.add(m); }
    const pot = new Mesh(own(new CylinderGeometry(0.28, 0.22, 0.34, 14)), M.ceramic); pot.position.y = 0.15; g.add(pot);
    room.add(g);
  };
  hang(-WALL_X + 0.1, UNITS_Z[0]); hang(-WALL_X + 0.1, UNITS_Z[UNITS_Z.length - 1]); hang(WALL_X - 0.1, UNITS_Z[1]);
  const plant = new Group(); plant.position.set(2.9, 0, COUNTER.z + 2.2);
  const pPot = new Mesh(own(new CylinderGeometry(0.38, 0.3, 0.7, 16)), M.ceramic); pPot.position.y = 0.35; plant.add(pPot);
  for (let i = 0; i < 46; i++) { const m = new Mesh(leafG, i % 2 ? M.leaf : M.leaf2); const a = Math.random() * Math.PI * 2; const h = 0.8 + Math.random() * 1.6; m.position.set(Math.cos(a) * 0.45 * (h / 2.4), h, Math.sin(a) * 0.45 * (h / 2.4)); m.scale.setScalar(1.6); plant.add(m); }
  room.add(plant);
  // alfombra y puf
  const rugT = own(tex(256, 512, (x, w, h) => {
    x.fillStyle = '#B9AA95'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { x.fillStyle = Math.random() < 0.5 ? 'rgba(90,75,60,.18)' : 'rgba(255,245,230,.16)'; x.fillRect(Math.random() * w, Math.random() * h, 2, 1); }
    x.strokeStyle = 'rgba(80,66,52,.35)'; x.lineWidth = 6; x.strokeRect(10, 10, w - 20, h - 20);
  }));
  const rug = new Mesh(own(new PlaneGeometry(2.4, 9).rotateX(-Math.PI / 2)), own(new MeshStandardMaterial({ map: rugT, roughness: 1 })));
  rug.position.set(0, 0.012, 1.5);
  const pouf = new Mesh(own(new CylinderGeometry(0.75, 0.8, 0.55, 28)), M.fabric); pouf.position.set(2.5, 0.28, B_D / 2 - 2.2);
  room.add(rug, pouf);

  // ---------- productos en las repisas ----------
  const slotPos = (id) => {
    const [side, u, l, k] = id.split('-');
    const sgn = side === 'L' ? -1 : 1;
    return {
      side, sgn,
      x: sgn * (WALL_X - 0.02),
      y: LEVELS[+l],
      z: UNITS_Z[+u] + (-1 + +k) * (UNIT_LEN / 3),
    };
  };
  const SLOT_W = UNIT_LEN / 3 - 0.12;
  const hitGeo = own(new BoxGeometry(DEPTH - 0.1, 0.86, SLOT_W));
  const emptyT = own(tex(128, 128, (x, w, h) => {
    x.strokeStyle = 'rgba(255,140,60,.9)'; x.setLineDash([10, 8]); x.lineWidth = 5; x.strokeRect(8, 8, w - 16, h - 16);
    x.setLineDash([]); x.lineWidth = 8; x.lineCap = 'round'; x.beginPath(); x.moveTo(w / 2, 40); x.lineTo(w / 2, 88); x.moveTo(40, h / 2); x.lineTo(88, h / 2); x.stroke();
  }));
  const emptyGeo = own(new PlaneGeometry(SLOT_W * 0.8, 0.7));
  const selT = own(tex(256, 256, (x, w, h) => {
    x.clearRect(0, 0, w, h); x.shadowColor = '#FF7000'; x.shadowBlur = 22; x.strokeStyle = '#FF8A2B'; x.lineWidth = 9;
    x.beginPath(); x.roundRect(22, 22, w - 44, h - 44, 26); x.stroke();
  }));
  const sel = new Mesh(own(new PlaneGeometry(SLOT_W + 0.2, 1.0)), own(new MeshBasicMaterial({ map: selT, transparent: true, depthWrite: false, blending: dark ? AdditiveBlending : NormalBlending })));
  sel.visible = false;
  room.add(sel);

  const coverCache = new Map();
  function digitalCover(p) {
    if (coverCache.has(p.id)) return coverCache.get(p.id);
    const t = own(tex(300, 400, (x, w, hh) => drawDigitalCover(x, w, hh, p)));
    if (p.image) {
      loader.load(p.image, (img) => {
        const c = t.image.getContext('2d');
        c.save(); c.beginPath(); c.roundRect(0, 0, 300, 400, 22); c.clip(); cover(c, img.image, 0, 0, 300, 400); c.restore();
        t.needsUpdate = true; img.dispose();
      }, undefined, () => {});
    }
    coverCache.set(p.id, t);
    return t;
  }
  const photoCache = new Map();
  function photoTexture(p) {
    if (photoCache.has(p.id)) return photoCache.get(p.id);
    const t = own(tex(256, 256, (x, w) => { x.fillStyle = '#F5E8D5'; x.beginPath(); x.roundRect(0, 0, w, w, 24); x.fill(); x.fillStyle = '#FF7000'; x.font = `800 110px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText((p.title || '?')[0].toUpperCase(), w / 2, w / 2 + 6); }));
    if (p.image) loader.load(p.image, (img) => { const c = t.image.getContext('2d'); c.save(); c.beginPath(); c.roundRect(0, 0, 256, 256, 24); c.clip(); cover(c, img.image, 0, 0, 256, 256); c.restore(); t.needsUpdate = true; img.dispose(); }, undefined, () => {});
    photoCache.set(p.id, t);
    return t;
  }
  // objeto de cerámica de muestra (solo para productos físicos sin foto ni modelo)
  const sampleGeos = [
    own(new LatheGeometry([new Vector2(0, 0), new Vector2(0.22, 0), new Vector2(0.26, 0.18), new Vector2(0.14, 0.5), new Vector2(0.1, 0.62)], 22)),
    own(new LatheGeometry([new Vector2(0, 0), new Vector2(0.2, 0), new Vector2(0.2, 0.36), new Vector2(0, 0.36)], 22)),
    own(new TorusGeometry(0.2, 0.09, 12, 24)),
  ];
  const spinItems = [];
  const cardGeo = own(new PlaneGeometry(0.56, 0.75));
  const cardStand = own(new BoxGeometry(0.5, 0.05, 0.16));
  const photoGeo = own(new PlaneGeometry(0.62, 0.62));
  const plinth = own(new BoxGeometry(0.5, 0.08, 0.36));

  const itemsGroup = new Group();
  room.add(itemsGroup);
  let pickables = [];
  const slotObjs = new Map();
  function buildSlot(id) {
    const pos = slotPos(id);
    const g = new Group();
    g.position.set(pos.x, pos.y, pos.z);
    g.rotation.y = -pos.sgn * (Math.PI / 2 - 0.55); // mira al pasillo, girado hacia la entrada (se ve de frente al llegar)
    const pid = layout.slots[id];
    const p = pid ? byPid.get(pid) : null;
    const hit = new Mesh(hitGeo, M.hit);
    hit.rotation.y = Math.PI / 2;
    hit.position.set(0, 0.44, 0);
    hit.userData = { itemId: id, ...(p ? { productId: p.id } : {}) };
    g.add(hit);
    pickables.push(hit);
    const mark = (o) => { o.userData = { itemId: id, ...(p ? { productId: p.id } : {}) }; pickables.push(o); return o; };
    if (!p) {
      if (editing) { const e = new Mesh(emptyGeo, own(new MeshBasicMaterial({ map: emptyT, transparent: true, depthWrite: false }))); e.position.set(0, 0.42, 0.1); g.add(mark(e)); }
    } else if (kindOf(p) === 'digital') {
      const st = new Mesh(cardStand, M.stand); st.position.set(0, 0.03, 0.08); g.add(st);
      const card = new Mesh(cardGeo, own(new MeshBasicMaterial({ map: digitalCover(p), transparent: true })));
      card.position.set(0, 0.42, 0.02); card.rotation.x = -0.14;
      g.add(mark(card));
    } else {
      const m3 = p.model_3d;
      if (m3 && m3.type === 'spin' && Array.isArray(m3.frames) && m3.frames.length) {
        const mat = own(new MeshBasicMaterial({ transparent: true, alphaTest: 0.02 }));
        const s = m3.scale || 1;
        const plane = new Mesh(own(new PlaneGeometry(0.78 * s, 0.78 * s)), mat);
        plane.position.set(0, 0.39 * s + (m3.position?.[1] || 0), 0);
        g.add(mark(plane));
        spinItems.push({ plane, group: g, frames: m3.frames, angles: m3.angles || m3.frames.map((_, i) => (i * 360) / m3.frames.length), rot: m3.rotation?.[1] || 0, cache: new Map(), cur: -1, mat });
      } else if (m3 && m3.type === 'mesh' && m3.url) {
        const holder = new Group(); holder.position.y = 0.02; g.add(holder);
        import('three/examples/jsm/loaders/GLTFLoader.js').then(({ GLTFLoader }) => new GLTFLoader().load(m3.url, (gltf) => {
          const obj = gltf.scene;
          // encajar en el espacio de la repisa
          obj.updateMatrixWorld(true);
          const b = new Vector3(); const min = new Vector3(Infinity, Infinity, Infinity); const max = new Vector3(-Infinity, -Infinity, -Infinity);
          obj.traverse((o) => { if (o.isMesh) { o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); min.min(bb.min); max.max(bb.max); } });
          b.subVectors(max, min);
          const k = (0.8 / Math.max(b.x, b.y, b.z, 0.001)) * (m3.scale || 1);
          obj.scale.setScalar(k);
          obj.position.set(-(min.x + max.x) / 2 * k + (m3.position?.[0] || 0), -min.y * k + (m3.position?.[1] || 0), -(min.z + max.z) / 2 * k + (m3.position?.[2] || 0));
          obj.rotation.set(m3.rotation?.[0] || 0, m3.rotation?.[1] || 0, m3.rotation?.[2] || 0);
          obj.traverse((o) => { if (o.isMesh) mark(o); });
          holder.add(obj);
        }, undefined, () => {})).catch(() => {});
      } else if (p.image) {
        const pl = new Mesh(plinth, M.ceramic); pl.position.set(0, 0.04, 0.02); g.add(pl);
        const ph = new Mesh(photoGeo, own(new MeshBasicMaterial({ map: photoTexture(p), transparent: true })));
        ph.position.set(0, 0.42, 0); ph.rotation.x = -0.06;
        g.add(mark(ph));
      } else {
        const geo = sampleGeos[hash(p.id) % sampleGeos.length];
        const o = new Mesh(geo, M.ceramic);
        if (geo.type === 'TorusGeometry') { o.position.y = 0.3; } else o.position.y = 0.01;
        g.add(mark(o));
      }
    }
    itemsGroup.add(g);
    slotObjs.set(id, { group: g, pos });
  }
  function rebuild() {
    for (const s of spinItems) for (const t of s.cache.values()) t.dispose?.();
    spinItems.length = 0;
    itemsGroup.clear();
    slotObjs.clear();
    pickables = [];
    for (const id of ALL_SLOTS) buildSlot(id);
    applyLabels();
  }
  rebuild();

  // ---------- B-Card del dueño y salida ----------
  const bcT = own(tex(360, 512, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#FF8A2B'); g.addColorStop(1, '#E35A00');
    c.fillStyle = g; c.beginPath(); c.roundRect(0, 0, w, h, 36); c.fill();
    c.fillStyle = '#fff'; c.textAlign = 'left'; c.font = `900 54px ${FONT}`; c.fillText('B-Card', 30, 86);
    c.fillStyle = '#FFFFFF'; c.beginPath(); c.arc(w / 2, 210, 70, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#FF7000'; c.font = `900 72px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(((store.ownerName || store.name || 'B')[0] || 'B').toUpperCase(), w / 2, 214);
    c.fillStyle = '#fff'; c.font = `800 38px ${FONT}`; c.textBaseline = 'alphabetic'; c.fillText(store.ownerName || store.name, w / 2, 340, w - 40);
    c.fillStyle = '#333'; c.beginPath(); c.roundRect(60, 420, w - 120, 58, 29); c.fill();
    c.fillStyle = '#fff'; c.font = `800 28px ${FONT}`; c.fillText(labels.tapCard || 'Tap to open', w / 2, 458, w - 140);
  }));
  const bcard = new Mesh(own(new PlaneGeometry(0.62, 0.88)), own(new MeshBasicMaterial({ map: bcT, transparent: true, side: DoubleSide })));
  bcard.position.set(1.1, 1.66, COUNTER.z + 1.6);
  bcard.rotation.x = -0.35;
  bcard.userData = { bcard: true };
  const bcStand = new Mesh(own(new BoxGeometry(0.5, 0.05, 0.2)), M.stand); bcStand.position.set(1.1, 1.24, COUNTER.z + 1.62);
  room.add(bcard, bcStand);
  const pad = new Mesh(own(new CircleGeometry(1.3, 40).rotateX(-Math.PI / 2)), own(new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })));
  pad.position.set(0, 0.03, B_D / 2 - 0.6);
  pad.userData = { exit: true };
  room.add(pad);

  let selected = null;
  const obstacles = [{ x: 0, z: COUNTER.z, r: COUNTER.r + 0.6 }, { x: 2.5, z: B_D / 2 - 2.2, r: 1.1 }, { x: 2.9, z: COUNTER.z + 2.2, r: 0.75 }];
  const lim = WALL_X - DEPTH - 0.55;

  const view = new Vector3();
  return {
    style: 'boutique',
    bounds: { hw: B_W / 2, hd: B_D / 2 }, // medidas del local (rectangular): la cámara nunca sale de estas paredes
    group: room,
    get pickables() { return [...pickables, bcard, pad]; },
    get obstacles() { return obstacles; },
    floor,
    spawn: { x: 0, z: B_D / 2 - 5.2 }, // un poco adentro: la cámara cabe detrás de ti sin salir por la vitrina
    camOffset: new Vector3(0, 0.75, 5.0),
    fov: (aspect) => (aspect < 0.8 ? 74 : 60),
    constrain(p) {
      p.x = Math.max(-lim, Math.min(lim, p.x));
      const zMax = Math.abs(p.x) < 1.6 ? B_D / 2 - 0.2 : B_D / 2 - 0.9;
      p.y = Math.max(-B_D / 2 + 0.9, Math.min(zMax, p.y));
    },
    getLayout: () => JSON.parse(JSON.stringify(layout)),
    get selectedId() { return selected; },
    setEditing(on) { editing = !!on; rebuild(); },
    select(id) {
      selected = id && slotObjs.has(id) ? id : null;
      sel.visible = Boolean(selected);
      if (selected) {
        const { pos } = slotObjs.get(selected);
        sel.position.set(pos.x - pos.sgn * 0.47, pos.y + 0.44, pos.z);
        sel.rotation.set(0, -pos.sgn * (Math.PI / 2 - 0.55), 0);
        const pid = layout.slots[selected] || null;
        return { id: selected, kind: 'slot', pid, side: pos.side, unit: selected.split('-').slice(0, 2).join('-'), label: unitText(selected.split('-').slice(0, 2).join('-')) };
      }
      return null;
    },
    /** Resalta el espacio del producto (lo que el visitante abrió). */
    highlightProduct(pid) {
      const id = pid ? Object.keys(layout.slots).find((k) => layout.slots[k] === String(pid)) : null;
      return this.select(id || null);
    },
    assign(pid) {
      if (!selected) return;
      const key = pid ? String(pid) : null;
      if (key) for (const k of Object.keys(layout.slots)) if (layout.slots[k] === key) delete layout.slots[k]; // un producto en un solo lugar
      if (key && byPid.has(key)) layout.slots[selected] = key; else delete layout.slots[selected];
      rebuild();
    },
    autoArrange() { layout = { ...layout, slots: autoSlots(products) }; rebuild(); },
    setLabel(unit, text) { if (/^[LR]-\d$/.test(unit)) { if (text) layout.labels[unit] = String(text).slice(0, 28); else delete layout.labels[unit]; applyLabels(); } },
    // del diseño clásico: en la boutique no aplican (no se borra la función)
    moveSelected() {}, rotateSelected() {}, setDisplay() {}, addDecor() { return null; }, setWalls() {}, setFloor() {},
    removeSelected() { if (selected && layout.slots[selected]) { delete layout.slots[selected]; rebuild(); } },
    resetLayout() { this.autoArrange(); this.select(null); },
    commit() {},
    /** posición de quien camina (para abrir la puerta de vidrio al acercarse a la salida) */
    setVisitor(x, z) { visitor = { x, z }; },
    update(t, camera) {
      const near = visitor && visitor.z > B_D / 2 - 3.6 && Math.abs(visitor.x) < 2.6 ? 1 : 0;
      if (exitK !== near) { exitK += Math.sign(near - exitK) * Math.min(Math.abs(near - exitK), 0.05); for (const lg of exitLeaves) lg.position.x = lg.userData.sx * (0.72 + 1.32 * exitK); }
      // vista 360°: muestra la foto tomada desde el ángulo en que la persona mira el producto
      for (const s of spinItems) {
        s.group.getWorldPosition(view);
        const ang = (((Math.atan2(camera.position.x - view.x, camera.position.z - view.z) - s.group.rotation.y - s.rot) * 180) / Math.PI % 360 + 360) % 360;
        let best = 0; let bd = 999;
        s.angles.forEach((a, i) => { const d = Math.min(Math.abs(a - ang), 360 - Math.abs(a - ang)); if (d < bd) { bd = d; best = i; } });
        if (best !== s.cur) {
          s.cur = best;
          if (!s.cache.has(best)) { const tx = loader.load(s.frames[best]); tx.colorSpace = SRGBColorSpace; s.cache.set(best, tx); }
          s.mat.map = s.cache.get(best); s.mat.needsUpdate = true;
        }
        s.plane.rotation.y = Math.atan2(camera.position.x - view.x, camera.position.z - view.z) - s.group.rotation.y;
      }
      if (sel.visible) sel.material.opacity = 0.7 + 0.3 * Math.sin(t * 4);
    },
    dispose() {
      for (const s of spinItems) for (const tx of s.cache.values()) tx.dispose?.();
      for (const o of owned) o.dispose?.();
    },
  };
}
