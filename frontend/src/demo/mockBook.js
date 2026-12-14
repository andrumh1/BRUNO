// B-ook · datos de ejemplo para la demo (solo REACT_APP_DEMO). Textos originales de muestra.
const B = "./book/";
const now = "2026-12-11T10:00:00Z";
const P = (o) => ({ status: "published", followers: 120, language: "es", tags: [], reading_dir: "ltr", created_at: now, updated_at: now, published_at: now, ...o });
const PUBS = [
  P({ id: "valley", title: "The Valley at Dawn", author_id: "u5", author_name: "Elior Vale", kind: "audiobook", rating_avg: 4.8, rating_count: 124, cover_url: B + "cover-valley-dawn.webp", price_usd: 0, description: "Una novela narrada por NOVA sobre el camino de regreso a casa." }),
  P({ id: "echoes", title: "Northern Echoes", author_id: "u6", author_name: "A. Riven", kind: "serial", cover_url: B + "cover-northern-echoes.webp", banner_url: B + "news-hero.webp", price_usd: 0, followers: 980, description: "Ficción por capítulos: una jinete cruza las montañas del norte siguiendo un mapa dibujado a tinta." }),
  P({ id: "lantern", title: "The Lantern Trail · Vol. 1", author_id: "u10", author_name: "Mira K.", kind: "manga", reading_dir: "rtl", cover_url: B + "cover-lantern-trail.webp", price_usd: 4.99, description: "Manga digital. Un viajero sigue la luz de una linterna por el valle." }),
  P({ id: "lantern-comic", title: "The Lantern Trail · Edición cómic", author_id: "u1", author_name: "Mira K.", kind: "comic", cover_url: B + "cover-lantern-trail.webp", price_usd: 0, description: "La misma historia en formato cómic, de izquierda a derecha." }),
  P({ id: "journal", title: "Field Journal", subtitle: "Vol. 1 · No. 4 · The Living Landscape", author_id: "u7", author_name: "Nature Desk", kind: "magazine", cover_url: B + "magazine-cover.webp", price_usd: 0, description: "Revista de naturaleza y paisaje." }),
  P({ id: "dispatch", title: "The Morning Dispatch", author_id: "u8", author_name: "Editorial Desk", kind: "newspaper", cover_url: B + "news-mountain.webp", price_usd: 0, tags: ["mundo", "negocios", "tecnología", "cultura"], description: "Periódico digital." }),
  P({ id: "alpine", title: "Seasonal Dynamics of Alpine Plant Communities", subtitle: "Northlake University · Ridgefield Institute", author_id: "u9", author_name: "Mira K. Tan, Leo R. Vale y Jun H. Park", kind: "research", cover_url: B + "figure-bellflower.webp", price_usd: 0, tags: ["botánica", "ecología", "alpino"], doi: "", references: ["Tan, M. K. et al. (2026). Seasonal Dynamics of Alpine Plant Communities.", "Vale, L. R. (2024). Monitoring alpine vegetation over time.", "Park, J. H. (2023). Snowmelt and plant community shifts."], description: "Medimos cambios en comunidades de plantas en tres altitudes alpinas. La biomasa y la época de floración variaron con el deshielo y la altitud." }),
];
const T = (...ps) => ps.join("\n\n");
const CH = [
  { id: "v1", pub_id: "valley", n: 1, title: "El camino a casa", kind: "audio", duration: 2526, text: T("El tren se detuvo en la última estación del valle cuando todavía no amanecía.", "Elena bajó con una sola maleta y caminó hacia el puente viejo. El río sonaba igual que en su infancia, como si nadie le hubiera contado que habían pasado veinte años.", "En la otra orilla, una luz se encendió en la casa de piedra. Alguien la estaba esperando."), published: true },
  { id: "v2", pub_id: "valley", n: 2, title: "La casa de piedra", kind: "audio", duration: 2210, text: T("La puerta estaba abierta.", "Adentro olía a pan y a leña, y en la mesa había dos tazas servidas."), published: true },
  { id: "e13", pub_id: "echoes", n: 13, title: "Una carta en la ceniza", kind: "text", text: T("La carta estaba medio quemada, pero el sello del norte se distinguía todavía.", "Mira la guardó entre las páginas del mapa y apagó la fogata con nieve."), published: true },
  { id: "e14", pub_id: "echoes", n: 14, title: "Después de la cumbre", kind: "text", text: T("Del otro lado de la cumbre el viento era distinto: más tibio, con olor a pino.", "Los caballos bajaron despacio por el sendero de piedra suelta."), published: true },
  { id: "e15", pub_id: "echoes", n: 15, title: "El viento que gira", kind: "text", text: T("El viento cambió antes de que los jinetes llegaran a la cumbre. Desde el arco de piedra, Mira pudo ver el río doblándose entre las colinas.", "Se detuvo a revisar el mapa otra vez. La ruta dibujada en tinta terminaba ahí. El camino que seguía, angosto y salpicado de nieve, parecía recién transitado.", "Desde algún lugar más abajo de la cresta llegó el sonido de una campana.", "Mira guardó el mapa y bajó del caballo. El aire olía a leña y a nieve recién caída, y entre los pinos se adivinaba un camino de piedras planas.", "Contó los golpes de la campana como le había enseñado su padre: tres largos, uno corto. Era la señal del refugio, la que no se escuchaba desde el invierno de la gran helada.", "El sendero se abrió de pronto sobre un valle estrecho. Al fondo, junto al río, una casa de piedra tenía la chimenea encendida.", "Nadie la esperaba, y sin embargo en la ventana había una lámpara, como si alguien supiera que ese día, a esa hora, una jinete cansada vendría bajando por el paso del norte.", "Ató el caballo junto al abrevadero y golpeó la puerta dos veces. Del otro lado se escucharon pasos lentos, y luego una voz que pronunció su nombre."), published: true },
  { id: "l1", pub_id: "lantern", n: 1, title: "Vol. 1 · La linterna", kind: "pages", pages: [B + "manga-p11.webp", B + "manga-p12.webp", B + "manga-p11.webp", B + "manga-p12.webp"], published: true },
  { id: "l2", pub_id: "lantern", n: 2, title: "Vol. 1 · El valle", kind: "pages", pages: [B + "manga-p12.webp", B + "manga-p11.webp"], published: true },
  { id: "c1", pub_id: "lantern-comic", n: 1, title: "Edición cómic · Parte 1", kind: "pages", pages: [B + "manga-p12.webp", B + "manga-p11.webp", B + "manga-p12.webp"], published: true },
  { id: "j1", pub_id: "journal", n: 1, title: "La hora de las orquídeas", kind: "text", figures: [{ url: B + "mag-plants.webp", caption: "Plantas del valle" }], text: T("Por unos pocos días a comienzos de la primavera, el suelo del valle se abre en un manto de pequeñas flores blancas. Desde el sendero pueden pasar desapercibidas.", "Quédate quieto y los bordes del jardín empiezan a enfocarse: pétalos, sombras y el giro lento de una hoja hacia la luz."), published: true },
  { id: "j2", pub_id: "journal", n: 2, title: "Cartografía de un bosque", kind: "text", text: T("Un mapa nunca es el bosque, pero ayuda a mirarlo dos veces."), published: true },
  { id: "d1", pub_id: "dispatch", n: 1, title: "Reserva de montaña se amplía para proteger especies raras", section: "mundo", kind: "text", figures: [{ url: B + "news-mountain.webp", caption: "" }], text: T("Un nuevo plan de conservación amplía la reserva de montaña en 12.000 acres y conecta hábitats divididos por carreteras.", "Investigadores harán seguimiento a plantas y fauna nativas a medida que las áreas restauradas se abran al público."), published: true },
  { id: "d2", pub_id: "dispatch", n: 4, title: "Nueva línea férrea acerca los pueblos del valle", section: "negocios", kind: "text", figures: [{ url: B + "news-hero.webp", caption: "" }], text: T("La línea reducirá a la mitad el tiempo de viaje entre los pueblos."), published: true },
  { id: "d3", pub_id: "dispatch", n: 6, title: "Señales renuevan la búsqueda de mundos lejanos", section: "tecnología", kind: "text", text: T("Un radiotelescopio registró señales que vuelven a abrir la pregunta."), published: true },
  { id: "d4", pub_id: "dispatch", n: 8, title: "La ciudad inaugura un parque junto al río", section: "cultura", kind: "text", text: T("En breve: el parque abre este sábado."), published: true },
  { id: "a1", pub_id: "alpine", n: 1, title: "Resumen y métodos", kind: "text", figures: [{ url: B + "figure-bellflower.webp", caption: "Morfología de la campanilla alpina: (a) planta completa, (b) flor, (c) hoja. Escala en centímetros." }], text: T("Medimos cambios en comunidades de plantas en tres altitudes alpinas. La biomasa y la época de floración variaron con el deshielo y la altitud.", "Se instalaron 36 parcelas permanentes y se registraron cada dos semanas durante tres temporadas."), published: true },
  { id: "a2", pub_id: "alpine", n: 2, title: "Referencias", kind: "text", text: T("1. Körner, C. Alpine Plant Life.", "2. Inouye, D. Effects of climate change on alpine plants."), published: true },
];
const PROG = { e15: { pos: 12, total: 100 }, v1: { pos: 494, total: 2526, mode: "listen" } };
const SAVED = new Set(["journal"]);
const FOLLOW = new Set(["echoes"]);
const BOUGHT = new Set(["valley"]);
const NOTES = [];
const AI_LOG = [];
const MARKS = [{ id: "m1", pub_id: "echoes", chapter_id: "e15", pos: 12, note: "La campana", at: now }];
const REVIEWS = { valley: [{ id: "r1", user_name: "Mira K.", rating: 5, text: "Un comienzo tranquilo y hermoso." }], echoes: [{ id: "r2", user_name: "Mira K.", rating: 5, text: "Construye su mundo detalle a detalle." }, { id: "r3", user_name: "Elior V.", rating: 4, text: "Vine por el paisaje y me quedé por los personajes." }], lantern: [{ id: "r4", user_name: "A. Riven", rating: 5, text: "Un arte que invita a leer despacio." }] };
const REPORTS = [{ id: "rep1", pub_id: "lantern-comic", reason: "spam", comment_user: "Elior V.", comment_text: "Visita mi página para más cómics gratis", chapter_title: "Edición cómic · Parte 1", status: "open" }];
const COMMENTS = { e15: [{ id: "k3", chapter_id: "e15", user_name: "A. Riven", text: "La campana vuelve a sonar en el próximo capítulo.", parent_id: "k2", reply_to: "Elior V.", at: now }, { id: "k2", chapter_id: "e15", user_name: "Elior V.", text: "Yo también lo noté. El detalle del mapa resalta.", at: now }, { id: "k1", chapter_id: "e15", user_name: "Mira K.", text: "Esa campana final me hizo repensar la escena inicial.", at: now }] };

