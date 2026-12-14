// B-Mall · arquitectura de la torre (vista general y pisos).
// Losas de concreto pulido con luces empotradas, barandas de vidrio con pasamanos metálico, columnas,
// zócalo de piedra con luces y escalera, y una torre de ascensor iluminada. Todo es geometría y texturas
// dibujadas en canvas (no se descarga ninguna imagen); las piezas repetidas son InstancedMesh.
import {
  AdditiveBlending, BoxGeometry, BufferGeometry, CanvasTexture, CatmullRomCurve3, CircleGeometry, Color,
  ConeGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, Float32BufferAttribute, Group, InstancedMesh, Mesh,
  MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, NormalBlending, Object3D, PlaneGeometry,
  Points, PointsMaterial, RepeatWrapping, Shape, SRGBColorSpace, TubeGeometry, Vector3,
} from 'three';
import { applyPbr, disposePbr } from './materials';

// Referencia BRUNO: mármol crema pulido, cantos de acero cepillado, vidrio claro, luz cálida empotrada.
const LOOK = {
  dark: {
    concrete: '#D8C4AA', side: '#D2CDC7', metal: '#E4E0DA', stone: '#E6DCCF', glass: '#FFFFFF', glassOpacity: 0.2,
    wall: '#E2D6C6', pools: 1.45, fixture: '#FFE6C4', warm: '#FFB066', glowBlend: AdditiveBlending, glowOpacity: 0.95, shadow: 0.55, core: 0.8,
  },
  light: {
    concrete: '#F2EBE1', side: '#D6D1CB', metal: '#E8E4DE', stone: '#ECE4D9', glass: '#FFFFFF', glassOpacity: 0.26,
    wall: '#EFE6DA', pools: 0.5, fixture: '#FFE6C4', warm: '#FF9A3C', glowBlend: NormalBlending, glowOpacity: 0.7, shadow: 0.32, core: 0.6,
  },
};

function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new CanvasTexture(c);
  if (srgb) t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// rectángulo redondeado como lista de puntos (x, z) en el plano del piso
export function roundedRect(w, d, r, seg = 12) {
  const pts = [];
  const hw = w / 2;
  const hd = d / 2;
  const corners = [[hw - r, hd - r, 0], [-hw + r, hd - r, Math.PI / 2], [-hw + r, -hd + r, Math.PI], [hw - r, -hd + r, Math.PI * 1.5]];
  for (const [cx, cz, a0] of corners) for (let i = 0; i <= seg; i++) { const a = a0 + (i / seg) * (Math.PI / 2); pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); }
  return pts;
}
function rrShape(w, d, r) {
  const s = new Shape();
  const p = roundedRect(w, d, r);
  // Shape vive en (x, y); al girar -90° en X, y pasa a ser -z
  s.moveTo(p[0][0], -p[0][1]);
  for (let i = 1; i < p.length; i++) s.lineTo(p[i][0], -p[i][1]);
  s.closePath();
  return s;
}
// pared vertical delgada que sigue un contorno (vidrio de la baranda)
function bandGeo(pts, y0, y1) {
  const pos = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    pos.push(a[0], y0, a[1], b[0], y0, b[1], b[0], y1, b[1], a[0], y0, a[1], b[0], y1, b[1], a[0], y1, a[1]);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
// puntos repartidos a distancia fija a lo largo de un contorno cerrado
function spaced(pts, step) {
  const out = [];
  let acc = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (acc <= len) { const k = acc / len; out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); acc += step; }
    acc -= len;
  }
  return out;
}

