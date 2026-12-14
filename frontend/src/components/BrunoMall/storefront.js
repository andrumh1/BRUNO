// B-Mall · fachadas de tienda (módulo dentro del Mall), según las imágenes de referencia BRUNO
// (Boutique · Galería · Estudio y las fachadas por sector).
// Cada tienda: zócalo de mármol con esquinas redondeadas y escalón al pasillo, pilastras acanaladas,
// letrero grafito con el nombre y banda naranja, vitrina con marcos finos, puertas corredizas de vidrio,
// cornisa crema con techo grafito, maceteros cuadrados con plantas, luz cálida en el techo y un interior según el diseño:
//   boutique (percheros con ropa, maniquí, mesa) · galería (cuadros, pedestales, rieles de luz) · estudio (biblioteca, escritorio, sillas).
// Acentos por sector: moda (marco naranja + listones de madera + lámparas globo) · belleza (arco rosa) ·
// gastronomía (toldo a rayas + plantas en el techo + pizarra) · tecnología (portal azul + pantalla) · hogar/servicios (listones de madera).
// Personalización (Personalizar tienda): design, material (mármol, madera, concreto, vidrio), furniture (minimal, cálido, industrial), accent, size.
// Geometrías y materiales compartidos; solo el letrero es una textura propia por tienda.
import {
  AdditiveBlending, BackSide, BoxGeometry, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, ExtrudeGeometry, Float32BufferAttribute, Group,
  ConeGeometry, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Points, PointsMaterial, RepeatWrapping, Shape, SphereGeometry, SRGBColorSpace, TorusGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { applyPbr } from './materials';

export const SECTORS = ['moda', 'belleza', 'gastronomia', 'tecnologia', 'hogar', 'servicios'];
export const DESIGNS = ['boutique', 'galeria', 'estudio'];

export function sectorOf(s) {
  if (s?.sector && SECTORS.includes(s.sector)) return s.sector;
  if (s?.space?.sector && SECTORS.includes(s.space.sector)) return s.space.sector;
  const t = `${s?.subcategory || ''} ${s?.name || ''} ${s?.theme || ''}`.toLowerCase();
  if (/belle|beaut|uña|nail|spa|cosm|maquill|salon|glow/.test(t)) return 'belleza';
  if (/restaur|comida|food|caf[eé]|burger|taco|pizza|gastr|cocina|panader|bar\b|sushi/.test(t)) return 'gastronomia';
  if (/tech|tecno|electr|celular|comput|gamer|gadget/.test(t)) return 'tecnologia';
  if (/hogar|home|casa|muebl|deco/.test(t)) return 'hogar';
  if (s?.category === 'services' || /servic|contad|abogad|consult|taller|fix|clinic/.test(t)) return 'servicios';
  return 'moda';
}
/** Diseño del interior: el que eligió la tienda; si no, uno acorde al sector. */
export function designOf(s) {
  const d = s?.space?.design;
  if (DESIGNS.includes(d)) return d;
  const sec = sectorOf(s);
  return sec === 'servicios' || sec === 'tecnologia' ? 'estudio' : sec === 'hogar' || sec === 'belleza' ? 'galeria' : 'boutique';
}

const SECTOR_LOOK = {
  moda: { frame: '#FF7000', wall: '#EFE6DA', inside: '#FFE7CC', accent: '#2F2F2F' },
  belleza: { frame: '#E2B9B2', wall: '#F2DCD8', inside: '#FFEAE4', accent: '#D9A8A2' },
  gastronomia: { frame: '#3A3A3A', wall: '#F3EEE6', inside: '#FFE3C2', accent: '#FF7000' },
  tecnologia: { frame: '#2438A8', wall: '#EEF0F2', inside: '#F3F6FF', accent: '#2438A8' },
  hogar: { frame: '#9A6A3E', wall: '#E8D8C2', inside: '#FFE6C8', accent: '#B07A45' },
  servicios: { frame: '#4A4642', wall: '#EDE6DC', inside: '#FFEBD3', accent: '#B07A45' },
};

export const MOD = { w: 5.4, h: 3.5, d: 3.4 };
const PLINTH_H = 0.16;

function roundedShape(w, d, r) {
  const s = new Shape();
  const x = -w / 2; const y = -d / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + d - r); s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d); s.quadraticCurveTo(x, y + d, x, y + d - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
/** Une piezas (geometría + color + transformación) en una sola malla con colores por vértice: una llamada de dibujo. */
function merged(parts) {
  const geos = parts.map(([geo, color, [x = 0, y = 0, z = 0] = [], [sx = 1, sy = 1, sz = 1] = [], ry = 0]) => {
    const g = geo.clone().scale(sx, sy, sz);
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    const n = g.attributes.position.count;
    const c = new Color(color); const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    g.setAttribute('color', new Float32BufferAttribute(arr, 3));
    return g.index ? g.toNonIndexed() : g;
  });
  for (const g of geos) for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'uv'].includes(k)) g.deleteAttribute(k);
  const out = mergeGeometries(geos, false) || new BufferGeometry();
  geos.forEach((g) => g.dispose());
  return out;
}

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}

