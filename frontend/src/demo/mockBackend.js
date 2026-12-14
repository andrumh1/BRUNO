import { gamerRoute } from "./gamerMock";
import { liveRoute, makeDemoLiveSocket, isLiveSocket } from "./liveMock";
import { bookRoute } from "./mockBook";
/* Modo demo (REACT_APP_DEMO=1): la app corre sin servidor. Un adaptador de axios responde con datos de ejemplo
   para poder probar la apariencia, B-Map y B-Mall 3D desde un enlace temporal. No se incluye en el build normal. */
import axios from "axios";
import anchors from "./anchors.json";
import mallWorld from "./mallWorld.json";
import CARD_DATA from "./cardData.json";
import { octoBankMock } from "./octoBankMock";
import { storeCrmMock } from "./storeCrmMock";
import { discoverMock } from "./discoverMock";
import { ordersMock } from "./ordersMock";
import { storiesMock } from "./storiesMock";
import { aiDemo, agentDemo } from "./aiDemo";
import { transferMock } from "./transferMock";

const ME = { id: "u1", name: "Brayan Amaya", username: "brayan", email: "demo@brunocard.com", avatar_url: "", bio: "Diseño identidades de marca, empaques y sitios web.", created_at: "2026-11-02T10:00:00Z", followers_count: 1, following_count: 2, location: "Bozeman, Montana" };
const CATS = [
  { id: "commerce", label: "Tiendas", icon: "🛍", color: "#FF7000" }, { id: "restaurant", label: "Restaurantes", icon: "🍽", color: "#FF8C42" },
  { id: "service", label: "Servicios", icon: "🔧", color: "#FFB54C" }, { id: "rental", label: "Arriendos", icon: "🔑", color: "#8B5CF6" },
  { id: "health", label: "Salud", icon: "🏥", color: "#26C281" }, { id: "education", label: "Educación", icon: "🎓", color: "#3B82F6" },
  { id: "office", label: "Oficinas", icon: "🏢", color: "#7C3AED" }, { id: "personal", label: "Personal / Pro", icon: "👤", color: "#EC4899" },
  { id: "event", label: "Evento", icon: "🎉", color: "#F43F5E" },
];
const NAMES = ["Bruno Café", "K&E Construction", "Andru Mieles", "Moda Viva", "Glow Lab", "Taco Loco", "TechHub", "Casa Linda", "FixIt Pros", "Rent&Go", "PIUP Pets", "Burger Bros", "Yoga Flow", "Libros del Puerto", "Studio Brayan", "Panadería Sol", "Clínica Mar", "Academia Azul", "Oficinas Riviera", "Festival Nocturno"];
const CAT_OF = ["restaurant", "service", "personal", "commerce", "commerce", "restaurant", "commerce", "commerce", "service", "rental", "commerce", "restaurant", "health", "commerce", "personal", "restaurant", "health", "education", "office", "event"];
const PINS = anchors.slice(0, NAMES.length).map(([lng, lat], i) => {
  const store = ["commerce", "restaurant"].includes(CAT_OF[i]) && i % 2 === 1;
  return {
    id: `${store ? "mall" : i % 3 === 0 ? "piup" : "card"}-d${i}`, kind: CAT_OF[i] === "event" ? "event" : "bcard", source: store ? "mall" : i % 3 === 0 ? "piup" : "card", source_id: store ? `s${i % 12}` : `d${i}`,
    lat, lng, title: NAMES[i], category: CAT_OF[i], description: "B-Card de ejemplo en BRUNO", address: "Mónaco", logo: "", avatar: "",
    rating: 4 + ((i * 7) % 10) / 10, reviews_count: 5 + i * 3, open_now: i % 4 !== 0, is_piup: i % 3 === 0, has_products: store, products_count: store ? 6 : 0,
    verified: i % 2 === 0, bcard_id: `d${i}`, user_id: i % 2 ? "u2" : "u1", username: i % 2 ? "leo" : "brayan", is_live: i === 6, live_id: i === 6 ? "live1" : undefined, viewers: i === 6 ? 37 : 0,
    trending: i % 5 === 0, starts_at: CAT_OF[i] === "event" ? "2026-12-20T20:00:00Z" : "",
  };
});
// Demo en vivo (mapa del mundo real): pines de ejemplo estables alrededor de donde esté la persona, celda por celda (~1 km)
function livePins(q) {
  const out = []; const S = 0.01;
  const a = Math.floor(+q.min_lat / S), b = Math.floor(+q.max_lat / S), c = Math.floor(+q.min_lng / S), d = Math.floor(+q.max_lng / S);
  if ((b - a + 1) * (d - c + 1) > 400) return out; // muy alejado: sin pines de ejemplo
  for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) {
    let h = (i * 73856093) ^ (j * 19349663); const rnd = () => { h = (h * 1103515245 + 12345) & 0x7fffffff; return h / 0x7fffffff; };
    const n = 1 + Math.floor(rnd() * 2);
    for (let k = 0; k < n; k++) {
      const t = PINS[Math.floor(rnd() * PINS.length)];
      out.push({ ...t, id: `${t.id}-${i}-${j}-${k}`, lat: (i + 0.1 + rnd() * 0.8) * S, lng: (j + 0.1 + rnd() * 0.8) * S, is_live: rnd() < 0.08, viewers: 12 });
    }
  }
  return out;
}
// Reels de ejemplo: sin ellos la pantalla de Reels queda vacía y no se ven el riel (me gusta, comentarios, compartir, PIP, más) ni el menú de opciones
const LEO = { id: "u2", name: "Leo", username: "leo", display_name: "Leo Moda Viva", avatar_url: "" };
const ep = (id, title, thumb, duration) => ({ id, title, thumb, duration, visibility: "public", progress: { position: 0, duration, pct: 0, completed: false } });
const mkSeries = (id, title, description, category, owner, cover, eps, following = false) => ({ id, title, description, category, owner, cover_url: cover, visibility: "public", videos: eps, count: eps.length, total_duration: eps.reduce((a, v) => a + v.duration, 0), featured_video_id: eps[0]?.id, followers_count: 128, is_following: following, watched_count: 0, hashtags: [] });
const SERIES = [
  mkSeries("se1", "Emprende con BRUNO", "Cómo vender más con tu B-Card y tu tienda en el B-Mall, paso a paso.", "negocios", { id: "u1", name: "Brayan", username: "brayan" }, "./examples/empresarial-g1.jpg", [ep("sv1", "Tu primera B-Card", "./examples/empresarial-g1.jpg", 312), ep("sv2", "Abre tu tienda en el B-Mall", "./examples/empresarial-g2.jpg", 455), ep("sv3", "Vende con B-Live", "./examples/evento-banner.jpg", 389)], true),
  mkSeries("se2", "Interiores que inspiran", "Ideas de diseño para casas y oficinas pequeñas.", "diseño", { id: "u2", name: "Leo", username: "leo" }, "./examples/empresarial-g2.jpg", [ep("sv4", "Luz natural", "./examples/empresarial-g2.jpg", 268), ep("sv5", "Colores cálidos", "./examples/empresarial-g3.jpg", 301)]),
  mkSeries("se3", "Detrás del lanzamiento", "Así preparamos el evento del sábado en el B-Mall.", "eventos", { id: "u2", name: "Leo", username: "leo" }, "./examples/evento-banner.jpg", [ep("sv6", "La idea", "./examples/evento-banner.jpg", 198), ep("sv7", "El montaje", "./examples/empresarial-g3.jpg", 244)]),
];
const REELS = [
  { id: "rp1", user: LEO, user_id: "u2", content: "Casa del bosque · nueva B-Card de arriendo #arriendos #BRUNO", media: [{ type: "image", url: "./examples/empresarial-g1.jpg" }] },
  { id: "rp2", user: { ...ME }, user_id: "u1", content: "Zona del mapa: aquí aparecen los lugares cerca de ti 📍", card_id: "d0" },
  { id: "rp3", user: LEO, user_id: "u2", content: "Interiores que inspiran #diseño", media: [{ type: "image", url: "./examples/empresarial-g2.jpg" }] },
  { id: "rp4", user: LEO, user_id: "u2", content: "Este sábado: lanzamiento en el B-Mall. ¡Te esperamos! 🎉", media: [{ type: "image", url: "./examples/evento-banner.jpg" }] },
  { id: "rp5", user: { ...ME }, user_id: "u1", content: "Tip BRUNO: comparte tu B-Card con el QR o con el enlace corto." },
  { id: "rp6", user: LEO, user_id: "u2", content: "Lugares para visitar este fin de semana", media: [{ type: "image", url: "./examples/empresarial-g3.jpg" }] },
].map((r, i) => ({ post_type: "reel", visibility: "public", likes_count: 12 + i * 7, comments_count: 2 + i, shares_count: i, views_count: 120 + i * 40, created_at: `2026-12-0${9 - i}T15:00:00Z`, ...r }));
// ---------- B-Mall: tienda boutique de ejemplo (Studio Market es de la persona de la demo) ----------
const OWN_STORE = "s4";
let OWN_STATUS = "active";
const DEMO_OPENED = new Date().toISOString(); // demo: un local recién abierto → 3 días de gran inauguración
const OWNED_BODIES = []; // demo: cuerpos premium «comprados» en esta sesión
function lampSpin() { // 24 fotos sintéticas de una lámpara girando (para probar «Girar 3D» sin escanear)
  const out = [];
  for (let i = 0; i < 24; i++) {
    const c = document.createElement("canvas"); c.width = 320; c.height = 320; const x = c.getContext("2d");
    const a = (i / 24) * Math.PI * 2;
    x.fillStyle = "rgba(0,0,0,0)"; x.clearRect(0, 0, 320, 320);
    x.fillStyle = "rgba(0,0,0,.25)"; x.beginPath(); x.ellipse(160, 292, 70, 12, 0, 0, Math.PI * 2); x.fill();
    const g = x.createLinearGradient(80, 0, 240, 0); const hl = 0.5 + Math.sin(a) * 0.35;
    g.addColorStop(0, "#cfc3b2"); g.addColorStop(Math.max(0.05, Math.min(0.95, hl)), "#fbf4ea"); g.addColorStop(1, "#bfb2a0");
    x.fillStyle = "#e9e0d2"; x.beginPath(); x.ellipse(160, 284, 58, 12, 0, 0, Math.PI * 2); x.fill();
    x.fillStyle = g; x.fillRect(153, 150, 14, 132);
    x.beginPath(); x.moveTo(70, 150); x.quadraticCurveTo(160, 20, 250, 150); x.closePath(); x.fill();
    x.fillStyle = "#fff3d6"; x.beginPath(); x.ellipse(160, 150, 90, 14, 0, 0, Math.PI * 2); x.fill();
    const mx = 160 + Math.sin(a) * 62; if (Math.cos(a) > -0.2) { x.fillStyle = `rgba(255,112,0,${0.5 + 0.5 * Math.cos(a)})`; x.beginPath(); x.arc(mx, 112, 9 * Math.max(0.3, Math.cos(a)), 0, Math.PI * 2); x.fill(); }
    out.push(c.toDataURL("image/png"));
  }
  return out;
}
let SPIN = null;
const studioProducts = () => {
  if (!SPIN && typeof document !== "undefined") SPIN = lampSpin();
  const ph = [["Arc Desk Lamp", 48, "home", "Luz cálida para tu espacio de trabajo."], ["Studio Headphones", 89, "electronics", "Sonido cerrado, almohadillas suaves."], ["Ceramic Vase", 32, "home", "Cerámica mate hecha a mano."], ["Linen Notebook Set", 18, "office", "Tres libretas cosidas a mano."], ["Retro Radio", 64, "electronics", "Radio FM con Bluetooth."], ["Stacking Cubes", 22, "home", "Bloques de madera para decorar."], ["Stone Mug", 16, "home", "Taza de gres esmaltado."], ["Ripple Candle", 14, "home", "Vela de soya con aroma a vainilla."]];
  const dg = [["Brand Kit", 24, "PDF · SVG · ZIP", "download", "Plantillas editables y guía de marca"], ["Sound Pack", 19, "WAV · 48 kHz", "download", "60 efectos para videos y apps"], ["Color Palettes", 9, "ASE · PNG", "download", "40 paletas listas para usar"], ["Icon Set", 15, "SVG · Figma", "link", "300 iconos en línea"], ["Font License", 29, "OTF · WOFF2", "license", "Licencia de escritorio y web"], ["Video LUTs", 21, "CUBE", "download", "12 LUTs para Premiere y Resolve"], ["Notion Planner", 12, "Notion", "link", "Plantilla para planear proyectos"], ["UI Mockups", 26, "Figma", "link", "20 pantallas de app listas"]];
  return [
    ...ph.map(([title, price, category, description], i) => ({ id: `sp${i}`, title, price, currency: "USD", category, description, image: "", product_kind: "physical", stock: i === 5 ? 0 : 3 + i, available: i !== 5, shipping_available: i % 2 === 0,
      ...(i === 0 && SPIN ? { model_3d: { type: "spin", frames: SPIN, angles: SPIN.map((_, k) => k * 15), status: "ready", scale: 1, rotation: [0, 0, 0], position: [0, 0, 0] }, ar_published: true } : {}) })),
    ...dg.map(([title, price, digital_format, digital_access, digital_includes], i) => ({ id: `sd${i}`, title, price, currency: "USD", category: "digital", description: `${digital_includes}. Entrega inmediata en tus pedidos.`, image: "", product_kind: "digital", digital_format, digital_access, digital_includes, available: true })),
  ];
};
const genericProducts = (sid) => [1, 2, 3, 4, 5, 6].map((n) => ({ id: `${sid}-m${n}`, store_id: sid, store: { id: sid, name: (mallWorld.stores.find((x) => x.id === sid) || {}).name || "Tienda" }, title: ["Camiseta BRUNO", "Gafas", "Taza", "Gorra", "Sudadera", "Stickers"][n - 1], price: [25, 40, 12, 18, 55, 5][n - 1], currency: "USD", image: "", product_kind: n === 6 ? "digital" : "physical", digital_format: n === 6 ? "PNG · PDF" : undefined, digital_access: n === 6 ? "download" : undefined, digital_includes: n === 6 ? "Pack de stickers para imprimir" : undefined, stock: 5, available: true, shipping_available: true, description: "Producto de ejemplo.", ...(n === 1 ? { has_options: true } : {}) }));
const productsOf = (sid) => (sid === OWN_STORE ? studioProducts() : genericProducts(sid));
// productos sueltos de ejemplo (sin tienda; casi todos gratuitos)
const looseDemo = () => {
  const ex = ["empresarial-g1.jpg", "empresarial-g2.jpg", "empresarial-g3.jpg", "evento-banner.jpg"];
  const names = ["Libros para regalar", "Plantas en esqueje", "Ropa de bebé", "Silla de escritorio", "Clases de guitarra", "Juguetes usados", "Revistas de diseño", "Lámpara de mesa", "Semillas de huerta", "Mesa de centro", "Bicicleta infantil", "Tazas de cerámica"];
  return Array.from({ length: 60 }, (_, i) => names[i % names.length]).map((t, i) => ({ id: `loose-${i + 1}`, title: t, price: i % 4 === 3 ? 8 + i : 0, currency: "USD", image: `./examples/${ex[i % ex.length]}`, product_kind: "physical", free: i % 4 !== 3, available: true }));
};
const allProducts = () => [...studioProducts(), ...["s0", "s1", "s3"].flatMap(genericProducts)];
let CART = [];
const SAVED = new Set();
const FOLLOWED = new Set();
const SPACES = {};
// Horarios de muestra: algunas tiendas 24 h, otras cerradas ahora y el resto abiertas (relativo a la hora del visitante)
const DEMO_TZ = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return "America/Bogota"; } })();
const hhmm = (h) => `${String(((h % 24) + 24) % 24).padStart(2, "0")}:00`;
function demoHours(i) {
  const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
  const now = new Date().getHours();
  const r = i % 5 === 1 ? { open: "00:00", close: "23:59" } : i % 3 === 2 ? { open: hhmm(now + 2), close: hhmm(now + 6) } : { open: hhmm(now - 3), close: hhmm(now + 7) };
  return Object.fromEntries(DAYS.map((d) => [d, [r]]));
}
const worldData = () => ({ ...mallWorld, stores: mallWorld.stores.map((s, i) => ({ ...(s.id === OWN_STORE ? { ...s, name: "Studio Market", ownerId: "u1", ownerName: "Brayan Amaya", username: "brayan", productsCount: 16, subcategory: "Diseño · Hogar" } : s), space: SPACES[s.id] || s.space || {}, opened_at: i === 1 ? DEMO_OPENED : undefined, hours: s.id === OWN_STORE ? demoHours(0) : demoHours(i), timezone: DEMO_TZ, open_now: undefined })) });
const cartSummary = () => {
  const items = CART.map((c) => ({ c, p: allProducts().find((x) => x.id === c.product_id) })).filter((x) => x.p);
  const sidOf = (p) => (/^s\d+-m/.test(p.id) ? p.id.split("-")[0] : OWN_STORE);
  const nameOf = (sid) => (sid === OWN_STORE ? "Studio Market" : (mallWorld.stores.find((x) => x.id === sid) || {}).name || "Tienda");
  const mk = (type, list, sid = OWN_STORE) => ({ key: `${sid}:${type}`, seller_id: sid === OWN_STORE ? "u1" : `owner-${sid}`, type, store_id: sid, store_ids: [sid], currency: "usd", shipping: type === "shop" ? 6 : 0, can_ship: type === "shop", can_chat: type === "shop", seller_ready: true, seller: { id: sid === OWN_STORE ? "u1" : `owner-${sid}`, name: nameOf(sid), username: nameOf(sid).toLowerCase().replace(/[^a-z0-9]/g, "") }, fee_pct: 10,
    items: list.map(({ c, p }) => ({ product_id: p.id, title: p.title, image: p.image || null, price: p.price, quantity: c.quantity, subtotal: p.price * c.quantity, stock: p.stock ?? null, product_kind: p.product_kind, digital_format: p.digital_format, digital_includes: p.digital_includes, shipping_available: !!p.shipping_available, chat_delivery: true, fulfillment: { mode: "immediate" } })),
    subtotal: list.reduce((a, { c, p }) => a + p.price * c.quantity, 0) });
  const phys = items.filter((x) => x.p.product_kind !== "digital");
  const dig = items.filter((x) => x.p.product_kind === "digital");
  const bySid = (list) => [...new Set(list.map((x) => sidOf(x.p)))].map((sid) => [sid, list.filter((x) => sidOf(x.p) === sid)]);
  const groups = [...bySid(phys).map(([sid, l]) => mk("shop", l, sid)), ...bySid(dig).map(([sid, l]) => mk("digital", l, sid))];
  return { groups, problems: [], currency: "usd", subtotal: groups.reduce((a, g) => a + g.subtotal, 0), items_count: items.length, carriers: [], bruno_fee_pct: 10 };
};

