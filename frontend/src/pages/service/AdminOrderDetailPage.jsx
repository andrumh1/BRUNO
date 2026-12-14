import React, { useEffect, useState } from "react";
import axios from "axios";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Download, FileText, Mail, PencilRuler, Printer, Send, Sparkles, Trash2, Upload, UserCog, Wallet, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { API, PAYMENT_LABELS, StatusPill, auth } from "./serviceApi";
import { PlanBadge, FormBadge } from "./AdminPlansCard";
import { t as __t, numberLocale } from "@/contexts/LanguageContext";

/** Formulario enviado por el cliente de un plan (A: tarjeta · B: tienda con hasta 20 productos · C: BRUNO Total = A + B + imprimibles). */
const L = { personal: "Personal", negocio: "Negocio", mascota: "Mascota", guardian: "Guardián", cv: "CV", products: "Productos", services: "Servicios", restaurant: "Restaurante", rentals: "Arriendos", stripe: "Tarjeta (Stripe)", octo: "Octo", cash: "Efectivo", transfer: "Transferencia", nequi: "Nequi", daviplata: "Daviplata", zelle: "Zelle", paypal: "PayPal", other: "Otro", es: "Español", en: __t("Inglés") };
const lbl = (v) => L[v] || v;
const PRINTABLE_LABEL = { cards_print: "Tarjetas en alta resolución (frente y reverso)", qr_counter: "QR para mesa o mostrador", qr_sticker: "QR adhesivo", qr_poster: "Afiche con QR" };
const PlanFormView = ({ o }) => {
  const f = o.form;
  const fileUrl = (pid) => (o.files || []).find((x) => x.public_id === pid || x.name === pid)?.url;
  if (!f) return <p className="text-sm text-muted-foreground" data-testid="admin-plan-form-pending">{__t("El cliente aún no ha enviado el formulario. Recibe el enlace personal por correo al confirmarse el pago.")}</p>;
  if (o.plan === "C") {
    return (<div data-testid="admin-plan-form-c" className="space-y-3">
      <p className="text-xs font-bold text-[#c84a17]">{__t("1 · Perfil y B-Cards")}</p><PlanFormView o={{ ...o, plan: "A" }} />
      <p className="text-xs font-bold text-[#0489D8] pt-2">{__t("2 · Tienda en el B-MALL")}</p><PlanFormView o={{ ...o, plan: "B", form: { ...f.store, language: f.language, notes: f.store?.notes || "—" } }} />
      <p className="text-xs font-bold text-[#B10E0E] pt-2">{__t("3 · Imprimibles pedidos")}</p>
      <Row k="Imprimibles" v={(f.printables?.items || []).map((x) => __t(PRINTABLE_LABEL[x] || x)).join("\n") || "—"} /><Row k="Indicaciones" v={f.printables?.notes || "—"} />
    </div>);
  }
  if (o.plan === "A") {
    return (<div data-testid="admin-plan-form-a">
      <Row k="Nombre" v={f.full_name} /><Row k="@usuario" v={f.username ? `@${f.username}` : "—"} /><Row k="Tipo" v={lbl(f.card_type)} /><Row k="Correo / tel." v={`${f.email}${f.phone ? " · " + f.phone : ""}`} />
      <Row k="Enlaces" v={(f.links || []).map((l) => `${l.label || "enlace"}: ${l.url}`).join("\n") || "—"} /><Row k="Plantilla" v={`${f.template} · ${f.accent || "—"}`} /><Row k="Idioma" v={lbl(f.language)} /><Row k="Notas" v={f.notes || "—"} />
      {f.photo && fileUrl(f.photo) && <a href={fileUrl(f.photo)} target="_blank" rel="noopener noreferrer" className="text-xs text-primary underline" data-testid="admin-plan-form-photo">{__t("Ver foto / logo")}</a>}
    </div>);
  }
  return (<div data-testid="admin-plan-form-b">
    <Row k="Responsable" v={`${f.owner?.name} · ${f.owner?.email}${f.owner?.phone ? " · " + f.owner.phone : ""}`} /><Row k="Negocio" v={f.business?.name || "—"} /><Row k="Tipo de tienda" v={lbl(f.store_type)} /><Row k="Tienda" v={f.store_name} /><Row k="Descripción" v={f.store_description || "—"} />
    <Row k="Dirección" v={f.address || "—"} /><Row k="Cobertura" v={f.coverage_zone || "—"} /><Row k="Pagos" v={`${(f.payment_inside || []).map(lbl).join(", ") || "—"}${f.payment_outside?.length ? " · fuera de BRUNO: " + f.payment_outside.map(lbl).join(", ") : ""}`} /><Row k="Plantilla" v={`${f.template} · ${f.accent || "—"}`} /><Row k="Idioma" v={lbl(f.language)} /><Row k="Notas" v={f.notes || "—"} />
    {f.logo && fileUrl(f.logo) && <a href={fileUrl(f.logo)} target="_blank" rel="noopener noreferrer" className="text-xs text-primary underline" data-testid="admin-plan-form-logo">{__t("Ver logo")}</a>}
    <p className="text-xs font-bold mt-3 mb-1" data-testid="admin-plan-form-products-count">{__t("Productos")} · {(f.products || []).length} / 20{f.extra_products_interest ? ` · ${__t("interesado en productos adicionales")}` : ""}</p>
    <div className="space-y-1 max-h-72 overflow-auto pr-1">
      {(f.products || []).map((p, i) => <div key={i} className="text-xs rounded-lg bg-muted/50 px-2 py-1.5 flex gap-2" data-testid={`admin-plan-product-${i}`}><span className="text-muted-foreground w-5">{i + 1}</span><span className="font-semibold flex-1 min-w-0 truncate">{p.name}</span><span>${Number(p.price).toFixed(2)}</span>{p.category && <span className="text-muted-foreground">· {p.category}</span>}{p.photo && fileUrl(p.photo) && <a href={fileUrl(p.photo)} target="_blank" rel="noopener noreferrer" className="text-primary underline">foto</a>}</div>)}
    </div>
  </div>);
};

