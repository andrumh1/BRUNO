/* B-ook · piezas compartidas (referencia BRUNO): fondo grafito cálido, títulos en serif, naranja de acento,
   barra interna Descubrir · Biblioteca · Publicar, portadas, píldoras y botones redondos de vidrio. */
import React from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { ChevronLeft, BookOpen, Library, PenLine } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";
import "./book.css";

// Tipografía serif de la referencia (Playfair Display + Source Serif). Se carga aparte: si no hay internet,
// el texto usa Georgia y la página no falla.
if (typeof document !== "undefined" && !document.getElementById("bk-fonts")) {
  const l = document.createElement("link");
  l.id = "bk-fonts";
  l.rel = "stylesheet";
  l.href = "https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,600;0,700;1,600&family=Source+Serif+4:opsz,wght@8..60,400;8..60,500&display=swap";
  document.head.appendChild(l);
}

export const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
export const auth = (token) => (token ? { headers: { Authorization: `Bearer ${token}` } } : {});
export const bookApi = {
  discover: (token, params) => axios.get(`${API}/book/discover`, { ...auth(token), params }).then((r) => r.data),
  pub: (token, id) => axios.get(`${API}/book/pubs/${id}`, auth(token)).then((r) => r.data),
  chapter: (token, id) => axios.get(`${API}/book/chapters/${id}`, auth(token)).then((r) => r.data),
  library: (token) => axios.get(`${API}/book/library`, auth(token)).then((r) => r.data),
  mine: (token) => axios.get(`${API}/book/mine`, auth(token)).then((r) => r.data),
  progress: (token, body) => axios.put(`${API}/book/progress`, body, auth(token)).catch(() => {}),
  notes: (token, chapterId) => axios.get(`${API}/book/chapters/${chapterId}/notes`, auth(token)).then((r) => r.data.items || []),
  addNote: (token, chapterId, body) => axios.post(`${API}/book/chapters/${chapterId}/notes`, body, auth(token)).then((r) => r.data),
  delNote: (token, id) => axios.delete(`${API}/book/notes/${id}`, auth(token)).then((r) => r.data),
  activity: (token, pubId) => axios.get(`${API}/book/pubs/${pubId}/activity`, auth(token)).then((r) => r.data),
  ask: (token, chapterId, body) => axios.post(`${API}/book/chapters/${chapterId}/ask`, body, auth(token)).then((r) => r.data),
  save: (token, id, on) => (on ? axios.post(`${API}/book/saved/${id}`, {}, auth(token)) : axios.delete(`${API}/book/saved/${id}`, auth(token))),
  follow: (token, id, on) => (on ? axios.post(`${API}/book/follow/${id}`, {}, auth(token)) : axios.delete(`${API}/book/follow/${id}`, auth(token))),
  bookmark: (token, body) => axios.post(`${API}/book/bookmarks`, body, auth(token)).then((r) => r.data),
  comments: (token, id) => axios.get(`${API}/book/chapters/${id}/comments`, auth(token)).then((r) => r.data.comments || []),
  comment: (token, id, text) => axios.post(`${API}/book/chapters/${id}/comments`, { text }, auth(token)).then((r) => r.data),
  checkout: (token, id) => axios.post(`${API}/book/checkout/${id}`, {}, auth(token)).then((r) => r.data),
  createPub: (token, body) => axios.post(`${API}/book/pubs`, body, auth(token)).then((r) => r.data),
  updatePub: (token, id, body) => axios.put(`${API}/book/pubs/${id}`, body, auth(token)).then((r) => r.data),
  publish: (token, id) => axios.post(`${API}/book/pubs/${id}/publish`, {}, auth(token)).then((r) => r.data),
  addChapter: (token, id, body) => axios.post(`${API}/book/pubs/${id}/chapters`, body, auth(token)).then((r) => r.data),
  updateChapter: (token, id, body) => axios.put(`${API}/book/chapters/${id}`, body, auth(token)).then((r) => r.data),
  reviews: (token, id) => axios.get(`${API}/book/pubs/${id}/reviews`, auth(token)).then((r) => r.data),
  review: (token, id, body) => axios.post(`${API}/book/pubs/${id}/reviews`, body, auth(token)).then((r) => r.data),
  reply: (token, chapterId, parent_id, text) => axios.post(`${API}/book/chapters/${chapterId}/comments`, { text, parent_id }, auth(token)).then((r) => r.data),
  report: (token, commentId, body) => axios.post(`${API}/book/comments/${commentId}/report`, body, auth(token)).then((r) => r.data),
  moderation: (token, status) => axios.get(`${API}/book/moderation`, { ...auth(token), params: { status } }).then((r) => r.data.reports || []),
  moderate: (token, id, action) => axios.post(`${API}/book/reports/${id}`, { action }, auth(token)).then((r) => r.data),
  updates: (token) => axios.get(`${API}/book/updates`, auth(token)).then((r) => r.data),
  notify: (token, id, on) => axios.put(`${API}/book/follow/${id}/notify`, { on }, auth(token)).then((r) => r.data),
  earnings: (token) => axios.get(`${API}/book/earnings`, auth(token)).then((r) => r.data),
  uploadImage: async (token, file) => { const fd = new FormData(); fd.append("file", file); const r = await axios.post(`${API}/upload/image`, fd, { headers: { ...auth(token).headers, "Content-Type": "multipart/form-data" } }); return r.data.url; },
};

