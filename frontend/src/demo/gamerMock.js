// B-Gamer en la demo: datos de ejemplo en memoria (juegos, comunidades, feed, arcade e invitaciones). Nada sale del navegador.
const uid = () => Math.random().toString(36).slice(2, 10);
const now = () => new Date().toISOString();
const GENRES = { action: "Acción", shooter: "Disparos", sports: "Deportes", racing: "Carreras", rpg: "Rol (RPG)", strategy: "Estrategia", puzzle: "Puzzle", battle_royale: "Battle royale", indie: "Indie", other: "Otros" };
const S = {
  me: { enabled: true, mall_floor: false, arcade_mall: true, platforms: ["mobile", "pc"], gamertag: "brayan" },
  games: [], communities: [], members: new Set(), invites: {},
};
function addCommunity({ name, kind, parent_id = null, game_id = null, visibility = "public", owner = "u1", description = "" }) {
  const c = { id: uid(), name, kind, parent_id, game_id, visibility, description, cover_url: "", owner_id: owner, owner_name: owner === "u1" ? "Brayan Amaya" : "Leo Park", members_count: 3 + Math.floor(Math.random() * 40), chat_id: `chat-g-${uid()}`, created_at: now() };
  S.communities.push(c);
  if (owner === "u1") S.members.add(c.id);
  return c;
}
function addGame(g, owner = "u2") {
  const id = uid();
  const com = addCommunity({ name: g.title, kind: "game", game_id: id, owner, description: g.description });
  S.games.push({ id, kind: "external", platforms: [], description: "", cover_url: "", trailer_url: "", play_url: "", store_links: [], owner_id: owner, owner_name: owner === "u1" ? "Brayan Amaya" : "Leo Park", players: Math.floor(Math.random() * 200), created_at: now(), community_id: com.id, ...g });
}
// juegos de ejemplo (enlaces externos de muestra y un juego propio de la demo)
addGame({ title: "Neon Runner (ejemplo)", kind: "own", genre: "indie", platforms: ["web", "mobile"], description: "Juego propio de muestra: corre y esquiva en una ciudad de neón.", play_url: "https://example.com" }, "u1");
addGame({ title: "Liga Fútbol Pro (ejemplo)", genre: "sports", platforms: ["mobile", "playstation"], store_links: [{ label: "Google Play", url: "https://play.google.com" }] });
addGame({ title: "Zona Táctica (ejemplo)", genre: "shooter", platforms: ["pc", "xbox"], store_links: [{ label: "Steam", url: "https://store.steampowered.com" }] });
addGame({ title: "Reinos de Bruma (ejemplo)", genre: "rpg", platforms: ["pc", "mac"], store_links: [{ label: "Sitio oficial", url: "https://example.com" }] });
addGame({ title: "Turbo Andes (ejemplo)", genre: "racing", platforms: ["mobile"], store_links: [{ label: "App Store", url: "https://apps.apple.com" }] });
const shooters = addCommunity({ name: "Shooters LATAM", kind: "niche", owner: "u2", description: "Todo sobre juegos de disparos en Latinoamérica." });
addCommunity({ name: "Clan Norte", kind: "community", parent_id: shooters.id, owner: "u2" });
addCommunity({ name: "Torneos semanales", kind: "community", parent_id: shooters.id, owner: "u1" });
addCommunity({ name: "Indie Devs Colombia", kind: "niche", owner: "u1", description: "Para quienes creamos nuestros propios juegos." });

const pubC = (c) => ({ ...c, joined: S.members.has(c.id), role: c.owner_id === "u1" ? "owner" : S.members.has(c.id) ? "member" : null, chat_id: S.members.has(c.id) ? c.chat_id : null });
const pubG = (g) => ({ ...g, genre_label: { es: GENRES[g.genre] || "Otros" }, mine: g.owner_id === "u1" });

