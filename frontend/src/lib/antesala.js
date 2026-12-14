/* Plantillas propias de la Antesala (varias tarjetas en un solo enlace/QR): cada una fija un estilo base y la presentación de las tarjetas incluidas. */
export const ANTESALA_TEMPLATES = [
  { id: "vestibulo", name: "Vestíbulo", desc: "Cuadrícula luminosa, tarjetas a dos columnas", preset: "glass", layout: "grid", swatch: ["#F9F1EA", "#FF7000"] },
  { id: "directorio", name: "Directorio", desc: "Lista ordenada, ideal para equipos y sedes", preset: "minimal", layout: "list", swatch: ["#FFFFFF", "#333333"] },
  { id: "vitrina", name: "Vitrina", desc: "Moderna, con banner y destacada en grande", preset: "modern", layout: "grid", swatch: ["#FF7000", "#111111"] },
  { id: "recepcion", name: "Recepción", desc: "Formal y sobria para empresas", preset: "formal", layout: "list", swatch: ["#1F2937", "#E5E7EB"] },
  { id: "nocturna", name: "Nocturna", desc: "Fondo oscuro, tarjetas en cuadrícula", preset: "classic", layout: "grid", swatch: ["#111111", "#FF7000"] },
];

export const antesalaTemplateFor = (design) => ANTESALA_TEMPLATES.find((t) => t.id === design?.antesala?.template) || null;
