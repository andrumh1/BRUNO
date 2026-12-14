// Materiales PBR de BRUNO (paquete «BRUNO-Materiales-1K»: color, normal OpenGL y rugosidad, 1024 px, repetibles)
// y reflejos con el HDRI Royal Esplanade. Se cargan bajo demanda y se comparten: cada textura se descarga una
// sola vez y cada superficie usa su propia repetición (en metros). Si una textura no carga, el material sigue
// con su color y la escena no se rompe.
import { NoColorSpace, RepeatWrapping, SRGBColorSpace, TextureLoader, Vector2, EquirectangularReflectionMapping } from 'three';

const ROOT = (() => {
  try { return new URL(`${process.env.PUBLIC_URL || ''}/assets/bruno-materials-1k/`, document.baseURI).href; } catch { return '/assets/bruno-materials-1k/'; }
})();
const loader = new TextureLoader();
let catalogP = null;
const images = new Map();   // ruta → Promise<Texture> (imagen original, compartida)

export function catalog() {
  if (!catalogP) catalogP = fetch(`${ROOT}materials.json`).then((r) => (r.ok ? r.json() : { materials: [] })).catch(() => ({ materials: [] }));
  return catalogP;
}

function base(path) {
  if (!images.has(path)) images.set(path, loader.loadAsync(ROOT + path).catch(() => null));
  return images.get(path);
}

/**
 * Pone los mapas del material `id` sobre `material` (MeshStandard/Physical) sin cambiar su forma.
 * repeat: [u, v] veces que se repite la textura en la superficie (si la geometría usa UV en metros,
 * usa meters: true para calcular 1 / tamaño del azulejo).
 * maps: qué mapas aplicar ('baseColor' | 'normal' | 'roughness'). Sin baseColor se conserva el color propio
 * (útil para telas de cualquier color o para teñir).
 */
export async function applyPbr(material, id, { repeat = [1, 1], meters = false, maps = ['baseColor', 'normal', 'roughness'], tint = null, normalScale = 1 } = {}) {
  if (!material) return null;
  const cat = await catalog();
  const entry = cat.materials?.find((m) => m.id === id);
  if (!entry) return null;
  const rep = meters ? [1 / entry.tileMeters[0], 1 / entry.tileMeters[1]] : repeat;
  const want = { baseColor: 'map', normal: 'normalMap', roughness: 'roughnessMap' };
  const loaded = await Promise.all(maps.map((k) => base(entry.maps[k])));
  if (material.userData.disposed) return null;
  maps.forEach((k, i) => {
    const src = loaded[i];
    if (!src) return;
    const t = src.clone();
    t.wrapS = t.wrapT = RepeatWrapping;
    t.repeat.set(rep[0], rep[1]);
    t.colorSpace = k === 'baseColor' ? SRGBColorSpace : NoColorSpace;
    t.anisotropy = 8;
    t.needsUpdate = true;
    material[want[k]] = t;
    (material.userData.pbrTex ||= []).push(t);
  });
  if (maps.includes('baseColor')) material.color.set(tint || '#ffffff');
  if (maps.includes('roughness')) material.roughness = 1;
  if (maps.includes('normal')) material.normalScale = new Vector2(entry.normalScale[0] * normalScale, entry.normalScale[1] * normalScale);
  if (entry.metalness) material.metalness = entry.metalness;
  material.needsUpdate = true;
  return material;
}

export function disposePbr(material) {
  if (!material) return;
  material.userData.disposed = true;
  for (const t of material.userData.pbrTex || []) t.dispose();
}

let envP = null;
/** Reflejos del HDRI (para piso, acero y vidrio). Devuelve la textura procesada para scene.environment. */
export function loadEnvironment(pmrem) {
  if (!envP) {
    envP = (async () => {
      const cat = await catalog();
      const url = cat.environment?.url || 'environment/Royal-Esplanade-1K.hdr';
      const { HDRLoader } = await import('three/examples/jsm/loaders/HDRLoader.js');
      const hdr = await new HDRLoader().loadAsync(ROOT + url);
      hdr.mapping = EquirectangularReflectionMapping;
      const env = pmrem.fromEquirectangular(hdr).texture;
      hdr.dispose();
      return env;
    })().catch(() => null);
  }
  return envP;
}
