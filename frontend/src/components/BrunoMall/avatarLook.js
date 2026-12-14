// Opciones del avatar BRUNO (B-Mall 3D): cuerpo (hombre, mujer, extraterrestre, robot, felino), cabello, ropa, calzado,
// accesorios, espalda, objeto en la mano y efectos. Todo es geometría liviana y la mayoría de piezas tienen animación propia
// (cabello y colas que se mecen, capa que ondea, globo que flota, antenas que rebotan, propulsor con llama, brillos…).
import {
  BoxGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, OctahedronGeometry, PlaneGeometry, SphereGeometry, SRGBColorSpace, TorusGeometry,
} from 'three';

export const BODIES = ['hombre', 'mujer', 'alien', 'robot', 'felino', 'oso', 'conejo', 'dino', 'zombi'];
// hombre y mujer son gratis; los demás cuerpos son premium (US$3 cada uno)
export const FREE_BODIES = ['hombre', 'mujer'];
export const BODY_PRICE_USD = 3;
export const isPremiumBody = (b) => !FREE_BODIES.includes(b);
// variaciones de cada cuerpo (cada una cambia la figura de verdad)
export const VARIANTS_BY_BODY = {
  hombre: ['normal', 'atletico', 'robusto', 'nino'],
  mujer: ['normal', 'atletica', 'curvy', 'nina'],
  alien: ['clasico', 'ciclope', 'cornudo', 'pulpo'],
  robot: ['clasico', 'androide', 'retro', 'mecha'],
  felino: ['gato', 'tigre', 'leon', 'pantera'],
  oso: ['pardo', 'panda', 'polar', 'koala'],
  conejo: ['blanco', 'orejon', 'liebre', 'conejito'],
  dino: ['rex', 'tricera', 'estego', 'raptor'],
  zombi: ['clasico', 'momia', 'calavera', 'vampiro'],
};
export const HAIRS = ['corto', 'rapado', 'rizado', 'afro', 'mohicano', 'largo', 'melena', 'coleta', 'mono', 'trenzas', 'ninguno'];
export const TOPS = ['hoodie', 'tee', 'chaqueta', 'traje', 'vestido', 'deportiva', 'sueter', 'esqueleto'];
export const BOTTOMS = ['pantalon', 'jogger', 'shorts', 'falda'];
export const SHOES = ['tenis', 'botas', 'tacones', 'sandalias', 'descalzo'];
export const HEADWEAR = ['none', 'goggles', 'gafas', 'lentes', 'cap', 'gorro', 'copa', 'headphones', 'crown', 'halo', 'flor', 'lazo', 'cuernos', 'antenas'];
export const BACKS = ['none', 'capa', 'mochila', 'cola', 'propulsor'];
export const HANDS = ['none', 'globo', 'bolsa', 'cafe', 'celular', 'helado'];
export const FXS = ['none', 'brillos', 'burbujas', 'estrellas'];
export const EYES = ['#5A3A26', '#1F2937', '#2563EB', '#16A34A', '#9333EA', '#F59E0B'];
export const HAIR_COLORS = ['#3A2A20', '#1E1A18', '#7A4A2A', '#D9A441', '#F3E3B3', '#B23A2E', '#E879F9', '#38BDF8', '#F5F5F5', '#22C55E'];
export const PANTS_COLORS = ['#333333', '#2B3A55', '#1E3A8A', '#5B4636', '#6B7280', '#F5E8D5', '#111827', '#7C2D12', '#FF7000', '#EC4899'];
export const SHOE_COLORS = ['#2E2E2E', '#F5F5F5', '#FF7000', '#7C2D12', '#2563EB', '#EC4899', '#F5B700'];
export const SKINS_BY_BODY = {
  hombre: ['#F3CFAE', '#E9B48A', '#C98B5E', '#8D5A3B', '#5C3A24'],
  mujer: ['#F3CFAE', '#E9B48A', '#C98B5E', '#8D5A3B', '#5C3A24'],
  alien: ['#7CD992', '#9B7CF2', '#5EC8E5', '#B6E35A', '#F472B6'],
  robot: ['#B9C2C7', '#E8E2D6', '#3A3F45', '#F5B700', '#FF7000'],
  felino: ['#F2A65A', '#8A8A8A', '#2E2A28', '#F3E6D2', '#C2410C'],
  oso: ['#8B5A2B', '#F5F5F0', '#6B4A33', '#A8A29E', '#3B2A20'],
  conejo: ['#F5F1EA', '#D6C3A5', '#9CA3AF', '#F9C5D1', '#6B4A33'],
  dino: ['#4ADE80', '#22C55E', '#60A5FA', '#F59E0B', '#A855F7'],
  zombi: ['#9DB88A', '#B8C4A0', '#E5E0D0', '#C9B8E8', '#8FA3A8'],
};
// valores por defecto cuando eliges un cuerpo (puedes cambiar todo después)
export const BODY_DEFAULTS = {
  hombre: { hair: 'corto', skin: '#E9B48A', outfit: 'hoodie', bottom: 'pantalon', shoes: 'tenis' },
  mujer: { hair: 'largo', skin: '#F3CFAE', outfit: 'tee', bottom: 'falda', shoes: 'tenis' },
  alien: { hair: 'ninguno', skin: '#7CD992', outfit: 'traje', bottom: 'pantalon', shoes: 'botas' },
  robot: { hair: 'ninguno', skin: '#B9C2C7', outfit: 'esqueleto', bottom: 'pantalon', shoes: 'botas' },
  felino: { hair: 'ninguno', skin: '#F2A65A', outfit: 'hoodie', bottom: 'jogger', shoes: 'tenis' },
  oso: { hair: 'ninguno', skin: '#8B5A2B', outfit: 'sueter', bottom: 'jogger', shoes: 'descalzo' },
  conejo: { hair: 'ninguno', skin: '#F5F1EA', outfit: 'tee', bottom: 'shorts', shoes: 'tenis' },
  dino: { hair: 'ninguno', skin: '#4ADE80', outfit: 'deportiva', bottom: 'shorts', shoes: 'descalzo' },
  zombi: { hair: 'rapado', skin: '#9DB88A', outfit: 'traje', bottom: 'pantalon', shoes: 'botas' },
};
Object.keys(BODY_DEFAULTS).forEach((b) => { BODY_DEFAULTS[b].variant = VARIANTS_BY_BODY[b][0]; });
// partes del cuerpo que tapan la cabeza: sin cabello en animales y dinos
export const NO_HAIR_BODIES = ['robot', 'oso', 'conejo', 'dino'];
const HEX = /^#[0-9a-f]{6}$/i;
export const okHex = (v, d) => (typeof v === 'string' && HEX.test(v) ? v : d);

