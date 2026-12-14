import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import './BrunoMap.css';
import { brunoStyle } from './brunoMapStyle';
import { CATEGORY, POI, POI_GROUPS, UI, poiBadgeImage } from './icons';
import { createTreesLayer } from './treesLayer';

// Texturas del paquete BRUNO-Materiales-1K para el mapa (pasto y agua), reducidas a 192 px como patrón.
const TEX_ROOT = (() => { try { return new URL(`${process.env.PUBLIC_URL || ''}/assets/bruno-materials-1k/textures/`, document.baseURI).href; } catch { return '/assets/bruno-materials-1k/textures/'; } })();
const texCache = {};
function loadPattern(name, size = 192) {
  if (!texCache[name]) {
    texCache[name] = new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = c.height = size;
        const x = c.getContext('2d');
        x.drawImage(img, 0, 0, size, size);
        resolve(x.getImageData(0, 0, size, size));
      };
      img.onerror = () => resolve(null);
      img.src = `${TEX_ROOT}${name}/BaseColor.webp`;
    });
  }
  return texCache[name];
}
function addTextureLayers(map, theme) {
  if (theme !== 'light') return; // de noche el mapa queda liso
  Promise.all([loadPattern('17-map-park-ground'), loadPattern('18-map-water')]).then(([park, water]) => {
    try {
      if (!map.getStyle()) return;
      if (park && !map.hasImage('bm-tex-park')) map.addImage('bm-tex-park', park);
      if (water && !map.hasImage('bm-tex-water')) map.addImage('bm-tex-water', water);
      const before = map.getLayer('water-edge') ? 'water-edge' : undefined;
      if (park && !map.getLayer('park-tex')) map.addLayer({ id: 'park-tex', type: 'fill', source: 'bruno', 'source-layer': 'park', minzoom: 13, paint: { 'fill-pattern': 'bm-tex-park', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0, 15, 0.55] } }, before);
      if (water && !map.getLayer('water-tex')) map.addLayer({ id: 'water-tex', type: 'fill', source: 'bruno', 'source-layer': 'water', minzoom: 12, paint: { 'fill-pattern': 'bm-tex-water', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 12, 0, 15, 0.5] } }, before);
    } catch { /* el estilo cambió mientras cargaba */ }
  });
}
import { buildDraftMarker, buildMarker, buildYouMarker, ensurePinDefs, initials } from './markers';

/*
  <BrunoMap /> — BRUNO's map screen. Every pin is a B-Card; Lives, Stories and
  Events sit on the map as BRUNO items; public places come from OpenStreetMap.
  All app actions are callbacks so the host app keeps its own routes and modals.
*/

export const DEFAULT_STRINGS = {
  search: 'Search B-Cards, places or addresses',
  nearMe: 'Near me',
  itemsOnMap: (n) => `${n} ${n === 1 ? 'item' : 'items'} on the map`,
  empty: 'Nothing here yet. Move the map or change the filters.',
  tabs: { all: 'All', bcards: 'B-Cards', mall: 'B-Mall', live: 'Live', stories: 'Stories', events: 'Events', piup: 'PIUP', storiesNear: 'Stories near me' },
  sections: { reels: 'Reels', lives: 'Live', stories: 'Stories', products: 'B-Mall', events: 'Events' },
  bcard: 'B-Card', directions: 'Directions', save: 'Save', saved: 'Saved', share: 'Share', call: 'Call', whatsapp: 'WhatsApp',
  watchLive: 'Watch live', viewStory: 'View story', viewEvent: 'View event', openNow: 'Open now', closed: 'Closed',
  watching: 'watching', reviews: 'reviews', trending: 'Trending', dropPin: 'Tap the map to place your B-Card',
  linkCopied: 'Link copied', locationOff: 'Location is off. Using the map center.', routeFail: 'Route not available, showing a straight line',
  walk: 'walk', drive: 'drive', mins: 'min', layers: 'Map layers', mapSection: 'Map', publicPlaces: 'Public places',
  filters: 'Filters', categories: 'Categories', nearby: (n) => `${n} ${n === 1 ? 'place' : 'places'} nearby`, clear: 'Clear', done: 'Done', mapTheme: 'Map theme', controls: 'Map controls',
  day: 'Day', night: 'Night', threeD: '3D buildings', heat: 'Trending heat', savedOnly: 'Saved only',
  pinStyle: 'Pin style', pinStyles: { glass: 'Glass', crystal: 'Crystal', hologram: 'Hologram' }, view: 'View', publicPlace: 'Public place', gesture: 'Two fingers: slide up or down to tilt, twist to rotate', demoYou: 'Sample location (this preview cannot read your GPS)', osm: 'Data © OpenStreetMap contributors', loading: 'Loading…', connected: 'On BRUNO',
};

