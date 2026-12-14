/* DEMO: «Clientes de mi tienda» (CRM del B-Mall) y beneficios de cliente. Datos de ejemplo, solo en el demo. */
const NOW = Date.now();
const ago = (h) => new Date(NOW - h * 3600e3).toISOString();
const PEOPLE = [
  ["u2", "Laura Gómez", "laura"], ["u3", "Mateo Ríos", "mateo"], ["u4", "Sofía Arango", "sofi.art"], ["u5", "Elior Vale", "elior"], ["u6", "Ana Lucía", "ana.lu"],
  ["u7", "Luis Peña", "luis_dev"], ["u8", "Kim Duarte", "kimd"], ["u9", "Valentina Cruz", "valen"], ["u10", "Tomás Gil", "tomasg"], ["u11", "Camila Rey", "cami.rey"],
];
// [saved_h, follows, orders, spent, returns, unfinished, cart, lastOrder_h]
const SHAPE = {
  u2: [30, true, 3, 14800, 0, 0, 0, 20], u3: [5, false, 0, 0, 0, 0, 2, null], u4: [70, true, 1, 3900, 1, 0, 0, 50], u5: [2, false, 0, 0, 0, 1, 0, null],
  u6: [12, true, 2, 8600, 0, 0, 1, 8], u7: [null, true, 0, 0, 0, 0, 0, null], u8: [48, false, 0, 0, 0, 0, 0, null], u9: [null, false, 1, 2500, 0, 0, 0, 90],
  u10: [8, false, 0, 0, 0, 1, 3, null], u11: [100, true, 4, 21400, 1, 0, 0, 3],
};
const LABELS = { all: "Todos", saved: "Guardaron la tienda", followers: "Siguen la tienda", buyers: "Compraron", repeat: "Compran seguido", returns: "Devolvieron", unfinished: "Dejaron el pago a medias", cart: "Carrito olvidado", saved_no_purchase: "Guardaron y aún no compran" };
const PROMOS = [];
const segs = (s) => { const [sv, fo, o, , r, u, c] = s; const out = []; if (sv != null) out.push("saved"); if (fo) out.push("followers"); if (o) out.push("buyers"); if (o >= 2) out.push("repeat"); if (r) out.push("returns"); if (u) out.push("unfinished"); if (c) out.push("cart"); if (sv != null && !o) out.push("saved_no_purchase"); return out; };
const row = ([id, name, username]) => { const s = SHAPE[id]; const acts = [s[0], s[7], s[6] ? 6 : null, s[5] ? 30 : null, s[1] ? 40 : null].filter((x) => x != null); return {
  user_id: id, name, username, avatar: "", segments: segs(s), saved_at: s[0] != null ? ago(s[0]) : null, follows: s[1], orders: s[2], spent_minor: s[3], currency: "usd",
  last_order_at: s[7] != null ? ago(s[7]) : null, returns: s[4], unfinished: s[5], cart_items: s[6], cart_products: s[6] ? [{ id: "sp1", title: "Kit de marca", added_at: ago(6) }] : [],
  last_activity: ago(Math.min(...acts)), first_seen: ago(Math.max(...acts)) }; };

