// BRUNO map style for MapLibre, on OpenStreetMap vector tiles (OpenMapTiles schema).
// Themes: "dark" (graphite night) and "light" (cream day).
// Brand: orange #FF7000 · white #FFFFFF · graphite #333333 · cream beige #F5E8D5.

export const DEFAULT_TILES_URL = 'https://tiles.openfreemap.org/planet';
export const DEFAULT_GLYPHS_URL = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';

export const PALETTES = {
  dark: {
    bg: '#1C1C1C', water: '#16262C', waterLine: '#1F3640', waterEdge: '#2A2A2A', sky: '#151A1F', horizon: '#2A2622', light: '#FFE7CF', park: '#1E2A20', wood: '#1B271D',
    residential: '#202020', commercial: '#232120', special: '#24201E',
    roadMinor: '#2E2E2E', roadSecondary: '#3A3A3A', roadPrimary: '#4A3626',
    roadMajor: '#FF7000', roadMajorOpacity: 0.7, casing: '#141414', path: '#3A3A3A', rail: '#3d3d3d',
    building: '#292929', buildingTop: '#333333',
    label: '#A8A8A8', labelStrong: '#F5E8D5', halo: '#1C1C1C', waterLabel: '#5E8FA0', poiLabel: '#F5E8D5',
  },
  // Día: maqueta crema como la referencia (edificios crema, parques verdes, agua turquesa, calles claras)
  light: {
    // paleta de día del paquete BRUNO-Materiales (mapDayPalette)
    bg: '#F4ECDF', water: '#9AD1E2', waterLine: '#86C5D8', waterEdge: '#FBF3E8', park: '#B9D795', wood: '#A9CD85',
    residential: '#F3E9DC', commercial: '#F2E7D8', special: '#F3E8DA',
    roadMinor: '#FFFCF5', roadSecondary: '#FFFCF5', roadPrimary: '#FFFAF2',
    roadMajor: '#FFF3E4', roadMajorOpacity: 1, casing: '#E4D2BA', path: '#E2CFB4', rail: '#D6C2A6',
    building: '#F6E9D5', buildingTop: '#FFF4E4',
    label: '#8A7A68', labelStrong: '#4A4036', halo: '#FBF4EA', waterLabel: '#3E7A8E', poiLabel: '#4A4036',
    sky: '#A8D5EF', horizon: '#E8F4FA', light: '#FFF6EA',
  },
};

const w = (stops) => ['interpolate', ['exponential', 1.6], ['zoom'], ...stops];
const cls = (list) => ['match', ['get', 'class'], list, true, false];
const notTunnel = ['!=', ['get', 'brunnel'], 'tunnel'];

