/* B-ook · comunidad y creador (tableros 25–32, 42–60 de la referencia BRUNO):
   reseñas y escribir reseña · comentarios del capítulo con respuestas · reportar y reporte enviado ·
   actualizaciones de lo que sigues · explorar por formato · ganancias · términos · moderación · publicado. */
import React, { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Bell, ChevronRight, MoreHorizontal, Star, Loader2, X } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { t as __t } from "@/contexts/LanguageContext";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { BookShell, BookTabs, Cover, FILTERS, Pill, RoundBtn, Row, StateCard, TopBar, bookApi, paperStyle } from "@/components/book/BookUI";

const thumb = (p) => <span className="bk-thumb">{p?.cover_url ? <img src={p.cover_url} alt="" /> : null}</span>;
const stars = (n) => "★★★★★".slice(0, n) + "☆☆☆☆☆".slice(0, 5 - n);
const Loading = () => <div className="py-24 grid place-items-center"><Loader2 className="w-6 h-6 animate-spin" /></div>;
const BottomCta = ({ children }) => <div className="fixed inset-x-0 bottom-0 z-30 px-4 pb-[calc(env(safe-area-inset-bottom)+14px)] pt-3 max-w-[560px] mx-auto">{children}</div>;

/* 28 · Reseñas */
export function BookReviewsPage() {
  const { pubId } = useParams();
  const navigate = useNavigate();
  const { token } = useAuth();
  const [pub, setPub] = useState(null);
  const [r, setR] = useState(null);
  useEffect(() => { bookApi.pub(token, pubId).then((d) => setPub(d.pub)).catch(() => {}); bookApi.reviews(token, pubId).then(setR).catch(() => setR({ reviews: [] })); }, [pubId, token]);
  return (
    <BookShell>
      <TopBar title={__t("Calificaciones y reseñas")} right={<RoundBtn label={__t("Más")}><MoreHorizontal className="w-4 h-4" /></RoundBtn>} />
      <div className="px-4 space-y-4" data-testid="book-reviews">
        {pub && <div className="flex gap-4"><Cover pub={pub} className="w-[30%]" /><div><h1 className="bk-h1 !text-[28px]">{pub.title}</h1><p className="text-[12px] text-[var(--bk-ink2)] mt-1">{__t("Reseñas de la publicación")}</p><p className="text-[12px] text-[var(--bk-ink2)]">{pub.author_name}</p></div></div>}
        {!r ? <Loading /> : (
          <>
            <div className="bk-box flex items-center gap-3"><b className="text-[24px]">{(r.avg || 0).toFixed(1)} ★</b><span className="flex-1 text-[12px] text-[var(--bk-ink2)]">{r.count} {__t("calificaciones")}</span>
              {!pub?.is_author && <button type="button" className="bk-btn !h-10" onClick={() => (token ? navigate(`/book/p/${pubId}/review`) : navigate("/login"))} data-testid="book-write-review">{__t("Escribir reseña")}</button>}</div>
            <h2 className="bk-h2">{__t("Reseñas de lectores")}</h2>
            {r.reviews.length === 0 && <p className="text-[13px] text-[var(--bk-ink2)]">{__t("Aún no hay reseñas. Sé el primero.")}</p>}
            {r.reviews.map((x) => <div key={x.id} className="border-b border-[var(--bk-line)] pb-3"><b className="text-[14px]">{x.user_name} · <span className="bk-stars">{stars(x.rating)}</span></b>{x.text && <p className="text-[13px] text-[var(--bk-ink2)] mt-1">{x.text}</p>}</div>)}
          </>
        )}
      </div>
    </BookShell>
  );
}

