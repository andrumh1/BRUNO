// The inside of a store, decorated by its owner. A round room with the store's logo
// and name on the back wall; products shown on the fixture the owner picks (pedestal,
// shelf, table or rack); walls, floor and decor (plants, lamps, benches, rugs, neon
// sign) chosen by the owner. The layout is plain JSON, saved per store.
import {
  AdditiveBlending, BackSide, BoxGeometry, CanvasTexture, CircleGeometry, Color, ConeGeometry, CylinderGeometry,
  DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, NormalBlending, PlaneGeometry, RepeatWrapping,
  RingGeometry, ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, TorusGeometry,
} from 'three';

const FONT = 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
export const ROOM_R = 11.5;
export const DISPLAYS = ['pedestal', 'shelf', 'table', 'rack'];
export const WALLS = ['bubble', 'glass', 'color', 'brick', 'wood'];
export const FLOORS = ['graphite', 'cream', 'wood', 'checker'];
export const DECOR = ['plant', 'lamp', 'bench', 'rug', 'neon'];
export const WALL_COLORS = ['#FF7000', '#333333', '#F5E8D5', '#FFFFFF', '#3B82F6', '#22A06B', '#EC4899', '#8B5CF6'];

function tex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
const cover = (x, img, X, Y, w, h) => {
  const s = Math.max(w / img.width, h / img.height);
  x.drawImage(img, X + (w - img.width * s) / 2, Y + (h - img.height * s) / 2, img.width * s, img.height * s);
};
const priceText = (p) => {
  if (!Number.isFinite(p.price)) return '';
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: p.currency || 'USD' }).format(p.price); } catch { return `${p.price}`; }
};

/** The default layout: products on an arc of pedestals, bubble walls. */
export function defaultLayout(products) {
  const list = products.slice(0, 12);
  return {
    v: 1,
    walls: { type: 'bubble', color: '#FF7000' },
    floor: 'graphite',
    items: list.map((p, i) => {
      const a = list.length === 1 ? 0 : (-70 + (140 * i) / (list.length - 1)) * (Math.PI / 180);
      const x = Math.sin(a) * 7.8;
      const z = -Math.cos(a) * 7.8 + 0.5;
      return { id: `p:${p.id}`, kind: 'product', pid: p.id, x: +x.toFixed(2), z: +z.toFixed(2), r: +Math.atan2(-x, -z + 0.5).toFixed(2), display: 'pedestal' };
    }),
  };
}

/** Make sure a saved layout still matches the store's products (and is sane). */
export function fixLayout(layout, products) {
  const base = layout && Array.isArray(layout.items) ? layout : defaultLayout(products);
  const ids = new Set(products.map((p) => String(p.id)));
  const num = (v, d = 0) => (Number.isFinite(+v) ? Math.max(-ROOM_R, Math.min(ROOM_R, +v)) : d);
  const items = base.items
    .filter((it) => (it.kind === 'product' ? ids.has(String(it.pid)) : DECOR.includes(it.kind)))
    .map((it) => ({ ...it, x: num(it.x), z: num(it.z), r: Number.isFinite(+it.r) ? +it.r : 0, display: DISPLAYS.includes(it.display) ? it.display : 'pedestal' }));
  const placed = new Set(items.filter((i) => i.kind === 'product').map((i) => String(i.pid)));
  const missing = products.filter((p) => !placed.has(String(p.id)));
  if (missing.length) {
    const extra = defaultLayout(missing).items.map((it, i) => ({ ...it, z: it.z + 2.5 + (i % 2) }));
    items.push(...extra);
  }
  return {
    v: 1,
    walls: { type: WALLS.includes(base.walls?.type) ? base.walls.type : 'bubble', color: /^#[0-9a-f]{6}$/i.test(base.walls?.color || '') ? base.walls.color : '#FF7000' },
    floor: FLOORS.includes(base.floor) ? base.floor : 'graphite',
    items: items.slice(0, 40),
  };
}

function domeMaterial(blending, color) {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, side: BackSide, blending,
    uniforms: { uColor: { value: new Color(color) } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
    fragmentShader: 'uniform vec3 uColor; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0-abs(dot(vN,vV)),2.5); vec3 c = mix(uColor, vec3(0.55,0.92,1.0), f*0.5); gl_FragColor = vec4(c, f*0.55+0.03); }',
  });
}

