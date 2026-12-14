/* Herramientas del lector B-ook:
   - ParaMenu: al tocar un párrafo → «Leer desde aquí con BRUNO IA», resaltar (colores), nota, copiar, compartir, marcador aquí.
   - FunctionsMenu: botón ⋯ con todas las funciones del libro.
   - NotesSheet: tus resaltados, notas y dibujos del capítulo (ir / borrar).
   - NoteEditor: escribir o ver una nota de un párrafo.
   - SearchSheet: buscar dentro del capítulo. */
import React, { useMemo, useState } from "react";
import { Bookmark, BookmarkCheck, Copy, Share2, StickyNote, Highlighter, PenLine, Search, MessageSquare, Sparkles, List, Type, Sun, BarChart3, Trash2, ChevronRight, ArrowUpToLine } from "lucide-react";
import { Sheet } from "@/components/book/BookUI";
import { t as __t } from "@/contexts/LanguageContext";

export const HL = { yellow: "rgba(242,194,48,.38)", orange: "rgba(255,112,0,.26)", green: "rgba(46,139,87,.24)", blue: "rgba(47,111,214,.22)", pink: "rgba(214,51,108,.22)" };

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* sin portapapeles */ }
  try {
    const ta = document.createElement("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select(); const ok = document.execCommand("copy"); ta.remove(); return ok;
  } catch { return false; }
}
export async function shareText({ title, text, url }) {
  if (navigator.share) { try { await navigator.share({ title, text, url }); return "shared"; } catch { return "cancel"; } }
  return (await copyText(`${text ? `«${text}»\n` : ""}${title || ""}${url ? `\n${url}` : ""}`)) ? "copied" : "fail";
}

export function ParaMenu({ at, onClose, onReadHere, onHighlight, onNote, onCopy, onShare, onMark, highlighted }) {
  const [colors, setColors] = useState(false);
  const top = Math.min(Math.max(at.y - 70, 64), window.innerHeight - 150);
  const Btn = ({ icon: Icon, label, onClick, testid, accent }) => (
    <button type="button" onClick={onClick} className={`flex flex-col items-center gap-1 min-w-[58px] px-1 ${accent ? "text-[#FF7000]" : ""}`} data-testid={testid}>
      <span className={`w-10 h-10 rounded-full grid place-items-center ${accent ? "bg-[#FF7000] text-[#1E1B18]" : "bg-white/10"}`}><Icon className="w-4.5 h-4.5" /></span>
      <span className="text-[10.5px] leading-tight text-center">{label}</span>
    </button>
  );
  return (
    <div className="fixed inset-0 z-[10540]" onClick={onClose} data-testid="book-para-menu-backdrop">
      <div className="absolute left-1/2 -translate-x-1/2 w-[min(94vw,440px)] rounded-[20px] bg-[#2A2622] text-[#F7F1E8] shadow-2xl p-2.5" style={{ top }} onClick={(e) => e.stopPropagation()} data-testid="book-para-menu">
        {colors ? (
          <div className="flex items-center justify-around py-1">
            {Object.entries(HL).map(([k, v]) => <button key={k} type="button" onClick={() => onHighlight(k)} aria-label={k} className="w-9 h-9 rounded-full border-2 border-white/30" style={{ background: v.replace(/[\d.]+\)$/, "0.9)") }} data-testid={`hl-${k}`} />)}
            {highlighted && <button type="button" onClick={() => onHighlight(null)} className="w-9 h-9 rounded-full bg-white/10 grid place-items-center" aria-label={__t("Quitar resaltado")} data-testid="hl-remove"><Trash2 className="w-4 h-4" /></button>}
          </div>
        ) : (
          <div className="flex items-start justify-between overflow-x-auto no-scrollbar">
            <Btn icon={Sparkles} label={__t("Leer desde aquí")} onClick={onReadHere} testid="para-read-here" accent />
            <Btn icon={Highlighter} label={__t("Resaltar")} onClick={() => setColors(true)} testid="para-highlight" />
            <Btn icon={StickyNote} label={__t("Nota")} onClick={onNote} testid="para-note" />
            <Btn icon={Copy} label={__t("Copiar")} onClick={onCopy} testid="para-copy" />
            <Btn icon={Share2} label={__t("Compartir")} onClick={onShare} testid="para-share" />
            <Btn icon={Bookmark} label={__t("Marcar aquí")} onClick={onMark} testid="para-mark" />
          </div>
        )}
      </div>
    </div>
  );
}

export function FunctionsMenu({ onClose, items }) {
  return (
    <Sheet title={__t("Funciones del libro")} onClose={onClose} testid="book-functions">
      <div className="grid grid-cols-3 gap-2 max-h-[62vh] overflow-y-auto pb-1">
        {items.filter(Boolean).map((it) => (
          <button key={it.key} type="button" onClick={() => { onClose(); it.run(); }} className={`rounded-[16px] p-3 flex flex-col items-center gap-1.5 text-center ${it.on ? "bg-[#FF7000]/20 text-[#FFB27A]" : "bg-white/[.07]"}`} data-testid={it.testid || `fn-${it.key}`}>
            <it.icon className={`w-5 h-5 ${it.accent ? "text-[#FF7000]" : ""}`} />
            <span className="text-[11.5px] leading-tight font-semibold">{it.label}</span>
            {it.hint && <small className="text-[10px] leading-tight opacity-60">{it.hint}</small>}
          </button>
        ))}
      </div>
    </Sheet>
  );
}
export const FN_ICONS = { Bookmark, BookmarkCheck, PenLine, Highlighter, StickyNote, Copy, Share2, Search, MessageSquare, Sparkles, List, Type, Sun, BarChart3, ArrowUpToLine };

