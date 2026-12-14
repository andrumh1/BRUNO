import { canBuyDigitalHere } from "@/lib/storePolicy";
import React, { useCallback, useEffect, useState } from "react";
import BrunoLoader from "@/components/bruno/BrunoLoader";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import { ArrowLeft, Trash2, Plus, Minus, ShoppingBag, Truck, MessageCircle, AlertTriangle, Lock, Package, Store, Bike, UtensilsCrossed, ExternalLink, Coins, Download } from "lucide-react";
import { ConfirmedBadge } from "@/components/mall/ConfirmedBadge";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { fmtMoney, detailMsg } from "@/hooks/useBrunoCheckout";
import { openCheckout } from "@/lib/openCheckout";
import { t as __t, numberLocale } from "@/contexts/LanguageContext";
import { OctoPayBox } from "@/components/mall/OctoPayBox";

const API = process.env.REACT_APP_BACKEND_URL + "/api";
const EMPTY_ADDR = { name: "", phone: "", line1: "", line2: "", city: "", state: "", postal_code: "", country: "CO", notes: "" };

const QtyControl = ({ item, onChange, onRemove }) => (
  <div className="flex items-center gap-1">
    <button type="button" onClick={() => onChange(item.quantity - 1)} disabled={item.quantity <= 1} className="w-7 h-7 rounded-full border grid place-items-center disabled:opacity-40" data-testid={`cart-dec-${item.product_id}`}><Minus className="w-3 h-3" /></button>
    <span className="w-6 text-center text-sm tabular-nums" data-testid={`cart-qty-${item.product_id}`}>{item.quantity}</span>
    <button type="button" onClick={() => onChange(item.quantity + 1)} disabled={item.stock != null && item.quantity >= item.stock} className="w-7 h-7 rounded-full border grid place-items-center disabled:opacity-40" data-testid={`cart-inc-${item.product_id}`}><Plus className="w-3 h-3" /></button>
    <button type="button" onClick={onRemove} className="ml-1 w-7 h-7 rounded-full grid place-items-center text-destructive hover:bg-destructive/10" data-testid={`cart-remove-${item.product_id}`}><Trash2 className="w-3.5 h-3.5" /></button>
  </div>
);

const DeliveryPicker = ({ group, value, onChange }) => (
  <div className="grid grid-cols-2 gap-2" data-testid={`delivery-${group.seller_id}`}>
    <button type="button" disabled={!group.can_ship} onClick={() => onChange("ship")} className={`rounded-xl border p-2.5 text-left text-xs transition-colors disabled:opacity-40 ${value === "ship" ? "border-primary bg-primary/5" : "border-border"}`} data-testid={`delivery-ship-${group.seller_id}`}>
      <span className="flex items-center gap-1.5 font-semibold"><Truck className="w-3.5 h-3.5" /> {__t("Envío a domicilio")}</span>
      <span className="text-muted-foreground">{group.can_ship ? (group.shipping > 0 ? `+ ${fmtMoney(group.shipping, group.currency)}` : __t("Envío incluido")) : __t("No disponible para estos productos")}</span>
    </button>
    <button type="button" disabled={!group.can_chat} onClick={() => onChange("chat")} className={`rounded-xl border p-2.5 text-left text-xs transition-colors disabled:opacity-40 ${value === "chat" ? "border-primary bg-primary/5" : "border-border"}`} data-testid={`delivery-chat-${group.seller_id}`}>
      <span className="flex items-center gap-1.5 font-semibold"><MessageCircle className="w-3.5 h-3.5" /> {__t("Coordinar por chat")}</span>
      <span className="text-muted-foreground">{group.can_chat ? __t("Pagas aquí, acuerdan la entrega") : __t("El vendedor solo envía")}</span>
    </button>
  </div>
);

