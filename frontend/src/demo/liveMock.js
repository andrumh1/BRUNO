/* Live de ejemplo para la demo (sin servidor): catálogo de regalos v2, duelo entre invitados, productos fijados, ranking
   y un "socket" simulado que emite comentarios con insignia de fan y regalos de todos los tamaños. Solo se usa en la demo. */
const NOW = () => new Date().toISOString();
const G = [
  ["g_mariquita", "Mariquita", "🐞", 1, "animales", "fly"], ["g_pollito", "Pollito", "🐥", 5, "animales", "walk"], ["g_conejo", "Conejo", "🐰", 10, "animales", "hop"],
  ["g_oveja", "Oveja", "🐑", 30, "animales", "walk"], ["g_panda", "Panda", "🐼", 99, "animales", "walk"], ["g_zorro", "Zorro", "🦊", 149, "animales", "run"],
  ["g_caballo", "Caballo", "🐎", 199, "animales", "run"], ["g_jirafa", "Jirafa", "🦒", 299, "animales", "walk"], ["g_lobo", "Lobo", "🐺", 499, "animales", "run"],
  ["g_elefante", "Elefante", "🐘", 599, "animales", "stomp"], ["g_aguila", "Águila", "🦅", 799, "animales", "fly"], ["g_ballena", "Ballena", "🐋", 1499, "animales", "swim"],
  ["g_tigre", "Tigre", "🐅", 1999, "animales", "run"], ["g_leon", "León", "🦁", 2999, "animales", "roar"], ["g_tiburon", "Tiburón", "🦈", 4999, "animales", "swim"],
  ["g_trex", "T-Rex", "🦖", 9999, "animales", "stomp"], ["g_dragon", "Dragón", "🐉", 19999, "animales", "fly"],
  ["g_rosita", "Rosita", "🌹", 1, "flores", "float"], ["g_tulipan", "Tulipán", "🌷", 5, "flores", "float"], ["g_girasol", "Girasol", "🌻", 20, "flores", "float"],
  ["g_ramo", "Ramo de flores", "💐", 99, "flores", "rain"], ["g_lluvia_rosas", "Lluvia de rosas", "🌹", 999, "flores", "rain"], ["g_jardin", "Jardín encantado", "🌸", 4999, "flores", "rain"],
  ["g_estrella_fugaz", "Estrella fugaz", "🌠", 199, "galaxia", "fly"], ["g_luna", "Luna", "🌙", 499, "galaxia", "rise"], ["g_cometa", "Cometa", "☄️", 999, "galaxia", "fly"],
  ["g_planeta", "Planeta", "🪐", 2999, "galaxia", "warp"], ["g_galaxia", "Galaxia", "🌌", 9999, "galaxia", "warp"], ["g_universo", "Universo BRUNO", "🌌", 29999, "galaxia", "warp"],
  ["g_helado", "Helado", "🍦", 10, "objetos", "float"], ["g_dona", "Dona", "🍩", 30, "objetos", "float"], ["g_gafas", "Gafas de sol", "🕶️", 50, "objetos", "float"],
  ["g_microfono", "Micrófono", "🎤", 99, "objetos", "float"], ["g_trofeo", "Trofeo", "🏆", 499, "objetos", "rise"], ["g_auto", "Auto deportivo", "🏎️", 2999, "objetos", "drive"],
  ["g_yate", "Yate", "🛥️", 7999, "objetos", "swim"], ["g_jet", "Jet privado", "🛩️", 14999, "objetos", "fly"], ["g_castillo", "Castillo", "🏰", 24999, "objetos", "rise"],
  ["g_confeti", "Confeti", "🎉", 10, "fiesta", "burst"], ["g_globos", "Globos", "🎈", 20, "fiesta", "rise"], ["g_pastel", "Pastel", "🎂", 199, "fiesta", "rise"],
  ["g_fuegos", "Fuegos artificiales", "🎆", 1999, "fiesta", "burst"], ["g_octo_coin", "Octo Coin", "🪙", 1, "bruno", "float"],
];
const tier = (p) => (p < 50 ? "s" : p < 500 ? "m" : p < 3000 ? "l" : p < 10000 ? "xl" : "mega");
const GIFTS = G.map(([id, name, emoji, price, category, animation], i) => ({ id, name, emoji, image_url: null, animation, price_minor: price, currency: "usd", active: true, sort: i, category, tier: tier(price), coins: price, prices: { A: price, B: price * 10, C: price * 100 }, accepted: ["A", "B", "C"] }));

