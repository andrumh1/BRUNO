// DOM builders for map markers.
//
// Precision rule: the element given to maplibregl.Marker is a plain box whose
// bottom-center is the exact coordinate (anchor "bottom"). Nothing ever sets a
// transform on that element; hover/selected effects scale an inner node around
// its bottom-center (the pin tip), so the tip never leaves its coordinate.
//
// Pin styles (all pure SVG + CSS, no image files):
//   "crystal"   orange glass pin with a framed photo/logo
//   "hologram"  glowing outline pin with a holographic photo/logo and a ground beam
//   "classic"   flat teardrop in the category colour (v1)
// The photo/logo comes from getPinImage(pin) — a BRUNO function — or the category icon.
import { CATEGORY, UI } from './icons';

// Drawn on a 44×58 grid, shown 25% larger so logos read clearly.
const W = 55;
const H = 72.5;
// Teardrop with its tip exactly at (22, 58); head centred at (22, 21.5).
const TEAR = 'M22 58C22 58 3 37.5 3 21.5A19 19 0 1 1 41 21.5C41 37.5 22 58 22 58Z';
const INNER = 'transform="translate(22 21.5) scale(.84) translate(-22 -21.5)"';

// Pin naranja de vidrio renderizado en Blender (3D real). Si la imagen no carga, queda el pin SVG.
const PIN3D = (() => { try { return new URL(`${process.env.PUBLIC_URL || ''}/map/pin-glass-orange.webp`, document.baseURI).href; } catch { return '/map/pin-glass-orange.webp'; } })();
let pin3dAsked = false;
function askPin3d() {
  if (pin3dAsked || typeof Image === 'undefined') return;
  pin3dAsked = true;
  const im = new Image();
  im.onload = () => document.documentElement.classList.add('bm-pin3d-ok');
  im.src = PIN3D;
}

// Shared gradients, injected once per page (markers only reference them).
export function ensurePinDefs() {
  if (document.getElementById('bm-pin-defs')) return;
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.id = 'bm-pin-defs';
  s.setAttribute('width', '0');
  s.setAttribute('height', '0');
  s.setAttribute('aria-hidden', 'true');
  s.style.position = 'absolute';
  s.innerHTML = `<defs>
    <linearGradient id="bmGlass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFC891"/><stop offset=".42" stop-color="#FF8A2B"/><stop offset="1" stop-color="#E35A00"/></linearGradient>
    <linearGradient id="bmGlassLive" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFA99F"/><stop offset=".45" stop-color="#F0483C"/><stop offset="1" stop-color="#B01E14"/></linearGradient>
    <linearGradient id="bmGlassEdge" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity=".15"/></linearGradient>
    <linearGradient id="bmGlassShine" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <radialGradient id="bmHoloFill" cx=".5" cy=".37" r=".62"><stop offset="0" stop-color="#FFE9D4" stop-opacity=".26"/><stop offset=".6" stop-color="#FF8A2B" stop-opacity=".07"/><stop offset="1" stop-color="#FF7000" stop-opacity=".16"/></radialGradient>
    <radialGradient id="bmClear" cx=".38" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".97"/><stop offset=".55" stop-color="#F6F9FB" stop-opacity=".82"/><stop offset="1" stop-color="#D3DEE3" stop-opacity=".78"/></radialGradient>
    <radialGradient id="bmOrange3d" cx=".36" cy=".28" r=".85"><stop offset="0" stop-color="#FFD3A1"/><stop offset=".35" stop-color="#FF9A3C"/><stop offset=".8" stop-color="#F06A00"/><stop offset="1" stop-color="#C95300"/></radialGradient>
    <radialGradient id="bmGround" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#000" stop-opacity=".22"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
    <linearGradient id="bmHoloBeam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF7000" stop-opacity="0"/><stop offset="1" stop-color="#FFD2A6" stop-opacity=".95"/></linearGradient>
  </defs>`;
  document.body.appendChild(s);
}

