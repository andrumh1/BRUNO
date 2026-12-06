/* Pasillo del B-MALL: vitrinas de cada tienda con sus mejores publicaciones (piso → pasillo → vitrina). */
import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import { ArrowLeft, Store, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import BrunoLoader from "@/components/bruno/BrunoLoader";
import { t as __t } from "@/contexts/LanguageContext";
import { MallCard } from "@/components/mall/MallCard";
import { StoreTile } from "@/components/mall/StoreTile";
import { ConfirmedBadge } from "@/components/mall/ConfirmedBadge";

const API = process.env.REACT_APP_BACKEND_URL + "/api";

const Showcase = ({ store }) => {
  const navigate = useNavigate();
  return (
    <div className="rounded-3xl border bg-card/80 backdrop-blur p-3 sm:p-4" data-testid={`showcase-${store.id}`}>
      <div className="flex items-center gap-3 mb-3">
        <button type="button" onClick={() => navigate(`/mall/store/${store.id}`)} className="w-11 h-11 rounded-full overflow-hidden border bg-muted grid place-items-center shrink-0">
          {store.logo_url ? <img src={store.logo_url} alt="" className="w-full h-full object-cover" /> : <Store className="w-5 h-5 text-primary" />}
        </button>
        <div className="min-w-0 flex-1">
          <p className="font-bold text-sm flex items-center gap-1 min-w-0"><span className="truncate">{store.name}</span><ConfirmedBadge store={store} size="icon" /></p>
          <p className="text-[11px] text-muted-foreground truncate">@{store.handle || store.slug}{store.location ? ` · ${store.location}` : ""}</p>
        </div>
        <Link to={`/mall/store/${store.id}`} className="text-xs text-primary font-semibold inline-flex items-center gap-0.5 shrink-0" data-testid={`showcase-open-${store.id}`}>{__t("Entrar")} <ChevronRight className="w-3.5 h-3.5" /></Link>
      </div>
      {store.showcase?.length ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">{store.showcase.map((p) => <MallCard key={p.id} product={{ ...p, store: { id: store.id, name: store.name } }} size="grid" />)}</div>
      ) : <p className="text-xs text-muted-foreground rounded-xl border border-dashed p-3 text-center">{__t("Esta vitrina aún no tiene publicaciones.")}</p>}
    </div>
  );
};

const MallAislePage = () => {
  const { floor, aisle } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    setData(null); setErr(false);
    axios.get(`${API}/mall/building/${floor}/${aisle}`).then((r) => setData(r.data)).catch(() => setErr(true));
  }, [floor, aisle]);
  return (
    <div className="min-h-screen bg-background pb-24">
      <div className="sticky top-0 z-30 bg-background/95 backdrop-blur border-b">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center gap-3">
          <Button variant="ghost" size="icon" className="rounded-full" onClick={() => navigate("/mall")} data-testid="aisle-back"><ArrowLeft className="w-5 h-5" /></Button>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] text-muted-foreground">B-MALL · {__t("Recorrido por pisos")}</p>
            <h1 className="text-base md:text-lg font-bold truncate" data-testid="aisle-title">{data?.label || `${__t("Piso")} ${floor}`}</h1>
          </div>
        </div>
      </div>
      <div className="max-w-6xl mx-auto px-4 py-6 space-y-4">
        {err ? <div className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground" data-testid="aisle-error">{__t("Este pasillo no existe.")} <Link to="/mall" className="text-primary underline">{__t("Volver al B-MALL")}</Link></div>
          : !data ? <BrunoLoader fullScreen={false} className="rounded-3xl min-h-[200px]" />
          : data.kind === "featured" ? (
            <section data-testid="aisle-featured">
              {data.featured?.length ? <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">{data.featured.map((p) => <MallCard key={p.id} product={p} />)}</div>
                : <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">{__t("Aún no hay destacados.")}</p>}
            </section>
          ) : data.stores?.length === 0 ? (
            <div className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground" data-testid="aisle-empty">{__t("Este pasillo aún no tiene tiendas.")} <Link to="/mall/store/new" className="text-primary underline">{__t("Abre la primera")}</Link></div>
          ) : (
            <>
              <div className="flex gap-3 overflow-x-auto pb-1 -mx-1 px-1" data-testid="aisle-stores">{data.stores.map((s) => <StoreTile key={s.id} store={s} compact />)}</div>
              <div className="space-y-4" data-testid="aisle-showcases">{data.stores.map((s) => <Showcase key={s.id} store={s} />)}</div>
            </>
          )}
      </div>
    </div>
  );
};

export default MallAislePage;
