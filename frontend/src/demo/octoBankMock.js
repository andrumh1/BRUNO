// Banca Octo de DEMOSTRACIÓN: historial de ejemplo (4 meses) y las rutas de /octo/bank/* calculadas en el navegador.
// Solo se usa con REACT_APP_DEMO; en producción todo viene del backend (routers/octo_bank.py).
const DAY = 86400000;
const PEOPLE = ["leo", "sofi", "mateo", "vale", "nico", "cami"];
let SEQ = 0;
const id = () => `dm${++SEQ}`;
let H = null; // historial (más reciente primero)
let REQS = null;
const NOW0 = Date.now();
const INBOX = {
  avisos: [
    { id: "na1", type: "octo_transfer", message: "@sofi te transfirió 15,00 US$ (1.500 Oro): Entradas del concierto", url: "/octo?tab=movimientos", created_at: new Date(NOW0 - 1800000).toISOString(), read: false },
    { id: "na2", type: "earnings_ready", message: "Ya puedes retirar 42,30 US$ de tus ventas en el B-Mall", url: "/earnings", created_at: new Date(NOW0 - 3 * 3600000).toISOString(), read: false },
    { id: "na3", type: "octo_goals", message: "¡Cumpliste todas tus metas de hoy! +25 Plata de bono", url: "/octo", created_at: new Date(NOW0 - 7 * 3600000).toISOString(), read: false },
    { id: "na4", type: "octo_streak", message: "Llevas 12 días seguidos: mañana ganas +14 Plata", url: "/octo", created_at: new Date(NOW0 - 26 * 3600000).toISOString(), read: true },
    { id: "na5", type: "sale", message: "Vendiste «Camiseta BRUNO» por 25,00 US$", url: "/mall/my-products?tab=orders", created_at: new Date(NOW0 - 30 * 3600000).toISOString(), read: true },
    { id: "na6", type: "octo_rank", message: "Quedaste N.º 7 en el ranking semanal: +200 Bronce", url: "/ranking", created_at: new Date(NOW0 - 50 * 3600000).toISOString(), read: true },
  ],
  news: [
    { id: "news-banca", tag: "general", title: "Nueva Banca Octo", body: "Cada Octo tiene su tarjeta Octo: Oro, Plata y Bronce. Paga con tu tarjeta Octo, mira tu analítica, pide y recibe Octos, descarga tu extracto y revisa tus límites.", url: "/octo", created_at: new Date(NOW0 - 3600000).toISOString(), read: false },
    { id: "news-oro", tag: "oro", title: "Octo Oro es dinero real", body: "100 Oro = 1 USD. Lo ganas vendiendo, con regalos en tus lives y entradas; lo que ganas se puede retirar a tu banco.", url: "/octo?tab=reportes", created_at: new Date(NOW0 - 86400000).toISOString(), read: false },
    { id: "news-plata", tag: "plata", title: "Octo Plata paga parte de tus compras", body: "Gana Plata interactuando y úsala para pagar hasta una parte del precio en el B-Mall, con tu tarjeta Octo Plata.", url: "/mall", created_at: new Date(NOW0 - 2 * 86400000).toISOString(), read: true },
    { id: "news-bronce", tag: "bronce", title: "Octo Bronce por tus views", body: "Cada view válida de tus videos suma Bronce. Cumple tus metas diarias para ganar todavía más.", url: "/octo", created_at: new Date(NOW0 - 3 * 86400000).toISOString(), read: true },
  ],
};
const BAL = { A: 0, B: 0, C: 0 };

function rnd(seed) { let x = seed; return () => { x = (x * 16807) % 2147483647; return (x - 1) / 2147483646; }; }

