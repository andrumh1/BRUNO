import React, { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { t as __t } from "@/contexts/LanguageContext";

/* Rutas únicas de los planes: las plantillas aprobadas se sirven tal cual desde public/servicios/… (web, móvil y Capacitor).
 * HUB = página única «Lo hacemos por ti» con las cuatro tarjetas de plan (destino del botón ✨ en toda la app).
 * Las rutas cuelgan de PUBLIC_URL para que funcionen igual en la web, en Capacitor y en vistas previas servidas desde una subcarpeta. */
const BASE = (process.env.PUBLIC_URL || "").replace(/\/$/, "");
export const SERVICE_HUB = `${BASE}/servicios/index.html`;
export const SERVICE_PATH = `${BASE}/servicios/tarjeta-bruno/index.html`;
export const SERVICE_PATH_B = `${BASE}/servicios/tienda-mall/index.html`;
export const SERVICE_PATH_D = `${BASE}/servicios/tienda-mall-3d/index.html`;
export const SERVICE_PATH_C = `${BASE}/servicios/bruno-total/index.html`;
export const PLAN_PATH = { HUB: SERVICE_HUB, A: SERVICE_PATH, B: SERVICE_PATH_B, D: SERVICE_PATH_D, C: SERVICE_PATH_C };

export function serviceLang() {
  try { const v = localStorage.getItem("bruno-service-language"); if (v === "en" || v === "es") return v; } catch { /* ignore */ }
  return (navigator.language || "es").toLowerCase().startsWith("en") ? "en" : "es";
}

export function openService(from, plan = "HUB") {
  const back = from || (window.location.pathname + window.location.search);
  window.location.assign(`${PLAN_PATH[plan] || SERVICE_HUB}?from=${encodeURIComponent(back)}`);
}

const LABELS = {
  HUB: { icon: ["Lo hacemos por ti", "We can do it for you"], banner: ["Lo hacemos por ti: B-Card, tienda o el paquete completo.", "We can do it for you: B-Card, store or the complete package."], aria: ["Servicios BRUNO: lo hacemos por ti · 4 planes", "BRUNO services: we can do it for you · 4 plans"] },
  A: { icon: ["Creamos tu B-Card", "We create your B-Card"], banner: ["Tu mundo, en una B-Card. La creamos por ti.", "Your world, in one B-Card. We create it for you."], aria: ["Servicio de creación de B-Cards BRUNO", "BRUNO B-Card creation service"] },
  B: { icon: ["Creamos tu tienda", "We create your store"], banner: ["Tu tienda en el B-MALL. La montamos por ti.", "Your store in the B-MALL. We set it up for you."], aria: ["Servicio de creación de tiendas B-MALL", "B-MALL store creation service"] },
  D: { icon: ["Creamos tu tienda 3D", "We create your 3D store"], banner: ["Tu tienda en 3D dentro de la torre B-MALL. La armamos por ti.", "Your 3D store inside the B-MALL tower. We build it for you."], aria: ["Servicio Plan 50 B-Mall: tienda 3D", "Plan 50 B-Mall service: 3D store"] },
};

/** Burbuja ✨ «Lo hacemos por ti» (estilo del paquete OVC). Siempre lleva a la página única de los 4 planes; `plan` solo cambia el texto. */
export function ServicePromoBubble({ variant = "icon", from, className = "", plan = "HUB" }) {
  const en = serviceLang() === "en";
  const L = LABELS[plan] || LABELS.HUB;
  const label = variant === "icon" ? L.icon[en ? 1 : 0] : L.banner[en ? 1 : 0];
  const aria = variant === "icon" ? L.icon[en ? 1 : 0] : L.aria[en ? 1 : 0];
  const ref = useRef(null);
  const textRef = useRef(null);
  // Si el botón queda más angosto que su texto, el texto desaparece y queda solo el ícono ✨
  useLayoutEffect(() => {
    if (variant !== "icon") return undefined;
    const a = ref.current;
    const t = textRef.current;
    const box = a?.parentElement;
    if (!a || !t || !box || typeof ResizeObserver === "undefined") return undefined;
    const fit = () => {
      a.classList.remove("is-compact");
      const clipped = t.scrollWidth > t.clientWidth + 1 || a.scrollWidth > a.clientWidth + 1 || a.getBoundingClientRect().right > box.getBoundingClientRect().right + 1;
      if (clipped) a.classList.add("is-compact");
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    return () => ro.disconnect();
  }, [variant, label]);
  return (
    <a
      ref={ref}
      href={SERVICE_HUB}
      onClick={(e) => { e.preventDefault(); openService(from, "HUB"); }}
      aria-label={__t(aria)}
      title={__t(aria)}
      className={`bruno-service-promo ${variant === "icon" ? "bruno-service-promo--icon" : ""} ${className}`}
      data-testid={`service-promo-${variant}${plan === "B" ? "-b" : ""}`}
    >
      <span aria-hidden="true">✨</span>
      <span ref={textRef} className={variant === "icon" ? "bruno-service-promo__text" : ""}>{__t(label)}</span>
    </a>
  );
}

/** /servicios, /servicios/tarjeta-bruno, /servicios/tienda-mall, /servicios/tienda-mall-3d y /servicios/bruno-total (sin index.html) → la plantilla estática, conservando ?from. */
export default function ServiceRedirect({ plan = "A" }) {
  const { search } = useLocation();
  useEffect(() => { window.location.replace(`${PLAN_PATH[plan] || SERVICE_HUB}${search || ""}`); }, [search, plan]);
  return null;
}
