import { t as __t } from "@/contexts/LanguageContext";
/* MALL · constantes visibles compartidas (tipos de publicación, períodos, etiquetas). */
export const MALL_TYPES = [
  { id: "product", name: "Productos", icon: "🛍️" },
  { id: "service", name: "Servicios", icon: "🧰" },
  { id: "rental", name: "Arriendos", icon: "🔑" },
];
export const TYPE_LABEL = { product: "Producto", service: "Servicio", rental: "Arriendo", dish: "Plato" };
export const PERIOD_LABEL = { day: "día", month: "mes" };
export const STORE_KINDS = [
  { id: "products", name: __t("Tienda de productos") },
  { id: "services", name: __t("Oficina de servicios") },
  { id: "rentals", name: __t("Arriendos y alquileres") },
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
export const storePath = (s) => `/mall/store/${s.id}`;
export const storeCardPath = (s) => `/mall/card/store/${s.id}`;
export const storeShareLink = (s) => `${process.env.REACT_APP_BACKEND_URL}/api/share/s/${s.id}`;
export const STORE_KIND_LABELS = { products: "Tienda de productos", services: "Oficina de servicios", rentals: "Arriendos y alquileres", mixed: "Tienda mixta", restaurant: "Restaurante" };
export const PAYMENT_LABELS = { bruno: "Pago seguro en BRUNO (Stripe)", cash: "Efectivo", transfer: "Transferencia bancaria", card_on_delivery: "Datáfono / tarjeta al recibir", nequi_daviplata: "Nequi / Daviplata", paypal: "PayPal" };
export const ACCENT_SWATCHES = ["#FF7000", "#333333", "#B8860B", "#E9C2A6", "#7C3AED", "#2563EB", "#059669", "#DC2626", "#DB2777", "#0F172A"];