const R = 6371000;
const rad = (d) => (d * Math.PI) / 180;
export const distanceM = (a, b) => {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
const fmtDist = (m) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`);
const store = {
  get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* unavailable */ } },
};
const EMPTY = { type: 'FeatureCollection', features: [] };

function circle(c, m, steps = 72) {
  const ring = [];
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * 2 * Math.PI;
    ring.push([c.lng + (m * Math.cos(a)) / (111320 * Math.cos(rad(c.lat))), c.lat + (m * Math.sin(a)) / 110540]);
  }
  return { type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'Polygon', coordinates: [ring] }, properties: {} }] };
}

const Icon = ({ d, size = 18, sw = 2 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d.split('|').map((p, i) => <path key={i} d={p} />)}
  </svg>
);

const TAB_TEST = {
  all: () => true,
  bcards: (p) => p.kind === 'bcard',
  mall: (p) => p.hasMall,
  live: (p) => p.isLive,
  stories: (p) => p.kind === 'story',
  events: (p) => p.kind === 'event',
  piup: (p) => p.isPiup,
  storiesNear: (p, near) => p.kind === 'story' && near(p, 2000),
};
const SECTION_ICON = { reels: UI.reel, lives: UI.live, stories: UI.story, products: UI.bag, events: UI.calendar };

export default function BrunoMap({
  api,
  center: centerProp,
  zoom: zoomProp,
  theme: themeProp = 'dark',
  styleOptions = {},
  routingUrl = 'https://router.project-osrm.org/route/v1/driving',
  geocodeUrl = 'https://photon.komoot.io/api/',
  initialPinId,
  strings,
  onBack,
  onOpenBCard,
  onOpenProfile,
  onOpenItem,
  onAddPin,
  onMapReady,
  start3D = true,
  pinStyle: pinStyleProp = 'hologram',
  showPinStyleSwitch = false,
  getPinImage = (p) => p.logo || p.avatar || null,
  maxBounds,
  autoLocate = true,
  demoLocation,
  shareUrl = (p) => `${window.location.origin}/map?pin=${encodeURIComponent(p.id)}`,
  className = '',
}) {
  const S = useMemo(() => ({ ...DEFAULT_STRINGS, ...strings, tabs: { ...DEFAULT_STRINGS.tabs, ...strings?.tabs }, sections: { ...DEFAULT_STRINGS.sections, ...strings?.sections } }), [strings]);
  const rootRef = useRef(null);
  const mapEl = useRef(null);
  const sheetRef = useRef(null);
  const mapRef = useRef(null);
  const markers = useRef(new Map());
  const pins = useRef(new Map());
  const data = useRef({ pins: EMPTY, heat: EMPTY, route: EMPTY, radius: EMPTY });
  const youRef = useRef(null);
  const draftRef = useRef(null);
  const dropRef = useRef(false);
  const selectRef = useRef(() => {});
  const abortRef = useRef(null);

  // El tema sigue al de la app (claro/oscuro); el botón día/noche lo cambia solo en el mapa hasta que la app cambie de tema.
  const [theme, setTheme] = useState(themeProp);
  useEffect(() => { setTheme(themeProp); }, [themeProp]);
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const [categories, setCategories] = useState([]);
  const [version, setVersion] = useState(0);
  const [cat, setCat] = useState(null);
  const [tab, setTab] = useState('all');
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [geo, setGeo] = useState([]);
  // Cámara inicial: abre donde lo dejaste (o en tu última ubicación) en vez de un punto fijo lejano;
  // así no se descargan teselas de otra ciudad ni hay un vuelo largo al ubicarte.
  const initCam = useRef(null);
  if (!initCam.current) {
    const inB = (c) => !maxBounds || (c[0] >= maxBounds[0][0] && c[0] <= maxBounds[1][0] && c[1] >= maxBounds[0][1] && c[1] <= maxBounds[1][1]);
    const cam = !centerProp ? store.get('bruno-map-cam', null) : null;
    const lastYou = !centerProp ? store.get('bruno-map-you', null) : null;
    if (centerProp) initCam.current = { c: centerProp, z: zoomProp ?? 14 };
    else if (cam?.c && inB(cam.c)) initCam.current = cam;
    else if (lastYou && inB([lastYou.lng, lastYou.lat])) initCam.current = { c: [lastYou.lng, lastYou.lat], z: 15.5 };
    else initCam.current = { c: [-111.0429, 45.6793], z: zoomProp ?? 14, fallback: true };
  }
  const center = initCam.current.c;
  const zoom = initCam.current.z;
  const [saved, setSaved] = useState(() => new Set(store.get('bruno-map-saved', [])));
  const [savedOnly, setSavedOnly] = useState(false);
  const [heat, setHeat] = useState(false);
  const [is3D, setIs3D] = useState(start3D);
  const [poiOn, setPoiOn] = useState(() => new Set(store.get('bruno-map-poi', POI_GROUPS.filter((g) => g.on).map((g) => g.id))));
  const [nearMe, setNearMe] = useState(false);
  const [you, setYou] = useState(null);
  const [selected, setSelected] = useState(null);
  const [poi, setPoi] = useState(null);
  const [items, setItems] = useState(null);
  const [section, setSection] = useState(null);
  const [route, setRoute] = useState(null);
  const [inView, setInView] = useState([]);
  const [sheetOpen, setSheetOpen] = useState(false); // cerrado = ficha de vidrio (referencia); abierto = lista
  // Deslizar con el dedo: hacia abajo cierra la lista, hacia arriba la abre. Dentro de la lista solo cierra si ya está arriba del todo.
  const swipe = useRef(null);
  const swiped = useRef(false);
  const swipeStart = (x, y, target) => {
    const list = target?.closest?.('.bm-list');
    swipe.current = { x, y, atTop: !list || list.scrollTop <= 0 };
    swiped.current = false;
  };
  const swipeEnd = (x, y) => {
    const s0 = swipe.current; swipe.current = null; if (!s0) return;
    const dx = x - s0.x, dy = y - s0.y;
    if (Math.abs(dy) < 36 || Math.abs(dy) < Math.abs(dx) * 1.3) return;
    if (dy > 0 && !s0.atTop) return;
    swiped.current = true;
    setSheetOpen(dy < 0);
  };
  const swipeProps = {
    onTouchStart: (e) => { const t = e.touches[0]; if (t) swipeStart(t.clientX, t.clientY, e.target); },
    onTouchEnd: (e) => { const t = e.changedTouches[0]; if (t) swipeEnd(t.clientX, t.clientY); },
    onTouchCancel: () => { swipe.current = null; },
    onPointerDown: (e) => { if (e.pointerType === 'mouse') swipeStart(e.clientX, e.clientY, e.target); },
    onPointerUp: (e) => { if (e.pointerType === 'mouse') swipeEnd(e.clientX, e.clientY); },
    onClickCapture: (e) => { if (swiped.current) { swiped.current = false; e.preventDefault(); e.stopPropagation(); } },
  };
  const [panelFull, setPanelFull] = useState(false);
  const [layersOpen, setLayersOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const activeFilters = (cat ? 1 : 0) + (heat ? 1 : 0) + (savedOnly ? 1 : 0);
  const [dropMode, setDropMode] = useState(false);
  const [toast, setToast] = useState('');
  const [bearing, setBearing] = useState(0);
  const [zoomCls, setZoomCls] = useState('');
  const [narrow, setNarrow] = useState(false);
  const [pinStyle, setPinStyle] = useState(() => (showPinStyleSwitch ? store.get('bruno-map-pins', pinStyleProp) : pinStyleProp));
  const pinOpts = useRef({ style: pinStyle, getPinImage });
  pinOpts.current = { style: pinStyle, getPinImage };
  useEffect(() => { setPinStyle(pinStyleProp); }, [pinStyleProp]);

  const catById = useMemo(() => Object.fromEntries(categories.map((c) => [c.id, c])), [categories]);
  const catRef = useRef(catById);
  catRef.current = catById;
  const poiClasses = useMemo(() => POI_GROUPS.filter((g) => poiOn.has(g.id)).flatMap((g) => g.classes), [poiOn]);
  const poiRef = useRef(poiClasses);
  poiRef.current = poiClasses;
  const styleOpts = useRef(styleOptions);

  const flash = useCallback((m) => {
    setToast(m);
    clearTimeout(flash.t);
    flash.t = setTimeout(() => setToast(''), 2600);
  }, []);
  const origin = useCallback(() => {
    if (you) return you;
    const c = mapRef.current?.getCenter();
    return c ? { lat: c.lat, lng: c.lng } : { lat: center[1], lng: center[0] };
  }, [you, center]);

  // ---------- filters ----------
  const near = useCallback((p, m) => (you ? distanceM(you, p) <= m : false), [you]);
  const matches = useCallback((p) => {
    if (cat && p.category !== cat) return false;
    if (savedOnly && !saved.has(p.id)) return false;
    if (!TAB_TEST[tab](p, near)) return false;
    if (nearMe && distanceM(origin(), p) > 1000) return false;
    const q = query.trim().toLowerCase();
    if (q) {
      const label = (catRef.current[p.category]?.label || '').toLowerCase();
      if (!`${p.name} ${p.username || ''} ${p.description || ''} ${label}`.toLowerCase().includes(q)) return false;
    }
    return true;
  }, [cat, savedOnly, saved, tab, near, nearMe, origin, query]);

  // ---------- markers: only unclustered items currently loaded get a DOM node ----------
  const syncMarkers = useCallback(() => {
    const map = mapRef.current;
    if (!map || !map.getSource('bm-pins') || !map.isSourceLoaded('bm-pins')) return;
    const keep = new Set();
    for (const f of map.querySourceFeatures('bm-pins')) {
      if (f.properties.cluster) continue;
      const id = f.properties.id;
      if (keep.has(id) || keep.size > 400) continue;
      keep.add(id);
      if (markers.current.has(id)) continue;
      const p = pins.current.get(id);
      if (!p) continue;
      const { style, getPinImage: img } = pinOpts.current;
      const m = buildMarker(p, catRef.current[p.category], (x) => selectRef.current(x), { style, image: img?.(p) || null });
      m.el.dataset.ll = `${p.lng},${p.lat}`;
      const marker = new maplibregl.Marker({ element: m.el, anchor: 'bottom', subpixelPositioning: true }).setLngLat([p.lng, p.lat]).addTo(map);
      markers.current.set(id, { marker, inner: m.inner });
    }
    for (const [id, m] of markers.current) if (!keep.has(id)) { m.marker.remove(); markers.current.delete(id); }
    rootRef.current?.classList.toggle('bm-many', markers.current.size > 60); // many pins on screen: keep them still
  }, []);
  const clearMarkers = useCallback(() => {
    for (const m of markers.current.values()) m.marker.remove();
    markers.current.clear();
  }, []);

  // ---------- app layers, re-added after each style change ----------
  const addLayers = useCallback(() => {
    const map = mapRef.current;
    if (!map || map.getSource('bm-pins')) return;
    const d = data.current;
    map.addSource('bm-radius', { type: 'geojson', data: d.radius });
    map.addLayer({ id: 'bm-radius-fill', type: 'fill', source: 'bm-radius', paint: { 'fill-color': '#FF7000', 'fill-opacity': 0.08 } });
    map.addLayer({ id: 'bm-radius-line', type: 'line', source: 'bm-radius', paint: { 'line-color': '#FF7000', 'line-width': 1.6, 'line-dasharray': [2, 2] } });
    map.addSource('bm-heat', { type: 'geojson', data: d.heat });
    map.addLayer({
      id: 'bm-heat', type: 'heatmap', source: 'bm-heat', maxzoom: 18, layout: { visibility: heatRef.current ? 'visible' : 'none' },
      paint: {
        'heatmap-weight': ['interpolate', ['linear'], ['get', 'w'], 0, 0, 10, 1],
        'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 10, 0.8, 17, 2.2],
        'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 10, 16, 17, 70],
        'heatmap-opacity': 0.72,
        'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(255,112,0,0)', 0.3, 'rgba(255,112,0,0.35)', 0.65, 'rgba(255,112,0,0.7)', 1, '#F5E8D5'],
      },
    }, 'building-3d');
    // texturas reales del paquete BRUNO (pasto y agua) encima de los colores planos, de cerca
    addTextureLayers(map, themeRef.current);
    // árboles low-poly en 3D sobre parques y calles (como la maqueta de referencia)
    try { if (!map.getLayer('bm-trees')) map.addLayer(createTreesLayer(maplibregl, { theme: themeRef.current }), map.getLayer('water-name') ? 'water-name' : undefined); } catch { /* sin WebGL suficiente: el mapa sigue sin árboles */ }
    map.addSource('bm-route', { type: 'geojson', data: d.route });
    map.addLayer({ id: 'bm-route-casing', type: 'line', source: 'bm-route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#333333', 'line-width': 11, 'line-opacity': 0.55 } });
    map.addLayer({ id: 'bm-route', type: 'line', source: 'bm-route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#FF7000', 'line-width': 6 } });
    map.addSource('bm-pins', { type: 'geojson', data: d.pins, cluster: true, clusterRadius: 48, clusterMaxZoom: 16 });
    map.addLayer({
      id: 'bm-cluster-halo', type: 'circle', source: 'bm-pins', filter: ['has', 'point_count'],
      paint: { 'circle-color': '#FF7000', 'circle-opacity': 0.22, 'circle-radius': ['step', ['get', 'point_count'], 26, 10, 32, 40, 40] },
    });
    map.addLayer({
      id: 'bm-clusters', type: 'circle', source: 'bm-pins', filter: ['has', 'point_count'],
      paint: { 'circle-color': '#FF7000', 'circle-radius': ['step', ['get', 'point_count'], 18, 10, 23, 40, 29], 'circle-stroke-width': 2.5, 'circle-stroke-color': 'rgba(255,255,255,0.9)' },
    });
    // Burbuja: reflejo especular arriba a la izquierda (mismo lenguaje que los botones de la app)
    map.addLayer({
      id: 'bm-cluster-gloss', type: 'circle', source: 'bm-pins', filter: ['has', 'point_count'],
      paint: {
        'circle-color': '#FFFFFF', 'circle-opacity': 0.5, 'circle-blur': 0.7,
        'circle-radius': ['step', ['get', 'point_count'], 7, 10, 9, 40, 11],
        'circle-translate': [-7, -7],
      },
    });
    map.addLayer({
      id: 'bm-cluster-count', type: 'symbol', source: 'bm-pins', filter: ['has', 'point_count'],
      layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Regular'], 'text-size': 14, 'text-allow-overlap': true },
      paint: { 'text-color': '#FFFFFF', 'text-halo-color': 'rgba(0,0,0,.15)', 'text-halo-width': 0.6 },
    });
  }, []);
  const heatRef = useRef(heat);
  heatRef.current = heat;

  const refreshInView = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const b = map.getBounds();
    const o = origin();
    setInView([...pins.current.values()]
      .filter((p) => b.contains([p.lng, p.lat]) && matches(p))
      .map((p) => ({ ...p, dist: distanceM(o, p) }))
      .sort((a, z) => (z.isLive - a.isLive) || a.dist - z.dist)
      .slice(0, 60));
  }, [matches, origin]);

  // ---------- data: visible area only, cached by id, stale requests cancelled ----------
  const load = useCallback(async () => {
    const map = mapRef.current;
    if (!map || !api) return;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const b = map.getBounds();
    const box = { south: b.getSouth(), north: b.getNorth(), west: b.getWest(), east: b.getEast() };
    const res = await Promise.allSettled([api.fetchPins?.(box, ctrl.signal), api.fetchStories?.(box, ctrl.signal)]);
    if (ctrl.signal.aborted) return;
    let changed = false;
    for (const r of res) {
      if (r.status !== 'fulfilled' || !Array.isArray(r.value)) continue;
      for (const p of r.value) {
        if (!p || pins.current.has(p.id)) continue;
        pins.current.set(p.id, p);
        changed = true;
      }
    }
    if (changed) setVersion((v) => v + 1);
  }, [api]);

  // ---------- map init ----------
  useEffect(() => {
    const map = new maplibregl.Map({
      container: mapEl.current,
      style: brunoStyle(themeRef.current, { ...styleOpts.current, poiClasses: poiRef.current }),
      center, zoom, minZoom: 2, maxZoom: 19,
      maxBounds,
      pitch: initCam.current.p ?? (start3D ? 62 : 0), bearing: initCam.current.b ?? (start3D ? -18 : 0),
      touchPitch: true, dragRotate: true, touchZoomRotate: true, pitchWithRotate: true,
      attributionControl: { compact: true },
      fadeDuration: 150,
      canvasContextAttributes: { antialias: true }, // bordes limpios en edificios 3D y rutas
      pixelRatio: Math.min(window.devicePixelRatio || 1, 2), // 3x phones draw at 2x: much less GPU work, same sharpness
      maxTileCacheSize: 120,
      refreshExpiredTiles: false,
      maxPitch: 70,
      cooperativeGestures: false,
    });
    mapRef.current = map;
    if (process.env.REACT_APP_DEMO === '1') window.__bm = map; // solo demo: pruebas de anclaje de pines
    ensurePinDefs();
    map.on('movestart', () => rootRef.current?.classList.add('bm-moving'));
    map.on('moveend', () => rootRef.current?.classList.remove('bm-moving'));
    map.addControl(new maplibregl.ScaleControl({ maxWidth: 88, unit: 'metric' }), 'bottom-left');

    // BRUNO public-place badges, drawn on demand (no image files)
    map.on('styleimagemissing', (e) => {
      if (!e.id.startsWith('bm-poi-')) return;
      const cls = e.id.slice(7);
      const def = POI[cls];
      if (!def) return;
      if (!map.hasImage(e.id)) map.addImage(e.id, poiBadgeImage(def.icon, themeRef.current), { pixelRatio: 2 });
    });

    let raf = 0;
    const sync = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; syncMarkers(); }); };
    let t = 0;
    const moveEnd = () => { sync(); clearTimeout(t); t = setTimeout(load, 220); };
    map.on('style.load', addLayers);
    map.on('sourcedata', (e) => { if (e.sourceId === 'bm-pins' && e.isSourceLoaded) sync(); });
    map.on('zoom', sync);
    map.on('moveend', moveEnd);
    map.on('rotate', () => setBearing(map.getBearing()));
    map.on('pitchend', () => setIs3D(map.getPitch() > 8));
    let hinted = store.get('bruno-map-hint', false);
    map.on('touchstart', (e) => {
      if (hinted || e.originalEvent.touches?.length !== 1) return;
      hinted = true;
      store.set('bruno-map-hint', true);
      flash(S.gesture);
    });
    map.on('zoomend', () => { const z = map.getZoom(); setZoomCls(z >= 16 ? 'bm-z16' : z >= 15 ? 'bm-z15' : ''); });

    map.on('click', 'bm-clusters', async (e) => {
      const f = e.features?.[0];
      if (!f) return;
      try {
        const z = await map.getSource('bm-pins').getClusterExpansionZoom(f.properties.cluster_id);
        map.easeTo({ center: f.geometry.coordinates, zoom: z + 0.2, duration: 550 });
      } catch { map.easeTo({ center: f.geometry.coordinates, zoom: map.getZoom() + 2 }); }
    });
    map.on('click', 'bm-poi', (e) => {
      const f = e.features?.[0];
      if (!f || dropRef.current) return;
      const [lng, lat] = f.geometry.coordinates;
      setSelected(null);
      setPoi({ id: `poi-${lng}-${lat}`, lng, lat, name: f.properties.name || '', cls: f.properties.class, subclass: f.properties.subclass });
      map.easeTo({ center: [lng, lat], duration: 500 });
    });
    for (const id of ['bm-clusters', 'bm-poi']) {
      map.on('mouseenter', id, () => { map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', id, () => { map.getCanvas().style.cursor = ''; });
    }
    map.on('click', (e) => {
      const layers = ['bm-clusters', 'bm-poi'].filter((l) => map.getLayer(l));
      if (layers.length && map.queryRenderedFeatures(e.point, { layers }).length) return;
      if (dropRef.current) {
        dropRef.current = false;
        setDropMode(false);
        const pos = { lat: e.lngLat.lat, lng: e.lngLat.lng };
        draftRef.current?.remove();
        draftRef.current = new maplibregl.Marker({ element: buildDraftMarker(), anchor: 'bottom', subpixelPositioning: true }).setLngLat([pos.lng, pos.lat]).addTo(map);
        Promise.resolve(onAddPin?.(pos)).then((created) => {
          draftRef.current?.remove();
          draftRef.current = null;
          if (created?.id) { pins.current.set(created.id, created); setVersion((v) => v + 1); }
        });
        return;
      }
      setSelected(null);
      setPoi(null);
      setLayersOpen(false);
    });
    map.once('load', () => { load(); onMapReady?.(map); });
    if (autoLocate) watchRef.current(); // pedir la ubicación ya, en paralelo con la carga del estilo y las teselas
    // recordar la cámara para abrir al instante la próxima vez
    if (!centerProp) map.on('moveend', () => { const c = map.getCenter(); store.set('bruno-map-cam', { c: [+c.lng.toFixed(5), +c.lat.toFixed(5)], z: +map.getZoom().toFixed(2), p: Math.round(map.getPitch()), b: Math.round(map.getBearing()) }); });
    api?.fetchCategories?.().then(setCategories).catch(() => {});

    // keep the map (and every pin) exact when its container changes size
    const ro = new ResizeObserver(() => {
      map.resize();
      if (rootRef.current) setNarrow(rootRef.current.clientWidth < 720);
    });
    ro.observe(rootRef.current);

    return () => {
      ro.disconnect();
      clearTimeout(t);
      cancelAnimationFrame(raf);
      abortRef.current?.abort();
      clearMarkers();
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // push filtered data into the map
  useEffect(() => {
    const all = [...pins.current.values()];
    const pt = (p, properties) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [p.lng, p.lat] }, properties });
    data.current.pins = { type: 'FeatureCollection', features: all.filter(matches).map((p) => pt(p, { id: p.id })) };
    data.current.heat = { type: 'FeatureCollection', features: all.map((p) => pt(p, { w: (p.trending ? 6 : 0) + (p.isLive ? 4 : 0) + Math.min(p.score || 1, 5) * 0.5 })) };
    const map = mapRef.current;
    map?.getSource('bm-pins')?.setData(data.current.pins);
    map?.getSource('bm-heat')?.setData(data.current.heat);
    clearMarkers();
    refreshInView();
  }, [version, matches, clearMarkers, refreshInView]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return undefined;
    map.on('moveend', refreshInView);
    return () => { map.off('moveend', refreshInView); };
  }, [refreshInView]);

  useEffect(() => {
    for (const [id, m] of markers.current) m.inner.classList.toggle('is-selected', selected?.id === id);
  }, [selected, inView]);

  useEffect(() => {
    if (!initialPinId || selected) return;
    const p = pins.current.get(String(initialPinId));
    if (p) selectRef.current(p);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, initialPinId]);

  // theme
  const firstTheme = useRef(true);
  useEffect(() => {
    store.set('bruno-map-theme', theme);
    if (firstTheme.current) { firstTheme.current = false; return; }
    clearMarkers();
    mapRef.current?.setStyle(brunoStyle(theme, { ...styleOpts.current, poiClasses: poiRef.current }), { diff: false });
  }, [theme, clearMarkers]);

  // public places filter + heat visibility
  useEffect(() => {
    store.set('bruno-map-poi', [...poiOn]);
    const map = mapRef.current;
    const apply = () => {
      if (map.getLayer('bm-poi')) map.setFilter('bm-poi', ['in', ['get', 'class'], ['literal', poiClasses]]);
      if (map.getLayer('bm-heat')) map.setLayoutProperty('bm-heat', 'visibility', heat ? 'visible' : 'none');
    };
    if (!map) return;
    if (map.isStyleLoaded()) apply(); else map.once('idle', apply);
  }, [poiOn, poiClasses, heat, theme]);

  useEffect(() => { store.set('bruno-map-saved', [...saved]); }, [saved]);
  const firstPins = useRef(true);
  useEffect(() => {
    if (showPinStyleSwitch) store.set('bruno-map-pins', pinStyle);
    if (firstPins.current) { firstPins.current = false; return; }
    clearMarkers();
    mapRef.current?.triggerRepaint();
    requestAnimationFrame(() => mapRef.current?.fire('moveend'));
  }, [pinStyle, clearMarkers, showPinStyleSwitch]);

  // keep the sheet height in a CSS variable so controls never overlap it
  useEffect(() => {
    const el = sheetRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => rootRef.current?.style.setProperty('--bm-sheet-h', `${el.offsetHeight}px`));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // ---------- camera padding: center things in the part of the map you can see ----------
  const padding = useCallback(() => {
    const sheetH = sheetRef.current?.offsetHeight || 0;
    if (narrow) return { top: 120, bottom: Math.round((rootRef.current?.clientHeight || 600) * 0.5), left: 30, right: 30 };
    return { top: 120, bottom: sheetH + 30, left: 420, right: 80 };
  }, [narrow]);

  // ---------- route ----------
  const setRouteData = (fc) => { data.current.route = fc; mapRef.current?.getSource('bm-route')?.setData(fc); };
  const clearRoute = useCallback(() => { setRouteData(EMPTY); setRoute(null); }, []);
  const showRoute = useCallback(async (p) => {
    const o = origin();
    let geometry = { type: 'LineString', coordinates: [[o.lng, o.lat], [p.lng, p.lat]] };
    let meters = distanceM(o, p) * 1.3;
    let secs = null;
    if (routingUrl) {
      try {
        const j = await (await fetch(`${routingUrl}/${o.lng},${o.lat};${p.lng},${p.lat}?overview=full&geometries=geojson`)).json();
        if (j.routes?.[0]) ({ geometry, distance: meters, duration: secs } = j.routes[0]);
      } catch { flash(S.routeFail); }
    }
    setRouteData({ type: 'FeatureCollection', features: [{ type: 'Feature', geometry, properties: {} }] });
    setRoute({ id: p.id, meters, drive: secs ?? meters / 9, walk: meters / 1.35 });
    const bounds = geometry.coordinates.reduce((bb, c) => bb.extend(c), new maplibregl.LngLatBounds(geometry.coordinates[0], geometry.coordinates[0]));
    mapRef.current?.fitBounds(bounds, { padding: padding(), duration: 900, maxZoom: 17 });
  }, [origin, routingUrl, flash, S.routeFail, padding]);

  // ---------- selection ----------
  const select = useCallback((p) => {
    setSelected(p);
    setPoi(null);
    setSearchOpen(false);
    setLayersOpen(false);
    setPanelFull(false);
    setSection(null);
    setItems(null);
    clearRoute();
    mapRef.current?.easeTo({ center: [p.lng, p.lat], zoom: Math.max(mapRef.current.getZoom(), 16), padding: padding(), duration: 700 });
    if (api?.fetchCardItems && p.kind !== 'story') {
      setItems('loading');
      api.fetchCardItems(p).then((r) => setItems((cur) => (cur === 'loading' ? r || {} : cur))).catch(() => setItems({}));
    }
  }, [clearRoute, padding, api]);
  selectRef.current = select;

  useEffect(() => {
    const k = (e) => {
      if (e.key !== 'Escape') return;
      setSelected(null); setPoi(null); setSearchOpen(false); setLayersOpen(false);
      setDropMode(false); dropRef.current = false;
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  // ---------- location ----------
  const placeYou = useCallback((pos, heading) => {
    if (!youRef.current) youRef.current = new maplibregl.Marker({ element: buildYouMarker(), anchor: 'center', subpixelPositioning: true, rotationAlignment: 'map' }).setLngLat([pos.lng, pos.lat]).addTo(mapRef.current);
    else youRef.current.setLngLat([pos.lng, pos.lat]);
    const el = youRef.current.getElement();
    const ok = Number.isFinite(heading);
    el.classList.toggle('has-heading', ok);
    if (ok) youRef.current.setRotation(heading);
  }, []);
  const fallbackLocation = useCallback((then) => {
    if (!demoLocation) { flash(S.locationOff); const c = mapRef.current.getCenter(); then?.({ lat: c.lat, lng: c.lng }); return; }
    setYou(demoLocation);
    placeYou(demoLocation);
    flash(S.demoYou);
    then?.(demoLocation);
  }, [demoLocation, placeYou, flash, S.locationOff, S.demoYou]);

  // live position: asks permission once, then follows the user (and their heading when the phone reports it)
  // Modo seguir (como Apple/Google Maps): 2º toque en "mi ubicación" → la cámara te sigue y gira con tu rumbo; arrastrar lo apaga.
  const [follow, setFollow] = useState(false);
  const followRef = useRef(false);
  followRef.current = follow;
  const watchId = useRef(null);
  const watchRef = useRef(() => {});
  watchRef.current = () => {
    if (watchId.current != null) return;
    if (!navigator.geolocation) { fallbackLocation(); return; }
    let first = true;
    watchId.current = navigator.geolocation.watchPosition((g) => {
      const pos = { lat: g.coords.latitude, lng: g.coords.longitude };
      setYou(pos);
      placeYou(pos, g.coords.heading);
      store.set('bruno-map-you', { lat: +pos.lat.toFixed(5), lng: +pos.lng.toFixed(5) });
      if (first) {
        first = false;
        const m = mapRef.current;
        if (m) {
          const c = m.getCenter();
          const far = distanceM({ lat: c.lat, lng: c.lng }, pos);
          const z = Math.max(m.getZoom(), 15.5);
          if (far < 250) { /* ya estás en pantalla: solo el punto azul */ }
          else if (far > 15000 || !m.loaded()) m.jumpTo({ center: [pos.lng, pos.lat], zoom: z }); // salto directo: sin cargar teselas de todo el camino
          else m.easeTo({ center: [pos.lng, pos.lat], zoom: z, duration: 600 });
        }
      }
      else if (followRef.current) {
        const h = g.coords.heading;
        mapRef.current?.easeTo({ center: [pos.lng, pos.lat], ...(Number.isFinite(h) && (g.coords.speed || 0) > 0.6 ? { bearing: h } : {}), duration: 900, easing: (t) => t });
      }
    }, () => { if (watchId.current != null) navigator.geolocation.clearWatch(watchId.current); watchId.current = 'denied'; fallbackLocation(); },
    { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 });
  };
  useEffect(() => () => { if (typeof watchId.current === 'number') navigator.geolocation?.clearWatch(watchId.current); }, []);

  const locate = useCallback((then) => {
    const map = mapRef.current;
    const fly = (pos) => map.flyTo({ center: [pos.lng, pos.lat], zoom: Math.max(map.getZoom(), 16), duration: 900 });
    if (you) {
      const c = map.getCenter();
      const centered = Math.abs(c.lat - you.lat) < 0.0004 && Math.abs(c.lng - you.lng) < 0.0006;
      if (centered && !then) {
        setFollow((f) => {
          const on = !f;
          if (on) { map.easeTo({ center: [you.lng, you.lat], zoom: Math.max(map.getZoom(), 17), pitch: Math.max(map.getPitch(), 45), duration: 700 }); map.once('dragstart', () => setFollow(false)); if (watchId.current == null) watchRef.current(); }
          return on;
        });
        return;
      }
      fly(you); then?.(you); return;
    }
    if (!navigator.geolocation) { fallbackLocation((pos) => { fly(pos); then?.(pos); }); return; }
    navigator.geolocation.getCurrentPosition((g) => {
      const pos = { lat: g.coords.latitude, lng: g.coords.longitude };
      setYou(pos);
      placeYou(pos, g.coords.heading);
      fly(pos);
      then?.(pos);
      if (watchId.current == null) watchRef.current();
    }, () => fallbackLocation((pos) => { fly(pos); then?.(pos); }), { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 });
  }, [you, placeYou, fallbackLocation]);

  const toggleNear = () => {
    const set = (fc) => { data.current.radius = fc; mapRef.current?.getSource('bm-radius')?.setData(fc); };
    if (nearMe) { setNearMe(false); set(EMPTY); return; }
    locate((pos) => { set(circle(pos, 1000)); setNearMe(true); });
  };
  const toggle3D = () => {
    const map = mapRef.current;
    const on = !is3D;
    setIs3D(on);
    map?.easeTo({ pitch: on ? 62 : 0, bearing: on ? -20 : 0, zoom: on ? Math.max(map.getZoom(), 15.5) : map.getZoom(), duration: 900 });
  };

  // ---------- search: B-Cards first, then addresses (fetched only after 3 letters) ----------
  const pinHits = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return [...pins.current.values()].filter((p) => `${p.name} ${p.username || ''} ${catById[p.category]?.label || ''}`.toLowerCase().includes(q)).slice(0, 6);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, version, catById]);
  useEffect(() => {
    const q = query.trim();
    if (!geocodeUrl || q.length < 3) { setGeo([]); return undefined; }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const c = mapRef.current?.getCenter();
        const j = await (await fetch(`${geocodeUrl}?q=${encodeURIComponent(q)}&limit=4${c ? `&lat=${c.lat}&lon=${c.lng}` : ''}`, { signal: ctrl.signal })).json();
        setGeo((j.features || []).map((f) => ({
          name: f.properties.name || f.properties.street || q,
          sub: [f.properties.street, f.properties.city, f.properties.country].filter(Boolean).join(', '),
          lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1],
        })));
      } catch { /* aborted or offline */ }
    }, 350);
    return () => { ctrl.abort(); clearTimeout(t); };
  }, [query, geocodeUrl]);
  // Búsqueda de BRUNO fuera de la vista: B-Cards con dirección y tiendas del B-Mall en todo el mundo (api.searchPlaces opcional)
  const [remote, setRemote] = useState([]);
  useEffect(() => {
    const q = query.trim();
    if (!api.searchPlaces || q.length < 2) { setRemote([]); return undefined; }
    let alive = true;
    const t = setTimeout(() => {
      Promise.resolve(api.searchPlaces(q)).then((r) => { if (alive) setRemote((r || []).filter((x) => Number.isFinite(x.lat) && Number.isFinite(x.lng)).slice(0, 5)); }).catch(() => {});
    }, 250);
    return () => { alive = false; clearTimeout(t); };
  }, [query, api]);
  const remoteHits = remote.filter((r) => !pinHits.some((p) => p.name === r.name));
  const goTo = (g) => { mapRef.current?.flyTo({ center: [g.lng, g.lat], zoom: 16 }); setSearchOpen(false); };

  // ---------- actions ----------
  const toggleSave = (p) => setSaved((s) => { const n = new Set(s); if (n.has(p.id)) n.delete(p.id); else n.add(p.id); return n; });
  const share = async (p, url = shareUrl(p)) => {
    try {
      if (navigator.share) { await navigator.share({ title: p.name, url }); return; }
      await navigator.clipboard.writeText(url);
      flash(S.linkCopied);
    } catch { /* cancelled or blocked */ }
  };
  const closePanel = () => { setSelected(null); setPoi(null); clearRoute(); };
  const fmtMin = (s) => `${Math.max(1, Math.round(s / 60))} ${S.mins}`;
  const catLabel = (p) => (p.kind === 'story' ? S.tabs.stories : p.kind === 'event' ? S.tabs.events : catById[p.category]?.label || '');
  const thumbIcon = (p) => CATEGORY[p.category] || CATEGORY.place;

  const sel = selected ? { ...selected, dist: distanceM(origin(), selected) } : null;
  const poiSel = poi ? { ...poi, dist: distanceM(origin(), poi), def: POI[poi.cls] } : null;
  const sections = items && items !== 'loading' ? Object.entries(items).filter(([, v]) => Array.isArray(v) && v.length) : [];
  const activeSection = section && sections.find(([k]) => k === section) ? section : sections[0]?.[0];
  const panelOpen = Boolean(sel || poiSel);

  return (
    <div ref={rootRef} className={`bm-root bm-${theme} ${zoomCls} ${narrow ? 'bm-narrow' : ''} ${panelOpen ? 'bm-has-panel' : ''} ${dropMode ? 'bm-dropping' : ''} ${className}`}>
      <div ref={mapEl} className="bm-map" />

      {/* top bar */}
      <div className="bm-top">
        <div className="bm-bar">
          {onBack && <button type="button" className="bm-ib" onClick={onBack} aria-label="Back"><Icon d={UI.back} /></button>}
          <label className="bm-search">
            <Icon d={UI.search} size={17} />
            <input
              value={query}
              onChange={(e) => { setQuery(e.target.value); setSearchOpen(true); }}
              onFocus={() => setSearchOpen(true)}
              onKeyDown={(e) => { if (e.key === 'Enter') { if (pinHits[0]) select(pinHits[0]); else if (geo[0]) goTo(geo[0]); } }}
              placeholder={S.search}
              aria-label={S.search}
              enterKeyHint="search"
            />
            {query && <button type="button" className="bm-ib bm-ib--sm" onClick={() => { setQuery(''); setGeo([]); }} aria-label="Clear"><Icon d={UI.close} size={15} /></button>}
          </label>
          <button type="button" className={`bm-ib ${savedOnly ? 'is-on' : ''}`} onClick={() => setSavedOnly((v) => !v)} aria-pressed={savedOnly} aria-label={S.savedOnly} title={S.savedOnly}><Icon d={UI.bookmark} /></button>
        </div>

        {searchOpen && (pinHits.length > 0 || remoteHits.length > 0 || geo.length > 0) && (
          <div className="bm-suggest bm-glass" role="listbox">
            {pinHits.map((p) => (
              <button type="button" key={p.id} onClick={() => select(p)}>
                <span className="bm-tile"><Icon d={p.kind === 'story' ? UI.story : thumbIcon(p)} size={17} /></span>
                <span className="bm-two"><b>{p.name}</b><small>{catLabel(p)} · {S.connected}</small></span>
              </button>
            ))}
            {remoteHits.map((r, i) => (
              <button type="button" key={`r${i}`} onClick={() => goTo(r)}>
                <span className="bm-tile"><Icon d={r.kind === 'store' ? UI.bag : UI.pin} size={17} /></span>
                <span className="bm-two"><b>{r.name}</b><small>{r.sub ? `${r.sub} · ` : ''}{S.connected}</small></span>
              </button>
            ))}
            {geo.map((g, i) => (
              <button type="button" key={`g${i}`} onClick={() => goTo(g)}>
                <span className="bm-tile bm-tile--muted"><Icon d={UI.pin} size={17} /></span>
                <span className="bm-two"><b>{g.name}</b><small>{g.sub}</small></span>
              </button>
            ))}
          </div>
        )}

        {/* Fila 2 (como la referencia): Cerca de mí · Filtros. Las categorías y capas secundarias viven en Filtros */}
        <div className="bm-actions">
          <button type="button" className={`bm-act ${nearMe ? 'is-on' : ''}`} onClick={toggleNear} aria-pressed={nearMe}><Icon d={UI.locate} size={17} /> <span>{S.nearMe}</span></button>
          <button type="button" className={`bm-act ${filtersOpen || activeFilters ? 'is-on-soft' : ''}`} onClick={() => { setFiltersOpen((v) => !v); setLayersOpen(false); }} aria-expanded={filtersOpen}>
            <Icon d={UI.sliders} size={17} /> <span>{S.filters}</span>{activeFilters > 0 && <em className="bm-badge">{activeFilters}</em>}
          </button>
        </div>
      </div>

      {/* Filtros: categorías + tendencia + guardados */}
      {filtersOpen && (
        <div className="bm-filters bm-glass" role="dialog" aria-label={S.filters}>
          <div className="bm-layers__head"><b>{S.filters}</b><button type="button" className="bm-ib bm-ib--sm" onClick={() => setFiltersOpen(false)} aria-label="Close"><Icon d={UI.close} size={15} /></button></div>
          <p className="bm-kicker">{S.categories}</p>
          <div className="bm-chips bm-chips--wrap" role="toolbar" aria-label={S.categories}>
            {categories.map((c) => (
              <button type="button" key={c.id} className={`bm-chip ${cat === c.id ? 'is-on' : ''}`} onClick={() => setCat(cat === c.id ? null : c.id)} aria-pressed={cat === c.id}>
                {CATEGORY[c.id] ? <Icon d={CATEGORY[c.id]} size={15} /> : <span aria-hidden="true">{c.icon}</span>} {c.label}
              </button>
            ))}
          </div>
          <div className="bm-toggles">
            <button type="button" className={`bm-tog ${heat ? 'is-on' : ''}`} aria-pressed={heat} onClick={() => setHeat((v) => !v)}><Icon d={UI.flame} size={16} /> {S.heat}</button>
            <button type="button" className={`bm-tog ${savedOnly ? 'is-on' : ''}`} aria-pressed={savedOnly} onClick={() => setSavedOnly((v) => !v)}><Icon d={UI.bookmark} size={16} /> {S.savedOnly}</button>
          </div>
          <div className="bm-filters__foot">
            <button type="button" className="bm-b" onClick={() => { setCat(null); setHeat(false); setSavedOnly(false); }} disabled={!activeFilters}>{S.clear}</button>
            <button type="button" className="bm-b bm-b--primary" onClick={() => setFiltersOpen(false)}>{S.done}</button>
          </div>
        </div>
      )}

      {/* controls: una sola columna agrupada (3D · capas · + · − · mi ubicación); la brújula aparece solo al girar */}
      <div className="bm-controls" role="toolbar" aria-label={S.controls}>
        {(Math.abs(bearing) > 1 || is3D) && (
          <button type="button" className="bm-ctl" onClick={() => { setIs3D(false); mapRef.current?.easeTo({ bearing: 0, pitch: 0 }); }} aria-label="Reset north">
            <span style={{ transform: `rotate(${-bearing}deg)`, display: 'inline-flex' }}><Icon d={UI.compass} /></span>
          </button>
        )}
        {/* como la referencia: 3D + mi ubicación; capas (y zoom en computador) en una segunda píldora */}
        <div className="bm-ctl-group">
          <button type="button" className={`bm-ctl bm-ctl--labeled ${is3D ? 'is-on' : ''}`} onClick={toggle3D} aria-pressed={is3D} aria-label={S.threeD} title={S.threeD}><Icon d={UI.cube} /><small>3D</small></button>
          <span className="bm-ctl-sep" aria-hidden="true" />
          <button type="button" className={`bm-ctl ${follow ? 'is-on' : ''}`} onClick={() => locate()} aria-label={follow ? 'Following my location' : 'My location'} aria-pressed={follow} title={follow ? 'Te sigo · arrastra para soltar' : 'Mi ubicación · toca de nuevo para seguirte'}><Icon d={UI.locate} /></button>
        </div>
        <div className="bm-ctl-group">
          <button type="button" className={`bm-ctl ${layersOpen ? 'is-on' : ''}`} onClick={() => { setLayersOpen((v) => !v); setFiltersOpen(false); }} aria-expanded={layersOpen} aria-label={S.layers}><Icon d={UI.layers} /></button>
          <button type="button" className="bm-ctl bm-ctl-zoom" onClick={() => mapRef.current?.zoomIn()} aria-label="Zoom in"><Icon d={UI.plus} /></button>
          <button type="button" className="bm-ctl bm-ctl-zoom" onClick={() => mapRef.current?.zoomOut()} aria-label="Zoom out"><Icon d={UI.minus} /></button>
        </div>
      </div>
      {onAddPin && (
        <button type="button" className={`bm-fab ${dropMode ? 'is-on' : ''}`} onClick={() => { const n = !dropMode; setDropMode(n); dropRef.current = n; if (n) flash(S.dropPin); }} aria-label="Add B-Card pin">
          <Icon d={dropMode ? UI.close : UI.plus} size={24} sw={2.4} />
        </button>
      )}

      {/* layers panel */}
      {layersOpen && (
        <div className="bm-layers bm-glass" role="dialog" aria-label={S.layers}>
          <div className="bm-layers__head"><b>{S.layers}</b><button type="button" className="bm-ib bm-ib--sm" onClick={() => setLayersOpen(false)} aria-label="Close"><Icon d={UI.close} size={15} /></button></div>
          {showPinStyleSwitch && (
            <>
              <p className="bm-kicker">{S.pinStyle}</p>
              <div className="bm-seg" role="radiogroup">
                {['glass', 'crystal', 'hologram'].map((k) => (
                  <button type="button" role="radio" key={k} aria-checked={pinStyle === k} className={pinStyle === k ? 'is-on' : ''} onClick={() => setPinStyle(k)}>{S.pinStyles[k]}</button>
                ))}
              </div>
            </>
          )}
          <p className="bm-kicker">{S.mapTheme}</p>
          <div className="bm-seg" role="radiogroup">
            {['light', 'dark'].map((k) => (
              <button type="button" role="radio" key={k} aria-checked={theme === k} className={theme === k ? 'is-on' : ''} onClick={() => setTheme(k)}>{k === 'light' ? S.day : S.night}</button>
            ))}
          </div>
          <p className="bm-kicker">{S.publicPlaces}</p>
          <div className="bm-toggles">
            {POI_GROUPS.map((g) => (
              <button type="button" key={g.id} className={`bm-tog ${poiOn.has(g.id) ? 'is-on' : ''}`} aria-pressed={poiOn.has(g.id)}
                onClick={() => setPoiOn((s) => { const n = new Set(s); if (n.has(g.id)) n.delete(g.id); else n.add(g.id); return n; })}>
                <Icon d={POI[g.classes[0]].icon} size={16} /> {g.label}
              </button>
            ))}
          </div>
          <p className="bm-fine">{S.osm}</p>
        </div>
      )}

      {/* B-Card panel (v1 layout + connected BRUNO items) */}
      {sel && (
        <aside className={`bm-panel bm-glass ${panelFull ? 'is-full' : ''}`} aria-label={sel.name}>
          <button type="button" className="bm-grab" onClick={() => setPanelFull((v) => !v)} aria-label="Expand" />
          <div className="bm-cover" style={{ '--c': sel.isLive ? '#E5332A' : catById[sel.category]?.color || '#FF7000' }}>
            {sel.image
              ? <img src={sel.image} alt="" loading="lazy" decoding="async" />
              : <span className="bm-cover__icon">{sel.kind === 'story' ? initials(sel.name) : <Icon d={thumbIcon(sel)} size={52} sw={1.8} />}</span>}
            {sel.isLive && <span className="bm-cover__pill bm-cover__pill--live">● LIVE · {sel.viewers} {S.watching}</span>}
            {sel.kind === 'event' && sel.dateLabel && <span className="bm-cover__pill">{sel.dateLabel}</span>}
            <button type="button" className="bm-ib bm-ib--glass bm-cover__x" onClick={closePanel} aria-label="Close"><Icon d={UI.close} size={16} /></button>
          </div>
          <div className="bm-panel__body">
            <h2 className="bm-title">
              {sel.name}
              {sel.hasBCard && <span className="bm-verified" title="B-Card"><Icon d={UI.check} size={11} sw={3.2} /></span>}
            </h2>
            <p className="bm-meta">
              <span>{catLabel(sel)}</span>
              {sel.rating ? <span>★ {sel.rating.toFixed(1)} <small>({sel.reviews} {S.reviews})</small></span> : null}
              <span>{fmtDist(sel.dist)}</span>
              {sel.openNow != null && <span className={sel.openNow ? 'bm-ok' : 'bm-no'}>{sel.openNow ? S.openNow : S.closed}</span>}
              {sel.trending && <span className="bm-hot">🔥 {S.trending}</span>}
            </p>
            {sel.address && <p className="bm-addr">{sel.address}</p>}
            {sel.description && <p className="bm-desc">{sel.description}</p>}
            {route?.id === sel.id && (
              <p className="bm-route"><Icon d={UI.route} size={14} /> {fmtDist(route.meters)} · {fmtMin(route.drive)} {S.drive} · {fmtMin(route.walk)} {S.walk}</p>
            )}
            <div className="bm-row">
              {sel.isLive && <button type="button" className="bm-b bm-b--primary" onClick={() => onOpenItem?.('lives', { id: sel.id, title: sel.name }, sel)}>{S.watchLive}</button>}
              {sel.kind === 'story' && <button type="button" className="bm-b bm-b--primary" onClick={() => onOpenItem?.('stories', { id: sel.id, title: sel.name }, sel)}>{S.viewStory}</button>}
              <button type="button" className={`bm-b ${!sel.isLive && sel.kind !== 'story' ? 'bm-b--primary' : ''}`} onClick={() => showRoute(sel)}><Icon d={UI.route} size={16} /> {S.directions}</button>
              {sel.kind !== 'story' && <button type="button" className="bm-b" onClick={() => (onOpenBCard || onOpenProfile)?.(sel)}><Icon d={UI.card} size={16} /> {S.bcard}</button>}
              <button type="button" className={`bm-b ${saved.has(sel.id) ? 'is-on' : ''}`} onClick={() => toggleSave(sel)} aria-pressed={saved.has(sel.id)}><Icon d={UI.bookmark} size={16} /> {saved.has(sel.id) ? S.saved : S.save}</button>
              <button type="button" className="bm-b" onClick={() => share(sel)}><Icon d={UI.share} size={16} /> {S.share}</button>
              {sel.phone && <a className="bm-b" href={`tel:${sel.phone.replace(/[^+\d]/g, '')}`}><Icon d={UI.phone} size={16} /> {S.call}</a>}
              {sel.whatsapp && <a className="bm-b" href={`https://wa.me/${sel.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noreferrer"><Icon d={UI.whatsapp} size={16} /> {S.whatsapp}</a>}
            </div>
            {sel.username && <button type="button" className="bm-handle" onClick={() => (onOpenProfile || onOpenBCard)?.(sel)}>@{sel.username}</button>}

            {items === 'loading' && <p className="bm-fine">{S.loading}</p>}
            {sections.length > 0 && (
              <section className="bm-conn" aria-label={S.connected}>
                <div className="bm-conn__tabs" role="tablist">
                  {sections.map(([k, v]) => (
                    <button type="button" role="tab" key={k} aria-selected={activeSection === k} className={activeSection === k ? 'is-on' : ''} onClick={() => setSection(k)}>
                      <Icon d={SECTION_ICON[k] || UI.card} size={14} /> {S.sections[k] || k} <small>{v.length}</small>
                    </button>
                  ))}
                </div>
                <div className="bm-conn__row">
                  {(items[activeSection] || []).map((it) => (
                    <button type="button" key={it.id} className={`bm-thumb bm-thumb--${activeSection}`} onClick={() => onOpenItem?.(activeSection, it, sel)}>
                      <span className="bm-thumb__img">
                        {it.thumb ? <img src={it.thumb} alt="" loading="lazy" decoding="async" /> : <Icon d={SECTION_ICON[activeSection] || UI.card} size={22} />}
                        {activeSection === 'lives' && <em>LIVE</em>}
                      </span>
                      <b>{it.title}</b>
                      <small>{it.price || it.subtitle || it.date || ''}</small>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>
        </aside>
      )}

      {/* public place panel */}
      {poiSel && (
        <aside className="bm-panel bm-panel--poi bm-glass" aria-label={poiSel.name || poiSel.def?.label}>
          <button type="button" className="bm-grab" aria-hidden="true" tabIndex={-1} />
          <div className="bm-poi">
            <span className="bm-poi__badge"><Icon d={poiSel.def?.icon || UI.pin} size={24} /></span>
            <div className="bm-poi__names">
              <h2>{poiSel.name || poiSel.def?.label || S.publicPlace}</h2>
              <p><span>{poiSel.def?.label?.replace(/s$/, '') || S.publicPlace}</span><span>{fmtDist(poiSel.dist)}</span></p>
            </div>
            <button type="button" className="bm-ib" onClick={closePanel} aria-label="Close"><Icon d={UI.close} size={16} /></button>
          </div>
          <div className="bm-panel__body">
            {route?.id === poiSel.id && <p className="bm-route"><Icon d={UI.route} size={14} /> {fmtDist(route.meters)} · {fmtMin(route.drive)} {S.drive} · {fmtMin(route.walk)} {S.walk}</p>}
            <div className="bm-row">
              <button type="button" className="bm-b bm-b--primary" onClick={() => showRoute(poiSel)}><Icon d={UI.route} size={16} /> {S.directions}</button>
              <button type="button" className="bm-b" onClick={() => share(poiSel, `https://www.openstreetmap.org/?mlat=${poiSel.lat}&mlon=${poiSel.lng}#map=18/${poiSel.lat}/${poiSel.lng}`)}><Icon d={UI.share} size={16} /> {S.share}</button>
            </div>
            <p className="bm-fine">{S.publicPlace} · {S.osm}</p>
          </div>
        </aside>
      )}

      {/* ficha de vidrio (referencia): el lugar más cercano o destacado, con «Ver»; la flecha abre la lista */}
      {!sheetOpen && !sel && !poiSel && inView.length > 0 && (() => {
        const f = inView.find((x) => x.hasMall || x.category === 'commerce') || inView[0];
        return (
          <div className="bm-feature" data-testid="map-feature" {...swipeProps}>
            <span className="bm-two"><b>{f.name}</b><small>{catLabel(f)} · {fmtDist(f.dist)}</small></span>
            <button type="button" className="bm-feature__list" onClick={() => setSheetOpen(true)} aria-label={S.itemsOnMap(inView.length)} data-testid="map-feature-list"><Icon d={UI.chevron} size={18} /></button>
            <button type="button" className="bm-feature__go" onClick={() => select(f)} data-testid="map-feature-view">{S.view}</button>
          </div>
        );
      })()}

      {/* bottom sheet */}
      <section ref={sheetRef} className={`bm-sheet bm-glass ${sheetOpen ? 'is-open' : 'is-tucked'}`} data-testid="map-sheet" {...swipeProps}>
        <button type="button" className="bm-sheet__grab" onClick={() => setSheetOpen((v) => !v)} aria-label={sheetOpen ? 'Collapse' : 'Expand'} />
        <header className="bm-sheet__head">
          <button type="button" className="bm-sheet__toggle" onClick={() => setSheetOpen((v) => !v)} aria-expanded={sheetOpen}>
            <b>{you ? S.nearby(inView.length) : S.itemsOnMap(inView.length)}</b>
            <span className={`bm-chev ${sheetOpen ? '' : 'is-up'}`}><Icon d={UI.chevron} size={16} /></span>
          </button>
          <div className="bm-tabs" role="tablist">
            {Object.keys(TAB_TEST).map((k) => (
              <button type="button" role="tab" key={k} aria-selected={tab === k} className={`bm-tab ${tab === k ? 'is-on' : ''}`}
                onClick={() => { setTab(k); if (k === 'storiesNear' && !you) locate(); }}>
                {k === 'live' && <span className="bm-dot" />}{S.tabs[k]}
              </button>
            ))}
          </div>
        </header>
        {sheetOpen && (
          <div className="bm-list">
            {inView.length === 0 && <p className="bm-empty">{S.empty}</p>}
            {inView.map((p) => (
              <button
                type="button" key={p.id} className={`bm-item ${selected?.id === p.id ? 'is-on' : ''}`} onClick={() => select(p)}
                onMouseEnter={() => markers.current.get(p.id)?.inner.classList.add('is-hover')}
                onMouseLeave={() => markers.current.get(p.id)?.inner.classList.remove('is-hover')}
              >
                <span className={`bm-item__av ${p.kind === 'story' ? 'is-story' : ''} ${p.kind === 'event' ? 'is-event' : ''}`}>
                  {getPinImage(p) ? <img src={getPinImage(p)} alt="" loading="lazy" decoding="async" /> : p.kind === 'story' ? initials(p.name) : <Icon d={thumbIcon(p)} size={19} />}
                </span>
                <span className="bm-two">
                  <b>{p.name}</b>
                  <small>
                    {p.isLive ? <em className="bm-live-txt">● LIVE</em> : catLabel(p)} · {fmtDist(p.dist)}{p.rating ? ` · ★ ${p.rating.toFixed(1)}` : ''}
                  </small>
                </span>
                {p.hasMall && <span className="bm-item__mall" title="B-Mall"><Icon d={UI.bag} size={13} /></span>}
              </button>
            ))}
          </div>
        )}
      </section>

      {toast && <div className="bm-toast" role="status">{toast}</div>}
    </div>
  );
}