function build() {
  if (H) return;
  const r = rnd(42); const now = Date.now(); const out = [];
  const push = (daysAgo, cur, kind, amount, concept, extra = {}) => out.push({ id: id(), currency: cur, kind, concept, amount, created_at: new Date(now - daysAgo * DAY - Math.floor(r() * 10) * 3600000).toISOString(), ref: extra.ref || {}, status: extra.status, source: "octo" });
  for (let d = 120; d >= 0; d--) {
    if (r() < 0.55) push(d, "B", "earn", 5 + Math.floor(r() * 40), ["Likes en tus videos", "Comentarios recibidos", "Video publicado", "Guardados"][Math.floor(r() * 4)]);
    if (r() < 0.6) push(d, "C", "earn", 10 + Math.floor(r() * 90), "Views válidas");
    if (r() < 0.3) push(d, "B", "daily_goal", 15, "Meta diaria");
    if (r() < 0.22) push(d, "A", "earn_marketplace", 800 + Math.floor(r() * 4200), "Venta Marketplace · B-Mall");
    if (r() < 0.12) push(d, "A", "earn_gift", 150 + Math.floor(r() * 900), "Regalo en vivo");
    if (r() < 0.1) { const p = PEOPLE[Math.floor(r() * PEOPLE.length)]; const a = 300 + Math.floor(r() * 2000); push(d, "A", "transfer_out", -a, `Transferencia a @${p}`, { ref: { to_username: p, transfer_id: id() } }); }
    if (r() < 0.08) { const p = PEOPLE[Math.floor(r() * PEOPLE.length)]; const a = 200 + Math.floor(r() * 1500); push(d, "A", "transfer_in", a, `Transferencia de @${p}`, { ref: { from_username: p, transfer_id: id() } }); }
    if (r() < 0.12) { const p = PEOPLE[Math.floor(r() * PEOPLE.length)]; push(d, "B", "transfer_out", -(20 + Math.floor(r() * 120)), `Transferencia a @${p}`, { ref: { to_username: p, transfer_id: id() } }); }
    if (r() < 0.1) push(d, "A", "marketplace_pay", -(500 + Math.floor(r() * 3000)), "Compra en el MALL");
    if (r() < 0.08) push(d, "A", "gift_sent", -(100 + Math.floor(r() * 500)), "Regalo enviado");
    if (r() < 0.05) push(d, "B", "marketplace_discount_burn", -(50 + Math.floor(r() * 150)), "Descuento Marketplace (quemado)");
    if (d % 30 === 12) push(d, "A", "purchase", 2000, "Compra de Octo Oro");
    if (d % 30 === 3) push(d, "A", "withdrawal", -(5000 + Math.floor(r() * 3000)), "Retiro a banco · fee 0.25 USD", { status: "transferred" });
  }
  out.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  H = out;
  for (const h of H) BAL[h.currency] += h.amount;
  for (const c of ["A", "B", "C"]) if (BAL[c] < 0) { H.push({ id: id(), currency: c, kind: "migration", concept: "Saldo inicial", amount: -BAL[c] + 5000, created_at: new Date(now - 121 * DAY).toISOString(), ref: {}, source: "octo" }); BAL[c] = 5000; }
  REQS = [
    { id: "rq1", currency: "A", amount: 1500, note: "Entradas del concierto 🎟️", status: "pending", created_at: new Date(now - 3600000 * 5).toISOString(), requester: "sofi", payer: "brayan", incoming: true },
    { id: "rq2", currency: "B", amount: 80, note: "Por la colaboración", status: "pending", created_at: new Date(now - DAY).toISOString(), requester: "mateo", payer: "brayan", incoming: true },
    { id: "rq3", currency: "A", amount: 2500, note: "Diseño del logo", status: "accepted", created_at: new Date(now - 4 * DAY).toISOString(), requester: "brayan", payer: "leo", incoming: false },
    { id: "rq4", currency: "C", amount: 300, note: null, status: "pending", created_at: new Date(now - 2 * DAY).toISOString(), requester: "brayan", payer: "vale", incoming: false },
  ];
}

