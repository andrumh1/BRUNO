/* Pantalla completa de un piso del B-MALL: nombre y número, pasillos como secciones con señalética colgante y las vitrinas de cada tienda. */
import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import axios from "axios";
import { ArrowLeft, Search, Store, ChevronRight, BadgeCheck, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import BrunoLoader from "@/components/bruno/BrunoLoader";
import { t as __t } from "@/contexts/LanguageContext";
import { useAuth } from "@/contexts/AuthContext";
import { MallCard } from "@/components/mall/MallCard";
import { StoreTile } from "@/components/mall/StoreTile";
import { ConfirmedBadge } from "@/components/mall/ConfirmedBadge";

const API = process.env.REACT_APP_BACKEND_URL + "/api";

const Showcase = ({ store }) => {
  const navigate = useNavigate();
  return (
    <div className="rounded-3xl border bg-card/80 backdrop-blur p-3 sm:p-4" data-testid={`floor-showcase-${store.id}`}>
      <div className="flex items-center gap-3 mb-3">
        <button type="button" onClick={() => navigate(`/mall/store/${store.id}`)} className="w-11 h-11 rounded-full overflow-hidden border bg-muted grid place-items-center shrink-0" data-testid={`floor-store-logo-${store.id}`}>
          {store.logo_url ? <img src={store.logo_url} alt="" className="w-full h-full object-cover" /> : <Store className="w-5 h-5 text-primary" />}
        </button>
        <div className="min-w-0 flex-1">
          <p className="font-bold text-sm flex items-center gap-1 min-w-0"><span className="truncate">{store.name}</span><ConfirmedBadge store={store} size="icon" /></p>
          <p className="text-[11px] text-muted-foreground truncate">@{store.handle || store.slug}{store.location ? ` · ${store.location}` : ""}{store.is_open === true ? ` · ${__t("ABIERTO")}` : store.is_open === false ? ` · ${__t("CERRADO")}` : ""}</p>
        </div>
        <Link to={`/mall/store/${store.id}`} className="text-xs text-primary font-semibold inline-flex items-center gap-0.5 shrink-0" data-testid={`floor-store-open-${store.id}`}>{__t("Entrar")} <ChevronRight className="w-3.5 h-3.5" /></Link>
      </div>
      {store.showcase?.length ? <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">{store.showcase.map((p) => <MallCard key={p.id} product={{ ...p, store: { id: store.id, name: store.name } }} size="grid" />)}</div>
        : <p className="text-xs text-muted-foreground rounded-xl border border-dashed p-3 text-center">{__t("Esta vitrina aún no tiene publicaciones.")}</p>}
    </div>
  );
};

/** Señalética colgante del pasillo */
const AisleSign = ({ aisle, floor }) => (
  <div className="flex justify-center -mb-1" data-testid={`floor-sign-${aisle.id}`}>
    <div className="relative mt-3">
      <span className="absolute left-4 -top-3 w-px h-3 bg-foreground/30" /><span className="absolute right-4 -top-3 w-px h-3 bg-foreground/30" />
      <Link to={`/mall/floor/${floor}/${aisle.id}`} className="inline-flex items-center gap-2 rounded-xl bg-foreground text-background px-4 py-2 shadow-lg hover:scale-[1.02] transition-transform" data-testid={`floor-aisle-link-${aisle.id}`}>
        <span className="text-lg leading-none">{aisle.icon}</span>
        <span className="text-sm font-black tracking-wide uppercase">{aisle.name}</span>
        <span className="text-[11px] opacity-70">· {aisle.kind === "featured" ? __t("Lo más visto") : `${aisle.stores_count} ${aisle.stores_count === 1 ? __t("tienda") : __t("tiendas")}`}</span>
      </Link>
    </div>
  </div>
);

const MallFloorPage = () => {
  const { floor } = useParams();
  const navigate = useNavigate();
  const { token } = useAuth();
  const [sp, setSp] = useSearchParams();
  const q = sp.get("q") || "";
  const confirmed = sp.get("confirmed") === "1";
  const openNow = sp.get("open_now") === "1";
  const [data, setData] = useState(null);
  const [err, setErr] = useState(false);
  const setP = (k, v) => { const n = new URLSearchParams(sp); if (!v) n.delete(k); else n.set(k, v === true ? "1" : v); setSp(n, { replace: true }); };
  useEffect(() => {
    setErr(false);
    const t = setTimeout(() => axios.get(`${API}/mall/building/floor/${floor}`, { params: { q: q || undefined, confirmed: confirmed || undefined, open_now: openNow || undefined }, headers: token ? { Authorization: `Bearer ${token}` } : {} }).then((r) => setData(r.data)).catch(() => setErr(true)), q ? 250 : 0);
    return () => clearTimeout(t);
  }, [floor, q, confirmed, openNow, token]);
  const total = data ? data.aisles.reduce((n, a) => n + a.stores_count, 0) : 0;
  return (
    <div className="min-h-screen bg-background pb-24" data-testid="mall-floor-page" data-floor={floor}>
      <div className="sticky top-0 z-30 bg-background/95 backdrop-blur border-b">
        <div className="max-w-6xl mx-auto px-4 py-3 space-y-2">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" className="rounded-full" onClick={() => navigate("/mall")} data-testid="floor-back"><ArrowLeft className="w-5 h-5" /></Button>
            <span className="w-11 h-11 rounded-2xl bg-primary text-white font-black grid place-items-center text-lg shrink-0" data-testid="floor-number">{data?.position || floor}</span>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] text-muted-foreground">B-MALL · {__t("Planta")} {data?.position || floor}{data && data.position !== data.floor ? ` · ${__t("Piso oficial")} ${data.floor}` : ""}</p>
              <h1 className="text-base md:text-lg font-bold truncate" data-testid="floor-title">{data ? `${data.icon} ${data.name}` : `${__t("Piso")} ${floor}`}</h1>
            </div>
            {data && <span className="text-xs text-muted-foreground inline-flex items-center gap-1 shrink-0"><Store className="w-3.5 h-3.5" />{total}</span>}
          </div>
          <div className="flex gap-2 items-center">
            <div className="flex-1 relative"><Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" /><Input value={q} onChange={(e) => setP("q", e.target.value)} placeholder={__t("Buscar en este piso…")} className="pl-9 h-9" data-testid="floor-search-input" /></div>
            <button type="button" onClick={() => setP("confirmed", !confirmed)} aria-pressed={confirmed} className={`h-9 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1 ${confirmed ? "bg-sky-600 text-white" : "bg-muted"}`} data-testid="floor-filter-confirmed"><BadgeCheck className="w-3.5 h-3.5" />{__t("Confirmadas")}</button>
            <button type="button" onClick={() => setP("open_now", !openNow)} aria-pressed={openNow} className={`h-9 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1 ${openNow ? "bg-emerald-600 text-white" : "bg-muted"}`} data-testid="floor-filter-open"><Clock className="w-3.5 h-3.5" />{__t("Abiertas ahora")}</button>
          </div>
        </div>
      </div>
      <div className="max-w-6xl mx-auto px-4 py-4 space-y-8">
        {err ? <div className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground" data-testid="floor-error">{__t("Este piso no existe.")} <Link to="/mall" className="text-primary underline">{__t("Volver al B-MALL")}</Link></div>
          : !data ? <BrunoLoader fullScreen={false} className="rounded-3xl min-h-[200px]" />
          : data.aisles.map((a) => (
            <section key={a.id} data-testid={`floor-aisle-${a.id}`} className="space-y-3">
              <AisleSign aisle={a} floor={data.floor} />
              {a.kind === "featured" ? (
                a.featured?.length ? <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">{a.featured.map((p) => <MallCard key={p.id} product={p} />)}</div>
                  : <p className="rounded-2xl border border-dashed p-5 text-center text-sm text-muted-foreground">{__t("Aún no hay destacados.")}</p>
              ) : a.stores.length === 0 ? (
                <p className="rounded-2xl border border-dashed p-5 text-center text-sm text-muted-foreground" data-testid={`floor-aisle-empty-${a.id}`}>{q || confirmed || openNow ? __t("Ninguna tienda de este pasillo coincide con el filtro.") : __t("Este pasillo aún no tiene tiendas.")}</p>
              ) : (
                <>
                  <div className="flex gap-3 overflow-x-auto pb-1 -mx-1 px-1">{a.stores.map((s) => <StoreTile key={s.id} store={s} compact />)}</div>
                  <div className="space-y-4">{a.stores.map((s) => <Showcase key={s.id} store={s} />)}</div>
                </>
              )}
            </section>
          ))}
      </div>
    </div>
  );
};

export default MallFloorPage;
