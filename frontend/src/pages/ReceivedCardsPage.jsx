import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { motion } from "framer-motion";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { downloadVCard } from "@/pages/TransferReceivePage";
import { ArrowLeft, Contact, Loader2, Nfc, Send, Trash2, Wallet, ShoppingBag, Store, Bookmark, Tag } from "lucide-react";
import ShareCardToChatSheet from "@/components/chat/ShareCardToChatSheet";
import { t as __t, getLanguage, dateLocale } from "@/contexts/LanguageContext";

const API = process.env.REACT_APP_BACKEND_URL + "/api";

const VIA = { purchase: { label: "Compra", Icon: ShoppingBag, cls: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" }, sale: { label: "Venta", Icon: Tag, cls: "bg-sky-500/10 text-sky-700 dark:text-sky-300" }, saved: { label: "Guardada", Icon: Bookmark, cls: "bg-amber-500/10 text-amber-700 dark:text-amber-300" }, follow: { label: "Sigues", Icon: Store, cls: "bg-primary/10 text-primary" } };
const fmtPrice = (p) => (p == null ? "" : `$${Number(p).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);

/** Pestaña MALL de la billetera: tarjetas de producto/servicio compradas, vendidas o guardadas + tiendas que sigo. */
const MallWallet = ({ data, navigate }) => {
  if (data === null) return <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
  if (!data.items.length && !data.stores.length) {
    return (
      <div className="text-center py-16 px-6" data-testid="wallet-mall-empty">
        <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-3"><ShoppingBag className="w-7 h-7 text-primary" /></div>
        <p className="font-semibold">{__t("Aún no tienes tarjetas del MALL")}</p>
        <p className="text-sm text-muted-foreground mt-1">{__t("Lo que compres, vendas o guardes en el MALL aparecerá aquí como tarjeta, junto con las tiendas que sigues.")}</p>
        <Button className="mt-4 rounded-full" onClick={() => navigate("/mall")} data-testid="wallet-mall-go">{__t("Ir al MALL")}</Button>
      </div>
    );
  }
  return (
    <div className="space-y-3" data-testid="wallet-mall">
      {data.items.map((it, i) => {
        const l = it.listing; const accent = l.store?.design?.accent || "#FF7000";
        return (
          <motion.div key={it.product_id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.04 }} className="rounded-2xl border bg-card overflow-hidden flex" data-testid={`wallet-listing-${it.product_id}`}>
            <div className="w-2" style={{ background: accent }} />
            <button className="flex-1 flex items-center gap-3 p-3 text-left min-w-0" onClick={() => navigate(l.url)}>
              {l.image ? <img src={l.image} alt="" className="w-12 h-12 rounded-xl object-cover shrink-0" /> : <div className="w-12 h-12 rounded-xl grid place-items-center shrink-0" style={{ background: `${accent}22` }}><ShoppingBag className="w-5 h-5" style={{ color: accent }} /></div>}
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-sm truncate">{l.title}</p>
                <p className="text-xs text-muted-foreground truncate">{fmtPrice(l.price)}{l.store ? ` · ${l.store.name}` : ""}{l.status !== "active" ? ` · ${__t("ya no disponible")}` : ""}</p>
                <div className="flex flex-wrap gap-1 mt-1">{it.via.map((v) => { const m = VIA[v]; return <span key={v} className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${m.cls}`} data-testid={`wallet-via-${v}`}><m.Icon className="w-3 h-3" />{__t(m.label)}</span>; })}</div>
              </div>
            </button>
          </motion.div>
        );
      })}
      {data.stores.length > 0 && <p className="text-[11px] uppercase tracking-wide text-muted-foreground px-1 pt-2">{__t("Tiendas que sigues")}</p>}
      {data.stores.map((s) => (
        <button key={s.store.id} className="w-full rounded-2xl border bg-card p-3 flex items-center gap-3 text-left" onClick={() => navigate(s.store.url)} data-testid={`wallet-store-${s.store.id}`}>
          <div className="w-12 h-12 rounded-xl overflow-hidden grid place-items-center shrink-0" style={{ background: `${s.store.design?.accent || "#FF7000"}22` }}>{s.store.logo_url ? <img src={s.store.logo_url} alt="" className="w-full h-full object-cover" /> : <Store className="w-5 h-5 text-primary" />}</div>
          <div className="min-w-0 flex-1"><p className="font-semibold text-sm truncate">{s.store.name}</p><p className="text-xs text-muted-foreground truncate">@{s.store.handle} · {__t(s.store.kind_label)}</p></div>
          <span className="text-xs font-semibold text-primary shrink-0">{__t("Ver tarjeta")}</span>
        </button>
      ))}
    </div>
  );
};