const inBox = (p, q) => p.lat >= +q.min_lat && p.lat <= +q.max_lat && p.lng >= +q.min_lng && p.lng <= +q.max_lng;

// ---- B-Mall 2D (por pisos / lista): sale del mismo mall de la demo 3D ----
const AISLE_ICON = { food_court: "🍔", clothing: "👕", beauty: "💄", sports: "⚽", tech: "💻", home: "🏠", services: "🛠️", pets: "🐾", kids: "🧸", art: "🎨" };
const FLOOR_ICON = ["🚪", "👗", "💻", "🏡", "🛠️", "⭐"];
const kindOf = (s) => (/comida|restaurant|burger|taco|sushi|pizza|café|cafe/i.test(`${s.subcategory} ${s.name} ${s.aisle_id}`) ? "restaurant" : s.type === "services" ? "service" : s.type === "rental" ? "rental" : "products");
function tile(s) {
  const w = worldData();
  const f = w.floors.find((x) => x.id === s.floor_id);
  const a = w.aisles.find((x) => x.id === s.aisle_id);
  return { id: s.id, name: s.name, slug: s.id, handle: s.handle, logo_url: s.logo_url || "", banner_url: s.cover_url || "", kind: kindOf(s), kind_label: s.subcategory || "", category: s.subcategory || "",
    location: `${f ? f.label : ""}${a ? ` · ${a.label}` : ""}`, mall_location: `${f ? f.label : ""}${a ? ` · ${a.label}` : ""}`, floor: Number(s.floor_id), aisle: (a && a.id.split(":")[1]) || "", listings_count: s.products_count || 0,
    rating: s.rating, is_open: true, delivery_enabled: kindOf(s) === "restaurant", is_confirmed: !!s.is_confirmed };
}
function buildingData() {
  const w = worldData();
  const floors = w.floors.map((f, i) => {
    const aisles = w.aisles.filter((a) => a.floor_id === f.id).map((a) => {
      const st = w.stores.filter((s) => s.aisle_id === a.id);
      return { id: a.id.split(":")[1], name: a.name, icon: AISLE_ICON[a.id.split(":")[1]] || "🛍️", kind: "aisle", stores_count: st.length, confirmed_count: st.filter((s) => s.is_confirmed).length, stores: st.map(tile) };
    });
    return { floor: Number(f.id), position: i + 1, name: f.name, icon: FLOOR_ICON[i] || "🏬", aisles, stores_count: aisles.reduce((n, a) => n + a.stores_count, 0) };
  });
  const order = floors.map((f) => f.floor);
  return { floors, featured: [], stores_total: w.stores.length, floor_order: { order, locked: false, custom: false, default: order } };
}

