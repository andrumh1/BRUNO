/* B-ook · lector (referencia BRUNO).
   - Texto (libro, serie, revista, periódico, artículo): papel crema, capitular naranja, Aa (tamaño, papel/sepia/noche),
     índice, marcador, figuras ampliables, comentarios del capítulo y «Siguiente capítulo».
   - Páginas (manga der.→izq., cómic izq.→der.): una página por pantalla, toca o desliza, RTL/LTR, 12 / 48, zoom.
   - Vista previa del autor (?preview=1): «Volver al editor» / «Publicar capítulo».
   El progreso se guarda en la Biblioteca (seguir leyendo).
   - Tocar un párrafo: leer desde ahí con BRUNO IA, resaltar, nota, copiar, compartir, marcar. Botón ⋯ = funciones del libro
     (marcador, guardar dónde quedé, lápiz para escribir encima, notas, buscar, copiar, compartir, comentarios, pantalla
     encendida, tu actividad con este libro). */
import React, { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Bookmark, ChevronLeft, ChevronRight, List, MessageSquare, X, ZoomIn, Send, Loader2, MoreHorizontal, StickyNote } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { t as __t } from "@/contexts/LanguageContext";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { BookShell, PAPER, PAPER_COLOR, RoundBtn, Sheet, bookApi, paperStyle } from "@/components/book/BookUI";
import PageTurn from "@/components/book/PageTurn";
import ImagePageTurn from "@/components/book/ImagePageTurn";
import BrunoReadAlong from "@/components/book/BrunoReadAlong";
import PencilLayer from "@/components/book/PencilLayer";
import BookActivity from "@/components/book/BookActivity";
import { ParaMenu, FunctionsMenu, FN_ICONS, NotesSheet, NoteEditor, SearchSheet, HL, copyText, shareText } from "@/components/book/ReaderTools";

function Comments({ token, chapterId, onClose }) {
  const [list, setList] = useState(null);
  const [text, setText] = useState("");
  useEffect(() => { bookApi.comments(token, chapterId).then(setList).catch(() => setList([])); }, [chapterId, token]);
  const send = async () => {
    if (!text.trim()) return;
    if (!token) { brunoToast.error(__t("Inicia sesión para comentar")); return; }
    try { const c = await bookApi.comment(token, chapterId, text.trim()); setList([c, ...(list || [])]); setText(""); } catch { brunoToast.error(__t("No se pudo comentar")); }
  };
  return (
    <div className="fixed inset-0 z-[10550] bg-black/40 flex items-end" onClick={onClose}>
      <div className="w-full max-h-[75vh] rounded-t-[24px] bg-[#2A2622] text-[#F7F1E8] p-4 flex flex-col" onClick={(e) => e.stopPropagation()} data-swipe-sheet="" data-testid="book-comments">
        <div className="flex items-center justify-between mb-2"><b className="bk-serif text-[20px]">{__t("Comentarios del capítulo")}</b><button type="button" onClick={onClose} aria-label={__t("Cerrar")} data-swipe-close=""><X className="w-5 h-5" /></button></div>
        <div className="flex-1 overflow-y-auto space-y-3">
          {list === null && <Loader2 className="w-5 h-5 animate-spin mx-auto" />}
          {list?.length === 0 && <p className="text-[13px] text-[#A89C8E] py-4">{__t("Sé el primero en comentar.")}</p>}
          {(list || []).map((c) => <div key={c.id}><b className="text-[13px]">{c.user_name}</b><p className="text-[14px] text-[#E9DFD1]">{c.text}</p></div>)}
        </div>
        <div className="mt-3 flex items-center gap-2">
          <input value={text} onChange={(e) => setText(e.target.value.slice(0, 1000))} placeholder={__t("Escribe un comentario")} className="flex-1 h-11 rounded-full bg-black/25 border border-white/10 px-4 outline-none" onKeyDown={(e) => e.key === "Enter" && send()} />
          <button type="button" onClick={send} className="w-11 h-11 rounded-full bg-[#FF7000] text-[#1E1B18] grid place-items-center" aria-label={__t("Enviar")}><Send className="w-4 h-4" /></button>
        </div>
      </div>
    </div>
  );
}