export function brunoStyle(theme = 'dark', opts = {}) {
  const p = PALETTES[theme] || PALETTES.dark;
  const font = ['Noto Sans Regular'];
  const source = opts.tiles
    ? { type: 'vector', tiles: opts.tiles, minzoom: opts.minzoom ?? 0, maxzoom: opts.maxzoom ?? 14, bounds: opts.bounds, attribution: '© OpenStreetMap contributors' }
    : { type: 'vector', url: opts.tilesUrl || DEFAULT_TILES_URL, attribution: '© OpenStreetMap contributors' };
  const poiClasses = opts.poiClasses || [];
  const line = (id, classes, color, width, extra = {}) => ({
    id, type: 'line', source: 'bruno', 'source-layer': 'transportation',
    filter: ['all', cls(classes), notTunnel],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': color, 'line-width': width, ...extra },
  });

  return {
    version: 8,
    name: `BRUNO ${theme}`,
    glyphs: opts.glyphsUrl || DEFAULT_GLYPHS_URL,
    sources: { bruno: source },
    // Luz suave y cálida sobre los volúmenes, y cielo con horizonte (se ve al inclinar el mapa)
    light: { anchor: 'viewport', color: p.light || '#FFFFFF', intensity: theme === 'light' ? 0.18 : 0.4, position: [1.25, 210, 35] },
    sky: { 'sky-color': p.sky, 'horizon-color': p.horizon, 'sky-horizon-blend': 0.55, 'horizon-fog-blend': 0.6, 'fog-color': p.horizon, 'fog-ground-blend': 0.75, 'atmosphere-blend': 0 },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': p.bg } },
      { id: 'landuse-res', type: 'fill', source: 'bruno', 'source-layer': 'landuse', filter: cls(['residential', 'suburb', 'neighbourhood']), paint: { 'fill-color': p.residential } },
      { id: 'landuse-com', type: 'fill', source: 'bruno', 'source-layer': 'landuse', filter: cls(['commercial', 'retail', 'industrial', 'railway']), paint: { 'fill-color': p.commercial } },
      { id: 'landuse-special', type: 'fill', source: 'bruno', 'source-layer': 'landuse', filter: cls(['hospital', 'school', 'university', 'college']), paint: { 'fill-color': p.special } },
      { id: 'landcover-wood', type: 'fill', source: 'bruno', 'source-layer': 'landcover', filter: cls(['wood', 'forest']), paint: { 'fill-color': p.wood } },
      { id: 'landcover-grass', type: 'fill', source: 'bruno', 'source-layer': 'landcover', filter: cls(['grass', 'farmland', 'meadow']), paint: { 'fill-color': p.park, 'fill-opacity': 0.7 } },
      { id: 'park', type: 'fill', source: 'bruno', 'source-layer': 'park', paint: { 'fill-color': p.park } },
      { id: 'water', type: 'fill', source: 'bruno', 'source-layer': 'water', paint: { 'fill-color': p.water } },
      { id: 'water-edge', type: 'line', source: 'bruno', 'source-layer': 'water', minzoom: 13, paint: { 'line-color': p.waterEdge, 'line-width': w([13, 1, 18, 7]), 'line-opacity': 0.95 } },
      { id: 'waterway', type: 'line', source: 'bruno', 'source-layer': 'waterway', paint: { 'line-color': p.waterLine, 'line-width': w([10, 0.5, 18, 6]) } },
      {
        id: 'road-tunnel', type: 'line', source: 'bruno', 'source-layer': 'transportation', minzoom: 14,
        filter: ['all', ['==', ['get', 'brunnel'], 'tunnel'], cls(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor'])],
        paint: { 'line-color': p.roadSecondary, 'line-opacity': 0.45, 'line-width': w([14, 1, 18, 8]), 'line-dasharray': [1.5, 1.5] },
      },
      line('road-casing', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'], p.casing, w([12, 2, 18, 30])),
      { ...line('road-casing-minor', ['minor', 'service'], p.casing, w([14, 1.5, 18, 20])), minzoom: 14 },
      { ...line('road-path', ['path', 'track'], p.path, w([14, 0.6, 18, 2.4])), minzoom: 14, paint: { 'line-color': p.path, 'line-width': w([14, 0.6, 18, 2.4]), 'line-dasharray': [2, 1.5] } },
      line('road-minor', ['minor', 'service'], p.roadMinor, w([12, 0.5, 18, 16])),
      line('road-secondary', ['secondary', 'tertiary'], p.roadSecondary, w([8, 0.5, 18, 22])),
      line('road-primary', ['primary'], p.roadPrimary, w([7, 0.6, 18, 26])),
      line('road-major', ['motorway', 'trunk'], p.roadMajor, w([5, 0.8, 18, 30]), { 'line-opacity': p.roadMajorOpacity }),
      { ...line('rail', ['rail', 'transit'], p.rail, 1.3), paint: { 'line-color': p.rail, 'line-width': 1.3, 'line-dasharray': [4, 3] } },
      // sombra de contacto suave alrededor de cada edificio (realismo)
      { id: 'building-shadow', type: 'line', source: 'bruno', 'source-layer': 'building', minzoom: 15, paint: { 'line-color': theme === 'light' ? '#7A5A35' : '#000000', 'line-opacity': theme === 'light' ? 0.16 : 0.35, 'line-width': w([15, 1, 18, 9]), 'line-blur': w([15, 1, 18, 8]), 'line-translate': [3, 3] } },
      {
        id: 'building-3d', type: 'fill-extrusion', source: 'bruno', 'source-layer': 'building', minzoom: 14,
        paint: {
          'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 8], 0, p.building, 60, p.buildingTop],
          'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 8],
          'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
          'fill-extrusion-opacity': theme === 'light' ? 1 : 0.94,
          'fill-extrusion-vertical-gradient': true,
        },
      },
      {
        id: 'water-name', type: 'symbol', source: 'bruno', 'source-layer': 'water_name',
        layout: { 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']], 'text-font': font, 'text-size': 12 },
        paint: { 'text-color': p.waterLabel, 'text-halo-color': p.halo, 'text-halo-width': 1 },
      },
      {
        id: 'road-name', type: 'symbol', source: 'bruno', 'source-layer': 'transportation_name', minzoom: 17.2,
        layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': font, 'text-size': ['interpolate', ['linear'], ['zoom'], 14, 10, 18, 13] },
        paint: { 'text-color': p.label, 'text-halo-color': p.halo, 'text-halo-width': 1.4 },
      },
      // Public places (parks, libraries, gas stations…). Icons are added at runtime.
      {
        id: 'bm-poi', type: 'symbol', source: 'bruno', 'source-layer': 'poi', minzoom: 16.8,
        filter: ['in', ['get', 'class'], ['literal', poiClasses]],
        layout: {
          'icon-image': ['concat', 'bm-poi-', ['get', 'class']],
          'icon-size': ['interpolate', ['linear'], ['zoom'], 14, 0.62, 17, 0.9],
          'icon-allow-overlap': false,
          'text-field': ['step', ['zoom'], '', 16, ['coalesce', ['get', 'name:en'], ['get', 'name']]],
          'text-font': font, 'text-size': 11, 'text-offset': [0, 1.4], 'text-anchor': 'top', 'text-optional': true, 'text-max-width': 9,
        },
        paint: { 'text-color': p.poiLabel, 'text-halo-color': p.halo, 'text-halo-width': 1.4 },
      },
      {
        id: 'place-suburb', type: 'symbol', source: 'bruno', 'source-layer': 'place', minzoom: 11,
        filter: cls(['suburb', 'neighbourhood', 'quarter']),
        layout: { 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']], 'text-font': font, 'text-size': 12, 'text-transform': 'uppercase', 'text-letter-spacing': 0.12 },
        paint: { 'text-color': p.label, 'text-halo-color': p.halo, 'text-halo-width': 1.2, 'text-opacity': 0.8 },
      },
      {
        id: 'place-city', type: 'symbol', source: 'bruno', 'source-layer': 'place', filter: cls(['city', 'town', 'village']),
        layout: { 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']], 'text-font': font, 'text-size': ['interpolate', ['linear'], ['zoom'], 4, 11, 12, 18] },
        paint: { 'text-color': p.labelStrong, 'text-halo-color': p.halo, 'text-halo-width': 1.6 },
      },
    ],
  };
}
