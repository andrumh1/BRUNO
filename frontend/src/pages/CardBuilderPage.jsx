import React, { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ensureCardFonts } from "@/lib/fonts";
import axios from "axios";
import { ArrowLeft, Undo2, Redo2, Smartphone, Tablet, Monitor, Eye, Rocket, Check, Loader2, AlertCircle, Type, Image as ImageIcon, Share2, Palette, LayoutGrid, Sparkles, ListChecks } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { useAuth } from "@/contexts/AuthContext";
import { useCardBuilder } from "@/hooks/useCardBuilder";
import BrunoLoader from "@/components/bruno/BrunoLoader";
import CardRenderer from "@/components/cards/CardRenderer";
import PresetPicker from "@/components/cards/builder/PresetPicker";
import ContentPanel from "@/components/cards/builder/ContentPanel";
import MediaPanel from "@/components/cards/builder/MediaPanel";
import SocialPanel from "@/components/cards/builder/SocialPanel";
import DesignPanel from "@/components/cards/builder/DesignPanel";
import ComponentsPanel, { EffectsPanel } from "@/components/cards/builder/ComponentsPanel";
import TypeFieldsPanel from "@/components/cards/builder/TypeFieldsPanel";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";
import { PremiumPurchaseSheet } from "@/components/cards/PremiumPurchaseSheet";
import { isPremiumPreset, premiumTemplate, PREMIUM_PRICE_USD, PREMIUM_PRICE_OCTO_A } from "@/lib/premiumTemplates";
import CardTypeCatalog from "@/components/cards/CardTypeCatalog";
import { ActivationSheet } from "@/components/cards/ActivationSheet";
import SubcardsPanel from "@/components/cards/builder/SubcardsPanel";
import { useFeatures } from "@/hooks/useFeatures";
import { Layers, BadgeCheck } from "lucide-react";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

/** Barra de estado de la plantilla premium elegida: vista previa completa con sello; se publica solo tras comprarla. */
const PremiumBar = ({ preset, licensed, onBuy }) => {
  const tpl = premiumTemplate(preset);
  if (!tpl) return null;
  return (
    <div className={`px-3 sm:px-5 py-2 text-xs flex items-center gap-2 border-b ${licensed ? "bg-emerald-500/10 border-emerald-500/20" : "bg-amber-400/15 border-amber-400/30"}`} data-testid="premium-bar" data-licensed={licensed ? "1" : "0"}>
      <Sparkles className={`w-4 h-4 shrink-0 ${licensed ? "text-emerald-600" : "text-amber-600"}`} />
      <span className="flex-1 min-w-0 truncate">{licensed ? <><b>{__t(tpl.name)}</b> · {__t("plantilla premium activa en esta tarjeta")}</> : <><b>{__t("Vista previa Premium")}</b> · {__t(tpl.name)} · {__t("se publica al comprarla")} · US$ {PREMIUM_PRICE_USD} / {PREMIUM_PRICE_OCTO_A} {__t("Oro")}</>}</span>
      {!licensed && <Button size="sm" className="rounded-full h-8" onClick={onBuy} data-testid="premium-bar-buy">{__t("Comprar")}</Button>}
    </div>
  );
};

const TABS = [
  { id: "content", label: __t("Contenido"), Icon: Type }, { id: "media", label: __t("Multimedia"), Icon: ImageIcon }, { id: "social", label: __t("Redes"), Icon: Share2 },
  { id: "design", label: __t("Diseño"), Icon: Palette }, { id: "components", label: __t("Componentes"), Icon: LayoutGrid }, { id: "effects", label: __t("Efectos"), Icon: Sparkles }, { id: "type", label: __t("Campos del tipo"), Icon: ListChecks },
  { id: "subcards", label: __t("Subtarjetas"), Icon: Layers, feature: "subcards" },
];

const PAID_TYPES = ["evento", "invitacion", "empresarial", "oferta_trabajo", "busqueda_personal", "solicitud_servicio", "antesala"];

