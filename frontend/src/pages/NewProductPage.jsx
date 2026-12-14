import React, { useState, useEffect, useRef } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ProductOptionsEditor, buildVariants } from "@/components/marketplace/ProductOptionsEditor";
import { ListingTypeSelector, ListingTypeFields, StorePicker, useMyStores } from "@/components/mall/ListingTypeFields";
import BrunoLoader from "@/components/bruno/BrunoLoader";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import axios from "axios";
import {
  ArrowLeft,
  Camera,
  X,
  Plus,
  MapPin,
  Tag,
  DollarSign,
  Package,
  Truck,
  Loader2,
  Info,
  ChevronDown,
  Zap, ShieldCheck } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";

const API = process.env.REACT_APP_BACKEND_URL + '/api';

const CATEGORIES = [
  { id: "electronics", name: __t("Electrónica"), icon: "💻" },
  { id: "clothing", name: __t("Ropa y Accesorios"), icon: "👕" },
  { id: "home", name: __t("Hogar y Jardín"), icon: "🏠" },
  { id: "services", name: __t("Servicios"), icon: "🔧" },
  { id: "vehicles", name: __t("Vehículos"), icon: "🚗" },
  { id: "sports", name: __t("Deportes"), icon: "⚽" },
  { id: "beauty", name: __t("Belleza y Salud"), icon: "💄" },
  { id: "food", name: __t("Alimentos"), icon: "🍔" },
  { id: "art", name: __t("Arte y Colecciones"), icon: "🎨" },
  { id: "other", name: __t("Otros"), icon: "📦" }
];

const CONDITIONS = [
  { id: "new", label: __t("Nuevo") },
  { id: "used", label: __t("Usado") },
  { id: "refurbished", label: __t("Reacondicionado") }
];