export function createArchitecture({ W, D, FH, theme = 'dark' }) {
  const T = 1.25;         // grosor visible de cada losa (canto plateado grueso, como la referencia)
  const RAD = 7;          // radio de las esquinas (igual a la forma de los pisos)
  const PL = { w: W + 9, d: D + 9, r: RAD + 4.5, h: 2.8 }; // zócalo
  const lk = LOOK[theme] || LOOK.dark;
  const disposables = [];
  const keep = (x) => { disposables.push(x); return x; };

  // ---------- texturas ----------
  const TW = 1024;
  const TH = Math.round((TW * D) / W);
  const concrete = keep(canvasTex(TW, TH, (x, w, h) => {
    x.fillStyle = '#ffffff';
    x.fillRect(0, 0, w, h);
    // manchas suaves del concreto pulido
    for (let i = 0; i < 90; i++) {
      const cx = Math.random() * w;
      const cy = Math.random() * h;
      const r = 40 + Math.random() * 180;
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      const a = 0.03 + Math.random() * 0.06;
      g.addColorStop(0, Math.random() < 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g;
      x.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    // grano fino
    const img = x.getImageData(0, 0, w, h);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 22; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    x.putImageData(img, 0, 0);
    // juntas de losetas grandes (≈ 4 m)
    x.strokeStyle = 'rgba(0,0,0,0.10)';
    x.lineWidth = 1.5;
    const step = (w / W) * 4;
    for (let X = step / 2; X < w; X += step) { x.beginPath(); x.moveTo(X, 0); x.lineTo(X, h); x.stroke(); }
    for (let Y = step / 2; Y < h; Y += step) { x.beginPath(); x.moveTo(0, Y); x.lineTo(w, Y); x.stroke(); }
  }));
  // luces empotradas: charcos de luz cálida sobre el piso (emisivo, no cuesta luces reales)
  const POOLS = [];
  for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) POOLS.push([-W / 2 + 6 + (i * (W - 12)) / 5, -D / 2 + 6 + (j * (D - 12)) / 2]);
  const pools = keep(canvasTex(TW, TH, (x, w, h) => {
    x.fillStyle = '#000';
    x.fillRect(0, 0, w, h);
    x.globalCompositeOperation = 'lighter';
    for (const [px, pz] of POOLS) {
      const cx = ((px + W / 2) / W) * w;
      const cy = ((pz + D / 2) / D) * h;
      const r = (w / W) * 4.2;
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, 'rgba(255,214,160,0.55)');
      g.addColorStop(0.35, 'rgba(255,180,110,0.22)');
      g.addColorStop(1, 'rgba(255,150,80,0)');
      x.fillStyle = g;
      x.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    // brillo cálido en el borde, como el reflejo de la baranda iluminada
    const e = x.createLinearGradient(0, 0, 0, h);
    e.addColorStop(0, 'rgba(255,170,100,0.10)');
    e.addColorStop(0.1, 'rgba(0,0,0,0)');
    e.addColorStop(0.9, 'rgba(0,0,0,0)');
    e.addColorStop(1, 'rgba(255,170,100,0.10)');
    x.fillStyle = e;
    x.fillRect(0, 0, w, h);
  }));
  for (const t of [concrete, pools]) { t.repeat.set(1 / W, 1 / D); t.offset.set(0.5, 0.5); }
  const stoneTex = keep(concrete.clone());
  stoneTex.wrapS = stoneTex.wrapT = RepeatWrapping;
  stoneTex.repeat.set(1 / 14, 1 / 14);
  stoneTex.offset.set(0, 0);
  stoneTex.needsUpdate = true;
  // pared del fondo: crema con «bañadores» de luz cálida que bajan desde el cielo raso
  const wallTex = keep(canvasTex(512, 128, (x, w, h) => {
    x.fillStyle = '#ffffff';
    x.fillRect(0, 0, w, h);
    for (let i = 0; i < 10; i++) {
      const cx = ((i + 0.5) / 10) * w;
      const g = x.createRadialGradient(cx, 0, 0, cx, h * 0.15, h * 0.9);
      g.addColorStop(0, 'rgba(255,214,160,0.95)');
      g.addColorStop(0.4, 'rgba(255,200,140,0.35)');
      g.addColorStop(1, 'rgba(255,190,120,0)');
      x.fillStyle = g;
      x.fillRect(cx - h, 0, h * 2, h);
    }
    x.fillStyle = 'rgba(0,0,0,0.06)';
    for (let X = 0; X < w; X += w / 20) x.fillRect(X, 0, 1, h);
  }));
  const glowTex = keep(canvasTex(64, 64, (x) => {
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,240,215,1)');
    g.addColorStop(0.18, 'rgba(255,200,130,0.75)');
    g.addColorStop(0.5, 'rgba(255,150,70,0.18)');
    g.addColorStop(1, 'rgba(255,120,40,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
  }));
  const shaftTex = keep(canvasTex(64, 256, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, 'rgba(255,140,50,0)');
    g.addColorStop(0.5, 'rgba(255,190,120,1)');
    g.addColorStop(1, 'rgba(255,140,50,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
  }));
  const shadowTex = keep(canvasTex(256, 256, (x, w) => {
    const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.6)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, w, w);
  }));

  // ---------- materiales ----------
  const mat = {
    // mármol pulido con capa de laca: refleja el entorno y las luces (más realismo)
    floor: keep(new MeshPhysicalMaterial({ color: lk.concrete, map: concrete, emissive: new Color('#ffffff'), emissiveMap: pools, emissiveIntensity: lk.pools, roughness: 0.18, metalness: 0.03, clearcoat: 0.7, clearcoatRoughness: 0.12 })),
    side: keep(new MeshPhysicalMaterial({ color: lk.side, roughness: 0.26, metalness: 0.85, clearcoat: 0.3, clearcoatRoughness: 0.2 })),
    metal: keep(new MeshStandardMaterial({ color: lk.metal, roughness: 0.2, metalness: 0.9 })),
    wall: keep(new MeshStandardMaterial({ color: lk.wall, map: wallTex, emissive: new Color('#ffffff'), emissiveMap: wallTex, emissiveIntensity: 0.18, roughness: 0.55, metalness: 0.02 })),
    pot: keep(new MeshStandardMaterial({ color: '#F4F0EA', roughness: 0.5, metalness: 0.05 })),
    leaf: keep(new MeshStandardMaterial({ color: '#4E9A3C', roughness: 0.65, metalness: 0, flatShading: true })),
    cabOn: keep(new MeshBasicMaterial({ color: '#FF9D3D' })),
    stone: keep(new MeshStandardMaterial({ color: lk.stone, map: stoneTex, roughness: 0.6, metalness: 0.05 })),
    glass: keep(new MeshPhysicalMaterial({ color: lk.glass, transparent: true, opacity: lk.glassOpacity, roughness: 0.06, metalness: 0, depthWrite: false, side: DoubleSide })),
    fixture: keep(new MeshBasicMaterial({ color: lk.fixture })),
    warm: keep(new MeshBasicMaterial({ color: lk.warm })),
    shaft: keep(new MeshBasicMaterial({ map: shaftTex, transparent: true, opacity: lk.core, blending: lk.glowBlend, depthWrite: false, side: DoubleSide })),
    cab: keep(new MeshBasicMaterial({ color: '#FFC98F', transparent: true, opacity: 0.9 })),
    ceil: keep(new PointsMaterial({ map: glowTex, size: 1.5, transparent: true, opacity: lk.glowOpacity, depthWrite: false, blending: lk.glowBlend, sizeAttenuation: true })),
    glow: keep(new PointsMaterial({ map: glowTex, size: 2.4, transparent: true, opacity: lk.glowOpacity, depthWrite: false, blending: lk.glowBlend, sizeAttenuation: true })),
    shadow: keep(new MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: lk.shadow, depthWrite: false })),
  };

  // materiales reales del paquete BRUNO (se ponen al cargar; mientras tanto se ve el color base)
  // geometrías extruidas: UV en metros → repetición = 1 / tamaño del azulejo
  applyPbr(mat.floor, '01-ivory-travertine-tile', { meters: true }).then(() => { mat.floor.roughness = 0.6; mat.floor.needsUpdate = true; });
  // el HDRI es cálido: el acero baja un poco el metal para quedar plateado (no bronce)
  applyPbr(mat.side, '19-brushed-steel', { meters: true, maps: ['normal', 'roughness'] }).then(() => { Object.assign(mat.side, { metalness: 0.55, envMapIntensity: 0.6 }); mat.side.color.set('#E2E0DD'); mat.side.needsUpdate = true; });
  applyPbr(mat.metal, '19-brushed-steel', { repeat: [6, 1], maps: ['normal', 'roughness'] }).then(() => { Object.assign(mat.metal, { metalness: 0.7, envMapIntensity: 0.7 }); mat.metal.color.set('#ECEBE9'); mat.metal.needsUpdate = true; });
  applyPbr(mat.stone, '02-ivory-travertine-solid', { meters: true });
  applyPbr(mat.wall, '02-ivory-travertine-solid', { repeat: [(W - RAD * 2 + 4) / 1.1, (FH - 1.3) / 1.1], maps: ['normal', 'roughness'] });
  applyPbr(mat.pot, '02-ivory-travertine-solid', { repeat: [2, 1], maps: ['normal'] });
  disposables.push({ dispose: () => { for (const m of [mat.floor, mat.side, mat.metal, mat.stone, mat.wall, mat.pot]) disposePbr(m); } });

  // ---------- geometrías compartidas ----------
  const slabGeo = keep(new ExtrudeGeometry(rrShape(W, D, RAD), { depth: T, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 2, curveSegments: 12 }).rotateX(-Math.PI / 2));
  const railPts = roundedRect(W - 0.7, D - 0.7, RAD - 0.35, 14);
  const glassGeo = keep(bandGeo(railPts, 0.08, 1.12));
  const curve = (y) => new CatmullRomCurve3(railPts.map(([px, pz]) => new Vector3(px, y, pz)), true, 'catmullrom', 0.1);
  const topRailGeo = keep(new TubeGeometry(curve(1.16), 260, 0.075, 8, true));
  const lowRailGeo = keep(new TubeGeometry(curve(0.1), 260, 0.045, 6, true));
  const postPts = spaced(railPts, 2.8);
  const postGeo = keep(new CylinderGeometry(0.05, 0.05, 1.12, 8).translate(0, 0.58, 0));
  const COLS = [];
  for (const cx of [-W / 2 + 9, 0, W / 2 - 9]) for (const cz of [-D / 2 + 1.5, D / 2 - 1.5]) COLS.push([cx, cz]);
  const colGeo = keep(new CylinderGeometry(0.26, 0.26, FH - T, 16).translate(0, (FH - T) / 2, 0));
  // pared al fondo de cada piso (tramo recto trasero), del piso al cielo raso
  const wallH = FH - T - 0.05;
  const wallGeo = keep(new BoxGeometry(W - RAD * 2 + 4, wallH, 0.35).translate(0, wallH / 2, -D / 2 + 1.2));
  const glowPos = POOLS.map(([px, pz]) => [px, -T - 0.2, pz]).flat();
  const fixGeo = keep(new CircleGeometry(0.22, 16).rotateX(Math.PI / 2));
  const tmp = new Object3D();

  const instanced = (geo, m, list, place) => {
    const im = new InstancedMesh(geo, m, list.length);
    list.forEach((p, i) => { place(tmp, p); tmp.updateMatrix(); im.setMatrixAt(i, tmp.matrix); });
    im.instanceMatrix.needsUpdate = true;
    disposables.push({ dispose: () => im.dispose() });
    return im;
  };

  // un piso: losa + baranda + columnas (hasta el piso de arriba) + luminarias en el cielo raso
  function floor(fi, n) {
    const g = new Group();
    const slab = new Mesh(slabGeo, [mat.floor, mat.side]);
    slab.position.y = -T - 0.06; // con el bisel, la cara superior queda en y = 0
    slab.userData = { floorIndex: fi };
    const glass = new Mesh(glassGeo, mat.glass);
    glass.renderOrder = 2;
    const top = new Mesh(topRailGeo, mat.metal);
    const low = new Mesh(lowRailGeo, mat.metal);
    const posts = instanced(postGeo, mat.metal, postPts, (o, [px, pz]) => o.position.set(px, 0, pz));
    const fixtures = instanced(fixGeo, mat.fixture, POOLS, (o, [px, pz]) => o.position.set(px, -T - 0.14, pz));
    g.add(slab, glass, top, low, posts, fixtures);
    // luminarias encendidas bajo esta losa (iluminan el piso de abajo)
    if (fi > 0) {
      const gg = keep(new BufferGeometry());
      gg.setAttribute('position', new Float32BufferAttribute(glowPos, 3));
      g.add(new Points(gg, mat.ceil));
    }
    g.add(new Mesh(wallGeo, mat.wall));
    if (fi < n - 1) g.add(instanced(colGeo, mat.metal, COLS, (o, [px, pz]) => o.position.set(px, 0, pz)));
    const part = { group: g, slab, railing: [glass, top, low, posts], fi };
    built.floors.push(part);
    if (built.models) swapFloor(part, built.models);
    return part;
  }

  // zócalo, escalera, sombra de contacto y torre del ascensor (solo vista general)
  function base(n) {
    const g = new Group();
    const top = -T - 0.12;
    const plinth = new Mesh(keep(new ExtrudeGeometry(rrShape(PL.w, PL.d, PL.r), { depth: PL.h, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 2, curveSegments: 14 }).rotateX(-Math.PI / 2)), [mat.stone, mat.side]);
    plinth.position.y = top - PL.h;
    g.add(plinth);
    // luces: en la cara del zócalo y en su borde superior
    const ring = (pts, y, out) => pts.map(([px, pz]) => { const l = Math.hypot(px, pz) || 1; return [px + (px / l) * out, y, pz + (pz / l) * out]; });
    const face = ring(spaced(roundedRect(PL.w, PL.d, PL.r, 16), 4.2), top - PL.h * 0.55, 0.25);
    const edge = ring(spaced(roundedRect(PL.w - 1.6, PL.d - 1.6, PL.r - 0.8, 16), 5.5), top + 0.12, 0);
    const lg = keep(new BufferGeometry());
    lg.setAttribute('position', new Float32BufferAttribute([...face, ...edge].flat(), 3));
    const lights = new Points(lg, mat.glow);
    g.add(lights);
    // escalera de entrada (frente), con tira de luz en cada huella
    const steps = 6;
    const sh = PL.h / steps;
    const stepGeo = keep(new BoxGeometry(10, sh, 0.8));
    const noseGeo = keep(new BoxGeometry(9.6, 0.05, 0.06));
    for (let k = 0; k < steps; k++) {
      const z = PL.d / 2 + 0.4 + k * 0.8;
      const hgt = (steps - k) * sh;
      const s = new Mesh(stepGeo, mat.stone);
      s.scale.y = steps - k;
      s.position.set(0, top - PL.h + hgt / 2, z);
      const nose = new Mesh(noseGeo, mat.warm);
      nose.position.set(0, top - PL.h + hgt + 0.01, z + 0.37);
      g.add(s, nose);
    }
    const shadow = new Mesh(keep(new PlaneGeometry(PL.w * 1.9, PL.d * 2.2).rotateX(-Math.PI / 2)), mat.shadow);
    shadow.position.y = top - PL.h - 0.02;
    shadow.renderOrder = -1;
    g.add(shadow);

    // torre del ascensor, pegada al costado derecho, con puente a cada piso
    const tw = 3.2;
    const td = 3.6;
    const x0 = W / 2 + 2.1;
    const z0 = 3;
    const H = n * FH + 4.5; // la torre del ascensor sobresale del techo
    const tower = new Group();
    tower.position.set(x0, -T, z0);
    const postG = keep(new BoxGeometry(0.24, H, 0.24));
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const p = new Mesh(postG, mat.metal);
      p.position.set((sx * tw) / 2, H / 2, (sz * td) / 2);
      tower.add(p);
    }
    const shell = new Mesh(keep(new BoxGeometry(tw, H, td)), mat.glass);
    shell.position.y = H / 2;
    shell.renderOrder = 2;
    const coreGeo = keep(new PlaneGeometry(tw * 0.9, H));
    const c1 = new Mesh(coreGeo, mat.shaft);
    c1.position.y = H / 2;
    const c2 = c1.clone();
    c2.rotation.y = Math.PI / 2;
    const cab = new Mesh(keep(new BoxGeometry(tw * 0.72, 2.6, td * 0.72)), mat.cab);
    const cap = new Mesh(keep(new BoxGeometry(tw + 0.5, 0.45, td + 0.5)), mat.side);
    cap.position.y = H + 0.22;
    tower.add(shell, c1, c2, cab, cap);
    const barF = keep(new BoxGeometry(tw, 0.1, 0.08));
    const barS = keep(new BoxGeometry(0.08, 0.1, td));
    const bridgeG = keep(new BoxGeometry(1.6, 0.3, 2.6));
    for (let i = 0; i < n; i++) {
      const y = i * FH + T;
      for (const [geo, px, pz] of [[barF, 0, td / 2 + 0.05], [barF, 0, -td / 2 - 0.05], [barS, tw / 2 + 0.05, 0]]) {
        const b = new Mesh(geo, mat.warm);
        b.position.set(px, y + 0.02, pz);
        tower.add(b);
      }
      const br = new Mesh(bridgeG, mat.side);
      br.position.set(-tw / 2 - 0.55, y - 0.15, 0);
      tower.add(br);
    }
    // cabinas encendidas en cada piso (como la referencia) + techo superior de la torre
    const cabOnG = keep(new BoxGeometry(tw * 0.78, 1.5, td * 0.6));
    for (let i = 0; i < n; i++) {
      const c = new Mesh(cabOnG, mat.cabOn);
      c.position.set(0, i * FH + T + 1.2, td * 0.12);
      tower.add(c);
    }
    g.add(tower);
    // losa de techo sobre el último piso, con su canto plateado y luces
    // el techo va en su propio grupo: se oculta al caminar dentro de un piso (no tapa la vista)
    const roofG = new Group();
    const roofSlab = new Mesh(slabGeo, [mat.floor, mat.side]);
    roofSlab.position.y = n * FH - T - 0.06;
    roofG.add(roofSlab);
    const rg = keep(new BufferGeometry());
    rg.setAttribute('position', new Float32BufferAttribute(POOLS.map(([px, pz]) => [px, n * FH - T - 0.2, pz]).flat(), 3));
    roofG.add(new Points(rg, mat.glow));
    g.add(roofG);
    // plantas en macetas junto a la escalera y en las esquinas del zócalo
    const potG = keep(new CylinderGeometry(0.75, 0.6, 1.3, 16).translate(0, 0.65, 0));
    const leafG = keep(new ConeGeometry(0.22, 2.2, 4).translate(0, 1.1, 0));
    const plant = (px, pz, sc = 1) => {
      const pg = new Group();
      pg.add(new Mesh(potG, mat.pot));
      for (let k = 0; k < 9; k++) {
        const l = new Mesh(leafG, mat.leaf);
        const a = (k / 9) * Math.PI * 2;
        l.position.set(Math.cos(a) * 0.2, 1.1, Math.sin(a) * 0.2);
        l.rotation.set(Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55);
        l.scale.setScalar(0.8 + ((k * 37) % 10) / 25);
        pg.add(l);
      }
      pg.position.set(px, top, pz);
      pg.scale.setScalar(sc);
      g.add(pg);
    };
    plant(-6.6, PL.d / 2 - 1.2, 1.1);
    plant(6.6, PL.d / 2 - 1.2, 1.1);
    plant(-PL.w / 2 + 2.4, PL.d / 2 - 2.6, 0.95);
    plant(PL.w / 2 - 2.4, -PL.d / 2 + 2.6, 0.95);
    const update = (t) => { cab.position.y = 1.3 + T + (0.5 - 0.5 * Math.cos(t * 0.22)) * (n - 1) * FH; };
    update(0);
    const part = { group: g, tower, roof: roofG, update, n, keep: [shadow, lights, cab, c1, c2, roofG] };
    built.base = part;
    if (built.models) swapBase(part, built.models);
    return part;
  }

  // ---------- modelos de Blender (luz horneada) ----------
  // Cuando llegan, reemplazan lo visual de la torre procedural. La losa procedural se queda (invisible)
  // porque sirve para tocar el piso.
  const built = { floors: [], base: null, models: null };
  function swapFloor(part, models) {
    if (part.swapped) return;
    const m = models.make('BM_Floor');
    if (!m) return;
    for (const c of part.group.children) c.visible = false;
    part.slab.visible = false;
    part.group.add(m);
    part.swapped = true;
  }
  function swapBase(part, models) {
    if (part.swapped) return;
    const b = models.make('BM_Base');
    if (!b) return;
    for (const c of part.group.children) if (c !== part.tower && !part.keep.includes(c)) c.visible = false;
    part.group.add(b);
    const roof = models.make('BM_Roof');
    if (roof) { roof.position.y = part.n * FH; for (const c of part.roof.children) c.visible = false; part.roof.add(roof); }
    if (models.has('BM_ElevSeg')) {
      for (const c of part.tower.children) if (!part.keep.includes(c)) c.visible = false;
      for (let i = 0; i < part.n; i++) {
        const s = models.make('BM_ElevSeg');
        s.position.y = i * FH;
        part.tower.add(s);
      }
      const cap = models.make('BM_ElevCap');
      if (cap) { cap.position.y = part.n * FH; part.tower.add(cap); }
    }
    part.swapped = true;
  }
  function useModels(models) {
    if (!models) return;
    built.models = models;
    for (const p of built.floors) swapFloor(p, models);
    if (built.base) swapBase(built.base, models);
  }

  return { floor, base, T, useModels, dispose: () => { for (const d of disposables) d.dispose?.(); } };
}