/* 29 · Escribir reseña */
export function BookWriteReviewPage() {
  const { pubId } = useParams();
  const navigate = useNavigate();
  const { token } = useAuth();
  const [pub, setPub] = useState(null);
  const [rating, setRating] = useState(5);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { bookApi.pub(token, pubId).then((d) => setPub(d.pub)).catch(() => {}); }, [pubId, token]);
  const post = async () => {
    setBusy(true);
    try { await bookApi.review(token, pubId, { rating, text }); brunoToast.success(__t("Reseña publicada")); navigate(`/book/p/${pubId}/reviews`, { replace: true }); }
    catch (e) { brunoToast.error(e?.response?.data?.detail || __t("No se pudo publicar")); } finally { setBusy(false); }
  };
  return (
    <BookShell>
      <TopBar title={__t("Escribir reseña")} right={<RoundBtn label={__t("Cerrar")} onClick={() => navigate(-1)}><X className="w-4 h-4" /></RoundBtn>} />
      <div className="px-4" data-testid="book-review-form">
        {pub && <Row cover={thumb(pub)} title={pub.title} sub={__t("Reseña de toda la publicación")} />}
        <span className="bk-label">{__t("Tu calificación")}</span>
        <div className="bk-box flex gap-2">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" onClick={() => setRating(n)} aria-label={`${n}`} data-testid={`book-star-${n}`}><Star className={`w-8 h-8 ${n <= rating ? "fill-[#FFB066] text-[#FFB066]" : "text-[var(--bk-ink2)]"}`} /></button>)}</div>
        <span className="bk-label">{__t("Reseña")}</span>
        <textarea rows={5} value={text} onChange={(e) => setText(e.target.value.slice(0, 2000))} className="bk-field" placeholder={__t("¿Qué te pareció?")} />
      </div>
      <BottomCta><button type="button" className="bk-btn w-full" onClick={post} disabled={busy} data-testid="book-post-review">{__t("Publicar reseña")}</button></BottomCta>
    </BookShell>
  );
}

/* 30–32 · Comentarios, respuesta y reporte */
export function BookCommentsPage() {
  const { chapterId } = useParams();
  const navigate = useNavigate();
  const { token } = useAuth();
  const [d, setD] = useState(null);
  const [list, setList] = useState(null);
  const [text, setText] = useState("");
  const [menu, setMenu] = useState(null);
  useEffect(() => { bookApi.chapter(token, chapterId).then(setD).catch(() => {}); bookApi.comments(token, chapterId).then(setList).catch(() => setList([])); }, [chapterId, token]);
  const roots = (list || []).filter((c) => !c.parent_id);
  const repliesOf = (id) => (list || []).filter((c) => c.parent_id === id).reverse();
  const post = async () => {
    if (!text.trim()) return;
    if (!token) { navigate("/login"); return; }
    try { const c = await bookApi.comment(token, chapterId, text.trim()); setList([c, ...(list || [])]); setText(""); } catch { brunoToast.error(__t("No se pudo comentar")); }
  };
  return (
    <BookShell light>
      <div style={paperStyle(d?.pub?.kind)} className="min-h-screen">
        <TopBar title={__t("Comentarios del capítulo")} right={<RoundBtn label={__t("Más")}><MoreHorizontal className="w-4 h-4" /></RoundBtn>} />
        <div className="px-5 pb-32" data-testid="book-comments-page">
          {d && <><span className="bk-kicker" style={{ color: "#6B5E50" }}>{d.pub.title} · {__t("Capítulo")} {d.chapter.n}</span><h1 className="bk-h1 mt-1">{d.chapter.title}</h1><p className="text-[12px] text-[#7A6B5E]">{__t("Conversación del capítulo")} · {(list || []).length} {__t("comentarios")}</p></>}
          {!list && <Loading />}
          {roots.map((c) => (
            <div key={c.id} className="border-b border-[#2B2420]/12 py-3">
              <div className="flex items-start gap-2">
                <div className="flex-1"><b className="text-[14px]">{c.user_name}</b><p className="text-[13px] text-[#4A3F37]">{c.text}</p>
                  <button type="button" className="mt-1 text-[12px] text-[#B34700] font-semibold" onClick={() => navigate(`/book/comments/${chapterId}/reply/${c.id}`)} data-testid={`book-reply-${c.id}`}>{__t("Responder")}</button></div>
                <button type="button" className="bk-round" onClick={() => setMenu(menu === c.id ? null : c.id)} aria-label={__t("Opciones")}><MoreHorizontal className="w-4 h-4" /></button>
              </div>
              {menu === c.id && <button type="button" className="mt-2 bk-pill" onClick={() => navigate(`/book/report/${c.id}?chapter=${chapterId}`)} data-testid={`book-report-${c.id}`}>{__t("Reportar comentario")}</button>}
              {repliesOf(c.id).map((r) => <div key={r.id} className="ml-6 mt-2 rounded-[12px] border border-[#2B2420]/12 bg-white/40 p-3"><b className="text-[13px]">{r.user_name}</b><p className="text-[13px] text-[#4A3F37]">{r.text}</p></div>)}
            </div>
          ))}
        </div>
        <BottomCta>
          <div className="flex items-center gap-2"><input value={text} onChange={(e) => setText(e.target.value.slice(0, 1000))} onKeyDown={(e) => e.key === "Enter" && post()} className="flex-1 min-w-0 h-12 rounded-full border border-[#2B2420]/20 bg-white/50 px-4 text-[#2B2420] outline-none" placeholder={__t("Escribe un comentario…")} data-testid="book-comment-input" /><button type="button" className="bk-btn !h-12" onClick={post} data-testid="book-comment-post">{__t("Publicar")}</button></div>
        </BottomCta>
      </div>
    </BookShell>
  );
}

