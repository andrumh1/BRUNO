/* NOVA · reproductor de audiolibros de B-ook (referencia BRUNO): portada, título serif, «Narrado por NOVA»,
   selector de capítulo, onda, tiempo, velocidad, anterior/siguiente, reproducir y saltar 15 s.
   Si el capítulo trae audio del autor se reproduce ese archivo; si no, NOVA lee el texto con la voz del
   dispositivo (síntesis de voz del sistema), en el idioma de la obra. El progreso se guarda en la Biblioteca. */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";
import { Sheet, bookApi, fmtTime } from "./BookUI";

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];

export default function NovaPlayer({ pub, chapters, token, onLocked }) {
  const [idx, setIdx] = useState(() => Math.max(0, chapters.findIndex((c) => c.progress && !c.progress.done)));
  const [ch, setCh] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [t, setT] = useState(0);
  const [dur, setDur] = useState(0);
  const [speed, setSpeed] = useState(1.25);
  const [skip, setSkip] = useState(15);
  const [sheet, setSheet] = useState(null);
  const audio = useRef(null);
  const tts = useRef({ words: [], start: 0, offset: 0, timer: 0 });
  const meta = chapters[idx];
  useEffect(() => {
    if (!meta) return;
    if (meta.locked) { onLocked?.(); return; }
    stop();
    bookApi.chapter(token, meta.id).then((r) => {
      setCh(r.chapter);
      const startAt = r.progress?.pos || 0;
      if (r.chapter.audio_url) { setDur(r.chapter.duration || 0); setT(startAt); }
      else {
        const words = (r.chapter.text || "").split(/\s+/).filter(Boolean);
        tts.current.words = words;
        setDur(r.chapter.duration || Math.round(words.length / 2.6)); // ~156 palabras por minuto a velocidad 1×
        setT(startAt);
      }
    }).catch(() => onLocked?.());
    return stop;
  }, [meta?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  function stop() {
    audio.current?.pause();
    try { window.speechSynthesis?.cancel(); } catch { /* sin voz */ }
    clearInterval(tts.current.timer);
    setPlaying(false);
  }
  const save = (pos) => { if (token && meta && !meta.locked) bookApi.progress(token, { pub_id: pub.id, chapter_id: meta.id, pos, total: dur, mode: "listen" }); };
  function speakFrom(sec) {
    const synth = window.speechSynthesis;
    if (!synth) return;
    synth.cancel();
    const words = tts.current.words;
    const from = Math.min(words.length, Math.floor(sec * 2.6));
    const u = new SpeechSynthesisUtterance(words.slice(from).join(" "));
    u.lang = pub.language || document.documentElement.lang || "es";
    u.rate = speed;
    u.onend = () => { setPlaying(false); clearInterval(tts.current.timer); save(dur); };
    synth.speak(u);
    tts.current.start = Date.now();
    tts.current.offset = sec;
    clearInterval(tts.current.timer);
    tts.current.timer = setInterval(() => setT(Math.min(dur, tts.current.offset + ((Date.now() - tts.current.start) / 1000) * speed)), 250);
  }
  const toggle = () => {
    if (!ch) return;
    if (playing) { stop(); save(t); return; }
    setPlaying(true);
    if (ch.audio_url) { const a = audio.current; a.currentTime = t; a.playbackRate = speed; a.play().catch(() => setPlaying(false)); }
    else speakFrom(t);
  };
  const seek = (s) => {
    const n = Math.max(0, Math.min(dur, s));
    setT(n);
    if (ch?.audio_url && audio.current) audio.current.currentTime = n;
    else if (playing) speakFrom(n);
  };
  useEffect(() => { if (audio.current) audio.current.playbackRate = speed; if (playing && !ch?.audio_url) speakFrom(t); }, [speed]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { stop(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const bars = useMemo(() => Array.from({ length: 46 }, (_, i) => 8 + Math.abs(Math.sin(i * 1.7) * 26 + Math.sin(i * 0.6) * 10)), []);
  const pct = dur ? t / dur : 0;

  return (
    <div className="px-5 pb-8 flex flex-col items-center text-center" data-testid="nova-player">
      <div className="w-[56%] max-w-[240px] mt-2 rounded-[4px] overflow-hidden shadow-[0_24px_50px_-20px_rgba(0,0,0,.9)] border border-white/10 aspect-[3/4] bg-[#3A332D]">
        {pub.cover_url && <img src={pub.cover_url} alt="" className="w-full h-full object-cover" />}
      </div>
      <h1 className="bk-h1 mt-5">{pub.title}</h1>
      <p className="text-[12px] text-[var(--bk-ink2)] mt-1">{pub.author_name} · {__t("Narrado por")} NOVA</p>
      <span className="mt-2 rounded-full border border-[var(--bk-line)] px-3 py-1 text-[11px]">NOVA</span>
      <div className="w-full mt-5 text-left">
        <span className="text-[12px] text-[var(--bk-ink2)]">{__t("Capítulo")}</span>
        <button type="button" onClick={() => setSheet("chapters")} className="mt-1 w-full h-11 rounded-xl bg-[var(--bk-card)] border border-[var(--bk-line)] px-3 text-[14px] flex items-center justify-between" data-testid="nova-chapter">
          <span className="truncate">{meta ? `${__t("Capítulo")} ${meta.n} · ${meta.title}` : ""}</span><span aria-hidden>⌄</span>
        </button>
      </div>
      <button type="button" className="bk-wave w-full mt-3" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); seek(((e.clientX - r.left) / r.width) * dur); }} aria-label={__t("Buscar en el capítulo")}>
        {bars.map((h, i) => <i key={i} className={i / bars.length <= pct ? "is-on" : ""} style={{ height: h }} />)}
      </button>
      <div className="w-full flex items-center gap-3 text-[12px] text-[var(--bk-ink2)]">
        <span>{fmtTime(t)}</span>
        <input type="range" min={0} max={dur || 1} value={t} onChange={(e) => seek(Number(e.target.value))} className="flex-1 accent-[#FF7000]" aria-label={__t("Progreso")} />
        <span>{fmtTime(dur)}</span>
      </div>
      <div className="w-full mt-4 flex items-center justify-between">
        <button type="button" className="bk-pill" onClick={() => setSheet("speed")} data-testid="nova-speed">{speed}×</button>
        <button type="button" className="bk-round" onClick={() => setIdx(Math.max(0, idx - 1))} aria-label={__t("Capítulo anterior")}><ChevronLeft className="w-4 h-4" /></button>
        <button type="button" onClick={toggle} className="w-[70px] h-[70px] rounded-full bg-[var(--bk-orange)] text-[#1E1B18] grid place-items-center shadow-[0_14px_30px_-12px_rgba(255,112,0,.8)]" aria-label={playing ? __t("Pausar") : __t("Reproducir")} data-testid="nova-play">
          {playing ? <Pause className="w-7 h-7" fill="currentColor" /> : <Play className="w-7 h-7 ml-1" fill="currentColor" />}
        </button>
        <button type="button" className="bk-round" onClick={() => setIdx(Math.min(chapters.length - 1, idx + 1))} aria-label={__t("Capítulo siguiente")}><ChevronRight className="w-4 h-4" /></button>
        <button type="button" className="bk-pill" onClick={() => seek(t + skip)} data-testid="nova-skip">{skip} s</button>
      </div>
      {sheet === "chapters" && (
        <Sheet title={__t("Capítulos de audio")} onClose={() => setSheet(null)} testid="nova-chapters">
          {chapters.map((c, i) => (
            <button key={c.id} type="button" onClick={() => { setIdx(i); setSheet(null); }} className="w-full flex items-center justify-between border-b border-white/10 py-3 text-left">
              <span><b className="block text-[14px]">{c.n} · {c.title}{c.locked ? " 🔒" : ""}</b><small className="text-[12px] text-[#A89C8E]">{i === idx ? `${fmtTime(t)} / ${fmtTime(dur)}` : c.duration ? fmtTime(c.duration) : ""}</small></span>
              <span className="bk-round">▷</span>
            </button>
          ))}
        </Sheet>
      )}
      {sheet === "speed" && (
        <Sheet title={__t("Velocidad")} onClose={() => setSheet(null)} testid="nova-speed-sheet">
          <div className="flex flex-wrap gap-2">{SPEEDS.map((v) => <button key={v} type="button" className={`bk-pill ${speed === v ? "is-on" : ""}`} onClick={() => setSpeed(v)}>{v}×</button>)}</div>
          <div className="flex items-center justify-between border-t border-white/10 mt-4 pt-3"><b className="text-[14px]">{__t("Intervalo de salto")}</b><span className="flex gap-2">{[15, 30].map((v) => <button key={v} type="button" className={`bk-pill ${skip === v ? "is-on" : ""}`} onClick={() => setSkip(v)}>{v} s</button>)}</span></div>
        </Sheet>
      )}
      {ch?.audio_url && <audio ref={audio} src={ch.audio_url} preload="metadata" onLoadedMetadata={(e) => setDur(e.currentTarget.duration || dur)} onTimeUpdate={(e) => setT(e.currentTarget.currentTime)} onPause={() => save(audio.current?.currentTime || t)} onEnded={() => { setPlaying(false); save(dur); }} />}
      {!ch?.audio_url && !window.speechSynthesis && <p className="mt-4 text-[12px] text-[var(--bk-ink2)]">{__t("Este dispositivo no tiene voz para NOVA; puedes leer el capítulo.")}</p>}
    </div>
  );
}
