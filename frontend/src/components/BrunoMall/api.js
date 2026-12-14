// Adapter between B-Mall 3D and the BRUNO backend.
//
// The mall's shape: floors → aisles → stores (each store belongs to a B-Card).
// Products load only when a store opens.
//
// The B-Mall endpoints were NOT confirmed when this was written. The defaults below
// are guesses: pass your real calls to createMallApi({ fetchMall, fetchStoreProducts }).
// normalize*() accept many common field names, so most backends map without changes.

const pick = (...v) => v.find((x) => x !== undefined && x !== null && x !== '');
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : undefined);
const CATS = { product: 'products', products: 'products', producto: 'products', productos: 'products', service: 'services', services: 'services', servicio: 'services', servicios: 'services', rental: 'rentals', rentals: 'rentals', arriendo: 'rentals', arriendos: 'rentals' };

export function normalizeFloor(r, i) {
  const n = num(pick(r.number, r.level, r.floor, r.order)) ?? i + 1;
  return {
    id: String(pick(r.id, r._id, `floor-${n}`)),
    number: n,
    label: pick(r.label, r.title, `Floor ${n}`),
    name: pick(r.name, r.theme, r.category, r.description, ''),
    color: pick(r.color, r.accent, '#FF7000'),
  };
}

export function normalizeAisle(r, i) {
  const code = String(pick(r.code, r.letter, String.fromCharCode(65 + i)));
  return {
    id: String(pick(r.id, r._id, `aisle-${r.floor_id ?? r.floorId}-${code}`)),
    floorId: String(pick(r.floor_id, r.floorId, r.floor?.id, r.floor)),
    code,
    label: pick(r.label, `Aisle ${code}`),
    name: pick(r.name, r.theme, r.category, ''),
    freeSlots: num(pick(r.free_slots, r.freeSlots, r.available)) ?? 0,
  };
}

export function normalizeStore(r) {
  const u = r.user || r.owner || {};
  const card = r.bcard || r.card || {};
  const lat = num(pick(r.lat, r.latitude, r.location?.lat, r.location?.coordinates?.[1]));
  const lng = num(pick(r.lng, r.lon, r.longitude, r.location?.lng, r.location?.coordinates?.[0]));
  const rawCat = String(pick(r.type, r.kind, r.category_type, r.category, 'products')).toLowerCase();
  return {
    id: String(pick(r.id, r._id, r.store_id, r.slug)),
    name: pick(r.name, r.title, r.store_name, card.name, u.name, 'Store'),
    logo: pick(r.logo, r.logo_url, r.image, card.logo, ''),
    avatar: pick(u.avatar, u.picture, u.avatar_url, ''),
    cover: pick(r.cover, r.cover_url, r.banner, ''),
    description: pick(r.description, r.bio, r.tagline, ''),
    floorId: String(pick(r.floor_id, r.floorId, r.floor?.id, r.floor)),
    aisleId: String(pick(r.aisle_id, r.aisleId, r.aisle?.id, r.aisle)),
    slot: num(pick(r.slot, r.position, r.order)) ?? 0,
    category: CATS[rawCat] || 'products',
    subcategory: pick(r.subcategory, r.category_label, r.category_name, ''),
    tags: [].concat(r.tags || []).map(String),
    rating: num(pick(r.rating, r.avg_rating)) || null,
    reviews: num(pick(r.reviews_count, r.reviews)) || 0,
    productsCount: num(pick(r.products_count, r.items_count)) || 0,
    isPiup: Boolean(pick(r.is_piup, r.piup, false)),
    isLive: Boolean(pick(r.is_live, r.live, false)),
    openNow: r.open_now ?? null,
    hours: r.hours && typeof r.hours === 'object' ? r.hours : null, // horario semanal (abre/cierra la fachada en vivo)
    timezone: r.timezone || null,
    is24h: r.is_24h ?? null,
    bcardId: pick(r.bcard_id, card.id, ''),
    ownerId: pick(r.ownerId, r.user_id, r.owner_id, u.id, u._id, ''),
    username: pick(u.username, r.username, ''),
    ownerName: pick(u.name, card.name, ''),
    phone: pick(r.phone, card.phone, ''),
    whatsapp: pick(r.whatsapp, card.whatsapp, ''),
    url: pick(r.url, r.link, r.store_url, ''),
    lat, lng,
    space: r.space && typeof r.space === 'object' ? r.space : {},
    openedAt: pick(r.opened_at, r.openedAt, r.paid_at, r.created_at, ''),
    sector: r.space?.sector || r.sector || null,
    raw: r,
  };
}

