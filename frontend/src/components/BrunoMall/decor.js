// B-Mall 3D · plazas en el centro de cada piso: una o dos decoraciones por piso, entre los pasillos.
//   fuente   · fuente de mármol de tres niveles con chorros animados
//   parque   · miniparque con césped, árboles, bancas y faroles
//   cafe     · cafetería con quiosco, toldo y mesas con sombrillas
//   arte     · escultura abstracta que gira sobre un pedestal, con anillo de luz
// Casi todo va unido en una sola malla con colores por vértice (pocas llamadas de dibujo).
import {
  AdditiveBlending, BoxGeometry, BufferGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group,
  IcosahedronGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Points, PointsMaterial, SphereGeometry, SRGBColorSpace,
  TorusGeometry, TorusKnotGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { applyPbr } from './materials';

export const DECOR_KINDS = ['fuente', 'parque', 'cafe', 'arte'];

function merged(parts) {
  const geos = parts.map(([geo, color, [x = 0, y = 0, z = 0] = [], [sx = 1, sy = 1, sz = 1] = [], [rx = 0, ry = 0, rz = 0] = []]) => {
    const g = geo.clone().scale(sx, sy, sz);
    if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz);
    g.translate(x, y, z);
    const n = g.attributes.position.count; const c = new Color(color); const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    g.setAttribute('color', new Float32BufferAttribute(arr, 3));
    const out = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(out.attributes)) if (!['position', 'normal', 'color'].includes(k)) out.deleteAttribute(k);
    return out;
  });
  const out = mergeGeometries(geos, false) || new BufferGeometry();
  geos.forEach((g) => g.dispose());
  return out;
}

const box = new BoxGeometry(1, 1, 1);
const cyl = new CylinderGeometry(1, 1, 1, 24);
const cyl8 = new CylinderGeometry(1, 1, 1, 8);
const sph = new SphereGeometry(1, 14, 10);
const ico = new IcosahedronGeometry(1, 1);
const cone = new ConeGeometry(1, 1, 16);