export function BookReplyPage() {
  const { chapterId, commentId } = useParams();
  const navigate = useNavigate();
  const { token } = useAuth();
  const [d, setD] = useState(null);
  const [orig, setOrig] = useState(null);
  const [text, setText] = useState("");
  useEffect(() => { bookApi.chapter(token, chapterId).then(setD).catch(() => {}); bookApi.comments(token, chapterId).then((l) => setOrig(l.find((c) => c.id === commentId))).catch(() => {}); }, [chapterId, commentId, token]);
  const post = async () => {
    if (!text.trim()) return;
    try { await bookApi.reply(token, chapterId, commentId, text.trim()); brunoToast.success(__t("Respuesta publicada")); navigate(-1); } catch (e) { brunoToast.error(e?.response?.data?.detail || __t("No se pudo responder")); }
  };
  return (
    <BookShell light>
      <div style={paperStyle(d?.pub?.kind)} className="min-h-screen">
        <TopBar title={__t("Responder")} right={<RoundBtn label={__t("Cerrar")} onClick={() => navigate(-1)}><X className="w-4 h-4" /></RoundBtn>} />
        <div className="px-5" data-testid="book-reply-page">
          {d && <span className="bk-kicker" style={{ color: "#6B5E50" }}>{d.pub.title} · {__t("Capítulo")} {d.chapter.n}</span>}
          <h1 className="bk-h1 mt-1">{__t("Responder a")} {orig?.user_name || ""}</h1>
          {orig && <p className="mt-3 rounded-[12px] border border-[#2B2420]/12 bg-white/40 p-3 text-[13px]">{orig.text}</p>}
          <span className="bk-label" style={{ color: "#6B5E50" }}>{__t("Tu respuesta")}</span>
          <textarea rows={4} value={text} onChange={(e) => setText(e.target.value.slice(0, 1000))} className="w-full rounded-[12px] border border-[#2B2420]/15 bg-white/50 p-3 text-[#2B2420] outline-none" data-testid="book-reply-text" />
        </div>
        <BottomCta><button type="button" className="bk-btn w-full" onClick={post} data-testid="book-post-reply">{__t("Publicar respuesta")}</button></BottomCta>
      </div>
    </BookShell>
  );
}

export function BookReportPage() {
  const { commentId } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { token } = useAuth();
  const [reason, setReason] = useState("spam");
  const [details, setDetails] = useState("");
  const [orig, setOrig] = useState(null);
  const [sent, setSent] = useState(false);
  const chapterId = params.get("chapter");
  useEffect(() => { if (chapterId) bookApi.comments(token, chapterId).then((l) => setOrig(l.find((c) => c.id === commentId))).catch(() => {}); }, [chapterId, commentId, token]);
  const send = async () => {
    if (!token) { navigate("/login"); return; }
    try { await bookApi.report(token, commentId, { reason, details }); setSent(true); } catch (e) { brunoToast.error(e?.response?.data?.detail || __t("No se pudo enviar")); }
  };
  if (sent) return (
    <BookShell><TopBar title={__t("Reporte")} right={<RoundBtn label={__t("Cerrar")} onClick={() => navigate(-1)}><X className="w-4 h-4" /></RoundBtn>} />
      <StateCard title={__t("Reporte enviado")} text={__t("El equipo de moderación puede revisar este comentario en su conversación original.")} actions={<button type="button" className="bk-btn w-full" onClick={() => navigate(-1)} data-testid="book-report-back">{__t("Volver a los comentarios")}</button>} />
    </BookShell>
  );
  return (
    <BookShell>
      <TopBar title={__t("Reportar comentario")} right={<RoundBtn label={__t("Cerrar")} onClick={() => navigate(-1)}><X className="w-4 h-4" /></RoundBtn>} />
      <div className="px-4 space-y-3" data-testid="book-report-page">
        <h1 className="bk-h1 !text-[30px]">{__t("Reportar comentario")}</h1>
        {orig && <p className="bk-box text-[13px]">{__t("Comentario de")} {orig.user_name}</p>}
        <div className="bk-box"><span className="bk-kicker">{__t("Motivo")}</span><div className="flex flex-wrap gap-2 mt-2">{[["spam", "Spam"], ["harassment", "Acoso"], ["spoiler", "Spoiler"], ["other", "Otro"]].map(([k, l]) => <Pill key={k} on={reason === k} onClick={() => setReason(k)} testid={`book-reason-${k}`}>{__t(l)}</Pill>)}</div></div>
        <span className="bk-label">{__t("Detalles · opcional")}</span>
        <textarea rows={4} value={details} onChange={(e) => setDetails(e.target.value.slice(0, 1000))} className="bk-field" placeholder={__t("Agrega contexto para el equipo de moderación.")} />
      </div>
      <BottomCta><button type="button" className="bk-btn w-full" onClick={send} data-testid="book-send-report">{__t("Enviar reporte")}</button></BottomCta>
    </BookShell>
  );
}