/** /wallet — Billetera de tarjetas: recibidas (NFC / QR / enlace) y tarjetas del MALL (compradas, vendidas, guardadas). */
export default function ReceivedCardsPage() {
  const navigate = useNavigate();
  const { token } = useAuth();
  const [cards, setCards] = useState(null);
  const [mall, setMall] = useState(null);
  const [shareCard, setShareCard] = useState(null);
  const [tab, setTab] = useState(() => (new URLSearchParams(window.location.search).get("tab") === "mall" ? "mall" : "received"));

  useEffect(() => {
    axios.get(`${API}/transfer/received/mine`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => setCards(Array.isArray(r.data) ? r.data : Array.isArray(r.data?.cards) ? r.data.cards : [])).catch(() => setCards([]));
    axios.get(`${API}/mall/wallet`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => setMall(r.data)).catch(() => setMall({ items: [], stores: [], counts: {} }));
  }, [token]);

  const remove = async (id) => {
    try { await axios.delete(`${API}/transfer/received/${id}`, { headers: { Authorization: `Bearer ${token}` } }); setCards((p) => p.filter((c) => c.id !== id)); brunoToast.success(__t("Tarjeta quitada")); } catch { /* ignore */ }
  };

  return (
    <div className="min-h-screen bg-background pb-28" data-testid="received-cards-page">
      <div className="sticky top-0 z-20 flex items-center gap-2 px-3 h-14 bg-background/80 backdrop-blur border-b">
        <Button variant="ghost" size="icon" className="rounded-full" onClick={() => navigate(-1)} data-testid="wallet-back-btn"><ArrowLeft className="w-5 h-5" /></Button>
        <h1 className="font-bold flex items-center gap-2"><Wallet className="w-4 h-4 text-primary" /> {__t("Billetera de tarjetas")}</h1>
        <Button size="sm" className="ml-auto rounded-full h-8 text-xs" onClick={() => navigate("/recibir")} data-testid="wallet-receive-btn"><Nfc className="w-3.5 h-3.5 mr-1" /> {__t("Recibir")}</Button>
      </div>
      <div className="max-w-md mx-auto px-4 pt-3">
        <div className="flex gap-1 rounded-full bg-muted p-1" role="tablist" data-testid="wallet-tabs">
          <button role="tab" aria-selected={tab === "received"} onClick={() => setTab("received")} className={`flex-1 h-9 rounded-full text-xs font-semibold transition-colors ${tab === "received" ? "bg-background shadow" : "text-muted-foreground"}`} data-testid="wallet-tab-received">{__t("Recibidas")}{cards?.length ? ` · ${cards.length}` : ""}</button>
          <button role="tab" aria-selected={tab === "mall"} onClick={() => setTab("mall")} className={`flex-1 h-9 rounded-full text-xs font-semibold transition-colors ${tab === "mall" ? "bg-background shadow" : "text-muted-foreground"}`} data-testid="wallet-tab-mall">MALL{mall?.items?.length || mall?.stores?.length ? ` · ${mall.items.length + mall.stores.length}` : ""}</button>
        </div>
      </div>
      {tab === "mall" && <div className="max-w-md mx-auto px-4 pt-4"><MallWallet data={mall} navigate={navigate} /></div>}
      <div className={`max-w-md mx-auto px-4 pt-4 space-y-3 ${tab === "mall" ? "hidden" : ""}`}>
        {cards === null ? <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div> :
          cards.length === 0 ? (
            <div className="text-center py-16 px-6">
              <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-3"><Nfc className="w-7 h-7 text-primary" /></div>
              <p className="font-semibold">{__t("Aún no has recibido tarjetas")}</p>
              <p className="text-sm text-muted-foreground mt-1">{__t("Cuando alguien acerque su teléfono al tuyo o escanees su QR, la tarjeta aparecerá aquí.")}</p>
            </div>
          ) : cards.map((c, i) => {
            const color = c.background_color || "#FF7000";
            return (
              <motion.div key={c.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="rounded-2xl border bg-card overflow-hidden flex" data-testid={`received-card-${c.id}`}>
                <div className="w-2" style={{ background: color }} />
                <button className="flex-1 flex items-center gap-3 p-3 text-left" onClick={() => navigate(`/c/${c.id}`)}>
                  {c.avatar_url ? <img src={c.avatar_url} alt={c.title} className="w-12 h-12 rounded-xl object-cover" /> : <div className="w-12 h-12 rounded-xl text-white font-black flex items-center justify-center" style={{ background: color }}>{(c.title || "?")[0]}</div>}
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-sm truncate">{c.title}</p>
                    <p className="text-xs text-muted-foreground truncate">{c.subtitle || c.card_type}</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">{__t("De")} {c.sender?.name} · {new Date(c.received_at).toLocaleDateString(dateLocale(), { day: "2-digit", month: "short" })}{c.via?.startsWith("nfc") ? " · NFC" : ""}</p>
                  </div>
                </button>
                <div className="flex flex-col justify-center pr-2 gap-0.5">
                  <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full text-primary" onClick={() => setShareCard(c)} aria-label={__t("Reenviar a un chat")} data-testid={`received-share-${c.id}`}><Send className="w-4 h-4" /></Button>
                  <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full" onClick={() => downloadVCard(c)} aria-label={__t("Añadir a contactos")} data-testid={`received-vcard-${c.id}`}><Contact className="w-4 h-4" /></Button>
                  <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full text-muted-foreground hover:text-red-500" onClick={() => remove(c.id)} aria-label={__t("Quitar")} data-testid={`received-remove-${c.id}`}><Trash2 className="w-4 h-4" /></Button>
                </div>
              </motion.div>
            );
          })}
      </div>
      <ShareCardToChatSheet card={shareCard} isOpen={!!shareCard} onClose={() => setShareCard(null)} token={token} />
    </div>
  );
}
