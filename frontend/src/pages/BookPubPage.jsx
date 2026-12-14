/* B-ook · ficha de la publicación. Se adapta al tipo:
   serie/libro → capítulos (Capítulos · Acerca de · Reseñas, Seguir, Continuar leyendo)
   revista → portada con «Contenido del número» · periódico → portada con secciones y noticias
   investigación → artículo con resumen, figura y referencias · manga/cómic → volúmenes · audiolibro → NOVA. */
import React, { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Bookmark, BookmarkCheck, Check, ChevronRight, MessageSquare, MoreHorizontal, Play, Search, List, Lock, Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { t as __t, dateLocale } from "@/contexts/LanguageContext";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { BookShell, KIND_LABEL, Pill, RoundBtn, Row, TopBar, bookApi, price } from "@/components/book/BookUI";
import NovaPlayer from "@/components/book/NovaPlayer";
import BookActivity from "@/components/book/BookActivity";

export default function BookPubPage() {
  const { pubId } = useParams();
  const navigate = useNavigate();
  const { token } = useAuth();
  const [sp] = useSearchParams();
  const [d, setD] = useState(null);
  const [tab, setTab] = useState("chapters");
  const [order, setOrder] = useState("new");
  const [section, setSection] = useState("top");
  const load = () => bookApi.pub(token, pubId).then(setD).catch(() => setD({ error: true }));
  useEffect(() => { load(); window.scrollTo(0, 0); }, [pubId, token]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!d) return <BookShell><div className="py-40 grid place-items-center"><Loader2 className="w-6 h-6 animate-spin" /></div></BookShell>;
  if (d.error) return <BookShell><TopBar title="B-ook" /><p className="p-8 text-center text-[var(--bk-ink2)]">{__t("No encontramos esta publicación.")}</p></BookShell>;
  const { pub, chapters } = d;
  const req = (fn) => (token ? fn() : navigate("/login"));
  const toggleSave = () => req(async () => { await bookApi.save(token, pub.id, !pub.saved); setD({ ...d, pub: { ...pub, saved: !pub.saved } }); });
  const toggleFollow = () => req(async () => { await bookApi.follow(token, pub.id, !pub.following); setD({ ...d, pub: { ...pub, following: !pub.following } }); });
  const readable = chapters.filter((c) => !c.locked);
  const resume = chapters.find((c) => c.progress && !c.progress.done) || readable[0];
  const openCh = (c) => (c.locked ? navigate(`/book/checkout/${pub.id}`) : navigate(`/book/read/${c.id}`));
  const head = (title) => (
    <TopBar title={title} right={<>
      {pub.kind === "newspaper" && <RoundBtn label={__t("Buscar")}><Search className="w-4 h-4" /></RoundBtn>}
      {(pub.kind === "magazine" || pub.kind === "research") && <RoundBtn label={__t("Contenido")} onClick={() => setTab("chapters")}><List className="w-4 h-4" /></RoundBtn>}
      <RoundBtn label={pub.saved ? __t("Guardado") : __t("Guardar")} onClick={toggleSave} testid="book-save">{pub.saved ? <BookmarkCheck className="w-4 h-4 text-[var(--bk-orange)]" /> : <Bookmark className="w-4 h-4" />}</RoundBtn>
      {pub.kind === "serial" && <RoundBtn label={__t("Más")}><MoreHorizontal className="w-4 h-4" /></RoundBtn>}
    </>} />
  );
  const list = [...chapters].sort((a, b) => (order === "new" ? b.n - a.n : a.n - b.n));
  const chapterRows = (
    <div>
      {list.map((c) => (
        <Row key={c.id} title={`${c.n} · ${c.title}`} testid={`book-ch-${c.n}`}
          sub={c.locked ? `${__t("Compra para leer")} · ${price(pub)}` : c.progress?.done ? __t("Leído") : c.progress ? __t("En progreso") : c.n === chapters[chapters.length - 1]?.n ? __t("Capítulo nuevo") : c.duration ? `${Math.round(c.duration / 60)} min` : __t("Sin leer")}
          onClick={() => openCh(c)}
          right={<RoundBtn label={c.locked ? __t("Bloqueado") : __t("Abrir")}>{c.locked ? <Lock className="w-3.5 h-3.5" /> : c.progress?.done ? <Check className="w-4 h-4" /> : <Play className="w-3.5 h-3.5" />}</RoundBtn>} />
      ))}
    </div>
  );

  // ---------- audiolibro: NOVA ----------
  if (pub.kind === "audiobook" || sp.get("nova") === "1") return <BookShell><TopBar title={__t("Audiolibro")} right={<RoundBtn label={__t("Guardar")} onClick={toggleSave}>{pub.saved ? <BookmarkCheck className="w-4 h-4 text-[var(--bk-orange)]" /> : <Bookmark className="w-4 h-4" />}</RoundBtn>} /><NovaPlayer pub={pub} chapters={chapters} token={token} onLocked={() => navigate(`/book/checkout/${pub.id}`)} /></BookShell>;

  // ---------- revista ----------
  if (pub.kind === "magazine") return (
    <BookShell>
      {head(pub.title)}
      <div className="px-4 space-y-4">
        <div className="relative overflow-hidden rounded-[6px] aspect-[3/4] bg-[#2A2420]" data-testid="book-mag-cover">
          {pub.cover_url && <img src={pub.cover_url} alt="" className="absolute inset-0 w-full h-full object-cover" />}
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
          <button type="button" className="absolute left-5 bottom-5 bk-btn bk-btn--outline" onClick={() => setTab(tab === "toc" ? "chapters" : "toc")} data-testid="book-issue-contents">{__t("Contenido del número")}</button>
        </div>
        <h2 className="bk-h2">{__t("Contenido")}</h2>
        {chapterRows}
      </div>
    </BookShell>
  );

  // ---------- periódico ----------
  if (pub.kind === "newspaper") {
    const secs = ["top", ...(pub.tags || []).slice(0, 5)];
    const asc = [...chapters].sort((a, b) => a.n - b.n); // el periódico va en orden de páginas
    const shown = section === "top" ? asc : asc.filter((c) => (c.section || "").toLowerCase() === section);
    const lead = shown[0];
    return (
      <BookShell light>
        {head(__t("Periódico digital"))}
        <div className="px-4 pb-6">
          <h1 className="bk-serif text-center text-[30px] font-bold leading-tight">{pub.title}</h1>
          <p className="text-center text-[11px] tracking-[0.14em] uppercase text-[#7A6B5E]">{new Date(pub.updated_at || Date.now()).toLocaleDateString(dateLocale(), { weekday: "long", year: "numeric", month: "long", day: "numeric" })}</p>
          <div className="flex gap-2 overflow-x-auto no-scrollbar my-3">{secs.map((s) => <Pill key={s} on={section === s} onClick={() => setSection(s)}>{s === "top" ? __t("Portada") : s.charAt(0).toUpperCase() + s.slice(1)}</Pill>)}</div>
          {lead && (
            <button type="button" onClick={() => openCh(lead)} className="w-full text-left grid grid-cols-[1fr_44%] gap-3 border-t border-[#2B2420]/15 pt-3" data-testid="book-news-lead">
              <span><b className="bk-serif block text-[22px] leading-tight">{lead.title}</b><small className="block mt-2 text-[13px] text-[#4A3F37] line-clamp-4">{lead.summary || ""}</small></span>
              {lead.image && <img src={lead.image} alt="" className="w-full aspect-square object-cover rounded-[6px]" />}
            </button>
          )}
          {shown.slice(1).map((c) => <Row key={c.id} cover={c.image ? <span className="bk-thumb"><img src={c.image} alt="" /></span> : null} title={c.title} sub={`${c.section || __t("Noticias")} · p. ${c.n}`} onClick={() => openCh(c)} right={<RoundBtn label={__t("Leer")}><ChevronRight className="w-4 h-4" /></RoundBtn>} />)}
        </div>
      </BookShell>
    );
  }

  // ---------- investigación ----------
  if (pub.kind === "research") {
    const first = readable[0];
    return (
      <BookShell light>
        {head(__t("Investigación"))}
        <div className="px-4 pb-8 space-y-3">
          <span className="bk-kicker" style={{ color: "#7A6B5E" }}>{__t("Artículo de investigación original")}</span>
          <h1 className="bk-h1">{pub.title}</h1>
          <p className="text-[12px] text-[#5A4D43]">{pub.author_name}</p>
          {pub.subtitle && <p className="text-[11.5px] text-[#7A6B5E]">{pub.subtitle}</p>}
          <hr className="border-[#2B2420]/15" />
          <h2 className="bk-h2">{__t("Resumen")}</h2>
          <p className="bk-read text-[14px]">{pub.description}</p>
          {first?.figure && (
            <button type="button" onClick={() => navigate(`/book/read/${first.id}?figure=0`)} className="block w-full text-left rounded-[10px] border border-[#2B2420]/12 bg-white/40 p-3" data-testid="book-figure">
              <img src={first.figure} alt="" className="w-full rounded-[6px]" />
              <small className="block mt-2 text-[11px] text-[#7A6B5E]">{first.figure_caption || `${__t("Figura")} 1`}</small>
            </button>
          )}
          <Row title={__t("Leer artículo completo")} sub={`${chapters.length} ${__t("secciones")}`} onClick={() => first && openCh(first)} right={<RoundBtn label={__t("Abrir")}><ChevronRight className="w-4 h-4" /></RoundBtn>} />
          <Row title={__t("Referencias")} sub={pub.tags?.length ? `${pub.tags.length} ${__t("temas")}` : ""} onClick={() => { const last = chapters[chapters.length - 1]; if (last) openCh(last); }} right={<RoundBtn label={__t("Abrir")}><ChevronRight className="w-4 h-4" /></RoundBtn>} />
        </div>
      </BookShell>
    );
  }

  // ---------- libro · manga · cómic (fichas 05 · 06 · 58) ----------
  if (pub.kind !== "serial") {
    const audio = chapters.some((c) => c.kind === "audio" || c.duration);
    const rating = pub.rating_avg ? `★ ${Number(pub.rating_avg).toFixed(1)} · ${pub.rating_count} ${__t("reseñas")}` : "";
    return (
      <BookShell>
        {head(__t(KIND_LABEL[pub.kind] || "Libro"))}
        <div className="px-4 space-y-4 pb-24" data-testid="book-detail">
          <div className="flex gap-4">
            <span className="w-[34%] flex-none bk-cover">{pub.cover_url && <img src={pub.cover_url} alt="" className="w-full h-full object-cover" />}</span>
            <div className="min-w-0">
              <h1 className="bk-h1 !text-[28px]">{pub.title}</h1>
              <p className="text-[12px] text-[var(--bk-ink2)] mt-1">{pub.author_name}{pub.language ? ` · ${pub.language.toUpperCase()}` : ""}</p>
              {pub.description && <p className="text-[12.5px] text-[#D9CFC2] mt-2 line-clamp-4">{pub.description}</p>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="bk-pill is-on">{pub.owned && pub.price_usd ? __t("Comprado") : price(pub)}</span>
            <span className="bk-pill">{__t(KIND_LABEL[pub.kind])}</span>
            {audio && <span className="bk-pill">NOVA</span>}
            {(pub.kind === "manga" || pub.kind === "comic") && <span className="bk-pill">{pub.reading_dir === "rtl" ? __t("Derecha a izquierda") : __t("Izquierda a derecha")}</span>}
          </div>
          {token && (
            <details className="rounded-[18px] p-3" style={{ background: "rgba(127,127,127,.1)" }} data-testid="book-pub-activity">
              <summary className="cursor-pointer font-bold text-[14px] list-none flex items-center justify-between">{__t("Tu actividad con este libro")}<ChevronRight className="w-4 h-4 opacity-60" /></summary>
              <div className="mt-3"><BookActivity token={token} pub={pub} onContinue={(last) => navigate(`/book/read/${last.chapter.id}`)} /></div>
            </details>
          )}
          <h2 className="bk-h2">{pub.kind === "manga" || pub.kind === "comic" ? (chapters[0]?.title?.split("·")[0] || __t("Volúmenes")) : __t("Capítulos")}</h2>
          <div>{[...chapters].sort((a2, b) => a2.n - b.n).map((c, i) => (
            <Row key={c.id} title={`${c.n} · ${c.title}`} testid={`book-ch-${c.n}`}
              sub={c.locked ? `${__t("Incluido en la compra")}` : c.pages_count ? (i === 0 && !pub.owned ? `${__t("Muestra")} · ${pub.sample_pages || c.pages_count} ${__t("páginas")}` : `${__t("Páginas")} ${c.pages_count}`) : c.duration ? `${Math.round(c.duration / 60)} min` : c.progress?.done ? __t("Leído") : __t("Sin leer")}
              onClick={() => openCh(c)} right={<RoundBtn label={c.locked ? __t("Bloqueado") : __t("Abrir")}>{c.locked ? <Lock className="w-3.5 h-3.5" /> : c.duration ? <Play className="w-3.5 h-3.5" /> : <ChevronRight className="w-4 h-4" />}</RoundBtn>} />
          ))}</div>
          <button type="button" className="w-full text-left" onClick={() => navigate(`/book/p/${pub.id}/reviews`)} data-testid="book-ratings">
            <div className="flex items-baseline justify-between"><h2 className="bk-h2">{__t("Calificaciones y reseñas")}</h2><small className="text-[12px] text-[var(--bk-ink2)]">{rating || __t("Sin reseñas")}</small></div>
            <p className="text-[13px] text-[var(--bk-ink2)] mt-1 border-b border-[var(--bk-line)] pb-3">{rating ? __t("Toca para leer las reseñas") : __t("Sé el primero en reseñar")}</p>
          </button>
        </div>
        <div className="fixed inset-x-0 z-20 px-4 flex gap-3 max-w-[560px] mx-auto" style={{ bottom: "calc(var(--content-bottom, 84px) + 12px)" }}>
          {pub.owned ? (
            <>
              {audio && <button type="button" className="bk-btn bk-btn--ghost flex-1 !bg-[var(--bk-card)]" onClick={() => navigate(`/book/p/${pub.id}?nova=1`)} data-testid="book-listen"><Play className="w-4 h-4" />{__t("Escuchar con NOVA")}</button>}
              <button type="button" className="bk-btn flex-1" onClick={() => resume && openCh(resume)} data-testid="book-continue">{__t("Leer")}</button>
            </>
          ) : (
            <>
              <button type="button" className="bk-btn bk-btn--ghost flex-1 !bg-[var(--bk-card)]" onClick={() => readable[0] && openCh(readable[0])} data-testid="book-preview">{__t("Vista previa")}</button>
              <button type="button" className="bk-btn flex-1" onClick={() => req(() => navigate(`/book/checkout/${pub.id}`))} data-testid="book-buy">{__t("Comprar")} · {price(pub)}</button>
            </>
          )}
        </div>
      </BookShell>
    );
  }

  // ---------- serie (25) ----------
  return (
    <BookShell>
      {head(__t(KIND_LABEL[pub.kind] || "Libro"))}
      <div className="px-4 space-y-4">
        <div className="bk-hero" data-testid="book-pub-hero">
          {pub.cover_url && <img src={pub.banner_url || pub.cover_url} alt="" />}
          <span className="bk-kicker">{__t(KIND_LABEL[pub.kind] || "Libro")}</span>
          <h1 className="bk-h1 mt-1 max-w-[75%]">{pub.title}</h1>
          <p className="text-[13px] text-[#D9CFC2] mt-1">{__t("Por")} {pub.author_name}</p>
          {pub.kind === "serial" ? (
            <button type="button" onClick={toggleFollow} className="bk-btn bk-btn--ghost mt-3 self-start !h-9" data-testid="book-follow">{pub.following ? <><Check className="w-4 h-4" />{__t("Siguiendo")}</> : __t("Seguir")}</button>
          ) : (
            <span className="mt-2 text-[12px] text-[#D9CFC2]">{pub.kind === "manga" ? __t("Se lee de derecha a izquierda") : pub.kind === "comic" ? __t("Se lee de izquierda a derecha") : ""}</span>
          )}
        </div>
        <div className="flex gap-2 overflow-x-auto no-scrollbar">{[["chapters", "Capítulos"], ["about", "Acerca de"], ["reviews", "Reseñas"], ...(token ? [["activity", "Tu actividad"]] : [])].map(([k, l]) => <Pill key={k} on={tab === k} onClick={() => setTab(k)} testid={`book-pubtab-${k}`}>{__t(l)}</Pill>)}</div>
        {tab === "chapters" && (
          <>
            <div className="flex items-center justify-between"><h2 className="bk-h2">{pub.kind === "manga" || pub.kind === "comic" ? __t("Volúmenes") : __t("Capítulos")}</h2><button type="button" className="text-[12px] text-[var(--bk-ink2)]" onClick={() => setOrder(order === "new" ? "old" : "new")}>{order === "new" ? __t("Más recientes") : __t("Desde el inicio")}</button></div>
            {chapterRows}
          </>
        )}
        {tab === "about" && <p className="bk-read text-[15px]" style={{ color: "var(--bk-ink)" }}>{pub.description || __t("Sin descripción.")}</p>}
        {tab === "activity" && <BookActivity token={token} pub={pub} onContinue={(last) => navigate(`/book/read/${last.chapter.id}`)} />}
        {tab === "reviews" && <p className="text-[13px] text-[var(--bk-ink2)]">{__t("Las reseñas se escriben desde los comentarios de cada capítulo.")}</p>}
      </div>
      <div className="fixed inset-x-0 z-20 px-4 flex gap-3 max-w-[560px] mx-auto" style={{ bottom: "calc(var(--content-bottom, 84px) + 12px)" }}>
        <button type="button" className="bk-btn bk-btn--ghost flex-1 !bg-[var(--bk-card)]" onClick={() => resume && navigate(`/book/comments/${resume.id}`)} data-testid="book-ch-comments"><MessageSquare className="w-4 h-4" />{__t("Comentarios")}</button>
        <button type="button" className="bk-btn flex-1" onClick={() => (resume ? openCh(resume) : brunoToast.info(__t("Aún no hay capítulos")))} data-testid="book-continue">{resume?.progress ? __t("Seguir leyendo") : __t("Empezar a leer")}</button>
      </div>
    </BookShell>
  );
}