export function buildStoreRoom(store, products, { theme = 'dark', color = '#FF7000', labels = {}, logoTex, layout: layoutIn }) {
  const dark = theme !== 'light';
  const blending = dark ? AdditiveBlending : NormalBlending;
  const room = new Group();
  const owned = [];
  const own = (o) => { owned.push(o); return o; };
  const byPid = new Map(products.map((p) => [String(p.id), p]));
  let layout = fixLayout(layoutIn, products);

  // ---------- floor ----------
  const floorMat = own(new MeshStandardMaterial({ roughness: 0.45, metalness: 0.05 }));
  const floor = new Mesh(own(new CircleGeometry(13, 64).rotateX(-Math.PI / 2)), floorMat);
  floor.userData = { floor: true };
  const edge = new Mesh(own(new RingGeometry(12.75, 13.1, 96).rotateX(-Math.PI / 2)), own(new MeshBasicMaterial({ color: '#FF7000', side: DoubleSide })));
  edge.position.y = 0.02;
  room.add(floor, edge);
  function applyFloor() {
    floorMat.map?.dispose();
    floorMat.map = null;
    floorMat.color.set('#ffffff');
    const f = layout.floor;
    if (f === 'graphite') floorMat.color.set(dark ? '#262626' : '#3a3a3a');
    else if (f === 'cream') floorMat.color.set('#F5E8D5');
    else if (f === 'wood') floorMat.map = own(tex(256, 256, (x) => {
      for (let i = 0; i < 8; i++) { x.fillStyle = ['#a0703f', '#94653a', '#aa7a48', '#8d5f35'][i % 4]; x.fillRect(0, i * 32, 256, 32); x.fillStyle = 'rgba(0,0,0,.12)'; x.fillRect(0, i * 32 + 31, 256, 1); x.fillRect((i * 97) % 256, i * 32, 1, 32); }
    }, [6, 6]));
    else if (f === 'checker') floorMat.map = own(tex(128, 128, (x) => {
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#333333' : '#F5E8D5'; x.fillRect(i * 32, j * 32, 32, 32); }
    }, [8, 8]));
    floorMat.needsUpdate = true;
  }

  // ---------- walls ----------
  const walls = new Group();
  room.add(walls);
  function applyWalls() {
    walls.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.map?.dispose(); o.material.dispose(); } });
    walls.clear();
    const w = layout.walls;
    if (w.type === 'bubble') {
      walls.add(new Mesh(new SphereGeometry(14, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2), domeMaterial(blending, '#FF8A2B')));
      return;
    }
    let mat;
    if (w.type === 'glass') mat = new MeshStandardMaterial({ color: '#BFE7F2', transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.3, side: DoubleSide, depthWrite: false });
    else if (w.type === 'color') mat = new MeshStandardMaterial({ color: w.color, roughness: 0.8, side: BackSide });
    else if (w.type === 'brick') mat = new MeshStandardMaterial({ side: BackSide, roughness: 0.9, map: tex(256, 128, (x) => {
      x.fillStyle = '#d9cbb8'; x.fillRect(0, 0, 256, 128);
      for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) { x.fillStyle = ['#b5532c', '#a84a26', '#bf5c33'][(r + c) % 3]; x.fillRect(c * 52 + (r % 2 ? 26 : 0) - 26 + 3, r * 32 + 3, 46, 26); }
    }, [10, 2]) });
    else mat = new MeshStandardMaterial({ side: BackSide, roughness: 0.7, map: tex(256, 256, (x) => {
      for (let i = 0; i < 8; i++) { x.fillStyle = ['#a0703f', '#94653a', '#aa7a48', '#8d5f35'][i % 4]; x.fillRect(i * 32, 0, 32, 256); x.fillStyle = 'rgba(0,0,0,.15)'; x.fillRect(i * 32 + 31, 0, 1, 256); }
    }, [12, 1]) });
    const cyl = new Mesh(new CylinderGeometry(13.1, 13.1, 8, 64, 1, true), mat);
    cyl.position.y = 4;
    // an opening at the entrance
    walls.add(cyl);
    const trim = new Mesh(new TorusGeometry(13.1, 0.08, 6, 96).rotateX(Math.PI / 2), new MeshBasicMaterial({ color: '#FF7000' }));
    trim.position.y = 8;
    walls.add(trim);
  }

  // ---------- back wall: logo + name ----------
  const logo = new Mesh(own(new CircleGeometry(2.4, 48)), own(new MeshBasicMaterial({ map: logoTex, transparent: true })));
  logo.position.set(0, 4.3, -10.2);
  const halo = new Mesh(own(new RingGeometry(2.5, 2.9, 64)), own(new MeshBasicMaterial({ color: '#FF8A2B', transparent: true, opacity: 0.8, blending, depthWrite: false })));
  halo.position.copy(logo.position);
  const nameT = own(tex(1024, 200, (x, w, h) => {
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = `900 96px ${FONT}`;
    x.shadowColor = 'rgba(255,112,0,.9)'; x.shadowBlur = 30;
    x.fillStyle = dark ? '#FFFFFF' : '#333333';
    x.fillText(store.name, w / 2, h / 2, w - 40);
  }));
  const sign = new Sprite(own(new SpriteMaterial({ map: nameT, transparent: true, depthWrite: false })));
  sign.scale.set(11, 2.15, 1);
  sign.position.set(0, 7.3, -10.2);
  room.add(logo, halo, sign);

  // ---------- shared fixture parts ----------
  const M = {
    glass: own(new MeshStandardMaterial({ color: dark ? '#3a3a3a' : '#FFFFFF', transparent: true, opacity: 0.78, roughness: 0.2, metalness: 0.2 })),
    orange: own(new MeshBasicMaterial({ color: '#FF7000', side: DoubleSide })),
    wood: own(new MeshStandardMaterial({ color: '#9a6b3c', roughness: 0.7 })),
    metal: own(new MeshStandardMaterial({ color: '#8a8a8a', roughness: 0.35, metalness: 0.7 })),
    graphite: own(new MeshStandardMaterial({ color: '#333333', roughness: 0.6 })),
    leaf: own(new MeshStandardMaterial({ color: '#2f9e5b', roughness: 0.8 })),
    pot: own(new MeshStandardMaterial({ color: '#F5E8D5', roughness: 0.6 })),
    glow: own(new MeshBasicMaterial({ color: '#FFD2A6' })),
    stock: own(new MeshStandardMaterial({ color: '#FF8A2B', roughness: 0.6 })),
  };
  const GEO = {
    ped: own(new CylinderGeometry(0.75, 0.9, 1.1, 28)),
    pedTop: own(new RingGeometry(0.62, 0.78, 32).rotateX(-Math.PI / 2)),
    card: own(new PlaneGeometry(2.1, 2.1)),
    board: own(new BoxGeometry(2.6, 0.08, 0.7)),
    side: own(new BoxGeometry(0.08, 3, 0.7)),
    back: own(new BoxGeometry(2.6, 3, 0.05)),
    box: own(new BoxGeometry(0.4, 0.35, 0.35)),
    tableTop: own(new BoxGeometry(2.6, 0.12, 1.5)),
    leg: own(new CylinderGeometry(0.06, 0.06, 1, 8)),
    pole: own(new CylinderGeometry(0.05, 0.05, 2.9, 8)),
    bar: own(new CylinderGeometry(0.04, 0.04, 2.4, 8).rotateZ(Math.PI / 2)),
    hanger: own(new CylinderGeometry(0.012, 0.012, 0.5, 4)),
    sel: own(new RingGeometry(1.5, 1.7, 40).rotateX(-Math.PI / 2)),
  };

  const cardTex = new Map();
  function productTexture(p) {
    if (cardTex.has(p.id)) return cardTex.get(p.id);
    const t = own(tex(256, 256, (c) => {
      c.fillStyle = '#FFFFFF'; c.beginPath(); c.roundRect(0, 0, 256, 256, 36); c.fill();
      c.fillStyle = '#F5E8D5'; c.beginPath(); c.roundRect(14, 14, 228, 228, 26); c.fill();
      c.fillStyle = '#FF7000'; c.font = `800 120px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText((p.title || '?')[0].toUpperCase(), 128, 134);
    }));
    if (p.image) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const c = t.image.getContext('2d');
        c.save(); c.beginPath(); c.roundRect(14, 14, 228, 228, 26); c.clip(); c.fillStyle = '#fff'; c.fillRect(14, 14, 228, 228); cover(c, img, 14, 14, 228, 228); c.restore();
        t.needsUpdate = true;
      };
      img.src = p.image;
    }
    cardTex.set(p.id, t);
    return t;
  }
  function tagSprite(p) {
    const price = priceText(p);
    const t = own(tex(512, 150, (c, w, h) => {
      c.fillStyle = dark ? 'rgba(40,40,40,.9)' : 'rgba(255,255,255,.95)';
      c.beginPath(); c.roundRect(10, 10, w - 20, h - 20, 34); c.fill();
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = dark ? '#fff' : '#333'; c.font = `700 40px ${FONT}`;
      c.fillText(p.title || '', w / 2, price ? 56 : h / 2, w - 60);
      if (price) { c.fillStyle = '#FF7000'; c.font = `900 44px ${FONT}`; c.fillText(price, w / 2, 104, w - 60); }
    }));
    const s = new Sprite(own(new SpriteMaterial({ map: t, transparent: true, depthWrite: false })));
    s.scale.set(3.2, 0.94, 1);
    return s;
  }

  // ---------- items ----------
  const itemsGroup = new Group();
  room.add(itemsGroup);
  const itemObjs = new Map(); // id -> { group, data, card?, billboard }
  let pickables = [];
  const sel = new Mesh(GEO.sel, own(new MeshBasicMaterial({ color: '#FFB27A', transparent: true, opacity: 0.95, side: DoubleSide })));
  sel.visible = false;
  sel.position.y = 0.05;
  room.add(sel);

  function buildItem(it) {
    const g = new Group();
    g.position.set(it.x, 0, it.z);
    g.rotation.y = it.r || 0;
    const mark = (o) => { o.userData.itemId = it.id; if (it.kind === 'product') o.userData.productId = it.pid; pickables.push(o); return o; };
    let card = null;
    let billboard = false;
    if (it.kind === 'product') {
      const p = byPid.get(String(it.pid));
      card = mark(new Mesh(GEO.card, own(new MeshBasicMaterial({ map: productTexture(p), transparent: true, side: DoubleSide }))));
      const tag = mark(tagSprite(p));
      if (it.display === 'pedestal') {
        g.add(mark(new Mesh(GEO.ped, M.glass)).translateY(0.55), new Mesh(GEO.pedTop, M.orange).translateY(1.12));
        card.position.y = 2.7;
        tag.position.y = 4.35;
        billboard = true;
      } else if (it.display === 'shelf') {
        const s1 = mark(new Mesh(GEO.side, M.wood)); s1.position.set(-1.26, 1.5, 0);
        const s2 = mark(new Mesh(GEO.side, M.wood)); s2.position.set(1.26, 1.5, 0);
        const bk = mark(new Mesh(GEO.back, M.wood)); bk.position.set(0, 1.5, -0.33);
        g.add(s1, s2, bk);
        for (const y of [0.1, 1.05, 2.0, 2.95]) { const b = new Mesh(GEO.board, M.wood); b.position.y = y; g.add(b); }
        for (let k = 0; k < 5; k++) { const bx = new Mesh(GEO.box, M.stock); bx.position.set(-0.9 + k * 0.45, 0.32, 0.05); g.add(bx); }
        for (let k = 0; k < 3; k++) { const bx = new Mesh(GEO.box, M.stock); bx.position.set(0.3 + k * 0.42, 2.22, 0.05); g.add(bx); }
        card.scale.setScalar(0.62);
        card.position.set(-0.55, 1.75, 0.2);
        tag.position.y = 3.75;
      } else if (it.display === 'table') {
        const top = mark(new Mesh(GEO.tableTop, M.wood)); top.position.y = 1.0;
        g.add(top);
        for (const [x, z] of [[-1.15, -0.6], [1.15, -0.6], [-1.15, 0.6], [1.15, 0.6]]) { const l = new Mesh(GEO.leg, M.graphite); l.position.set(x, 0.5, z); g.add(l); }
        card.scale.setScalar(0.7);
        card.position.set(0, 1.85, -0.1);
        card.rotation.x = -0.25;
        tag.position.y = 3.2;
      } else { // rack
        const p1 = mark(new Mesh(GEO.pole, M.metal)); p1.position.set(-1.2, 1.45, 0);
        const p2 = mark(new Mesh(GEO.pole, M.metal)); p2.position.set(1.2, 1.45, 0);
        const bar = new Mesh(GEO.bar, M.metal); bar.position.y = 2.85;
        const h = new Mesh(GEO.hanger, M.metal); h.position.set(0, 2.62, 0);
        g.add(p1, p2, bar, h);
        card.scale.setScalar(0.85);
        card.position.set(0, 1.5, 0);
        tag.position.y = 3.55;
      }
      g.add(card, tag);
    } else if (it.kind === 'plant') {
      const pot = mark(new Mesh(GEO.ped, M.pot)); pot.scale.set(0.55, 0.7, 0.55); pot.position.y = 0.38;
      const l1 = mark(new Mesh(own(new ConeGeometry(0.75, 1.6, 10)), M.leaf)); l1.position.y = 1.55;
      const l2 = mark(new Mesh(own(new SphereGeometry(0.6, 12, 10)), M.leaf)); l2.position.set(0.25, 1.25, 0.2);
      g.add(pot, l1, l2);
    } else if (it.kind === 'lamp') {
      const pole = mark(new Mesh(GEO.pole, M.graphite)); pole.position.y = 1.45;
      const bulb = mark(new Mesh(own(new SphereGeometry(0.42, 16, 12)), M.glow)); bulb.position.y = 3.05;
      const ring = new Mesh(own(new RingGeometry(0.5, 0.75, 24).rotateX(-Math.PI / 2)), own(new MeshBasicMaterial({ color: '#FFB27A', transparent: true, opacity: 0.5, blending, depthWrite: false })));
      ring.position.y = 0.05;
      g.add(pole, bulb, ring);
    } else if (it.kind === 'bench') {
      const seat = mark(new Mesh(GEO.tableTop, M.wood)); seat.scale.set(1, 1, 0.45); seat.position.y = 0.55;
      for (const x of [-1.1, 1.1]) { const l = new Mesh(GEO.leg, M.graphite); l.scale.y = 0.55; l.position.set(x, 0.27, 0); g.add(l); }
      g.add(seat);
    } else if (it.kind === 'rug') {
      const rug = mark(new Mesh(own(new CircleGeometry(2.4, 40).rotateX(-Math.PI / 2)), own(new MeshStandardMaterial({ roughness: 1, map: own(tex(256, 256, (x) => {
        for (let r = 6; r > 0; r--) { x.fillStyle = r % 2 ? '#FF7000' : '#F5E8D5'; x.beginPath(); x.arc(128, 128, r * 21, 0, Math.PI * 2); x.fill(); }
      })) }))));
      rug.position.y = 0.04;
      g.add(rug);
    } else if (it.kind === 'neon') {
      const t = own(tex(512, 200, (x, w, h) => {
        x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `900 120px ${FONT}`;
        x.shadowColor = '#FF7000'; x.shadowBlur = 40; x.fillStyle = '#FFD2A6';
        x.fillText(labels.neon || 'OPEN', w / 2, h / 2 + 6);
      }));
      const board = mark(new Mesh(own(new PlaneGeometry(3.4, 1.33)), own(new MeshBasicMaterial({ map: t, transparent: true, side: DoubleSide, blending, depthWrite: false }))));
      board.position.y = 3.4;
      const pole = mark(new Mesh(GEO.pole, M.graphite)); pole.position.y = 1.45;
      g.add(pole, board);
    }
    itemsGroup.add(g);
    itemObjs.set(it.id, { group: g, data: it, card, billboard });
  }
  function rebuildItems() {
    itemsGroup.clear();
    itemObjs.clear();
    pickables = [];
    for (const it of layout.items) buildItem(it);
  }

  // ---------- B-Card stand ----------
  const bcT = own(tex(360, 512, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#FF8A2B'); g.addColorStop(1, '#E35A00');
    c.fillStyle = g; c.beginPath(); c.roundRect(0, 0, w, h, 36); c.fill();
    c.fillStyle = 'rgba(255,255,255,.18)';
    c.beginPath(); c.arc(w - 40, 50, 60, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(50, h - 60, 34, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#fff'; c.textAlign = 'left'; c.font = `900 54px ${FONT}`; c.fillText('B-Card', 30, 86);
    c.fillStyle = '#FFFFFF'; c.beginPath(); c.arc(w / 2, 210, 70, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#FF7000'; c.font = `900 72px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(((store.ownerName || store.name || 'B')[0] || 'B').toUpperCase(), w / 2, 214);
    c.fillStyle = '#fff'; c.font = `800 38px ${FONT}`; c.textBaseline = 'alphabetic';
    c.fillText(store.ownerName || store.name, w / 2, 340, w - 40);
    c.font = `600 30px ${FONT}`; c.fillStyle = 'rgba(255,255,255,.9)';
    if (store.username) c.fillText(`@${store.username}`, w / 2, 384, w - 40);
    c.fillStyle = '#333'; c.beginPath(); c.roundRect(60, 420, w - 120, 58, 29); c.fill();
    c.fillStyle = '#fff'; c.font = `800 28px ${FONT}`; c.fillText(labels.tapCard || 'Tap to open', w / 2, 458, w - 140);
  }));
  const bcard = new Mesh(own(new PlaneGeometry(2.25, 3.2)), own(new MeshBasicMaterial({ map: bcT, transparent: true, side: DoubleSide })));
  bcard.position.set(-6.8, 2.3, 4.2);
  bcard.lookAt(-1.5, 2.3, 14);
  bcard.userData = { bcard: true };
  const post = new Mesh(own(new CylinderGeometry(0.08, 0.08, 0.7, 8)), M.orange);
  post.position.set(-6.8, 0.35, 4.2);
  room.add(bcard, post);

  // ---------- exit arch ----------
  const arch = new Mesh(own(new TorusGeometry(2.3, 0.14, 12, 48, Math.PI)), M.orange);
  arch.position.set(0, 0, 11.6);
  const pad = new Mesh(own(new RingGeometry(1.3, 1.6, 40).rotateX(-Math.PI / 2)), own(new MeshBasicMaterial({ color: '#FF8A2B', transparent: true, opacity: 0.7, blending, depthWrite: false })));
  pad.position.set(0, 0.04, 11.2);
  pad.userData = { exit: true };
  room.add(arch, pad);

  applyFloor();
  applyWalls();
  rebuildItems();

  let selected = null;
  const obstaclesFor = () => layout.items.filter((i) => i.kind !== 'rug').map((i) => ({ x: i.x, z: i.z, r: i.display === 'shelf' || i.display === 'table' || i.kind === 'bench' ? 1.6 : i.kind === 'product' ? 1.35 : 0.9 }))
    .concat([{ x: -6.8, z: 4.2, r: 1.1 }]);
  let obstacles = obstaclesFor();

  return {
    group: room,
    get pickables() { return [...pickables, bcard, pad]; },
    get obstacles() { return obstacles; },
    floor,
    spawn: { x: 0, z: 9.2 },
    getLayout: () => ({ ...JSON.parse(JSON.stringify(layout)), style: 'classic' }),
    get selectedId() { return selected; },
    select(id) {
      selected = id && itemObjs.get(id) ? id : null;
      sel.visible = Boolean(selected);
      if (selected) { const o = itemObjs.get(selected); sel.position.x = o.group.position.x; sel.position.z = o.group.position.z; }
      return selected ? { ...itemObjs.get(selected).data } : null;
    },
    moveSelected(x, z) {
      if (!selected) return;
      const o = itemObjs.get(selected);
      const d = Math.hypot(x, z);
      const max = ROOM_R - 1.2;
      if (d > max) { x *= max / d; z *= max / d; }
      if (z > 8.5 && Math.abs(x) < 2.5) z = 8.5; // keep the entrance clear
      o.group.position.set(x, 0, z);
      o.data.x = +x.toFixed(2);
      o.data.z = +z.toFixed(2);
      sel.position.x = x;
      sel.position.z = z;
    },
    rotateSelected(step = Math.PI / 8) {
      if (!selected) return;
      const o = itemObjs.get(selected);
      o.data.r = +((o.data.r || 0) + step).toFixed(3);
      o.group.rotation.y = o.data.r;
    },
    setDisplay(type) {
      if (!selected || !DISPLAYS.includes(type)) return;
      const it = layout.items.find((i) => i.id === selected);
      if (it?.kind !== 'product') return;
      it.display = type;
      rebuildItems();
      obstacles = obstaclesFor();
      this.select(selected);
    },
    addDecor(kind) {
      if (!DECOR.includes(kind)) return null;
      const id = `d:${kind}:${Date.now().toString(36)}`;
      layout.items.push({ id, kind, x: (Math.random() - 0.5) * 6, z: 3 + Math.random() * 2, r: 0 });
      rebuildItems();
      obstacles = obstaclesFor();
      return this.select(id);
    },
    removeSelected() {
      if (!selected) return;
      const it = layout.items.find((i) => i.id === selected);
      if (!it || it.kind === 'product') return; // products are removed from the store itself, not here
      layout.items = layout.items.filter((i) => i.id !== selected);
      rebuildItems();
      obstacles = obstaclesFor();
      this.select(null);
    },
    setWalls(type, colorHex) { layout.walls = { type: WALLS.includes(type) ? type : layout.walls.type, color: colorHex || layout.walls.color }; applyWalls(); },
    setFloor(type) { if (FLOORS.includes(type)) { layout.floor = type; applyFloor(); } },
    resetLayout() { layout = fixLayout(null, products); applyFloor(); applyWalls(); rebuildItems(); obstacles = obstaclesFor(); this.select(null); },
    commit() { obstacles = obstaclesFor(); },
    update(t, camera) {
      for (const o of itemObjs.values()) {
        if (!o.card) continue;
        if (o.billboard) {
          o.card.position.y = 2.7 + Math.sin(t * 1.4 + o.group.position.x) * 0.12;
          o.card.rotation.y = Math.atan2(camera.position.x - o.group.position.x, camera.position.z - o.group.position.z) - o.group.rotation.y;
        }
      }
      halo.material.opacity = 0.55 + 0.3 * Math.sin(t * 2);
      if (sel.visible) sel.material.opacity = 0.6 + 0.35 * Math.sin(t * 5);
    },
    dispose() {
      walls.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.map?.dispose(); o.material.dispose(); } });
      for (const o of owned) o.dispose?.();
    },
  };
}
