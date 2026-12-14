// Alas PREMIUM del avatar (B-Mall): salen de la espalda y se despliegan al empezar a flotar/volar, aletean al moverte
// y se recogen al aterrizar. Modelos livianos hechos con plumas/membranas planas (sin texturas externas).
import { Color, DoubleSide, Group, Mesh, MeshStandardMaterial, Shape, ShapeGeometry } from 'three';

export const WINGS = ['none', 'angel', 'fenix', 'mariposa', 'dragon', 'neon'];
export const PREMIUM_WINGS = WINGS.filter((w) => w !== 'none');

const cache = {};
function feather(len, wid) {
  const k = `f${len}|${wid}`;
  if (cache[k]) return cache[k];
  const s = new Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(wid, len * 0.35, wid * 0.55, len * 0.85);
  s.quadraticCurveTo(0, len * 1.04, -wid * 0.35, len * 0.8);
  s.quadraticCurveTo(-wid * 0.6, len * 0.3, 0, 0);
  cache[k] = new ShapeGeometry(s, 6);
  return cache[k];
}
function lobe(w, h, k) {
  if (cache[k]) return cache[k];
  const s = new Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(w * 0.2, h * 0.9, w * 1.1, h * 1.05, w, h * 0.35);
  s.bezierCurveTo(w * 0.95, -h * 0.05, w * 0.4, -h * 0.1, 0, 0);
  cache[k] = new ShapeGeometry(s, 10);
  return cache[k];
}
function membrane() {
  if (cache.mem) return cache.mem;
  const s = new Shape();
  s.moveTo(0, 0);
  s.lineTo(0.35, 0.55); s.lineTo(1.0, 0.95); s.lineTo(1.75, 0.7);
  s.quadraticCurveTo(1.45, 0.4, 1.55, 0.05);
  s.quadraticCurveTo(1.2, 0.05, 1.12, -0.32);
  s.quadraticCurveTo(0.8, -0.1, 0.62, -0.5);
  s.quadraticCurveTo(0.4, -0.15, 0, 0);
  cache.mem = new ShapeGeometry(s, 8);
  return cache.mem;
}
const mats = {};
function m(key, opts) { if (!mats[key]) mats[key] = new MeshStandardMaterial({ side: DoubleSide, roughness: 0.6, ...opts }); return mats[key]; }

/** Un ala (la derecha: se extiende hacia +x). La izquierda se crea con mirror = -1. */
function oneWing(kind, mirror) {
  const g = new Group();
  const add = (geo, mat, x, y, rz, s = 1, z = 0) => { const o = new Mesh(geo, mat); o.position.set(x, y, z); o.rotation.z = rz; o.scale.setScalar(s); g.add(o); return o; };
  if (kind === 'angel' || kind === 'fenix' || kind === 'neon') {
    const pal = kind === 'angel' ? ['#FFFFFF', '#F4EFE8', '#E6DED3'] : kind === 'fenix' ? ['#FFD34D', '#FF8A1F', '#E2401B'] : ['#7DF9FF', '#B57BFF', '#FF4FD8'];
    const emi = kind === 'angel' ? 0 : kind === 'fenix' ? 0.55 : 0.9;
    // tres hileras de plumas en abanico: cubiertas cortas, secundarias y primarias largas
    const rows = [[7, 0.42, 0.13, 0.2, 0], [8, 0.72, 0.16, 0.12, -0.01], [9, 1.15, 0.19, 0.05, -0.02]];
    rows.forEach(([n, len, wid, base, z], ri) => {
      const mat = m(`${kind}${ri}`, { color: pal[ri], emissive: new Color(pal[ri]), emissiveIntensity: emi * (0.6 + ri * 0.2), metalness: kind === 'neon' ? 0.3 : 0.05, transparent: kind === 'neon', opacity: kind === 'neon' ? 0.85 : 1 });
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        const x = 0.08 + t * (0.75 + ri * 0.28);
        const y = base + Math.sin(t * Math.PI) * 0.22 - t * 0.12;
        add(feather(len * (0.75 + t * 0.4), wid), mat, x, y, -0.25 - t * 1.25 + ri * 0.08, 1, z - ri * 0.01);
      }
    });
  } else if (kind === 'mariposa') {
    const up = m('mar1', { color: '#FF7000', emissive: new Color('#FF7000'), emissiveIntensity: 0.25, transparent: true, opacity: 0.86 });
    const dn = m('mar2', { color: '#8B5CF6', emissive: new Color('#8B5CF6'), emissiveIntensity: 0.25, transparent: true, opacity: 0.86 });
    const dot = m('mar3', { color: '#FFF4E6', emissive: new Color('#FFF4E6'), emissiveIntensity: 0.4 });
    add(lobe(1.35, 1.1, 'lobeU'), up, 0, 0.05, 0.1);
    const low = add(lobe(0.95, 0.8, 'lobeD'), dn, 0, 0, -0.9, 1, -0.01); low.scale.y = -1;
    add(feather(0.28, 0.2), dot, 0.95, 0.72, -0.5);
  } else if (kind === 'dragon') {
    const memb = m('drg', { color: '#3B0D11', emissive: new Color('#7F1D1D'), emissiveIntensity: 0.35, roughness: 0.5, transparent: true, opacity: 0.93 });
    const bone = m('drgb', { color: '#1C1917', roughness: 0.4, metalness: 0.3 });
    add(membrane(), memb, 0, 0, 0, 1);
    for (const [x, y, len, rz] of [[0, 0, 1.15, 0.72], [0.98, 0.92, 0.8, -0.3], [0.98, 0.92, 0.95, -0.9], [0.98, 0.92, 1.05, -1.5]]) {
      add(feather(len, 0.05), bone, x, y, rz - Math.PI / 2, 1, 0.01);
    }
  }
  g.scale.x = mirror;
  return g;
}

/** Devuelve { group, update(dt, flying, moving, t) }. El grupo va pegado a la espalda del cuerpo del avatar. */
export function buildWings(kind) {
  const group = new Group();
  if (!kind || kind === 'none') return { group, update() {}, dispose() {} };
  const L = new Group(); const Rg = new Group();
  L.add(oneWing(kind, -1)); Rg.add(oneWing(kind, 1));
  L.position.set(-0.12, 1.95, -0.42); Rg.position.set(0.12, 1.95, -0.42);
  group.add(L, Rg);
  group.visible = false;
  let k = 0; // 0 recogidas (dentro de la espalda) · 1 desplegadas
  let ph = 0;
  return {
    group,
    update(dt, flying, moving) {
      k += ((flying ? 1 : 0) - k) * Math.min(1, dt * (flying ? 3.2 : 4.5));
      group.visible = k > 0.02;
      if (!group.visible) return;
      ph += dt * (moving ? 9 : 4.2);
      const e = k * k * (3 - 2 * k);
      const flap = Math.sin(ph) * (moving ? 0.55 : 0.28) * e;
      for (const [w, sgn] of [[Rg, 1], [L, -1]]) {
        w.scale.setScalar(0.15 + 0.85 * e);
        // recogidas: pegadas a la espalda apuntando abajo · desplegadas: abiertas hacia atrás y aleteando
        w.rotation.set(0.15 * e, sgn * (1.25 - 0.75 * e), sgn * ((-1.1 + 1.25 * e) + flap));
      }
    },
    dispose() {},
  };
}