export function normalizeProduct(r) {
  return {
    id: String(pick(r.id, r._id)),
    title: pick(r.title, r.name, 'Product'),
    price: num(pick(r.price, r.amount)),
    currency: pick(r.currency, 'USD'),
    image: pick(r.image, r.thumbnail, r.photos?.[0], r.images?.[0], ''),
    condition: pick(r.condition, ''),
    // tienda boutique: físico o digital, ficha y modelo 3D
    product_kind: r.product_kind === 'digital' ? 'digital' : 'physical',
    category: pick(r.category, ''),
    description: pick(r.description, ''),
    stock: r.stock ?? null,
    available: r.available !== false,
    shipping_available: Boolean(r.shipping_available),
    digital_format: r.digital_format || null,
    digital_access: r.digital_access || null,
    digital_includes: r.digital_includes || null,
    model_3d: r.model_3d || null,
    has_options: Boolean(r.has_options), // color/talla → se eligen en la ficha (como en 2D)
    sale_type: r.sale_type || null,
    source: r.source || 'mall',
    url: r.url || '',
    raw: r,
  };
}

// Floors/aisles missing from the backend? Build them: one floor per floor id, aisles of 8 stores.
export function normalizeMall({ floors = [], aisles = [], stores = [] }) {
  const S = stores.map(normalizeStore).filter((s) => s.id && s.id !== 'undefined');
  let F = floors.map(normalizeFloor);
  if (!F.length) {
    const ids = [...new Set(S.map((s) => s.floorId))].filter((x) => x && x !== 'undefined');
    F = (ids.length ? ids : ['1']).map((id, i) => normalizeFloor({ id }, i));
    if (!ids.length) S.forEach((s) => { s.floorId = F[0].id; });
  }
  F.sort((a, b) => a.number - b.number);
  let A = aisles.map(normalizeAisle);
  for (const f of F) {
    if (A.some((a) => a.floorId === f.id)) continue;
    const here = S.filter((s) => s.floorId === f.id);
    const chunks = Math.min(3, Math.max(1, Math.ceil(here.length / 8)));
    for (let k = 0; k < chunks; k++) {
      const a = normalizeAisle({ floor_id: f.id }, k);
      A.push(a);
      here.slice(k * 8, k * 8 + 8).forEach((s, j) => { s.aisleId = a.id; s.slot = j; });
    }
  }
  // stores pointing at an aisle we don't know go to the first aisle of their floor
  for (const s of S) if (!A.some((a) => a.id === s.aisleId)) s.aisleId = A.find((a) => a.floorId === s.floorId)?.id;
  return { floors: F, aisles: A, stores: S };
}

export function normalizeAd(r) {
  if (!r || !(r.image || r.video || r.media?.url)) return null;
  const media = r.media || {};
  return {
    id: String(r.id), title: r.title || '', image: r.image || (media.type !== 'video' ? media.url : '') || '', video: r.video || (media.type === 'video' ? media.url : '') || '',
    placements: Array.isArray(r.placements) ? r.placements : [], cta: r.cta || '', priceLabel: r.price_label || '',
    action: { type: r.action?.type || 'store', store_id: r.action?.store_id || r.store_id || null, user_id: r.action?.user_id || null, url: r.action?.url || '', product_id: r.action?.product_id || r.product_id || null },
  };
}

export function createMallApi({ baseUrl = '', fetchImpl, fetchMall, fetchStoreProducts, fetchAds, fetchLoose } = {}) {
  const f = fetchImpl || ((url, init) => fetch(url, { credentials: 'include', ...init }));
  const json = async (url) => {
    const r = await f(url);
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    return r.json();
  };
  return {
    // -> { floors, aisles, stores } (normalized)
    fetchMall: async () => normalizeMall(fetchMall ? await fetchMall() : await json(`${baseUrl}/api/mall`)),
    // -> publicidad activa de B-Promotion para vallas y cuadros del B-Mall 3D
    fetchAds: async () => ((fetchAds ? await fetchAds() : []) || []).map(normalizeAd).filter(Boolean),
    // -> productos sueltos (publicados sin tienda) para los estantes esquineros
    fetchLoose: async () => ((fetchLoose ? await fetchLoose() : []) || []).map(normalizeProduct),
    // -> [{ id, title, price, currency, image }]
    fetchStoreProducts: async (store) => {
      const list = fetchStoreProducts ? await fetchStoreProducts(store) : (await json(`${baseUrl}/api/mall/stores/${encodeURIComponent(store.id)}/products?limit=12`)).products;
      return (list || []).map(normalizeProduct);
    },
  };
}