export const KIND_LABEL = {
  book: "Libro", serial: "Novela por capítulos", magazine: "Revista", newspaper: "Periódico", research: "Investigación",
  manga: "Manga", comic: "Cómic", audiobook: "Audiolibro",
};
export const FILTERS = [["all", "Todo"], ["book", "Libros"], ["magazine", "Revistas"], ["manga", "Manga"], ["serial", "Series"], ["comic", "Cómics"], ["newspaper", "Periódicos"], ["research", "Investigación"], ["audiobook", "Audiolibros"]];
export const price = (p) => (p?.is_free || !p?.price_usd ? __t("Gratis") : `$${Number(p.price_usd).toFixed(2)}`);
export const fmtTime = (s) => { s = Math.max(0, Math.round(s || 0)); return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; };

export function BookShell({ children, className = "", light = false }) {
  return <div className={`bk-root ${light ? "bk-light" : ""} ${className}`}>{children}</div>;
}

export function RoundBtn({ children, onClick, label, testid, className = "" }) {
  return <button type="button" onClick={onClick} aria-label={label} title={label} data-testid={testid} className={`bk-round ${className}`}>{children}</button>;
}

export function TopBar({ title, right, onBack, className = "" }) {
  const navigate = useNavigate();
  return (
    <header className={`bk-top ${className}`}>
      <RoundBtn onClick={onBack || (() => navigate(-1))} label={__t("Volver")} testid="book-back"><ChevronLeft className="w-5 h-5" /></RoundBtn>
      <span className="bk-top__title">{title}</span>
      <span className="flex items-center gap-2">{right}</span>
    </header>
  );
}

export function Pill({ on, children, onClick, testid }) {
  return <button type="button" onClick={onClick} data-testid={testid} className={`bk-pill ${on ? "is-on" : ""}`}>{children}</button>;
}

export function Cover({ pub, className = "", onClick }) {
  const inner = pub?.cover_url
    ? <img src={pub.cover_url} alt="" className="w-full h-full object-cover" loading="lazy" />
    : <span className="bk-cover__fallback"><b>{pub?.title}</b><small>{pub?.author_name}</small></span>;
  return onClick ? <button type="button" onClick={onClick} className={`bk-cover ${className}`}>{inner}</button> : <span className={`bk-cover ${className}`}>{inner}</span>;
}

