/* DEMO: ventas de la tienda propia, compras del usuario y suscripciones (antes caían en la respuesta genérica y rompían la pantalla). */
const NOW = Date.now(); const ago = (h) => new Date(NOW - h * 3600e3).toISOString();
const mk = (id, status, h, buyer, title, qty, unit) => ({ id, status, order_type: "shop", created_at: ago(h), updated_at: ago(h), currency: "usd", total_minor: qty * unit, subtotal_minor: qty * unit,
  bruno_fee_minor: Math.round(qty * unit * 0.08), seller_net_minor: Math.round(qty * unit * 0.92), store_id: "s4", store_ids: ["s4"], store_name: "Studio Market", delivery_mode: "shipping", fulfillment: "shipping",
  items: [{ product_id: "sp1", title, quantity: qty, unit_minor: unit, price_minor: unit, image: "" }], buyer: { id: buyer[0], name: buyer[1], username: buyer[2], avatar_url: "" }, seller: { id: "u1", name: "Brayan Amaya", username: "brayan" },
  address: { name: buyer[1], line1: "Calle 10 #20-30", city: "Bogotá", country: "CO" }, history: [{ status: "paid", at: ago(h) }], status_labels: {}, tracking_number: null, carrier: null, courier: null });
const SALES = [mk("o-1001", "paid", 3, ["u2", "Laura Gómez", "laura"], "Studio Headphones", 1, 8900), mk("o-1002", "processing", 20, ["u6", "Ana Lucía", "ana.lu"], "Arc Desk Lamp", 2, 4800), mk("o-1003", "delivered", 70, ["u11", "Camila Rey", "cami.rey"], "Ceramic Vase", 1, 3200)];
const fmt = (m) => `US$ ${(m / 100).toFixed(2)}`;
export function ordersMock(p, method, body, params) {
  const sm = p.match(/^\/mall\/stores\/([^/]+)\/sales$/);
  if (sm) {
    const rows = params?.status ? SALES.filter((o) => o.status === params.status) : SALES;
    const paid = SALES.filter((o) => o.status !== "cancelled");
    return { store: { id: sm[1], name: "Studio Market", kind: "products" }, orders: rows, totals: { orders: paid.length, gross: fmt(paid.reduce((a, o) => a + o.total_minor, 0)), bruno_fee: fmt(paid.reduce((a, o) => a + o.bruno_fee_minor, 0)), net: fmt(paid.reduce((a, o) => a + o.seller_net_minor, 0)), currency: "usd", pending: SALES.filter((o) => ["paid", "processing"].includes(o.status)).length } };
  }
  const st = p.match(/^\/marketplace\/orders\/([^/]+)\/status$/);
  if (st && method !== "get") { const o = SALES.find((x) => x.id === st[1]); if (o && body?.status) { o.status = body.status; o.history.push({ status: body.status, at: new Date().toISOString() }); } return o || { ok: true }; }
  if (p === "/marketplace/orders/mine") return { orders: [{ ...mk("o-2001", "shipped", 30, ["u1", "Brayan Amaya", "brayan"], "Gafas", 1, 4000), store_id: "s1", store_ids: ["s1"], store_name: "Glow Lab", tracking_number: "BR123456CO", carrier: "Servientrega" }], statuses: {} };
  if (p === "/marketplace/orders/sales") return { orders: SALES, statuses: {} };
  if (p === "/money/purchases" || p === "/money/subscriptions") return [];
  if (p === "/piup/orders") return { orders: [] };
  return undefined;
}
