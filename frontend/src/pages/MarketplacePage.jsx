import React, { useState, useEffect, useCallback } from "react";
import { OvcMark } from "@/components/brand/OvcAttribution";
import PiupProductCard from "@/components/piup/PiupProductCard";
import BrunoLoader from "@/components/bruno/BrunoLoader";
import { BrunoHeaderMark } from "@/components/bruno/BrunoLogo";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import axios from "axios";
import { 
  ArrowLeft,
  Search,
  Filter,
  Plus,
  ShoppingCart,
  Heart,
  MapPin,
  Tag,
  Package,
  Grid3X3,
  List,
  X,
  ChevronRight,
  ChevronDown,
  MessageCircle,
  Loader2,
  Star,
  Eye,
  Share2,
  Crown,
  Sparkles,
  Zap,
  BadgeCheck,
  Repeat,
  Timer
} from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";

const API = process.env.REACT_APP_BACKEND_URL + '/api';

// Category icons mapping
const CATEGORY_ICONS = {
  electronics: "💻",
  clothing: "👕",
  home: "🏠",
  services: "🔧",
  vehicles: "🚗",
  sports: "⚽",
  beauty: "💄",
  food: "🍔",
  art: "🎨",
  other: "📦"
};

// Product Card Component
const SUB_SHORT = { week: "sem", month: "mes", year: "año" };

const ProductOptionChips = ({ product }) => {
  const colors = product.colors || [];
  const sizes = product.sizes || [];
  if (!colors.length && !sizes.length) return null;
  const soldOut = (c, z) => {
    const v = (product.variants || []).find((x) => (x.color || null) === (c || null) && (x.size || null) === (z || null));
    return v && (v.active === false || (v.stock !== null && v.stock !== undefined && v.stock <= 0));
  };
  const colorDead = (c) => (sizes.length ? sizes.every((z) => soldOut(c, z)) : soldOut(c, null));
  const sizeDead = (z) => (colors.length ? colors.every((c) => soldOut(c, z)) : soldOut(null, z));
  return (
    <div className="mt-1.5 space-y-1" data-testid={`card-options-${product.id}`}>
      {colors.length > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          {colors.slice(0, 3).map((c) => <span key={c} className={`rounded-full border px-1.5 py-px text-[10px] leading-4 ${colorDead(c) ? "line-through opacity-50" : "text-foreground/80"}`}>{c}</span>)}
          {colors.length > 3 && <span className="text-[10px] text-muted-foreground">+{colors.length - 3}</span>}
        </div>
      )}
      {sizes.length > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          {sizes.slice(0, 4).map((z) => <span key={z} className={`rounded-md bg-muted px-1.5 py-px text-[10px] leading-4 font-medium ${sizeDead(z) ? "line-through opacity-50" : ""}`}>{z}</span>)}
          {sizes.length > 4 && <span className="text-[10px] text-muted-foreground">+{sizes.length - 4}</span>}
        </div>
      )}
    </div>
  );
};

