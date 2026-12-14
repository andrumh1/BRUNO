/* BRUNO IA · lectura interactiva en B-ook.
   BRUNO lee el capítulo en voz alta párrafo por párrafo (resaltando y siguiendo el párrafo en pantalla). El lector puede pausar
   cuando quiera y preguntar —escribiendo o con la voz—; BRUNO IA le explica con base en lo leído hasta ese punto (sin adelantar
   nada) y retoma la lectura donde iba. Opcional: «Pausas para comprobar» cada pocos párrafos («¿Todo claro?»).
   · Empieza a leer en cuanto se abre. Tocar un párrafo del libro = «lee desde aquí» y abre la charla en ese punto.
   · «Charla por voz»: BRUNO escucha mientras lee; si le hablas, pausa, te responde y sigue leyendo.
   · Guarda el párrafo donde vas (onSpot) para seguir ahí la próxima vez. */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Play, Pause, Send, Mic, X, Loader2, RotateCcw, ChevronRight, HelpCircle, AudioLines } from "lucide-react";
import { bookApi } from "@/components/book/BookUI";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t, getLanguage } from "@/contexts/LanguageContext";

const VOICE_LANG = { es: "es-ES", en: "en-US", pt: "pt-BR", gn: "es-PY", fr: "fr-FR", it: "it-IT" };
const CHECK_EVERY = 6;

