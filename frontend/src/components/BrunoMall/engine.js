// B-Mall 3D engine (three.js, WebGL 2). No React here: the UI drives it through a small API.
//
// Tower view: glass floors stacked beside a glowing atrium; each store is a small bubble.
// Floor view: the camera goes inside one floor. Aisles are glowing lanes; stores are
// holographic bubbles with the store's logo inside, a name tag and a ring on the floor.
//
// Speed: every store bubble of every floor is ONE InstancedMesh (one draw call), and so
// are their floor rings. Logos and name tags exist only for the floor you are in. The
// loop stops when the tab is hidden or the mall is off screen.
import {
  AdditiveBlending, AmbientLight, BufferGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry,
  DirectionalLight, DoubleSide, DynamicDrawUsage, ExtrudeGeometry, Float32BufferAttribute, Group,
  InstancedBufferAttribute, InstancedMesh, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  NormalBlending, Object3D, PerspectiveCamera, Plane, PlaneGeometry, Points, PointsMaterial, Raycaster, RingGeometry,
  Scene, ShaderMaterial, Sphere, Shape, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, Vector2, Vector3,
  WebGLRenderer, ACESFilmicToneMapping, PCFSoftShadowMap, PCFShadowMap, HemisphereLight,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { makeAvatar, PALETTE, Walker, cleanStyle } from './people';
import { buildStoreRoom, ROOM_R } from './storeRoom';
import { buildBoutiqueRoom } from './boutiqueRoom';
import { createArchitecture } from './architecture';
import { loadTowerModels } from './towerModels';
import { buildStorefront, buildRentLots, MOD } from './storefront';
import { buildDecor, DECOR_KINDS } from './decor';
import { createStories } from './stories';
import { buildStreets } from './streets';
import { buildLooseShelves, splitLoose, looseCorners, looseBoardSpots } from './looseShelves';
import { loadEnvironment } from './materials';
import { isOpenNow, is24h } from './hours';
import { createBoards } from './adBoards';
import { PMREMGenerator } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

// tamaño del piso: crece con la cantidad de locales (mínimo 50 por piso) — se recalcula en setData
export let FLOOR_W = 46;
export let FLOOR_D = 30;
export const MIN_SLOTS_PER_FLOOR = 50;
const SLOT_PITCH = 6.4;      // distancia entre locales vecinos
const AISLE_GAP = 14.4;      // entre pasillos: 2 frentes (2 × 2.9) + 2 fondos (2 × 3.95) + aire
const PER_AISLE_MAX = 17;    // locales por pasillo antes de abrir otro
const PLAZA_W = 15;          // plaza central de cada piso (fuente, parque, café o arte) entre las dos mitades de locales
export const FLOOR_H = 8;
const SLAB = 0.6;
const R = 1.3; // bubble radius
const EYE = 1.8; // walking target height above the floor
const FONT = 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

const THEMES = {
  dark: { slab: '#2E2E2E', slabOpacity: 0.62, label: '#FFFFFF', sub: '#F5E8D5', tag: 'rgba(40,40,40,.88)', lane: 0.16, blending: AdditiveBlending, particles: 0.16, ringDim: '#2a1606' },
  light: { slab: '#FFFFFF', slabOpacity: 0.74, label: '#333333', sub: '#7A6C5C', tag: 'rgba(255,255,255,.94)', lane: 0.24, blending: NormalBlending, particles: 0.55, ringDim: '#f6dcc4' },
};
// bubble states: [rim colour, strength]
const STATE = {
  normal: ['#FF8A2B', 1], match: ['#FFB36B', 1.35], dim: ['#8A8A8A', 0.26], live: ['#FF4A3D', 1.25],
  selected: ['#FFE0C2', 1.7], empty: ['#FFFFFF', 0.42],
};

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

// ---------- canvas textures (no image files to download) ----------
function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function rr(x, X, Y, w, h, r) {
  x.beginPath();
  x.moveTo(X + r, Y);
  x.arcTo(X + w, Y, X + w, Y + h, r);
  x.arcTo(X + w, Y + h, X, Y + h, r);
  x.arcTo(X, Y + h, X, Y, r);
  x.arcTo(X, Y, X + w, Y, r);
  x.closePath();
}
function signTexture(title, sub, th, accent = '#FF7000') {
  return canvasTexture(512, 144, (x, w, h) => {
    x.fillStyle = th.tag;
    rr(x, 6, 6, w - 12, h - 12, 34);
    x.fill();
    x.fillStyle = accent;
    x.beginPath();
    x.arc(52, h / 2, 16, 0, Math.PI * 2);
    x.fill();
    x.textBaseline = 'middle';
    x.fillStyle = th.label;
    x.font = `800 46px ${FONT}`;
    x.fillText(title, 84, sub ? 54 : h / 2, w - 110);
    if (sub) {
      x.fillStyle = th.sub;
      x.font = `600 32px ${FONT}`;
      x.fillText(sub, 84, 100, w - 110);
    }
  });
}
function nameTexture(name, th, live) {
  return canvasTexture(512, 96, (x, w, h) => {
    x.font = `700 40px ${FONT}`;
    const tw = Math.min(x.measureText(name).width, w - 150);
    const bw = tw + 44 + (live ? 96 : 0);
    const X = (w - bw) / 2;
    x.fillStyle = th.tag;
    rr(x, X, 10, bw, h - 20, 26);
    x.fill();
    x.textBaseline = 'middle';
    let tx = X + 22;
    if (live) {
      x.fillStyle = '#E5332A';
      rr(x, tx, 26, 82, 44, 12);
      x.fill();
      x.fillStyle = '#fff';
      x.font = `800 28px ${FONT}`;
      x.fillText('LIVE', tx + 10, 49);
      tx += 96;
      x.font = `700 40px ${FONT}`;
    }
    x.fillStyle = th.label;
    x.fillText(name, tx, h / 2, tw);
  });
}
function monogram(x, name, color) {
  x.fillStyle = color || '#333333';
  x.fillRect(0, 0, 256, 256);
  x.fillStyle = '#FFFFFF';
  x.font = `800 104px ${FONT}`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const ini = (name || 'B').replace(/[^\p{L}\p{N} ]/gu, ' ').split(' ').filter(Boolean).slice(0, 2).map((s) => s[0]).join('').toUpperCase();
  x.fillText(ini || 'B', 128, 134);
}
function roundClip(x) {
  x.beginPath();
  x.arc(128, 128, 128, 0, Math.PI * 2);
  x.clip();
}
const roofTex = () => canvasTexture(1024, 256, (x, w, h) => {
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = `900 168px ${FONT}`;
  x.shadowColor = 'rgba(255,112,0,.95)';
  x.shadowBlur = 42;
  x.fillStyle = '#FF7000';
  x.fillText('B-MALL', w / 2, h / 2 + 8);
  x.shadowBlur = 0;
  x.lineWidth = 5;
  x.strokeStyle = 'rgba(255,236,214,.95)';
  x.strokeText('B-MALL', w / 2, h / 2 + 8);
});
const plusTex = () => canvasTexture(256, 256, (x, w) => {
  x.strokeStyle = 'rgba(255,112,0,.95)';
  x.setLineDash([14, 12]);
  x.lineWidth = 8;
  x.beginPath();
  x.arc(w / 2, w / 2, w / 2 - 10, 0, Math.PI * 2);
  x.stroke();
  x.setLineDash([]);
  x.lineWidth = 16;
  x.lineCap = 'round';
  x.beginPath();
  x.moveTo(w / 2, 78); x.lineTo(w / 2, 178);
  x.moveTo(78, w / 2); x.lineTo(178, w / 2);
  x.stroke();
});
const dotTex = () => canvasTexture(64, 64, (x) => {
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,.85)');
  g.addColorStop(0.35, 'rgba(255,190,130,.4)');
  g.addColorStop(0.7, 'rgba(255,140,60,.1)');
  g.addColorStop(1, 'rgba(255,112,0,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  x.strokeStyle = 'rgba(255,255,255,.5)';
  x.lineWidth = 2;
  x.beginPath();
  x.arc(32, 32, 20, 0, Math.PI * 2);
  x.stroke();
});

// Logo → round texture, cached by URL. Remote images need CORS headers to draw into WebGL.
const logoCache = new Map();
function logoTexture(url, name, color, onReady) {
  const key = url || `mono:${name}:${color}`;
  if (logoCache.has(key)) return logoCache.get(key);
  const tex = canvasTexture(256, 256, (x) => { roundClip(x); monogram(x, name, color); });
  logoCache.set(key, tex);
  if (url) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      const x = tex.image.getContext('2d');
      x.save();
      x.clearRect(0, 0, 256, 256);
      roundClip(x);
      x.fillStyle = '#fff';
      x.fillRect(0, 0, 256, 256);
      const s = Math.max(256 / img.width, 256 / img.height);
      x.drawImage(img, (256 - img.width * s) / 2, (256 - img.height * s) / 2, img.width * s, img.height * s);
      x.restore();
      tex.needsUpdate = true;
      onReady?.();
    };
    img.src = url;
  }
  return tex;
}

// ---------- instanced bubble shader: fresnel rim + iridescence + glint, per-instance colour/strength ----------
function bubbleMaterial(blending) {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending,
    vertexShader: `attribute vec3 aColor; attribute float aAlpha; varying vec3 vN; varying vec3 vV; varying vec3 vC; varying float vA;
      void main(){
        vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * mat3(instanceMatrix) * normal);
        vV = normalize(-mv.xyz); vC = aColor; vA = aAlpha;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying vec3 vN; varying vec3 vV; varying vec3 vC; varying float vA;
      void main(){
        float f = pow(1.0 - abs(dot(vN, vV)), 2.2);
        vec3 iri = mix(vC, vec3(0.55, 0.92, 1.0), smoothstep(0.62, 1.0, f) * 0.5);
        vec3 L = normalize(vec3(-0.5, 0.7, 0.6));
        float spec = pow(max(dot(reflect(-L, vN), vV), 0.0), 36.0);
        vec3 col = iri * (0.55 + f) + vec3(1.0) * spec * 0.9;
        gl_FragColor = vec4(col, clamp((f * 0.92 + 0.05 + spec * 0.6) * vA, 0.0, 1.0));
      }`,
  });
}

function floorShape() {
  const s = new Shape();
  const w = FLOOR_W / 2;
  const d = FLOOR_D / 2;
  const r = 7;
  s.moveTo(-w + r, -d);
  s.lineTo(w - r, -d); s.quadraticCurveTo(w, -d, w, -d + r);
  s.lineTo(w, d - r); s.quadraticCurveTo(w, d, w - r, d);
  s.lineTo(-w + r, d); s.quadraticCurveTo(-w, d, -w, d - r);
  s.lineTo(-w, -d + r); s.quadraticCurveTo(-w, -d, -w + r, -d);
  return s;
}
const aisleZs = (n) => Array.from({ length: Math.max(1, n) }, (_, i) => (i - (Math.max(1, n) - 1) / 2) * AISLE_GAP);

