import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Loader2, Mail, Receipt, CheckCircle2, ExternalLink, Repeat, Package, XCircle } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { fmtMoney, detailMsg } from "@/hooks/useBrunoCheckout";
import { MarketplaceOrderCard, PiupOrderCard } from "@/components/marketplace/OrderCards";
import { t as __t, dateLocale, numberLocale, brandize } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const KIND = { card_activation: "Activación de B-Card", live_ticket: "Entrada a live", gift: "Regalo en vivo", marketplace: "B-MALL", marketplace_order: "B-MALL", piup: "PIUP · OVC", promotion: "Promoción", credits: "Octo Oro", mall_store: "Tienda B-MALL", premium_template: "Plantilla premium" };
const STATUS = { paid: "Pagado", partially_refunded: "Reembolso parcial", refunded: "Reembolsado", initiated: "Pendiente", failed: "Fallido", expired: "Caducado" };
const LINK = { live_ticket: (r) => `/lives/${r}`, gift: (r) => `/lives/${r}`, marketplace: (r) => `/mall/p/${r}`, marketplace_order: () => "/purchases?tab=orders", piup: () => "/purchases?tab=piup", promotion: () => "/monetization" };
const PIUP_STATUSES = { pending_payment: "Pendiente de pago", pending: "Solicitud manual", paid: "Pagado", processing: "En producción", encoding: "Grabando NFC", shipped: "Enviado", delivered: "Entregado", cancelled: "Cancelado", refunded: "Reembolsado", partially_refunded: "Reembolso parcial", failed: "Pago rechazado", expired: "Expirado" };

const PurchaseRow = ({ p, onResend, busy }) => (
  <div className="rounded-2xl border border-border/60 p-3 text-sm space-y-2" data-testid={`purchase-${p.id}`}>
    <div className="flex items-start gap-3">
      <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary grid place-items-center shrink-0"><Receipt className="w-4 h-4" /></div>
      <div className="min-w-0 flex-1">
        <p className="font-medium truncate">{brandize((p.name || "").replace(/\b([a-z]+)_([a-z_]+)\b/g, (m) => m.replace(/_/g, " ")))}</p>
        <p className="text-[11px] text-muted-foreground">{__t(KIND[p.kind] || p.kind)} · {new Date(p.date).toLocaleString(numberLocale())} · <span data-testid={`purchase-status-${p.id}`}>{__t(STATUS[p.status] || p.status)}</span>{p.paid_via === "octo_a" ? <span className="ml-1 rounded-full bg-emerald-500/10 text-emerald-700 px-1.5 py-0.5 font-semibold" data-testid={`purchase-octo-${p.id}`}>{__t("Octo Oro")}</span> : null}{p.status === "initiated" && p.expires_at ? <span className="ml-1" data-testid={`purchase-expires-${p.id}`}>· {__t("expira")} {new Date(p.expires_at).toLocaleTimeString(dateLocale(), { hour: "2-digit", minute: "2-digit" })}</span> : null}</p>
        {p.receipt_sent_at && <p className="text-[11px] text-emerald-600 flex items-center gap-1" data-testid={`purchase-receipt-${p.id}`}><CheckCircle2 className="w-3 h-3" /> Recibo enviado a {p.receipt_to}</p>}
      </div>
      <p className="font-bold tabular-nums shrink-0" data-testid={`purchase-amount-${p.id}`}>{p.paid_via === "octo_a" && p.octo_a_spent ? `${p.octo_a_spent.toLocaleString(numberLocale())} ${__t("Oro")}` : fmtMoney(p.total, p.currency)}</p>
    </div>
    <div className="flex gap-2">
      {["paid", "partially_refunded", "refunded"].includes(p.status) && (
        <Button size="sm" variant="outline" className="rounded-full h-9" onClick={() => onResend(p)} disabled={busy === p.id} data-testid={`purchase-resend-${p.id}`}>
          {busy === p.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Mail className="w-4 h-4 mr-1.5" /> {__t("Reenviar recibo")}</>}
        </Button>
      )}
      {LINK[p.kind] && <Button size="sm" variant="ghost" className="rounded-full h-9" asChild><a href={LINK[p.kind](p.ref_id)} data-testid={`purchase-open-${p.id}`}><ExternalLink className="w-4 h-4 mr-1.5" /> {__t("Abrir")}</a></Button>}
    </div>
  </div>
);

const TABS = [{ id: "all", label: __t("Pagos") }, { id: "orders", label: __t("Pedidos B-MALL") }, { id: "subscriptions", label: __t("Suscripciones") }, { id: "piup", label: __t("Pedidos PIUP") }];
const SUB_LABEL = { week: "semana", month: "mes", year: "año" };
const SUB_STATUS = { active: ["Activa", "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"], cancel_at_period_end: ["Cancelada · activa hasta fin de periodo", "bg-amber-500/10 text-amber-700 dark:text-amber-300"], canceled: ["Cancelada", "bg-zinc-500/10 text-zinc-600"] };