// ---------- materiales (compartidos por color) ----------
const M = new Map();
const mat = (k, make) => (M.has(k) ? M.get(k) : M.set(k, make()).get(k));
export const std = (c, o = {}) => mat(`l${c}${JSON.stringify(o)}`, () => new MeshStandardMaterial({ color: c, roughness: 0.6, flatShading: true, ...o }));
const glow = (c, i = 0.9) => std(c, { emissive: c, emissiveIntensity: i, roughness: 0.3 });
export const skinMat = (style) => (style.body === 'robot' ? std(style.skin, { metalness: 0.75, roughness: 0.28 }) : std(style.skin, { roughness: 0.85 }));

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'));
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}
/** Cara según el cuerpo y el color de ojos (cacheada). */
export function lookFace(style) {
  const k = `face${style.body}${style.variant}${style.eyes}`;
  return mat(k, () => new MeshBasicMaterial({ transparent: true, depthWrite: false, map: canvasTex(128, 100, (x) => {
    const e = style.eyes;
    if (style.body === 'robot') { // visor LED
      x.fillStyle = 'rgba(10,14,20,.92)'; x.beginPath(); x.roundRect(10, 30, 108, 34, 16); x.fill();
      x.fillStyle = '#22D3EE'; x.shadowColor = '#22D3EE'; x.shadowBlur = 10;
      x.beginPath(); x.roundRect(28, 40, 22, 14, 6); x.fill(); x.beginPath(); x.roundRect(78, 40, 22, 14, 6); x.fill();
      x.fillRect(46, 76, 36, 4);
      return;
    }
    if (style.body === 'alien') { // ojos grandes almendrados
      for (const [cx, r] of [[36, -0.5], [92, 0.5]]) {
        x.fillStyle = '#0B0B10'; x.beginPath(); x.ellipse(cx, 46, 19, 12, r, 0, Math.PI * 2); x.fill();
        x.fillStyle = e; x.globalAlpha = 0.55; x.beginPath(); x.ellipse(cx, 47, 11, 6, r, 0, Math.PI * 2); x.fill(); x.globalAlpha = 1;
        x.fillStyle = '#fff'; x.beginPath(); x.arc(cx + (r < 0 ? -5 : 5), 41, 3, 0, Math.PI * 2); x.fill();
      }
      x.strokeStyle = '#1F2937'; x.lineWidth = 3; x.lineCap = 'round'; x.beginPath(); x.arc(64, 70, 8, 0.25 * Math.PI, 0.75 * Math.PI); x.stroke();
      return;
    }
    const v = style.variant;
    if (style.body === 'alien' && v === 'ciclope') { // un solo ojo grande
      x.fillStyle = '#fff'; x.beginPath(); x.arc(64, 44, 22, 0, Math.PI * 2); x.fill();
      x.fillStyle = e; x.beginPath(); x.arc(64, 46, 12, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#0B0B10'; x.beginPath(); x.arc(64, 46, 6, 0, Math.PI * 2); x.fill();
      x.strokeStyle = '#1F2937'; x.lineWidth = 3; x.lineCap = 'round'; x.beginPath(); x.arc(64, 76, 9, 0.2 * Math.PI, 0.8 * Math.PI); x.stroke();
      return;
    }
    if (style.body === 'zombi') { // ojos dispares, puntadas y (vampiro) colmillos
      const vamp = v === 'vampiro'; const skull = v === 'calavera';
      if (skull) { x.fillStyle = '#111'; for (const ex of [40, 88]) { x.beginPath(); x.ellipse(ex, 46, 15, 13, 0, 0, Math.PI * 2); x.fill(); } x.beginPath(); x.moveTo(64, 58); x.lineTo(57, 70); x.lineTo(71, 70); x.fill(); x.fillRect(42, 80, 44, 3); for (let i = 0; i < 6; i++) x.fillRect(45 + i * 7, 76, 2, 11); return; }
      x.fillStyle = vamp ? '#B91C1C' : '#F5F5F0'; x.beginPath(); x.arc(38, 47, 10, 0, Math.PI * 2); x.fill();
      x.fillStyle = vamp ? '#B91C1C' : '#F5F5F0'; x.beginPath(); x.arc(90, 47, vamp ? 10 : 7, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#111'; x.beginPath(); x.arc(38, 48, 3.5, 0, Math.PI * 2); x.fill(); x.beginPath(); x.arc(90, 48, 3, 0, Math.PI * 2); x.fill();
      if (vamp) { x.fillStyle = '#2B2321'; x.fillRect(44, 68, 40, 4); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(50, 72); x.lineTo(54, 82); x.lineTo(58, 72); x.fill(); x.beginPath(); x.moveTo(70, 72); x.lineTo(74, 82); x.lineTo(78, 72); x.fill(); return; }
      x.strokeStyle = '#3F3F3F'; x.lineWidth = 3; x.beginPath(); x.moveTo(40, 72); x.lineTo(88, 70); x.stroke();
      for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo(44 + i * 8, 66); x.lineTo(44 + i * 8, 76); x.stroke(); }
      if (v !== 'momia') { x.beginPath(); x.moveTo(98, 14); x.lineTo(112, 34); x.stroke(); for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(100 + i * 5, 24 + i * 4); x.lineTo(108 + i * 5, 20 + i * 4); x.stroke(); } }
      return;
    }
    if (style.body === 'dino') { // ojos de reptil y sonrisa ancha
      for (const ex of [34, 94]) { x.fillStyle = '#FDE68A'; x.beginPath(); x.ellipse(ex, 42, 11, 11, 0, 0, Math.PI * 2); x.fill(); x.fillStyle = '#111'; x.beginPath(); x.ellipse(ex, 42, 2.6, 9, 0, 0, Math.PI * 2); x.fill(); }
      x.strokeStyle = '#14532D'; x.lineWidth = 3.5; x.lineCap = 'round'; x.beginPath(); x.moveTo(30, 68); x.quadraticCurveTo(64, 86, 98, 68); x.stroke();
      x.fillStyle = '#fff'; for (const tx of [44, 58, 72, 86]) { x.beginPath(); x.moveTo(tx - 4, 72); x.lineTo(tx, 80); x.lineTo(tx + 4, 72); x.fill(); }
      return;
    }
    const fem = style.body === 'mujer';
    const cat = style.body === 'felino' || style.body === 'oso' || style.body === 'conejo';
    x.fillStyle = '#2B2321';
    if (!cat) { // cejas
      x.beginPath(); x.moveTo(22, 26); x.lineTo(50, fem ? 19 : 21); x.lineTo(51, fem ? 24 : 28); x.lineTo(23, fem ? 28 : 31); x.fill();
      x.beginPath(); x.moveTo(106, 26); x.lineTo(78, fem ? 19 : 21); x.lineTo(77, fem ? 24 : 28); x.lineTo(105, fem ? 28 : 31); x.fill();
    }
    if (style.body === 'oso' && v === 'panda') { x.fillStyle = '#1F1A17'; for (const [ex, r] of [[38, -0.5], [90, 0.5]]) { x.beginPath(); x.ellipse(ex, 49, 17, 13, r, 0, Math.PI * 2); x.fill(); } }
    if (style.body === 'felino' && v === 'tigre') { x.fillStyle = '#1F1A17'; for (const sx of [1, 127]) for (const dy of [30, 50, 70]) { x.beginPath(); x.moveTo(sx, dy); x.lineTo(sx === 1 ? 22 : 106, dy + 4); x.lineTo(sx, dy + 9); x.fill(); } x.beginPath(); x.moveTo(56, 4); x.lineTo(64, 22); x.lineTo(72, 4); x.fill(); }
    for (const ex of [38, 90]) {
      if (style.body === 'felino') {
        x.fillStyle = e; x.beginPath(); x.ellipse(ex, 47, 10, 11, 0, 0, Math.PI * 2); x.fill();
        x.fillStyle = '#111'; x.beginPath(); x.ellipse(ex, 47, 3, 10, 0, 0, Math.PI * 2); x.fill();
      } else {
        x.fillStyle = '#2B1D16'; x.beginPath(); x.ellipse(ex, 47, 8, 10, 0, 0, Math.PI * 2); x.fill();
        x.fillStyle = e; x.beginPath(); x.ellipse(ex, 49, 5, 6.5, 0, 0, Math.PI * 2); x.fill();
      }
      x.fillStyle = '#fff'; x.beginPath(); x.arc(ex + 2.5, 43, 2.4, 0, Math.PI * 2); x.fill();
      if (fem) { x.strokeStyle = '#2B2321'; x.lineWidth = 2.4; for (const dx of [-8, -3, 3]) { x.beginPath(); x.moveTo(ex + dx, 38); x.lineTo(ex + dx * 1.4, 32); x.stroke(); } }
    }
    if (cat) { // nariz (oso: negra, conejo: rosa con dientes) y bigotes
      const bear = style.body === 'oso'; const bun = style.body === 'conejo';
      x.fillStyle = bear ? '#1F1A17' : '#E86A7A'; x.beginPath(); x.moveTo(58, 62); x.lineTo(70, 62); x.lineTo(64, 69); x.fill();
      if (bun) { x.fillStyle = '#fff'; x.strokeStyle = '#9CA3AF'; x.lineWidth = 1; x.fillRect(59, 78, 5, 8); x.fillRect(65, 78, 5, 8); x.strokeRect(59, 78, 5, 8); x.strokeRect(65, 78, 5, 8); }
      x.strokeStyle = '#2B2321'; x.lineWidth = 2;
      if (!bear) for (const s of [-1, 1]) for (const dy of [-3, 3]) { x.beginPath(); x.moveTo(64 + s * 12, 68 + dy); x.lineTo(64 + s * 44, 64 + dy * 2.2); x.stroke(); }
    }
    x.strokeStyle = fem ? '#C2414F' : '#8A4A34'; x.lineWidth = fem ? 4.5 : 3.5; x.lineCap = 'round';
    x.beginPath(); x.arc(64, cat ? 70 : 66, 12, 0.3 * Math.PI, 0.7 * Math.PI); x.stroke();
  }) }));
}