let shared = null;
function getShared() {
  if (shared) return shared;
  const { w, h, d } = MOD;
  const B = (x, y, z) => new BoxGeometry(x, y, z);
  const g = {
    shell: B(w, h, d).translate(0, h / 2, -d / 2),           // volumen invisible: zona táctil de la fachada
    wallSide: B(0.14, h, d).translate(0, h / 2, -d / 2),       // paredes reales con grosor: se ven bien por fuera y por dentro
    wallBack: B(w, h, 0.14).translate(0, h / 2, -d + 0.07),
    ceiling: B(w, 0.1, d).translate(0, h - 0.05, -d / 2),
    sideWin: B(0.04, 1.9, 1.7),
    sideWinFrame: B(0.05, 2.06, 1.86),
    sideStrip: B(0.05, h - 0.2, 0.3),
    skirt: B(0.18, 0.14, d + 0.04).translate(0, 0.07, -d / 2),
    skirtBack: B(w + 0.04, 0.14, 0.18).translate(0, 0.07, -d),
    floor: new PlaneGeometry(w - 0.3, d - 0.3).rotateX(-Math.PI / 2).translate(0, PLINTH_H + 0.02, -d / 2),
    plinth: new ExtrudeGeometry(roundedShape(w + 0.84, d + 1.9, 0.5), { depth: PLINTH_H, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2, curveSegments: 6 })
      .rotateX(-Math.PI / 2).translate(0, 0, -d / 2 + 0.45),
    cornice: B(w + 0.46, 0.34, d + 0.4).translate(0, h + 0.17, -d / 2 + 0.05),
    roofInset: new PlaneGeometry(w - 0.3, d - 0.3).rotateX(-Math.PI / 2).translate(0, h + 0.345, -d / 2),
    ceilingGlow: new PlaneGeometry(w - 1.6, d - 1.4).rotateX(Math.PI / 2).translate(0, h - 0.06, -d / 2),
    sign: B(w - 0.9, 0.62, 0.14).translate(0, h - 0.31, 0.08),
    band: B(w - 0.9, 0.08, 0.16).translate(0, h - 0.66, 0.08),
    pil: B(0.48, h, 0.26).translate(0, h / 2, 0.1),
    glass: new PlaneGeometry(1, 1).translate(0, 0.5, 0),
    mullV: B(0.06, 1, 0.08).translate(0, 0.5, 0),
    mullH: B(1, 0.06, 0.08),
    jamb: B(0.12, h - 0.72, 0.16).translate(0, (h - 0.72) / 2, 0),
    lintel: B(1.82, 0.12, 0.16),
    stripe: B(1, 0.08, 1.15),
    slat: B(0.08, h - 0.2, 0.08).translate(0, (h - 0.2) / 2, 0),
    planter: B(0.62, 0.52, 0.62).translate(0, 0.26, 0),
    leaf: new PlaneGeometry(0.76, h - 0.8).translate(0, (h - 0.8) / 2, 0),
    leafRail: B(0.76, 0.05, 0.05),
    leafPost: B(0.05, h - 0.8, 0.05).translate(0, (h - 0.8) / 2, 0),
    handle: B(0.03, 0.55, 0.05).translate(0, 1.05, 0.04),
    plaque: new PlaneGeometry(0.9, 0.34),
    pool: new PlaneGeometry(4.6, 2.4).rotateX(-Math.PI / 2),
    arch: new TorusGeometry(0.95, 0.09, 8, 24, Math.PI),
    globe: new SphereGeometry(0.16, 14, 10),
    cord: new CylinderGeometry(0.008, 0.008, 1, 4).translate(0, -0.5, 0),
    screen: new PlaneGeometry(1.5, 0.85),
    art: new PlaneGeometry(0.8, 1.0),
    board: B(0.5, 0.75, 0.04),
    // vendedor en el mostrador (figura sencilla y liviana)
    vBody: new CylinderGeometry(0.2, 0.26, 0.95, 12).translate(0, 0.95 / 2 + 0.7, 0),
    vLegs: new CylinderGeometry(0.17, 0.15, 0.7, 10).translate(0, 0.35, 0),
    vHead: new SphereGeometry(0.19, 16, 12).translate(0, 1.86, 0),
    vHair: new SphereGeometry(0.2, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 1.9, -0.01),
  };
  // planta frondosa: varias esferas facetadas en una sola malla
  const ico = new IcosahedronGeometry(1, 1);
  g.bush = merged([[ico, '#4E9A3C', [0, 0.78, 0], [0.3, 0.28, 0.3]], [ico, '#5FAE48', [0.17, 0.68, 0.08], [0.2, 0.2, 0.2]], [ico, '#3F8A31', [-0.16, 0.7, -0.06], [0.22, 0.2, 0.22]],
    [ico, '#57A443', [0.04, 0.95, -0.1], [0.18, 0.18, 0.18]], [ico, '#468F36', [-0.08, 0.66, 0.16], [0.17, 0.15, 0.17]]]);
  g.tallPlant = merged([[new CylinderGeometry(0.03, 0.04, 1.2, 5), '#6B4A2E', [0, 0.6, 0]], [ico, '#4E9A3C', [0, 1.35, 0], [0.34, 0.4, 0.34]], [ico, '#5FAE48', [0.16, 1.15, 0.05], [0.2, 0.22, 0.2]],
    [ico, '#3F8A31', [-0.14, 1.55, 0], [0.2, 0.22, 0.2]], [new CylinderGeometry(0.22, 0.17, 0.42, 10), '#F1ECE4', [0, 0.21, 0]]]);
  const box = new BoxGeometry(1, 1, 1); const cyl = new CylinderGeometry(1, 1, 1, 10); const sph = new SphereGeometry(1, 12, 8);
  // ---- interiores ----
  const garments = ['#F5F0E8', '#D9C7B0', '#2E2E2E', '#FF7000', '#BFA48A', '#E9E2D6', '#7A8A9A'];
  const rack = (x, z, ry) => {
    const p = [[box, '#B9A27E', [0, 1.62, 0], [1.5, 0.04, 0.04]], [cyl, '#B9A27E', [-0.72, 0.81, 0], [0.025, 1.62, 0.025]], [cyl, '#B9A27E', [0.72, 0.81, 0], [0.025, 1.62, 0.025]],
      [box, '#CBB797', [0, 0.04, 0], [1.6, 0.06, 0.42]]];
    for (let i = 0; i < 7; i++) p.push([box, garments[(i * 3 + Math.round(x * 2)) % garments.length], [-0.6 + i * 0.2, 1.18, 0], [0.06, 0.82 - (i % 3) * 0.08, 0.44]]);
    return p.map(([gg, c, [px, py, pz], sc, r]) => { const cs = Math.cos(ry); const sn = Math.sin(ry); return [gg, c, [x + px * cs + pz * sn, py, z - px * sn + pz * cs], sc, (r || 0) + ry]; });
  };
  g.boutique = merged([
    ...rack(-w / 2 + 0.55, -d / 2 - 0.1, Math.PI / 2), ...rack(w / 2 - 0.55, -d / 2 - 0.1, -Math.PI / 2),
    [box, '#EFE6D8', [0, 0.38, -d / 2 + 0.2], [1.2, 0.5, 0.6]], [box, '#FF7000', [0.2, 0.66, -d / 2 + 0.2], [0.34, 0.08, 0.26]], [box, '#D9C7B0', [-0.25, 0.68, -d / 2 + 0.15], [0.3, 0.12, 0.24]],
    // maniquí
    [cyl, '#F4F1EC', [-1.3, 0.05, -0.75], [0.22, 0.06, 0.22]], [cyl, '#CFC6B8', [-1.3, 0.6, -0.75], [0.02, 1.1, 0.02]], [cyl, '#F4F1EC', [-1.3, 1.35, -0.75], [0.2, 0.62, 0.15]], [sph, '#F4F1EC', [-1.3, 1.83, -0.75], [0.13, 0.15, 0.13]],
    // espejo de cuerpo entero al fondo
    [box, '#B39B7C', [1.25, 1.05, -d + 0.22], [0.62, 1.9, 0.05]], [box, '#DCE7EC', [1.25, 1.05, -d + 0.25], [0.52, 1.78, 0.02]],
  ]);
  const frames = ['#2E2A26', '#C9A27A', '#2E2A26'];
  g.galeria = merged([
    ...[-1.45, 0, 1.45].map((x, i) => [box, frames[i], [x, 1.75, -d + 0.2], [0.92, 1.12, 0.05]]),
    [box, '#F7F4EF', [-1.3, 0.5, -1.45], [0.5, 1.0, 0.5]], [box, '#F7F4EF', [1.3, 0.4, -1.1], [0.5, 0.8, 0.5]],
    [sph, '#E7DCCB', [-1.3, 1.18, -1.45], [0.14, 0.2, 0.14]], [cyl, '#C9A27A', [1.3, 0.98, -1.1], [0.11, 0.38, 0.11]],
    [box, '#2A2826', [0, MOD.h - 0.3, -1.2], [w - 1.4, 0.05, 0.06]],
    ...[-1.6, -0.55, 0.55, 1.6].map((x) => [cyl, '#2A2826', [x, MOD.h - 0.42, -1.2], [0.06, 0.2, 0.06]]),
    [box, '#E9DFD0', [0, 0.25, -d / 2 + 0.3], [1.5, 0.4, 0.5]],
  ]);
  g.galeriaArt = [0, 1, 2].map((i) => canvasTex(160, 200, (x, W, H) => {
    const bgs = ['#E8D3B8', '#F2E6D6', '#D9B999']; const fg = ['#C46A2E', '#2E2A26', '#8E5B3A'];
    x.fillStyle = bgs[i]; x.fillRect(0, 0, W, H);
    x.fillStyle = fg[i];
    if (i === 0) { x.beginPath(); x.arc(W * 0.5, H * 0.45, W * 0.28, 0, Math.PI * 2); x.fill(); x.fillStyle = '#F7F0E6'; x.fillRect(0, H * 0.72, W, H * 0.28); }
    if (i === 1) { x.beginPath(); x.moveTo(W * 0.15, H * 0.85); x.quadraticCurveTo(W * 0.5, H * 0.1, W * 0.85, H * 0.85); x.fill(); }
    if (i === 2) { x.fillRect(W * 0.2, H * 0.2, W * 0.25, H * 0.6); x.fillStyle = '#F2E6D6'; x.fillRect(W * 0.5, H * 0.35, W * 0.3, H * 0.45); }
  }));
  const books = ['#C46A2E', '#2E2A26', '#E8D3B8', '#7A8A9A', '#FF7000', '#9A6A3E', '#F5F0E8'];
  const shelfUnit = (x) => {
    const p = [[box, '#D9C4A6', [x, 1.25, -d + 0.3], [1.1, 2.5, 0.05]], [box, '#C9B08E', [x - 0.55, 1.25, -d + 0.48], [0.05, 2.5, 0.4]], [box, '#C9B08E', [x + 0.55, 1.25, -d + 0.48], [0.05, 2.5, 0.4]]];
    for (let r = 0; r < 4; r++) {
      p.push([box, '#C9B08E', [x, 0.3 + r * 0.6, -d + 0.48], [1.1, 0.04, 0.4]]);
      for (let b = 0; b < 6; b++) p.push([box, books[(r * 5 + b + Math.round(x)) % books.length], [x - 0.4 + b * 0.13 + (r % 2) * 0.05, 0.3 + r * 0.6 + 0.17, -d + 0.48], [0.09, 0.3 - (b % 3) * 0.04, 0.26]]);
    }
    return p;
  };
  const chair = (x, z) => [[box, '#3A3632', [x, 0.46, z], [0.42, 0.05, 0.42]], [box, '#3A3632', [x, 0.75, z + 0.19], [0.42, 0.55, 0.04]],
    ...[[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]].map(([a, b]) => [cyl, '#2A2826', [x + a, 0.23, z + b], [0.02, 0.46, 0.02]])];
  g.estudio = merged([
    ...shelfUnit(-1.55), ...shelfUnit(1.55),
    [box, '#C9A27A', [0, 0.76, -1.55], [1.7, 0.05, 0.8]],
    ...[[-0.78, -0.33], [0.78, -0.33], [-0.78, 0.33], [0.78, 0.33]].map(([a, b]) => [cyl, '#2A2826', [a, 0.38, -1.55 + b], [0.025, 0.76, 0.025]]),
    ...chair(-0.45, -0.95), ...chair(0.45, -0.95),
    [box, '#2E2E2E', [0.35, 0.8, -1.7], [0.42, 0.02, 0.3]], [box, '#2E2E2E', [0.35, 0.95, -1.84], [0.42, 0.28, 0.02]],
    [cyl, '#2A2826', [-0.6, 0.8, -1.75], [0.08, 0.02, 0.08]], [cyl, '#2A2826', [-0.6, 1.0, -1.75], [0.012, 0.4, 0.012]], [sph, '#FFE7C2', [-0.55, 1.22, -1.7], [0.08, 0.06, 0.08]],
    [box, '#F2EBDF', [0, 1.95, -d + 0.27], [0.9, 0.55, 0.03]],
  ]);
  // ---- materiales ----
  const fluted = canvasTex(64, 16, (x, W, H) => { // pilastra acanalada: franjas verticales suaves
    x.fillStyle = '#EFE6DA'; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 4; i++) { const gx = x.createLinearGradient(i * 16, 0, i * 16 + 16, 0); gx.addColorStop(0, '#D9CDBD'); gx.addColorStop(0.45, '#FAF4EA'); gx.addColorStop(1, '#D2C5B3'); x.fillStyle = gx; x.fillRect(i * 16 + 1, 0, 14, H); }
  }, [1, 1]);
  const stone = canvasTex(256, 256, (x, W, H) => { // muro exterior: placas de travertino con juntas finas y vetas suaves
    x.fillStyle = '#EFE6DA'; x.fillRect(0, 0, W, H);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) {
      const off = r % 2 ? W / 4 : 0; const px = (c * W / 2 + off) % W; const py = r * H / 4;
      const tone = 232 + Math.floor(Math.random() * 14); x.fillStyle = `rgb(${tone + 7},${tone},${tone - 12})`;
      x.fillRect(px + 1, py + 1, W / 2 - 2, H / 4 - 2); if (px + W / 2 > W) x.fillRect(0, py + 1, px + W / 2 - W - 1, H / 4 - 2);
      x.strokeStyle = 'rgba(190,170,145,.35)'; x.lineWidth = 1;
      for (let v = 0; v < 3; v++) { x.beginPath(); const y0 = py + 6 + Math.random() * (H / 4 - 12); x.moveTo(px, y0); x.bezierCurveTo(px + 40, y0 - 6, px + 80, y0 + 8, px + W / 2, y0 + Math.random() * 6 - 3); x.stroke(); }
    }
    x.fillStyle = 'rgba(120,100,80,.7)';
    for (let r = 0; r <= 4; r++) x.fillRect(0, r * H / 4 - 1, W, 2);
  }, [1, 1]);
  const m = {
    pil: new MeshStandardMaterial({ map: fluted, roughness: 0.5, metalness: 0.02 }),
    ext: new MeshStandardMaterial({ map: stone, roughness: 0.55, metalness: 0.02 }),
    sideGlass: new MeshBasicMaterial({ map: canvasTex(170, 190, (x, W, H) => { // vitrina lateral iluminada: repisas con productos
      const gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#FFE7C6'); gr.addColorStop(1, '#F3CFA0'); x.fillStyle = gr; x.fillRect(0, 0, W, H);
      const cols = ['#FF7000', '#2E2A26', '#F5F0E8', '#C46A2E', '#7A8A9A', '#D9C7B0'];
      for (let r = 0; r < 3; r++) {
        const y = 52 + r * 56; x.fillStyle = '#B9A27E'; x.fillRect(8, y, W - 16, 5);
        for (let i = 0; i < 5; i++) { x.fillStyle = cols[(i + r * 2) % cols.length]; const bw = 14 + ((i * 7 + r * 5) % 12); const bh = 18 + ((i * 11 + r) % 20); x.fillRect(16 + i * 30, y - bh, bw, bh); }
      }
      const sh = x.createLinearGradient(0, 0, W, H); sh.addColorStop(0, 'rgba(255,255,255,.35)'); sh.addColorStop(0.35, 'rgba(255,255,255,0)'); sh.addColorStop(0.6, 'rgba(255,255,255,.12)'); sh.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = sh; x.fillRect(0, 0, W, H);
    }) }),
    skirt: new MeshStandardMaterial({ color: '#3B3836', roughness: 0.5, metalness: 0.2 }),
    hit: new MeshBasicMaterial({ visible: false }),
    sign: new MeshStandardMaterial({ color: '#3B3836', roughness: 0.45, metalness: 0.25 }),
    band: new MeshBasicMaterial({ color: '#FF7000' }),
    glass: new MeshStandardMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.14, roughness: 0.04, metalness: 0.1, depthWrite: false }),
    frame: new MeshStandardMaterial({ color: '#2B2A29', roughness: 0.35, metalness: 0.6 }),
    roof: new MeshStandardMaterial({ color: '#4A4644', roughness: 0.8 }),
    cornice: new MeshStandardMaterial({ color: '#EFE6DA', roughness: 0.55 }),
    glow: new MeshBasicMaterial({ color: '#FFF2DC' }),
    glowOff: new MeshBasicMaterial({ color: '#4A4440' }),
    planter: new MeshStandardMaterial({ color: '#F1ECE4', roughness: 0.55 }),
    plant: new MeshStandardMaterial({ vertexColors: true, roughness: 0.75, flatShading: true }),
    deco: new MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: new Color('#2A1A08'), emissiveIntensity: 0.4 }),
    decoOff: new MeshStandardMaterial({ vertexColors: true, roughness: 0.8, color: '#6A625A' }),
    stripeA: new MeshBasicMaterial({ color: '#FF7000' }),
    stripeB: new MeshBasicMaterial({ color: '#FFF7EE' }),
    glassShut: new MeshStandardMaterial({ color: '#141414', transparent: true, opacity: 0.62, roughness: 0.08, metalness: 0.3, depthWrite: false }),
    leaf: new MeshStandardMaterial({ color: '#DDEFF5', transparent: true, opacity: 0.2, roughness: 0.04, metalness: 0.15, depthWrite: false }),
    leafShut: new MeshStandardMaterial({ color: '#222A2E', transparent: true, opacity: 0.55, roughness: 0.06, metalness: 0.3, depthWrite: false }),
    rail: new MeshStandardMaterial({ color: '#B9C2C7', roughness: 0.3, metalness: 0.85 }),
    pool: new MeshBasicMaterial({ color: '#FFB866', transparent: true, opacity: 0.16, blending: AdditiveBlending, depthWrite: false }),
    lamp: new MeshBasicMaterial({ color: '#FFE3B5' }),
    cord: new MeshBasicMaterial({ color: '#2A2826' }),
    screen: new MeshBasicMaterial({ map: canvasTex(256, 144, (x, W, H) => { const gr = x.createLinearGradient(0, 0, W, H); gr.addColorStop(0, '#0B1E5B'); gr.addColorStop(0.6, '#2563EB'); gr.addColorStop(1, '#60A5FA'); x.fillStyle = gr; x.fillRect(0, 0, W, H); x.fillStyle = 'rgba(255,255,255,.85)'; x.font = '700 26px Inter, system-ui, sans-serif'; x.fillText('NEW', 18, 40); }) }),
    chalk: new MeshStandardMaterial({ map: canvasTex(64, 96, (x, W, H) => { x.fillStyle = '#2B2A29'; x.fillRect(0, 0, W, H); x.strokeStyle = '#C9A27A'; x.lineWidth = 4; x.strokeRect(2, 2, W - 4, H - 4); x.fillStyle = '#F5F0E8'; x.font = '700 12px Inter, sans-serif'; x.fillText('MENÚ', 14, 26); x.fillRect(12, 40, 40, 2); x.fillRect(12, 52, 32, 2); x.fillRect(12, 64, 36, 2); }), roughness: 0.9 }),
    vLegs: new MeshStandardMaterial({ color: '#2E3036', roughness: 0.8 }),
    vSkin: new MeshStandardMaterial({ color: '#C99A7A', roughness: 0.7 }),
    vHair: new MeshStandardMaterial({ color: '#2A1E17', roughness: 0.9 }),
  };
  m.art = g.galeriaArt.map((t) => new MeshBasicMaterial({ map: t })); // obras iluminadas por los rieles: siempre se ven nítidas
  applyPbr(m.sign, '09-powder-graphite', { repeat: [5, 1], maps: ['normal', 'roughness'] });
  applyPbr(m.cornice, '02-ivory-travertine-solid', { repeat: [3, 1] });
  applyPbr(m.ext, '02-ivory-travertine-solid', { repeat: [2, 2], maps: ['normal', 'roughness'] });
  // zócalo según el material elegido
  const plinth = {
    marmol: new MeshStandardMaterial({ color: '#F3EEE6', roughness: 0.25, metalness: 0.02 }),
    madera: new MeshStandardMaterial({ color: '#E7D6BE', roughness: 0.6 }),
    concreto: new MeshStandardMaterial({ color: '#B9B4AE', roughness: 0.85 }),
    vidrio: new MeshStandardMaterial({ color: '#F6F3EE', roughness: 0.15, metalness: 0.05 }),
  };
  applyPbr(plinth.marmol, 'cc0-marble-01', { repeat: [2, 1.5] });
  applyPbr(plinth.madera, 'cc0-white-oak-veneer', { repeat: [3, 2] });
  applyPbr(plinth.concreto, 'cc0-concrete-floor', { repeat: [2, 1.5] });
  applyPbr(plinth.vidrio, '01-ivory-travertine-tile', { repeat: [2, 1.5] });
  const pilBy = {
    marmol: m.pil,
    madera: new MeshStandardMaterial({ color: '#D9C2A0', roughness: 0.6 }),
    concreto: new MeshStandardMaterial({ color: '#A9A39C', roughness: 0.85 }),
    vidrio: new MeshStandardMaterial({ color: '#E8EEF0', roughness: 0.2, metalness: 0.4 }),
  };
  applyPbr(pilBy.madera, '05-fluted-ash', { repeat: [0.5, 2] });
  applyPbr(pilBy.concreto, '03-graphite-limestone', { repeat: [0.4, 2], tint: '#C9C3BB' });
  const bySector = {};
  for (const k of SECTORS) {
    const L = SECTOR_LOOK[k];
    bySector[k] = {
      shell: new MeshStandardMaterial({ color: L.wall, roughness: 0.6, metalness: 0.02, side: BackSide }),
      frame: new MeshStandardMaterial({ color: L.frame, roughness: 0.35, metalness: k === 'tecnologia' || k === 'moda' ? 0.3 : 0.05 }),
      inside: new MeshStandardMaterial({ color: L.inside, emissive: new Color(L.inside), emissiveIntensity: 0.5, roughness: 0.6 }),
      insideOff: new MeshStandardMaterial({ color: new Color(L.inside).multiplyScalar(0.28), roughness: 0.9 }),
      vendor: new MeshStandardMaterial({ color: L.frame === '#3A3A3A' ? '#FF7000' : L.frame, roughness: 0.6 }),
    };
  }
  applyPbr(bySector.hogar.frame, '06-warm-walnut', { repeat: [1, 3] });
  applyPbr(bySector.servicios.frame, '05-fluted-ash', { repeat: [0.3, 2] });
  applyPbr(bySector.moda.frame, '19-brushed-steel', { repeat: [1, 4], maps: ['normal', 'roughness'] });
  for (const k of SECTORS) {
    applyPbr(bySector[k].shell, '02-ivory-travertine-solid', { repeat: [4, 3], maps: ['normal'] });
    applyPbr(bySector[k].inside, '01-ivory-travertine-tile', { repeat: [2, 2], maps: ['normal', 'roughness'] });
  }
  const wood = {
    minimal: new MeshStandardMaterial({ color: '#E4D3B9', roughness: 0.6 }),
    calido: new MeshStandardMaterial({ color: '#B07A45', roughness: 0.55 }),
    industrial: new MeshStandardMaterial({ color: '#4A4644', roughness: 0.5, metalness: 0.5 }),
  };
  applyPbr(wood.minimal, '04-light-ash', { repeat: [1, 2] });
  applyPbr(wood.calido, '06-warm-walnut', { repeat: [1, 2] });
  applyPbr(wood.industrial, '19-brushed-steel', { repeat: [1, 2], maps: ['normal', 'roughness'] });
  shared = { g, m, bySector, plinth, pilBy, wood };
  return shared;
}

