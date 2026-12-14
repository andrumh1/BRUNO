/* «Tu algoritmo»: qué está aprendiendo BRUNO de tus gustos, con ajuste manual (ver más / menos de un tema) y reactivar sugerencias ocultas.
   Se abre desde Reels (menú), Descubrir y el «…» de cualquier estante (evento global bruno:open-algorithm). */
import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import { X, Sparkles, ThumbsUp, ThumbsDown, RotateCcw } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";

const API = process.env.REACT_APP_BACKEND_URL + "/api";
const KIND_LABEL = { people: "Personas", reels: "Reels", stories: "Historias", cards: "B-Cards", products: "Productos", stores: "Almacenes", ads: "Publicidad" };

export default function AlgorithmSheet() {
  const { token } = useAuth();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState(null);
  const H = { headers: { Authorization: `Bearer ${token}` } };
  const load = () => axios.get(`${API}/discover/algorithm`, H).then((r) => setData(r.data)).catch(() => setData({ topics: [], creators: [], hidden_shelves: [] }));
  useEffect(() => { const on = () => { if (!token) return; setOpen(true); load(); }; window.addEventListener("bruno:open-algorithm", on); return () => window.removeEventListener("bruno:open-algorithm", on); }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!open) return null;
  const topic = async (tag, action) => { try { await axios.post(`${API}/discover/algorithm/topic`, { tag, action }, H); brunoToast.success(action === "more" ? __t("Verás más de esto") : __t("Verás menos de esto")); load(); } catch { brunoToast.error(__t("No se pudo guardar")); } };
  const reset = async () => { await axios.delete(`${API}/discover/algorithm/hidden-shelves`, H).catch(() => {}); load(); };
  return createPortal(
    <div className="fixed inset-0 z-[10001] bg-black/50 flex items-end sm:items-center justify-center" onClick={() => setOpen(false)}>
      <div className="w-full sm:max-w-md max-h-[85vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#FBF6F0] dark:bg-[#1C1917] p-4" style={{ paddingBottom: "max(16px, var(--content-bottom, 0px))" }} onClick={(e) => e.stopPropagation()} data-testid="algorithm-sheet">
        <div className="flex items-center gap-2"><Sparkles className="w-5 h-5 text-[#FF7000]" /><p className="font-extrabold flex-1">{__t("Tu algoritmo")}</p><button type="button" onClick={() => setOpen(false)} className="w-9 h-9 rounded-full grid place-items-center hover:bg-muted" aria-label={__t("Cerrar")}><X className="w-5 h-5" /></button></div>
        <p className="text-xs text-muted-foreground mt-1">{__t("BRUNO aprende de lo que ves completo, te gusta, guardas y sigues. Ajústalo cuando quieras.")}</p>
        {!data ? <p className="py-8 text-center text-sm text-muted-foreground">{__t("Cargando…")}</p> : (
          <>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border bg-card p-2"><p className="text-[10px] text-muted-foreground">{__t("Videos vistos")}</p><p className="font-bold">{data.videos_seen ?? 0}</p></div>
              <div className="rounded-xl border bg-card p-2"><p className="text-[10px] text-muted-foreground">{__t("Sigues")}</p><p className="font-bold">{data.follows ?? 0}</p></div>
              <div className="rounded-xl border bg-card p-2"><p className="text-[10px] text-muted-foreground">{__t("Quitados")}</p><p className="font-bold">{data.dismissed ?? 0}</p></div>
            </div>
            <p className="mt-4 text-xs font-bold uppercase tracking-wide text-muted-foreground">{__t("Temas que te gustan")}</p>
            {data.topics?.length ? <div className="mt-2 space-y-1.5">{data.topics.map((t) => (
              <div key={t.tag} className="flex items-center gap-2 rounded-xl border bg-card px-3 py-2 min-w-0" data-testid={`algo-topic-${t.tag}`}>
                <span className="flex-1 truncate text-sm font-semibold">#{t.tag}</span>
                <span className="h-1.5 w-16 rounded-full bg-muted overflow-hidden"><span className="block h-full bg-[#FF7000]" style={{ width: `${Math.max(5, Math.min(100, t.weight * 12))}%` }} /></span>
                <button type="button" onClick={() => topic(t.tag, "more")} className="w-8 h-8 rounded-full grid place-items-center hover:bg-muted" aria-label={__t("Ver más")}><ThumbsUp className="w-4 h-4" /></button>
                <button type="button" onClick={() => topic(t.tag, "less")} className="w-8 h-8 rounded-full grid place-items-center hover:bg-muted" aria-label={__t("Ver menos")}><ThumbsDown className="w-4 h-4" /></button>
              </div>))}</div>
              : <p className="text-sm text-muted-foreground mt-2">{__t("Aún estamos conociéndote: mira, dale me gusta y sigue lo que te interese.")}</p>}
            {data.creators?.length > 0 && <>
              <p className="mt-4 text-xs font-bold uppercase tracking-wide text-muted-foreground">{__t("Creadores que más ves")}</p>
              <div className="mt-2 flex gap-3 overflow-x-auto scrollbar-none">{data.creators.map((c) => <div key={c.id} className="shrink-0 w-16 text-center"><span className="block w-14 h-14 mx-auto rounded-full overflow-hidden bg-muted grid place-items-center font-bold">{c.avatar ? <img src={c.avatar} alt="" className="w-full h-full object-cover" /> : (c.name || "?")[0]}</span><p className="text-[11px] truncate mt-1">{c.name}</p></div>)}</div>
            </>}
            {data.hidden_shelves?.length > 0 && <div className="mt-4 rounded-xl border bg-card p-3 flex items-center gap-2"><p className="text-xs flex-1">{__t("Sugerencias ocultas")}: {data.hidden_shelves.map((k) => __t(KIND_LABEL[k] || k)).join(", ")}</p><button type="button" onClick={reset} className="h-8 px-3 rounded-full bg-muted text-xs font-semibold inline-flex items-center gap-1"><RotateCcw className="w-3.5 h-3.5" />{__t("Mostrar")}</button></div>}
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