function tree(x, z, s = 1, leaf = '#4E9A3C') {
  return [[cyl8, '#6B4A2E', [x, 0.9 * s, z], [0.09 * s, 1.8 * s, 0.09 * s]], [ico, leaf, [x, 2.2 * s, z], [0.75 * s, 0.7 * s, 0.75 * s]],
    [ico, '#5FAE48', [x + 0.35 * s, 1.95 * s, z + 0.2 * s], [0.45 * s, 0.42 * s, 0.45 * s]], [ico, '#3F8A31', [x - 0.3 * s, 2.5 * s, z - 0.15 * s], [0.45 * s, 0.45 * s, 0.45 * s]]];
}
function bench(x, z, ry, wood = '#B07A45') {
  const c = Math.cos(ry); const s = Math.sin(ry);
  const at = (lx, ly, lz) => [x + lx * c + lz * s, ly, z - lx * s + lz * c];
  return [
    [box, wood, at(0, 0.45, 0), [1.6, 0.07, 0.45], [0, ry, 0]], [box, wood, at(0, 0.78, -0.2), [1.6, 0.35, 0.06], [0, ry, 0]],
    [box, '#2A2826', at(-0.7, 0.22, 0), [0.07, 0.45, 0.42], [0, ry, 0]], [box, '#2A2826', at(0.7, 0.22, 0), [0.07, 0.45, 0.42], [0, ry, 0]],
  ];
}
function lamp(x, z) {
  return [[cyl8, '#2A2826', [x, 1.5, z], [0.05, 3, 0.05]], [cyl8, '#2A2826', [x, 0.05, z], [0.18, 0.1, 0.18]], [sph, '#FFE7C2', [x, 3.05, z], [0.2, 0.2, 0.2]]];
}
function signTex(text, bg = '#3B3836') {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d');
  x.fillStyle = bg; x.beginPath(); x.roundRect(4, 4, 504, 120, 30); x.fill();
  x.fillStyle = '#FFF4E6'; x.font = '800 64px Inter, system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 256, 68);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}

/** Construye una decoración. Devuelve { group, radius, update(t, dt), dispose }. */
export function buildDecor(kind, { labels = {} } = {}) {
  const group = new Group();
  const owned = [];
  const anims = [];
  const deco = new MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05 });
  const marble = new MeshStandardMaterial({ color: '#F3EEE6', roughness: 0.25, metalness: 0.02 });
  applyPbr(marble, 'cc0-marble-01', { repeat: [2, 2] });
  owned.push(deco, marble);
  const addMerged = (parts, mat = deco) => { const g = merged(parts); owned.push(g); const m = new Mesh(g, mat); group.add(m); return m; };
  let radius = 3.6;

  if (kind === 'fuente') {
    radius = 3.4;
    const basin = [[cyl, '#F3EEE6', [0, 0.3, 0], [3.2, 0.6, 3.2]], [cyl, '#E9E1D5', [0, 0.62, 0], [3.35, 0.08, 3.35]],
      [cyl, '#F3EEE6', [0, 1.1, 0], [0.45, 1.2, 0.45]], [cyl, '#F3EEE6', [0, 1.75, 0], [1.7, 0.25, 1.7]],
      [cyl, '#F3EEE6', [0, 2.35, 0], [0.3, 1.0, 0.3]], [cyl, '#F3EEE6', [0, 2.9, 0], [0.9, 0.18, 0.9]], [sph, '#FF7000', [0, 3.15, 0], [0.22, 0.22, 0.22]]];
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; basin.push([box, '#FF7000', [Math.cos(a) * 3.36, 0.66, Math.sin(a) * 3.36], [0.35, 0.03, 0.08], [0, -a, 0]]); }
    addMerged(basin, marble).userData.baked = true;
    const water = new MeshStandardMaterial({ color: '#6EC6E8', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.78, emissive: new Color('#2A8FBF'), emissiveIntensity: 0.25 });
    owned.push(water);
    const w1g = new CylinderGeometry(3.05, 3.05, 0.04, 40); const w2g = new CylinderGeometry(1.6, 1.6, 0.04, 32); owned.push(w1g, w2g);
    const w1 = new Mesh(w1g, water); w1.position.y = 0.55; const w2 = new Mesh(w2g, water); w2.position.y = 1.86;
    group.add(w1, w2);
    // chorros: partículas que suben y caen en arco
    const N = 260; const pos = new Float32Array(N * 3); const seed = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) { seed[i * 2] = Math.random() * Math.PI * 2; seed[i * 2 + 1] = Math.random(); }
    const pg = new BufferGeometry(); pg.setAttribute('position', new Float32BufferAttribute(pos, 3)); owned.push(pg);
    const pm = new PointsMaterial({ color: '#CFEFFF', size: 0.09, transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false }); owned.push(pm);
    const pts = new Points(pg, pm); group.add(pts);
    anims.push((t) => {
      const a = pg.attributes.position;
      for (let i = 0; i < N; i++) {
        const ph = (t * 0.7 + seed[i * 2 + 1]) % 1; const ang = seed[i * 2];
        const top = i % 3 === 0; // un tercio desde la copa, el resto desde el plato medio
        const r0 = top ? 0.1 : 0.4; const rr = r0 + ph * (top ? 1.4 : 1.6); const y0 = top ? 3.2 : 1.95;
        a.setXYZ(i, Math.cos(ang) * rr, y0 + ph * (top ? 1.0 : 0.6) - ph * ph * (top ? 2.6 : 2.1), Math.sin(ang) * rr);
      }
      a.needsUpdate = true;
      w1.material.emissiveIntensity = 0.22 + Math.sin(t * 2) * 0.05;
    });
    // bancas alrededor
    addMerged([...bench(0, 4.6, Math.PI), ...bench(0, -4.6, 0), ...bench(4.6, 0, -Math.PI / 2), ...bench(-4.6, 0, Math.PI / 2)]);
  } else if (kind === 'parque') {
    radius = 3.9;
    const grass = new MeshStandardMaterial({ color: '#6FAF4F', roughness: 0.95 }); owned.push(grass);
    applyPbr(grass, 'cc0-grass-ground', { repeat: [3, 3], maps: ['normal', 'roughness'] }); // conserva el verde
    const gg = new CylinderGeometry(4, 4.1, 0.22, 40); owned.push(gg);
    const lawn = new Mesh(gg, grass); lawn.position.y = 0.11; group.add(lawn);
    const curb = new TorusGeometry(4.05, 0.12, 6, 48).rotateX(Math.PI / 2); owned.push(curb);
    const cm = new Mesh(curb, marble); cm.position.y = 0.2; group.add(cm);
    const parts = [...tree(-2.2, -1.2, 1.1), ...tree(2.1, -1.6, 0.95, '#58A445'), ...tree(0.4, 2.3, 1.2, '#4A9338'), ...tree(-2.4, 1.9, 0.8),
      ...bench(0.2, -0.2, 0.4), ...bench(-0.8, 3.4, Math.PI - 0.3), ...lamp(2.9, 1.6), ...lamp(-3.1, -2.8)];
    // caminito de piedras y flores
    for (let i = 0; i < 7; i++) parts.push([cyl, '#E7DFD2', [-3.6 + i * 1.05, 0.24, -0.1 + Math.sin(i) * 0.4], [0.32, 0.04, 0.32]]);
    const fl = ['#F472B6', '#FACC15', '#FF7000', '#FFFFFF', '#A78BFA'];
    for (let i = 0; i < 26; i++) { const a = Math.random() * Math.PI * 2; const r = 2.8 + Math.random() * 0.9; parts.push([sph, fl[i % fl.length], [Math.cos(a) * r, 0.32, Math.sin(a) * r], [0.09, 0.09, 0.09]]); }
    addMerged(parts).userData.baked = true;
    // mariposas / luciérnagas que revolotean
    const bfM = new MeshBasicMaterial({ color: '#FFB347', side: DoubleSide }); owned.push(bfM);
    const bfG = new PlaneGeometry(0.16, 0.1); owned.push(bfG);
    const flies = Array.from({ length: 5 }, (_, i) => { const f = new Mesh(bfG, bfM); group.add(f); return { f, ph: i * 1.7 }; });
    anims.push((t) => { for (const { f, ph } of flies) { f.position.set(Math.cos(t * 0.6 + ph) * 2.2, 1.2 + Math.sin(t * 1.3 + ph) * 0.4, Math.sin(t * 0.8 + ph) * 2.2); f.rotation.y = t * 3 + ph; f.scale.x = 0.6 + Math.abs(Math.sin(t * 14 + ph)); } });
  } else if (kind === 'cafe') {
    radius = 3.8;
    const parts = [
      // quiosco redondo con barra
      [cyl, '#3B3836', [0, 0.55, 0], [1.3, 1.1, 1.3]], [cyl, '#C9A27A', [0, 1.13, 0], [1.42, 0.06, 1.42]],
      [cyl, '#2A2826', [0, 2.0, 0], [0.08, 1.8, 0.08]], [cone, '#FF7000', [0, 3.2, 0], [1.9, 0.7, 1.9]], [cone, '#FFFFFF', [0, 3.21, 0], [1.2, 0.5, 1.2]],
      [cyl, '#F2E6D6', [0.3, 1.3, 0.4], [0.16, 0.3, 0.16]], [cyl, '#2E2E2E', [-0.4, 1.28, 0.3], [0.12, 0.22, 0.12]],
    ];
    const ring = (n, r, f) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + 0.4; f(Math.cos(a) * r, Math.sin(a) * r, a); } };
    ring(4, 2.9, (x, z, a) => {
      parts.push([cyl, '#F3EEE6', [x, 0.74, z], [0.42, 0.04, 0.42]], [cyl, '#2A2826', [x, 0.37, z], [0.04, 0.74, 0.04]], [cyl, '#2A2826', [x, 0.02, z], [0.25, 0.04, 0.25]]);
      parts.push([cyl, '#2A2826', [x, 1.2, z], [0.025, 2.0, 0.025]], [cone, ['#FF7000', '#F3EEE6', '#3B3836', '#C9A27A'][Math.round(a) % 4], [x, 2.25, z], [1.0, 0.35, 1.0]]);
      for (const s of [-1, 1]) { const cx = x + Math.cos(a + s * 1.4) * 0.75; const cz = z + Math.sin(a + s * 1.4) * 0.75; parts.push([box, '#B07A45', [cx, 0.46, cz], [0.42, 0.05, 0.42]], [box, '#B07A45', [cx, 0.72, cz], [0.42, 0.45, 0.05], [0, -(a + s * 1.4) + Math.PI / 2, 0]], [cyl8, '#2A2826', [cx, 0.23, cz], [0.03, 0.46, 0.03]]); }
      parts.push([cyl, '#F2E6D6', [x + 0.1, 0.8, z], [0.05, 0.08, 0.05]]);
    });
    parts.push(...tree(3.4, -2.2, 0.6), ...tree(-3.3, 2.4, 0.6));
    addMerged(parts).userData.baked = true;
    const st = signTex(labels.cafe || 'CAFÉ BRUNO', '#3B3836'); owned.push(st);
    const sm = new MeshBasicMaterial({ map: st, transparent: true, side: DoubleSide }); owned.push(sm);
    const sg = new PlaneGeometry(1.8, 0.45); owned.push(sg);
    for (const ry of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { const s = new Mesh(sg, sm); s.position.set(Math.sin(ry) * 1.32, 1.65, Math.cos(ry) * 1.32); s.rotation.y = ry; group.add(s); }
    // vapor del café
    const sv = new MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.35, depthWrite: false }); owned.push(sv);
    const puffG = new SphereGeometry(0.07, 8, 6); owned.push(puffG);
    const puffs = Array.from({ length: 6 }, (_, i) => { const m = new Mesh(puffG, sv); group.add(m); return { m, ph: i / 6 }; });
    anims.push((t) => { for (const { m, ph } of puffs) { const k = (t * 0.5 + ph) % 1; m.position.set(0.3 + Math.sin(t + ph * 9) * 0.05, 1.5 + k * 0.7, 0.4); m.scale.setScalar(0.6 + k * 1.4); } });
  } else { // arte
    radius = 3.2;
    addMerged([[cyl, '#F3EEE6', [0, 0.35, 0], [1.6, 0.7, 1.6]], [cyl, '#3B3836', [0, 0.72, 0], [1.66, 0.05, 1.66]], [cyl, '#E9E1D5', [0, 0.04, 0], [3.0, 0.08, 3.0]],
      ...[0, 1, 2, 3, 4, 5].map((i) => { const a = (i / 6) * Math.PI * 2; return [box, '#C9A27A', [Math.cos(a) * 2.6, 0.5, Math.sin(a) * 2.6], [0.12, 1.0, 0.12]]; })], marble).userData.baked = true;
    const knotG = new TorusKnotGeometry(0.9, 0.22, 160, 18, 2, 3); owned.push(knotG);
    const knotM = new MeshStandardMaterial({ color: '#FF7000', roughness: 0.18, metalness: 0.75, emissive: new Color('#7a2a00'), emissiveIntensity: 0.25 }); owned.push(knotM);
    const knot = new Mesh(knotG, knotM); knot.position.y = 2.2; group.add(knot);
    const ringG = new TorusGeometry(1.5, 0.04, 8, 64).rotateX(Math.PI / 2); owned.push(ringG);
    const ringM = new MeshBasicMaterial({ color: '#FFD3A1', transparent: true, opacity: 0.8 }); owned.push(ringM);
    const halo = new Mesh(ringG, ringM); halo.position.y = 0.78; group.add(halo);
    const plaqueT = signTex(labels.art || 'ARTE · BRUNO', '#2A2826'); owned.push(plaqueT);
    const pm = new MeshBasicMaterial({ map: plaqueT, transparent: true }); owned.push(pm);
    const pgeo = new PlaneGeometry(1.2, 0.3); owned.push(pgeo);
    const plq = new Mesh(pgeo, pm); plq.position.set(0, 0.4, 1.62); group.add(plq);
    // cordón alrededor (postes ya puestos) + luz que respira
    anims.push((t) => { knot.rotation.y = t * 0.35; knot.rotation.x = Math.sin(t * 0.4) * 0.2; knot.position.y = 2.2 + Math.sin(t * 0.9) * 0.08; halo.material.opacity = 0.55 + Math.sin(t * 1.6) * 0.25; });
  }
  return {
    group,
    radius,
    update(t, dt) { for (const a of anims) a(t, dt); },
    dispose() { owned.forEach((o) => o.dispose?.()); },
  };
}