/* 27 · Actualizaciones */
export function BookUpdatesPage() {
  const navigate = useNavigate();
  const { token } = useAuth();
  const [d, setD] = useState(null);
  const [tab, setTab] = useState("works");
  useEffect(() => { if (token) bookApi.updates(token).then(setD).catch(() => setD({ works: [], authors: [] })); }, [token]);
  const toggle = async (w) => { const on = !w.notify; await bookApi.notify(token, w.pub.id, on); setD({ ...d, works: d.works.map((x) => (x.pub.id === w.pub.id ? { ...x, notify: on } : x)) }); };
  return (
    <BookShell>
      <TopBar title={__t("Actualizaciones")} right={<RoundBtn label={__t("Avisos")}><Bell className="w-4 h-4" /></RoundBtn>} />
      <div className="px-4" data-testid="book-updates">
        <h1 className="bk-h1">{__t("Siguiendo")}</h1>
        <p className="text-[12px] text-[var(--bk-ink2)]">{__t("Obras y autores")}</p>
        <div className="flex gap-2 my-3"><Pill on={tab === "works"} onClick={() => setTab("works")}>{__t("Obras")}</Pill><Pill on={tab === "authors"} onClick={() => setTab("authors")}>{__t("Autores")}</Pill></div>
        {!d && <Loading />}
        {d && tab === "works" && d.works.map((w) => <Row key={w.pub.id} cover={thumb(w.pub)} title={w.pub.title} sub={w.new && w.last ? `${__t("Nuevo")} · ${__t("Capítulo")} ${w.last.n} · ${w.last.title}` : __t("Al día")} onClick={() => navigate(`/book/p/${w.pub.id}`)} right={<RoundBtn label={__t("Abrir")}><ChevronRight className="w-4 h-4" /></RoundBtn>} />)}
        {d && tab === "authors" && d.authors.map((a) => <Row key={a.id} title={a.name} sub={__t("Actualización del autor")} right={<ChevronRight className="w-4 h-4" />} />)}
        {d && tab === "works" && d.works.map((w) => (
          <div key={`n${w.pub.id}`} className="flex items-center justify-between border-b border-[var(--bk-line)] py-3"><span><b className="block text-[14px]">{__t("Avisos de capítulos")}</b><small className="text-[12px] text-[var(--bk-ink2)]">{w.pub.title}</small></span>
            <button type="button" onClick={() => toggle(w)} className={`bk-pill ${w.notify ? "is-on" : ""}`} data-testid={`book-notify-${w.pub.id}`}>{w.notify ? "On" : "Off"}</button></div>
        ))}
        {d && !d.works.length && <p className="py-6 text-[13px] text-[var(--bk-ink2)]">{__t("Sigue una serie para ver aquí sus capítulos nuevos.")}</p>}
      </div>
      <BookTabs tab="library" onTab={(k) => navigate(k === "discover" ? "/book" : `/book?tab=${k}`)} />
    </BookShell>
  );
}

