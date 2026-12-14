// Adapter between BrunoMap and the BRUNO backend.
//
// Every map pin is a B-Card (a business or a person). Lives, Stories and Events
// are BRUNO items placed on the map too. A B-Card's connected items (Reels,
// Lives, Stories, B-Mall products, Events) are loaded only when its card opens.
//
// Endpoints seen in the live app (Dec 2026):
//   GET /api/map-pins/categories                       -> { categories: [{ id, label, icon, color }] }
//   GET /api/map-pins?min_lat&max_lat&min_lng&max_lng   -> { pins: [...], count, limit }
//   GET /api/stories/located                            -> { stories: [...], count }
// Connected items have no confirmed endpoint yet: pass `fetchCardItems` to
// createBrunoApi() using the app's existing post / story / B-Mall / event calls.

const pick = (...v) => v.find((x) => x !== undefined && x !== null && x !== '');

function coords(r) {
  const c = r?.location?.coordinates || r?.geo?.coordinates || r?.coordinates;
  const lat = Number(pick(r.lat, r.latitude, r.location?.lat, r.location?.latitude, Array.isArray(c) ? c[1] : undefined));
  const lng = Number(pick(r.lng, r.lon, r.longitude, r.location?.lng, r.location?.longitude, Array.isArray(c) ? c[0] : undefined));
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

export function normalizePin(r) {
  const pos = coords(r);
  if (!pos) return null;
  const u = r.user || r.owner || {};
  const type = String(pick(r.kind, r.pin_type, r.item_type, '')).toLowerCase();
  const kind = type === 'event' || r.category === 'event' ? 'event' : type === 'live' ? 'live' : 'bcard';
  return {
    id: String(pick(r.id, r._id, r.pin_id)),
    kind,
    ...pos,
    name: pick(r.title, r.name, r.business_name, u.name, u.username, 'BRUNO'),
    category: pick(r.category, r.category_id, 'place'),
    description: pick(r.description, r.bio, r.subtitle, ''),
    address: pick(r.address, r.formatted_address, ''),
    phone: pick(r.phone, u.phone, ''),
    whatsapp: pick(r.whatsapp, u.whatsapp, ''),
    image: pick(r.cover_url, r.image, r.image_url, r.photo, ''),
    logo: pick(r.logo, r.logo_url, r.bcard_logo, r.business_logo, ''),
    avatar: pick(r.avatar, u.avatar, u.picture, u.avatar_url, ''),
    rating: Number(pick(r.rating, r.avg_rating, 0)) || null,
    reviews: Number(pick(r.reviews_count, r.reviews, 0)) || 0,
    isLive: Boolean(pick(r.is_live, r.live, kind === 'live')),
    viewers: Number(pick(r.viewers, r.live_viewers, 0)) || 0,
    trending: Boolean(pick(r.trending, r.is_trending, false)),
    score: Number(pick(r.score, r.views, r.views_count, 1)) || 1,
    hasBCard: Boolean(pick(r.has_bcard, r.bcard_id, r.verified, kind === 'bcard')),
    bcardId: pick(r.bcard_id, r.card_id, ''),
    hasMall: Boolean(pick(r.has_products, r.products_count > 0 ? true : undefined, r.b_mall, false)),
    isPiup: Boolean(pick(r.is_piup, r.piup, false)),
    ownerId: pick(r.user_id, r.owner_id, u.id, u._id, ''),
    username: pick(u.username, r.username, ''),
    openNow: r.open_now ?? null,
    startsAt: pick(r.starts_at, r.start_date, r.date, ''),
    counts: {
      reels: Number(pick(r.reels_count, r.posts_count, 0)) || 0,
      products: Number(pick(r.products_count, 0)) || 0,
      events: Number(pick(r.events_count, 0)) || 0,
    },
    raw: r,
  };
}

export function normalizeStory(r) {
  const pos = coords(r);
  if (!pos) return null;
  const u = r.user || r.author || {};
  return {
    id: `story-${pick(r.id, r._id)}`,
    kind: 'story',
    ...pos,
    name: pick(u.name, u.username, r.username, 'Story'),
    category: 'story',
    description: pick(r.caption, r.text, ''),
    avatar: pick(u.avatar, u.picture, u.avatar_url, r.avatar, ''),
    image: pick(r.thumbnail_url, r.media_url, ''),
    score: Number(pick(r.views, 1)) || 1,
    ownerId: pick(r.user_id, u.id, u._id, ''),
    username: pick(u.username, r.username, ''),
    raw: r,
  };
}

const bbox = (b) => new URLSearchParams({
  min_lat: b.south.toFixed(5), max_lat: b.north.toFixed(5), min_lng: b.west.toFixed(5), max_lng: b.east.toFixed(5),
});

export function createBrunoApi({ baseUrl = '', fetchImpl, fetchCardItems } = {}) {
  const f = fetchImpl || ((url, init) => fetch(url, { credentials: 'include', ...init }));
  const json = async (url, signal) => {
    const r = await f(url, { signal });
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    return r.json();
  };
  let cats;
  return {
    fetchCategories: () => (cats ||= json(`${baseUrl}/api/map-pins/categories`).then((j) => j.categories || [])),
    fetchPins: (b, signal) => json(`${baseUrl}/api/map-pins?${bbox(b)}`, signal).then((j) => (j.pins || []).map(normalizePin).filter(Boolean)),
    fetchStories: (b, signal) => json(`${baseUrl}/api/stories/located?${bbox(b)}`, signal).then((j) => (j.stories || []).map(normalizeStory).filter(Boolean)),
    // -> { reels: [], lives: [], stories: [], products: [], events: [] }
    // each item: { id, title, subtitle?, thumb?, price?, date? }
    fetchCardItems: fetchCardItems || (async () => ({})),
  };
}
