import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ensureCardFonts } from "@/lib/fonts";
import axios from "axios";
import { History, ArrowLeft, Undo2, Redo2, Smartphone, Tablet, Monitor, Eye, Rocket, Check, Loader2, AlertCircle, Type, Image as ImageIcon, Share2, Palette, LayoutGrid, Sparkles, ListChecks, Save, MoreVertical, Trash2, LogOut, WifiOff, RotateCcw, Layers, BadgeCheck, CloudOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import VersionsSheet from "@/components/cards/builder/VersionsSheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useAuth } from "@/contexts/AuthContext";
import { useCardBuilder, hasUserContent, readBackup } from "@/hooks/useCardBuilder";
import AntesalaTemplatePicker from "@/components/cards/builder/AntesalaTemplatePicker";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import BrunoLoader from "@/components/bruno/BrunoLoader";
import CardRenderer from "@/components/cards/CardRenderer";
import PresetPicker from "@/components/cards/builder/PresetPicker";
import ContentPanel from "@/components/cards/builder/ContentPanel";
import MediaPanel from "@/components/cards/builder/MediaPanel";
import SocialPanel from "@/components/cards/builder/SocialPanel";
import DesignPanel from "@/components/cards/builder/DesignPanel";
import ComponentsPanel, { EffectsPanel } from "@/components/cards/builder/ComponentsPanel";
import TypeFieldsPanel from "@/components/cards/builder/TypeFieldsPanel";
import { EditorErrorBoundary } from "@/components/cards/builder/EditorErrorBoundary";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t, useLanguage } from "@/contexts/LanguageContext";
import { PremiumPurchaseSheet } from "@/components/cards/PremiumPurchaseSheet";
import { isPremiumPreset, premiumTemplate, PREMIUM_PRICE_USD, PREMIUM_PRICE_OCTO_A } from "@/lib/premiumTemplates";
import CardTypeCatalog from "@/components/cards/CardTypeCatalog";
import { ActivationSheet } from "@/components/cards/ActivationSheet";
import SubcardsPanel from "@/components/cards/builder/SubcardsPanel";
import { useFeatures } from "@/hooks/useFeatures";
import { CARD_TYPES, applyPreset } from "@/lib/cardDesign";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const TAB_IDS = ["content", "media", "social", "design", "components", "effects", "type", "subcards"];
const posKey = (id) => `bruno_editor_pos:${id || "new"}`;
const readPos = (id) => { try { return JSON.parse(localStorage.getItem(posKey(id)) || "null"); } catch { return null; } };
const writePos = (id, pos) => { try { localStorage.setItem(posKey(id), JSON.stringify(pos)); } catch { /* ignore */ } };
const typeLabel = (type) => __t(CARD_TYPES.find((x) => x.value === type)?.label || type);
const hhmm = (d) => (d ? new Date(d).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "");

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

/** Barra de activación (tipos de pago): estado real del derecho de esta tarjeta y precio calculado por el servidor. */
const ActivationBar = ({ entitlement, onActivate, cardType }) => {
  const { language: lang } = useLanguage();
  const entitled = entitlement.entitled;
  const tot = entitlement.totals;
  const price = tot ? `${tot.local?.label ? `${tot.local.label} · ` : ""}${tot.usd_label} / ${tot.octo_a} ${__t("Oro")}` : "";
  return (
    <div className={`px-3 sm:px-5 py-2 text-xs flex items-center gap-2 border-b ${entitled ? "bg-emerald-500/10 border-emerald-500/20" : "bg-primary/10 border-primary/20"}`} data-testid="activation-bar" data-entitled={entitled ? "1" : "0"}>
      <BadgeCheck className={`w-4 h-4 shrink-0 ${entitled ? "text-emerald-600" : "text-primary"}`} />
      <span className="flex-1 min-w-0 truncate">{entitled ? <><b>{__t("Tarjeta activada")}</b> · {__t("publica, comparte y edita sin cobros adicionales")}</> : <><b>{__t("Activación única")}</b> · {__t("Tarjeta")} {entitlement.type_name?.[lang] || typeLabel(cardType)} · {__t("se publica al activarla")}{price ? ` · ${price}` : ""}</>}</span>
      {!entitled && <Button size="sm" className="rounded-full h-8" onClick={onActivate} data-testid="activation-bar-activate">{__t("Activar")}</Button>}
    </div>
  );
};
/** Gancho de diagnóstico (QA): localStorage.bruno_debug_throw = "<tab>" provoca un fallo controlado en esa pestaña para probar el límite de error. */
const DebugThrow = ({ tab }) => { if (typeof localStorage !== "undefined" && localStorage.getItem("bruno_debug_throw") === tab) throw new Error(`debug throw · ${tab}`); return null; };

