// B-Mall 3D · afuera del centro comercial: calles alrededor del edificio, andenes, carros que transitan,
// rampa al sótano (parqueadero, solo para autos), faroles, árboles y peatones que entran y salen.
// Coordenadas del piso 1 (x, z); el suelo de la calle está a y = G (el pie del zócalo).
import {
  BoxGeometry, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, IcosahedronGeometry, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, RepeatWrapping, Shape, ShapeGeometry, SphereGeometry, SRGBColorSpace, Vector2,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { applyPbr } from './materials';
import { makeAvatar, Walker } from './people';

function merged(parts) {
  const geos = parts.map(([geo, color, [x = 0, y = 0, z = 0] = [], [sx = 1, sy = 1, sz = 1] = [], ry = 0]) => {
    const g = geo.clone().scale(sx, sy, sz); if (ry) g.rotateY(ry); g.translate(x, y, z);
    const n = g.attributes.position.count; const c = new Color(color); const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    g.setAttribute('color', new Float32BufferAttribute(arr, 3));
    const out = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(out.attributes)) if (!['position', 'normal', 'color'].includes(k)) out.deleteAttribute(k);
    return out;
  });
  const out = mergeGeometries(geos, false) || new BufferGeometry(); geos.forEach((g) => g.dispose()); return out;
}
const box = new BoxGeometry(1, 1, 1);
const cyl = new CylinderGeometry(1, 1, 1, 12);
const ico = new IcosahedronGeometry(1, 1);
const sph = new SphereGeometry(1, 10, 8);
const tex = (w, h, draw, rep) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(rep[0], rep[1]); } return t; };

function carGeo(color) {
  return merged([
    [box, color, [0, 0.55, 0], [1.9, 0.55, 4.2]], [box, color, [0, 1.05, -0.2], [1.7, 0.5, 2.3]],
    [box, '#1F2A33', [0, 1.06, -0.2], [1.72, 0.38, 2.0]], [box, '#1F2A33', [0, 1.06, -0.2], [1.6, 0.38, 2.32]],
    ...[[-0.85, 1.35], [0.85, 1.35], [-0.85, -1.35], [0.85, -1.35]].map(([x, z]) => [cyl, '#151515', [x, 0.34, z], [0.34, 0.24, 0.34], 0]).map((p) => { p[0] = cyl.clone().rotateZ(Math.PI / 2); return p; }),
    [box, '#FFF6D6', [-0.6, 0.62, 2.11], [0.35, 0.14, 0.04]], [box, '#FFF6D6', [0.6, 0.62, 2.11], [0.35, 0.14, 0.04]],
    [box, '#E11D48', [-0.6, 0.66, -2.11], [0.35, 0.12, 0.04]], [box, '#E11D48', [0.6, 0.66, -2.11], [0.35, 0.12, 0.04]],
    [box, '#D9D9D9', [0, 0.36, 2.12], [1.7, 0.12, 0.06]], [box, '#D9D9D9', [0, 0.36, -2.12], [1.7, 0.12, 0.06]],
  ]);
}

