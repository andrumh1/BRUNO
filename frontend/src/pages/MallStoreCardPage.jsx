/* Tarjeta pública de una TIENDA del MALL (enlace compartible + QR, abre sin sesión): tarjeta grande que se voltea + ir al perfil. */
import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import { ArrowLeft, Store, Share2, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import BrunoLoader from "@/components/bruno/BrunoLoader";
import { BrunoHeaderMark } from "@/components/bruno/BrunoLogo";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { useAuth } from "@/contexts/AuthContext";
import { t as __t } from "@/contexts/LanguageContext";
import { StoreCard } from "@/components/mall/StoreCard";
import { storePath, storeShareLink } from "@/components/mall/mallCatalog";

const API = process.env.REACT_APP_BACKEND_URL + "/api";

export default function MallStoreCardPage() {
  const { storeId } = useParams();
  const navigate = useNavigate();
  const { user, token } = useAuth();
  const [s, setS] = useState(null);
  const [err, setErr] = useState(false);
  useEffect(() => { axios.get(`${API}/mall/stores/${storeId}/card`, token ? { headers: { Authorization: `Bearer ${token}` } } : {}).then((r) => setS(r.data)).catch(() => setErr(true)); }, [storeId, token]);
  if (err) return <div className="min-h-screen grid place-items-center p-6 text-center"><div><p className="font-semibold">{__t("Esta tienda ya no está disponible")}</p><Button variant="outline" className="mt-3 rounded-full" onClick={() => navigate("/mall")}>{__t("Ir al MALL")}</Button></div></div>;
  if (!s) return <BrunoLoader />;
  const share = async () => { const url = storeShareLink(s); try { if (navigator.share) await navigator.share({ title: s.name, url }); else { await navigator.clipboard.writeText(url); brunoToast.success(__t("Enlace copiado")); } } catch { /* cancel */ } };
  return (
    <div className="min-h-screen bg-background pb-24" data-testid="store-card-page">
      <div className="sticky top-0 z-30 bg-background/95 backdrop-blur border-b"><div className="max-w-md mx-auto px-4 py-3 flex items-center gap-3"><Button variant="ghost" size="icon" onClick={() => navigate(user ? -1 : "/mall")}><ArrowLeft className="w-5 h-5" /></Button><h1 className="text-lg font-bold flex-1 flex items-center gap-2"><BrunoHeaderMark />MALL</h1><Button variant="ghost" size="icon" onClick={share} data-testid="store-card-page-share"><Share2 className="w-5 h-5" /></Button></div></div>
      <div className="max-w-md mx-auto px-4 py-6 space-y-4">
        <StoreCard store={s} size="large" />
        <Button className="w-full rounded-full" size="lg" onClick={() => navigate(storePath(s))} data-testid="store-card-page-open"><Store className="w-4 h-4 mr-2" />{__t("Ver perfil completo en el MALL")}</Button>
        {s.show_on_map && s.geo?.lat != null && (
          <Button variant="outline" className="w-full rounded-full" size="lg" onClick={() => navigate(user ? `/map?store=${s.id}` : `/login?next=${encodeURIComponent(`/map?store=${s.id}`)}`)} data-testid="store-card-page-map"><MapPin className="w-4 h-4 mr-2" />{__t("Ver en el mapa")}{s.address ? <span className="ml-1 text-muted-foreground font-normal truncate max-w-[50%]">· {s.address}</span> : null}</Button>
        )}
        {!user && <p className="text-center text-xs text-muted-foreground">{__t("¿Aún no tienes BRUNO?")} <button className="text-primary font-semibold" onClick={() => navigate("/register")}>{__t("Crea tu cuenta gratis")}</button></p>}
      </div>
    </div>
  );
}