const LIVE_ID = "live-demo";
const HOST = { id: "u2", name: "Laura Gómez", role: "host" };
const GUESTS = [{ id: "u3", name: "Mateo Ríos", avatar: "", mode: "video" }, { id: "u4", name: "Sofía Vargas", avatar: "", mode: "audio" }];
let started = Date.now();
const battle = () => {
  const el = Math.floor((Date.now() - started) / 1000) % 240;
  const sA = 1200 + el * 37, sB = 900 + el * 41;
  const st = new Date(Date.now() - el * 1000);
  return { id: "b-demo", kind: "guests", status: "active", live_ids: [LIVE_ID], duration_s: 180,
    participants: [{ id: "u2", name: HOST.name, avatar: "", live_id: LIVE_ID, score: sA, rank: sA >= sB ? 1 : 2, top_gifters: [{ user_id: "f1", name: "Julián", total: 900 }] },
      { id: "u3", name: "Mateo Ríos", avatar: "", live_id: LIVE_ID, score: sB, rank: sB > sA ? 1 : 2, top_gifters: [{ user_id: "f2", name: "Ana", total: 640 }] }],
    started_at: st.toISOString(), ends_at: new Date(st.getTime() + 240000).toISOString(), winner_id: null, streaks: { u2: 2 }, result_seconds: 30, server_now: NOW() };
};
export const DEMO_LIVE = { id: LIVE_ID, title: "Duelo BRUNO · noche de karaoke (ejemplo)", host_id: HOST.id, host_name: HOST.name, host_avatar: "", status: "live", viewer_count: 1284, hearts_count: 9420,
  category: "musica", allow_gifts: true, allow_comments: true, is_private: false, guests: GUESTS, max_guests: 8, layout: { mode: "auto" }, battle_id: "b-demo", started_at: NOW() };

let SOCK = null;
export function liveRoute(method, p, body) {
  if (p === "/lives") return [DEMO_LIVE];
  if (p === "/lives/search") return { live: [DEMO_LIVE], upcoming: [], past: [] };
  if (p === "/lives/battle/candidates") return [{ live_id: "live-demo-2", title: "Cocina en vivo (ejemplo)", host_name: "Leo Park", host_avatar: "", viewer_count: 312 }, { live_id: "live-demo-3", title: "B-Gamer ranked (ejemplo)", host_name: "Nico", host_avatar: "", viewer_count: 128 }];
  const m = p.match(/^\/lives\/([^/]+)(\/.*)?$/);
  if (m && m[1].startsWith("live-demo")) {
    const sub = m[2] || "";
    if (sub === "") return DEMO_LIVE;
    if (sub === "/join") return { ok: true, live: DEMO_LIVE, is_moderator: false, rtc: null };
    if (sub === "/comments") return [];
    if (sub === "/battle") return { battle: battle() };
    if (sub === "/products") return [{ id: "m01", title: "Producto destacado", price: 25, image: "", url: "/mall/p/m01" }, { id: "m02", title: "Combo especial", price: 18, image: "", url: "/mall/p/m02" }];
    if (sub === "/top-gifters") return [["Julián Pérez", 2140], ["Ana Torres", 1710], ["Brayan Amaya", 640], ["Camila R.", 210]].map(([name, total], i) => ({ user_id: `f${i + 1}`, name, avatar: "", total, rank: i + 1, level: 8 - i * 2 }));
    if (method !== "get") return { ok: true };
    return [];
  }
  if (p === "/credits/gifts") return { gifts: GIFTS, custom: [], host: { id: HOST.id, name: HOST.name }, categories: ["populares", "animales", "flores", "galaxia", "objetos", "fiesta", "bruno"],
    recipients: [{ id: HOST.id, name: HOST.name, avatar: "", role: "host", octo_active: true }, ...GUESTS.map((g, i) => ({ id: g.id, name: g.name, avatar: "", role: "guest", mode: g.mode, octo_active: i === 0 }))], bruno_fee_pct: 30, creator_pct: 70, currency: "usd", coins_per_usd: 100,
    octo_names: { A: "Octo Oro", B: "Octo Plata", C: "Octo Bronce" }, octo_short: { A: "Octo A", B: "Octo B", C: "Octo C" }, octo_unit: { A: "Oro", B: "Plata", C: "Bronce" }, octo_rates: { b_per_a: 10, c_per_a: 100 } };
  if (p === "/credits/wallet") return { balance_minor: 5000, balance: 50, coins: 5000, currency: "usd", movements: [], octo: { A: { amount: 5000, usd: 50 }, B: { amount: 860, usd: 0 }, C: { amount: 500, usd: 0 } }, packs: [{ id: "p1", usd: 100 }, { id: "p2", usd: 500 }, { id: "p3", usd: 1000 }, { id: "p4", usd: 5000 }] };
  if (p === "/credits/gift" && method === "post") {
    const g = GIFTS.find((x) => x.id === body?.gift_id) || GIFTS[0];
    const to = GUESTS.find((x) => x.id === body?.to_user_id);
    setTimeout(() => SOCK?.onmessage?.({ data: JSON.stringify({ type: "new_gift", gift: { id: `me${Date.now()}`, gift_id: g.id, name: g.name, emoji: g.emoji, image_url: null, animation: g.animation, amount: body?.quantity || 1, sender_name: "Tú", sender_id: "me", sender_avatar: "", price_minor: g.price_minor, tier: g.tier, category: g.category, receiver_id: to?.id || HOST.id, receiver_name: to?.name || null, points: g.price_minor * (body?.quantity || 1) } }) }), 150);
    return { ok: true, demo: true };
  }
  return undefined;
}

