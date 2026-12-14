import React from "react";
// Apps internas de BRUNO (menú de opciones BRUNO) y preferencia de cada persona:
//  - order: el orden en que las ve en el menú
//  - nav:   las 2 apps que ocupan los accesos de la barra inferior (por defecto B-Mall y B-Map)
// Se guarda en el teléfono y en la cuenta (/settings/preferences → bruno_apps) para que siga en otros dispositivos.
import axios from "axios";
import { Book, Briefcase, Clapperboard, Coins, CreditCard, FolderOpen, Gamepad2, Map, Megaphone, Radio, ShoppingBag, Users } from "lucide-react";
import { HIVE_LOGO } from "@/lib/hive";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const KEY = "bruno_apps_v1";

// status: ready = funciona hoy · soon = en gestión (se muestra, avisa que viene)
export const BRUNO_APPS = [
  { id: "mall", name: "B-Mall", path: "/mall", Icon: ShoppingBag, color: "#FF7000", status: "ready", match: ["/mall", "/marketplace", "/store"] },
  { id: "map", name: "B-Map", path: "/map", Icon: Map, color: "#2F9E8F", status: "ready", match: ["/map"] },
  { id: "card", name: "B-Card", path: "/my-profile?tab=cards", Icon: CreditCard, color: "#E35A00", status: "ready", match: ["/dashboard", "/cards"] },
  { id: "series", name: "B-Series", path: "/reels?tab=series", Icon: Clapperboard, color: "#7C4DFF", status: "ready", match: ["/series"] },
  { id: "live", name: "B-Live", path: "/lives", Icon: Radio, color: "#E5484D", status: "ready", match: ["/lives"] },
  { id: "hive", name: "HIVE", action: "hive", Icon: HiveLineIcon, logo: HIVE_LOGO, navIcon: HiveLineIcon, color: "#F5B700", status: "ready" },
  { id: "octo", name: "OctoCoins", path: "/octo", Icon: Coins, color: "#D4A017", status: "ready", match: ["/octocoins", "/octo", "/wallet"] },
  { id: "book", name: "B-ook", path: "/book", Icon: Book, color: "#8B5E3C", status: "ready", match: ["/book"] },
  { id: "gamer", name: "B-Gamer", path: "/gamer", Icon: Gamepad2, color: "#22C55E", status: "ready", match: ["/gamer"], soonInfo: "Comunidad gamer: grupos y comunidades, en vivo con B-Live de tus partidas (cámara y pantalla en tiempo real desde móvil o PC/Mac), mini reels para tus grupos y chat propio con HIVE." },
  { id: "promotion", name: "B-Promotion", Icon: Megaphone, color: "#0EA5E9", status: "soon" },
  { id: "team", name: "B-Team", Icon: Users, color: "#16A34A", status: "soon" },
  { id: "drive", name: "B-Drive", Icon: FolderOpen, color: "#64748B", status: "soon" },
  { id: "workops", name: "WorkOps", Icon: Briefcase, color: "#334155", status: "soon" },
];
export const APP_BY_ID = Object.fromEntries(BRUNO_APPS.map((a) => [a.id, a]));
export const NAV_CAPABLE = BRUNO_APPS.filter((a) => a.status === "ready" && a.path).map((a) => a.id);
const DEFAULT = { order: BRUNO_APPS.map((a) => a.id), nav: ["mall", "map"] };

function clean(p) {
  const known = new Set(BRUNO_APPS.map((a) => a.id));
  const order = [...new Set([...(p?.order || []).filter((x) => known.has(x)), ...DEFAULT.order])];
  let nav = (p?.nav || []).filter((x) => NAV_CAPABLE.includes(x));
  if (nav.length !== 2 || nav[0] === nav[1]) nav = DEFAULT.nav;
  return { order, nav };
}

export function getAppPrefs() {
  try { return clean(JSON.parse(localStorage.getItem(KEY) || "null")); } catch { return clean(null); }
}

export function setAppPrefs(next, token) {
  const p = clean(next);
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* sin almacenamiento */ }
  window.dispatchEvent(new CustomEvent("bruno:apps-changed", { detail: p }));
  if (token) axios.put(`${API}/settings/preferences`, { bruno_apps: p }, { headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
  return p;
}

/** Trae la preferencia guardada en la cuenta (otro dispositivo) y la aplica. */
export async function syncAppPrefs(token) {
  if (!token) return null;
  try {
    const r = await axios.get(`${API}/settings/preferences`, { headers: { Authorization: `Bearer ${token}` } });
    if (r.data?.bruno_apps) {
      const p = clean(r.data.bruno_apps);
      try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* ignore */ }
      window.dispatchEvent(new CustomEvent("bruno:apps-changed", { detail: p }));
      return p;
    }
  } catch { /* sin conexión: queda lo local */ }
  return null;
}

// HIVE en la misma línea de los íconos (trazo): flor de 6 pétalos con la «H»
export function HiveLineIcon({ className = "", strokeWidth = 1.6 }) {
  return React.createElement("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth, strokeLinecap: "round", strokeLinejoin: "round", className, "aria-hidden": true },
    React.createElement("path", { d: "M12.00 5.40 A3.6 3.6 0 0 1 17.72 8.70 A3.6 3.6 0 0 1 17.72 15.30 A3.6 3.6 0 0 1 12.00 18.60 A3.6 3.6 0 0 1 6.28 15.30 A3.6 3.6 0 0 1 6.28 8.70 A3.6 3.6 0 0 1 12.00 5.40Z" }),
    React.createElement("path", { d: "M9.6 9v6M14.4 9v6M9.6 12h4.8" }));
}