const cat = (k = "", a = 0) => {
  if (k === "transfer_in") return "transfers_in"; if (k === "transfer_out") return "transfers_out";
  if (k === "gift_received" || k === "earn_gift") return "gifts_in"; if (k === "gift_sent") return "gifts_out"; if (k === "gift_fee") return "fees";
  if (["daily_goal", "points_level", "competition_prize"].includes(k)) return "rewards"; if (k === "purchase") return "topup"; if (k === "withdrawal") return "withdrawals";
  if (k.startsWith("marketplace") || k === "template") return "shopping"; if (k === "earn" || k.startsWith("earn_")) return a >= 0 ? "income" : "fees"; return "other";
};
const LBL = { income: "Ganancias", rewards: "Premios y metas", gifts_in: "Regalos recibidos", gifts_out: "Regalos enviados", transfers_in: "Transferencias recibidas", transfers_out: "Transferencias enviadas", topup: "Recargas de Oro", shopping: "Compras en BRUNO", refunds: "Reembolsos", withdrawals: "Retiros a banco", fees: "Comisiones", other: "Otros" };
const iso = (t) => new Date(t).toISOString().slice(0, 10);

function summary(days) {
  const now = Date.now(); const since = new Date(new Date(now - (days - 1) * DAY).toISOString().slice(0, 10)).getTime(); const prevSince = since - days * DAY;
  const totals = {}, previous = {}, series = {}, categories = {}; const people = {};
  for (const c of ["A", "B", "C"]) {
    const t = { in: 0, out: 0, net: 0, count: 0 }, p = { in: 0, out: 0 }, daily = {}, after = {}, cats = {};
    for (const h of H) {
      if (h.currency !== c) continue; const at = new Date(h.created_at).getTime(); const day = iso(at);
      after[day] = (after[day] || 0) + h.amount;
      if (at >= since) {
        t.count++; t.net += h.amount; daily[day] = daily[day] || [0, 0];
        if (h.amount >= 0) { t.in += h.amount; daily[day][0] += h.amount; } else { t.out -= h.amount; daily[day][1] -= h.amount; }
        const k = cat(h.kind, h.amount); cats[k] = cats[k] || [0, 0]; cats[k][0] += h.amount; cats[k][1]++;
        const who = h.ref?.to_username || h.ref?.from_username;
        if (who) { const e = people[`${who}:${c}`] = people[`${who}:${c}`] || { username: who, currency: c, sent: 0, received: 0, count: 0 }; e.count++; if (h.amount < 0) e.sent -= h.amount; else e.received += h.amount; }
      } else if (at >= prevSince) { if (h.amount >= 0) p.in += h.amount; else p.out -= h.amount; }
    }
    let run = BAL[c]; const pts = [];
    for (let i = 0; i < days; i++) { const ds = iso(now - i * DAY); const [a, b] = daily[ds] || [0, 0]; pts.push({ date: ds, in: a, out: b, balance: run }); run -= after[ds] || 0; }
    totals[c] = t; previous[c] = p; series[c] = pts.reverse();
    categories[c] = Object.entries(cats).map(([k, v]) => ({ key: k, label: LBL[k], amount: v[0], count: v[1] })).sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
  }
  return { days, balances: { ...BAL }, totals, previous, series, categories, counterparts: Object.values(people).sort((a, b) => b.sent + b.received - a.sent - a.received).slice(0, 8), analyzed: H.length, truncated: false };
}

function statement(month) {
  const now = new Date(); month = month || now.toISOString().slice(0, 7);
  const [y, m] = month.split("-").map(Number); const start = Date.UTC(y, m - 1, 1); const end = Date.UTC(m === 12 ? y + 1 : y, m === 12 ? 0 : m, 1);
  const afterEnd = { A: 0, B: 0, C: 0 }, net = { A: 0, B: 0, C: 0 }, totals = { A: { in: 0, out: 0 }, B: { in: 0, out: 0 }, C: { in: 0, out: 0 } }; const mv = []; const months = new Set([now.toISOString().slice(0, 7)]);
  for (const h of H) { const at = new Date(h.created_at).getTime(); months.add(h.created_at.slice(0, 7)); if (at >= end) afterEnd[h.currency] += h.amount; else if (at >= start) { mv.push({ ...h, category: cat(h.kind, h.amount) }); net[h.currency] += h.amount; if (h.amount >= 0) totals[h.currency].in += h.amount; else totals[h.currency].out -= h.amount; } }
  const closing = {}, opening = {}; for (const c of ["A", "B", "C"]) { closing[c] = BAL[c] - afterEnd[c]; opening[c] = closing[c] - net[c]; }
  return { month, opening, closing, totals, movements: mv, months: [...months].sort().reverse(), username: "brayan", generated_at: new Date().toISOString() };
}

