import React, { useState, useEffect, useRef } from "react";
import BrunoLoader from "@/components/bruno/BrunoLoader";
import { ListenButton } from "@/components/tts/ListenButton";
import { Link, useParams, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useBrunoCheckout } from "@/hooks/useBrunoCheckout";
import { QuoteCard } from "@/components/money/QuoteCard";
import { Button } from "@/components/ui/button";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { detailMsg } from "@/hooks/useBrunoCheckout";
import axios from "axios";
import {
  ArrowLeft,
  Heart,
  Share2,
  MapPin,
  MessageCircle,
  ShoppingCart,
  User,
  Star,
  Package,
  Truck,
  ChevronLeft,
  ChevronRight,
  Shield,
  Clock,
  Loader2,
  Eye,
  Plus,
  Minus,
  Zap,
  CheckCircle2,
  Pencil,
  Pause,
  Play,
  Trash2,
  Receipt,
  Repeat,
  Timer
} from "lucide-react";

const SUB_LABEL = { week: "semana", month: "mes", year: "año" };
const CATEGORY_LABELS = { electronics: "Electrónica", clothing: "Ropa y Accesorios", home: "Hogar y Jardín", services: "Servicios", vehicles: "Vehículos", sports: "Deportes", beauty: "Belleza y Salud", food: "Alimentos", art: "Arte y Colecciones", other: "Otros" };
import { t as __t } from "@/contexts/LanguageContext";
import { Store, CreditCard, Clock3, KeyRound, Wrench, UtensilsCrossed } from "lucide-react";
import { CommentThread } from "@/components/community/CommentThread";
import { PERIOD_LABEL, shareLink } from "@/components/mall/mallCatalog";
import { ConfirmedBadge } from "@/components/mall/ConfirmedBadge";
import { shareContent } from "@/lib/share";

import { StockBadge, VerifiedDeliveryNote } from "@/components/mall/VerifiedDelivery";
const API = process.env.REACT_APP_BACKEND_URL + '/api';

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

