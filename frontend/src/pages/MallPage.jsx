/* MALL · vista general tipo centro comercial: directorio de tiendas, zona de comidas, destacados y publicaciones con filtros. Pestaña PIUP intacta. */
import React, { useState, useEffect, useCallback } from "react";
import MallEventsBoard from "@/components/mall/MallEventsBoard";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import axios from "axios";
import { ArrowLeft, Search, Filter, Plus, ShoppingCart, Package, ChevronRight, Store, UtensilsCrossed, BadgeCheck, Grid3X3, List, X, Box } from "lucide-react";
import { useLiveSuggest, SuggestDropdown } from "@/components/search/SuggestDropdown";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import BrunoLoader from "@/components/bruno/BrunoLoader";
import { BrunoHeaderMark } from "@/components/bruno/BrunoLogo";
import { t as __t } from "@/contexts/LanguageContext";
import { MallCard } from "@/components/mall/MallCard";
import { MallFilters } from "@/components/mall/MallFilters";
import { StoreTile } from "@/components/mall/StoreTile";
import { PiupTab, PiupCommunitySections } from "@/components/mall/MallPiupSections";
import { MALL_TYPES } from "@/components/mall/mallCatalog";
import { ServicePromoBubble } from "@/components/bruno/ServicePromoBubble";
import { MallBuilding, useMallBuilding } from "@/components/mall/MallBuilding";
import CreateChooserSheet from "@/components/mall/CreateChooserSheet";
import { useDiscoverShelves, DiscoverProvider, ShelfSlot, withShelves } from "@/components/discover/FeedShelves";

const API = process.env.REACT_APP_BACKEND_URL + "/api";

const MallPage = () => {
  const discover = useDiscoverShelves("mall");
  return <DiscoverProvider value={discover}><MallPageInner /></DiscoverProvider>;
};

