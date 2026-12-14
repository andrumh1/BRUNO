# BRUNO · Lightweight 1K material delivery

Each folder inside textures/ is one material. It contains three individual, tileable 1024 × 1024 images named BaseColor, NormalGL and Roughness. WebP is used where it saves space while meeting the conversion thresholds. Source JPEGs are retained where appropriate. There are 24 folders, one 1024 × 512 Radiance HDRI, a manifest, and a Three.js loader.

## Start with these materials

| Surface | Material ID |
|---|---|
| Cream marble flooring | cc0-marble-01 |
| Cleaner ivory floor, closest to the concept palette | 01-ivory-travertine-tile |
| Brushed steel for elevator trim and railings | 19-brushed-steel |
| Light timber shelves | 04-light-ash |
| Slatted timber | 05-fluted-ash |
| Concrete for the mall base | cc0-concrete-floor |
| Grass, water and sidewalk for stylized map close-ups | 17-map-park-ground, 18-map-water, 16-map-pale-paving |
| Mall reflections | environment/Royal-Esplanade-1K.hdr |

The procedural textures are authored approximations of the approved concepts. Photographic CC0 alternatives and environment credits are listed in SOURCES.md. The regular MapLibre view should use the colors in mapDayPalette. The map textures are for close-range 3D surfaces that support texturing.

## Apply in BRUNO

Place the pack in the existing public asset directory or equivalent. Keep its folder structure. Assign materials by ID so the same fixtures can reuse maps. The loader uses Three.js and returns a MeshStandardMaterial plus a disposer. Use BaseColor as sRGB and the OpenGL normal and roughness maps as linear data. Pass the scene surface dimensions in meters to size the UV repeat. The same assets work for standalone stores and fitted mall modules.

~~~js
import { loadBrunoPbr } from './loadBrunoPbr.mjs';

const assets = new URL('/assets/bruno-materials-1k/', window.location.origin);
const catalog = await fetch(new URL('materials.json', assets)).then(r => r.json());
const entry = catalog.materials.find(m => m.id === '01-ivory-travertine-tile');
const floor = await loadBrunoPbr(entry, assets, [6, 4.8]);
floorMesh.material = floor.material;
// Call floor.dispose() after the last mesh using it is removed.
~~~

Use Royal Esplanade via BRUNO’s environment setup for floor, steel and glass reflections while keeping the existing scene background. Preserve existing logos, architecture and colors when applying materials. Load only the materials required by the visible room and share repeated instances with the same UV scale.

~~~js
import { loadBrunoEnvironment } from './loadBrunoEnvironment.mjs';

const reflections = await loadBrunoEnvironment(catalog.environment, assets);
scene.environment = reflections;
// Dispose reflections after removing it from scene.environment.
~~~
