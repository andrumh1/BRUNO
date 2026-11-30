/* Flujos del visitante por subtarjeta (Negocio + Antesala). Cada flujo es pequeño y recibe el hook de identidad/acciones. */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import QRCode from "qrcode";
import { Loader2, Check, Copy, Share2, MessageCircle, ArrowUpRight, Calendar, Ticket, Stamp, Link2, Bell, BellOff, ShieldCheck, ShieldX, Send, X, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { detailMsg } from "@/hooks/useBrunoCheckout";
import { t as __t, numberLocale } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const inputCls = "flex w-full rounded-xl border border-input bg-background/60 px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
export const ENTRY_LABEL = { invited: "Invitación pendiente", suspended: "Suspendida", approved: "Aprobada", paid: "Pagada", declined: "Rechazada", interested: "Interés registrado", attended: "Atendido", closed: "Cerrado", issued: "Vigente", redeemed: "Canjeado", cancelled: "Cancelado", active: "Activa", reward_ready: "¡Recompensa lista!", pending: "Pendiente", confirmed: "Confirmada", completed: "Completada", requested: "Solicitado", received: "Recibida", released: "Premio liberado", rejected: "No aceptada", approved: "Aprobada", revoked: "Retirada", expired: "Vencida" };
export const EntryBadge = ({ status }) => <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${["issued", "active", "confirmed", "released", "approved", "reward_ready"].includes(status) ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : ["pending", "requested", "received", "interested"].includes(status) ? "bg-amber-400/20 text-amber-800 dark:text-amber-200" : "bg-muted text-muted-foreground"}`} data-testid="entry-status" data-status={status}>{__t(ENTRY_LABEL[status] || status)}</span>;

const useQr = (text) => { const [qr, setQr] = useState(null); useEffect(() => { if (!text) return; QRCode.toDataURL(text, { width: 240, margin: 1, color: { dark: "#1c1c1a", light: "#ffffff" } }).then(setQr).catch(() => {}); }, [text]); return qr; };
const copy = async (text) => { try { await navigator.clipboard.writeText(text); brunoToast.success(__t("Copiado")); } catch { brunoToast.error(__t("No se pudo copiar")); } };
const share = async (text, url) => { if (navigator.share) { try { await navigator.share({ text, url }); return; } catch { /* cancelado */ } } copy(url); };
const err = (e, fb) => brunoToast.error(detailMsg(e) || fb);

/** Código personal + QR para mostrar en el punto de venta */
export const CodeCard = ({ code, hint }) => {
  const qr = useQr(code);
  return (
    <div className="rounded-2xl border border-border bg-background/70 p-4 text-center" data-testid="entry-code-card">
      {qr ? <img src={qr} alt="" className="w-40 h-40 mx-auto rounded-xl" /> : <div className="w-40 h-40 mx-auto rounded-xl bg-muted animate-pulse" />}
      <p className="mt-2 font-mono text-lg font-bold tracking-widest" data-testid="entry-code">{code}</p>
      <p className="text-[11px] text-muted-foreground">{hint || __t("Muéstralo en el negocio para validarlo")}</p>
      <button type="button" onClick={() => copy(code)} className="mt-1 text-xs text-primary font-semibold inline-flex items-center gap-1"><Copy className="w-3 h-3" />{__t("Copiar código")}</button>
    </div>
  );
};

const Fields = ({ pf = {} }) => {
  const rows = Object.entries(pf).filter(([k, v]) => v && !["mode", "allow_photos", "questions", "items", "per_user_limit", "code", "goal", "interval_hours", "validity_days", "roles", "qualifying_action", "timezone", "max_per_user", "timezone", "duration_min", "capacity", "layout", "card", "channels", "value", "channel"].includes(k));
  if (!rows.length) return null;
  return <dl className="grid gap-1 text-xs" data-testid="flow-fields">{rows.map(([k, v]) => <div key={k} className="flex gap-2"><dt className="text-muted-foreground shrink-0 capitalize">{__t(k.replace(/_/g, " "))}:</dt><dd className="min-w-0">{Array.isArray(v) ? v.join(" · ") : String(v)}</dd></div>)}</dl>;
};

/* ── Promoción / Combos ── */
export const InterestFlow = ({ s, flow, mine }) => {
  const [res, setRes] = useState(null);
  const ex = res?.entry || mine.find((e) => e.kind === "interest" && e.status === "interested");
  const go = async () => { try { setRes(await flow.act("interest")); brunoToast.success(__t("¡Listo! El negocio ya sabe que te interesa.")); } catch (e) { err(e, __t("No se pudo registrar")); } };
  const ext = String(s.public_fields?.cta_url || s.cta_url || "").startsWith("http") ? s.cta_url : res?.external_url;
  return (
    <div className="space-y-3">
      <Fields pf={s.public_fields} />
      {ex ? <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm flex items-center gap-2" data-testid="interest-done"><Check className="w-4 h-4 text-emerald-600" />{__t("Ya registraste tu interés")} · <EntryBadge status={ex.status} /></div>
        : <Button className="w-full rounded-full" onClick={go} disabled={flow.busy} data-testid="flow-interest-btn">{flow.busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4 mr-1.5" />}{__t("Me interesa")}</Button>}
      <div className="flex gap-2">
        {flow.user && s.owner_chat && <Button asChild variant="secondary" className="flex-1 rounded-full"><a href={s.owner_chat} data-testid="flow-chat-link"><MessageCircle className="w-4 h-4 mr-1.5" />{__t("Escribir al negocio")}</a></Button>}
        {ext && <Button asChild variant="outline" className="flex-1 rounded-full"><a href={ext} target="_blank" rel="noreferrer" data-testid="flow-external-link"><ArrowUpRight className="w-4 h-4 mr-1.5" />{__t("Abrir enlace")}</a></Button>}
      </div>
    </div>
  );
};

/* ── Cupón personal ── */
export const CouponFlow = ({ s, flow, mine }) => {
  const [entry, setEntry] = useState(mine.find((e) => e.kind === "coupon" && e.status === "issued") || mine.find((e) => e.kind === "coupon") || null);
  const go = async () => { try { const r = await flow.act("claim"); setEntry(r.entry); if (!r.existing) brunoToast.success(__t("Cupón emitido a tu nombre")); } catch (e) { err(e, __t("No se pudo emitir el cupón")); } };
  return (
    <div className="space-y-3">
      <p className="text-2xl font-black text-primary" data-testid="coupon-discount">{s.public_fields?.discount}</p>
      <Fields pf={s.public_fields} />
      {entry ? <>
        <div className="flex items-center gap-2 text-sm"><Ticket className="w-4 h-4" />{__t("Tu cupón")} <EntryBadge status={entry.status} /></div>
        <CodeCard code={entry.code} hint={entry.status === "issued" ? __t("Muéstralo al pagar: el operador lo valida una sola vez") : __t("Este cupón ya fue usado")} />
        {entry.data?.ends_at && <p className="text-[11px] text-muted-foreground text-center">{__t("Válido hasta")} {new Date(entry.data.ends_at).toLocaleDateString()}</p>}
      </> : <Button className="w-full rounded-full" onClick={go} disabled={flow.busy} data-testid="flow-coupon-btn">{flow.busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Ticket className="w-4 h-4 mr-1.5" />}{__t("Obtener mi cupón")}</Button>}
    </div>
  );
};

/* ── Sellos (compra / visita) ── */
export const StampsFlow = ({ s, flow, mine }) => {
  const [entry, setEntry] = useState(mine.find((e) => e.kind === "stamps" && ["active", "reward_ready"].includes(e.status)) || null);
  const go = async () => { try { const r = await flow.act("join"); setEntry(r.entry); if (!r.existing) brunoToast.success(__t("Tarjeta de sellos creada")); } catch (e) { err(e, __t("No se pudo crear tu tarjeta de sellos")); } };
  const goal = entry?.data?.goal || s.public_fields?.goal || 10, n = entry?.data?.stamps || 0;
  return (
    <div className="space-y-3">
      <p className="text-sm"><b>{__t("Recompensa")}:</b> {s.public_fields?.reward}</p>
      <Fields pf={s.public_fields} />
      {entry ? <>
        <div className="flex items-center justify-between text-sm"><span className="inline-flex items-center gap-1.5"><Stamp className="w-4 h-4" />{n}/{goal} {__t("sellos")}</span><EntryBadge status={entry.status} /></div>
        <div className="flex flex-wrap gap-1.5" data-testid="stamps-progress">{Array.from({ length: goal }).map((_, i) => <span key={i} className={`w-7 h-7 rounded-full grid place-items-center text-[10px] font-bold ${i < n ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{i < n ? <Check className="w-3.5 h-3.5" /> : i + 1}</span>)}</div>
        {entry.status === "reward_ready" && <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm font-semibold" data-testid="stamps-reward-ready">{__t("¡Completaste la meta! Muestra tu código para recibir")}: {entry.data?.reward}</div>}
        <CodeCard code={entry.code} hint={__t("El operador suma un sello por cada compra o visita válida")} />
        {entry.data?.cycles > 0 && <p className="text-[11px] text-muted-foreground text-center">{__t("Recompensas ya canjeadas")}: {entry.data.cycles}</p>}
      </> : <Button className="w-full rounded-full" onClick={go} disabled={flow.busy} data-testid="flow-stamps-btn">{flow.busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Stamp className="w-4 h-4 mr-1.5" />}{__t("Mi tarjeta de sellos")}</Button>}
    </div>
  );
};

