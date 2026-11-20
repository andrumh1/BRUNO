import React, { useEffect, useState } from "react";
import axios from "axios";
import { X, Coins, Sparkles, Eye, Lightbulb, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t as __t } from "@/contexts/LanguageContext";
import { OCTO_SHORT, fmtOcto, usdOfA } from "@/components/octo/octoFormat";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const STYLE = {
  A: { card: "border-emerald-500/30 bg-emerald-500/5", chip: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300", Icon: Coins },
  B: { card: "border-amber-500/30 bg-amber-500/5", chip: "bg-amber-500/15 text-amber-700 dark:text-amber-300", Icon: Sparkles },
  C: { card: "border-sky-500/30 bg-sky-500/5", chip: "bg-sky-500/15 text-sky-700 dark:text-sky-300", Icon: Eye },
};

const amt = (earn, ev, fallback) => earn?.[ev]?.amount ?? fallback;

const buildGuide = (config, creatorPct) => {
  const earn = config?.earn || {};
  const perUsd = config?.rates?.a_per_usd || 100;
  const discount = config?.marketplace_b_discount_pct ?? 20;
  const st = config?.streak || {};
  const prizes = config?.weekly_ranking?.prizes || [];
  const video = amt(earn, "video_upload", 10), like = amt(earn, "like_received", 1), comment = amt(earn, "comment_received", 2);
  const viewIn = amt(earn, "view_received", 5), viewOut = amt(earn, "view_watched", 1);
  const giftOro = perUsd;
  const creatorOro = Math.round(giftOro * (creatorPct ?? 70) / 100);
  const streakDay5 = st.base != null ? Math.min(st.max ?? 99, st.base + (5 - (st.start_day ?? 2)) * (st.step ?? 1)) : null;
  return [
    { cur: "A", title: config?.names?.A || "Octo Oro · Dinero real",
      what: `Es la única Octo que vale dinero: ${fmtOcto(perUsd, "A")} = 1 USD, siempre.`,
      earn: "Se compra con tarjeta o se gana vendiendo en Marketplace, con regalos y entradas a lives que te paguen en Oro.",
      use: "Regalos en lives, plantillas, transferencias… y lo que ganas vendiendo se retira a tu banco.",
      example: `Compras ${fmtOcto(perUsd * 5, "A")} por ${usdOfA(perUsd * 5)}. Envías un regalo de ${fmtOcto(giftOro, "A")} en un live: el creador recibe ${fmtOcto(creatorOro, "A")} (${creatorPct ?? 70} %) en Oro y puede retirarlos.` },
    { cur: "B", title: config?.names?.B || "Octo Plata · Interacción",
      what: "Premia lo que haces y lo que provocas en la app. No se convierte en dinero.",
      earn: `Subir videos (+${fmtOcto(video, "B")}), likes (+${fmtOcto(like, "B")}), comentarios (+${fmtOcto(comment, "B")}), guardados, ventas, referidos, la racha diaria y el ranking semanal${prizes.length ? ` (${prizes.map((p) => fmtOcto(p, "B")).join(" / ")} al top 3)` : ""}.`,
      use: `Regalos en lives que acepten Plata, ${discount} % de descuento en Marketplace y transferencias a otros usuarios.`,
      example: `Hoy subes un video (+${fmtOcto(video, "B")}) y recibes 20 likes (+${fmtOcto(like * 20, "B")}): ${fmtOcto(video + like * 20, "B")}.${streakDay5 != null ? ` Si llevas 5 días seguidos, la racha suma +${fmtOcto(streakDay5, "B")} más.` : ""}` },
    { cur: "C", title: config?.names?.C || "Octo Bronce · Views",
      what: "Mide alcance real: solo se gana con views válidas. No se convierte en dinero ni en Plata.",
      earn: `+${fmtOcto(viewIn, "C")} por cada view válida en tus videos y +${fmtOcto(viewOut, "C")} por cada video que ves completo (con tope diario).`,
      use: "Regalos en lives que acepten Bronce y transferencias dentro de la app.",
      example: `Tu video recibe 100 views válidas: +${fmtOcto(viewIn * 100, "C")}. Ves 20 videos hoy: +${fmtOcto(viewOut * 20, "C")}. Total ${fmtOcto(viewIn * 100 + viewOut * 20, "C")} para regalar en un live.` },
  ];
};

const RULES = (config) => [
  "Una view es válida cuando ves al menos el 50 % del video; cuenta una por persona cada 30 min.",
  `Los topes diarios se reinician a las ${config?.day_reset || "00:00 UTC"}.`,
  "Las transferencias llegan en la misma moneda que envías: Plata llega como Plata, Bronce como Bronce.",
  "Solo Octo Oro se retira a banco. Plata y Bronce viven dentro de BRUNO.",
];

export const OctoGuideSheet = ({ open, onClose, config }) => {
  const [creatorPct, setCreatorPct] = useState(null);
  useEffect(() => { if (!open) return; const onKey = (e) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey); }, [open, onClose]);
  useEffect(() => { if (open && creatorPct == null) axios.get(`${API}/credits/gifts`).then((r) => setCreatorPct(r.data?.creator_pct ?? null)).catch(() => {}); }, [open, creatorPct]);
  if (!open) return null;
  const guide = buildGuide(config, creatorPct);
  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center sm:justify-center" data-testid="octo-guide-sheet" onClick={onClose}>
      <div className="absolute inset-0 bg-black/50" />
      <div className="relative w-full sm:max-w-lg bg-background rounded-t-[28px] sm:rounded-3xl border p-5 space-y-4 max-h-[92vh] overflow-y-auto" style={{ paddingBottom: "calc(var(--content-bottom, 0px) + 1.25rem)" }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <p className="font-bold text-base flex items-center gap-2"><Info className="w-4 h-4 text-primary" />{__t("¿Qué es Octo?")}</p>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-muted grid place-items-center" aria-label="Cerrar" data-testid="octo-guide-close"><X className="w-4 h-4" /></button>
        </div>
        <p className="text-sm text-muted-foreground">{__t("Octo es el sistema de monedas de BRUNO. Son tres y cada una tiene un origen y un uso distinto:")}</p>
        {guide.map((g) => { const s = STYLE[g.cur]; return (
          <section key={g.cur} className={`rounded-2xl border p-4 space-y-2 ${s.card}`} data-testid={`octo-guide-${g.cur}`}>
            <div className="flex items-center gap-2"><span className={`w-7 h-7 rounded-full grid place-items-center ${s.chip}`}><s.Icon className="w-4 h-4" /></span><p className="font-bold text-sm">{g.title}</p></div>
            <p className="text-sm">{g.what}</p>
            <p className="text-xs"><span className="font-semibold">{__t("Cómo se gana")}:</span> {g.earn}</p>
            <p className="text-xs"><span className="font-semibold">{__t("Para qué sirve")}:</span> {g.use}</p>
            <p className="text-xs rounded-xl bg-background/70 border p-2.5 flex gap-2" data-testid={`octo-guide-example-${g.cur}`}><Lightbulb className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-500" /><span><span className="font-semibold">{__t("Ejemplo")}:</span> {g.example}</span></p>
          </section>
        ); })}
        <ul className="text-xs text-muted-foreground space-y-1 list-disc pl-4" data-testid="octo-guide-rules">
          {RULES(config).map((r, i) => <li key={i}>{r}</li>)}
        </ul>
        <p className="text-[11px] text-muted-foreground">{__t("Los valores salen de la configuración actual de Octo; si cambian, esta guía se actualiza sola.")}</p>
        <Button className="w-full rounded-full" onClick={onClose} data-testid="octo-guide-ok">{__t("Entendido")}</Button>
      </div>
    </div>
  );
};

export default OctoGuideSheet;
