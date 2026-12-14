/* B-ook · editor del autor: datos de la obra (portada, título, tipo, precio, idioma, sentido de lectura) y capítulos.
   Capítulo de texto (con figuras y sección), de páginas (manga/cómic: sube las páginas en orden) o de audio
   (archivo del autor; sin archivo, NOVA lee el texto). Vista previa del autor → «Publicar capítulo». */
import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Eye, ImagePlus, Loader2, Plus, Upload } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { t as __t } from "@/contexts/LanguageContext";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { BookShell, Cover, KIND_LABEL, Pill, Row, TopBar, bookApi, price } from "@/components/book/BookUI";

const field = "w-full rounded-xl bg-black/20 border border-[var(--bk-line)] px-3 outline-none text-[var(--bk-ink)]";

export default function BookEditorPage() {
  const { pubId } = useParams();
  const navigate = useNavigate();
  const { token } = useAuth();
  const [d, setD] = useState(null);
  const [form, setForm] = useState({});
  const [ch, setCh] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = () => bookApi.pub(token, pubId).then((r) => { setD(r); setForm({ title: r.pub.title, subtitle: r.pub.subtitle || "", description: r.pub.description || "", price_usd: r.pub.price_usd || 0, cover_url: r.pub.cover_url || "", language: r.pub.language || "", reading_dir: r.pub.reading_dir || "ltr", issue: r.pub.issue || "", page_layout: r.pub.page_layout || "reflow", sample_pages: r.pub.sample_pages ?? "", doi: r.pub.doi || "", references: (r.pub.references || []).join("\n") }); }).catch(() => setD({ error: true }));
  useEffect(() => { if (!token) navigate("/login"); else load(); }, [pubId, token]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!d) return <BookShell><div className="py-40 grid place-items-center"><Loader2 className="w-6 h-6 animate-spin" /></div></BookShell>;
  if (d.error || !d.pub.is_author) return <BookShell><TopBar title="B-ook" /><p className="p-8 text-center">{__t("Solo el autor puede editar esta publicación.")}</p></BookShell>;
  const { pub, chapters } = d;
  const pagesKind = pub.kind === "manga" || pub.kind === "comic";
  const audioKind = pub.kind === "audiobook";
  const upload = async (files, onUrl) => {
    setBusy(true);
    try { for (const f of files) onUrl(await bookApi.uploadImage(token, f)); } catch { brunoToast.error(__t("No se pudo subir la imagen")); } finally { setBusy(false); }
  };
  const savePub = async () => {
    setBusy(true);
    try { await bookApi.updatePub(token, pub.id, { ...form, price_usd: Number(form.price_usd || 0), cover_url: form.cover_url || undefined, sample_pages: form.sample_pages === "" ? undefined : Number(form.sample_pages), references: String(form.references || "").split("\n") }); brunoToast.success(__t("Borrador guardado")); load(); }
    catch (e) { brunoToast.error(e?.response?.data?.detail || __t("No se pudo guardar")); } finally { setBusy(false); }
  };
  const saveChapter = async (preview) => {
    setBusy(true);
    try {
      const body = { title: ch.title || `${__t("Capítulo")} ${chapters.length + 1}`, text: ch.text || "", pages: ch.pages || [], audio_url: ch.audio_url || undefined, figures: ch.figures || [], section: ch.section || undefined, published: false };
      const saved = ch.id ? await bookApi.updateChapter(token, ch.id, body) : await bookApi.addChapter(token, pub.id, body);
      setCh(null);
      if (preview) navigate(`/book/read/${saved.id}?preview=1`); else { brunoToast.success(__t("Capítulo guardado como borrador")); load(); }
    } catch (e) { brunoToast.error(e?.response?.data?.detail || __t("No se pudo guardar el capítulo")); } finally { setBusy(false); }
  };
  const publishPub = async () => {
    setBusy(true);
    try { await bookApi.publish(token, pub.id); navigate(`/book/published/${pub.id}`); } catch (e) { brunoToast.error(e?.response?.data?.detail || __t("No se pudo publicar")); } finally { setBusy(false); }
  };

  return (
    <BookShell>
      <TopBar title={pub.status === "published" ? __t("Editar publicación") : __t("Borrador")} right={pub.status !== "published" && <button type="button" className="bk-btn !h-9 !px-4 !text-[13px]" onClick={publishPub} disabled={busy} data-testid="book-publish-pub">{__t("Publicar")}</button>} />
      <div className="px-4 space-y-4" data-testid="book-editor">
        <div className="flex gap-4">
          <label className="w-[34%] cursor-pointer">
            <Cover pub={{ ...pub, cover_url: form.cover_url }} />
            <span className="mt-1.5 flex items-center justify-center gap-1 text-[12px] text-[var(--bk-ink2)]"><ImagePlus className="w-3.5 h-3.5" />{__t("Portada")}</span>
            <input type="file" accept="image/*" className="hidden" onChange={(e) => upload([...e.target.files], (u) => setForm((f) => ({ ...f, cover_url: u })))} />
          </label>
          <div className="flex-1 space-y-2">
            <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value.slice(0, 140) })} className={`${field} h-11 bk-serif text-[18px]`} placeholder={__t("Título")} />
            <input value={form.subtitle} onChange={(e) => setForm({ ...form, subtitle: e.target.value.slice(0, 200) })} className={`${field} h-10 text-[13px]`} placeholder={__t("Subtítulo, autores o institución")} />
            <p className="text-[12px] text-[var(--bk-ink2)]">{__t(KIND_LABEL[pub.kind])} · {price({ ...pub, price_usd: Number(form.price_usd || 0) })}</p>
            <label className="flex items-center gap-2 text-[12px] text-[var(--bk-ink2)]">{__t("Precio USD")}<input inputMode="decimal" value={form.price_usd} onChange={(e) => setForm({ ...form, price_usd: e.target.value.replace(/[^\d.]/g, "").slice(0, 6) })} className={`${field} h-9 w-20`} /></label>
          </div>
        </div>
        <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value.slice(0, 4000) })} rows={4} className={`${field} py-2 text-[14px]`} placeholder={pub.kind === "research" ? __t("Resumen (abstract)") : __t("Descripción")} />
        {/* campos según el formato (referencia 43–48) */}
        <div className="grid grid-cols-2 gap-x-3">
          <label className="col-span-1"><span className="bk-label">{__t("Idioma")}</span><select value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })} className="bk-field"><option value="">—</option><option value="es">{__t("Español")}</option><option value="en">English</option><option value="pt">Português</option><option value="fr">Français</option></select></label>
          <label className="col-span-1"><span className="bk-label">{__t("Acceso")}</span><div className="flex gap-2 h-11 items-center"><Pill on={!Number(form.price_usd)} onClick={() => setForm({ ...form, price_usd: 0 })}>{__t("Gratis")}</Pill><Pill on={Number(form.price_usd) > 0} onClick={() => setForm({ ...form, price_usd: Number(form.price_usd) || 4.99 })}>{__t("Pago")}</Pill></div></label>
          {pub.kind === "magazine" && <>
            <label><span className="bk-label">{__t("Número")}</span><input value={form.issue} onChange={(e) => setForm({ ...form, issue: e.target.value.slice(0, 80) })} className="bk-field" placeholder={__t("Volumen 1 · Número 4")} /></label>
            <label><span className="bk-label">{__t("Diagramación")}</span><select value={form.page_layout} onChange={(e) => setForm({ ...form, page_layout: e.target.value })} className="bk-field"><option value="fixed">{__t("Diseño fijo")}</option><option value="reflow">{__t("Texto adaptable")}</option></select></label>
          </>}
          {pagesKind && Number(form.price_usd) > 0 && <label><span className="bk-label">{__t("Muestra")}</span><input inputMode="numeric" value={form.sample_pages} onChange={(e) => setForm({ ...form, sample_pages: e.target.value.replace(/\D/g, "").slice(0, 3) })} className="bk-field" placeholder={__t("Primeras 8 páginas")} /></label>}
          {pub.kind === "research" && <>
            <label className="col-span-2"><span className="bk-label">{__t("DOI · opcional")}</span><input value={form.doi} onChange={(e) => setForm({ ...form, doi: e.target.value.slice(0, 120) })} className="bk-field" placeholder="10.xxxx/xxxxx" /></label>
            <label className="col-span-2"><span className="bk-label">{__t("Referencias (una por línea)")}</span><textarea rows={4} value={form.references} onChange={(e) => setForm({ ...form, references: e.target.value })} className="bk-field" /></label>
          </>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {pagesKind && [["rtl", "Derecha → izquierda"], ["ltr", "Izquierda → derecha"]].map(([k, l]) => <Pill key={k} on={form.reading_dir === k} onClick={() => setForm({ ...form, reading_dir: k })}>{__t(l)}</Pill>)}
          <input value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value.slice(0, 5).toLowerCase() })} className={`${field} h-9 w-24 text-[13px]`} placeholder={__t("Idioma (es)")} />
          <button type="button" className="bk-btn bk-btn--ghost !h-9 !px-4 !text-[13px]" onClick={savePub} disabled={busy} data-testid="book-save-pub">{__t("Guardar datos")}</button>
        </div>

        <div className="flex items-center justify-between pt-2"><h2 className="bk-h2">{pagesKind ? __t("Volúmenes") : __t("Capítulos")}</h2><button type="button" className="bk-btn !h-9 !px-4 !text-[13px]" onClick={() => setCh({ title: "", text: "", pages: [], figures: [] })} data-testid="book-add-ch"><Plus className="w-4 h-4" />{__t("Nuevo")}</button></div>
        {chapters.length === 0 && !ch && <p className="text-[13px] text-[var(--bk-ink2)]">{__t("Escribe tu primer capítulo para poder publicar.")}</p>}
        {chapters.map((c) => <Row key={c.id} title={`${c.n} · ${c.title}`} sub={c.published ? __t("Publicado") : __t("Borrador")} onClick={() => navigate(`/book/read/${c.id}${c.published ? "" : "?preview=1"}`)} right={<Eye className="w-4 h-4" />} />)}

        {ch && (
          <div className="rounded-2xl border border-[var(--bk-line)] bg-[var(--bk-card)] p-4 space-y-3" data-testid="book-ch-form">
            <input value={ch.title} onChange={(e) => setCh({ ...ch, title: e.target.value.slice(0, 160) })} className={`${field} h-11 bk-serif text-[17px]`} placeholder={__t("Título del capítulo")} data-testid="book-ch-title" />
            {pub.kind === "newspaper" && <input value={ch.section || ""} onChange={(e) => setCh({ ...ch, section: e.target.value.slice(0, 40) })} className={`${field} h-10 text-[13px]`} placeholder={__t("Sección (mundo, negocios, tecnología…)")} />}
            {pagesKind ? (
              <div>
                <label className="bk-btn bk-btn--ghost w-full cursor-pointer"><Upload className="w-4 h-4" />{__t("Subir páginas en orden")}<input type="file" accept="image/*" multiple className="hidden" onChange={(e) => upload([...e.target.files], (u) => setCh((x) => ({ ...x, pages: [...(x.pages || []), u] })))} /></label>
                <div className="grid grid-cols-4 gap-2 mt-2">{(ch.pages || []).map((u, i) => <span key={u} className="relative"><img src={u} alt="" className="w-full aspect-[3/4] object-cover rounded" /><b className="absolute left-1 top-1 text-[10px] bg-black/60 rounded px-1">{i + 1}</b></span>)}</div>
              </div>
            ) : (
              <textarea value={ch.text} onChange={(e) => setCh({ ...ch, text: e.target.value })} rows={10} className={`${field} py-2 text-[15px] bk-read`} style={{ color: "var(--bk-ink)" }} placeholder={audioKind ? __t("Texto que NOVA va a narrar (o sube tu audio abajo)") : __t("Escribe aquí. Deja una línea en blanco entre párrafos.")} data-testid="book-ch-text" />
            )}
            {audioKind && <input value={ch.audio_url || ""} onChange={(e) => setCh({ ...ch, audio_url: e.target.value.trim() })} className={`${field} h-10 text-[13px]`} placeholder={__t("Enlace https del audio (opcional)")} />}
            {(pub.kind === "research" || pub.kind === "magazine" || pub.kind === "newspaper") && (
              <label className="bk-btn bk-btn--ghost w-full cursor-pointer"><ImagePlus className="w-4 h-4" />{pub.kind === "research" ? __t("Agregar figura") : __t("Agregar imagen")}<input type="file" accept="image/*" className="hidden" onChange={(e) => upload([...e.target.files], (u) => setCh((x) => ({ ...x, figures: [...(x.figures || []), { url: u, caption: "" }] })))} /></label>
            )}
            {(ch.figures || []).map((f, i) => <input key={f.url} value={f.caption} onChange={(e) => setCh({ ...ch, figures: ch.figures.map((x, j) => (j === i ? { ...x, caption: e.target.value.slice(0, 300) } : x)) })} className={`${field} h-9 text-[12px]`} placeholder={`${__t("Pie de figura")} ${i + 1}`} />)}
            <div className="flex gap-2">
              <button type="button" className="bk-btn bk-btn--ghost flex-1" onClick={() => saveChapter(false)} disabled={busy}>{__t("Guardar borrador")}</button>
              <button type="button" className="bk-btn flex-1" onClick={() => saveChapter(true)} disabled={busy} data-testid="book-ch-preview">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : __t("Vista previa")}</button>
            </div>
          </div>
        )}
      </div>
    </BookShell>
  );
}
