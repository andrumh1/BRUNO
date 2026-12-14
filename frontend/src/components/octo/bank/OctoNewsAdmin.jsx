import React, { useEffect, useState } from "react";
import axios from "axios";
import { Megaphone, Loader2, Trash2 } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { detailMsg } from "@/hooks/useBrunoCheckout";
import { API, headersOf } from "./bankUtils";

/** Admin: publicar noticias que llegan a la campana de la Banca Octo de todos los usuarios. */
export default function OctoNewsAdmin({ token }) {
  const [list, setList] = useState([]);
  const [f, setF] = useState({ title: "", body: "", tag: "general", url: "" });
  const [busy, setBusy] = useState(false);
  const [ver, setVer] = useState("");
  const [curVer, setCurVer] = useState("");
  useEffect(() => { axios.get(`${API}/octo/bank/terms`, { headers: headersOf(token) }).then((r) => setCurVer(r.data.version || "")).catch(() => {}); }, [token]);
  const bump = async () => {
    if (!window.confirm(__t("¿Publicar la versión {v}? A todos los usuarios se les pedirá aceptar de nuevo los Términos de Octo.", { v: ver }))) return;
    try { const r = await axios.post(`${API}/octo/bank/terms/version`, { version: ver }, { headers: headersOf(token) }); setCurVer(r.data.version); setVer(""); brunoToast.success(__t("Versión de términos actualizada")); }
    catch (e) { brunoToast.error(detailMsg(e) || "Error"); }
  };
  const load = () => axios.get(`${API}/octo/bank/news`, { headers: headersOf(token) }).then((r) => setList(r.data.news || [])).catch(() => {});
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [token]);
  const pub = async () => {
    setBusy(true);
    try { await axios.post(`${API}/octo/bank/news`, { ...f, url: f.url || null }, { headers: headersOf(token) }); setF({ title: "", body: "", tag: "general", url: "" }); brunoToast.success(__t("Noticia publicada")); load(); }
    catch (e) { brunoToast.error(detailMsg(e) || __t("No se pudo publicar")); } finally { setBusy(false); }
  };
  const del = async (id) => { try { await axios.delete(`${API}/octo/bank/news/${id}`, { headers: headersOf(token) }); load(); } catch (e) { brunoToast.error(detailMsg(e) || "Error"); } };
  return (
    <section className="rounded-2xl border p-4 space-y-3" data-testid="admin-octo-news">
      <p className="font-semibold text-sm flex items-center gap-2"><Megaphone className="w-4 h-4 text-primary" /> {__t("Noticias Octo (campana de la Banca)")}</p>
      <div className="grid sm:grid-cols-[1fr_160px] gap-2">
        <input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} maxLength={90} placeholder={__t("Título")} className="h-10 rounded-xl border bg-background px-3 text-sm" data-testid="admin-octo-news-title" />
        <select value={f.tag} onChange={(e) => setF({ ...f, tag: e.target.value })} className="h-10 rounded-xl border bg-background px-3 text-sm">
          <option value="general">Octo</option><option value="oro">Octo Oro</option><option value="plata">Octo Plata</option><option value="bronce">Octo Bronce</option>
        </select>
      </div>
      <textarea value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} maxLength={600} rows={3} placeholder={__t("Texto de la noticia")} className="w-full rounded-xl border bg-background px-3 py-2 text-sm" data-testid="admin-octo-news-body" />
      <input value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} maxLength={200} placeholder={__t("Enlace (opcional): /octo, /mall o https://…")} className="w-full h-10 rounded-xl border bg-background px-3 text-sm" />
      <button onClick={pub} disabled={busy || f.title.trim().length < 3 || f.body.trim().length < 3} className="h-10 px-5 rounded-full bg-[#FF7000] text-white text-sm font-bold disabled:opacity-50" data-testid="admin-octo-news-publish">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : __t("Publicar noticia")}</button>
      <div className="rounded-xl bg-muted/50 p-3 space-y-2" data-testid="admin-octo-terms-version">
        <p className="text-xs font-semibold">{__t("Términos de Octo · versión vigente")}: <b>{curVer || "—"}</b></p>
        <p className="text-[11px] text-muted-foreground">{__t("Cuando cambies el texto de /octo/terminos, publica una versión nueva (por ejemplo, la fecha) y cada usuario los aceptará una vez más al abrir su billetera.")}</p>
        <div className="flex gap-2"><input value={ver} onChange={(e) => setVer(e.target.value)} maxLength={40} placeholder="2027-01-15" className="flex-1 h-9 rounded-xl border bg-background px-3 text-sm" /><button onClick={bump} disabled={ver.trim().length < 4 || ver.trim() === curVer} className="h-9 px-4 rounded-full border text-xs font-bold disabled:opacity-40">{__t("Publicar versión")}</button></div>
      </div>
      <ul className="divide-y text-sm">{list.map((n) => (
        <li key={n.id} className="flex items-center gap-2 py-2"><span className="text-[10px] font-bold uppercase text-muted-foreground w-14 shrink-0">{n.tag}</span><span className="flex-1 min-w-0 truncate">{n.title}</span>
          {!String(n.id).startsWith("news-") && <button onClick={() => del(n.id)} className="w-8 h-8 rounded-full hover:bg-muted grid place-items-center" aria-label={__t("Quitar")}><Trash2 className="w-4 h-4" /></button>}</li>))}</ul>
    </section>
  );
}