const DEVICES = [{ id: "mobile", w: 390, Icon: Smartphone }, { id: "tablet", w: 720, Icon: Tablet }, { id: "desktop", w: 1080, Icon: Monitor }];

/** Indicador real del borrador: Guardando… · Borrador guardado · hh:mm · sin conexión (copia local) · error con reintento. */
const SaveStatus = ({ status, savedAt, draft, onRetry }) => {
  const when = savedAt ? ` · ${hhmm(savedAt)}` : "";
  const map = {
    saving: [__t("Guardando…"), Loader2, "animate-spin"],
    saved: [(draft ? __t("Borrador guardado") : __t("Guardado")) + when, Check, "text-emerald-500"],
    dirty: [__t("Cambios sin guardar"), null, ""],
    offline: [__t("Sin conexión · copia local guardada"), WifiOff, "text-amber-500"],
    error: [__t("No se pudo guardar · copia local guardada"), CloudOff, "text-destructive"],
    idle: [__t("Guardado automático"), null, ""],
  };
  const [label, Icon, cls] = map[status] || map.idle;
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground min-w-0" data-testid="save-status" data-status={status}>
      {Icon && <Icon className={`w-3.5 h-3.5 shrink-0 ${cls}`} />}<span className="truncate">{label}</span>
      {(status === "error" || status === "offline") && <button type="button" onClick={onRetry} className="inline-flex items-center gap-0.5 font-semibold text-primary underline-offset-2 hover:underline shrink-0" data-testid="save-retry-btn"><RotateCcw className="w-3 h-3" />{__t("Reintentar")}</button>}
    </span>
  );
};

/**
 * Editor en hoja deslizable (teléfono y tablet): la tarjeta en vivo queda de fondo y el editor se sube o se baja con el dedo
 * (mínimo · medio · máximo). Todos los botones de crear/editar tarjeta de BRUNO abren este mismo editor.
 */