const LBL = { highlight: "Resaltado", note: "Nota", drawing: "Dibujo a lápiz" };
export function NotesSheet({ notes, paras, onClose, onGo, onDelete }) {
  const [tab, setTab] = useState("all");
  const list = notes.filter((n) => tab === "all" || n.type === tab).sort((a, b) => a.para - b.para);
  return (
    <Sheet title={__t("Mis notas y resaltados")} onClose={onClose} testid="book-notes">
      <div className="flex gap-2 mb-2 overflow-x-auto no-scrollbar">
        {[["all", "Todo"], ["highlight", "Resaltados"], ["note", "Notas"], ["drawing", "Dibujos"]].map(([k, l]) => <button key={k} type="button" className={`bk-pill shrink-0 ${tab === k ? "is-on" : ""}`} onClick={() => setTab(k)}>{__t(l)}</button>)}
      </div>
      <div className="max-h-[52vh] overflow-y-auto divide-y divide-white/10">
        {list.length === 0 && <p className="py-4 text-[13px] text-[#A89C8E]">{__t("Toca un párrafo para resaltar o anotar, o usa el lápiz para escribir encima.")}</p>}
        {list.map((n) => (
          <div key={n.id} className="py-2.5 flex items-start gap-2.5" data-testid="book-note-row">
            <span className="w-2.5 self-stretch rounded-full" style={{ background: n.type === "highlight" ? (HL[n.color] || HL.yellow) : n.type === "drawing" ? "#FF7000" : "#A89C8E" }} />
            <button type="button" className="flex-1 min-w-0 text-left" onClick={() => onGo(n.para)}>
              <small className="text-[11px] text-[#A89C8E]">{__t(LBL[n.type])} · {__t("párrafo")} {n.para + 1}</small>
              <p className="text-[13px] line-clamp-2">{n.text || n.quote || (paras[n.para] || "").slice(0, 120)}</p>
            </button>
            <button type="button" className="bk-round shrink-0" onClick={() => onDelete(n)} aria-label={__t("Borrar")}><Trash2 className="w-4 h-4" /></button>
          </div>
        ))}
      </div>
    </Sheet>
  );
}

export function NoteEditor({ para, quote, existing, onClose, onSave, onDelete }) {
  const [text, setText] = useState("");
  return (
    <Sheet title={__t("Nota")} onClose={onClose} testid="book-note-editor">
      {quote && <p className="text-[12.5px] italic text-[#A89C8E] border-l-2 border-[#FF7000] pl-2 mb-2 line-clamp-3">«{quote}»</p>}
      {existing.map((n) => (
        <div key={n.id} className="flex items-start gap-2 py-2 border-b border-white/10">
          <p className="flex-1 text-[14px] whitespace-pre-wrap">{n.text}</p>
          <button type="button" className="bk-round" onClick={() => onDelete(n)} aria-label={__t("Borrar")}><Trash2 className="w-4 h-4" /></button>
        </div>
      ))}
      <textarea value={text} onChange={(e) => setText(e.target.value.slice(0, 2000))} rows={4} autoFocus placeholder={__t("Escribe tu nota sobre este párrafo")}
        className="w-full mt-2 rounded-[14px] bg-black/25 border border-white/10 p-3 text-[14px] outline-none focus:border-[#FF7000]" data-testid="book-note-input" />
      <div className="flex items-center justify-between mt-2">
        <small className="text-[11px] text-[#A89C8E]">{__t("párrafo")} {para + 1} · {text.length}/2000</small>
        <button type="button" disabled={!text.trim()} onClick={() => onSave(text.trim())} className="bk-btn !h-10 disabled:opacity-50" data-testid="book-note-save">{__t("Guardar nota")}</button>
      </div>
    </Sheet>
  );
}

export function SearchSheet({ paras, onClose, onGo }) {
  const [q, setQ] = useState("");
  const hits = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (s.length < 2) return [];
    return paras.map((p, k) => ({ k, i: p.toLowerCase().indexOf(s), p })).filter((h) => h.i >= 0).slice(0, 50);
  }, [q, paras]);
  return (
    <Sheet title={__t("Buscar en el capítulo")} onClose={onClose} testid="book-search">
      <div className="flex items-center gap-2 h-11 rounded-full bg-black/25 border border-white/10 px-4"><Search className="w-4 h-4 opacity-60" /><input value={q} onChange={(e) => setQ(e.target.value.slice(0, 80))} autoFocus placeholder={__t("Palabra o frase")} className="flex-1 bg-transparent outline-none text-[14px]" data-testid="book-search-input" /></div>
      <small className="block text-[11px] text-[#A89C8E] mt-2">{q.trim().length >= 2 ? `${hits.length} ${__t("resultados")}` : __t("Escribe al menos 2 letras")}</small>
      <div className="max-h-[48vh] overflow-y-auto divide-y divide-white/10 mt-1">
        {hits.map((h) => {
          const a = Math.max(0, h.i - 40); const len = q.trim().length;
          return (
            <button key={h.k} type="button" onClick={() => onGo(h.k)} className="w-full text-left py-2.5 flex items-start gap-2" data-testid="book-search-hit">
              <span className="flex-1 text-[13px]">{a > 0 ? "…" : ""}{h.p.slice(a, h.i)}<mark className="bg-[#FF7000] text-[#1E1B18] rounded px-0.5">{h.p.slice(h.i, h.i + len)}</mark>{h.p.slice(h.i + len, h.i + len + 60)}…</span>
              <ChevronRight className="w-4 h-4 opacity-50 mt-0.5" />
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}
