/* eslint-disable react-hooks/exhaustive-deps */
import TranslateButton from "@/components/TranslateButton";
import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import axios from "axios";
import { X, Send, Loader2, Link2, MessageSquare, Share2, Clock, Play, Pause, User, Columns2, Scissors, Layers, Music2, Video, Check, Trash2, Flag, EyeOff, Ban, Pencil, Image as ImageIcon, Download, Bookmark, Hexagon } from "lucide-react";
import { HIVE_SHARE_URL } from "@/lib/share";
import TextStylePicker from "@/components/TextStylePicker";
import { useNavigate } from "react-router-dom";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { normalizeReel } from "./useReelsFeed";
import ShareImageSheet from "@/components/bruno/ShareImageSheet";
import { renderReelCover, shareBlob } from "@/lib/cardShareImage";
import { canWatermarkInBrowser, watermarkVideo } from "@/lib/videoWatermark";
import { getCustomSeal } from "@/lib/shareHistory";
import { t as __t } from "@/contexts/LanguageContext";
import { useMentionSuggest, MentionSuggestions, MentionText, resolverFor } from "@/components/mentions/Mentions";
import useDragToClose from "@/hooks/useDragToClose";

const API = process.env.REACT_APP_BACKEND_URL + "/api";

export function BottomSheet({ open, onClose, title, children, testid, height = "62vh" }) {
  const drag = useDragToClose(onClose);
  useEffect(() => { // Escape cierra la hoja (además del fondo y el arrastre hacia abajo)
    if (!open) return;
    const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); onClose?.(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[10400] bg-black/30 backdrop-blur-[4px]" onClick={onClose} data-testid={`${testid}-backdrop`}>
          <motion.div
            initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 400, damping: 36 }}
            className="bruno-glass absolute inset-x-0 bottom-0 rounded-t-[28px] border flex flex-col overflow-hidden"
            style={{ height, paddingBottom: "var(--safe-bottom)", maxWidth: 560, marginInline: "auto" }}
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => { e.stopPropagation(); drag.onTouchStart(e); }} onTouchMove={drag.onTouchMove} onTouchEnd={(e) => { e.stopPropagation(); drag.onTouchEnd(e); }} onTouchCancel={drag.onTouchCancel}
            data-testid={testid} data-drag-close="1"
          >
            <div className="flex justify-center pt-2"><div className="h-1 w-9 rounded-full bg-foreground/20" data-testid={`${testid}-handle`} /></div>
            <div className="flex items-center justify-between px-4 py-2">
              <span className="w-8" />
              <h3 className="text-[15px] font-semibold tracking-tight">{title}</h3>
              <button onClick={onClose} className="w-8 h-8 rounded-full bg-foreground/[0.06] grid place-items-center" data-testid={`${testid}-close`}><X className="w-4 h-4" /></button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

