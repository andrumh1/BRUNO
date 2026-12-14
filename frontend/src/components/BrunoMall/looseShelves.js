// B-Mall 3D · estantes esquineros para productos sueltos.
// Un producto publicado sin tienda no aparece dentro de ninguna tienda: se exhibe en estos estantes,
// en las cuatro esquinas de cada piso. A cada lado del estante hay una valla alargada de publicidad.
// Cada estante es un mueble de cuarto de círculo con 3 repisas; cada producto es una tarjeta con foto,
// título y precio («Gratis» cuando no tiene precio). Se tocan para abrir el producto.
import {
  CanvasTexture, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace,
} from 'three';

const FONT = 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
const PER_SHELF = 20; // 5 repisas × 4 productos
const R = 2.0;       // radio del mueble (más grande: caben muchos productos)
const TIERS = [0.4, 1.1, 1.8, 2.5, 3.2];
const WALL_H = 3.85;

function cardTexture(p, labels, onReady) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 320;
  const g = c.getContext('2d');
  const draw = (img) => {
    g.clearRect(0, 0, 256, 320);
    g.fillStyle = '#ffffff'; roundRect(g, 0, 0, 256, 320, 26); g.fill();
    g.save(); roundRect(g, 10, 10, 236, 214, 18); g.clip();
    g.fillStyle = '#f1ede6'; g.fillRect(10, 10, 236, 214);
    if (img) {
      const k = Math.max(236 / img.width, 214 / img.height); const w = img.width * k; const h = img.height * k;
      g.drawImage(img, 10 + (236 - w) / 2, 10 + (214 - h) / 2, w, h);
    } else { g.fillStyle = '#FF7000'; g.font = `800 90px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText((p.title || '?')[0].toUpperCase(), 128, 117); }
    g.restore();
    g.fillStyle = '#24251f'; g.font = `700 22px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    let t = p.title || ''; while (t.length > 1 && g.measureText(t).width > 228) t = t.slice(0, -2);
    if (t !== (p.title || '')) t = t.replace(/\s*$/, '…');
    g.fillText(t, 14, 258);
    const free = !(Number(p.price) > 0);
    const price = free ? (labels.free || 'Gratis') : `${p.currency === 'COP' ? 'COP ' : '$'}${Number(p.price).toLocaleString()}`;
    g.font = `800 22px ${FONT}`; const pw = g.measureText(price).width + 24;
    g.fillStyle = free ? '#16a34a' : '#FF7000'; roundRect(g, 14, 274, pw, 34, 17); g.fill();
    g.fillStyle = '#fff'; g.fillText(price, 26, 299);
    tex.needsUpdate = true; onReady?.();
  };
  const tex = new CanvasTexture(c); tex.colorSpace = SRGBColorSpace; tex.anisotropy = 4;
  draw(null);
  if (p.image) {
    const img = new Image(); img.crossOrigin = 'anonymous';
    img.onload = () => { try { draw(img); } catch { /* imagen sin permiso de lienzo */ } };
    img.src = p.image;
  }
  return tex;
}
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