/** Barra de activación (tipos de pago): estado real del derecho de esta tarjeta y acceso al resumen de pago. */
const ActivationBar = ({ entitled, onActivate, cardType }) => (
  <div className={`px-3 sm:px-5 py-2 text-xs flex items-center gap-2 border-b ${entitled ? "bg-emerald-500/10 border-emerald-500/20" : "bg-primary/10 border-primary/20"}`} data-testid="activation-bar" data-entitled={entitled ? "1" : "0"}>
    <BadgeCheck className={`w-4 h-4 shrink-0 ${entitled ? "text-emerald-600" : "text-primary"}`} />
    <span className="flex-1 min-w-0 truncate">{entitled ? <><b>{__t("Tarjeta activada")}</b> · {__t("publica, comparte y edita sin cobros adicionales")}</> : <><b>{__t("Activación única")}</b> · {__t("esta tarjeta")} ({__t(cardType)}) {__t("se publica al activarla")} · US$ 5 / 500 {__t("Oro")}</>}</span>
    {!entitled && <Button size="sm" className="rounded-full h-8" onClick={onActivate} data-testid="activation-bar-activate">{__t("Activar")}</Button>}
  </div>
);
const DEVICES = [{ id: "mobile", w: 390, Icon: Smartphone }, { id: "tablet", w: 720, Icon: Tablet }, { id: "desktop", w: 1080, Icon: Monitor }];

const SaveStatus = ({ status }) => {
  const map = { saving: ["Guardando…", Loader2, "animate-spin"], saved: ["Guardado", Check, "text-emerald-500"], dirty: ["Cambios sin guardar", null, ""], error: ["Error al guardar", AlertCircle, "text-destructive"], idle: ["Guardado automático", null, ""] };
  const [label, Icon, cls] = map[status] || map.idle;
  return <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground" data-testid="save-status" data-status={status}>{Icon && <Icon className={`w-3.5 h-3.5 ${cls}`} />}{__t(label)}</span>;
};

const Preview = ({ card, device, setDevice, isNew, showDevices = true }) => (
  <div className="flex flex-col items-center gap-4 w-full" data-testid="live-preview">
    {showDevices && <div className="inline-flex rounded-full border border-border bg-background/70 p-1" data-testid="device-toggle">
      {DEVICES.map(({ id, Icon }) => <button key={id} type="button" onClick={() => setDevice(id)} className={`w-9 h-8 rounded-full flex items-center justify-center transition-colors ${device === id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`} data-testid={`device-${id}`}><Icon className="w-4 h-4" /></button>)}
    </div>}
    <div className="w-full transition-[max-width] duration-300" style={{ maxWidth: DEVICES.find((d) => d.id === device).w }}>
      <CardRenderer data={card} design={card.card_design} cardId={isNew ? null : card.id} onChat={() => {}} />
    </div>
  </div>
);

