// Árboles low-poly en 3D (como la maqueta de referencia): copas redondeadas verdes con tronco,
// dentro de parques/zonas verdes y a lo largo de las calles pequeñas. Capa personalizada de MapLibre
// dibujada con three.js (se carga solo cuando el mapa está en zoom de calle).
//
// Rendimiento: un solo InstancedMesh para copas y otro para troncos, máximo MAX árboles en pantalla,
// se recalculan solo al terminar de mover el mapa.

const MAX = 600;
const MIN_ZOOM = 15;

// número pseudoaleatorio estable por posición (los árboles no "saltan" al mover el mapa)
const hash = (x, y) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

function inRing(pt, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const inPoly = (pt, poly) => inRing(pt, poly[0]) && !poly.slice(1).some((h) => inRing(pt, h));

let treeP = null;
function loadTreeModel(THREE) {
  if (!treeP) {
    treeP = (async () => {
      const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
      const url = new URL(`${process.env.PUBLIC_URL || ''}/models/map/tree.gltf.json`, document.baseURI).href;
      const g = await new GLTFLoader().loadAsync(url);
      const out = {};
      g.scene.updateMatrixWorld(true);
      g.scene.traverse((o) => {
        if (!o.isMesh) return;
        const geo = o.geometry.clone().applyMatrix4(o.matrixWorld);
        if (!geo.attributes.color) {
          const n = geo.attributes.position.count;
          geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
        }
        if (/CROWN/i.test(o.name)) out.crown = geo;
        if (/TRUNK/i.test(o.name)) out.trunk = geo;
      });
      return out.crown && out.trunk ? out : null;
    })().catch(() => null);
  }
  return treeP;
}

export function createTreesLayer(maplibregl, { id = 'bm-trees', theme = 'light' } = {}) {
  let THREE = null;
  let map = null;
  let renderer = null;
  let scene = null;
  let camera = null;
  let crowns = null;
  let trunks = null;
  let shades = null;
  let crowns2 = null;
  let origin = null;
  let scale = 1;
  let ready = false;
  let pending = 0;

  const layer = {
    id,
    type: 'custom',
    renderingMode: '3d',
    async onAdd(m, gl) {
      map = m;
      THREE = await import('three');
      scene = new THREE.Scene();
      camera = new THREE.Camera();
      const sun = new THREE.DirectionalLight(0xfff3e2, 1.9);
      sun.position.set(-60, 120, 80);
      scene.add(sun);
      scene.add(new THREE.HemisphereLight(0xeaf6ff, 0xc9b08a, 1.25));
      // copa: icosaedro aplanado (facetado, estilo low-poly)
      const crownGeo = new THREE.IcosahedronGeometry(1, 1);
      crownGeo.scale(1, 0.92, 1);
      crownGeo.translate(0, 1.6, 0);
      const trunkGeo = new THREE.CylinderGeometry(0.12, 0.17, 1.2, 6);
      trunkGeo.translate(0, 0.6, 0);
      const green = theme === 'dark' ? 0x3f6b3a : 0x6fbf4a;
      crowns = new THREE.InstancedMesh(crownGeo, new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), MAX);
      trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshLambertMaterial({ color: 0x8a6a4a, flatShading: true }), MAX);
      // segunda copa más pequeña y desplazada: el árbol se ve más frondoso y real
      const crown2Geo = new THREE.IcosahedronGeometry(0.72, 1);
      crown2Geo.translate(0.45, 2.15, -0.2);
      crowns2 = new THREE.InstancedMesh(crown2Geo, new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), MAX);
      crowns2.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
      crowns2.count = 0;
      crowns2.frustumCulled = false;
      // sombra suave en el piso (desplazada hacia donde cae la luz)
      const sc = document.createElement('canvas');
      sc.width = sc.height = 64;
      const sx = sc.getContext('2d');
      const gr = sx.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(60,45,25,0.42)');
      gr.addColorStop(1, 'rgba(60,45,25,0)');
      sx.fillStyle = gr;
      sx.fillRect(0, 0, 64, 64);
      const shadeGeo = new THREE.PlaneGeometry(2.8, 2.2).rotateX(-Math.PI / 2).translate(0.7, 0.05, 0.5);
      shades = new THREE.InstancedMesh(shadeGeo, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }), MAX);
      shades.count = 0;
      shades.frustumCulled = false;
      shades.renderOrder = -1;
      crowns.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
      crowns.count = 0;
      trunks.count = 0;
      crowns.frustumCulled = false;
      trunks.frustumCulled = false;
      scene.add(shades, crowns, crowns2, trunks);
      // árbol modelado en Blender (copa frondosa + ramas, sombra propia en colores por vértice)
      loadTreeModel(THREE).then((t) => {
        if (!t || !crowns) return;
        crowns.geometry.dispose(); crowns.geometry = t.crown;
        trunks.geometry.dispose(); trunks.geometry = t.trunk;
        crowns.material.vertexColors = true; crowns.material.needsUpdate = true;
        trunks.material.vertexColors = true; trunks.material.needsUpdate = true;
        crowns2.visible = false; // la copa del modelo ya trae los racimos
        map?.triggerRepaint();
      });
      renderer = new THREE.WebGLRenderer({ canvas: m.getCanvas(), context: gl, antialias: true });
      renderer.autoClear = false;
      ready = true;
      map.on('moveend', refresh);
      map.on('sourcedata', onSource);
      refresh();
    },
    onRemove() {
      map?.off('moveend', refresh);
      map?.off('sourcedata', onSource);
      crowns?.geometry.dispose(); crowns?.material.dispose();
      trunks?.geometry.dispose(); trunks?.material.dispose();
      ready = false;
    },
    render(gl, args) {
      if (!ready || !crowns.count || map.getZoom() < MIN_ZOOM) return;
      const matrix = args?.defaultProjectionData?.mainMatrix || args?.modelViewProjectionMatrix || args;
      const m = new THREE.Matrix4().fromArray(matrix);
      const l = new THREE.Matrix4()
        .makeTranslation(origin.x, origin.y, origin.z)
        .scale(new THREE.Vector3(scale, -scale, scale))
        .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));
      camera.projectionMatrix = m.multiply(l);
      renderer.resetState();
      renderer.render(scene, camera);
    },
  };

  function onSource(e) {
    if (e.sourceId === 'bruno' && e.isSourceLoaded) {
      clearTimeout(pending);
      pending = setTimeout(refresh, 250);
    }
  }

  function refresh() {
    if (!ready || !map) return;
    if (map.getZoom() < MIN_ZOOM - 0.3) { crowns.count = 0; crowns2.count = 0; shades.count = 0; trunks.count = 0; map.triggerRepaint(); return; }
    const c = map.getCenter();
    origin = maplibregl.MercatorCoordinate.fromLngLat([c.lng, c.lat], 0);
    scale = origin.meterInMercatorCoordinateUnits();
    const b = map.getBounds();
    const inView = (x, y) => x >= b.getWest() && x <= b.getEast() && y >= b.getSouth() && y <= b.getNorth();
    const pts = [];
    const seen = new Set();
    const add = (lng, lat, size) => {
      const k = `${lng.toFixed(5)},${lat.toFixed(5)}`;
      if (seen.has(k) || pts.length >= MAX || !inView(lng, lat)) return;
      seen.add(k);
      pts.push([lng, lat, size]);
    };
    const mPerDegLat = 111320;
    const mPerDegLng = 111320 * Math.cos((c.lat * Math.PI) / 180);
    // 1) parques y zonas verdes: rejilla con desfase aleatorio estable (~14 m entre árboles)
    let greens = [];
    try {
      greens = [
        ...map.querySourceFeatures('bruno', { sourceLayer: 'park' }),
        ...map.querySourceFeatures('bruno', { sourceLayer: 'landcover', filter: ['in', ['get', 'class'], ['literal', ['wood', 'grass', 'forest']]] }),
      ];
    } catch { greens = []; }
    const step = 14;
    for (const f of greens) {
      if (pts.length >= MAX) break;
      const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : [];
      for (const poly of polys) {
        let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
        for (const [x, y] of poly[0]) { if (x < minX) minX = x; if (y < minY) minY = y; if (x > maxX) maxX = x; if (y > maxY) maxY = y; }
        minX = Math.max(minX, b.getWest()); maxX = Math.min(maxX, b.getEast());
        minY = Math.max(minY, b.getSouth()); maxY = Math.min(maxY, b.getNorth());
        if (minX >= maxX || minY >= maxY) continue;
        const dx = step / mPerDegLng;
        const dy = step / mPerDegLat;
        const gx0 = Math.floor(minX / dx);
        const gy0 = Math.floor(minY / dy);
        for (let gy = gy0; gy * dy <= maxY && pts.length < MAX; gy++) {
          for (let gx = gx0; gx * dx <= maxX && pts.length < MAX; gx++) {
            const r = hash(gx, gy);
            if (r < 0.35) continue; // claros naturales
            const lng = (gx + hash(gy, gx) * 0.8) * dx;
            const lat = (gy + r * 0.8) * dy;
            if (inPoly([lng, lat], poly)) add(lng, lat, 0.85 + r * 0.7);
          }
        }
      }
    }
    // 2) arbolado de calle: cada ~22 m a un lado de las calles pequeñas
    let roads = [];
    try { roads = map.querySourceFeatures('bruno', { sourceLayer: 'transportation', filter: ['in', ['get', 'class'], ['literal', ['minor', 'tertiary']]] }); } catch { roads = []; }
    for (const f of roads) {
      if (pts.length >= MAX) break;
      const lines = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.type === 'MultiLineString' ? f.geometry.coordinates : [];
      for (const ln of lines) {
        for (let i = 1; i < ln.length && pts.length < MAX; i++) {
          const [x0, y0] = ln[i - 1];
          const [x1, y1] = ln[i];
          const mx = (x1 - x0) * mPerDegLng;
          const my = (y1 - y0) * mPerDegLat;
          const len = Math.hypot(mx, my);
          if (len < 8) continue;
          const nx = -my / len;
          const ny = mx / len;
          for (let d = 8; d < len && pts.length < MAX; d += 15) {
            const t = d / len;
            const side = hash(x0 + d, y0) > 0.5 ? 1 : -1;
            if (hash(x0, y0 + d) < 0.15) continue;
            const off = 6.5 * side;
            add(x0 + (x1 - x0) * t + (nx * off) / mPerDegLng, y0 + (y1 - y0) * t + (ny * off) / mPerDegLat, 0.7 + hash(d, x0) * 0.35);
          }
        }
      }
    }
    // instancias (en metros respecto al centro: x = este, z = sur, y = arriba)
    const mtx = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const col = new THREE.Color();
    pts.forEach(([lng, lat, s], i) => {
      const mc = maplibregl.MercatorCoordinate.fromLngLat([lng, lat], 0);
      const x = (mc.x - origin.x) / scale;
      const z = (mc.y - origin.y) / scale;
      const h = 5.4 * s;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), hash(lng, lat) * Math.PI * 2);
      mtx.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(h, h, h));
      crowns.setMatrixAt(i, mtx);
      crowns2.setMatrixAt(i, mtx);
      trunks.setMatrixAt(i, mtx);
      shades.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion(), new THREE.Vector3(h, h, h)));
      const v = hash(lat, lng);
      col.setHSL(0.27 + v * 0.05, 0.5 + v * 0.12, theme === 'dark' ? 0.26 : 0.44 + v * 0.08);
      crowns.setColorAt(i, col);
      crowns2.setColorAt(i, col.clone().offsetHSL(0.01, 0.02, 0.05));
    });
    crowns.count = pts.length;
    crowns2.count = pts.length;
    shades.count = pts.length;
    trunks.count = pts.length;
    crowns.instanceMatrix.needsUpdate = true;
    trunks.instanceMatrix.needsUpdate = true;
    crowns2.instanceMatrix.needsUpdate = true;
    shades.instanceMatrix.needsUpdate = true;
    if (crowns2.instanceColor) crowns2.instanceColor.needsUpdate = true;
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
    map.triggerRepaint();
  }

  return layer;
}