// ---------- geometrías compartidas ----------
const G = {};
function g() {
  if (G.cap) return G;
  G.cap = new SphereGeometry(0.455, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
  G.ball = new SphereGeometry(1, 10, 8);
  G.cone = new ConeGeometry(1, 1, 8);
  G.box = new BoxGeometry(1, 1, 1);
  G.cyl = new CylinderGeometry(1, 1, 1, 10);
  G.cylOpen = new CylinderGeometry(1, 1, 1, 14, 1, true);
  G.torus = new TorusGeometry(1, 0.12, 8, 24);
  G.plane = new PlaneGeometry(1, 1, 1, 6);
  G.ico = new IcosahedronGeometry(1, 0);
  G.oct = new OctahedronGeometry(1, 0);
  return G;
}
function add(parent, geo, material, [x, y, z] = [0, 0, 0], [sx, sy, sz] = [1, 1, 1], [rx, ry, rz] = [0, 0, 0]) {
  const o = new Mesh(geo, material); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(rx, ry, rz); parent.add(o); return o;
}
const HC = 2.25; // centro de la cabeza (coordenadas del torso)

/** Cabello (sobre `upper`). Devuelve animaciones. */
function buildHair(style, upper, anims) {
  const G2 = g();
  const hm = std(style.hairColor, { roughness: 0.8 });
  const kind = style.hair;
  if (kind === 'ninguno' || kind === 'corto') return; // «corto» es el cabello original del modelo
  const cap = () => add(upper, G2.cap, hm, [0, HC + 0.03, -0.03], [1, kind === 'rapado' ? 0.82 : 1, 1], [-0.32, 0, 0]);
  if (kind === 'rapado') { cap(); return; }
  if (kind === 'afro') { add(upper, G2.ball, hm, [0, HC + 0.2, -0.08], [0.62, 0.56, 0.6]); return; }
  if (kind === 'rizado') {
    cap();
    for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; const r = i % 2 ? 0.34 : 0.22; add(upper, G2.ball, hm, [Math.cos(a) * r, HC + 0.36 - (i % 2) * 0.08, Math.sin(a) * r - 0.06], [0.12, 0.12, 0.12]); }
    return;
  }
  if (kind === 'mohicano') {
    for (let i = 0; i < 6; i++) add(upper, G2.cone, hm, [0, HC + 0.44 - Math.abs(i - 2) * 0.03, 0.26 - i * 0.12], [0.08, 0.34, 0.08], [-0.25 + i * 0.05, 0, 0]);
    return;
  }
  cap();
  if (kind === 'mono') { add(upper, G2.ball, hm, [0, HC + 0.44, -0.16], [0.2, 0.2, 0.2]); return; }
  if (kind === 'melena') { add(upper, G2.cylOpen, hm, [0, HC - 0.06, -0.02], [0.47, 0.42, 0.46]).material = std(style.hairColor, { roughness: 0.8, side: DoubleSide }); add(upper, G2.box, hm, [0, HC + 0.26, 0.33], [0.6, 0.12, 0.12], [0.4, 0, 0]); return; }
  if (kind === 'largo') {
    const piv = new Group(); piv.position.set(0, HC + 0.2, -0.3); upper.add(piv);
    add(piv, G2.box, hm, [0, -0.45, 0], [0.82, 0.95, 0.14]);
    for (const s of [-1, 1]) add(upper, G2.box, hm, [s * 0.41, HC - 0.16, -0.02], [0.12, 0.62, 0.22]);
    anims.push((t, dt, mv) => { piv.rotation.x = 0.1 + Math.sin(t * (mv ? 7 : 1.6)) * (mv ? 0.12 : 0.03) + (mv ? 0.12 : 0); });
    return;
  }
  if (kind === 'coleta') {
    const piv = new Group(); piv.position.set(0, HC + 0.18, -0.42); upper.add(piv);
    add(piv, G2.ball, hm, [0, 0, 0], [0.1, 0.1, 0.1], [0, 0, 0]).material = std('#FF7000');
    [0.17, 0.15, 0.12, 0.09].forEach((r, i) => add(piv, G2.ball, hm, [0, -0.12 - i * 0.17, -0.06 - i * 0.02], [r, r * 1.2, r]));
    anims.push((t, dt, mv) => { piv.rotation.z = Math.sin(t * (mv ? 8 : 2)) * (mv ? 0.35 : 0.08); piv.rotation.x = mv ? 0.35 : 0.05; });
    return;
  }
  if (kind === 'trenzas') {
    for (const s of [-1, 1]) {
      const piv = new Group(); piv.position.set(s * 0.36, HC - 0.02, -0.06); upper.add(piv);
      for (let i = 0; i < 5; i++) add(piv, G2.ball, hm, [0, -0.1 - i * 0.12, 0], [0.085, 0.08, 0.085]);
      add(piv, G2.ball, std('#FF7000'), [0, -0.72, 0], [0.06, 0.05, 0.06]);
      anims.push((t, dt, mv) => { piv.rotation.z = s * 0.08 + Math.sin(t * (mv ? 8 : 2) + s) * (mv ? 0.25 : 0.05); piv.rotation.x = mv ? 0.3 : 0; });
    }
  }
}