// ---- B-Cards: datos reales del servidor (ejemplos de todos los tipos, plantillas, premium, catálogo) ----
function exampleCard(type, template, lang) {
  const l = lang === "en" ? "en" : "es";
  const t = String(type || "").replace(/^example-/, "");
  const base = CARD_DATA.cards[t]?.[l] || CARD_DATA.cards[t]?.es;
  if (!base) return null;
  const preset = template && CARD_DATA.designs[template] ? template : base.example_preset;
  const d = CARD_DATA.designs[preset];
  if (!d || preset === base.example_preset) return base;
  const design = JSON.parse(JSON.stringify(d.card_design).replace(/__BANNER__/g, base.banner_url || ""));
  const list = CARD_DATA.snap[`/api/card-examples?lang=${l}`];
  const nm = list.presets.find((x) => x.id === preset)?.name || list.premium.find((x) => x.id === preset)?.name || preset;
  return { ...base, template_id: preset, legacy_template: preset, example_preset: preset, preset_name: nm, card_design: design, is_animated: d.is_animated, is_premium_preview: d.is_premium_preview, ...(d.premium_price_usd != null ? { premium_price_usd: d.premium_price_usd, premium_price_octo_a: d.premium_price_octo_a, premium_tier: d.premium_tier } : {}) };
}
function storeCard(cardId) {
  const st = worldData().stores.find((x) => x.bcard_id === cardId);
  if (!st) return null;
  const base = exampleCard(kindOf(st) === "restaurant" ? "negocio" : st.type === "services" ? "servicios" : "negocio", null, "es");
  return base && { ...base, id: cardId, is_example: false, title: st.name, subtitle: st.subcategory || "", description: `${st.name} · ${st.subcategory || "Tienda"} en el B-MALL de BRUNO.`, user_id: st.user_id, owner_name: st.user?.name };
}

