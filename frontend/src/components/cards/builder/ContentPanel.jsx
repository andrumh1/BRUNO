import React, { useEffect, useState } from "react";
import axios from "axios";
import LocationPanel from "./LocationPanel";
import { Section, TextField, Choice, ToggleRow, Field } from "./controls";
import { CARD_TYPES } from "@/lib/cardDesign";
import { useFeatures } from "@/hooks/useFeatures";
import BubbleSelect from "@/components/BubbleSelect";
import { t as __t } from "@/contexts/LanguageContext";

const BUSINESS_TYPES = ["negocio", "empresarial", "servicios", "lugares"];

/** Tienda del MALL que abre el botón «Ver tienda» de la tarjeta (solo tiendas del dueño). */
const StoreLinkSection = ({ card, update, token }) => {
  const [stores, setStores] = useState(null);
  useEffect(() => {
    if (!token) return;
    axios.get(`${process.env.REACT_APP_BACKEND_URL}/api/mall/my-stores`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => setStores((Array.isArray(r.data) ? r.data : r.data.stores || []).filter((s) => s.status === "active"))).catch(() => setStores([]));
  }, [token]);
  if (stores === null || !stores.length) return null;
  const opts = [{ value: "", label: stores.length > 1 ? __t("Todas mis tiendas") : __t("Mi tienda") }, ...stores.map((s) => ({ value: s.id, label: `${s.name} · @${s.handle || s.slug}` }))];
  return (
    <Section title={__t("Tienda en el MALL")} defaultOpen={!!card.store_id} testId="section-store-link">
      <Field hint={__t("La tarjeta muestra el botón «Ver tienda» que lleva a tu tienda del MALL en un toque")}>
        <BubbleSelect value={card.store_id || ""} onChange={(v) => update({ store_id: v || "" })} options={opts} placeholder={__t("Tienda vinculada")} />
      </Field>
    </Section>
  );
};