/** Accesorio de cabeza nuevo (los clásicos — goggles, cap, headphones, crown — siguen en people.js). */
function buildHeadwear(style, upper, anims) {
  const G2 = g();
  const a = style.acc;
  const acc = style.accent;
  if (a === 'gafas') { // gafas de sol
    for (const s of [-1, 1]) add(upper, G2.box, std('#111111', { metalness: 0.4, roughness: 0.15 }), [s * 0.15, HC + 0.05, 0.4], [0.24, 0.13, 0.04]);
    add(upper, G2.box, std('#111111'), [0, HC + 0.09, 0.41], [0.12, 0.03, 0.03]);
  } else if (a === 'lentes') {
    for (const s of [-1, 1]) add(upper, G2.torus, std('#2B2321'), [s * 0.15, HC + 0.05, 0.4], [0.1, 0.09, 0.3]);
  } else if (a === 'gorro') { // gorro de lana con pompón que rebota
    add(upper, G2.cap, std(acc, { roughness: 0.95 }), [0, HC + 0.08, -0.02], [1.04, 1.1, 1.04], [-0.2, 0, 0]);
    add(upper, G2.cyl, std(new Color(acc).multiplyScalar(0.8).getStyle()), [0, HC + 0.1, -0.02], [0.47, 0.1, 0.47], [-0.2, 0, 0]);
    const pom = add(upper, G2.ball, std('#F5F5F5', { roughness: 1 }), [0, HC + 0.6, -0.12], [0.12, 0.12, 0.12]);
    anims.push((t, dt, mv) => { pom.position.y = HC + 0.6 + Math.abs(Math.sin(t * (mv ? 9 : 2))) * (mv ? 0.05 : 0.015); });
  } else if (a === 'copa') { // sombrero de copa
    add(upper, G2.cyl, std('#1C1917'), [0, HC + 0.42, 0], [0.5, 0.04, 0.5]);
    add(upper, G2.cyl, std('#1C1917'), [0, HC + 0.66, 0], [0.32, 0.46, 0.32]);
    add(upper, G2.cyl, std(acc), [0, HC + 0.48, 0], [0.33, 0.08, 0.33]);
  } else if (a === 'halo') {
    const h = add(upper, G2.torus, glow('#FDE68A', 1.4), [0, HC + 0.72, 0], [0.32, 0.32, 0.5], [Math.PI / 2, 0, 0]);
    anims.push((t) => { h.position.y = HC + 0.72 + Math.sin(t * 2) * 0.04; h.rotation.z = t * 0.8; });
  } else if (a === 'flor') {
    const f = new Group(); f.position.set(0.3, HC + 0.32, 0.12); upper.add(f);
    for (let i = 0; i < 5; i++) { const an = (i / 5) * Math.PI * 2; add(f, G2.ball, std('#F472B6'), [Math.cos(an) * 0.08, Math.sin(an) * 0.08, 0], [0.065, 0.065, 0.03]); }
    add(f, G2.ball, std('#FDE047'), [0, 0, 0.02], [0.05, 0.05, 0.04]);
    anims.push((t) => { f.rotation.z = Math.sin(t * 1.5) * 0.2; });
  } else if (a === 'lazo') { // moño
    const b = new Group(); b.position.set(0, HC + 0.42, -0.2); upper.add(b);
    for (const s of [-1, 1]) add(b, G2.cone, std(acc), [s * 0.12, 0, 0], [0.11, 0.2, 0.06], [0, 0, s * Math.PI / 2]);
    add(b, G2.ball, std(acc), [0, 0, 0], [0.06, 0.06, 0.06]);
  } else if (a === 'cuernos') {
    for (const s of [-1, 1]) add(upper, G2.cone, std('#7F1D1D', { roughness: 0.4 }), [s * 0.22, HC + 0.4, 0.05], [0.08, 0.28, 0.08], [0, 0, -s * 0.45]);
  }
}

