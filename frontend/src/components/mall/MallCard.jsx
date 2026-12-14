import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { Heart, Share2, RefreshCw, MapPin, Package, Store, MessageCircle, Truck, Clock, KeyRound, Wrench, ExternalLink, QrCode } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";
import { TYPE_LABEL, PERIOD_LABEL, priceLine, listingPath, shareLink, CATEGORY_ICONS } from "./mallCatalog";
import { ConfirmedBadge } from "./ConfirmedBadge";
import { CardQrSheet } from "./CardQrSheet";
import { shareContent } from "@/lib/share";

import { StockBadge } from "./VerifiedDelivery";
const API = process.env.REACT_APP_BACKEND_URL + "/api";

/** Tarjeta de producto / servicio / arriendo estilo BRUNO: foto real, nombre, precio y a quién pertenece (tienda o vendedor); se voltea, se guarda, se comparte con enlace propio + QR y se envía al chat. */
export const MallCard = ({ product, saved: savedProp, onToggleSave, size = "grid", className = "" }) => {
  const navigate = useNavigate();
  const { token, user } = useAuth();
  const [flipped, setFlipped] = useState(false);
  const [busy, setBusy] = useState(false);
  const [qr, setQr] = useState(false);
  const [saved, setSaved] = useState(savedProp ?? !!product.is_favorited);
  useEffect(() => { setSaved(savedProp ?? !!product.is_favorited); }, [savedProp, product.is_favorited]);
  const img = product.images?.[0];
  const type = product.listing_type || "product";
  const stop = (e) => { e.stopPropagation(); e.preventDefault(); };

  const share = (e) => { stop(e); shareContent({ title: product.title, text: `${product.title} · ${priceLine(product)} · B-MALL de BRUNO`, url: shareLink(product), kind: "product" }); };
  const save = async (e) => {
    stop(e);
    if (!token) return navigate("/login");
    if (onToggleSave) return onToggleSave(product.id);
    try { await axios.post(`${API}/marketplace/products/${product.id}/favorite`, {}, { headers: { Authorization: `Bearer ${token}` } }); setSaved(!saved); brunoToast.success(saved ? __t("Quitado de guardados") : __t("Guardado")); }
    catch { brunoToast.error(__t("No se pudo guardar")); }
  };
  const chat = async (e) => {
    stop(e);
    if (!token) return navigate("/login");
    if (user?.id === product.seller_id) return navigate(listingPath(product));
    setBusy(true);
    try { const r = await axios.post(`${API}/marketplace/products/${product.id}/contact`, {}, { headers: { Authorization: `Bearer ${token}` } }); navigate(`/chat/${r.data.chat_id}`); }
    catch (err) { brunoToast.error(err?.response?.data?.detail?.message || err?.response?.data?.detail || __t("No se pudo abrir el chat")); }
    finally { setBusy(false); }
  };

  const Detail = () => {
    if (type === "dish") return (
      <ul className="text-[11px] space-y-1 opacity-90">
        <li className="flex items-center gap-1"><Clock className="w-3 h-3 shrink-0" /><span>{__t("Preparación")}: {product.prep_minutes} min · {product.available_today === false ? __t("agotado hoy") : __t("disponible")}</span></li>
        {product.ingredients && <li className="flex items-start gap-1"><Package className="w-3 h-3 shrink-0 mt-0.5" /><span className="line-clamp-2">{product.ingredients}</span></li>}
      </ul>
    );
    if (type === "service") return (
      <ul className="text-[11px] space-y-1 opacity-90">
        <li className="flex items-center gap-1"><MapPin className="w-3 h-3 shrink-0" /><span className="truncate">{__t("Cobertura")}: {product.coverage_zone || "—"}</span></li>
        <li className="flex items-center gap-1"><Clock className="w-3 h-3 shrink-0" /><span className="truncate">{__t("Tiempo")}: {product.eta || "—"}</span></li>
      </ul>
    );
    if (type === "rental") return (
      <ul className="text-[11px] space-y-1 opacity-90">
        <li className="flex items-center gap-1"><KeyRound className="w-3 h-3 shrink-0" /><span>{__t("Por")} {PERIOD_LABEL[product.rental_period] || "período"}{product.deposit ? ` · ${__t("depósito")} $${Number(product.deposit).toLocaleString("en-US")}` : ""}</span></li>
        <li className="flex items-center gap-1"><MapPin className="w-3 h-3 shrink-0" /><span className="truncate">{product.location || "—"}</span></li>
        <li className="flex items-center gap-1"><Clock className="w-3 h-3 shrink-0" /><span className="truncate">{product.availability || "—"}</span></li>
      </ul>
    );
    return (
      <ul className="text-[11px] space-y-1 opacity-90">
        <li className="flex items-center gap-1"><Package className="w-3 h-3 shrink-0" /><span>{product.condition === "used" ? __t("Usado") : product.condition === "refurbished" ? __t("Reacondicionado") : __t("Nuevo")} · {product.stock == null ? __t("stock ilimitado") : `${product.stock} ${__t("en stock")}`}</span></li>
        <li className="flex items-center gap-1"><Truck className="w-3 h-3 shrink-0" /><span>{product.shipping_available ? __t("Envío disponible") : __t("Sin envío · entrega por chat")}</span></li>
      </ul>
    );
  };

  const h = size === "large" ? "h-[440px]" : "h-[300px]";
  return (
    <div className={`[perspective:1200px] ${h} ${className}`} data-testid={`mall-card-${product.id}`}>
      <div className={`relative w-full h-full transition-transform duration-500 [transform-style:preserve-3d] ${flipped ? "[transform:rotateY(180deg)]" : ""}`}>
        {/* Frente */}
        <div className="absolute inset-0 [backface-visibility:hidden] rounded-3xl overflow-hidden bg-card border shadow-sm hover:shadow-lg transition-shadow cursor-pointer group" onClick={() => navigate(listingPath(product))}>
          <div className="relative h-[62%] bg-muted">
            {img ? <img src={img} alt={product.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" loading="lazy" /> : <div className="w-full h-full grid place-items-center text-4xl">{CATEGORY_ICONS[product.category] || "📦"}</div>}
            <span className="absolute top-2 left-2 rounded-full bg-black/60 text-white text-[10px] font-semibold px-2 py-0.5 backdrop-blur" data-testid={`mall-card-type-${product.id}`}>{type === "service" ? <Wrench className="inline w-3 h-3 mr-0.5 -mt-0.5" /> : type === "rental" ? <KeyRound className="inline w-3 h-3 mr-0.5 -mt-0.5" /> : null}{__t(TYPE_LABEL[type])}</span>
            {product.stock_status && !["unlimited", "in_stock"].includes(product.stock_status.state) && <StockBadge status={product.stock_status} className="absolute bottom-2 left-2 shadow" testid={`mall-card-stock-${product.id}`} />}
            <div className="absolute top-2 right-2 flex gap-1">
              <button onClick={save} className="p-1.5 rounded-full bg-white/85 hover:bg-white shadow" title={__t("Guardar")} data-testid={`mall-card-save-${product.id}`}><Heart className={`w-3.5 h-3.5 ${saved ? "fill-red-500 text-red-500" : "text-gray-700"}`} /></button>
              <button onClick={share} className="p-1.5 rounded-full bg-white/85 hover:bg-white shadow" title={__t("Compartir")} data-testid={`mall-card-share-${product.id}`}><Share2 className="w-3.5 h-3.5 text-gray-700" /></button>
            </div>
            {type === "dish" && product.prep_minutes && <span className="absolute bottom-2 left-2 rounded-full bg-white/90 text-black text-[10px] font-semibold px-2 py-1 inline-flex items-center gap-1"><Clock className="w-3 h-3" />{product.prep_minutes} min</span>}
            <button onClick={(e) => { stop(e); setFlipped(true); }} className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-white/90 text-black text-[10px] font-semibold px-2 py-1 shadow hover:bg-white" data-testid={`mall-card-flip-${product.id}`}><RefreshCw className="w-3 h-3" />{__t("Voltear")}</button>
          </div>
          <div className="p-3 h-[38%] flex flex-col">
            <p className="font-bold text-primary text-base leading-tight" data-testid={`mall-card-price-${product.id}`}>{priceLine(product)}</p>
            <h3 className="font-medium text-sm line-clamp-2 mt-0.5 leading-snug">{product.title}</h3>
            <div className="mt-auto flex items-center gap-1.5 text-[11px] text-muted-foreground min-w-0">
              {product.store ? (
                <button onClick={(e) => { stop(e); navigate(`/mall/store/${product.store.id}`); }} className="inline-flex items-center gap-1 min-w-0 hover:text-foreground" data-testid={`mall-card-store-${product.id}`}>
                  {product.store.logo_url ? <img src={product.store.logo_url} alt="" className="w-4 h-4 rounded-full object-cover" /> : <Store className="w-3 h-3" />}<span className="truncate">{product.store.name}</span><ConfirmedBadge store={product.store} size="icon" />
                </button>
              ) : <span className="inline-flex items-center gap-1 min-w-0" data-testid={`mall-card-seller-${product.id}`}><Store className="w-3 h-3" /><span className="truncate">{product.seller?.username ? `@${product.seller.username}` : product.seller?.name || product.seller_name || __t("Vendedor independiente")}</span></span>}
            </div>
          </div>
        </div>
        {/* Reverso */}
        <div className="absolute inset-0 [backface-visibility:hidden] [transform:rotateY(180deg)] rounded-3xl overflow-hidden text-white p-3 flex flex-col" style={{ background: "linear-gradient(160deg, #1c1c1c, #3a1d05 70%, #FF7000)" }}>
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-bold text-sm leading-snug line-clamp-2">{product.title}</h3>
            <button onClick={(e) => { stop(e); setFlipped(false); }} className="p-1.5 rounded-full bg-white/15 hover:bg-white/25 shrink-0" title={__t("Volver")} data-testid={`mall-card-unflip-${product.id}`}><RefreshCw className="w-3.5 h-3.5" /></button>
          </div>
          <p className="text-[10px] opacity-75 truncate">{product.store ? `${__t("Tienda")}: ${product.store.name}${product.store.handle ? ` · @${product.store.handle}` : ""}` : `${__t("Vendedor")}: ${product.seller?.username ? `@${product.seller.username}` : product.seller?.name || "—"}`}</p>
          <p className="text-[11px] opacity-90 mt-1.5 line-clamp-3 leading-snug">{product.description}</p>
          <div className="mt-2"><Detail /></div>
          <p className="mt-auto text-xs font-bold">{priceLine(product)}</p>
          <div className="grid grid-cols-4 gap-1.5 mt-2">
            <button onClick={(e) => { stop(e); navigate(listingPath(product)); }} className="rounded-full bg-white text-black text-[11px] font-semibold py-1.5 inline-flex items-center justify-center gap-1" data-testid={`mall-card-open-${product.id}`}><ExternalLink className="w-3 h-3" />{__t("Ver")}</button>
            <button onClick={chat} disabled={busy} className="rounded-full bg-white/15 text-[11px] font-semibold py-1.5 inline-flex items-center justify-center gap-1 disabled:opacity-60" data-testid={`mall-card-chat-${product.id}`}><MessageCircle className="w-3 h-3" />{__t("Chat")}</button>
            <button onClick={share} className="rounded-full bg-white/15 text-[11px] font-semibold py-1.5 inline-flex items-center justify-center gap-1"><Share2 className="w-3 h-3" />{__t("Enviar")}</button>
            <button onClick={(e) => { stop(e); setQr(true); }} className="rounded-full bg-white/15 text-[11px] font-semibold py-1.5 inline-flex items-center justify-center gap-1" data-testid={`mall-card-qr-${product.id}`}><QrCode className="w-3 h-3" />QR</button>
          </div>
          {product.store && <button onClick={(e) => { stop(e); navigate(`/mall/store/${product.store.id}`); }} className="mt-1.5 text-[10px] underline opacity-80 text-left" data-testid={`mall-card-back-store-${product.id}`}>{__t("Ir a la tienda")} →</button>}
          <p className="text-[9px] opacity-60 mt-1.5 text-center tracking-widest">BRUNO · B-MALL</p>
        </div>
      </div>
      <CardQrSheet open={qr} onClose={() => setQr(false)} endpoint={`${API}/mall/listings/${product.id}/qr`} title={`QR · ${product.title}`} fileName={`bruno-mall-${product.id}.png`} />
    </div>
  );
};

export default MallCard;