function signTexture(name, accent) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#3B3836';
  x.fillRect(0, 0, 1024, 128);
  const gr = x.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(255,255,255,.07)'); gr.addColorStop(1, 'rgba(0,0,0,.12)');
  x.fillStyle = gr; x.fillRect(0, 0, 1024, 128);
  x.fillStyle = '#FFF4E6';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  let size = 64;
  const font = (s) => `700 ${s}px Inter, system-ui, sans-serif`;
  x.font = font(size);
  while (x.measureText(name).width > 900 && size > 26) { size -= 2; x.font = font(size); }
  x.shadowColor = 'rgba(255,200,130,.55)';
  x.shadowBlur = 14;
  x.fillText(name, 512, 68);
  x.shadowBlur = 0;
  x.fillStyle = accent || '#FF7000';
  x.fillRect(0, 122, 1024, 6);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const plaqueCache = new Map();
function plaqueTexture(kind, label) {
  const key = `${kind}|${label}`;
  if (plaqueCache.has(key)) return plaqueCache.get(key);
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const x = c.getContext('2d');
  const col = kind === 'open' ? '#16A34A' : kind === '24h' ? '#FF7000' : '#B42318';
  x.fillStyle = '#1E1D1C';
  x.beginPath(); x.roundRect(4, 4, 248, 88, 22); x.fill();
  x.fillStyle = col;
  x.beginPath(); x.arc(40, 48, 13, 0, Math.PI * 2); x.fill();
  x.fillStyle = '#FFF7EE';
  x.font = '800 34px Inter, system-ui, sans-serif';
  x.textBaseline = 'middle';
  let size = 34;
  while (x.measureText(label).width > 180 && size > 18) { size -= 2; x.font = `800 ${size}px Inter, system-ui, sans-serif`; }
  x.fillText(label, 64, 50);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  plaqueCache.set(key, t);
  return t;
}

