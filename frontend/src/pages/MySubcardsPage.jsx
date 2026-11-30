/* /mis-subtarjetas — billetera del usuario: cupones, tarjetas de sellos, reservas, enlaces de referido y credenciales; acceso al validador si es operador. */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Ticket, Stamp, Calendar, Link2, ShieldCheck, ScanLine, Loader2, Store } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { detailMsg } from "@/hooks/useBrunoCheckout";
import { CodeCard, EntryBadge } from "@/components/cards/subcards/SubcardFlows";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const ICON = { coupon: Ticket, stamps: Stamp, booking: Calendar, referral_link: Link2, referral_claim: Link2, credential: ShieldCheck };
const KIND_LABEL = { coupon: "Cupón", stamps: "Sellos", booking: "Reserva", referral_link: "Mi enlace de referido", referral_claim: "Referido", credential: "Credencial", interest: "Interés", catalog: "Pedido", quote: "Cotización", inclusion: "Inclusión" };

const Entry = ({ e, onCancel }) => {
  const Icon = ICON[e.kind] || Ticket;
  const [open, setOpen] = useState(false);
  const d = e.data || {};
  const showCode = ["coupon", "stamps", "credential"].includes(e.kind) && !["cancelled", "redeemed", "revoked"].includes(e.status);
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
            {e.kind === "booking" && new Date(d.starts_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
            {e.kind === "referral_link" && `${d.referred || 0} ${__t("referidos")} · ${d.released || 0} ${__t("premios liberados")}`}
            {e.kind === "referral_claim" && `${__t("recomendado por")} ${d.referrer || ""}`}
            {e.kind === "credential" && `${d.role || ""}${d.location ? ` · ${d.location}` : ""} · ${__t("hasta")} ${new Date(d.expires_at).toLocaleDateString()}`}
          </p>
        </div>
        <div className="flex flex-col gap-1 items-end">
          {showCode && <Button size="sm" variant="secondary" className="h-8 rounded-full" onClick={() => setOpen((o) => !o)} data-testid="my-entry-code-btn">{open ? __t("Ocultar") : __t("Código")}</Button>}
          {e.kind === "booking" && ["pending", "confirmed"].includes(e.status) && <button type="button" onClick={() => onCancel(e)} className="text-xs text-destructive font-semibold" data-testid="my-entry-cancel">{__t("Cancelar")}</button>}
          {e.kind === "referral_link" && <Button size="sm" variant="secondary" className="h-8 rounded-full" onClick={() => { navigator.clipboard?.writeText(`${window.location.origin}/c/${e.card_id}?ref=${e.code}`); brunoToast.success(__t("Enlace copiado")); }} data-testid="my-entry-copy">{__t("Copiar enlace")}</Button>}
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
  const cancel = async (e) => { try { await axios.post(`${API}/subcard-flows/entries/${e.id}/cancel`, {}, auth); brunoToast.success(__t("Reserva cancelada")); load(); } catch (er) { brunoToast.error(detailMsg(er) || __t("No se pudo cancelar")); } };
  const look = async () => { if (!lookup.trim()) return; try { const { data: d } = await axios.get(`${API}/subcard-flows/entries/by-code/${encodeURIComponent(lookup.trim())}`); setFound(d); } catch { brunoToast.error(__t("Código no encontrado")); } };
  return (
    <div className="min-h-screen bg-background pb-28" data-testid="my-subcards-page">
      <header className="sticky top-0 z-20 bg-background/85 backdrop-blur-xl border-b border-border/40 px-3 h-14 flex items-center gap-2">
        <button type="button" onClick={() => navigate(-1)} className="w-9 h-9 rounded-full grid place-items-center hover:bg-muted" aria-label={__t("Volver")} data-testid="my-subcards-back"><ArrowLeft className="w-5 h-5" /></button>
        <div className="min-w-0"><p className="font-bold leading-tight">{__t("Mis subtarjetas")}</p><p className="text-xs text-muted-foreground">{__t("Cupones, sellos, reservas, referidos y credenciales")}</p></div>
      </header>
      <main className="max-w-lg mx-auto p-4 space-y-4">
        {data?.operator_cards?.length > 0 && <Link to="/validar" className="flex items-center gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-3 hover:bg-primary/10" data-testid="my-subcards-validate-link"><ScanLine className="w-5 h-5 text-primary" /><span className="flex-1 text-sm font-semibold">{__t("Validar códigos en el punto de venta")}</span><span className="text-xs text-muted-foreground">{data.operator_cards.length}</span></Link>}
        {!data ? <div className="py-10 grid place-items-center"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
          : data.items.length === 0 ? <p className="text-sm text-muted-foreground rounded-2xl border border-dashed border-border p-5 text-center" data-testid="my-subcards-empty">{__t("Aún no tienes cupones, sellos ni reservas. Encuéntralos en las tarjetas de Negocio.")}</p>
            : <ul className="space-y-2" data-testid="my-subcards-list">{data.items.map((e) => <Entry key={e.id} e={e} onCancel={cancel} />)}</ul>}
        <section className="rounded-2xl border border-border p-3 space-y-2">
          <p className="text-xs font-semibold text-muted-foreground">{__t("¿Tienes un código de invitado? Consúltalo aquí")}</p>
          <div className="flex gap-2"><Input value={lookup} onChange={(e) => setLookup(e.target.value.toUpperCase())} placeholder="CUP-XXXXXX" className="rounded-xl bg-background/60 font-mono" data-testid="lookup-code-input" /><Button variant="secondary" className="rounded-full" onClick={look} data-testid="lookup-code-btn">{__t("Buscar")}</Button></div>
          {found && <div className="text-sm" data-testid="lookup-result"><p className="font-semibold">{found.subcard_title} · {found.card_title}</p><div className="flex items-center gap-2 mt-1"><EntryBadge status={found.status} />{found.kind === "stamps" && <span className="text-xs">{found.data?.stamps || 0}/{found.data?.goal} {__t("sellos")}</span>}</div></div>}
        </section>
      </main>
    </div>
  );
}