export function gamerRoute(method, p, params = {}, body = {}) {
  if (!p.startsWith("/gamer")) return undefined;
  const m = method.toLowerCase();
  if (p === "/gamer/me") { if (m === "put") Object.assign(S.me, body || {}); return S.me; }
  if (p === "/gamer/feed") return { reels: [], lives: [{ id: "live-g1", title: "Ranked hasta Diamante (ejemplo)", host_name: "Leo Park", host_id: "u2", viewer_count: 128, cover_url: "", category_meta: { game: "Zona Táctica (ejemplo)" } }] };
  if (p === "/gamer/games" && m === "get") {
    let g = S.games;
    if (params.mine === "true" || params.mine === true) g = g.filter((x) => x.owner_id === "u1");
    if (params.genre) g = g.filter((x) => x.genre === params.genre);
    if (params.q) g = g.filter((x) => x.title.toLowerCase().includes(String(params.q).toLowerCase()));
    return { games: g.map(pubG), genres: {} };
  }
  if (p === "/gamer/games" && m === "post") { addGame({ ...body }, "u1"); return pubG(S.games[S.games.length - 1]); }
  let r = p.match(/^\/gamer\/games\/([^/]+)$/);
  if (r) {
    const g = S.games.find((x) => x.id === r[1]);
    if (!g) return { __status: 404, detail: "Juego no encontrado" };
    if (m === "put") { Object.assign(g, body); return pubG(g); }
    if (m === "delete") { S.games = S.games.filter((x) => x !== g); return { ok: true }; }
    const c = S.communities.find((x) => x.id === g.community_id);
    return { game: pubG(g), community: c ? pubC(c) : null, lives: [], reels: [] };
  }
  if (p === "/gamer/arcade") {
    const order = [...new Set(S.games.map((g) => g.genre))].slice(0, 5);
    const aisles = order.map((k, i) => ({ id: `arcade:${k}`, floor_id: "arcade", code: String.fromCharCode(65 + i), label: `Pasillo ${String.fromCharCode(65 + i)}`, name: GENRES[k] }));
    const slots = {};
    const stores = S.games.map((g) => { const aid = `arcade:${g.genre}`; slots[aid] = (slots[aid] ?? -1) + 1; return { id: `game:${g.id}`, game_id: g.id, name: g.title.replace(" (ejemplo)", ""), logo_url: "", floor_id: "arcade", aisle_id: aid, slot: slots[aid], type: "products", subcategory: GENRES[g.genre], tags: [g.genre], open_now: true, is_live: g.genre === "shooter", url: `/gamer/game/${g.id}`, space: { sector: "tecnologia", accent: "#22C55E" }, is_game: true, user: { id: g.owner_id, name: g.owner_name } }; });
    if (S.me.arcade_mall && aisles.length) stores.unshift({ id: "bmall-door", name: "B-Mall", logo_url: "", floor_id: "arcade", aisle_id: aisles[0].id, slot: -1, type: "products", subcategory: "Ir al B-Mall", open_now: true, is_door: true, space: { sector: "moda", accent: "#FF7000" } });
    return { floors: [{ id: "arcade", number: 1, label: "Arcade", name: "B-Gamer Arcade", color: "#22C55E" }], aisles, stores };
  }
  if (p === "/gamer/communities" && m === "get") {
    let c = S.communities;
    if (params.mine === "true" || params.mine === true) c = c.filter((x) => S.members.has(x.id));
    else c = c.filter((x) => x.visibility === "public");
    if (params.kind) c = c.filter((x) => x.kind === params.kind);
    if (params.parent_id !== undefined && params.parent_id !== null) c = c.filter((x) => (x.parent_id || "") === (params.parent_id || ""));
    if (params.q) c = c.filter((x) => x.name.toLowerCase().includes(String(params.q).toLowerCase()));
    return { communities: c.map(pubC) };
  }
  if (p === "/gamer/communities" && m === "post") return pubC(addCommunity({ ...body, owner: "u1" }));
  r = p.match(/^\/gamer\/communities\/([^/]+)(\/(join|leave))?$/);
  if (r) {
    const c = S.communities.find((x) => x.id === r[1]);
    if (!c) return { __status: 404, detail: "Comunidad no encontrada" };
    if (r[3] === "join") { if (!S.members.has(c.id)) { S.members.add(c.id); c.members_count++; } return pubC(c); }
    if (r[3] === "leave") { if (S.members.delete(c.id)) c.members_count--; return pubC(c); }
    const g = c.game_id && S.games.find((x) => x.id === c.game_id);
    const parent = c.parent_id && S.communities.find((x) => x.id === c.parent_id);
    return { community: pubC(c), children: S.communities.filter((x) => x.parent_id === c.id && x.visibility === "public").map(pubC), parent: parent ? { id: parent.id, name: parent.name, kind: parent.kind } : null, reels: [], game: g ? pubG(g) : null };
  }
  r = p.match(/^\/gamer\/chats\/([^/]+)\/invite$/);
  if (r) { const t = uid(); S.invites[t] = r[1]; return { token: t, path: `/gamer/join/${t}` }; }
  r = p.match(/^\/gamer\/join\/([^/]+)$/);
  if (r) {
    const c = S.communities.find((x) => x.chat_id === S.invites[r[1]]);
    if (!c) return { __status: 404, detail: "El enlace venció o no existe" };
    if (m === "post") { S.members.add(c.id); return { ok: true, chat_id: c.chat_id, community_id: c.id }; }
    return { name: c.name, avatar_url: null, members: c.members_count, community_id: c.id };
  }
  return undefined;
}