const SubscriptionRow = ({ s, onCancel, busy }) => {
  const [rawLabel, cls] = SUB_STATUS[s.status] || [s.status, "bg-muted text-muted-foreground"];
  const label = __t(rawLabel);
  return (
    <div className="rounded-2xl border border-border/60 p-3 text-sm space-y-2" data-testid={`subscription-${s.subscription_id}`}>
      <div className="flex items-start gap-3">
        {s.image ? <img src={s.image} alt="" className="w-12 h-12 rounded-xl object-cover shrink-0" /> : <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary grid place-items-center shrink-0"><Package className="w-5 h-5" /></div>}
        <div className="min-w-0 flex-1">
          <p className="font-medium truncate">{s.name}{s.variant?.name && <span className="text-muted-foreground font-normal"> · {s.variant.name}</span>}</p>
          <p className="text-[11px] text-muted-foreground">{__t("Vendedor")}: {s.seller?.name}{s.seller?.username ? ` · @${s.seller.username}` : ""}</p>
          <p className="text-[11px] text-muted-foreground">Desde {new Date(s.started_at).toLocaleDateString(dateLocale())} · {s.renewals} {s.renewals === 1 ? __t("renovación") : "renovaciones"}{s.last_paid_at ? ` · último cobro ${new Date(s.last_paid_at).toLocaleDateString(dateLocale())}` : ""}</p>
          <span className={`mt-1 inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${cls}`} data-testid={`subscription-status-${s.subscription_id}`}>{label}{s.status === "cancel_at_period_end" && s.cancel_at ? ` (${new Date(s.cancel_at).toLocaleDateString(dateLocale())})` : ""}</span>
        </div>
        <div className="text-right shrink-0">
          <p className="font-bold tabular-nums">{fmtMoney(s.amount, s.currency)}</p>
          <p className="text-[11px] text-muted-foreground flex items-center justify-end gap-1"><Repeat className="w-3 h-3" /> cada {SUB_LABEL[s.interval] || s.interval}</p>
        </div>
      </div>
      <div className="flex gap-2">
        {s.product_available !== false
          ? <a href={`/mall/p/${s.product_id}`} className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full text-sm font-medium hover:bg-muted transition-colors" data-testid={`subscription-open-${s.subscription_id}`}><ExternalLink className="w-4 h-4" /> {__t("Ver producto")}</a>
          : <span className="inline-flex items-center h-9 px-3 text-xs text-muted-foreground" data-testid={`subscription-unavailable-${s.subscription_id}`}>{__t("Producto ya no disponible")}</span>}
        {s.status === "active" && (
          <Button size="sm" variant="outline" className="rounded-full h-9 text-destructive hover:text-destructive" onClick={() => onCancel(s)} disabled={busy === s.subscription_id} data-testid={`subscription-cancel-${s.subscription_id}`}>
            {busy === s.subscription_id ? <Loader2 className="w-4 h-4 animate-spin" /> : <><XCircle className="w-4 h-4 mr-1.5" /> {__t("Cancelar suscripción")}</>}
          </Button>
        )}
      </div>
    </div>
  );
};

export default function MyPurchasesPage() {
  const { token } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") || "all";
  const [list, setList] = useState(null);
  const [orders, setOrders] = useState(null);
  const [piup, setPiup] = useState(null);
  const [subs, setSubs] = useState(null);
  const [busy, setBusy] = useState("");
  const headers = { Authorization: `Bearer ${token}` };

  useEffect(() => {
    if (!token) return;
    axios.get(`${API}/money/purchases`, { headers }).then((r) => setList(Array.isArray(r.data) ? r.data : [])).catch(() => setList([]));
    axios.get(`${API}/marketplace/orders/mine`, { headers }).then((r) => setOrders({ orders: Array.isArray(r.data?.orders) ? r.data.orders : [], statuses: r.data?.statuses || {} })).catch(() => setOrders({ orders: [], statuses: {} }));
    axios.get(`${API}/piup/orders`, { headers }).then((r) => setPiup(r.data.orders || [])).catch(() => setPiup([]));
    axios.get(`${API}/money/subscriptions`, { headers }).then((r) => setSubs(Array.isArray(r.data) ? r.data : [])).catch(() => setSubs([]));
    // eslint-disable-next-line
  }, [token]);

  const resend = async (p) => {
    setBusy(p.id);
    try { const r = await axios.post(`${API}/money/purchases/${p.id}/receipt`, {}, { headers }); brunoToast.success(__t("Recibo enviado"), { description: `Revisa ${r.data.to}` }); setList((l) => l.map((x) => (x.id === p.id ? { ...x, receipt_sent_at: new Date().toISOString(), receipt_to: r.data.to } : x))); }
    catch (e) { brunoToast.error(detailMsg(e) || "No se pudo reenviar el recibo"); }
    finally { setBusy(""); }
  };

  const cancelSub = async (s) => {
    if (!window.confirm(`¿Cancelar la suscripción a «${s.name}»? Seguirá activa hasta el final del periodo ya pagado y no se volverá a cobrar.`)) return;
    setBusy(s.subscription_id);
    try {
      const r = await axios.post(`${API}/money/subscriptions/${s.subscription_id}/cancel`, {}, { headers });
      setSubs((l) => l.map((x) => (x.subscription_id === s.subscription_id ? { ...x, status: r.data.status, cancel_at: r.data.cancel_at } : x)));
      brunoToast.success(__t("Suscripción cancelada"), { description: r.data.cancel_at ? `Activa hasta ${new Date(r.data.cancel_at).toLocaleDateString(dateLocale())}` : undefined });
    } catch (e) { brunoToast.error(detailMsg(e) || "No se pudo cancelar la suscripción"); }
    finally { setBusy(""); }
  };

  const Spinner = <div className="grid place-items-center py-16"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;

  return (
    <div className="min-h-screen bg-background" data-testid="purchases-page">
      <div className="sticky top-0 z-30 bg-background/90 backdrop-blur-xl border-b border-border/40" style={{ paddingTop: "var(--safe-top, 0px)" }}>
        <div className="h-14 px-3 flex items-center gap-2"><Button variant="ghost" size="icon" onClick={() => navigate(-1)} data-testid="purchases-back"><ArrowLeft className="w-5 h-5" /></Button><h1 className="text-base font-bold">{__t("Mis compras")}</h1><Link to="/octo" className="ml-auto text-xs font-semibold text-primary" data-testid="purchases-octo-link">{__t("Billetera Octo")} →</Link></div>
        <div className="flex gap-1 px-3 pb-2 overflow-x-auto">
          {TABS.map((t) => <button key={t.id} onClick={() => setParams({ tab: t.id })} className={`px-3 h-8 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${tab === t.id ? "bg-primary text-white" : "bg-muted text-muted-foreground"}`} data-testid={`purchases-tab-${t.id}`}>{t.label}</button>)}
        </div>
      </div>
      <div className="max-w-2xl mx-auto p-4 space-y-3">
        {tab === "all" && (<>
          <p className="text-xs text-muted-foreground">{__t("Cada pago confirmado te llega también por correo. Si no lo encuentras, reenvíalo desde aquí.")}</p>
          {list === null ? Spinner : list.length === 0 ? <p className="text-sm text-muted-foreground text-center py-16" data-testid="purchases-empty">{__t("Aún no has comprado nada en BRUNO.")}</p> : list.map((p) => <PurchaseRow key={p.id} p={p} onResend={resend} busy={busy} />)}
        </>)}
        {tab === "orders" && (orders === null ? Spinner : orders.orders.length === 0 ? <p className="text-sm text-muted-foreground text-center py-16" data-testid="orders-empty">{__t("No tienes pedidos del B-MALL.")}</p>
          : orders.orders.map((o) => <MarketplaceOrderCard key={o.id} order={o} role="buyer" statuses={orders.statuses} headers={headers} onChange={(u) => setOrders((s) => ({ ...s, orders: s.orders.map((x) => (x.id === u.id ? u : x)) }))} />))}
        {tab === "subscriptions" && (subs === null ? Spinner : subs.length === 0 ? <p className="text-sm text-muted-foreground text-center py-16" data-testid="subscriptions-empty">{__t("No tienes suscripciones a productos.")}</p>
          : <>
            <p className="text-xs text-muted-foreground">{__t("Cada cobro llega con su recibo. Si cancelas, no se vuelve a cobrar y sigues disfrutando el periodo ya pagado.")}</p>
            {subs.map((s) => <SubscriptionRow key={s.subscription_id} s={s} onCancel={cancelSub} busy={busy} />)}
          </>)}
        {tab === "piup" && (piup === null ? Spinner : piup.length === 0 ? <p className="text-sm text-muted-foreground text-center py-16" data-testid="piup-orders-empty">{__t("No tienes pedidos PIUP.")}</p>
          : piup.map((o) => <PiupOrderCard key={o.id} order={o} statuses={PIUP_STATUSES} />))}
        <div style={{ height: "var(--content-bottom)" }} />
      </div>
    </div>
  );
}