/* papel por tipo de publicación (paquete BRUNO · B-ook, versión Mobile) */
export const PAPER = { book: "cream", serial: "cream", audiobook: "cream", research: "matte", magazine: "satin", newspaper: "news", comic: "ink", manga: "ink", special: "aged" };
export const PAPER_COLOR = { cream: "#F6ECD8", matte: "#F9F9F6", satin: "#F8F5EF", news: "#E1DACB", ink: "#F3F1EB", aged: "#DEC195" };
export const paperStyle = (kind, override) => {
  const k = override || PAPER[kind] || "cream";
  return { "--bk-paper": PAPER_COLOR[k], backgroundColor: PAPER_COLOR[k], backgroundImage: `url(${process.env.PUBLIC_URL || ""}/book/papers/${k}.webp)`, backgroundSize: "480px auto", backgroundRepeat: "repeat" };
};

/* hoja inferior de vidrio humo (ajustes, índice, capítulos, velocidad…) */
export function Sheet({ title, onClose, children, testid }) {
  return (
    <div className="fixed inset-0 z-[10550] flex items-end bg-black/30" onClick={onClose}>
      <div className="bk-sheet w-full max-w-[560px] mx-auto" onClick={(e) => e.stopPropagation()} data-swipe-sheet="" data-testid={testid}>
        <div className="flex items-center justify-between mb-3"><b className="bk-serif text-[22px]">{title}</b><button type="button" className="bk-round" onClick={onClose} aria-label={__t("Cerrar")} data-swipe-close="">✕</button></div>
        {children}
      </div>
    </div>
  );
}

/* estado centrado: vacío, error, confirmación */
export function StateCard({ icon, tone = "ok", title, text, actions }) {
  return (
    <div className="px-6 pt-[18vh] text-center flex flex-col items-center" data-testid="book-state">
      <span className={`w-14 h-14 rounded-full grid place-items-center text-[22px] mb-4 ${tone === "ok" ? "bg-[#33402F] text-[#CFE3C6]" : "bg-[#4A2A1A] text-[#FF8A3D]"}`}>{icon || (tone === "ok" ? "✓" : "!")}</span>
      <h2 className="bk-h1 !text-[30px]">{title}</h2>
      {text && <p className="mt-2 text-[13px] text-[var(--bk-ink2)] max-w-[300px]">{text}</p>}
      <div className="mt-5 w-full max-w-[420px] space-y-2.5">{actions}</div>
    </div>
  );
}

export function Wordmark({ children }) {
  return <h1 className="bk-wordmark"><span>B-ook</span>{children}</h1>;
}

/* barra interna de B-ook (Descubrir · Biblioteca · Publicar), como la referencia */
export function BookTabs({ tab, onTab }) {
  const items = [["discover", __t("Descubrir"), BookOpen], ["library", __t("Biblioteca"), Library], ["publish", __t("Publicar"), PenLine]];
  return (
    <nav className="bk-tabs" aria-label="B-ook">
      {items.map(([k, l, I]) => (
        <button key={k} type="button" onClick={() => onTab(k)} className={tab === k ? "is-on" : ""} data-testid={`book-tab-${k}`} aria-current={tab === k ? "page" : undefined}>
          <I className="w-[18px] h-[18px]" strokeWidth={1.6} />{l}
        </button>
      ))}
    </nav>
  );
}

export function ProgressBar({ pct, label }) {
  return (
    <div className="bk-progress">
      <span>{label}</span>
      <i><b style={{ width: `${Math.min(100, pct || 0)}%` }} /></i>
      <span>{Math.round(pct || 0)}%</span>
    </div>
  );
}

export function Row({ cover, title, sub, onClick, right, testid }) {
  return (
    <button type="button" onClick={onClick} className="bk-row" data-testid={testid}>
      {cover}
      <span className="bk-row__txt"><b>{title}</b>{sub && <small>{sub}</small>}</span>
      {right}
    </button>
  );
}