/* ── Referidos ── */
export const ReferralFlow = ({ s, flow, mine, refCode, cardId }) => {
  const [link, setLink] = useState(mine.find((e) => e.kind === "referral_link") || null);
  const [claim, setClaim] = useState(mine.find((e) => e.kind === "referral_claim") || null);
  const url = link ? `${window.location.origin}/c/${cardId}?ref=${link.code}` : "";
  const join = async () => { try { const r = await flow.act("join"); setLink(r.entry); } catch (e) { err(e, __t("No se pudo crear tu enlace")); } };
  const doClaim = async () => { try { const r = await flow.act("claim", { ref: refCode }); setClaim(r.entry); if (!r.existing) brunoToast.success(__t("¡Registrado como referido!")); } catch (e) { err(e, __t("No se pudo registrar")); } };
  return (
    <div className="space-y-3">
      <Fields pf={s.public_fields} />
      {refCode && !link && (claim ? <div className="rounded-2xl border border-border p-3 text-sm space-y-1" data-testid="referral-claim-done"><div className="flex items-center gap-2"><Check className="w-4 h-4 text-emerald-600" />{__t("Llegaste recomendado por")} <b>{claim.data?.referrer}</b></div><EntryBadge status={claim.status} /><p className="text-xs text-muted-foreground">{claim.status === "pending" ? __t("El beneficio se libera cuando el negocio confirme tu") + " " + __t(claim.data?.qualifying_action || "acción") : claim.data?.reward_referred || ""}</p></div>
        : <Button className="w-full rounded-full" onClick={doClaim} disabled={flow.busy} data-testid="flow-referral-claim-btn">{flow.busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4 mr-1.5" />}{__t("Soy referido · registrarme")}</Button>)}
      {link ? <div className="rounded-2xl border border-border bg-background/70 p-3 space-y-2" data-testid="referral-link-card">
        <p className="text-xs text-muted-foreground inline-flex items-center gap-1"><Link2 className="w-3.5 h-3.5" />{__t("Tu enlace para recomendar")}</p>
        <p className="font-mono text-xs break-all" data-testid="referral-link">{url}</p>
        <div className="flex gap-2"><Button size="sm" variant="secondary" className="rounded-full" onClick={() => copy(url)} data-testid="referral-copy"><Copy className="w-3.5 h-3.5 mr-1" />{__t("Copiar")}</Button><Button size="sm" className="rounded-full" onClick={() => share(__t("Te recomiendo") + ` ${s.card_title || ""}`, url)} data-testid="referral-share"><Share2 className="w-3.5 h-3.5 mr-1" />{__t("Compartir")}</Button></div>
        <p className="text-[11px] text-muted-foreground">{__t("Referidos")}: {link.data?.referred || 0} · {__t("premios liberados")}: {link.data?.released || 0}</p>
      </div> : !refCode && <Button className="w-full rounded-full" onClick={join} disabled={flow.busy} data-testid="flow-referral-join-btn">{flow.busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4 mr-1.5" />}{__t("Quiero mi enlace para recomendar")}</Button>}
    </div>
  );
};

/* ── Catálogo ── */
export const CatalogFlow = ({ s, flow }) => {
  const items = (s.public_fields?.items || []).map((raw) => { const parts = String(raw).split(/\s*·\s*|\s\|\s/).map((x) => x.trim()).filter(Boolean); const link = parts.find((p) => /^(https?:\/\/|\/)/.test(p)); return { raw, name: parts[0] || raw, price: parts.slice(1).find((p) => p !== link), link }; });
  const mode = s.public_fields?.mode || "consultar";
  const [done, setDone] = useState({});
  const go = async (it) => {
    if (mode === "comprar" && it.link) { window.open(it.link, "_blank", "noreferrer"); return; }
    try { const r = await flow.act("request", { item: it.raw }); if (r.url) { window.open(r.url, "_blank", "noreferrer"); return; } setDone((d) => ({ ...d, [it.raw]: r })); brunoToast.success(mode === "reservar" ? __t("Reserva solicitada: el negocio te confirma") : __t("Consulta enviada al negocio")); }
    catch (e) { err(e, __t("No se pudo enviar")); }
  };
  const label = mode === "comprar" ? __t("Comprar") : mode === "reservar" ? __t("Reservar") : __t("Consultar");
  return (
    <ul className="space-y-2" data-testid="catalog-items">
      {items.length === 0 && <li className="text-sm text-muted-foreground">{__t("Este catálogo aún no tiene artículos.")}</li>}
      {items.map((it) => <li key={it.raw} className="flex items-center gap-3 rounded-2xl border border-border p-3">
        <div className="min-w-0 flex-1"><p className="font-semibold text-sm truncate">{it.name}</p>{it.price && <p className="text-xs text-muted-foreground">{it.price}</p>}</div>
        {done[it.raw] ? <span className="text-xs text-emerald-600 inline-flex items-center gap-1"><Check className="w-3.5 h-3.5" />{__t("Enviado")}</span> : <Button size="sm" className="rounded-full" onClick={() => go(it)} disabled={flow.busy} data-testid={`catalog-item-btn`}>{label}</Button>}
      </li>)}
      {flow.user && s.owner_chat && Object.keys(done).length > 0 && <li><Button asChild variant="secondary" className="w-full rounded-full"><a href={s.owner_chat} data-testid="catalog-chat-link"><MessageCircle className="w-4 h-4 mr-1.5" />{__t("Seguir en el chat")}</a></Button></li>}
    </ul>
  );
};

/* ── Reservas ── */
/** Hora del turno en la zona horaria del negocio (no la del visitante), con la ciudad de la zona si difiere de la del dispositivo. */
export const fmtSlot = (d = {}, opts = { dateStyle: "short", timeStyle: "short" }) => {
  const tz = d.timezone; const dev = Intl.DateTimeFormat().resolvedOptions().timeZone;
  try {
    const txt = new Date(d.starts_at).toLocaleString([], { ...opts, ...(tz ? { timeZone: tz } : {}) });
    return tz && tz !== dev ? `${txt} (${tz.split("/").pop().replace(/_/g, " ")})` : txt;
  } catch { return String(d.local_time || d.starts_at || "").replace("T", " "); }
};
export const BookingFlow = ({ s, flow, mine }) => {
  const [list, setList] = useState(mine.filter((e) => e.kind === "booking"));
  const [when, setWhen] = useState(""); const [people, setPeople] = useState(1); const [note, setNote] = useState("");
  const go = async () => {
    if (!when) { brunoToast.error(__t("Elige fecha y hora")); return; }
    try { const r = await flow.act("book", { local_time: when, people, note }); setList((l) => [r.entry, ...l.filter((x) => x.id !== r.entry.id)]); if (!r.existing) brunoToast.success(__t("Reserva enviada: el negocio la confirma")); }
    catch (e) { err(e, __t("No se pudo reservar")); }
  };
  const cancel = async (e) => { try { const r = await flow.cancel(e.id); setList((l) => l.map((x) => (x.id === r.id ? r : x))); } catch (er) { err(er, __t("No se pudo cancelar")); } };
  return (
    <div className="space-y-3">
      <Fields pf={s.public_fields} />
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className="rounded-xl bg-background/60" data-testid="booking-when" />
        <Input type="number" min={1} value={people} onChange={(e) => setPeople(Number(e.target.value) || 1)} className="w-20 rounded-xl bg-background/60" data-testid="booking-people" />
      </div>
      {s.public_fields?.timezone && <p className="text-[11px] text-muted-foreground -mt-1" data-testid="booking-tz">{__t("Hora local del negocio")}: {s.public_fields.timezone.split("/").pop().replace(/_/g, " ")}</p>}
      <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={__t("Nota (opcional)")} className="rounded-xl bg-background/60" data-testid="booking-note" />
      <Button className="w-full rounded-full" onClick={go} disabled={flow.busy} data-testid="flow-booking-btn">{flow.busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Calendar className="w-4 h-4 mr-1.5" />}{__t("Reservar")}</Button>
      {list.length > 0 && <ul className="space-y-1.5" data-testid="booking-list">{list.map((e) => <li key={e.id} className="flex items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm"><span className="flex-1 min-w-0 truncate">{fmtSlot(e.data)}{e.data?.people > 1 ? ` · ${e.data.people}` : ""}</span><EntryBadge status={e.status} />{["pending", "confirmed"].includes(e.status) && <button type="button" onClick={() => cancel(e)} className="text-xs text-destructive font-semibold" data-testid="booking-cancel">{__t("Cancelar")}</button>}</li>)}</ul>}
    </div>
  );
};

/* ── Cotización ── */
export const QuoteFlow = ({ s, flow, mine }) => {
  const qs = s.public_fields?.questions || [];
  const [answers, setAnswers] = useState(qs.map((q) => ({ q, a: "" })));
  const [message, setMessage] = useState(""); const [photos, setPhotos] = useState([]); const [up, setUp] = useState(false);
  const [done, setDone] = useState(mine.find((e) => e.kind === "quote" && e.status === "received") || null);
  const pick = async (e) => { const f = e.target.files?.[0]; if (!f || !flow.token) return; setUp(true); try { const fd = new FormData(); fd.append("file", f); const { data } = await axios.post(`${API}/upload/image?aspect=free`, fd, { headers: { Authorization: `Bearer ${flow.token}` } }); setPhotos((p) => [...p, data.url]); } catch { brunoToast.error(__t("No se pudo subir la foto")); } finally { setUp(false); } };
  const go = async () => { try { const r = await flow.act("submit", { answers, message, photos }); setDone(r.entry); brunoToast.success(__t("Solicitud enviada")); } catch (e) { err(e, __t("No se pudo enviar")); } };
  if (done) return <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm space-y-2" data-testid="quote-done"><div className="flex items-center gap-2"><Check className="w-4 h-4 text-emerald-600" />{__t("Tu solicitud llegó al negocio")} <EntryBadge status={done.status} /></div>{flow.user && s.owner_chat && <Button asChild variant="secondary" size="sm" className="rounded-full"><a href={s.owner_chat} data-testid="quote-chat-link"><MessageCircle className="w-4 h-4 mr-1.5" />{__t("Ver la conversación")}</a></Button>}</div>;
  return (
    <div className="space-y-3" data-testid="quote-form">
      {answers.map((a, i) => <div key={i} className="space-y-1"><label className="text-xs font-semibold">{a.q}</label><textarea rows={2} value={a.a} onChange={(e) => setAnswers((p) => p.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)))} className={inputCls} data-testid={`quote-answer-${i}`} /></div>)}
      <textarea rows={3} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={__t("Cuéntanos qué necesitas")} className={inputCls} data-testid="quote-message" />
      {s.public_fields?.allow_photos !== false && flow.token && <div className="flex items-center gap-2 flex-wrap">{photos.map((u) => <span key={u} className="relative"><img src={u} alt="" className="w-12 h-12 rounded-lg object-cover" /><button type="button" onClick={() => setPhotos((p) => p.filter((x) => x !== u))} className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-black/70 text-white grid place-items-center"><X className="w-3 h-3" /></button></span>)}<label className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full border border-dashed border-border text-xs cursor-pointer">{up ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}{__t("Añadir foto")}<input type="file" accept="image/*" className="hidden" onChange={pick} data-testid="quote-photo-input" /></label></div>}
      <Button className="w-full rounded-full" onClick={go} disabled={flow.busy} data-testid="flow-quote-btn">{flow.busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4 mr-1.5" />}{__t("Enviar solicitud")}</Button>
    </div>
  );
};

/* ── Credencial: verificación pública ── */
export const CredentialFlow = ({ s }) => {
  const [code, setCode] = useState(""); const [res, setRes] = useState(null); const [busy, setBusy] = useState(false);
  const go = async () => { if (!code.trim()) return; setBusy(true); try { const { data } = await axios.get(`${API}/subcard-flows/verify/${encodeURIComponent(code.trim())}`); setRes(data); } catch { brunoToast.error(__t("No se pudo verificar")); } finally { setBusy(false); } };
  return (
    <div className="space-y-3">
      <Fields pf={s.public_fields} />
      <p className="text-xs text-muted-foreground">{__t("¿Te atiende alguien del equipo? Verifica su credencial con el código de su QR.")}</p>
      <div className="flex gap-2"><Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="CRED-XXXXXX" className="rounded-xl bg-background/60 font-mono" data-testid="verify-code-input" /><Button className="rounded-full" onClick={go} disabled={busy} data-testid="verify-code-btn">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : __t("Verificar")}</Button></div>
      {res && <div className={`rounded-2xl border p-3 text-sm ${res.valid ? "border-emerald-500/30 bg-emerald-500/10" : "border-destructive/30 bg-destructive/5"}`} data-testid="verify-result" data-valid={res.valid ? "1" : "0"}>
        <div className="flex items-center gap-2 font-semibold">{res.valid ? <ShieldCheck className="w-4 h-4 text-emerald-600" /> : <ShieldX className="w-4 h-4 text-destructive" />}{res.valid ? __t("Credencial vigente") : res.reason === "not_found" ? __t("Código no encontrado") : res.reason === "expired" ? __t("Credencial vencida") : __t("Credencial retirada")}</div>
        {res.name && <p className="mt-1">{res.name} {res.username ? `· @${res.username}` : ""}<br /><span className="text-xs text-muted-foreground">{[res.role, res.location, res.business].filter(Boolean).join(" · ")}{res.expires_at ? ` · ${__t("hasta")} ${new Date(res.expires_at).toLocaleDateString()}` : ""}</span></p>}
      </div>}
    </div>
  );
};

/* ── Antesala: pedir ser incluido ── */
export const InclusionFlow = ({ s, flow, mine }) => {
  const qs = s.public_fields?.questions || [];
  const [card, setCard] = useState(""); const [answers, setAnswers] = useState(qs.map((q) => ({ q, a: "" })));
  const [done, setDone] = useState(mine.find((e) => e.kind === "inclusion") || null);
  const go = async () => { try { const r = await flow.act("submit", { card, answers }); setDone(r.entry); brunoToast.success(__t("Solicitud enviada")); } catch (e) { err(e, __t("No se pudo enviar")); } };
  if (!flow.user) return <p className="text-sm text-muted-foreground" data-testid="inclusion-login">{__t("Inicia sesión con la cuenta dueña de la tarjeta que quieres incluir.")}</p>;
  if (done) return <div className="rounded-2xl border border-border p-3 text-sm flex items-center gap-2" data-testid="inclusion-done"><Check className="w-4 h-4 text-emerald-600" />«{done.data?.card_title}» <EntryBadge status={done.status} /></div>;
  return (
    <div className="space-y-3" data-testid="inclusion-form">
      {s.public_fields?.requirements && <p className="text-xs text-muted-foreground whitespace-pre-line">{s.public_fields.requirements}</p>}
      <Input value={card} onChange={(e) => setCard(e.target.value)} placeholder={__t("Enlace /c/… de tu tarjeta")} className="rounded-xl bg-background/60" data-testid="inclusion-card-input" />
      {answers.map((a, i) => <div key={i} className="space-y-1"><label className="text-xs font-semibold">{a.q}</label><Input value={a.a} onChange={(e) => setAnswers((p) => p.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)))} className="rounded-xl bg-background/60" data-testid={`inclusion-answer-${i}`} /></div>)}
      <Button className="w-full rounded-full" onClick={go} disabled={flow.busy || !card} data-testid="flow-inclusion-btn">{flow.busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4 mr-1.5" />}{__t("Pedir ser incluido")}</Button>
    </div>
  );
};

/* ── Antesala: seguir avisos ── */
export const FollowFlow = ({ s, flow, following, onChange }) => {
  const [on, setOn] = useState(!!following);
  const go = async () => { try { const r = await flow.act(on ? "unfollow" : "follow"); setOn(r.following); onChange?.(r.following); brunoToast.success(r.following ? __t("Recibirás los avisos de esta antesala") : __t("Dejaste de seguir los avisos")); } catch (e) { err(e, __t("No se pudo cambiar")); } };
  if (!flow.user) return <p className="text-sm text-muted-foreground">{__t("Inicia sesión para recibir los avisos.")}</p>;
  return <div className="space-y-3"><p className="text-sm whitespace-pre-line">{s.description}</p><Button className="w-full rounded-full" variant={on ? "secondary" : "default"} onClick={go} disabled={flow.busy} data-testid="flow-follow-btn">{on ? <BellOff className="w-4 h-4 mr-1.5" /> : <Bell className="w-4 h-4 mr-1.5" />}{on ? __t("Dejar de seguir avisos") : __t("Seguir avisos")}</Button></div>;
};

/* ── Compartir (antesala u otra) ── */
export const ShareFlow = ({ cardId, title }) => {
  const url = `${window.location.origin}/c/${cardId}`;
  const qr = useQr(url);
  return <div className="space-y-3 text-center">{qr && <img src={qr} alt="" className="w-44 h-44 mx-auto rounded-xl" data-testid="share-qr" />}<p className="font-mono text-xs break-all">{url}</p><div className="flex gap-2 justify-center"><Button variant="secondary" className="rounded-full" onClick={() => copy(url)} data-testid="share-copy"><Copy className="w-4 h-4 mr-1.5" />{__t("Copiar")}</Button><Button className="rounded-full" onClick={() => share(title, url)} data-testid="share-native"><Share2 className="w-4 h-4 mr-1.5" />{__t("Compartir")}</Button></div></div>;
};

/* ── Informativa / enlace ── */
export const InfoFlow = ({ s, flow }) => (
  <div className="space-y-3">
    <Fields pf={s.public_fields} />
    {s.cta_url && s.cta_label && <Button asChild className="w-full rounded-full"><a href={s.cta_url} target={s.cta_url.startsWith("http") ? "_blank" : undefined} rel="noreferrer" data-testid="flow-info-cta">{s.cta_url.startsWith("/chat") ? <MessageCircle className="w-4 h-4 mr-1.5" /> : <ArrowUpRight className="w-4 h-4 mr-1.5" />}{s.cta_label}</a></Button>}
    {!s.cta_url && flow.user && s.owner_chat && <Button asChild variant="secondary" className="w-full rounded-full"><a href={s.owner_chat}><MessageCircle className="w-4 h-4 mr-1.5" />{__t("Escribir")}</a></Button>}
  </div>
);

/* ── Fase 5 · Membresía de clientes ── */
export const MembershipFlow = ({ s, flow, mine, cardId }) => {
  const [m, setM] = useState(mine.find((e) => e.kind === "membership") || null);
  const tiers = s.public_fields?.tiers || [];
  const go = async () => { try { const r = await flow.act("join"); setM(r.entry); if (!r.existing) brunoToast.success(__t("¡Ya eres miembro!")); } catch (e) { err(e, __t("No se pudo completar la afiliación")); } };
  if (!m) return (
    <div className="space-y-3" data-testid="membership-join">
      {tiers.length > 0 && <ul className="space-y-1">{tiers.map((t, i) => <li key={i} className="text-xs rounded-xl border border-border/70 px-3 py-2 flex items-center gap-2"><Star className="w-3.5 h-3.5 text-amber-500 shrink-0" />{t}</li>)}</ul>}
      {s.public_fields?.welcome_benefit && <p className="text-xs text-muted-foreground">{__t("Al unirte")}: {s.public_fields.welcome_benefit}</p>}
      <Button className="w-full rounded-full" onClick={go} disabled={flow.busy} data-testid="flow-membership-btn">{flow.busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Star className="w-4 h-4 mr-1.5" />}{__t("Hacerme miembro")}</Button>
    </div>
  );
  const d = m.data || {}; const pct = d.next_points ? Math.min(100, Math.round((d.points / d.next_points) * 100)) : 100;
  return (
    <div className="space-y-3" data-testid="membership-card">
      <div className="rounded-2xl border border-border p-3 space-y-2">
        <div className="flex items-center justify-between"><span className="font-bold text-sm inline-flex items-center gap-1"><Star className="w-4 h-4 text-amber-500" />{d.tier}</span><EntryBadge status={m.status} /></div>
        {d.benefit && <p className="text-xs text-muted-foreground" data-testid="membership-benefit">{d.benefit}</p>}
        <div className="h-2 rounded-full bg-muted overflow-hidden"><div className="h-full bg-primary transition-[width]" style={{ width: `${pct}%` }} /></div>
        <p className="text-[11px] text-muted-foreground" data-testid="membership-points">{d.points || 0} {__t("puntos")}{d.next_tier ? ` · ${__t("faltan")} ${Math.max(0, d.next_points - (d.points || 0))} ${__t("para")} ${d.next_tier}` : ` · ${__t("nivel máximo")}`} · {d.visits || 0} {__t("visitas")}</p>
      </div>
      {m.status === "active" && <CodeCard code={m.code} hint={__t("Muestra este código en cada visita o compra para sumar puntos")} />}
    </div>
  );
};

/* ── Fase 5 · Programa de afiliados (comisión) ── */
export const AffiliateFlow = ({ s, flow, mine, cardId }) => {
  const [a, setA] = useState(mine.find((e) => e.kind === "affiliate") || null);
  const [totals, setTotals] = useState(null);
  const pf = s.public_fields || {};
  const go = async () => { try { const r = await flow.act("join"); setA(r.entry); setTotals(r.totals); } catch (e) { err(e, __t("No se pudo unir al programa")); } };
  useEffect(() => { if (a && !totals) flow.act("join").then((r) => setTotals(r.totals)).catch(() => {}); }, [a]); // eslint-disable-line react-hooks/exhaustive-deps
  const link = a ? `${window.location.origin}/c/${cardId}?aff=${a.code}` : "";
  const copy = () => { navigator.clipboard?.writeText(link); brunoToast.success(__t("Enlace copiado")); };
  const share = () => { if (navigator.share) navigator.share({ url: link, title: s.title }).catch(() => {}); else copy(); };
  const commission = pf.commission_type === "fixed" ? `${pf.commission_value} ${__t("por")} ${__t(pf.conversion === "reserva" ? "reserva" : pf.conversion === "activacion" ? "activación" : "venta")}` : `${pf.commission_value}% ${__t("de cada venta")}`;
  if (!flow.user) return <div className="space-y-2" data-testid="affiliate-login"><p className="text-sm">{__t("Comisión")}: <b>{commission}</b></p><p className="text-sm text-muted-foreground">{__t("Inicia sesión en BRUNO para obtener tu enlace de afiliado.")}</p></div>;
  if (!a) return (
    <div className="space-y-3" data-testid="affiliate-join">
      <p className="text-sm">{__t("Comisión")}: <b>{commission}</b></p>
      {pf.terms && <p className="text-xs text-muted-foreground whitespace-pre-line">{pf.terms}</p>}
      <Button className="w-full rounded-full" onClick={go} disabled={flow.busy} data-testid="flow-affiliate-btn">{flow.busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4 mr-1.5" />}{__t("Quiero ser afiliado")}</Button>
    </div>
  );
  const d = a.data || {};
  return (
    <div className="space-y-3" data-testid="affiliate-panel">
      <div className="rounded-2xl border border-border p-3 space-y-2">
        <p className="text-xs font-semibold text-muted-foreground">{__t("Tu enlace de afiliado")}</p>
        <p className="text-xs font-mono break-all select-all" data-testid="affiliate-link">{link}</p>
        <div className="flex gap-2"><Button size="sm" variant="secondary" className="rounded-full flex-1" onClick={copy} data-testid="affiliate-copy"><Copy className="w-3.5 h-3.5 mr-1" />{__t("Copiar")}</Button><Button size="sm" className="rounded-full flex-1" onClick={share} data-testid="affiliate-share"><Share2 className="w-3.5 h-3.5 mr-1" />{__t("Compartir")}</Button></div>
      </div>
      <div className="grid grid-cols-3 gap-2 text-center" data-testid="affiliate-stats">
        {[[__t("Clics"), d.clicks || 0], [__t("Conversiones"), d.conversions || 0], [__t("Pagado"), totals ? totals.paid : "…"]].map(([l, v]) => <div key={l} className="rounded-xl bg-muted/60 p-2"><p className="text-lg font-bold">{typeof v === "number" ? v.toLocaleString(numberLocale()) : v}</p><p className="text-[10px] text-muted-foreground">{l}</p></div>)}
      </div>
      {totals && <p className="text-[11px] text-muted-foreground">{__t("Pendiente")}: {totals.pending.toLocaleString(numberLocale())} · {__t("Aprobado")}: {totals.approved.toLocaleString(numberLocale())} · {__t("Comisión")}: {commission}</p>}
      <p className="text-[11px] text-muted-foreground">{__t("El negocio registra cada conversión con tu código y te paga fuera de BRUNO; aquí ves el estado de cada comisión.")}</p>
    </div>
  );
};

/* ── Fase 5 · Afiliaciones de empresa (directorio + solicitud) ── */
export const CompanyFlow = ({ s, flow, cardId }) => {
  const [dir, setDir] = useState(null);
  const [card, setCard] = useState(""); const [role, setRole] = useState(""); const [note, setNote] = useState("");
  const load = () => axios.get(`${API}/subcard-flows/affiliations/${cardId}`, flow.token ? { headers: { Authorization: `Bearer ${flow.token}` } } : {}).then((r) => setDir(r.data)).catch(() => setDir({ enabled: false, groups: [] }));
  useEffect(() => { load(); }, [cardId, flow.token]); // eslint-disable-line react-hooks/exhaustive-deps
  const apply = async () => { try { await flow.act("apply", { card, role: role || dir?.roles?.[0], note }); brunoToast.success(__t("Solicitud enviada")); load(); } catch (e) { err(e, __t("No se pudo enviar la solicitud")); } };
  if (!dir) return <div className="py-4 grid place-items-center"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>;
  return (
    <div className="space-y-3" data-testid="company-directory">
      {dir.public && dir.groups?.length > 0 ? dir.groups.map((g) => (
        <div key={g.role}><p className="text-xs font-semibold text-muted-foreground mb-1">{g.role} · {g.items.length}</p>
          <ul className="grid grid-cols-2 gap-2">{g.items.map((it) => it.card ? (
            <li key={it.id}><Link to={it.card.url} className="flex items-center gap-2 rounded-xl border border-border/70 p-2 hover:bg-muted/60" data-testid={`affiliate-card-${it.card.id}`}>{it.card.avatar_url ? <img src={it.card.avatar_url} alt="" className="w-8 h-8 rounded-full object-cover" /> : <span className="w-8 h-8 rounded-full bg-primary/15 grid place-items-center text-xs font-bold">{(it.card.title || "?")[0]}</span>}<span className="min-w-0"><span className="block text-xs font-semibold truncate">{it.card.title}</span><span className="block text-[10px] text-muted-foreground truncate">{it.card.subtitle || it.handle || ""}</span></span></Link></li>
          ) : <li key={it.id} className="rounded-xl border border-border/70 p-2 text-xs"><b>{it.name || it.handle}</b><span className="block text-[10px] text-muted-foreground">{it.handle}</span></li>)}</ul>
        </div>
      )) : <p className="text-sm text-muted-foreground" data-testid="company-empty">{dir.public ? __t("Aún no hay afiliados visibles.") : __t("El directorio de esta empresa es interno.")}</p>}
      {dir.accept_requests && (dir.my_request ? <div className="rounded-2xl border border-border p-3 text-sm flex items-center gap-2" data-testid="company-my-request"><Check className="w-4 h-4 text-emerald-600" />«{dir.my_request.data?.card_title}» · {dir.my_request.data?.role} <EntryBadge status={dir.my_request.status} /></div>
        : !flow.user ? <p className="text-xs text-muted-foreground" data-testid="company-login">{__t("Inicia sesión para pedir afiliar tu tarjeta a esta empresa.")}</p>
          : <div className="rounded-2xl border border-dashed border-border p-3 space-y-2" data-testid="company-apply">
            <p className="text-xs font-semibold">{__t("Pedir afiliación de mi tarjeta")}</p>
            <Input value={card} onChange={(e) => setCard(e.target.value)} placeholder={__t("Enlace /c/… de tu tarjeta")} className="rounded-xl bg-background/60" data-testid="company-card-input" />
            {dir.roles?.length > 0 && <div className="flex flex-wrap gap-1">{dir.roles.map((r) => <button key={r} type="button" onClick={() => setRole(r)} className={`px-2.5 h-7 rounded-full text-[11px] font-semibold border ${(role || dir.roles[0]) === r ? "bg-primary text-primary-foreground border-primary" : "border-border"}`} data-testid={`company-role-${r}`}>{r}</button>)}</div>}
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={__t("Mensaje (opcional)")} className="rounded-xl bg-background/60" data-testid="company-note" />
            <Button className="w-full rounded-full" onClick={apply} disabled={flow.busy || !card} data-testid="flow-company-btn">{flow.busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4 mr-1.5" />}{__t("Enviar solicitud")}</Button>
          </div>)}
    </div>
  );
};

export const FLOWS = { membresia: MembershipFlow, afiliados: AffiliateFlow, afiliaciones: CompanyFlow, promocion: InterestFlow, combos: InterestFlow, cupon: CouponFlow, sellos_compra: StampsFlow, sellos_visita: StampsFlow, referidos: ReferralFlow, catalogo: CatalogFlow, reservas: BookingFlow, cotizacion: QuoteFlow, credencial_empleado: CredentialFlow, solicitud_inclusion: InclusionFlow, avisos_antesala: FollowFlow, compartir: ShareFlow };
export const NEEDS_IDENTITY = new Set(["promocion", "combos", "cupon", "sellos_compra", "sellos_visita", "referidos", "catalogo", "reservas", "cotizacion", "membresia"]);
