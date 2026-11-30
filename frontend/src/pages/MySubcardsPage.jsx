/* /mis-subtarjetas — billetera del usuario: cupones, tarjetas de sellos, reservas, enlaces de referido y credenciales; acceso al validador si es operador. */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Ticket, Stamp, Calendar, Link2, ShieldCheck, ScanLine, Loader2, Store, Star, Coins, Building2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { detailMsg } from "@/hooks/useBrunoCheckout";
import { CodeCard, EntryBadge, fmtSlot } from "@/components/cards/subcards/SubcardFlows";
import { t as __t, numberLocale, dateLocale } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const ICON = { coupon: Ticket, stamps: Stamp, booking: Calendar, referral_link: Link2, referral_claim: Link2, credential: ShieldCheck, membership: Star, affiliate: Link2, commission: Coins, affiliation: Building2 };
const KIND_LABEL = { coupon: "Cupón", stamps: "Sellos", booking: "Reserva", referral_link: "Mi enlace de referido", referral_claim: "Referido", credential: "Credencial", interest: "Interés", catalog: "Pedido", quote: "Cotización", inclusion: "Inclusión", membership: "Membresía", affiliate: "Enlace de afiliado", commission: "Comisión", affiliation: "Afiliación de empresa" };

const Entry = ({ e, onCancel, onRespond }) => {
  const Icon = ICON[e.kind] || Ticket;
  const [open, setOpen] = useState(false);
  const d = e.data || {};
  const showCode = ["coupon", "stamps", "credential", "membership"].includes(e.kind) && !["cancelled", "redeemed", "revoked", "suspended"].includes(e.status);
  const nf = (v) => Number(v || 0).toLocaleString(numberLocale());
  return (
    <li className="rounded-2xl border border-border bg-card/60 p-3" data-testid={`my-entry-${e.kind}`}>
      <div className="flex items-start gap-3">
        <span className="w-9 h-9 rounded-xl bg-primary/10 text-primary grid place-items-center shrink-0"><Icon className="w-4 h-4" /></span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap"><span className="font-semibold text-sm truncate">{e.subcard_title || __t(KIND_LABEL[e.kind] || e.kind)}</span><EntryBadge status={e.status} /></div>
          <Link to={`/c/${e.card_id}`} className="text-xs text-muted-foreground hover:text-primary inline-flex items-center gap-1"><Store className="w-3 h-3" />{e.card_title}</Link>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            {e.kind === "stamps" && `${d.stamps || 0}/${d.goal} ${__t("sellos")} · ${d.reward || ""}`}
            {e.kind === "coupon" && `${d.discount || ""}${d.ends_at ? ` · ${__t("hasta")} ${new Date(d.ends_at).toLocaleDateString()}` : ""}`}
            {e.kind === "booking" && fmtSlot(d, { dateStyle: "medium", timeStyle: "short" })}
            {e.kind === "referral_link" && `${d.referred || 0} ${__t("referidos")} · ${d.released || 0} ${__t("premios liberados")}`}
            {e.kind === "referral_claim" && `${__t("recomendado por")} ${d.referrer || ""}`}
            {e.kind === "credential" && `${d.role || ""}${d.location ? ` · ${d.location}` : ""} · ${__t("hasta")} ${new Date(d.expires_at).toLocaleDateString()}`}
            {e.kind === "membership" && `${d.tier || ""} · ${d.points || 0} ${__t("puntos")}${d.next_tier ? ` · ${__t("faltan")} ${Math.max(0, (d.next_points || 0) - (d.points || 0))} ${__t("para")} ${d.next_tier}` : ""}${d.benefit ? ` · ${d.benefit}` : ""}`}
            {e.kind === "affiliate" && `${d.clicks || 0} ${__t("clics")} · ${d.conversions || 0} ${__t("conversiones")}${e.totals ? ` · ${__t("pendiente")} ${nf(e.totals.pending)} · ${__t("pagado")} ${nf(e.totals.paid)}` : ""}`}
            {e.kind === "commission" && `${__t("Venta")} ${nf(d.amount)} → ${__t("comisión")} ${nf(d.commission)}${d.paid_at ? ` · ${__t("pagada")} ${new Date(d.paid_at).toLocaleDateString(dateLocale())}` : ""}`}
            {e.kind === "affiliation" && `«${d.card_title || ""}» · ${d.role || ""}${(d.permissions || []).length ? ` · ${__t("permisos")}: ${d.permissions.join(", ")}` : ""}${d.invited_by ? ` · ${__t("invita")} ${d.invited_by}` : ""}`}
          </p>
        </div>
        <div className="flex flex-col gap-1 items-end">
          {showCode && <Button size="sm" variant="secondary" className="h-8 rounded-full" onClick={() => setOpen((o) => !o)} data-testid="my-entry-code-btn">{open ? __t("Ocultar") : __t("Código")}</Button>}
          {e.kind === "booking" && ["pending", "confirmed"].includes(e.status) && <button type="button" onClick={() => onCancel(e)} className="text-xs text-destructive font-semibold" data-testid="my-entry-cancel">{__t("Cancelar")}</button>}
          {e.kind === "referral_link" && <Button size="sm" variant="secondary" className="h-8 rounded-full" onClick={() => { navigator.clipboard?.writeText(`${window.location.origin}/c/${e.card_id}?ref=${e.code}`); brunoToast.success(__t("Enlace copiado")); }} data-testid="my-entry-copy">{__t("Copiar enlace")}</Button>}
          {e.kind === "affiliate" && <Button size="sm" variant="secondary" className="h-8 rounded-full" onClick={() => { navigator.clipboard?.writeText(`${window.location.origin}${e.link || `/c/${e.card_id}?aff=${e.code}`}`); brunoToast.success(__t("Enlace copiado")); }} data-testid="my-entry-copy-aff">{__t("Copiar enlace")}</Button>}
          {e.kind === "affiliation" && e.status === "invited" && <div className="flex gap-1"><Button size="sm" className="h-8 rounded-full" onClick={() => onRespond(e, true)} data-testid="my-entry-accept">{__t("Aceptar invitación")}</Button><Button size="sm" variant="ghost" className="h-8 rounded-full text-destructive" onClick={() => onRespond(e, false)} data-testid="my-entry-decline">{__t("Rechazar")}</Button></div>}
          {e.kind === "affiliation" && ["active", "requested"].includes(e.status) && <button type="button" onClick={() => onCancel(e)} className="text-xs text-destructive font-semibold" data-testid="my-entry-leave">{e.status === "active" ? __t("Salir de la afiliación") : __t("Cancelar")}</button>}
        </div>
      </div>
      {open && showCode && <div className="mt-3"><CodeCard code={e.code} hint={e.kind === "credential" ? __t("Tu credencial de empleado: el visitante puede verificarla con este código") : undefined} /></div>}
    </li>
  );
};