/** Rasgos propios del cuerpo (antenas, orejas de gato, perno del robot). */
function buildBodyBits(style, upper, parts, anims) {
  const G2 = g();
  const antennae = style.body === 'alien' || style.acc === 'antenas';
  if (antennae) {
    for (const s of [-1, 1]) {
      const piv = new Group(); piv.position.set(s * 0.16, HC + 0.36, 0); upper.add(piv);
      add(piv, G2.cyl, std('#1F2937'), [0, 0.18, 0], [0.018, 0.36, 0.018]);
      const tip = add(piv, G2.ball, glow(style.body === 'alien' ? '#A3E635' : style.accent, 1.1), [0, 0.38, 0], [0.07, 0.07, 0.07]);
      anims.push((t, dt, mv) => { piv.rotation.z = s * 0.25 + Math.sin(t * (mv ? 10 : 3) + s) * (mv ? 0.2 : 0.08); tip.scale.setScalar(0.07 + Math.abs(Math.sin(t * 3 + s)) * 0.015); });
    }
  }
  if (style.body === 'robot') {
    for (const s of [-1, 1]) add(upper, G2.cyl, std('#FF7000', { metalness: 0.6, roughness: 0.3 }), [s * 0.43, HC, 0], [0.09, 0.06, 0.09], [0, 0, Math.PI / 2]);
    const led = add(upper, G2.ball, glow('#22D3EE', 1.2), [0, 1.55, 0.44], [0.05, 0.05, 0.03]);
    anims.push((t) => { led.material.emissiveIntensity = 0.6 + Math.abs(Math.sin(t * 2.5)) * 0.9; });
  }
  if (style.body === 'felino') {
    for (const s of [-1, 1]) {
      add(upper, G2.cone, skinMat(style), [s * 0.26, HC + 0.42, 0], [0.13, 0.26, 0.08], [0, 0, -s * 0.3]);
      add(upper, G2.cone, std('#F9A8B8'), [s * 0.26, HC + 0.41, 0.03], [0.07, 0.17, 0.04], [0, 0, -s * 0.3]);
    }
  }
  if (style.body === 'felino' || style.back === 'cola') {
    const piv = new Group(); piv.position.set(0, 1.12, -0.36); parts.add(piv);
    const tm = style.body === 'felino' ? skinMat(style) : std(style.accent);
    for (let i = 0; i < 7; i++) add(piv, G2.ball, tm, [0, 0.05 + i * 0.1 * Math.sin(i * 0.25), -0.06 - i * 0.09], [0.08 - i * 0.004, 0.08 - i * 0.004, 0.08 - i * 0.004]);
    anims.push((t, dt, mv) => { piv.rotation.y = Math.sin(t * (mv ? 7 : 2.2)) * (mv ? 0.5 : 0.3); piv.rotation.x = -0.3 + Math.sin(t * 1.7) * 0.1; });
  }
}

