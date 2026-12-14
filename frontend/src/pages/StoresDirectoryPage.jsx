/* Directorio de tiendas del MALL con filtros; Restaurantes: cocina, abierto ahora, con domicilio, ubicación y rango de precios. */
import React, { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import axios from "axios";
import { useAuth } from "@/contexts/AuthContext";
import { ArrowLeft, Search, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import BrunoLoader from "@/components/bruno/BrunoLoader";
import { t as __t } from "@/contexts/LanguageContext";
import { StoreTile } from "@/components/mall/StoreTile";
import { STORE_KINDS } from "@/components/mall/mallCatalog";

const API = process.env.REACT_APP_BACKEND_URL + "/api";
const Chip = ({ on, onClick, children, testid }) => <button onClick={onClick} className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap ${on ? "bg-primary text-white" : "bg-muted hover:bg-muted/80"}`} data-testid={testid}>{children}</button>;

export default function StoresDirectoryPage() {
  const navigate = useNavigate();
  const [sp, setSp] = useSearchParams();
  const [cat, setCat] = useState(null);
  const [data, setData] = useState(null);
  const [q, setQ] = useState(sp.get("q") || "");
  const kind = sp.get("kind") || "";
  const floorSel = sp.get("floor") || "", aisleSel = sp.get("aisle") || "";
  const [building, setBuilding] = useState(null);
  const { token: authToken } = useAuth();
  useEffect(() => { axios.get(`${API}/mall/building`, { headers: authToken ? { Authorization: `Bearer ${authToken}` } : {} }).then((r) => setBuilding(r.data.floors)).catch(() => {}); }, [authToken]);
  const f = { cuisine: sp.get("cuisine") || "", open_now: sp.get("open_now") === "1", delivery: sp.get("delivery") === "1", location: sp.get("location") || "", min_price: sp.get("min_price") || "", max_price: sp.get("max_price") || "" };
  const setP = (k, v) => { const n = new URLSearchParams(sp); if (v === "" || v === false || v === null) n.delete(k); else n.set(k, v === true ? "1" : v); setSp(n); };
  const isRest = kind === "restaurant";
  useEffect(() => { axios.get(`${API}/mall/catalog`).then((r) => setCat(r.data || {})).catch(() => setCat({})); }, []);
  useEffect(() => {
    setData(null);
    const params = { floor: floorSel || undefined, aisle: aisleSel || undefined, q: q || undefined, kind: kind || undefined, cuisine: f.cuisine || undefined, open_now: f.open_now || undefined, delivery: f.delivery || undefined, location: f.location || undefined, min_price: f.min_price || undefined, max_price: f.max_price || undefined, limit: 60 };
    const t = setTimeout(() => axios.get(`${API}/mall/stores`, { params }).then((r) => { setData(r.data); if (Array.isArray(r.data?.building) && !building) setBuilding(r.data.building); }).catch(() => setData({ stores: [], total: 0 })), 250);
    return () => clearTimeout(t);
  }, [q, sp]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="min-h-screen bg-background pb-24" data-testid="stores-directory">
      <div className="sticky top-0 z-30 bg-background/95 backdrop-blur border-b">
        <div className="max-w-5xl mx-auto px-4 py-3 space-y-3">
          <div className="flex items-center gap-3"><Button variant="ghost" size="icon" onClick={() => navigate("/mall")}><ArrowLeft className="w-5 h-5" /></Button><h1 className="text-lg font-bold flex-1">{isRest ? `🍽️ ${__t("Restaurantes")}` : __t("Directorio de tiendas")}</h1>{data && <span className="text-xs text-muted-foreground">{data.total}</span>}</div>
          <div className="relative"><Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={isRest ? __t("Buscar restaurante o cocina…") : __t("Buscar tienda…")} className="pl-9" data-testid="stores-search" /></div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            <Chip on={!kind} onClick={() => setP("kind", "")} testid="stores-kind-all">{__t("Todas")}</Chip>
            {[...STORE_KINDS, { id: "restaurant", name: "Restaurantes" }].map((k) => <Chip key={k.id} on={kind === k.id} onClick={() => setP("kind", k.id)} testid={`stores-kind-${k.id}`}>{k.id === "restaurant" ? "🍽️ " : ""}{__t(k.name)}</Chip>)}
          </div>
          {building && (
            <div className="flex gap-2 overflow-x-auto pb-1" data-testid="stores-floor-filter">
              <select value={floorSel} onChange={(e) => { const n = new URLSearchParams(sp); if (e.target.value) n.set("floor", e.target.value); else n.delete("floor"); n.delete("aisle"); setSp(n); }} className="h-8 rounded-full bg-muted border-0 text-xs px-3" data-testid="stores-floor-select">
                <option value="">{__t("Todos los pisos")}</option>
                {building.map((fl, i) => <option key={fl.floor} value={fl.floor}>{__t("Piso")} {fl.position || i + 1} · {fl.name}</option>)}
              </select>
              {floorSel && <select value={aisleSel} onChange={(e) => setP("aisle", e.target.value)} className="h-8 rounded-full bg-muted border-0 text-xs px-3" data-testid="stores-aisle-select">
                <option value="">{__t("Todos los pasillos")}</option>
                {(building.find((fl) => String(fl.floor) === floorSel)?.aisles || []).filter((a) => a.kind !== "featured").map((a) => <option key={a.id} value={a.id}>{a.icon} {a.name}</option>)}
              </select>}
            </div>
          )}
          {isRest && cat && (
            <div className="space-y-2" data-testid="restaurant-filters">
              <div className="flex gap-2 overflow-x-auto pb-1">
                <Chip on={f.open_now} onClick={() => setP("open_now", !f.open_now)} testid="rest-filter-open">🟢 {__t("Abierto ahora")}</Chip>
                <Chip on={f.delivery} onClick={() => setP("delivery", !f.delivery)} testid="rest-filter-delivery">🛵 {__t("Con domicilio")}</Chip>
                <select value={f.cuisine} onChange={(e) => setP("cuisine", e.target.value)} className="h-8 rounded-full bg-muted border-0 text-xs px-3 capitalize" data-testid="rest-filter-cuisine"><option value="">{__t("Toda cocina")}</option>{(Array.isArray(cat?.cuisines) ? cat.cuisines : []).map((c) => <option key={c} value={c}>{c}</option>)}</select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <Input value={f.location} onChange={(e) => setP("location", e.target.value)} placeholder={__t("Ubicación")} className="h-8 text-xs" data-testid="rest-filter-location" />
                <Input type="number" value={f.min_price} onChange={(e) => setP("min_price", e.target.value)} placeholder={__t("Precio mín")} className="h-8 text-xs" data-testid="rest-filter-min" />
                <Input type="number" value={f.max_price} onChange={(e) => setP("max_price", e.target.value)} placeholder={__t("Precio máx")} className="h-8 text-xs" data-testid="rest-filter-max" />
              </div>
            </div>
          )}
          {!isRest && <Input value={f.location} onChange={(e) => setP("location", e.target.value)} placeholder={__t("Filtrar por ubicación (ciudad o país)")} className="h-8 text-xs" data-testid="stores-filter-location" />}
        </div>
      </div>
      <div className="max-w-5xl mx-auto px-4 py-5">
        {!data ? <BrunoLoader fullScreen={false} className="rounded-3xl min-h-[200px]" /> : data.stores.length === 0 ? (
          <div className="text-center py-16"><Store className="w-12 h-12 mx-auto text-muted-foreground mb-3" /><p className="font-semibold">{__t("No hay tiendas con esos filtros")}</p></div>
        ) : <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3" data-testid="stores-grid">{data.stores.map((s) => <div key={s.id}><StoreTile store={s} />{s.price_range && <p className="text-[10px] text-muted-foreground px-1 mt-1">{__t("Platos desde")} ${s.price_range.min} {__t("hasta")} ${s.price_range.max}</p>}</div>)}</div>}
      </div>
    </div>
  );
}
