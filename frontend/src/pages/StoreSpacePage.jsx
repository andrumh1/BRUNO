/* Personalizar tienda — el espacio 3D de la tienda en el B-Mall (referencia BRUNO).
   Fachada (sector + tienda independiente o módulo en Mi Mall) · Interior (diseño, tamaño, interior por sector)
   · Ubicación (colocación libre o espacios definidos, burbuja flotante) · Logo, Colores, Materiales, Mobiliario.
   Se guarda en /mall/stores/{id}/space; el B-Mall 3D usa estos valores para la fachada, el tamaño y la burbuja. */
import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, Store, Box, MapPin, Move, LayoutGrid, MessageCircle, Image as ImageIcon, Droplet, Layers, Armchair, Save, ChevronRight, Pencil, Check, Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { brunoToast } from "@/components/bruno/BrunoToast";
import StorePreview3D from "@/components/mall/StorePreview3D";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
// imágenes de referencia: rutas relativas a la app (funcionan en la web, en la app nativa y en la demo)
const IMG = (n) => { try { return new URL(`${process.env.PUBLIC_URL || ""}/mall/designs/${n}.webp`, document.baseURI).href; } catch { return `/mall/designs/${n}.webp`; } };
const SECTORS = [["moda", "Moda"], ["belleza", "Belleza"], ["gastronomia", "Gastronomía"], ["tecnologia", "Tecnología"], ["hogar", "Hogar"], ["servicios", "Servicios"]];
const DESIGNS = [["boutique", "Boutique"], ["galeria", "Galería"], ["estudio", "Estudio"]];
const SIZES = [["compacta", "Compacta"], ["ampliada", "Ampliada"], ["showroom", "Showroom"]];
const MATERIALS = [["marmol", "Mármol"], ["madera", "Madera"], ["concreto", "Concreto"], ["vidrio", "Vidrio"]];
const FURNITURE = [["minimal", "Minimalista"], ["calido", "Cálido"], ["industrial", "Industrial"]];
const ACCENTS = ["#FF7000", "#333333", "#C9A27A", "#2438A8", "#D9A8A2", "#3E8E5A"];
const DEFAULT = { sector: null, kind: "module", size: "compacta", design: "boutique", placement: "free", bubble: false, material: "marmol", furniture: "minimal", accent: "#FF7000" };

/* Tarjeta de opción con imagen (fachadas, interiores, tamaños, diseños) */
function PicCard({ img, label, on, onClick, action, testid }) {
  return (
    <button type="button" onClick={onClick} data-testid={testid}
      className={`relative overflow-hidden rounded-2xl text-left border transition ${on ? "border-[#FF7000] ring-1 ring-[#FF7000]" : "border-white/10"}`}
      style={{ background: "rgba(255,255,255,.04)" }}>
      <img src={img} alt="" className="w-full aspect-[4/3] object-cover" loading="lazy" />
      <div className="flex items-center justify-between gap-2 px-3 py-2.5">
        <span className="text-[15px] font-semibold text-white">{label}</span>
        {action ? <span className="inline-flex items-center gap-1 rounded-full bg-[#FF7000] px-3 py-1 text-[12px] font-semibold text-white">{action}<ChevronRight className="w-3.5 h-3.5" /></span>
          : on && <span className="w-6 h-6 rounded-full bg-[#FF7000] grid place-items-center"><Check className="w-3.5 h-3.5 text-white" /></span>}
      </div>
    </button>
  );
}

function Row({ icon: Icon, label, right, onClick, on, testid }) {
  return (
    <button type="button" onClick={onClick} data-testid={testid}
      className={`w-full flex items-center gap-3 rounded-2xl px-4 h-[58px] text-left border transition ${on ? "border-[#FF7000] bg-[#FF7000]/[0.06]" : "border-white/10 bg-white/[0.04]"}`}>
      <Icon className="w-6 h-6 text-white/90" strokeWidth={1.5} />
      <span className="flex-1 text-[16px] font-medium text-white">{label}</span>
      {right}
    </button>
  );
}
const Radio = ({ on }) => <span className={`w-6 h-6 rounded-full border-2 grid place-items-center ${on ? "border-[#FF7000]" : "border-white/70"}`}>{on && <span className="w-3 h-3 rounded-full bg-[#FF7000]" />}</span>;

