/**
 * HighlightsSection — Instagram-style saved stories on a user's profile.
 *
 * Renders horizontal scroll of collection covers. Tapping opens that
 * collection in the BrunoStoryViewer so it plays through all saved stories
 * just like the 24h ones.
 *
 * Owner extras:
 *   - "+ Nueva" pill to create a new collection (prompts collection name and
 *     picks an active story to add).
 *   - Long-press / menu to rename or delete.
 */
import React, { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { motion, AnimatePresence } from "framer-motion";
import { Plus, BookmarkPlus, Trash2, Pencil, Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { brunoToast } from "@/components/bruno/BrunoToast";
import BrunoStoryViewer from "@/components/bruno/LazyBrunoStoryViewer";
import { t as __t } from "@/contexts/LanguageContext";

const API = process.env.REACT_APP_BACKEND_URL + "/api";

export default function HighlightsSection({ userId, isOwner = false, userName = "", avatarUrl = "" }) {
  const { token } = useAuth();
  const [data, setData] = useState({ collections: [], total_items: 0 });
  const [loading, setLoading] = useState(true);
  const [openCol, setOpenCol] = useState(null);
  const [adding, setAdding] = useState(false);

  const refresh = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    try {
      const res = await axios.get(`${API}/stories/highlights/${userId}`);
      setData(res.data || { collections: [], total_items: 0 });
    } catch (_) {
      /* swallow */
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => { refresh(); }, [refresh]);

  // «Nueva»: abre tu archivo de historias (activas y anteriores), eliges varias y la colección, y listo
  const [picker, setPicker] = useState(null); // { list, sel:Set, name }
  const handleAddFromActive = async () => {
    setAdding(true);
    try {
      const res = await axios.get(`${API}/stories/archive/mine`, { headers: { Authorization: `Bearer ${token}` } });
      const list = Array.isArray(res.data) ? res.data : [];
      if (!list.length) { brunoToast.info(__t("Publica una historia primero para destacarla aqui")); return; }
      setPicker({ list, sel: new Set(list.filter((x) => x.active).slice(0, 1).map((x) => x.id)), name: data.collections[0]?.name || "Destacadas" });
    } catch (_) {
      brunoToast.error(__t("No se pudieron cargar tus historias"));
    } finally {
      setAdding(false);
    }
  };
  const savePicked = async () => {
    if (!picker?.sel.size) return;
    const name = (picker.name || "").trim() || "Destacadas";
    setAdding(true);
    try {
      for (const id of picker.sel) {
        const st = picker.list.find((x) => x.id === id);
        await axios.post(`${API}/stories/${id}/save`, { collection: name, cover_url: st?.thumbnail_url || st?.media_url }, { headers: { Authorization: `Bearer ${token}` } });
      }
      brunoToast.success(`${picker.sel.size} ${__t("guardadas en")} «${name}»`);
      setPicker(null); refresh();
    } catch (e) {
      brunoToast.error(e?.response?.data?.detail || __t("No se pudo guardar la historia"));
    } finally { setAdding(false); }
  };

  const deleteHighlight = async (highlightId) => {
    try {
      await axios.delete(`${API}/stories/highlights/${highlightId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      brunoToast.success(__t("Historia destacada eliminada"));
      refresh();
    } catch (_) {
      brunoToast.error(__t("No se pudo eliminar"));
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 px-4 py-3 text-xs text-muted-foreground" data-testid="highlights-loading">
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
        {__t("Cargando destacadas...")}
      </div>
    );
  }

  const hasCollections = data.collections.length > 0;
  if (!hasCollections && !isOwner) return null;

  return (
    <section className="mt-4" data-testid="highlights-section">
      <div className="flex items-center justify-between px-4 mb-2">
        <h3 className="text-sm font-semibold flex items-center gap-1.5">
          <BookmarkPlus className="w-4 h-4 text-purple-500" />
          {__t("Historias destacadas")}
        </h3>
        {isOwner && hasCollections && (
          <span className="text-[10px] text-muted-foreground">{data.total_items} {__t("guardadas")}</span>
        )}
      </div>

      <div className="flex gap-3 overflow-x-auto px-4 pb-2 scrollbar-none" data-testid="highlights-list">
        {isOwner && (
          <button
            type="button"
            onClick={handleAddFromActive}
            disabled={adding}
            data-testid="highlights-add-btn"
            className="flex flex-col items-center gap-1.5 shrink-0 group"
          >
            <span className="w-16 h-16 rounded-full border-2 border-dashed border-muted-foreground/40 grid place-items-center bg-muted/30 group-hover:bg-muted/60 transition-colors">
              {adding ? <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /> : <Plus className="w-6 h-6 text-muted-foreground" />}
            </span>
            <span className="text-[10px] text-muted-foreground">{__t("Nueva")}</span>
          </button>
        )}

        {data.collections.map((col) => (
          <button
            key={col.name}
            type="button"
            onClick={() => setOpenCol(col)}
            data-testid={`highlight-col-${col.name}`}
            className="flex flex-col items-center gap-1.5 shrink-0 group"
          >
            <span
              className="w-16 h-16 rounded-full p-[2px] grid place-items-center"
              style={{ background: "conic-gradient(from 220deg, #b446ff, #ff2d75, #ff7000, #b446ff)" }}
            >
              <span className="w-full h-full rounded-full bg-background grid place-items-center overflow-hidden">
                {col.cover_url ? (
                  <img src={col.cover_url} alt={col.name} className="w-[58px] h-[58px] rounded-full object-cover" />
                ) : (
                  <BookmarkPlus className="w-5 h-5 text-purple-500" />
                )}
              </span>
            </span>
            <span className="text-[11px] font-medium max-w-[64px] truncate">{col.name}</span>
            <span className="text-[9px] text-muted-foreground -mt-1">{col.count} {col.count === 1 ? "story" : "stories"}</span>
          </button>
        ))}
      </div>

      {/* Viewer for selected collection — items are saved-highlight rows w/ media */}
      <AnimatePresence>
        {openCol && (
          <BrunoStoryViewer
            userStories={{
              user_id: userId,
              user_name: userName,
              avatar_url: avatarUrl,
              stories: openCol.items.map((it) => ({
                id: it.story_id,
                user_id: userId,
                media_url: it.media_url,
                media_type: it.media_type,
                caption: it.caption,
                created_at: it.saved_at,
                duration: it.media_type === "video" ? 15 : 5,
                _highlight_id: it.id,
              })),
            }}
            allUsers={[]}
            onClose={() => setOpenCol(null)}
          />
        )}
      </AnimatePresence>

      {/* Owner-only actions menu (rename / delete) — quick visual list below ring */}
      {isOwner && hasCollections && (
        <details className="px-4 mt-2 group">
          <summary className="text-[10px] text-muted-foreground cursor-pointer list-none flex items-center gap-1">
            <Pencil className="w-3 h-3" />
            {__t("Gestionar destacadas")}
          </summary>
          <ul className="mt-2 space-y-1.5">
            {data.collections.flatMap((col) =>
              col.items.map((it) => (
                <li key={it.id} className="flex items-center gap-2 text-xs">
                  <img src={it.cover_url || it.media_url} alt="" className="w-7 h-7 rounded-md object-cover" />
                  <span className="truncate flex-1">{col.name} · {(it.caption || it.media_type).slice(0, 30)}</span>
                  <button
                    type="button"
                    onClick={() => deleteHighlight(it.id)}
                    className="text-destructive/80 hover:text-destructive p-1"
                    data-testid={`highlight-delete-${it.id}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))
            )}
          </ul>
        </details>
      )}
      {picker && (
        <div className="fixed inset-0 z-[10000] bg-black/50 flex items-end sm:items-center justify-center" onClick={() => setPicker(null)} data-testid="highlights-picker">
          <div className="w-full sm:max-w-lg max-h-[86vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[#FBF6F0] dark:bg-[#1C1917]" style={{ paddingBottom: "max(12px, var(--content-bottom, 0px))" }} onClick={(e) => e.stopPropagation()}>
            <div className="p-4 pb-2">
              <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-muted-foreground/30" />
              <p className="font-extrabold">{__t("Nueva destacada")}</p>
              <p className="text-xs text-muted-foreground">{__t("Toca las historias que quieras guardar en tu perfil")}</p>
              <div className="mt-3 flex gap-2 overflow-x-auto scrollbar-none">
                {[...new Set([...data.collections.map((c) => c.name), "Destacadas"])].map((n) => (
                  <button key={n} type="button" onClick={() => setPicker((p) => ({ ...p, name: n }))} className={`shrink-0 h-8 px-3 rounded-full text-xs font-semibold border ${picker.name === n ? "bg-[#FF7000] text-white border-transparent" : "bg-card"}`}>{n}</button>
                ))}
              </div>
              <input value={picker.name} onChange={(e) => setPicker((p) => ({ ...p, name: e.target.value.slice(0, 60) }))} placeholder={__t("Nombre de la colección (Viajes, Trabajo…)")} className="mt-2 w-full h-10 rounded-xl border bg-card px-3 text-sm" data-testid="highlights-name" />
            </div>
            <div className="flex-1 overflow-y-auto px-4 grid grid-cols-3 sm:grid-cols-4 gap-2 content-start">
              {picker.list.map((st) => {
                const on = picker.sel.has(st.id);
                return (
                  <button key={st.id} type="button" onClick={() => setPicker((p) => { const sel = new Set(p.sel); if (sel.has(st.id)) sel.delete(st.id); else sel.add(st.id); return { ...p, sel }; })}
                    className={`relative aspect-[9/16] rounded-xl overflow-hidden bg-muted ${on ? "ring-[3px] ring-[#FF7000]" : ""}`} data-testid={`highlights-pick-${st.id}`}>
                    {st.media_type === "video" && !st.thumbnail_url ? <video src={st.media_url} muted playsInline preload="metadata" className="w-full h-full object-cover" /> : <img src={st.thumbnail_url || st.media_url} alt="" className="w-full h-full object-cover" loading="lazy" />}
                    <span className={`absolute top-1.5 right-1.5 w-6 h-6 rounded-full grid place-items-center text-xs font-bold ${on ? "bg-[#FF7000] text-white" : "bg-black/40 border border-white/70"}`}>{on ? [...picker.sel].indexOf(st.id) + 1 : ""}</span>
                    <span className="absolute bottom-1 left-1 text-[10px] text-white bg-black/45 rounded px-1">{st.active ? __t("Activa") : new Date(st.created_at).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</span>
                    {st.is_highlighted && <span className="absolute bottom-1 right-1 text-[10px] text-white bg-purple-600/80 rounded px-1">★</span>}
                  </button>
                );
              })}
            </div>
            <div className="p-4 pt-3 flex gap-2">
              <button type="button" onClick={() => setPicker(null)} className="h-11 px-4 rounded-full bg-muted font-semibold text-sm">{__t("Cancelar")}</button>
              <button type="button" disabled={!picker.sel.size || adding} onClick={savePicked} className="flex-1 h-11 rounded-full bg-[#FF7000] text-white font-bold text-sm disabled:opacity-50" data-testid="highlights-save">{adding ? __t("Guardando…") : `${__t("Destacar")} ${picker.sel.size || ""}`}</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