const ProductDetailPage = () => {
  const { productId } = useParams();
  const navigate = useNavigate();
  const { user, token } = useAuth();
  const checkout = useBrunoCheckout();
  
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [isFavorited, setIsFavorited] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [addingToCart, setAddingToCart] = useState(false);
  const [dealLoading, setDealLoading] = useState(false);
  const [dealOrderResult, setDealOrderResult] = useState(null);
  const [color, setColor] = useState(null);
  const [size, setSize] = useState(null);
  const [variantId, setVariantId] = useState(null);
  const [contacting, setContacting] = useState(false);
  const [octoB, setOctoB] = useState(0);
  const [ownerBusy, setOwnerBusy] = useState(false);

  useEffect(() => {
    const fetchProduct = async () => {
      try {
        const headers = token ? { Authorization: `Bearer ${token}` } : {};
        const response = await axios.get(`${API}/marketplace/products/${productId}`, { headers });
        setProduct(response.data);
        setIsFavorited(response.data.is_favorited || false);
      } catch (error) {
        // error handled
        navigate('/mall');
      } finally {
        setLoading(false);
      }
    };
    
    fetchProduct();
  }, [productId, token, navigate]);

  const handleFavorite = async () => {
    if (!token) {
      navigate('/login');
      return;
    }
    
    try {
      await axios.post(`${API}/marketplace/products/${productId}/favorite`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setIsFavorited(!isFavorited);
    } catch (error) {
      // error handled
    }
  };

  const handleAddToCart = async () => {
    if (!token) {
      navigate('/login');
      return;
    }
    
    if (!ensureVariant()) return;
    setAddingToCart(true);
    try {
      await axios.post(`${API}/marketplace/cart/add`, {
        product_id: productId,
        quantity,
        variant_id: variantId
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      brunoToast.success(__t("Agregado al carrito"), { action: { label: 'Ver carrito', onClick: () => navigate('/mall/cart') } });
    } catch (error) {
      brunoToast.error(detailMsg(error) || 'Error al agregar al carrito');
    } finally {
      setAddingToCart(false);
    }
  };

  const hasVariants = (product?.variants || []).some(v => v.active !== false);
  const selectedVariant = hasVariants ? (product.variants || []).find(v => v.id === variantId) : null;
  const ensureVariant = () => {
    if (hasVariants && !variantId) {
      brunoToast.error(product.colors?.length && product.sizes?.length ? __t("Elige color y talla") : __t("Elige una opción"));
      return false;
    }
    return true;
  };
  const pickVariant = (c, z) => {
    const v = (product.variants || []).find(x => x.active !== false && (x.color || null) === (c || null) && (x.size || null) === (z || null));
    setVariantId(v ? v.id : null);
  };
  const variantFor = (c, z) => (product.variants || []).find(x => (x.color || null) === (c || null) && (x.size || null) === (z || null));
  const optionSoldOut = (c, z) => {
    const v = variantFor(c, z);
    return !v || v.active === false || (v.stock !== null && v.stock !== undefined && v.stock <= 0);
  };
  const availableStock = selectedVariant && selectedVariant.stock != null ? selectedVariant.stock : product?.stock;
  useEffect(() => {
    if (availableStock != null && availableStock > 0 && quantity > availableStock) setQuantity(availableStock);
  }, [availableStock, quantity]);
  const unitPrice = selectedVariant && selectedVariant.price != null ? selectedVariant.price : product?.price;
  const isSubscription = product?.sale_type === "subscription";

  const handleBuy = () => {
    if (!token) {
      navigate('/login');
      return;
    }
    if (!ensureVariant()) return;
    checkout.getQuote({ kind: "marketplace", ref_id: product.id, quantity, option: variantId || null, octo_b: octoB });
  };
  // llega desde «Comprar ahora» del B-Mall 3D (?buy=1): abre el mismo pago de esta ficha; si tiene color/talla, primero se elige
  const autoBuyRef = useRef(false);
  const routeLoc = useLocation();
  useEffect(() => {
    if (autoBuyRef.current || !product || loading) return;
    const q = new URLSearchParams(routeLoc.search);
    if (q.get("buy") !== "1") return;
    autoBuyRef.current = true;
    q.delete("buy"); navigate(routeLoc.pathname + (q.toString() ? `?${q}` : ""), { replace: true });
    if (product.is_owner) return;
    if (hasVariants && !variantId) {
      brunoToast.info(product.colors?.length && product.sizes?.length ? __t("Elige color y talla") : __t("Elige una opción"));
      setTimeout(() => document.querySelector('[data-testid="product-options"]')?.scrollIntoView({ behavior: "smooth", block: "center" }), 250);
      return;
    }
    const dishOff = product.listing_type === "dish" && (product.available_today === false || product.store?.is_open === false);
    const direct = !product.deal_enabled && Number(product.price) > 0 && product.status === "active" && !(availableStock != null && availableStock <= 0) && !dishOff;
    if (direct) { handleBuy(); return; }
    // otros casos (trato DEAL, gratis, agotado, plato no disponible): se muestra la zona de compra para que la persona decida
    setTimeout(() => document.querySelector('[data-testid="deal-purchase-btn"],[data-testid="product-buy-btn"],[data-testid="contact-seller-btn"]')?.scrollIntoView({ behavior: "smooth", block: "center" }), 250);
  }, [product, loading]); // eslint-disable-line react-hooks/exhaustive-deps
  const applyOctoB = (n) => {
    setOctoB(n);
    checkout.getQuote({ kind: "marketplace", ref_id: product.id, quantity, option: variantId || null, octo_b: n });
  };

  const ownerAction = async (fn, okMsg) => {
    setOwnerBusy(true);
    try {
      await fn();
      if (okMsg) brunoToast.success(okMsg);
    } catch (error) {
      brunoToast.error(detailMsg(error) || 'No se pudo completar la acción');
    } finally {
      setOwnerBusy(false);
    }
  };
  const toggleStatus = () => ownerAction(async () => {
    const status = product.status === 'paused' ? 'active' : 'paused';
    await axios.put(`${API}/marketplace/products/${productId}`, { status }, { headers: { Authorization: `Bearer ${token}` } });
    setProduct(p => ({ ...p, status }));
  }, product.status === 'paused' ? __t("Publicación reactivada") : __t("Publicación pausada"));
  const deleteProduct = () => {
    if (!window.confirm(__t("¿Eliminar esta publicación? Esta acción no se puede deshacer."))) return;
    ownerAction(async () => {
      await axios.delete(`${API}/marketplace/products/${productId}`, { headers: { Authorization: `Bearer ${token}` } });
      navigate('/mall/my-products');
    }, 'Publicación eliminada');
  };

  const handleContactSeller = async () => {
    if (!token) {
      navigate('/login');
      return;
    }
    setContacting(true);
    try {
      const r = await axios.post(`${API}/marketplace/products/${productId}/contact`, {}, { headers: { Authorization: `Bearer ${token}` } });
      navigate(`/chat/${r.data.chat_id}`);
    } catch (error) {
      brunoToast.error(detailMsg(error) || 'No se pudo abrir el chat con el vendedor');
    } finally {
      setContacting(false);
    }
  };

  const handleDealPurchase = async () => {
    if (!token) {
      navigate('/login');
      return;
    }
    setDealLoading(true);
    try {
      const isService = product.category === "services";
      const response = await axios.post(`${API}/deal/send-order`, {
        product_id: product.id,
        product_name: product.title,
        product_type: isService ? "service" : "product",
        price: product.price,
        currency: product.currency || "USD",
        quantity,
        partner_id: product.deal_partner_id || null,
        referral_code: product.deal_referral_code || null,
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setDealOrderResult(response.data);
    } catch (error) {
      brunoToast.error(detailMsg(error) || "Error al procesar la orden");
    } finally {
      setDealLoading(false);
    }
  };

  const rewardShare = async () => {
    if (!token || product.is_owner) return;
    try {
      const r = await axios.post(`${API}/octo/share/product/${productId}`, {}, { headers: { Authorization: `Bearer ${token}` } });
      if (r.data?.credited > 0) brunoToast.success(`+${r.data.credited} Octo Plata por compartir`);
    } catch { /* la recompensa es opcional */ }
  };
  const handleShare = async () => {
    const r = await shareContent({ title: product.title, text: product.description, url: shareLink(product), kind: "product" });
    if (r !== "cancelled") rewardShare();
  };

  if (loading) {
    return (
      <BrunoLoader />
    );
  }

  if (!product) return null;

  const images = product.images?.length > 0 ? product.images : [null];
  const dishBlocked = product.listing_type === "dish" && (product.available_today === false || product.store?.is_open === false);

  return (
    <div className="min-h-screen bg-background pb-24">
      {/* Header */}
      <div className="sticky top-0 z-30 bg-background/95 backdrop-blur border-b">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div className="flex gap-2">
            <Button variant="ghost" size="icon" onClick={handleShare} data-testid="product-share-btn">
              <Share2 className="w-5 h-5" />
            </Button>
            <Button variant="ghost" size="icon" onClick={handleFavorite}>
              <Heart className={`w-5 h-5 ${isFavorited ? 'fill-red-500 text-red-500' : ''}`} />
            </Button>
          </div>
        </div>
      </div>

      {/* Image Gallery */}
      <div className="relative aspect-square max-h-[60vh] w-full max-w-4xl mx-auto bg-muted overflow-hidden md:rounded-b-2xl">
        {images[currentImageIndex] ? (
          <img
            src={images[currentImageIndex]}
            alt={product.title}
            className="w-full h-full object-contain"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <Package className="w-24 h-24 text-muted-foreground" />
          </div>
        )}
        
        {/* Image navigation */}
        {images.length > 1 && (
          <>
            <button
              onClick={() => setCurrentImageIndex(i => (i > 0 ? i - 1 : images.length - 1))}
              className="absolute left-2 top-1/2 -translate-y-1/2 p-2 bg-black/30 rounded-full text-white"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
            <button
              onClick={() => setCurrentImageIndex(i => (i < images.length - 1 ? i + 1 : 0))}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-2 bg-black/30 rounded-full text-white"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
            
            {/* Dots */}
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-2">
              {images.map((_, idx) => (
                <button
                  key={`_-${idx}`}
                  onClick={() => setCurrentImageIndex(idx)}
                  className={`w-2 h-2 rounded-full transition-colors ${
                    idx === currentImageIndex ? 'bg-white' : 'bg-white/50'
                  }`}
                />
              ))}
            </div>
          </>
        )}
        
        {/* Condition badge */}
        {product.condition !== "new" && (
          <div className="absolute top-4 left-4 px-3 py-1 bg-black/60 backdrop-blur-sm rounded-full text-white text-sm">
            {product.condition === "used" ? __t("Usado") : __t("Reacondicionado")}
          </div>
        )}
      </div>

      {/* Product Info */}
      <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">
        {/* Price and Title */}
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-3xl font-bold text-primary" data-testid="product-price">
              ${Number(unitPrice || 0).toLocaleString()}
            </span>
            <span className="text-muted-foreground">{product.currency}</span>
            {isSubscription && <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-primary/10 text-primary px-2.5 py-1 text-xs font-semibold" data-testid="product-subscription-badge"><Repeat className="w-3 h-3" /> / {SUB_LABEL[product.subscription_interval] || product.subscription_interval}</span>}
          </div>
          {product.is_owner && (
            <div className="mt-2 inline-flex items-center gap-2 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-400 px-3 py-1 text-xs font-semibold" data-testid="product-owner-badge">
              <CheckCircle2 className="w-3.5 h-3.5" /> {__t("Esta publicación es tuya")}{product.status === 'paused' ? ' · pausada' : ''}{product.status === 'sold' ? ' · vendida' : ''}
            </div>
          )}
          <h1 className="text-xl font-semibold">{product.title}</h1>
          <div className="flex flex-wrap items-center gap-2 mt-2">
            {product.stock_status && <StockBadge status={product.stock_status} testid="product-stock-status" />}
            <VerifiedDeliveryNote listingType={product.listing_type} />
          </div>
          {["service", "rental"].includes(product.listing_type) && <p className="mt-2 text-[11px] text-amber-700 dark:text-amber-300 rounded-lg bg-amber-500/10 px-2.5 py-1.5" data-testid="service-rental-warning">{__t("Servicios y arriendos: acuerda fechas y condiciones por chat antes de pagar. BRUNO no retiene este pago como entrega verificada.")}</p>}
          
          {/* Stats */}
          <div className="flex items-center gap-4 mt-3 text-sm text-muted-foreground">
            <span className="flex items-center gap-1">
              <Eye className="w-4 h-4" />
              {product.views || 0} vistas
            </span>
            <span className="flex items-center gap-1">
              <Heart className="w-4 h-4" />
              {product.favorites || 0} favoritos
            </span>
            <span className="flex items-center gap-1">
              {CATEGORY_ICONS[product.category] || "📦"}
              {CATEGORY_LABELS[product.category] || product.category}
            </span>
          </div>
        </div>

        {/* Location */}
        {product.location && (
          <div className="flex items-center gap-2 text-muted-foreground">
            <MapPin className="w-4 h-4" />
            <span>{product.location}</span>
          </div>
        )}

        {/* MALL · tienda, tipo y tarjeta */}
        <div className="space-y-3" data-testid="mall-listing-info">
          {product.store && (
            <button onClick={() => navigate(`/mall/store/${product.store.id}`)} className="w-full flex items-center gap-3 p-3 rounded-xl border hover:bg-muted/50 text-left" data-testid="product-store-link">
              <div className="w-10 h-10 rounded-full bg-muted overflow-hidden grid place-items-center shrink-0">{product.store.logo_url ? <img src={product.store.logo_url} alt="" className="w-full h-full object-cover" /> : product.store.kind === "restaurant" ? <UtensilsCrossed className="w-5 h-5 text-primary" /> : <Store className="w-5 h-5 text-primary" />}</div>
              <div className="flex-1 min-w-0"><p className="font-semibold text-sm flex items-center gap-1.5 min-w-0"><span className="truncate min-w-0">{product.store.name}</span><ConfirmedBadge store={product.store} size="icon" /></p><p className="text-xs text-muted-foreground truncate">@{product.store.handle || product.store.slug} · {product.store.kind === "restaurant" ? `${__t("Restaurante")}${product.store.cuisine ? ` · ${product.store.cuisine}` : ""}${product.store.is_open === true ? " · ABIERTO" : product.store.is_open === false ? " · CERRADO" : ""}` : product.store.kind_label || __t("Tienda del MALL")}</p></div>
              <ChevronRight className="w-4 h-4 text-muted-foreground" />
            </button>
          )}
          {product.store && (
            <button type="button" onClick={() => navigate(`/mall?view=3d&store=${encodeURIComponent(product.store.id)}&enter=1`)} className="w-full h-10 rounded-xl border border-[#FF7000]/50 text-[#FF7000] text-sm font-semibold hover:bg-orange-50 dark:hover:bg-orange-950/20" data-testid="product-open-3d">{__t("Ver esta tienda en B-Mall 3D")}</button>
          )}
          {product.listing_type === "service" && (
            <div className="p-4 rounded-xl bg-muted/50 space-y-1.5 text-sm" data-testid="service-info">
              <p className="font-semibold flex items-center gap-2"><Wrench className="w-4 h-4 text-primary" />{__t("Servicio")}{product.price_from ? ` · ${__t("precio desde")}` : ""}</p>
              <p className="text-muted-foreground"><b className="text-foreground">{__t("Zona de cobertura")}:</b> {product.coverage_zone}</p>
              <p className="text-muted-foreground"><b className="text-foreground">{__t("Tiempo estimado")}:</b> {product.eta}</p>
            </div>
          )}
          {product.listing_type === "rental" && (
            <div className="p-4 rounded-xl bg-muted/50 space-y-1.5 text-sm" data-testid="rental-info">
              <p className="font-semibold flex items-center gap-2"><KeyRound className="w-4 h-4 text-primary" />{__t("Arriendo")} · {__t("precio por")} {PERIOD_LABEL[product.rental_period] || "período"}</p>
              {product.deposit != null && product.deposit > 0 && <p className="text-muted-foreground"><b className="text-foreground">{__t("Depósito")}:</b> ${Number(product.deposit).toLocaleString("en-US")} {product.currency}</p>}
              <p className="text-muted-foreground"><b className="text-foreground">{__t("Disponibilidad")}:</b> {product.availability}</p>
            </div>
          )}
          {product.listing_type === "dish" && (
            <div className="p-4 rounded-xl bg-muted/50 space-y-1.5 text-sm" data-testid="dish-info">
              <p className="font-semibold flex items-center gap-2"><UtensilsCrossed className="w-4 h-4 text-primary" />{__t("Plato del menú")} · <Clock3 className="w-3.5 h-3.5" /> {product.prep_minutes} min</p>
              {product.ingredients && <p className="text-muted-foreground"><b className="text-foreground">{__t("Ingredientes")}:</b> {product.ingredients}</p>}
              {product.available_today === false && <p className="text-destructive font-semibold" data-testid="dish-soldout-detail">{__t("Agotado hoy")}</p>}
            </div>
          )}
          <Button variant="outline" className="w-full rounded-full" onClick={() => navigate(`/mall/card/${product.id}`)} data-testid="product-view-card-btn"><CreditCard className="w-4 h-4 mr-2" />{__t("Ver como tarjeta BRUNO")}</Button>
        </div>

        {/* Seller Info */}
        {product.seller && (
          <div className="p-4 bg-muted/50 rounded-xl">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-muted overflow-hidden">
                {product.seller.avatar_url ? (
                  <img src={product.seller.avatar_url} alt="" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <User className="w-6 h-6 text-muted-foreground" />
                  </div>
                )}
              </div>
              <div className="flex-1">
                <p className="font-semibold">{product.seller.name}</p>
                <p className="text-sm text-muted-foreground">{__t("Vendedor")}</p>
              </div>
              <Button variant="outline" onClick={() => navigate(`/profile/${product.seller.id}`)}>
                {__t("Ver perfil")}
              </Button>
            </div>
          </div>
        )}

        {/* Options: colors / sizes / free variants */}
        {hasVariants && !product.is_owner && (
          <div className="space-y-4" data-testid="product-options">
            {product.colors?.length > 0 && (
              <div>
                <p className="text-sm font-semibold mb-2">Color{color ? <span className="text-muted-foreground font-normal"> · {color}</span> : null}</p>
                <div className="flex flex-wrap gap-2">
                  {product.colors.map(c => {
                    const dead = product.sizes?.length ? product.sizes.every(z => optionSoldOut(c, z)) : optionSoldOut(c, null);
                    return (
                      <button key={c} type="button" disabled={dead} onClick={() => { setColor(c); pickVariant(c, size); }} data-testid={`option-color-${c}`}
                        className={`px-3.5 py-1.5 rounded-full border text-sm transition-colors ${color === c ? 'bg-primary text-primary-foreground border-primary' : 'hover:border-primary/60'} ${dead ? 'opacity-40 line-through cursor-not-allowed' : ''}`}>
                        {c}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {product.sizes?.length > 0 && (
              <div>
                <p className="text-sm font-semibold mb-2">Talla{size ? <span className="text-muted-foreground font-normal"> · {size}</span> : null}</p>
                <div className="flex flex-wrap gap-2">
                  {product.sizes.map(z => {
                    const dead = product.colors?.length ? (color ? optionSoldOut(color, z) : product.colors.every(c => optionSoldOut(c, z))) : optionSoldOut(null, z);
                    return (
                      <button key={z} type="button" disabled={dead} onClick={() => { setSize(z); pickVariant(color, z); }} data-testid={`option-size-${z}`}
                        className={`min-w-[2.75rem] px-3 py-1.5 rounded-lg border text-sm transition-colors ${size === z ? 'bg-primary text-primary-foreground border-primary' : 'hover:border-primary/60'} ${dead ? 'opacity-40 line-through cursor-not-allowed' : ''}`}>
                        {z}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {!product.colors?.length && !product.sizes?.length && (
              <div>
                <p className="text-sm font-semibold mb-2">{__t("Opción")}</p>
                <div className="flex flex-wrap gap-2">
                  {product.variants.filter(v => v.active !== false).map(v => {
                    const dead = v.stock != null && v.stock <= 0;
                    return (
                      <button key={v.id} type="button" disabled={dead} onClick={() => setVariantId(v.id)} data-testid={`option-variant-${v.id}`}
                        className={`px-3.5 py-1.5 rounded-full border text-sm transition-colors ${variantId === v.id ? 'bg-primary text-primary-foreground border-primary' : 'hover:border-primary/60'} ${dead ? 'opacity-40 line-through cursor-not-allowed' : ''}`}>
                        {v.name}{v.price != null && v.price !== product.price ? ` · $${Number(v.price).toLocaleString()}` : ''}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {selectedVariant && availableStock != null && (
              <p className="text-xs text-muted-foreground" data-testid="option-stock">{availableStock > 0 ? `${availableStock} disponibles de ${selectedVariant.name}` : `${selectedVariant.name} agotado`}</p>
            )}
          </div>
        )}
        {hasVariants && product.is_owner && (
          <div className="rounded-xl border p-4 text-sm" data-testid="owner-variants">
            <p className="font-semibold mb-2">{__t("Opciones y disponibilidad")}</p>
            <ul className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1 text-muted-foreground">
              {product.variants.map(v => <li key={v.id} className="flex justify-between gap-2"><span>{v.name}</span><span className="tabular-nums">{v.stock == null ? '∞' : v.stock}</span></li>)}
            </ul>
          </div>
        )}

        {/* Description */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <h2 className="font-semibold">{__t("Descripción")}</h2>
            <ListenButton text={`${product.title}. ${product.description || ""}`} variant="pill" testId="listen-product" />
          </div>
          <p className="text-muted-foreground whitespace-pre-wrap">{product.description}</p>
        </div>

        {/* Tags */}
        {product.tags?.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {product.tags.map((tag, idx) => (
              <span key={`tag-${idx}`} className="px-3 py-1 bg-muted rounded-full text-sm">
                #{tag}
              </span>
            ))}
          </div>
        )}

        {/* Shipping Info */}
        <div className="p-4 bg-muted/30 rounded-xl space-y-3">
          <div className="flex items-center gap-3">
            <Truck className="w-5 h-5 text-primary" />
            <div>
              <p className="font-medium">
                {product.shipping_available ? __t("Envío disponible") : __t("Sin envío - Solo retiro")}
              </p>
              {product.shipping_cost && (
                <p className="text-sm text-muted-foreground">
                  Costo de envío: ${product.shipping_cost}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-3" data-testid="product-fulfillment">
            <Timer className="w-5 h-5 text-primary" />
            <div>
              <p className="font-medium">{product.delivery_mode === 'prepared' ? `Se prepara en ${product.preparation_days} día${product.preparation_days === 1 ? '' : 's'}` : 'Entrega inmediata'}</p>
              <p className="text-sm text-muted-foreground">{product.delivery_mode === 'prepared' ? __t("El vendedor necesita este tiempo antes de entregar o enviar.") : __t("Disponible para entregar o enviar en cuanto se confirme el pago.")}</p>
            </div>
          </div>
          {isSubscription && (
            <div className="flex items-center gap-3" data-testid="product-subscription-info">
              <Repeat className="w-5 h-5 text-primary" />
              <div>
                <p className="font-medium">{__t("Venta por suscripción")}</p>
                <p className="text-sm text-muted-foreground">{__t("Se cobra cada")} {SUB_LABEL[product.subscription_interval] || product.subscription_interval} {__t("hasta que canceles.")}</p>
              </div>
            </div>
          )}
          <div className="flex items-center gap-3">
            <Shield className="w-5 h-5 text-green-500" />
            <p className="text-sm">{__t("Compra protegida por BRUNO")}</p>
          </div>
        </div>

        {/* Comentarios del producto · motor único de BRUNO */}
        <section className="rounded-2xl border border-border/60 p-4 pb-28" data-testid="product-comments-section">
          <h3 className="font-semibold mb-3 inline-flex items-center gap-2"><MessageCircle className="w-4 h-4 text-primary" /> {__t("Comentarios")}</h3>
          <CommentThread targetType="product" targetId={product.id} ownerId={product.seller_id || product.seller?.id} highlightId={new URLSearchParams(window.location.search).get("comment")} composer="top" scroll={false} testid="product-comments" emptyText={__t("Pregunta o comenta sobre este producto")} />
        </section>
      </div>

      {/* DEAL Order Confirmation */}
      {dealOrderResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm" onClick={() => setDealOrderResult(null)}>
          <div className="bg-background rounded-2xl p-6 mx-4 max-w-sm w-full space-y-4 shadow-2xl" onClick={e => e.stopPropagation()} data-testid="deal-order-confirmation">
            <div className="text-center">
              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-3">
                <CheckCircle2 className="w-8 h-8 text-green-600" />
              </div>
              <h3 className="text-lg font-bold">{__t("Orden Enviada")}</h3>
              <p className="text-sm text-muted-foreground mt-1">{__t("Tu orden fue enviada a DEAL para procesamiento de pago")}</p>
            </div>
            <div className="bg-muted/50 rounded-xl p-3 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">{__t("Producto")}</span>
                <span className="font-medium">{dealOrderResult.product_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{__t("Total")}</span>
                <span className="font-bold text-primary">${dealOrderResult.price?.toLocaleString()} {dealOrderResult.currency}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{__t("Estado")}</span>
                <span className="px-2 py-0.5 bg-yellow-100 text-yellow-700 rounded-full text-xs font-medium">{__t("Pendiente de pago")}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{__t("Orden")}</span>
                <span className="font-mono text-xs">{dealOrderResult.id?.slice(0, 8)}...</span>
              </div>
            </div>
            <Button className="w-full" onClick={() => setDealOrderResult(null)} data-testid="deal-order-close-btn">
              {__t("Entendido")}
            </Button>
          </div>
        </div>
      )}

      {/* Bottom Action Bar */}
      <div className="fixed bottom-0 left-0 right-0 bg-background border-t p-4 z-40 max-h-[70vh] overflow-y-auto" style={{ paddingBottom: "calc(var(--content-bottom) + 0.5rem)" }}>
        <div className="max-w-4xl mx-auto flex flex-wrap gap-3">
          {product.is_owner ? (
            <div className="w-full space-y-2" data-testid="owner-controls">
              <p className="text-xs text-muted-foreground">{__t("Gestiona tu publicación. No puedes comprar tu propio producto.")}</p>
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1 min-w-0 px-2" onClick={() => navigate(`/mall/p/${product.id}/edit`)} data-testid="owner-edit-btn"><Pencil className="w-4 h-4 mr-1.5" />{__t("Editar")}</Button>
                <Button variant="outline" className="flex-1 min-w-0 px-2" onClick={toggleStatus} disabled={ownerBusy || product.status === 'sold'} data-testid="owner-toggle-status-btn">
                  {product.status === 'paused' ? <><Play className="w-4 h-4 mr-1.5" />Reactivar</> : <><Pause className="w-4 h-4 mr-1.5" />Pausar</>}
                </Button>
                <Button variant="outline" className="flex-1 min-w-0 px-2" onClick={() => navigate('/mall/my-products?tab=orders')} data-testid="owner-sales-btn"><Receipt className="w-4 h-4 mr-1.5" />Ventas</Button>
                <Button variant="ghost" size="icon" className="shrink-0 text-destructive hover:text-destructive" onClick={deleteProduct} disabled={ownerBusy} title={__t("Eliminar publicación")} data-testid="owner-delete-btn"><Trash2 className="w-4 h-4" /></Button>
              </div>
            </div>
          ) : (
            <>
              {/* Quantity selector */}
              {!isSubscription && (
                <div className="flex items-center border rounded-lg" data-testid="quantity-selector">
                  <button
                    onClick={() => setQuantity(q => Math.max(1, q - 1))}
                    className="p-2 hover:bg-muted"
                    disabled={quantity <= 1}
                    data-testid="quantity-minus"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="px-4 font-medium" data-testid="quantity-value">{quantity}</span>
                  <button
                    onClick={() => setQuantity(q => (availableStock != null ? Math.min(availableStock, q + 1) : q + 1))}
                    className="p-2 hover:bg-muted"
                    disabled={availableStock != null && quantity >= availableStock}
                    data-testid="quantity-plus"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Contact button */}
              <Button variant="outline" onClick={handleContactSeller} disabled={contacting} data-testid="contact-seller-btn">
                {contacting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <MessageCircle className="w-4 h-4 mr-2" />}
                {__t("Contactar")}
              </Button>

              {product.deal_enabled ? (
                <Button
                  className="flex-1 bg-emerald-600 hover:bg-emerald-700"
                  onClick={handleDealPurchase}
                  disabled={dealLoading}
                  data-testid="deal-purchase-btn"
                >
                  {dealLoading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Zap className="w-4 h-4 mr-2" />}
                  {product.category === "services" ? __t("Solicitar Servicio") : __t("Comprar")}
                </Button>
              ) : (
                <>
                  {!isSubscription && (
                    <Button variant="outline" size="icon" onClick={handleAddToCart} disabled={addingToCart || product.status !== 'active' || (availableStock != null && availableStock <= 0)} title={__t("Agregar al carrito")} data-testid="add-to-cart-btn">
                      {addingToCart ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShoppingCart className="w-4 h-4" />}
                    </Button>
                  )}
                  {Number(product.price) > 0 && (
                    <Button className="flex-1 min-w-[10rem]" onClick={handleBuy} disabled={checkout.busy || product.status !== 'active' || (availableStock != null && availableStock <= 0) || dishBlocked} data-testid="product-buy-btn">
                      {checkout.busy ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : (isSubscription ? <Repeat className="w-4 h-4 mr-2" /> : <Shield className="w-4 h-4 mr-2" />)}
                      {product.status !== 'active' ? __t("No disponible") : (availableStock != null && availableStock <= 0) ? 'Agotado' : product.listing_type === "dish" && product.available_today === false ? __t("Agotado hoy") : product.listing_type === "dish" && product.store?.is_open === false ? __t("Restaurante cerrado") : isSubscription ? 'Suscribirme' : product.listing_type === "dish" ? __t("Pedir") : __t("Comprar")}
                    </Button>
                  )}
                </>
              )}
              {checkout.quote && <div className="basis-full"><QuoteCard quote={checkout.quote} busy={checkout.busy} error={checkout.error} couponError={checkout.couponError} onApplyCoupon={checkout.applyCoupon} onOctoB={applyOctoB} onPay={() => checkout.pay({ kind: "marketplace", ref_id: product.id, quantity, option: variantId || null, octo_b: octoB })} onCancel={() => window.location.reload()} cta={isSubscription ? __t("Suscribirme y pagar") : __t("Pagar con tarjeta")} /></div>}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProductDetailPage;
