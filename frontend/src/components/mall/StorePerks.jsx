/* Beneficios de cliente de una tienda (igual en el B-Mall 2D y 3D):
   guardar la tienda en Mi B-Mall, ver sus promociones exclusivas (con código para copiar) y contactarla fácil (chat, WhatsApp, llamada).
   Al guardar, el dueño recibe un aviso y la persona entra a su lista de clientes. */
import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { Bookmark, BookmarkCheck, MessageCircle, Phone, Tag, Copy, Gift, X, Sparkles } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";

const API = process.env.REACT_APP_BACKEND_URL + "/api";
const until = (iso) => { try { return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" }); } catch { return ""; } };

export function StorePerks({ store, compact = false, onSavedChange }) {
  const navigate = useNavigate();
  const { token, user } = useAuth();
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const H = { headers: { Authorization: `Bearer ${token}` } };
  const ownerId = store.owner?.id || store.owner_id || store.ownerId;
  const isOwner = !!(user && ownerId && user.id === ownerId) || store.is_owner;
  useEffect(() => {
    if (!token || isOwner) return;
    axios.get(`${API}/mall/stores/${store.id}/promos-for-me`, H).then((r) => setData(r.data)).catch(() => setData({ promos: [], saved: false }));
  }, [store.id, token]); // eslint-disable-line react-hooks/exhaustive-deps
  if (isOwner) return null;
  const c = store.contact || {};
  const wa = c.whatsapp ? `https://wa.me/${String(c.whatsapp).replace(/[^0-9]/g, "")}` : null;
  const saved = !!data?.saved;
  const toggleSave = async () => {
    if (!token) return navigate("/login");
    setBusy(true);
    try {
      if (saved) await axios.delete(`${API}/mall/saved-stores/${store.id}`, H); else await axios.post(`${API}/mall/saved-stores/${store.id}`, {}, H);
      setData((d) => ({ ...(d || { promos: [] }), saved: !saved }));
      onSavedChange?.(!saved);
      brunoToast.success(saved ? __t("Quitada de Mi B-Mall") : __t("Guardada en Mi B-Mall: ahora eres cliente de la tienda"));
    } catch { brunoToast.error(__t("No se pudo guardar la tienda")); }
    setBusy(false);
  };
  const chat = async () => {
    if (!token) return navigate("/login");
    if (!ownerId) return;
    try { const r = await axios.post(`${API}/chats?participant_id=${encodeURIComponent(ownerId)}`, {}, H); navigate(`/chat/${r.data.id}`); }
    catch { brunoToast.error(__t("No se pudo abrir el chat")); }
  };
  const copy = async (code) => { try { await navigator.clipboard.writeText(code); brunoToast.success(__t("Código copiado")); } catch { brunoToast.info(code); } };
  const promos = data?.promos || [];

  return (
    <section className={`rounded-2xl border bg-card/80 backdrop-blur ${compact ? "p-3" : "p-4"} min-w-0`} data-testid="store-perks">
      <div className="flex items-start gap-3 min-w-0">
        <span className="shrink-0 w-10 h-10 rounded-xl grid place-items-center text-white bg-gradient-to-br from-[#FF7000] to-[#ff9a3d]"><Gift className="w-5 h-5" /></span>
        <div className="min-w-0 flex-1">
          <h3 className="font-bold text-sm leading-tight">{saved ? __t("Eres cliente de esta tienda") : __t("Hazte cliente de esta tienda")}</h3>
          <p className="text-xs text-muted-foreground mt-0.5">{saved ? __t("Recibes sus promociones exclusivas, avisos de novedades y contacto directo.") : __t("Guárdala en tu B-Mall y recibe promociones exclusivas, avisos de novedades y contacto directo.")}</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={toggleSave} className={`inline-flex items-center gap-1.5 h-9 px-4 rounded-full text-xs font-bold transition active:scale-[.98] ${saved ? "bg-muted text-foreground" : "bg-[#FF7000] text-white"}`} data-testid="store-perks-save">
          {saved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}{saved ? __t("Guardada en Mi B-Mall") : __t("Guardar en Mi B-Mall")}
        </button>
        {ownerId && <button type="button" onClick={chat} className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full border text-xs font-semibold hover:bg-muted" data-testid="store-perks-chat"><MessageCircle className="w-4 h-4" />{__t("Chat")}</button>}
        {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full border text-xs font-semibold hover:bg-muted" data-testid="store-perks-wa"><MessageCircle className="w-4 h-4" />WhatsApp</a>}
        {c.phone && <a href={`tel:${c.phone}`} className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full border text-xs font-semibold hover:bg-muted" data-testid="store-perks-call"><Phone className="w-4 h-4" />{__t("Llamar")}</a>}
      </div>
      {promos.length > 0 && (
        <div className="mt-3 space-y-2" data-testid="store-perks-promos">
          <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground inline-flex items-center gap-1"><Sparkles className="w-3.5 h-3.5 text-[#FF7000]" />{__t("Tus promociones")}</p>
          {promos.map((p) => (
            <div key={p.id} className="rounded-xl border border-[#FF7000]/30 bg-[#FF7000]/5 p-3 min-w-0">
              <div className="flex items-start gap-2 min-w-0">
                <Tag className="w-4 h-4 text-[#FF7000] shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold break-words">{p.title}</p>
                  <p className="text-xs text-muted-foreground break-words">{p.message}</p>
                  <p className="text-[11px] text-muted-foreground mt-1">{__t("Válida hasta")} {until(p.expires_at)}</p>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {p.code && <button type="button" onClick={() => copy(p.code)} className="inline-flex items-center gap-1 h-8 px-3 rounded-full bg-[#FF7000] text-white text-xs font-bold" data-testid={`store-perks-code-${p.id}`}><Copy className="w-3.5 h-3.5" />{p.code}</button>}
                {p.product_id && <button type="button" onClick={() => navigate(`/mall/p/${p.product_id}`)} className="inline-flex items-center h-8 px-3 rounded-full border text-xs font-semibold hover:bg-muted">{__t("Ver producto")}</button>}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/* Hoja para el B-Mall 3D (sobre el mundo, encima de la barra inferior). */
export function StorePerksSheet({ store, onClose, onSavedChange }) {
  useEffect(() => { const k = (e) => { if (e.key === "Escape") onClose?.(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  if (!store) return null;
  return createPortal(
    <div className="fixed inset-0 z-[10000] flex items-end sm:items-center justify-center bg-black/40" onClick={onClose} data-testid="store-perks-sheet">
      <div className="w-full sm:max-w-md max-h-[85vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#FBF6F0] dark:bg-[#1C1917] p-4" style={{ paddingBottom: "max(16px, var(--content-bottom, 0px))" }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3 gap-2">
          <p className="font-bold truncate">{store.name}</p>
          <button type="button" onClick={onClose} className="w-9 h-9 rounded-full grid place-items-center hover:bg-muted" aria-label={__t("Cerrar")}><X className="w-5 h-5" /></button>
        </div>
        <StorePerks store={store} compact onSavedChange={onSavedChange} />
      </div>
    </div>,
    document.body,
  );
}
