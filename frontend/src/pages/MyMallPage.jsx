/**
 * Mi B-Mall — las tiendas que la persona guardó. Cada tarjeta enlaza a la tienda publicada del negocio,
 * así al volver se ve su catálogo actual (el servidor devuelve siempre los datos de hoy).
 */
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { ArrowLeft, Bookmark, DoorOpen, Store, ShoppingBag } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function MyMallPage() {
  const navigate = useNavigate();
  const { token } = useAuth();
  const [stores, setStores] = useState(null);
  const H = { headers: { Authorization: `Bearer ${token}` } };
  const load = () => axios.get(`${API}/mall/saved-stores`, H).then((r) => setStores(r.data.stores || [])).catch(() => setStores([]));
  useEffect(() => { if (token) load(); }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  const remove = async (s) => {
    setStores((list) => list.filter((x) => x.id !== s.id));
    try { await axios.delete(`${API}/mall/saved-stores/${s.id}`, H); brunoToast.success(__t("Quitada de Mi B-Mall")); } catch { load(); }
  };
  return (
    <div className="min-h-screen bg-background pb-28" data-testid="my-bmall-page">
      <header className="sticky top-0 z-10 bg-background/85 backdrop-blur-xl border-b border-border/50">
        <div className="max-w-2xl mx-auto px-3 py-2 min-h-14 flex items-center gap-2">
          <button type="button" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate("/my-profile"))} className="w-10 h-10 rounded-full grid place-items-center hover:bg-muted" aria-label={__t("Volver")}><ArrowLeft className="w-5 h-5" /></button>
          <div className="flex-1 min-w-0">
            <h1 className="font-bold text-lg leading-tight">{__t("Mi B-Mall")}</h1>
            <p className="text-xs text-muted-foreground leading-snug">{__t("Tus tiendas guardadas, siempre con su catálogo actual")}</p>
          </div>
          <Button variant="outline" size="sm" className="rounded-full" onClick={() => navigate("/mall/cart")}><ShoppingBag className="w-4 h-4 mr-1" />{__t("Carrito")}</Button>
        </div>
      </header>
      <main className="max-w-2xl mx-auto px-3 pt-4">
        {stores === null ? (
          <div className="grid gap-3">{[0, 1, 2].map((i) => <div key={i} className="h-24 rounded-2xl bruno-skeleton" />)}</div>
        ) : stores.length === 0 ? (
          <div className="text-center py-16 px-6" data-testid="my-bmall-empty">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-primary/10 grid place-items-center mb-4"><Bookmark className="w-7 h-7 text-primary" /></div>
            <h2 className="font-bold text-lg">{__t("Aún no guardas tiendas")}</h2>
            <p className="text-sm text-muted-foreground mt-1">{__t("Entra a una tienda en el B-Mall y toca «Guardar tienda» para tenerla aquí.")}</p>
            <Button className="mt-5 rounded-full" onClick={() => navigate("/mall")}>{__t("Explorar el B-Mall")}</Button>
          </div>
        ) : (
          <ul className="grid gap-3">
            {stores.map((s) => (
              <li key={s.id} className="rounded-2xl border border-border/60 bg-card p-3 flex gap-3 items-center" data-testid={`my-bmall-store-${s.id}`}>
                <div className="w-16 h-16 rounded-2xl overflow-hidden bg-muted grid place-items-center shrink-0">
                  {s.logo ? <img src={s.logo} alt="" className="w-full h-full object-cover" /> : <Store className="w-6 h-6 text-muted-foreground" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold truncate">{s.name}</p>
                  <p className="text-xs text-muted-foreground truncate">{s.available ? `${s.products_count} ${s.products_count === 1 ? __t("producto") : __t("productos")}` : __t("La tienda no está disponible por ahora")}{s.category ? ` · ${s.category}` : ""}</p>
                  <div className="flex gap-2 mt-2">
                    <Button size="sm" className="rounded-full h-9" disabled={!s.available} onClick={() => navigate(`/mall?store=${encodeURIComponent(s.id)}&enter=1`)} data-testid={`my-bmall-enter-${s.id}`}><DoorOpen className="w-4 h-4 mr-1" />{__t("Entrar")}</Button>
                    <Button size="sm" variant="outline" className="rounded-full h-9" onClick={() => navigate(`/mall/store/${s.id}`)}>{__t("Ver catálogo")}</Button>
                  </div>
                </div>
                <button type="button" onClick={() => remove(s)} className="w-10 h-10 rounded-full grid place-items-center text-primary hover:bg-primary/10" aria-label={__t("Quitar de Mi B-Mall")} title={__t("Quitar de Mi B-Mall")}><Bookmark className="w-5 h-5 fill-current" /></button>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