/* Restaurante: domicilio (zona con costo y pedido mínimo) o recogida en el local; cerrado = no acepta pedidos. */
const RestaurantPicker = ({ group, value, onChange }) => {
  const st = group.store;
  const zoneId = value?.startsWith("delivery:") ? value.split(":")[1] : "";
  const zone = st.delivery_zones.find((z) => z.id === zoneId);
  const belowMin = zone && Number(zone.min_order || 0) > group.subtotal;
  return (
    <div className="space-y-2" data-testid={`rest-delivery-${st.id}`}>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={!st.delivery_enabled} onClick={() => onChange(`delivery:${zoneId || st.delivery_zones[0]?.id || ""}`)} className={`rounded-xl border p-2.5 text-left text-xs transition-colors disabled:opacity-40 ${value?.startsWith("delivery") ? "border-primary bg-primary/5" : "border-border"}`} data-testid={`rest-delivery-mode-${st.id}`}>
          <span className="flex items-center gap-1.5 font-semibold"><Bike className="w-3.5 h-3.5" /> {__t("Domicilio")}</span>
          <span className="text-muted-foreground">{st.delivery_enabled ? __t("Elige tu zona") : __t("No disponible")}</span>
        </button>
        <button type="button" disabled={!st.pickup_enabled} onClick={() => onChange("pickup")} className={`rounded-xl border p-2.5 text-left text-xs transition-colors disabled:opacity-40 ${value === "pickup" ? "border-primary bg-primary/5" : "border-border"}`} data-testid={`rest-pickup-mode-${st.id}`}>
          <span className="flex items-center gap-1.5 font-semibold"><Store className="w-3.5 h-3.5" /> {__t("Recoger en el local")}</span>
          <span className="text-muted-foreground truncate block">{st.pickup_enabled ? (st.address || __t("Sin costo")) : __t("No disponible")}</span>
        </button>
      </div>
      {value?.startsWith("delivery") && st.delivery_enabled && (
        <div className="space-y-1.5">
          <div className="flex flex-wrap gap-1.5">
            {st.delivery_zones.map((z) => <button key={z.id} type="button" onClick={() => onChange(`delivery:${z.id}`)} className={`rounded-full border px-3 py-1 text-[11px] ${zoneId === z.id ? "border-primary bg-primary text-white" : "border-border"}`} data-testid={`rest-zone-${z.id}`}>{z.name} · {Number(z.fee) > 0 ? `+${fmtMoney(z.fee, group.currency)}` : __t("gratis")}{Number(z.min_order) > 0 ? ` · ${__t("mín.")} ${fmtMoney(z.min_order, group.currency)}` : ""}</button>)}
          </div>
          {belowMin && <p className="text-[11px] text-amber-700 flex items-center gap-1" data-testid={`rest-min-order-${st.id}`}><AlertTriangle className="w-3 h-3" />{__t("Pedido mínimo para")} {zone.name}: {fmtMoney(zone.min_order, group.currency)} — {__t("agrega")} {fmtMoney(Number(zone.min_order) - group.subtotal, group.currency)} {__t("más")}</p>}
        </div>
      )}
      {st.external_links?.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground"><span>{__t("También en:")}</span>{st.external_links.map((l, i) => <a key={i} href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-semibold hover:bg-muted" style={l.color ? { borderColor: l.color, color: l.color } : undefined} data-testid={`rest-ext-${st.id}-${i}`}><ExternalLink className="w-3 h-3" />{l.name}</a>)}</div>
      )}
    </div>
  );
};

const AddressForm = ({ value, onChange }) => {
  const f = (k) => ({ value: value[k] || "", onChange: (e) => onChange({ ...value, [k]: e.target.value }), "data-testid": `addr-${k}` });
  return (
    <div className="grid grid-cols-2 gap-2" data-testid="address-form">
      <Input placeholder={__t("Nombre de quien recibe *")} className="col-span-2 h-10" {...f("name")} />
      <Input placeholder={__t("Teléfono")} className="h-10" {...f("phone")} />
      <Input placeholder={__t("País *")} className="h-10" {...f("country")} />
      <Input placeholder={__t("Dirección *")} className="col-span-2 h-10" {...f("line1")} />
      <Input placeholder={__t("Apto, torre, referencia")} className="col-span-2 h-10" {...f("line2")} />
      <Input placeholder={__t("Ciudad *")} className="h-10" {...f("city")} />
      <Input placeholder={__t("Departamento / Estado")} className="h-10" {...f("state")} />
      <Input placeholder={__t("Código postal")} className="h-10" {...f("postal_code")} />
      <Input placeholder={__t("Notas para la entrega")} className="h-10" {...f("notes")} />
    </div>
  );
};