const ProductCard = ({ product, onFavorite, isFavorited }) => {
  const navigate = useNavigate();
  
  return (
    <div 
      className="bg-card rounded-2xl overflow-hidden shadow-sm hover:shadow-lg transition-all cursor-pointer group"
      onClick={() => navigate(`/marketplace/${product.id}`)}
    >
      {/* Image */}
      <div className="aspect-square relative overflow-hidden bg-muted">
        {product.images?.[0] ? (
          <img 
            src={product.images[0]} 
            alt={product.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <Package className="w-12 h-12 text-muted-foreground" />
          </div>
        )}
        
        {/* Favorite button */}
        <button
          onClick={(e) => { e.stopPropagation(); onFavorite?.(product.id); }}
          className="absolute top-2 right-2 p-2 bg-white/80 backdrop-blur-sm rounded-full hover:bg-white transition-colors"
        >
          <Heart className={`w-4 h-4 ${isFavorited ? 'fill-red-500 text-red-500' : 'text-gray-600'}`} />
        </button>
        
        {/* Condition badge */}
        {product.condition !== "new" && (
          <div className="absolute top-2 left-2 px-2 py-1 bg-black/60 backdrop-blur-sm rounded-full text-white text-xs">
            {product.condition === "used" ? __t("Usado") : __t("Reacondicionado")}
          </div>
        )}
      </div>
      
      {/* Info */}
      <div className="p-3">
        <p className="font-bold text-lg text-primary">
          ${product.price?.toLocaleString()} <span className="text-xs text-muted-foreground">{product.currency}</span>
          {product.sale_type === "subscription" && <span className="ml-1.5 align-middle inline-flex items-center gap-0.5 rounded-full bg-primary/10 text-primary px-1.5 py-0.5 text-[10px] font-semibold" data-testid={`card-subscription-${product.id}`}><Repeat className="w-2.5 h-2.5" />/{SUB_SHORT[product.subscription_interval] || product.subscription_interval}</span>}
        </p>
        <h3 className="font-medium text-sm line-clamp-2 mt-1">{product.title}</h3>
        <ProductOptionChips product={product} />
        
        <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
          {product.location && (
            <span className="flex items-center gap-1">
              <MapPin className="w-3 h-3" />
              {product.location}
            </span>
          )}
          {product.delivery_mode === "prepared" && product.preparation_days && (
            <span className="flex items-center gap-1" data-testid={`card-prep-${product.id}`}>
              <Timer className="w-3 h-3" />
              {product.preparation_days} d.
            </span>
          )}
        </div>
        
        <div className="flex items-center justify-between mt-3 pt-2 border-t">
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <Eye className="w-3 h-3" />
              {product.views || 0}
            </span>
            <span className="flex items-center gap-1">
              <Heart className="w-3 h-3" />
              {product.favorites || 0}
            </span>
          </div>
          <span className="text-2xl">{CATEGORY_ICONS[product.category] || "📦"}</span>
        </div>
      </div>
    </div>
  );
};

// Filter Panel
const FilterPanel = ({ isOpen, onClose, filters, setFilters, categories }) => {
  if (!isOpen) return null;
  
  return (
    <div className="fixed inset-0 z-50 bg-black/50" onClick={onClose}>
      <div 
        className="absolute right-0 top-0 bottom-0 w-80 bg-card shadow-xl animate-in slide-in-from-right"
        onClick={e => e.stopPropagation()}
      >
        <div className="p-4 border-b flex items-center justify-between">
          <h2 className="font-bold">{__t("Filtros")}</h2>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="w-5 h-5" />
          </Button>
        </div>
        
        <div className="p-4 space-y-6 overflow-y-auto max-h-[calc(100vh-120px)]">
          {/* Category */}
          <div>
            <label className="text-sm font-medium mb-2 block">{__t("Categoría")}</label>
            <div className="grid grid-cols-2 gap-2">
              {categories.map(cat => (
                <button
                  key={cat.id}
                  onClick={() => setFilters({ ...filters, category: filters.category === cat.id ? null : cat.id })}
                  className={`p-2 rounded-lg text-sm flex items-center gap-2 transition-colors ${
                    filters.category === cat.id 
                      ? 'bg-primary text-white' 
                      : 'bg-muted hover:bg-muted/80'
                  }`}
                >
                  <span>{cat.icon}</span>
                  <span className="truncate">{cat.name}</span>
                </button>
              ))}
            </div>
          </div>
          
          {/* Price Range */}
          <div>
            <label className="text-sm font-medium mb-2 block">{__t("Precio")}</label>
            <div className="flex gap-2">
              <Input
                type="number"
                placeholder={__t("Mín")}
                value={filters.minPrice || ''}
                onChange={(e) => setFilters({ ...filters, minPrice: e.target.value })}
              />
              <Input
                type="number"
                placeholder={__t("Máx")}
                value={filters.maxPrice || ''}
                onChange={(e) => setFilters({ ...filters, maxPrice: e.target.value })}
              />
            </div>
          </div>
          
          {/* Condition */}
          <div>
            <label className="text-sm font-medium mb-2 block">{__t("Condición")}</label>
            <div className="flex gap-2">
              {[
                { id: "new", label: __t("Nuevo") },
                { id: "used", label: __t("Usado") },
                { id: "refurbished", label: __t("Reacondicionado") }
              ].map(cond => (
                <button
                  key={cond.id}
                  onClick={() => setFilters({ ...filters, condition: filters.condition === cond.id ? null : cond.id })}
                  className={`px-3 py-1.5 rounded-full text-sm transition-colors ${
                    filters.condition === cond.id 
                      ? 'bg-primary text-white' 
                      : 'bg-muted hover:bg-muted/80'
                  }`}
                >
                  {cond.label}
                </button>
              ))}
            </div>
          </div>
          
          {/* Sort */}
          <div>
            <label className="text-sm font-medium mb-2 block">{__t("Ordenar por")}</label>
            <select
              value={filters.sort || 'newest'}
              onChange={(e) => setFilters({ ...filters, sort: e.target.value })}
              className="w-full p-2 rounded-lg bg-muted border-0"
            >
              <option value="newest">{__t("Más recientes")}</option>
              <option value="price_asc">{__t("Precio: menor a mayor")}</option>
              <option value="price_desc">{__t("Precio: mayor a menor")}</option>
              <option value="popular">{__t("Más populares")}</option>
            </select>
          </div>
        </div>
        
        <div className="absolute bottom-0 left-0 right-0 p-4 border-t bg-card">
          <div className="flex gap-2">
            <Button 
              variant="outline" 
              className="flex-1"
              onClick={() => setFilters({})}
            >
              {__t("Limpiar")}
            </Button>
            <Button className="flex-1" onClick={onClose}>
              {__t("Aplicar")}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

// Main Marketplace Page

const PiupTab = ({ catalog, navigate }) => {
  const [cat, setCat] = useState("all");
  if (!catalog) return <BrunoLoader fullScreen={false} className="rounded-3xl min-h-[300px]" />;
  const items = catalog.products.filter((p) => cat === "all" || p.category === cat);
  return (
    <div className="space-y-4" data-testid="marketplace-piup-tab">
      <div className="rounded-2xl border border-orange-300/50 bg-gradient-to-br from-orange-50 to-amber-50 dark:from-orange-950/20 dark:to-amber-950/10 p-4 flex items-start gap-3">
        <OvcMark size={40} />
        <div className="flex-1 text-sm">
          <p className="font-bold flex items-center gap-2">{__t("PIUP")} <span className="inline-flex items-center gap-1 rounded-full bg-orange-500 text-white px-2 py-0.5 text-[10px] font-bold uppercase"><BadgeCheck className="w-3 h-3" /> {__t("Oficial OVC")}</span></p>
          <p className="text-xs text-muted-foreground mt-0.5">{__t("Productos NFC fabricados y enviados por Octopus Vision Company. Catálogo, inventario y pedidos gestionados por OVC, separados de los productos de usuarios.")}</p>
        </div>
        <Button size="sm" variant="outline" className="rounded-full shrink-0" onClick={() => navigate("/marketplace/piup")} data-testid="piup-open-section">{__t("Ver sección")}</Button>
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {[{ id: "all", label: __t("Todos") }, ...(catalog.categories || [])].map((c) => (
          <button key={c.id} onClick={() => setCat(c.id)} className={`px-4 h-8 rounded-full text-xs font-semibold whitespace-nowrap ${cat === c.id ? "bg-orange-500 text-white" : "bg-muted"}`} data-testid={`mkt-piup-cat-${c.id}`}>{c.label}</button>
        ))}
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3" data-testid="mkt-piup-grid">
        {items.map((p) => <PiupProductCard key={p.id} product={p} onOpen={() => navigate(`/marketplace/piup?product=${p.id}`)} />)}
      </div>
    </div>
  );
};

const MarketplacePage = () => {
  const navigate = useNavigate();
  const { user, token } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState(searchParams.get('q') || '');
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState({
    category: searchParams.get('category') || null,
    sort: 'newest'
  });
  const [cartCount, setCartCount] = useState(0);
  const [favorites, setFavorites] = useState(new Set());
  const [viewMode, setViewMode] = useState('grid');
  const [piupProducts, setPiupProducts] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [piupGroups, setPiupGroups] = useState([]);
  const [billing, setBilling] = useState("monthly");
  const [plansOpen, setPlansOpen] = useState(false);
  const [showPiupSection, setShowPiupSection] = useState(true);
  const tab = searchParams.get('tab') === 'piup' ? 'piup' : 'community';
  const setTab = (t) => { const next = new URLSearchParams(searchParams); if (t === 'piup') next.set('tab', 'piup'); else next.delete('tab'); setSearchParams(next); };
  const [piupOfficial, setPiupOfficial] = useState([]);
  const [piupCatalog, setPiupCatalog] = useState(null);

  useEffect(() => {
    if (tab !== 'piup' || piupCatalog) return;
    axios.get(`${API}/piup/catalog`).then((r) => setPiupCatalog(r.data)).catch(() => setPiupCatalog({ products: [], categories: [] }));
  }, [tab, piupCatalog]);

  // Fetch PIUP store products (featured)
  useEffect(() => {
    const fetchPiupProducts = async () => {
      try {
        const response = await axios.get(`${API}/store/products`);
        // Get first 6 featured products
        setPiupProducts(response.data);
        
        const plansRes = await axios.get(`${API}/store/plans`);
        setSubscriptions(plansRes.data || []);
        const sizesRes = await axios.get(`${API}/store/sizes`);
        setPiupGroups(sizesRes.data?.groups || []);
      } catch (error) {
        // error handled
      }
    };
    fetchPiupProducts();
  }, []);

  // Fetch categories
  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const response = await axios.get(`${API}/marketplace/categories`);
        setCategories(response.data);
      } catch (error) {
        // error handled
      }
    };
    fetchCategories();
  }, []);

  // Fetch products
  const fetchProducts = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (filters.category) params.append('category', filters.category);
      if (filters.minPrice) params.append('min_price', filters.minPrice);
      if (filters.maxPrice) params.append('max_price', filters.maxPrice);
      if (filters.condition) params.append('condition', filters.condition);
      if (filters.sort) params.append('sort', filters.sort);
      
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const response = await axios.get(`${API}/marketplace/products?${params.toString()}`, { headers });
      setProducts(response.data.products || []);
      setPiupOfficial(response.data.piup_official || []);
    } catch (error) {
      // error handled
    } finally {
      setLoading(false);
    }
  }, [searchQuery, filters, token]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  // Fetch cart count
  useEffect(() => {
    if (!token) return;
    const fetchCart = async () => {
      try {
        const response = await axios.get(`${API}/marketplace/cart`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        setCartCount(response.data.items?.length || 0);
      } catch (error) {
        // error handled
      }
    };
    fetchCart();
  }, [token]);

  // Handle favorite toggle
  const handleFavorite = async (productId) => {
    if (!token) {
      navigate('/login');
      return;
    }
    
    try {
      await axios.post(`${API}/marketplace/products/${productId}/favorite`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      setFavorites(prev => {
        const newFavs = new Set(prev);
        if (newFavs.has(productId)) {
          newFavs.delete(productId);
        } else {
          newFavs.add(productId);
        }
        return newFavs;
      });
    } catch (error) {
      // error handled
    }
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="sticky top-0 z-30 bg-background/95 backdrop-blur border-b">
        <div className="max-w-6xl mx-auto px-4 py-3">
          <div className="flex items-center gap-3">
            <Link to="/feed">
              <Button variant="ghost" size="icon" className="rounded-full">
                <ArrowLeft className="w-5 h-5" />
              </Button>
            </Link>
            <h1 className="text-xl font-bold flex-1 min-w-0 truncate flex items-center gap-2"><BrunoHeaderMark />{__t("Marketplace")}</h1>
            
            {user && (
              <>
                <Link to="/marketplace/my-products" className="shrink-0">
                  <Button variant="ghost" size="sm" className="whitespace-nowrap px-2">{__t("Mis productos")}</Button>
                </Link>
                <Link to="/marketplace/cart">
                  <Button variant="ghost" size="icon" className="relative">
                    <ShoppingCart className="w-5 h-5" />
                    {cartCount > 0 && (
                      <span className="absolute -top-1 -right-1 w-5 h-5 bg-primary text-white text-xs rounded-full flex items-center justify-center">
                        {cartCount}
                      </span>
                    )}
                  </Button>
                </Link>
              </>
            )}
          </div>
          
          {/* Search */}
          <div className="flex gap-2 mt-3">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder={__t("Buscar productos...")}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>
            <Button variant="outline" size="icon" onClick={() => setShowFilters(true)}>
              <Filter className="w-4 h-4" />
            </Button>
            <Button variant="outline" size="icon" onClick={() => setViewMode(viewMode === 'grid' ? 'list' : 'grid')}>
              {viewMode === 'grid' ? <List className="w-4 h-4" /> : <Grid3X3 className="w-4 h-4" />}
            </Button>
          </div>
        </div>
        
        {/* Comunidad / PIUP */}
        <div className="px-4 pt-2 flex gap-1 p-1 mx-4 mt-1 rounded-full bg-muted w-fit" data-testid="marketplace-tabs">
          <button onClick={() => setTab('community')} className={`px-4 h-8 rounded-full text-xs font-semibold transition-colors ${tab === 'community' ? 'bg-background shadow text-foreground' : 'text-muted-foreground'}`} data-testid="marketplace-tab-community">{__t("Comunidad")}</button>
          <button onClick={() => setTab('piup')} className={`px-4 h-8 rounded-full text-xs font-semibold transition-colors flex items-center gap-1.5 ${tab === 'piup' ? 'bg-orange-500 text-white shadow' : 'text-muted-foreground'}`} data-testid="marketplace-tab-piup"><BadgeCheck className="w-3.5 h-3.5" /> {__t("PIUP · Oficial OVC")}</button>
        </div>

        {/* Categories horizontal scroll */}
        {tab === 'community' && <div className="overflow-x-auto px-4 py-2 border-t mt-2">
          <div className="flex gap-2 min-w-max">
            <button
              onClick={() => setFilters({ ...filters, category: null })}
              className={`px-4 py-2 rounded-full text-sm font-medium transition-colors whitespace-nowrap ${
                !filters.category ? 'bg-primary text-white' : 'bg-muted hover:bg-muted/80'
              }`}
            >
              {__t("Todos")}
            </button>
            {categories.map(cat => (
              <button
                key={cat.id}
                onClick={() => setFilters({ ...filters, category: cat.id })}
                className={`px-4 py-2 rounded-full text-sm font-medium transition-colors whitespace-nowrap flex items-center gap-1 ${
                  filters.category === cat.id ? 'bg-primary text-white' : 'bg-muted hover:bg-muted/80'
                }`}
              >
                <span>{cat.icon}</span>
                {cat.name}
              </button>
            ))}
          </div>
        </div>}
      </div>

      {/* Filter Panel */}
      <FilterPanel 
        isOpen={showFilters}
        onClose={() => setShowFilters(false)}
        filters={filters}
        setFilters={setFilters}
        categories={categories}
      />

      {/* Content */}
      <div className="max-w-6xl mx-auto px-4 py-6 space-y-8">

        {tab === 'piup' && <PiupTab catalog={piupCatalog} navigate={navigate} />}

        {/* Resultados oficiales PIUP marcados dentro de la búsqueda general */}
        {tab === 'community' && searchQuery && piupOfficial.length > 0 && (
          <div className="space-y-2" data-testid="piup-official-results">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{__t("Productos oficiales PIUP · OVC")}</p>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {piupOfficial.map((p) => (
                <button key={p.id} onClick={() => navigate(p.url)} className="shrink-0 w-44 text-left rounded-xl border border-orange-300/60 bg-orange-50/60 dark:bg-orange-950/20 p-3 hover:shadow transition-shadow" data-testid={`piup-official-${p.id}`}>
                  <span className="inline-flex items-center gap-1 rounded-full bg-orange-500 text-white px-1.5 py-0.5 text-[9px] font-bold uppercase"><BadgeCheck className="w-2.5 h-2.5" /> {__t("Oficial PIUP")}</span>
                  <p className="text-sm font-semibold mt-1.5 line-clamp-2">{p.title}</p>
                  <p className="text-xs text-primary font-bold">desde ${p.price}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* PIUP Featured Section (planes BRUNO) */}
        {tab === 'community' && showPiupSection && !searchQuery && !filters.category && (
          <div className="space-y-6">
            {/* Subscriptions — minimizadas como la sección PIUP: una fila compacta que se despliega */}
            <div data-testid="plans-section">
              <button onClick={() => setPlansOpen((v) => !v)} aria-expanded={plansOpen} className="w-full rounded-2xl border border-yellow-400/40 bg-gradient-to-r from-yellow-50 to-amber-50/60 dark:from-yellow-950/20 dark:to-amber-950/10 p-4 flex items-center gap-3 text-left hover:shadow-md transition-shadow" data-testid="plans-section-toggle">
                <span className="w-9 h-9 rounded-full bg-yellow-500/15 grid place-items-center shrink-0"><Crown className="w-5 h-5 text-yellow-500" /></span>
                <div className="flex-1 min-w-0">
                  <p className="font-bold">{__t("Suscripciones BRUNO")}</p>
                  <p className="text-xs text-muted-foreground truncate" data-testid="plans-section-summary">
                    {subscriptions.length ? subscriptions.map((b) => `${b.icon} ${b.brand} desde $${Math.min(...b.plans.map((p) => p.monthly)).toLocaleString("en-US")}/mes`).join(" · ") : "Planes mensuales y anuales para tu BRUNO"}
                  </p>
                </div>
                <ChevronDown className={`w-5 h-5 text-muted-foreground shrink-0 transition-transform ${plansOpen ? "rotate-180" : ""}`} />
              </button>
              {plansOpen && (
              <div className="mt-4" data-testid="plans-section-body">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-1 p-1 rounded-full bg-muted w-fit" data-testid="billing-toggle">
                  {[{ id: "monthly", label: __t("Mensual") }, { id: "yearly", label: __t("Anual · 2 meses gratis") }].map((b) => (
                    <button key={b.id} onClick={() => setBilling(b.id)} className={`px-4 h-8 rounded-full text-xs font-semibold transition-colors ${billing === b.id ? "bg-primary text-white" : "text-muted-foreground"}`} data-testid={`billing-${b.id}`}>{b.label}</button>
                  ))}
                </div>
                <Link to="/store" className="text-sm text-primary hover:underline flex items-center gap-1" data-testid="plans-store-link">
                  {__t("Ver tienda")} <ChevronRight className="w-4 h-4" />
                </Link>
              </div>
              <div className="space-y-6">
                {subscriptions.map((brand) => (
                  <div key={brand.brand_id} data-testid={`plans-${brand.brand_id}`}>
                    <div className="flex items-center gap-2 mb-3">
                      <span className="text-xl">{brand.icon}</span>
                      <h3 className="font-bold" style={{ color: brand.color }}>{brand.brand}</h3>
                      <span className="text-xs text-muted-foreground">· {brand.tagline}</span>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      {brand.plans.map((sub) => (
                        <div key={sub.id} className={`relative p-4 rounded-2xl border-2 transition-all hover:shadow-lg cursor-pointer ${sub.popular ? "bg-primary/5" : "border-border"}`} style={sub.popular ? { borderColor: brand.color } : undefined} onClick={() => navigate("/store")} data-testid={`plan-${sub.id}`}>
                        {sub.popular && <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 text-white text-[10px] font-bold rounded-full" style={{ background: brand.color }}>{__t("POPULAR")}</div>}
                        <h4 className="font-bold">{sub.name}</h4>
                        <div className="text-2xl font-bold mt-1" style={{ color: brand.color }} data-testid={`plan-price-${sub.id}`}>
                          ${(billing === "monthly" ? sub.monthly : sub.yearly).toLocaleString("en-US")}<span className="text-xs text-muted-foreground font-medium">/{billing === "monthly" ? "mes" : "año"}</span>
                        </div>
                        {billing === "yearly" && <p className="text-[10px] text-muted-foreground">≈ ${Math.round(sub.yearly / 12)}/mes</p>}
                        <p className="text-xs text-muted-foreground mt-2 flex items-start gap-1.5"><Zap className="w-3 h-3 text-primary mt-0.5 shrink-0" />{sub.summary}</p>
                      </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              </div>
              )}
            </div>

            {/* Acceso a la sección PIUP oficial */}
            <button onClick={() => setTab('piup')} className="w-full rounded-2xl border border-orange-300/60 bg-gradient-to-r from-orange-50 to-amber-50 dark:from-orange-950/30 dark:to-amber-950/10 p-4 flex items-center gap-3 text-left hover:shadow-md transition-shadow" data-testid="piup-section-cta">
              <OvcMark size={36} />
              <div className="flex-1 min-w-0">
                <p className="font-bold flex items-center gap-2">{__t("PIUP")} <span className="inline-flex items-center gap-1 rounded-full bg-orange-500 text-white px-2 py-0.5 text-[10px] font-bold uppercase"><BadgeCheck className="w-3 h-3" /> {__t("Oficial OVC")}</span></p>
                <p className="text-xs text-muted-foreground">{__t("Tags y tarjetas NFC de Octopus Vision Company · sección exclusiva, separada de las tiendas de la comunidad")}</p>
              </div>
              <ChevronRight className="w-5 h-5 text-muted-foreground shrink-0" />
            </button>

            {/* PIUP Products */}
            {false && piupProducts.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-bold flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-orange-500" />
                    {__t("Productos PIUP Oficiales")}
                  </h2>
                  <Link to="/store" className="text-sm text-primary hover:underline flex items-center gap-1">
                    {__t("Ver todos")} <ChevronRight className="w-4 h-4" />
                  </Link>
                </div>
                <p className="text-xs text-muted-foreground mb-3">{__t("Medidas:")} <b>C</b> círculo · <b>U</b> cuadrado · <b>R</b> rectángulo — 1 = 1x1 · 2 = 3x3 · 3 = 5x5 · 4 = 7x7 · 5 = 3x5 · 6 = 4x7 · 7 = tarjeta ID</p>
                <div className="space-y-5">
                  {piupGroups.map((g) => {
                    const items = piupProducts.filter((p) => p.group === g.id);
                    if (!items.length) return null;
                    return (
                      <div key={g.id} data-testid={`piup-group-${g.id}`}>
                        <h3 className="font-semibold text-sm mb-2 flex items-center gap-1.5"><span>{g.icon}</span>{g.name}<span className="text-xs text-muted-foreground font-normal">· {items.length} productos</span></h3>
                        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                          {items.map((product) => (
                            <div key={product.id} className="bg-gradient-to-br from-orange-50 to-orange-100 dark:from-orange-950/30 dark:to-orange-900/20 rounded-xl p-3 cursor-pointer hover:shadow-lg transition-all border border-orange-200 dark:border-orange-800 flex flex-col" onClick={() => navigate("/store")} data-testid={`piup-product-${product.id}`}>
                              <p className="font-semibold text-sm leading-snug line-clamp-2">{product.name.replace(/^PIUP /, "")}</p>
                              <p className="text-[11px] text-muted-foreground mt-1 line-clamp-3 flex-1">{product.description}</p>
                              <div className="flex flex-wrap gap-1 mt-2" data-testid={`piup-sizes-${product.id}`}>
                                {product.sizes.map((c) => <span key={c} className="px-1.5 h-5 rounded-md bg-white/70 dark:bg-black/30 text-[10px] font-bold tabular-nums border border-orange-300/60">{c}</span>)}
                              </div>
                              <div className="flex items-center justify-between mt-2">
                                <span className="text-primary font-bold text-sm">desde ${product.price}</span>
                                <span className="text-[10px] bg-orange-500 text-white px-2 py-0.5 rounded-full">{product.options_count} {product.options_count === 1 ? "opción" : "opciones"}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Divider */}
            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t"></div>
              </div>
              <div className="relative flex justify-center">
                <span className="bg-background px-4 text-sm text-muted-foreground">
                  {__t("Productos de la comunidad")}
                </span>
              </div>
            </div>
          </div>
        )}
        
        {/* User Products */}
        {tab === 'piup' ? null : loading ? (
          <BrunoLoader fullScreen={false} className="rounded-3xl min-h-[380px]" />
        ) : products.length === 0 ? (
          <div className="text-center py-20">
            <Package className="w-16 h-16 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-xl font-bold mb-2">{__t("No hay productos")}</h3>
            <p className="text-muted-foreground mb-6">
              {searchQuery ? `No se encontraron resultados para "${searchQuery}"` : "Sé el primero en publicar"}
            </p>
            {user && (
              <Link to="/marketplace/new">
                <Button>
                  <Plus className="w-4 h-4 mr-2" />
                  {__t("Publicar producto")}
                </Button>
              </Link>
            )}
          </div>
        ) : (
          <div className={viewMode === 'grid' 
            ? "grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4"
            : "space-y-4"
          }>
            {products.map(product => (
              <ProductCard 
                key={product.id}
                product={product}
                onFavorite={handleFavorite}
                isFavorited={favorites.has(product.id)}
              />
            ))}
          </div>
        )}
      </div>

      {/* FAB - Create Product */}
      {user && (
        <Link to="/marketplace/new">
          <Button 
            className="fixed bottom-6 right-6 w-14 h-14 rounded-full shadow-lg bg-primary hover:bg-primary/90"
            size="icon"
          >
            <Plus className="w-6 h-6" />
          </Button>
        </Link>
      )}
    </div>
  );
};

export default MarketplacePage;