export function storeCrmMock(p, method, body, params, ownStore, savedSet) {
  const m = p.match(/^\/mall\/stores\/([^/]+)\/(crm\/summary|crm\/customers|crm\/promos|promos-for-me)$/) || p.match(/^\/mall\/stores\/([^/]+)\/(crm\/customers)\/([^/]+)$/);
  if (!m) return undefined;
  const [, sid, what, uid] = m;
  if (what === "promos-for-me") {
    const mine = PROMOS.filter((x) => x.store_id === sid);
    const base = savedSet.has(sid) && !mine.length ? [{ id: `pw-${sid}`, store_id: sid, title: "Gracias por guardarnos", message: "Por ser cliente tienes 10% en tu próxima compra.", code: "BRUNO10", expires_at: ago(-24 * 6), created_at: ago(2) }] : [];
    return { promos: [...mine, ...base], saved: savedSet.has(sid), perks: [] };
  }
  if (sid !== ownStore) { const e = new Error("forbidden"); e.response = { status: 403, data: { detail: "Solo el dueño de la tienda puede ver sus clientes" } }; throw e; }
  const all = PEOPLE.map(row);
  if (what === "crm/summary") {
    const cnt = Object.fromEntries(Object.keys(LABELS).map((k) => [k, k === "all" ? all.length : all.filter((r) => r.segments.includes(k)).length]));
    const rev = all.reduce((a, r) => a + r.spent_minor, 0); const ords = all.reduce((a, r) => a + r.orders, 0);
    const series = Array.from({ length: 30 }, (_, i) => { const d = new Date(NOW - (29 - i) * 864e5); return { date: d.toISOString().slice(0, 10), saved: [0, 1, 0, 2, 1, 0, 3][i % 7] + (i > 24 ? 2 : 0), unsaved: i % 9 === 4 ? 1 : 0 }; });
    return { store: { id: sid, name: "Studio Market" }, days: 30, segments: Object.entries(LABELS).map(([key, label]) => ({ key, label, count: cnt[key] })), revenue_minor: rev, refunded_minor: 3900, currency: "usd",
      conversion_saved_to_buyer_pct: 50, repeat_rate_pct: Math.round((100 * cnt.repeat) / cnt.buyers), return_rate_pct: Math.round((100 * cnt.returns) / cnt.buyers), avg_ticket_minor: Math.round(rev / ords),
      cart_forgotten_value_minor: 18000, top_forgotten_products: [{ id: "sp1", title: "Kit de marca", people: 3 }, { id: "sp2", title: "Logo express", people: 1 }], saves_series: series };
  }
  if (what === "crm/customers" && uid) {
    const r = all.find((x) => x.user_id === uid); if (!r) return undefined;
    const tl = [];
    if (r.saved_at) tl.push({ type: "saved", at: r.saved_at, text: "Guardó la tienda en su B-Mall" });
    for (let i = 0; i < r.orders; i++) tl.push({ type: "order", status: i === 0 && r.returns ? "refunded" : "delivered", at: ago((SHAPE[uid][7] || 10) + i * 120), total_minor: Math.round(r.spent_minor / r.orders), items: 1 + (i % 2) });
    if (r.unfinished) tl.push({ type: "order", status: "pending_payment", at: ago(30), total_minor: 4500, items: 1 });
    r.cart_products.forEach((c) => tl.push({ type: "cart", at: c.added_at, text: `Dejó en el carrito: ${c.title}` }));
    tl.sort((a, b) => (a.at < b.at ? 1 : -1));
    return { user: { id: uid, name: r.name, username: r.username, avatar: "" }, segments: r.segments, orders: r.orders, spent_minor: r.spent_minor, returns: r.returns, timeline: tl };
  }
  if (what === "crm/customers") {
    const seg = params?.segment || "all"; const q = String(params?.q || "").replace(/^@/, "").toLowerCase();
    const list = all.filter((r) => (seg === "all" || r.segments.includes(seg)) && (!q || `${r.name} ${r.username}`.toLowerCase().includes(q))).sort((a, b) => (a.last_activity < b.last_activity ? 1 : -1));
    return { segment: seg, customers: list, total: list.length };
  }
  if (what === "crm/promos" && method === "post") {
    const day = PROMOS.filter((x) => x.store_id === sid && Date.now() - Date.parse(x.created_at) < 864e5).length;
    if (day >= 3) { const e = new Error("cap"); e.response = { status: 429, data: { detail: "Máximo 3 promociones por día para no saturar a tus clientes" } }; throw e; }
    const aud = body.user_ids?.length ? body.user_ids.length : all.filter((r) => body.segment === "all" || r.segments.includes(body.segment)).length;
    const pr = { id: `pr${PROMOS.length + 1}`, store_id: sid, segment: body.segment, title: body.title, message: body.message, code: (body.code || "").toUpperCase() || null, audience_count: aud, created_at: new Date().toISOString(), expires_at: new Date(Date.now() + (body.days || 7) * 864e5).toISOString() };
    PROMOS.unshift(pr);
    return { ok: true, id: pr.id, sent: aud };
  }
  if (what === "crm/promos") return { promos: PROMOS.filter((x) => x.store_id === sid) };
  return undefined;
}
