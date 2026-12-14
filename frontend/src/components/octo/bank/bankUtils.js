import { t as __t, numberLocale } from "@/contexts/LanguageContext";
import { fmtOcto, usdOfA, OCTO_UNIT } from "@/components/octo/octoFormat";

export const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
export const CURS = ["A", "B", "C"];

// Cada moneda es una tarjeta: Oro (dinero real), Plata (interacción), Bronce (views)
export const CARD_THEME = {
  A: { name: "Octo Oro", tier: "GOLD", sub: "Dinero real", ink: "#3b2a06", soft: "rgba(59,42,6,.62)", accent: "#B8862B", chart: "#D4A63A",
       bg: "linear-gradient(135deg,#7a5a14 0%,#c99a35 18%,#f7dc8a 38%,#e2b955 55%,#a8761f 78%,#f0d07a 100%)" },
  B: { name: "Octo Plata", tier: "SILVER", sub: "Interacción", ink: "#24292f", soft: "rgba(36,41,47,.6)", accent: "#8E969F", chart: "#9AA3AD",
       bg: "linear-gradient(135deg,#7d848c 0%,#c3c9cf 20%,#f6f8fa 40%,#d4d9de 58%,#8f979f 80%,#e9edf0 100%)" },
  C: { name: "Octo Bronce", tier: "BRONZE", sub: "Views", ink: "#3a1f0c", soft: "rgba(58,31,12,.62)", accent: "#B06A35", chart: "#C27A43",
       bg: "linear-gradient(135deg,#5e3417 0%,#a8622f 20%,#efb27c 40%,#c98049 58%,#7d4521 80%,#dfa06a 100%)" },
};

export const CATEGORY = {
  income: { label: "Ganancias", color: "#16a34a" }, rewards: { label: "Premios y metas", color: "#FF7000" }, gifts_in: { label: "Regalos recibidos", color: "#ec4899" },
  gifts_out: { label: "Regalos enviados", color: "#f472b6" }, transfers_in: { label: "Transferencias recibidas", color: "#0ea5e9" }, transfers_out: { label: "Transferencias enviadas", color: "#6366f1" },
  topup: { label: "Recargas de Oro", color: "#D4A63A" }, shopping: { label: "Compras en BRUNO", color: "#f97316" }, refunds: { label: "Reembolsos", color: "#14b8a6" },
  withdrawals: { label: "Retiros a banco", color: "#64748b" }, fees: { label: "Comisiones", color: "#ef4444" }, other: { label: "Otros", color: "#a8a29e" },
};

// misma regla que el backend (routers/octo_bank._category) para filtrar en el cliente
export function categoryOf(kind = "", amount = 0) {
  const k = kind || "";
  if (k === "transfer_in") return "transfers_in";
  if (k === "transfer_out") return "transfers_out";
  if (k === "gift_received" || k === "earn_gift") return "gifts_in";
  if (k === "gift_sent") return "gifts_out";
  if (k === "gift_fee" || k === "earn_withdrawal_fee") return "fees";
  if (["daily_goal", "points_level", "competition_prize"].includes(k)) return "rewards";
  if (k === "purchase") return "topup";
  if (k === "withdrawal") return "withdrawals";
  if (["marketplace_refund", "marketplace_discount_release", "earn_refund"].includes(k)) return "refunds";
  if (k.startsWith("marketplace") || k === "template" || k === "premium_template") return "shopping";
  if (k === "earn" || k.startsWith("earn_")) return amount >= 0 ? "income" : "fees";
  return "other";
}

export const amountText = (n, cur) => (cur === "A" ? `${fmtOcto(n, cur)} · ${usdOfA(n)}` : fmtOcto(n, cur));
export const shortAmount = (n, cur) => (cur === "A" ? usdOfA(n) : fmtOcto(n, cur));
export const unitName = (cur) => __t(OCTO_UNIT[cur] || cur);

// número de tarjeta decorativo y estable (NO es un número bancario): 4 dígitos derivados del @ y la moneda
export function cardDigits(seed = "", cur = "A") {
  let h = 2166136261;
  for (const ch of `${seed}:${cur}`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return String(Math.abs(h) % 10000).padStart(4, "0");
}

export function dayLabel(iso) {
  const d = new Date(iso); const today = new Date(); const y = new Date(); y.setDate(today.getDate() - 1);
  const same = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (same(d, today)) return __t("Hoy");
  if (same(d, y)) return __t("Ayer");
  return d.toLocaleDateString(numberLocale(), { weekday: "long", day: "numeric", month: "long" });
}

export const monthLabel = (ym) => { const [y, m] = ym.split("-").map(Number); return new Date(y, m - 1, 1).toLocaleDateString(numberLocale(), { month: "long", year: "numeric" }); };

export function downloadCSV(name, rows) {
  const esc = (v) => { const s = v == null ? "" : String(v); return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const csv = "﻿" + rows.map((r) => r.map(esc).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 400);
}

// enlace para que otra persona te pague (abre «Transferir» con tus datos ya puestos; ella confirma)
export function payLink(username, cur, amount) {
  const base = typeof window !== "undefined" ? window.location.origin : "https://brunocard.com";
  const q = new URLSearchParams({ send: `@${username}`, cur });
  if (amount) q.set("amount", String(amount));
  return `${base}/octo?${q}`;
}

export const headersOf = (token) => ({ Authorization: `Bearer ${token}` });
export const pct = (a, b) => (!b ? null : Math.round(((a - b) / b) * 100));