export default function BrunoReadAlong({ token, chapterId, paras, pub, startAt = 0, onPara, onClose, onNext, hasNext, jump, onSpot, resumed }) {
  const synth = typeof window !== "undefined" ? window.speechSynthesis : null;
  const lang = (pub?.language || (typeof getLanguage === "function" ? getLanguage() : "es") || "es").slice(0, 2);
  const [idx, setIdx] = useState(Math.max(0, Math.min(startAt, paras.length - 1)));
  const [status, setStatus] = useState("ready"); // ready | reading | paused | check | done
  const [rate, setRate] = useState(1);
  const [checks, setChecks] = useState(true);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [talk, setTalk] = useState([]); // [{q, a}]
  const [listening, setListening] = useState(false);
  const [handsFree, setHandsFree] = useState(false); // charla por voz continua
  const recRef = useRef(null);
  const spoken = useRef(""); // lo último que BRUNO dijo en voz alta (para no «escucharse» a sí mismo)
  const idxRef = useRef(idx);
  const statusRef = useRef(status);
  const runId = useRef(0);
  const logRef = useRef(null);
  useEffect(() => { idxRef.current = idx; onPara?.(idx); onSpot?.(idx); }, [idx]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { statusRef.current = status; }, [status]);
  useEffect(() => () => { runId.current += 1; try { synth?.cancel(); } catch { /* sin voz */ } onPara?.(null); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { logRef.current?.scrollTo({ top: 1e6, behavior: "smooth" }); }, [talk, busy]);

  const say = useCallback((text, onEnd) => {
    if (!synth) { onEnd?.(); return; }
    spoken.current = text;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = VOICE_LANG[lang] || "es-ES";
    u.rate = rate;
    const v = synth.getVoices().find((x) => x.lang?.toLowerCase().startsWith(u.lang.slice(0, 2)));
    if (v) u.voice = v;
    u.onend = () => onEnd?.();
    u.onerror = () => onEnd?.();
    synth.speak(u);
  }, [synth, lang, rate]);

  const readFrom = useCallback((start) => {
    const my = ++runId.current;
    try { synth?.cancel(); } catch { /* sin voz */ }
    setStatus("reading");
    const step = (i) => {
      if (my !== runId.current) return;
      if (i >= paras.length) { setStatus("done"); say(__t("Terminamos el capítulo. ¿Te explico algo?")); return; }
      setIdx(i);
      say(paras[i], () => {
        if (my !== runId.current || statusRef.current !== "reading") return;
        const n = i + 1;
        if (checks && n < paras.length && n % CHECK_EVERY === 0) {
          setIdx(i);
          setStatus("check");
          say(__t("Hagamos una pausa. ¿Todo claro hasta aquí, o quieres que te explique algo?"));
          return;
        }
        step(n);
      });
    };
    if (!synth) { setIdx(start); setStatus("paused"); brunoToast.info(__t("Este dispositivo no tiene voz: BRUNO IA te acompaña por escrito.")); return; }
    step(start);
  }, [synth, paras, say, checks]);

  const pause = () => { runId.current += 1; try { synth?.cancel(); } catch { /* sin voz */ } setStatus("paused"); };
  const resume = () => readFrom(status === "check" ? idxRef.current + 1 : idxRef.current);

  const ask = async (question, mode, thenResume) => {
    const text = (question || "").trim() || (mode === "explain" ? __t("Explícame este párrafo") : mode === "summary" ? __t("Resumen hasta aquí") : "");
    if (!text) return;
    if (!token) { brunoToast.error(__t("Inicia sesión para preguntarle a BRUNO IA")); return; }
    runId.current += 1;
    try { synth?.cancel(); } catch { /* sin voz */ }
    if (statusRef.current === "reading") setStatus("paused");
    setBusy(true); setQ("");
    try {
      const r = await bookApi.ask(token, chapterId, { question: text, paragraph: idxRef.current, mode, lang, history: talk.slice(-6) });
      setTalk((t) => [...t, { q: text, a: r.answer }]);
      say(r.answer, thenResume ? () => { if (statusRef.current === "paused") readFrom(idxRef.current); } : undefined);
    } catch (e) {
      const d = e?.response?.data?.detail;
      brunoToast.error((typeof d === "string" ? d : d?.message) || __t("BRUNO IA no pudo responder ahora"));
    }
    setBusy(false);
  };

  const listen = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { brunoToast.info(__t("Tu navegador no permite dictar; escribe tu pregunta.")); return; }
    if (statusRef.current === "reading") pause();
    const rec = new SR();
    rec.lang = VOICE_LANG[lang] || "es-ES";
    rec.interimResults = false;
    rec.onresult = (ev) => { const t = ev.results?.[0]?.[0]?.transcript || ""; if (t) ask(t); };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    setListening(true);
    rec.start();
  };

  // Charla por voz: escucha continua mientras lee. Ignora lo que se parezca a lo que BRUNO mismo está diciendo.
  const echo = (t) => {
    const w = t.toLowerCase().normalize("NFD").replace(/[^a-z0-9ñ ]/g, "").split(/\s+/).filter((x) => x.length > 2);
    if (!w.length) return true;
    const ref = `${spoken.current} ${paras[idxRef.current] || ""}`.toLowerCase().normalize("NFD").replace(/[^a-z0-9ñ ]/g, "");
    return w.filter((x) => ref.includes(x)).length / w.length > 0.6;
  };
  useEffect(() => {
    if (!handsFree) { try { recRef.current?.stop(); } catch { /* nada */ } recRef.current = null; return undefined; }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { brunoToast.info(__t("Tu navegador no permite dictar; escribe tu pregunta.")); setHandsFree(false); return undefined; }
    let alive = true;
    const start = () => {
      if (!alive) return;
      const rec = new SR();
      rec.lang = VOICE_LANG[lang] || "es-ES";
      rec.continuous = true;
      rec.interimResults = false;
      rec.onresult = (ev) => {
        const r = ev.results[ev.results.length - 1];
        const t = (r?.[0]?.transcript || "").trim();
        if (!r?.isFinal || t.length < 3 || echo(t)) return;
        const wasReading = statusRef.current === "reading";
        ask(t, undefined, wasReading);
      };
      rec.onend = () => { if (alive) setTimeout(start, 250); };
      rec.onerror = (e) => { if (e?.error === "not-allowed") { alive = false; setHandsFree(false); brunoToast.error(__t("Permite el micrófono para hablar con BRUNO IA")); } };
      recRef.current = rec;
      try { rec.start(); } catch { /* ya iniciado */ }
    };
    start();
    return () => { alive = false; try { recRef.current?.stop(); } catch { /* nada */ } };
  }, [handsFree]); // eslint-disable-line react-hooks/exhaustive-deps

  // Al abrir: empieza a leer (desde donde quedaste o desde el párrafo tocado).
  useEffect(() => {
    const t0 = setTimeout(() => {
      if (resumed) say(__t("Seguimos donde quedaste."), () => readFrom(idxRef.current));
      else readFrom(idxRef.current);
    }, 250);
    return () => clearTimeout(t0);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Tocar un párrafo del libro: leer desde ahí
  useEffect(() => {
    if (!jump) return;
    const k = Math.max(0, Math.min(jump.k, paras.length - 1));
    setIdx(k);
    readFrom(k);
  }, [jump?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  const reading = status === "reading";
  return (
    <div className="fixed inset-x-0 bottom-0 z-[60] px-3 pb-[calc(env(safe-area-inset-bottom)+10px)]" data-testid="bruno-readalong">
      <div className="bk-sheet !p-3 max-w-[560px] mx-auto !rounded-[22px]" data-swipe-sheet="">
        <div className="flex items-center gap-2.5">
          <img src="/bruno-bubble-512.png" alt="" className={`w-10 h-10 object-contain shrink-0 ${reading ? "animate-pulse" : ""}`} draggable={false} />
          <div className="flex-1 min-w-0">
            <b className="text-[14px] block leading-tight">BRUNO IA</b>
            <span className="text-[11px] text-[#A89C8E]" data-testid="readalong-status">
              {status === "reading" ? `${__t("Leyendo")} · ${__t("párrafo")} ${idx + 1}/${paras.length}` : status === "check" ? __t("Pausa para comprobar") : status === "done" ? __t("Capítulo terminado") : status === "paused" ? `${__t("En pausa")} · ${__t("párrafo")} ${idx + 1}/${paras.length}` : __t("Lee contigo y te explica lo que no entiendas")}
            </span>
          </div>
          <button type="button" onClick={() => setRate((r) => (r >= 1.2 ? 0.8 : Math.round((r + 0.2) * 10) / 10))} className="h-8 px-2.5 rounded-full border border-white/15 text-[11px] font-bold" aria-label={__t("Velocidad")} data-testid="readalong-rate">{rate}x</button>
          {reading
            ? <button type="button" onClick={pause} className="w-11 h-11 rounded-full bg-[#FF7000] text-[#1E1B18] grid place-items-center" aria-label={__t("Pausar")} data-testid="readalong-pause"><Pause className="w-5 h-5" /></button>
            : <button type="button" onClick={status === "ready" ? () => readFrom(idx) : resume} className="w-11 h-11 rounded-full bg-[#FF7000] text-[#1E1B18] grid place-items-center" aria-label={__t("Leer")} data-testid="readalong-play"><Play className="w-5 h-5 ml-0.5" /></button>}
          <button type="button" onClick={onClose} className="bk-round" aria-label={__t("Cerrar")} data-swipe-close="" data-testid="readalong-close"><X className="w-4 h-4" /></button>
        </div>

        {talk.length === 0 && !busy && <p className="mt-2 text-[11.5px] text-[#A89C8E]" data-testid="readalong-hint">{__t("Toca cualquier párrafo para que BRUNO lea desde ahí, o háblale cuando quieras.")}</p>}
        {(talk.length > 0 || busy) && (
          <div ref={logRef} className="mt-3 max-h-[32vh] overflow-y-auto space-y-2 pr-1" data-testid="readalong-talk">
            {talk.map((m, i) => (
              <div key={i} className="space-y-1.5">
                <p className="ml-auto max-w-[85%] w-fit rounded-2xl rounded-br-md bg-[#FF7000] text-[#1E1B18] px-3 py-1.5 text-[13px]">{m.q}</p>
                <p className="max-w-[92%] w-fit rounded-2xl rounded-bl-md bg-white/10 px-3 py-2 text-[13px] leading-relaxed" data-testid="readalong-answer">{m.a}</p>
              </div>
            ))}
            {busy && <p className="w-fit rounded-2xl bg-white/10 px-3 py-2 text-[13px] inline-flex items-center gap-2"><Loader2 className="w-3.5 h-3.5 animate-spin" />{__t("BRUNO IA está pensando…")}</p>}
          </div>
        )}

        {status === "check" && (
          <div className="mt-3 flex gap-2" data-testid="readalong-check">
            <button type="button" onClick={resume} className="flex-1 h-10 rounded-full bg-white/10 text-[13px] font-semibold inline-flex items-center justify-center gap-1.5">{__t("Todo claro, sigue")}<ChevronRight className="w-4 h-4" /></button>
            <button type="button" onClick={() => ask("", "explain")} className="flex-1 h-10 rounded-full bg-[#FF7000] text-[#1E1B18] text-[13px] font-semibold inline-flex items-center justify-center gap-1.5"><HelpCircle className="w-4 h-4" />{__t("Explícame")}</button>
          </div>
        )}
        {status === "done" && hasNext && <button type="button" onClick={onNext} className="mt-3 w-full h-10 rounded-full bg-white/10 text-[13px] font-semibold" data-testid="readalong-next">{__t("Seguir con el siguiente capítulo")}</button>}

        <div className="mt-3 flex gap-1.5 overflow-x-auto no-scrollbar" data-testid="readalong-chips">
          <button type="button" onClick={() => setHandsFree((v) => !v)} className={`shrink-0 h-8 px-3 rounded-full text-[12px] inline-flex items-center gap-1 ${handsFree ? "bg-red-500 text-white" : "bg-white/10"}`} data-testid="readalong-handsfree"><AudioLines className={`w-3.5 h-3.5 ${handsFree ? "animate-pulse" : ""}`} />{handsFree ? __t("Te escucho: háblame") : __t("Charla por voz")}</button>
          <button type="button" onClick={() => ask("", "explain")} disabled={busy} className="shrink-0 h-8 px-3 rounded-full bg-white/10 text-[12px]">{__t("Explícame este párrafo")}</button>
          <button type="button" onClick={() => ask("", "summary")} disabled={busy} className="shrink-0 h-8 px-3 rounded-full bg-white/10 text-[12px]">{__t("Resumen hasta aquí")}</button>
          <button type="button" onClick={() => setQ(__t("¿Qué significa «") )} className="shrink-0 h-8 px-3 rounded-full bg-white/10 text-[12px]">{__t("¿Qué significa…?")}</button>
          <button type="button" onClick={() => readFrom(Math.max(0, idx - 1))} className="shrink-0 h-8 px-3 rounded-full bg-white/10 text-[12px] inline-flex items-center gap-1"><RotateCcw className="w-3 h-3" />{__t("Repetir")}</button>
          <button type="button" onClick={() => setChecks((v) => !v)} className={`shrink-0 h-8 px-3 rounded-full text-[12px] ${checks ? "bg-[#FF7000]/25 text-[#FFB27A]" : "bg-white/10"}`} data-testid="readalong-checks">{checks ? __t("Pausas para comprobar: sí") : __t("Pausas para comprobar: no")}</button>
        </div>

        <div className="mt-2.5 flex items-center gap-2">
          <input value={q} onChange={(e) => setQ(e.target.value.slice(0, 600))} onFocus={() => statusRef.current === "reading" && pause()} onKeyDown={(e) => e.key === "Enter" && ask(q)} placeholder={__t("Pregúntale a BRUNO sobre la lectura")} className="flex-1 h-11 rounded-full bg-black/25 border border-white/10 px-4 text-[14px] outline-none" data-testid="readalong-input" />
          <button type="button" onClick={listen} className={`w-11 h-11 rounded-full grid place-items-center ${listening ? "bg-red-500 text-white animate-pulse" : "bg-white/10"}`} aria-label={__t("Preguntar con la voz")} data-testid="readalong-mic"><Mic className="w-4 h-4" /></button>
          <button type="button" onClick={() => ask(q)} disabled={busy || !q.trim()} className="w-11 h-11 rounded-full bg-[#FF7000] text-[#1E1B18] grid place-items-center disabled:opacity-50" aria-label={__t("Preguntar")} data-testid="readalong-send">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}</button>
        </div>
      </div>
    </div>
  );
}