/* Socket simulado para /lives/{id}/ws: mismo formato de mensajes que el servidor real. */
export function makeDemoLiveSocket(url) {
  const s = { readyState: 1, send() {}, close() { s.readyState = 3; clearInterval(s._t); }, addEventListener() {}, removeEventListener() {} };
  SOCK = s;
  const emit = (msg) => s.onmessage?.({ data: JSON.stringify(msg) });
  const fans = [["Julián Pérez", 1, 9], ["Ana Torres", 2, 7], ["Brayan", null, 4], ["Camila", null, 2], ["Leo", null, 0]];
  const lines = ["¡Qué voz! 🔥", "Vamos Laura 🧡", "Mateo remonta 💙", "Saludos desde Asunción", "¡Duelo BRUNO!", "Mba'éichapa 👋", "Otra canción porfa", "🐙🐙🐙"];
  const seq = ["g_rosita", "g_conejo", "g_octo_coin", "g_panda", "g_girasol", "g_lobo", "g_estrella_fugaz", "g_ballena", "g_dona", "g_leon", "g_confeti", "g_trex", "g_pollito", "g_galaxia", "g_helado", "g_dragon"];
  let i = 0;
  setTimeout(() => {
    s.onopen?.();
    emit({ type: "welcome", viewer_count: DEMO_LIVE.viewer_count, pinned_comment: null, recording: false, host_online: true, guests: GUESTS });
    emit({ type: "host_online" });
    emit({ type: "battle", battle: battle() });
    s._t = setInterval(() => {
      i += 1;
      const [name, rank, level] = fans[i % fans.length];
      emit({ type: "new_comment", comment: { id: `c${i}`, user_id: `f${i % 5}`, user_name: name, text: lines[i % lines.length], created_at: NOW(), fan: { level, rank } } });
      if (i % 2 === 0) {
        const g = GIFTS.find((x) => x.id === seq[(i / 2) % seq.length]);
        const to = i % 4 === 0 ? GUESTS[0] : null;
        emit({ type: "new_gift", gift: { id: `gv${i}`, gift_id: g.id, name: g.name, emoji: g.emoji, image_url: null, animation: g.animation, amount: g.tier === "s" ? 1 + (i % 7) : 1, sender_name: name, sender_id: `f${i % 5}`, sender_avatar: "", price_minor: g.price_minor, tier: g.tier, category: g.category, receiver_id: to?.id || HOST.id, receiver_name: to?.name || null, points: g.price_minor } });
        emit({ type: "battle_score", battle: battle() });
      }
      if (i === 9) emit({ type: "mega_gift", gift: { live_id: "live-demo-2", sender_name: "Nico", host_name: "Leo Park", name: "Universo BRUNO", emoji: "🌌", price_minor: 29999 } });
    }, 2600);
  }, 50);
  return s;
}
export const isLiveSocket = (url) => /\/api\/lives\/[^/]+\/ws/.test(String(url || ""));