/** Variaciones de cada cuerpo (rasgos que cambian la figura). */
function buildVariant(style, upper, parts, anims) {
  const G2 = g();
  const b = style.body; const v = style.variant; const sk = skinMat(style);
  const dark = new Color(style.skin).multiplyScalar(0.55).getStyle();
  const light = new Color(style.skin).lerp(new Color('#ffffff'), 0.55).getStyle();
  const tail = (mat, n = 7, r0 = 0.08, wag = 1) => {
    const piv = new Group(); piv.position.set(0, 1.12, -0.36); parts.add(piv);
    for (let i = 0; i < n; i++) add(piv, G2.ball, mat, [0, 0.03 + i * 0.03, -0.06 - i * 0.1], [r0 - i * r0 * 0.07, r0 - i * r0 * 0.07, r0 - i * r0 * 0.07]);
    anims.push((t, dt, mv) => { piv.rotation.y = Math.sin(t * (mv ? 6 : 1.8)) * (mv ? 0.45 : 0.22) * wag; });
    return piv;
  };
  if (b === 'felino') {
    if (v === 'leon') { // melena
      const m = std(new Color(style.skin).multiplyScalar(0.6).getStyle(), { roughness: 0.95 });
      for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; add(upper, G2.ball, m, [Math.cos(a) * 0.48, HC + Math.sin(a) * 0.48, -0.08], [0.2, 0.2, 0.16]); }
    }
    if (v === 'pantera') { for (const s of [-1, 1]) add(upper, G2.ball, glow('#FACC15', 0.6), [s * 0.16, HC + 0.03, 0.42], [0.05, 0.05, 0.02]); }
  } else if (b === 'oso') {
    const earM = v === 'panda' ? std('#1F1A17') : v === 'koala' ? std('#9CA3AF', { roughness: 0.95 }) : sk;
    const er = v === 'koala' ? 0.2 : 0.13;
    for (const s of [-1, 1]) { add(upper, G2.ball, earM, [s * 0.34, HC + 0.34, -0.02], [er, er, er * 0.6]); add(upper, G2.ball, std(v === 'koala' ? '#F5F5F0' : light), [s * 0.34, HC + 0.34, 0.03], [er * 0.55, er * 0.55, er * 0.3]); }
    add(upper, G2.ball, std(v === 'panda' || v === 'polar' ? '#F5F5F0' : light), [0, HC - 0.13, 0.36], [0.18, 0.13, 0.12]); // hocico
    if (v === 'koala') add(upper, G2.ball, std('#1F1A17', { roughness: 0.4 }), [0, HC - 0.06, 0.47], [0.09, 0.11, 0.06]);
    if (v === 'panda') for (const s of [-1, 1]) add(upper, G2.ball, std('#1F1A17'), [s * 0.4, 1.55, 0], [0.16, 0.24, 0.2]); // hombros negros
    add(parts, G2.ball, sk, [0, 1.0, -0.4], [0.11, 0.11, 0.11]);
  } else if (b === 'conejo') {
    const L = v === 'liebre' ? 0.62 : v === 'conejito' ? 0.32 : 0.5;
    const W = v === 'liebre' ? 0.09 : 0.12;
    for (const s of [-1, 1]) {
      const piv = new Group(); piv.position.set(s * 0.15, HC + 0.38, 0); upper.add(piv);
      add(piv, G2.ball, sk, [0, L / 2, 0], [W, L / 2, 0.06]);
      add(piv, G2.ball, std('#F9A8B8'), [0, L / 2, 0.03], [W * 0.55, L * 0.4, 0.03]);
      const droop = v === 'orejon';
      anims.push((t, dt, mv) => { piv.rotation.z = droop ? s * 2.3 : s * (0.12 + Math.sin(t * (mv ? 9 : 2) + s) * (mv ? 0.12 : 0.05)); piv.rotation.x = droop ? 0.3 : -0.1; });
    }
    add(parts, G2.ball, std('#F5F5F0', { roughness: 0.95 }), [0, 1.02, -0.42], [0.13, 0.13, 0.13]); // cola de algodón
  } else if (b === 'dino') {
    const piv = tail(sk, 9, 0.17, 0.7);
    piv.position.y = 0.95;
    const spikeM = std(v === 'estego' ? '#F97316' : dark);
    if (v === 'estego') for (let i = 0; i < 5; i++) add(parts, G2.cone, spikeM, [0, 1.95 - i * 0.22, -0.42 - Math.sin(i * 0.6) * 0.05], [0.04, 0.24, 0.18], [-0.5, 0, 0]);
    else for (let i = 0; i < 6; i++) add(upper, G2.cone, spikeM, [0, HC + 0.42 - i * 0.2, -0.3 - (i > 1 ? 0.12 : 0)], [0.06, 0.14, 0.06], [-0.6 - i * 0.15, 0, 0]);
    if (v === 'tricera') {
      for (const s of [-1, 1]) add(upper, G2.cone, std('#F5F1EA'), [s * 0.16, HC + 0.28, 0.36], [0.05, 0.3, 0.05], [1.1, 0, -s * 0.15]);
      add(upper, G2.cone, std('#F5F1EA'), [0, HC - 0.1, 0.5], [0.04, 0.16, 0.04], [1.3, 0, 0]);
      add(upper, G2.cylOpen, std(dark, { side: DoubleSide }), [0, HC + 0.18, -0.15], [0.62, 0.08, 0.62], [Math.PI / 2 - 0.35, 0, 0]);
    }
    if (v === 'raptor') add(upper, G2.cone, std('#EF4444'), [0, HC + 0.5, -0.05], [0.07, 0.3, 0.2], [-0.4, 0, 0]);
    add(upper, G2.ball, sk, [0, HC - 0.12, 0.3], [0.3, 0.2, 0.22]); // hocico
  } else if (b === 'alien') {
    if (v === 'cornudo') for (let i = 0; i < 5; i++) add(upper, G2.cone, std('#7C3AED'), [(i - 2) * 0.14, HC + 0.42 - Math.abs(i - 2) * 0.06, -0.05], [0.05, 0.2, 0.05], [0, 0, (i - 2) * -0.3]);
    if (v === 'pulpo') for (let i = 0; i < 6; i++) {
      const piv = new Group(); piv.position.set(Math.cos(i) * 0.18, HC - 0.35, 0.2 + Math.sin(i) * 0.08); upper.add(piv);
      add(piv, G2.ball, sk, [0, -0.15, 0], [0.05, 0.17, 0.05]);
      anims.push((t) => { piv.rotation.z = Math.sin(t * 2.4 + i) * 0.4; piv.rotation.x = Math.cos(t * 2 + i) * 0.25; });
    }
  } else if (b === 'robot') {
    if (v === 'androide') { const line = add(upper, G2.box, glow('#22D3EE', 1), [0, 1.42, 0.43], [0.05, 0.5, 0.02]); anims.push((t) => { line.material.emissiveIntensity = 0.5 + Math.abs(Math.sin(t * 3)) * 1.2; }); }
    if (v === 'retro') {
      for (const s of [-1, 1]) add(upper, G2.box, std('#9CA3AF', { metalness: 0.7, roughness: 0.3 }), [s * 0.5, HC, 0], [0.1, 0.22, 0.22]);
      const piv = new Group(); piv.position.set(0, HC + 0.45, 0); upper.add(piv);
      add(piv, G2.cyl, std('#4B5563'), [0, 0.15, 0], [0.02, 0.3, 0.02]);
      const tip = add(piv, G2.ball, glow('#EF4444', 1.2), [0, 0.32, 0], [0.06, 0.06, 0.06]);
      anims.push((t) => { tip.material.emissiveIntensity = Math.sin(t * 6) > 0 ? 1.5 : 0.2; piv.rotation.z = Math.sin(t * 2) * 0.1; });
    }
    if (v === 'mecha') for (const s of [-1, 1]) add(upper, G2.box, std('#FF7000', { metalness: 0.6, roughness: 0.35 }), [s * 0.55, 1.75, 0], [0.34, 0.2, 0.46], [0, 0, s * -0.25]);
  } else if (b === 'zombi') {
    if (v === 'momia') {
      const band = std('#E7E0CC', { roughness: 1 });
      for (let i = 0; i < 6; i++) add(upper, G2.torus, band, [0, 0.95 + i * 0.18, 0], [0.44, 0.44, 0.9], [Math.PI / 2 + (i % 2 ? 0.12 : -0.12), 0, 0]);
      for (let i = 0; i < 3; i++) add(upper, G2.torus, band, [0, HC - 0.2 + i * 0.2, 0], [0.47, 0.47, 0.9], [Math.PI / 2 + (i % 2 ? 0.15 : -0.1), 0, 0]);
    }
    if (v === 'vampiro') { // capa con cuello alto
      const cape = add(upper, G2.plane, std('#111827', { side: DoubleSide }), [0, 1.3, -0.44], [1.0, 1.5, 1]);
      add(upper, G2.plane, std('#B91C1C', { side: DoubleSide }), [0, 1.3, -0.43], [0.9, 1.4, 1]);
      for (const s of [-1, 1]) add(upper, G2.plane, std('#111827', { side: DoubleSide }), [s * 0.3, 2.0, -0.2], [0.45, 0.4, 1], [0, s * 0.9, 0]);
      anims.push((t, dt, mv) => { cape.rotation.x = mv ? 0.25 + Math.sin(t * 8) * 0.06 : 0.05; });
    }
  }
}

