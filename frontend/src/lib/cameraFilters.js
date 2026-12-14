import { t as __t } from "@/contexts/LanguageContext";

/** Filtros de cámara de BRUNO (mismos en Cámara y B-Live). `filter` es CSS/canvas: en B-Live se queman en el video que ven los espectadores. */
export const cameraFilters = () => [
  { id: "none", name: __t("Original"), filter: "", color: "#888" },
  { id: "beauty", name: __t("Beauty"), filter: "brightness(1.05) contrast(0.95) saturate(1.1)", color: "#FFB6C1" },
  { id: "glow", name: __t("Glow"), filter: "brightness(1.15) contrast(0.9) saturate(1.2)", color: "#FFE4B5" },
  { id: "soft", name: __t("Soft"), filter: "brightness(1.1) contrast(0.85) saturate(0.9)", color: "#E8D5B7" },
  { id: "vivid", name: __t("Vivido"), filter: "saturate(1.6) contrast(1.15) brightness(1.05)", color: "#FF6B6B" },
  { id: "warm", name: __t("Calido"), filter: "sepia(0.25) saturate(1.4) brightness(1.05)", color: "#FFA07A" },
  { id: "cool", name: __t("Fresco"), filter: "hue-rotate(15deg) saturate(1.1) brightness(1.05)", color: "#87CEEB" },
  { id: "sunset", name: __t("Sunset"), filter: "sepia(0.4) saturate(1.6) contrast(1.1) brightness(1.1)", color: "#FF7F50" },
  { id: "vintage", name: __t("Vintage"), filter: "sepia(0.5) contrast(1.1) brightness(0.95)", color: "#D2B48C" },
  { id: "drama", name: __t("Drama"), filter: "contrast(1.4) saturate(0.7) brightness(0.9)", color: "#696969" },
  { id: "bw", name: __t("B&N"), filter: "grayscale(1) contrast(1.3)", color: "#555" },
  { id: "cinema", name: __t("Cinema"), filter: "contrast(1.2) saturate(0.85) brightness(0.95) sepia(0.15)", color: "#8B7355" },
  { id: "neon", name: __t("Neon"), filter: "saturate(2) contrast(1.2) brightness(1.1) hue-rotate(-10deg)", color: "#39FF14" },
  { id: "dreamy", name: __t("Dreamy"), filter: "brightness(1.2) contrast(0.8) saturate(1.3)", color: "#DDA0DD" },
  { id: "pop", name: __t("Pop"), filter: "saturate(2.5) contrast(1.4) brightness(1.1)", color: "#FF1493" },
  { id: "midnight", name: __t("Night"), filter: "brightness(0.85) contrast(1.2) saturate(0.8) hue-rotate(200deg)", color: "#191970" },
];