/**
 * Módulo de tienda. Origen = centro de la fachada a nivel del piso; mira hacia +z (el pasillo).
 * Devuelve { group, door, sector, design, setOpen, setNear, update, dispose }.
 */
export function buildStorefront(store) {
  const { g, m, bySector, plinth: plinthBy, pilBy, wood } = getShared();
  const sector = sectorOf(store);
  const design = designOf(store);
  const sp = store?.space || {};
  const matKey = ['marmol', 'madera', 'concreto', 'vidrio'].includes(sp.material) ? sp.material : 'marmol';
  const furnKey = ['minimal', 'calido', 'industrial'].includes(sp.furniture) ? sp.furniture : 'minimal';
  const accentColor = sp.accent && /^#[0-9a-f]{6}$/i.test(sp.accent) ? sp.accent : '#FF7000';
  const S = bySector[sector];
  const { w, h, d } = MOD;
  const owned = [];
  const grp = new Group();
  grp.userData = { storeId: store?.id, sector, design };
  const add = (geo, mat, x = 0, y = 0, z = 0) => { const o = new Mesh(geo, mat); o.position.set(x, y, z); grp.add(o); return o; };

  const shell = new Mesh(g.shell, m.hit);  // primer hijo: zona táctil (invisible) de la fachada para el motor
  shell.position.y = PLINTH_H;
  const inside = new Mesh(g.floor, S.inside);
  inside.userData.baked = true;
  grp.add(shell, inside);
  // paredes con grosor: piedra por fuera, cálidas por dentro (se ven bien desde cualquier ángulo)
  const X = m.ext;
  const matsOpen = { L: [S.inside, X, X, X, X, X], R: [X, S.inside, X, X, X, X], B: [X, X, X, X, S.inside, X], C: [X, X, X, S.inside, X, X] };
  const matsShut = { L: [S.insideOff, X, X, X, X, X], R: [X, S.insideOff, X, X, X, X], B: [X, X, X, X, S.insideOff, X], C: [X, X, X, S.insideOff, X, X] };
  const wL = new Mesh(g.wallSide, matsOpen.L); wL.position.set(-w / 2 + 0.07, PLINTH_H, 0);
  const wR = new Mesh(g.wallSide, matsOpen.R); wR.position.set(w / 2 - 0.07, PLINTH_H, 0);
  const wB = new Mesh(g.wallBack, matsOpen.B); wB.position.y = PLINTH_H;
  const wC = new Mesh(g.ceiling, matsOpen.C); wC.position.y = PLINTH_H;
  for (const o of [wL, wR, wB, wC]) { o.userData.baked = true; grp.add(o); }
  const back = { set material(v) { const k = v === S.inside ? matsOpen : matsShut; wL.material = k.L; wR.material = k.R; wB.material = k.B; wC.material = k.C; } };
  // costados decorados: ventana de vidrio oscuro con marco y una franja acanalada junto a la esquina
  for (const sx of [-1, 1]) {
    const fx = sx * (w / 2 + 0.01);
    add(g.sideWinFrame, m.frame, fx, PLINTH_H + 1.55, -d / 2 - 0.2);
    add(g.sideWin, m.sideGlass, sx * (w / 2 + 0.035), PLINTH_H + 1.55, -d / 2 - 0.2);
    add(g.sideStrip, pilBy[matKey], sx * (w / 2 + 0.02), PLINTH_H + (h - 0.2) / 2, -d + 0.4);
    add(g.skirt, m.skirt, sx * (w / 2 - 0.05), PLINTH_H, 0);
  }
  add(g.skirtBack, m.skirt, 0, PLINTH_H, 0.05);
  // zócalo de mármol (escalón al pasillo con esquinas redondeadas)
  const plinth = add(g.plinth, plinthBy[matKey]); plinth.userData.baked = true;
  // cornisa crema y techo grafito
  const cornice = add(g.cornice, m.cornice, 0, PLINTH_H); cornice.userData.baked = true;
  add(g.roofInset, m.roof, 0, PLINTH_H).userData.baked = true;
  // luz cálida del techo (cielorraso iluminado)
  const glow = add(g.ceilingGlow, m.glow, 0, PLINTH_H);
  // interior según el diseño
  const decoGeo = design === 'galeria' ? g.galeria : design === 'estudio' ? g.estudio : g.boutique;
  const deco = add(decoGeo, m.deco, 0, PLINTH_H);
  deco.userData.baked = true;
  const extra = [];
  if (design === 'galeria') { // obras con textura propia (compartida)
    [-1.45, 0, 1.45].forEach((x, i) => { const a = add(g.art, m.art[i], x, 1.75 + PLINTH_H, -d + 0.26); a.renderOrder = 1; extra.push(a); });
  }
  // mostrador / mueble del vendedor (material del mobiliario elegido)
  const counter = add(new BoxGeometry(1.7, 0.95, 0.55).translate(0, 0.48, 0), wood[furnKey], 0, PLINTH_H, -d + 1.05); owned.push(counter.geometry);
  if (design === 'estudio') counter.visible = false; // en el estudio el escritorio hace de mostrador
  // fachada: letrero + banda (color de acento) + pilastras acanaladas
  const tex = signTexture(store?.name || 'BRUNO', accentColor);
  const signMat = new MeshBasicMaterial({ map: tex });
  const sign = new Mesh(g.sign, [m.sign, m.sign, m.sign, m.sign, signMat, m.sign]);
  sign.position.y = PLINTH_H;
  const accentMat = accentColor !== '#FF7000' ? new MeshBasicMaterial({ color: accentColor }) : null;
  const band = add(g.band, accentMat || m.band, 0, PLINTH_H);
  grp.add(sign);
  const pilMat = sector === 'belleza' ? S.frame : pilBy[matKey];
  const pL = add(g.pil, pilMat, -w / 2 + 0.24, PLINTH_H);
  const pR = add(g.pil, pilMat, w / 2 - 0.24, PLINTH_H);
  void pL; void pR; void band;
  // vitrinas: vidrio con marcos finos (a cada lado de la puerta)
  const gw = (w - 0.96 - 1.84) / 2; const gh = h - 0.74;
  const glasses = [-1, 1].map((sx) => {
    const cx = sx * (0.92 + gw / 2);
    const gl = new Mesh(g.glass, m.glass); gl.scale.set(gw, gh, 1); gl.position.set(cx, PLINTH_H, 0.05); gl.renderOrder = 2; grp.add(gl);
    for (const fx of [cx - gw / 2, cx + gw / 2, cx]) { const mv = add(g.mullV, m.frame, fx, PLINTH_H, 0.06); mv.scale.y = gh; }
    for (const fy of [0.04, gh - 0.02, 0.95]) { const mh = add(g.mullH, m.frame, cx, PLINTH_H + fy, 0.06); mh.scale.x = gw; }
    return gl;
  });
  // marco de la puerta (color del sector)
  const jambs = [-0.92, 0.92].map((x) => add(g.jamb, S.frame, x, PLINTH_H, 0.08));
  add(g.lintel, S.frame, 0, PLINTH_H + h - 0.78, 0.08);
  void jambs;
  // maceteros cuadrados con plantas a los lados de la entrada + planta alta adentro
  for (const sx of [-1, 1]) {
    add(g.planter, m.planter, sx * (w / 2 - 0.05), PLINTH_H, 0.85);
    add(g.bush, m.plant, sx * (w / 2 - 0.05), PLINTH_H + 0.1, 0.85);
  }
  add(g.tallPlant, m.plant, design === 'boutique' ? 1.75 : -1.9, PLINTH_H, -0.7);
  // acentos por sector
  if (sector === 'gastronomia') {
    for (let i = 0; i < 9; i++) {
      const a = add(g.stripe, i % 2 ? m.stripeA : m.stripeB, -w / 2 + 0.45 + ((i + 0.5) * (w - 0.9)) / 9, PLINTH_H + h - 0.9, 0.6);
      a.scale.x = (w - 0.9) / 9; a.rotation.x = 0.3;
    }
    for (let i = 0; i < 5; i++) add(g.bush, m.plant, -w / 2 + 0.7 + i * ((w - 1.4) / 4), PLINTH_H + h + 0.2, -0.3);
    const board = add(g.board, m.chalk, w / 2 - 0.2, PLINTH_H + 0.4, 1.1); board.rotation.x = -0.18;
  } else if (sector === 'moda' || sector === 'hogar' || sector === 'servicios') {
    const slatMat = sector === 'moda' ? wood.calido : S.frame;
    for (let i = 0; i < 5; i++) add(g.slat, slatMat, -w / 2 - 0.12 + i * 0.12, PLINTH_H, 0.2);
    if (sector !== 'servicios') for (const x of [-1.1, 0, 1.1]) { // lámparas globo colgantes
      const c = add(g.cord, m.cord, x, PLINTH_H + h - 0.05, -0.8); c.scale.y = 0.7;
      add(g.globe, m.lamp, x, PLINTH_H + h - 0.85, -0.8);
    }
  } else if (sector === 'tecnologia') {
    for (const x of [-1.02, 1.02]) { const p = add(g.jamb, S.frame, x, PLINTH_H, 0.14); p.scale.set(2.2, 1.06, 1.4); }
    const top = add(g.lintel, S.frame, 0, PLINTH_H + h - 0.68, 0.14); top.scale.set(1.25, 2, 1.4);
    add(g.screen, m.screen, 0, PLINTH_H + 1.9, -d + 0.2);
  } else if (sector === 'belleza') {
    const arch = add(g.arch, S.frame, 0, PLINTH_H + h - 1.68, 0.12); arch.scale.set(1, 0.9, 1);
  }
  // entrada de vidrio: dos hojas corredizas con marco metálico; abiertas cuando la tienda atiende
  const leaves = [-1, 1].map((sx) => {
    const lg = new Group();
    const pane = new Mesh(g.leaf, m.leaf);
    pane.renderOrder = 3;
    const top = new Mesh(g.leafRail, m.rail); top.position.y = h - 0.82;
    const bot = new Mesh(g.leafRail, m.rail); bot.position.y = 0.03;
    const post = new Mesh(g.leafPost, m.rail); post.position.x = sx * -0.36;
    const hd = new Mesh(g.handle, m.rail); hd.position.x = sx * -0.3;
    lg.add(pane, top, bot, post, hd);
    lg.position.set(sx * 0.39, PLINTH_H, 0.12);
    lg.userData = { sx, pane };
    grp.add(lg);
    return lg;
  });
  // vendedor detrás del mostrador (solo con la tienda abierta)
  const vendor = new Group();
  const vh = new Mesh(g.vHead, m.vSkin);
  vendor.add(new Mesh(g.vBody, S.vendor), new Mesh(g.vLegs, m.vLegs), vh, new Mesh(g.vHair, m.vHair));
  vendor.position.set(design === 'estudio' ? 0.45 : 0.2, PLINTH_H, design === 'estudio' ? -2.15 : -d + 0.48);
  grp.add(vendor);
  // luz cálida que sale al pasillo cuando está abierta
  const pool = add(g.pool, m.pool, 0, PLINTH_H + 0.06, 1.45);
  pool.renderOrder = 1;
  // letrero de estado junto a la puerta: ABIERTO · 24 H · CERRADO
  const plaqueMat = new MeshBasicMaterial({ transparent: true, depthWrite: false });
  const plaque = add(g.plaque, plaqueMat, w / 2 - 1.0, PLINTH_H + 2.05, 0.2);
  plaque.renderOrder = 4;
  // zona táctil de la puerta (invisible): tocarla entra a la tienda
  const hitG = new PlaneGeometry(2.1, h - 0.4).translate(0, (h - 0.4) / 2, 0.35); owned.push(hitG);
  const doorHit = new Mesh(hitG, new MeshBasicMaterial({ visible: false, side: DoubleSide }));
  doorHit.userData.door = true;
  grp.add(doorHit);
  let open = true;
  let k = 0; // 1 = puertas abiertas, 0 = cerradas
  function setOpen(isOpen, { h24 = false, labels = {} } = {}) {
    open = isOpen !== false;
    inside.material = open ? S.inside : S.insideOff;
    back.material = open ? S.inside : S.insideOff;
    deco.material = open ? m.deco : m.decoOff;
    glow.material = open ? m.glow : m.glowOff;
    for (const gl of glasses) gl.material = open ? m.glass : m.glassShut;
    for (const lg of leaves) lg.userData.pane.material = open ? m.leaf : m.leafShut;
    for (const e of extra) e.visible = open;
    vendor.visible = open;
    pool.visible = open;
    plaqueMat.map = plaqueTexture(open ? (h24 ? '24h' : 'open') : 'closed', open ? (h24 ? (labels.h24 || '24 H') : (labels.open || 'OPEN')) : (labels.closed || 'CLOSED'));
    plaqueMat.needsUpdate = true;
  }
  // las puertas se abren solo cuando alguien se acerca a unos pasos (y la tienda está abierta); luego se cierran solas
  let near = false;
  function setNear(v) { near = Boolean(v); }
  function update(t, dt) {
    tickParty(t, dt);
    const want = open && near ? 1 : 0;
    if (k !== want) { k += Math.sign(want - k) * Math.min(Math.abs(want - k), dt * 2.2); for (const lg of leaves) lg.position.x = lg.userData.sx * (0.39 + 0.62 * k); }
    if (open) { vendor.rotation.y = Math.sin(t * 0.6 + grp.id) * 0.35; vh.position.y = Math.sin(t * 2.1 + grp.id) * 0.01; }
  }
  // ---- gran inauguración (5 minutos): globos, banderines, cinta y confeti ----
  let party = null;
  function celebrate(untilMs, label = '¡GRAN INAUGURACIÓN!') {
    if (party || !(untilMs > Date.now())) return;
    const P = new Group(); const own2 = [];
    const cols = ['#FF7000', '#FFFFFF', '#F5B700', '#E11D48', '#3B82F6', '#22C55E'];
    const balloonG = new SphereGeometry(0.22, 14, 10); balloonG.scale(1, 1.2, 1); own2.push(balloonG);
    const stringG = new CylinderGeometry(0.006, 0.006, 1, 4).translate(0, -0.5, 0); own2.push(stringG);
    const strM = new MeshBasicMaterial({ color: '#E8E0D6' }); own2.push(strM);
    const balloons = [];
    for (const sx of [-1, 1]) for (let i = 0; i < 7; i++) {
      const mat = new MeshStandardMaterial({ color: cols[(i + (sx > 0 ? 3 : 0)) % cols.length], roughness: 0.25, metalness: 0.1, emissive: new Color(cols[i % cols.length]), emissiveIntensity: 0.12 }); own2.push(mat);
      const b = new Mesh(balloonG, mat);
      const bx = sx * (w / 2 - 0.1) + (Math.random() - 0.5) * 0.7; const by = PLINTH_H + h + 0.5 + Math.random() * 1.0; const bz = 0.55 + (Math.random() - 0.5) * 0.5;
      b.position.set(bx, by, bz);
      const st = new Mesh(stringG, strM); st.scale.y = by - PLINTH_H - h * 0.55; b.add(st); st.position.set(0, -0.26, 0);
      b.userData = { y0: by, ph: Math.random() * 6.28 };
      P.add(b); balloons.push(b);
    }
    // banderines a lo largo del letrero
    const flagG = new ConeGeometry(0.16, 0.32, 3); flagG.rotateX(Math.PI); own2.push(flagG);
    const n = 12;
    for (let i = 0; i < n; i++) {
      const fm = new MeshBasicMaterial({ color: cols[i % cols.length], side: DoubleSide }); own2.push(fm);
      const f = new Mesh(flagG, fm);
      const t = i / (n - 1);
      f.position.set(-w / 2 + 0.3 + t * (w - 0.6), PLINTH_H + h + 0.12 - Math.sin(t * Math.PI) * 0.28, 0.32);
      f.scale.z = 0.25; P.add(f);
    }
    // cinta con el texto
    const rt = new CanvasTexture((() => { const c = document.createElement('canvas'); c.width = 512; c.height = 96; const x = c.getContext('2d'); const gr = x.createLinearGradient(0, 0, 512, 0); gr.addColorStop(0, '#E11D48'); gr.addColorStop(0.5, '#FF7000'); gr.addColorStop(1, '#E11D48'); x.fillStyle = gr; x.beginPath(); x.roundRect(4, 8, 504, 80, 40); x.fill(); x.fillStyle = '#FFF'; x.font = '800 40px Inter, system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; let sz = 40; while (x.measureText(label).width > 470 && sz > 20) { sz -= 2; x.font = `800 ${sz}px Inter, system-ui, sans-serif`; } x.fillText(label, 256, 50); return c; })());
    rt.colorSpace = SRGBColorSpace; own2.push(rt);
    const rm = new MeshBasicMaterial({ map: rt, transparent: true, side: DoubleSide }); own2.push(rm);
    const rg = new PlaneGeometry(3.6, 0.68); own2.push(rg);
    const ribbon = new Mesh(rg, rm); ribbon.position.set(0, PLINTH_H + h + 0.75, 0.45); P.add(ribbon);
    // listón rojo cruzando la puerta (se «corta» al terminar)
    const tape = new Mesh(new BoxGeometry(2.1, 0.08, 0.02), new MeshBasicMaterial({ color: '#E11D48' })); own2.push(tape.geometry, tape.material);
    tape.position.set(0, PLINTH_H + 1.1, 0.5); P.add(tape);
    // confeti
    const N = 160; const pos = new Float32Array(N * 3); const col = new Float32Array(N * 3); const vel = new Float32Array(N);
    for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * w; pos[i * 3 + 1] = PLINTH_H + Math.random() * (h + 1.5); pos[i * 3 + 2] = 0.3 + Math.random() * 1.8; const c = new Color(cols[i % cols.length]); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; vel[i] = 0.4 + Math.random() * 0.6; }
    const cg = new BufferGeometry(); cg.setAttribute('position', new Float32BufferAttribute(pos, 3)); cg.setAttribute('color', new Float32BufferAttribute(col, 3)); own2.push(cg);
    const cm = new PointsMaterial({ size: 0.09, vertexColors: true }); own2.push(cm);
    const conf = new Points(cg, cm); P.add(conf);
    grp.add(P);
    party = { group: P, until: untilMs, balloons, conf, vel, own: own2, ribbon };
  }
  function endParty() { if (!party) return; grp.remove(party.group); party.own.forEach((o) => o.dispose?.()); party = null; }
  function tickParty(t, dt) {
    if (!party) return;
    if (Date.now() > party.until) { endParty(); return; }
    for (const b of party.balloons) { b.position.y = b.userData.y0 + Math.sin(t * 1.3 + b.userData.ph) * 0.12; b.rotation.z = Math.sin(t * 0.9 + b.userData.ph) * 0.12; }
    party.ribbon.rotation.y = Math.sin(t * 0.8) * 0.06;
    const a = party.conf.geometry.attributes.position;
    for (let i = 0; i < a.count; i++) { let y = a.getY(i) - party.vel[i] * dt; if (y < PLINTH_H) y = PLINTH_H + h + 1.5; a.setY(i, y); a.setX(i, a.getX(i) + Math.sin(t * 2 + i) * dt * 0.15); }
    a.needsUpdate = true;
  }
  for (const lg of leaves) lg.position.x = lg.userData.sx * (0.39 + 0.62 * k);
  setOpen(true);
  return {
    group: grp,
    door: doorHit,
    sector,
    design,
    setOpen,
    setNear,
    update,
    celebrate,
    get celebrating() { return Boolean(party); },
    get open() { return open; },
    dispose: () => { endParty(); tex.dispose(); signMat.dispose(); accentMat?.dispose(); plaqueMat.dispose(); doorHit.material.dispose(); owned.forEach((o) => o.dispose()); },
  };
}

/**
 * Locales EN RENTA: todos los lotes sin tienda se ven como un local terminado (mismo tamaño que los demás),
 * con la vitrina cubierta por un vinilo «EN RENTA · Tu local aquí». Se dibujan en grupo (InstancedMesh): pocas llamadas
 * aunque haya decenas por piso. spots: [[x, z, rotY]]. Devuelve { group, pick, dispose } (pick: malla del vinilo; instanceId = índice en spots).
 */
export function buildRentLots(spots, labels = {}) {
  const { g, m, plinth } = getShared();
  const { w, h, d } = MOD;
  const owned = [];
  const twin = (geo, dx, y = 0, z = 0) => { const a = geo.clone().translate(-dx, y, z); const b = geo.clone().translate(dx, y, z); const out = mergeGeometries([a.index ? a.toNonIndexed() : a, b.index ? b.toNonIndexed() : b]); a.dispose(); b.dispose(); owned.push(out); return out; };
  const body = new BoxGeometry(w, h, d).translate(0, h / 2 + PLINTH_H, -d / 2); owned.push(body);
  const vinylG = new PlaneGeometry(w - 0.96, h - 0.74).translate(0, (h - 0.74) / 2 + PLINTH_H, 0.06); owned.push(vinylG);
  const lift = (geo) => { const o = geo.clone().translate(0, PLINTH_H, 0); owned.push(o); return o; };
  const vt = (() => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 300; const x = c.getContext('2d');
    const bg = x.createLinearGradient(0, 0, 0, 300); bg.addColorStop(0, '#F7F2EA'); bg.addColorStop(1, '#ECE3D6'); x.fillStyle = bg; x.fillRect(0, 0, 512, 300);
    // franjas de obra (naranja y blanco) abajo
    for (let i = -2; i < 20; i++) { x.fillStyle = i % 2 ? '#FF7000' : '#FFFFFF'; x.beginPath(); x.moveTo(i * 32, 300); x.lineTo(i * 32 + 32, 300); x.lineTo(i * 32 + 62, 262); x.lineTo(i * 32 + 30, 262); x.fill(); }
    x.fillStyle = '#2B2A29'; x.fillRect(0, 258, 512, 4);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = '#FF7000'; x.font = '800 74px Inter, system-ui, sans-serif'; x.fillText(labels.forRent || 'EN RENTA', 256, 96);
    x.fillStyle = '#3B3836'; x.font = '600 32px Inter, system-ui, sans-serif'; x.fillText(labels.yourStore || 'Tu local aquí · BRUNO B-Mall', 256, 166);
    x.fillStyle = '#6c6d64'; x.font = '500 24px Inter, system-ui, sans-serif'; x.fillText(labels.tapToRent || 'Toca para saber más', 256, 214);
    const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; return t;
  })();
  const st = (() => {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const x = c.getContext('2d');
    x.fillStyle = '#3B3836'; x.fillRect(0, 0, 1024, 128); x.fillStyle = '#FFF4E6'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '700 58px Inter, system-ui, sans-serif'; x.fillText(labels.signRent || 'DISPONIBLE · EN RENTA', 512, 68);
    const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t;
  })();
  owned.push(vt, st);
  const vinylM = new MeshStandardMaterial({ map: vt, roughness: 0.7, emissive: new Color('#ffffff'), emissiveMap: vt, emissiveIntensity: 0.25 });
  const signM = new MeshBasicMaterial({ map: st });
  owned.push(vinylM, signM);
  const parts = [
    [g.plinth, plinth.marmol], [body, m.ext], [lift(g.cornice), m.cornice], [lift(g.roofInset), m.roof],
    [lift(g.sign), [m.sign, m.sign, m.sign, m.sign, signM, m.sign]], [lift(g.band), m.band],
    [twin(g.pil, w / 2 - 0.24, PLINTH_H), m.pil], [vinylG, vinylM],
    [twin(g.planter, w / 2 - 0.05, PLINTH_H, 0.85), m.planter], [twin(g.bush, w / 2 - 0.05, PLINTH_H + 0.1, 0.85), m.plant],
    [twin(g.jamb, 0.92, PLINTH_H, 0.08), m.frame],
  ];
  const group = new Group();
  const M4 = new Matrix4(); const R = new Matrix4();
  let pick = null;
  for (const [geo, mat] of parts) {
    const im = new InstancedMesh(geo, mat, spots.length);
    spots.forEach(([x, z, ry], i) => { M4.makeTranslation(x, 0, z).multiply(R.makeRotationY(ry)); im.setMatrixAt(i, M4); });
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    im.userData.baked = true;
    group.add(im);
    if (geo === vinylG) pick = im;
  }
  return { group, pick, dispose: () => owned.forEach((o) => o.dispose?.()) };
}
