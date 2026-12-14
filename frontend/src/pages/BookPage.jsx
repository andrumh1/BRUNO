/* B-ook — Descubrir · Biblioteca · Publicar (referencia BRUNO).
   Descubrir: búsqueda, filtros por tipo, selección editorial y portadas.
   Biblioteca: seguir leyendo / escuchando (con progreso), guardados, compras, marcadores y series que sigues.
   Publicar: nueva publicación, borradores, publicados y ganancias. */
import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Bell, Bookmark, Search, SlidersHorizontal, ChevronRight, Play, Plus, X, Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage, t as __t } from "@/contexts/LanguageContext";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { useDiscoverShelves, DiscoverProvider, ShelfSlot } from "@/components/discover/FeedShelves";
import { BookShell, BookTabs, Cover, FILTERS, KIND_LABEL, Pill, ProgressBar, RoundBtn, Row, Sheet, StateCard, Wordmark, bookApi, price } from "@/components/book/BookUI";

const thumb = (p) => <span className="bk-thumb">{p?.cover_url ? <img src={p.cover_url} alt="" /> : null}</span>;

function Discover(props) {
  const discover = useDiscoverShelves("book");
  return <DiscoverProvider value={discover}><DiscoverInner {...props} /></DiscoverProvider>;
}

function DiscoverInner({ token }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { language } = useLanguage?.() || {};
  const [kind, setKind] = useState(params.get("kind") || "all");
  const [q, setQ] = useState("");
  const [f, setF] = useState({ language: "", access: "" });
  const [filters, setFilters] = useState(false);
  const [data, setData] = useState(null);
  const [err, setErr] = useState(false);
  const [n, setN] = useState(0);
  useEffect(() => {
    setData(null); setErr(false);
    const t = setTimeout(() => bookApi.discover(token, { kind: kind === "all" ? undefined : kind, q: q || undefined, lang: language || undefined, language: f.language || undefined, access: f.access || undefined })
      .then(setData).catch(() => setErr(true)), q ? 300 : 0);
    return () => clearTimeout(t);
  }, [token, kind, q, language, f, n]);
  const pick = data?.pick;
  const open = (p) => navigate(`/book/p/${p.id}`);
  const searching = Boolean(q || f.language || f.access);
  const shortFilters = [["all", "Todo"], ["book", "Libros"], ["magazine", "Revistas"], ["manga", "Manga"]];
  if (err) return (
    <div className="px-4 pt-[calc(env(safe-area-inset-top)+14px)]"><Wordmark />
      <StateCard tone="warn" title={__t("Catálogo no disponible")} text={__t("No pudimos cargar las publicaciones. Revisa tu conexión e inténtalo de nuevo.")} actions={<button type="button" className="bk-btn w-full" onClick={() => setN((x) => x + 1)} data-testid="book-retry">{__t("Intentar de nuevo")}</button>} />
    </div>
  );
  return (
    <div className="px-4 pt-[calc(env(safe-area-inset-top)+14px)] space-y-4" data-testid="book-discover">
      <div className="flex items-center justify-between"><Wordmark /><span className="flex gap-2"><RoundBtn label={__t("Actualizaciones")} onClick={() => navigate("/book/updates")}><Bell className="w-4 h-4" /></RoundBtn><RoundBtn label={__t("Guardados")} onClick={() => navigate("/book?tab=library")}><Bookmark className="w-4 h-4" /></RoundBtn></span></div>
      <div className="flex items-center gap-2">
        <label className="bk-search flex-1"><Search className="w-4 h-4" /><input value={q} onChange={(e) => setQ(e.target.value.slice(0, 80))} placeholder={__t("Busca títulos, autores o temas")} data-testid="book-search" />{q && <button type="button" onClick={() => setQ("")} aria-label={__t("Borrar")}><X className="w-4 h-4" /></button>}</label>
        <RoundBtn label={__t("Filtros")} onClick={() => setFilters(true)} testid="book-filters"><SlidersHorizontal className={`w-4 h-4 ${f.language || f.access ? "text-[var(--bk-orange)]" : ""}`} /></RoundBtn>
      </div>
      <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4">
        {shortFilters.map(([k, l]) => <Pill key={k} on={kind === k} onClick={() => setKind(k)} testid={`book-filter-${k}`}>{__t(l)}</Pill>)}
        {kind !== "all" && !shortFilters.some(([k]) => k === kind) && <Pill on>{__t(FILTERS.find(([k]) => k === kind)?.[1] || "")}</Pill>}
        <Pill onClick={() => navigate("/book/browse")} testid="book-more">{__t("Más")}</Pill>
      </div>
      {!data && (
        <div aria-busy="true" data-testid="book-loading">
          {!searching && <><h2 className="bk-h2 mb-3">{__t("Descubrir")}</h2><div className="bk-skel h-[180px]" /></>}
          <div className="grid grid-cols-3 gap-3 mt-3">{[0, 1, 2].map((i) => <div key={i} className="bk-skel aspect-[3/4]" />)}</div>
          <p className="text-[12px] text-[var(--bk-ink2)] mt-2">{__t("Cargando publicaciones…")}</p>
        </div>
      )}
      {data && searching && (
        <section data-testid="book-results">
          <div className="flex items-baseline justify-between"><h2 className="bk-h2">{__t("Resultados")}</h2><small className="text-[12px] text-[var(--bk-ink2)]">{data.items.length} {__t("coincidencias")}</small></div>
          {data.items.length === 0 ? (
            <div className="bk-box mt-4 py-8 text-center" data-testid="book-noresults"><b className="bk-serif text-[22px]">{__t("No encontramos publicaciones")}</b><p className="text-[12px] text-[var(--bk-ink2)] mt-1">{__t("Prueba otro título, autor o tema.")}</p><button type="button" className="bk-btn bk-btn--ghost mt-3 !h-9" onClick={() => { setQ(""); setF({ language: "", access: "" }); }}>{__t("Borrar filtros")}</button></div>
          ) : data.items.map((p) => <Row key={p.id} cover={thumb(p)} title={p.title} sub={`${p.author_name} · ${__t(KIND_LABEL[p.kind])} · ${price(p)}`} onClick={() => open(p)} right={<RoundBtn label={__t("Abrir")}><ChevronRight className="w-4 h-4" /></RoundBtn>} />)}
        </section>
      )}
      {data && !searching && pick && kind === "all" && (
        <div className="bk-hero" data-testid="book-pick">
          {pick.cover_url && <img src={pick.cover_url} alt="" />}
          <span className="bk-kicker">{__t(KIND_LABEL[pick.kind] || "Libro")} · {__t("Selección editorial")}</span>
          <h2 className="bk-h1 mt-1 max-w-[70%]">{pick.title}</h2>
          <p className="text-[13px] text-[#D9CFC2] mt-1">{pick.author_name}</p>
          <button type="button" className="bk-btn bk-btn--outline mt-3 self-start" onClick={() => open(pick)}>{pick.kind === "audiobook" ? __t("Escuchar") : __t("Seguir leyendo")}</button>
        </div>
      )}
      {data && !searching && <ShelfSlot slot={0} dark className="-mx-1" />}
      {data && !searching && (
        <section>
          <div className="flex items-center justify-between mb-3"><h2 className="bk-h2">{__t("Explora B-ook")}</h2><RoundBtn label={__t("Ver todo")} onClick={() => navigate("/book/browse")}><ChevronRight className="w-4 h-4" /></RoundBtn></div>
          {data.items.length === 0 && <p className="text-[13px] text-[var(--bk-ink2)] py-6">{__t("No hay publicaciones de este tipo todavía.")}</p>}
          <div className="grid grid-cols-3 gap-3">
            {data.items.map((p) => (
              <button key={p.id} type="button" onClick={() => open(p)} className="text-left" data-testid={`book-item-${p.id}`}>
                <Cover pub={p} />
                <b className="block mt-1.5 bk-serif text-[14px] leading-tight line-clamp-2">{p.title}</b>
                <small className="block text-[11px] text-[var(--bk-ink2)] truncate">{p.author_name} · {price(p)}</small>
              </button>
            ))}
          </div>
        </section>
      )}
      {data && !searching && <ShelfSlot slot={1} count={2} dark className="-mx-1 pb-4" />}
      {filters && (
        <Sheet title={__t("Filtros")} onClose={() => setFilters(false)} testid="book-filter-sheet">
          <div className="bk-box"><span className="bk-kicker">{__t("Formato")}</span><div className="flex flex-wrap gap-2 mt-2">{FILTERS.map(([k, l]) => <Pill key={k} on={kind === k} onClick={() => setKind(k)}>{__t(l)}</Pill>)}</div></div>
          <div className="bk-box mt-3"><span className="bk-kicker">{__t("Idioma")}</span><div className="flex flex-wrap gap-2 mt-2">{[["", "Cualquiera"], ["en", "English"], ["es", "Español"], ["fr", "Français"], ["pt", "Português"]].map(([k, l]) => <Pill key={k || "any"} on={f.language === k} onClick={() => setF({ ...f, language: k })}>{l === "Cualquiera" ? __t(l) : l}</Pill>)}</div></div>
          <div className="bk-box mt-3"><span className="bk-kicker">{__t("Acceso")}</span><div className="flex flex-wrap gap-2 mt-2">{[["", "Cualquiera"], ["free", "Gratis"], ["paid", "Pago"]].map(([k, l]) => <Pill key={k || "any"} on={f.access === k} onClick={() => setF({ ...f, access: k })}>{__t(l)}</Pill>)}</div></div>
          <div className="flex gap-3 mt-4"><button type="button" className="bk-btn bk-btn--ghost flex-1" onClick={() => { setF({ language: "", access: "" }); setKind("all"); }}>{__t("Restablecer")}</button><button type="button" className="bk-btn flex-1" onClick={() => setFilters(false)} data-testid="book-apply-filters">{__t("Aplicar filtros")}</button></div>
        </Sheet>
      )}
    </div>
  );
}