function headerTexture(text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = '#FF7000'; roundRect(g, 0, 0, 512, 96, 48); g.fill();
  g.fillStyle = '#fff'; g.font = `800 40px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 50);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}

/** Crea los estantes de un piso. corners: [{ x, z, rotY }] (rotY = ángulo hacia el que mira la cara curva). */
export function buildLooseShelves(products, { corners, theme = 'dark', labels = {}, onRedraw }) {
  const group = new Group();
  const owned = [];
  const pickables = [];
  const wood = new MeshStandardMaterial({ color: theme === 'light' ? '#d9c6a8' : '#5a4636', roughness: 0.7, metalness: 0.05 });
  const back = new MeshStandardMaterial({ color: theme === 'light' ? '#f4efe7' : '#2c2a27', roughness: 0.9, side: DoubleSide });
  owned.push(wood, back);
  corners.forEach((cn, ci) => {
    // reparto alterno: así cada esquina tiene productos aunque haya pocos (el estante existe aunque esté vacío)
    const list = products.filter((_, i) => i % corners.length === ci).slice(0, PER_SHELF);
    const shelf = new Group();
    shelf.position.set(cn.x, 0, cn.z);
    shelf.rotation.y = cn.rotY;
    // pared curva de fondo (cuarto de cilindro abierto hacia el pasillo)
    const wallG = new CylinderGeometry(R, R, WALL_H, 24, 1, true, Math.PI * 0.75, Math.PI * 0.5);
    const wall = new Mesh(wallG, back); wall.position.y = WALL_H / 2; shelf.add(wall); owned.push(wallG);
    TIERS.forEach((y) => {
      const g = new CylinderGeometry(R, R, 0.06, 20, 1, false, Math.PI * 0.75, Math.PI * 0.5);
      const m = new Mesh(g, wood); m.position.y = y; shelf.add(m); owned.push(g);
    });
    const topG = new CylinderGeometry(R + 0.05, R + 0.05, 0.1, 20, 1, false, Math.PI * 0.75, Math.PI * 0.5);
    const top = new Mesh(topG, wood); top.position.y = WALL_H + 0.02; shelf.add(top); owned.push(topG);
    // letrero
    const ht = headerTexture(labels.looseShelf || 'Productos sueltos'); const hm = new MeshBasicMaterial({ map: ht, transparent: true });
    const hg = new PlaneGeometry(2.3, 0.44); const hmesh = new Mesh(hg, hm);
    hmesh.position.set(0, WALL_H + 0.35, -R * 0.45); shelf.add(hmesh); owned.push(ht, hm, hg);
    // productos: tarjetas de pie sobre cada repisa, mirando hacia afuera
    const cg = new PlaneGeometry(0.42, 0.53); owned.push(cg);
    list.forEach((p, i) => {
      const tier = Math.floor(i / 4); const col = i % 4;
      const ang = (col - 1.5) * 0.34; // cuatro por repisa, abiertas en abanico
      const tx = cardTexture(p, labels, onRedraw);
      const mat = new MeshBasicMaterial({ map: tx, transparent: true, side: DoubleSide });
      const card = new Mesh(cg, mat);
      const rr = R * 0.66;
      card.position.set(Math.sin(ang) * rr, TIERS[tier] + 0.3, -Math.cos(ang) * rr);
      card.rotation.y = -ang;
      card.userData = { looseProduct: p, ownMat: true };
      shelf.add(card); pickables.push(card); owned.push(tx, mat);
    });
    group.add(shelf);
  });
  return {
    group,
    pickables,
    dispose() { owned.forEach((o) => o.dispose?.()); },
  };
}

/** Reparte los productos sueltos entre los pisos (4 estantes por piso, 20 productos por estante). */
export function splitLoose(products, floors, corners = 4) {
  const per = PER_SHELF * corners;
  return Array.from({ length: floors }, (_, i) => products.slice(i * per, (i + 1) * per));
}

/** Esquinas de un piso: el fondo curvo del estante mira hacia la esquina, la cara abierta hacia el centro. */
export function looseCorners(W, D) {
  return [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([sx, sz]) => ({ x: sx * (W / 2 - 3.4), z: sz * (D / 2 - 3.6), rotY: Math.atan2(-sx, -sz) }));
}
/** Vallas alargadas a los dos lados de un estante (coordenadas del piso). */
export function looseBoardSpots(cn) {
  const c = Math.cos(cn.rotY); const s = Math.sin(cn.rotY);
  return [-1, 1].map((side) => {
    const lx = side * R * 0.9; const lz = -R * 0.4; // a los lados del mueble, un poco adelante del fondo
    return { x: cn.x + lx * c + lz * s, z: cn.z - lx * s + lz * c, rotY: cn.rotY + side * -0.35 };
  });
}