const NewProductPage = () => {
  const navigate = useNavigate();
  const { productId } = useParams();
  const isEdit = Boolean(productId);
  const { user, token } = useAuth();
  const fileInputRef = useRef(null);
  
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [fetching, setFetching] = useState(isEdit);
  
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    price: "",
    currency: "USD",
    category: "",
    condition: "new",
    location: "",
    images: [],
    tags: [],
    shipping_available: false,
    shipping_cost: "",
    chat_delivery: true,
    stock: "",
    deal_enabled: false,
    deal_partner_id: "",
    deal_referral_code: "",
    colors: [],
    sizes: [],
    variants: [],
    delivery_mode: "immediate",
    preparation_days: "",
    sale_type: "one_time",
    subscription_interval: "month",
    // B-Mall · físico o digital
    product_kind: "physical",
    digital_format: "",
    digital_access: "download",
    digital_includes: "",
    // MALL
    listing_type: "product",
    store_id: null,
    collection_id: null,
    subcategory: "",
    price_from: false,
    coverage_zone: "",
    eta: "",
    rental_period: "",
    deposit: "",
    availability: "",
    location_city: "",
    location_country: "",
    ingredients: "",
    prep_minutes: "",
    available_today: true
  });
  const [searchParams] = useSearchParams();
  const myStores = useMyStores(token);
  const currentStore = myStores.find((s) => s.id === formData.store_id);
  const isRestaurant = currentStore?.kind === "restaurant";
  const lt = formData.listing_type;
  const isProduct = lt === "product";
  const isDigital = isProduct && formData.product_kind === "digital";
  const isPhysical = isProduct && !isDigital;
  useEffect(() => {
    const pre = searchParams.get("store");
    if (!isEdit && pre && myStores.length && !formData.store_id) {
      const st = myStores.find((x) => x.id === pre);
      if (st) setFormData((f) => ({ ...f, store_id: st.id, listing_type: st.kind === "restaurant" ? "dish" : f.listing_type, category: st.kind === "restaurant" ? "food" : f.category }));
    }
  }, [myStores, searchParams, isEdit]); // eslint-disable-line react-hooks/exhaustive-deps
  
  const [tagInput, setTagInput] = useState("");
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (!token) {
      navigate('/login');
    }
  }, [token, navigate]);

  useEffect(() => {
    if (!isEdit || !token) return;
    (async () => {
      try {
        const r = await axios.get(`${API}/marketplace/products/${productId}`, { headers: { Authorization: `Bearer ${token}` } });
        const p = r.data;
        if (!p.is_owner) { navigate(`/mall/p/${productId}`); return; }
        const colors = p.colors || [], sizes = p.sizes || [];
        const prev = (p.variants || []).map(v => ({ ...v, stock: v.stock ?? "" }));
        setFormData(f => ({
          ...f, title: p.title || "", description: p.description || "", price: String(p.price ?? ""), currency: p.currency || "USD", category: p.category || "",
          condition: p.condition || "new", location: p.location || "", images: p.images || [], tags: p.tags || [], shipping_available: !!p.shipping_available,
          shipping_cost: p.shipping_cost != null ? String(p.shipping_cost) : "", chat_delivery: p.chat_delivery !== false, stock: p.stock != null ? String(p.stock) : "",
          deal_enabled: !!p.deal_enabled, deal_partner_id: p.deal_partner_id || "", deal_referral_code: p.deal_referral_code || "",
          colors, sizes, variants: colors.length || sizes.length ? buildVariants(colors, sizes, prev) : prev,
          delivery_mode: p.delivery_mode || "immediate", preparation_days: p.preparation_days != null ? String(p.preparation_days) : "",
          sale_type: p.sale_type || "one_time", subscription_interval: p.subscription_interval || "month",
          listing_type: p.listing_type || "product", store_id: p.store_id || null, collection_id: p.collection_id || null, subcategory: p.subcategory || "",
          price_from: !!p.price_from, coverage_zone: p.coverage_zone || "", eta: p.eta || "", rental_period: p.rental_period || "", deposit: p.deposit != null ? String(p.deposit) : "", availability: p.availability || "",
          product_kind: p.product_kind || "physical", digital_format: p.digital_format || "", digital_access: p.digital_access || "download", digital_includes: p.digital_includes || "",
          location_city: p.location_city || "", location_country: p.location_country || "", ingredients: p.ingredients || "", prep_minutes: p.prep_minutes != null ? String(p.prep_minutes) : "", available_today: p.available_today !== false,
        }));
      } catch {
        navigate('/mall/my-products');
      } finally {
        setFetching(false);
      }
    })();
  }, [isEdit, productId, token, navigate]);

  const handleImageUpload = async (e) => {
    const files = Array.from(e.target.files);
    if (files.length === 0) return;
    
    if (formData.images.length + files.length > 10) {
      alert('Máximo 10 imágenes por producto');
      return;
    }
    
    setUploading(true);
    
    for (const file of files) {
      try {
        const fd = new FormData();
        fd.append('file', file);
        
        const response = await axios.post(`${API}/upload/image`, fd, {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'multipart/form-data'
          }
        });
        
        setFormData(prev => ({
          ...prev,
          images: [...prev.images, response.data.url]
        }));
      } catch (error) {
        const d = error.response?.data?.detail;
        brunoToast.error((typeof d === 'string' ? d : d?.message) || `No se pudo subir ${file.name}`);
      }
    }
    
    setUploading(false);
  };

  const removeImage = (index) => {
    setFormData(prev => ({
      ...prev,
      images: prev.images.filter((_, i) => i !== index)
    }));
  };

  const addTag = () => {
    const tag = tagInput.trim().toLowerCase();
    if (tag && !formData.tags.includes(tag) && formData.tags.length < 10) {
      setFormData(prev => ({
        ...prev,
        tags: [...prev.tags, tag]
      }));
      setTagInput("");
    }
  };

  const removeTag = (tag) => {
    setFormData(prev => ({
      ...prev,
      tags: prev.tags.filter(t => t !== tag)
    }));
  };

  const validate = () => {
    const newErrors = {};
    
    if (!formData.title.trim()) newErrors.title = "Título requerido";
    if (!formData.description.trim()) newErrors.description = "Descripción requerida";
    if (!formData.price || parseFloat(formData.price) <= 0) newErrors.price = "Precio inválido";
    if (!formData.category) newErrors.category = "Categoría requerida";
    if (formData.images.length === 0 && !isDigital) newErrors.images = "Agrega al menos una imagen";
    if (isDigital && !formData.digital_includes.trim()) newErrors.digital_includes = "Indica qué recibe el cliente";
    if (formData.delivery_mode === "prepared" && !(parseInt(formData.preparation_days) >= 1)) newErrors.preparation_days = "Indica los días de preparación";
    if (isPhysical && formData.stock === "") newErrors.stock = "Indica el stock disponible";
    if (lt === "service") { if (!formData.coverage_zone.trim()) newErrors.coverage_zone = "Indica la zona de cobertura"; if (!formData.eta.trim()) newErrors.eta = "Indica el tiempo estimado"; }
    if (lt === "rental") { if (!formData.rental_period) newErrors.rental_period = "Elige día o mes"; if (!formData.availability.trim()) newErrors.availability = "Indica la disponibilidad"; if (!formData.location.trim() && !formData.location_city.trim()) newErrors.location = "La ubicación es obligatoria en arriendos"; }
    if (lt === "dish") { if (!(parseInt(formData.prep_minutes) >= 1)) newErrors.prep_minutes = "Indica los minutos de preparación"; if (!formData.store_id) newErrors.store = "Un plato debe publicarse en tu restaurante"; }
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!validate()) return;
    
    setLoading(true);
    
    try {
      const productData = {
        title: formData.title.trim(),
        description: formData.description.trim(),
        price: parseFloat(formData.price),
        currency: formData.currency,
        category: formData.category,
        condition: formData.condition,
        location: formData.location.trim() || null,
        images: formData.images,
        tags: formData.tags,
        shipping_available: formData.shipping_available,
        shipping_cost: formData.shipping_cost ? parseFloat(formData.shipping_cost) : null,
        chat_delivery: formData.chat_delivery,
        stock: formData.stock ? parseInt(formData.stock) : null,
        deal_enabled: formData.deal_enabled,
        deal_partner_id: formData.deal_partner_id.trim() || null,
        deal_referral_code: formData.deal_referral_code.trim() || null,
        colors: formData.colors,
        sizes: formData.sizes,
        variants: formData.variants.map(v => ({ id: v.id, color: v.color, size: v.size, name: v.name, active: v.active !== false, stock: v.stock === "" || v.stock == null ? null : parseInt(v.stock) })),
        delivery_mode: formData.delivery_mode,
        preparation_days: formData.delivery_mode === "prepared" ? parseInt(formData.preparation_days) : null,
        sale_type: formData.sale_type,
        subscription_interval: formData.subscription_interval,
        listing_type: lt,
        store_id: formData.store_id || null,
        collection_id: formData.collection_id || null,
        subcategory: formData.subcategory.trim() || null,
        price_from: lt === "service" ? formData.price_from : false,
        coverage_zone: lt === "service" ? formData.coverage_zone.trim() : null,
        eta: lt === "service" ? formData.eta.trim() : null,
        rental_period: lt === "rental" ? formData.rental_period : null,
        deposit: lt === "rental" && formData.deposit !== "" ? parseFloat(formData.deposit) : null,
        availability: lt === "rental" ? formData.availability.trim() : null,
        location_city: formData.location_city.trim() || null,
        location_country: formData.location_country.trim() || null,
        ingredients: lt === "dish" ? formData.ingredients.trim() || null : null,
        prep_minutes: lt === "dish" ? parseInt(formData.prep_minutes) : null,
        available_today: lt === "dish" ? formData.available_today !== false : null,
      };
      if (lt !== "product") { productData.stock = null; productData.shipping_available = false; productData.shipping_cost = null; }
      productData.product_kind = isDigital ? "digital" : "physical";
      if (isDigital) {
        Object.assign(productData, { stock: null, shipping_available: false, shipping_cost: null, chat_delivery: false, condition: "new", colors: [], sizes: [], variants: [],
          digital_format: formData.digital_format.trim() || null, digital_access: formData.digital_access, digital_includes: formData.digital_includes.trim() });
      }
      
      if (isEdit) {
        await axios.put(`${API}/marketplace/products/${productId}`, productData, { headers: { Authorization: `Bearer ${token}` } });
        navigate(searchParams.get("return") === "mall3d" && formData.store_id ? `/mall?store=${formData.store_id}&enter=1` : `/mall/p/${productId}`);
      } else {
        const r = await axios.post(`${API}/marketplace/products`, productData, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (searchParams.get("return") === "mall3d" && r.data?.store_id) navigate(`/mall?store=${r.data.store_id}&enter=1`);
        else navigate(r.data?.store_id ? `/mall/store/${r.data.store_id}` : r.data?.id ? `/mall/p/${r.data.id}` : '/mall/my-products');
      }
    } catch (error) {
      const d = error.response?.data?.detail;
      alert((typeof d === 'string' ? d : d?.message) || (isEdit ? __t("Error al guardar los cambios") : __t("Error al publicar producto")));
    } finally {
      setLoading(false);
    }
  };

  if (fetching) return <BrunoLoader />;

  return (
    <div className="min-h-screen bg-background pb-20">
      {/* Header */}
      <div className="sticky top-0 z-30 bg-background/95 backdrop-blur border-b">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <h1 className="text-xl font-bold">{isEdit ? __t("Editar publicación") : __t("Publicar en el MALL")}</h1>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="max-w-2xl mx-auto px-4 py-6 space-y-6">
        {/* «Producto suelto» (desde el «+»): no va dentro de ninguna tienda; en el B-Mall 3D se ve en los estantes de las esquinas */}
        {!isEdit && searchParams.get("loose") === "1" ? (
          <div className="p-4 bg-muted/50 rounded-xl text-sm" data-testid="loose-note"><b className="block mb-0.5">{__t("Producto suelto")}</b><span className="text-muted-foreground">{__t("Se publica fuera de cualquier tienda: aparece en el Mall y en los estantes esquineros del B-Mall 3D.")}</span></div>
        ) : <StorePicker form={formData} setForm={setFormData} stores={myStores} errors={errors} />}
        <ListingTypeSelector form={formData} setForm={setFormData} isRestaurant={isRestaurant} />
        {/* Images */}
        <div>
          <label className="text-sm font-medium mb-2 block">
            {__t("Fotos")} <span className="text-red-500">*</span>
          </label>
          
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
            {formData.images.map((url, idx) => (
              <div key={`url-${idx}`} className="aspect-square relative rounded-xl overflow-hidden bg-muted">
                <img src={url} alt="" className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => removeImage(idx)}
                  className="absolute top-1 right-1 p-1 bg-black/60 rounded-full text-white"
                >
                  <X className="w-4 h-4" />
                </button>
                {idx === 0 && (
                  <span className="absolute bottom-1 left-1 px-2 py-0.5 bg-primary text-white text-xs rounded">
                    {__t("Principal")}
                  </span>
                )}
              </div>
            ))}
            
            {formData.images.length < 10 && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="aspect-square rounded-xl border-2 border-dashed flex flex-col items-center justify-center gap-1 hover:bg-muted/50 transition-colors"
              >
                {uploading ? (
                  <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                ) : (
                  <>
                    <Camera className="w-6 h-6 text-muted-foreground" />
                    <span className="text-xs text-muted-foreground">{__t("Agregar")}</span>
                  </>
                )}
              </button>
            )}
          </div>
          
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={handleImageUpload}
            data-testid="product-images-input"
          />
          
          {errors.images && (
            <p className="text-sm text-red-500 mt-1">{errors.images}</p>
          )}
          
          <p className="text-xs text-muted-foreground mt-2">
            {__t("Máximo 10 fotos. La primera será la principal.")}
          </p>
        </div>

        {/* Title */}
        <div>
          <label className="text-sm font-medium mb-2 block">
            {__t("Título")} <span className="text-red-500">*</span>
          </label>
          <Input
            value={formData.title}
            onChange={(e) => setFormData({ ...formData, title: e.target.value })}
            placeholder={__t("¿Qué estás vendiendo?")}
            maxLength={100}
            data-testid="product-title-input"
          />
          {errors.title && (
            <p className="text-sm text-red-500 mt-1">{errors.title}</p>
          )}
        </div>

        {/* Category */}
        {lt !== "dish" && <div>
          <label className="text-sm font-medium mb-2 block">
            {__t("Categoría")} <span className="text-red-500">*</span>
          </label>
          <div className="grid grid-cols-2 gap-2">
            {CATEGORIES.map(cat => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setFormData({ ...formData, category: cat.id })}
                data-testid={`product-category-${cat.id}`}
                className={`p-3 rounded-xl text-left flex items-center gap-2 transition-colors ${
                  formData.category === cat.id
                    ? 'bg-primary text-white'
                    : 'bg-muted hover:bg-muted/80'
                }`}
              >
                <span className="text-xl">{cat.icon}</span>
                <span className="text-sm font-medium">{cat.name}</span>
              </button>
            ))}
          </div>
          {errors.category && (
            <p className="text-sm text-red-500 mt-1">{errors.category}</p>
          )}
        </div>}

        {/* Price */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-medium mb-2 block">
              {__t("Precio")} <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                type="number"
                value={formData.price}
                onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                placeholder="0.00"
                className="pl-9"
                data-testid="product-price-input"
                step="0.01"
                min="0"
              />
            </div>
            {errors.price && (
              <p className="text-sm text-red-500 mt-1">{errors.price}</p>
            )}
          </div>
          
          <div>
            <label className="text-sm font-medium mb-2 block">{__t("Moneda")}</label>
            <select
              value={formData.currency}
              onChange={(e) => setFormData({ ...formData, currency: e.target.value })}
              className="w-full p-2 rounded-lg bg-muted border-0"
            >
              <option value="USD">{__t("USD - Dólar")}</option>
              <option value="EUR">{__t("EUR - Euro")}</option>
              <option value="MXN">{__t("MXN - Peso MX")}</option>
              <option value="COP">{__t("COP - Peso CO")}</option>
              <option value="ARS">{__t("ARS - Peso AR")}</option>
            </select>
          </div>
        </div>

        <ListingTypeFields form={formData} setForm={setFormData} errors={errors} />

        {/* B-Mall · físico o digital: una tienda puede vender los dos tipos */}
        {isProduct && <div data-testid="product-kind">
          <label className="text-sm font-medium mb-2 block">{__t("Tipo de producto")}</label>
          <div className="grid grid-cols-2 gap-2">
            {[["physical", __t("Físico"), __t("Se envía o se entrega")], ["digital", __t("Digital"), __t("Descarga, enlace o licencia")]].map(([k, t, d]) => (
              <button key={k} type="button" onClick={() => setFormData({ ...formData, product_kind: k })} data-testid={`product-kind-${k}`}
                className={`text-left p-3 rounded-xl border transition-colors ${formData.product_kind === k ? "border-primary bg-primary/10" : "border-border hover:bg-muted"}`}>
                <span className="block font-semibold">{t}</span>
                <span className="block text-xs text-muted-foreground">{d}</span>
              </button>
            ))}
          </div>
        </div>}
        {isDigital && <div className="p-4 bg-muted/50 rounded-xl space-y-3" data-testid="digital-fields">
          <div>
            <label className="text-sm font-medium mb-1 block">{__t("Formato")}</label>
            <Input value={formData.digital_format} onChange={(e) => setFormData({ ...formData, digital_format: e.target.value })} placeholder="PDF · SVG · ZIP" maxLength={80} />
          </div>
          <div>
            <label className="text-sm font-medium mb-1 block">{__t("Cómo accede el cliente")}</label>
            <select value={formData.digital_access} onChange={(e) => setFormData({ ...formData, digital_access: e.target.value })} className="w-full h-11 rounded-xl border border-input bg-background px-3">
              <option value="download">{__t("Descarga inmediata")}</option>
              <option value="link">{__t("Enlace de acceso")}</option>
              <option value="license">{__t("Clave de licencia")}</option>
              <option value="code">{__t("Código de acceso")}</option>
            </select>
          </div>
          <div>
            <label className="text-sm font-medium mb-1 block">{__t("Qué recibe el cliente")} <span className="text-red-500">*</span></label>
            <Textarea value={formData.digital_includes} onChange={(e) => setFormData({ ...formData, digital_includes: e.target.value })} placeholder={__t("Ej.: plantillas editables, guía de marca en PDF y licencia comercial")} maxLength={400} rows={3} />
            {errors.digital_includes && <p className="text-sm text-red-500 mt-1">{errors.digital_includes}</p>}
          </div>
          <p className="text-xs text-muted-foreground">{__t("Sin imagen, BRUNO crea una portada con el nombre del producto para la repisa.")}</p>
        </div>}

        {/* Condition */}
        {isPhysical && <div>
          <label className="text-sm font-medium mb-2 block">{__t("Condición")}</label>
          <div className="flex gap-2">
            {CONDITIONS.map(cond => (
              <button
                key={cond.id}
                type="button"
                onClick={() => setFormData({ ...formData, condition: cond.id })}
                className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium transition-colors ${
                  formData.condition === cond.id
                    ? 'bg-primary text-white'
                    : 'bg-muted hover:bg-muted/80'
                }`}
              >
                {cond.label}
              </button>
            ))}
          </div>
        </div>}

        {/* Description */}
        <div>
          <label className="text-sm font-medium mb-2 block">
            {__t("Descripción")} <span className="text-red-500">*</span>
          </label>
          <textarea
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            placeholder={__t("Describe tu producto: características, estado, medidas, etc.")}
            className="w-full p-3 bg-muted rounded-lg resize-none"
            rows={5}
            maxLength={2000}
            data-testid="product-description-input"
          />
          <p className="text-xs text-muted-foreground mt-1 text-right">
            {formData.description.length}/2000
          </p>
          {errors.description && (
            <p className="text-sm text-red-500">{errors.description}</p>
          )}
        </div>

        {/* Location */}
        <div>
          <label className="text-sm font-medium mb-2 block">{__t("Ubicación")}{lt === "rental" && <span className="text-red-500"> *</span>}</label>
          <div className="grid grid-cols-2 gap-2">
            <div className="relative">
              <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input value={formData.location_city} onChange={(e) => setFormData({ ...formData, location_city: e.target.value, location: [e.target.value, formData.location_country].filter(Boolean).join(", ") })} placeholder={__t("Ciudad")} className="pl-9" data-testid="product-city-input" />
            </div>
            <Input value={formData.location_country} onChange={(e) => setFormData({ ...formData, location_country: e.target.value, location: [formData.location_city, e.target.value].filter(Boolean).join(", ") })} placeholder={__t("País")} data-testid="product-country-input" />
          </div>
          {errors.location && <p className="text-sm text-red-500 mt-1">{errors.location}</p>}
        </div>

        {/* Shipping */}
        {isPhysical && <div className="p-4 bg-muted/50 rounded-xl space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Truck className="w-5 h-5 text-muted-foreground" />
              <span className="font-medium">{__t("Envío disponible")}</span>
            </div>
            <button
              type="button"
              onClick={() => setFormData({ ...formData, shipping_available: !formData.shipping_available })}
              className={`w-12 h-6 rounded-full transition-colors ${
                formData.shipping_available ? 'bg-primary' : 'bg-gray-300'
              }`}
            >
              <span className={`block w-5 h-5 bg-white rounded-full shadow-sm transition-transform ${
                formData.shipping_available ? 'translate-x-6' : 'translate-x-0.5'
              }`} />
            </button>
          </div>
          
          {formData.shipping_available && (
            <div>
              <label className="text-sm font-medium mb-2 block">{__t("Costo de envío")}</label>
              <div className="relative">
                <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  type="number"
                  value={formData.shipping_cost}
                  onChange={(e) => setFormData({ ...formData, shipping_cost: e.target.value })}
                  placeholder={__t("0.00 (dejar vacío si es gratis)")}
                  className="pl-9"
                  step="0.01"
                  min="0"
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-border/60">
            <div>
              <span className="font-medium text-sm">{__t("Entrega coordinada por chat")}</span>
              <p className="text-[11px] text-muted-foreground">{__t("El comprador paga en BRUNO y acuerdan la entrega por mensaje (sin transportadora).")}</p>
            </div>
            <button
              type="button"
              data-testid="toggle-chat-delivery"
              onClick={() => setFormData({ ...formData, chat_delivery: !formData.chat_delivery })}
              className={`w-12 h-6 rounded-full transition-colors shrink-0 ${formData.chat_delivery ? 'bg-primary' : 'bg-gray-300'}`}
            >
              <span className={`block w-5 h-5 bg-white rounded-full shadow-sm transition-transform ${formData.chat_delivery ? 'translate-x-6' : 'translate-x-0.5'}`} />
            </button>
          </div>
          {!formData.shipping_available && !formData.chat_delivery && <p className="text-xs text-destructive">{__t("Activa al menos una forma de entrega.")}</p>}
          <p className="text-[11px] text-muted-foreground">{__t("Transportadoras integradas: próximamente (OVC está gestionando convenios).")}</p>
        </div>}

        {/* Stock */}
        {isPhysical && <div>
          <label className="text-sm font-medium mb-2 block">
            {__t("Stock disponible")} <span className="text-red-500">*</span>
          </label>
          <Input
            type="number"
            value={formData.stock}
            onChange={(e) => setFormData({ ...formData, stock: e.target.value })}
            placeholder={__t("Unidades disponibles")}
            min="0"
            data-testid="product-stock-input"
          />
          {errors.stock && <p className="text-sm text-red-500 mt-1">{errors.stock}</p>}
        </div>}

        {/* Options, fulfillment timing, sale type */}
        {isPhysical && <ProductOptionsEditor form={formData} setForm={setFormData} />}
        {errors.preparation_days && <p className="text-xs text-destructive -mt-3">{errors.preparation_days}</p>}

        {/* Tags */}
        <div>
          <label className="text-sm font-medium mb-2 block">
            {__t("Etiquetas")} <span className="text-muted-foreground">(opcional)</span>
          </label>
          
          <div className="flex gap-2 mb-2">
            <div className="flex-1 relative">
              <Tag className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addTag())}
                placeholder={__t("Agregar etiqueta")}
                className="pl-9"
                maxLength={20}
              />
            </div>
            <Button type="button" variant="outline" onClick={addTag}>
              <Plus className="w-4 h-4" />
            </Button>
          </div>
          
          {formData.tags.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {formData.tags.map(tag => (
                <span
                  key={tag}
                  className="px-3 py-1 bg-muted rounded-full text-sm flex items-center gap-1"
                >
                  #{tag}
                  <button type="button" onClick={() => removeTag(tag)}>
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* DEAL Integration */}
        {isProduct && <div className="border border-emerald-200 bg-emerald-50/50 rounded-xl p-4 space-y-3" data-testid="deal-integration-section">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-emerald-600" />
              <span className="font-medium text-sm">{__t("Vender via DEAL")}</span>
            </div>
            <button
              type="button"
              onClick={() => setFormData({ ...formData, deal_enabled: !formData.deal_enabled })}
              className={`w-12 h-7 rounded-full transition-colors relative ${
                formData.deal_enabled ? 'bg-emerald-500' : 'bg-gray-300'
              }`}
              data-testid="deal-enabled-toggle"
            >
              <div className={`w-5 h-5 bg-white rounded-full shadow-sm transition-transform absolute top-1 ${
                formData.deal_enabled ? 'translate-x-6' : 'translate-x-0.5'
              }`} />
            </button>
          </div>
          <p className="text-xs text-muted-foreground">
            {__t("Habilita la compra directa a través de DEAL. Los clientes podrán pagar desde la app.")}
          </p>
          
          {formData.deal_enabled && (
            <div className="space-y-3 pt-2 border-t border-emerald-200">
              <div>
                <label className="text-xs font-medium mb-1 block">{__t("Partner ID")} <span className="text-muted-foreground">(opcional)</span></label>
                <Input
                  value={formData.deal_partner_id}
                  onChange={(e) => setFormData({ ...formData, deal_partner_id: e.target.value })}
                  placeholder={__t("ID del partner asociado")}
                  className="h-9 text-sm"
                  data-testid="deal-partner-id-input"
                />
              </div>
              <div>
                <label className="text-xs font-medium mb-1 block">{__t("Código de referido")} <span className="text-muted-foreground">(opcional)</span></label>
                <Input
                  value={formData.deal_referral_code}
                  onChange={(e) => setFormData({ ...formData, deal_referral_code: e.target.value })}
                  placeholder={__t("Ej: BRUNO2026")}
                  className="h-9 text-sm"
                  data-testid="deal-referral-code-input"
                />
              </div>
            </div>
          )}
        </div>}

        <div className="rounded-xl border border-primary/30 bg-primary/5 p-3 text-xs space-y-1" data-testid="listing-fee-note">
          <p className="font-semibold text-sm">{__t("Comisión B-MALL: 2.5 % por venta")} · {__t("recibes el 97.5 %")}</p>
          <p className="text-muted-foreground">{__t("Ejemplo: vendes a $100 → recibes $97.50 (antes de la tarifa de la pasarela de pago).")}</p>
          {["product", "dish"].includes(formData.listing_type || "product") && <p className="text-emerald-700 dark:text-emerald-300 flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5" />{__t("Entrega verificada: el dinero se libera cuando el comprador confirma «recibido». Sube foto del pedido y registra el envío.")}</p>}
          {["service", "rental"].includes(formData.listing_type) && <p className="text-amber-700 dark:text-amber-300">{__t("Servicios y arriendos no usan entrega verificada: el comprador y tú acuerdan condiciones por chat antes del pago.")}</p>}
        </div>
        {/* Submit */}
        <Button type="submit" className="w-full" size="lg" disabled={loading} data-testid="product-submit-btn">
          {loading ? (
            <Loader2 className="w-5 h-5 animate-spin mr-2" />
          ) : (
            <Package className="w-5 h-5 mr-2" />
          )}
          {isEdit ? __t("Guardar cambios") : lt === "dish" ? __t("Agregar plato al menú") : lt === "service" ? __t("Publicar servicio") : lt === "rental" ? __t("Publicar arriendo") : __t("Publicar producto")}
        </Button>
      </form>
    </div>
  );
};

export default NewProductPage;