function PagesReader({ ch, pub, rtl, setRtl, onPage, initial, onBack, saved, onBookmark, reduceMotion }) {
  const pages = ch.pages || [];
  const [i, setI] = useState(Math.min(pages.length - 1, Math.max(0, Math.floor(initial || 0))));
  const [zl, setZl] = useState(1);
  const zoom = zl > 1;
  const [ctl, setCtl] = useState(false);
  useEffect(() => { onPage(i, pages.length); }, [i]); // eslint-disable-line react-hooks/exhaustive-deps
  const next = () => setI((v) => Math.min(pages.length - 1, v + 1));
  const prev = () => setI((v) => Math.max(0, v - 1));
  // Páginas: se pasan arrastrando el dedo con pliegue real (ImagePageTurn). Manga (rtl): avanzar = arrastrar hacia la derecha.
  return (
    <div className="bk-root fixed inset-0 !min-h-0 !p-0 bg-[#1E1B18] flex flex-col z-40" data-testid="book-pages">
      <header className="flex items-center gap-3 px-4 pt-[calc(env(safe-area-inset-top)+10px)] pb-2 text-[#F7F1E8]">
        <RoundBtn onClick={onBack} label={__t("Volver")} testid="book-back"><ChevronLeft className="w-5 h-5" /></RoundBtn>
        <b className="flex-1 truncate text-[15px]">{pub.title} · {ch.title}</b>
        <RoundBtn onClick={() => setCtl(true)} label={__t("Controles del lector")} testid="book-zoom"><ZoomIn className={`w-4 h-4 ${zoom ? "text-[#FF7000]" : ""}`} /></RoundBtn>
        <RoundBtn onClick={onBookmark} label={__t("Marcador")} testid="book-mark"><Bookmark className={`w-4 h-4 ${saved ? "text-[#FF7000]" : ""}`} /></RoundBtn>
      </header>
      <div className={`flex-1 min-h-0 ${zoom ? "overflow-auto" : "overflow-hidden"}`} style={paperStyle(pub.kind)}>
        {zoom
          ? (pages[i] && <img src={pages[i]} alt={`${__t("Página")} ${i + 1}`} className="max-w-none" style={{ width: `${zl * 100}%` }} draggable={false} />)
          : <ImagePageTurn pages={pages} index={i} onIndex={setI} rtl={rtl} paper={paperStyle(pub.kind)} reduceMotion={reduceMotion} />}
      </div>
      {ctl && (
        <Sheet title={__t("Controles del lector")} onClose={() => setCtl(false)} testid="book-reader-controls">
          <div className="flex items-center justify-between py-2"><b className="text-[14px]">{__t("Sentido de lectura")}</b><span className="flex gap-2"><button type="button" className={`bk-pill ${!rtl ? "is-on" : ""}`} onClick={() => setRtl(false)}>{__t("Izq. a der.")}</button><button type="button" className={`bk-pill ${rtl ? "is-on" : ""}`} onClick={() => setRtl(true)}>{__t("Der. a izq.")}</button></span></div>
          <div className="flex items-center justify-between py-2 border-t border-white/10"><b className="text-[14px]">Zoom</b><span className="flex gap-2">{[[1, __t("Ajustar")], [1.5, "150%"], [2, "200%"]].map(([v, l]) => <button key={v} type="button" className={`bk-pill ${zl === v ? "is-on" : ""}`} onClick={() => setZl(v)} data-testid={`book-zoom-${v}`}>{l}</button>)}</span></div>
          <div className="flex items-center justify-between py-2 border-t border-white/10"><b className="text-[14px]">{__t("Ir a la página")}</b><span className="flex items-center gap-2"><input type="range" min={1} max={pages.length} value={i + 1} onChange={(e) => setI(Number(e.target.value) - 1)} className="accent-[#FF7000]" /><span className="bk-pill">{i + 1} / {pages.length}</span></span></div>
        </Sheet>
      )}
      <footer className="flex items-center justify-between px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+14px)] text-[#F7F1E8]">
        <button type="button" onClick={() => setRtl(!rtl)} className="bk-pill is-on !text-[#1E1B18]" data-testid="book-dir">{rtl ? "RTL" : "LTR"}</button>
        <span className="bk-pill" data-testid="book-pagecount">{i + 1} / {pages.length}</span>
        <span className="flex gap-3">
          <RoundBtn onClick={rtl ? next : prev} label={rtl ? __t("Siguiente") : __t("Anterior")}><ChevronLeft className="w-4 h-4" /></RoundBtn>
          <RoundBtn onClick={rtl ? prev : next} label={rtl ? __t("Anterior") : __t("Siguiente")}><ChevronRight className="w-4 h-4" /></RoundBtn>
        </span>
      </footer>
    </div>
  );
}

