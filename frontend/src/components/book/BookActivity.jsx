/* «Tu actividad con este libro»: resumen privado de todo lo que el lector ha hecho con la obra —cuánto lleva, dónde quedó,
   resaltados, notas, dibujos a lápiz, marcadores, preguntas a BRUNO IA— y una línea de tiempo. Con un toque, BRUNO IA genera
   un resumen de lo leído hasta donde quedó (sin adelantar nada). */
import React, { useEffect, useState } from "react";
import { Loader2, Highlighter, StickyNote, PenLine, Bookmark, Sparkles, BookOpen, Headphones, CheckCircle2, MessageSquare, Play } from "lucide-react";
import { bookApi } from "@/components/book/BookUI";
import { t as __t, getLanguage } from "@/contexts/LanguageContext";

const KIND = {
  read: [BookOpen, "Leíste"], listen: [Headphones, "Escuchaste"], done: [CheckCircle2, "Terminaste"],
  highlight: [Highlighter, "Resaltaste"], note: [StickyNote, "Escribiste una nota"], drawing: [PenLine, "Dibujaste con el lápiz"],
  bookmark: [Bookmark, "Guardaste la página"], ai: [Sparkles, "Preguntaste a BRUNO IA"],
};

const when = (at) => {
  if (!at) return "";
  const d = new Date(at); const s = (Date.now() - d.getTime()) / 1000;
  if (s < 60) return __t("ahora");
  if (s < 3600) return `${Math.round(s / 60)} min`;
  if (s < 86400) return `${Math.round(s / 3600)} h`;
  return d.toLocaleDateString();
};

export default function BookActivity({ token, pub, onContinue, compact }) {
  const [a, setA] = useState(null);
  const [sum, setSum] = useState(null); // resumen generado por BRUNO IA
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!token || !pub?.id) { setA({ empty: true }); return; }
    bookApi.activity(token, pub.id).then(setA).catch(() => setA({ empty: true }));
  }, [token, pub?.id]);

  if (!a) return <div className="py-6 grid place-items-center"><Loader2 className="w-5 h-5 animate-spin" /></div>;
  if (a.empty) return <p className="text-[13px] opacity-70 py-3" data-testid="book-activity">{__t("Inicia sesión para ver tu actividad con esta obra.")}</p>;
  const n = a.notes || {};
  const tiles = [
    [__t("Capítulos leídos"), `${a.chapters_read}/${a.chapters_total}`],
    [__t("Resaltados"), n.highlight || 0], [__t("Notas"), n.note || 0], [__t("Dibujos"), n.drawing || 0],
    [__t("Marcadores"), a.bookmarks || 0], [__t("Preguntas a BRUNO IA"), a.ai_questions || 0],
  ];
  const generate = async () => {
    if (!a.last?.chapter?.id) return;
    setBusy(true);
    try {
      const r = await bookApi.ask(token, a.last.chapter.id, { question: __t("Resumen hasta aquí"), paragraph: a.last.para || 0, mode: "summary", lang: (pub.language || getLanguage?.() || "es").slice(0, 2) });
      setSum(r.answer);
    } catch { setSum(__t("BRUNO IA no pudo responder ahora")); }
    setBusy(false);
  };
  const pct = a.chapters_total ? Math.round((100 * a.chapters_read) / a.chapters_total) : 0;
  return (
    <div className="space-y-3" data-testid="book-activity">
      <div>
        <div className="flex items-center justify-between text-[12px] opacity-80"><span>{__t("Tu avance")}</span><b>{pct}%</b></div>
        <div className="h-1.5 rounded-full bg-current/10 mt-1 overflow-hidden" style={{ background: "rgba(127,127,127,.25)" }}><div className="h-full rounded-full bg-[#FF7000]" style={{ width: `${pct}%` }} /></div>
      </div>
      {a.last && (
        <div className="rounded-[14px] p-3 flex items-center gap-3" style={{ background: "rgba(255,112,0,.12)" }} data-testid="book-activity-last">
          <BookOpen className="w-5 h-5 text-[#FF7000] shrink-0" />
          <span className="flex-1 min-w-0 text-[13px] leading-snug">
            <b className="block">{__t("Quedaste en")} {__t("Cap.")} {a.last.chapter.n}{a.last.para != null ? ` · ${__t("párrafo")} ${a.last.para + 1}` : ""}</b>
            <span className="opacity-70 truncate block">{a.last.chapter.title} · {when(a.last.at)}</span>
          </span>
          {onContinue && <button type="button" onClick={() => onContinue(a.last)} className="h-9 px-3 rounded-full bg-[#FF7000] text-[#1E1B18] text-[12px] font-bold inline-flex items-center gap-1 shrink-0" data-testid="book-activity-continue"><Play className="w-3.5 h-3.5" />{__t("Seguir")}</button>}
        </div>
      )}
      <div className="grid grid-cols-3 gap-2">
        {tiles.map(([l, v]) => <div key={l} className="rounded-[12px] p-2.5 text-center" style={{ background: "rgba(127,127,127,.12)" }}><b className="block text-[18px] leading-none">{v}</b><small className="text-[10.5px] opacity-70 leading-tight block mt-1">{l}</small></div>)}
      </div>
      <div className="flex flex-wrap gap-1.5 text-[11px]">
        {a.owned && <span className="bk-pill">{__t("En tu biblioteca")}</span>}
        {a.saved && <span className="bk-pill">{__t("Guardado")}</span>}
        {a.following && <span className="bk-pill">{__t("Siguiendo")}</span>}
        {a.review && <span className="bk-pill">★ {a.review.rating}</span>}
        {a.comments > 0 && <span className="bk-pill inline-flex items-center gap-1"><MessageSquare className="w-3 h-3" />{a.comments}</span>}
      </div>
      {a.last && (
        <div className="rounded-[14px] p-3" style={{ background: "rgba(127,127,127,.12)" }}>
          <div className="flex items-center gap-2">
            <img src="/bruno-bubble-512.png" alt="" className="w-7 h-7 object-contain" draggable={false} />
            <b className="flex-1 text-[13px]">{__t("Resumen de lo que llevas leído")}</b>
            {!sum && <button type="button" onClick={generate} disabled={busy} className="h-8 px-3 rounded-full bg-[#FF7000] text-[#1E1B18] text-[12px] font-bold inline-flex items-center gap-1" data-testid="book-activity-summary">{busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}{__t("Generar")}</button>}
          </div>
          {sum && <p className="text-[13px] leading-relaxed mt-2" data-testid="book-activity-summary-text">{sum}</p>}
        </div>
      )}
      {!compact && (a.timeline || []).length > 0 && (
        <div>
          <b className="text-[13px] block mb-1">{__t("Lo último que hiciste")}</b>
          <ul className="divide-y divide-white/10" data-testid="book-activity-timeline">
            {a.timeline.slice(0, 12).map((e, i) => {
              const [Icon, label] = KIND[e.kind] || KIND.read;
              return (
                <li key={i} className="py-2 flex items-start gap-2.5 text-[12.5px]">
                  <Icon className="w-4 h-4 mt-0.5 text-[#FF7000] shrink-0" />
                  <span className="flex-1 min-w-0"><b>{__t(label)}</b> · {__t("Cap.")} {e.chapter?.n}{e.text ? <span className="block opacity-70 truncate">«{e.text}»</span> : null}</span>
                  <span className="opacity-60 shrink-0">{when(e.at)}</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {!a.last && (a.timeline || []).length === 0 && <p className="text-[13px] opacity-70">{__t("Aún no hay actividad. Empieza a leer y aquí verás tu avance, notas y dibujos.")}</p>}
    </div>
  );
}
