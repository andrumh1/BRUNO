/* Mis tiendas del MALL: estado (activa / pago pendiente / pausada), accesos a editar, publicar y activar. */
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { ArrowLeft, Plus, Store, Pencil, ExternalLink, Loader2, UtensilsCrossed, Pause, Play, Palette, Receipt } from "lucide-react";
import { ConfirmedBadge } from "@/components/mall/ConfirmedBadge";
import { useAuth } from "@/contexts/AuthContext";
import { useBrunoCheckout } from "@/hooks/useBrunoCheckout";
import { Button } from "@/components/ui/button";
import BrunoLoader from "@/components/bruno/BrunoLoader";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";

const API = process.env.REACT_APP_BACKEND_URL + "/api";
const STATUS = { active: ["Activa", "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"], pending_payment: ["Pago pendiente", "bg-amber-500/15 text-amber-700 dark:text-amber-300"], paused: ["Pausada", "bg-muted text-muted-foreground"] };

export default function MyStoresPage() {
  const navigate = useNavigate();
  const { token } = useAuth();
  const { pay, busy } = useBrunoCheckout();
  const [data, setData] = useState(null);
  const H = { headers: { Authorization: `Bearer ${token}` } };
  const load = () => axios.get(`${API}/mall/my-stores`, H).then((r) => setData(r.data)).catch(() => setData({ stores: [] }));
  useEffect(() => { if (!token) navigate("/login"); else load(); }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = async (s) => { try { await axios.patch(`${API}/mall/stores/${s.id}/status`, null, { ...H, params: { status: s.status === "paused" ? "active" : "paused" } }); brunoToast.success(s.status === "paused" ? __t("Tienda reactivada") : __t("Tienda pausada: no se muestra en el B-Mall")); load(); } catch (e) { brunoToast.error(e?.response?.data?.detail?.message || __t("No se pudo cambiar")); } };
  if (!data) return <BrunoLoader />;
  return (
    <div className="min-h-screen bg-background pb-24">
      <div className="sticky top-0 z-30 bg-background/95 backdrop-blur border-b"><div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-3"><Button variant="ghost" size="icon" onClick={() => navigate("/mall")}><ArrowLeft className="w-5 h-5" /></Button><h1 className="text-lg font-bold flex-1">{__t("Mis tiendas")}</h1><Button size="sm" className="rounded-full" onClick={() => navigate("/mall/store/new")} data-testid="my-stores-create-btn"><Plus className="w-4 h-4 mr-1" />{__t("Nueva")}</Button></div></div>
      <div className="max-w-2xl mx-auto px-4 py-5 space-y-3" data-testid="my-stores-list">
        <p className="text-xs text-muted-foreground">{__t("Tu primera tienda es gratis; cada tienda adicional cuesta")} ${data.extra_store_usd}. {__t("Máximo")} {data.max_stores}.</p>
        {data.stores.length === 0 && <div className="rounded-2xl border border-dashed p-8 text-center"><Store className="w-10 h-10 mx-auto text-muted-foreground mb-2" /><p className="font-semibold">{__t("Aún no tienes tiendas")}</p><p className="text-xs text-muted-foreground mb-4">{__t("Crea tu vitrina en el MALL: productos, servicios, arriendos o un restaurante.")}</p><Button className="rounded-full" onClick={() => navigate("/mall/store/new")}>{__t("Crear mi tienda gratis")}</Button></div>}
        {data.stores.map((s) => (
          <div key={s.id} className="rounded-2xl border p-3 flex items-center gap-3" data-testid={`my-store-${s.id}`}>
            <div className="w-12 h-12 rounded-xl bg-muted overflow-hidden grid place-items-center shrink-0">{s.logo_url ? <img src={s.logo_url} alt="" className="w-full h-full object-cover" /> : s.kind === "restaurant" ? <UtensilsCrossed className="w-5 h-5 text-primary" /> : <Store className="w-5 h-5 text-primary" />}</div>
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-sm flex items-center gap-1 min-w-0"><span className="truncate min-w-0">{s.name}</span><ConfirmedBadge store={s} size="icon" /></p>
              <p className="text-[11px] text-muted-foreground truncate">@{s.handle} · {s.kind_label} · {s.listings_count} {__t("publicaciones")}</p>
              <span className={`inline-block mt-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${STATUS[s.status]?.[1] || ""}`} data-testid={`my-store-status-${s.id}`}>{__t(STATUS[s.status]?.[0] || s.status)}</span>
            </div>
            <div className="flex flex-col gap-1 shrink-0">
              {s.status === "pending_payment" ? <Button size="sm" className="rounded-full h-8" disabled={busy} onClick={() => pay({ kind: "mall_store", ref_id: s.id })} data-testid={`my-store-pay-${s.id}`}>{busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : `${__t("Pagar")} $${data.extra_store_usd}`}</Button>
                : <Button size="sm" variant="outline" className="rounded-full h-8" onClick={() => navigate(`/mall/store/${s.id}`)}><ExternalLink className="w-3.5 h-3.5 mr-1" />{__t("Ver")}</Button>}
              <div className="flex gap-1">
                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => navigate(`/mall/store/${s.id}/edit`)} data-testid={`my-store-edit-${s.id}`}><Pencil className="w-3.5 h-3.5" /></Button>
                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => navigate(`/mall/store/${s.id}/design`)} title={__t("Diseño")} data-testid={`my-store-design-${s.id}`}><Palette className="w-3.5 h-3.5" /></Button>
                <Button size="sm" variant="ghost" className="h-8 rounded-full px-2.5 text-xs" onClick={() => navigate(`/mall/store/${s.id}/space`)} data-testid={`my-store-space-${s.id}`}>{__t("Tienda 3D")}</Button>
                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => navigate(`/mall/store/${s.id}/sales`)} title={__t("Ventas y pedidos")} data-testid={`my-store-sales-${s.id}`}><Receipt className="w-3.5 h-3.5" /></Button>
                {s.status !== "pending_payment" && <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => toggle(s)} title={s.status === "paused" ? __t("Reactivar") : __t("Pausar")} data-testid={`my-store-toggle-${s.id}`}>{s.status === "paused" ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}</Button>}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