/** W, D: piso; PLw, PLd: zócalo; G: nivel de la calle. Devuelve el mundo de afuera. */
export function buildStreets({ W, D, PLw, PLd, G, labels = {} }) {
  const group = new Group();
  const owned = [];
  const own = (o) => { owned.push(o); return o; };
  const IN = 6;            // andén entre el edificio y la calle (frente y lados)
  const IN_BACK = 15;      // atrás es más ancho: ahí baja la rampa al sótano
  const ROAD = 10;         // calle de doble sentido
  const OUT = 6;           // andén exterior con árboles y faroles
  const xr = PLw / 2 + IN + ROAD / 2; const zf = PLd / 2 + IN + ROAD / 2; const zb = -(PLd / 2 + IN_BACK + ROAD / 2);
  const X0 = xr + ROAD / 2 + OUT; const Z0 = zf + ROAD / 2 + OUT; const Z1 = zb - ROAD / 2 - OUT;
  const ramp = { x0: -3.6, x1: 3.6, z0: -(PLd / 2 + IN_BACK), z1: -(PLd / 2 + 0.4), depth: 3.4 };
  const stairs = { x0: -5, x1: 5, z0: PLd / 2, z1: PLd / 2 + 5.2 };

  // ---- suelo (andenes) con hueco para la rampa ----
  // el andén llega justo hasta el pasto (sin superponerse: superficies encimadas parpadean)
  const outer = new Shape(); outer.moveTo(-X0, Z1); outer.lineTo(X0, Z1); outer.lineTo(X0, Z0); outer.lineTo(-X0, Z0); outer.lineTo(-X0, Z1);
  const hole = new Shape(); hole.moveTo(ramp.x0, ramp.z0); hole.lineTo(ramp.x0, ramp.z1); hole.lineTo(ramp.x1, ramp.z1); hole.lineTo(ramp.x1, ramp.z0); hole.lineTo(ramp.x0, ramp.z0);
  outer.holes.push(hole);
  const groundG = own(new ShapeGeometry(outer).rotateX(Math.PI / 2));
  // UV en metros para la textura del andén
  { const p = groundG.attributes.position; const uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) / 3; uv[i * 2 + 1] = p.getZ(i) / 3; } groundG.setAttribute('uv', new Float32BufferAttribute(uv, 2)); }
  const paveM = own(new MeshStandardMaterial({ color: '#DCD6CC', roughness: 0.9, side: DoubleSide }));
  applyPbr(paveM, 'cc0-concrete-pavement', { repeat: [1, 1] });
  const ground = new Mesh(groundG, paveM); ground.position.y = G - 0.005; // encima de la sombra de contacto del edificio (G - 0.02) ground.userData.baked = true; group.add(ground);
  // pasto fuera del andén exterior
  const grassM = own(new MeshStandardMaterial({ color: '#7DB35A', roughness: 1 }));
  applyPbr(grassM, 'cc0-grass-ground', { repeat: [30, 30], maps: ['normal', 'roughness'] });
  for (const [cx, cz, w, d] of [[0, Z0 + 30, 2 * X0 + 120, 60], [0, Z1 - 30, 2 * X0 + 120, 60], [X0 + 30, (Z0 + Z1) / 2, 60, Z0 - Z1], [-X0 - 30, (Z0 + Z1) / 2, 60, Z0 - Z1]]) {
    const gm = new Mesh(own(new PlaneGeometry(w, d).rotateX(-Math.PI / 2)), grassM); gm.position.set(cx, G - 0.005, cz); gm.userData.baked = true; group.add(gm);
  }
  // ---- calle (anillo) con línea amarilla y bordillos ----
  const asphalt = tex(256, 256, (x, w, h) => { x.fillStyle = '#3A3B3D'; x.fillRect(0, 0, w, h); for (let i = 0; i < 1800; i++) { const v = 50 + Math.random() * 30; x.fillStyle = `rgb(${v},${v},${v + 3})`; x.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); } }, [1, 1]);
  own(asphalt); asphalt.repeat.set(8, 2);
  // capas del suelo separadas y con desplazamiento de profundidad: nada parpadea al alejar la cámara
  const roadM = own(new MeshStandardMaterial({ map: asphalt, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  const lineM = own(new MeshBasicMaterial({ color: '#F5C518', polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  const whiteM = own(new MeshBasicMaterial({ color: '#F4F4F4', polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  const curbM = own(new MeshStandardMaterial({ color: '#BDB7AE', roughness: 0.8 }));
  const segs = [ // [cx, cz, len, horizontal]
    [0, zf, 2 * xr + ROAD, true], [0, zb, 2 * xr + ROAD, true], [xr, (zf + zb) / 2, zf - zb - ROAD, false], [-xr, (zf + zb) / 2, zf - zb - ROAD, false],
  ];
  for (const [cx, cz, len, hz] of segs) {
    const g = own(new PlaneGeometry(hz ? len : ROAD, hz ? ROAD : len).rotateX(-Math.PI / 2));
    const m = new Mesh(g, roadM); m.position.set(cx, G + 0.03, cz); m.userData.baked = true; group.add(m);
    for (let k = -len / 2 + 2; k < len / 2 - 2; k += 6) { // línea central discontinua
      const d = new Mesh(own(new PlaneGeometry(hz ? 3 : 0.22, hz ? 0.22 : 3).rotateX(-Math.PI / 2)), lineM);
      d.position.set(cx + (hz ? k : 0), G + 0.06, cz + (hz ? 0 : k)); group.add(d);
    }
    for (const s of [-1, 1]) { // bordillos: el de adentro se corta en los cruces, el de afuera da la vuelta completa
      const inner = hz ? Math.sign(cz) * s < 0 : Math.sign(cx) * s < 0;
      const cl = hz ? (inner ? 2 * xr - ROAD - 0.3 : len + 0.6) : (inner ? len - 0.3 : len + 2 * ROAD + 0.6);
      const c = new Mesh(own(new BoxGeometry(hz ? cl : 0.3, 0.18, hz ? 0.3 : cl)), curbM);
      c.position.set(cx + (hz ? 0 : s * (ROAD / 2 + 0.15)), G + 0.09, cz + (hz ? s * (ROAD / 2 + 0.15) : 0));
      if (!(hz === false && !inner)) group.add(c); // el de afuera de los costados ya lo cubren los de arriba/abajo
      else { c.geometry.dispose(); const c2 = new Mesh(own(new BoxGeometry(0.3, 0.18, len + 2 * ROAD)), curbM); c2.position.set(cx + s * (ROAD / 2 + 0.15), G + 0.09, cz); group.add(c2); }
    }
  }
  // paso de cebra frente a la entrada
  for (let i = -4; i <= 4; i++) { const z = new Mesh(own(new PlaneGeometry(0.6, ROAD - 1).rotateX(-Math.PI / 2)), whiteM); z.position.set(i * 1.1, G + 0.06, zf); group.add(z); }

  // ---- rampa al sótano (parqueadero) ----
  const rampLen = ramp.z1 - ramp.z0; const slope = Math.atan2(ramp.depth, rampLen);
  const rampG = own(new PlaneGeometry(ramp.x1 - ramp.x0, Math.hypot(rampLen, ramp.depth)).rotateX(-Math.PI / 2));
  const rampM = own(new MeshStandardMaterial({ color: '#4A4B4E', roughness: 0.8 }));
  const rmesh = new Mesh(rampG, rampM); rmesh.rotation.x = slope; rmesh.position.set(0, G - ramp.depth / 2, (ramp.z0 + ramp.z1) / 2); group.add(rmesh);
  const rampDeco = merged([
    // muros de contención a los lados, con franja naranja
    [box, '#B9B4AE', [ramp.x0 - 0.15, G - ramp.depth / 2 + 0.2, (ramp.z0 + ramp.z1) / 2], [0.3, ramp.depth + 0.4, rampLen]],
    [box, '#B9B4AE', [ramp.x1 + 0.15, G - ramp.depth / 2 + 0.2, (ramp.z0 + ramp.z1) / 2], [0.3, ramp.depth + 0.4, rampLen]],
    [box, '#FF7000', [ramp.x0 - 0.15, G + 0.45, (ramp.z0 + ramp.z1) / 2], [0.32, 0.12, rampLen]],
    [box, '#FF7000', [ramp.x1 + 0.15, G + 0.45, (ramp.z0 + ramp.z1) / 2], [0.32, 0.12, rampLen]],
    // boca del túnel (oscura) y su marco
    [box, '#0E0F10', [0, G - ramp.depth + 1.5, ramp.z1 + 0.05], [ramp.x1 - ramp.x0, 3.0, 0.2]],
    [box, '#3B3836', [0, G + 0.05, ramp.z1 + 0.2], [ramp.x1 - ramp.x0 + 0.8, 0.5, 0.4]],
    // talanquera
    [box, '#2A2826', [ramp.x0 + 0.3, G + 0.55, ramp.z0 + 1.2], [0.25, 1.1, 0.25]],
  ]);
  own(rampDeco);
  const deco = own(new MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }));
  group.add(new Mesh(rampDeco, deco));
  const armG = own(merged([[box, '#F4F4F4', [3.4 / 2, 0, 0], [3.4, 0.1, 0.1]], ...[0.6, 1.6, 2.6].map((x) => [box, '#E11D48', [x, 0, 0], [0.4, 0.105, 0.105]])]));
  const arm = new Mesh(armG, deco); arm.position.set(ramp.x0 + 0.3, G + 1.05, ramp.z0 + 1.2); group.add(arm);
  const signT = own(tex(512, 256, (x, w, h) => {
    x.fillStyle = '#2438A8'; x.beginPath(); x.roundRect(6, 6, w - 12, h - 12, 26); x.fill();
    x.fillStyle = '#FFF'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '800 96px Inter, system-ui, sans-serif'; x.fillText('P', 70, 110);
    x.font = '800 44px Inter, system-ui, sans-serif'; x.fillText(labels.parking || 'PARQUEADERO', 300, 92);
    x.font = '600 32px Inter, system-ui, sans-serif'; x.fillText(labels.carsOnly || '🚗 Solo vehículos', 300, 160);
  }));
  const signM = own(new MeshBasicMaterial({ map: signT, side: DoubleSide }));
  const sign = new Mesh(own(new PlaneGeometry(4.2, 2.1)), signM); sign.position.set(ramp.x1 + 1.6, G + 3.2, ramp.z0 + 0.4); sign.rotation.y = Math.PI; group.add(sign);
  group.add(new Mesh(own(merged([[cyl, '#2A2826', [ramp.x1 + 1.6, G + 1.1, ramp.z0 + 0.45], [0.07, 2.2, 0.07]]])), deco));

  // ---- árboles y faroles en el andén exterior ----
  const props = [];
  const tree = (x, z, s) => { props.push([cyl, '#6B4A2E', [x, G + 1.1 * s, z], [0.13 * s, 2.2 * s, 0.13 * s]], [ico, '#4E9A3C', [x, G + 2.8 * s, z], [1.2 * s, 1.1 * s, 1.2 * s]], [ico, '#5FAE48', [x + 0.5 * s, G + 2.4 * s, z + 0.3 * s], [0.7 * s, 0.7 * s, 0.7 * s]], [cyl, '#8A6A4A', [x, G + 0.05, z], [0.7, 0.1, 0.7]]); };
  const lampP = (x, z) => { props.push([cyl, '#2A2826', [x, G + 2.5, z], [0.08, 5, 0.08]], [box, '#2A2826', [x, G + 5, z], [0.12, 0.12, 1.2]], [box, '#FFE7C2', [x, G + 4.92, z + 0.5], [0.4, 0.08, 0.4]]); };
  for (let x = -X0 + 3; x <= X0 - 3; x += 9) { tree(x, Z0 - 3, 0.9 + Math.random() * 0.3); tree(x + 4.5, Z1 + 3, 0.9 + Math.random() * 0.3); lampP(x + 4.5, Z0 - 3); lampP(x, Z1 + 3); }
  for (let z = Z1 + 8; z <= Z0 - 8; z += 9) { tree(X0 - 3, z, 1); tree(-X0 + 3, z + 4.5, 1); lampP(X0 - 3, z + 4.5); lampP(-X0 + 3, z); }
  // jardineras y bancas junto al edificio
  for (const s of [-1, 1]) { props.push([box, '#F3EEE6', [s * 10, G + 0.3, PLd / 2 + 3.2], [5, 0.6, 1.4]]); props.push([ico, '#4E9A3C', [s * 9, G + 0.9, PLd / 2 + 3.2], [0.8, 0.5, 0.6]], [ico, '#5FAE48', [s * 11, G + 0.85, PLd / 2 + 3.2], [0.7, 0.45, 0.6]]); }
  const propsG = own(merged(props));
  const propsM = own(new MeshStandardMaterial({ vertexColors: true, roughness: 0.8, flatShading: true }));
  const pm = new Mesh(propsG, propsM); pm.userData.baked = true; group.add(pm);

  // ---- carros ----
  const loop = [ // vértices del recorrido (sentido horario visto desde arriba)
    new Vector2(-xr, zb), new Vector2(xr, zb), new Vector2(xr, zf), new Vector2(-xr, zf),
  ];
  const perim = []; let total = 0;
  for (let i = 0; i < 4; i++) { const a = loop[i]; const b = loop[(i + 1) % 4]; const l = a.distanceTo(b); perim.push({ a, b, l, s0: total }); total += l; }
  const at = (s, lane) => { s = ((s % total) + total) % total; const sg = perim.find((p) => s >= p.s0 && s < p.s0 + p.l) || perim[0]; const k = (s - sg.s0) / sg.l; const dir = sg.b.clone().sub(sg.a).normalize(); const nrm = new Vector2(-dir.y, dir.x); const p = sg.a.clone().lerp(sg.b, k).addScaledVector(nrm, lane); return { p, ang: Math.atan2(dir.x, dir.y) }; };
  const COLORS = ['#E11D48', '#F4F4F4', '#2563EB', '#1F2937', '#FF7000', '#9CA3AF', '#16A34A', '#F5B700', '#7C3AED'];
  const carMat = own(new MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.45 }));
  const cars = COLORS.map((c, i) => {
    const g = own(carGeo(c)); const m = new Mesh(g, carMat); group.add(m);
    const lane = i % 2 ? 2.4 : -2.4; // dos carriles, uno en cada sentido
    return { m, lane, s: (i / COLORS.length) * total, v: (i % 2 ? -1 : 1) * (7 + Math.random() * 4), ramp: i === 0 ? { t: 0, phase: 'road' } : null };
  });
  // el carro que entra y sale del parqueadero
  const rampPos = (k) => { const zs = zb - 2.4; const z = zs + (ramp.z1 - 1 - zs) * k; return { x: 1.6, y: G - Math.max(0, Math.min(1, (z - ramp.z0) / rampLen)) * ramp.depth, z }; };
  let armUp = 0;
  function updateCars(dt) {
    let near = false;
    for (const c of cars) {
      if (c.ramp && c.ramp.phase !== 'road') {
        const r = c.ramp; r.t += dt;
        if (r.phase === 'down') { const k = Math.min(1, r.t / 5); const q = rampPos(k); c.m.position.set(q.x, q.y, q.z); c.m.rotation.set(slope * (q.y < G - 0.01 ? 1 : 0), 0, 0); if (k > 0.15 && k < 0.4) near = true; if (k >= 1) { r.phase = 'parked'; r.t = 0; c.m.visible = false; } }
        else if (r.phase === 'parked') { if (r.t > 9) { r.phase = 'up'; r.t = 0; c.m.visible = true; } }
        else if (r.phase === 'up') { const k = Math.max(0, 1 - r.t / 5); const q = rampPos(k); c.m.position.set(q.x, q.y, q.z); c.m.rotation.set(slope * (q.y < G - 0.01 ? 1 : 0), Math.PI, 0); if (k < 0.4 && k > 0.12) near = true; if (k <= 0) { r.phase = 'road'; r.t = 0; c.s = perim[0].s0 + xr + 0.1; } }
        continue;
      }
      c.s += c.v * dt;
      const { p, ang } = at(c.s, c.lane);
      c.m.position.set(p.x, G, p.y); c.m.rotation.set(0, ang + (c.v < 0 ? Math.PI : 0), 0);
      // el carro del parqueadero gira en la calle de atrás hacia la rampa
      if (c.ramp && Math.abs(p.x) < 0.6 && Math.abs(p.y - zb) < 4 && Math.random() < 0.6) { c.ramp.phase = 'down'; c.ramp.t = 0; }
    }
    armUp += ((near ? 1 : 0) - armUp) * Math.min(1, dt * 3);
    arm.rotation.z = armUp * 1.35;
  }

  // ---- peatones afuera (entran y salen por la escalera) ----
  const STYLE = () => ({ color: COLORS[Math.floor(Math.random() * COLORS.length)], outfit: ['hoodie', 'tee', 'chaqueta', 'sueter'][Math.floor(Math.random() * 4)], body: Math.random() < 0.5 ? 'hombre' : 'mujer', hand: Math.random() < 0.4 ? 'bolsa' : 'none' });
  const walkway = () => { // punto al azar en los andenes
    const side = Math.floor(Math.random() * 4);
    if (side === 0) return new Vector2((Math.random() - 0.5) * (PLw + 6), PLd / 2 + 1.8 + Math.random() * 3.5);
    if (side === 1) return new Vector2((Math.random() - 0.5) * (2 * X0 - 4), Z0 - 1.5 - Math.random() * 3);
    if (side === 2) return new Vector2((Math.random() < 0.5 ? -1 : 1) * (PLw / 2 + 1.5 + Math.random() * 3.5), (Math.random() - 0.5) * PLd);
    return new Vector2((Math.random() < 0.5 ? -1 : 1) * (X0 - 2 - Math.random() * 3), Z1 + 3 + Math.random() * (Z0 - Z1 - 6));
  };
  const peds = Array.from({ length: 9 }, () => {
    const av = makeAvatar({ name: '', style: STYLE() }); av.tag.visible = false;
    const st = walkway(); const w = new Walker(av, st.x, st.y); w.speed = 2.6 + Math.random() * 1.2;
    group.add(av.group);
    return { av, w, wait: Math.random() * 3, hidden: 0 };
  });
  function updatePeds(dt, t) {
    for (const p of peds) {
      if (p.hidden > 0) { p.hidden -= dt; if (p.hidden <= 0) { p.av.group.visible = true; p.w.pos.set((Math.random() - 0.5) * 6, stairs.z1 - 0.6); p.w.goal = walkway(); } continue; }
      if (!p.w.goal) {
        p.wait -= dt;
        if (p.wait <= 0) {
          if (Math.random() < 0.3) { p.w.goal = new Vector2((Math.random() - 0.5) * 6, stairs.z1 - 0.4); p.w.arrived = () => { p.av.group.visible = false; p.hidden = 10 + Math.random() * 20; }; } // entra al centro comercial
          else { p.w.goal = walkway(); p.w.arrived = () => { p.wait = 1 + Math.random() * 4; }; }
        }
      }
      p.w.step(dt, { constrain: (pt) => constrain(pt, true) });
      p.av.group.position.set(p.w.pos.x, G, p.w.pos.y);
    }
  }

  /** Restricciones al caminar afuera. Devuelve 'ramp' si intentó bajar por la rampa (solo autos). */
  function constrain(p, quiet) {
    p.x = Math.max(-X0 + 0.6, Math.min(X0 - 0.6, p.x));
    p.y = Math.max(Z1 + 0.6, Math.min(Z0 - 0.6, p.y));
    let hit = null;
    // el edificio (zócalo) es sólido, menos la escalera del frente
    const hx = PLw / 2 + 0.3; const hz = PLd / 2 + 0.3;
    const inStairs = p.x > stairs.x0 && p.x < stairs.x1 && p.y > stairs.z0 - 0.5;
    if (!inStairs && Math.abs(p.x) < hx && Math.abs(p.y) < hz) { const ox = hx - Math.abs(p.x); const oz = hz - Math.abs(p.y); if (ox < oz) p.x = Math.sign(p.x || 1) * hx; else p.y = Math.sign(p.y || 1) * hz; }
    // la rampa: solo para autos
    if (p.x > ramp.x0 - 0.4 && p.x < ramp.x1 + 0.4 && p.y > ramp.z0 - 0.1 && p.y < ramp.z1) { p.y = ramp.z0 - 0.15; hit = 'ramp'; }
    if (!quiet) lastHit = hit;
    return hit;
  }
  let lastHit = null;

  return {
    group,
    G,
    stairs,
    bounds: { X0, Z0, Z1 },
    /** puntos de llegada desde el piso 1 y hacia adentro */
    exitPoint: (x) => new Vector2(Math.max(stairs.x0 + 0.6, Math.min(stairs.x1 - 0.6, x)), stairs.z1 + 0.8),
    atStairs: (x, z) => x > stairs.x0 && x < stairs.x1 && z < stairs.z1 - 0.2 && z > stairs.z0 - 0.5,
    world: { constrain: (p) => constrain(p, false) },
    get blocked() { const h = lastHit; lastHit = null; return h; },
    update(dt, t) { updateCars(dt); updatePeds(dt, t); },
    dispose() { owned.forEach((o) => o.dispose?.()); for (const p of peds) p.av.dispose(); },
  };
}
