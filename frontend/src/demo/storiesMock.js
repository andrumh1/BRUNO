/* DEMO: tus historias (activa + archivo) y destacadas, para probar «Ver historia / Ver foto» y «Nueva destacada». */
const BASE = process.env.PUBLIC_URL || ".";
const ex = (f) => `${BASE}/examples/${f}`;
const NOW = Date.now(); const iso = (h) => new Date(NOW + h * 3600e3).toISOString();
const MINE = [["mys1", "lugares-g1.jsx", 2], ["mys2", "negocio-g2.jpg", -30], ["mys3", "mascotas-g3.jpg", -60], ["mys4", "evento-banner.jpg", -100], ["mys5", "empresarial-g4.jpg", -200]]
  .map(([id, f, h]) => ({ id, user_id: "u1", media_url: ex(f.replace(".jsx", ".jpg")), media_type: "image", caption: "", created_at: iso(h - 24 + (h > 0 ? 22 : 0)), expires_at: iso(h), is_highlighted: false }));
const HL = [];
export function storiesMock(p, method, body, params) {
  if (p === "/stories/active-users") { const ids = String(params?.user_ids || "").split(","); return { active: Object.fromEntries(ids.filter((x) => x === "u1").map((x) => [x, true])) }; }
  if (p === "/stories/user/u1") return MINE.filter((s) => s.expires_at > new Date().toISOString());
  if (p === "/stories/archive/mine") return MINE.map((s) => ({ ...s, active: s.expires_at > new Date().toISOString() }));
  const sv = p.match(/^\/stories\/([^/]+)\/save$/);
  if (sv && method === "post") { const st = MINE.find((s) => s.id === sv[1]); if (st) { st.is_highlighted = true; HL.push({ id: `hl-${HL.length + 1}`, story_id: st.id, collection: body?.collection || "Destacadas", cover_url: st.media_url, media_url: st.media_url, media_type: "image" }); } return { status: "saved" }; }
  if (p === "/stories/highlights/u1") {
    const cols = [...new Set(HL.map((h) => h.collection))].map((name) => { const items = HL.filter((h) => h.collection === name); return { name, cover_url: items[0].cover_url, count: items.length, items }; });
    return { collections: cols, total_items: HL.length };
  }
  return undefined;
}
