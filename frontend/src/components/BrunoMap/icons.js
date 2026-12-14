// BRUNO icon set: 24×24 line icons (2px stroke, round caps), drawn for the map.
// Each icon is one or more SVG path strings separated by "|".

export const UI = {
  back: 'M15 18l-6-6 6-6',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z|M21 21l-4.3-4.3',
  close: 'M18 6L6 18|M6 6l12 12',
  plus: 'M12 5v14|M5 12h14',
  minus: 'M5 12h14',
  locate: 'M12 2v3|M12 19v3|M2 12h3|M19 12h3|M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  layers: 'M12 3l9 5-9 5-9-5 9-5z|M3 13l9 5 9-5|M3 17.5l9 5 9-5',
  compass: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z|M16.2 7.8l-2.1 6.3-6.3 2.1 2.1-6.3z',
  route: 'M3 11l19-9-9 19-2-8-8-2z',
  share: 'M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8|M16 6l-4-4-4 4|M12 2v13',
  phone: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z',
  bookmark: 'M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z',
  card: 'M3 6.5A2.5 2.5 0 0 1 5.5 4h13A2.5 2.5 0 0 1 21 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z|M7 9.5h5|M7 13h3|M15.5 13a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
  sliders: 'M4 7h10|M18 7h2|M4 17h4|M12 17h8|M16 5v4|M10 15v4',
  flame: 'M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-3 2-4 2-7 2 1 3 3 3 5',
  cube: 'M21 16V8l-9-5-9 5v8l9 5 9-5z|M3.3 7L12 12l8.7-5|M12 22V12',
  moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
  sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z|M12 1v2|M12 21v2|M4.2 4.2l1.4 1.4|M18.4 18.4l1.4 1.4|M1 12h2|M21 12h2',
  chevron: 'M6 9l6 6 6-6',
  external: 'M15 3h6v6|M10 14L21 3|M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6',
  play: 'M7 4l13 8-13 8z',
  reel: 'M4 4h16v16H4z|M4 9h16|M9 4l2 5|M15 4l2 5|M10 13v4l4-2z',
  live: 'M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4z|M7.8 16.2a6 6 0 0 1 0-8.4|M16.2 7.8a6 6 0 0 1 0 8.4|M5 19a10 10 0 0 1 0-14|M19 5a10 10 0 0 1 0 14',
  story: 'M12 22a10 10 0 1 0 0-20|M12 2a10 10 0 0 0-7 3|M3 9a10 10 0 0 0 0 6|M5 19a10 10 0 0 0 7 3|M9 9h6v6H9z',
  bag: 'M6 7h12l1 14H5z|M9 7a3 3 0 0 1 6 0',
  calendar: 'M4 5h16v16H4z|M4 10h16|M8 3v4|M16 3v4',
  pin: 'M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z|M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  whatsapp: 'M3.5 20.5l1.3-4A8.5 8.5 0 1 1 8 19.6z|M9 8.5c0 3.5 3 6.5 6.5 6.5l1-1.6-2-1-1 .8c-1-.4-2.3-1.7-2.7-2.7l.8-1-1-2z',
};

// Business categories (ids used by /api/map-pins/categories)
export const CATEGORY = {
  commerce: 'M6 7h12l1 14H5z|M9 7a3 3 0 0 1 6 0',
  restaurant: 'M7 3v8a2 2 0 0 0 2 2v8|M11 3v8|M7 7h4|M16 21V3c2 1 3 4 3 7h-3',
  service: 'M14.7 6.3a4 4 0 0 0-5.4 5.2L3.5 17.3a1.8 1.8 0 0 0 2.5 2.5l5.8-5.8a4 4 0 0 0 5.2-5.4l-2.4 2.4-2.3-.4-.4-2.3z',
  rental: 'M14 10a4 4 0 1 0-4 4|M10 14l-6 6|M6 18l2 2|M8 16l2 2|M15.5 8.5a.5.5 0 1 0 0-1',
  health: 'M20.8 5.6a5.5 5.5 0 0 0-7.8 0L12 6.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 22l8.8-8.6a5.5 5.5 0 0 0 0-7.8z|M7 12h2l1.5-3 3 6 1.5-3h2',
  education: 'M2 9l10-5 10 5-10 5z|M6 11v5c0 1.5 3 3 6 3s6-1.5 6-3v-5|M22 9v6',
  office: 'M5 21V5a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v16|M15 9h3a1 1 0 0 1 1 1v11|M3 21h18|M8 8h3|M8 12h3|M8 16h3',
  personal: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z|M4 21a8 8 0 0 1 16 0',
  event: 'M4 5h16v16H4z|M4 10h16|M8 3v4|M16 3v4|M9 15l2 2 4-4',
  place: 'M12 2l7 11H5z|M12 13v9|M9 22h6',
};