export default function CardBuilderPage() {
  ensureCardFonts();
  const { cardId } = useParams();
  const navigate = useNavigate();
  const { token } = useAuth();
  const orderId = new URLSearchParams(window.location.search).get("order");
  const packageId = new URLSearchParams(window.location.search).get("package");
  const saveToPackage = async () => {
    if (!canPublish) { brunoToast.error(__t("Escribe un nombre o título")); setTab("content"); return; }
    const id = await b.save(); if (!id) return;
    brunoToast.success(__t("Tarjeta del paquete guardada")); navigate(`/asesores/paquete/${packageId}`);
  };
  const b = useCardBuilder({ cardId, token, onCreated: (id) => navigate(`/cards/${id}/edit`, { replace: true }) });
  const features = useFeatures();
  const [tab, setTab] = useState(() => (["content", "media", "social", "design", "components", "effects", "type", "subcards"].includes(new URLSearchParams(window.location.search).get("tab")) ? new URLSearchParams(window.location.search).get("tab") : "content"));
  const [typeStep, setTypeStep] = useState(() => !cardId && !new URLSearchParams(window.location.search).get("type") && !orderId && !packageId && !localStorage.getItem("bruno_pending_template"));
  const [activate, setActivate] = useState(false);
  const [entitlement, setEntitlement] = useState(undefined); // undefined = sin consultar
  const [subcardsPreview, setSubcardsPreview] = useState(null);
  const loadEntitlement = useCallback((id) => { if (!id || !token) return; axios.get(`${API}/card-activation/cards/${id}`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => setEntitlement(r.data)).catch(() => {}); }, [token]);
  useEffect(() => { loadEntitlement(b.id); }, [b.id, loadEntitlement]);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("activated") === "1" && b.id) { loadEntitlement(b.id); brunoToast.success(__t("Pago recibido: tu tarjeta está activada. Ya puedes publicarla.")); }
  }, [b.id, loadEntitlement]);
  useEffect(() => { const h = () => setActivate(true); window.addEventListener("bruno:activation-required", h); return () => window.removeEventListener("bruno:activation-required", h); }, []);
  const [device, setDevice] = useState("mobile");
  const [mobilePreview, setMobilePreview] = useState(false);
  const [styleStep, setStyleStep] = useState(!cardId);
  const [licenses, setLicenses] = useState([]);
  const [buy, setBuy] = useState(null); // template id en compra
  const loadLicenses = useCallback((id) => { if (!id || !token) return; axios.get(`${API}/premium-templates/licenses`, { params: { card_id: id }, headers: { Authorization: `Bearer ${token}` } }).then((r) => setLicenses(r.data.licenses || [])).catch(() => {}); }, [token]);
  useEffect(() => { loadLicenses(b.id); }, [b.id, loadLicenses]);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("premium") === "1" && b.id) { loadLicenses(b.id); brunoToast.success(__t("Pago recibido: tu plantilla premium ya está activa en esta tarjeta")); }
  }, [b.id, loadLicenses]);
  useEffect(() => { const h = () => setBuy(b.card?.card_design?.preset || null); window.addEventListener("bruno:premium-required", h); return () => window.removeEventListener("bruno:premium-required", h); }, [b.card]);
  const openBuy = async () => {
    const tpl = b.card?.card_design?.preset;
    let id = b.id;
    if (!id) { id = await b.save(); if (!id) { brunoToast.error(__t("Guarda la tarjeta antes de comprar la plantilla")); return; } }
    setBuy(tpl);
  };

  if (b.status === "loading" || !b.card) return b.error ? <div className="min-h-screen flex items-center justify-center text-center p-6"><div><AlertCircle className="w-10 h-10 mx-auto text-destructive mb-3" /><p className="font-semibold">{b.error}</p><Button className="mt-4" onClick={() => navigate("/my-profile")}>{__t("Volver")}</Button></div></div> : <BrunoLoader />;
  const { card } = b;
  const canPublish = !!card.title?.trim();
  const preset = card.card_design?.preset;
  const premiumActive = isPremiumPreset(preset);
  const premiumLicensed = premiumActive && licenses.some((l) => l.template_id === preset);
  const premiumCtx = { active: premiumActive, licensed: premiumLicensed, licenses, onBuy: openBuy };
  const paidType = features.paid_cards && PAID_TYPES.includes(card.card_type) && !orderId && !packageId;
  const showActivation = paidType && entitlement?.required;
  const previewCard = features.subcards && subcardsPreview?.length ? { ...card, __subcards_preview: subcardsPreview.map((s) => ({ id: s.id, kind: s.kind, title: s.config?.title, description: s.config?.description, image: s.config?.image, state: s.state, ends_at: s.config?.ends_at, limit: s.config?.limit, used: s.used, cta_label: s.config?.cta_label, cta_url: s.config?.cta_url === "chat" ? "/chat" : s.config?.cta_url, public_fields: {} })) } : card;

  const sendForApproval = async () => {
    if (!canPublish) { brunoToast.error(__t("Escribe un nombre o título antes de enviar")); setTab("content"); return; }
    const id = await b.save();
    if (!id) return;
    try {
      const r = await axios.post(`${process.env.REACT_APP_BACKEND_URL}/api/bruno-service/orders/${orderId}/send-review`, {}, { headers: { Authorization: `Bearer ${token}` } });
      brunoToast.success(`Enviada para aprobación (versión ${r.data.version})`);
      navigate(`/admin/pedidos/${orderId}`);
    } catch (e) { brunoToast.error(e.response?.data?.detail || "No se pudo enviar para aprobación"); }
  };

  const publish = async () => {
    if (!canPublish) { brunoToast.error(__t("Escribe un nombre o título antes de publicar")); setTab("content"); return; }
    if (premiumActive && !premiumLicensed) { brunoToast.error(__t("Esta plantilla premium se publica al comprarla para esta tarjeta")); await openBuy(); return; }
    if (paidType && entitlement && entitlement.required && !entitlement.entitled) { if (!b.id) await b.save(); setActivate(true); return; }
    const id = await b.publish();
    if (id) { brunoToast.success(card.is_draft ? __t("¡Tarjeta publicada!") : __t("Cambios guardados")); navigate(`/c/${id}`); }
  };

  const panel = {
    content: <ContentPanel card={card} update={b.update} design={card.card_design} token={token} />, media: <MediaPanel card={card} update={b.update} token={token} design={card.card_design} updateDesign={b.updateDesign} premium={premiumCtx} />, social: <SocialPanel card={card} update={b.update} />,
    design: <DesignPanel card={card} design={card.card_design} setPreset={b.setPreset} updateDesign={b.updateDesign} resetDesign={b.resetDesign} premium={premiumCtx} />,
    components: <ComponentsPanel design={card.card_design} updateDesign={b.updateDesign} />, effects: <EffectsPanel design={card.card_design} updateDesign={b.updateDesign} />,
    type: <TypeFieldsPanel card={card} update={b.update} />,
    subcards: <SubcardsPanel cardId={b.id} cardType={card.card_type} token={token} onChange={setSubcardsPreview} saveCard={b.save} />,
  }[tab];
  const tabs = TABS.filter((t) => !t.feature || features[t.feature]);

  return (
    <div className="min-h-screen bg-background pb-28 lg:pb-0" data-testid="card-builder-page">
      <header className="sticky top-0 z-30 border-b border-border/70 bg-background/80 backdrop-blur-xl">
        <div className="px-3 sm:px-5 h-14 flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => (orderId ? navigate(`/admin/pedidos/${orderId}`) : packageId ? navigate(`/asesores/paquete/${packageId}`) : navigate(-1))} data-testid="builder-back-btn"><ArrowLeft className="w-5 h-5" /></Button>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold leading-tight tracking-tight">{orderId ? "Pedido · tarjeta en preparación" : packageId ? __t("Paquete · tarjeta del cliente") : __t("BRUNO Card Builder")}</div>
            <SaveStatus status={b.status} />
          </div>
          <div className="hidden sm:flex items-center gap-1 mr-1">
            <Button variant="ghost" size="icon" onClick={b.undo} disabled={!b.canUndo} title={__t("Deshacer")} data-testid="undo-btn"><Undo2 className="w-4 h-4" /></Button>
            <Button variant="ghost" size="icon" onClick={b.redo} disabled={!b.canRedo} title={__t("Rehacer")} data-testid="redo-btn"><Redo2 className="w-4 h-4" /></Button>
          </div>
          {packageId ? (
            <Button onClick={saveToPackage} className="rounded-full" disabled={b.status === "saving"} data-testid="save-package-btn"><Rocket className="w-4 h-4 mr-1.5" />{__t("Guardar y volver")}</Button>
          ) : orderId ? (
            <Button onClick={sendForApproval} className="rounded-full" disabled={b.status === "saving"} data-testid="send-approval-btn"><Rocket className="w-4 h-4 mr-1.5" />{__t("Enviar para aprobación")}</Button>
          ) : (
            <Button onClick={publish} className="rounded-full" disabled={b.status === "saving"} data-testid="publish-btn"><Rocket className="w-4 h-4 mr-1.5" />{card.is_draft ? __t("Publicar") : __t("Guardar y ver")}</Button>
          )}
        </div>
        {premiumActive && <PremiumBar preset={preset} licensed={premiumLicensed} onBuy={openBuy} />}
        {showActivation && !typeStep && <ActivationBar entitled={entitlement.entitled} cardType={card.card_type} onActivate={async () => { if (!b.id) await b.save(); setActivate(true); }} />}
      </header>
      <PremiumPurchaseSheet open={!!buy} onOpenChange={(o) => !o && setBuy(null)} templateId={buy} cardId={b.id} cardLabel={card.title || __t("esta tarjeta")} onPurchased={() => loadLicenses(b.id)} />
      <ActivationSheet open={activate && !!b.id} onOpenChange={(o) => !o && setActivate(false)} cardId={b.id} onActivated={() => { loadEntitlement(b.id); }} />

      {typeStep ? (
        <div className="max-w-5xl mx-auto px-4 py-6 lg:py-10" data-testid="type-step">
          <CardTypeCatalog onPick={(type) => { b.update({ card_type: type }); setTypeStep(false); }} />
        </div>
      ) : styleStep ? (
        <div className="max-w-5xl mx-auto px-4 py-6 lg:py-10 grid lg:grid-cols-[1fr_380px] gap-8 items-start" data-testid="style-step">
          <div>
            <PresetPicker value={card.card_design.preset} onPick={b.setPreset} data={card} licenses={licenses.map((l) => l.template_id)} />
            <div className="mt-6 flex items-center gap-3">
              <Button size="lg" className="rounded-full" onClick={() => setStyleStep(false)} data-testid="use-style-btn"><Check className="w-4 h-4 mr-1.5" />{__t("Usar este estilo")}</Button>
              <span className="text-xs text-muted-foreground">{__t("Podrás cambiarlo todo después.")}</span>
            </div>
          </div>
          <div className="hidden lg:block lg:sticky lg:top-20"><CardRenderer data={card} design={card.card_design} /></div>
        </div>
      ) : (
        <div className="lg:grid lg:grid-cols-[minmax(380px,460px)_1fr] lg:h-[calc(100vh-56px)]">
          {/* Editor */}
          <div className="lg:overflow-y-auto lg:border-r border-border/60">
            <div className="sticky top-14 lg:top-0 z-20 bg-background/85 backdrop-blur-xl border-b border-border/60">
              <div className="flex gap-1 px-3 py-2 overflow-x-auto no-scrollbar" data-testid="builder-tabs">
                {tabs.map(({ id, label, Icon }) => (
                  <button key={id} type="button" onClick={() => setTab(id)} className={`shrink-0 inline-flex items-center gap-1.5 h-9 px-3 rounded-full text-xs font-semibold transition-colors ${tab === id ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted"}`} data-testid={`tab-${id}`}><Icon className="w-3.5 h-3.5" />{label}</button>
                ))}
              </div>
            </div>
            <div className="p-3 sm:p-4 pb-32 lg:pb-4">{panel}</div>
          </div>
          {/* Live preview (desktop) */}
          <div className="hidden lg:flex lg:overflow-y-auto p-8 justify-center bg-[radial-gradient(ellipse_at_top,rgba(255,106,0,0.08),transparent_60%)]">
            <Preview card={previewCard} device={device} setDevice={setDevice} isNew={b.isNew} />
          </div>
        </div>
      )}

      {/* Mobile: floating preview + undo/redo */}
      {!styleStep && !typeStep && (
        <div className="lg:hidden fixed bottom-20 inset-x-3 z-40 flex items-center justify-between gap-2 rounded-full border border-border bg-background/90 backdrop-blur p-1.5 shadow-lg" data-testid="builder-mobile-bar">
          <div className="flex gap-1">
            <button type="button" onClick={b.undo} disabled={!b.canUndo} className="w-10 h-10 rounded-full flex items-center justify-center disabled:opacity-30" data-testid="undo-btn-mobile"><Undo2 className="w-4 h-4" /></button>
            <button type="button" onClick={b.redo} disabled={!b.canRedo} className="w-10 h-10 rounded-full flex items-center justify-center disabled:opacity-30" data-testid="redo-btn-mobile"><Redo2 className="w-4 h-4" /></button>
          </div>
          <Button onClick={() => setMobilePreview(true)} className="rounded-full h-10 px-5" data-testid="mobile-preview-btn"><Eye className="w-4 h-4 mr-2" />{__t("Vista previa")}</Button>
        </div>
      )}
      <Sheet open={mobilePreview} onOpenChange={setMobilePreview}>
        <SheetContent side="bottom" className="h-[92vh] overflow-y-auto rounded-t-3xl p-4 pt-8" data-testid="mobile-preview-sheet">
          <Preview card={previewCard} device="mobile" setDevice={() => {}} isNew={b.isNew} showDevices={false} />
        </SheetContent>
      </Sheet>
    </div>
  );
}