export default function StoreSpacePage() {
  const { storeId } = useParams();
  const navigate = useNavigate();
  const { token } = useAuth();
  const [name, setName] = useState("");
  const [sp, setSp] = useState(DEFAULT);
  const [tab, setTab] = useState("ubicacion");
  const [sheet, setSheet] = useState(null);
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [view3d, setView3d] = useState(true);   // vista previa 3D en vivo (así se ve en el B-Mall) o foto de referencia
  const [zoom, setZoom] = useState(null);       // «Ver diseño»: foto grande antes de aplicarlo
  const H = { headers: { Authorization: `Bearer ${token}` } };
  useEffect(() => {
    if (!token) { navigate("/login"); return; }
    axios.get(`${API}/mall/stores/${storeId}/space`, H)
      .then((r) => { setName(r.data.name || ""); setSp({ ...DEFAULT, ...(r.data.space || {}) }); })
      .catch((e) => { if (e?.response?.status === 403) { brunoToast.error(__t("Solo el dueño puede personalizar la tienda")); navigate(`/mall/store/${storeId}`); } })
      .finally(() => setLoaded(true));
  }, [storeId, token]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k, v) => setSp((s) => ({ ...s, [k]: v }));
  const hero = tab === "interior" ? IMG(`interior-${sp.sector || "moda"}`) : sp.kind === "module" && tab === "ubicacion" ? IMG("tipo-modulo") : sp.sector ? IMG(`fachada-${sp.sector}`) : IMG("hero-personalizar");
  const save = async () => {
    setSaving(true);
    try {
      const { sector, kind, size, design, placement, bubble, material, furniture, accent } = sp;
      await axios.put(`${API}/mall/stores/${storeId}/space`, { sector: sector || undefined, kind, size, design, placement, bubble, material, furniture, accent }, H);
      brunoToast.success(__t("Tienda guardada: así se verá en el B-Mall"));
      navigate(-1);
    } catch (e) { brunoToast.error(e?.response?.data?.detail || __t("No se pudo guardar")); }
    finally { setSaving(false); }
  };

  return (
    <div className="min-h-screen pb-32 text-white" style={{ background: "radial-gradient(120% 60% at 50% 0%, #6B5C50 0%, #4A403A 45%, #3A332F 100%)" }} data-testid="store-space-page">
      <header className="relative flex flex-col items-center pt-[calc(env(safe-area-inset-top)+14px)] pb-2">
        <button type="button" onClick={() => navigate(-1)} className="absolute left-3 top-[calc(env(safe-area-inset-top)+14px)] w-11 h-11 grid place-items-center" aria-label={__t("Volver")}><ArrowLeft className="w-7 h-7" strokeWidth={1.6} /></button>
        <Store className="w-8 h-8 text-white" strokeWidth={1.4} />
        <span className="text-[13px] font-semibold tracking-[0.12em]">BRUNO</span>
        <h1 className="mt-3 text-[28px] font-bold tracking-tight">{__t("Personalizar tienda")}</h1>
        {name && <p className="text-[13px] text-white/70">{name}</p>}
      </header>

      <div className="px-4 max-w-[520px] mx-auto">
        <div className="relative">
          {view3d ? (
            <StorePreview3D name={name} space={sp} className="w-full aspect-[16/11] rounded-[22px] overflow-hidden shadow-[0_18px_40px_-18px_rgba(0,0,0,.6)]"
              testid="space-preview-3d" />
          ) : (
            <AnimatePresence mode="wait">
              <motion.img key={hero} src={hero} alt="" initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}
                className="w-full aspect-[16/11] object-cover rounded-[22px] shadow-[0_18px_40px_-18px_rgba(0,0,0,.6)]" />
            </AnimatePresence>
          )}
          <div className="absolute top-3 left-3 flex gap-1 rounded-full bg-black/35 backdrop-blur p-1" role="group">
            <button type="button" onClick={() => setView3d(true)} className={`px-3 h-8 rounded-full text-[12px] font-semibold ${view3d ? "bg-[#FF7000] text-white" : "text-white/85"}`} data-testid="space-view-3d">{__t("Vista 3D en vivo")}</button>
            <button type="button" onClick={() => setView3d(false)} className={`px-3 h-8 rounded-full text-[12px] font-semibold ${!view3d ? "bg-[#FF7000] text-white" : "text-white/85"}`} data-testid="space-view-photo">{__t("Foto")}</button>
          </div>
          {view3d && <span className="absolute bottom-6 right-3 rounded-full bg-black/35 backdrop-blur px-3 py-1 text-[11px] text-white/85">{__t("Así se verá en el B-Mall · gira con el dedo")}</span>}
        </div>

        {/* Fachada · Interior · Ubicación */}
        <div className="mt-[-14px] relative grid grid-cols-3 rounded-[18px] overflow-hidden border border-white/10 bg-[#3B3330]/90 backdrop-blur" role="tablist">
          {[["fachada", __t("Fachada"), Store], ["interior", __t("Interior"), Box], ["ubicacion", __t("Ubicación"), MapPin]].map(([k, l, I]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} data-testid={`space-tab-${k}`}
              className={`flex flex-col items-center gap-1 py-3 text-[15px] font-semibold transition ${tab === k ? "bg-[#FF7000] text-white" : "text-white/85"}`}>
              <I className="w-6 h-6" strokeWidth={1.5} />{l}
            </button>
          ))}
        </div>

        {!loaded && <div className="py-10 grid place-items-center"><Loader2 className="w-6 h-6 animate-spin" /></div>}

        {loaded && tab === "fachada" && (
          <section className="mt-5 space-y-5">
            <div>
              <h2 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-white/60 mb-2">{__t("Tipo de tienda")}</h2>
              <div className="grid grid-cols-2 gap-3">
                <PicCard img={IMG("tipo-independiente")} label={__t("Independiente")} on={sp.kind === "standalone"} onClick={() => set("kind", "standalone")} testid="space-kind-standalone" />
                <PicCard img={IMG("tipo-modulo")} label={__t("Módulo en Mi Mall")} on={sp.kind === "module"} onClick={() => set("kind", "module")} testid="space-kind-module" />
              </div>
            </div>
            <div>
              <h2 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-white/60 mb-2">{__t("Fachada por sector")}</h2>
              <div className="grid grid-cols-2 gap-3">
                {SECTORS.map(([k, l]) => <PicCard key={k} img={IMG(`fachada-${k}`)} label={__t(l)} on={sp.sector === k} onClick={() => set("sector", k)} testid={`space-sector-${k}`} />)}
              </div>
            </div>
          </section>
        )}

        {loaded && tab === "interior" && (
          <section className="mt-5 space-y-5">
            <div>
              <h2 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-white/60 mb-2">{__t("Diseños de tienda")}</h2>
              <div className="space-y-3">
                {DESIGNS.map(([k, l]) => <PicCard key={k} img={IMG(`diseno-${k}`)} label={__t(l)} on={sp.design === k} onClick={() => (sp.design === k ? setView3d(true) : setZoom(k))} action={sp.design === k ? null : __t("Ver diseño")} testid={`space-design-${k}`} />)}
                <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-4 h-[58px]">
                  <Pencil className="w-5 h-5" strokeWidth={1.5} />
                  <span className="flex-1 text-[16px] font-medium">{__t("Diseño a medida")}</span>
                  <a href="mailto:hola@brunocard.com?subject=Dise%C3%B1o%20a%20medida%20B-Mall" className="inline-flex items-center gap-1 rounded-full bg-[#FF7000] px-3.5 py-1.5 text-[13px] font-semibold">{__t("Contactar")}<ChevronRight className="w-3.5 h-3.5" /></a>
                </div>
              </div>
            </div>
            <div>
              <h2 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-white/60 mb-2">{__t("Tamaño de tienda")}</h2>
              <div className="grid grid-cols-3 gap-2">
                {SIZES.map(([k, l]) => <PicCard key={k} img={IMG(`tamano-${k}`)} label={__t(l)} on={sp.size === k} onClick={() => set("size", k)} testid={`space-size-${k}`} />)}
              </div>
            </div>
            <div>
              <h2 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-white/60 mb-2">{__t("Interior por sector")}</h2>
              <div className="grid grid-cols-2 gap-3">
                {SECTORS.map(([k, l]) => <PicCard key={k} img={IMG(`interior-${k}`)} label={__t(l)} on={(sp.sector || "moda") === k} onClick={() => set("sector", k)} testid={`space-interior-${k}`} />)}
              </div>
            </div>
          </section>
        )}

        {loaded && tab === "ubicacion" && (
          <section className="mt-5 space-y-3">
            <Row icon={Move} label={__t("Colocación libre")} on={sp.placement === "free"} onClick={() => set("placement", "free")} right={<Radio on={sp.placement === "free"} />} testid="space-placement-free" />
            <Row icon={LayoutGrid} label={__t("Espacios definidos")} on={sp.placement === "slots"} onClick={() => set("placement", "slots")} right={<Radio on={sp.placement === "slots"} />} testid="space-placement-slots" />
            <div className="h-2" />
            <Row icon={MessageCircle} label={__t("Burbuja flotante")} onClick={() => set("bubble", !sp.bubble)} testid="space-bubble"
              right={<span className="flex items-center gap-2"><span className={`w-12 h-7 rounded-full p-0.5 transition ${sp.bubble ? "bg-[#FF7000]" : "bg-white/25"}`}><span className={`block w-6 h-6 rounded-full bg-white transition-transform ${sp.bubble ? "translate-x-5" : ""}`} /></span><span className="w-7 text-[13px] text-white/75">{sp.bubble ? "ON" : "OFF"}</span></span>} />
          </section>
        )}

        {/* Logo · Colores · Materiales · Mobiliario */}
        {loaded && (
          <div className="mt-5 grid grid-cols-2 gap-3">
            {[["logo", __t("Logo"), ImageIcon], ["colores", __t("Colores"), Droplet], ["materiales", __t("Materiales"), Layers], ["mobiliario", __t("Mobiliario"), Armchair]].map(([k, l, I]) => (
              <button key={k} type="button" onClick={() => (k === "logo" ? navigate(`/mall/store/${storeId}/edit`) : setSheet(sheet === k ? null : k))} data-testid={`space-tile-${k}`}
                className={`flex flex-col items-start gap-2 rounded-2xl border px-4 py-3.5 text-left ${sheet === k ? "border-[#FF7000]" : "border-white/10"} bg-white/[0.05]`}>
                <I className="w-7 h-7" strokeWidth={1.4} />
                <span className="flex w-full items-center justify-between text-[16px] font-medium">{l}<ChevronRight className="w-4 h-4" /></span>
              </button>
            ))}
          </div>
        )}
        {sheet === "colores" && (
          <div className="mt-3 flex flex-wrap gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4" data-testid="space-colors">
            {ACCENTS.map((c) => <button key={c} type="button" onClick={() => set("accent", c)} aria-label={c} className={`w-10 h-10 rounded-full border-2 ${sp.accent === c ? "border-white" : "border-transparent"}`} style={{ background: c }} />)}
          </div>
        )}
        {sheet === "materiales" && (
          <div className="mt-3 grid grid-cols-2 gap-2" data-testid="space-materials">
            {MATERIALS.map(([k, l]) => <Row key={k} icon={Layers} label={__t(l)} on={sp.material === k} onClick={() => set("material", k)} right={<Radio on={sp.material === k} />} />)}
          </div>
        )}
        {sheet === "mobiliario" && (
          <div className="mt-3 space-y-2" data-testid="space-furniture">
            {FURNITURE.map(([k, l]) => <Row key={k} icon={Armchair} label={__t(l)} on={sp.furniture === k} onClick={() => set("furniture", k)} right={<Radio on={sp.furniture === k} />} />)}
          </div>
        )}
      </div>

      {zoom && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm grid place-items-center p-4" onClick={() => setZoom(null)} data-testid="space-design-zoom">
          <div className="w-full max-w-[520px] rounded-[22px] overflow-hidden bg-[#3A332F] border border-white/10" onClick={(e) => e.stopPropagation()}>
            <img src={IMG(`diseno-${zoom}`)} alt="" className="w-full aspect-[4/3] object-cover" />
            <div className="p-4 space-y-3">
              <p className="text-[17px] font-bold">{__t((DESIGNS.find(([k]) => k === zoom) || [])[1] || "")}</p>
              <p className="text-[13px] text-white/70">{__t({ boutique: "Percheros con ropa, maniquí, espejo y mesa de exhibición. Ideal para moda y accesorios.", galeria: "Cuadros iluminados, pedestales y rieles de luz. Ideal para arte, decoración y belleza.", estudio: "Biblioteca, escritorio y sillas para atender. Ideal para servicios, tecnología y oficinas." }[zoom])}</p>
              <div className="flex gap-2">
                <button type="button" onClick={() => setZoom(null)} className="flex-1 h-11 rounded-full border border-white/20 text-[14px] font-semibold">{__t("Cerrar")}</button>
                <button type="button" onClick={() => { set("design", zoom); setZoom(null); setView3d(true); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="flex-1 h-11 rounded-full bg-[#FF7000] text-[14px] font-semibold" data-testid="space-design-apply">{__t("Aplicar diseño")}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="fixed inset-x-0 bottom-0 px-4 pb-[calc(env(safe-area-inset-bottom)+14px)] pt-3" style={{ background: "linear-gradient(180deg, rgba(58,51,47,0), #3A332F 40%)" }}>
        <button type="button" onClick={save} disabled={saving || !loaded} data-testid="space-save"
          className="w-full max-w-[520px] mx-auto flex items-center justify-center gap-2.5 h-14 rounded-[16px] bg-gradient-to-b from-[#FF8A2B] to-[#F06A00] text-[20px] font-bold shadow-[0_12px_26px_-10px_rgba(240,106,0,.8)] disabled:opacity-60">
          {saving ? <Loader2 className="w-6 h-6 animate-spin" /> : <Save className="w-6 h-6" strokeWidth={1.8} />}{__t("Guardar")}
        </button>
      </div>
    </div>
  );
}
