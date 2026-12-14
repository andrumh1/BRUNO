/* Clientes de mi tienda (dueño) — CRM del B-Mall, igual para lo que pasa en 2D y 3D:
   quién guardó la tienda, quién la sigue, quién compra (y compra seguido), quién devuelve, quién dejó el pago a medias
   y quién tiene productos olvidados en el carrito. Analítica, ficha por cliente y promociones por segmento. */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowLeft, Users, Bookmark, Heart, ShoppingBag, Repeat, Undo2, Clock, ShoppingCart, Search, Send, MessageCircle, X, TrendingUp, Tag, Megaphone, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import BrunoLoader from "@/components/bruno/BrunoLoader";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { useAuth } from "@/contexts/AuthContext";
import { t as __t } from "@/contexts/LanguageContext";
import { fmtMoney } from "@/hooks/useBrunoCheckout";

const API = process.env.REACT_APP_BACKEND_URL + "/api";
const SEG = {
  all: { icon: Users, color: "#64748b" }, saved: { icon: Bookmark, color: "#FF7000" }, followers: { icon: Heart, color: "#e11d48" },
  buyers: { icon: ShoppingBag, color: "#16a34a" }, repeat: { icon: Repeat, color: "#0ea5e9" }, returns: { icon: Undo2, color: "#9333ea" },
  unfinished: { icon: Clock, color: "#d97706" }, cart: { icon: ShoppingCart, color: "#0891b2" }, saved_no_purchase: { icon: TrendingUp, color: "#ca8a04" },
};
const SEG_SHORT = { saved: "Guardó", followers: "Sigue", buyers: "Compró", repeat: "Recurrente", returns: "Devolvió", unfinished: "Pago a medias", cart: "Carrito", saved_no_purchase: "Sin compra aún" };
const PROMO_HINT = {
  saved: ["Gracias por guardarnos", "Por ser cliente de la tienda tienes un descuento especial."], saved_no_purchase: ["Tu primera compra con descuento", "Estrena la tienda con este código."],
  cart: ["Tu carrito te espera", "Lo que dejaste sigue disponible. Termina tu compra cuando quieras."], unfinished: ["Tu pedido quedó a medias", "Puedes completar el pago cuando quieras, te guardamos el pedido."],
  buyers: ["Gracias por tu compra", "Vuelve pronto: tenemos novedades para ti."], repeat: ["Cliente frecuente", "Un detalle especial por comprarnos seguido."],
  followers: ["Novedades para ti", "Llegaron productos nuevos a la tienda."], all: ["Promoción de la tienda", "Tenemos algo especial para nuestros clientes."],
};
const fmtD = (iso) => { try { return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" }); } catch { return ""; } };

function Stat({ label, value, hint, color = "#FF7000" }) {
  return (
    <div className="rounded-2xl border bg-card/80 backdrop-blur p-3 min-w-0">
      <p className="text-[11px] text-muted-foreground truncate">{label}</p>
      <p className="text-xl font-extrabold tabular-nums truncate" style={{ color }}>{value}</p>
      {hint && <p className="text-[11px] text-muted-foreground truncate">{hint}</p>}
    </div>
  );
}

export default function StoreCustomersPage() {
  const { storeId } = useParams();
  const navigate = useNavigate();
  const { token } = useAuth();
  const H = useMemo(() => ({ headers: { Authorization: `Bearer ${token}` } }), [token]);
  const [sum, setSum] = useState(null);
  const [err, setErr] = useState(false);
  const [seg, setSeg] = useState("all");
  const [q, setQ] = useState("");
  const [list, setList] = useState(null);
  const [detail, setDetail] = useState(null);
  const [promo, setPromo] = useState(null);
  const [history, setHistory] = useState([]);

  const loadSum = useCallback(() => axios.get(`${API}/mall/stores/${storeId}/crm/summary`, H).then((r) => setSum(r.data)).catch((e) => setErr(e?.response?.status === 403 ? "forbidden" : true)), [storeId, H]);
  const loadHist = useCallback(() => axios.get(`${API}/mall/stores/${storeId}/crm/promos`, H).then((r) => setHistory(r.data.promos || [])).catch(() => {}), [storeId, H]);
  useEffect(() => { loadSum(); loadHist(); }, [loadSum, loadHist]);
  useEffect(() => {
    setList(null);
    const t = setTimeout(() => axios.get(`${API}/mall/stores/${storeId}/crm/customers`, { ...H, params: { segment: seg, ...(q.trim() ? { q: q.trim() } : {}) } }).then((r) => setList(r.data)).catch(() => setList({ customers: [], total: 0 })), q ? 250 : 0);
    return () => clearTimeout(t);
  }, [storeId, seg, q, H]);

  if (err === "forbidden") return <div className="min-h-screen grid place-items-center p-6 text-center"><div><p className="font-semibold">{__t("Solo el dueño de la tienda puede ver sus clientes")}</p><Button variant="outline" className="mt-3 rounded-full" onClick={() => navigate(-1)}>{__t("Volver")}</Button></div></div>;
  if (err) return <div className="min-h-screen grid place-items-center p-6 text-center"><div><p className="font-semibold">{__t("No se pudieron cargar los clientes")}</p><Button variant="outline" className="mt-3 rounded-full" onClick={() => { setErr(false); loadSum(); }}>{__t("Reintentar")}</Button></div></div>;
  if (!sum) return <BrunoLoader />;
  const counts = Object.fromEntries(sum.segments.map((s) => [s.key, s.count]));
  const money = (m) => fmtMoney((m || 0) / 100, sum.currency);
  const openDetail = (uid) => { setDetail({ loading: true }); axios.get(`${API}/mall/stores/${storeId}/crm/customers/${uid}`, H).then((r) => setDetail(r.data)).catch(() => setDetail(null)); };
  const chat = async (uid) => { try { const r = await axios.post(`${API}/chats?participant_id=${encodeURIComponent(uid)}`, {}, H); navigate(`/chat/${r.data.id}`); } catch { brunoToast.error(__t("No se pudo abrir el chat")); } };
  const exportCSV = () => {
    const rows = [["usuario", "nombre", "segmentos", "compras", "gastado", "devoluciones", "pago_a_medias", "en_carrito", "guardó", "última_actividad"]];
    (list?.customers || []).forEach((c) => rows.push([c.username ? `@${c.username}` : "", c.name, c.segments.map((s) => SEG_SHORT[s] || s).join(" | "), c.orders, (c.spent_minor / 100).toFixed(2), c.returns, c.unfinished, c.cart_items, c.saved_at ? c.saved_at.slice(0, 10) : "", (c.last_activity || "").slice(0, 10)]));
    const csv = rows.map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv" })); a.download = `clientes-${sum.store.name || storeId}-${seg}.csv`; a.click();
  };

  return (
    <div className="min-h-screen bg-background pb-28" data-testid="store-customers-page">
      <div className="max-w-5xl mx-auto px-3 sm:px-4" style={{ paddingTop: "calc(var(--safe-top, 0px) + 12px)" }}>
        <div className="flex items-center gap-2 min-w-0">
          <Button variant="secondary" size="icon" className="rounded-full shrink-0" onClick={() => navigate(-1)} aria-label={__t("Volver")}><ArrowLeft className="w-5 h-5" /></Button>
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-extrabold leading-tight truncate">{__t("Clientes de mi tienda")}</h1>
            <p className="text-xs text-muted-foreground truncate">{sum.store.name} · {__t("B-Mall 2D y 3D")}</p>
          </div>
          <Button size="sm" className="rounded-full shrink-0" onClick={() => setPromo({ segment: seg === "returns" ? "buyers" : seg })} data-testid="crm-new-promo"><Megaphone className="w-4 h-4 sm:mr-1" /><span className="hidden sm:inline">{__t("Enviar promoción")}</span></Button>
        </div>

        {/* indicadores */}
        <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-2 [&>*]:min-w-0" data-testid="crm-stats">
          <Stat label={__t("Clientes")} value={counts.all} hint={`${counts.saved} ${__t("guardaron la tienda")}`} />
          <Stat label={__t("Ventas a clientes")} value={money(sum.revenue_minor)} hint={`${__t("Ticket promedio")} ${money(sum.avg_ticket_minor)}`} color="#16a34a" />
          <Stat label={__t("Guardaron → compraron")} value={`${sum.conversion_saved_to_buyer_pct}%`} hint={`${counts.saved_no_purchase} ${__t("aún sin comprar")}`} color="#0ea5e9" />
          <Stat label={__t("Clientes recurrentes")} value={`${sum.repeat_rate_pct}%`} hint={`${__t("Devoluciones")} ${sum.return_rate_pct}%`} color="#9333ea" />
        </div>

        {/* oportunidades */}
        {(counts.cart > 0 || counts.unfinished > 0) && (
          <div className="mt-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-3 flex flex-wrap items-center gap-2 min-w-0" data-testid="crm-opportunities">
            <ShoppingCart className="w-5 h-5 text-amber-600 shrink-0" />
            <p className="text-xs flex-1 min-w-[180px]">
              <b>{__t("Oportunidad")}:</b> {counts.cart} {__t("con carrito olvidado")} ({money(sum.cart_forgotten_value_minor)}) · {counts.unfinished} {__t("dejaron el pago a medias")}.
            </p>
            <div className="flex gap-2">
              {counts.cart > 0 && <Button size="sm" variant="outline" className="rounded-full h-8" onClick={() => setPromo({ segment: "cart" })}>{__t("Recordar carrito")}</Button>}
              {counts.unfinished > 0 && <Button size="sm" variant="outline" className="rounded-full h-8" onClick={() => setPromo({ segment: "unfinished" })}>{__t("Recordar pago")}</Button>}
            </div>
          </div>
        )}

        <div className="mt-3 grid md:grid-cols-3 gap-3 [&>*]:min-w-0">
          <div className="md:col-span-2 rounded-2xl border bg-card/80 backdrop-blur p-3">
            <p className="text-sm font-bold">{__t("Personas que guardan tu tienda")} <span className="text-xs font-normal text-muted-foreground">· {sum.days} {__t("días")}</span></p>
            <div className="h-40 mt-2">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={sum.saves_series} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                  <defs><linearGradient id="crmg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#FF7000" stopOpacity={0.45} /><stop offset="100%" stopColor="#FF7000" stopOpacity={0} /></linearGradient></defs>
                  <XAxis dataKey="date" tickFormatter={(d) => d.slice(8)} tick={{ fontSize: 10 }} interval="preserveStartEnd" />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                  <Tooltip formatter={(v, n) => [v, n === "saved" ? __t("Guardaron") : __t("Quitaron")]} labelFormatter={fmtD} />
                  <Area type="monotone" dataKey="saved" stroke="#FF7000" fill="url(#crmg)" strokeWidth={2} />
                  <Area type="monotone" dataKey="unsaved" stroke="#94a3b8" fill="transparent" strokeWidth={1.5} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="rounded-2xl border bg-card/80 backdrop-blur p-3">
            <p className="text-sm font-bold">{__t("Más olvidados en carritos")}</p>
            {sum.top_forgotten_products.length ? (
              <ul className="mt-2 space-y-1.5">{sum.top_forgotten_products.map((p) => (
                <li key={p.id} className="flex items-center gap-2 text-xs min-w-0"><button type="button" className="truncate flex-1 text-left hover:underline" onClick={() => navigate(`/mall/p/${p.id}`)}>{p.title || p.id}</button><span className="shrink-0 rounded-full bg-muted px-2 py-0.5">{p.people} {__t("pers.")}</span></li>
              ))}</ul>
            ) : <p className="mt-2 text-xs text-muted-foreground">{__t("Nadie tiene productos tuyos olvidados en el carrito.")}</p>}
          </div>
        </div>

        {/* segmentos */}
        <div className="mt-4 flex gap-2 overflow-x-auto pb-1 -mx-3 px-3" data-testid="crm-segments">
          {sum.segments.map((s) => { const I = SEG[s.key]?.icon || Users; const on = seg === s.key; return (
            <button key={s.key} type="button" onClick={() => setSeg(s.key)} className={`shrink-0 inline-flex items-center gap-1.5 h-9 px-3 rounded-full text-xs font-semibold border transition ${on ? "text-white border-transparent shadow" : "bg-card/80 hover:bg-muted"}`} style={on ? { background: SEG[s.key]?.color } : undefined} data-testid={`crm-seg-${s.key}`}>
              <I className="w-3.5 h-3.5" />{__t(s.label)}<span className={`rounded-full px-1.5 ${on ? "bg-white/25" : "bg-muted"}`}>{s.count}</span>
            </button>
          ); })}
        </div>

        <div className="mt-3 flex gap-2 min-w-0">
          <div className="flex-1 min-w-0 relative"><Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={__t("Buscar por nombre o @usuario")} className="w-full h-10 rounded-full border bg-card/80 pl-9 pr-3 text-sm outline-none focus:ring-2 ring-[#FF7000]/40" data-testid="crm-search" /></div>
          <Button variant="outline" size="icon" className="rounded-full shrink-0" onClick={exportCSV} aria-label={__t("Exportar CSV")} title={__t("Exportar CSV")}><Download className="w-4 h-4" /></Button>
        </div>

        {/* lista */}
        <div className="mt-3 space-y-2" data-testid="crm-list">
          {!list ? <p className="text-sm text-muted-foreground p-4 text-center">{__t("Cargando…")}</p>
            : list.customers.length === 0 ? <p className="text-sm text-muted-foreground rounded-2xl border border-dashed p-6 text-center">{__t("Aún no hay clientes en este grupo. Cuando alguien guarde tu tienda, te compre o deje algo en el carrito, aparecerá aquí.")}</p>
            : list.customers.map((c) => (
              <button key={c.user_id} type="button" onClick={() => openDetail(c.user_id)} className="w-full text-left rounded-2xl border bg-card/80 backdrop-blur p-3 flex items-center gap-3 hover:shadow transition min-w-0" data-testid={`crm-row-${c.user_id}`}>
                <span className="shrink-0 w-11 h-11 rounded-full bg-muted overflow-hidden grid place-items-center font-bold">{c.avatar ? <img src={c.avatar} alt="" className="w-full h-full object-cover" /> : (c.name || "?")[0]}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold truncate">{c.name} {c.username && <span className="font-normal text-muted-foreground">@{c.username}</span>}</p>
                  <div className="mt-1 flex flex-wrap gap-1">{c.segments.filter((s) => s !== "saved_no_purchase").map((s) => <span key={s} className="text-[10px] font-semibold rounded-full px-2 py-0.5 text-white" style={{ background: SEG[s]?.color }}>{__t(SEG_SHORT[s] || s)}</span>)}</div>
                </div>
                <div className="shrink-0 text-right">
                  {c.orders > 0 ? <p className="text-sm font-extrabold text-green-600 tabular-nums">{money(c.spent_minor)}</p> : c.cart_items > 0 ? <p className="text-xs font-semibold text-cyan-600">{c.cart_items} {__t("en carrito")}</p> : null}
                  <p className="text-[11px] text-muted-foreground">{fmtD(c.last_activity)}</p>
                </div>
              </button>
            ))}
        </div>

        {/* historial de promociones */}
        {history.length > 0 && (
          <div className="mt-6">
            <p className="text-sm font-bold mb-2">{__t("Promociones enviadas")}</p>
            <div className="space-y-2">{history.map((p) => (
              <div key={p.id} className="rounded-2xl border bg-card/80 p-3 flex items-start gap-2 min-w-0"><Tag className="w-4 h-4 text-[#FF7000] shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1"><p className="text-sm font-semibold break-words">{p.title}{p.code ? ` · ${p.code}` : ""}</p><p className="text-xs text-muted-foreground">{__t(SEG_SHORT[p.segment] || p.segment)} · {p.audience_count} {__t("clientes")} · {fmtD(p.created_at)} → {fmtD(p.expires_at)}</p></div>
              </div>
            ))}</div>
          </div>
        )}
        <p className="mt-6 text-[11px] text-muted-foreground text-center">{__t("Solo ves nombre y @usuario de tus clientes. Las promociones llegan únicamente a quien guardó, sigue o compró en tu tienda (máx. 3 por día).")}</p>
      </div>

      {detail && <CustomerSheet storeId={storeId} d={detail} money={money} onClose={() => setDetail(null)} onChat={chat} onPromo={(uid) => { setDetail(null); setPromo({ segment: "all", user_ids: [uid] }); }} navigate={navigate} />}
      {promo && <PromoSheet init={promo} counts={counts} storeId={storeId} H={H} onClose={() => setPromo(null)} onSent={() => { setPromo(null); loadHist(); }} />}
    </div>
  );
}

function CustomerSheet({ storeId, d, money, onClose, onChat, onPromo, navigate }) {
  const ST = { paid: "Pagado", processing: "Preparando", ready: "Listo", shipped: "Enviado", delivered: "Entregado", refunded: "Reembolsado", partially_refunded: "Reembolso parcial", disputed: "En disputa", pending_payment: "Pago pendiente", expired: "Pago vencido", failed: "Pago fallido", cancelled: "Cancelado" };
  return (
    <div className="fixed inset-0 z-[10000] bg-black/40 flex items-end sm:items-center justify-center" onClick={onClose}>
      <div className="w-full sm:max-w-md max-h-[85vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#FBF6F0] dark:bg-[#1C1917] p-4" style={{ paddingBottom: "max(16px, var(--content-bottom, 0px))" }} onClick={(e) => e.stopPropagation()} data-testid="crm-detail">
        {d.loading ? <p className="p-6 text-center text-sm text-muted-foreground">{__t("Cargando…")}</p> : (
          <>
            <div className="flex items-center gap-3 min-w-0">
              <span className="shrink-0 w-12 h-12 rounded-full bg-muted overflow-hidden grid place-items-center font-bold">{d.user.avatar ? <img src={d.user.avatar} alt="" className="w-full h-full object-cover" /> : (d.user.name || "?")[0]}</span>
              <div className="min-w-0 flex-1"><p className="font-bold truncate">{d.user.name}</p>{d.user.username && <p className="text-xs text-muted-foreground">@{d.user.username}</p>}</div>
              <button type="button" onClick={onClose} className="w-9 h-9 rounded-full grid place-items-center hover:bg-muted" aria-label={__t("Cerrar")}><X className="w-5 h-5" /></button>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-card border p-2"><p className="text-[10px] text-muted-foreground">{__t("Compras")}</p><p className="font-bold">{d.orders}</p></div>
              <div className="rounded-xl bg-card border p-2 min-w-0"><p className="text-[10px] text-muted-foreground">{__t("Gastado")}</p><p className="font-bold text-green-600 truncate">{money(d.spent_minor)}</p></div>
              <div className="rounded-xl bg-card border p-2"><p className="text-[10px] text-muted-foreground">{__t("Devoluciones")}</p><p className="font-bold">{d.returns}</p></div>
            </div>
            <div className="mt-3 flex gap-2">
              <Button className="rounded-full flex-1" onClick={() => onChat(d.user.id)}><MessageCircle className="w-4 h-4 mr-1" />{__t("Escribirle")}</Button>
              <Button variant="outline" className="rounded-full flex-1" onClick={() => onPromo(d.user.id)}><Send className="w-4 h-4 mr-1" />{__t("Promoción")}</Button>
            </div>
            <p className="mt-4 text-xs font-bold uppercase tracking-wide text-muted-foreground">{__t("Historial con tu tienda")}</p>
            <ol className="mt-2 space-y-2">{d.timeline.map((t, i) => (
              <li key={i} className="flex items-start gap-2 text-xs min-w-0">
                <span className="mt-1 w-2 h-2 rounded-full shrink-0" style={{ background: t.type === "saved" ? "#FF7000" : t.type === "cart" ? "#0891b2" : ["refunded", "partially_refunded", "disputed"].includes(t.status) ? "#9333ea" : ["pending_payment", "expired", "failed"].includes(t.status) ? "#d97706" : "#16a34a" }} />
                <div className="min-w-0 flex-1">
                  {t.type === "order" ? <button type="button" className="text-left hover:underline" onClick={() => navigate(`/mall/store/${storeId}/sales`)}><b>{__t(ST[t.status] || t.status)}</b> · {t.items || 1} {__t("art.")} · {money(t.total_minor)}</button> : <span>{__t(t.text)}</span>}
                  <p className="text-muted-foreground">{fmtD(t.at)}</p>
                </div>
              </li>
            ))}</ol>
          </>
        )}
      </div>
    </div>
  );
}

function PromoSheet({ init, counts, storeId, H, onClose, onSent }) {
  const [segment, setSegment] = useState(init.segment in PROMO_HINT ? init.segment : "saved");
  const [title, setTitle] = useState(PROMO_HINT[init.segment]?.[0] || PROMO_HINT.saved[0]);
  const [message, setMessage] = useState(PROMO_HINT[init.segment]?.[1] || PROMO_HINT.saved[1]);
  const [code, setCode] = useState("");
  const [days, setDays] = useState(7);
  const [busy, setBusy] = useState(false);
  const one = init.user_ids?.length === 1;
  const pick = (s) => { setSegment(s); setTitle(__t(PROMO_HINT[s][0])); setMessage(__t(PROMO_HINT[s][1])); };
  const send = async () => {
    setBusy(true);
    try {
      const r = await axios.post(`${API}/mall/stores/${storeId}/crm/promos`, { segment, title, message, code: code || null, days, ...(init.user_ids ? { user_ids: init.user_ids } : {}) }, H);
      brunoToast.success(`${__t("Promoción enviada a")} ${r.data.sent} ${__t("clientes")}`);
      onSent();
    } catch (e) { brunoToast.error(e?.response?.data?.detail || __t("No se pudo enviar la promoción")); }
    setBusy(false);
  };
  return (
    <div className="fixed inset-0 z-[10000] bg-black/40 flex items-end sm:items-center justify-center" onClick={onClose}>
      <div className="w-full sm:max-w-md max-h-[88vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#FBF6F0] dark:bg-[#1C1917] p-4" style={{ paddingBottom: "max(16px, var(--content-bottom, 0px))" }} onClick={(e) => e.stopPropagation()} data-testid="crm-promo-sheet">
        <div className="flex items-center justify-between gap-2"><p className="font-bold">{one ? __t("Promoción para este cliente") : __t("Enviar promoción")}</p><button type="button" onClick={onClose} className="w-9 h-9 rounded-full grid place-items-center hover:bg-muted" aria-label={__t("Cerrar")}><X className="w-5 h-5" /></button></div>
        {!one && (
          <>
            <p className="mt-3 text-xs font-semibold text-muted-foreground">{__t("¿A quién?")}</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">{Object.keys(PROMO_HINT).map((s) => (
              <button key={s} type="button" onClick={() => pick(s)} className={`h-8 px-3 rounded-full text-xs font-semibold border ${segment === s ? "text-white border-transparent" : "bg-card"}`} style={segment === s ? { background: SEG[s]?.color } : undefined}>{__t(SEG_SHORT[s] || "Todos")} · {counts[s] ?? 0}</button>
            ))}</div>
          </>
        )}
        <label className="block mt-3 text-xs font-semibold text-muted-foreground">{__t("Título")}<input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} className="mt-1 w-full h-10 rounded-xl border bg-card px-3 text-sm text-foreground" data-testid="crm-promo-title" /></label>
        <label className="block mt-2 text-xs font-semibold text-muted-foreground">{__t("Mensaje")}<textarea value={message} maxLength={400} rows={3} onChange={(e) => setMessage(e.target.value)} className="mt-1 w-full rounded-xl border bg-card px-3 py-2 text-sm text-foreground" /></label>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <label className="text-xs font-semibold text-muted-foreground min-w-0">{__t("Código (opcional)")}<input value={code} maxLength={30} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="BRUNO10" className="mt-1 w-full h-10 rounded-xl border bg-card px-3 text-sm text-foreground uppercase" /></label>
          <label className="text-xs font-semibold text-muted-foreground min-w-0">{__t("Vigencia")}<select value={days} onChange={(e) => setDays(Number(e.target.value))} className="mt-1 w-full h-10 rounded-xl border bg-card px-2 text-sm text-foreground">{[1, 3, 7, 15, 30].map((d) => <option key={d} value={d}>{d} {__t("días")}</option>)}</select></label>
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground">{__t("El cliente la recibe como notificación y la ve en tu tienda (2D y 3D). Los recordatorios de carrito o pago se envían máximo una vez por semana a cada persona.")}</p>
        <Button className="mt-3 w-full rounded-full" disabled={busy || title.trim().length < 3 || message.trim().length < 3} onClick={send} data-testid="crm-promo-send"><Send className="w-4 h-4 mr-1" />{busy ? __t("Enviando…") : __t("Enviar")}</Button>
      </div>
    </div>
  );
}
