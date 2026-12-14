/* DEMO: minicuadros de Descubrir (personas, reels en silencio, historias, B-Cards, productos, almacenes, publicidad). Solo demo. */
const BASE = process.env.PUBLIC_URL || ".";
const ex = (f) => `${BASE}/examples/${f}`;
const vid = (n) => `${BASE}/demo-reels/r${n}.mp4`;
const thumb = (n) => `${BASE}/demo-reels/r${n}.jpg`;
const P = [
  { id: "u2", name: "Laura Gómez", username: "laura", avatar: ex("personal-avatar.jpg"), cover: ex("lugares-g2.jpg"), followers_count: 9237, subtitle: "Fotógrafa" },
  { id: "u3", name: "Mateo Ríos", username: "mateo", avatar: ex("empresarial-avatar.jpg"), cover: ex("empresarial-g1.jpg"), followers_count: 11700, subtitle: "Arquitecto" },
  { id: "u4", name: "Sofía Arango", username: "sofi.art", avatar: ex("evento-avatar.jpg"), cover: ex("evento-banner.jpg"), followers_count: 4138, subtitle: "Artista" },
  { id: "u5", name: "Elior Vale", username: "elior", avatar: ex("negocio-avatar.jpg"), cover: ex("negocio-g2.jpg"), followers_count: 1728, subtitle: "Chef" },
  { id: "u6", name: "Ana Lucía", username: "ana.lu", avatar: ex("mascotas-avatar.jpg"), cover: ex("mascotas-g1.jpg"), followers_count: 3381, subtitle: "Veterinaria" },
  { id: "u7", name: "Luis Peña", username: "luis_dev", avatar: ex("jobs-avatar.jpg"), cover: ex("lugares-g3.jpg"), followers_count: 2235, subtitle: "Desarrollador" },
];
const u = (p) => ({ id: p.id, name: p.name, username: p.username, avatar: p.avatar });
const DISMISSED = new Set(); const HIDDEN = new Set();
const people = () => P.filter((p) => !DISMISSED.has(`people:${p.id}`)).map((p, i) => ({ ...p, verified: i === 1, mutual_count: i % 3 === 0 ? 2 : i % 3 === 1 ? 1 : 0, mutual: i % 3 === 2 ? [] : [u(P[(i + 1) % P.length]), u(P[(i + 2) % P.length])].slice(0, i % 3 === 0 ? 2 : 1), follows_you: i === 2, reason: i === 2 ? "Te sigue" : "Por tus gustos" }));
const SH = {
  people: { title: "Personas que quizá conozcas", items: people },
  reels: { title: "Reels para ti", items: () => [1, 2, 3, 4, 5, 6].map((n, i) => ({ id: `dr${n}`, video_url: vid(n), thumbnail: thumb(n), caption: "", views: 1200 * n + 37, likes: 90 * n, user: u(P[i % P.length]) })) },
  stories: { title: "Historias que te pueden gustar", items: () => [["lugares-g1.jpg", 0], ["mascotas-g3.jpg", 1], ["negocio-g1.jpg", 2], ["empresarial-g3.jpg", 3], ["lugares-g5.jpg", 4]].map(([f, i]) => ({ id: `ds${i}`, media_url: ex(f), media_type: "image", thumbnail: ex(f), seen: i === 4, user: u(P[i]) })) },
  cards: { title: "B-Cards para descubrir", subtitle: "Tarjetas de personas y negocios de BRUNO.", items: () => [["empresarial", "Studio Arquitectura", "Diseño y obra", "empresarial-banner.jpg", "empresarial-avatar.jpg"], ["negocio", "Café del Parque", "Café de especialidad", "negocio-banner.jpg", "negocio-avatar.jpg"], ["mascotas", "Huellitas", "Adopción y cuidado", "mascotas-banner.jpg", "mascotas-avatar.jpg"], ["evento", "Festival de Luces", "Sábado 7 pm", "evento-banner.jpg", "evento-avatar.jpg"]].map(([k, t, s, b, a], i) => ({ id: `example-${k}`, title: t, subtitle: s, card_type: k, banner: ex(b), avatar: ex(a), color: "#FF6B35", user: u(P[i]) })) },
  products: { title: "Productos que te pueden gustar", items: () => [["sp1", "Studio Headphones", 89, "negocio-g3.jpg"], ["sd0", "Brand Kit", 24, "empresarial-g2.jpg"], ["s1-m3", "Taza BRUNO", 12, "empresarial-g5.jpg"], ["s2-m4", "Gorra", 18, "mascotas-g4.jpg"], ["s3-m5", "Sudadera", 55, "lugares-g4.jpg"]].map(([id, t, pr, img]) => ({ id, title: t, price: pr, currency: "USD", image: ex(img), store: { id: id.startsWith("s") && id.includes("-") ? id.split("-")[0] : "s4", name: id.includes("-") ? "Tienda del B-Mall" : "Studio Market", logo: "" } })) },
  stores: { title: "Almacenes sugeridos para ti", subtitle: "Guárdalos en tu B-Mall y recibe sus promociones.", items: () => [["s1", "Glow Lab", "Belleza", true], ["s0", "Moda Viva", "Ropa", false], ["s3", "TechHub", "Tecnología", false], ["s7", "PIUP Pets", "Mascotas", true]].map(([id, n, c, inaug], i) => ({ id, name: n, category: c, logo: "", cover: ex(["negocio-banner.jpg", "empresarial-banner.jpg", "lugares-banner.jpg", "mascotas-banner.jpg"][i]), followers_count: 400 + i * 230, is_inaugurating: inaug })) },
  ads: { title: "Patrocinado", items: () => [{ id: "ad-demo-1", title: "Studio Market · -20% hoy", image: `${BASE}/models/bmall/art/ad-demo-1.webp`, media_type: "image", price: 48, currency: "USD", store_id: "s4" }, { id: "ad-demo-2", title: "Nueva colección en el B-Mall", image: `${BASE}/models/bmall/art/ad-demo-2.webp`, media_type: "image", store_id: "s4" }] },
};
const ORDER = { reels: ["people", "reels", "stories", "cards", "products", "stores", "ads"], feed: ["people", "stories", "reels", "cards", "stores", "products", "ads"], book: ["people", "stories", "reels", "cards", "products", "ads", "stores"], gamer: ["people", "reels", "stories", "products", "cards", "ads", "stores"], lives: ["reels", "people", "stories", "cards", "ads", "products", "stores"], series: ["reels", "people", "stories", "cards", "ads", "products", "stores"], mall: ["stores", "products", "ads", "people", "reels", "cards", "stories"] };
const TOPICS = [["diseño", 6], ["viajes", 4], ["mascotas", 3], ["cafe", 2], ["arquitectura", 2]];