const paths = (d) => d.split('|').map((p) => `<path d="${p}"/>`).join('');
const glyph = (d, color, size) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${paths(d)}</svg>`;

export const initials = (s = '') =>
  s.replace(/[^\p{L}\p{N} ]/gu, ' ').split(' ').filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase() || 'B';

function span(parent, cls, txt = '') {
  const n = document.createElement('span');
  n.className = cls;
  if (txt) n.textContent = txt;
  parent.appendChild(n);
  return n;
}

function frame(parent, p, image, cat, iconColor) {
  const f = span(parent, `bm-frame${p.kind === 'story' ? ' is-round' : ''}`);
  if (image) {
    const img = document.createElement('img');
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.draggable = false;
    img.src = image;
    img.onerror = () => { img.remove(); f.innerHTML = glyph(CATEGORY[p.category] || CATEGORY.place, iconColor, 15); };
    f.appendChild(img);
  } else if (p.kind === 'story') {
    f.textContent = initials(p.name);
  } else if (CATEGORY[p.category] || !cat?.icon) {
    f.innerHTML = glyph(CATEGORY[p.category] || CATEGORY.place, iconColor, 15);
  } else {
    f.textContent = cat.icon;
  }
  return f;
}

/** Build the element for one BRUNO item. Returns { el, inner }. */
export function buildMarker(p, cat, onClick, { style = 'crystal', image = null } = {}) {
  const el = document.createElement('div');
  el.className = 'bm-mk';
  el.dataset.ll = `${p.lng},${p.lat}`;
  el.style.width = `${W}px`;
  el.style.height = `${H}px`;
  const inner = document.createElement('button');
  inner.type = 'button';
  inner.className = `bm-pin bm-pin--${style} bm-kind-${p.kind}${p.isLive ? ' is-live' : ''}`;
  inner.setAttribute('aria-label', p.name);
  el.appendChild(inner);

  if (style === 'glass') {
    // Referencia BRUNO: gota de vidrio transparente con ícono de trazo; las tiendas (y el pin elegido) en naranja brillante.
    const orange = true; // referencia: todos los pines en vidrio naranja brillante con ícono blanco
    inner.classList.toggle('is-orange', orange);
    inner.insertAdjacentHTML('beforeend', `<svg class="bm-shape" width="${W}" height="${H}" viewBox="0 0 44 58" aria-hidden="true">
      <ellipse cx="22" cy="57" rx="9" ry="2.6" fill="url(#bmGround)"/>
      <g class="bm-glass-clear"><path d="${TEAR}" fill="url(#bmClear)" stroke="#fff" stroke-opacity=".95" stroke-width="1.2"/>
        <path d="${TEAR}" ${INNER} fill="none" stroke="#B9C9D0" stroke-opacity=".5" stroke-width=".8"/></g>
      <g class="bm-glass-orange"><path d="${TEAR}" fill="url(#bmOrange3d)" stroke="#FFC48A" stroke-opacity=".9" stroke-width="1"/>
        <ellipse cx="22" cy="54.5" rx="5" ry="1.4" fill="#FFB067" opacity=".9"/></g>
      <path d="M8.2 16.5C9.6 10 14.6 5.6 20.6 4.8" fill="none" stroke="#fff" stroke-opacity=".9" stroke-width="2.6" stroke-linecap="round"/>
      <ellipse cx="14" cy="11.5" rx="4.2" ry="2.4" transform="rotate(-35 14 11.5)" fill="#fff" fill-opacity=".45"/>
      <path d="M22 58C22 58 15 50.5 11 43" fill="none" stroke="#FFE0BD" stroke-opacity=".55" stroke-width="1.2" stroke-linecap="round"/>
    </svg>`);
    askPin3d();
    const img = document.createElement('img');
    img.className = 'bm-pin3d';
    img.src = PIN3D;
    img.alt = '';
    img.decoding = 'async';
    img.draggable = false;
    inner.appendChild(img);
    const ic = span(inner, 'bm-glass-icon');
    ic.innerHTML = p.kind === 'story' ? `<b>${initials(p.name)}</b>` : glyph(CATEGORY[p.category] || CATEGORY.place, 'currentColor', 19);
  } else if (style === 'hologram') {
    span(inner, 'bm-holo-ground');
    inner.insertAdjacentHTML('beforeend', `<svg class="bm-shape" width="${W}" height="${H}" viewBox="0 0 44 58" aria-hidden="true">
      <path d="M22 38V58" stroke="url(#bmHoloBeam)" stroke-width="3"/>
      <path d="${TEAR}" fill="url(#bmHoloFill)"/>
      <path class="bm-holo-glow" d="${TEAR}" fill="none" stroke-width="6"/>
      <path class="bm-holo-glow2" d="${TEAR}" fill="none" stroke-width="2.8"/>
      <path class="bm-holo-line" d="${TEAR}" fill="none" stroke-width="1.3"/>
      <path class="bm-holo-line2" d="${TEAR}" ${INNER} fill="none" stroke-width="1"/>
      <path class="bm-holo-cyan" d="${TEAR}" transform="translate(.9 -.4)" fill="none" stroke-width=".8"/>
      <path d="M7 14h4M34 30h3M6 28h2M37 12h2M39 20h1.5M4 20h1.5" class="bm-holo-bits" stroke-width="1.2"/>
    </svg>`);
    frame(inner, p, image, cat, '#FFE2C6');
    span(inner, 'bm-holo-scan');
  } else if (style === 'crystal') {
    const body = p.isLive ? 'url(#bmGlassLive)' : 'url(#bmGlass)';
    inner.insertAdjacentHTML('beforeend', `<svg class="bm-shape" width="${W}" height="${H}" viewBox="0 0 44 58" aria-hidden="true">
      <path d="${TEAR}" transform="translate(1.6 1.2)" fill="${p.isLive ? '#8E1A12' : '#A84300'}"/>
      <path d="${TEAR}" fill="${body}" stroke="url(#bmGlassEdge)" stroke-width="1.3"/>
      <path d="${TEAR}" ${INNER} fill="none" stroke="#fff" stroke-opacity=".38" stroke-width="1"/>
      <path d="M22 58L16.6 47.5H27.4Z" fill="#fff" fill-opacity=".2"/>
      <path d="M7.5 17.5C8.6 10.4 14.2 5.3 21 4.4" fill="none" stroke="url(#bmGlassShine)" stroke-width="2.6" stroke-linecap="round"/>
    </svg>`);
    frame(inner, p, image, cat, '#FF7000');
  } else {
    const body = p.isLive ? '#E5332A' : cat?.color || '#FF7000';
    inner.insertAdjacentHTML('beforeend', `<svg class="bm-shape" width="${W}" height="${H}" viewBox="0 0 44 58" aria-hidden="true">
      <path d="${TEAR}" fill="${body}" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/>
    </svg>`);
    frame(inner, p, image, cat, body);
  }

  if (p.isLive) {
    span(inner, 'bm-ring');
    span(inner, 'bm-chip-live', 'LIVE');
  } else if (p.kind === 'event' && p.dateLabel) {
    span(inner, 'bm-chip-date', p.dateLabel);
  }
  if (p.hasMall) span(inner, 'bm-badge bm-badge--mall').innerHTML = glyph(UI.bag, '#fff', 10);
  if (p.trending) span(inner, 'bm-badge bm-badge--hot', '🔥');
  span(inner, 'bm-label', p.name);

  inner.addEventListener('click', (e) => { e.stopPropagation(); onClick(p); });
  return { el, inner };
}

/** "You are here": orange dot inside a BRUNO soap bubble, centred on the coordinate. */
export function buildYouMarker() {
  const el = document.createElement('div');
  el.className = 'bm-you';
  el.innerHTML = '<span class="bm-you__cone"></span><span class="bm-you__halo"></span><span class="bm-you__bubble"></span><span class="bm-you__dot"></span>';
  return el;
}

export function buildDraftMarker() {
  const el = document.createElement('div');
  el.className = 'bm-mk bm-draft';
  el.style.width = `${W}px`;
  el.style.height = `${H}px`;
  el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 44 58"><path d="${TEAR}" fill="#FF7000" stroke="#fff" stroke-width="2.2"/><circle cx="22" cy="21.5" r="6" fill="#fff"/></svg>`;
  return el;
}