export function ReelCommentsSheet({ reel, token, onClose, onPosted, onDeleted, currentUserId, highlightId = null }) {
  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const mentionPool = [reel?.author, ...comments.map((c) => c.user)].filter(Boolean);
  const mention = useMentionSuggest(text, token, mentionPool, { excludeId: currentUserId });

  useEffect(() => {
    if (!reel) return;
    setLoading(true);
    axios.get(`${API}/posts/${reel.id}/comments`, { headers }).then((r) => setComments(r.data || [])).catch(() => setComments([])).finally(() => setLoading(false));
  }, [reel?.id]);

  useEffect(() => {
    if (!highlightId || loading) return;
    const t = setTimeout(() => document.getElementById(`reel-comment-${highlightId}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 200);
    return () => clearTimeout(t);
  }, [highlightId, loading]);

  const send = async () => {
    if (!text.trim() || !token) return;
    setSending(true);
    try {
      const r = await axios.post(`${API}/posts/${reel.id}/comments`, { content: text.trim(), mentions: mention.collect(text), mentions_map: mention.collectMap(text) }, { headers });
      setComments((p) => [{ ...r.data, user: r.data.user || { username: "Tú" } }, ...p]);
      setText(""); mention.reset(); onPosted?.(reel.id);
    } catch (_) { brunoToast.error(__t("No se pudo comentar")); }
    setSending(false);
  };

  return (
    <BottomSheet open={!!reel} onClose={onClose} title={`${comments.length} comentarios`} testid="reel-comments-sheet">
      <div className="flex-1 overflow-y-auto px-4 space-y-3 pb-2">
        {loading ? <div className="grid place-items-center py-10"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
          : comments.length === 0 ? <p className="text-center text-sm text-muted-foreground py-10">{__t("Sé el primero en comentar")}</p>
          : comments.map((c) => (
            <div key={c.id} id={`reel-comment-${c.id}`} className={`flex gap-2.5 rounded-xl transition-colors ${highlightId === c.id ? "bg-primary/10 ring-2 ring-primary/40 p-2 -mx-1" : ""}`} data-testid={`reel-comment-${c.id}`}>
              <div className="w-8 h-8 rounded-full bg-foreground/10 overflow-hidden shrink-0 grid place-items-center">
                {c.user?.avatar_url ? <img src={c.user.avatar_url} alt="" className="w-full h-full object-cover" /> : <User className="w-4 h-4 text-foreground/60" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-foreground/80">{c.user?.display_name || c.user?.username || "Usuario"}{c.user?.handle && <span className="ml-1 font-normal text-muted-foreground">@{c.user.handle}</span>}</p>
                <p className="text-sm leading-snug break-words"><MentionText text={c.content} resolve={resolverFor(c.mentions_map, mentionPool)} /></p>
                <TranslateButton text={c.content} compact testId={`translate-comment-${c.id}`} />
              </div>
              {token && (c.user_id === currentUserId || (reel.author?.id || reel.user_id) === currentUserId) && (
                <button
                  onClick={async () => {
                    try {
                      const r = await axios.delete(`${API}/posts/${reel.id}/comments/${c.id}`, { headers });
                      setComments((prev) => prev.filter((x) => x.id !== c.id && x.parent_id !== c.id));
                      onDeleted?.(reel.id, r.data?.comments_count);
                      brunoToast.success(__t("Comentario eliminado"));
                    } catch (_) { brunoToast.error(__t("No se pudo eliminar")); }
                  }}
                  className="self-start p-1.5 rounded-full text-muted-foreground hover:text-destructive hover:bg-destructive/10" aria-label={__t("Eliminar comentario")} data-testid={`reel-comment-delete-${c.id}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
      </div>
      <div className="relative px-3 py-2 border-t border-foreground/10 flex items-center gap-2">
        {mention.results.length > 0 && <div className="absolute left-3 right-3 bottom-full mb-1 z-10"><MentionSuggestions results={mention.results} onPick={(u) => mention.insert(u, setText)} testid="reel-comment-mention-picker" /></div>}
        <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key !== "Enter") return; e.preventDefault(); if (mention.results.length) mention.insert(mention.results[0], setText); else send(); }} placeholder={token ? __t("Añade un comentario… usa @ para mencionar") : __t("Inicia sesión para comentar")} disabled={!token}
          className="flex-1 h-10 rounded-full px-4 text-sm bg-foreground/[0.06] outline-none focus:ring-2 ring-primary/40" data-testid="reel-comment-input" />
        <button onClick={send} disabled={sending || !text.trim()} className="w-10 h-10 rounded-full bg-primary text-white grid place-items-center disabled:opacity-40" data-testid="reel-comment-send">
          {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        </button>
      </div>
    </BottomSheet>
  );
}

export function ReelLikersSheet({ reel, token, onClose, onFollow }) {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  useEffect(() => {
    if (!reel) return;
    setData(null);
    axios.get(`${API}/posts/${reel.id}/likes`, { headers }).then((r) => setData(r.data)).catch(() => setData({ total: 0, users: [] }));
  }, [reel?.id]);

  const follow = async (u) => {
    if (!token) return brunoToast.error(__t("Inicia sesión para seguir"));
    setData((d) => ({ ...d, users: d.users.map((x) => (x.id === u.id ? { ...x, is_following: !x.is_following } : x)) }));
    try { await axios.post(`${API}/users/${u.id}/follow`, {}, { headers }); onFollow?.(u.id, !u.is_following); }
    catch (_) { setData((d) => ({ ...d, users: d.users.map((x) => (x.id === u.id ? { ...x, is_following: u.is_following } : x)) })); }
  };

  return (
    <BottomSheet open={!!reel} onClose={onClose} title={data ? `${data.total} me gusta` : "Me gusta"} testid="reel-likers-sheet" height="60vh">
      <div className="flex-1 overflow-y-auto px-3 pb-4">
        {!data ? <div className="grid place-items-center py-10"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
          : data.users.length === 0 ? <p className="text-center text-sm text-muted-foreground py-10" data-testid="reel-likers-empty">{__t("Sé el primero en dar me gusta")}</p>
          : data.users.map((u) => (
            <div key={u.id} className="flex items-center gap-3 py-2" data-testid={`reel-liker-${u.id}`}>
              <button onClick={() => { onClose(); navigate(`/profile/${u.id}`); }} className="w-11 h-11 rounded-full overflow-hidden bg-muted shrink-0 grid place-items-center">
                {u.avatar_url ? <img src={u.avatar_url} alt="" className="w-full h-full object-cover" /> : <User className="w-5 h-5 text-muted-foreground" />}
              </button>
              <button onClick={() => { onClose(); navigate(`/profile/${u.id}`); }} className="flex-1 min-w-0 text-left">
                <p className="text-sm font-semibold truncate">{u.display_name || u.username || "Usuario"}</p>
                {u.username && <p className="text-xs text-muted-foreground truncate">@{u.username}</p>}
              </button>
              {!u.is_me && (
                <button onClick={() => follow(u)} className={`h-8 px-3 rounded-full text-xs font-semibold ${u.is_following ? "bg-foreground/[0.08]" : "bg-primary text-white"}`} data-testid={`reel-liker-follow-${u.id}`}>
                  {u.is_following ? __t("Siguiendo") : __t("Seguir")}
                </button>
              )}
            </div>
          ))}
      </div>
    </BottomSheet>
  );
}

const REPORT_REASONS = [["spam", __t("Spam o engaño")], ["harassment", __t("Acoso o bullying")], ["hate", __t("Odio o discriminación")], ["violence", __t("Violencia")], ["nudity", __t("Desnudez o contenido sexual")], ["misinformation", __t("Información falsa")], ["ip", __t("Infringe derechos de autor")], ["other", __t("Otro")]];

export function ReelOptionsSheet({ reel, token, currentUserId, onClose, onDeleted, onEdit, onHidden, onBlocked, onSave, onShare, onRemix }) {
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [blocking, setBlocking] = useState(false);
  if (!reel) return null;
  const authorId = reel.author?.id || reel.user_id;
  const isOwner = authorId === currentUserId;
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const needAuth = () => { if (!token) { brunoToast.error(__t("Inicia sesión para continuar")); return false; } return true; };
  const hasVideo = !!reel.video_url;
  const quickActions = (
    <div className={`grid ${hasVideo ? "grid-cols-3" : "grid-cols-2"} gap-2 mb-1`} data-testid="reel-quick-actions">
      <button onClick={() => { onSave?.(reel); onClose(); }} className={`h-16 rounded-2xl flex flex-col items-center justify-center gap-1 text-[11px] font-semibold px-1 text-center leading-tight ${reel.is_bookmarked ? "bg-primary/15 text-primary" : "bg-foreground/[0.05]"}`} data-testid="reel-save-btn" aria-pressed={!!reel.is_bookmarked}>
        <Bookmark className={`w-5 h-5 ${reel.is_bookmarked ? "fill-primary" : ""}`} /> {reel.is_bookmarked ? __t("Quitar de guardados") : __t("Guardar")}
      </button>
      <button onClick={() => { onClose(); onShare?.(reel); }} className="h-16 rounded-2xl bg-foreground/[0.05] flex flex-col items-center justify-center gap-1 text-[11px] font-semibold" data-testid="reel-share-btn">
        <Share2 className="w-5 h-5" /> {__t("Enviar")}
      </button>
      {hasVideo && (
        <button onClick={() => { onClose(); onRemix?.(reel); }} className="h-16 rounded-2xl bg-foreground/[0.05] flex flex-col items-center justify-center gap-1 text-[11px] font-semibold" data-testid="reel-remix-btn">
          <Layers className="w-5 h-5" /> {reel.remix_count ? `Remix · ${reel.remix_count}` : "Remix"}
        </button>
      )}
    </div>
  );
  const del = async () => {
    setBusy(true);
    try { await axios.delete(`${API}/posts/${reel.id}`, { headers }); brunoToast.success(__t("Publicación eliminada")); onDeleted?.(reel.id); onClose(); }
    catch (e) { brunoToast.error(__t("No se pudo eliminar"), { description: e?.response?.data?.detail }); }
    finally { setBusy(false); }
  };
  const report = async (reason) => {
    if (!needAuth()) return; setBusy(true);
    try { await axios.post(`${API}/reports`, { content_type: "post", content_id: reel.id, reason }, { headers }); brunoToast.success(__t("Reporte enviado. Gracias por ayudar a cuidar BRUNO")); onClose(); }
    catch (e) { brunoToast.error(e?.response?.data?.detail || "No se pudo enviar el reporte"); }
    finally { setBusy(false); }
  };
  const notInterested = async () => {
    if (!needAuth()) return; setBusy(true);
    try { await axios.post(`${API}/posts/${reel.id}/not-interested`, {}, { headers }); brunoToast.success(__t("Verás menos contenido como este")); onHidden?.(reel.id); onClose(); }
    catch (e) { brunoToast.error(e?.response?.data?.detail || "No se pudo ocultar"); }
    finally { setBusy(false); }
  };
  const block = async () => {
    if (!needAuth()) return; setBusy(true);
    try { const r = await axios.post(`${API}/users/${authorId}/block`, {}, { headers }); if (r.data?.blocked) { brunoToast.success(`Bloqueaste a @${reel.author?.username || "usuario"}`); onBlocked?.(authorId); } else brunoToast.info?.("Usuario desbloqueado"); onClose(); }
    catch (e) { brunoToast.error(e?.response?.data?.detail || "No se pudo bloquear"); }
    finally { setBusy(false); }
  };
  return (
    <BottomSheet open onClose={onClose} title={__t("Opciones")} testid="reel-options-sheet" height="auto">
      <div className="px-4 pt-1 space-y-1.5" style={{ paddingBottom: "calc(var(--nav-reserve, 72px) + 12px)" }}>
        {!confirm && !reporting && !blocking && quickActions}
        {isOwner ? (
          confirm ? (
            <div className="rounded-2xl bg-destructive/10 p-3" data-testid="reel-delete-confirm">
              <p className="text-sm font-medium mb-2">{__t("¿Eliminar esta publicación? Esta acción no se puede deshacer.")}</p>
              <div className="flex gap-2">
                <button onClick={() => setConfirm(false)} className="flex-1 h-10 rounded-full bg-foreground/[0.06] text-sm">{__t("Cancelar")}</button>
                <button onClick={del} disabled={busy} className="flex-1 h-10 rounded-full bg-destructive text-white text-sm font-semibold" data-testid="reel-delete-confirm-btn">{busy ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : __t("Eliminar")}</button>
              </div>
            </div>
          ) : (
            <>
              <button onClick={() => { onClose(); onEdit?.(reel); }} className="w-full h-12 rounded-2xl bg-foreground/[0.05] flex items-center gap-3 px-4 text-sm" data-testid="reel-edit-btn"><Pencil className="w-4 h-4" /> {__t("Editar publicación")}</button>
              <button onClick={() => setConfirm(true)} className="w-full h-12 rounded-2xl bg-foreground/[0.05] flex items-center gap-3 px-4 text-sm text-destructive" data-testid="reel-delete-btn"><Trash2 className="w-4 h-4" /> {__t("Eliminar publicación")}</button>
            </>
          )
        ) : (
          <>
            {reporting ? (
              <div className="rounded-2xl bg-foreground/[0.04] p-3 space-y-1.5" data-testid="reel-report-reasons">
                <p className="text-xs font-semibold text-muted-foreground mb-1">{__t("¿Por qué reportas esta publicación?")}</p>
                {REPORT_REASONS.map(([id, label]) => <button key={id} onClick={() => report(id)} disabled={busy} className="w-full h-10 rounded-xl bg-background text-sm text-left px-3 hover:bg-foreground/[0.06]" data-testid={`reel-report-reason-${id}`}>{label}</button>)}
                <button onClick={() => setReporting(false)} className="w-full h-9 text-xs text-muted-foreground">{__t("Cancelar")}</button>
              </div>
            ) : blocking ? (
              <div className="rounded-2xl bg-destructive/10 p-3" data-testid="reel-block-confirm">
                <p className="text-sm font-medium mb-2">{__t("¿Bloquear a @")}{reel.author?.username || "usuario"}{__t("? Dejarán de verse mutuamente y no podrá contactarte.")}</p>
                <div className="flex gap-2"><button onClick={() => setBlocking(false)} className="flex-1 h-10 rounded-full bg-foreground/[0.06] text-sm">{__t("Cancelar")}</button><button onClick={block} disabled={busy} className="flex-1 h-10 rounded-full bg-destructive text-white text-sm font-semibold" data-testid="reel-block-confirm-btn">{busy ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : "Bloquear"}</button></div>
              </div>
            ) : (
              <>
                <button onClick={() => setReporting(true)} className="w-full h-12 rounded-2xl bg-foreground/[0.05] flex items-center gap-3 px-4 text-sm" data-testid="reel-report-btn"><Flag className="w-4 h-4" /> {__t("Reportar")}</button>
                <button onClick={notInterested} disabled={busy} className="w-full h-12 rounded-2xl bg-foreground/[0.05] flex items-center gap-3 px-4 text-sm" data-testid="reel-not-interested-btn"><EyeOff className="w-4 h-4" /> {__t("No me interesa")}</button>
                <button onClick={() => setBlocking(true)} className="w-full h-12 rounded-2xl bg-foreground/[0.05] flex items-center gap-3 px-4 text-sm text-destructive" data-testid="reel-block-btn"><Ban className="w-4 h-4" /> Bloquear a @{reel.author?.username || "usuario"}</button>
              </>
            )}
          </>
        )}
      </div>
    </BottomSheet>
  );
}

export function ReelShareSheet({ reel, token, onClose }) {
  const [chats, setChats] = useState(null);
  const [sentTo, setSentTo] = useState({});
  const [imgSheet, setImgSheet] = useState(false);
  const [dl, setDl] = useState(null);
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  useEffect(() => {
    if (!token) { setChats([]); return; }
    axios.get(`${API}/chats`, { headers }).then((r) => setChats((Array.isArray(r.data) ? r.data : []).filter((c) => c.other_participants?.length).slice(0, 20))).catch(() => setChats([]));
  }, [token]);
  if (!reel) return null;
  const url = `${process.env.REACT_APP_BACKEND_URL}/api/share/p/${reel.id}`;
  const appUrl = `${window.location.origin}/reels?id=${reel.id}`;
  const copy = async () => { try { await navigator.clipboard.writeText(appUrl); brunoToast.success(__t("Link copiado")); } catch (_) { brunoToast.error(__t("No se pudo copiar")); } onClose(); };
  const native = async () => {
    if (navigator.share) { try { await navigator.share({ title: __t("Reel en BRUNO"), text: reel.content || "", url }); } catch (_) { /* cancelled */ } }
    else copy();
    onClose();
  };
  const sendToChat = async (chat) => {
    if (sentTo[chat.id]) return;
    setSentTo((s) => ({ ...s, [chat.id]: "sending" }));
    const who = reel.author?.username || reel.author?.name || "usuario";
    try {
      await axios.post(`${API}/chats/${chat.id}/messages`, {
        content: `🎬 Reel de @${who}: ${appUrl}`,
        message_type: "reel",
        attachments: [{ type: "reel", post_id: reel.id, url: appUrl, poster_url: reel.poster_url || reel.thumbnail_url || reel.image_url || null, caption: (reel.content || "").slice(0, 120), author_name: who, kind: reel.kind || (reel.video_url ? "video" : "post") }],
      }, { headers });
      setSentTo((s) => ({ ...s, [chat.id]: "sent" }));
      brunoToast.success(`Enviado a ${chat.other_participants[0]?.display_name || chat.other_participants[0]?.username}`);
    } catch (_) { setSentTo((s) => ({ ...s, [chat.id]: undefined })); brunoToast.error(__t("No se pudo enviar")); }
  };
  const shareText = `${(reel.content || "Mira este reel").slice(0, 80)} · vía BRUNO`;
  const renderCover = async ({ bgColor, phrase, withRef }) => {
    const link = withRef ? withRef(url) : url;
    const blob = await renderReelCover(reel, { url: link, phrase, bgColor });
    return { blob, name: `bruno-reel-${reel.id.slice(0, 8)}.png`, text: shareText, link, label: reel.content || "Reel", targetId: reel.id };
  };
  const downloadWithSeal = async () => {
    if (dl) return;
    setDl(0);
    try {
      const { data } = await axios.get(`${API}/reels/${reel.id}/download`, { params: { seal: getCustomSeal() || undefined } });
      if (data.watermarked) {
        const r = await fetch(data.url); const blob = await r.blob();
        await shareBlob(blob, data.filename, shareText);
      } else if (canWatermarkInBrowser()) {
        const { blob, ext } = await watermarkVideo(data.url, { onProgress: (p) => setDl(Math.round(p * 100)) });
        await shareBlob(blob, data.filename.replace(/\.mp4$/, `.${ext}`), shareText);
      } else {
        window.open(data.url, "_blank", "noopener");
      }
      brunoToast.success(__t("Video con sello BRUNO listo"));
      onClose();
    } catch (e) { brunoToast.error(__t("No se pudo preparar el video"), { description: e?.message }); }
    finally { setDl(null); }
  };
  const ext = (href) => () => { window.open(href, "_blank", "noopener"); onClose(); };
  const opts = [
    { id: "native", label: __t("Compartir…"), Icon: Share2, run: native, color: "#ff6a00" },
    { id: "copy", label: __t("Copiar link"), Icon: Link2, run: copy, color: "#474747" },
    { id: "wa", label: "WhatsApp", Icon: MessageSquare, run: ext(`https://wa.me/?text=${encodeURIComponent(`${shareText} ${url}`)}`), color: "#25D366" },
    { id: "tg", label: __t("Telegram"), Icon: Send, run: ext(`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(shareText)}`), color: "#229ED9" },
    { id: "x", label: "X", Icon: X, run: ext(`https://twitter.com/intent/tweet?url=${encodeURIComponent(url)}&text=${encodeURIComponent(shareText)}`), color: "#111111" },
    { id: "fb", label: __t("Facebook"), Icon: Layers, run: ext(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`), color: "#1877F2" },
    { id: "hive", label: "HIVE", Icon: Hexagon, run: () => { navigator.clipboard?.writeText(url).catch(() => {}); window.open(`${HIVE_SHARE_URL}${encodeURIComponent(url)}&text=${encodeURIComponent(shareText)}`, "_blank", "noopener,noreferrer"); }, color: "#ff6a00" },
    { id: "mail", label: __t("Correo"), Icon: Flag, run: ext(`mailto:?subject=${encodeURIComponent("Reel en BRUNO")}&body=${encodeURIComponent(`${shareText}\n${url}`)}`), color: "#7a7674" },
    { id: "sms", label: "SMS", Icon: MessageSquare, run: ext(`sms:?&body=${encodeURIComponent(`${shareText} ${url}`)}`), color: "#34C759" },
    { id: "image", label: __t("Portada IG"), Icon: ImageIcon, run: () => setImgSheet(true), color: "#E1306C" },
    ...(reel.video_url ? [{ id: "download", label: dl == null ? "Video + sello" : `${dl}%`, Icon: Download, run: downloadWithSeal, color: "#474747" }] : []),
  ];
  return (
    <BottomSheet open onClose={onClose} title={__t("Enviar a")} testid="reel-share-sheet" height="auto">
      {token && (
        <div className="px-4 pt-1 pb-2" data-testid="reel-share-contacts">
          <p className="text-[11px] uppercase tracking-wider text-muted-foreground mb-2">{__t("Enviar por chat")}</p>
          {chats === null ? <div className="py-3 grid place-items-center"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
            : chats.length === 0 ? <p className="text-xs text-muted-foreground py-2" data-testid="reel-share-no-chats">{__t("Aún no tienes chats. Escríbele a alguien desde su perfil.")}</p>
            : (
              <div className="flex gap-3 overflow-x-auto scrollbar-none pb-1">
                {chats.map((c) => { const p = c.other_participants[0]; const st = sentTo[c.id]; return (
                  <button key={c.id} onClick={() => sendToChat(c)} disabled={!!st} className="flex flex-col items-center gap-1 shrink-0 w-16 active:scale-95 transition-transform" data-testid={`reel-share-chat-${c.id}`}>
                    <div className="relative w-12 h-12 rounded-full overflow-hidden bg-muted grid place-items-center">
                      {p.avatar_url ? <img src={p.avatar_url} alt="" className="w-full h-full object-cover" /> : <User className="w-5 h-5 text-muted-foreground" />}
                      {st === "sent" && <span className="absolute inset-0 bg-primary/85 grid place-items-center text-white"><Check className="w-5 h-5" strokeWidth={3} /></span>}
                      {st === "sending" && <span className="absolute inset-0 bg-black/40 grid place-items-center"><Loader2 className="w-4 h-4 text-white animate-spin" /></span>}
                    </div>
                    <span className="text-[10px] truncate w-full text-center">{st === "sent" ? "Enviado" : (p.display_name || p.username)}</span>
                  </button>
                ); })}
              </div>
            )}
        </div>
      )}
      <div className="px-5 pt-1 pb-2 flex items-center gap-2 text-[11px] text-muted-foreground" data-testid="reel-share-brand">
        <img src="/brand/icon-orange.png" alt="" className="h-4 w-auto" /> {__t("Compartir rápido · el enlace lleva el sello BRUNO")}
      </div>
      <ShareImageSheet open={imgSheet} onClose={() => setImgSheet(false)} title={__t("Portada del reel")} defaultColor="#474747" defaultPhrase={reel.content || ""} formats={["story"]} render={renderCover} kind="reel" />
      <div className="grid grid-cols-4 gap-2 px-4 pb-6" data-testid="reel-share-quick">
        {opts.map((o) => (
          <button key={o.id} onClick={o.run} className="flex flex-col items-center gap-1.5 rounded-2xl p-2 active:scale-95 transition-transform hover:bg-foreground/[0.04]" data-testid={`reel-share-${o.id}`}>
            <div className="w-12 h-12 rounded-full grid place-items-center text-white shadow-md" style={{ backgroundColor: o.color, boxShadow: `0 6px 16px -6px ${o.color}99` }}><o.Icon className="w-5 h-5" /></div>
            <span className="text-[10px] font-medium leading-none">{o.label}</span>
          </button>
        ))}
      </div>
    </BottomSheet>
  );
}

export function ReelHistorySheet({ open, token, onClose, onPick }) {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const swipe = React.useRef({});
  const headers = { Authorization: `Bearer ${token}` };
  useEffect(() => {
    if (!open || !token) return;
    setLoading(true); setConfirmClear(false);
    axios.get(`${API}/posts/history/videos`, { headers })
      .then((r) => setItems((r.data || []).map(normalizeReel))).catch(() => setItems([])).finally(() => setLoading(false));
  }, [open, token]);
  const [retention, setRetention] = useState(null);
  useEffect(() => { if (!open || !token) return; axios.get(`${API}/settings/preferences`, { headers }).then((r) => setRetention(r.data?.watch_history || null)).catch(() => {}); }, [open, token]);
  const removeOne = async (id) => {
    setItems((prev) => prev.filter((r) => r.id !== id));
    try { await axios.delete(`${API}/posts/history/videos?post_id=${id}`, { headers }); window.dispatchEvent(new Event("bruno:watch-history-changed")); } catch (_) { brunoToast.error(__t("No se pudo quitar del historial")); }
  };
  const clearAll = async () => {
    try { await axios.delete(`${API}/posts/history/videos`, { headers }); setItems([]); setConfirmClear(false); window.dispatchEvent(new Event("bruno:watch-history-changed")); brunoToast.success(__t("Historial limpiado")); }
    catch (_) { brunoToast.error(__t("No se pudo limpiar el historial")); }
  };
  const onTouchStart = (id) => (e) => { swipe.current[id] = { x: e.touches[0].clientX, y: e.touches[0].clientY }; };
  const onTouchEnd = (id) => (e) => {
    const s = swipe.current[id]; if (!s) return;
    const dx = e.changedTouches[0].clientX - s.x, dy = e.changedTouches[0].clientY - s.y;
    delete swipe.current[id];
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) { e.preventDefault(); removeOne(id); }
  };
  return (
    <BottomSheet open={open} onClose={onClose} title={__t("Historial de reels")} testid="reel-history-sheet" height="72vh">
      {token && retention && (
        <p className="px-4 pb-1 text-[11px] text-muted-foreground" data-testid="reel-history-retention">
          {retention.enabled === false ? __t("Historial desactivado") : `${__t("Privado · se borra solo a los")} ${retention.retention_days} ${__t("días")}`} · <button type="button" onClick={() => { onClose(); navigate("/settings"); }} className="text-primary font-semibold">{__t("Configuración")}</button>
        </p>
      )}
      {token && items.length > 0 && (
        <div className="px-4 pb-2 flex items-center justify-between gap-2">
          <p className="text-[11px] text-muted-foreground">{__t("Desliza un reel hacia el lado para quitarlo")}</p>
          {confirmClear ? (
            <div className="flex items-center gap-1.5">
              <button onClick={() => setConfirmClear(false)} className="h-8 px-3 rounded-full bg-foreground/[0.06] text-xs">{__t("Cancelar")}</button>
              <button onClick={clearAll} className="h-8 px-3 rounded-full bg-destructive text-white text-xs font-semibold" data-testid="reel-history-clear-confirm">{__t("Limpiar todo")}</button>
            </div>
          ) : (
            <button onClick={() => setConfirmClear(true)} className="h-8 px-3 rounded-full bg-foreground/[0.06] text-xs inline-flex items-center gap-1" data-testid="reel-history-clear-btn"><Trash2 className="w-3.5 h-3.5" /> {__t("Limpiar")}</button>
          )}
        </div>
      )}
      {!token ? <p className="text-center text-sm text-muted-foreground py-10">{__t("Inicia sesión para ver tu historial")}</p>
        : loading ? <div className="grid place-items-center py-10"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
        : items.length === 0 ? <div className="flex flex-col items-center py-12 text-muted-foreground" data-testid="reel-history-empty"><Clock className="w-8 h-8 mb-2" /><p className="text-sm">{retention && retention.enabled === false ? __t("El historial está desactivado en Configuración") : __t("Aún no has visto reels")}</p></div>
        : (
          <div className="grid grid-cols-3 gap-1.5 px-3 pb-4 overflow-y-auto">
            {items.map((r) => (
              <div key={r.id} className="relative aspect-[9/14] rounded-xl overflow-hidden bg-black no-glass group" onTouchStart={onTouchStart(r.id)} onTouchEnd={onTouchEnd(r.id)} data-testid={`reel-history-item-${r.id}`}>
                <button onClick={() => onPick(r)} className="absolute inset-0 w-full h-full text-left">
                  {(r.poster_url || r.thumbnail_url || r.image_url) ? <img src={r.poster_url || r.thumbnail_url || r.image_url} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full grid place-items-center"><Play className="w-6 h-6 text-white/70" /></div>}
                  <div className="absolute inset-x-0 bottom-0 p-1.5 bg-gradient-to-t from-black/70 to-transparent">
                    <p className="text-white text-[10px] font-semibold truncate">@{r.author?.username || r.author?.name}</p>
                    <p className="text-white/70 text-[9px]">{r.completed ? __t("Visto completo") : r.resume_position > 0 ? `${__t("Quedaste en")} ${Math.floor(r.resume_position / 60)}:${String(Math.floor(r.resume_position % 60)).padStart(2, "0")}` : __t("Visto")}</p>
                  </div>
                  <span className="absolute left-0 right-0 bottom-0 h-[3px] bg-white/20"><span className="block h-full bg-primary" style={{ width: `${r.completed ? 100 : r.resume_pct || 0}%` }} /></span>
                </button>
                <button onClick={(e) => { e.stopPropagation(); removeOne(r.id); }} className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/60 text-white grid place-items-center" aria-label={__t("Quitar del historial")} data-testid={`reel-history-remove-${r.id}`}><X className="w-3.5 h-3.5" /></button>
              </div>
            ))}
          </div>
        )}
    </BottomSheet>
  );
}

export function ReelEditSheet({ reel, token, onClose, onSaved }) {
  const [content, setContent] = useState(reel?.content || "");
  const [style, setStyle] = useState(reel?.text_style || { bg: "ember", font: "sans", align: "center", emoji: null });
  const [saving, setSaving] = useState(false);
  if (!reel) return null;
  const isText = reel.kind === "text";
  const save = async () => {
    setSaving(true);
    try {
      const r = await axios.put(`${API}/posts/${reel.id}`, { content, text_style: isText ? style : undefined }, { headers: { Authorization: `Bearer ${token}` } });
      onSaved?.(reel.id, { content: r.data?.content ?? content, text_style: r.data?.text_style ?? (isText ? style : reel.text_style) });
      brunoToast.success(__t("Publicación actualizada")); onClose();
    } catch (e) { brunoToast.error(__t("No se pudo guardar"), { description: e?.response?.data?.detail }); }
    finally { setSaving(false); }
  };
  return (
    <BottomSheet open onClose={onClose} title={__t("Editar publicación")} testid="reel-edit-sheet" height="85vh">
      <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-3">
        <textarea value={content} onChange={(e) => setContent(e.target.value)} rows={4} maxLength={2200} placeholder={__t("Escribe algo…")} className="w-full rounded-2xl bg-foreground/[0.05] p-3 text-sm outline-none resize-none" data-testid="reel-edit-content" />
        {isText && <TextStylePicker value={style} onChange={setStyle} text={content} />}
      </div>
      <div className="px-4 pb-5 pt-2 border-t border-border/40 flex gap-2">
        <button onClick={onClose} className="flex-1 h-11 rounded-full bg-foreground/[0.06] text-sm">{__t("Cancelar")}</button>
        <button onClick={save} disabled={saving || (!content.trim() && isText)} className="flex-1 h-11 rounded-full bg-primary text-white text-sm font-semibold disabled:opacity-50" data-testid="reel-edit-save">{saving ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : __t("Guardar")}</button>
      </div>
    </BottomSheet>
  );
}

export function ReelRemixSheet({ reel, onClose, onPick }) {
  if (!reel) return null;
  const opts = [
    { id: "duet", label: __t("Dúo"), hint: __t("Pantalla dividida: el original y tú, grabados juntos"), Icon: Columns2 },
    { id: "stitch", label: __t("Stitch"), hint: __t("Recorta hasta 5s del original y añade tu parte"), Icon: Scissors },
  ];
  return (
    <BottomSheet open onClose={onClose} title={__t("Remix")} testid="reel-remix-sheet" height="auto">
      <div className="px-4 pb-5 space-y-2">
        {opts.map((o) => (
          <button key={o.id} onClick={() => onPick(o.id)} className="w-full flex items-center gap-3 rounded-2xl p-3 bg-foreground/[0.05] active:scale-[0.98] transition-transform text-left" data-testid={`reel-remix-${o.id}`}>
            <div className="w-11 h-11 rounded-xl bg-primary/15 text-primary grid place-items-center shrink-0"><o.Icon className="w-5 h-5" /></div>
            <div className="min-w-0"><p className="text-sm font-semibold">{o.label}</p><p className="text-[11px] text-muted-foreground">{o.hint}</p></div>
          </button>
        ))}
        {reel.remix_count > 0 && (
          <button onClick={() => onPick("list")} className="w-full flex items-center justify-center gap-2 h-10 rounded-full bg-foreground/[0.05] text-xs font-medium" data-testid="reel-remix-list-btn"><Layers className="w-4 h-4" /> {__t("Ver")} {reel.remix_count} remix{reel.remix_count === 1 ? "" : "es"} {__t("de este reel")}</button>
        )}
      </div>
    </BottomSheet>
  );
}

export function ReelRemixesSheet({ sourceId, token, onClose, onPick }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!sourceId) return;
    setLoading(true);
    axios.get(`${API}/posts/${sourceId}/remixes`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then((r) => setItems((r.data || []).map(normalizeReel))).catch(() => setItems([])).finally(() => setLoading(false));
  }, [sourceId]);
  return (
    <BottomSheet open={!!sourceId} onClose={onClose} title={__t("Remixes")} testid="reel-remixes-sheet" height="62vh">
      {loading ? <div className="grid place-items-center py-10"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
        : items.length === 0 ? <p className="text-center text-sm text-muted-foreground py-10">{__t("Aún no hay dúos ni stitches")}</p>
        : (
          <div className="grid grid-cols-3 gap-1.5 px-3 pb-4 overflow-y-auto">
            {items.map((r) => (
              <button key={r.id} onClick={() => onPick(r)} className="relative aspect-[9/14] rounded-xl overflow-hidden bg-black no-glass" data-testid={`reel-remix-item-${r.id}`}>
                {(r.poster_url || r.thumbnail_url) && <img src={r.poster_url || r.thumbnail_url} alt="" className="w-full h-full object-cover" />}
                <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded-full bg-black/55 text-white text-[9px] px-1.5 py-0.5">{r.remix?.type === "duet" ? <Columns2 className="w-2.5 h-2.5" /> : <Scissors className="w-2.5 h-2.5" />}{r.remix?.type === "duet" ? __t("Dúo") : __t("Stitch")}</span>
                <div className="absolute inset-x-0 bottom-0 p-1.5 bg-gradient-to-t from-black/70 to-transparent text-left"><p className="text-white text-[10px] font-semibold truncate">@{r.author?.username || r.author?.name}</p></div>
              </button>
            ))}
          </div>
        )}
    </BottomSheet>
  );
}

export function ReelSoundSheet({ reel, token, onClose, onPick }) {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [playing, setPlaying] = useState(false);
  const audioRef = React.useRef(null);
  useEffect(() => () => { audioRef.current?.pause(); }, []);
  const togglePreview = () => {
    const url = data?.sound?.url;
    if (!url) return brunoToast.error(__t("Este sonido no tiene audio para previsualizar"));
    if (!audioRef.current) { audioRef.current = new Audio(url); audioRef.current.onended = () => setPlaying(false); audioRef.current.onerror = () => { setPlaying(false); brunoToast.error(__t("No se pudo reproducir el sonido")); }; }
    if (playing) { audioRef.current.pause(); setPlaying(false); }
    else { audioRef.current.play().then(() => setPlaying(true)).catch(() => brunoToast.error(__t("No se pudo reproducir el sonido"))); }
  };
  useEffect(() => {
    if (!reel) return;
    setLoading(true);
    axios.get(`${API}/posts/sound/${reel.sound_source_id || reel.id}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then((r) => setData({ ...r.data, posts: (r.data.posts || []).map(normalizeReel) })).catch(() => setData(null)).finally(() => setLoading(false));
  }, [reel?.id]);
  if (!reel) return null;
  const sound = data?.sound;
  return (
    <BottomSheet open onClose={onClose} title={__t("Sonido")} testid="reel-sound-sheet" height="70vh">
      {loading ? <div className="grid place-items-center py-10"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div> : (
        <div className="flex-1 overflow-y-auto">
          <div className="px-4 pb-3 flex items-center gap-3">
            <button onClick={togglePreview} className={`w-16 h-16 rounded-2xl bg-zinc-900 grid place-items-center overflow-hidden reel-disc shrink-0 relative ${playing ? "" : "[animation-play-state:paused]"}`} data-testid="reel-sound-preview-btn" aria-label={playing ? __t("Pausar") : __t("Escuchar")}>
              {sound?.author?.avatar_url ? <img src={sound.author.avatar_url} alt="" className="w-9 h-9 rounded-full object-cover" /> : <Music2 className="w-6 h-6 text-white" />}
              <span className="absolute inset-0 grid place-items-center bg-black/35">{playing ? <Pause className="w-5 h-5 text-white fill-white" /> : <Play className="w-5 h-5 text-white fill-white ml-0.5" />}</span>
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold truncate" data-testid="reel-sound-name">{sound?.name || "Sonido original"}</p>
              <p className="text-xs text-muted-foreground truncate">@{sound?.author?.username || sound?.author?.name || "usuario"} · {sound?.uses || 0} {sound?.uses === 1 ? "video lo usa" : "videos lo usan"}</p>
            </div>
          </div>
          <div className="px-4 pb-3 flex gap-2">
            <button onClick={() => { onClose(); navigate(`/camera?sound=${sound?.source_post_id || reel.id}`); }} className="flex-1 h-12 rounded-full bg-primary text-white font-semibold text-sm inline-flex items-center justify-center gap-2 active:scale-[0.98]" data-testid="reel-use-sound-btn">
              <Video className="w-4 h-4" /> {__t("Usar este sonido")}
            </button>
            <button onClick={() => { onClose(); navigate(`/sound/${sound?.source_post_id || reel.id}`); }} className="h-12 px-4 rounded-full bg-foreground/[0.06] text-sm font-medium" data-testid="reel-sound-page-btn">{__t("Ver página")}</button>
          </div>
          <div className="grid grid-cols-3 gap-1.5 px-3 pb-4">
            {(data?.posts || []).map((r) => (
              <button key={r.id} onClick={() => onPick(r)} className="relative aspect-[9/14] rounded-xl overflow-hidden bg-black no-glass" data-testid={`reel-sound-item-${r.id}`}>
                {(r.poster_url || r.thumbnail_url) ? <img src={r.poster_url || r.thumbnail_url} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full grid place-items-center"><Play className="w-6 h-6 text-white/70" /></div>}
                {r.id === sound?.source_post_id && <span className="absolute top-1.5 left-1.5 rounded-full bg-primary text-white text-[9px] px-1.5 py-0.5">{__t("Original")}</span>}
                <div className="absolute inset-x-0 bottom-0 p-1.5 bg-gradient-to-t from-black/70 to-transparent text-left"><p className="text-white text-[10px] font-semibold truncate">@{r.author?.username || r.author?.name}</p></div>
              </button>
            ))}
          </div>
        </div>
      )}
    </BottomSheet>
  );
}