const FOLLOWING = new Set();
export function discoverMock(p, method, body, params) {
  const fm = p.match(/^\/users\/([^/]+)\/follow$/);
  if (fm && method === "post") { if (FOLLOWING.has(fm[1])) FOLLOWING.delete(fm[1]); else FOLLOWING.add(fm[1]); return { following: FOLLOWING.has(fm[1]) }; }
  if (!p.startsWith("/discover")) return undefined;
  if (p === "/discover/shelves") {
    let order = ORDER[params?.app] || ORDER.feed;
    if (params?.kinds) { const w = String(params.kinds).split(","); order = order.filter((k) => w.includes(k)); }
    return { app: params?.app, personalized: true, shelves: order.filter((k) => !HIDDEN.has(k)).map((k) => ({ kind: k, title: SH[k].title, subtitle: SH[k].subtitle || null, items: SH[k].items().filter((x) => !DISMISSED.has(`${k}:${x.id}`)) })).filter((s) => s.items.length) };
  }
  if (p === "/discover/people") return { people: [...people(), ...people().map((x) => ({ ...x, id: `${x.id}b`, name: `${x.name.split(" ")[0]} ${["Vega", "Soto", "Mora", "Cruz", "Gil", "Rey"][x.id.length % 6]}`, username: `${x.username}2`, follows_you: false }))] };
  if (p === "/discover/dismiss") { DISMISSED.add(`${body.kind}:${body.item_id}`); return { ok: true }; }
  if (p === "/discover/hide-shelf") { HIDDEN.add(body.kind); return { ok: true }; }
  if (p === "/discover/algorithm/hidden-shelves") { HIDDEN.clear(); return { ok: true }; }
  if (p === "/discover/algorithm/topic") { const t = TOPICS.find((x) => x[0] === String(body.tag).replace("#", "")); if (t) t[1] = body.action === "more" ? t[1] + 3 : -4; return { ok: true }; }
  if (p === "/discover/algorithm") return { topics: TOPICS.filter((t) => t[1] > 0).sort((a, b) => b[1] - a[1]).map(([tag, weight]) => ({ tag, weight })), creators: P.slice(0, 4).map(u), follows: 12, videos_seen: 184, hidden_shelves: [...HIDDEN], dismissed: DISMISSED.size };
  return undefined;
}
