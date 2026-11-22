/* Diseño de tienda = plantilla oficial de tarjetas BRUNO + color de acento. El mismo diseño pinta el encabezado del perfil y la tarjeta de tienda. */
import { DEFAULT_DESIGN, applyPreset, deepMerge, sanitizeDesign, PRESETS } from "@/lib/cardDesign";
import { STORE_KIND_LABELS } from "./mallCatalog";

export const DEFAULT_STORE_DESIGN = { preset: "modern", accent: "#FF6A00" };

/** Resuelve el diseño de tarjeta a partir de {preset, accent} de la tienda. */
export const storeDesign = (store) => {
  const d = { ...DEFAULT_STORE_DESIGN, ...(store?.design || {}) };
  const base = applyPreset(DEFAULT_DESIGN, PRESETS.some((p) => p.id === d.preset) ? d.preset : "modern");
  const keepsAccent = ["noir", "editorial"].includes(d.preset); // plantillas monocromas: el acento no sobreescribe su paleta
  const patch = keepsAccent ? {} : { colors: { accent: d.accent } };
  if (!keepsAccent && (base.background.type === "gradient" || base.background.type === "animated")) patch.background = { color: d.accent };
  return sanitizeDesign(deepMerge(base, patch));
};

/** Datos que el motor de tarjetas necesita para pintar la identidad de la tienda. */
export const storeToCardData = (store) => ({
  title: store?.name || "Mi tienda",
  subtitle: store?.handle ? `@${store.handle}` : store?.slug ? `@${store.slug}` : "",
  avatar_url: store?.logo_url || null,
  banner_url: store?.banner_url || null,
  card_type: STORE_KIND_LABELS[store?.kind] || "Tienda",
  showcase: { coverLabel: STORE_KIND_LABELS[store?.kind] || "Tienda" },
  contact_info: { company: store?.kind === "restaurant" && store?.cuisine ? `cocina ${store.cuisine}` : undefined },
});