/** Ropa extra según el tipo (sobre el torso y las piernas que crea people.js). */
function buildTop(style, upper, parts, anims) {
  const G2 = g();
  const c = style.color;
  const darker = new Color(c).multiplyScalar(0.72).getStyle();
  if (style.outfit === 'chaqueta') {
    add(upper, G2.box, std('#F5F1EA'), [0, 1.36, 0.445], [0.2, 0.8, 0.02], [-0.1, 0, 0]);
    for (const s of [-1, 1]) add(upper, G2.box, std(darker), [s * 0.16, 1.74, 0.36], [0.16, 0.2, 0.05], [-0.3, 0, s * 0.5]);
    for (let i = 0; i < 3; i++) add(upper, G2.ball, std('#C9A24B', { metalness: 0.7 }), [0.14, 1.5 - i * 0.2, 0.455], [0.025, 0.025, 0.015]);
  } else if (style.outfit === 'traje') {
    add(upper, G2.cone, std('#FFFFFF'), [0, 1.62, 0.43], [0.18, 0.42, 0.02], [Math.PI - 0.1, 0, 0]);
    add(upper, G2.box, std(style.accent), [0, 1.48, 0.455], [0.07, 0.42, 0.02], [-0.1, 0, 0]);
    add(upper, G2.box, std(style.accent), [0, 1.7, 0.44], [0.11, 0.07, 0.04]);
  } else if (style.outfit === 'deportiva') {
    for (const s of [-1, 1]) add(upper, G2.box, std('#FFFFFF'), [s * 0.3, 1.5, 0.3], [0.05, 0.85, 0.05], [-0.1, 0, s * 0.12]);
    const num = new Mesh(new PlaneGeometry(0.5, 0.42), new MeshBasicMaterial({ transparent: true, map: canvasTex(128, 108, (x) => { x.fillStyle = '#fff'; x.font = '900 88px Inter, system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('10', 64, 58); }) }));
    num.position.set(0, 1.42, -0.455); num.rotation.y = Math.PI; upper.add(num);
  } else if (style.outfit === 'sueter') {
    add(upper, G2.torus, std(darker), [0, 1.82, 0], [0.2, 0.2, 0.5], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 4; i++) add(upper, G2.box, std(darker), [0, 1.62 - i * 0.18, 0.44], [0.5, 0.04, 0.02], [-0.1, 0, 0]);
  } else if (style.outfit === 'vestido') {
    add(parts, G2.cone, std(c, { side: DoubleSide }), [0, 0.86, 0], [0.62, 0.7, 0.62], [Math.PI, 0, 0]).geometry = new ConeGeometry(1, 1, 12, 1, true);
    add(upper, G2.cyl, std(style.accent), [0, 1.0, 0], [0.47, 0.07, 0.47]);
  }
}
function buildBottom(style, parts, l1, l2, anims) {
  const G2 = g();
  const pm = std(style.pants, { roughness: 0.9 });
  if (style.bottom === 'shorts') for (const leg of [l1, l2]) add(leg, G2.cyl, pm, [0, -0.16, 0], [0.175, 0.36, 0.175]);
  if (style.bottom === 'jogger') for (const leg of [l1, l2]) add(leg, G2.cyl, std(new Color(style.pants).multiplyScalar(0.7).getStyle()), [0, -0.84, 0], [0.145, 0.1, 0.145]);
  if (style.bottom === 'falda' && style.outfit !== 'vestido') {
    const sk = add(parts, G2.cone, pm, [0, 0.9, 0], [0.56, 0.48, 0.56], [Math.PI, 0, 0]);
    sk.geometry = new ConeGeometry(1, 1, 12, 1, true); sk.material = std(style.pants, { roughness: 0.9, side: DoubleSide });
    anims.push((t, dt, mv) => { sk.scale.x = sk.scale.z = 0.56 + (mv ? Math.abs(Math.sin(t * 9)) * 0.04 : 0); });
  }
}
function buildShoes(style, l1, l2) {
  const G2 = g();
  const sm = std(style.shoeColor, { roughness: 0.5 });
  for (const leg of [l1, l2]) {
    if (style.shoes === 'botas') add(leg, G2.cyl, sm, [0, -0.8, 0.01], [0.16, 0.36, 0.16]);
    if (style.shoes === 'tacones') add(leg, G2.box, sm, [0, -1.02, -0.13], [0.07, 0.12, 0.07]);
    if (style.shoes === 'sandalias') for (const z of [0.1, -0.05]) add(leg, G2.box, sm, [0, -0.95, z], [0.27, 0.03, 0.05]);
  }
}
function buildBack(style, upper, anims, flying) {
  const G2 = g();
  const acc = style.accent;
  if (style.back === 'capa') {
    const piv = new Group(); piv.position.set(0, 1.84, -0.42); upper.add(piv);
    const cape = new Mesh(new PlaneGeometry(0.9, 1.35, 1, 8).translate(0, -0.675, 0), std(acc, { side: DoubleSide, roughness: 0.7, flatShading: false }));
    piv.add(cape);
    const pos = cape.geometry.attributes.position;
    const base = Float32Array.from(pos.array);
    anims.push((t, dt, mv) => {
      piv.rotation.x = (mv || flying()) ? 0.55 + Math.sin(t * 6) * 0.08 : 0.08 + Math.sin(t * 1.4) * 0.03;
      for (let i = 0; i < pos.count; i++) { const y = base[i * 3 + 1]; pos.array[i * 3 + 2] = base[i * 3 + 2] - Math.sin(t * (mv ? 9 : 2.5) + y * 3.5) * 0.05 * -y; }
      pos.needsUpdate = true;
    });
  } else if (style.back === 'mochila') {
    add(upper, G2.box, std(acc, { roughness: 0.8 }), [0, 1.38, -0.55], [0.56, 0.62, 0.24]);
    add(upper, G2.box, std(new Color(acc).multiplyScalar(0.75).getStyle()), [0, 1.24, -0.68], [0.4, 0.24, 0.06]);
    for (const s of [-1, 1]) add(upper, G2.box, std('#2E2E2E'), [s * 0.2, 1.45, -0.02], [0.06, 0.8, 0.9]).scale.z = 0.86;
  } else if (style.back === 'propulsor') {
    const flames = [];
    for (const s of [-1, 1]) {
      add(upper, G2.cyl, std('#B9C2C7', { metalness: 0.8, roughness: 0.25 }), [s * 0.17, 1.42, -0.55], [0.13, 0.6, 0.13]);
      add(upper, G2.cone, std('#FF7000', { metalness: 0.5 }), [s * 0.17, 1.8, -0.55], [0.13, 0.18, 0.13]);
      flames.push(add(upper, G2.cone, glow('#FFB020', 2), [s * 0.17, 0.98, -0.55], [0.1, 0.3, 0.1], [Math.PI, 0, 0]));
    }
    anims.push((t, dt, mv) => { const on = flying() || mv; for (const f of flames) { const k = on ? 0.7 + Math.random() * 0.6 : 0.15 + Math.random() * 0.1; f.scale.set(0.1 * (on ? 1 : 0.6), 0.3 * k, 0.1 * (on ? 1 : 0.6)); f.position.y = 1.12 - 0.15 * k; } });
  }
}
function buildHand(style, armR, anims) {
  const G2 = g();
  const h = new Group(); h.position.set(0, -0.86, 0.05); armR.add(h);
  if (style.hand === 'globo') {
    add(h, G2.cyl, std('#F5F5F5'), [0, 0.65, 0], [0.006, 1.3, 0.006]);
    const b = add(h, G2.ball, std(style.accent, { roughness: 0.25, flatShading: false }), [0, 1.42, 0], [0.26, 0.3, 0.26]);
    anims.push((t) => { b.position.set(Math.sin(t * 1.3) * 0.08, 1.42 + Math.sin(t * 2.1) * 0.06, Math.cos(t * 1.1) * 0.05); });
  } else if (style.hand === 'bolsa') { // bolsa de compras BRUNO
    add(h, G2.box, std('#FF7000'), [0, -0.2, 0], [0.32, 0.36, 0.14]);
    add(h, G2.torus, std('#2E2E2E'), [0, 0.02, 0], [0.09, 0.09, 0.3]);
  } else if (style.hand === 'cafe') {
    add(h, G2.cyl, std('#F5F1EA'), [0, 0.02, 0.06], [0.07, 0.18, 0.07]);
    add(h, G2.cyl, std('#7C2D12'), [0, 0.12, 0.06], [0.075, 0.04, 0.075]);
  } else if (style.hand === 'celular') {
    add(h, G2.box, std('#111111', { metalness: 0.5 }), [0, 0.02, 0.06], [0.1, 0.18, 0.02]);
    const sc = add(h, G2.box, glow('#38BDF8', 0.8), [0, 0.02, 0.072], [0.085, 0.15, 0.004]);
    anims.push((t) => { sc.material.emissiveIntensity = 0.5 + Math.abs(Math.sin(t * 1.3)) * 0.6; });
  } else if (style.hand === 'helado') {
    add(h, G2.cone, std('#D9A441'), [0, 0.04, 0.06], [0.07, 0.2, 0.07], [Math.PI, 0, 0]);
    add(h, G2.ball, std('#F9A8D4'), [0, 0.17, 0.06], [0.085, 0.085, 0.085]);
  }
}
function buildFx(style, body, anims) {
  if (style.fx === 'none') return;
  const G2 = g();
  const n = style.fx === 'burbujas' ? 7 : 9;
  const color = style.fx === 'brillos' ? '#FDE68A' : style.fx === 'estrellas' ? '#FFB020' : '#FF7000';
  const bits = [];
  for (let i = 0; i < n; i++) {
    const m = style.fx === 'burbujas'
      ? new Mesh(G2.ball, new MeshStandardMaterial({ color, transparent: true, opacity: 0.45, roughness: 0.1, emissive: color, emissiveIntensity: 0.3 }))
      : new Mesh(G2.oct, glow(color, 1.6));
    m.userData = { p: Math.random() * 6.28, r: 0.7 + Math.random() * 0.35, h: Math.random() * 2.6 };
    body.add(m); bits.push(m);
  }
  anims.push((t, dt) => {
    for (const m of bits) {
      const u = m.userData;
      if (style.fx === 'burbujas') {
        u.h += dt * 0.7; if (u.h > 3.2) u.h = 0.2;
        m.position.set(Math.sin(u.p + t) * u.r * 0.6, u.h, Math.cos(u.p + t) * u.r * 0.6);
        m.scale.setScalar(0.05 + (u.h / 3.2) * 0.06);
      } else {
        const a = u.p + t * (style.fx === 'estrellas' ? 0.9 : 1.6);
        m.position.set(Math.cos(a) * u.r, 0.6 + u.h * 0.7 + Math.sin(t * 2 + u.p) * 0.15, Math.sin(a) * u.r);
        m.rotation.y = t * 3; m.scale.setScalar(0.04 + Math.abs(Math.sin(t * 4 + u.p)) * 0.035);
      }
    }
  });
}

/** Agrega todas las piezas del look. Devuelve la lista de animaciones (t, dt, moving). */
export function buildLook(style, { upper, parts, l1, l2, armR, flying }) {
  const anims = [];
  buildHair(style, upper, anims);
  buildHeadwear(style, upper, anims);
  buildBodyBits(style, upper, parts, anims);
  buildVariant(style, upper, parts, anims);
  buildTop(style, upper, parts, anims);
  buildBottom(style, parts, l1, l2, anims);
  buildShoes(style, l1, l2);
  buildBack(style, upper, anims, flying);
  buildHand(style, armR, anims);
  buildFx(style, parts, anims);
  return anims;
}