function LibraryTab({ token }) {
  const navigate = useNavigate();
  const [lib, setLib] = useState(null);
  const [f, setF] = useState("continue");
  useEffect(() => { if (token) bookApi.library(token).then(setLib).catch(() => setLib({})); }, [token]);
  if (!token) return <p className="px-4 pt-24 text-center text-[var(--bk-ink2)]">{__t("Inicia sesión para ver tu biblioteca")}</p>;
  const openCh = (it) => navigate(it.chapter ? `/book/read/${it.chapter.id}` : `/book/p/${it.pub.id}`);
  return (
    <div className="px-4 pt-[calc(env(safe-area-inset-top)+14px)] space-y-4" data-testid="book-library">
      <div className="flex items-start justify-between"><div><Wordmark /><h2 className="bk-h1 mt-1">{__t("Biblioteca")}</h2><p className="text-[12px] text-[var(--bk-ink2)] mt-1">{__t("Lo que lees y escuchas")}</p></div><RoundBtn label={__t("Buscar")} onClick={() => navigate("/book")}><Search className="w-4 h-4" /></RoundBtn></div>
      <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4">
        {[["continue", "Continuar"], ["saved", "Guardados"], ["purchases", "Compras"], ["bookmarks", "Marcadores"]].map(([k, l]) => <Pill key={k} on={f === k} onClick={() => setF(k)} testid={`book-lib-${k}`}>{__t(l)}</Pill>)}
      </div>
      {!lib && <div className="py-16 grid place-items-center"><Loader2 className="w-6 h-6 animate-spin" /></div>}
      {lib && f === "continue" && (
        <>
          <section>
            <h3 className="bk-h2 mb-1">{__t("Seguir leyendo")}</h3>
            {(lib.reading || []).length === 0 && <p className="text-[13px] text-[var(--bk-ink2)] py-3">{__t("Aún no empiezas ninguna lectura.")}</p>}
            {(lib.reading || []).map((it) => (
              <div key={it.pub.id} className="pb-2">
                <Row cover={thumb(it.pub)} title={it.pub.title} sub={`${it.chapter ? `${__t("Capítulo")} ${it.chapter.n}` : ""} · ${it.pct}%`} onClick={() => openCh(it)} right={<RoundBtn label={__t("Abrir")}><ChevronRight className="w-4 h-4" /></RoundBtn>} />
                <ProgressBar pct={it.pct} label={__t("Progreso de lectura")} />
              </div>
            ))}
          </section>
          <section>
            <h3 className="bk-h2 mb-1">{__t("Seguir escuchando")}</h3>
            {(lib.listening || []).length === 0 && <p className="text-[13px] text-[var(--bk-ink2)] py-3">{__t("Los audiolibros con NOVA aparecen aquí.")}</p>}
            {(lib.listening || []).map((it) => (
              <div key={it.pub.id} className="pb-2">
                <Row cover={thumb(it.pub)} title={it.pub.title} sub={`NOVA · ${it.chapter ? `${__t("Capítulo")} ${it.chapter.n}` : ""}`} onClick={() => navigate(`/book/p/${it.pub.id}`)} right={<RoundBtn label={__t("Escuchar")}><Play className="w-4 h-4" /></RoundBtn>} />
                <ProgressBar pct={it.pct} label={__t("Progreso de escucha")} />
              </div>
            ))}
          </section>
          <section>
            <h3 className="bk-h2 mb-1">{__t("Siguiendo")}</h3>
            {(lib.following || []).length === 0 && <p className="text-[13px] text-[var(--bk-ink2)] py-3">{__t("Sigue una serie para saber cuándo sale un capítulo nuevo.")}</p>}
            {(lib.following || []).map((it) => <Row key={it.pub.id} cover={thumb(it.pub)} title={it.pub.title} sub={it.new_chapter ? __t("Capítulo nuevo disponible") : __t("Al día")} onClick={() => navigate(`/book/p/${it.pub.id}`)} right={<RoundBtn label={__t("Abrir")}><ChevronRight className="w-4 h-4" /></RoundBtn>} />)}
          </section>
        </>
      )}
      {lib && (f === "saved" || f === "purchases") && (
        <div className="grid grid-cols-3 gap-3 pt-1">
          {(lib[f] || []).length === 0 && (
            <div className="col-span-3 bk-box text-center py-8" data-testid="book-lib-empty"><b className="bk-serif text-[22px]">{f === "saved" ? __t("Aún no guardas publicaciones") : __t("Aún no tienes compras")}</b><p className="text-[12px] text-[var(--bk-ink2)] mt-1">{f === "saved" ? __t("Guarda un título desde Descubrir y aparecerá aquí.") : __t("Las compras quedan vinculadas a tu cuenta BRUNO.")}</p><button type="button" className="bk-btn mt-3 !h-9" onClick={() => navigate("/book")}>{__t("Explorar B-ook")}</button></div>
          )}
          {(lib[f] || []).map((p) => <button key={p.id} type="button" onClick={() => navigate(`/book/p/${p.id}`)} className="text-left"><Cover pub={p} /><b className="block mt-1.5 bk-serif text-[13px] leading-tight line-clamp-2">{p.title}</b></button>)}
        </div>
      )}
      {lib && f === "bookmarks" && (
        <div>
          {(lib.bookmarks || []).length === 0 && <p className="text-[13px] text-[var(--bk-ink2)] py-6">{__t("Toca el marcador mientras lees para volver a ese punto.")}</p>}
          {(lib.bookmarks || []).map((m) => <Row key={m.id} cover={thumb(m.pub)} title={m.pub?.title || ""} sub={`${m.chapter ? `${__t("Capítulo")} ${m.chapter.n}` : ""}${m.note ? ` · ${m.note}` : ""}`} onClick={() => navigate(`/book/read/${m.chapter_id}?pos=${m.pos}`)} right={<ChevronRight className="w-4 h-4" />} />)}
        </div>
      )}
    </div>
  );
}