export default function MySubcardsPage() {
  const { token } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [lookup, setLookup] = useState(""); const [found, setFound] = useState(null);
  const auth = { headers: { Authorization: `Bearer ${token}` } };
  const load = () => axios.get(`${API}/subcard-flows/mine`, auth).then((r) => setData(r.data)).catch(() => setData({ items: [], operator_cards: [] }));
  useEffect(() => { load(); }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  const cancel = async (e) => { try { await axios.post(`${API}/subcard-flows/entries/${e.id}/cancel`, {}, auth); brunoToast.success(e.kind === "affiliation" ? __t("Afiliación retirada") : __t("Reserva cancelada")); load(); } catch (er) { brunoToast.error(detailMsg(er) || __t("No se pudo cancelar")); } };
  const respond = async (e, accept) => { try { await axios.post(`${API}/subcard-flows/entries/${e.id}/respond`, { accept }, auth); brunoToast.success(accept ? __t("¡Afiliación aceptada!") : __t("Invitación rechazada")); load(); } catch (er) { brunoToast.error(detailMsg(er) || __t("No se pudo responder")); } };
  const look = async () => { if (!lookup.trim()) return; try { const { data: d } = await axios.get(`${API}/subcard-flows/entries/by-code/${encodeURIComponent(lookup.trim())}`); setFound(d); } catch { brunoToast.error(__t("Código no encontrado")); } };
  return (
    <div className="min-h-screen bg-background pb-28" data-testid="my-subcards-page">
      <header className="sticky top-0 z-20 bg-background/85 backdrop-blur-xl border-b border-border/40 px-3 h-14 flex items-center gap-2">
        <button type="button" onClick={() => navigate(-1)} className="w-9 h-9 rounded-full grid place-items-center hover:bg-muted" aria-label={__t("Volver")} data-testid="my-subcards-back"><ArrowLeft className="w-5 h-5" /></button>
        <div className="min-w-0"><p className="font-bold leading-tight">{__t("Mis subtarjetas")}</p><p className="text-xs text-muted-foreground">{__t("Cupones, sellos, reservas, membresías, afiliaciones y credenciales")}</p></div>
      </header>
      <main className="max-w-lg mx-auto p-4 space-y-4">
        {data?.operator_cards?.length > 0 && <Link to="/validar" className="flex items-center gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-3 hover:bg-primary/10" data-testid="my-subcards-validate-link"><ScanLine className="w-5 h-5 text-primary" /><span className="flex-1 text-sm font-semibold">{__t("Validar códigos en el punto de venta")}</span><span className="text-xs text-muted-foreground">{data.operator_cards.length}</span></Link>}
        {!data ? <div className="py-10 grid place-items-center"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
          : data.items.length === 0 ? <p className="text-sm text-muted-foreground rounded-2xl border border-dashed border-border p-5 text-center" data-testid="my-subcards-empty">{__t("Aún no tienes cupones, sellos ni reservas. Encuéntralos en las tarjetas de Negocio.")}</p>
            : <ul className="space-y-2" data-testid="my-subcards-list">{data.items.map((e) => <Entry key={e.id} e={e} onCancel={cancel} onRespond={respond} />)}</ul>}
        <section className="rounded-2xl border border-border p-3 space-y-2">
          <p className="text-xs font-semibold text-muted-foreground">{__t("¿Tienes un código de invitado? Consúltalo aquí")}</p>
          <div className="flex gap-2"><Input value={lookup} onChange={(e) => setLookup(e.target.value.toUpperCase())} placeholder="CUP-XXXXXX" className="rounded-xl bg-background/60 font-mono" data-testid="lookup-code-input" /><Button variant="secondary" className="rounded-full" onClick={look} data-testid="lookup-code-btn">{__t("Buscar")}</Button></div>
          {found && <div className="text-sm" data-testid="lookup-result"><p className="font-semibold">{found.subcard_title} · {found.card_title}</p><div className="flex items-center gap-2 mt-1"><EntryBadge status={found.status} />{found.kind === "stamps" && <span className="text-xs">{found.data?.stamps || 0}/{found.data?.goal} {__t("sellos")}</span>}</div></div>}
        </section>
      </main>
    </div>
  );
}