const out = (p) => ({ ...p, is_free: !p.price_usd, is_author: p.author_id === "u1" });
const light = (c) => { const { text, pages, figures, ...m } = c; return { ...m, summary: (text || "").slice(0, 220), image: figures?.[0]?.url || pages?.[0] || null, figure: figures?.[0]?.url || null, figure_caption: figures?.[0]?.caption || null, pages_count: (pages || []).length }; };

export function bookRoute(method, p, params, body) {
  if (!p.startsWith("/book")) return undefined;
  // BRUNO IA · lectura interactiva (respuesta de ejemplo en la demo; en la app real responde la IA con el texto del capítulo)
  const ak = p.match(/^\/book\/chapters\/([^/]+)\/ask$/);
  if (ak && method === "post") {
    { const c = CH.find((x) => x.id === ak[1]); AI_LOG.push({ pub_id: c?.pub_id, chapter_id: ak[1], mode: body?.mode || "ask", at: new Date().toISOString() }); }
    const n = (body?.paragraph || 0) + 1;
    const a = body?.mode === "summary" ? `Hasta el párrafo ${n}: el autor presenta a los personajes y el lugar donde empieza la historia, y deja una pregunta abierta que veremos más adelante. ¿Seguimos leyendo?`
      : body?.mode === "explain" ? `En el párrafo ${n} el autor describe la escena con detalle para que imagines el lugar y el ánimo del personaje. La idea principal es el cambio que empieza a vivir. ¿Seguimos?`
      : `Buena pregunta. Según lo que llevamos leído (párrafo ${n}), el texto lo sugiere sin decirlo directamente: el personaje actúa así por lo que vivió al inicio. Lo veremos más claro adelante. ¿Seguimos leyendo?`;
    return { answer: a, paragraph: body?.paragraph || 0, total: 0 };
  }
  if (p === "/book/discover") {
    let rows = PUBS.filter((x) => x.status === "published");
    if (params?.kind) rows = rows.filter((x) => x.kind === params.kind);
    if (params?.q) { const q = String(params.q).toLowerCase(); rows = rows.filter((x) => `${x.title} ${x.author_name} ${x.tags.join(" ")}`.toLowerCase().includes(q)); }
    return { pick: out(PUBS[0]), items: rows.map(out) };
  }
  const pm = p.match(/^\/book\/pubs\/([^/]+)$/);
  if (pm && method === "get") {
    const pub = PUBS.find((x) => x.id === pm[1]);
    if (!pub) return null;
    const owned = !pub.price_usd || BOUGHT.has(pub.id) || pub.author_id === "u1";
    const chs = CH.filter((c) => c.pub_id === pub.id).sort((a, b) => a.n - b.n).map((c, i) => ({ ...light(c), locked: !owned && i > 0, progress: PROG[c.id] ? { ...PROG[c.id], done: false } : null }));
    return { pub: { ...out(pub), owned, saved: SAVED.has(pub.id), following: FOLLOW.has(pub.id) }, chapters: chs };
  }
  if (pm && method === "put") { const pub = PUBS.find((x) => x.id === pm[1]); Object.assign(pub, body || {}); return out(pub); }
  const cm = p.match(/^\/book\/chapters\/([^/]+)$/);
  if (cm && method === "get") {
    const c = CH.find((x) => x.id === cm[1]);
    if (!c) return null;
    const pub = PUBS.find((x) => x.id === c.pub_id);
    const toc = CH.filter((x) => x.pub_id === pub.id).sort((a, b) => a.n - b.n).map(({ id, n, title }) => ({ id, n, title }));
    const k = toc.findIndex((x) => x.id === c.id);
    return { chapter: c, pub: out(pub), prev: toc[k - 1] || null, next: toc[k + 1] || null, toc, progress: PROG[c.id] || null };
  }
  if (cm && method === "put") { const c = CH.find((x) => x.id === cm[1]); Object.assign(c, body || {}); return c; }
  const cc = p.match(/^\/book\/chapters\/([^/]+)\/comments$/);
  if (cc) { if (method === "post") { const parent = (COMMENTS[cc[1]] || []).find((x) => x.id === body?.parent_id); const k = { id: `k${Date.now()}`, chapter_id: cc[1], user_name: "Brayan", text: body?.text, at: now, parent_id: parent?.id || null, reply_to: parent?.user_name || null }; (COMMENTS[cc[1]] = COMMENTS[cc[1]] || []).unshift(k); return k; } return { comments: COMMENTS[cc[1]] || [] }; }
  if (p === "/book/library") {
    const item = (id, mode) => { const c = CH.find((x) => x.id === id); const pub = PUBS.find((x) => x.id === c.pub_id); const pr = PROG[id]; return { pub: out(pub), chapter: { id: c.id, n: c.n, title: c.title }, pos: pr.pos, total: pr.total, pct: Math.round((pr.pos / pr.total) * 100), mode }; };
    return {
      reading: Object.keys(PROG).filter((k) => PROG[k].mode !== "listen").map((k) => item(k)),
      listening: Object.keys(PROG).filter((k) => PROG[k].mode === "listen").map((k) => item(k, "listen")),
      following: [...FOLLOW].map((id) => ({ pub: out(PUBS.find((x) => x.id === id)), new_chapter: true })),
      saved: [...SAVED].map((id) => out(PUBS.find((x) => x.id === id))),
      purchases: [...BOUGHT].map((id) => out(PUBS.find((x) => x.id === id))),
      bookmarks: MARKS.map((m) => ({ ...m, pub: out(PUBS.find((x) => x.id === m.pub_id)), chapter: CH.find((x) => x.id === m.chapter_id) })),
    };
  }
  const rv = p.match(/^\/book\/pubs\/([^/]+)\/reviews$/);
  if (rv) { const list = REVIEWS[rv[1]] || []; if (method === "post") { list.unshift({ id: `r${Date.now()}`, user_name: "Brayan", ...body }); REVIEWS[rv[1]] = list; } const avg = list.length ? Math.round((list.reduce((a, x) => a + x.rating, 0) / list.length) * 10) / 10 : 0; const pub = PUBS.find((x) => x.id === rv[1]); if (pub) { pub.rating_avg = avg; pub.rating_count = Math.max(pub.rating_count || 0, list.length); } return { avg, count: pub?.rating_count || list.length, reviews: list }; }
  const rp = p.match(/^\/book\/comments\/([^/]+)\/report$/); if (rp) return { ok: true };
  if (p === "/book/moderation") return { reports: REPORTS.filter((r) => r.status === ((params && params.status) === "resolved" ? "resolved" : "open")) };
  const md = p.match(/^\/book\/reports\/([^/]+)$/); if (md) { const r = REPORTS.find((x) => x.id === md[1]); if (r) r.status = "resolved"; return { ok: true }; }
  if (p === "/book/updates") return { works: [...FOLLOW].map((id) => { const pub = PUBS.find((x) => x.id === id); const last = CH.filter((c) => c.pub_id === id).sort((a, b) => b.n - a.n)[0]; return { pub: out(pub), last, new: true, notify: true }; }), authors: [{ id: "u6", name: "A. Riven", updated_at: now }] };
  const nt = p.match(/^\/book\/follow\/([^/]+)\/notify$/); if (nt) return { notify: body?.on };
  if (p === "/book/earnings") return { currency: "USD", commission: 0.1, proceeds: 4.49, transactions: [{ pub_id: "lantern-comic", title: "The Lantern Trail · Vol. 1", cover_url: B + "cover-lantern-trail.webp", at: "2026-12-12T10:00:00Z", sale: 4.99, fee: 0.5, proceeds: 4.49 }], payouts_connected: false };
  if (p === "/book/progress") { PROG[body.chapter_id] = { pos: body.pos, total: body.total, mode: body.mode, para: body.para ?? PROG[body.chapter_id]?.para, at: new Date().toISOString() }; return { ok: true }; }
  // notas del lector (resaltados, notas, dibujos) y tu actividad con la obra
  const nl = p.match(/^\/book\/chapters\/([^/]+)\/notes$/);
  if (nl) {
    if (method === "post") { const c = CH.find((x) => x.id === nl[1]); const n = { id: `n${Date.now()}${Math.random().toString(36).slice(2, 5)}`, pub_id: c?.pub_id, chapter_id: nl[1], quote: "", text: "", color: body.type === "drawing" ? "ink" : "yellow", strokes: [], ...body, at: new Date().toISOString() }; NOTES.push(n); return n; }
    return { items: NOTES.filter((n) => n.chapter_id === nl[1]) };
  }
  const nd = p.match(/^\/book\/notes\/([^/]+)$/); if (nd) { const k = NOTES.findIndex((n) => n.id === nd[1]); if (k >= 0) NOTES.splice(k, 1); return { ok: true }; }
  const av = p.match(/^\/book\/pubs\/([^/]+)\/activity$/);
  if (av) {
    const pid = av[1]; const chs = CH.filter((c) => c.pub_id === pid && c.published !== false).sort((a, b) => a.n - b.n);
    const ch = (id) => { const c = CH.find((x) => x.id === id) || {}; return { id, n: c.n, title: c.title }; };
    const prog = Object.entries(PROG).filter(([id]) => chs.some((c) => c.id === id)).map(([id, v]) => ({ chapter_id: id, ...v })).sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")));
    const notes = NOTES.filter((n) => n.pub_id === pid); const marks = MARKS.filter((m) => m.pub_id === pid); const ai = AI_LOG.filter((a) => a.pub_id === pid);
    const cnt = (t) => notes.filter((n) => n.type === t).length;
    const tl = [...prog.map((x) => ({ kind: x.mode === "listen" ? "listen" : "read", at: x.at || now, chapter: ch(x.chapter_id) })), ...notes.map((n) => ({ kind: n.type, at: n.at, chapter: ch(n.chapter_id), text: (n.text || n.quote || "").slice(0, 140) })),
      ...marks.map((m) => ({ kind: "bookmark", at: m.at, chapter: ch(m.chapter_id), text: m.note || "" })), ...ai.slice(-5).map((a) => ({ kind: "ai", at: a.at, chapter: ch(a.chapter_id), mode: a.mode }))]
      .sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 30);
    const last = prog[0];
    return { pub_id: pid, owned: true, saved: SAVED.has(pid), following: FOLLOW.has(pid), chapters_total: chs.length, chapters_read: prog.length, chapters_done: 0, percent: chs.length ? Math.round((100 * prog.length) / chs.length) : 0,
      last: last ? { chapter: ch(last.chapter_id), pos: last.pos, para: last.para, at: last.at } : null, notes: { highlight: cnt("highlight"), note: cnt("note"), drawing: cnt("drawing") }, bookmarks: marks.length, ai_questions: ai.length, comments: 0, review: null, timeline: tl };
  }
  const sv = p.match(/^\/book\/saved\/([^/]+)$/); if (sv) { if (method === "post") SAVED.add(sv[1]); else SAVED.delete(sv[1]); return { saved: method === "post" }; }
  const fw = p.match(/^\/book\/follow\/([^/]+)$/); if (fw) { if (method === "post") FOLLOW.add(fw[1]); else FOLLOW.delete(fw[1]); return { following: method === "post" }; }
  if (p === "/book/bookmarks") { const m = { id: `m${Date.now()}`, ...body, at: now }; MARKS.unshift(m); return m; }
  const ck = p.match(/^\/book\/checkout\/([^/]+)$/);
  if (ck) { const pub = PUBS.find((x) => x.id === ck[1]); if (!pub.price_usd) { BOUGHT.add(pub.id); return { status: "added" }; } const e = new Error("402"); e.response = { status: 402, data: { detail: "payments_not_configured" } }; throw e; }
  if (p === "/book/mine") { const mine = PUBS.filter((x) => x.author_id === "u1"); return { drafts: mine.filter((x) => x.status === "draft").map(out), published: mine.filter((x) => x.status === "published").map((x) => ({ ...out(x), chapters_count: CH.filter((c) => c.pub_id === x.id).length, sales: x.price_usd ? 14 : 0 })), earnings_usd: 69.86, payouts_connected: false }; }
  if (p === "/book/pubs" && method === "post") { const n = P({ id: `new${Date.now()}`, author_id: "u1", author_name: "Brayan Amaya", status: "draft", chapters_count: 0, ...body, reading_dir: body.kind === "manga" ? "rtl" : "ltr" }); PUBS.push(n); return out(n); }
  const pc = p.match(/^\/book\/pubs\/([^/]+)\/chapters$/);
  if (pc) { const n = CH.filter((c) => c.pub_id === pc[1]).length + 1; const pub = PUBS.find((x) => x.id === pc[1]); const c = { id: `c${Date.now()}`, pub_id: pc[1], n, kind: pub.kind === "manga" || pub.kind === "comic" ? "pages" : pub.kind === "audiobook" ? "audio" : "text", ...body }; CH.push(c); return c; }
  const pp = p.match(/^\/book\/pubs\/([^/]+)\/publish$/); if (pp) { const pub = PUBS.find((x) => x.id === pp[1]); pub.status = "published"; return out(pub); }
  return undefined;
}