function PublishTab({ token }) {
  const navigate = useNavigate();
  const [mine, setMine] = useState(null);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = () => bookApi.mine(token).then(setMine).catch(() => setMine({ drafts: [], published: [] }));
  useEffect(() => { if (token) load(); }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!token) return <p className="px-4 pt-24 text-center text-[var(--bk-ink2)]">{__t("Inicia sesión para publicar")}</p>;
  const create = async () => {
    if (!form?.title?.trim()) return;
    setBusy(true);
    try { const p = await bookApi.createPub(token, { title: form.title.trim(), kind: form.kind, price_usd: Number(form.price || 0) }); navigate(`/book/edit/${p.id}`); }
    catch (e) { brunoToast.error(e?.response?.data?.detail || __t("No se pudo crear")); }
    finally { setBusy(false); }
  };
  return (
    <div className="px-4 pt-[calc(env(safe-area-inset-top)+14px)] space-y-4" data-testid="book-publish">
      <div className="flex items-start justify-between"><div><Wordmark /><h2 className="bk-h1 mt-1">{__t("Publicar")}</h2><p className="text-[12px] text-[var(--bk-ink2)] mt-1">{__t("Administra tus obras")}</p></div><RoundBtn label={__t("Nueva publicación")} onClick={() => setForm({ kind: "book", title: "", price: "" })}><Plus className="w-4 h-4" /></RoundBtn></div>
      <div className="flex gap-2">
        <button type="button" className="bk-btn" onClick={() => setForm({ kind: "book", title: "", price: "" })} data-testid="book-new"><Plus className="w-4 h-4" />{__t("Nueva publicación")}</button>
        <button type="button" className="bk-btn bk-btn--ghost" onClick={() => navigate("/book/earnings")} data-testid="book-earnings">{__t("Ganancias")}</button>
        <button type="button" className="bk-btn bk-btn--ghost" onClick={() => navigate("/book/moderation")} data-testid="book-moderation-link">{__t("Moderación")}</button>
      </div>
      {form && (
        <div className="rounded-2xl border border-[var(--bk-line)] bg-[var(--bk-card)] p-4 space-y-3" data-testid="book-new-form">
          <div className="flex items-center justify-between"><b className="bk-serif text-[18px]">{__t("Nueva publicación")}</b><button type="button" onClick={() => setForm(null)} aria-label={__t("Cerrar")}><X className="w-5 h-5" /></button></div>
          <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value.slice(0, 140) })} placeholder={__t("Título")} className="w-full h-11 rounded-xl bg-black/20 border border-[var(--bk-line)] px-3 outline-none" data-testid="book-new-title" />
          <div className="flex flex-wrap gap-2">{Object.entries(KIND_LABEL).map(([k, l]) => <Pill key={k} on={form.kind === k} onClick={() => setForm({ ...form, kind: k })} testid={`book-new-kind-${k}`}>{__t(l)}</Pill>)}</div>
          <label className="flex items-center gap-2 text-[13px] text-[var(--bk-ink2)]">{__t("Precio (USD, 0 = gratis)")}<input inputMode="decimal" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value.replace(/[^\d.]/g, "").slice(0, 6) })} className="w-24 h-9 rounded-lg bg-black/20 border border-[var(--bk-line)] px-2 text-[var(--bk-ink)]" /></label>
          <button type="button" className="bk-btn w-full" disabled={busy || !form.title.trim()} onClick={create} data-testid="book-new-create">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : __t("Crear y escribir")}</button>
        </div>
      )}
      {!mine && <div className="py-12 grid place-items-center"><Loader2 className="w-6 h-6 animate-spin" /></div>}
      {mine && (
        <>
          <section><h3 className="bk-h2 mb-1">{__t("Borradores")}</h3>
            {mine.drafts.length === 0 && <p className="text-[13px] text-[var(--bk-ink2)] py-3">{__t("Sin borradores.")}</p>}
            {mine.drafts.map((p) => <Row key={p.id} cover={thumb(p)} title={p.title} sub={`${__t("Borrador")} · ${__t(KIND_LABEL[p.kind])} · ${price(p)}`} onClick={() => navigate(`/book/edit/${p.id}`)} right={<RoundBtn label={__t("Editar")}><ChevronRight className="w-4 h-4" /></RoundBtn>} testid={`book-draft-${p.id}`} />)}
          </section>
          <section><h3 className="bk-h2 mb-1">{__t("Publicados")}</h3>
            {mine.published.length === 0 && <p className="text-[13px] text-[var(--bk-ink2)] py-3">{__t("Aún no publicas nada.")}</p>}
            {mine.published.map((p) => <Row key={p.id} cover={thumb(p)} title={p.title} sub={`${p.chapters_count} ${__t("capítulos")} · ${price(p)}${p.sales ? ` · ${p.sales} ${__t("ventas")}` : ""}`} onClick={() => navigate(`/book/edit/${p.id}`)} right={<RoundBtn label={__t("Editar")}><ChevronRight className="w-4 h-4" /></RoundBtn>} />)}
          </section>
          {!mine.payouts_connected && <p className="text-[11.5px] text-[var(--bk-ink2)]">{__t("Los cobros de obras pagas se activan cuando se conecte el método de pago. Las obras gratuitas ya se pueden publicar y leer.")}</p>}
        </>
      )}
    </div>
  );
}

export default function BookPage() {
  const { token } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = useMemo(() => (["discover", "library", "publish"].includes(params.get("tab")) ? params.get("tab") : "discover"), [params]);
  const setTab = (k) => { setParams(k === "discover" ? {} : { tab: k }, { replace: true }); window.scrollTo(0, 0); };
  useEffect(() => { window.scrollTo(0, 0); }, []);
  return (
    <BookShell>
      {tab === "discover" && <Discover token={token} />}
      {tab === "library" && <LibraryTab token={token} />}
      {tab === "publish" && <PublishTab token={token} />}
      <BookTabs tab={tab} onTab={setTab} />
    </BookShell>
  );
}