const layouts = {};
let avatar = null;

const DEMO_CARDS = {};
const INVITES = {};
const ago = (m) => new Date(Date.now() - m * 60000).toISOString();
const DEMO_CHATS = [
  { id: "dc1", is_group: false, participants: ["u1", "u2"], other_participants: [{ id: "u2", username: "laura", display_name: "Laura Gómez" }], last_message: { content: "¡Te escribo desde HIVE! 🐝", sender_id: "u2", source_app: "hive" }, last_message_at: ago(3), unread_count: 1 },
  { id: "dc3", is_group: true, name: "Equipo BRUNO", admin_id: "u1", participants: ["u1", "u2", "u3"], members_count: 3, other_participants: [{ id: "u2", username: "laura", display_name: "Laura Gómez" }, { id: "u3", username: "mateo", display_name: "Mateo Ríos" }], last_message: { content: "Mañana lanzamos 🚀", sender_id: "u2" }, last_message_at: new Date(Date.now() - 20 * 60000).toISOString(), unread_count: 0 },
  { id: "dc2", is_group: false, participants: ["u1", "u3"], other_participants: [{ id: "u3", username: "mateo", display_name: "Mateo Ríos" }], last_message: { content: "¿Me lo dejas en 80 Octos?", sender_id: "u3" }, last_message_at: ago(40), unread_count: 0 },
];
const DEMO_PEOPLE = [
  { id: "u2", handle: "laura", username: "Laura Gómez", display_name: "Laura Gómez", avatar_url: null },
  { id: "u3", handle: "mateo", username: "Mateo Ríos", display_name: "Mateo Ríos", avatar_url: null },
  { id: "u4", handle: "sofi.art", username: "Sofía Arango", display_name: "Sofía Arango", avatar_url: null },
  { id: "u5", handle: "elior", username: "Elior Vale", display_name: "Elior Vale", avatar_url: null },
  { id: "u6", handle: "ana.lu", username: "Ana Lucía", display_name: "Ana Lucía", avatar_url: null },
  { id: "u7", handle: "luis_dev", username: "Luis Peña", display_name: "Luis Peña", avatar_url: null },
];
const DEMO_MSGS = {
  dc1: [
    { id: "m1", chat_id: "dc1", sender_id: "u2", content: "Hola Brayan, vi tu B-Card 👀", created_at: ago(60), is_read: true, sender: { username: "laura", display_name: "Laura Gómez" } },
    { id: "m2", chat_id: "dc1", sender_id: "u1", content: "¡Hola! Gracias, ¿hablamos?", created_at: ago(55), is_read: true },
    { id: "m3", chat_id: "dc1", sender_id: "u2", content: "¡Te escribo desde HIVE! 🐝", created_at: ago(3), source_app: "hive", is_read: false, sender: { username: "laura", display_name: "Laura Gómez" } },
  ],
  dc2: [{ id: "m4", chat_id: "dc2", sender_id: "u3", content: "¿Me lo dejas en 80 Octos?", created_at: ago(40), is_read: true, sender: { username: "mateo", display_name: "Mateo Ríos" } }],
};
const PUBLISH = {};
const DEMO_LEVELS = [["Novato", 0, "🌱"], ["Activo", 100, "⭐"], ["Popular", 500, "🔥"], ["Influencer", 1500, "💎"], ["Embajador", 5000, "👑"], ["Leyenda", 15000, "🏆"]].map(([name, min_points, badge], i) => ({ level: i + 1, name, min_points, badge }));
function route(method, path, params, body) {
  const [p0, qs] = path.replace(/^.*?\/api/, "").split("?");
  const p = p0;
  if (qs) params = { ...Object.fromEntries(new URLSearchParams(qs)), ...(params || {}) };
  const bk = bookRoute(method, p, params, body);
  if (bk !== undefined) return bk;
  const gm = gamerRoute(method, p, params, body);
  if (gm !== undefined) return gm;
  const lv = liveRoute(method, p, body);
  if (lv !== undefined) return lv;
  if (p === "/auth/refresh") return { access_token: "demo", user: ME, expires_in: 86400 };
  if (p === "/auth/me") return ME;
  // Ingresos (datos de ejemplo de la demo, misma forma que /api/earnings/*)
  if (p === "/earnings/summary") return { currency: "usd", goal: { earned_minor: 4200, goal_minor: 10000, earned: 42, goal: 100, remaining: 58, pct: 42 }, earned: 42, reversed: 0, on_hold: 12, available: 30, available_minor: 3000, withdrawn: 0, can_withdraw: false,
    min_withdrawal: 10, withdrawal_fee: 1, release_days: 7, fees: { marketplace_pct: 10, gift_pct: 30, live_ticket_pct: 20, stripe_fee_paid_by: "creator", views_rate_per_1000: 0 },
    account: { connected: false, ready: false, next_step: "Conecta tu cuenta para retirar", requirements_due: [] }, by_source: { marketplace: 18, gift: 14, live_ticket: 10, views: 0 }, withdrawals: [], receipts: [], global_payouts: { enabled: false, countries: {} }, mode: "test" };
  if (p === "/earnings/history") return { rows: [{ id: "e1", date: new Date().toISOString(), source: "gift", source_label: "Regalo en live", name: "🌹 Rosa ×3", status: "available", currency: "usd", gross: 3, net: 2.1 }], total: 1 };
  if (p === "/earnings/statements") return [];
  // Puntos ↔ Octo (datos de ejemplo de la demo)
  if (p === "/points/me") return { total_points: 120, level: DEMO_LEVELS[1], next_level: DEMO_LEVELS[2], points_to_next_level: 380, streak_days: 3, recent_earnings: [] };
  if (p === "/points/leaderboard") return { my_rank: 4, leaderboard: [["Laura Gómez", 2140, 4, 12], ["Mateo Ríos", 1710, 4, 6], ["Sofía Vargas", 640, 3, 2], ["Brayan Amaya", 120, 2, 3], ["Julián Pérez", 85, 1, 0]].map(([n, pts, lv, st], i) => ({ rank: i + 1, user_id: `u${i}`, username: n, avatar_url: null, total_points: pts, level: DEMO_LEVELS[lv - 1], streak_days: st })) };
  if (p === "/points/history") return [{ id: "h1", action: "daily_login", points: 5, description: "Check-in diario (día 3)", created_at: new Date().toISOString() }, { id: "h2", action: "first_card", points: 100, description: "Puntos por: first card", created_at: new Date(Date.now() - 864e5).toISOString() }, { id: "h3", action: "create_post", points: 10, description: "Puntos por: create post", created_at: new Date(Date.now() - 2 * 864e5).toISOString() }];
  // Activación de Octo + metas diarias (ejemplo: cuenta bancaria aún sin confirmar)
  if (p === "/octo/activation") return { active: false, required: true, bank_started: false, action_url: "/earnings", message: "Confirma tu cuenta bancaria para comprar, recibir y ganar Octo." };
  if (p === "/octo/goals") return { unlocks: [["octo", "Comprar, recibir y ganar Octo"], ["goals", "Metas diarias que pagan Octo"], ["gifts", "Recibir regalos en tus lives"], ["sales", "Vender en el B-Mall y cobrar directo a tu banco"], ["store", "Tienda confirmada al instante en el B-Mall"], ["tickets", "Cobrar entradas de lives y eventos"], ["payouts", "Retirar tus ganancias"]].map(([id, label]) => ({ id, label })), enabled: true, active: false, day: new Date().toISOString().slice(0, 10), day_reset: "00:00 UTC", all_done: false, all_streak: 0, all_paid_today: false, all_bonus: { currency: "B", today: 10, max: 50 },
    goals: [["active", "Entra y mantén tu racha", 1, 1, "B", 2], ["watch", "Mira 10 videos completos", 6, 10, "C", 10], ["upload", "Publica un video o reel", 0, 1, "B", 5], ["likes", "Recibe 10 likes", 4, 10, "B", 5], ["share", "Comparte 2 productos", 0, 2, "B", 3]]
      .map(([id, label, progress, target, currency, amount]) => ({ id, label, progress, target, done: progress >= target, paid: false, currency, amount })) };
  if (p === "/points/rewards") {
    const rw = { 2: ["C", 50], 3: ["C", 150], 4: ["B", 50], 5: ["B", 150], 6: ["A", 0] };
    const unit = { A: "Oro", B: "Plata", C: "Bronce" };
    return { total_points: 120, wallet: { A: { amount: 300 }, B: { amount: 86 }, C: { amount: 50 } },
      levels: DEMO_LEVELS.map((l) => { const r = rw[l.level]; return { ...l, reached: 120 >= l.min_points, claimed: l.level === 2, reward: r ? { currency: r[0], amount: r[1], label: `${r[1]} ${unit[r[0]]}` } : null, coming_soon: !!r && r[1] === 0 }; }),
      weekly_ranking: { enabled: true, prizes: [300, 150, 75].map((a, i) => ({ rank: i + 1, amount: a, label: `${a} Plata` })) }, competitions: [] };
  }
  if (/^\/users\/[^/]+\/profile/.test(p)) return { ...ME, posts_count: 0 };
  if (p === "/map-pins/categories") return { categories: CATS };
  if (p === "/map/pins") return { pins: process.env.REACT_APP_DEMO_LIVE === "1" ? livePins(params || {}) : PINS.filter((x) => inBox(x, params || {})) };
  if (p === "/map/card-items") return { reels: [{ id: "r1", title: "Nuevo menú de temporada" }, { id: "r2", title: "Detrás de cámaras" }], lives: [], stories: [{ id: "st1", title: "Hoy en la tienda" }], products: [{ id: "m01", title: "Producto destacado", price: 25, currency: "USD" }, { id: "m02", title: "Combo especial", price: 18, currency: "USD" }], events: [] };
  if (p === "/posts/recommended-videos" || (p === "/posts" && params && params.media_only)) return REELS;
  const rp = p.match(/^\/posts\/(rp\d)$/); if (rp) return REELS.find((r) => r.id === rp[1]) || null;
  if (p === "/stories/located") return { stories: [] };
  if (p === "/mall/world") return worldData();
  // publicidad de muestra en vallas y cuadros (datos de ejemplo de la demo)
  if (p === "/mall/world/ads") {
    const img = (n) => `${process.env.PUBLIC_URL || "."}/models/bmall/art/ad-demo-${n}.webp`;
    const prod = allProducts()[0];
    return { ads: [
      { id: "ad-demo-1", title: "Studio Market · -20% hoy", media: { type: "image", url: img(1) }, placements: ["aisle", "exterior", "wall"], price_label: prod ? `USD ${Number(prod.price || 0).toFixed(2)}` : "", action: { type: "product", store_id: OWN_STORE, product_id: prod?.id } },
      { id: "ad-demo-2", title: "Sushi Go · Combo para dos", media: { type: "image", url: img(2) }, placements: ["aisle"], action: { type: "store", store_id: "x5" } },
    ] };
  }
  // productos sueltos (publicados sin tienda; casi siempre gratuitos) → estantes esquineros del B-Mall 3D
  if (p === "/mall/world/loose") {
    return { products: looseDemo() };
  }
  const lp = p.match(/^\/marketplace\/products\/(loose-\d+)$/); if (lp) { const it = looseDemo().find((x) => x.id === lp[1]); if (it) return { ...it, images: [it.image], description: "Producto publicado sin tienda (de ejemplo).", status: "active", listing_type: "product", seller: { id: "u2", name: "Leo", username: "leo" }, user_id: "u2" }; }
  const sst = p.match(/^\/mall\/stores\/([^/]+)\/status$/); if (sst && method === "patch") { OWN_STATUS = params?.status || "active"; return { ok: true, status: OWN_STATUS }; }
  if (p === "/mall/my-stores") return { stores: [{ id: OWN_STORE, name: "Studio Market", logo: "", status: OWN_STATUS, kind: "products" }] };
  if (p === "/mall/promotions/request" && method === "post") return { ok: true, id: "promo-demo", status: "pending_billing" };
  const wp = p.match(/^\/mall\/world\/stores\/([^/]+)\/products/); if (wp) return { products: productsOf(wp[1]) };
  // ficha 2D de un producto de tienda (la misma que abre «Comprar ahora» / «Página del producto» en el 3D)
  const sp = p.match(/^\/marketplace\/products\/((s\d+)-m\d+|s[pd]\d+)$/);
  if (sp && method === "get") {
    const sid = sp[2] || OWN_STORE; const it = productsOf(sid).find((x) => x.id === sp[1]); const st = worldData().stores.find((x) => x.id === sid);
    if (it) {
      const opts = it.has_options ? { colors: ["Negro", "Naranja"], sizes: ["S", "M", "L"], variants: ["Negro", "Naranja"].flatMap((c) => ["S", "M", "L"].map((z) => ({ id: `${it.id}-${c}-${z}`, name: `${c} / ${z}`, color: c, size: z, stock: 4, active: true }))) } : {};
      return { ...it, ...opts, images: it.image ? [it.image] : [], status: "active", listing_type: "product", store_id: sid, seller_id: "u2", user_id: "u2", is_owner: sid === OWN_STORE, seller: { id: "u2", name: st?.name || "Tienda", username: "tienda" }, store: st ? { id: sid, name: st.name, slug: sid, kind: "store" } : null };
    }
  }
  if (p === "/money/quote" && method === "post" && body?.kind === "marketplace") {
    const all = [...worldData().stores.flatMap((x) => productsOf(x.id)), ...looseDemo()]; const it = all.find((x) => x.id === body.ref_id) || { title: "Producto", price: 10 };
    const q = Math.max(1, body.quantity || 1); const sub = (it.price || 0) * q; const fee = +(sub * 0.05).toFixed(2);
    return { name: it.title, quantity: q, currency: "USD", subtotal: sub, shipping: 0, discount: 0, bruno_fee: fee, bruno_fee_pct: 5, total: sub, seller_net: +(sub - fee).toFixed(2), sale_type: "one_time", accepts_coupons: false, delivery_mode: "shipping", collects_shipping_address: true, variant: body.option || null, octo_b: null };
  }
  if (p === "/money/checkout" && method === "post" && body?.kind === "marketplace") return { checkout_url: null, session_id: "demo-marketplace", ledger_id: "demo" };
  if (p === "/mall/plan") return { plan: { id: "plus250", price_usd: 30, products: 250, scanner: true, ar: 20 }, usage: { used: 16, ar_used: 1 }, plans: [] };
  // B-Series de ejemplo
  if (p === "/series/public" || p === "/series/following" || p === "/series/mine") {
    const q = String((params && params.q) || "").toLowerCase(); const cat = params && params.category;
    let rows = p === "/series/mine" ? SERIES.filter((s) => s.owner.id === "u1") : p === "/series/following" ? SERIES.filter((s) => s.is_following) : SERIES.filter((s) => s.visibility === "public");
    if (cat) rows = rows.filter((s) => s.category === cat);
    if (q) rows = rows.filter((s) => `${s.title} ${s.description}`.toLowerCase().includes(q));
    return rows;
  }
  const se = p.match(/^\/series\/([^/]+)$/); if (se && se[1] !== "new") { const s = SERIES.find((x) => x.id === se[1]); return s || null; }
  const sf = p.match(/^\/series\/([^/]+)\/follow$/); if (sf) { const s = SERIES.find((x) => x.id === sf[1]); if (s) { s.is_following = !s.is_following; s.followers_count += s.is_following ? 1 : -1; } return { following: s?.is_following, followers_count: s?.followers_count }; }
  if (/^\/series\/[^/]+\/related$/.test(p)) return SERIES.slice(0, 2);
  if (p === "/series/candidates") return [];
  if (p === "/mall/building") return buildingData();
  if (p === "/card-examples") return CARD_DATA.snap[`/api/card-examples?lang=${params?.lang === "en" ? "en" : "es"}`];
  const cex = p.match(/^\/card-examples\/([^/]+)$/);
  if (cex) return exampleCard(cex[1], params?.template, params?.lang);
  if (p === "/card-activation/catalog") return CARD_DATA.snap[`/api/card-activation/catalog?market=${params?.market === "CO" ? "CO" : "US"}`];
  if (p === "/premium-templates") return CARD_DATA.snap["/api/premium-templates"];
  const aid = aiDemo(p, method, body) || agentDemo(p, method, body); if (aid !== undefined) return aid;
  const trm = transferMock(p, method); if (trm !== undefined) return trm;
  const stm = storiesMock(p, method, body, params); if (stm !== undefined) return stm;
  const om = ordersMock(p, method, body, params); if (om !== undefined) return om;
  const dsc = discoverMock(p, method, body, params); if (dsc !== undefined) return dsc;
  const crm = storeCrmMock(p, method, body, params, OWN_STORE, SAVED); if (crm !== undefined) return crm;
  const ob = octoBankMock(p, method, body, params, p === "/octo/wallet" ? CARD_DATA.snap["/api/octo/wallet"] : null); if (ob !== undefined) return ob;
  if (p === "/octo/wallet") return CARD_DATA.snap["/api/octo/wallet"];
  // Evento: publicar en Feed / B-Map / B-Mall (demo en memoria) y cartelera del B-Mall
  const ep = p.match(/^\/event-publish\/([^/]+)$/);
  if (ep) { const st = (PUBLISH[ep[1]] = PUBLISH[ep[1]] || { feed: false, map: false, mall: false, has_location: true }); if (method === "post") Object.entries(body || {}).forEach(([k, v]) => { if (k in st) st[k] = !!v; }); return st; }
  if (p === "/events/board") { const ev = CARD_DATA.cards.evento?.es; const base = { banner_url: ev?.banner_url, venue: "Teatro Demo", url: "/cards/examples/evento" }; return { events: [{ ...base, id: "ev1", title: ev?.title || "Festival Norte", date: "2027-03-14", time: "09:00", price: "Desde $20" }, { ...base, id: "ev2", title: "Noche Norte Fest (ejemplo)", date: "2027-04-02", time: "20:00", price: "$15" }, { ...base, id: "ev3", title: "Feria de emprendedores (ejemplo)", date: "2027-04-20", time: "10:00", price: "Gratis", venue: "Plaza Demo" }] }; }
  // Envíos de Invitación (demo en memoria: enlaces personales y confirmaciones)
  const ci = p.match(/^\/card-invites\/([^/]+)\/guests(?:\/([^/]+))?$/);
  if (ci) {
    const list = (INVITES[ci[1]] = INVITES[ci[1]] || [["Familia Pérez", 4, "yes", 2], ["Laura Gómez", 1, "opened", 1], ["Mateo Ríos", 2, null, 0]].map(([name, seats, st, opens], i) => ({ id: `g${i}`, card_id: ci[1], token: `demo${i}`, name, seats, rsvp: st === "yes" ? "yes" : null, rsvp_seats: st === "yes" ? seats : null, opens, contact: null, created_at: new Date().toISOString(), url: `${window.location.origin}/c/${ci[1]}?inv=demo${i}` })));
    if (method === "post") { const add = (body?.guests || []).map((g, i) => ({ id: `g${Date.now()}${i}`, card_id: ci[1], token: `t${Date.now()}${i}`, name: g.name, seats: g.seats || 1, contact: g.contact || null, rsvp: null, opens: 0, created_at: new Date().toISOString(), url: `${window.location.origin}/c/${ci[1]}?inv=t${Date.now()}${i}` })); list.push(...add); return { guests: add }; }
    if (method === "delete") { INVITES[ci[1]] = list.filter((g) => g.id !== ci[2]); return { deleted: true }; }
    if (method === "patch") { const g = list.find((x) => x.id === ci[2]); if (g) g.sent_at = new Date().toISOString(); return g || {}; }
    const yes = list.filter((g) => g.rsvp === "yes");
    return { guests: list, card_url: `${window.location.origin}/c/${ci[1]}`, stats: { total: list.length, opened: list.filter((g) => g.opens).length, yes: yes.length, no: list.filter((g) => g.rsvp === "no").length, pending: list.filter((g) => !g.rsvp).length, seats_invited: list.reduce((a, g) => a + g.seats, 0), seats_confirmed: yes.reduce((a, g) => a + (g.rsvp_seats || g.seats), 0), unlimited: true } };
  }
  const co = p.match(/^\/card-invites\/open\/([^/]+)(\/rsvp)?$/);
  if (co) return co[2] ? { ok: true, guest: { name: "Laura Gómez", seats: 2, rsvp: body?.rsvp } } : { card_id: "example-invitacion", guest: { name: "Laura Gómez", seats: 2, rsvp: null } };
  // borradores de tarjetas en la demo (guardado en memoria, para probar el editor y la compra de plantilla al final)
  if (p === "/cards" && method === "post") { const id = `demo-card-${Object.keys(DEMO_CARDS).length + 1}`; DEMO_CARDS[id] = { ...(body || {}), id, is_draft: true }; return DEMO_CARDS[id]; }
  const cdraft = p.match(/^\/cards\/([^/]+)\/draft$/);
  if (cdraft && method === "put") { DEMO_CARDS[cdraft[1]] = { ...(DEMO_CARDS[cdraft[1]] || {}), ...(body || {}), id: cdraft[1] }; return DEMO_CARDS[cdraft[1]]; }
  if (p === "/premium-templates/licenses") return { licenses: [] };
  const cview = p.match(/^\/cards\/([^/]+)$/);
  if (cview && method === "get" && cview[1] !== "examples") { const c = cview[1].startsWith("example-") ? exampleCard(cview[1], params?.template, params?.lang) : storeCard(cview[1]); if (c) return c; }
  if (p === "/mall/catalog") return { cuisines: ["hamburguesas", "tacos", "sushi", "pizza", "café"], categories: [], kinds: [] };
  const bf = p.match(/^\/mall\/building\/floor\/(\d+)$/);
  if (bf) {
    const f = buildingData().floors.find((x) => String(x.floor) === bf[1]);
    const q = String((params && params.q) || "").toLowerCase();
    if (!f) return { floor: Number(bf[1]), position: Number(bf[1]), name: "", icon: "🏬", aisles: [] };
    return { ...f, aisles: f.aisles.map((a) => { const st = a.stores.filter((x) => !q || x.name.toLowerCase().includes(q)); return { ...a, stores: st, stores_count: st.length }; }) };
  }
  const ba = p.match(/^\/mall\/building\/(\d+)\/([a-z_]+)$/);
  if (ba) {
    const f = buildingData().floors.find((x) => String(x.floor) === ba[1]);
    const a = f && f.aisles.find((x) => x.id === ba[2]);
    if (!a) return { label: `Piso ${ba[1]}`, kind: "aisle", stores: [] };
    return { label: `Piso ${f.floor} · ${a.name}`, kind: "aisle", floor: f.floor, aisle: a.id, stores: a.stores.map((x) => ({ ...x, products: productsOf(x.id).slice(0, 6) })) };
  }
  if (p === "/mall/home") {
    const st = worldData().stores.map(tile);
    const counts = st.reduce((c, x) => { const k = x.kind === "products" ? "product" : x.kind === "restaurant" ? "restaurants" : x.kind; c[k] = (c[k] || 0) + 1; c.all = (c.all || 0) + 1; return c; }, {});
    return { stores: st, featured: [], counts, stores_total: st.length };
  }
  if (p === "/mall/stores" && method === "get" && params && (params.floor || params.aisle || params.kind || Number(params.limit) === 60)) {
    const q = String(params.q || "").toLowerCase();
    let rows = worldData().stores.map(tile);
    if (params.floor) rows = rows.filter((x) => String(x.floor) === String(params.floor));
    if (params.aisle) rows = rows.filter((x) => x.aisle === params.aisle);
    if (params.kind) rows = rows.filter((x) => x.kind === params.kind);
    if (q) rows = rows.filter((x) => `${x.name} ${x.category}`.toLowerCase().includes(q));
    return { stores: rows, total: rows.length, building: buildingData().floors };
  }
  if (p === "/mall/stores" && method === "get") {
    const q = String((params && params.q) || "").toLowerCase();
    const ext = [{ id: "ext1", name: "Café La Colina", category: "Cafetería", location: "Medellín" }, { id: "ext2", name: "Libros del Puerto", category: "Librería", location: "Cartagena" }, { id: "ext3", name: "Moda Andina", category: "Ropa", location: "Bogotá" }];
    const all = [...worldData().stores.map((s) => ({ id: s.id, name: s.name, logo: s.logo || "", category: s.subcategory || s.category || "" })), ...ext];
    const rows = all.filter((s) => !q || `${s.name} ${s.category} ${s.location || ""}`.toLowerCase().includes(q));
    return { stores: rows, total: rows.length };
  }
  if (p === "/mall/saved-stores/ids") return { ids: [...SAVED] };
  const ss = p.match(/^\/mall\/saved-stores\/([^/]+)$/); if (ss) { if (method === "post") SAVED.add(ss[1]); if (method === "delete") SAVED.delete(ss[1]); return { saved: method === "post" }; }
  if (p === "/mall/saved-stores") return { stores: worldData().stores.filter((s) => SAVED.has(s.id)).map((s) => ({ id: s.id, name: s.name, logo: s.logo || "", category: s.subcategory || "", products_count: productsOf(s.id).length, status: "active", available: true })) };
  if (p === "/marketplace/cart/add") {
    const pr = allProducts().find((x) => x.id === body?.product_id);
    if (!pr) return { status: "added" };
    const ex = CART.find((c) => c.product_id === pr.id);
    const q = Math.max(1, Number(body?.quantity) || 1);
    if (ex) { if (pr.product_kind !== "digital") ex.quantity += q; } else CART.push({ product_id: pr.id, quantity: pr.product_kind === "digital" ? 1 : q });
    return { status: "added" };
  }
  if (p === "/marketplace/cart") { if (method === "delete") { CART = []; return { status: "cleared" }; } return { items: CART.map((c) => ({ ...c, product: allProducts().find((x) => x.id === c.product_id) })), total: 0 }; }
  const cdel = p.match(/^\/marketplace\/cart\/([^/]+)$/); if (cdel && cdel[1] !== "summary") { if (method === "delete") CART = CART.filter((c) => c.product_id !== cdel[1]); if (method === "put") { const it = CART.find((c) => c.product_id === cdel[1]); if (it) it.quantity = body?.quantity || it.quantity; } return { ok: true }; }
  if (p === "/marketplace/cart/summary") return cartSummary();
  // B-Card → B-Mall / B-Map (demo: la tienda vinculada a la tarjeta o, si no hay, una tienda de ejemplo)
  const bc = p.match(/^\/mall\/by-card\/([^/]+)$/);
  if (bc) {
    const all = worldData().stores;
    const st = all.find((x) => x.bcard_id === bc[1]) || all[[...bc[1]].reduce((n, ch) => n + ch.charCodeAt(0), 0) % all.length];
    return { store: { id: st.id, name: st.name, logo_url: st.logo_url || "", floor: st.floor_id }, map: { lat: st.lat ?? 45.6793, lng: st.lng ?? -111.0429, label: st.name } };
  }
  const sfo = p.match(/^\/mall\/stores\/([^/]+)\/follow$/);
  if (sfo && method === "post") { if (FOLLOWED.has(sfo[1])) FOLLOWED.delete(sfo[1]); else FOLLOWED.add(sfo[1]); return { following: FOLLOWED.has(sfo[1]), notify: true, followers_count: 40 + (FOLLOWED.has(sfo[1]) ? 1 : 0) }; }
  const sd = p.match(/^\/mall\/stores\/([^/]+)$/);
  if (sd && method === "get") {
    const raw = worldData().stores.find((x) => x.id === sd[1] || x.handle === sd[1]);
    if (raw) {
      const t = tile(raw);
      const items = productsOf(raw.id).map((x) => ({ ...x, title: x.title || x.name, image: x.image || x.image_url || null }));
      return { ...t, description: raw.description || `${raw.name} · ${raw.subcategory || "B-MALL"}`, status: "active", is_owner: raw.id === OWN_STORE, is_following: FOLLOWED.has(raw.id), follow_notify: true, ...(raw.id === OWN_STORE ? { opened_at: DEMO_OPENED, inauguration_until: new Date(Date.parse(DEMO_OPENED) + 3 * 864e5).toISOString(), is_inaugurating: true } : {}), followers_count: 40 + raw.slot * 7,
        owner: raw.user, user: raw.user, featured: items.slice(0, 4), groups: [{ id: "all", name: t.kind === "restaurant" ? "Menú" : "Catálogo", items }], ungrouped: [], bcard_id: raw.bcard_id,
        // datos de «Información» y «Ubicación» (demo)
        geo: raw.lat != null ? { lat: raw.lat, lng: raw.lng } : { lat: 45.6793 + ((raw.slot * 37) % 11 - 5) * 0.0011, lng: -111.0429 + ((raw.slot * 53) % 13 - 6) * 0.0013 },
        address: raw.address || `${120 + raw.slot * 14} W Main St`, location: raw.city || "Bozeman, MT",
        contact: { phone: raw.phone || null, whatsapp: raw.whatsapp || raw.phone || null, website: raw.url || null },
        hours: { mon: [{ open: "09:00", close: "19:00" }], tue: [{ open: "09:00", close: "19:00" }], wed: [{ open: "09:00", close: "19:00" }], thu: [{ open: "09:00", close: "19:00" }], fri: [{ open: "09:00", close: "20:00" }], sat: [{ open: "10:00", close: "18:00" }], sun: [] },
        payment_methods: ["bruno", "cash", "transfer"], rating_avg: raw.rating, rating_count: raw.reviews_count, confirmation_status: raw.is_confirmed ? "confirmed" : "none" };
    }
  }
  const spc = p.match(/^\/mall\/stores\/([^/]+)\/space$/);
  if (spc) { const st = worldData().stores.find((x) => x.id === spc[1]); if (method === "put") SPACES[spc[1]] = { ...(SPACES[spc[1]] || {}), ...body }; return { store_id: spc[1], name: st?.name || "Mi tienda", space: SPACES[spc[1]] || {} }; }
  const lay = p.match(/^\/mall\/stores\/([^/]+)\/layout/);
  if (lay) { if (method === "put") layouts[lay[1]] = body; return layouts[lay[1]] || null; }
  // cuerpos premium del avatar (US$3 c/u): en la demo la «compra» se simula sin cobro
  if (p === "/mall/avatar/bodies") return { free: ["hombre", "mujer"], premium: ["alien", "robot", "felino", "oso", "conejo", "dino", "zombi"], price_usd_minor: 300, owned: ["hombre", "mujer", ...OWNED_BODIES] };
  if (p === "/money/checkout" && method === "post" && body?.kind === "avatar_body") { if (body.option && !OWNED_BODIES.includes(body.option)) OWNED_BODIES.push(body.option); return { checkout_url: null, session_id: "demo-avatar-body", ledger_id: "demo" }; }
  if (p === "/mall/avatar") { if (method === "put") avatar = body; return avatar; }
  if (/^\/map\/store\//.test(p)) { const s = PINS.find((x) => x.source === "mall"); return { lat: s.lat, lng: s.lng }; }
  // Chats de ejemplo (con mensajes llegados desde HIVE) y estado del puente BRUNO ↔ HIVE
  if (p === "/ovc/hive/status") return { chat_sync_enabled: true, relay_enabled: true, relay_configured: true, web_url: "https://hivemsn.com" };
  if (p === "/ovc/hive/link") return { url: `https://hivemsn.com/chat/${params?.chat_id || ""}${params?.action ? `?action=${params.action}` : ""}`, mode: "conversation", synced: true, handle: "laura", action: params?.action || null };
  if (p === "/ovc/hive/unread") return { count: 1, chats: 1 };
  if (p === "/chats" && method === "get" && !params?.space) return DEMO_CHATS;
  // grupo demo: info, miembros y búsqueda por @
  if (p === "/users/search") { const q = String(params?.q || "").replace(/^@/, "").toLowerCase(); return q.length < 2 ? [] : DEMO_PEOPLE.filter((u) => u.handle.includes(q) || u.display_name.toLowerCase().includes(q)); }
  const gi = p.match(/^\/chats\/(dc3)\/info$/);
  if (gi) { const c = DEMO_CHATS.find((x) => x.id === "dc3"); return { id: "dc3", name: c.name, admin_id: "u1", participants: c.participants, members: c.participants.map((id) => DEMO_PEOPLE.find((u) => u.id === id) || { id, display_name: "Brayan Amaya", username: "brayan", handle: "brayan" }) }; }
  const grpM = p.match(/^\/chats\/(dc3)\/members$/);
  if (grpM && method === "post") { const c = DEMO_CHATS.find((x) => x.id === "dc3"); const add = (body?.user_ids || []).filter((id) => !c.participants.includes(id)); c.participants.push(...add); c.members_count = c.participants.length; return { added: add.map((id) => DEMO_PEOPLE.find((u) => u.id === id)).filter(Boolean) }; }
  if (p === "/chats/dc3/messages") return [{ id: "g1", chat_id: "dc3", sender_id: "u2", content: "Mañana lanzamos 🚀", created_at: new Date(Date.now() - 20 * 60000).toISOString(), is_read: true, sender: { username: "laura", display_name: "Laura Gómez" } }];
  const dm = p.match(/^\/chats\/(dc\d)\/messages$/);
  if (dm && method === "get") return DEMO_MSGS[dm[1]] || [];
  if (/^\/(chats|notifications|follows|groups)(\/|$)/.test(p) || p === "/posts/continue-watching") return [];
  if (/categories$/.test(p) && p !== "/map-pins/categories") return [];
  if (method !== "get") return { ok: true };
  return { items: [], products: [], stores: [], cards: [], posts: [], reels: [], floors: [], categories: [], collections: [], total_items: 0, stories: [], results: [], counts: {} };
}

export function installMockBackend() {
  try { localStorage.setItem("user", JSON.stringify(ME)); localStorage.setItem("bruno_onboarding_done", "1"); } catch { /* ignore */ }
  axios.defaults.adapter = async (config) => {
    let body = config.data;
    try { body = typeof body === "string" ? JSON.parse(body) : body; } catch { /* keep */ }
    const data = route((config.method || "get").toLowerCase(), config.url || "", config.params, body);
    await new Promise((r) => setTimeout(r, 60));
    return { data, status: 200, statusText: "OK", headers: {}, config, request: {} };
  };
  // La demo vive en una subruta: las imágenes públicas con ruta absoluta (/brand/…, /bruno-icon.png) se sirven relativas
  const fix = (el) => { const v = el.getAttribute("src"); if (v && v.startsWith("/") && !v.startsWith("//")) el.setAttribute("src", "." + v); };
  const fixStyle = (el) => { const st = el.getAttribute("style"); if (st && /url\(["']?\//.test(st)) el.setAttribute("style", st.replace(/url\((["']?)\/(?!\/)/g, "url($1./")); };
  new MutationObserver((ms) => { for (const m of ms) { if (m.type === "attributes") { if (m.attributeName === "src") fix(m.target); else fixStyle(m.target); continue; } for (const n of m.addedNodes) { if (n.nodeType !== 1) continue; if (n.tagName === "IMG" || n.tagName === "SOURCE" || n.tagName === "VIDEO") fix(n); fixStyle(n); n.querySelectorAll?.("img[src^='/'],source[src^='/']").forEach(fix); n.querySelectorAll?.("[style*='url(']").forEach(fixStyle); } } })
    .observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["src", "style"] });
  const rootStyle = document.documentElement.style;
  const fixVars = () => { for (const k of ["--brand-mark-url", "--brand-wordmark-url"]) { const v = rootStyle.getPropertyValue(k) || getComputedStyle(document.documentElement).getPropertyValue(k); if (v && /url\(["']?\/(?!\/)/.test(v)) rootStyle.setProperty(k, v.replace(/url\((["']?)\/(?!\/)/, "url($1./")); } };
  setTimeout(fixVars, 0); setTimeout(fixVars, 1500);
  // Sin servidor: los sockets de chat/presencia no se abren (evita errores en consola)
  const RealWS = window.WebSocket;
  window.WebSocket = function DemoSocket(url) { if (isLiveSocket(url)) return makeDemoLiveSocket(url); const s = { readyState: 3, send() {}, close() {}, addEventListener() {}, removeEventListener() {} }; setTimeout(() => s.onclose?.({}), 0); return s; };
  window.WebSocket.OPEN = 1; window.WebSocket.CLOSED = 3; window.__RealWebSocket = RealWS;
}
