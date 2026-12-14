/* Ventas / pedidos de UNA tienda (dueño): totales (bruto, comisión BRUNO, neto) y lista de pedidos con sus acciones de estado. */
import React, { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import { ArrowLeft, Receipt, Wallet, UtensilsCrossed, Store, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import BrunoLoader from "@/components/bruno/BrunoLoader";
import { useAuth } from "@/contexts/AuthContext";
import { t as __t } from "@/contexts/LanguageContext";
import { fmtMoney } from "@/hooks/useBrunoCheckout";
import { MarketplaceOrderCard } from "@/components/marketplace/OrderCards";

const API = process.env.REACT_APP_BACKEND_URL + "/api";
const FILTERS = [["", "Todos"], ["paid", "Nuevos"], ["processing", "Preparando"], ["ready", "Listos"], ["shipped", "En camino / enviados"], ["delivered", "Entregados"], ["cancelled", "Cancelados"]];

export default function StoreSalesPage() {
  const { storeId } = useParams();
  const navigate = useNavigate();
  const { token } = useAuth();
  const H = { headers: { Authorization: `Bearer ${token}` } };
  const [data, setData] = useState(null);
  const [err, setErr] = useState(false);
  const [filter, setFilter] = useState("");
  const load = useCallback(() => axios.get(`${API}/mall/stores/${storeId}/sales`, { ...H, params: filter ? { status: filter } : {} }).then((r) => { setData(r.data); setErr(false); }).catch((e) => setErr(e?.response?.status === 403 || e?.response?.status === 404 ? "forbidden" : "network")), [storeId, filter, token]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);
  if (err === "forbidden") return <div className="min-h-screen grid place-items-center p-6 text-center"><div><p className="font-semibold">{__t("No puedes ver las ventas de esta tienda")}</p><Button variant="outline" className="mt-3 rounded-full" onClick={() => navigate("/mall/my-stores")}>{__t("Mis tiendas")}</Button></div></div>;
  if (err) return <div className="min-h-screen grid place-items-center p-6 text-center" data-testid="store-sales-error"><div><p className="font-semibold">{__t("No se pudieron cargar las ventas")}</p><Button variant="outline" className="mt-3 rounded-full" onClick={load} data-testid="store-sales-retry">{__t("Reintentar")}</Button></div></div>;
  if (!data) return <BrunoLoader />;
  const isRest = data.store.kind === "restaurant";
  const t = data.totals;
  return (
    <div className="min-h-screen bg-background pb-24" data-testid="store-sales-page">
      <div className="sticky top-0 z-30 bg-background/95 backdrop-blur border-b" style={{ paddingTop: "var(--safe-top, 0px)" }}>
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-3"><Button variant="ghost" size="icon" onClick={() => navigate(-1)}><ArrowLeft className="w-5 h-5" /></Button><div className="flex-1 min-w-0"><h1 className="text-lg font-bold truncate flex items-center gap-2">{isRest ? <UtensilsCrossed className="w-5 h-5 text-primary" /> : <Store className="w-5 h-5 text-primary" />}{isRest ? __t("Pedidos") : __t("Ventas")} · {data.store.name}</h1></div><Button size="sm" variant="outline" className="rounded-full px-3" onClick={() => navigate(`/mall/store/${storeId}/clientes`)} aria-label={__t("Clientes")} data-testid="store-sales-customers"><Users className="w-4 h-4 sm:mr-1" /><span className="hidden sm:inline">{__t("Clientes")}</span></Button><Button size="sm" variant="outline" className="rounded-full" onClick={() => navigate("/earnings")} data-testid="store-sales-earnings"><Wallet className="w-4 h-4 mr-1" />{__t("Mis ingresos")}</Button></div>
      </div>
      <div className="max-w-2xl mx-auto px-4 py-4 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" data-testid="store-sales-totals">
          {[[__t("Pedidos"), t.orders], [__t("Vendido"), fmtMoney(t.gross, t.currency)], [__t("Comisión BRUNO"), fmtMoney(t.bruno_fee, t.currency)], [__t("Tu neto"), fmtMoney(t.net, t.currency)]].map(([l, v]) => <div key={l} className="rounded-2xl border bg-card/70 backdrop-blur p-3"><p className="text-[11px] text-muted-foreground">{l}</p><p className="font-bold text-base tabular-nums">{v}</p></div>)}
        </div>
        <p className="text-[11px] text-muted-foreground flex items-center gap-1"><Receipt className="w-3.5 h-3.5" />{__t("El neto de cada pedido llega a «Mis ingresos» (misma cuenta de cobros de tu usuario) cuando se confirma el pago (tarjeta u Octo Oro).")}{t.pending > 0 && <span className="ml-1 font-semibold text-amber-700">{t.pending} {__t("por atender")}</span>}</p>
        <div className="flex gap-1.5 overflow-x-auto pb-1" data-testid="store-sales-filters">{FILTERS.map(([v, l]) => <button key={v} onClick={() => setFilter(v)} className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${filter === v ? "bg-primary text-white" : "bg-card/70 border"}`} data-testid={`sales-filter-${v || "all"}`}>{__t(l)}</button>)}</div>
        {data.orders.length === 0 ? <p className="text-center text-sm text-muted-foreground py-12" data-testid="store-sales-empty">{isRest ? __t("Aún no hay pedidos en este restaurante.") : __t("Aún no hay ventas en esta tienda.")}</p>
          : <div className="space-y-3">{data.orders.map((o) => <MarketplaceOrderCard key={o.id} order={o} role="seller" headers={H.headers} onChange={(u) => setData((d) => ({ ...d, orders: d.orders.map((x) => (x.id === u.id ? u : x)) }))} />)}</div>}
      </div>
    </div>
  );
}