export default function BookReaderPage() {
  const { chapterId } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { token } = useAuth();
  const [d, setD] = useState(null);
  const [size, setSize] = useState(() => Number(localStorage.getItem("bk-size") || 18));
  const [theme, setTheme] = useState(() => localStorage.getItem("bk-theme") || "paper");
  const [aa, setAa] = useState(false);
  const [toc, setToc] = useState(false);
  const [comments, setComments] = useState(params.get("comments") === "1");
  const [figure, setFigure] = useState(params.get("figure") != null ? Number(params.get("figure")) : null);
  const [rtl, setRtl] = useState(true);
  const [marked, setMarked] = useState(false);
  const [pageMode, setPageMode] = useState(() => localStorage.getItem("bk-mode") === "page");
  const [spacing, setSpacing] = useState(() => localStorage.getItem("bk-spacing") || "comfortable");
  const [reduce, setReduce] = useState(() => localStorage.getItem("bk-reduce") === "1");
  const [navTab, setNavTab] = useState("toc");
  const [marks, setMarks] = useState(null);
  const [refs, setRefs] = useState(false);
  const [pct, setPct] = useState(0);
  const [pageInfo, setPageInfo] = useState([1, 1]);
  const [ai, setAi] = useState(null);          // BRUNO IA leyendo contigo: { start }
  const [aiPara, setAiPara] = useState(null);  // párrafo que BRUNO IA está leyendo (resaltado)
  const [aiJump, setAiJump] = useState(null);  // tocar un párrafo con BRUNO IA abierto → leer desde ahí
  const [notes, setNotes] = useState([]);      // resaltados, notas y dibujos del lector en este capítulo
  const [pencil, setPencil] = useState(false);
  const [fnMenu, setFnMenu] = useState(false);
  const [paraMenu, setParaMenu] = useState(null); // { k, x, y, quote }
  const [noteFor, setNoteFor] = useState(null);   // { k, quote }
  const [notesOpen, setNotesOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [awake, setAwake] = useState(false);
  const wakeRef = useRef(null);
  const articleRef = useRef(null);
  const spotSaved = useRef(0);
  useEffect(() => { // seguir en pantalla el párrafo que lee BRUNO IA
    if (aiPara == null) return;
    document.querySelector(`[data-para="${aiPara}"]`)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
  }, [aiPara]); // eslint-disable-line react-hooks/exhaustive-deps
  const scroller = useRef(null);
  const posRef = useRef(0);
  const preview = params.get("preview") === "1";
  useEffect(() => {
    setD(null);
    bookApi.chapter(token, chapterId).then((r) => { setD(r); setRtl(r.pub.reading_dir !== "ltr"); }).catch((e) => setD({ error: e?.response?.status === 402 ? "locked" : "missing" }));
  }, [chapterId, token]);
  useEffect(() => {
    setNotes([]); setPencil(false); setParaMenu(null);
    if (token && d?.chapter?.id && d.chapter.kind !== "pages") bookApi.notes(token, d.chapter.id).then(setNotes).catch(() => setNotes([]));
  }, [d?.chapter?.id, token]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { try { wakeRef.current?.release(); } catch { /* nada */ } }, []);
  useEffect(() => { try { localStorage.setItem("bk-size", String(size)); localStorage.setItem("bk-theme", theme); localStorage.setItem("bk-mode", pageMode ? "page" : "scroll"); localStorage.setItem("bk-spacing", spacing); localStorage.setItem("bk-reduce", reduce ? "1" : "0"); } catch { /* sin almacenamiento */ } }, [size, theme, pageMode, spacing, reduce]);
  useEffect(() => { if (toc && navTab === "marks" && marks === null && token && d?.pub) bookApi.library(token).then((l) => setMarks((l.bookmarks || []).filter((m) => m.pub_id === d.pub.id))).catch(() => setMarks([])); }, [toc, navTab]); // eslint-disable-line react-hooks/exhaustive-deps
  // guardar progreso del texto al salir o cada pocos segundos
  useEffect(() => {
    if (!d?.chapter || d.chapter.kind === "pages") return undefined;
    const iv = setInterval(() => token && !preview && bookApi.progress(token, { pub_id: d.pub.id, chapter_id: d.chapter.id, pos: posRef.current, total: 100 }), 6000);
    return () => { clearInterval(iv); if (token && !preview) bookApi.progress(token, { pub_id: d.pub.id, chapter_id: d.chapter.id, pos: posRef.current, total: 100 }); };
  }, [d?.chapter?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!d?.chapter || d.chapter.kind === "pages") return;
    const want = Number(params.get("pos") || d.progress?.pos || 0);
    if (!want) window.scrollTo(0, 0);
    requestAnimationFrame(() => { const el = document.scrollingElement; if (el && want) el.scrollTop = (want / 100) * (el.scrollHeight - el.clientHeight); });
    const on = () => { const el = document.scrollingElement; posRef.current = Math.round((el.scrollTop / Math.max(1, el.scrollHeight - el.clientHeight)) * 100); setPct(posRef.current); };
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [d?.chapter?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!d) return <BookShell><div className="py-40 grid place-items-center"><Loader2 className="w-6 h-6 animate-spin" /></div></BookShell>;
  if (d.error) return (
    <BookShell>
      <div className="px-6 pt-32 text-center space-y-4">
        <p className="bk-serif text-[24px]">{d.error === "locked" ? __t("Este capítulo es parte de la compra") : __t("Capítulo no encontrado")}</p>
        <button type="button" className="bk-btn" onClick={() => navigate(-1)}>{__t("Volver")}</button>
      </div>
    </BookShell>
  );
  const { chapter: ch, pub, next, prev } = d;
  const back = () => (preview ? navigate(`/book/edit/${pub.id}`) : location.key !== "default" ? navigate(-1) : navigate(`/book/p/${pub.id}`));
  const mark = async () => {
    if (!token) { navigate("/login"); return; }
    try { await bookApi.bookmark(token, { pub_id: pub.id, chapter_id: ch.id, pos: posRef.current }); setMarked(true); brunoToast.success(__t("Marcador guardado")); } catch { brunoToast.error(__t("No se pudo guardar el marcador")); }
  };

  if (ch.kind === "pages") return (
    <PagesReader ch={ch} pub={pub} rtl={rtl} setRtl={setRtl} reduceMotion={reduce} initial={d.progress?.pos} onBack={back} saved={marked} onBookmark={mark}
      onPage={(i, n) => { posRef.current = i; if (token && !preview) bookApi.progress(token, { pub_id: pub.id, chapter_id: ch.id, pos: i + 1, total: n }); }} />
  );

  const paras = (ch.text || "").split(/\n{2,}|\n/).map((x) => x.trim()).filter(Boolean);
  const figs = ch.figures || [];
  const paper = theme === "night" ? { "--bk-paper": "#1E1B18", "--bk-paper-ink": "#E9DFD1", backgroundColor: "#1E1B18" } : paperStyle(pub.kind, theme === "sepia" ? "aged" : undefined);
  const lh = spacing === "compact" ? 1.45 : 1.68;
  const isBook = pub.kind === "book" || pub.kind === "audiobook";
  const visiblePara = () => {
    const els = Array.from(document.querySelectorAll("[data-para]"));
    const first = els.find((el) => el.getBoundingClientRect().top >= 70);
    return first ? Number(first.dataset.para) : 0;
  };
  const savedSpot = () => {
    let v = null;
    try { const x = localStorage.getItem(`bk-ai:${ch.id}`); if (x != null) v = Number(x); } catch { /* sin almacenamiento */ }
    if (v == null && d.progress?.para != null) v = d.progress.para;
    return v != null && v > 0 && v < paras.length ? v : null;
  };
  const startAi = (at) => {
    if (pageMode) setPageMode(false); // BRUNO IA sigue el texto en desplazamiento continuo
    setPencil(false);
    if (at != null) { setAi({ start: at }); return; }
    const spot = savedSpot();
    setAi(spot != null ? { start: spot, resumed: true } : { start: visiblePara() });
  };
  // BRUNO IA (y «guardar dónde quedé») guardan el párrafo exacto para seguir ahí la próxima vez
  const saveSpot = (k, loud) => {
    try { localStorage.setItem(`bk-ai:${ch.id}`, String(k)); } catch { /* sin almacenamiento */ }
    const t = Date.now();
    if (!loud && t - spotSaved.current < 5000) return;
    spotSaved.current = t;
    const pos = paras.length ? Math.round((k / paras.length) * 100) : 0;
    posRef.current = Math.max(posRef.current, pos);
    if (token && !preview) bookApi.progress(token, { pub_id: pub.id, chapter_id: ch.id, pos: posRef.current, total: 100, para: k });
    if (loud) brunoToast.success(`${__t("Guardado dónde quedaste")} · ${__t("párrafo")} ${k + 1}`);
  };
  const goPara = (k) => {
    if (pageMode) setPageMode(false);
    setTimeout(() => {
      const el = document.querySelector(`[data-para="${k}"]`);
      if (!el) return;
      el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
      el.classList.add("bk-flash"); setTimeout(() => el.classList.remove("bk-flash"), 1600);
    }, 80);
  };
  const needLogin = () => { if (token) return false; brunoToast.error(__t("Inicia sesión para guardar tus notas")); return true; };
  const addNote = async (body) => {
    if (needLogin()) return null;
    try { const n = await bookApi.addNote(token, ch.id, body); setNotes((l) => [...l, n]); return n; } catch (e) { const m = e?.response?.data?.detail; brunoToast.error(typeof m === "string" ? m : __t("No se pudo guardar")); return null; }
  };
  const delNote = async (n) => {
    try { await bookApi.delNote(token, n.id); setNotes((l) => l.filter((x) => x.id !== n.id)); } catch { brunoToast.error(__t("No se pudo borrar")); }
  };
  const hlOf = (k) => notes.find((n) => n.type === "highlight" && n.para === k);
  const notesOf = (k) => notes.filter((n) => n.type === "note" && n.para === k);
  const onParaTap = (e) => {
    if (pencil) return;
    const el = e.target.closest?.("[data-para]");
    if (!el || e.target.closest("button,a")) return;
    const k = Number(el.dataset.para);
    if (ai) { setAiJump({ k, n: Date.now() }); return; } // BRUNO IA abierto: lee desde el párrafo tocado
    const sel = window.getSelection?.()?.toString().trim() || "";
    setParaMenu({ k, x: e.clientX, y: e.clientY, quote: sel && el.textContent.includes(sel) ? sel.slice(0, 600) : "" });
  };
  const toggleAwake = async () => {
    try {
      if (wakeRef.current) { await wakeRef.current.release(); wakeRef.current = null; setAwake(false); brunoToast.info(__t("La pantalla puede apagarse")); return; }
      wakeRef.current = await navigator.wakeLock.request("screen"); setAwake(true); brunoToast.success(__t("Pantalla siempre encendida mientras lees"));
    } catch { brunoToast.info(__t("Tu dispositivo no permite mantener la pantalla encendida")); }
  };
  const chapterUrl = () => `${window.location.origin}/book/read/${ch.id}`;
  const I = FN_ICONS;
  const fnItems = [
    { key: "mark", icon: marked ? I.BookmarkCheck : I.Bookmark, label: __t("Guardar página"), hint: __t("Marcador"), run: mark, testid: "book-mark", on: marked },
    { key: "spot", icon: I.ArrowUpToLine, label: __t("Guardar dónde quedé"), hint: __t("BRUNO IA sigue aquí"), run: () => saveSpot(aiPara ?? visiblePara(), true) },
    { key: "ai", icon: I.Sparkles, label: __t("Leer con BRUNO IA"), hint: savedSpot() != null ? __t("Seguir donde quedaste") : null, run: () => startAi(), accent: true },
    { key: "pencil", icon: I.PenLine, label: __t("Lápiz"), hint: __t("Escribe encima"), run: () => { setAi(null); setAiPara(null); setPageMode(false); setPencil(true); }, on: pencil },
    { key: "note", icon: I.StickyNote, label: __t("Escribir nota"), hint: __t("En este párrafo"), run: () => { const k = visiblePara(); setNoteFor({ k, quote: "" }); } },
    { key: "notes", icon: I.Highlighter, label: __t("Mis notas"), hint: `${notes.length}`, run: () => setNotesOpen(true) },
    { key: "search", icon: I.Search, label: __t("Buscar"), hint: __t("En el capítulo"), run: () => setSearchOpen(true) },
    { key: "copy", icon: I.Copy, label: __t("Copiar texto"), hint: __t("Selección o capítulo"), run: async () => { const sel = window.getSelection?.()?.toString().trim(); const ok = await copyText(sel || `${ch.title}\n\n${paras.join("\n\n")}`); brunoToast[ok ? "success" : "error"](ok ? (sel ? __t("Selección copiada") : __t("Capítulo copiado")) : __t("No se pudo copiar")); } },
    { key: "share", icon: I.Share2, label: __t("Compartir"), hint: __t("Capítulo"), run: async () => { const r = await shareText({ title: `${pub.title} · ${ch.title}`, url: chapterUrl() }); if (r === "copied") brunoToast.success(__t("Enlace copiado")); } },
    { key: "comments", icon: I.MessageSquare, label: __t("Comentarios"), hint: __t("Del capítulo"), run: () => setComments(true) },
    { key: "toc", icon: I.List, label: __t("Índice"), hint: __t("Y marcadores"), run: () => setToc(true) },
    { key: "aa", icon: I.Type, label: __t("Ajustes de lectura"), run: () => setAa(true) },
    { key: "awake", icon: I.Sun, label: __t("Pantalla encendida"), hint: awake ? __t("Activada") : __t("Desactivada"), run: toggleAwake, on: awake },
    { key: "activity", icon: I.BarChart3, label: __t("Tu actividad"), hint: __t("Con este libro"), run: () => setActivityOpen(true), testid: "fn-activity" },
  ];
  const body = (
    <>
      <span className="bk-kicker block" style={{ color: theme === "night" ? "#A89C8E" : "#6B5E50" }}>{pub.kind === "newspaper" ? (ch.section || __t("Noticias")) : `${__t(pub.kind === "magazine" ? "Reportaje" : "Capítulo")} ${ch.n}${isBook ? ` · ${ch.title}` : ""}`}</span>
      <h1 className="bk-h1 mt-2 pb-3 border-b" style={{ borderColor: "rgba(43,36,32,.15)" }}>{isBook ? pub.title : ch.title}</h1>
      {pub.kind === "magazine" || pub.kind === "newspaper" ? <p className="text-[11px] mt-2" style={{ color: "#7A6B5E" }}>{pub.author_name}</p> : null}
      {figs[0] && pub.kind !== "research" && <img src={figs[0].url} alt="" className="w-full rounded-[8px] my-4" />}
      <div className="mt-5" onClick={onParaTap}>{paras.map((p, k) => {
        const hl = hlOf(k); const nn = notesOf(k);
        return (
          <p key={k} data-para={k} className={`bk-para ${k === 0 ? "bk-drop" : ""} ${aiPara === k ? "bk-ai-reading" : ""}`} style={hl ? { background: HL[hl.color] || HL.yellow, boxShadow: `0 0 0 4px ${HL[hl.color] || HL.yellow}`, borderRadius: 4 } : undefined}>
            {p}
            {nn.length > 0 && <button type="button" onClick={() => setNoteFor({ k, quote: "" })} className="inline-grid place-items-center align-middle ml-1.5 w-6 h-6 rounded-full bg-[#FF7000] text-[#1E1B18]" aria-label={__t("Ver nota")} data-testid={`book-note-badge-${k}`}><StickyNote className="w-3.5 h-3.5" /></button>}
          </p>
        );
      })}</div>
      {pub.kind === "research" && figs.map((f, k) => (
        <button key={k} type="button" onClick={() => setFigure(k)} className="block w-full text-left rounded-[10px] border p-3 my-4" style={{ borderColor: "rgba(43,36,32,.15)", background: "rgba(255,255,255,.35)" }} data-testid={`book-fig-${k}`}>
          <img src={f.url} alt="" className="w-full rounded-[6px]" />
          <small className="block mt-2 text-[11px]" style={{ color: "#7A6B5E" }}>{__t("Figura")} {k + 1} · {f.caption}</small>
        </button>
      ))}
      {pub.kind === "research" && (pub.references || []).length > 0 && <button type="button" onClick={() => setRefs(true)} className="w-full flex items-center justify-between border-t py-3 mt-2 text-left" style={{ borderColor: "rgba(43,36,32,.15)" }} data-testid="book-refs"><span><b className="block text-[14px]">{__t("Referencias")}</b><small className="text-[12px]" style={{ color: "#7A6B5E" }}>{pub.references.length} {__t("entradas")}</small></span><ChevronRight className="w-4 h-4" /></button>}
      {isBook && ch.duration > 0 && <button type="button" className="mt-4 bk-btn bk-btn--ghost !h-10" onClick={() => navigate(`/book/p/${pub.id}?nova=1`)} data-testid="book-listen-inline">▷ {__t("Escuchar con NOVA")}</button>}
    </>
  );
  return (
    <BookShell className="bk-reader" >
      <div style={paper} className={pageMode ? "fixed inset-0 flex flex-col" : "min-h-screen"}>
        <header className="bk-top">
          <RoundBtn onClick={back} label={__t("Volver")} testid="book-back"><ChevronLeft className="w-5 h-5" /></RoundBtn>
          <span className="bk-top__title">{pub.kind === "book" ? "" : pub.title}</span>
          <button type="button" onClick={() => startAi()} className="h-9 pl-1 pr-3 rounded-full bg-[#FF7000] text-[#1E1B18] text-[12px] font-bold inline-flex items-center gap-1.5 shrink-0 shadow" aria-label={__t("Leer con BRUNO IA")} title={__t("Leer con BRUNO IA")} data-testid="book-ai-btn">
            <img src="/bruno-bubble-512.png" alt="" className="w-7 h-7 object-contain" draggable={false} />BRUNO IA
          </button>
          <RoundBtn onClick={() => setToc(true)} label={__t("Índice")} testid="book-toc"><List className="w-4 h-4" /></RoundBtn>
          <RoundBtn onClick={() => setAa(true)} label="Aa" testid="book-aa"><b className="text-[13px]">Aa</b></RoundBtn>
          <RoundBtn onClick={() => setFnMenu(true)} label={__t("Funciones del libro")} testid="book-more"><MoreHorizontal className="w-5 h-5" /></RoundBtn>
        </header>
        {pageMode ? (
          <div className="flex-1 min-h-0 px-6 pt-6 pb-2" style={{ color: "var(--bk-paper-ink)" }}>
            <PageTurn paper={paper} fontSize={size} lineHeight={lh} reduceMotion={reduce} startPct={posRef.current} onPage={(i, n) => { posRef.current = n > 1 ? Math.round((i / (n - 1)) * 100) : 100; setPageInfo([i + 1, n]); }}>{body}</PageTurn>
          </div>
        ) : (
          <article ref={articleRef} className="relative px-6 pt-8 pb-40 bk-read" style={{ color: "var(--bk-paper-ink)", fontSize: size, lineHeight: lh }} data-testid="book-text">
            {body}
            {token && <PencilLayer rootRef={articleRef} active={pencil} drawings={notes.filter((n) => n.type === "drawing")}
              onSave={async (groups) => { for (const g of groups) await addNote({ type: "drawing", para: g.para, strokes: g.strokes }); brunoToast.success(__t("Notas a mano guardadas")); setPencil(false); }}
              onDelete={delNote} onExit={() => setPencil(false)} />}
          </article>
        )}
        <div className={`${ai || pencil ? "hidden" : ""} ${pageMode ? "" : "fixed inset-x-0 bottom-0"} z-30 px-4 pb-[calc(env(safe-area-inset-bottom)+14px)] pt-3 max-w-[560px] w-full mx-auto`} style={{ background: pageMode ? "transparent" : "linear-gradient(180deg, transparent, var(--bk-paper) 35%)" }}>
          {preview ? (
            <div className="flex gap-3">
              <button type="button" className="bk-btn bk-btn--ghost flex-1" onClick={back} data-testid="book-back-editor">{__t("Volver al editor")}</button>
              <button type="button" className="bk-btn flex-1" onClick={async () => { try { await bookApi.updateChapter(token, ch.id, { title: ch.title, kind: ch.kind, text: ch.text, pages: ch.pages, audio_url: ch.audio_url, duration: ch.duration, figures: ch.figures, section: ch.section, published: true }); navigate(`/book/published/${pub.id}?chapter=${encodeURIComponent(ch.title)}`, { replace: true }); } catch (e) { brunoToast.error(e?.response?.data?.detail || __t("No se pudo publicar")); } }} data-testid="book-publish-chapter">{__t("Publicar capítulo")}</button>
            </div>
          ) : isBook || pageMode ? (
            <div className="flex items-center justify-between text-[12px]" style={{ color: theme === "night" ? "#A89C8E" : "#6B5E50" }} data-testid="book-bottombar">
              <RoundBtn onClick={() => prev && navigate(`/book/read/${prev.id}`, { replace: true })} label={__t("Capítulo anterior")}><ChevronLeft className="w-4 h-4" /></RoundBtn>
              {pageMode ? <span className="bk-pill is-on !text-[#1E1B18]">{__t("Pasar página")}</span> : <span>{__t("Cap.")} {ch.n}</span>}
              <span>{pageMode ? `${pageInfo[0]} / ${pageInfo[1]}` : `${pct}%`}</span>
              <RoundBtn onClick={() => next && navigate(`/book/read/${next.id}`, { replace: true })} label={__t("Capítulo siguiente")} testid="book-next"><ChevronRight className="w-4 h-4" /></RoundBtn>
            </div>
          ) : (
            <div className="flex gap-3">
              <button type="button" className="bk-btn bk-btn--ghost flex-1" onClick={() => navigate(`/book/comments/${ch.id}`)} data-testid="book-open-comments"><MessageSquare className="w-4 h-4" />{__t("Comentarios")}</button>
              <button type="button" className="bk-btn flex-1" disabled={!next} onClick={() => next && navigate(`/book/read/${next.id}`, { replace: true })} data-testid="book-next">{next ? __t("Siguiente capítulo") : __t("Fin")}</button>
            </div>
          )}
        </div>
      </div>
      {aa && (
        <Sheet title={__t("Ajustes de lectura")} onClose={() => setAa(false)} testid="book-aa-panel">
          <div className="flex gap-2 mb-3"><button type="button" className={`bk-pill ${!pageMode ? "is-on" : ""}`} onClick={() => setPageMode(false)} data-testid="book-mode-scroll">{__t("Desplazamiento continuo")}</button><button type="button" className={`bk-pill ${pageMode ? "is-on" : ""}`} onClick={() => setPageMode(true)} data-testid="book-mode-page">{__t("Pasar página")}</button></div>
          <div className="flex items-center justify-between border-t border-white/10 py-3"><b className="text-[14px]">{__t("Tamaño del texto")}</b><span className="flex gap-2"><button type="button" className="bk-round" onClick={() => setSize((v) => Math.max(14, v - 1))}>A-</button><button type="button" className="bk-round" onClick={() => setSize((v) => Math.min(28, v + 1))}>A+</button></span></div>
          <div className="flex items-center justify-between border-t border-white/10 py-3"><b className="text-[14px]">{__t("Interlineado")}</b><span className="flex gap-2">{[["compact", "Compacto"], ["comfortable", "Cómodo"]].map(([k, l]) => <button key={k} type="button" className={`bk-pill ${spacing === k ? "is-on" : ""}`} onClick={() => setSpacing(k)}>{__t(l)}</button>)}</span></div>
          <div className="flex items-center justify-between border-t border-white/10 py-3"><b className="text-[14px]">{__t("Papel")}</b><span className="flex gap-2">{[["paper", PAPER_COLOR[PAPER[pub.kind] || "cream"]], ["sepia", "#DEC195"], ["night", "#1E1B18"]].map(([k, c]) => <button key={k} type="button" onClick={() => setTheme(k)} className={`w-8 h-8 rounded-full border-2 ${theme === k ? "border-[#FF7000]" : "border-white/20"}`} style={{ background: c }} aria-label={k} />)}</span></div>
          <div className="flex items-center justify-between border-t border-white/10 py-3"><span><b className="block text-[14px]">{__t("Menos movimiento")}</b><small className="text-[12px] text-[#A89C8E]">{__t("Cambio de página instantáneo")}</small></span><button type="button" className={`bk-pill ${reduce ? "is-on" : ""}`} onClick={() => setReduce(!reduce)}>{reduce ? "On" : "Off"}</button></div>
        </Sheet>
      )}
      {toc && (
        <Sheet title={__t("Navegación")} onClose={() => setToc(false)} testid="book-nav">
          <div className="flex gap-2 mb-2"><button type="button" className={`bk-pill ${navTab === "toc" ? "is-on" : ""}`} onClick={() => setNavTab("toc")}>{__t("Contenido")}</button><button type="button" className={`bk-pill ${navTab === "marks" ? "is-on" : ""}`} onClick={() => setNavTab("marks")} data-testid="book-nav-marks">{__t("Marcadores")}</button></div>
          <div className="max-h-[50vh] overflow-y-auto">
            {navTab === "toc" && (d.toc || []).map((c) => <button key={c.id} type="button" onClick={() => { setToc(false); navigate(`/book/read/${c.id}`, { replace: true }); }} className={`w-full flex items-center justify-between text-left py-3 border-b border-white/10 ${c.id === ch.id ? "text-[#FF7000]" : ""}`}><span>{c.n} · {c.title}</span><ChevronRight className="w-4 h-4" /></button>)}
            {navTab === "marks" && (marks === null ? <Loader2 className="w-5 h-5 animate-spin mx-auto my-4" /> : marks.length === 0 ? <p className="py-4 text-[13px] text-[#A89C8E]">{__t("Sin marcadores en esta obra.")}</p> : marks.map((m) => <button key={m.id} type="button" onClick={() => { setToc(false); navigate(`/book/read/${m.chapter_id}?pos=${m.pos}`, { replace: true }); }} className="w-full flex items-center justify-between text-left py-3 border-b border-white/10"><span><b className="block text-[14px]">{m.chapter?.title || __t("Marcador")}</b><small className="text-[12px] text-[#A89C8E]">{m.pos}%{m.note ? ` · ${m.note}` : ""}</small></span><Bookmark className="w-4 h-4" /></button>))}
          </div>
        </Sheet>
      )}
      {figure != null && figs[figure] && (
        <div className="fixed inset-0 z-[70] flex flex-col" style={paperStyle("research")} data-testid="book-figure-zoom">
          <header className="bk-top !bg-transparent" style={{ color: "#2B2420" }}>
            <RoundBtn onClick={() => setFigure(null)} label={__t("Volver")}><ChevronLeft className="w-5 h-5" /></RoundBtn>
            <span className="bk-top__title">{__t("Figura")} {figure + 1} {__t("de")} {figs.length}</span>
            <RoundBtn onClick={() => setFigure(null)} label={__t("Cerrar")}><X className="w-4 h-4" /></RoundBtn>
          </header>
          <div className="flex-1 overflow-auto p-4" style={{ touchAction: "pinch-zoom", color: "#2B2420" }}>
            <div className="rounded-[10px] border p-3 bg-white/40 mt-[12vh]" style={{ borderColor: "rgba(43,36,32,.15)" }}><img src={figs[figure].url} alt="" className="w-full" /></div>
            <b className="block bk-serif text-[22px] mt-4">{figs[figure].caption}</b>
          </div>
          <footer className="flex items-center justify-between px-5 pb-[calc(env(safe-area-inset-bottom)+14px)]" style={{ color: "#7A6B5E" }}>
            <RoundBtn onClick={() => setFigure(Math.max(0, figure - 1))} label={__t("Anterior")}><ChevronLeft className="w-4 h-4" /></RoundBtn>
            <span className="text-[12px]">100% · {__t("Pellizca para acercar")}</span>
            <RoundBtn onClick={() => setFigure(Math.min(figs.length - 1, figure + 1))} label={__t("Siguiente")}><ChevronRight className="w-4 h-4" /></RoundBtn>
          </footer>
        </div>
      )}
      {refs && (
        <div className="fixed inset-0 z-[70] overflow-y-auto" style={paperStyle("research")} data-testid="book-refs-page">
          <header className="bk-top !bg-transparent" style={{ color: "#2B2420" }}><RoundBtn onClick={() => setRefs(false)} label={__t("Volver")}><ChevronLeft className="w-5 h-5" /></RoundBtn><span className="bk-top__title">{__t("Referencias")}</span><RoundBtn onClick={() => setRefs(false)} label={__t("Cerrar")}><X className="w-4 h-4" /></RoundBtn></header>
          <div className="px-6 pb-10" style={{ color: "#2B2420" }}>
            <h1 className="bk-h1">{__t("Referencias")}</h1>
            <p className="text-[12px]" style={{ color: "#7A6B5E" }}>{(pub.references || []).length} {__t("entradas")} · {__t("Investigación original")}</p>
            {(pub.references || []).map((r, i) => <p key={i} className="py-3 border-b text-[13px]" style={{ borderColor: "rgba(43,36,32,.12)" }}>{r}</p>)}
            <div className="mt-4 rounded-[10px] border p-3" style={{ borderColor: "rgba(43,36,32,.15)" }}><span className="bk-kicker" style={{ color: "#7A6B5E" }}>DOI</span><p className="text-[13px]">{pub.doi || __t("Se muestra cuando el autor lo agrega")}</p></div>
          </div>
        </div>
      )}
      {comments && <Comments token={token} chapterId={ch.id} onClose={() => setComments(false)} />}
      {paraMenu && (
        <ParaMenu at={paraMenu} highlighted={!!hlOf(paraMenu.k)} onClose={() => setParaMenu(null)}
          onReadHere={() => { const k = paraMenu.k; setParaMenu(null); startAi(k); }}
          onHighlight={async (color) => { const k = paraMenu.k; const old = hlOf(k); setParaMenu(null); if (old) await delNote(old); if (color) await addNote({ type: "highlight", para: k, color, quote: paraMenu.quote || paras[k].slice(0, 600) }); }}
          onNote={() => { setNoteFor({ k: paraMenu.k, quote: paraMenu.quote || paras[paraMenu.k] }); setParaMenu(null); }}
          onCopy={async () => { const ok = await copyText(paraMenu.quote || paras[paraMenu.k]); setParaMenu(null); brunoToast[ok ? "success" : "error"](ok ? __t("Texto copiado") : __t("No se pudo copiar")); }}
          onShare={async () => { const t = paraMenu.quote || paras[paraMenu.k]; setParaMenu(null); const r = await shareText({ title: `${pub.title} · ${pub.author_name || ""}`, text: t.slice(0, 400), url: chapterUrl() }); if (r === "copied") brunoToast.success(__t("Cita copiada")); }}
          onMark={async () => { const k = paraMenu.k; setParaMenu(null); if (!token) { navigate("/login"); return; } try { await bookApi.bookmark(token, { pub_id: pub.id, chapter_id: ch.id, pos: paras.length ? Math.round((k / paras.length) * 100) : 0, note: paras[k].slice(0, 80) }); setMarked(true); saveSpot(k, false); brunoToast.success(__t("Marcador guardado")); } catch { brunoToast.error(__t("No se pudo guardar el marcador")); } }} />
      )}
      {fnMenu && <FunctionsMenu items={fnItems} onClose={() => setFnMenu(false)} />}
      {notesOpen && <NotesSheet notes={notes} paras={paras} onClose={() => setNotesOpen(false)} onGo={(k) => { setNotesOpen(false); goPara(k); }} onDelete={delNote} />}
      {noteFor && <NoteEditor para={noteFor.k} quote={noteFor.quote} existing={notesOf(noteFor.k)} onClose={() => setNoteFor(null)} onDelete={delNote}
        onSave={async (text) => { const n = await addNote({ type: "note", para: noteFor.k, text, quote: (noteFor.quote || "").slice(0, 600) }); if (n) { brunoToast.success(__t("Nota guardada")); setNoteFor(null); } }} />}
      {searchOpen && <SearchSheet paras={paras} onClose={() => setSearchOpen(false)} onGo={(k) => { setSearchOpen(false); goPara(k); }} />}
      {activityOpen && (
        <Sheet title={__t("Tu actividad con este libro")} onClose={() => setActivityOpen(false)} testid="book-activity-sheet">
          <div className="max-h-[66vh] overflow-y-auto pr-1"><BookActivity token={token} pub={pub} onContinue={(last) => { setActivityOpen(false); if (last.chapter.id === ch.id) { if (last.para != null) goPara(last.para); } else navigate(`/book/read/${last.chapter.id}`); }} /></div>
        </Sheet>
      )}
      {ai && paras.length > 0 && (
        <BrunoReadAlong key={ch.id} token={token} chapterId={ch.id} paras={paras} pub={pub} startAt={ai.start} resumed={!!ai.resumed} jump={aiJump} onSpot={(k) => saveSpot(k)} onPara={setAiPara}
          onClose={() => { setAi(null); setAiPara(null); }} hasNext={!!next} onNext={() => { setAi(null); setAiPara(null); navigate(`/book/read/${next.id}`, { replace: true }); }} />
      )}
      {prev && <span className="sr-only">{prev.title}</span>}
    </BookShell>
  );
}