export function createMallEngine(container, {
  theme = 'dark', onSelectStore, onSelectSlot, onFloorChange, onUserMove, onNearStore, onModeChange, onSelfMove, onPeople, onChat, onTapProduct, onTapBCard, onTapPerson, onEditSelect, onLayoutChange, onTapBoard, onEnterStore, onClosedDoor, onTapLoose, onCarOnly,
} = {}) {
  let th = THEMES[theme] || THEMES.dark;
  let themeName = THEMES[theme] ? theme : 'dark';
  let arch = null;
  let archBase = null;
  const dpr = window.devicePixelRatio || 1;
  // Calidad: antialias siempre y hasta 2× de densidad; si el teléfono no sostiene ~40 fps baja sola la densidad (y vuelve a subir).
  // Teléfonos modestos (pocos núcleos / poca memoria / pantalla pequeña táctil): menos densidad y sombras más baratas.
  const lite = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4
    || (window.matchMedia?.('(pointer: coarse)').matches && Math.min(window.innerWidth, window.innerHeight) < 500);
  const renderer = new WebGLRenderer({ antialias: !lite || dpr < 2, alpha: true, powerPreference: 'high-performance' });
  const DPR_MAX = Math.min(dpr, lite ? 1.5 : 2);
  const DPR_MIN = Math.min(dpr, lite ? 0.75 : 1.25);
  let slowSince = 0; // si ni con la densidad mínima llega a ~30 fps, se apagan las sombras
  let dprNow = DPR_MAX;
  let perfT = 0;
  let perfN = 0;
  let perfSum = 0;
  renderer.setPixelRatio(dprNow);
  renderer.outputColorSpace = SRGBColorSpace;
  // realismo: respuesta de luz tipo cine y sombras suaves (la densidad baja sola si el teléfono no da)
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = lite ? PCFShadowMap : PCFSoftShadowMap;
  renderer.domElement.className = 'bml-canvas';
  container.appendChild(renderer.domElement);

  const scene = new Scene();
  const camera = new PerspectiveCamera(42, 1, 0.5, 900);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.screenSpacePanning = false;
  controls.rotateSpeed = 0.6;
  controls.addEventListener('start', () => { controls.autoRotate = false; if (pFocus) pFocus.userCam = true; onUserMove?.(); });

  // Luz de estudio: entorno suave para reflejos en metal y vidrio + luz principal cálida
  const pmrem = new PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  // reflejos reales del HDRI del paquete BRUNO (Royal Esplanade); mientras carga se usa el estudio
  loadEnvironment(pmrem).then((env) => { if (env) { scene.environment = env; loop?.(); } });
  const amb = new AmbientLight(0xffffff, 0.55);
  scene.add(amb);
  const sun = new DirectionalLight(0xffe4c4, 1.25);
  sun.position.set(40, 90, 60);
  sun.castShadow = true;
  sun.shadow.mapSize.set(lite ? 1024 : 2048, lite ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -48, right: 48, top: 48, bottom: -48, near: 10, far: 260 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  sun.target.position.set(0, 14, 0);
  scene.add(sun, sun.target);
  const hemi = new HemisphereLight(0xdfeaf5, 0xc8a27a, 0.45); // cielo frío arriba, rebote cálido del mármol abajo
  scene.add(hemi);
  const applyLight = () => { scene.environmentIntensity = themeName === 'dark' ? 0.45 : 0.6; amb.intensity = themeName === 'dark' ? 0.5 : 0.65; sun.intensity = themeName === 'dark' ? 1.25 : 1.4; };
  applyLight();

  // shared, built once
  const sphereGeo = new SphereGeometry(R, 28, 20);
  const ringGeo = new RingGeometry(R * 0.85, R * 1.08, 40).rotateX(-Math.PI / 2);
  const discGeo = new CircleGeometry(R * 0.66, 40);
  let laneGeo = new PlaneGeometry(FLOOR_W - 6, 1.6).rotateX(-Math.PI / 2);
  const makeEdgeGeo = () => {
    const pts = floorShape().getSpacedPoints(120);
    const pos = [];
    const t = 0.14;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      pos.push(a.x, -t, -a.y, b.x, -t, -b.y, b.x, t, -b.y, a.x, -t, -a.y, b.x, t, -b.y, a.x, t, -a.y);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    return g;
  };
  let edgeGeo = makeEdgeGeo();
  const plus = plusTex();
  const dot = dotTex();

  const M = {};
  function buildMaterials() {
    for (const m of Object.values(M)) m.dispose?.();
    M.bubble = bubbleMaterial(th.blending);
    M.ring = new MeshBasicMaterial({ transparent: true, opacity: 0.6, blending: th.blending, depthWrite: false, side: DoubleSide });
    M.lane = new MeshBasicMaterial({ color: '#FF7000', transparent: true, opacity: th.lane, depthWrite: false, side: DoubleSide });
    M.edge = new MeshBasicMaterial({ color: '#FF7000' });
    M.atrium = new MeshBasicMaterial({ color: '#FF8A2B', transparent: true, opacity: 0.12, depthWrite: false, side: DoubleSide });
    M.core = new MeshBasicMaterial({ color: '#FF7000' });
    M.plus = new MeshBasicMaterial({ map: plus, transparent: true, depthWrite: false });
    M.base = new MeshBasicMaterial({ color: '#FF8A2B', transparent: true, opacity: 0.7, blending: th.blending, depthWrite: false, side: DoubleSide });
  }
  buildMaterials();

  // floating brand bubbles in the background (one draw call)
  const pg = new BufferGeometry();
  const pp = new Float32Array(140 * 3);
  for (let i = 0; i < 140; i++) { pp[i * 3] = (Math.random() - 0.5) * 260; pp[i * 3 + 1] = Math.random() * 120 - 10; pp[i * 3 + 2] = (Math.random() - 0.5) * 260; }
  pg.setAttribute('position', new Float32BufferAttribute(pp, 3));
  const particles = new Points(pg, new PointsMaterial({ map: dot, size: 3.2, transparent: true, opacity: th.particles, depthWrite: false, blending: th.blending }));
  scene.add(particles);

  const mall = new Group();
  scene.add(mall);

  let floors = [];
  let slots = [];          // every bubble: { i, store, slot, floor, aisle, base:Vector3, phase, state, scale, detail }
  let byStore = new Map();
  let bubbles = null;      // InstancedMesh
  let rings = null;        // InstancedMesh
  let aColor = null;
  let aAlpha = null;
  const pickables = [];
  let mode = 'tower';
  let current = -1;
  let curAisle = null;
  let selectedId = null;
  let highlight = null;
  let lastData = null;
  let towerOnly = [];
  let disposed = false;
  const tweens = [];
  const tmpV = new Vector3();
  const tmpO = new Object3D();
  const tmpC = new Color();

  const storefronts = [];
  let rentBuilt = [];
  let streets = null;      // calles, carros, rampa al sótano y peatones de afuera
  let outdoor = false;     // tú caminando afuera del edificio
  let carToast = 0;
  let decorBuilt = [];
  const INAUGURATION_MS = 3 * 24 * 60 * 60 * 1000; // 3 días de gran inauguración al ocupar un local libre
  let rentLabels = {};
  let inaugText = '¡GRAN INAUGURACIÓN!';
  const inaugLabel = () => inaugText;
  const boards = createBoards();
  let boardPool = { ads: [], reminders: [] };
  // productos sueltos (sin tienda): estantes esquineros del lado de la entrada de cada piso
  let loosePool = { list: [], labels: {} };
  let looseBuilt = [];
  let LOOSE_CORNERS = looseCorners(FLOOR_W, FLOOR_D);
  function buildLoose() {
    for (const b of looseBuilt) { b.group.parent?.remove(b.group); b.dispose(); for (const pk of b.pickables) { const k = pickables.indexOf(pk); if (k >= 0) pickables.splice(k, 1); } }
    looseBuilt = [];
    if (!floors.length) return;
    const parts = splitLoose(loosePool.list, floors.length, LOOSE_CORNERS.length);
    floors.forEach((rec, fi) => {
      const b = buildLooseShelves(parts[fi] || [], { corners: LOOSE_CORNERS, theme: themeName === 'light' ? 'light' : 'dark', labels: loosePool.labels, onRedraw: () => loop() });
      rec.group.add(b.group); pickables.push(...b.pickables); looseBuilt.push(b);
    });
  }
  function clear() {
    boards.clear();
    for (const b of looseBuilt) b.dispose();
    looseBuilt = [];
    for (const f of storefronts) f.dispose();
    for (const r of rentBuilt) r.dispose();
    rentBuilt = [];
    streets?.dispose(); streets = null;
    for (const d of decorBuilt) d.dispose();
    decorBuilt = [];
    storefronts.length = 0;
    mall.traverse((o) => {
      if (o.userData.ownMat) { if (o.material.map && !o.userData.cachedMap) o.material.map.dispose(); o.material.dispose(); }
      if (o.userData.ownGeo) o.geometry.dispose();
    });
    bubbles?.geometry.dispose();
    bubbles?.dispose();
    rings?.dispose();
    arch?.dispose();
    arch = archBase = null;
    mall.clear();
    floors = [];
    slots = [];
    byStore = new Map();
    pickables.length = 0;
    bubbles = rings = null;
  }

  // Plan de locales por piso: al menos 50 (los que no tienen tienda quedan como lotes libres) repartidos en pasillos;
  // si los pasillos del mall no alcanzan, se abren pasillos extra solo con lotes libres. El piso crece para que quepan.
  function planFloors(fl, aisles, stores) {
    const plans = fl.map((f) => {
      const fa = aisles.filter((a) => a.floorId === f.id);
      const byAisle = fa.map((a) => stores.filter((s) => s.aisleId === a.id).length + (a.freeSlots ?? 0));
      const used = byAisle.reduce((x, y) => x + y, 0);
      const total = Math.max(MIN_SLOTS_PER_FLOOR, used);
      const nA = Math.max(fa.length, Math.ceil(total / PER_AISLE_MAX), 1);
      const list = [...fa];
      const tpl = fa[0]?.label || 'Aisle A';
      for (let k = fa.length; k < nA; k++) {
        const code = String.fromCharCode(65 + k);
        list.push({ id: `${f.id}~v${k}`, floorId: f.id, code, label: tpl.replace(/\S+$/, code), name: '', freeSlots: 0, virtual: true });
      }
      const counts = list.map((a, i) => Math.max(byAisle[i] || 0, 2));
      let missing = total - counts.reduce((x, y) => x + y, 0);
      for (let i = 0; missing > 0; i = (i + 1) % counts.length) { counts[i] += 1; missing -= 1; } // reparte los lotes libres
      return { aisles: list, counts };
    });
    const maxPerSide = Math.max(1, ...plans.flatMap((p) => p.counts.map((c) => Math.ceil(c / 2))));
    const maxAisles = Math.max(1, ...plans.map((p) => p.aisles.length));
    return { plans, W: Math.max(46, (maxPerSide - 1) * SLOT_PITCH + MOD.w + 15 + PLAZA_W), D: Math.max(30, (maxAisles - 1) * AISLE_GAP + 2 * (2.9 + 3.95 + 3.4)) };
  }

  function setData({ floors: fl, aisles, stores }) {
    clear();
    const n = fl.length;
    const plan = planFloors(fl, aisles, stores);
    if (plan.W !== FLOOR_W || plan.D !== FLOOR_D) {
      FLOOR_W = plan.W; FLOOR_D = plan.D;
      laneGeo.dispose(); laneGeo = new PlaneGeometry(FLOOR_W - 6, 1.6).rotateX(-Math.PI / 2);
      edgeGeo.dispose(); edgeGeo = makeEdgeGeo();
    }
    LOOSE_CORNERS = looseCorners(FLOOR_W, FLOOR_D);
    arch = createArchitecture({ W: FLOOR_W, D: FLOOR_D, FH: FLOOR_H, theme: themeName });
    archBase = arch.base(n);
    streets = buildStreets({ W: FLOOR_W, D: FLOOR_D, PLw: FLOOR_W + 9, PLd: FLOOR_D + 9, G: -arch.T - 0.12 - 2.8, labels: rentLabels });
    mall.add(streets.group);
    const thisArch = arch;
    // la torre modelada en Blender mide 46 × 30: con un piso más grande se usa la torre procedural (que se adapta)
    loadTowerModels().then((m) => { if (m && arch === thisArch && Math.abs((m.info?.W ?? 46) - FLOOR_W) < 0.5 && Math.abs((m.info?.D ?? 30) - FLOOR_D) < 0.5) { thisArch.useModels(m); } });
    const roof = new Sprite(new SpriteMaterial({ map: roofTex(), transparent: true, depthWrite: false }));
    roof.userData = { ownMat: true };
    roof.scale.set(17, 4.25, 1);
    roof.position.set(0, n * FLOOR_H + 2.6, 0);
    roof.visible = false; // referencia: sin letrero sobre la torre (el nombre va en la barra)
    mall.add(archBase.group, roof);
    towerOnly = [archBase.tower, archBase.roof].filter(Boolean);

    fl.forEach((f, fi) => {
      const y = fi * FLOOR_H;
      const group = new Group();
      group.position.y = y;
      mall.add(group);
      const part = arch.floor(fi, n);
      const slab = part.slab;
      group.add(part.group);
      const edge = new Mesh(edgeGeo, M.edge);
      edge.position.y = 0.02;
      const label = new Sprite(new SpriteMaterial({ map: signTexture(f.label, f.name, th, f.color), transparent: true, depthWrite: false }));
      label.scale.set(13, 3.66, 1);
      label.position.set(-FLOOR_W / 2 - 3, 2.6, FLOOR_D / 2 - 2);
      label.userData = { floorIndex: fi, ownMat: true };
      label.material.opacity = 0; // referencia: los pisos se nombran en el selector y en «Explorar por piso» (sigue siendo tocable)
      group.add(edge, label);
      pickables.push(slab, label);
      const rec = { data: f, y, group, edge, label, lanes: [], aisles: [], slots: [], details: new Group() };
      group.add(rec.details);

      const fp = plan.plans[fi];
      const freeLots = []; // lotes libres de este piso: locales en renta
      rec.decor = [];
      rec.camBlock = [];
      const fa = fp.aisles;
      const zs = aisleZs(fa.length);
      fa.forEach((a, ai) => {
        const z = zs[ai] ?? 0;
        const lane = new Mesh(laneGeo, M.lane);
        lane.position.set(0, 0.04, z);
        group.add(lane);
        rec.lanes.push(lane);
        const sign = new Sprite(new SpriteMaterial({ map: signTexture(a.label, a.name, th), transparent: true, depthWrite: false }));
        sign.scale.set(7, 1.97, 1);
        sign.position.set(FLOOR_W / 2 - 3, 6.2, z);
        sign.visible = false;
        sign.userData = { ownMat: true };
        group.add(sign);
        const ar = { data: a, z, sign, slots: [] };
        rec.aisles.push(ar);
        // valla al fondo del pasillo (se ve de frente al caminar por él)
        boards.add(group, { place: 'aisle', floorIdx: fi, w: 5.6, h: 3.15, x: FLOOR_W / 2 - 0.9, y: 3.9, z, rotY: -Math.PI / 2, stand: true });
        const list = stores.filter((s) => s.aisleId === a.id).sort((p, q) => (p.slot ?? 0) - (q.slot ?? 0));
        const count = Math.max(fp.counts[ai], list.length);
        const perSide = Math.ceil(count / 2);
        const span = (perSide - 1) * SLOT_PITCH; // locales a paso fijo, centrados en el pasillo
        for (let k = 0; k < count; k++) {
          const s = list[k] || null;
          const side = k % 2 === 0 ? -1 : 1;
          const col = Math.floor(k / 2);
          const x = (perSide === 1 ? 0 : -span / 2 + (span * col) / (perSide - 1)) + (col < perSide / 2 ? -PLAZA_W / 2 : PLAZA_W / 2); // la plaza queda libre en el centro
          if (!s) freeLots.push([x, z + side * 2.9, side > 0 ? Math.PI : 0, slots.length]);
          // referencia: cada tienda es un módulo con fachada mirando al pasillo; la burbuja flota encima
          let front = null;
          if (s) {
            front = buildStorefront(s);
            front.floorIdx = fi;
            rec.camBlock.push(front.group.children[0]); // volumen (invisible) del local: la cámara no entra en él
            const big = { ampliada: 1.2, showroom: 1.4 }[s.space?.size] || 1;
            const fw = 1; // por fuera todos los locales miden igual; el tamaño contratado se nota por dentro
            void big;
            front.group.scale.set(fw, 1, 1);
            front.group.position.set(x, 0, z + side * 2.9);
            front.group.rotation.y = side > 0 ? Math.PI : 0;
            group.add(front.group);
            storefronts.push(front);
            front.setOpen(isOpenNow(s) !== false, { h24: is24h(s), labels: plaqueLabels() });
            // local recién abierto: 5 minutos de gran inauguración (globos, banderines y confeti)
            const t0 = Date.parse(s.openedAt || '');
            if (t0 && Date.now() - t0 < INAUGURATION_MS) front.celebrate(t0 + INAUGURATION_MS, inaugLabel());
          }
          const sl = { i: slots.length, store: s, slot: s ? null : { floorId: f.id, aisleId: a.id }, floor: rec, aisle: ar, base: new Vector3(x, y + (s ? MOD.h + R * 0.7 + 0.5 : R + 0.9), z + side * (s ? 1.4 : 2.9)), phase: Math.random() * 6.28, scale: 0.62, bob: 0, detail: null, front };
          if (front) {
            const sh = front.group.children[0]; sh.userData.slotIdx = slots.length; sh.userData.floorRec = rec; pickables.push(sh);
            // la puerta se toca para entrar (desde cerca o desde lejos)
            front.door.userData.enterSlot = slots.length; pickables.push(front.door);
          }
          // cuadro colgado sobre una de cada dos vitrinas (publicidad, obra de arte o recordatorio)
          if (s && Math.floor(k / 2) % 2 === 0) boards.add(group, { place: 'wall', floorIdx: fi, w: 2.9, h: 1.75, x, y: MOD.h + 1.45, z: z + side * 2.86, rotY: side > 0 ? Math.PI : 0 });
          slots.push(sl);
          rec.slots.push(sl);
          ar.slots.push(sl);
          if (s) byStore.set(s.id, sl);
        }
      });
      if (freeLots.length) { // sin lotes vacíos: cada lote libre es un local terminado con vinilo «EN RENTA»
        const rl = buildRentLots(freeLots, rentLabels);
        rl.pick.userData.rentSlots = freeLots.map((f) => f[3]);
        rec.camBlock.push(rl.group.children[1]); // el volumen de los locales en renta frena la cámara
        pickables.push(rl.pick);
        rec.details.add(rl.group);
        rentBuilt.push(rl);
        for (const fl0 of freeLots) slots[fl0[3]].lot = true;
      }
      // plaza central: una o dos decoraciones (fuente, miniparque, cafetería o arte) entre los pasillos
      const mids = zs.slice(1).map((z2, i) => (z2 + zs[i]) / 2);
      const spots = (mids.length ? mids : [zs[0] - 7.2, zs[0] + 7.2]).sort((a, b) => Math.abs(a) - Math.abs(b)).slice(0, 2);
      spots.forEach((dz, k) => {
        const kind = DECOR_KINDS[(fi * 2 + k) % DECOR_KINDS.length];
        const dc = buildDecor(kind, { labels: rentLabels });
        dc.group.position.set(0, 0, dz);
        rec.details.add(dc.group);
        rec.decor.push({ x: 0, z: dz, r: dc.radius + 0.3, obj: dc, kind });
        dc.group.traverse((o) => { if (o.isMesh && !o.isPoints) rec.camBlock.push(o); });
        decorBuilt.push(dc);
      });
      if (fi === 0) { // letrero de salida a la calle (frente del piso 1)
        const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d');
        x.fillStyle = '#16A34A'; x.beginPath(); x.roundRect(4, 4, 504, 120, 28); x.fill(); x.fillStyle = '#fff'; x.font = '800 52px Inter, system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText(rentLabels.exitStreet || '🚶 SALIDA · CALLE', 256, 68);
        const tx = new CanvasTexture(c); tx.colorSpace = SRGBColorSpace;
        const ex = new Mesh(new PlaneGeometry(3.6, 0.9), new MeshBasicMaterial({ map: tx, transparent: true, side: DoubleSide }));
        ex.userData = { ownMat: true, ownGeo: true }; ex.position.set(0, 3.4, FLOOR_D / 2 - 1.2); ex.rotation.y = Math.PI; rec.details.add(ex);
      }
      floors.push(rec);
    });

    // vallas grandes en la fachada exterior de la torre (solo en la vista de la torre)
    const th0 = n * FLOOR_H;
    const ext1 = boards.add(mall, { place: 'exterior', w: 11, h: Math.min(th0 * 0.5, 16), x: -9, y: th0 * 0.55, z: FLOOR_D / 2 + 1.6 });
    const ext2 = boards.add(mall, { place: 'exterior', w: 9, h: Math.min(th0 * 0.42, 13), x: -FLOOR_W / 2 - 1.6, y: th0 * 0.45, z: 2, rotY: -Math.PI / 2 });
    towerOnly.push(ext1.group, ext2.group);
    // vallas alargadas a los lados de cada estante esquinero
    floors.forEach((rec, fi) => LOOSE_CORNERS.forEach((cn) => looseBoardSpots(cn).forEach((b) => boards.add(rec.group, { place: 'shelf', floorIdx: fi, w: 1.1, h: 3.6, x: b.x, y: 2.0, z: b.z, rotY: b.rotY, fixed: true }))));
    boards.setPool(boardPool);
    buildLoose();

    // one draw call for all bubbles, one for all rings
    const geo = sphereGeo.clone();
    aColor = new InstancedBufferAttribute(new Float32Array(slots.length * 3), 3).setUsage(DynamicDrawUsage);
    aAlpha = new InstancedBufferAttribute(new Float32Array(slots.length), 1).setUsage(DynamicDrawUsage);
    geo.setAttribute('aColor', aColor);
    geo.setAttribute('aAlpha', aAlpha);
    bubbles = new InstancedMesh(geo, M.bubble, slots.length);
    bubbles.instanceMatrix.setUsage(DynamicDrawUsage);
    bubbles.renderOrder = 3;
    bubbles.frustumCulled = false;
    rings = new InstancedMesh(ringGeo, M.ring, slots.length);
    rings.instanceMatrix.setUsage(DynamicDrawUsage);
    rings.frustumCulled = false;
    mall.add(bubbles, rings);
    pickables.push(bubbles);
    applyStates();
    writeMatrices(0);
    enableShadows(mall);
    showTower(false);
  }

  function enableShadows(root) {
    root.traverse((o) => {
      if (!o.isMesh || o === bubbles || o === rings || o.userData.baked) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      if (mats.some((m) => m.transparent || m.isMeshBasicMaterial)) return;
      o.castShadow = true;
      o.receiveShadow = true;
    });
  }
  function writeMatrices(t) {
    if (!bubbles) return;
    for (const s of slots) {
      const y = s.base.y + s.bob;
      tmpO.position.set(s.base.x, y, s.base.z);
      tmpO.scale.setScalar(s.scale);
      tmpO.updateMatrix();
      bubbles.setMatrixAt(s.i, tmpO.matrix);
      tmpO.position.set(s.base.x, s.floor.y + 0.06, s.base.z);
      tmpO.scale.setScalar(s.scale && s.ringOn ? s.scale : 0);
      tmpO.updateMatrix();
      rings.setMatrixAt(s.i, tmpO.matrix);
      if (s.detail && s.front) placeFrontDetail(s);
      else if (s.detail) s.detail.position.set(s.base.x, y - s.floor.y, s.base.z);
    }
    bubbles.instanceMatrix.needsUpdate = true;
    rings.instanceMatrix.needsUpdate = true;
  }
  // Letrero (logo + nombre) de un almacén: lejos flota alto y grande sobre la fachada; al acercarte se achica y baja
  // hasta la puerta, donde se toca para entrar. Solo es la vista de quien camina (no cambia nada para los demás).
  function placeFrontDetail(s) {
    const k = s.near ?? 0; // 0 lejos · 1 en la puerta
    const fz = s.front.group.position.z;
    const side = Math.sign(fz - s.aisle.z) || 1;
    const doorZ = fz - side * 0.75;
    const e = k * k * (3 - 2 * k);
    const y = MathUtils.lerp(s.base.y - s.floor.y + s.bob, 2.35, e);
    s.detail.position.set(s.base.x, y, MathUtils.lerp(s.base.z, doorZ, e));
    const disc = s.detail.children[0];
    const tag = s.detail.children[1];
    const sc = MathUtils.lerp(1, 0.4, e);
    disc.scale.setScalar(sc);
    if (tag) { tag.scale.set(MathUtils.lerp(6.4, 2.7, e), MathUtils.lerp(1.2, 0.5, e), 1); tag.position.y = MathUtils.lerp(-R - 0.75, -R * 0.4 - 0.32, e); }
  }
  function applyStates() {
    if (!bubbles) return;
    for (const s of slots) {
      const id = s.store?.id;
      const dim = Boolean(highlight && id && !highlight.has(id)) || Boolean(highlight && !id);
      const key = !s.store ? 'empty' : id === selectedId ? 'selected' : dim ? 'dim' : s.store.isLive ? 'live' : highlight ? 'match' : 'normal';
      const [c, a] = STATE[key];
      tmpC.set(c);
      aColor.setXYZ(s.i, tmpC.r, tmpC.g, tmpC.b);
      aAlpha.setX(s.i, a);
      rings.setColorAt(s.i, tmpC.set(dim ? th.ringDim : s.store?.isLive ? '#FF4A3D' : '#FF7000'));
      if (s.detail) for (const c2 of s.detail.children) c2.material.opacity = dim ? 0.3 : 1;
    }
    aColor.needsUpdate = true;
    aAlpha.needsUpdate = true;
    if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
  }

  // logo discs + name tags only for the floor you are in
  function dress(rec) {
    for (const s of rec.slots) {
      if (s.detail || s.lot) continue; // los locales en renta ya se ven como local: sin disco «+»
      const g = new Group();
      if (s.store) {
        const url = s.store.logo || s.store.avatar || '';
        const disc = new Mesh(discGeo, new MeshBasicMaterial({ map: logoTexture(url, s.store.name, rec.data.color), transparent: true, depthWrite: false }));
        disc.userData = { ownMat: true, cachedMap: true, billboard: true };
        disc.renderOrder = 2;
        const tag = new Sprite(new SpriteMaterial({ map: nameTexture(s.store.name, th, s.store.isLive), transparent: true, depthWrite: false }));
        tag.userData = { ownMat: true };
        tag.material.depthTest = false;
        tag.renderOrder = 5;
        tag.scale.set(6.4, 1.2, 1);
        tag.position.y = -R - 0.75;
        g.add(disc, tag);
        if (s.front) { disc.userData.enterSlot = s.i; tag.userData.enterSlot = s.i; pickables.push(disc, tag); }
      } else {
        const disc = new Mesh(discGeo, M.plus);
        disc.userData = { billboard: true };
        g.add(disc);
      }
      s.detail = g;
      rec.details.add(g);
    }
    applyStates();
  }

  // ---------- camera ----------
  const tween = (dur, fn) => new Promise((res) => { tweens.push({ t0: performance.now(), dur, fn, res }); loop(); });
  function flyTo(pos, target, dur = 950) {
    const p0 = camera.position.clone();
    const t0 = controls.target.clone();
    return tween(dur, (k) => {
      const e = ease(k);
      camera.position.lerpVectors(p0, pos, e);
      controls.target.lerpVectors(t0, target, e);
    });
  }
  function layout(active) {
    for (const o of towerOnly) o.visible = active < 0;
    // referencia: en la vista de la torre los pisos se ven limpios; las fachadas aparecen al entrar al piso
    // solo se dibujan los almacenes del piso en el que estás (50+ por piso): rápido también en teléfonos
    for (const f of storefronts) f.group.visible = active >= 0 && f.floorIdx === active;
    for (const b of boards.boards) if (b.place !== 'exterior') b.group.visible = b.floorIdx === active;
    floors.forEach((f, i) => {
      const above = active >= 0 && i > active;
      const on = active < 0 || i === active;
      f.group.visible = !above;
      // borde naranja: en la vista general solo marca la entrada (piso 1); dentro, el piso en el que estás
      f.edge.visible = active < 0 ? i === 0 : on;
      f.label.visible = active < 0;
      f.details.visible = i === active;
      for (const l of f.lanes) l.visible = i === active; // en la vista general el piso se ve limpio, como arquitectura
      for (const a of f.aisles) a.sign.visible = i === active;
      for (const s of f.slots) {
        // con fachada, la burbuja flotante es opcional (Personalizar tienda → Burbuja flotante; apagada por defecto)
        // lote con almacén: la burbuja desaparece para que se vea el almacén (el logo y el nombre bajan a la puerta)
        s.scale = s.front || s.lot ? 0 : (above ? 0 : active < 0 ? 0.8 : i === active ? 1 : 0.45); // locales en renta: sin burbuja (el local ya está)
        s.ringOn = active < 0 || i === active;
      }
    });
    writeMatrices(0);
  }
  function towerView() {
    const h = floors.length * FLOOR_H;
    const target = new Vector3(4, h * 0.4, 0);
    // referencia: vista 3/4 desde el frente-izquierda, la torre completa con el ascensor a la derecha
    const k = Math.max(1, FLOOR_W / 46, FLOOR_D / 30 * 0.8);
    return { pos: target.clone().add(fit(new Vector3(-37 * k, h * 0.17 + 25 * k, 82 * k))), target };
  }
  function showTower(animate = true) {
    outdoor = false;
    if (mode === 'store') { closeRoom(); mall.visible = true; }
    controls.enabled = true;
    mode = 'tower';
    current = -1;
    curAisle = null;
    layout(-1);
    Object.assign(controls, { minDistance: 30, maxDistance: 260, minPolarAngle: 0.2, maxPolarAngle: 1.48, enablePan: false, autoRotate: true, autoRotateSpeed: 0.45 });
    const v = towerView();
    if (animate) flyTo(v.pos, v.target);
    else { camera.position.copy(v.pos); controls.target.copy(v.target); }
    onFloorChange?.(-1, null);
  }

  // portrait screens see less sideways: step the camera back so the same scene fits
  const fit = (v) => v.multiplyScalar(camera.aspect < 0.75 ? 1.32 : camera.aspect < 1.1 ? 1.15 : 1);
  // detrás de ti, mirando a lo largo del pasillo: las entradas de las tiendas de ambos lados quedan de frente a la vista
  const FOLLOW = () => fit(new Vector3(-12.5, 7.2, 1.2));

  // ---------- you: the avatar you walk with ----------
  const peopleGroup = new Group();
  scene.add(peopleGroup);
  let me = null;          // { av, w, floor: index | -1 }
  // velocidad elegida (x1 · x2 · x3) y modo flotar (más rápido, sin pasos)
  const BASE_SPEED = 10.5;
  let speedK = 1;
  let floating = false;
  function applySpeed() { if (me) { me.w.speed = BASE_SPEED * speedK * (floating ? 1.6 : 1); me.w.hover = floating; } }
  let selfInfo = { name: 'You', photo: '', style: { color: '#FF7000' } };
  let mySay = null;
  let myEmote = null;
  function makeMe() {
    if (me) { peopleGroup.remove(me.av.group); me.av.dispose(); }
    const av = makeAvatar({ name: selfInfo.name, photo: selfInfo.photo, style: selfInfo.style, me: true });
    me = { av, w: new Walker(av), floor: -1 };
    applySpeed();
    me.av.group.visible = false;
    peopleGroup.add(av.group);
    av.group.traverse((o) => { if (o.isMesh && !o.material.transparent && !o.material.isMeshBasicMaterial) o.castShadow = true; });
  }
  makeMe();
  const storefront = (s) => new Vector2(s.base.x, s.aisle.z + (s.base.z - s.aisle.z) * 0.32);
  let flying = 0;
  async function fly(pos, target, dur) { flying++; await flyTo(pos, target, dur); flying--; }
  const meTarget = (y) => new Vector3(me.w.pos.x, y + EYE, me.w.pos.y);
  // inside a store the camera looks ahead of you, toward the products
  // dentro del almacén la cámara sigue a tu personaje (antes apuntaba 6 m adelante y, junto a una pared, quedaba mirando la pared)
  const roomTarget = () => new Vector3(me.w.pos.x, ROOM_Y + EYE + 0.4, me.w.pos.y);
  const ROOM_CAM = () => fit(new Vector3(0, 5.2, 8.5));

  async function enterFloor(i, { aisleId, storeId } = {}) {
    outdoor = false;
    const f = floors[i];
    if (!f) return;
    if (mode === 'store') closeRoom();
    mode = 'floor';
    current = i;
    controls.autoRotate = false;
    dress(f);
    layout(i);
    const s = storeId ? byStore.get(storeId) : null;
    const a = s?.aisle || f.aisles.find((x) => x.data.id === aisleId) || f.aisles[0];
    curAisle = a;
    Object.assign(controls, { minDistance: 6, maxDistance: 60, minPolarAngle: 0.3, maxPolarAngle: 1.3, enablePan: false });
    onFloorChange?.(i, a?.data.id ?? null);
    if (me.floor !== i || s) {
      const p = s ? storefront(s) : new Vector2(-FLOOR_W / 2 + 5, a?.z ?? 0);
      me.w.pos.copy(p);
      me.w.goal = null;
      me.w.facing = s ? (s.base.z > a.z ? Math.PI : 0) : Math.PI / 2;
      me.floor = i;
    }
    me.av.group.visible = true;
    const target = meTarget(f.y);
    await fly(target.clone().add(FOLLOW()), target, 1100);
    applyCam();
    if (storeId) select(storeId);
  }
  function setAisle(aisleId) {
    const f = floors[current];
    const a = f?.aisles.find((x) => x.data.id === aisleId);
    if (!a || mode !== 'floor') return;
    curAisle = a;
    onFloorChange?.(current, a.data.id);
    me.w.pos.set(-FLOOR_W / 2 + 5, a.z);
    me.w.goal = null;
    me.w.facing = Math.PI / 2;
    const target = meTarget(f.y);
    fly(target.clone().add(camera.position.clone().sub(controls.target)), target, 700);
  }
  function walk(dir) {
    if (mode !== 'floor' || !curAisle) return;
    me.w.goal = new Vector2(MathUtils.clamp(me.w.pos.x + 7 * dir, -FLOOR_W / 2 + 3, FLOOR_W / 2 - 3), curAisle.z);
  }
  function zoom(k) {
    const off = camera.position.clone().sub(controls.target);
    off.setLength(MathUtils.clamp(off.length() * k, controls.minDistance, controls.maxDistance));
    fly(controls.target.clone().add(off), controls.target.clone(), 350);
  }
  function focusStore(id) {
    const s = byStore.get(id);
    if (!s) return Promise.resolve();
    const i = floors.indexOf(s.floor);
    if (mode !== 'floor' || i !== current) return enterFloor(i, { storeId: id });
    curAisle = s.aisle;
    onFloorChange?.(current, s.aisle.data.id);
    select(id);
    me.w.goal = storefront(s);
    return Promise.resolve();
  }
  function select(id) { selectedId = id; applyStates(); loop(); }
  function setHighlight(set) { highlight = set; applyStates(); loop(); }
  function setTheme(name) {
    th = THEMES[name] || THEMES.dark;
    themeName = THEMES[name] ? name : 'dark';
    applyLight();
    particles.material.opacity = th.particles;
    particles.material.blending = th.blending;
    particles.material.needsUpdate = true;
    const keep = { mode, current, aisle: curAisle?.data.id, room: roomStore, products: roomProducts };
    if (mode === 'store') closeRoom();
    buildMaterials();
    if (lastData) {
      setData(lastData);
      if (keep.mode !== 'tower') enterFloor(keep.current, { aisleId: keep.aisle }).then(() => { if (keep.mode === 'store') enterStore(keep.room, keep.products); });
    }
  }

  // ---------- inside a store ----------
  const ROOM_Y = -400;
  let room = null;
  let roomStore = null;
  let roomProducts = [];
  function closeRoom() {
    if (!room) return;
    scene.remove(room.group);
    room.dispose();
    room = null;
  }
  async function enterStore(store, products = [], layout = null) {
    outdoor = false;
    const s = byStore.get(store.id);
    if (!s) return;
    closeRoom();
    roomStore = store;
    roomProducts = products;
    const logoTex = logoTexture(store.logo || store.avatar || '', store.name, s.floor.data.color);
    // Tienda boutique (repisas, mostrador, letrero) por defecto; el diseño clásico redondo sigue disponible si el dueño lo elige
    const roomTheme = th === THEMES.light ? 'light' : 'dark';
    room = layout && layout.style === 'classic'
      ? buildStoreRoom(store, products, { theme: roomTheme, color: s.floor.data.color, labels: storeLabels, logoTex, layout })
      : buildBoutiqueRoom(store, products, { theme: roomTheme, labels: storeLabels, logoTex, layout });
    editMode = false;
    pullBotsInto(store.id);
    room.group.position.y = ROOM_Y;
    scene.add(room.group);
    applyFov();
    if (me?.av?.tag) me.av.tag.visible = false; // dentro de la tienda tu nombre no tapa los productos
    mode = 'store';
    mall.visible = false;
    me.w.pos.set(room.spawn.x, room.spawn.z);
    me.w.goal = null;
    me.w.facing = Math.PI;
    Object.assign(controls, { minDistance: 3.5, maxDistance: 12, minPolarAngle: 0.35, maxPolarAngle: 1.35, enablePan: false });
    onModeChange?.('store', store.id);
    const target = roomTarget();
    await fly(target.clone().add(ROOM_CAM()), target, 900);
    applyCam();
  }
  async function exitStore() {
    if (mode !== 'store') return;
    const s = byStore.get(roomStore?.id);
    closeRoom();
    applyFov();
    if (me?.av?.tag) me.av.tag.visible = true;
    mall.visible = true;
    mode = 'floor';
    Object.assign(controls, { minDistance: 6, maxDistance: 60, minPolarAngle: 0.3, maxPolarAngle: 1.3, enablePan: false });
    if (s) { me.w.pos.copy(storefront(s)); me.w.facing = s.base.z > s.aisle.z ? 0 : Math.PI; }
    onModeChange?.('floor', null);
    roomStore = null;
    editMode = false;
    const target = meTarget(floors[current].y);
    await fly(target.clone().add(FOLLOW()), target, 800);
    applyCam();
  }

  // ---------- walking rules: stay on the floor, go around bubbles / pedestals ----------
  const world = {
    avoid(p, v, floorIdx = current) { steerAround(p, v, circlesHere(floorIdx)); },
    constrain(p, floorIdx = current, inRoom = mode === 'store') {
      if (inRoom && room) {
        if (room.constrain) room.constrain(p);
        else if (p.length() > ROOM_R) p.setLength(ROOM_R);
        for (const o of room.obstacles) pushOut(p, o.x, o.z, o.r);
        return;
      }
      p.x = MathUtils.clamp(p.x, -FLOOR_W / 2 + 1.5, FLOOR_W / 2 - 1.5);
      p.y = MathUtils.clamp(p.y, -FLOOR_D / 2 + 1.5, FLOOR_D / 2 - 1.5);
      const f = floors[floorIdx];
      if (f) for (const s of f.slots) {
        if (s.front || s.lot) {
          // el módulo es sólido (también los locales en renta): se sale por el lado más corto, sin saltos
          const dir = Math.sign(s.base.z - s.aisle.z) || 1;
          const cz = s.aisle.z + dir * (2.9 + MOD.d / 2);
          const hx = MOD.w / 2 + 0.3; const hz = MOD.d / 2 + 0.35;
          const dx = p.x - s.base.x; const dz = p.y - cz;
          const ox = hx - Math.abs(dx); const oz = hz - Math.abs(dz);
          if (ox > 0 && oz > 0) {
            if (oz <= ox) p.y = cz + (dz >= 0 ? hz : -hz);
            else p.x = s.base.x + (dx >= 0 ? hx : -hx);
          }
        } else pushOut(p, s.base.x, s.base.z, 1.75);
      }
      if (f) for (const dc of f.decor || []) pushOut(p, dc.x, dc.z, dc.r); // decoraciones de la plaza: se rodean
      // estantes esquineros: sólidos (se mira de frente, no se atraviesan)
      for (const cn of LOOSE_CORNERS) pushOut(p, cn.x - Math.sin(cn.rotY) * 1.0, cn.z - Math.cos(cn.rotY) * 1.0, 1.75);
    },
  };
  // ---- tu caminar por los pasillos: un carril central con barandas invisibles a los lados ----
  // En un pasillo de locales caminas libre a lo largo, pero sin subirte a los andenes de los almacenes ni chocar con materas;
  // solo sales del carril cuando vas de frente a la puerta de un almacén (para entrar). En la plaza, el ascensor y afuera: libre.
  const LANE_HALF = 1.45; // el andén empieza a ~1.95 m del centro; tu cuerpo mide ~0.4 m de radio
  function laneClamp(p) {
    const f = floors[current];
    if (!f || !f.aisles.length || mode !== 'floor' || outdoor || floating || lift > 0.05 || editMode) return;
    const a = nearestAisle(f, p.y);
    const off = p.y - a.z;
    if (Math.abs(off) > 2.9 + MOD.d) return;                       // fuera de la franja del pasillo
    if (!a.slots.length) return;
    let minX = Infinity; let maxX = -Infinity;
    for (const sl of a.slots) { minX = Math.min(minX, sl.base.x - MOD.w / 2); maxX = Math.max(maxX, sl.base.x + MOD.w / 2); }
    if (p.x < minX - 0.4 || p.x > maxX + 0.4 || Math.abs(p.x) < CROSS_X + 1.2) return; // cruce central o fuera de los locales
    if (Math.abs(off) <= LANE_HALF) return;
    const side = Math.sign(off);
    // ¿vas hacia la puerta de un almacén de ese lado? entonces sí puedes salir del carril (solo frente a la puerta)
    const headingSide = Math.cos(me?.w?.facing ?? 0) * side > 0.6; // de frente a la puerta (±50°)
    const door = a.slots.some((sl) => sl.store && sl.front && sl.front.open !== false && (Math.sign(sl.base.z - a.z) || 1) === side && Math.abs(p.x - sl.base.x) < 0.85); // solo la puerta de un almacén abierto
    if (door && headingSide) return;
    const lim = a.z + side * LANE_HALF;
    p.y = Math.abs(p.y - lim) < 0.14 ? lim : p.y - side * 0.14;     // empuje suave al carril (sin saltos)
  }
  const playerWorld = {
    avoid: (pt, v) => world.avoid(pt, v),
    constrain: (pt) => { world.constrain(pt); laneClamp(pt); },
  };
  // obstáculos redondos del lugar donde estás: se esquivan al caminar en vez de frenarte contra ellos
  function circlesHere(fi) {
    if (mode === 'store') return room?.obstacles || [];
    const f = floors[fi]; if (!f) return [];
    const out = (f.decor || []).map((d) => ({ x: d.x, z: d.z, r: d.r }));
    for (const cn of LOOSE_CORNERS) out.push({ x: cn.x - Math.sin(cn.rotY) * 1.0, z: cn.z - Math.cos(cn.rotY) * 1.0, r: 1.75 });
    return out;
  }
  function steerAround(pos, v, circles) {
    const sp = v.length(); if (sp < 0.3 || !circles.length) return;
    let vx = v.x / sp; let vz = v.y / sp;
    for (const c of circles) {
      const rx = c.x - pos.x; const rz = c.z - pos.y;
      const along = rx * vx + rz * vz;
      if (along <= 0 || along > c.r + 2.4) continue;          // detrás o todavía lejos
      const lat = rx * -vz + rz * vx;                          // a qué lado queda
      const need = c.r + 0.55;
      if (Math.abs(lat) >= need) continue;                     // no está en el camino
      const side = lat > 0 ? -1 : 1;                           // pasa por el lado más corto
      const d = Math.hypot(rx, rz) || 1;
      const tx = -(rz / d) * side; const tz = (rx / d) * side;  // tangente al obstáculo
      const k = MathUtils.clamp((need - Math.abs(lat)) / need, 0, 1) * MathUtils.clamp((c.r + 2.4 - along) / 2.4 + 0.35, 0, 1);
      vx = vx * (1 - k) + tx * k; vz = vz * (1 - k) + tz * k;
      const l = Math.hypot(vx, vz) || 1; vx /= l; vz /= l;
    }
    v.set(vx * sp, vz * sp);
  }
  function pushOut(p, x, z, r) {
    const dx = p.x - x;
    const dz = p.y - z;
    const d = Math.hypot(dx, dz);
    if (d < r && d > 1e-4) { p.x = x + (dx / d) * r; p.y = z + (dz / d) * r; }
  }

  // ---------- joystick / keys → walking direction relative to the camera ----------
  const stick = new Vector2();
  const keysDown = new Set();
  // ---------- vuelo libre: subir/bajar, salir del edificio y entrar volando a otros pisos ----------
  let lift = 0;      // altura sobre el piso actual (o sobre el suelo del almacén)
  let keyLift = 0;   // teclado
  let uiLift = 0;    // botones ▲ ▼
  let uiLiftAt = 0;  // cuándo se tocó ▲▼ (si nadie lo suelta, se apaga solo)
  let outsideShown = false;
  const insideFoot = (p) => Math.abs(p.x) < FLOOR_W / 2 - 0.5 && Math.abs(p.y) < FLOOR_D / 2 - 0.5;
  const airWorld = {
    avoid(p, v) { if (lift < 4.6) world.avoid(p, v); },
    constrain(p) {
      if (mode === 'store') { world.constrain(p); return; }
      // a ras del piso y dentro del edificio sigues chocando con los almacenes; más alto vuelas libre (también afuera)
      // dentro del edificio, por debajo del techo de los locales (letreros incluidos) siguen siendo sólidos; más alto vuelas libre
      if (lift < 4.6 && insideFoot(p)) { world.constrain(p); return; }
      p.x = MathUtils.clamp(p.x, -FLOOR_W / 2 - 34, FLOOR_W / 2 + 34);
      p.y = MathUtils.clamp(p.y, -FLOOR_D / 2 - 34, FLOOR_D / 2 + 34);
    },
  };
  function switchFloorInFlight(i) {
    if (!floors[i] || i === current) return;
    current = i; me.floor = i;
    dress(floors[i]); layout(i); outsideShown = false;
    let best = floors[i].aisles[0]; for (const a of floors[i].aisles) if (Math.abs(a.z - me.w.pos.y) < Math.abs((best?.z ?? 0) - me.w.pos.y)) best = a;
    curAisle = best;
    onFloorChange?.(i, best?.data.id ?? null);
  }
  function stepLift(dt) {
    // ▲▼ y teclas solo cuentan mientras de verdad se presionan: al soltar, cambiar de modo, abrir el editor o perder el foco se apagan
    if (uiLift && performance.now() - uiLiftAt > 450) uiLift = 0; // ▲▼ se mantiene vivo solo mientras el botón lo reenvía (cada 200 ms)
    if (keyLift && !keysHeldLift) keyLift = 0;
    const v = MathUtils.clamp(keyLift || uiLift, -1, 1);
    if (!floating) { lift = Math.max(0, lift - dt * 6); return; }
    lift += v * dt * 6.5;
    if (lift < 0.75 && !v) lift += (0.75 - lift) * Math.min(1, dt * 4); // despega suave
    if (mode === 'store') { lift = MathUtils.clamp(lift, 0, 5.4); return; }
    const outside = !insideFoot(me.w.pos);
    if (lift > FLOOR_H - 0.4 && current < floors.length - 1) { lift -= FLOOR_H; switchFloorInFlight(current + 1); }
    else if (lift <= 0.3 && v < 0 && current > 0 && outside) { lift = FLOOR_H - 0.7; switchFloorInFlight(current - 1); } // afuera: bajar de piso volando
    lift = MathUtils.clamp(lift, outside ? 0.2 : 0.6, current === floors.length - 1 ? FLOOR_H + 22 : FLOOR_H);
    // afuera se ve todo el edificio (los pisos de arriba también)
    if (outside && !outsideShown) { for (const f of floors) f.group.visible = true; for (const fr of storefronts) fr.group.visible = true; outsideShown = true; }
    else if (!outside && outsideShown) { layout(current); outsideShown = false; }
  }
  function setMove(x, y) { stick.set(x, y); loop(); }
  function inputVector() {
    let x = stick.x;
    let y = stick.y;
    if (keysDown.size) {
      x += (keysDown.has('d') || keysDown.has('arrowright') ? 1 : 0) - (keysDown.has('a') || keysDown.has('arrowleft') ? 1 : 0);
      y += (keysDown.has('s') || keysDown.has('arrowdown') ? 1 : 0) - (keysDown.has('w') || keysDown.has('arrowup') ? 1 : 0);
    }
    if (!x && !y) return tmp2.set(0, 0);
    const cd = camera.getWorldDirection(new Vector3());
    const fwd = new Vector2(cd.x, cd.z).normalize();
    const right = new Vector2(-fwd.y, fwd.x);
    return tmp2.set(right.x * x - fwd.x * y, right.y * x - fwd.y * y).clampLength(0, 1);
  }
  const tmp2 = new Vector2();
  const onKey = (e) => {
    const k = (e.key || '').toLowerCase();
    // soltar siempre corta el ascenso/descenso, aunque el foco esté en un campo de texto o en otro botón
    if (e.type === 'keyup' && (k === ' ' || k === 'shift' || k === 'c')) { keyLift = 0; keysHeldLift = false; }
    if (/input|textarea|select|button/i.test(document.activeElement?.tagName || '') || document.activeElement?.isContentEditable) {
      if (e.type === 'keyup') keysDown.delete(k);
      return; // escribiendo o con un botón enfocado (la barra espaciadora «pulsa» botones): no mueve ni hace volar al avatar
    }
    if (floating && (k === ' ' || k === 'shift' || k === 'c')) { // volar: espacio sube · shift/c baja
      if (mode === 'tower') return;
      keyLift = e.type === 'keydown' ? (k === ' ' ? 1 : -1) : 0;
      keysHeldLift = e.type === 'keydown';
      e.preventDefault(); loop(); return;
    }
    if (!['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) return;
    if (mode === 'tower') return;
    if (e.type === 'keydown') keysDown.add(k); else keysDown.delete(k);
    e.preventDefault();
    loop();
  };
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);
  let keysHeldLift = false;
  const clearKeys = () => { keysDown.clear(); keyLift = 0; uiLift = 0; keysHeldLift = false; };
  const releaseLift = () => { uiLift = 0; };
  window.addEventListener('pointerup', releaseLift);
  window.addEventListener('pointercancel', releaseLift);
  document.addEventListener('visibilitychange', clearKeys);
  window.addEventListener('blur', clearKeys);

  // ---------- other people (live presence) + demo visitors ----------
  const people = new Map(); // id -> { av, w, floorIdx, storeId, bot? }
  const floorIndexById = (id) => floors.findIndex((f) => f.data.id === id);
  function upsertPerson(id, info) {
    let p = people.get(id);
    if (!p) {
      const av = makeAvatar({ name: info.name || '', photo: info.photo || '', style: info.style || { color: info.color || PALETTE[people.size % PALETTE.length] } });
      p = { av, w: new Walker(av, info.x ?? 0, info.z ?? 0), floorIdx: -1, storeId: null, name: info.name, styleKey: JSON.stringify(info.style || null) };
      p.w.speed = 11;
      av.group.userData.personId = id;
      peopleGroup.add(av.group);
    av.group.traverse((o) => { if (o.isMesh && !o.material.transparent && !o.material.isMeshBasicMaterial) o.castShadow = true; });
      people.set(id, p);
    }
    if (info.name && info.name !== p.name) { p.name = info.name; p.av.setName(info.name); }
    if (info.style) { const k = JSON.stringify(info.style); if (k !== p.styleKey) { p.styleKey = k; p.av.setStyle(cleanStyle(info.style)); } }
    if (info.say?.text && info.say.t !== p.sayT) { p.sayT = info.say.t; if (Date.now() - info.say.t < 15000) { const tx = String(info.say.text).slice(0, 90); p.av.say(tx); onChat?.({ id, name: p.name || '', text: tx, floor: fi }); } }
    if (info.emote?.k && info.emote.t !== p.emoT) { p.emoT = info.emote.t; if (Date.now() - info.emote.t < 5000) p.av.emote(String(info.emote.k)); }
    const fi = info.floorId != null ? floorIndexById(info.floorId) : -1;
    const changedPlace = fi !== p.floorIdx || (info.storeId || null) !== p.storeId;
    p.floorIdx = fi;
    p.storeId = info.storeId || null;
    if (Number.isFinite(info.x) && Number.isFinite(info.z)) {
      if (changedPlace) { p.w.pos.set(info.x, info.z); p.w.goal = null; }
      else p.w.goal = new Vector2(info.x, info.z);
    }
    return p;
  }
  function removePerson(id) {
    const p = people.get(id);
    if (!p) return;
    peopleGroup.remove(p.av.group);
    p.av.dispose();
    people.delete(id);
  }
  /** Live users: [{ id, name, color, photo, floorId, storeId, x, z }] (absolute state). */
  function setPeople(list) {
    const seen = new Set();
    for (const u of list) { seen.add(`u:${u.id}`); upsertPerson(`u:${u.id}`, u); }
    for (const id of [...people.keys()]) if (id.startsWith('u:') && !seen.has(id)) removePerson(id);
  }
  // Demo-only visitors who wander from store to store (clearly sample data).
  const bots = [];
  let botLines = { chat: [], review: [], hello: [] };
  const ACCS = ['none', 'goggles', 'cap', 'headphones', 'crown'];
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  // ---- rutas por los pasillos: nadie atraviesa locales (cruza de pasillo por la plaza central) ----
  const CROSS_X = 6.2;
  const nearestAisle = (f, z) => f.aisles.reduce((b, a) => (Math.abs(a.z - z) < Math.abs(b.z - z) ? a : b), f.aisles[0]);
  function route(p, x, z, cb) {
    const f = floors[p.floorIdx]; if (!f || !f.aisles.length) { p.w.goal = new Vector2(x, z); p.w.arrived = cb || null; return; }
    const here = nearestAisle(f, p.w.pos.y); const there = nearestAisle(f, z);
    const pts = [];
    if (Math.abs(p.w.pos.y - here.z) > 2.2) pts.push([p.w.pos.x, here.z]);
    const inAisle = Math.abs(z - there.z) <= 2.2;
    if (here !== there || !inAisle) { pts.push([CROSS_X, here.z]); pts.push([CROSS_X, there.z]); if (!inAisle) pts.push([CROSS_X, z]); }
    pts.push([x, z]);
    p.path = pts.map(([a, b]) => new Vector2(a, b));
    p.pathCb = cb || null;
    p.stall = 0;
    const nextLeg = () => {
      const g = p.path.shift();
      if (!g) { const c = p.pathCb; p.pathCb = null; c?.(); return; }
      p.w.goal = g; p.w.arrived = nextLeg; p.stall = 0;
    };
    nextLeg();
  }
  // trabado contra algo (un obstáculo, otra persona): salta al siguiente tramo en vez de quedarse pegado
  function unstick(p, dt) {
    if (!p.w.goal) { p.stall = 0; return; }
    const sp = p.w.vel ? p.w.vel.length() : 1;
    p.stall = sp < 0.25 ? (p.stall || 0) + dt : 0;
    if (p.stall > 2.5) { p.stall = 0; const cb = p.w.arrived; p.w.goal = null; p.w.arrived = null; cb?.(); }
  }
  const storyApi = () => ({
    floors: () => floors,
    clampWalk: (fi, x, z, lead) => {
      const f = floors[fi]; if (!f) return [x, z];
      if (f.aisles.length && Math.abs(x) >= CROSS_X + 1.2) { const a = nearestAisle(f, z); z = MathUtils.clamp(z, a.z - 1.2, a.z + 1.2); }
      // si ese lugar no se puede pisar (local, fuente, estante…), camina justo detrás de quien guía
      const t = new Vector2(x, z); world.constrain(t, fi, false);
      if (t.distanceTo(new Vector2(x, z)) > 0.05 && lead) { const fa = lead.w.facing; return [lead.w.pos.x - Math.sin(fa) * 1.1, lead.w.pos.y - Math.cos(fa) * 1.1]; }
      return [x, z];
    },
    spawn: (id, name, style, fi, x, z, speed) => { const f = floors[fi]; const p = upsertPerson(id, { name, style, floorId: f?.data.id, x, z }); p.w.speed = speed; p.story = true; return p; },
    route,
    spot: (fi, kind) => { const dc = (floors[fi]?.decor || []).find((d) => (kind === 'plaza' ? true : d.kind === kind)); return dc ? (kind === 'cafe' ? { x: dc.x, z: dc.z } : { x: dc.x + dc.r + 0.9, z: dc.z }) : null; },
    randomPoint: (fi) => { const f = floors[fi]; const a = f?.aisles[Math.floor(Math.random() * (f?.aisles.length || 1))]; return { x: (Math.random() - 0.5) * (FLOOR_W - 16), z: (a?.z || 0) + (Math.random() - 0.5) * 1.6 }; },
    storeDoor: (fi) => { const st = (floors[fi]?.slots || []).filter((x) => x.store); const s = st[Math.floor(Math.random() * st.length)]; return s ? (() => { const v = storefront(s); return { x: v.x, z: v.y }; })() : null; },
  });
  let stories = null;
  function startDemoCrowd(names = [], lines = {}) {
    try { stories = floors.length ? createStories({ ...storyApi(), lines: lines.stories || {} }) : null; } catch (e) { stories = null; } // historias al azar (novios, familias, trabajadores…)
    botLines = { chat: lines.chat || [], review: lines.review || [], hello: lines.hello || [] };
    names.forEach((name, i) => {
      const f = floors[i % Math.max(floors.length, 1)];
      if (!f) return;
      const a = f.aisles[i % f.aisles.length];
      const style = { color: PALETTE[(i + 1) % 8], outfit: i % 3 ? 'hoodie' : 'tee', acc: ACCS[i % ACCS.length], ears: i % 4 === 0, face: i % 5 === 2 ? '😎' : 'initials' };
      const p = upsertPerson(`b:${i}`, { name, style, floorId: f.data.id, x: -FLOOR_W / 2 + 4 + (i % 5) * 7, z: a.z });
      p.w.speed = 3.2 + Math.random() * 1.1; // paso de persona en un centro comercial
      p.bot = { wait: Math.random() * 2, inStoreUntil: 0, target: null, talkAt: performance.now() + 4000 + Math.random() * 12000 };
      bots.push(p);
    });
  }
  // when you walk into a store, a couple of visitors come in too (demo life)
  function pullBotsInto(storeId) {
    const s = byStore.get(storeId);
    if (!s || !bots.length) return;
    const now = performance.now();
    const pool = [...bots].sort(() => Math.random() - 0.5).slice(0, 3);
    pool.forEach((p, k) => {
      p.floorIdx = floors.indexOf(s.floor);
      p.storeId = storeId;
      p.bot.inStoreUntil = now + 20000 + k * 6000;
      p.bot.review = Math.random() < 0.7;
      p.w.pos.set((Math.random() - 0.5) * 10, -2 + Math.random() * 6);
      p.w.goal = null;
    });
  }
  function stepBots(dt, now) {
    for (const p of bots) {
      const b = p.bot;
      const shown = p.av.group.visible;
      if (shown && now > b.talkAt && botLines.chat.length) { b.talkAt = now + 14000 + Math.random() * 16000; const tx = pick(botLines.chat); p.av.say(tx); onChat?.({ id: p.av.group.userData.personId, name: p.name || '', text: tx, bot: true }); }
      if (p.storeId) {
        if (now > b.inStoreUntil) { // leaves: happy after a review, then back to the aisle
          const s = byStore.get(p.storeId);
          if (b.review && botLines.review.length) { p.av.emote('review'); p.av.say(pick(botLines.review)); b.review = false; b.inStoreUntil = now + 2600; continue; }
          p.storeId = null;
          if (s) p.w.pos.copy(storefront(s));
          b.wait = 1 + Math.random() * 2;
        } else if (!p.w.goal && room && roomStore?.id === p.storeId && now > (b.browseAt || 0) && Math.random() < dt * 0.35) {
          b.browseAt = now + 4000 + Math.random() * 6000; // mira un rato antes de moverse a otra repisa
          p.w.goal = new Vector2((Math.random() - 0.5) * 16, -6 + Math.random() * 12);
          p.w.arrived = () => { if (Math.random() < 0.3) p.av.emote(pick(['heart', 'happy'])); };
        }
        continue;
      }
      if (p.w.goal) continue;
      b.wait -= dt;
      if (b.wait > 0) continue;
      const f = floors[p.floorIdx];
      if (!f) continue;
      if (Math.random() < 0.04 && floors.length > 1) { // take the elevator
        p.floorIdx = (p.floorIdx + 1 + Math.floor(Math.random() * (floors.length - 1))) % floors.length;
        p.w.pos.set(FLOOR_W / 2 - 6, -FLOOR_D / 2 + 6);
        b.wait = 0.5;
        continue;
      }
      if (b.target && Math.random() < 0.35) { // goes into the store in front
        p.storeId = b.target.store.id;
        b.inStoreUntil = now + 8000 + Math.random() * 9000;
        b.review = Math.random() < 0.5;
        if (room && roomStore?.id === p.storeId) p.w.pos.set((Math.random() - 0.5) * 3, 9);
        b.target = null;
        continue;
      }
      const options = f.slots.filter((x) => x.store);
      const s = pick(options);
      if (!s) continue;
      b.target = s;
      const dv = storefront(s).add(new Vector2((Math.random() - 0.5) * 1.5, 0));
      route(p, dv.x, dv.y, () => { b.wait = 3 + Math.random() * 6; });
    }
  }
  function greet(id) {
    const p = people.get(id);
    me.av.emote('wave');
    myEmote = { k: 'wave', t: Date.now() };
    if (p?.bot) setTimeout(() => { p.av.emote('wave'); if (botLines.hello.length) p.av.say(pick(botLines.hello)); }, 900);
  }

  // ---------- camera modes: third person, 360° around you, first person ----------
  let camMode = 'third';
  let yaw = 0;
  let pitch = -0.08;
  let editMode = false;
  function applyCam() {
    if (mode === 'tower') { controls.enabled = true; return; }
    if (camMode === 'first') { controls.enabled = false; controls.autoRotate = false; yaw = me.w.facing; pitch = -0.1; applyFov(); return; }
    controls.enabled = true;
    if (camMode === 'orbit') {
      Object.assign(controls, { minDistance: 3.5, maxDistance: 14, autoRotate: true, autoRotateSpeed: 3.2, minPolarAngle: 0.5, maxPolarAngle: 1.5 });
      const y = mode === 'store' ? ROOM_Y : floors[current].y;
      const target = new Vector3(me.w.pos.x, y + 1.6, me.w.pos.y);
      const dir = new Vector3(Math.sin(me.w.facing), 0, Math.cos(me.w.facing));
      fly(target.clone().add(dir.multiplyScalar(8.5)).add(new Vector3(0, 2.2, 0)), target, 700);
    } else {
      controls.autoRotate = false;
      if (mode === 'store') { Object.assign(controls, { minDistance: 3.5, maxDistance: 12, minPolarAngle: 0.35, maxPolarAngle: 1.35 }); const target = roomTarget(); fly(target.clone().add(ROOM_CAM()), target, 600); }
      else { Object.assign(controls, { minDistance: 6, maxDistance: 60, minPolarAngle: 0.3, maxPolarAngle: 1.3 }); const target = meTarget(floors[current].y); fly(target.clone().add(FOLLOW()), target, 600); }
    }
  }
  // primera persona: lente más abierta en pantallas pequeñas para ver mejor el entorno
  function fovFor() {
    const a = camera.aspect;
    if (mode === 'store' && room?.fov && camMode !== 'first') return room.fov(a);
    if (camMode === 'first' && mode !== 'tower') return a < 0.8 ? 82 : a < 1.25 ? 72 : 64;
    return container.clientWidth < 600 ? 52 : 42;
  }
  function applyFov() { const f = fovFor(); if (camera.fov !== f) { camera.fov = f; camera.updateProjectionMatrix(); } }
  function setCamMode(m) { camMode = ['third', 'orbit', 'first'].includes(m) ? m : 'third'; if (editMode) setEditMode(false); applyCam(); applyFov(); loop(); }

  // ---------- store editor (owner) ----------
  function setEditMode(on) {
    if (mode !== 'store' || !room) return;
    editMode = Boolean(on);
    room.setEditing?.(editMode);
    room.select(null);
    onEditSelect?.(null);
    if (editMode) {
      camMode = 'third';
      controls.enabled = true;
      controls.autoRotate = false;
      Object.assign(controls, { minDistance: 4, maxDistance: 40, minPolarAngle: 0.15, maxPolarAngle: 1.45 });
      if (room.style === 'boutique') fly(new Vector3(0, ROOM_Y + 5.2, 10.5), new Vector3(0, ROOM_Y + 2.2, -3), 700);
      else fly(new Vector3(0, ROOM_Y + 24, 15), new Vector3(0, ROOM_Y, -1), 700);
    } else { onLayoutChange?.(room.getLayout()); applyCam(); }
    loop();
  }
  const edit = (fn) => (...args) => { if (!room || !editMode) return; const r = fn(...args); onLayoutChange?.(room.getLayout()); onEditSelect?.(room.select(room.selectedId ?? selId)); loop(); return r; };
  let selId = null;
  const editApi = {
    rotate: edit(() => room.rotateSelected()),
    display: edit((t) => room.setDisplay(t)),
    addDecor: edit((k) => { const it = room.addDecor(k); selId = it?.id ?? null; return it; }),
    remove: edit(() => { room.removeSelected(); selId = null; }),
    walls: edit((t, c) => room.setWalls(t, c)),
    floor: edit((t) => room.setFloor(t)),
    reset: edit(() => { room.resetLayout(); selId = null; }),
    // boutique: qué producto va en el espacio elegido, orden automático y rótulos de los muebles
    assign: edit((pid) => room.assign?.(pid)),
    select(id) { if (!room || !editMode) return; selId = id; onEditSelect?.(room.select(id)); loop(); },
    auto: edit(() => room.autoArrange?.()),
    label: edit((unit, text) => room.setLabel?.(unit, text)),
    get style() { return room?.style || 'classic'; },
    /** Cambia entre la tienda boutique y la clásica redonda (se guarda en el diseño). */
    setStyle(style) {
      if (!room || !editMode || !roomStore) return;
      const cur = room.getLayout();
      const next = style === 'classic' ? { ...(cur.style === 'classic' || cur.items ? cur : {}), style: 'classic' } : { ...(cur.style === 'boutique' ? cur : {}), style: 'boutique' };
      const keepStore = roomStore;
      const keepProducts = roomProducts;
      const s = byStore.get(keepStore.id);
      closeRoom();
      const logoTex = logoTexture(keepStore.logo || keepStore.avatar || '', keepStore.name, s.floor.data.color);
      const roomTheme = th === THEMES.light ? 'light' : 'dark';
      room = style === 'classic'
        ? buildStoreRoom(keepStore, keepProducts, { theme: roomTheme, color: s.floor.data.color, labels: storeLabels, logoTex, layout: next.items ? next : null })
        : buildBoutiqueRoom(keepStore, keepProducts, { theme: roomTheme, labels: storeLabels, logoTex, layout: next });
      room.group.position.y = ROOM_Y;
      scene.add(room.group);
      room.setEditing?.(true);
      const lay = room.getLayout();
      if (style === 'classic') lay.style = 'classic';
      onLayoutChange?.(lay);
      onEditSelect?.(null);
      loop();
    },
  };

  // ---------- picking (tap = no drag) ----------
  const ray = new Raycaster();
  const ndc = new Vector2();
  const plane = new Plane(new Vector3(0, 1, 0), 0);
  let down = null;
  const el = renderer.domElement;
  let dragging = false;
  let lookFrom = null;
  let lookId = null;
  const touches = new Map(); // pointerId -> {x, y}: two fingers on a selected item = twist to rotate it
  let twist = null;
  const angleOf = () => { const [a, b] = [...touches.values()]; return Math.atan2(b.y - a.y, b.x - a.x); };
  const toNdc = (e) => { const r = el.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); };
  el.addEventListener('pointerdown', (e) => {
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2 && editMode && selId) { // second finger: start a twist
      twist = angleOf();
      controls.enabled = false;
      down = null;
      return;
    }
    if (touches.size > 1) return;
    down = { x: e.clientX, y: e.clientY, t: performance.now() };
    lookFrom = { x: e.clientX, y: e.clientY };
    lookId = e.pointerId;
    if (mode === 'store' && editMode && room) {
      toNdc(e);
      const hit = ray.intersectObjects(room.pickables, false).find((h) => h.object.userData.itemId);
      if (hit) {
        selId = hit.object.userData.itemId;
        onEditSelect?.(room.select(selId));
        dragging = true;
        controls.enabled = false;
      }
    }
  });
  el.addEventListener('pointermove', (e) => {
    if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (twist != null && touches.size === 2 && room) {
      const a = angleOf();
      let d = a - twist;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      twist = a;
      room.rotateSelected(-d);
      loop();
      return;
    }
    if (dragging && room && e.pointerId === lookId) {
      toNdc(e);
      plane.constant = -ROOM_Y;
      const pt = ray.ray.intersectPlane(plane, new Vector3());
      if (pt) room.moveSelected(pt.x, pt.z);
      loop();
      return;
    }
    if (camMode === 'first' && mode !== 'tower' && lookFrom && e.pointerId === lookId && (e.buttons || e.pointerType === 'touch')) {
      // arrastrar mueve el entorno (como agarrarlo con el dedo), no los ojos
      yaw += (e.clientX - lookFrom.x) * 0.006;
      pitch = MathUtils.clamp(pitch + (e.clientY - lookFrom.y) * 0.004, -0.9, 0.6);
      lookFrom = { x: e.clientX, y: e.clientY };
      loop();
    }
  });
  const endTouch = (e) => {
    touches.delete(e.pointerId);
    if (twist != null && touches.size < 2) {
      twist = null;
      dragging = false;
      lookFrom = null;
      lookId = null;
      controls.enabled = camMode !== 'first';
      room?.commit();
      onLayoutChange?.(room?.getLayout());
      return true;
    }
    return false;
  };
  el.addEventListener('pointercancel', (e) => { endTouch(e); if (e.pointerId === lookId) { lookFrom = null; lookId = null; } if (dragging) { dragging = false; controls.enabled = camMode !== 'first'; } });
  el.addEventListener('pointerup', (e) => {
    if (endTouch(e)) { down = null; return; }
    if (e.pointerId !== lookId) return;
    lookFrom = null;
    lookId = null;
    if (dragging) { dragging = false; controls.enabled = camMode !== 'first'; room?.commit(); onLayoutChange?.(room.getLayout()); down = null; return; }
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    const quick = performance.now() - down.t < 600;
    down = null;
    if (moved > 7 || !quick) return;
    const r = el.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    loop();
    if (mode === 'store' && editMode && room) { selId = null; onEditSelect?.(room.select(null)); return; }
    if (mode !== 'tower') { // tap a person
      const ph = ray.intersectObjects(peopleGroup.children.filter((g) => g.visible && g !== me.av.group), true)[0];
      if (ph) {
        let o = ph.object;
        while (o && o.userData.personId == null) o = o.parent;
        const p = o && people.get(o.userData.personId);
        if (p) { onTapPerson?.({ id: o.userData.personId, name: p.name, bot: Boolean(p.bot) }); return; }
      }
    }
    if (mode === 'store' && room) {
      const hit = ray.intersectObjects(room.pickables, false)[0];
      const u = hit?.object.userData || {};
      if (u.productId) { room.highlightProduct?.(u.productId); focusProduct(u.productId, 'tap'); onTapProduct?.(u.productId); return; }
      if (u.itemId && hit) { // la vitrina o el mueble: el producto más cercano al punto tocado
        let best = null; let bd = 1.8;
        for (const [pid, pos] of productSpots()) { const d = Math.hypot(pos.x - hit.point.x, pos.z - hit.point.z); if (d < bd) { bd = d; best = pid; } }
        if (best) { room.highlightProduct?.(best); focusProduct(best, 'tap'); onTapProduct?.(best); return; }
      }
      if (u.bcard) { onTapBCard?.(roomStore); return; }
      if (u.exit) { exitStore(); return; }
      plane.constant = -ROOM_Y;
      const pt = ray.ray.intersectPlane(plane, new Vector3());
      if (pt) me.w.goal = new Vector2(pt.x, pt.z);
      return;
    }
    // vallas y cuadros: anuncio (tienda, chat, web o comprar), obra de arte o recordatorio de producto
    const shown = (o) => { for (let n = o; n; n = n.parent) if (n.visible === false) return false; return true; };
    const bh = ray.intersectObjects(boards.meshes.filter((m) => (mode === 'tower') === (m.userData.board.place === 'exterior') && shown(m)), false)[0];
    if (bh && bh.object.userData.board.content) { onTapBoard?.(bh.object.userData.board.content); return; }
    const hits = ray.intersectObjects(pickables.filter((o) => o.visible && o.parent?.visible !== false), false);
    for (const h of hits) {
      if (h.object === bubbles) {
        const s = slots[h.instanceId];
        if (!s || !s.scale) continue;
        if (s.store) {
          if (mode === 'tower') enterFloor(floors.indexOf(s.floor), { storeId: s.store.id }).then(() => onSelectStore?.(s.store.id));
          else if (floors.indexOf(s.floor) === current) { focusStore(s.store.id); onSelectStore?.(s.store.id); }
        } else if (mode === 'floor') onSelectSlot?.(s.slot);
        return;
      }
      if (h.object.userData.rentSlots && mode === 'floor' && h.instanceId != null) { const sl = slots[h.object.userData.rentSlots[h.instanceId]]; if (sl && floors.indexOf(sl.floor) === current) { onSelectSlot?.(sl.slot); return; } }
      if (h.object.userData.looseProduct && mode === 'floor') { onTapLoose?.(h.object.userData.looseProduct); return; }
      if (h.object.userData.enterSlot !== undefined && mode === 'floor') { // tocar la puerta o el letrero: entrar a la tienda
        const s = slots[h.object.userData.enterSlot];
        if (s?.store && floors.indexOf(s.floor) === current) { if (onEnterStore) onEnterStore(s.store.id); else { focusStore(s.store.id); onSelectStore?.(s.store.id); } return; }
      }
      if (h.object.userData.slotIdx !== undefined) { // tocar la fachada de una tienda
        const s = slots[h.object.userData.slotIdx];
        if (!s?.store || (mode === 'floor' && floors.indexOf(s.floor) !== current)) continue;
        if (mode === 'tower') enterFloor(floors.indexOf(s.floor), { storeId: s.store.id }).then(() => onSelectStore?.(s.store.id));
        else { focusStore(s.store.id); onSelectStore?.(s.store.id); }
        return;
      }
      if (h.object.userData.floorIndex !== undefined && mode === 'tower') { enterFloor(h.object.userData.floorIndex); return; }
    }
    // vista de la torre: tocar cualquier parte de un piso (aunque el edificio se vea lejos) entra a ese piso
    if (mode === 'tower' && floors.length) {
      const th = ray.intersectObject(mall, true).find((h) => h.object.isMesh && !h.object.userData.board && shown(h.object));
      let y = th ? th.point.y : null;
      if (y == null) { // sin impacto exacto: plano vertical que mira a la cámara y pasa por el eje de la torre
        const n = new Vector3().subVectors(camera.position, controls.target).setY(0).normalize();
        const pt = ray.ray.intersectPlane(new Plane().setFromNormalAndCoplanarPoint(n, new Vector3(0, 0, 0)), new Vector3());
        if (pt && Math.hypot(pt.x, pt.z) < FLOOR_W / 2 + 6) y = pt.y;
      }
      if (y != null && y > -2 && y < floors.length * FLOOR_H + 3) { enterFloor(MathUtils.clamp(Math.floor((y + 0.6) / FLOOR_H), 0, floors.length - 1)); return; }
    }
    if (mode === 'floor') { // tap the floor: walk there
      plane.constant = -floors[current].y;
      const pt = ray.ray.intersectPlane(plane, new Vector3());
      if (pt) me.w.goal = new Vector2(pt.x, pt.z);
    }
  });
  el.addEventListener('wheel', (e) => {
    controls.autoRotate = false;
    if (editMode && selId && room && (dragging || e.shiftKey || e.altKey)) { room.rotateSelected(Math.sign(e.deltaY) * 0.2); onLayoutChange?.(room.getLayout()); loop(); }
  }, { passive: true });
  const rotKeys = (e) => {
    if (!editMode || !selId || !room || /input|textarea/i.test(document.activeElement?.tagName || '')) return;
    const k = e.key.toLowerCase();
    if (k === 'q' || k === 'e') { room.rotateSelected(k === 'q' ? 0.26 : -0.26); onLayoutChange?.(room.getLayout()); loop(); }
  };
  window.addEventListener('keydown', rotKeys);

  // ---------- loop: pauses when hidden / off screen ----------
  let visible = true;
  let raf = 0;
  let last = performance.now();
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; loop(); });
  io.observe(container);
  const onVis = () => loop();
  document.addEventListener('visibilitychange', onVis);
  const ro = new ResizeObserver(() => {
    const w = container.clientWidth;
    const h = container.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(h, 1);
    camera.fov = fovFor();
    camera.updateProjectionMatrix();
    loop();
  });
  ro.observe(container);
  function loop() {
    if (raf || disposed || !visible || document.hidden) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
  let nearId = null;
  let doorCool = 0; // pausa tras entrar/salir por una puerta (evita entrar y salir en bucle)
  let lastCount = 0;
  let openCheck = performance.now();
  let boardTurn = performance.now();
  function refreshOpen() {
    for (const s of slots) {
      if (!s.front || !s.store) continue;
      const o = isOpenNow(s.store) !== false;
      if (o !== s.front.open) s.front.setOpen(o, { h24: is24h(s.store), labels: plaqueLabels() });
    }
  }
  function frame(now) {
    raf = 0;
    if (disposed || !visible || document.hidden) return;
    const rawDt = now - last;
    const dt = Math.min(rawDt / 1000, 0.05);
    last = now;
    // calidad adaptativa: promedio de ~1.5 s de cuadros
    if (rawDt > 0 && rawDt < 250) { perfSum += rawDt; perfN++; }
    if (now - perfT > 1500 && perfN > 20) {
      const avg = perfSum / perfN;
      const next = avg > 25 ? Math.max(DPR_MIN, dprNow - 0.25) : avg < 18 ? Math.min(DPR_MAX, dprNow + 0.25) : dprNow;
      if (next !== dprNow) { dprNow = next; renderer.setPixelRatio(dprNow); }
      if (avg > 33 && dprNow <= DPR_MIN) { if (!slowSince) slowSince = now; } else slowSince = 0;
      if (slowSince && now - slowSince > 4000 && renderer.shadowMap.enabled) {
        renderer.shadowMap.enabled = false;
        scene.traverse((o) => { if (o.isMesh && o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m.needsUpdate = true; }); });
      }
      perfT = now; perfN = 0; perfSum = 0;
    }
    for (let i = tweens.length - 1; i >= 0; i--) {
      const tw = tweens[i];
      const k = Math.min((now - tw.t0) / tw.dur, 1);
      tw.fn(k);
      if (k >= 1) { tweens.splice(i, 1); tw.res(); }
    }
    const t = now / 1000;
    const active = floors[current];
    // you
    if (mode !== 'tower') {
      me.w.input.copy(editMode ? tmp2.set(0, 0) : inputVector());
      me.w.step(dt, floating || lift > 0.05 ? airWorld : outdoor && streets ? streets.world : mode === 'floor' ? playerWorld : world, camMode === 'first' ? yaw : undefined);
      stepLift(dt);
      const act = floors[current] || active;
      const y = mode === 'store' ? ROOM_Y : outdoor && streets ? streets.G : act.y;
      const hov = lift > 0.01 ? lift + (floating ? Math.sin(t * 2.4) * 0.12 : 0) : 0;
      me.av.group.position.set(me.w.pos.x, y + hov, me.w.pos.y);
      if (camMode === 'first' && !flying && !editMode) { // through your own eyes
        const head = new Vector3(me.w.pos.x, y + 1.95 + hov, me.w.pos.y);
        const dir = new Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
        camera.position.copy(head);
        controls.target.copy(head).add(dir.multiplyScalar(3));
        camera.lookAt(controls.target);
      } else if (!flying && !editMode && !(mode === 'store' && pFocus && !me.w.goal && !pFocus.userCam && camMode !== 'first')) { // camera follows you, keeping whatever angle you set with your fingers
        const want = (mode === 'store' && camMode !== 'orbit' ? roomTarget() : camMode === 'orbit' ? new Vector3(me.w.pos.x, y + 1.6, me.w.pos.y) : meTarget(y)).add(new Vector3(0, hov * 0.9, 0));
        // cámara con resorte amortiguado (sigue firme y sin tirones, independiente de los FPS) y un poco adelantada hacia donde caminas
        if (me.w.vel && camMode === 'third') want.add(new Vector3(me.w.vel.x * 0.12, 0, me.w.vel.y * 0.12));
        const d = want.sub(controls.target).multiplyScalar(1 - Math.exp(-dt * 7));
        controls.target.add(d);
        camera.position.add(d);
      }
      if (mode === 'store') { room?.setVisitor?.(me.w.pos.x, me.w.pos.y); productFrame(now, dt, me.w.input.lengthSq() > 0.01); }
      if (mode === 'store' && camMode !== 'first' && !flying && !editMode) {
        // si la cámara queda fuera de las paredes, se acerca a tu personaje por la misma línea (mismo ángulo, sin mirar paredes)
        const lim = ROOM_R - 0.7;
        const bd = room?.bounds; // local rectangular (boutique): paredes reales; si no, el salón redondo clásico
        const outside = (px, pz) => (bd ? Math.abs(px) > bd.hw - 0.45 || Math.abs(pz) > bd.hd - 0.45 : Math.hypot(px, pz) > lim);
        if (outside(camera.position.x, camera.position.z)) {
          const tg = controls.target; const off = camera.position.clone().sub(tg);
          let lo = 0; let hi = 1;
          for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; const px = tg.x + off.x * m; const pz = tg.z + off.z * m; if (outside(px, pz)) hi = m; else lo = m; }
          camera.position.copy(tg).addScaledVector(off, Math.max(lo, 0.25));
          // muy pegada a tu personaje: sube un poco para verlo desde arriba y atrás (nunca menos de 4.5 m)
          const rel = camera.position.clone().sub(tg);
          if (rel.length() < 4.5) { const hd = Math.hypot(rel.x, rel.z); const u = hd > 1e-3 ? new Vector3(rel.x / hd, 0, rel.z / hd) : new Vector3(0, 0, 1); camera.position.copy(tg).addScaledVector(u, hd).add(new Vector3(0, Math.sqrt(Math.max(0, 4.5 * 4.5 - hd * hd)), 0)); }
        }
      }
      // retroceder hacia la entrada: sales de una vez
      const exitZ = room?.bounds ? room.bounds.hd : ROOM_R;
      if (mode === 'store' && !flying && !editMode && Math.abs(me.w.pos.x) < 2.2 && (me.w.pos.y > exitZ - 0.6 || (me.w.pos.y > exitZ - 1.3 && me.w.moving && Math.cos(me.w.facing) > 0.3))) { doorCool = now; exitStore(); }
      // cruzar la puerta de un almacén caminando: entras de inmediato
      const pushing = me.w.input.lengthSq() > 0.01 || Boolean(me.w.goal); // contra la fachada no avanza, pero sí lo intenta
      // salir a la calle por el frente del piso 1 · volver a entrar subiendo la escalera
      if (streets && mode === 'floor' && current === 0 && !outdoor && !flying && lift < 0.1 && pushing && now - doorCool > 1200 && me.w.pos.y > FLOOR_D / 2 - 1.9 && Math.abs(me.w.pos.x) < 4.5) {
        doorCool = now; outdoor = true; me.w.pos.copy(streets.exitPoint(me.w.pos.x)); me.w.goal = null; me.w.vel?.set(0, 0);
        for (const f of floors) f.group.visible = true;
        onModeChange?.('outdoor', null);
      } else if (streets && outdoor && pushing && now - doorCool > 1200 && streets.atStairs(me.w.pos.x, me.w.pos.y)) {
        doorCool = now; outdoor = false; me.w.pos.set(MathUtils.clamp(me.w.pos.x, -4, 4), FLOOR_D / 2 - 2.6); me.w.goal = null; me.w.vel?.set(0, 0);
        layout(current); onModeChange?.('floor', null);
      }
      if (outdoor && streets && streets.blocked === 'ramp' && now - carToast > 3500) { carToast = now; onCarOnly?.(); }
      if (mode === 'floor' && !flying && !editMode && pushing && lift < 1.6 && now - doorCool > 1500 && active) {
        for (const s of active.slots) {
          if (!s.front || !s.store) continue;
          const dir = Math.sign(s.base.z - s.aisle.z) || 1;
          const depth = dir * (me.w.pos.y - s.aisle.z);
          if (Math.abs(me.w.pos.x - s.base.x) < 1.05 && depth > 2.2 && Math.cos(me.w.facing) * dir > 0.35) {
            if (s.front.open === false) { if (now - doorCool > 2500) { doorCool = now; onClosedDoor?.(s.store.id); } break; } // cerrada: la puerta no se abre
            doorCool = now; me.w.goal = null;
            if (onEnterStore) onEnterStore(s.store.id); else { focusStore(s.store.id); onSelectStore?.(s.store.id); }
            break;
          }
        }
      }
      onSelfMove?.({ floorId: me.floor >= 0 ? floors[me.floor]?.data.id : null, storeId: mode === 'store' ? roomStore?.id : null, x: me.w.pos.x, z: me.w.pos.y, a: me.w.facing, moving: me.w.moving, say: mySay, emote: myEmote, style: selfInfo.style });
    }
    me.av.group.visible = mode !== 'tower' && !(camMode === 'first' && !editMode);
    // others
    stepBots(dt, now);
    stories?.step(dt);
    let total = 1;
    const perFloor = {};
    for (const p of people.values()) {
      total++;
      if (p.floorIdx >= 0) { const fid = floors[p.floorIdx]?.data.id; perFloor[fid] = (perFloor[fid] || 0) + 1; }
      const inMyRoom = mode === 'store' && p.storeId && p.storeId === roomStore?.id;
      // los de adentro solo se ven estando adentro: desde afuera (vista del edificio o caminando en la calle) no se dibujan ni se animan
      const onShownFloor = !p.storeId && p.floorIdx >= 0 && p.floorIdx === current && floors[p.floorIdx]?.group.visible && mode === 'floor' && !outdoor; // solo tu piso: los nombres de otros pisos no se cuelan
      p.av.group.visible = Boolean(inMyRoom || onShownFloor);
      if (!p.av.group.visible) { if (p.storeId && !inMyRoom) p.w.goal = null; continue; }
      p.w.step(dt, { constrain: (pt) => world.constrain(pt, p.floorIdx, inMyRoom), avoid: inMyRoom ? undefined : (pt, v) => world.avoid(pt, v, p.floorIdx) });
      if (!inMyRoom) unstick(p, dt);
      p.av.group.position.set(p.w.pos.x, inMyRoom ? ROOM_Y : floors[p.floorIdx].y, p.w.pos.y);
      p.av.group.scale.setScalar(mode === 'tower' ? 1.2 : 1);
      // LOD de personas: lejos de la cámara en un piso no se dibujan (ahorra GPU en teléfonos con mucha gente)
      if (mode === 'floor') p.av.group.visible = Math.hypot(camera.position.x - p.w.pos.x, camera.position.z - p.w.pos.y) < 70;
      else if (!p.av.group.visible) p.av.group.visible = true;
      // otra persona pegada a la cámara o entre la cámara y tu personaje: se oculta (y su nombre) para no taparte
      if (p.av.group.visible && me && mode !== 'tower') {
        const pp = new Vector3(p.w.pos.x, p.av.group.position.y + 1.2, p.w.pos.y);
        const toP = pp.sub(camera.position);
        const toMe = new Vector3(me.w.pos.x, me.av.group.position.y + 1.2, me.w.pos.y).sub(camera.position);
        const dP = toP.length();
        const blocks = dP < 1.8 || (dP < toMe.length() - 0.6 && toP.normalize().dot(toMe.normalize()) > 0.94);
        if (blocks) p.av.group.visible = false;
      }
    }
    if (now - lastCount > 1000) { lastCount = now; onPeople?.({ total, perFloor }); }
    if (controls.enabled) controls.update(dt);
    // bubbles, signs, logos
    if (!reduced) {
      particles.position.y = ((t * 0.8) % 20) - 10;
      M.ring.opacity = 0.42 + 0.22 * Math.sin(t * 2.2);
      if (active) for (const s of active.slots) s.bob = Math.sin(t * 1.6 + s.phase) * 0.18;
    }
    if (active && mode === 'floor') {
      // Nivel de detalle: el detalle de cada tienda (vitrina, letrero cercano) solo se dibuja cerca de la cámara
      const cx = camera.position.x, cz = camera.position.z;
      for (const s of active.slots) {
        if (!s.detail) continue;
        const near = Math.hypot(cx - s.base.x, cz - s.base.z) < 42;
        s.detail.visible = near;
        if (near) s.detail.children[0].quaternion.copy(camera.quaternion);
      }
      // letreros que bajan a la puerta según qué tan cerca camina tu personaje
      for (const s of active.slots) {
        if (!s.front || !s.detail) continue;
        const sp = storefront(s);
        const d = Math.hypot(me.w.pos.x - sp.x, me.w.pos.y - sp.y);
        const want = MathUtils.clamp((16 - d) / (16 - 2.6), 0, 1);
        s.near = (s.near ?? want) + (want - (s.near ?? want)) * Math.min(1, dt * 5);
        s.front.setNear?.(d < 4.2 && lift < 1.6); // puertas automáticas: se abren a unos pasos
        const [disc, tag] = s.detail.children;
        const low = s.near > 0.45;
        if (tag?.material) tag.material.depthTest = low; // ya abajo en la puerta: las cosas y tu avatar lo pueden tapar
        // si el letrero queda entre la cámara y tu personaje, se aclara para no taparte
        s.detail.getWorldPosition(tmpV);
        const toMe = new Vector3(me.w.pos.x, me.av.group.position.y + 1.2, me.w.pos.y).sub(camera.position);
        const toTag = tmpV.clone().sub(camera.position);
        const blocking = toTag.length() < toMe.length() && toTag.normalize().dot(toMe.normalize()) > 0.93;
        const op = blocking ? 0.22 : 1;
        for (const m of [disc?.material, tag?.material]) if (m) { m.transparent = true; m.opacity += (op - m.opacity) * Math.min(1, dt * 8); }
      }
      for (const ar of active.aisles) {
        const d = camera.position.distanceTo(ar.sign.getWorldPosition(tmpV));
        ar.sign.material.opacity = MathUtils.clamp((d - 18) / 10, 0, 1);
      }
      // the store you are standing at
      let best = null;
      let bd = 3.4;
      for (const s of active.slots) {
        if (!s.store) continue;
        const d = Math.hypot(me.w.pos.x - s.base.x, me.w.pos.y - s.base.z);
        if (d < bd) { bd = d; best = s.store.id; }
      }
      if (best !== nearId) { nearId = best; onNearStore?.(best); }
    } else if (nearId) { nearId = null; onNearStore?.(null); }
    archBase?.update(t);
    if (streets && mall.visible) streets.update(dt, t);
    // fachadas: puertas que se abren/cierran y vendedor; horario recalculado cada 30 s; vallas rotan cada 12 s
    if (active && mode === 'floor') { for (const s of active.slots) s.front?.update(t, dt); for (const dc of active.decor || []) dc.obj.update(t, dt); }
    if (now - openCheck > 30000) { openCheck = now; refreshOpen(); }
    if (now - boardTurn > 12000) { boardTurn = now; boards.rotate(); }
    boards.tick(mode === "floor" ? camera : null, t, me ? new Vector3(me.w.pos.x, me.av.group.position.y + 1.1, me.w.pos.y) : null);
    room?.update(t, camera);
    if (mode === 'floor' && !outdoor && !flying && !editMode && camMode !== 'first') cameraArm(dt); else { armHit = false; armLen = null; }
    if (mode !== 'tower' && !flying) cameraFade(now);
    else if (fadeOn.size) clearFade();
    writeMatrices(t);
    renderer.render(scene, camera);
    loop();
  }


  // ---------- la cámara atraviesa o queda detrás de algo: eso se vuelve transparente (los productos siempre se ven) ----------
  const fadeOn = new Map(); // mesh -> { orig, clone, k }
  let fadeList = [];
  let fadeRoot = null;
  let fadeBuilt = 0;
  let fadeCheck = 0;
  const fadeRay = new Raycaster();
  const fadeSphere = new Sphere();
  const isProduct = (o) => { for (let n = o; n; n = n.parent) if (n.userData?.productId || n.userData?.product) return true; return false; };
  // brazo de la cámara: si un local, un local en renta o una decoración queda entre tu personaje y la cámara,
  // la cámara se acerca hasta ese punto (sin atravesarlo) y luego vuelve suave a la distancia que tenías
  const camRay = new Raycaster();
  let armLen = null; let armHit = false;
  function cameraArm(dt) {
    const f = floors[current];
    if (!f?.camBlock?.length) { armHit = false; armLen = null; return; }
    const tg = controls.target; const off = camera.position.clone().sub(tg); const cur = off.length(); if (cur < 0.8) return;
    const dir = off.divideScalar(cur);
    if (armLen == null || !armHit) armLen = cur;
    camRay.set(tg, dir); camRay.near = 0.3; camRay.far = armLen;
    const h = camRay.intersectObjects(f.camBlock, false)[0];
    if (h && h.distance < armLen) {
      const want = Math.max(2.2, h.distance - 0.4);
      // se acerca rápido pero SIN salto (antes saltaba de golpe en cada paso junto a los locales: «brinco» de toda la imagen)
      const next = want < cur ? cur + (want - cur) * Math.min(1, dt * 12) : cur + (want - cur) * Math.min(1, dt * 4);
      camera.position.copy(tg).addScaledVector(dir, next);
      armHit = true;
    } else if (armHit) {
      const nl = cur + (armLen - cur) * Math.min(1, dt * 3.5);
      camera.position.copy(tg).addScaledVector(dir, nl);
      if (Math.abs(armLen - nl) < 0.05) armHit = false;
    }
  }
  function buildFadeList(root) {
    fadeList = [];
    root?.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      // nada invisible, ni vidrios / zonas táctiles que ya son transparentes (cambiarlos solo produce parpadeo)
      if (mats.some((m) => !m || m.visible === false || m.colorWrite === false || (m.transparent && m.opacity < 0.6))) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      if (o.geometry.boundingSphere.radius > 22) return; // el piso y las losas no se desvanecen
      if (isProduct(o) || o.userData?.board || o.parent?.userData?.float) return; // los cuadros se aclaran solos (adBoards)
      fadeList.push(o);
    });
  }
  const fadeClones = new WeakMap(); // un clon por malla, reutilizado (sin crear/destruir materiales a cada rato)
  function setFade(o, on, now) {
    let f = fadeOn.get(o);
    if (on) {
      if (!f) {
        let clone = fadeClones.get(o);
        if (!clone) {
          const mk = (m) => { const c = m.clone(); c.transparent = true; c.depthWrite = false; c.userData.baseOpacity = m.opacity ?? 1; return c; };
          clone = Array.isArray(o.material) ? o.material.map(mk) : mk(o.material);
          fadeClones.set(o, clone);
        }
        f = { orig: o.material, clone, k: 1 };
        o.material = clone;
        fadeOn.set(o, f);
      }
      f.want = 0.25; f.until = now + 750; // se queda transparente un rato aunque el rayo lo roce de forma intermitente
    } else if (f && now > f.until) f.want = 1;
  }
  function stepFade(dt) {
    for (const [o, f] of fadeOn) {
      f.k += (f.want - f.k) * Math.min(1, dt * 6);
      const list = Array.isArray(f.clone) ? f.clone : [f.clone];
      for (const c of list) c.opacity = c.userData.baseOpacity * f.k;
      if (f.want === 1 && f.k > 0.985) { o.material = f.orig; fadeOn.delete(o); }
    }
  }
  function clearFade() { for (const [o, f] of fadeOn) o.material = f.orig; fadeOn.clear(); fadeRoot = null; }
  let fadeLast = performance.now();
  const fadeOffsets = [[0, 1.3, 0], [0, 0.4, 0], [0.35, 0.9, 0], [-0.35, 0.9, 0], [0, 2.1, 0]];
  if (typeof window !== 'undefined' && process.env.REACT_APP_DEMO) window.__bmlFly = () => ({ W: FLOOR_W, D: FLOOR_D, outdoor, npc: [...people.values()].map((p) => [p.floorIdx, +p.w.pos.x.toFixed(1), +p.w.pos.y.toFixed(1), +p.w.facing.toFixed(2), p.av.group.visible ? 1 : 0]), loose: looseBuilt.map((b) => b.pickables.length), lift, current, x: me?.w.pos.x, z: me?.w.pos.y, mode, floating, outsideShown, ui: uiLift, key: keyLift, a: me?.w.facing });
  if (typeof window !== 'undefined' && process.env.REACT_APP_DEMO) window.__bmlFade = () => ({ on: fadeOn.size, list: fadeList.length, names: [...fadeOn.keys()].map((o) => o.parent?.userData?.board ? 'board' : o.type) });
  if (typeof window !== 'undefined' && process.env.REACT_APP_DEMO) window.__bmlGo = (x, z, f = 0) => { if (!me) return; me.w.pos.set(x, z); me.w.goal = null; me.w.facing = f; applyCam(); loop(); };
  if (typeof window !== 'undefined' && process.env.REACT_APP_DEMO) window.__bmlAisles = () => (floors[current]?.aisles || []).map((a) => ({ z: a.z, slots: a.slots.map((sl) => [+sl.base.x.toFixed(1), +sl.base.z.toFixed(1), sl.store ? sl.store.id : null]) }));
  if (typeof window !== 'undefined' && process.env.REACT_APP_DEMO) window.__bmlWalk = (x, z) => { if (me) { me.w.goal = new Vector2(x, z); loop(); } };
  function cameraFade(now) {
    const dt = Math.min(0.05, (now - fadeLast) / 1000); fadeLast = now;
    const root = mode === 'store' ? room?.group : floors[current]?.group;
    if (root !== fadeRoot || now - fadeBuilt > 4000) { if (root !== fadeRoot) clearFade(); fadeRoot = root; fadeBuilt = now; buildFadeList(root); }
    if (now - fadeCheck > 80 && me && fadeList.length) {
      fadeCheck = now;
      const hit = new Set();
      // varios rayos de la cámara al avatar (cabeza, pecho, pies, lados): lo que tape a tu personaje se aclara
      for (const [ox, oy, oz] of fadeOffsets) {
        const to = new Vector3(me.w.pos.x + ox, me.av.group.position.y + oy, me.w.pos.y + oz);
        const dir = to.sub(camera.position);
        const dist = dir.length();
        if (dist < 0.5) continue;
        fadeRay.set(camera.position, dir.normalize());
        fadeRay.far = dist - 0.35;
        for (const h of fadeRay.intersectObjects(fadeList, false)) hit.add(h.object);
      }
      // la cámara metida dentro de algo pequeño
      for (const o of fadeList) {
        if (o.geometry.boundingSphere.radius > 2.5) continue;
        fadeSphere.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld);
        if (fadeSphere.distanceToPoint(camera.position) < 0.4) hit.add(o);
      }
      for (const o of hit) { let shown = true; for (let n = o; n; n = n.parent) if (n.visible === false) { shown = false; break; } if (shown) setFade(o, true, now); }
      for (const o of fadeOn.keys()) if (!hit.has(o)) setFade(o, false, now);
    }
    stepFade(dt);
  }
  // ---------- frente al producto: al acercarte (o al tocarlo de lejos / su vitrina) el avatar se acomoda enfrente y la cámara lo encuadra ----------
  let pFocus = null; // { id, pos: Vector3, stand: Vector2, userCam }
  let pAuto = 0;
  let pStill = 0;
  let pDone = null;
  let pArmed = false;
  function productSpots() {
    const out = new Map();
    for (const o of room?.pickables || []) {
      const id = o.userData?.productId;
      if (!id || out.has(id) || o.visible === false) continue;
      out.set(id, o.getWorldPosition(new Vector3()));
    }
    return out;
  }
  function focusProduct(id, why) {
    if (mode !== 'store' || editMode) return;
    const pos = productSpots().get(id);
    if (!pos) return;
    let dir = why === 'near' ? new Vector2(me.w.pos.x - pos.x, me.w.pos.y - pos.z) : new Vector2(-pos.x, -pos.z); // de cerca: por donde vienes · de lejos: hacia el centro
    if (dir.lengthSq() < 0.01) dir = new Vector2(me.w.pos.x - pos.x, me.w.pos.y - pos.z);
    if (dir.lengthSq() < 0.01) dir.set(0, 1);
    dir.normalize();
    const stand = new Vector2(pos.x, pos.z).addScaledVector(dir, 1.75);
    world.constrain(stand);
    pFocus = { id, pos, stand, dir, userCam: why !== 'tap' }; // la cámara solo se acomoda si tocaste el producto
    me.w.goal = stand;
    me.w.arrived = () => {
      if (pFocus?.id !== id) return;
      me.w.facing = Math.atan2(pos.x - me.w.pos.x, pos.z - me.w.pos.y);
      if (camMode === 'first') { yaw = me.w.facing; pitch = MathUtils.clamp(Math.atan2(pos.y - (ROOM_Y + 1.95), 1.75), -0.6, 0.3); }
    };
    loop();
  }
  function productFrame(now, dt, moving) {
    if (mode !== 'store' || editMode || flying) { pFocus = null; return; }
    if (pFocus && Math.hypot(me.w.pos.x - pFocus.pos.x, me.w.pos.y - pFocus.pos.z) > 3.6) pFocus = null; // te alejaste: se suelta
    // al detenerte un momento mirando un producto cercano, te acomodas frente a él (una vez por producto)
    // solo una vez por cada vez que TÚ te mueves (nunca salta solo de un producto a otro)
    if (moving) { pStill = now; pArmed = true; if (pDone && Math.hypot(me.w.pos.x - pDone.x, me.w.pos.y - pDone.z) > 2.5) pDone = null; }
    else if (me.w.goal) pStill = now;
    else if (pArmed && now - pStill > 900 && now - pAuto > 400) {
      pArmed = false;
      pAuto = now;
      let best = null; let bd = 1.8;
      for (const [pid, pos] of productSpots()) {
        const dx = pos.x - me.w.pos.x; const dz = pos.z - me.w.pos.y; const d = Math.hypot(dx, dz);
        const ahead = (Math.sin(me.w.facing) * dx + Math.cos(me.w.facing) * dz) / Math.max(d, 1e-3);
        if (d < bd && ahead > 0.5) { bd = d; best = pid; }
      }
      if (best && best !== pFocus?.id && pDone?.id !== best) { focusProduct(best, 'near'); const p = productSpots().get(best); pDone = { id: best, x: p.x, z: p.z }; }
    }
    // encuadre: detrás del avatar mirando al producto (si no moviste la cámara tú)
    if (pFocus && !me.w.goal && !pFocus.userCam && camMode !== 'first') {
      const back = new Vector3(pFocus.dir.x, 0, pFocus.dir.y);
      const wantCam = new Vector3(pFocus.stand.x, pFocus.pos.y + 1.15, pFocus.stand.y).addScaledVector(back, 2.6);
      const k = Math.min(1, dt * 3);
      camera.position.lerp(wantCam, k);
      controls.target.lerp(pFocus.pos, k);
    }
  }
  let storeLabels = {};
  function plaqueLabels() { return { open: storeLabels.open || 'OPEN', closed: storeLabels.closed || 'CLOSED', h24: storeLabels.h24 || '24 H' }; }
  /** Plano del piso para el mapa desplegable (coordenadas del piso, en metros). */
  function getFloorPlan(i = current) {
    const f = floors[i];
    if (!f) return null;
    return {
      index: i, id: f.data.id, color: f.data.color, w: FLOOR_W, d: FLOOR_D,
      aisles: f.aisles.map((a) => ({ id: a.data.id, code: a.data.code, label: a.data.label, name: a.data.name, z: a.z })),
      stores: f.slots.filter((x) => x.store).map((x) => ({ id: x.store.id, name: x.store.name, x: x.base.x, z: x.front ? x.front.group.position.z : x.base.z, side: Math.sign(x.base.z - x.aisle.z) || 1, open: x.front ? x.front.open : true, h24: is24h(x.store) })),
      boards: boards.boards.filter((b) => b.floorIdx === i).map((b) => ({ x: b.group.position.x, z: b.group.position.z, place: b.place })),
    };
  }
  /** Llegar ya: te deja frente a la entrada de la tienda (cambia de piso si hace falta). */
  async function teleportTo(id) {
    const s = byStore.get(id);
    if (!s) return;
    const i = floors.indexOf(s.floor);
    if (mode === 'store') await exitStore();
    if (mode !== 'floor' || i !== current) { await enterFloor(i, { storeId: id }); return; }
    curAisle = s.aisle;
    onFloorChange?.(current, s.aisle.data.id);
    me.w.pos.copy(storefront(s));
    me.w.goal = null;
    me.w.facing = s.base.z > s.aisle.z ? 0 : Math.PI;
    if (camMode === 'first') yaw = me.w.facing;
    select(id);
    const target = meTarget(floors[current].y);
    await fly(target.clone().add(FOLLOW()), target, 650);
  }
  return {
    setData(d) { lastData = d; setData(d); loop(); },
    showTower: () => { if (mode === 'store') { closeRoom(); mall.visible = true; onModeChange?.('floor', null); } showTower(true); },
    enterFloor, setAisle, walk, zoom, focusStore, select, setHighlight, setTheme,
    enterStore, exitStore, setMove, setPeople, startDemoCrowd, greet, setCamMode, setEditMode, edit: editApi,
    getFloorPlan, teleportTo,
    /** GPS: camina hasta un punto del piso actual (coordenadas del plano) o hasta la puerta de una tienda. */
    walkTo(x, z) {
      if (mode !== 'floor') return false;
      const p = new Vector2(MathUtils.clamp(x, -FLOOR_W / 2 + 1.5, FLOOR_W / 2 - 1.5), MathUtils.clamp(z, -FLOOR_D / 2 + 1.5, FLOOR_D / 2 - 1.5));
      me.w.goal = p; loop(); return true;
    },
    walkToStore(id) {
      const s = byStore.get(id);
      if (!s || mode !== 'floor' || floors.indexOf(s.floor) !== current) return false;
      curAisle = s.aisle; me.w.goal = storefront(s); loop(); return true;
    },
    get goal() { return me?.w.goal ? { x: me.w.goal.x, z: me.w.goal.y } : null; },
    setSpeed(k) { speedK = [1, 2, 3].includes(Number(k)) ? Number(k) : 1; keyLift = 0; uiLift = 0; applySpeed(); },
    setFloat(on) { floating = Boolean(on); keyLift = 0; uiLift = 0; applySpeed(); loop(); },
    /** Volar: +1 sube, −1 baja, 0 se mantiene (botones ▲ ▼ mientras flotas). */
    setLift(v) { uiLift = MathUtils.clamp(Number(v) || 0, -1, 1); uiLiftAt = performance.now(); loop(); },
    get lift() { return lift; },
    get speed() { return speedK; },
    get floating() { return floating; },
    /** Publicidad activa de B-Promotion para vallas y cuadros: [{ id, title, image|video, placements, action, cta, priceLabel }] */
    setRentLabels(l = {}) { rentLabels = l; if (l.inaugurate) inaugText = l.inaugurate; },
    inaugurate(storeId, ms = INAUGURATION_MS) { const sl = byStore.get(storeId); sl?.front?.celebrate(Date.now() + ms, inaugLabel()); loop(); },
    setLoose(list, labels = {}) { loosePool = { list: Array.isArray(list) ? list : [], labels }; buildLoose(); loop(); },
    setAds(list) { boardPool = { ...boardPool, ads: Array.isArray(list) ? list.map((a) => ({ ...a, kind: 'ad' })) : [] }; boards.setPool(boardPool); loop(); },
    /** Productos que viste o guardaste (recordatorios en los cuadros cuando no hay publicidad). */
    setReminders(list) { boardPool = { ...boardPool, reminders: Array.isArray(list) ? list.map((r) => ({ ...r, kind: 'product' })) : [] }; boards.setPool(boardPool); loop(); },
    say(text) { const t = String(text || '').trim().slice(0, 90); if (!t) return; me.av.say(t); mySay = { text: t, t: Date.now() }; onChat?.({ id: 'me', name: '', text: t, me: true }); loop(); },
    emote(k) { me.av.emote(k); myEmote = { k, t: Date.now() }; loop(); },
    get camMode() { return camMode; },
    get editing() { return editMode; },
    getLayout: () => room?.getLayout() ?? null,
    setSelf(info) {
      selfInfo = { ...selfInfo, ...info, style: cleanStyle({ ...selfInfo.style, ...(info.style || {}) }) };
      const keep = me ? { pos: me.w.pos.clone(), floor: me.floor, facing: me.w.facing } : null;
      makeMe();
      if (keep) { me.w.pos.copy(keep.pos); me.floor = keep.floor; me.w.facing = keep.facing; }
      loop();
    },
    setLabels(l) { storeLabels = l; boards.setLabels(l.boards || {}); },
    /** Resalta (o quita el resalte de) un producto en las repisas de la tienda abierta. */
    highlightProduct(pid) { if (mode === 'store' && room && !editMode) { room.highlightProduct ? room.highlightProduct(pid) : room.select(null); loop(); } },
    reset: () => (mode === 'tower' ? showTower(true) : mode === 'store' ? (() => { const target = roomTarget(); return fly(target.clone().add(ROOM_CAM()), target, 600); })() : (() => { const target = meTarget(floors[current].y); return fly(target.clone().add(FOLLOW()), target, 600); })()),
    get mode() { return mode; },
    get floorIndex() { return current; },
    get renderer() { return renderer; },
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      window.removeEventListener('keydown', rotKeys);
      window.removeEventListener('blur', clearKeys);
      window.removeEventListener('pointerup', releaseLift);
      window.removeEventListener('pointercancel', releaseLift);
      document.removeEventListener('visibilitychange', clearKeys);
      controls.dispose();
      boards.dispose();
      closeRoom();
      for (const id of [...people.keys()]) removePerson(id);
      me.av.dispose();
      clear();
      [sphereGeo, ringGeo, discGeo, laneGeo, edgeGeo, pg].forEach((g) => g.dispose());
      envTex.dispose();
      pmrem.dispose();
      arch?.dispose();
      Object.values(M).forEach((m) => m.dispose());
      [plus, dot].forEach((x) => x.dispose());
      particles.material.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
