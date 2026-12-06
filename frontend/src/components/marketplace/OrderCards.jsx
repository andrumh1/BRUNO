/* Seguimiento de pedidos del Marketplace (comprador y vendedor) y pedidos PIUP (comprador). */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { Loader2, MessageCircle, Package, Truck, CheckCircle2, XCircle, MapPin, Store, BellRing, CalendarCheck, UtensilsCrossed, Bike, Coins, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { fmtMoney, detailMsg } from "@/hooks/useBrunoCheckout";
import { OvcMark } from "@/components/brand/OvcAttribution";
import { t as __t, dateLocale, numberLocale } from "@/contexts/LanguageContext";

import { VerifiedDeliveryPanel } from "@/components/mall/VerifiedDelivery";
const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const STATUS_STYLE = {
  paid: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300", processing: "bg-amber-500/10 text-amber-700 dark:text-amber-300", encoding: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
  shipped: "bg-sky-500/10 text-sky-700 dark:text-sky-300", delivered: "bg-emerald-600/15 text-emerald-800 dark:text-emerald-200", cancelled: "bg-zinc-500/10 text-zinc-600", refunded: "bg-rose-500/10 text-rose-700",
  partially_refunded: "bg-rose-500/10 text-rose-700", disputed: "bg-rose-600/15 text-rose-800", pending_payment: "bg-zinc-500/10 text-zinc-600", pending: "bg-zinc-500/10 text-zinc-600",
};

// Fechas «de día» (YYYY-MM-DD) se muestran tal cual, sin desplazamiento por huso horario
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const fmtDay = (iso) => { const [y, m, d] = String(iso).slice(0, 10).split("-"); return `${d}/${m}/${y}`; };
const readyLabel = (o) => {
  const day = o.ready_date || (o.ready_at && !o.ready_now && o.ready_at !== o.ready_notified_at ? String(o.ready_at).slice(0, 10) : null);
  if (!day) return __t("ya");
  return day === todayIso() ? __t("hoy") : `el ${fmtDay(day)}`;
};

export const StatusChip = ({ status, label }) => (
  <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_STYLE[status] || "bg-muted text-muted-foreground"}`} data-testid={`order-status-${status}`}>{label || status}</span>
);

const Timeline = ({ history = [], statuses = {} }) => (
  <ol className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground" data-testid="order-timeline">
    {history.map((h, i) => <li key={i}>{__t(statuses[h.status] || h.status)} · {new Date(h.at).toLocaleString(dateLocale(), { dateStyle: "short", timeStyle: "short" })}</li>)}
  </ol>
);

/** Vendedor: elegir quién lleva un pedido a domicilio (mensajero de la tienda, empresa del catálogo o uno escrito a mano) y avisar al cliente. */
const CourierAssign = ({ order, headers, busy, setBusy, onChange }) => {
  const [open, setOpen] = useState(false);
  const [opts, setOpts] = useState(null);
  const [pick, setPick] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [onTheWay, setOnTheWay] = useState(["paid", "processing"].includes(order.status));
  useEffect(() => { if (open && !opts) axios.get(`${API}/marketplace/couriers/mine`, { headers }).then((r) => setOpts(r.data)).catch(() => setOpts({ store_couriers: [], catalog: [] })); }, [open, opts, headers]);
  const assign = async () => {
    setBusy(true);
    try {
      const body = { mark_on_the_way: onTheWay, phone: phone || null };
      if (pick.startsWith("c:")) body.courier_id = pick.slice(2); else if (pick.startsWith("p:")) body.partner_id = pick.slice(2); else body.name = name;
      const r = await axios.patch(`${API}/marketplace/orders/${order.id}/courier`, body, { headers });
      onChange?.(r.data); setOpen(false);
      brunoToast.success(__t("Cliente avisado: ya sabe quién lleva su pedido"));
    } catch (e) { brunoToast.error(detailMsg(e) || __t("No se pudo asignar el mensajero")); }
    finally { setBusy(false); }
  };
  if (!open) return <Button size="sm" variant="secondary" className="rounded-full h-8" disabled={busy} onClick={() => setOpen(true)} data-testid={`order-courier-btn-${order.id}`}><Bike className="w-3.5 h-3.5 mr-1" /> {order.courier ? __t("Cambiar mensajero") : __t("Asignar mensajero")}</Button>;
  const custom = pick === "" || pick === "custom";
  return (
    <div className="w-full rounded-xl border border-border/60 bg-muted/30 p-2.5 space-y-2" data-testid={`order-courier-form-${order.id}`}>
      <p className="text-[11px] text-muted-foreground">{__t("El cliente recibe una notificación con el nombre y el teléfono de quien lleva el pedido.")}</p>
      {!opts ? <Loader2 className="w-4 h-4 animate-spin" /> : (
        <select value={pick} onChange={(e) => setPick(e.target.value)} className="w-full h-9 rounded-md border bg-background px-2 text-xs" data-testid={`order-courier-select-${order.id}`}>
          <option value="custom">{__t("Escribir mensajero…")}</option>
          {opts.store_couriers.length > 0 && <optgroup label={__t("Mis mensajeros")}>{opts.store_couriers.map((c) => <option key={c.id} value={`c:${c.id}`}>{c.name}{c.phone ? ` · ${c.phone}` : ""}</option>)}</optgroup>}
          {opts.catalog.length > 0 && <optgroup label={__t("Empresas locales (catálogo BRUNO)")}>{opts.catalog.map((p) => <option key={p.id} value={`p:${p.id}`}>{p.name}{p.phone ? ` · ${p.phone}` : ""}{p.country ? ` · ${p.country}` : ""}</option>)}</optgroup>}
        </select>
      )}
      <div className="flex flex-wrap gap-2">
        {custom && <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={__t("Nombre del mensajero o empresa")} maxLength={60} className="h-8 flex-1 min-w-[10rem] text-xs" data-testid={`order-courier-name-${order.id}`} />}
        <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={__t("Teléfono (opcional)")} maxLength={30} className="h-8 w-40 text-xs" data-testid={`order-courier-phone-${order.id}`} />
      </div>
      {["paid", "processing"].includes(order.status) && <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={onTheWay} onChange={(e) => setOnTheWay(e.target.checked)} data-testid={`order-courier-ontheway-${order.id}`} />{__t("Marcar también «En camino»")}</label>}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" className="rounded-full h-8" disabled={busy || (custom && name.trim().length < 2)} onClick={assign} data-testid={`order-courier-send-${order.id}`}><Bike className="w-3.5 h-3.5 mr-1" /> {__t("Asignar y avisar")}</Button>
        <Button size="sm" variant="ghost" className="rounded-full h-8" disabled={busy} onClick={() => setOpen(false)} data-testid={`order-courier-cancel-${order.id}`}>{__t("Cerrar")}</Button>
      </div>
    </div>
  );
};

/** role: "buyer" | "seller" */
export const MarketplaceOrderCard = ({ order, role, statuses: statusesProp, headers, onChange }) => {
  const navigate = useNavigate();
  const isRest = order.order_type === "restaurant";
  const statuses = order.status_labels || statusesProp || {};
  const [busy, setBusy] = useState(false);
  const [tracking, setTracking] = useState(order.tracking_number || "");
  const other = role === "buyer" ? order.seller : order.buyer;
  const openChat = async () => {
    try {
      const r = await axios.post(`${API}/chats`, { participant_id: other.id }, { headers });
      navigate(`/chat/${r.data?.id || r.data?.chat_id}`);
    } catch { brunoToast.error(__t("No se pudo abrir el chat")); }
  };

  const setStatus = async (status, extra = {}) => {
    setBusy(true);
    try {
      const r = await axios.patch(`${API}/marketplace/orders/${order.id}/status`, { status, ...extra }, { headers });
      onChange?.(r.data);
      brunoToast.success(`${__t("Pedido")} ${__t(statuses[status] || status)}`);
    } catch (e) { brunoToast.error(detailMsg(e) || "No se pudo actualizar el pedido"); }
    finally { setBusy(false); }
  };

  const [readyOpen, setReadyOpen] = useState(false);
  const [readyDate, setReadyDate] = useState(() => { const rb = order.fulfillment?.ready_by ? new Date(order.fulfillment.ready_by) : null; const iso = rb ? `${rb.getFullYear()}-${String(rb.getMonth() + 1).padStart(2, "0")}-${String(rb.getDate()).padStart(2, "0")}` : ""; return iso && iso >= todayIso() ? iso : todayIso(); });
  const [readyNote, setReadyNote] = useState("");
  const notifyReady = async (now = false) => {
    setBusy(true);
    try {
      const r = await axios.post(`${API}/marketplace/orders/${order.id}/notify-ready`, { ready_at: now ? null : (readyDate || null), note: readyNote || null }, { headers });
      const { chat_id, ...updated } = r.data;
      onChange?.(updated);
      setReadyOpen(false); setReadyNote("");
      brunoToast.success(__t("Aviso enviado al comprador"), { action: { label: __t("Ver chat"), onClick: () => navigate(`/chat/${chat_id}`) } });
    } catch (e) { brunoToast.error(detailMsg(e) || "No se pudo enviar el aviso"); }
    finally { setBusy(false); }
  };
  const readyQuickReply = role === "seller" && ["paid", "processing"].includes(order.status) && (
    <div className="space-y-2" data-testid={`order-ready-block-${order.id}`}>
      {!readyOpen ? (
        <Button size="sm" variant="secondary" className="rounded-full h-8" disabled={busy} onClick={() => setReadyOpen(true)} data-testid={`order-ready-btn-${order.id}`}><BellRing className="w-3.5 h-3.5 mr-1" /> {order.ready_notified_at ? __t("Avisar de nuevo") : __t("Avisar cuándo estará listo")}</Button>
      ) : (
        <div className="rounded-xl border border-border/60 bg-muted/30 p-2.5 space-y-2">
          <p className="text-[11px] text-muted-foreground">{__t("Se envía como mensaje al comprador en vuestro chat.")}</p>
          <div className="flex flex-wrap items-center gap-2">
            <Input type="date" min={todayIso()} value={readyDate} onChange={(e) => setReadyDate(e.target.value)} className="h-8 w-40 text-xs" data-testid={`order-ready-date-${order.id}`} />
            <Input value={readyNote} onChange={(e) => setReadyNote(e.target.value)} placeholder={__t("Nota opcional (p. ej. te escribo al salir)")} maxLength={300} className="h-8 flex-1 min-w-[10rem] text-xs" data-testid={`order-ready-note-${order.id}`} />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" className="rounded-full h-8" disabled={busy || !readyDate} onClick={() => notifyReady(false)} data-testid={`order-ready-send-${order.id}`}><CalendarCheck className="w-3.5 h-3.5 mr-1" /> {__t("Estará listo ese día")}</Button>
            <Button size="sm" variant="outline" className="rounded-full h-8" disabled={busy} onClick={() => notifyReady(true)} data-testid={`order-ready-now-${order.id}`}><CheckCircle2 className="w-3.5 h-3.5 mr-1" /> {__t("Ya está listo")}</Button>
            <Button size="sm" variant="ghost" className="rounded-full h-8" disabled={busy} onClick={() => setReadyOpen(false)} data-testid={`order-ready-cancel-${order.id}`}>{__t("Cerrar")}</Button>
          </div>
        </div>
      )}
    </div>
  );

  const refundVia = order.paid_via === "octo_a" ? "Octo Oro" : "Stripe";
  const canAssignCourier = role === "seller" && ["delivery", "ship"].includes(order.delivery_mode) && ["paid", "processing", "shipped"].includes(order.status);
  const sellerActions = role === "seller" && isRest ? (
    <div className="flex flex-wrap gap-2" data-testid={`order-rest-actions-${order.id}`}>
      {order.status === "paid" && <Button size="sm" className="rounded-full h-8" disabled={busy} onClick={() => setStatus("processing")} data-testid={`order-processing-${order.id}`}><UtensilsCrossed className="w-3.5 h-3.5 mr-1" /> {__t("Preparando")}</Button>}
      {order.status === "processing" && order.delivery_mode === "pickup" && <Button size="sm" className="rounded-full h-8" disabled={busy} onClick={() => setStatus("ready")} data-testid={`order-ready-pickup-${order.id}`}><CheckCircle2 className="w-3.5 h-3.5 mr-1" /> {__t("Listo para recoger")}</Button>}
      {order.status === "processing" && order.delivery_mode === "delivery" && <Button size="sm" className="rounded-full h-8" disabled={busy} onClick={() => setStatus("shipped")} data-testid={`order-on-the-way-${order.id}`}><Bike className="w-3.5 h-3.5 mr-1" /> {__t("En camino")}</Button>}
      {["ready", "shipped"].includes(order.status) && <Button size="sm" variant="outline" className="rounded-full h-8" disabled={busy} onClick={() => setStatus("delivered")} data-testid={`order-delivered-${order.id}`}><CheckCircle2 className="w-3.5 h-3.5 mr-1" /> {__t("Entregado")}</Button>}
      {["paid", "processing"].includes(order.status) && <Button size="sm" variant="ghost" className="rounded-full h-8 text-destructive" disabled={busy} onClick={() => { if (window.confirm(`Cancelar y reembolsar al cliente por ${refundVia}?`)) setStatus("cancelled", { note: __t("Cancelado por el restaurante") }); }} data-testid={`order-cancel-${order.id}`}><XCircle className="w-3.5 h-3.5 mr-1" /> {__t("Cancelar y reembolsar")}</Button>}
    </div>
  ) : role === "seller" && (
    <div className="flex flex-wrap gap-2">
      {order.status === "paid" && <Button size="sm" className="rounded-full h-8" disabled={busy} onClick={() => setStatus("processing")} data-testid={`order-processing-${order.id}`}><Package className="w-3.5 h-3.5 mr-1" /> {__t("Preparando")}</Button>}
      {["paid", "processing"].includes(order.status) && (
        <div className="flex items-center gap-1.5">
          {order.delivery_mode === "ship" && <Input value={tracking} onChange={(e) => setTracking(e.target.value)} placeholder={__t("Nº de guía (opcional)")} className="h-8 w-40 text-xs" data-testid={`order-tracking-${order.id}`} />}
          <Button size="sm" variant="outline" className="rounded-full h-8" disabled={busy} onClick={() => setStatus("shipped", { tracking_number: tracking || null })} data-testid={`order-shipped-${order.id}`}><Truck className="w-3.5 h-3.5 mr-1" /> {order.delivery_mode === "ship" ? __t("Enviado") : __t("Entregando")}</Button>
        </div>
      )}
      {order.status === "shipped" && <Button size="sm" variant="outline" className="rounded-full h-8" disabled={busy} onClick={() => setStatus("delivered")} data-testid={`order-delivered-${order.id}`}><CheckCircle2 className="w-3.5 h-3.5 mr-1" /> {__t("Entregado")}</Button>}
      {["paid", "processing"].includes(order.status) && <Button size="sm" variant="ghost" className="rounded-full h-8 text-destructive" disabled={busy} onClick={() => { if (window.confirm(`Cancelar y reembolsar al comprador por ${refundVia}?`)) setStatus("cancelled", { note: __t("Cancelado por el vendedor") }); }} data-testid={`order-cancel-${order.id}`}><XCircle className="w-3.5 h-3.5 mr-1" /> {__t("Cancelar y reembolsar")}</Button>}
    </div>
  );
  const buyerActions = role === "buyer" && ["shipped", "ready", "processing", "paid"].includes(order.status) && (
    <Button size="sm" variant="outline" className="rounded-full h-8" disabled={busy} onClick={() => setStatus("delivered")} data-testid={`order-confirm-${order.id}`}><CheckCircle2 className="w-3.5 h-3.5 mr-1" /> {__t("Confirmar que lo recibí")}</Button>
  );

  return (
    <div className="rounded-2xl border border-border/60 p-3 text-sm space-y-2.5" data-testid={`mkt-order-${order.id}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold truncate">{isRest ? <span className="inline-flex items-center gap-1"><UtensilsCrossed className="w-3.5 h-3.5 text-primary" />{order.store_name || __t("Restaurante")}</span> : "Pedido"} {order.id.slice(0, 8).toUpperCase()}</p>
          <p className="text-[11px] text-muted-foreground flex items-center gap-1"><Store className="w-3 h-3" /> {role === "buyer" ? (isRest ? __t("Restaurante") : __t("Vendedor")) : (isRest ? __t("Cliente") : "Comprador")}: {role === "buyer" && isRest && order.store_name ? order.store_name : other?.name}{role === "buyer" && isRest && order.store_name ? "" : other?.username ? ` · @${other.username}` : ""}</p>
        </div>
        <div className="flex flex-col items-end gap-1"><StatusChip status={order.status} label={order.status_label} />{order.paid_via === "octo_a" && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 text-[10px] font-semibold" data-testid={`order-paid-octo-${order.id}`}><Coins className="w-3 h-3" /> {__t("Octo Oro")}</span>}</div>
      </div>
      <ul className="space-y-1">
        {order.items.map((it) => (
          <li key={`${it.product_id}:${it.variant_label || ""}`} className="flex items-center gap-2">
            {it.image ? <img src={it.image} alt="" className="w-9 h-9 rounded-lg object-cover" /> : <div className="w-9 h-9 rounded-lg bg-muted grid place-items-center"><Package className="w-4 h-4 text-muted-foreground" /></div>}
            <span className="flex-1 truncate">{it.title}{it.variant_label && <span className="text-primary font-medium" data-testid={`order-item-variant-${order.id}`}> · {it.variant_label}</span>} <span className="text-muted-foreground">× {it.quantity}</span></span>
            <span className="tabular-nums">{fmtMoney(it.subtotal, order.currency)}</span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>{isRest ? (order.delivery_mode === "pickup" ? <><Store className="inline w-3.5 h-3.5 mr-1" />{__t("Recoger en el local")}{order.fulfillment?.pickup_address ? ` · ${order.fulfillment.pickup_address}` : ""}</> : <><Bike className="inline w-3.5 h-3.5 mr-1" />{__t("Domicilio")}{order.fulfillment?.zone?.name ? ` · ${order.fulfillment.zone.name}` : ""} {order.shipping > 0 ? fmtMoney(order.shipping, order.currency) : __t("sin costo")}</>) : order.delivery_mode === "ship" ? <><Truck className="inline w-3.5 h-3.5 mr-1" />{__t("Envío")} {order.shipping > 0 ? fmtMoney(order.shipping, order.currency) : "incluido"}{order.carrier ? ` · ${order.carrier}` : ""}{order.tracking_number ? ` · guía ${order.tracking_number}` : ""}</> : <><MessageCircle className="inline w-3.5 h-3.5 mr-1" />{__t("Entrega coordinada por chat")}</>}</span>
        <span className="font-bold text-foreground tabular-nums">Total {fmtMoney(order.total, order.currency)}</span>
      </div>
      {order.courier && (
        <p className="text-[11px] font-medium text-sky-700 dark:text-sky-300 flex flex-wrap items-center gap-1" data-testid={`order-courier-${order.id}`}><Bike className="w-3 h-3" /> {__t("Lo lleva")} <b>{order.courier.name}</b>{order.courier.phone && <a href={`tel:${order.courier.phone.replace(/[^0-9+]/g, "")}`} className="inline-flex items-center gap-0.5 underline" data-testid={`order-courier-phone-link-${order.id}`}><Phone className="w-3 h-3" />{order.courier.phone}</a>}{order.courier.note ? <span className="text-muted-foreground font-normal">· {order.courier.note}</span> : null}</p>
      )}
      {order.ready_at && <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-1" data-testid={`order-ready-at-${order.id}`}><CalendarCheck className="w-3 h-3" /> {role === "buyer" ? __t("El vendedor avisó: listo") : __t("Avisaste: listo")} {readyLabel(order)}</p>}
      {order.fulfillment?.mode === "prepared" && <p className="text-[11px] text-muted-foreground" data-testid={`order-fulfillment-${order.id}`}>{__t("Preparación:")} {order.fulfillment.preparation_days} {__t("día")}{order.fulfillment.preparation_days === 1 ? "" : "s"}{order.fulfillment.ready_by ? ` · listo aprox. ${new Date(order.fulfillment.ready_by).toLocaleDateString(dateLocale())}` : ""}</p>}
      {order.sale_type === "subscription" && <p className="text-[11px] text-primary font-medium" data-testid={`order-subscription-${order.id}`}>{__t("Suscripción")}{order.billing_reason === "subscription_cycle" ? __t(" · renovación") : ""}{order.subscription_status === "canceled" ? " · cancelada" : ""}</p>}
      {role === "seller" && <p className="text-[11px] text-muted-foreground">{__t("Comisión BRUNO")} {fmtMoney(order.bruno_fee, order.currency)} · recibes {fmtMoney(order.seller_net, order.currency)}{order.paid_via === "octo_a" ? ` · ${__t("en Octo Oro, sin tarifa de tarjeta")}` : ""}</p>}
      {role === "buyer" && (order.payment_octo_b_minor > 0 || order.paid_via === "octo_a") && (
        <p className="text-[11px] text-emerald-700 dark:text-emerald-300" data-testid={`order-payment-note-${order.id}`}>
          {order.payment_octo_b_minor > 0 ? `${__t("Descuento Octo Plata en este pago")}: −${fmtMoney(order.payment_octo_b_minor / 100, order.currency)} (${order.payment_octo_b} Plata) · ` : ""}
          {order.paid_via === "octo_a" ? `${__t("Pagaste")} ${Number(order.payment_charged_minor || 0).toLocaleString(numberLocale())} Oro` : `${__t("Pagaste con tarjeta")} ${fmtMoney((order.payment_charged_minor || 0) / 100, order.currency)}`}{order.payment_children > 1 ? ` ${__t("por")} ${order.payment_children} ${__t("pedidos")}` : ""}
        </p>
      )}
      {["ship", "delivery"].includes(order.delivery_mode) && order.address && role === "seller" && (
        <p className="text-[11px] text-muted-foreground flex items-start gap-1" data-testid={`order-address-${order.id}`}><MapPin className="w-3 h-3 mt-0.5 shrink-0" />{order.address.name} · {order.address.line1}{order.address.line2 ? `, ${order.address.line2}` : ""}, {order.address.city}{order.address.state ? `, ${order.address.state}` : ""} {order.address.postal_code || ""} · {order.address.country}{order.address.phone ? ` · ${order.address.phone}` : ""}</p>
      )}
      <Timeline history={order.history} statuses={statuses} />
      <VerifiedDeliveryPanel order={order} role={role} headers={headers} onChange={onChange} />
      {readyQuickReply}
      <div className="flex flex-wrap items-center gap-2">
        {sellerActions}{buyerActions}
        {canAssignCourier && <CourierAssign order={order} headers={headers} busy={busy} setBusy={setBusy} onChange={onChange} />}
        {other?.id && <Button size="sm" variant="ghost" className="rounded-full h-8" onClick={openChat} data-testid={`order-chat-${order.id}`}><MessageCircle className="w-3.5 h-3.5 mr-1" /> {__t("Chat")}</Button>}
        {busy && <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />}
      </div>
    </div>
  );
};

export const PiupOrderCard = ({ order, statuses = {} }) => (
  <div className="rounded-2xl border border-orange-300/50 bg-orange-50/40 dark:bg-orange-950/10 p-3 text-sm space-y-2" data-testid={`piup-order-${order.id}`}>
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0">
        <p className="font-semibold truncate flex items-center gap-1.5"><OvcMark size={16} /> PIUP · {order.product_name}</p>
        <p className="text-[11px] text-muted-foreground">{order.shape_label} {order.size_label} · {order.color_name} · × {order.quantity} · Pedido {order.id.slice(0, 8).toUpperCase()}</p>
      </div>
      <StatusChip status={order.status} label={__t(statuses[order.status] || order.status)} />
    </div>
    <div className="flex items-center justify-between text-xs text-muted-foreground">
      <span>{order.tracking_number ? `Guía ${order.tracking_number}${order.carrier ? ` · ${order.carrier}` : ""}` : "Lo prepara Octopus Vision Company"}</span>
      <span className="font-bold text-foreground tabular-nums">{fmtMoney(order.total_price, order.currency)}</span>
    </div>
    {order.history && <Timeline history={order.history} statuses={statuses} />}
  </div>
);
