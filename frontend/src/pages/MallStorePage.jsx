/* Perfil de tienda del MALL: encabezado con la plantilla elegida (igual que su tarjeta), insignia Tienda confirmada, Seguir, Compartir,
   y pestañas Inicio (destacados) · Catálogo/Menú · Información · Ubicación. Aplica a tiendas, oficinas de servicios y restaurantes. */
import React, { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import axios from "axios";
import { ArrowLeft, Share2, Pencil, Plus, Store, Layers, Heart, Palette, CreditCard, QrCode, ChevronRight, ShieldCheck, Bell, BellOff, Receipt, Users, PartyPopper } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import BrunoLoader from "@/components/bruno/BrunoLoader";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";
import { MallCard } from "@/components/mall/MallCard";
import { StoreHeader } from "@/components/mall/StoreHeader";
import { StoreInfo } from "@/components/mall/StoreInfo";
import { StoreCatalog } from "@/components/mall/StoreCatalog";
import { StoreBMapMini } from "@/components/mall/StoreBMapMini";
import { CardQrSheet } from "@/components/mall/CardQrSheet";
import { StoreReviews, RatingBadge } from "@/components/mall/StoreReviews";
import { FollowNotifyPrompt, setFollowNotify } from "@/components/mall/FollowNotifyPrompt";
import { RestaurantCartBar } from "@/components/mall/RestaurantCartBar";
import { storeCardPath, storeShareLink } from "@/components/mall/mallCatalog";
import { shareContent } from "@/lib/share";
import { StorePerks } from "@/components/mall/StorePerks";

const API = process.env.REACT_APP_BACKEND_URL + "/api";
const TABS = [["home", "Inicio"], ["catalog", "Catálogo"], ["info", "Información"], ["location", "Ubicación"]];

export default function MallStorePage() {
  const { storeId } = useParams();
  const navigate = useNavigate();
  const [sp, setSp] = useSearchParams();
  const { token } = useAuth();
  const [store, setStore] = useState(null);
  const [err, setErr] = useState(false);
  const [qr, setQr] = useState(false);
  const [askNotify, setAskNotify] = useState(false);
  const cartBar = React.useRef(null);
  const tabParam = sp.get("tab") === "menu" ? "catalog" : sp.get("tab");
  const tab = TABS.some(([id]) => id === tabParam) ? tabParam : "home";
  const tabsRef = React.useRef(null);
  const setTab = (t) => { const n = new URLSearchParams(sp); if (t === "home") n.delete("tab"); else n.set("tab", t); setSp(n, { replace: true }); requestAnimationFrame(() => { const el = tabsRef.current; if (el && el.getBoundingClientRect().top > 24) el.scrollIntoView({ behavior: "smooth", block: "start" }); }); };
  const H = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
  const load = () => axios.get(`${API}/mall/stores/${storeId}`, H).then((r) => setStore(r.data)).catch(() => setErr(true));
  useEffect(() => { load(); }, [storeId, token]); // eslint-disable-line react-hooks/exhaustive-deps

  if (err) return <div className="min-h-screen grid place-items-center p-6 text-center"><div><Store className="w-10 h-10 mx-auto text-muted-foreground mb-2" /><p className="font-semibold">{__t("Tienda no disponible")}</p><Button variant="outline" className="mt-3 rounded-full" onClick={() => navigate("/mall")}>{__t("Volver al MALL")}</Button></div></div>;
  if (!store) return <BrunoLoader />;
  const isRest = store.kind === "restaurant";
  const share = () => shareContent({ title: store.name, text: `${store.name} · B-MALL de BRUNO`, url: storeShareLink(store), kind: "store" });
  const follow = async () => {
    if (!token) return navigate("/login");
    try { const r = await axios.post(`${API}/mall/stores/${store.id}/follow`, {}, H); setStore((s) => ({ ...s, is_following: r.data.following, follow_notify: r.data.notify, followers_count: r.data.followers_count })); if (r.data.following) setAskNotify(true); }
    catch { brunoToast.error(__t("No se pudo seguir la tienda")); }
  };
  const toggleNotify = async () => {
    try { const r = await setFollowNotify(store.id, !store.follow_notify, token); setStore((s) => ({ ...s, follow_notify: r.notify })); brunoToast.success(r.notify ? __t("Te avisaremos cuando publique algo nuevo") : __t("Sin avisos de esta tienda")); }
    catch { brunoToast.error(__t("No se pudo guardar la preferencia")); }
  };
  const catalogLabel = isRest ? __t("Menú") : store.kind === "services" ? __t("Servicios") : __t("Catálogo");

  return (
    <div className="min-h-screen bg-background pb-28" data-testid="store-page">
      <div className="sticky top-0 z-30 pointer-events-none" style={{ paddingTop: "calc(var(--safe-top, 0px) + 8px)" }}>
        <div className="max-w-5xl mx-auto px-3 flex items-center justify-between pointer-events-auto">
          <Button variant="secondary" size="icon" className="rounded-full shadow bg-background/80 backdrop-blur" onClick={() => navigate(-1)} aria-label={__t("Volver")}><ArrowLeft className="w-5 h-5" /></Button>
          <div className="flex gap-2">
            <Button variant="secondary" size="icon" className="rounded-full shadow bg-background/80 backdrop-blur" onClick={() => setQr(true)} aria-label="QR" data-testid="store-qr-btn"><QrCode className="w-4 h-4" /></Button>
            <Button variant="secondary" size="icon" className="rounded-full shadow bg-background/80 backdrop-blur" onClick={share} aria-label={__t("Compartir")} data-testid="store-share-btn"><Share2 className="w-4 h-4" /></Button>
            {store.is_owner && <Button variant="secondary" size="icon" className="rounded-full shadow bg-background/80 backdrop-blur" onClick={() => navigate(`/mall/store/${store.id}/edit`)} aria-label={__t("Editar")} data-testid="store-edit-btn"><Pencil className="w-4 h-4" /></Button>}
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-3 sm:px-4 -mt-14">
        <StoreHeader store={store}>
          <div className="flex flex-wrap items-center gap-2 mt-1">
            <h1 className="sr-only" data-testid="store-name">{store.name}</h1>
            <Button size="sm" className={`rounded-full h-9 px-4 ${store.is_following ? "bg-white/90 text-black hover:bg-white" : ""}`} variant={store.is_following ? "secondary" : "default"} onClick={follow} data-testid="store-follow-btn"><Heart className={`w-4 h-4 mr-1.5 ${store.is_following ? "fill-red-500 text-red-500" : ""}`} />{store.is_following ? __t("Siguiendo") : __t("Seguir")}{store.followers_count ? <span className="ml-1.5 opacity-70 text-xs">{store.followers_count}</span> : null}</Button>
            {store.is_following && <Button size="sm" variant="secondary" className="rounded-full h-9 px-3 bg-white/85 text-black hover:bg-white" onClick={toggleNotify} title={store.follow_notify ? __t("Avisos activados") : __t("Avisos desactivados")} data-testid="store-notify-toggle">{store.follow_notify ? <Bell className="w-4 h-4 text-primary" /> : <BellOff className="w-4 h-4" />}</Button>}
            <RatingBadge store={store} className="ml-1 rounded-full bg-white/85 text-black px-2.5 h-9" />
            <Button size="sm" variant="secondary" className="rounded-full h-9 px-4 bg-white/85 text-black hover:bg-white" onClick={() => navigate(storeCardPath(store))} data-testid="store-view-card-btn"><CreditCard className="w-4 h-4 mr-1.5" />{__t("Tarjeta")}</Button>
            <Button size="sm" variant="secondary" className="rounded-full h-9 px-3 bg-white/85 text-black hover:bg-white" onClick={share}><Share2 className="w-4 h-4" /></Button>
          </div>
        </StoreHeader>

        {store.is_inaugurating && (
          <div className="mt-3 relative overflow-hidden rounded-2xl p-3 text-white bg-gradient-to-r from-[#FF7000] via-[#ff4d8d] to-[#8b5cf6] flex items-center gap-3 min-w-0" data-testid="store-inauguration">
            <span aria-hidden className="pointer-events-none absolute inset-0 opacity-40 [background-image:radial-gradient(circle,#fff_1.5px,transparent_2px)] [background-size:18px_18px] animate-pulse" />
            <PartyPopper className="w-6 h-6 shrink-0 relative" />
            <div className="relative min-w-0 flex-1">
              <p className="font-extrabold text-sm leading-tight">{__t("¡Gran inauguración!")}</p>
              <p className="text-xs opacity-90">{__t("Tienda recién abierta en el B-Mall · celebración hasta el")} {new Date(store.inauguration_until).toLocaleDateString(undefined, { day: "numeric", month: "long" })}</p>
            </div>
          </div>
        )}
        {store.status !== "pending_payment" && (
          <button type="button" onClick={() => navigate(`/mall?view=3d&store=${encodeURIComponent(store.id)}&enter=1`)} className="mt-3 inline-flex items-center gap-1.5 h-9 px-4 rounded-full text-[13px] font-bold text-white bg-[#FF7000] active:scale-[.98] transition-transform" data-testid="store-open-3d">{__t("Entrar en B-Mall 3D")}</button>
        )}
        {store.is_owner && (
          <div className="mt-3 flex flex-wrap gap-2" data-testid="store-owner-actions">
            <Button size="sm" className="rounded-full" onClick={() => navigate(`/mall/new?store=${store.id}`)} data-testid="store-add-listing-btn"><Plus className="w-4 h-4 mr-1" />{isRest ? __t("Agregar plato") : __t("Publicar en esta tienda")}</Button>
            <Button size="sm" variant="outline" className="rounded-full" onClick={() => navigate(`/mall/store/${store.id}/edit#collections`)} data-testid="store-manage-collections-btn"><Layers className="w-4 h-4 mr-1" />{isRest ? __t("Secciones del menú") : __t("Colecciones")}</Button>
            <Button size="sm" variant="outline" className="rounded-full" onClick={() => navigate(`/mall/store/${store.id}/design`)} data-testid="store-design-btn"><Palette className="w-4 h-4 mr-1" />{__t("Diseño")}</Button>
            <Button size="sm" className="rounded-full" onClick={() => navigate(`/mall/store/${store.id}/space`)} data-testid="store-space-btn">{__t("Personalizar tienda 3D")}</Button>
            <Button size="sm" variant="outline" className="rounded-full" onClick={() => navigate(`/mall/store/${store.id}/sales`)} data-testid="store-sales-btn"><Receipt className="w-4 h-4 mr-1" />{isRest ? __t("Pedidos") : __t("Ventas")}</Button>
            <Button size="sm" variant="outline" className="rounded-full" onClick={() => navigate(`/mall/store/${store.id}/clientes`)} data-testid="store-customers-btn"><Users className="w-4 h-4 mr-1" />{__t("Clientes")}</Button>
            {!store.is_confirmed && <Button size="sm" variant="outline" className="rounded-full" onClick={() => navigate(`/mall/store/${store.id}/edit#confirmation`)} data-testid="store-confirm-cta"><ShieldCheck className="w-4 h-4 mr-1" />{store.confirmation_status === "pending" ? __t("Confirmación en revisión") : __t("Solicitar confirmación")}</Button>}
            {store.status === "pending_payment" && <span className="text-xs text-amber-600 self-center">{__t("Pago pendiente: solo tú la ves")}</span>}
          </div>
        )}

        <div ref={tabsRef} className="mt-5 flex gap-1 p-1 rounded-full bg-card/70 backdrop-blur border w-full overflow-x-auto scroll-mt-16" data-testid="store-tabs">
          {TABS.map(([id, label]) => <button key={id} onClick={() => setTab(id)} className={`flex-1 min-w-[80px] h-9 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${tab === id ? "bg-primary text-white shadow" : "text-muted-foreground hover:text-foreground"}`} data-testid={`store-tab-${id}`}>{id === "catalog" ? catalogLabel : __t(label)}</button>)}
        </div>

        {isRest && store.is_open === false && tab !== "info" && <div className="mt-3 rounded-2xl bg-card/70 backdrop-blur border p-3 text-xs text-muted-foreground" data-testid="store-closed-notice">{__t("El restaurante está cerrado ahora: puedes ver el menú, pero no acepta pedidos hasta su próximo horario.")}</div>}

        <div className="mt-5">
          {tab === "home" && (
            <div className="space-y-6" data-testid="store-tab-home-panel">
              {token && !store.is_owner && store.status !== "pending_payment" && <StorePerks store={store} />}
              {store.description && <p className="text-sm whitespace-pre-line rounded-2xl bg-card/70 backdrop-blur border p-4">{store.description}</p>}
              <section>
                <div className="flex items-center justify-between mb-3"><h2 className="text-base md:text-lg font-bold">{__t("Destacados")}</h2><button onClick={() => setTab("catalog")} className="text-sm text-primary inline-flex items-center gap-1" data-testid="store-see-catalog">{__t("Ver")} {catalogLabel.toLowerCase()} <ChevronRight className="w-4 h-4" /></button></div>
                {store.featured?.length ? <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4" data-testid="store-featured">{store.featured.map((p) => <MallCard key={p.id} product={p} />)}</div>
                  : <p className="text-sm text-muted-foreground rounded-2xl border border-dashed p-5 text-center">{__t("Esta tienda aún no tiene publicaciones.")}</p>}
              </section>
              {store.groups?.length > 0 && (
                <section>
                  <h2 className="text-base md:text-lg font-bold mb-3">{isRest ? __t("Secciones del menú") : __t("Colecciones")}</h2>
                  <div className="flex gap-2 overflow-x-auto pb-1">{store.groups.map((g) => <button key={g.id} onClick={() => setTab("catalog")} className="shrink-0 rounded-2xl border bg-card/70 backdrop-blur px-4 py-3 text-left hover:shadow" data-testid={`store-group-chip-${g.id}`}><p className="font-semibold text-sm">{g.name}</p><p className="text-[11px] text-muted-foreground">{g.items.length} {isRest ? __t("platos") : __t("publicaciones")}</p></button>)}</div>
                </section>
              )}
              <StoreReviews store={store} onSummary={(sm) => sm && setStore((s) => (s && (s.rating_avg !== sm.rating_avg || s.rating_count !== sm.rating_count) ? { ...s, rating_avg: sm.rating_avg, rating_count: sm.rating_count } : s))} />
            </div>
          )}
          {tab === "catalog" && <StoreCatalog store={store} onChanged={load} onAdded={() => cartBar.current?.refresh()} />}
          {tab === "info" && <StoreInfo store={store} />}
          {tab === "location" && <StoreBMapMini store={store} height={280} />}
        </div>
      </div>
      <CardQrSheet open={qr} onClose={() => setQr(false)} endpoint={`${API}/mall/stores/${store.id}/qr`} title={`QR · ${store.name}`} fileName={`bruno-tienda-${store.handle || store.id}.png`} />
      {askNotify && <FollowNotifyPrompt store={store} token={token} onClose={() => setAskNotify(false)} onChange={(n) => setStore((s) => ({ ...s, follow_notify: n }))} />}
      {isRest && <RestaurantCartBar ref={cartBar} store={store} />}
    </div>
  );
}