const ContentPanel = ({ card, update, design, token }) => {
  const features = useFeatures();
  const ci = card.contact_info || {};
  const sc = card.showcase || {};
  const showcase = (design?.layout?.header || "classic") !== "classic";
  const setCI = (k, v) => update((p) => ({ ...p, contact_info: { ...(p.contact_info || {}), [k]: v } }));
  const setSC = (k, v) => update((p) => ({ ...p, showcase: { ...(p.showcase || {}), [k]: v } }));
  return (
    <div className="space-y-3" data-testid="panel-content">
      <Section title={__t("Tipo de tarjeta")} testId="section-card-type">
        <Field hint={__t("Define la función, no el diseño")}>
          <BubbleSelect value={card.card_type} onChange={(v) => update({ card_type: v })} options={CARD_TYPES.filter((o) => o.value !== "antesala" || features.antesala || card.card_type === "antesala").map((o) => ({ ...o, label: __t(o.label) }))} placeholder={__t("Tipo de tarjeta")} />
        </Field>
      </Section>
      {BUSINESS_TYPES.includes(card.card_type) && <StoreLinkSection card={card} update={update} token={token} />}
      <Section title={__t("Información")} testId="section-info">
        <TextField label={__t("Nombre o título *")} value={card.title} onChange={(v) => update({ title: v })} placeholder={showcase ? __t("Andrea Ruiz") : __t("Juan Pérez")} testId="input-title" />
        <div className="grid grid-cols-2 gap-3">
          <TextField label={showcase ? __t("Alias") : __t("Cargo")} value={card.subtitle} onChange={(v) => update({ subtitle: v })} placeholder={showcase ? "@andrea.ruiz" : __t("Diseñador UX")} testId="input-subtitle" />
          <TextField label={__t("Empresa")} value={ci.company} onChange={(v) => setCI("company", v)} placeholder={__t("BRUNO")} testId="input-company" />
        </div>
        <TextField label={showcase ? __t("Biografía breve") : __t("Descripción")} value={card.description} onChange={(v) => update({ description: v })} placeholder={__t("Cuenta en pocas líneas qué haces")} textarea testId="input-description" />
      </Section>
      <Section title={__t("Especialidad y datos profesionales")} defaultOpen={showcase || !!(sc.specialty || sc.city)} testId="section-showcase-pro">
        <TextField label={__t("Especialidad")} value={sc.specialty} onChange={(v) => setSC("specialty", v)} placeholder={__t("Model / Creator / Lifestyle")} testId="input-specialty" />
        <div className="grid grid-cols-3 gap-3">
          <TextField label={__t("Ciudad")} value={sc.city} onChange={(v) => setSC("city", v)} placeholder={__t("Madrid")} testId="input-pro-city" />
          <TextField label={__t("Disponibilidad")} value={sc.availability} onChange={(v) => setSC("availability", v)} placeholder={__t("Disponible")} testId="input-pro-availability" />
          <TextField label={__t("Agencia")} value={sc.agency} onChange={(v) => setSC("agency", v)} placeholder={__t("Opcional")} testId="input-pro-agency" />
        </div>
      </Section>
      <Section title={__t("Contacto directo")} testId="section-contact">
        <p className="text-xs text-muted-foreground -mt-1">{__t("Cada dato genera un botón de acción automático en la tarjeta.")}</p>
        <div className="grid grid-cols-2 gap-3">
          <TextField label="WhatsApp" value={ci.whatsapp} onChange={(v) => setCI("whatsapp", v)} placeholder="+34 600 000 000" testId="input-whatsapp" />
          <TextField label={__t("Teléfono")} value={ci.phone} onChange={(v) => setCI("phone", v)} placeholder="+34 600 000 000" testId="input-phone" />
          <TextField label={__t("Email")} value={ci.email} onChange={(v) => setCI("email", v)} placeholder="hola@correo.com" type="email" testId="input-email" />
          <TextField label={__t("Sitio web")} value={ci.website} onChange={(v) => setCI("website", v)} placeholder="tuweb.com" testId="input-website" />
        </div>
        <TextField label={__t("Dirección")} value={ci.address} onChange={(v) => setCI("address", v)} placeholder={__t("Calle, ciudad")} testId="input-address" />
      </Section>
      <LocationPanel card={card} update={update} token={token} />
      <Section title={__t("Contacto por finalidad")} defaultOpen={showcase || !!(sc.booking || sc.collab || sc.press)} testId="section-purpose">
        <p className="text-xs text-muted-foreground -mt-1">{__t("Correo, teléfono o enlace. Solo se muestran los que rellenes.")}</p>
        <TextField label={__t("Contrataciones")} value={sc.booking} onChange={(v) => setSC("booking", v)} placeholder="booking@correo.com" testId="input-purpose-booking" />
        <TextField label={__t("Colaboraciones")} value={sc.collab} onChange={(v) => setSC("collab", v)} placeholder="colabs@correo.com" testId="input-purpose-collab" />
        <TextField label={__t("Prensa")} value={sc.press} onChange={(v) => setSC("press", v)} placeholder="prensa@correo.com" testId="input-purpose-press" />
      </Section>
      <Section title={__t("Visibilidad")} defaultOpen={false} testId="section-visibility">
        <ToggleRow label={__t("Tarjeta pública")} desc="Cualquiera con el enlace, QR o NFC puede verla" checked={card.is_public} onChange={(v) => update({ is_public: v })} testId="toggle-public" />
        <ToggleRow label={__t("Mostrar en el feed")} desc="Aparece en Explorar tarjetas" checked={card.show_in_feed} onChange={(v) => update({ show_in_feed: v })} testId="toggle-feed" />
      </Section>
    </div>
  );
};

export const CtaFields = ({ design, updateDesign }) => (
  <div className="grid grid-cols-2 gap-3">
    <TextField label={__t("Texto del botón")} value={design.cta.label} onChange={(v) => updateDesign({ cta: { label: v } })} placeholder={__t("Reservar cita")} testId="input-cta-label" />
    <TextField label={__t("Enlace")} value={design.cta.url} onChange={(v) => updateDesign({ cta: { url: v } })} placeholder="https://" testId="input-cta-url" />
  </div>
);

export { Choice };
export default ContentPanel;
