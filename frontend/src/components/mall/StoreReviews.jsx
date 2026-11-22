/* Reseñas de tienda: estrellas + comentario. Solo quien ya compró o pidió en la tienda (pedido entregado) puede reseñar; la tienda puede responder. */
import React, { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { Star, MessageSquareReply, Loader2, Trash2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";

const API = process.env.REACT_APP_BACKEND_URL + "/api";
const detail = (e) => { const d = e?.response?.data?.detail; return (d && (d.message || (typeof d === "string" ? d : null))) || null; };

export const Stars = ({ value = 0, size = "w-3.5 h-3.5", onChange, testid }) => (
  <span className="inline-flex items-center gap-0.5" data-testid={testid}>
    {[1, 2, 3, 4, 5].map((n) => (
      <button key={n} type="button" disabled={!onChange} onClick={() => onChange?.(n)} className={onChange ? "cursor-pointer" : "cursor-default"} aria-label={`${n}`} data-testid={testid ? `${testid}-${n}` : undefined}>
        <Star className={`${size} ${n <= Math.round(value) ? "fill-amber-400 text-amber-400" : "text-muted-foreground/40"}`} />
      </button>
    ))}
  </span>
);

/** Resumen compacto «4.8 ★ (12)» para encabezados, tarjetas y tiles. */
export const RatingBadge = ({ store, className = "", light = false }) => {
  if (!store?.rating_count) return null;
  return <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${light ? "text-white" : className.includes("text-") ? "" : "text-foreground"} ${className}`} data-testid={`store-rating-${store.id}`}><Star className="w-3 h-3 fill-amber-400 text-amber-400" />{Number(store.rating_avg).toFixed(1)}<span className="opacity-70 font-normal">({store.rating_count})</span></span>;
};

const ReviewForm = ({ storeId, pending, onDone, H }) => {
  const [orderId, setOrderId] = useState(pending[0]?.order_id || "");
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!rating) return brunoToast.error(__t("Elige de 1 a 5 estrellas"));
    setBusy(true);
    try { await axios.post(`${API}/mall/stores/${storeId}/reviews`, { order_id: orderId, rating, comment: comment || null }, H); brunoToast.success(__t("¡Gracias por tu reseña!")); onDone(); }
    catch (e) { brunoToast.error(detail(e) || __t("No se pudo publicar la reseña")); }
    finally { setBusy(false); }
  };
  return (
    <div className="rounded-2xl border bg-card/70 backdrop-blur p-3 space-y-2" data-testid="review-form">
      <p className="text-sm font-semibold">{__t("¿Cómo fue tu experiencia?")}</p>
      {pending.length > 1 && <select value={orderId} onChange={(e) => setOrderId(e.target.value)} className="w-full h-9 rounded-xl border bg-background px-2 text-xs" data-testid="review-order-select">{pending.map((o) => <option key={o.order_id} value={o.order_id}>Pedido {o.code} · {o.items.join(", ")}</option>)}</select>}
      {pending.length === 1 && <p className="text-[11px] text-muted-foreground">Pedido {pending[0].code} · {pending[0].items.join(", ")}</p>}
      <Stars value={rating} size="w-7 h-7" onChange={setRating} testid="review-stars" />
      <Textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={500} rows={3} placeholder={__t("Cuéntale a otros clientes (opcional)")} data-testid="review-comment" />
      <Button size="sm" className="rounded-full" disabled={busy} onClick={send} data-testid="review-submit">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : __t("Publicar reseña")}</Button>
    </div>
  );
};

const ReviewItem = ({ r, isOwner, mine, H, onChanged }) => {
  const [reply, setReply] = useState("");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const sendReply = async () => { setBusy(true); try { await axios.post(`${API}/mall/reviews/${r.id}/reply`, { text: reply }, H); setOpen(false); setReply(""); onChanged(); } catch (e) { brunoToast.error(detail(e) || __t("No se pudo responder")); } finally { setBusy(false); } };
  const remove = async () => { if (!window.confirm(__t("¿Retirar tu reseña?"))) return; try { await axios.delete(`${API}/mall/reviews/${r.id}`, H); onChanged(); } catch (e) { brunoToast.error(detail(e) || __t("No se pudo retirar")); } };
  return (
    <li className="py-3 border-b border-border/50 last:border-0" data-testid={`review-${r.id}`}>
      <div className="flex items-start gap-2.5">
        <div className="w-9 h-9 rounded-full bg-muted overflow-hidden shrink-0">{r.user.avatar_url && <img src={r.user.avatar_url} alt="" className="w-full h-full object-cover" />}</div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2"><p className="text-sm font-semibold truncate">{r.user.name}{r.user.username ? <span className="text-muted-foreground font-normal"> · @{r.user.username}</span> : ""}</p><Stars value={r.rating} /></div>
          <p className="text-[10px] text-muted-foreground">{new Date(r.created_at).toLocaleDateString("es", { dateStyle: "medium" })} · {__t("compra verificada")} · {r.order_code}</p>
          {r.comment && <p className="text-sm mt-1 whitespace-pre-line break-words">{r.comment}</p>}
          {r.reply && <div className="mt-2 rounded-xl bg-primary/5 border border-primary/20 p-2 text-xs" data-testid={`review-reply-${r.id}`}><p className="font-semibold text-primary mb-0.5">{__t("Respuesta de la tienda")}</p><p className="whitespace-pre-line break-words">{r.reply.text}</p></div>}
          <div className="flex gap-2 mt-1.5">
            {isOwner && !r.reply && !open && <button onClick={() => setOpen(true)} className="text-[11px] text-primary font-semibold inline-flex items-center gap-1" data-testid={`review-reply-btn-${r.id}`}><MessageSquareReply className="w-3 h-3" />{__t("Responder")}</button>}
            {mine && <button onClick={remove} className="text-[11px] text-muted-foreground inline-flex items-center gap-1" data-testid={`review-delete-${r.id}`}><Trash2 className="w-3 h-3" />{__t("Retirar")}</button>}
          </div>
          {open && <div className="mt-2 space-y-1.5"><Textarea value={reply} onChange={(e) => setReply(e.target.value)} maxLength={400} rows={2} placeholder={__t("Gracias por tu visita…")} data-testid={`review-reply-input-${r.id}`} /><div className="flex gap-2"><Button size="sm" className="rounded-full h-8" disabled={busy || !reply.trim()} onClick={sendReply} data-testid={`review-reply-send-${r.id}`}>{__t("Enviar")}</Button><Button size="sm" variant="ghost" className="rounded-full h-8" onClick={() => setOpen(false)}>{__t("Cancelar")}</Button></div></div>}
        </div>
      </div>
    </li>
  );
};

export const StoreReviews = ({ store, onSummary }) => {
  const { token, user } = useAuth();
  const H = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
  const [data, setData] = useState(null);
  const [elig, setElig] = useState(null);
  const load = useCallback(async () => {
    try { const r = await axios.get(`${API}/mall/stores/${store.id}/reviews`, H); setData(r.data); onSummary?.(r.data.summary); } catch { setData({ reviews: [], summary: {}, is_owner: false, my_review_ids: [] }); }
    if (token && !store.is_owner) { try { const e = await axios.get(`${API}/mall/stores/${store.id}/reviews/eligibility`, H); setElig(e.data); } catch { setElig(null); } }
    // eslint-disable-next-line
  }, [store.id, token]);
  useEffect(() => { load(); }, [load]);
  if (!data) return null;
  const s = data.summary || {};
  const dist = s.rating_dist || {};
  return (
    <section id="reviews" className="scroll-mt-20" data-testid="store-reviews">
      <div className="flex items-center justify-between mb-3"><h2 className="text-base md:text-lg font-bold">{__t("Reseñas")}</h2>{s.rating_count > 0 && <span className="inline-flex items-center gap-1.5 text-sm font-bold" data-testid="reviews-avg"><Star className="w-4 h-4 fill-amber-400 text-amber-400" />{Number(s.rating_avg).toFixed(1)}<span className="text-muted-foreground font-normal text-xs">· {s.rating_count} {s.rating_count === 1 ? __t("reseña") : __t("reseñas")}</span></span>}</div>
      {s.rating_count > 0 && (
        <div className="rounded-2xl border bg-card/70 backdrop-blur p-3 mb-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 items-center text-[11px]" data-testid="reviews-distribution">
          {[5, 4, 3, 2, 1].map((n) => <React.Fragment key={n}><span className="inline-flex items-center gap-0.5 w-6">{n}<Star className="w-3 h-3 fill-amber-400 text-amber-400" /></span><div className="h-2 rounded-full bg-muted overflow-hidden"><div className="h-full bg-amber-400" style={{ width: `${s.rating_count ? (100 * (dist[String(n)] || 0)) / s.rating_count : 0}%` }} /></div></React.Fragment>)}
        </div>
      )}
      {elig?.can_review && <div className="mb-3"><ReviewForm storeId={store.id} pending={elig.pending_orders} H={H} onDone={load} /></div>}
      {user && !store.is_owner && elig && !elig.can_review && <p className="text-[11px] text-muted-foreground mb-3" data-testid="reviews-rule">{__t("Solo quien ya compró o pidió en esta tienda puede dejar una reseña (una por pedido entregado).")}</p>}
      {data.reviews.length === 0 ? <p className="text-sm text-muted-foreground rounded-2xl border bg-card/60 p-4 text-center" data-testid="reviews-empty">{__t("Aún no hay reseñas. Las dejan los clientes tras recibir su pedido.")}</p> : (
        <ul className="rounded-3xl border bg-card/70 backdrop-blur-md px-4">{data.reviews.map((r) => <ReviewItem key={r.id} r={r} isOwner={data.is_owner} mine={data.my_review_ids.includes(r.id)} H={H} onChanged={load} />)}</ul>
      )}
    </section>
  );
};

export default StoreReviews;