/** Vista previa de un imprimible: miniatura firmada para PNG/JPG, primera página embebida para PDF, icono para ZIP. */
const DeliverablePreview = ({ d }) => {
  const [broken, setBroken] = useState(false);
  if (d.thumb && !broken) return <img src={d.thumb} alt={d.label} className="w-full h-28 object-contain bg-[repeating-conic-gradient(#f3f3f3_0_25%,#fff_0_50%)] bg-[length:16px_16px]" loading="lazy" onError={() => setBroken(true)} data-testid={`admin-deliverable-${d.id}-thumb`} />;
  if (d.ext === "pdf") return <div className="relative h-28 bg-gray-50"><object data={`${d.url}#page=1&view=FitH&toolbar=0`} type="application/pdf" className="w-full h-28 pointer-events-none" aria-label="PDF" data-testid={`admin-deliverable-${d.id}-pdf`}><div className="h-28 grid place-items-center text-[#B10E0E] font-bold">PDF</div></object></div>;
  return <div className="h-28 grid place-items-center bg-gray-50 text-gray-500 font-bold" data-testid={`admin-deliverable-${d.id}-icon`}>{(d.ext || "").toUpperCase() || __t("Archivo")}</div>;
};

/** Plan C · imprimibles: el equipo sube PDF/PNG/JPG/ZIP (máx. 20 MB); el cliente los descarga desde su pedido con enlace firmado. */
const Deliverables = ({ o, orderId, token, canEdit, busy, act }) => {
  const [label, setLabel] = useState("");
  const [uploading, setUploading] = useState(false);
  const ref = React.useRef(null);
  const items = o.deliverables || [];
  const upload = async (file) => {
    if (!file) return; setUploading(true);
    try { const fd = new FormData(); fd.append("file", file); await act(() => axios.post(`${API}/plans/admin/orders/${orderId}/deliverables`, fd, { params: { label }, ...auth(token) }), __t("Imprimible subido")); setLabel(""); }
    finally { setUploading(false); if (ref.current) ref.current.value = ""; }
  };
  return (
    <div className="mt-4 rounded-xl border border-red-200/70 bg-red-50/40 p-3" data-testid="admin-plan-deliverables">
      <p className="text-xs font-bold text-[#B10E0E] inline-flex items-center gap-1.5 mb-2"><Printer className="w-3.5 h-3.5" />{__t("Imprimibles del cliente")} · {items.length}/12</p>
      {items.length ? <ul className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-3">{items.map((d) => (
          <li key={d.id} className="rounded-xl bg-white/80 border border-white overflow-hidden text-xs" data-testid={`admin-deliverable-${d.id}`}>
            <a href={d.url} target="_blank" rel="noopener noreferrer" className="block" aria-label={__t("Abrir")} data-testid={`admin-deliverable-${d.id}-open`}>
              <DeliverablePreview d={d} />
            </a>
            <div className="flex items-center gap-1.5 px-2 py-1.5">
              <span className="flex-1 min-w-0 truncate font-semibold" title={`${d.label} · ${d.name}`}>{d.label}</span>
              <span className="text-[10px] text-muted-foreground uppercase">{d.ext} · {Math.round(d.size / 1024)} KB</span>
              {canEdit && <button type="button" className="text-destructive" disabled={busy} onClick={() => window.confirm(__t("¿Quitar este archivo?")) && act(() => axios.delete(`${API}/plans/admin/orders/${orderId}/deliverables/${d.id}`, auth(token)), __t("Archivo quitado"))} aria-label={__t("Quitar")} data-testid={`admin-deliverable-${d.id}-remove`}><Trash2 className="w-3.5 h-3.5" /></button>}
            </div>
          </li>))}</ul>
        : <p className="text-xs text-muted-foreground mb-3" data-testid="admin-deliverables-empty">{__t("Aún no hay imprimibles. Sube las tarjetas y los QR en alta resolución (PDF, PNG, JPG o ZIP).")}</p>}
      {canEdit && <div className="flex flex-wrap gap-2 items-center">
        <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder={__t("Nombre visible (ej. Tarjeta frente y reverso · PDF)")} className="h-9 text-xs flex-1 min-w-[180px]" data-testid="admin-deliverable-label" />
        <input ref={ref} type="file" accept="application/pdf,image/png,image/jpeg,application/zip" className="hidden" onChange={(e) => upload(e.target.files?.[0])} data-testid="admin-deliverable-file" />
        <Button size="sm" variant="outline" className="rounded-full h-9" disabled={busy || uploading} onClick={() => ref.current?.click()} data-testid="admin-deliverable-upload"><Upload className="w-3.5 h-3.5 mr-1" />{uploading ? __t("Subiendo…") : __t("Subir imprimible")}</Button>
      </div>}
      <p className="text-[11px] text-muted-foreground mt-2">{__t("Al marcar ENTREGADO, el correo al cliente incluye estos archivos (enlaces de 72 h) y el enlace para descargarlos desde su pedido en BRUNO.")}</p>
    </div>
  );
};