const SNAPS = [0.16, 0.5, 0.88];
function EditorSheet({ header, children, onHeight }) {
  const vh = () => (window.visualViewport?.height || window.innerHeight);
  const [snap, setSnap] = useState(() => { try { const v = Number(localStorage.getItem("bruno_editor_snap")); return SNAPS.includes(v) ? v : 0.5; } catch { return 0.5; } });
  const [h, setH] = useState(() => vh() * snap);
  const drag = React.useRef(null);
  useEffect(() => { const on = () => setH(vh() * snap); window.addEventListener("resize", on); return () => window.removeEventListener("resize", on); }, [snap]);
  useEffect(() => { onHeight?.(h); }, [h]); // eslint-disable-line react-hooks/exhaustive-deps
  const go = (s2) => { setSnap(s2); setH(vh() * s2); try { localStorage.setItem("bruno_editor_snap", String(s2)); } catch { /* ignore */ } };
  // toda la barra superior (incluidas pestañas y deshacer) sirve para arrastrar arriba/abajo; un toque fuera de un botón cambia de altura
  const handlers = React.useRef({});
  const dragged = React.useRef(false); // tras arrastrar, el toque final no activa la pestaña
  const down = (e) => {
    if (e.target.closest("input,select,textarea")) return;
    dragged.current = false;
    drag.current = { y: e.clientY, x: e.clientX, h0: h, t: performance.now(), id: e.pointerId, on: false, btn: Boolean(e.target.closest("button,a")) };
    // el gesto sigue aunque el dedo salga de la barra (sin capturar el puntero, así los botones conservan su toque)
    const mv = (ev) => handlers.current.move?.(ev);
    const end = (ev) => { if (ev.pointerId !== e.pointerId) return; window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", end); window.removeEventListener("pointercancel", end); handlers.current.up?.(ev); };
    window.addEventListener("pointermove", mv);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };
  const move = (e) => {
    const d = drag.current; if (!d || d.id !== e.pointerId) return;
    if (!d.on) {
      const dy = Math.abs(e.clientY - d.y); const dx = Math.abs(e.clientX - d.x);
      if (dx > 8 && dx > dy) { drag.current = null; return; } // gesto horizontal: desplaza las pestañas
      if (dy < 6) return;
      d.on = true; dragged.current = true;
    }
    setH(Math.max(vh() * 0.12, Math.min(vh() * 0.92, d.h0 + (d.y - e.clientY))));
  };
  const up = (e) => {
    const d = drag.current; if (!d || d.id !== e.pointerId) return; drag.current = null;
    const v = (d.y - e.clientY) / Math.max(1, performance.now() - d.t); // px/ms hacia arriba
    const frac = h / vh();
    if (!d.on) { if (!d.btn) go(snap === SNAPS[0] ? SNAPS[1] : snap === SNAPS[1] ? SNAPS[2] : SNAPS[0]); return; } // toque: mínimo → medio → máximo → mínimo
    if (v > 0.6) go(SNAPS.find((x) => x > frac + 0.02) ?? SNAPS[2]);
    else if (v < -0.6) go([...SNAPS].reverse().find((x) => x < frac - 0.02) ?? SNAPS[0]);
    else go(SNAPS.reduce((a, b) => (Math.abs(b - frac) < Math.abs(a - frac) ? b : a)));
  };
  handlers.current = { move, up };
  return (
    <section className="fixed inset-x-0 z-40 flex flex-col bg-background/95 backdrop-blur-2xl border-t border-border/60 shadow-[0_-12px_40px_-12px_rgba(0,0,0,.45)]"
      style={{ bottom: 0, height: h, borderTopLeftRadius: 26, borderTopRightRadius: 26, transition: drag.current ? "none" : "height .28s cubic-bezier(.2,.8,.2,1)", paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
      data-no-swipe="" data-testid="editor-sheet" data-snap={snap}>
      <div className="shrink-0 select-none cursor-grab active:cursor-grabbing" style={{ touchAction: "pan-x" }} onPointerDown={down} onClickCapture={(e) => { if (dragged.current) { e.preventDefault(); e.stopPropagation(); dragged.current = false; } }} data-testid="editor-sheet-handle">
        <div className="flex items-center justify-center pt-2 pb-1 gap-2">
          <span className="w-10 h-1.5 rounded-full bg-foreground/25" aria-hidden="true" />
        </div>
        {header}
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain" data-testid="editor-sheet-body">{children}</div>
    </section>
  );
}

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
  const isLg = useMediaQuery("(min-width: 1024px)"); // la vista previa de escritorio NO se monta en móvil (memoria)
  const q0 = new URLSearchParams(window.location.search);
  const orderId = q0.get("order");
  const packageId = q0.get("package");
  const localPos = readPos(cardId);
  const [tab, setTab] = useState(() => (TAB_IDS.includes(q0.get("tab")) ? q0.get("tab") : localPos?.tab && TAB_IDS.includes(localPos.tab) ? localPos.tab : "content"));
  const newRestored = !cardId && hasUserContent(readBackup(null)?.card); // tarjeta nueva recuperada tras un corte: vuelve al mismo paso, no al inicio
  const [typeStep, setTypeStep] = useState(() => (cardId || newRestored ? localPos?.step === "type" : !q0.get("type") && !orderId && !packageId && !localStorage.getItem("bruno_pending_template")));
  // si la plantilla ya se eligió en «Inspírate con ejemplos», el editor no vuelve a preguntar el estilo
  const [styleStep, setStyleStep] = useState(() => {
    if (cardId || newRestored) return localPos?.step === "style";
    let pending = null; try { pending = JSON.parse(localStorage.getItem("bruno_pending_template") || "null"); } catch { /* ignore */ }
    return !(q0.get("template") || q0.get("antesala") || pending?.template);
  });
  const posRef = useRef({ tab, step: "edit" });
  posRef.current = { tab, step: typeStep ? "type" : styleStep ? "style" : "edit" };
  const getPos = useCallback(() => posRef.current, []);
  const b = useCardBuilder({ cardId, token, getPos, onCreated: (id) => { writePos(id, posRef.current); navigate(`/cards/${id}/edit`, { replace: true }); } });
  const features = useFeatures();
  const [activate, setActivate] = useState(false);
  const [entitlement, setEntitlement] = useState(undefined); // undefined = sin consultar
  const [subcardsPreview, setSubcardsPreview] = useState(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const restoredPos = useRef(false);
  useEffect(() => { // posición guardada en el servidor (otro dispositivo) → se restaura una sola vez; en este dispositivo manda la copia local (más reciente)
    if (restoredPos.current || !cardId || !b.meta.editor_pos || localPos) return;
    restoredPos.current = true;
    const p = b.meta.editor_pos;
    if (!q0.get("tab") && TAB_IDS.includes(p.tab)) setTab(p.tab);
    if (p.step === "style") setStyleStep(true);
    if (p.step === "type") setTypeStep(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b.meta.editor_pos, cardId]);
  useEffect(() => { writePos(b.id, posRef.current); window.__brunoLastAction = `step:${posRef.current.step}/tab:${tab}`; }, [tab, typeStep, styleStep, b.id]);
  useEffect(() => { if (b.meta.restored) brunoToast.success(__t("Recuperamos lo que habías escrito (copia local)")); }, [b.meta.restored]);
  const loadEntitlement = useCallback((id) => { if (!id || !token) return; axios.get(`${API}/card-activation/cards/${id}`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => setEntitlement(r.data)).catch(() => {}); }, [token]);
  useEffect(() => { loadEntitlement(b.id); }, [b.id, loadEntitlement]);
  useEffect(() => {
    if (q0.get("activated") === "1" && b.id) { loadEntitlement(b.id); brunoToast.success(__t("Pago recibido: tu tarjeta está activada. Ya puedes publicarla.")); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b.id, loadEntitlement]);
  useEffect(() => { const h = () => setActivate(true); window.addEventListener("bruno:activation-required", h); return () => window.removeEventListener("bruno:activation-required", h); }, []);
  const [device, setDevice] = useState("mobile");
  const [mobilePreview, setMobilePreview] = useState(false);
  const [sheetH, setSheetH] = useState(320);
  const [licenses, setLicenses] = useState([]);
  const [buy, setBuy] = useState(null); // template id en compra
  const loadLicenses = useCallback((id) => { if (!id || !token) return; axios.get(`${API}/premium-templates/licenses`, { params: { card_id: id }, headers: { Authorization: `Bearer ${token}` } }).then((r) => setLicenses(r.data.licenses || [])).catch(() => {}); }, [token]);
  useEffect(() => { loadLicenses(b.id); }, [b.id, loadLicenses]);
  useEffect(() => {
    if (q0.get("premium") === "1" && b.id) { loadLicenses(b.id); brunoToast.success(__t("Pago recibido: tu plantilla premium ya está activa en esta tarjeta")); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b.id, loadLicenses]);
  const presetRef = useRef(null); presetRef.current = b.card?.card_design?.preset || null;
  useEffect(() => { const h = () => setBuy(presetRef.current); window.addEventListener("bruno:premium-required", h); return () => window.removeEventListener("bruno:premium-required", h); }, []);
  const openBuy = async (forTpl) => {
    const tpl = typeof forTpl === "string" ? forTpl : b.card?.card_design?.preset;
    let id = b.id;
    if (!id) { id = await b.save(); if (!id) { brunoToast.error(__t("Guarda la tarjeta antes de comprar la plantilla")); return; } }
    setBuy(tpl);
  };

  if (b.status === "loading" || !b.card) return b.error ? <div className="min-h-screen flex items-center justify-center text-center p-6"><div><AlertCircle className="w-10 h-10 mx-auto text-destructive mb-3" /><p className="font-semibold">{b.error}</p><Button className="mt-4" onClick={() => navigate("/my-profile")}>{__t("Volver")}</Button></div></div> : <BrunoLoader />;
  const { card } = b;
  const canPublish = !!card.title?.trim();
  const preset = card.card_design?.preset;
  // la plantilla premium se usa libre durante la edición; el pago se pide al final (Publicar) y la licencia queda solo para ESTA tarjeta
  const pickPreset = (p) => {
    window.__brunoLastAction = `pick_preset:${p}`;
    b.setPreset(p);
  };
  const premiumActive = isPremiumPreset(preset);
  const premiumLicensed = premiumActive && licenses.some((l) => l.template_id === preset);
  const premiumCtx = { active: premiumActive, licensed: premiumLicensed, licenses, onBuy: openBuy };
  const paidType = features.paid_cards && PAID_TYPES.includes(card.card_type) && !orderId && !packageId;
  const showActivation = paidType && entitlement?.required;
  const hasDraft = card.is_draft || b.meta.has_draft;
  const previewCard = features.subcards && subcardsPreview?.length ? { ...card, __subcards_preview: subcardsPreview.map((s) => ({ id: s.id, kind: s.kind, title: s.config?.title, description: s.config?.description, image: s.config?.image, state: s.state, ends_at: s.config?.ends_at, limit: s.config?.limit, used: s.used, cta_label: s.config?.cta_label, cta_url: s.config?.cta_url === "chat" ? "/chat" : s.config?.cta_url, public_fields: {} })) } : card;
  const errCtx = () => ({ cardId: b.id, step: posRef.current.step === "edit" ? `tab:${tab}` : posRef.current.step, action: window.__brunoLastAction });

  const saveToPackage = async () => {
    if (!canPublish) { brunoToast.error(__t("Escribe un nombre o título")); setTab("content"); return; }
    const id = await b.save(); if (!id) return;
    brunoToast.success(__t("Tarjeta del paquete guardada")); navigate(`/asesores/paquete/${packageId}`);
  };
  const sendForApproval = async () => {
    if (!canPublish) { brunoToast.error(__t("Escribe un nombre o título antes de enviar")); setTab("content"); return; }
    const id = await b.save();
    if (!id) return;
    try {
      const r = await axios.post(`${API}/bruno-service/orders/${orderId}/send-review`, {}, { headers: { Authorization: `Bearer ${token}` } });
      brunoToast.success(`Enviada para aprobación (versión ${r.data.version})`);
      navigate(`/admin/pedidos/${orderId}`);
    } catch (e) { brunoToast.error(e.response?.data?.detail || "No se pudo enviar para aprobación"); }
  };

  const publish = async () => {
    window.__brunoLastAction = "publish";
    if (!canPublish) { brunoToast.error(__t("Escribe un nombre o título antes de publicar")); setTab("content"); return; }
    if (premiumActive && !premiumLicensed) { await openBuy(); return; /* al final de la edición: la compra se pide aquí y queda solo para esta tarjeta */ }
    if (paidType && entitlement && entitlement.required && !entitlement.entitled) { if (!b.id) await b.save(); setActivate(true); return; }
    const id = await b.publish();
    if (id) { brunoToast.success(card.is_draft ? __t("¡Tarjeta publicada!") : __t("Cambios publicados")); navigate(`/c/${id}`); }
  };
  const saveDraft = async () => { window.__brunoLastAction = "save_draft"; const id = await b.save(); if (id) brunoToast.success(__t("Borrador guardado")); };
  const exit = async () => {
    window.__brunoLastAction = "exit";
    if (b.isDirty() && (b.id || hasUserContent(b.card))) await b.save(); // sale tranquilo: el borrador queda guardado (sin crear tarjetas vacías)
    if (orderId) navigate(`/admin/pedidos/${orderId}`); else if (packageId) navigate(`/asesores/paquete/${packageId}`); else navigate("/my-profile");
  };
  const discard = async () => {
    window.__brunoLastAction = "discard_draft";
    try {
      const r = await b.discard();
      setConfirmDiscard(false);
      if (r.deleted) { brunoToast.success(__t("Borrador eliminado")); navigate("/my-profile"); } else brunoToast.success(__t("Borrador descartado: vuelve la última versión publicada"));
    } catch (e) { brunoToast.error(e.response?.data?.detail || __t("No se pudo descartar el borrador")); }
  };

  const panel = {
    content: <ContentPanel card={card} update={b.update} design={card.card_design} token={token} />, media: <MediaPanel card={card} update={b.update} token={token} design={card.card_design} updateDesign={b.updateDesign} premium={premiumCtx} />, social: <SocialPanel card={card} update={b.update} />,
    design: <DesignPanel card={card} design={card.card_design} setPreset={pickPreset} updateDesign={b.updateDesign} resetDesign={b.resetDesign} premium={premiumCtx} />,
    components: <ComponentsPanel design={card.card_design} updateDesign={b.updateDesign} />, effects: <EffectsPanel design={card.card_design} updateDesign={b.updateDesign} />,
    type: <TypeFieldsPanel card={card} update={b.update} />,
    subcards: <SubcardsPanel cardId={b.id} cardType={card.card_type} token={token} onChange={setSubcardsPreview} saveCard={b.save} />,
  }[tab];
  const tabs = TABS.filter((t) => !t.feature || features[t.feature]);
  const publishLabel = card.is_draft ? __t("Publicar") : b.meta.has_draft ? __t("Actualizar") : __t("Guardar y ver");

  return (
    <EditorErrorBoundary scope="page" getContext={errCtx} className="m-4">
    <div className="min-h-screen bg-background pb-28 lg:pb-0" data-testid="card-builder-page">
      <header className="sticky top-0 z-30 border-b border-border/70 bg-background/80 backdrop-blur-xl">
        <div className="px-3 sm:px-5 h-14 flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={exit} title={__t("Salir (el borrador queda guardado)")} data-testid="builder-back-btn"><ArrowLeft className="w-5 h-5" /></Button>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold leading-tight tracking-tight truncate">{orderId ? __t("Pedido · tarjeta en preparación") : packageId ? __t("Paquete · tarjeta del cliente") : __t("BRUNO Card Builder")}</div>
            <SaveStatus status={b.status} savedAt={b.savedAt} draft={hasDraft} onRetry={() => b.save()} />
          </div>
          <div className="hidden sm:flex items-center gap-1 mr-1">
            <Button variant="ghost" size="icon" onClick={b.undo} disabled={!b.canUndo} title={__t("Deshacer")} data-testid="undo-btn"><Undo2 className="w-4 h-4" /></Button>
            <Button variant="ghost" size="icon" onClick={b.redo} disabled={!b.canRedo} title={__t("Rehacer")} data-testid="redo-btn"><Redo2 className="w-4 h-4" /></Button>
          </div>
          <Button variant="outline" className="rounded-full h-9 px-3 shrink-0" onClick={saveDraft} disabled={b.status === "saving"} title={__t("Guardar borrador")} data-testid="save-draft-btn"><Save className="w-4 h-4 sm:mr-1.5" /><span className="hidden sm:inline">{__t("Guardar borrador")}</span></Button>
          {packageId ? (
            <Button onClick={saveToPackage} className="rounded-full" disabled={b.status === "saving"} data-testid="save-package-btn"><Rocket className="w-4 h-4 mr-1.5" />{__t("Guardar y volver")}</Button>
          ) : orderId ? (
            <Button onClick={sendForApproval} className="rounded-full" disabled={b.status === "saving"} data-testid="send-approval-btn"><Rocket className="w-4 h-4 mr-1.5" />{__t("Enviar para aprobación")}</Button>
          ) : (
            <Button onClick={publish} className="rounded-full px-3 min-[420px]:px-4" disabled={b.status === "saving"} title={publishLabel} aria-label={publishLabel} data-testid="publish-btn"><Rocket className="w-4 h-4 min-[420px]:mr-1.5" /><span className="hidden min-[420px]:inline">{publishLabel}</span></Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" data-testid="builder-menu-btn"><MoreVertical className="w-5 h-5" /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-[220px]">
              <DropdownMenuItem onClick={saveDraft} data-testid="menu-save-draft"><Save className="w-4 h-4 mr-2" />{__t("Guardar borrador")}</DropdownMenuItem>
              <DropdownMenuItem disabled={!b.id} onClick={() => setVersionsOpen(true)} data-testid="menu-versions"><History className="w-4 h-4 mr-2" />{__t("Historial de versiones")}</DropdownMenuItem>
              <DropdownMenuItem onClick={exit} data-testid="menu-exit"><LogOut className="w-4 h-4 mr-2" />{__t("Salir (queda guardado)")}</DropdownMenuItem>
              <DropdownMenuItem disabled={!hasDraft} onClick={() => setConfirmDiscard(true)} className="text-destructive focus:text-destructive" data-testid="menu-discard-draft"><Trash2 className="w-4 h-4 mr-2" />{card.is_draft ? __t("Eliminar este borrador") : __t("Descartar cambios sin publicar")}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {premiumActive && <PremiumBar preset={preset} licensed={premiumLicensed} onBuy={openBuy} />}
        {showActivation && !typeStep && <ActivationBar entitlement={entitlement} cardType={card.card_type} onActivate={async () => { if (!b.id) await b.save(); setActivate(true); }} />}
        {!card.is_draft && b.meta.has_draft && (
          <div className="px-3 sm:px-5 py-1.5 text-xs flex items-center gap-2 border-b bg-amber-400/10 border-amber-400/30" data-testid="draft-bar">
            <Save className="w-3.5 h-3.5 text-amber-600 shrink-0" /><span className="flex-1 min-w-0 truncate"><b>{__t("Cambios sin publicar")}</b> · {__t("tu enlace y QR siguen mostrando la versión publicada hasta que pulses Actualizar")}{b.meta.draft_updated_at ? ` · ${hhmm(b.meta.draft_updated_at)}` : ""}</span>
          </div>
        )}
      </header>
      <PremiumPurchaseSheet open={!!buy} onOpenChange={(o) => !o && setBuy(null)} templateId={buy} cardId={b.id} cardLabel={card.title || __t("esta tarjeta")} onPurchased={() => loadLicenses(b.id)} />
      <ActivationSheet open={activate && !!b.id} onOpenChange={(o) => !o && setActivate(false)} cardId={b.id} onActivated={() => { loadEntitlement(b.id); }} />
      <AlertDialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
        <AlertDialogContent data-testid="discard-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>{card.is_draft ? __t("¿Eliminar este borrador?") : __t("¿Descartar los cambios sin publicar?")}</AlertDialogTitle>
            <AlertDialogDescription>{card.is_draft ? __t("La tarjeta nunca se publicó: se elimina por completo y no se puede recuperar.") : __t("Vuelve la última versión publicada. Lo que escribiste desde entonces se pierde.")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="discard-cancel">{__t("Cancelar")}</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); discard(); }} className="bg-destructive text-destructive-foreground hover:bg-destructive/90" data-testid="discard-confirm">{card.is_draft ? __t("Eliminar") : __t("Descartar")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {typeStep ? (
        <div className="max-w-5xl mx-auto px-4 py-6 lg:py-10" data-testid="type-step">
          <EditorErrorBoundary scope="type-step" getContext={errCtx}>
            <CardTypeCatalog onPick={(type) => { window.__brunoLastAction = `pick_type:${type}`; b.update((p) => ({ ...p, card_type: type, ...(type === "invitacion" || type === "evento" ? { card_design: applyPreset(p.card_design, type === "invitacion" ? "inv_dorada" : "evt_neon") } : {}) })); setTypeStep(false); }} />
          </EditorErrorBoundary>
        </div>
      ) : styleStep ? (
        <div className="max-w-5xl mx-auto px-4 py-6 lg:py-10 grid lg:grid-cols-[minmax(0,1fr)_380px] gap-8 items-start" data-testid="style-step">
          <div className="min-w-0">
            <EditorErrorBoundary scope="style-step" getContext={errCtx}>
              {card.card_type === "antesala" && (
                <div className="mb-8" data-testid="style-step-antesala">
                  <h2 className="text-lg font-bold">{__t("Plantillas de Antesala")}</h2>
                  <p className="text-sm text-muted-foreground mb-3">{__t("Elige cómo se verán las tarjetas incluidas en tu antesala.")}</p>
                  <AntesalaTemplatePicker design={card.card_design} setPreset={(p) => { window.__brunoLastAction = `pick_preset:${p}`; b.setPreset(p); }} updateDesign={b.updateDesign} />
                  <p className="text-xs font-semibold text-muted-foreground mt-8 mb-2">{__t("Más estilos")}</p>
                </div>
              )}
              <PresetPicker value={card.card_design.preset} onPick={pickPreset} data={card} licenses={licenses.map((l) => l.template_id)} />
            </EditorErrorBoundary>
            {/* Barra flotante: el botón queda siempre visible mientras se recorren las plantillas */}
            <div className="sticky z-30 mt-6 flex items-center gap-3 rounded-full border border-border/60 bg-background/85 backdrop-blur-xl shadow-lg p-1.5 sm:pr-4 w-fit max-w-full" style={{ bottom: "var(--content-bottom, 84px)" }} data-testid="use-style-bar">
              <Button size="lg" className="rounded-full shrink-0" onClick={() => setStyleStep(false)} data-testid="use-style-btn"><Check className="w-4 h-4 mr-1.5" />{__t("Usar este estilo")}</Button>
              <span className="hidden sm:inline text-xs text-muted-foreground min-w-0 truncate">{__t("Podrás cambiarlo todo después.")}</span>
            </div>
          </div>
          {isLg && <div className="hidden lg:block lg:sticky lg:top-20"><EditorErrorBoundary scope="style-preview" getContext={errCtx}><CardRenderer data={card} design={card.card_design} /></EditorErrorBoundary></div>}
        </div>
      ) : !isLg ? (
        <>
          {/* fondo: la tarjeta en vivo (se ve el cambio al instante mientras editas abajo) */}
          <div className="px-3 pt-3 flex justify-center bg-[radial-gradient(ellipse_at_top,rgba(255,112,0,0.08),transparent_60%)]" style={{ paddingBottom: sheetH + 16 }} data-testid="editor-live-bg">
            <div className="w-full max-w-md"><EditorErrorBoundary scope="preview" getContext={errCtx}><CardRenderer data={previewCard} design={previewCard.card_design} cardId={b.isNew ? null : card.id} onChat={() => {}} /></EditorErrorBoundary></div>
          </div>
          <EditorSheet onHeight={setSheetH} header={
            <div className="flex items-center gap-1 px-2 pb-2">
              <button type="button" onClick={b.undo} disabled={!b.canUndo} className="w-9 h-9 shrink-0 rounded-full grid place-items-center disabled:opacity-30" aria-label={__t("Deshacer")} data-testid="undo-btn-mobile"><Undo2 className="w-4 h-4" /></button>
              <button type="button" onClick={b.redo} disabled={!b.canRedo} className="w-9 h-9 shrink-0 rounded-full grid place-items-center disabled:opacity-30" aria-label={__t("Rehacer")} data-testid="redo-btn-mobile"><Redo2 className="w-4 h-4" /></button>
              <div className="flex gap-1 overflow-x-auto no-scrollbar min-w-0" data-testid="builder-tabs">
                {tabs.map(({ id, label, Icon }) => (
                  <button key={id} type="button" onClick={() => setTab(id)} className={`shrink-0 inline-flex items-center gap-1.5 h-9 px-3 rounded-full text-xs font-semibold transition-colors ${tab === id ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground hover:bg-muted"}`} data-testid={`tab-${id}`}><Icon className="w-3.5 h-3.5" />{label}</button>
                ))}
              </div>
            </div>
          }>
            <div className="p-3 sm:p-4 pb-8"><EditorErrorBoundary scope={`panel-${tab}`} getContext={errCtx}><DebugThrow tab={tab} />{panel}</EditorErrorBoundary></div>
          </EditorSheet>
        </>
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
            <div className="p-3 sm:p-4 pb-32 lg:pb-4"><EditorErrorBoundary scope={`panel-${tab}`} getContext={errCtx}><DebugThrow tab={tab} />{panel}</EditorErrorBoundary></div>
          </div>
          {/* Live preview (solo escritorio: en móvil se abre bajo demanda para no duplicar la tarjeta en memoria) */}
          {isLg && (
            <div className="hidden lg:flex lg:overflow-y-auto p-8 justify-center bg-[radial-gradient(ellipse_at_top,rgba(255,112,0,0.08),transparent_60%)]">
              <EditorErrorBoundary scope="preview" getContext={errCtx} className="self-start w-full max-w-md"><Preview card={previewCard} device={device} setDevice={setDevice} isNew={b.isNew} /></EditorErrorBoundary>
            </div>
          )}
        </div>
      )}

      {/* Mobile: floating preview + undo/redo */}
      {false && (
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
          <EditorErrorBoundary scope="mobile-preview" getContext={errCtx}><Preview card={previewCard} device="mobile" setDevice={() => {}} isNew={b.isNew} showDevices={false} /></EditorErrorBoundary>
        </SheetContent>
      </Sheet>
      <VersionsSheet open={versionsOpen} onClose={() => setVersionsOpen(false)} cardId={b.id} token={token} onRestored={(data) => b.loadRestored(data)} />
    </div>
    </EditorErrorBoundary>
  );
}
