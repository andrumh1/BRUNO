import React, { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { t as __t } from "@/contexts/LanguageContext";

/* Rutas únicas de los planes: las plantillas aprobadas se sirven tal cual desde public/servicios/… (web, móvil y Capacitor).
 * HUB = página única «Lo hacemos por ti» con las tres tarjetas de plan (destino del botón ✨ en toda la app). */
export const SERVICE_HUB = "/servicios/index.html";
export const SERVICE_PATH = "/servicios/tarjeta-bruno/index.html";
export const SERVICE_PATH_B = "/servicios/tienda-mall/index.html";
export const SERVICE_PATH_C = "/servicios/bruno-total/index.html";
export const PLAN_PATH = { HUB: SERVICE_HUB, A: SERVICE_PATH, B: SERVICE_PATH_B, C: SERVICE_PATH_C };

export function serviceLang() {
  try { const v = localStorage.getItem("bruno-service-language"); if (v === "en" || v === "es") return v; } catch { /* ignore */ }
  return (navigator.language || "es").toLowerCase().startsWith("en") ? "en" : "es";
}

export function openService(from, plan = "HUB") {
  const back = from || (window.location.pathname + window.location.search);
  window.location.assign(`${PLAN_PATH[plan] || SERVICE_HUB}?from=${encodeURIComponent(back)}`);
}

const LABELS = {
  HUB: { icon: ["Lo hacemos por ti", "We can do it for you"], banner: ["Lo hacemos por ti: B-Card, tienda o el paquete completo.", "We can do it for you: B-Card, store or the complete package."], aria: ["Servicios BRUNO: lo hacemos por ti · 3 planes", "BRUNO services: we can do it for you · 3 plans"] },
  A: { icon: ["Creamos tu B-Card", "We create your B-Card"], banner: ["Tu mundo, en una B-Card. La creamos por ti.", "Your world, in one B-Card. We create it for you."], aria: ["Servicio de creación de B-Cards BRUNO", "BRUNO B-Card creation service"] },
  B: { icon: ["Creamos tu tienda", "We create your store"], banner: ["Tu tienda en el B-MALL. La montamos por ti.", "Your store in the B-MALL. We set it up for you."], aria: ["Servicio de creación de tiendas B-MALL", "B-MALL store creation service"] },
};

/** Burbuja ✨ «Lo hacemos por ti» (estilo del paquete OVC). Siempre lleva a la página única de los 3 planes; `plan` solo cambia el texto. */
export function ServicePromoBubble({ variant = "icon", from, className = "", plan = "HUB" }) {
  const en = serviceLang() === "en";
  const L = LABELS[plan] || LABELS.HUB;
  const label = variant === "icon" ? L.icon[en ? 1 : 0] : L.banner[en ? 1 : 0];
  const aria = variant === "icon" ? L.icon[en ? 1 : 0] : L.aria[en ? 1 : 0];
  return (
    <a
      href={SERVICE_HUB}
      onClick={(e) => { e.preventDefault(); openService(from, "HUB"); }}
      aria-label={__t(aria)}
      title={__t(aria)}
      className={`bruno-service-promo ${variant === "icon" ? "bruno-service-promo--icon" : ""} ${className}`}
      data-testid={`service-promo-${variant}${plan === "B" ? "-b" : ""}`}
    >
      <span aria-hidden="true">✨</span>
      <span className={variant === "icon" ? "bruno-service-promo__text" : ""}>{__t(label)}</span>
    </a>
  );
}

/** /servicios, /servicios/tarjeta-bruno, /servicios/tienda-mall y /servicios/bruno-total (sin index.html) → la plantilla estática, conservando ?from. */
export default function ServiceRedirect({ plan = "A" }) {
  const { search } = useLocation();
  useEffect(() => { window.location.replace(`${PLAN_PATH[plan] || SERVICE_HUB}${search || ""}`); }, [search, plan]);
  return null;
}