/* 02 · Explorar por formato */
export function BookBrowsePage() {
  const navigate = useNavigate();
  const SUB = { magazine: "Números y reportajes", newspaper: "Ediciones y noticias", book: "Títulos y capítulos", research: "Artículos y referencias", comic: "Volúmenes y páginas", manga: "Volúmenes y páginas", serial: "Obras y episodios", audiobook: "Títulos y capítulos" };
  return (
    <BookShell>
      <TopBar title={__t("Descubrir")} />
      <div className="px-4" data-testid="book-browse">
        <h1 className="bk-h2 my-2">{__t("Explorar por formato")}</h1>
        {FILTERS.filter(([k]) => k !== "all").map(([k, l]) => <Row key={k} title={__t(l)} sub={__t(SUB[k] || "")} onClick={() => navigate(`/book?kind=${k}`)} right={<RoundBtn label={__t("Abrir")}><ChevronRight className="w-4 h-4" /></RoundBtn>} testid={`book-browse-${k}`} />)}
      </div>
      <BookTabs tab="discover" onTab={(k) => navigate(k === "discover" ? "/book" : `/book?tab=${k}`)} />
    </BookShell>
  );
}

/* 56 · Ganancias */
export function BookEarningsPage() {
  const navigate = useNavigate();
  const { token } = useAuth();
  const [e, setE] = useState(null);
  useEffect(() => { if (token) bookApi.earnings(token).then(setE).catch(() => setE({ transactions: [], proceeds: 0 })); }, [token]);
  return (
    <BookShell>
      <TopBar title={__t("Ganancias")} right={<RoundBtn label={__t("Más")}><MoreHorizontal className="w-4 h-4" /></RoundBtn>} />
      <div className="px-4" data-testid="book-earnings-page">
        <h1 className="bk-h1">{__t("Ganancias del creador")}</h1>
        <p className="text-[12px] text-[var(--bk-ink2)]">USD · {new Date().toLocaleDateString(undefined, { month: "long", year: "numeric" })}</p>
        {!e ? <Loading /> : (
          <>
            <div className="bk-box mt-3"><span className="text-[11px] text-[var(--bk-ink2)]">{__t("Ganancias registradas")}</span><b className="block bk-serif text-[30px]">${(e.proceeds || 0).toFixed(2)}</b></div>
            <h2 className="bk-h2 mt-5">{__t("Transacciones")}</h2>
            {e.transactions.length === 0 && <p className="text-[13px] text-[var(--bk-ink2)] py-3">{__t("Aún no hay ventas confirmadas.")}</p>}
            {e.transactions.map((t, i) => (
              <div key={i} className="border-b border-[var(--bk-line)] pb-2">
                <Row cover={thumb(t)} title={t.title} sub={`${__t("Compra confirmada")} · ${new Date(t.at).toLocaleDateString()}`} />
                <div className="flex justify-between text-[13px] py-1"><b>{__t("Venta")}</b><span>${t.sale.toFixed(2)}</span></div>
                <div className="flex justify-between text-[13px] py-1"><b>{__t("Comisión de la plataforma")}</b><span>−${t.fee.toFixed(2)}</span></div>
                <div className="flex justify-between text-[13px] py-1"><span><b>{__t("Ganancia del creador")}</b><small className="block text-[11px] text-[var(--bk-ink2)]">{__t("Antes de ajustes aparte")}</small></span><span>${t.proceeds.toFixed(2)}</span></div>
              </div>
            ))}
            <button type="button" className="mt-3 text-[12px] text-[var(--bk-ink2)] underline" onClick={() => navigate("/book/terms")}>{__t("Términos y Condiciones")}</button>
            {!e.payouts_connected && <p className="mt-3 text-[11.5px] text-[var(--bk-ink2)]">{__t("Los pagos al creador se activan cuando se conecte el método de cobro.")}</p>}
          </>
        )}
      </div>
      <BookTabs tab="publish" onTab={(k) => navigate(k === "discover" ? "/book" : `/book?tab=${k}`)} />
    </BookShell>
  );
}