const MallPageInner = () => {
  const navigate = useNavigate();
  const { user, token } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get("tab") === "piup" ? "piup" : "mall";
  const setTab = (t) => { const next = new URLSearchParams(searchParams); if (t === "piup") next.set("tab", "piup"); else next.delete("tab"); setSearchParams(next); };
  const [home, setHome] = useState(null);
  // «+»: primero pregunta qué crear (producto suelto o tienda; con tienda: dentro o fuera de ella)
  const [chooser, setChooser] = useState(() => searchParams.get("chooser") === "1");
  const closeChooser = () => { setChooser(false); if (searchParams.get("chooser")) { const n = new URLSearchParams(searchParams); n.delete("chooser"); setSearchParams(n, { replace: true }); } };
  const [products, setProducts] = useState([]);
  const [matchedStores, setMatchedStores] = useState([]);
  const [piupOfficial, setPiupOfficial] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState(searchParams.get("q") || "");
  const [sugOpen, setSugOpen] = useState(false);
  const suggest = useLiveSuggest(searchQuery, { scope: "mall", token });
  const clearSearch = () => { setSearchQuery(""); suggest.clear(); setSugOpen(false); };
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState({ category: searchParams.get("category") || null, type: searchParams.get("type") || null, sort: "newest" });
  const [favorites, setFavorites] = useState(new Set());
  const [cartCount, setCartCount] = useState(0);
  const [viewMode, setViewMode] = useState("grid");
  const [mallView, setMallView] = useState(() => { try { return localStorage.getItem("bruno_mall_view") === "list" ? "list" : "floors"; } catch { return "floors"; } });
  const switchMallView = (v) => { setMallView(v); try { localStorage.setItem("bruno_mall_view", v); } catch { /* ignore */ } };
  const building = useMallBuilding();
  const [piupCatalog, setPiupCatalog] = useState(null);
  const [subscriptions, setSubscriptions] = useState([]);
  const [billing, setBilling] = useState("monthly");
  const [plansOpen, setPlansOpen] = useState(false);
  const H = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
  const filtering = !!(searchQuery || filters.category || filters.type || filters.store || filters.location || filters.minPrice || filters.maxPrice || filters.condition || filters.period);

  useEffect(() => { axios.get(`${API}/marketplace/categories`).then((r) => setCategories(Array.isArray(r.data) ? r.data : r.data?.categories || [])).catch(() => {}); axios.get(`${API}/mall/home`).then((r) => setHome(r.data)).catch(() => setHome({ stores: [], featured: [], counts: {} })); }, []);
  useEffect(() => { if (tab !== "piup" || piupCatalog) return; axios.get(`${API}/piup/catalog`).then((r) => setPiupCatalog(r.data)).catch(() => setPiupCatalog({ products: [], categories: [] })); }, [tab, piupCatalog]);
  useEffect(() => { axios.get(`${API}/store/plans`).then((r) => setSubscriptions(r.data || [])).catch(() => {}); }, []);
  useEffect(() => { if (!token) return; axios.get(`${API}/marketplace/cart`, H).then((r) => setCartCount(r.data.items?.length || 0)).catch(() => {}); }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append("search", searchQuery);
      if (filters.category) params.append("category", filters.category);
      if (filters.type) params.append("listing_type", filters.type);
      if (filters.store) params.append("store_id", filters.store);
      if (filters.minPrice) params.append("min_price", filters.minPrice);
      if (filters.maxPrice) params.append("max_price", filters.maxPrice);
      if (filters.condition) params.append("condition", filters.condition);
      if (filters.location) params.append("location", filters.location);
      if (filters.period) params.append("period", filters.period);
      params.append("sort", filters.sort || "newest");
      params.append("limit", "40");
      const r = await axios.get(`${API}/marketplace/products?${params}`, H);
      setProducts(r.data.products || []); setMatchedStores(r.data.stores || []); setPiupOfficial(r.data.piup_official || []);
      setFavorites((prev) => { const n = new Set(prev); (r.data.products || []).forEach((p) => { if (p.is_favorited) n.add(p.id); else n.delete(p.id); }); return n; });
    } catch { /* sin resultados */ } finally { setLoading(false); }
  }, [searchQuery, filters, token]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { fetchProducts(); }, [fetchProducts]);

  const toggleFavorite = async (id) => {
    if (!token) return navigate("/login");
    try { await axios.post(`${API}/marketplace/products/${id}/favorite`, {}, H); setFavorites((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; }); } catch { /* ignore */ }
  };
  const restaurants = (home?.stores || []).filter((s) => s.kind === "restaurant");
  const shops = (home?.stores || []).filter((s) => s.kind !== "restaurant");

  return (
    <div className="min-h-screen bg-background pb-24">
      <div className="sticky top-0 z-30 bg-background/95 backdrop-blur border-b">
        <div className="max-w-6xl mx-auto px-4 py-3">
          <div className="flex items-center gap-3">
            <Link to="/feed"><Button variant="ghost" size="icon" className="rounded-full"><ArrowLeft className="w-5 h-5" /></Button></Link>
            <h1 className="text-xl font-bold flex-1 min-w-0 truncate flex items-center gap-2" data-testid="mall-title"><BrunoHeaderMark />B-MALL</h1>
            <Button variant="ghost" size="sm" className="rounded-full px-2 shrink-0" onClick={() => { try { localStorage.setItem("bruno_mall_mode", "3d"); } catch { /* ignore */ } navigate("/mall?view=3d"); }} data-testid="mall-open-3d" aria-label={__t("Mall 3D")}><Box className="w-4 h-4 mr-1" />3D</Button>
            <ServicePromoBubble variant="icon" plan="B" from="/mall" />
            {user && (<>
              <Link to="/mall/my-stores" className="shrink-0"><Button variant="ghost" size="sm" className="whitespace-nowrap px-2" data-testid="mall-my-stores-link"><Store className="w-4 h-4 mr-1" />{__t("Mis tiendas")}</Button></Link>
              <Link to="/mall/my-products" className="shrink-0 hidden sm:block"><Button variant="ghost" size="sm" className="whitespace-nowrap px-2">{__t("Mis productos")}</Button></Link>
              <Link to="/mall/cart"><Button variant="ghost" size="icon" className="relative" data-testid="mall-cart-link"><ShoppingCart className="w-5 h-5" />{cartCount > 0 && <span className="absolute -top-1 -right-1 w-5 h-5 bg-primary text-white text-xs rounded-full flex items-center justify-center">{cartCount}</span>}</Button></Link>
            </>)}
          </div>
          <div className="flex gap-2 mt-3">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input placeholder={__t("Buscar productos, servicios y tiendas…")} value={searchQuery} onChange={(e) => { setSearchQuery(e.target.value); setSugOpen(true); }} onFocus={() => setSugOpen(true)} onBlur={() => setTimeout(() => setSugOpen(false), 150)} className="pl-9 pr-9" data-testid="mall-search-input" />
              {searchQuery && <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={clearSearch} className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-foreground/[0.08] grid place-items-center" aria-label={__t("Limpiar")} data-testid="mall-search-clear"><X className="w-3.5 h-3.5" /></button>}
              {sugOpen && suggest.hasAny && <div className="absolute left-0 right-0 top-full mt-1 z-40"><SuggestDropdown groups={suggest.groups} testid="mall-suggestions" onPick={(it) => { setSugOpen(false); if (it.kind === "store" && it.url) navigate(it.url); else setSearchQuery(it.label); }} /></div>}
            </div>
            <Button variant="outline" size="icon" onClick={() => setShowFilters(true)} data-testid="mall-filters-btn"><Filter className="w-4 h-4" /></Button>
            <Button variant="outline" size="icon" onClick={() => setViewMode(viewMode === "grid" ? "list" : "grid")}>{viewMode === "grid" ? <List className="w-4 h-4" /> : <Grid3X3 className="w-4 h-4" />}</Button>
          </div>
        </div>
        {/* Mismo selector que en el B-Mall 3D: burbuja de vidrio centrada; tocar «B-Mall 3D» cambia el entorno */}
        <div className="flex justify-center mt-2">
          <div className="relative flex gap-1 p-1 rounded-full border border-white/40 dark:border-white/15 bg-gradient-to-b from-white/70 to-white/30 dark:from-white/15 dark:to-white/5 backdrop-blur-xl shadow-[0_10px_28px_rgba(0,0,0,.18),inset_0_1px_0_rgba(255,255,255,.55)] overflow-hidden" role="tablist" data-testid="marketplace-tabs">
            <span aria-hidden className="pointer-events-none absolute inset-x-3 top-0 h-1/2 rounded-full bg-gradient-to-b from-white/50 to-transparent dark:from-white/15" />
            <button role="tab" aria-selected={false} onClick={() => { try { localStorage.setItem("bruno_mall_mode", "3d"); } catch { /* ignore */ } navigate("/mall?view=3d"); }} className="relative inline-flex items-center justify-center whitespace-nowrap px-4 h-9 rounded-full text-[13px] font-bold leading-none text-[#24170d] dark:text-white" data-testid="mall-tab-3d">B-Mall 3D</button>
            <button role="tab" aria-selected={tab === "mall"} onClick={() => setTab("mall")} className={`relative inline-flex items-center justify-center whitespace-nowrap px-4 h-9 rounded-full text-[13px] font-bold leading-none transition-colors ${tab === "mall" ? "bg-[#FF7000] text-white shadow" : "text-[#24170d] dark:text-white"}`} data-testid="mall-tab-community">B-Mall 2D</button>
            {/* PIUP ya no es pestaña: es una tienda oficial dentro de todos los malls (tarjeta PIUP y piso de entrada en 3D) */}
            {tab === "piup" && <button role="tab" aria-selected onClick={() => setTab("piup")} className="relative inline-flex items-center justify-center gap-1.5 whitespace-nowrap px-4 h-9 rounded-full text-[13px] font-bold leading-none bg-[#FF7000] text-white shadow" data-testid="mall-tab-piup"><BadgeCheck className="w-3.5 h-3.5" />PIUP</button>}
          </div>
        </div>
        {tab === "mall" && (
          <div className="overflow-x-auto px-4 py-2 border-t mt-2">
            <div className="flex gap-2 min-w-max">
              <button onClick={() => setFilters({ ...filters, type: null, category: null })} className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap ${!filters.type && !filters.category ? "bg-primary text-white" : "bg-muted hover:bg-muted/80"}`} data-testid="mall-type-all">{__t("Todo")}</button>
              {MALL_TYPES.map((t) => <button key={t.id} onClick={() => setFilters({ ...filters, type: filters.type === t.id ? null : t.id, period: null, condition: null })} className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap ${filters.type === t.id ? "bg-primary text-white" : "bg-muted hover:bg-muted/80"}`} data-testid={`mall-type-${t.id}`}>{t.icon} {__t(t.name)}{home?.counts?.[t.id] ? ` · ${home.counts[t.id]}` : ""}</button>)}
              <button onClick={() => navigate("/mall/stores?kind=restaurant")} className="px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap bg-muted hover:bg-muted/80" data-testid="mall-type-restaurants">🍽️ {__t("Restaurantes")}</button>
              <span className="w-px bg-border mx-1" />
              {categories.map((c) => <button key={c.id} onClick={() => setFilters({ ...filters, category: filters.category === c.id ? null : c.id })} className={`px-3 py-2 rounded-full text-sm whitespace-nowrap ${filters.category === c.id ? "bg-primary text-white" : "bg-muted hover:bg-muted/80"}`}>{c.icon} {c.name}</button>)}
            </div>
          </div>
        )}
      </div>

      <MallFilters isOpen={showFilters} onClose={() => setShowFilters(false)} filters={filters} setFilters={setFilters} categories={categories} stores={home?.stores || []} />

      <div className="max-w-6xl mx-auto px-4 py-6 space-y-8">
        {tab === "piup" && <PiupTab catalog={piupCatalog} navigate={navigate} />}

        {tab === "mall" && !filtering && (
          <div className="flex items-center gap-1 p-1 rounded-full bg-muted w-fit" data-testid="mall-view-toggle">
            <button onClick={() => { try { localStorage.setItem("bruno_mall_mode", "3d"); } catch { /* ignore */ } navigate("/mall?view=3d"); }} className="px-3 h-8 rounded-full text-xs font-semibold text-muted-foreground" data-testid="mall-view-3d">{__t("Mall 3D")}</button>
            <button onClick={() => switchMallView("floors")} className={`px-3 h-8 rounded-full text-xs font-semibold ${mallView === "floors" ? "bg-background shadow" : "text-muted-foreground"}`} data-testid="mall-view-floors">{__t("Por pisos")}</button>
            <button onClick={() => switchMallView("list")} className={`px-3 h-8 rounded-full text-xs font-semibold ${mallView === "list" ? "bg-background shadow" : "text-muted-foreground"}`} data-testid="mall-view-list">{__t("Lista")}</button>
          </div>
        )}
        {tab === "mall" && !filtering && <MallEventsBoard />}
        {tab === "mall" && !filtering && mallView === "floors" && (
          <>
            <MallBuilding building={building} />
            {user && <div className="flex justify-end"><Button size="sm" variant="outline" className="rounded-full h-8" onClick={() => navigate("/mall/store/new")} data-testid="mall-create-store-btn-floors"><Plus className="w-3.5 h-3.5 mr-1" />{__t("Crear tienda")}</Button></div>}
            <PiupCommunitySections subscriptions={subscriptions} piupProducts={[]} piupGroups={[]} billing={billing} setBilling={setBilling} plansOpen={plansOpen} setPlansOpen={setPlansOpen} onOpenPiup={() => setTab("piup")} navigate={navigate} />
          </>
        )}
        {tab === "mall" && !filtering && mallView === "list" && (
          <>
            <section data-testid="mall-directory">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base md:text-lg font-bold flex items-center gap-2"><Store className="w-5 h-5 text-primary" />{__t("Tiendas")}{home?.stores_total ? <span className="text-xs text-muted-foreground font-normal">· {home.stores_total}</span> : null}</h2>
                <div className="flex items-center gap-2">
                  {user && <Button size="sm" variant="outline" className="rounded-full h-8" onClick={() => navigate("/mall/store/new")} data-testid="mall-create-store-btn"><Plus className="w-3.5 h-3.5 mr-1" />{__t("Crear tienda")}</Button>}
                  <Link to="/mall/stores" className="text-sm text-primary hover:underline flex items-center gap-1" data-testid="mall-all-stores-link">{__t("Ver todas")} <ChevronRight className="w-4 h-4" /></Link>
                </div>
              </div>
              {home === null ? <BrunoLoader fullScreen={false} className="rounded-3xl min-h-[120px]" /> : shops.length === 0 ? (
                <div className="rounded-2xl border border-dashed p-5 text-center text-sm text-muted-foreground">{__t("Aún no hay tiendas.")} {user ? __t("Crea la primera: tu primera tienda es gratis.") : ""}</div>
              ) : <div className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1">{shops.map((s) => <StoreTile key={s.id} store={s} compact />)}</div>}
            </section>

            <section data-testid="mall-food-court">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base md:text-lg font-bold flex items-center gap-2"><UtensilsCrossed className="w-5 h-5 text-primary" />{__t("Zona de comidas")}</h2>
                <Link to="/mall/stores?kind=restaurant" className="text-sm text-primary hover:underline flex items-center gap-1" data-testid="mall-all-restaurants-link">{__t("Ver restaurantes")} <ChevronRight className="w-4 h-4" /></Link>
              </div>
              {restaurants.length === 0 ? <div className="rounded-2xl border border-dashed p-5 text-center text-sm text-muted-foreground">{__t("Aún no hay restaurantes. ¿Tienes uno? Créalo como tienda tipo Restaurante.")}</div>
                : <div className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1">{restaurants.map((s) => <StoreTile key={s.id} store={s} compact />)}</div>}
            </section>

            <PiupCommunitySections subscriptions={subscriptions} piupProducts={[]} piupGroups={[]} billing={billing} setBilling={setBilling} plansOpen={plansOpen} setPlansOpen={setPlansOpen} onOpenPiup={() => setTab("piup")} navigate={navigate} />

            {home?.featured?.length > 0 && (
              <section data-testid="mall-featured">
                <h2 className="text-base md:text-lg font-bold mb-3">{__t("Destacados")}</h2>
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">{home.featured.map((p) => <MallCard key={p.id} product={p} saved={favorites.has(p.id)} onToggleSave={toggleFavorite} />)}</div>
              </section>
            )}
          </>
        )}

        {tab === "mall" && !filtering && <ShelfSlot slot={2} />}
        {tab === "mall" && filtering && matchedStores.length > 0 && (
          <section data-testid="mall-matched-stores">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">{__t("Tiendas")}</p>
            <div className="flex gap-3 overflow-x-auto pb-2">{matchedStores.map((s) => <StoreTile key={s.id} store={s} compact />)}</div>
          </section>
        )}
        {tab === "mall" && searchQuery && piupOfficial.length > 0 && (
          <div className="space-y-2" data-testid="piup-official-results">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{__t("Productos oficiales PIUP · OVC")}</p>
            <div className="flex gap-2 overflow-x-auto pb-1">{piupOfficial.map((p) => <button key={p.id} onClick={() => navigate(p.url.replace("/marketplace/", "/mall/"))} className="shrink-0 w-44 text-left rounded-xl border border-orange-300/60 bg-orange-50/60 dark:bg-orange-950/20 p-3 hover:shadow"><span className="inline-flex items-center gap-1 rounded-full bg-orange-500 text-white px-1.5 py-0.5 text-[9px] font-bold uppercase"><BadgeCheck className="w-2.5 h-2.5" /> {__t("Oficial")}</span><p className="text-sm font-semibold mt-1.5 line-clamp-2">{p.title}</p><p className="text-xs text-primary font-bold">desde ${p.price}</p></button>)}</div>
          </div>
        )}

        {tab === "mall" && (
          <section data-testid="mall-listings">
            <h2 className="text-base md:text-lg font-bold mb-3">{filtering ? __t("Resultados") : __t("Publicaciones recientes")}</h2>
            {loading ? <BrunoLoader fullScreen={false} className="rounded-3xl min-h-[300px]" /> : products.length === 0 ? (
              <div className="text-center py-16">
                <Package className="w-16 h-16 text-muted-foreground mx-auto mb-4" />
                <h3 className="text-xl font-bold mb-2">{__t("No hay publicaciones")}</h3>
                <p className="text-muted-foreground mb-6">{searchQuery ? `${__t("Sin resultados para")} "${searchQuery}"` : __t("Sé el primero en publicar")}</p>
                {user && <Button onClick={() => setChooser(true)}><Plus className="w-4 h-4 mr-2" />{__t("Publicar")}</Button>}
              </div>
            ) : (
              <div className={viewMode === "grid" ? "grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4" : "grid grid-cols-1 sm:grid-cols-2 gap-4"}>
                {withShelves(products, (p) => <MallCard product={p} saved={favorites.has(p.id)} onToggleSave={toggleFavorite} size={viewMode === "grid" ? "grid" : "large"} />, { first: 8, every: 12, enabled: !filtering, slotClassName: "col-span-full min-w-0" })}
              </div>
            )}
          </section>
        )}
      </div>

      {user && tab === "mall" && (
        <Button onClick={() => setChooser(true)} className="fixed bottom-24 right-5 w-14 h-14 rounded-full shadow-lg bg-primary hover:bg-primary/90 z-40" size="icon" data-testid="mall-publish-fab" aria-label={__t("Crear")}><Plus className="w-6 h-6" /></Button>
      )}
      {user && <CreateChooserSheet open={chooser} onClose={closeChooser} token={token} />}
    </div>
  );
};

export default MallPage;