const CartPage = () => {
  const navigate = useNavigate();
  const { user, token } = useAuth();
  const headers = { Authorization: `Bearer ${token}` };
  const [summary, setSummary] = useState(null);
  const [delivery, setDelivery] = useState({});
  const [address, setAddress] = useState(EMPTY_ADDR);
  const [processing, setProcessing] = useState(false);
  const [payWith, setPayWith] = useState("stripe");
  const [octoB, setOctoB] = useState(0);

  const load = useCallback(async () => {
    try {
      const r = await axios.get(`${API}/marketplace/cart/summary`, { headers });
      setSummary(r.data);
      setDelivery((d) => Object.fromEntries(r.data.groups.map((g) => [g.key, d[g.key] || (g.type === "restaurant" ? (g.store.pickup_enabled ? "pickup" : `delivery:${g.store.delivery_zones[0]?.id || ""}`) : (g.can_ship ? "ship" : "chat"))])));
    } catch { setSummary({ groups: [], problems: [], subtotal: 0 }); }
    // eslint-disable-next-line
  }, [token]);

  useEffect(() => { if (!user) navigate("/login"); else load(); }, [user, load, navigate]);

  const setQty = async (pid, q, vid) => { try { await axios.put(`${API}/marketplace/cart/${pid}`, { quantity: q, variant_id: vid || null }, { headers }); load(); } catch (e) { brunoToast.error(detailMsg(e) || "No se pudo actualizar"); } };
  const remove = async (pid, vid) => { await axios.delete(`${API}/marketplace/cart/${pid}`, { headers, params: vid ? { variant_id: vid } : {} }); load(); };

  const zoneOf = (g) => { const v = delivery[g.key] || ""; return g.type === "restaurant" && v.startsWith("delivery:") ? g.store.delivery_zones.find((z) => z.id === v.split(":")[1]) : null; };
  const needsAddress = summary?.groups.some((g) => delivery[g.key] === "ship" || (g.type === "restaurant" && (delivery[g.key] || "").startsWith("delivery")));
  const shippingTotal = (summary?.groups || []).reduce((a, g) => a + (delivery[g.key] === "ship" ? g.shipping : (zoneOf(g) ? Number(zoneOf(g).fee || 0) : 0)), 0);
  const total = (summary?.subtotal || 0) + shippingTotal;
  const octo = summary?.octo;
  const bMax = octo ? Math.min(octo.b_max, payWith === "stripe" ? Math.max(0, Math.floor((Math.round(total * 100) - 50) * octo.rate_b_per_a)) : octo.b_max) : 0;
  const bApplied = Math.min(octoB, bMax);
  const bDiscount = octo && bApplied > 0 ? Math.round(bApplied / octo.rate_b_per_a) / 100 : 0;
  const charge = Math.max(0, Math.round((total - bDiscount) * 100) / 100);
  const oroNeeded = Math.round(charge * 100);
  const oroEnough = octo ? octo.a_balance >= oroNeeded : false;
  const closedGroups = (summary?.groups || []).filter((g) => g.type === "restaurant" && g.store.is_open === false);
  const restInvalid = (summary?.groups || []).some((g) => g.type === "restaurant" && ((delivery[g.key] || "").startsWith("delivery") ? (!zoneOf(g) || Number(zoneOf(g).min_order || 0) > g.subtotal) : delivery[g.key] !== "pickup"));
  const hardProblems = (summary?.problems || []).filter((p) => !p.soft);
  const digitalBlocked = !canBuyDigitalHere() && !!summary?.groups?.some((g) => g.type === "digital");
  const blocked = digitalBlocked || !summary || summary.groups.length === 0 || hardProblems.length > 0 || closedGroups.length > 0 || restInvalid || summary.groups.some((g) => !g.seller_ready) || (needsAddress && (!address.name || !address.line1 || !address.city || !address.country)) || (payWith === "octo_a" && !oroEnough);

  const checkout = async () => {
    setProcessing(true);
    try {
      const r = await axios.post(`${API}/marketplace/checkout`, { origin_url: window.location.origin, delivery, address: needsAddress ? address : null, pay_with: payWith, octo_b: bApplied }, { headers });
      if (r.data.paid) { brunoToast.success(__t("Pedido pagado con Octo Oro")); navigate(`/payment/success?kind=marketplace_order&ref=${r.data.order_id}&paid=octo`); return; }
      if (!r.data.checkout_url) { brunoToast.error(process.env.REACT_APP_DEMO === "1" ? __t("Demo: aquí se abre el pago seguro con tarjeta (Stripe). En la demo no se cobran pagos reales.") : __t("No se pudo abrir el pago seguro. Intenta de nuevo.")); setProcessing(false); return; }
      openCheckout(r.data.checkout_url);
    } catch (e) {
      const d = e?.response?.data?.detail;
      if (d?.code === "cart_problems") { brunoToast.error(d.problems.map((p) => p.message).join(" · ")); load(); }
      else if (d?.code === "octo_insufficient") { brunoToast.error(d.message || __t("Saldo Octo insuficiente")); load(); }
      else if (d?.code === "store_closed" || d?.code === "min_order" || d?.code === "zone_required") { brunoToast.error(d.message); load(); }
      else brunoToast.error(detailMsg(e) || "No se pudo iniciar el pago");
      setProcessing(false);
    }
  };

  if (!summary) return <BrunoLoader />;

  return (
    <div className="min-h-screen bg-background" data-testid="cart-page">
      <div className="sticky top-0 z-30 bg-background/95 backdrop-blur border-b" style={{ paddingTop: "var(--safe-top, 0px)" }}>
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-3">
          <Link to="/mall"><Button variant="ghost" size="icon" className="rounded-full" data-testid="cart-back"><ArrowLeft className="w-5 h-5" /></Button></Link>
          <h1 className="text-xl font-bold flex-1">{__t("Carrito")}</h1>
          <span className="text-xs text-muted-foreground">{summary.items_count || 0} {summary.items_count === 1 ? "producto" : "productos"}</span>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-5 space-y-5">
        {summary.groups.length === 0 ? (
          <div className="text-center py-20" data-testid="cart-empty">
            <ShoppingBag className="w-16 h-16 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-xl font-bold mb-2">{__t("Tu carrito está vacío")}</h3>
            <p className="text-muted-foreground mb-6">{__t("Explora el marketplace y encuentra productos de la comunidad.")}</p>
            <Link to="/mall"><Button>{__t("Ir al MALL")}</Button></Link>
          </div>
        ) : (
          <>
            {hardProblems.length > 0 && (
              <div className="rounded-xl border border-amber-400/50 bg-amber-50 dark:bg-amber-950/20 p-3 text-xs space-y-1" data-testid="cart-problems">
                {hardProblems.map((p, i) => <p key={i} className="flex items-center gap-1.5"><AlertTriangle className="w-3.5 h-3.5 text-amber-600" />{p.message}</p>)}
              </div>
            )}
            {summary.groups.map((g) => (
              <section key={g.key} className={`rounded-2xl border p-3 space-y-3 ${g.type === "restaurant" && g.store.is_open === false ? "border-amber-400/60" : "border-border/60"}`} data-testid={`cart-group-${g.key}`}>
                <div className="flex items-center gap-2">
                  {g.type === "restaurant" ? (
                    <Link to={`/mall/store/${g.store.id}`} className="w-8 h-8 rounded-full bg-primary/10 grid place-items-center overflow-hidden shrink-0">{g.store.logo_url ? <img src={g.store.logo_url} alt="" className="w-full h-full object-cover" /> : <UtensilsCrossed className="w-4 h-4 text-primary" />}</Link>
                  ) : <div className="w-8 h-8 rounded-full bg-primary/10 grid place-items-center"><Store className="w-4 h-4 text-primary" /></div>}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold flex items-center gap-1.5 min-w-0"><span className="truncate">{g.type === "restaurant" ? g.store.name : g.seller.name}</span>{g.type === "restaurant" && <ConfirmedBadge store={g.store} size="icon" />}</p>
                    <p className="text-[11px] text-muted-foreground">{g.type === "digital" ? <span className="font-semibold text-primary" data-testid={`cart-digital-label-${g.seller_id}`}>{__t("Productos digitales · acceso después del pago")}</span> : g.type !== "restaurant" && summary.groups.some((x) => x.type === "digital" && x.seller_id === g.seller_id) ? <>{__t("Productos físicos · envío o entrega")}{g.seller.username ? ` · @${g.seller.username}` : ""}</> : g.type === "restaurant" ? <>{__t("Restaurante")} · {g.store.is_open === false ? <span className="font-bold text-amber-700">{__t("CERRADO ahora")}</span> : g.store.is_open ? <span className="font-bold text-emerald-600">{__t("ABIERTO")}</span> : ""}</> : g.seller.username ? `@${g.seller.username}` : ""}</p>
                  </div>
                  {!g.seller_ready && <span className="text-[10px] font-semibold rounded-full bg-amber-500/15 text-amber-700 px-2 py-0.5" data-testid={`seller-not-ready-${g.seller_id}`}>{__t("Cobros no activados")}</span>}
                </div>
                {g.items.map((it) => (
                  <div key={`${it.product_id}:${it.variant_id || ""}`} className="flex items-center gap-3" data-testid={`cart-item-${it.product_id}`}>
                    <Link to={`/mall/p/${it.product_id}`} className="shrink-0">{it.image ? <img src={it.image} alt="" className="w-14 h-14 rounded-xl object-cover" /> : <div className="w-14 h-14 rounded-xl bg-muted grid place-items-center"><Package className="w-5 h-5 text-muted-foreground" /></div>}</Link>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{it.title}{it.variant_label && <span className="text-muted-foreground font-normal" data-testid={`cart-item-variant-${it.product_id}`}> · {it.variant_label}</span>}</p>
                      {it.product_kind === "digital" ? (
                        <>
                          <p className="text-xs text-muted-foreground">{fmtMoney(it.price, g.currency)}{it.digital_format ? ` · ${it.digital_format}` : ""}</p>
                          {it.digital_includes && <p className="text-[11px] text-muted-foreground line-clamp-2">{__t("Recibes")}: {it.digital_includes}</p>}
                          <button type="button" onClick={() => remove(it.product_id, it.variant_id)} className="mt-1 text-[11px] text-destructive inline-flex items-center gap-1" data-testid={`cart-remove-${it.product_id}`}><Trash2 className="w-3 h-3" /> {__t("Quitar")}</button>
                        </>
                      ) : (
                        <>
                          <p className="text-xs text-muted-foreground">{fmtMoney(it.price, g.currency)} c/u{it.stock != null && ` · ${it.stock} disp.`}{it.fulfillment?.mode === "prepared" && ` · se prepara en ${it.fulfillment.preparation_days} d.`}</p>
                          <QtyControl item={it} onChange={(q) => setQty(it.product_id, q, it.variant_id)} onRemove={() => remove(it.product_id, it.variant_id)} />
                        </>
                      )}
                    </div>
                    <p className="text-sm font-bold tabular-nums">{fmtMoney(it.subtotal, g.currency)}</p>
                  </div>
                ))}
                {g.type === "digital" && !canBuyDigitalHere() ? (
                  <p className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-2.5 text-xs" data-testid={`cart-digital-not-in-app-${g.seller_id}`}>{__t("Los productos digitales no se pueden comprar en la app. Quítalos para pagar lo demás.")}</p>
                ) : g.type === "digital" ? (
                  <p className="rounded-xl bg-primary/5 border border-primary/20 p-2.5 text-xs flex items-center gap-2" data-testid={`cart-digital-access-${g.seller_id}`}><Download className="w-3.5 h-3.5 text-primary shrink-0" />{__t("Sin envío: recibes el acceso o la descarga en tus pedidos cuando se confirme el pago.")}</p>
                ) : g.type === "restaurant" ? <RestaurantPicker group={g} value={delivery[g.key]} onChange={(v) => setDelivery({ ...delivery, [g.key]: v })} /> : <DeliveryPicker group={g} value={delivery[g.key]} onChange={(v) => setDelivery({ ...delivery, [g.key]: v })} />}
                {g.type === "restaurant" && g.store.is_open === false && <p className="text-[11px] text-amber-700" data-testid={`rest-closed-${g.store.id}`}>{__t("Este restaurante está cerrado ahora: puedes dejar los platos en el carrito y pedir cuando abra.")}{g.store.special_today?.note ? ` (${g.store.special_today.note})` : ""}</p>}
                {!g.seller_ready && <p className="text-[11px] text-amber-700" data-testid={`seller-not-ready-msg-${g.seller_id}`}>{__t("Este vendedor aún no completó su cuenta de cobros en BRUNO. No podemos cobrarle en su nombre: quita sus productos o escríbele por chat.")}</p>}
              </section>
            ))}

            {needsAddress && (
              <section className="rounded-2xl border border-border/60 p-3 space-y-2">
                <p className="text-sm font-semibold flex items-center gap-1.5"><Truck className="w-4 h-4" /> {summary.groups.some((g) => g.type === "restaurant") ? __t("Dirección de entrega") : __t("Dirección de envío")}</p>
                <AddressForm value={address} onChange={setAddress} />
                <p className="text-[11px] text-muted-foreground">{__t("Transportadoras integradas: próximamente. Por ahora cada vendedor envía con su medio y te comparte la guía.")}</p>
              </section>
            )}

            {octo && <OctoPayBox octo={octo} payWith={payWith} onPayWith={setPayWith} octoB={octoB} onOctoB={setOctoB} bMax={bMax} bApplied={bApplied} bDiscount={bDiscount} charge={charge} oroNeeded={oroNeeded} oroEnough={oroEnough} currency={summary.currency} />}

            <section className="rounded-2xl bg-muted/40 p-4 space-y-1.5 text-sm" data-testid="cart-summary">
              <div className="flex justify-between"><span>{__t("Subtotal")}</span><span className="tabular-nums" data-testid="cart-subtotal">{fmtMoney(summary.subtotal, summary.currency)}</span></div>
              <div className="flex justify-between"><span>{summary.groups.some((g) => g.type === "restaurant") ? __t("Envío / domicilio") : __t("Envío")}</span><span className="tabular-nums" data-testid="cart-shipping">{shippingTotal > 0 ? fmtMoney(shippingTotal, summary.currency) : "—"}</span></div>
              {bApplied > 0 && <div className="flex justify-between text-amber-700 dark:text-amber-300"><span>{__t("Octo Plata aplicados")} ({bApplied.toLocaleString(numberLocale())})</span><span className="tabular-nums" data-testid="cart-octo-b-line">−{fmtMoney(bDiscount, summary.currency)}</span></div>}
              <div className="flex justify-between text-muted-foreground text-xs"><span>{__t("Impuestos")}</span><span>{__t("Incluidos en el precio del vendedor")}</span></div>
              <div className="flex justify-between font-bold text-base pt-1.5 border-t"><span>{payWith === "octo_a" ? __t("Total en Octo Oro") : bApplied > 0 ? __t("Total con tarjeta") : __t("Total a pagar")}</span><span className="tabular-nums" data-testid="cart-total">{payWith === "octo_a" ? `${oroNeeded.toLocaleString(numberLocale())} Oro (${fmtMoney(charge, summary.currency)})` : fmtMoney(charge, summary.currency)}</span></div>
              <p className="text-[11px] text-muted-foreground pt-1">{payWith === "octo_a" ? __t("Pagas con tu saldo de Octo Oro (100 Oro = 1 US$). BRUNO reparte a cada tienda o vendedor y retiene su comisión; no hay tarifa de tarjeta.") : __t("Un solo pago seguro con Stripe. BRUNO reparte a cada tienda o vendedor y retiene su comisión (no se suma a tu total). No guardamos datos de tu tarjeta.")}{payWith === "stripe" && summary.checkout_ttl_minutes ? ` ${__t("Si no completas el pago en")} ${summary.checkout_ttl_minutes} min, ${__t("el pedido expira solo")}.` : ""}</p>
            </section>

            <Button className="w-full h-12 rounded-full text-base" disabled={blocked || processing} onClick={checkout} data-testid="cart-checkout-btn">
              {processing ? (payWith === "octo_a" ? __t("Pagando con Octo Oro…") : "Abriendo pago seguro…") : closedGroups.length > 0 ? <><Lock className="w-4 h-4 mr-2" /> {closedGroups[0].store.name} {__t("está cerrado")}</> : payWith === "octo_a" ? <><Coins className="w-4 h-4 mr-2" /> {oroEnough ? `${__t("Pagar")} ${oroNeeded.toLocaleString(numberLocale())} Oro` : __t("Saldo de Oro insuficiente")}</> : <><Lock className="w-4 h-4 mr-2" /> Pagar {fmtMoney(charge, summary.currency)}</>}
            </Button>
            <div style={{ height: "calc(var(--content-bottom, 80px) + 24px)" }} />
          </>
        )}
      </div>
    </div>
  );
};

export default CartPage;