function tax(year) {
  const now = new Date(); year = Number(year) || now.getFullYear();
  const t = { income: 0, withdrawn: 0, fees: 0, topups: 0, spent: 0, transfers_in: 0, transfers_out: 0, refunds: 0 }; const src = {};
  const monthly = Array.from({ length: 12 }, (_, i) => ({ month: `${year}-${String(i + 1).padStart(2, "0")}`, income: 0, withdrawn: 0 }));
  const years = new Set([now.getFullYear()]);
  for (const h of H) {
    const d = new Date(h.created_at); years.add(d.getFullYear()); if (h.currency !== "A" || d.getFullYear() !== year) continue;
    const k = cat(h.kind, h.amount); const mi = d.getMonth();
    if (["income", "gifts_in", "rewards"].includes(k) && h.amount > 0) { t.income += h.amount; monthly[mi].income += h.amount; const s = h.concept.split(" · ")[0]; src[s] = (src[s] || 0) + h.amount; }
    else if (k === "withdrawals") { t.withdrawn -= h.amount; monthly[mi].withdrawn -= h.amount; t.fees += 25; }
    else if (k === "topup") t.topups += h.amount; else if (k === "shopping" || k === "gifts_out") t.spent -= h.amount;
    else if (k === "transfers_in") t.transfers_in += h.amount; else if (k === "transfers_out") t.transfers_out -= h.amount;
  }
  return { year, years: [...years].sort().reverse(), currency: "A", totals: t, monthly, sources: Object.entries(src).map(([label, amount]) => ({ label, amount })).sort((a, b) => b.amount - a.amount),
    notice: "Resumen informativo de tus Octo Oro (100 Oro = 1 USD). Las transferencias recibidas de personas pueden no ser ingreso gravable; consulta a un contador de tu país." };
}

const fmt = (n, c) => (c === "A" ? `${(n / 100).toFixed(2)} USD` : `${n} ${c === "B" ? "Plata" : "Bronce"}`);

