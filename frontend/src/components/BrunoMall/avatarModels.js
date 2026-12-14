// Piezas del avatar inicial modeladas en Blender (low-poly facetado, como la referencia).
// Cada pieza trae su pivote (cadera, hombro) igual que el avatar procedural, así que la app
// sigue animando y cambiando colores, ropa y accesorios. Si no cargan, queda el avatar de siempre.
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const URL_ = (() => {
  try { return new URL(`${process.env.PUBLIC_URL || ''}/models/avatar/avatar_parts.gltf.json`, document.baseURI).href; } catch { return '/models/avatar/avatar_parts.gltf.json'; }
})();
const NEEDED = ['AV_Leg', 'AV_Shoe', 'AV_Sole', 'AV_Torso', 'AV_Hem', 'AV_Hood', 'AV_Pocket', 'AV_Neck', 'AV_Arm', 'AV_Cuff', 'AV_Hand', 'AV_Head', 'AV_EarL', 'AV_EarR', 'AV_Nose', 'AV_Hair', 'AV_Tufts'];

let parts = null;
let started = false;
const listeners = new Set();

function start() {
  if (started) return;
  started = true;
  new GLTFLoader().loadAsync(URL_).then((g) => {
    const out = {};
    g.scene.updateMatrixWorld(true);
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      const name = o.name.replace(/\.\d+$/, '');
      const key = NEEDED.find((k) => name === k || o.parent?.name === k);
      if (!key || out[key]) return;
      const geo = o.geometry.clone();
      geo.applyMatrix4(o.matrixWorld); // la pieza queda en el marco de su pivote
      geo.computeVertexNormals();
      out[key] = geo.toNonIndexed ? geo.toNonIndexed() : geo;
      out[key].computeVertexNormals();
      o.material?.dispose?.();
    });
    if (NEEDED.every((k) => out[k])) {
      parts = out;
      for (const fn of listeners) { try { fn(); } catch { /* un avatar ya cerrado */ } }
    }
  }).catch(() => { /* sin modelos: queda el avatar procedural */ });
}

/** Geometrías por nombre, o null mientras no estén. */
export function avatarParts() {
  start();
  return parts;
}

/** Avisa cuando llegan las piezas (para reconstruir avatares ya creados). Devuelve la función para dejar de escuchar. */
export function onAvatarParts(fn) {
  start();
  if (parts) return () => {};
  listeners.add(fn);
  return () => listeners.delete(fn);
}
