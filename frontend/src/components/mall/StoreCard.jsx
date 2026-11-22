/* TARJETA DE TIENDA (mismo sistema de tarjetas BRUNO): se voltea, se guarda (seguir), se comparte con enlace propio y QR.
   Frente = el encabezado del perfil (misma plantilla + acento). Reverso = datos y accesos: perfil en el MALL, catálogo/menú, ubicación, contacto. */
import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { RefreshCw, Share2, QrCode, Store, MapPin, UtensilsCrossed, MessageCircle, Heart, Clock, Phone, Navigation, Layers } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";
import { StoreHeader } from "./StoreHeader";
import { ConfirmedBadge } from "./ConfirmedBadge";
import { CardQrSheet } from "./CardQrSheet";
import { storeDesign } from "./storeDesign";
import { RatingBadge } from "./StoreReviews";
import { FollowNotifyPrompt } from "./FollowNotifyPrompt";
import { storePath, storeShareLink } from "./mallCatalog";

const API = process.env.REACT_APP_BACKEND_URL + "/api";
const DAY = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"][new Date().getDay()];

export const StoreCard = ({ store, size = "grid", className = "", onFollowChange }) => {
  const navigate = useNavigate();
  const { token } = useAuth();
  const [flipped, setFlipped] = useState(false);
  const [qr, setQr] = useState(false);
  const [following, setFollowing] = useState(!!store.is_following);
  const [askNotify, setAskNotify] = useState(false);
  const design = storeDesign(store);
  const stop = (e) => { e.stopPropagation(); e.preventDefault(); };
  const isRest = store.kind === "restaurant";
  const share = async (e) => { stop(e); const url = storeShareLink(store); try { if (navigator.share) await navigator.share({ title: store.name, text: `${store.name} · MALL de BRUNO`, url }); else { await navigator.clipboard.writeText(url); brunoToast.success(__t("Enlace copiado")); } } catch (err) { if (err?.name !== "AbortError") brunoToast.error(__t("No se pudo compartir. Copia el enlace desde el QR.")); } };
  const follow = async (e) => {
    stop(e);
    if (!token) return navigate("/login");
    try { const r = await axios.post(`${API}/mall/stores/${store.id}/follow`, {}, { headers: { Authorization: `Bearer ${token}` } }); setFollowing(r.data.following); onFollowChange?.(r.data); if (r.data.following) setAskNotify(true); else brunoToast.success(__t("Dejaste de seguir la tienda")); }
    catch { brunoToast.error(__t("No se pudo seguir la tienda")); }
  };
  const chat = async (e) => {
    stop(e);
    if (!token) return navigate("/login");
    const uid = store.owner?.id || store.owner_id;
    if (!uid) return;
    try { const r = await axios.post(`${API}/chats?participant_id=${uid}`, {}, { headers: { Authorization: `Bearer ${token}` } }); navigate(`/chat/${r.data.id}`); }
    catch { brunoToast.error(__t("No se pudo abrir el chat")); }
  };
  const go = (e, to) => { stop(e); navigate(to); };
  const today = store.hours?.[DAY];
  const h = size === "large" ? "h-[480px]" : "h-[320px]";
  const accent = design.colors.accent;

  return (
    <div className={`[perspective:1200px] ${h} ${className}`} data-testid={`store-card-${store.id}`}>
      <div className={`relative w-full h-full transition-transform duration-500 [transform-style:preserve-3d] ${flipped ? "[transform:rotateY(180deg)]" : ""}`}>
        {/* Frente: misma identidad que el perfil */}
        <div className="absolute inset-0 [backface-visibility:hidden] rounded-3xl overflow-hidden cursor-pointer group shadow-lg" onClick={() => navigate(storePath(store))} data-testid={`store-card-front-${store.id}`}>
          <StoreHeader store={store} compact className="h-full" radius={24}>
            <div className="flex items-center justify-between gap-2 mt-auto">
              <span className="text-[10px] tracking-widest opacity-70">BRUNO · MALL</span>
              <div className="flex gap-1">
                <button onClick={follow} className="p-1.5 rounded-full bg-white/85 hover:bg-white shadow" title={__t("Seguir")} data-testid={`store-card-follow-${store.id}`}><Heart className={`w-3.5 h-3.5 ${following ? "fill-red-500 text-red-500" : "text-gray-700"}`} /></button>
                <button onClick={share} className="p-1.5 rounded-full bg-white/85 hover:bg-white shadow" title={__t("Compartir")} data-testid={`store-card-share-${store.id}`}><Share2 className="w-3.5 h-3.5 text-gray-700" /></button>
                <button onClick={(e) => { stop(e); setFlipped(true); }} className="inline-flex items-center gap-1 rounded-full bg-white/90 text-gray-800 text-[10px] font-semibold px-2 py-1 shadow hover:bg-white" data-testid={`store-card-flip-${store.id}`}><RefreshCw className="w-3 h-3" />{__t("Voltear")}</button>
              </div>
            </div>
          </StoreHeader>
        </div>
        {/* Reverso */}
        <div className="absolute inset-0 [backface-visibility:hidden] [transform:rotateY(180deg)] rounded-3xl overflow-hidden text-white p-4 flex flex-col" style={{ background: `linear-gradient(160deg, #141414, #2a2a2a 55%, ${accent})` }} data-testid={`store-card-back-${store.id}`}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="font-bold text-sm leading-snug truncate">{store.name}</h3>
              <p className="text-[11px] opacity-80 truncate">@{store.handle || store.slug} · {store.kind_label}</p>
            </div>
            <button onClick={(e) => { stop(e); setFlipped(false); }} className="p-1.5 rounded-full bg-white/15 hover:bg-white/25 shrink-0" title={__t("Volver")} data-testid={`store-card-unflip-${store.id}`}><RefreshCw className="w-3.5 h-3.5" /></button>
          </div>
          <div className="flex items-center gap-2 mt-1.5"><ConfirmedBadge store={store} size="xs" light /><RatingBadge store={store} light /></div>
          {store.description && <p className="text-[11px] opacity-90 mt-2 line-clamp-3 leading-snug">{store.description}</p>}
          <ul className="text-[11px] space-y-1 opacity-90 mt-2">
            {(store.address || store.location) && <li className="flex items-center gap-1"><MapPin className="w-3 h-3 shrink-0" /><span className="truncate">{[store.address, store.location].filter(Boolean).join(" · ")}</span></li>}
            {store.hours && <li className="flex items-center gap-1"><Clock className="w-3 h-3 shrink-0" /><span>{__t("Hoy")}: {today?.length ? today.map((r) => `${r.open}–${r.close}`).join(", ") : __t("cerrado")}</span></li>}
            {store.contact?.phone && <li className="flex items-center gap-1"><Phone className="w-3 h-3 shrink-0" /><span>{store.contact.phone}</span></li>}
            <li className="flex items-center gap-1">{isRest ? <UtensilsCrossed className="w-3 h-3 shrink-0" /> : <Store className="w-3 h-3 shrink-0" />}<span>{store.listings_count || 0} {isRest ? __t("platos") : __t("publicaciones")}{store.owner?.name ? ` · ${__t("de")} ${store.owner.name}` : ""}</span></li>
          </ul>
          <div className="mt-auto grid grid-cols-2 gap-1.5 pt-3">
            <button onClick={(e) => go(e, storePath(store))} className="rounded-full bg-white text-black text-[11px] font-semibold py-1.5 inline-flex items-center justify-center gap-1" data-testid={`store-card-open-${store.id}`}><Store className="w-3 h-3" />{__t("Ver perfil")}</button>
            <button onClick={(e) => go(e, `${storePath(store)}?tab=catalog`)} className="rounded-full bg-white/15 text-[11px] font-semibold py-1.5 inline-flex items-center justify-center gap-1" data-testid={`store-card-catalog-${store.id}`}><Layers className="w-3 h-3" />{isRest ? __t("Menú") : __t("Catálogo")}</button>
            <button onClick={(e) => go(e, store.geo ? `${storePath(store)}?tab=location` : `${storePath(store)}?tab=info`)} className="rounded-full bg-white/15 text-[11px] font-semibold py-1.5 inline-flex items-center justify-center gap-1" data-testid={`store-card-location-${store.id}`}><Navigation className="w-3 h-3" />{__t("Ubicación")}</button>
            <button onClick={chat} className="rounded-full bg-white/15 text-[11px] font-semibold py-1.5 inline-flex items-center justify-center gap-1" data-testid={`store-card-chat-${store.id}`}><MessageCircle className="w-3 h-3" />{__t("Contactar")}</button>
          </div>
          <div className="flex items-center justify-between mt-2">
            <button onClick={(e) => { stop(e); setQr(true); }} className="inline-flex items-center gap-1 text-[10px] opacity-80 hover:opacity-100" data-testid={`store-card-qr-${store.id}`}><QrCode className="w-3 h-3" />QR</button>
            <button onClick={share} className="inline-flex items-center gap-1 text-[10px] opacity-80 hover:opacity-100"><Share2 className="w-3 h-3" />{__t("Compartir")}</button>
            <span className="text-[9px] opacity-60 tracking-widest">BRUNO · MALL</span>
          </div>
        </div>
      </div>
      <CardQrSheet open={qr} onClose={() => setQr(false)} endpoint={`${API}/mall/stores/${store.id}/qr`} title={`QR · ${store.name}`} fileName={`bruno-tienda-${store.handle || store.id}.png`} />
      {askNotify && <FollowNotifyPrompt store={store} token={token} onClose={() => setAskNotify(false)} />}
    </div>
  );
};

export default StoreCard;