/** Devuelve la respuesta simulada o undefined si la ruta no es de la banca. */
const TERMS_MEM = { ok: false }; // si el visor bloquea localStorage, la aceptación se recuerda en la sesión
export function octoBankMock(p, method, body, query, baseWallet) {
  if (!p.startsWith("/octo")) return undefined;
  build();
  if (p === "/octo/wallet") {
    const b = baseWallet || {};
    const A = { ...(b.balances?.A || {}), amount: BAL.A, spendable: BAL.A, purchased: 4000, earned_available: BAL.A - 4000, withdrawable: Math.max(0, BAL.A - 4000), pending: 1250, usd: BAL.A / 100 };
    return { ...b, username: "brayan", balances: { ...(b.balances || {}), A, B: { ...(b.balances?.B || {}), amount: BAL.B }, C: { ...(b.balances?.C || {}), amount: BAL.C } }, history: H.slice(0, 80), transfer_used_today: { A: 1200, B: 40, C: 0 } };
  }
  if (p === "/octo/history") return H.slice(0, Math.min(300, Number(query?.limit) || 100));
  if (p === "/octo/bank/summary") return summary(Number(query?.days) || 30);
  if (p === "/octo/bank/statement") return statement(query?.month);
  if (p === "/octo/bank/tax") return tax(query?.year);
  if (p === "/octo/bank/contacts") return { contacts: PEOPLE.map((u) => ({ username: u, name: u, avatar: "" })) };
  if (p === "/octo/bank/limits") return { active: false, day_reset: "00:00", burst: { max: 5, window_min: 10 }, limits: { A: { daily_cap: 50000, used_today: 1200, left_today: 48800, min: 100, single_max: 100000, confirm_over: 1000 }, B: { daily_cap: 5000, used_today: 40, left_today: 4960, min: 1, single_max: 0, confirm_over: 2000 }, C: { daily_cap: 5000, used_today: 0, left_today: 5000, min: 1, single_max: 0, confirm_over: 5000 } } };
  if (p === "/octo/bank/terms") { let acc = TERMS_MEM.ok; try { acc = acc || localStorage.getItem("demo_octo_terms") === "2026-12-06"; } catch { /* ignore */ } return { version: "2026-12-06", accepted: acc, terms_url: "/octo/terminos", faq_url: "/octocoins" }; }
  if (p === "/octo/bank/terms/accept" && method === "post") { TERMS_MEM.ok = true; try { localStorage.setItem("demo_octo_terms", "2026-12-06"); } catch { /* ignore */ } return { ok: true, version: "2026-12-06", accepted: true }; }
  if (p === "/octo/bank/inbox") {
    const pend = REQS.filter((r) => r.incoming && r.status === "pending").length;
    const av = INBOX.avisos; const unreadAv = av.filter((x) => !x.read).length; const unreadNews = INBOX.news.filter((x) => !x.read).length;
    return { avisos: av, news: INBOX.news, pending_requests: pend, unread: { avisos: unreadAv, news: unreadNews, total: unreadAv + unreadNews + pend } };
  }
  if (p === "/octo/bank/inbox/read" && method === "post") { const sc = body?.scope || "all"; if (sc !== "news") INBOX.avisos.forEach((x) => { x.read = true; }); if (sc !== "avisos") INBOX.news.forEach((x) => { x.read = true; }); return { ok: true }; }
  if (p === "/octo/bank/requests" && method === "get") return { incoming: REQS.filter((r) => r.incoming), outgoing: REQS.filter((r) => !r.incoming), pending_incoming: REQS.filter((r) => r.incoming && r.status === "pending").length };
  if (p === "/octo/bank/requests" && method === "post") {
    const r = { id: id(), currency: body.currency, amount: body.amount, note: body.note, status: "pending", created_at: new Date().toISOString(), requester: "brayan", payer: String(body.from_username || "").replace(/^@/, ""), incoming: false };
    REQS.unshift(r); return r;
  }
  const rm = p.match(/^\/octo\/bank\/requests\/([^/]+)\/(accept|decline|cancel)$/);
  if (rm) {
    const r = REQS.find((x) => x.id === rm[1]); if (!r) return { ok: false };
    if (rm[2] === "accept") {
      if (BAL[r.currency] < r.amount) { const e = new Error("insufficient"); e.response = { status: 402, data: { detail: { code: "octo_insufficient", message: "Saldo insuficiente para pagar esta solicitud" } } }; throw e; }
      r.status = "accepted"; BAL[r.currency] -= r.amount;
      H.unshift({ id: id(), currency: r.currency, kind: "transfer_out", concept: `Transferencia a @${r.requester} · Solicitud pagada${r.note ? ` · ${r.note}` : ""}`, amount: -r.amount, created_at: new Date().toISOString(), ref: { to_username: r.requester, transfer_id: id() }, source: "octo" });
    } else r.status = rm[2] === "decline" ? "declined" : "cancelled";
    return { ...r };
  }
  if (/^\/octo\/resolve\//.test(p)) { const u = decodeURIComponent(p.split("/").pop()).toLowerCase(); return u === "brayan" ? { username: u, name: "Brayan", is_self: true } : { username: u, name: u.charAt(0).toUpperCase() + u.slice(1) }; }
  if (p === "/octo/transfer" && method === "post") {
    const c = body.currency; if (BAL[c] < body.amount) { const e = new Error("insufficient"); e.response = { status: 402, data: { detail: { code: "octo_insufficient", message: `Saldo insuficiente: tienes ${fmt(BAL[c], c)}` } } }; throw e; }
    BAL[c] -= body.amount;
    H.unshift({ id: id(), currency: c, kind: "transfer_out", concept: `Transferencia a @${body.to_username}${body.note ? ` · ${body.note}` : ""}`, amount: -body.amount, created_at: new Date().toISOString(), ref: { to_username: body.to_username, transfer_id: body.idem }, source: "octo" });
    return { status: "ok", transfer_id: body.idem, currency: c, amount: body.amount, balances: { ...BAL } };
  }
  return undefined;
}