const Row = ({ k, v }) => <div className="flex gap-3 text-sm py-1 border-b border-border/50 last:border-0"><span className="w-36 shrink-0 text-muted-foreground">{k}</span><span className="min-w-0 break-words whitespace-pre-wrap">{v || "—"}</span></div>;
const Section = ({ title, icon: Icon, children, testId }) => <div className="rounded-2xl border border-border bg-card p-4" data-testid={testId}><h2 className="text-sm font-bold mb-3 inline-flex items-center gap-2">{Icon && <Icon className="w-4 h-4 text-primary" />}{title}</h2>{children}</div>;

export default function AdminOrderDetailPage() {
  const { orderId } = useParams();
  const navigate = useNavigate();
  const { token } = useAuth();
  const [o, setO] = useState(null);
  const [access, setAccess] = useState({ staff: false, admin: false });
  const [note, setNote] = useState("");
  const [pay, setPay] = useState({ status: "paid", reference: "", note: "" });
  const [recipient, setRecipient] = useState({ email: "", reason: "" });
  const [delivery, setDelivery] = useState({ profile_url: "", card_url: "", store_url: "", note: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = () => axios.get(`${API}/orders/${orderId}`, auth(token)).then((r) => setO(r.data)).catch((e) => setError(e.response?.status === 403 ? __t("Acceso solo para el equipo autorizado.") : __t("No se pudo cargar el pedido.")));
  useEffect(() => { if (token) { load(); axios.get(`${API}/me/access`, auth(token)).then((r) => setAccess(r.data)).catch(() => {}); } }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  const act = async (fn, ok) => { setBusy(true); try { const r = await fn(); if (ok) brunoToast.success(typeof ok === "function" ? ok(r.data) : ok); await load(); return r.data; } catch (e) { const d = e.response?.data?.detail; brunoToast.error(typeof d === "string" ? d : d?.error || "No se pudo completar"); return null; } finally { setBusy(false); } };
  const openEditor = async () => { const r = await act(() => axios.post(`${API}/orders/${orderId}/card`, {}, auth(token))); if (r?.card_id) navigate(`/cards/${r.card_id}/edit?order=${orderId}`); };

  if (error) return <div className="min-h-screen flex items-center justify-center p-6 text-center text-sm text-destructive" data-testid="admin-order-error">{error}</div>;
  if (!o) return <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">{__t("Cargando…")}</div>;
  const ps = o.production_status || "received";
  const canEdit = !["delivered", "cancelled"].includes(ps);
  return (
    <div className="min-h-screen bg-background px-4 py-6 pb-28" data-testid="admin-order-detail">
      <div className="max-w-5xl mx-auto">
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <Button variant="ghost" size="icon" onClick={() => navigate("/admin/pedidos")} data-testid="admin-order-back"><ArrowLeft className="w-5 h-5" /></Button>
          <div className="flex-1 min-w-[14rem]"><h1 className="text-lg font-bold truncate">{o.card_name}</h1><p className="font-mono text-xs text-muted-foreground break-all" data-testid="admin-order-id">{o.id}</p></div>
          <PlanBadge plan={o.plan} />{o.plan && <FormBadge status={o.form_status || "pending"} />}<StatusPill kind="production" value={ps} testId="admin-order-production" lang="es" /><StatusPill kind="payment" value={o.payment_status || "unpaid"} testId="admin-order-payment" lang="es" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {o.plan && <div className="md:col-span-2"><Section title={__t(o.plan === "A" ? __t("Formulario · Plan A (tarjeta)") : o.plan === "C" ? "Formulario · Plan C (BRUNO Total $80)" : o.plan === "D" ? "Formulario · Plan D (tienda MALL + 3D)" : "Formulario · Plan B (tienda MALL)")} icon={FileText} testId="admin-plan-form"><PlanFormView o={o} />
            {o.form && <div className="mt-3 pt-3 border-t border-border/60 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-muted-foreground" data-testid="admin-plan-form-email-status">{__t("Correo a bruno@brunocard.com")}: <b className={o.form_email_status === "accepted" ? "text-emerald-700" : "text-amber-700"}>{o.form_email_status === "accepted" ? __t("enviado") : o.form_email_status === "retrying" ? __t("reintentando") : o.form_email_status === "pending_configuration" ? __t("correo no configurado") : o.form_email_status || "—"}</b></span>
              <Button size="sm" variant="outline" className="rounded-full h-7" disabled={busy} onClick={() => act(() => axios.post(`${API}/plans/admin/orders/${orderId}/resend-form-email`, {}, auth(token)), (d) => (d.form_email_status === "accepted" ? __t("Formulario reenviado al equipo") : __t("No se pudo enviar ahora: ") + d.form_email_status))} data-testid="admin-plan-form-resend"><Send className="w-3.5 h-3.5 mr-1" />{__t("Reenviar al equipo")}</Button>
            </div>}
          </Section></div>}
          <Section title={__t("Cliente y pedido")} icon={FileText} testId="admin-order-info">
            <Row k="Contacto" v={`${o.name} · ${o.email}${o.phone ? " · " + o.phone : ""}`} />
            <Row k="Destinatario" v={o.recipient ? `${o.recipient.name} (${o.recipient.email}) · cuenta verificada` : __t("Sin cuenta vinculada · correo pendiente de verificar")} />
            <Row k="Tipo / plantilla" v={`${o.type}${o.template ? " · " + o.template : ""}`} />
            <Row k="País / importe" v={`${o.market} · ${o.currency} ${o.amount?.toLocaleString(numberLocale())} · ${o.market === "CO" ? __t("Wompi") : __t("Stripe")}`} />
            {access.admin && <Row k="Transacción" v={o.payment_transaction_id ? `${o.payment_provider} · ${o.payment_transaction_id}` : "—"} />}
            <Row k="Idioma" v={o.language} />
            <Row k="Descripción" v={o.description} />
            <Row k="Enlaces" v={o.links} />
            <Row k="Indicaciones" v={o.notes} />
            <Row k="Correo al equipo" v={o.email_status} />
            <Row k="Autorización" v={o.consent_at || o.form_consent_at} />
          </Section>
          <Section title={__t("Materiales privados")} icon={Download} testId="admin-order-files">
            {o.files?.length ? o.files.map((f) => <a key={f.url} href={f.url} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between text-sm py-1.5 border-b border-border/50 last:border-0 hover:text-primary" data-testid="admin-order-file"><span>{f.field} · {f.name}</span><span className="text-xs text-muted-foreground">{Math.round(f.size / 1024)} KB</span></a>) : <p className="text-sm text-muted-foreground">{__t("Sin adjuntos.")}</p>}
            <p className="text-[11px] text-muted-foreground mt-2">{__t("Enlaces firmados de 15 minutos.")}</p>
          </Section>
          {o.plan && <Section title={__t("Creación y entrega")} icon={PencilRuler} testId="admin-plan-stage">
            <Row k="Estado" v={ps === "paid" ? "PAGADO" : ps === "in_preparation" ? "EN CREACIÓN" : ps === "delivered" ? "ENTREGADO" : ps} />
            {o.provision && <Row k={__t("Creado desde el formulario")} v={`${o.provision.kind === "card" ? __t("Tarjeta") : o.provision.kind === "bundle" ? `${__t("Tarjeta")} + ${__t("Tienda")} @${o.provision.store_handle} · ${o.provision.products} ${__t("productos")}` : `${__t("Tienda")} @${o.provision.store_handle} · ${o.provision.products} ${__t("productos")}`} · ${__t("cliente")} ${o.provision.username ? "@" + o.provision.username : __t("sin @usuario aún")}${o.provision.created_account ? " · " + __t("cuenta nueva (fijará su contraseña al entregar)") : " · " + __t("cuenta existente")}`} />}
            {canEdit && o.payment_status === "paid" && o.form && !o.provision && <div className="mt-3 rounded-xl border border-dashed border-primary/40 p-3" data-testid="admin-plan-provision-box">
              <p className="text-xs text-muted-foreground mb-2">{__t(o.plan === "A" ? __t("Crea la cuenta del cliente (si no existe) y la tarjeta con los datos del formulario. Podrás ajustarla en el editor antes de entregar.") : o.plan === "C" ? "Crea la cuenta del cliente (si no existe), la primera tarjeta y su tienda en el MALL con los productos del formulario. Las otras tarjetas (hasta 3) se crean desde el editor." : __t("Crea la cuenta del cliente (si no existe), su tienda en el MALL y los productos del formulario (hasta 20)."))}{o.plan === "D" || o.plan === "C" ? ` ${__t("Este plan incluye la tienda 3D: queda marcada para armarla en la torre B-Mall.")}` : ""}{o.plan === "A" && o.form?.username ? ` ${__t("El @usuario del formulario solo se usa al crear una cuenta nueva; si el correo ya tiene cuenta, se conserva su @.")}` : ""}</p>
              <Button className="rounded-full" disabled={busy} onClick={() => act(() => axios.post(`${API}/plans/orders/${orderId}/provision`, {}, auth(token)), (d) => (d.provision.kind === "card" ? __t("Cuenta y tarjeta creadas desde el formulario") : d.provision.kind === "bundle" ? __t("Cuenta, tarjeta, tienda y productos creados desde el formulario") : `${__t("Cuenta, tienda y")} ${d.provision.products} ${__t("productos creados")}`))} data-testid="admin-plan-provision"><Sparkles className="w-4 h-4 mr-1.5" />{__t("Crear desde formulario")}</Button>
            </div>}
            {canEdit && ["card", "bundle"].includes(o.provision?.kind) && <Button variant="outline" className="rounded-full mt-3" disabled={busy} onClick={() => navigate(`/cards/${o.provision.card_id}/edit?order=${orderId}`)} data-testid="admin-plan-edit-card"><PencilRuler className="w-4 h-4 mr-1.5" />{__t("Ajustar la tarjeta en el editor")}</Button>}
            {["store", "bundle"].includes(o.provision?.kind) && <a href={`/mall/store/${o.provision.store_handle}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center text-xs text-primary underline mt-3 ml-3" data-testid="admin-plan-open-store">{__t("Ver la tienda creada")}</a>}
            {o.plan === "C" && <Deliverables o={o} orderId={orderId} token={token} canEdit={canEdit} busy={busy} act={act} />}
            {o.delivery && <Row k={__t("Entregada por")} v={`${(o.delivery.by || "").slice(0, 8)} · ${(o.delivery.at || "").slice(0, 16).replace("T", " ")}${o.delivery.note ? " · " + o.delivery.note : ""}`} />}
            {o.delivery && ["profile_url", "card_url", "store_url"].filter((k) => o.delivery[k]).map((k) => <Row key={k} k={{ profile_url: __t("Perfil"), card_url: __t("Tarjeta"), store_url: __t("Tienda") }[k]} v={<a href={o.delivery[k]} target="_blank" rel="noopener noreferrer" className="text-primary underline break-all" data-testid={`admin-plan-delivery-link-${k}`}>{o.delivery[k]}</a>} />)}
            {canEdit && o.payment_status === "paid" && <div className="mt-3 space-y-2" data-testid="admin-plan-stage-actions">
              {ps === "paid" && <Button className="rounded-full" disabled={busy} onClick={() => act(() => axios.post(`${API}/plans/orders/${orderId}/stage`, { stage: "in_preparation" }, auth(token)), __t("Orden EN CREACIÓN"))} data-testid="admin-plan-stage-creating"><PencilRuler className="w-4 h-4 mr-1.5" />{__t("Marcar EN CREACIÓN")}</Button>}
              {ps === "in_preparation" && <>
                <div className="grid sm:grid-cols-3 gap-2">
                  <Input value={delivery.profile_url} onChange={(e) => setDelivery({ ...delivery, profile_url: e.target.value })} placeholder={__t("Enlace del perfil (https://…)")} data-testid="admin-plan-delivery-profile" />
                  {o.plan !== "B" && <Input value={delivery.card_url} onChange={(e) => setDelivery({ ...delivery, card_url: e.target.value })} placeholder={__t("Enlace de la tarjeta (https://…)")} data-testid="admin-plan-delivery-card" />}
                  {o.plan !== "A" && <Input value={delivery.store_url} onChange={(e) => setDelivery({ ...delivery, store_url: e.target.value })} placeholder={__t("Enlace de la tienda (https://…)")} data-testid="admin-plan-delivery-store" />}
                  <Input value={delivery.note} onChange={(e) => setDelivery({ ...delivery, note: e.target.value })} placeholder={__t("Nota para el cliente (opcional)")} data-testid="admin-plan-delivery-note" />
                </div>
                {o.provision && <p className="text-[11px] text-muted-foreground">{__t("Los enlaces de la tarjeta/tienda y del perfil se completan solos con lo creado desde el formulario; puedes añadir otros.")}</p>}
                {o.plan === "C" && !(o.deliverables?.length) && <p className="text-[11px] text-amber-800" data-testid="admin-plan-deliverables-required">{__t("BRUNO Total incluye imprimibles: sube al menos un archivo antes de marcar ENTREGADO.")}</p>}
                <Button className="rounded-full bg-emerald-600 hover:bg-emerald-700" disabled={busy || !(o.provision || delivery.profile_url || delivery.card_url || delivery.store_url) || (o.plan === "C" && !(o.deliverables?.length))} onClick={() => window.confirm(__t("¿Marcar como ENTREGADA? Se enviará el correo de entrega al cliente.")) && act(() => axios.post(`${API}/plans/orders/${orderId}/stage`, { stage: "delivered", ...delivery }, auth(token)), __t("Orden ENTREGADA · correo al cliente"))} data-testid="admin-plan-stage-delivered"><Send className="w-4 h-4 mr-1.5" />{__t("Marcar ENTREGADO")}</Button>
              </>}
            </div>}
          </Section>}
          <Section title={__t("Producción")} icon={PencilRuler} testId="admin-order-production-actions">
            <div className="text-sm space-y-1 mb-3">
              <Row k="Tarjeta" v={o.card ? `${o.card.title || "(sin título)"} · ${o.card.is_draft ? "borrador privado" : "entregada"}${o.card.is_public ? __t(" · pública") : " · privada"}` : __t("Aún no creada")} />
              <Row k="Versión enviada" v={o.review_version ? `v${o.review_version} · ${(o.review_sent_at || "").slice(0, 16)}${o.card_changed_since_review ? __t(" · ⚠ modificada después del envío") : ""}` : "—"} />
              <Row k="Aprobación" v={o.approval ? `v${o.approval.version} · ${o.approval.at.slice(0, 16)} · publicar: ${o.approval.publish ? "sí" : "no"}` : "—"} />
              <Row k="Rondas de ajustes" v={`${o.adjustment_rounds || 0} (1 incluida)`} />
            </div>
            {o.change_requests?.length > 0 && <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 mb-3 text-sm" data-testid="admin-order-change-requests">{o.change_requests.map((c, i) => <p key={i}><b>v{c.version}</b> · {c.at.slice(0, 16)}: {c.message}</p>)}</div>}
            {canEdit && o.plan !== "B" && !(o.plan === "A" && o.form && !o.card_id) && <div className="flex flex-wrap gap-2">
              <Button className="rounded-full" disabled={busy || !["paid", "in_preparation", "changes_requested", "pending_approval", "received", "pending_payment"].includes(ps)} onClick={openEditor} data-testid="admin-order-open-editor"><PencilRuler className="w-4 h-4 mr-1.5" />{o.card_id ? __t("Editar tarjeta") : __t("Crear tarjeta")}</Button>
              {o.card_id && ps !== "approved" && <Button variant="outline" className="rounded-full" disabled={busy} onClick={() => act(() => axios.post(`${API}/orders/${orderId}/send-review`, { note }, auth(token)), (d) => { try { navigator.clipboard?.writeText(d.review_url); } catch { /* ignore */ } return `Enviada para aprobación · v${d.version} · correo ${d.email_status} · enlace copiado`; })} data-testid="admin-order-send-review"><Send className="w-4 h-4 mr-1.5" />{ps === "pending_approval" ? __t("Reenviar invitación") : __t("Enviar para aprobación")}</Button>}
              <Button variant="ghost" className="rounded-full text-destructive" disabled={busy} onClick={() => window.confirm(__t("¿Cancelar este pedido? La tarjeta en preparación se conserva como borrador privado.")) && act(() => axios.post(`${API}/orders/${orderId}/status`, { production_status: "cancelled", note }, auth(token)), "Pedido cancelado")} data-testid="admin-order-cancel"><XCircle className="w-4 h-4 mr-1.5" />{__t("Cancelar pedido")}</Button>
            </div>}
            {canEdit && o.card_id && <Textarea className="mt-3" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={__t("Nota para el cliente al enviar (opcional)")} data-testid="admin-order-note" />}
            {!o.payment_status || o.payment_status !== "paid" ? <p className="text-[11px] text-muted-foreground mt-3">{__t("Puedes preparar la tarjeta antes del pago, pero la entrega solo ocurre con pago confirmado y aprobación del cliente.")}</p> : null}
          </Section>
          {access.admin && <Section title={__t("Pago")} icon={Wallet} testId="admin-order-payment-section">
            {o.payments?.length ? o.payments.map((p) => <Row key={p.id} k={`${p.provider} #${p.attempt}`} v={`${p.status}${p.provider_ref ? " · " + p.provider_ref : ""}${p.transaction_id ? " · " + p.transaction_id : ""}`} />) : <p className="text-sm text-muted-foreground">{__t("Sin intentos de pago.")}</p>}
            {access.admin && o.payment_status !== "paid" && ps !== "cancelled" && <div className="mt-3 space-y-2" data-testid="admin-order-manual-payment">
              <p className="text-xs font-semibold">{__t("Conciliación manual (solo administradores, con referencia del proveedor)")}</p>
              <div className="flex flex-wrap gap-2">
                <select value={pay.status} onChange={(e) => setPay({ ...pay, status: e.target.value })} className="h-9 rounded-lg bg-muted px-2 text-sm" data-testid="admin-pay-status">{Object.keys(PAYMENT_LABELS).map((k) => <option key={k} value={k}>{PAYMENT_LABELS[k][0]}</option>)}</select>
                <Input value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} placeholder={__t("Referencia / ID de transacción")} className="flex-1 min-w-[160px]" data-testid="admin-pay-reference" />
              </div>
              <Input value={pay.note} onChange={(e) => setPay({ ...pay, note: e.target.value })} placeholder={__t("Nota (opcional)")} data-testid="admin-pay-note" />
              <Button size="sm" className="rounded-full" disabled={busy || pay.reference.trim().length < 4} onClick={() => act(() => axios.post(`${API}/orders/${orderId}/payment`, pay, auth(token)), "Pago actualizado")} data-testid="admin-pay-submit">{__t("Registrar")}</Button>
            </div>}
            {access.admin && o.payment_status === "paid" && ps !== "cancelled" && <div className="mt-3 flex gap-2">
              {["refunded", "disputed"].map((s) => <Button key={s} size="sm" variant="outline" className="rounded-full" disabled={busy} onClick={() => { const ref = window.prompt("Referencia del proveedor"); if (ref) act(() => axios.post(`${API}/orders/${orderId}/payment`, { status: s, reference: ref }, auth(token)), "Registrado"); }} data-testid={`admin-pay-${s}`}>{PAYMENT_LABELS[s][0]}</Button>)}
            </div>}
          </Section>}
          {canEdit && <Section title={__t("Destinatario")} icon={UserCog} testId="admin-order-recipient">
            <p className="text-xs text-muted-foreground mb-2">{__t("Cambiar el correo destinatario invalida los enlaces de revisión y exige verificar el nuevo correo. Queda registrado en el historial.")}</p>
            <div className="flex flex-wrap gap-2">
              <Input value={recipient.email} onChange={(e) => setRecipient({ ...recipient, email: e.target.value })} placeholder="nuevo@correo.com" className="flex-1 min-w-[160px]" data-testid="admin-recipient-email" />
              <Input value={recipient.reason} onChange={(e) => setRecipient({ ...recipient, reason: e.target.value })} placeholder={__t("Motivo verificado")} className="flex-1 min-w-[160px]" data-testid="admin-recipient-reason" />
              <Button size="sm" variant="outline" className="rounded-full" disabled={busy || !recipient.email.includes("@") || recipient.reason.trim().length < 5} onClick={() => act(() => axios.post(`${API}/orders/${orderId}/recipient`, recipient, auth(token)), "Destinatario actualizado")} data-testid="admin-recipient-submit">{__t("Cambiar")}</Button>
            </div>
          </Section>}
          <Section title={__t("Historial")} icon={Mail} testId="admin-order-history">
            <div className="max-h-72 overflow-y-auto text-xs space-y-1">
              {(o.history || []).slice().reverse().map((h, i) => <p key={i}><span className="text-muted-foreground">{h.at.slice(0, 19).replace("T", " ")}</span> · <b>{h.action}</b>{h.by ? ` · ${h.by.slice(0, 8)}` : ""}{Object.entries(h).filter(([k]) => !["at", "action", "by"].includes(k)).map(([k, v]) => ` · ${k}: ${typeof v === "object" ? JSON.stringify(v) : v}`).join("")}</p>)}
              {(o.client_emails || []).map((e, i) => <p key={`e${i}`} className="text-muted-foreground">{e.at.slice(0, 19).replace("T", " ")} {__t("· correo cliente «")}{e.kind}» · {e.status}</p>)}
            </div>
          </Section>
        </div>
      </div>
    </div>
  );
}
