/* MALL · constantes visibles compartidas (tipos de publicación, períodos, etiquetas). */
export const MALL_TYPES = [
  { id: "product", name: "Productos", icon: "🛍️" },
  { id: "service", name: "Servicios", icon: "🧰" },
  { id: "rental", name: "Arriendos", icon: "🔑" },
];
export const TYPE_LABEL = { product: "Producto", service: "Servicio", rental: "Arriendo", dish: "Plato" };
export const PERIOD_LABEL = { day: "día", month: "mes" };
export const STORE_KINDS = [
  { id: "products", name: "Tienda de productos" },
  { id: "services", name: "Oficina de servicios" },
  { id: "rentals", name: "Arriendos y alquileres" },
  { id: "mixed", name: "Tienda mixta" },
];
export const CATEGORY_ICONS = { electronics: "💻", clothing: "👕", home: "🏠", services: "🔧", vehicles: "🚗", sports: "⚽", beauty: "💄", food: "🍔", art: "🎨", other: "📦" };
export const CATEGORY_LABELS = { electronics: "Electrónica", clothing: "Ropa y Accesorios", home: "Hogar y Jardín", services: "Servicios", vehicles: "Vehículos", sports: "Deportes", beauty: "Belleza y Salud", food: "Alimentos", art: "Arte y Colecciones", other: "Otros" };

export const fmtPrice = (p, cur = "USD") => `$${Number(p || 0).toLocaleString("en-US", { maximumFractionDigits: 2 })} ${cur}`;
/** Precio tal como se lee en la tarjeta: «desde $20», «$50 / día», «$120». */
export const priceLine = (p) => {
  const base = fmtPrice(p.price, p.currency);
  if (p.listing_type === "service") return p.price_from ? `desde ${base}` : base;
  if (p.listing_type === "rental") return `${base} / ${PERIOD_LABEL[p.rental_period] || "período"}`;
  return base;
};
export const listingPath = (p) => `/mall/p/${p.id}`;
export const cardPath = (p) => `/mall/card/${p.id}`;
export const shareLink = (p) => `${process.env.REACT_APP_BACKEND_URL}/api/share/m/${p.id}`;
