/* eslint-disable react-hooks/exhaustive-deps */
import React, { useEffect, useRef, useState } from "react";
import axios from "axios";
import { Loader2, Send, X, MessageCircle } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { useMentionSuggest, MentionSuggestions } from "@/components/mentions/Mentions";
import ReportContentModal from "@/components/ReportContentModal";
import { CommentItem } from "./CommentItem";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const errMsg = (e, fb) => { const d = e?.response?.data?.detail; return (typeof d === "string" ? d : d?.message) || fb; };

/** Motor único de comentarios: reels/videos, episodios, B-Cards, productos del B-Mall, posts y eventos. */
export function CommentThread({ targetType, targetId, ownerId, highlightId = null, onCountChange, composer = "bottom", className = "", testid = "comment-thread", emptyText, scroll = true, maxHeight }) {
  const { user, token } = useAuth();
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const [data, setData] = useState(null);
  const [items, setItems] = useState([]);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState(null);
  const [editing, setEditing] = useState(null);
  const [sending, setSending] = useState(false);
  const [report, setReport] = useState(null);
  const [blockAsk, setBlockAsk] = useState(null);
  const inputRef = useRef(null);
  const mentionPool = items.flatMap((c) => [c.user, ...(c.replies || []).map((r) => r.user)]).filter(Boolean);
  const mention = useMentionSuggest(text, token, mentionPool, { excludeId: user?.id });

  const load = async (more = false) => {
    try {
      const r = await axios.get(`${API}/comments`, { params: { target_type: targetType, target_id: targetId, skip: more ? items.length : 0, limit: 50 }, headers });
      setData(r.data);
      setItems((prev) => (more ? [...prev, ...r.data.items] : r.data.items));
      onCountChange?.(r.data.total);
    } catch (e) { setData({ items: [], total: 0, has_more: false, error: errMsg(e, "") }); }
  };
  useEffect(() => { setData(null); setItems([]); if (targetId) load(); }, [targetType, targetId, token]);
  useEffect(() => {
    if (!highlightId || !data) return;
    const t = setTimeout(() => document.getElementById(`comment-${highlightId}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 250);
    return () => clearTimeout(t);
  }, [highlightId, data]);

  const patch = (id, fn) => setItems((prev) => prev.map((c) => (c.id === id ? fn(c) : { ...c, replies: (c.replies || []).map((r) => (r.id === id ? fn(r) : r)) })));
  const removeLocal = (id) => setItems((prev) => prev.filter((c) => c.id !== id).map((c) => ({ ...c, replies: (c.replies || []).filter((r) => r.id !== id), replies_total: (c.replies || []).some((r) => r.id === id) ? Math.max(0, (c.replies_total || 1) - 1) : c.replies_total })));

  const send = async () => {
    const content = text.trim();
    if (!content || !token || sending) return;
    setSending(true);
    try {
      if (editing) {
        const r = await axios.patch(`${API}/comments/${editing.id}`, { content }, { headers });
        patch(editing.id, (c) => ({ ...c, content, is_edited: true, status: r.data.status }));
        if (r.data.status === "held") brunoToast.info(__t("Tu comentario quedó en revisión"));
        else brunoToast.success(__t("Comentario editado"));
        setEditing(null); setText(""); mention.reset();
        return;
      }
      const r = await axios.post(`${API}/comments`, { target_type: targetType, target_id: targetId, content, parent_id: replyTo?.id || null, mentions: mention.collect(content), mentions_map: mention.collectMap(content) }, { headers });
      const c = r.data;
      if (c.parent_id) setItems((prev) => prev.map((p) => (p.id === c.parent_id ? { ...p, replies: [...(p.replies || []), c], replies_total: (p.replies_total || 0) + 1, replies_count: (p.replies_count || 0) + (c.status === "visible" ? 1 : 0) } : p)));
      else setItems((prev) => { const pinned = prev.filter((x) => x.pinned); const rest = prev.filter((x) => !x.pinned); return [...pinned, c, ...rest]; });
      if (c.status === "held") brunoToast.success(__t("Tu comentario quedó «En revisión»: solo tú lo ves hasta que moderación lo apruebe."));
      else { setData((d) => ({ ...(d || {}), total: c.comments_count })); onCountChange?.(c.comments_count); }
      setText(""); setReplyTo(null); mention.reset();
    } catch (e) {
      brunoToast.error(errMsg(e, __t("No se pudo comentar")));
    } finally { setSending(false); }
  };

  const react = async (c, reaction = "love") => {
    const removing = c.my_reaction === reaction;
    patch(c.id, (x) => ({ ...x, liked: !removing, my_reaction: removing ? null : reaction, likes_count: Math.max(0, (x.likes_count || 0) + (removing ? -1 : x.liked ? 0 : 1)) }));
    try { const r = await axios.post(`${API}/comments/${c.id}/react`, { reaction }, { headers }); patch(c.id, (x) => ({ ...x, liked: r.data.liked, my_reaction: r.data.my_reaction, likes_count: r.data.likes_count, reactions: r.data.reactions })); }
    catch (e) { patch(c.id, () => c); brunoToast.error(errMsg(e, __t("No disponible"))); }
  };
  const toggleLike = (c) => react(c, c.my_reaction && c.my_reaction !== "love" ? c.my_reaction : "love");

  const action = async (kind, c) => {
    try {
      if (kind === "edit") { setEditing(c); setReplyTo(null); setText(c.content); inputRef.current?.focus(); return; }
      if (kind === "report") { setReport(c); return; }
      if (kind === "block") { setBlockAsk(c); return; }
      if (kind === "delete") {
        const r = await axios.delete(`${API}/comments/${c.id}`, { headers });
        removeLocal(c.id); setData((d) => ({ ...(d || {}), total: r.data.comments_count })); onCountChange?.(r.data.comments_count);
        brunoToast.success(__t("Comentario eliminado")); return;
      }
      const r = await axios.post(`${API}/comments/${c.id}/${kind}`, {}, { headers });
      if (kind === "pin") { setItems((prev) => { const next = prev.map((x) => ({ ...x, pinned: x.id === c.id })); return [...next.filter((x) => x.pinned), ...next.filter((x) => !x.pinned)]; }); brunoToast.success(__t("Comentario fijado")); }
      else if (kind === "unpin") patch(c.id, (x) => ({ ...x, pinned: false }));
      else if (kind === "heart") patch(c.id, (x) => ({ ...x, author_heart: r.data.author_heart }));
      else if (kind === "feature") setItems((prev) => prev.map((x) => ({ ...x, featured: x.id === c.id ? r.data.featured : (r.data.featured ? false : x.featured) })));
      else if (kind === "hide" || kind === "unhide") { patch(c.id, (x) => ({ ...x, status: r.data.status })); setData((d) => ({ ...(d || {}), total: r.data.comments_count })); onCountChange?.(r.data.comments_count); }
    } catch (e) { brunoToast.error(errMsg(e, __t("No se pudo aplicar"))); }
  };

  const block = async () => {
    const c = blockAsk; setBlockAsk(null);
    try { const r = await axios.post(`${API}/users/${c.user_id}/block`, {}, { headers }); if (r.data?.blocked) { brunoToast.success(__t("Usuario bloqueado: ya no se verán mutuamente")); load(); } }
    catch (e) { brunoToast.error(errMsg(e, __t("No se pudo bloquear"))); }
  };

  const loadReplies = async (c) => {
    try { const r = await axios.get(`${API}/comments/${c.id}/replies`, { headers }); patch(c.id, (x) => ({ ...x, replies: r.data, replies_total: r.data.length, _expanded: true })); }
    catch (_) { brunoToast.error(__t("No se pudieron cargar las respuestas")); }
  };

  const Composer = token ? (
    <div className="relative" data-testid={`${testid}-composer`}>
      {(replyTo || editing) && (
        <div className="flex items-center justify-between text-[11px] text-muted-foreground px-1 pb-1">
          <span data-testid={`${testid}-composer-mode`}>{editing ? __t("Editando tu comentario") : `${__t("Respondiendo a")} ${replyTo.user?.display_name || replyTo.user?.username || "usuario"}`}</span>
          <button type="button" onClick={() => { setReplyTo(null); setEditing(null); setText(""); }} className="inline-flex items-center gap-1 font-semibold" data-testid={`${testid}-composer-cancel`}><X className="w-3 h-3" /> {__t("Cancelar")}</button>
        </div>
      )}
      {mention.results.length > 0 && <div className="absolute left-0 right-0 bottom-full mb-1 z-20"><MentionSuggestions results={mention.results} onPick={(u) => mention.insert(u, setText)} testid={`${testid}-mention-picker`} /></div>}
      <div className="flex items-center gap-2">
        <input ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} maxLength={2000}
          onKeyDown={(e) => { if (e.key !== "Enter") return; e.preventDefault(); if (mention.results.length) mention.insert(mention.results[0], setText); else send(); }}
          placeholder={__t("Añade un comentario… usa @ para mencionar")} className="flex-1 h-10 rounded-full px-4 text-sm bg-foreground/[0.06] outline-none focus:ring-2 ring-primary/40" data-testid={`${testid}-input`} />
        <button type="button" onClick={send} disabled={sending || !text.trim()} className="w-10 h-10 rounded-full bg-primary text-white grid place-items-center disabled:opacity-40" aria-label={__t("Enviar")} data-testid={`${testid}-send`}>
          {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        </button>
      </div>
    </div>
  ) : (
    <p className="text-xs text-muted-foreground text-center py-2" data-testid={`${testid}-login-hint`}>{__t("Inicia sesión para comentar")}</p>
  );

  return (
    <div className={`flex flex-col min-h-0 ${className}`} data-testid={testid} data-total={data?.total ?? ""}>
      {composer === "top" && <div className="pb-3">{Composer}</div>}
      <div className={`${scroll ? "flex-1 overflow-y-auto" : ""} space-y-3`} style={maxHeight ? { maxHeight } : undefined}>
        {!data ? <div className="grid place-items-center py-8"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
          : data.error ? <p className="text-center text-sm text-muted-foreground py-8" data-testid={`${testid}-error`}>{data.error}</p>
          : items.length === 0 ? <p className="text-center text-sm text-muted-foreground py-8 inline-flex items-center justify-center gap-2 w-full" data-testid={`${testid}-empty`}><MessageCircle className="w-4 h-4" /> {emptyText || __t("Sé el primero en comentar")}</p>
          : items.map((c) => (
            <CommentItem key={c.id} c={c} viewerId={user?.id} token={token} mentionPool={mentionPool} highlight={highlightId === c.id} onAction={action} onReply={(x) => { setReplyTo(x); setEditing(null); inputRef.current?.focus(); }} onToggleLike={toggleLike} onReact={react}>
              {(c.replies || []).length > 0 && (
                <div className="mt-2 space-y-2" data-testid={`comment-replies-${c.id}`}>
                  {c.replies.map((r) => <CommentItem key={r.id} c={r} isReply viewerId={user?.id} token={token} mentionPool={mentionPool} highlight={highlightId === r.id} onAction={action} onReply={() => { setReplyTo(c); setEditing(null); inputRef.current?.focus(); }} onToggleLike={toggleLike} onReact={react} />)}
                </div>
              )}
              {(c.replies_total || 0) > (c.replies || []).length && <button type="button" onClick={() => loadReplies(c)} className="mt-1.5 text-[11px] font-semibold text-primary" data-testid={`comment-more-replies-${c.id}`}>{__t("Ver")} {c.replies_total - (c.replies || []).length} {__t("respuestas más")}</button>}
            </CommentItem>
          ))}
        {data?.has_more && <button type="button" onClick={() => load(true)} className="w-full h-9 rounded-full bg-foreground/[0.05] text-xs font-semibold" data-testid={`${testid}-more`}>{__t("Ver más comentarios")}</button>}
      </div>
      {composer === "bottom" && <div className="pt-3 border-t border-foreground/10 mt-2">{Composer}</div>}
      <ReportContentModal isOpen={!!report} onClose={() => setReport(null)} contentType="comment" contentId={report?.id} />
      {blockAsk && (
        <div className="fixed inset-0 z-[10500] bg-black/50 grid place-items-center p-6" onClick={() => setBlockAsk(null)} data-testid="comment-block-confirm">
          <div className="w-full max-w-sm rounded-2xl bg-background p-5 space-y-3 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <p className="font-bold">{__t("¿Bloquear a")} {blockAsk.user?.display_name || blockAsk.user?.username}?</p>
            <p className="text-sm text-muted-foreground">{__t("El bloqueo es mutuo: ninguno verá el perfil ni el contenido del otro, y no podrá comentarte, seguirte ni escribirte.")}</p>
            <div className="flex gap-2"><button onClick={() => setBlockAsk(null)} className="flex-1 h-10 rounded-full bg-foreground/[0.06] text-sm">{__t("Cancelar")}</button><button onClick={block} className="flex-1 h-10 rounded-full bg-destructive text-white text-sm font-semibold" data-testid="comment-block-confirm-btn">{__t("Bloquear")}</button></div>
          </div>
        </div>
      )}
    </div>
  );
}

export default CommentThread;