// Public places from OpenStreetMap (OpenMapTiles "poi" classes)
export const POI = {
  park: { label: 'Parks', icon: 'M12 2l6 9h-3l4 6H5l4-6H6z|M12 17v5' },
  library: { label: 'Libraries', icon: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z|M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5|M9 7h7' },
  fuel: { label: 'Gas stations', icon: 'M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16|M3 21h12|M7 8h4|M14 10h2a2 2 0 0 1 2 2v4a1.5 1.5 0 0 0 3 0V8l-3-3' },
  pharmacy: { label: 'Pharmacies', icon: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z' },
  hospital: { label: 'Hospitals', icon: 'M4 3h16v18H4z|M9 8v8|M15 8v8|M9 12h6' },
  bus: { label: 'Transit', icon: 'M5 4h14a1 1 0 0 1 1 1v12H4V5a1 1 0 0 1 1-1z|M4 11h16|M7 20v-3|M17 20v-3|M7.5 14.5h.01|M16.5 14.5h.01' },
  railway: { label: 'Transit', icon: 'M6 3h12v12a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3z|M6 10h12|M8 21l2-3|M16 21l-2-3' },
  parking: { label: 'Parking', icon: 'M4 3h16v18H4z|M9 17V7h4a3 3 0 0 1 0 6H9' },
  cafe: { label: 'Cafés', icon: 'M4 8h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z|M17 10h1.5a2.5 2.5 0 0 1 0 5H17|M8 2v3|M12 2v3' },
  restaurant: { label: 'Restaurants', icon: CATEGORY.restaurant },
  school: { label: 'Schools', icon: CATEGORY.education },
  museum: { label: 'Museums', icon: 'M3 21h18|M4 10h16|M12 3l9 5H3z|M6 10v8|M10 10v8|M14 10v8|M18 10v8' },
  toilets: { label: 'Restrooms', icon: 'M7 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4z|M17 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4z|M5 22v-7H4l1-7h4l1 7H9v7|M15 22V8h4v6h-1v8' },
  bank: { label: 'Banks & ATMs', icon: 'M3 21h18|M3 10h18|M12 3l9 5H3z|M6 10v8|M10 10v8|M14 10v8|M18 10v8' },
  police: { label: 'Police', icon: 'M12 2l8 3v6c0 5-3.5 9.5-8 11-4.5-1.5-8-6-8-11V5z|M12 8l1.2 2.5 2.8.4-2 2 .5 2.8-2.5-1.3-2.5 1.3.5-2.8-2-2 2.8-.4z' },
  lodging: { label: 'Hotels', icon: 'M3 20V6|M3 14h18v6|M21 14v-2a3 3 0 0 0-3-3h-7v5|M7 11.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z' },
  playground: { label: 'Playgrounds', icon: 'M4 21V7l4-4 4 4v14|M12 12h8v9|M4 12h8|M16 12l4 9' },
  post: { label: 'Post offices', icon: 'M3 5h18v14H3z|M3 6l9 7 9-7' },
  place_of_worship: { label: 'Places of worship', icon: 'M12 2v4|M10 4h4|M6 22V11l6-4 6 4v11|M10 22v-5h4v5' },
  attraction: { label: 'Attractions', icon: 'M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z' },
  shop: { label: 'Shops', icon: CATEGORY.commerce },
};

// Groups shown in the "Public places" panel. Default-on groups are listed first.
export const POI_GROUPS = [
  { id: 'park', label: 'Parks', classes: ['park', 'playground'], on: true },
  { id: 'library', label: 'Libraries', classes: ['library'], on: true },
  { id: 'fuel', label: 'Gas stations', classes: ['fuel'], on: true },
  { id: 'health', label: 'Pharmacies & hospitals', classes: ['pharmacy', 'hospital'], on: true },
  { id: 'transit', label: 'Transit', classes: ['bus', 'railway'], on: false },
  { id: 'parking', label: 'Parking', classes: ['parking'], on: false },
  { id: 'culture', label: 'Museums & attractions', classes: ['museum', 'attraction'], on: false },
  { id: 'services', label: 'Banks, post & police', classes: ['bank', 'post', 'police', 'toilets'], on: false },
  { id: 'food', label: 'Cafés & restaurants', classes: ['cafe', 'restaurant'], on: false },
  { id: 'school', label: 'Schools', classes: ['school'], on: false },
];

export const iconSvg = (d, { size = 24, stroke = 'currentColor', width = 2 } = {}) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d
    .split('|').map((p) => `<path d="${p}"/>`).join('')}</svg>`;

// Map image for a public place: a BRUNO "bubble" badge with the icon inside.
// Drawn synchronously on a canvas (Path2D reads the same SVG paths): no image files, no async decode.
export function poiBadgeImage(d, theme) {
  const dark = theme === 'dark';
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = `rgba(0,0,0,${dark ? 0.45 : 0.18})`;
  x.beginPath(); x.arc(32, 33.5, 25, 0, Math.PI * 2); x.fill();
  x.fillStyle = dark ? '#333333' : '#FFFFFF';
  x.strokeStyle = '#FF7000';
  x.lineWidth = 4;
  x.beginPath(); x.arc(32, 31, 25, 0, Math.PI * 2); x.fill(); x.stroke();
  x.strokeStyle = `rgba(255,255,255,${dark ? 0.35 : 0.9})`;
  x.lineWidth = 3.5; x.lineCap = 'round';
  x.beginPath(); x.arc(32, 31, 17, Math.PI * 1.08, Math.PI * 1.38); x.stroke();
  x.translate(18, 17); x.scale(1.17, 1.17);
  x.strokeStyle = dark ? '#F5E8D5' : '#333333';
  x.lineWidth = 2.1; x.lineJoin = 'round';
  for (const p of d.split('|')) x.stroke(new Path2D(p));
  return x.getImageData(0, 0, 64, 64);
}