/* 57 · Términos (comisión) */
export function BookTermsPage() {
  const navigate = useNavigate();
  return (
    <BookShell light>
      <div style={paperStyle("book")} className="min-h-screen">
        <TopBar title={__t("Términos y Condiciones")} right={<RoundBtn label={__t("Cerrar")} onClick={() => navigate(-1)}><X className="w-4 h-4" /></RoundBtn>} />
        <article className="px-6 pt-6 pb-16 bk-read text-[16px]" data-testid="book-terms">
          <span className="bk-kicker" style={{ color: "#6B5E50" }}>BRUNO · B-ook</span>
          <h1 className="bk-h1 mt-2 pb-3 border-b border-[#2B2420]/15">{__t("Comisiones del creador")}</h1>
          <p className="mt-4">{__t("BRUNO aplica una comisión de plataforma del 10% a las transacciones pagas de B-ook que califiquen.")}</p>
          <p>{__t("Los creadores pueden revisar cada venta confirmada y sus ganancias registradas en Ganancias. Los lectores ven el total a pagar antes de confirmar una compra.")}</p>
          <p>{__t("El acceso a una obra comprada se concede después de que se confirma el pago.")}</p>
        </article>
      </div>
    </BookShell>
  );
}

/* 59 · Moderación del creador */
export function BookModerationPage() {
  const navigate = useNavigate();
  const { token } = useAuth();
  const [status, setStatus] = useState("open");
  const [rows, setRows] = useState(null);
  const load = () => bookApi.moderation(token, status).then(setRows).catch(() => setRows([]));
  useEffect(() => { if (token) load(); }, [token, status]); // eslint-disable-line react-hooks/exhaustive-deps
  const act = async (r, action) => { try { await bookApi.moderate(token, r.id, action); brunoToast.success(action === "hide" ? __t("Comentario oculto") : __t("Comentario conservado")); load(); } catch { brunoToast.error(__t("No se pudo moderar")); } };
  return (
    <BookShell>
      <TopBar title={__t("Moderación")} />
      <div className="px-4" data-testid="book-moderation">
        <h1 className="bk-h1">{__t("Comentarios reportados")}</h1>
        <div className="flex gap-2 my-3"><Pill on={status === "open"} onClick={() => setStatus("open")}>{__t("Abiertos")}</Pill><Pill on={status === "resolved"} onClick={() => setStatus("resolved")}>{__t("Resueltos")}</Pill></div>
        {!rows && <Loading />}
        {rows?.length === 0 && <p className="text-[13px] text-[var(--bk-ink2)] py-4">{__t("No hay reportes.")}</p>}
        {(rows || []).map((r) => (
          <div key={r.id} className="bk-box mb-3">
            <span className="bk-kicker">{status === "open" ? __t("Reporte abierto") : __t("Resuelto")} · {r.reason}</span>
            <b className="block mt-1 text-[14px]">{__t("Comentario de")} {r.comment_user}</b>
            <small className="block text-[12px] text-[var(--bk-ink2)]">{__t("Reportado en")} {r.chapter_title}</small>
            <p className="text-[13px] mt-2 border-t border-[var(--bk-line)] pt-2">“{r.comment_text}”</p>
            {status === "open" && <div className="flex gap-2 mt-3"><button type="button" className="bk-btn bk-btn--ghost flex-1 !h-10" onClick={() => act(r, "keep")}>{__t("Conservar")}</button><button type="button" className="bk-btn flex-1 !h-10" onClick={() => act(r, "hide")} data-testid={`book-hide-${r.id}`}>{__t("Ocultar comentario")}</button></div>}
          </div>
        ))}
      </div>
      <BookTabs tab="publish" onTab={(k) => navigate(k === "discover" ? "/book" : `/book?tab=${k}`)} />
    </BookShell>
  );
}

/* 50 · Publicado */
export function BookPublishedPage() {
  const { pubId } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const what = params.get("chapter");
  return (
    <BookShell>
      <TopBar title={__t("Publicar")} right={<RoundBtn label={__t("Cerrar")} onClick={() => navigate("/book?tab=publish")}><X className="w-4 h-4" /></RoundBtn>} />
      <StateCard title={what ? __t("Capítulo publicado") : __t("Obra publicada")} text={what ? `${what} ${__t("ya está disponible. Quienes siguen la serie verán la actualización.")}` : __t("Tu obra ya está disponible en B-ook.")}
        actions={<><button type="button" className="bk-btn w-full" onClick={() => navigate(`/book/p/${pubId}`)} data-testid="book-view-pub">{__t("Ver publicación")}</button><button type="button" className="bk-btn bk-btn--ghost w-full" onClick={() => navigate("/book?tab=publish")}>{__t("Volver a Publicar")}</button></>} />
      <BookTabs tab="publish" onTab={(k) => navigate(k === "discover" ? "/book" : `/book?tab=${k}`)} />
    </BookShell>
  );
}
