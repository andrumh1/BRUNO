/* DEMO: respuestas simuladas de BRUNO IA que muestran sus nuevas capacidades (acciones y consultas). */
export function aiDemo(p, method, body) {
  if (p !== "/ai/chat") return undefined;
  const t = String(body?.message || "").toLowerCase();
  const r = (s) => ({ response: s, session_id: "demo" });
  if (/venta|vend|negocio|tienda/.test(t) && /analiz|informe|reporte|recom/.test(t))
    return r("Aquí está el resumen de Studio Market de los últimos 30 días. Lo más importante: tienes 2 clientes con el carrito olvidado (US$ 180) y 3 personas que guardaron la tienda pero aún no compran.\n\nRecomendaciones:\n1. Envía un recordatorio de carrito con un 10% por 48 h.\n2. A quienes guardaron la tienda, una promo de primera compra.\n3. Publica entre 6 y 8 pm, cuando más interactúan tus seguidores.\n[DO:sales_report|{\"days\":30}|Ver informe de ventas]\n[DO:store_promo|{\"store_id\":\"s4\",\"segment\":\"saved_no_purchase\",\"title\":\"Tu primera compra con 10%\",\"message\":\"Estrena Studio Market con este código\",\"code\":\"BRUNO10\",\"days\":3}|Enviar promo a quienes guardaron la tienda]");
  if (/octo/.test(t) && /informe|reporte|resumen|movim/.test(t)) return r("Este es tu Octo del último mes. Vas bien con la racha; si completas las metas de hoy sumas Bronce extra.\n[DO:octo_report|{\"days\":30}|Informe de Octo]");
  if (/octo/.test(t)) return r("Octo tiene 3 monedas:\n• Oro: dinero real (compras, ventas, retiros).\n• Plata: se gana y se canjea en BRUNO.\n• Bronce: puntos por actividad (metas diarias y racha).\nPara ganar más: completa las metas del día, mantén la racha y vende en el B-Mall.\n[ACTION:route:/octo?tab=metas|Ver mis metas]");
  if (/program/.test(t)) return r("Listo, preparé la publicación para mañana a las 7:00 pm. Revísala y confirma.\n[DO:schedule_post|{\"text\":\"¡Mañana nueva colección en Studio Market! 🧡\",\"when\":\"" + new Date(Date.now() + 864e5).toISOString().slice(0, 11) + "19:00:00\"}|Programar publicación · mañana 7 pm]");
  if (/b-?card/.test(t)) return r("Te creo un borrador de B-Card de negocio con lo que sé de ti; luego la completas en el editor.\n[DO:create_card_draft|{\"type\":\"negocio\",\"title\":\"Studio Market\",\"subtitle\":\"Diseño y marca\"}|Crear borrador de B-Card]");
  if (/producto/.test(t)) return r("Creo el producto en Studio Market; después le agregas las fotos.\n[DO:create_product|{\"store_id\":\"s4\",\"title\":\"Taza BRUNO\",\"price\":12,\"description\":\"Taza de cerámica 350 ml\",\"category\":\"hogar\",\"stock\":20}|Crear producto «Taza BRUNO» · US$ 12]");
  if (/promo/.test(t)) return r("Enviaré la promoción a quienes guardaron tu tienda.\n[DO:store_promo|{\"store_id\":\"s4\",\"segment\":\"saved\",\"title\":\"Gracias por guardarnos\",\"message\":\"10% en tu próxima compra\",\"code\":\"BRUNO10\"}|Enviar promoción]");
  if (/busca|encuentra/.test(t)) return r("Esto encontré:\n[DO:search|{\"q\":\"" + (t.match(/de ([a-záéíóúñ ]+)/)?.[1]?.trim() || "café") + "\"}|Buscar]");
  if (/compra|historial/.test(t)) return r("Tus compras recientes:\n[DO:history|{\"kind\":\"purchases\"}|Mis compras]");
  return r("Puedo analizar tus ventas, darte informes de Octo, programar publicaciones, crear B-Cards y productos, enviar promociones a tus clientes, buscar en BRUNO y revisar tus historiales. ¿Qué hacemos?");
}
export function agentDemo(p, method, body) {
  if (p !== "/ai/agent/execute") return undefined;
  const a = body?.action; const g = body?.args || {};
  const R = (title, rows, message) => ({ ok: true, message, report: { title, rows } });
  if (a === "sales_report") return R("Ventas · 30 días", [{ label: "Studio Market · ventas", value: "3 · 216.00 USD", route: "/mall/store/s4/sales" }, { label: "Ticket promedio", value: "72.00 USD" }, { label: "Compradores distintos", value: "3", route: "/mall/store/s4/clientes" }, { label: "Por despachar", value: "2", route: "/mall/store/s4/sales" }, { label: "Pagos a medias / devoluciones", value: "2 / 1", route: "/mall/store/s4/clientes" }, { label: "Guardaron la tienda", value: "7" }], "Informe de ventas");
  if (a === "octo_report") return R("Octo · 30 días", [{ label: "Octo Oro", value: "+120 / −40", route: "/octo?tab=analitica" }, { label: "Octo Plata", value: "+85 / −20" }, { label: "Octo Bronce", value: "+340 / −0" }, { label: "Racha", value: "6 días" }], "Tu Octo");
  if (a === "search") return R(`Búsqueda: ${g.q}`, [{ label: "Café del Parque", value: "B-Card", route: "/c/example-negocio" }, { label: "Glow Lab", value: "Tienda", route: "/mall/store/s1" }, { label: "Taza BRUNO", value: "12 USD", route: "/mall/p/s1-m3" }], "3 resultados");
  if (a === "history") return R("Tus compras", [{ label: "Glow Lab · hoy", value: "40.00 · shipped", route: "/purchases" }], "1 registro");
  const msgs = { schedule_post: "Publicación programada", create_card_draft: "Borrador de B-Card creado", create_product: "Producto creado: agrega sus fotos", store_promo: "Promoción enviada a 4 clientes", mark_notifications_read: "Notificaciones marcadas como leídas" };
  const routes = { create_card_draft: "/cards/new?type=negocio", create_product: "/mall/my-products", store_promo: "/mall/store/s4/clientes" };
  return { ok: true, message: msgs[a] || "Listo", route: routes[a] };
}
