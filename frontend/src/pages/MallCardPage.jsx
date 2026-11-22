/* Tarjeta pública de una publicación del MALL (enlace compartible, abre sin sesión): tarjeta grande estilo BRUNO + ir a la compra. */
import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import { ArrowLeft, ShoppingBag, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import BrunoLoader from "@/components/bruno/BrunoLoader";
import { BrunoHeaderMark } from "@/components/bruno/BrunoLogo";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { useAuth } from "@/contexts/AuthContext";
import { t as __t } from "@/contexts/LanguageContext";
import { MallCard } from "@/components/mall/MallCard";
import { listingPath, shareLink } from "@/components/mall/mallCatalog";

const API = process.env.REACT_APP_BACKEND_URL + "/api";

export default function MallCardPage() {
  const { productId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [p, setP] = useState(null);
  const [err, setErr] = useState(false);
  useEffect(() => { axios.get(`${API}/marketplace/products/${productId}`).then((r) => setP(r.data)).catch(() => setErr(true)); }, [productId]);
  if (err) return <div className="min-h-screen grid place-items-center p-6 text-center"><div><p className="font-semibold">{__t("Esta publicación ya no está disponible")}</p><Button variant="outline" className="mt-3 rounded-full" onClick={() => navigate("/mall")}>{__t("Ir al MALL")}</Button></div></div>;
  if (!p) return <BrunoLoader />;
  const share = async () => { const url = shareLink(p); try { if (navigator.share) await navigator.share({ title: p.title, url }); else { await navigator.clipboard.writeText(url); brunoToast.success(__t("Enlace copiado")); } } catch { /* cancel */ } };
  return (
    <div className="min-h-screen bg-background pb-24" data-testid="mall-card-page">
      <div className="sticky top-0 z-30 bg-background/95 backdrop-blur border-b"><div className="max-w-md mx-auto px-4 py-3 flex items-center gap-3"><Button variant="ghost" size="icon" onClick={() => navigate(user ? -1 : "/mall")}><ArrowLeft className="w-5 h-5" /></Button><h1 className="text-lg font-bold flex-1 flex items-center gap-2"><BrunoHeaderMark />MALL</h1><Button variant="ghost" size="icon" onClick={share} data-testid="mall-card-page-share"><Share2 className="w-5 h-5" /></Button></div></div>
      <div className="max-w-md mx-auto px-4 py-6 space-y-4">
        <MallCard product={p} size="large" />
        <Button className="w-full rounded-full" size="lg" onClick={() => navigate(listingPath(p))} data-testid="mall-card-page-open"><ShoppingBag className="w-4 h-4 mr-2" />{__t("Ver y comprar en el MALL")}</Button>
        {!user && <p className="text-center text-xs text-muted-foreground">{__t("¿Aún no tienes BRUNO?")} <button className="text-primary font-semibold" onClick={() => navigate("/register")}>{__t("Crea tu cuenta gratis")}</button></p>}
      </div>
    </div>
  );
}
