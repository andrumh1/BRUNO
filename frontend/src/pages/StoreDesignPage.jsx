/* Diseño del perfil de tienda: elige una PLANTILLA oficial de tarjetas BRUNO (misma galería) + color de acento.
   Vista previa en vivo del encabezado del perfil y de la tarjeta de tienda: ambos muestran exactamente el mismo diseño. */
import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import { ArrowLeft, Check, Loader2, Palette } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import BrunoLoader from "@/components/bruno/BrunoLoader";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";
import PresetPicker from "@/components/cards/builder/PresetPicker";
import { StoreHeader } from "@/components/mall/StoreHeader";
import { StoreCard } from "@/components/mall/StoreCard";
import { ACCENT_SWATCHES } from "@/components/mall/mallCatalog";
import { DEFAULT_STORE_DESIGN } from "@/components/mall/storeDesign";

const API = process.env.REACT_APP_BACKEND_URL + "/api";

export default function StoreDesignPage() {
  const { storeId } = useParams();
  const navigate = useNavigate();
  const { token } = useAuth();
  const [store, setStore] = useState(null);
  const [design, setDesign] = useState(DEFAULT_STORE_DESIGN);
  const [saving, setSaving] = useState(false);
  const H = { headers: { Authorization: `Bearer ${token}` } };
  useEffect(() => {
    if (!token) return navigate("/login");
    axios.get(`${API}/mall/stores/${storeId}`, H).then((r) => { if (!r.data.is_owner) return navigate(`/mall/store/${storeId}`); setStore(r.data); setDesign({ ...DEFAULT_STORE_DESIGN, ...(r.data.design || {}) }); }).catch(() => navigate("/mall/my-stores"));
  }, [storeId, token]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!store) return <BrunoLoader />;
  const preview = { ...store, design };
  const save = async () => {
    setSaving(true);
    try { await axios.put(`${API}/mall/stores/${store.id}/design`, design, H); brunoToast.success(__t("Diseño aplicado a tu perfil y a tu tarjeta de tienda")); navigate(`/mall/store/${store.id}`); }
    catch (e) { brunoToast.error(e?.response?.data?.detail || __t("No se pudo guardar el diseño")); } finally { setSaving(false); }
  };
  return (
    <div className="min-h-screen bg-background pb-28" data-testid="store-design-page">
      <div className="sticky top-0 z-30 bg-background/90 backdrop-blur border-b"><div className="max-w-3xl mx-auto px-4 py-3 flex items-center gap-3"><Button variant="ghost" size="icon" onClick={() => navigate(-1)}><ArrowLeft className="w-5 h-5" /></Button><h1 className="text-lg font-bold flex-1 flex items-center gap-2"><Palette className="w-5 h-5 text-primary" />{__t("Diseño de la tienda")}</h1><Button className="rounded-full" onClick={save} disabled={saving} data-testid="store-design-save">{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Check className="w-4 h-4 mr-1" />{__t("Aplicar")}</>}</Button></div></div>
      <div className="max-w-3xl mx-auto px-4 py-5 space-y-7">
        <section data-testid="store-design-preview">
          <h2 className="text-sm font-bold mb-1">{__t("Vista previa en vivo")}</h2>
          <p className="text-xs text-muted-foreground mb-3">{__t("Lo que ves en la tarjeta es lo que se ve en el perfil: el mismo diseño en ambos lados.")}</p>
          <div className="grid md:grid-cols-[1fr_280px] gap-4 items-start">
            <div><p className="text-[11px] uppercase tracking-wide text-muted-foreground mb-1.5">{__t("Encabezado del perfil")}</p><StoreHeader store={preview} data-testid="design-preview-header" /></div>
            <div><p className="text-[11px] uppercase tracking-wide text-muted-foreground mb-1.5">{__t("Tarjeta de tienda")}</p><StoreCard store={preview} /></div>
          </div>
        </section>
        <section data-testid="store-design-accent">
          <h2 className="text-sm font-bold mb-2">{__t("Color de acento")}</h2>
          <div className="flex flex-wrap items-center gap-2">
            {ACCENT_SWATCHES.map((c) => <button key={c} type="button" onClick={() => setDesign({ ...design, accent: c })} className={`w-9 h-9 rounded-full border-2 transition-transform hover:scale-105 ${design.accent.toUpperCase() === c ? "border-foreground scale-110" : "border-white shadow"}`} style={{ backgroundColor: c }} aria-label={c} data-testid={`accent-${c.slice(1)}`} />)}
            <label className="inline-flex items-center gap-2 text-xs rounded-full border px-3 h-9"><input type="color" value={design.accent} onChange={(e) => setDesign({ ...design, accent: e.target.value.toUpperCase() })} className="w-6 h-6 rounded-full border-0 bg-transparent p-0" data-testid="accent-custom" />{design.accent}</label>
          </div>
        </section>
        <section data-testid="store-design-presets">
          <PresetPicker value={design.preset} onPick={(id) => setDesign({ ...design, preset: id })} data={{ title: store.name, subtitle: `@${store.handle || store.slug}`, avatar_url: store.logo_url, banner_url: store.banner_url }} />
        </section>
        <Button className="w-full rounded-full" size="lg" onClick={save} disabled={saving} data-testid="store-design-save-bottom">{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : __t("Aplicar a perfil y tarjeta")}</Button>
      </div>
    </div>
  );
}
