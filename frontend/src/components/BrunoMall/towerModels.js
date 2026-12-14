// Torre del B-Mall modelada en Blender: módulos livianos (piso, base, techo y tramos del ascensor)
// con la luz ya horneada (lightmaps). El teléfono no calcula sombras ni rebotes de luz: solo pinta.
// Si algo no carga, la torre procedural sigue igual (nada se rompe).
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Color, DoubleSide, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, NoColorSpace, TextureLoader } from 'three';
import { applyPbr, disposePbr } from './materials';

const ROOT = (() => {
  try { return new URL(`${process.env.PUBLIC_URL || ''}/models/bmall/`, document.baseURI).href; } catch { return '/models/bmall/'; }
})();
const MODULES = ['BM_Floor', 'BM_Base', 'BM_Roof', 'BM_ElevSeg', 'BM_ElevCap'];
// Luz horneada: en materiales «basic» la superficie es textura × luz (no gasta luces en vivo);
// el piso pulido sigue reflejando (físico) y suma la luz horneada.
const devGain = (() => { try { return Number(localStorage.getItem('bm_lm_gain')) || 0; } catch { return 0; } })();
const GAIN = { basic: devGain || 1.0, lit: (devGain || 1.0) * Math.PI * 0.55 };

// cómo se ve cada material de Blender en la app (los mapas vienen del paquete BRUNO-1K, en metros)
const LOOK = {
  floor: { pack: '01-ivory-travertine-tile', make: () => new MeshPhysicalMaterial({ roughness: 0.6, metalness: 0.02, clearcoat: 0.6, clearcoatRoughness: 0.14 }) },
  ceiling: { pack: '02-ivory-travertine-solid', maps: ['baseColor'], tint: '#FFFBF4', basic: true, make: () => new MeshBasicMaterial() },
  steel: { pack: '19-brushed-steel', maps: ['normal', 'roughness'], noLightmap: true, make: () => new MeshPhysicalMaterial({ color: '#F1EFEC', metalness: 0.22, roughness: 0.32, clearcoat: 0.5, clearcoatRoughness: 0.12, envMapIntensity: 1.0 }) },
  stone: { pack: '02-ivory-travertine-solid', maps: ['baseColor'], basic: true, make: () => new MeshBasicMaterial() },
  wall: { pack: '02-ivory-travertine-solid', maps: ['baseColor'], basic: true, make: () => new MeshBasicMaterial() },
  pot: { basic: true, make: () => new MeshBasicMaterial({ color: '#F1EDE6' }) },
  glass: { make: () => new MeshPhysicalMaterial({ color: '#EEF5F7', transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0, depthWrite: false, side: DoubleSide }), noLightmap: true },
  leaf: { basic: true, make: () => new MeshBasicMaterial({ color: '#3F8A31', side: DoubleSide }) },
  soil: { basic: true, make: () => new MeshBasicMaterial({ color: '#2A211A' }) },
  emit_warm: { make: () => new MeshBasicMaterial({ color: '#FFE2B8' }), noLightmap: true },
  emit_cabin: { make: () => new MeshBasicMaterial({ color: '#FF9D3D' }), noLightmap: true },
  emit_shaft: { make: () => new MeshBasicMaterial({ color: '#FFC98F', transparent: true, opacity: 0.55, depthWrite: false, side: DoubleSide }), noLightmap: true },
};

let loadP = null;

// Blender puede exportar varias capas de UV: la de luz es la última; la de texturas es la que está en metros.
function fixUVs(geo) {
  const keys = ['uv', 'uv1', 'uv2', 'uv3'].filter((k) => geo.attributes[k]);
  if (keys.length < 2) return;
  const big = (k) => { const a = geo.attributes[k].array; let m = 0; for (let i = 0; i < a.length; i += 7) m = Math.max(m, Math.abs(a[i])); return m; };
  const light = geo.attributes[keys[keys.length - 1]];
  const meters = keys.slice(0, -1).find((k) => big(k) > 1.5) || keys[0];
  const tex = geo.attributes[meters];
  for (const k of keys) geo.deleteAttribute(k);
  geo.setAttribute('uv', tex);
  geo.setAttribute('uv1', light);
}

/** Carga los módulos una vez. Devuelve { info, make(name) } o null si no están. */
export function loadTowerModels() {
  if (!loadP) {
    loadP = (async () => {
      const info = await fetch(`${ROOT}bmall_tower.json`).then((r) => (r.ok ? r.json() : null));
      if (!info?.modules) return null;
      const gltf = new GLTFLoader();
      const tex = new TextureLoader();
      const scenes = {};
      const disposables = [];
      await Promise.all(MODULES.map(async (name) => {
        const m = info.modules[name];
        if (!m) return;
        const [g, lm] = await Promise.all([
          gltf.loadAsync(`${ROOT}${m.file || name + '.gltf.json'}`),
          m.lightmap ? tex.loadAsync(`${ROOT}${m.lightmap}`).catch(() => null) : null,
        ]);
        if (lm) { lm.flipY = false; lm.channel = 1; lm.colorSpace = NoColorSpace; disposables.push(lm); }
        const mats = new Map();
        g.scene.traverse((o) => {
          if (!o.isMesh) return;
          fixUVs(o.geometry);
          const src = o.material;
          const key = (src?.name || '').replace(/\.\d+$/, '');
          if (!mats.has(key)) {
            const look = LOOK[key];
            let mat;
            if (look) {
              mat = look.make();
              if (look.pack) applyPbr(mat, look.pack, { meters: true, maps: look.maps, tint: look.tint });
            } else {
              mat = new MeshStandardMaterial({ color: src?.color || new Color('#dddddd'), roughness: 0.6 });
            }
            if (lm && !look?.noLightmap && o.geometry.attributes.uv1) {
              mat.lightMap = lm;
              mat.lightMapIntensity = (m.lightmap_scale || 1) * (look?.basic ? GAIN.basic : GAIN.lit);
            }
            mat.name = key;
            mats.set(key, mat);
            disposables.push({ dispose: () => { disposePbr(mat); mat.dispose(); } });
          }
          src?.dispose?.();
          o.material = mats.get(key);
          o.castShadow = false;
          // la sombra de la torre ya está horneada; el piso sí recibe la de los avatares
          o.receiveShadow = key === 'floor' || key === 'stone';
          o.userData.baked = true;
          if (key === 'glass' || key === 'emit_shaft') o.renderOrder = 2;
        });
        g.scene.traverse((o) => { if (o.isMesh) disposables.push(o.geometry); });
        scenes[name] = g.scene;
      }));
      if (!scenes.BM_Floor || !scenes.BM_Base) return null;
      return {
        info,
        has: (name) => !!scenes[name],
        make: (name) => (scenes[name] ? scenes[name].clone(true) : null),
        dispose: () => { for (const d of disposables) d.dispose?.(); },
      };
    })().catch((e) => { console.warn('[B-Mall] modelos de Blender no disponibles:', e?.message || e); return null; });
  }
  return loadP;
}
