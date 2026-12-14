/* /servicios/formulario/:orderId — formularios específicos por plan (A $30 · B $30 · D B-Mall 3D $50 · C BRUNO Total $80). Solo se abren con el pago confirmado (token personal por correo / retorno de pago). */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { t as __t } from "@/contexts/LanguageContext";
import axios from "axios";
import { useParams } from "react-router-dom";
import { CheckCircle2, Lock, Plus, Trash2, Upload, Loader2, Sparkles, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { API, t, lang, glass, errText, auth } from "./serviceApi";
import { PRESETS } from "@/lib/cardDesign";
import { ACCENT_SWATCHES } from "@/components/mall/mallCatalog";
import EN from "@/i18n/en.json";

const tx = (s) => (lang() === "en" ? EN[s] || s : s);

const FREE_PRESETS = PRESETS.filter((p) => !p.premium && p.id !== "custom");
const CARD_TYPES = [["personal", "Personal", "Personal"], ["negocio", "Negocio", "Business"], ["mascota", "Mascota", "Pet"], ["guardian", "Guardián", "Guardian"], ["cv", "CV / Currículum", "CV / Résumé"]];
const STORE_TYPES = [["products", "Productos", "Products"], ["services", "Servicios", "Services"], ["restaurant", "Restaurante", "Restaurant"], ["rentals", "Arriendos", "Rentals"]];
const PAY_IN = [["stripe", "Tarjeta (Stripe, dentro de BRUNO)", "Card (Stripe, inside BRUNO)"], ["octo", "Octo (dentro de BRUNO)", "Octo (inside BRUNO)"]];
const PAY_OUT = [["cash", "Efectivo", "Cash"], ["transfer", "Transferencia", "Bank transfer"], ["nequi", "Nequi", "Nequi"], ["daviplata", "Daviplata", "Daviplata"], ["zelle", "Zelle", "Zelle"], ["paypal", "PayPal", "PayPal"], ["other", "Otro", "Other"]];
const MAX = 20;

const Field = ({ label, hint, children, testId }) => <label className="block text-sm" data-testid={testId}><span className="font-semibold text-gray-800">{label}</span>{children}{hint && <span className="block text-[11px] text-gray-500 mt-1">{hint}</span>}</label>;
const Chips = ({ options, value, onChange, multi = false, testId }) => (
  <div className="flex flex-wrap gap-2 mt-1.5" data-testid={testId}>
    {options.map(([v, es, en]) => { const on = multi ? value.includes(v) : value === v; return <button key={v} type="button" onClick={() => onChange(multi ? (on ? value.filter((x) => x !== v) : [...value, v]) : v)} className={`rounded-full px-3 py-1.5 text-xs font-semibold border transition-colors ${on ? "bg-[#fa632e] text-white border-[#fa632e]" : "bg-white/70 border-gray-200 text-gray-700"}`} data-testid={`${testId}-${v}`}>{t(es, en)}</button>; })}
  </div>
);

const FileField = ({ label, orderId, token, field, value, onChange, testId }) => {
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(""); const ref = useRef(null);
  const up = async (file) => {
    if (!file) return; setBusy(true); setErr("");
    try { const fd = new FormData(); fd.append("file", file); const r = await axios.post(`${API}/plans/orders/${orderId}/upload`, fd, { params: { field, t: token } }); onChange({ public_id: r.data.public_id, preview: r.data.preview_url, name: r.data.name }); }
    catch (e) { setErr(errText(e, t("No se pudo subir el archivo.", "Upload failed."))); } finally { setBusy(false); }
  };
  return (
    <div className="text-sm" data-testid={testId}>
      <span className="font-semibold text-gray-800">{label}</span>
      <div className="mt-1.5 flex items-center gap-3">
        {value?.preview ? <img src={value.preview} alt="" className="w-14 h-14 rounded-xl object-cover border" /> : <div className="w-14 h-14 rounded-xl bg-gray-100 grid place-items-center text-gray-400"><Upload className="w-5 h-5" /></div>}
        <div className="min-w-0 flex-1">
          <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => up(e.target.files?.[0])} />
          <Button type="button" variant="outline" size="sm" className="rounded-full" disabled={busy} onClick={() => ref.current?.click()} data-testid={`${testId}-btn`}>{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : value ? t("Cambiar", "Change") : t("Subir imagen", "Upload image")}</Button>
          <p className="text-[11px] text-gray-500 mt-1 truncate">{value?.name || t("JPG, PNG o WebP · máx. 5 MB · se guarda en privado", "JPG, PNG or WebP · max 5 MB · stored privately")}</p>
          {err && <p className="text-[11px] text-red-600">{err}</p>}
        </div>
      </div>
    </div>
  );
};

const TemplatePicker = ({ value, onChange, accent, onAccent }) => (
  <div className="space-y-2">
    <span className="font-semibold text-gray-800 text-sm">{t("Plantilla básica", "Basic template")}</span>
    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2" data-testid="form-template-grid">
      {FREE_PRESETS.map((p) => <button key={p.id} type="button" onClick={() => onChange(p.id)} className={`rounded-xl border p-2 text-left text-xs ${value === p.id ? "border-[#fa632e] ring-2 ring-[#fa632e]/30 bg-white" : "border-gray-200 bg-white/60"}`} data-testid={`form-template-${p.id}`}><b className="block truncate">{tx(p.name)}</b><span className="block text-[10px] text-gray-500 truncate">{tx(p.desc)}</span></button>)}
    </div>
    <span className="font-semibold text-gray-800 text-sm block pt-1">{t("Color de acento", "Accent color")}</span>
    <div className="flex flex-wrap gap-2" data-testid="form-accent-row">{ACCENT_SWATCHES.map((c) => <button key={c} type="button" onClick={() => onAccent(c)} className={`w-8 h-8 rounded-full border-2 ${accent === c ? "border-gray-900 scale-110" : "border-white"}`} style={{ background: c }} aria-label={c} data-testid={`form-accent-${c.slice(1)}`} />)}</div>
  </div>
);

function FormA({ orderId, token, info, onDone }) {
  const [f, setF] = useState({ full_name: info.name && !info.name.includes("@") ? info.name : "", username: "", card_type: "personal", email: info.email || "", phone: "", photo: null, links: [{ label: "", url: "" }], template: "classic", accent: "#FF7000", language: info.language || "es", notes: "" });
  const [consent, setConsent] = useState(false); const [busy, setBusy] = useState(false); const [err, setErr] = useState(""); const [uname, setUname] = useState(null);
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  useEffect(() => {
    const u = f.username.replace(/^@/, "").trim(); if (!u) { setUname(null); return undefined; }
    const h = setTimeout(() => axios.get(`${API}/plans/username-check`, { params: { u } }).then((r) => setUname(r.data)).catch(() => setUname(null)), 450);
    return () => clearTimeout(h);
  }, [f.username]);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr("");
    try { const r = await axios.post(`${API}/plans/orders/${orderId}/form`, { consent, form: { ...f, photo: f.photo?.public_id || "", links: f.links.filter((l) => l.url) } }, { params: { t: token } }); onDone(r.data); }
    catch (e2) { setErr(errText(e2, t("No se pudo enviar el formulario.", "The form could not be submitted."))); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="space-y-5" data-testid="plan-form-a">
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label={t("Nombre completo *", "Full name *")}><Input required value={f.full_name} onChange={(e) => set("full_name", e.target.value)} className="mt-1.5 bg-white/80" data-testid="form-a-full-name" /></Field>
        <Field label={t("@usuario deseado", "Desired @username")} hint={uname ? (uname.available ? t("Disponible ✓", "Available ✓") : t("No disponible: elige otro", "Not available: choose another")) : t("3 a 30 letras, números, puntos o guiones bajos", "3–30 letters, numbers, dots or underscores")}>
          <div className="relative mt-1.5"><span className="absolute left-3 top-2.5 text-gray-400">@</span><Input value={f.username} onChange={(e) => set("username", e.target.value.replace(/^@/, ""))} className={`pl-7 bg-white/80 ${uname ? (uname.available ? "border-emerald-400" : "border-red-400") : ""}`} data-testid="form-a-username" /></div>
        </Field>
      </div>
      <Field label={t("Tipo de tarjeta *", "Card type *")}><Chips options={CARD_TYPES} value={f.card_type} onChange={(v) => set("card_type", v)} testId="form-a-type" /></Field>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label={t("Correo *", "Email *")}><Input type="email" required value={f.email} onChange={(e) => set("email", e.target.value)} className="mt-1.5 bg-white/80" data-testid="form-a-email" /></Field>
        <Field label={t("Teléfono / WhatsApp", "Phone / WhatsApp")}><Input value={f.phone} onChange={(e) => set("phone", e.target.value)} placeholder="+1 …" className="mt-1.5 bg-white/80" data-testid="form-a-phone" /></Field>
      </div>
      <FileField label={t("Foto o logo", "Photo or logo")} orderId={orderId} token={token} field="photo" value={f.photo} onChange={(v) => set("photo", v)} testId="form-a-photo" />
      <div className="space-y-2" data-testid="form-a-links">
        <span className="font-semibold text-gray-800 text-sm">{t("Enlaces sociales / web", "Social / web links")}</span>
        {f.links.map((l, i) => (
          <div key={i} className="flex gap-2"><Input value={l.label} onChange={(e) => set("links", f.links.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} placeholder={t("Instagram, web…", "Instagram, website…")} className="w-32 bg-white/80" /><Input value={l.url} onChange={(e) => set("links", f.links.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} placeholder="https://…" className="flex-1 bg-white/80" data-testid={`form-a-link-${i}`} />{f.links.length > 1 && <Button type="button" variant="ghost" size="icon" onClick={() => set("links", f.links.filter((_, j) => j !== i))}><Trash2 className="w-4 h-4" /></Button>}</div>
        ))}
        {f.links.length < 12 && <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={() => set("links", [...f.links, { label: "", url: "" }])} data-testid="form-a-add-link"><Plus className="w-4 h-4 mr-1" />{t("Añadir enlace", "Add link")}</Button>}
      </div>
      <TemplatePicker value={f.template} onChange={(v) => set("template", v)} accent={f.accent} onAccent={(v) => set("accent", v)} />
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label={t("Idioma de preferencia", "Preferred language")}><Chips options={[["es", "Español", "Spanish"], ["en", "Inglés", "English"]]} value={f.language} onChange={(v) => set("language", v)} testId="form-a-lang" /></Field>
      </div>
      <Field label={t("Notas", "Notes")}><Textarea rows={3} value={f.notes} onChange={(e) => set("notes", e.target.value)} className="mt-1.5 bg-white/80" placeholder={t("Colores, orden de la información, indicaciones especiales…", "Colors, information order, special instructions…")} data-testid="form-a-notes" /></Field>
      <label className="flex items-start gap-2 text-xs text-gray-700" data-testid="form-consent"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5" data-testid="form-consent-check" /><span>{t("Autorizo el envío de estos datos y archivos a bruno@brunocard.com y su uso por OVC para crear mi tarjeta. Confirmo que tengo permiso para compartirlos. *", "I authorize sending this data and files to bruno@brunocard.com and their use by OVC to create my card. I confirm I have permission to share them. *")}</span></label>
      {err && <p className="text-sm text-red-600" data-testid="form-error">{err}</p>}
      <Button type="submit" disabled={busy || !consent} className="rounded-full h-12 px-6 bg-[#fa632e] hover:bg-[#e65a29]" data-testid="form-submit">{busy ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}{t("Enviar formulario", "Submit form")}</Button>
    </form>
  );
}

const emptyProduct = () => ({ name: "", price: "", description: "", category: "", photo: null });

function FormB({ orderId, token, info, onDone }) {
  const [f, setF] = useState({ owner: { name: info.name && !info.name.includes("@") ? info.name : "", email: info.email || "", phone: "", document: "" }, business: { name: "", legal_name: "", tax_id: "" }, store_type: "products", store_name: "", store_description: "", logo: null, address: "", coverage_zone: "", payment_inside: ["stripe"], payment_outside: [], payment_notes: "", template: "classic", accent: "#FF7000", language: info.language || "es", notes: "", products: [emptyProduct()], extra_products_interest: false });
  const [consent, setConsent] = useState(false); const [busy, setBusy] = useState(false); const [err, setErr] = useState(""); const [limitMsg, setLimitMsg] = useState(false);
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  const setP = (i, k, v) => set("products", f.products.map((p, j) => (j === i ? { ...p, [k]: v } : p)));
  const addProduct = () => { if (f.products.length >= MAX) { setLimitMsg(true); return; } set("products", [...f.products, emptyProduct()]); };
  const filled = f.products.filter((p) => p.name.trim()).length;
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr("");
    try { const r = await axios.post(`${API}/plans/orders/${orderId}/form`, { consent, form: { ...f, logo: f.logo?.public_id || "", products: f.products.filter((p) => p.name.trim()).map((p) => ({ ...p, photo: p.photo?.public_id || "" })) } }, { params: { t: token } }); onDone(r.data); }
    catch (e2) { setErr(errText(e2, t("No se pudo enviar el formulario.", "The form could not be submitted."))); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="space-y-6" data-testid="plan-form-b">
      <section className="space-y-3"><h3 className="font-bold text-gray-900">{t("Responsable y negocio", "Owner and business")}</h3>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label={t("Nombre del responsable *", "Owner name *")}><Input required value={f.owner.name} onChange={(e) => set("owner", { ...f.owner, name: e.target.value })} className="mt-1.5 bg-white/80" data-testid="form-b-owner-name" /></Field>
          <Field label={t("Correo del responsable *", "Owner email *")}><Input type="email" required value={f.owner.email} onChange={(e) => set("owner", { ...f.owner, email: e.target.value })} className="mt-1.5 bg-white/80" data-testid="form-b-owner-email" /></Field>
          <Field label={t("Teléfono / WhatsApp", "Phone / WhatsApp")}><Input value={f.owner.phone} onChange={(e) => set("owner", { ...f.owner, phone: e.target.value })} className="mt-1.5 bg-white/80" data-testid="form-b-owner-phone" /></Field>
          <Field label={t("Nombre comercial del negocio", "Business trade name")}><Input value={f.business.name} onChange={(e) => set("business", { ...f.business, name: e.target.value })} className="mt-1.5 bg-white/80" data-testid="form-b-business-name" /></Field>
        </div>
      </section>
      <section className="space-y-3"><h3 className="font-bold text-gray-900">{t("Tu tienda", "Your store")}</h3>
        <Field label={t("Tipo de tienda *", "Store type *")}><Chips options={STORE_TYPES} value={f.store_type} onChange={(v) => set("store_type", v)} testId="form-b-store-type" /></Field>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label={t("Nombre de la tienda *", "Store name *")}><Input required value={f.store_name} onChange={(e) => set("store_name", e.target.value)} className="mt-1.5 bg-white/80" data-testid="form-b-store-name" /></Field>
          <FileField label={t("Logo", "Logo")} orderId={orderId} token={token} field="logo" value={f.logo} onChange={(v) => set("logo", v)} testId="form-b-logo" />
        </div>
        <Field label={t("Descripción de la tienda", "Store description")}><Textarea rows={3} value={f.store_description} onChange={(e) => set("store_description", e.target.value)} className="mt-1.5 bg-white/80" data-testid="form-b-store-description" /></Field>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label={t("Dirección (si aplica)", "Address (if applicable)")} hint={t("Con dirección, tu tienda tendrá pin en el mapa de BRUNO.", "With an address, your store gets a pin on the BRUNO map.")}><Input value={f.address} onChange={(e) => set("address", e.target.value)} className="mt-1.5 bg-white/80" data-testid="form-b-address" /></Field>
          <Field label={t("Zona de cobertura (si aplica)", "Coverage area (if applicable)")}><Input value={f.coverage_zone} onChange={(e) => set("coverage_zone", e.target.value)} placeholder={t("Ej. Bogotá norte, 10 km", "E.g. North Miami, 10 km")} className="mt-1.5 bg-white/80" data-testid="form-b-coverage" /></Field>
        </div>
        <Field label={t("Métodos de pago dentro de BRUNO", "Payment methods inside BRUNO")}><Chips multi options={PAY_IN} value={f.payment_inside} onChange={(v) => set("payment_inside", v)} testId="form-b-pay-in" /></Field>
        <Field label={t("Métodos de pago fuera de BRUNO", "Payment methods outside BRUNO")}><Chips multi options={PAY_OUT} value={f.payment_outside} onChange={(v) => set("payment_outside", v)} testId="form-b-pay-out" /></Field>
        <TemplatePicker value={f.template} onChange={(v) => set("template", v)} accent={f.accent} onAccent={(v) => set("accent", v)} />
        <Field label={t("Idioma de la tienda", "Store language")}><Chips options={[["es", "Español", "Spanish"], ["en", "Inglés", "English"]]} value={f.language} onChange={(v) => set("language", v)} testId="form-b-lang" /></Field>
      </section>
      <section className="space-y-3" data-testid="form-b-products">
        <div className="flex items-center justify-between"><h3 className="font-bold text-gray-900">{t("Productos", "Products")}</h3><span className="text-xs font-semibold rounded-full bg-gray-100 px-2.5 py-1" data-testid="form-b-product-count">{filled} / {MAX}</span></div>
        {f.products.map((p, i) => (
          <div key={i} className="rounded-2xl border border-gray-200 bg-white/70 p-3 space-y-2" data-testid={`form-b-product-${i}`}>
            <div className="flex items-center justify-between"><span className="text-xs font-bold text-gray-500">#{i + 1}</span>{f.products.length > 1 && <Button type="button" variant="ghost" size="icon" onClick={() => { setLimitMsg(false); set("products", f.products.filter((_, j) => j !== i)); }} data-testid={`form-b-product-${i}-remove`}><Trash2 className="w-4 h-4" /></Button>}</div>
            <div className="grid sm:grid-cols-3 gap-2">
              <Input value={p.name} onChange={(e) => setP(i, "name", e.target.value)} placeholder={t("Nombre *", "Name *")} className="bg-white/80 sm:col-span-2" data-testid={`form-b-product-${i}-name`} />
              <Input value={p.price} onChange={(e) => setP(i, "price", e.target.value)} placeholder={t("Precio", "Price")} inputMode="decimal" className="bg-white/80" data-testid={`form-b-product-${i}-price`} />
            </div>
            <div className="grid sm:grid-cols-3 gap-2">
              <Input value={p.category} onChange={(e) => setP(i, "category", e.target.value)} placeholder={t("Categoría / grupo", "Category / group")} className="bg-white/80" data-testid={`form-b-product-${i}-category`} />
              <Input value={p.description} onChange={(e) => setP(i, "description", e.target.value)} placeholder={t("Descripción", "Description")} className="bg-white/80 sm:col-span-2" data-testid={`form-b-product-${i}-description`} />
            </div>
            <FileField label={t("Foto del producto", "Product photo")} orderId={orderId} token={token} field={`product_${i + 1}`} value={p.photo} onChange={(v) => setP(i, "photo", v)} testId={`form-b-product-${i}-photo`} />
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="outline" className="rounded-full" onClick={addProduct} data-testid="form-b-add-product"><Plus className="w-4 h-4 mr-1" />{t("Añadir producto", "Add product")}</Button>
          {f.products.length >= MAX && <span className="text-xs text-gray-600" data-testid="form-b-limit-reached">{t("Llegaste a los 20 incluidos.", "You reached the 20 included.")}</span>}
        </div>
        {limitMsg && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 flex gap-2" data-testid="form-b-limit-message">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <div>{t("El plan incluye hasta 20 productos. Los productos adicionales se ofrecerán como un extra futuro, sin cobrarlos en este plan.", "The plan includes up to 20 products. Additional products will be offered as a future extra, not charged in this plan.")}
              <label className="flex items-center gap-2 mt-2 text-xs"><input type="checkbox" checked={f.extra_products_interest} onChange={(e) => set("extra_products_interest", e.target.checked)} data-testid="form-b-extra-interest" />{t("Me interesa cargar más productos cuando esté disponible", "I am interested in loading more products when available")}</label>
            </div>
          </div>
        )}
      </section>
      <Field label={t("Notas", "Notes")}><Textarea rows={3} value={f.notes} onChange={(e) => set("notes", e.target.value)} className="mt-1.5 bg-white/80" data-testid="form-b-notes" /></Field>
      <label className="flex items-start gap-2 text-xs text-gray-700" data-testid="form-consent"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5" data-testid="form-consent-check" /><span>{t("Autorizo el envío de estos datos y archivos a bruno@brunocard.com y su uso por OVC para crear mi perfil y mi tienda. Confirmo que tengo permiso para compartirlos. *", "I authorize sending this data and files to bruno@brunocard.com and their use by OVC to create my profile and store. I confirm I have permission to share them. *")}</span></label>
      {err && <p className="text-sm text-red-600" data-testid="form-error">{err}</p>}
      <Button type="submit" disabled={busy || !consent} className="rounded-full h-12 px-6 bg-[#fa632e] hover:bg-[#e65a29]" data-testid="form-submit">{busy ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}{t("Enviar formulario", "Submit form")}</Button>
    </form>
  );
}

const PRINTABLES = [["cards_print", "Tarjetas en alta resolución (frente y reverso)", "High-resolution cards (front and back)"], ["qr_counter", "QR para mesa o mostrador", "QR for table or counter"], ["qr_sticker", "QR adhesivo", "QR sticker"], ["qr_poster", "Afiche con QR", "QR poster"]];

/** Plan C · BRUNO Total: datos de la B-Card (como A) + tienda (como B, productos opcionales) + imprimibles. */
function FormC({ orderId, token, info, onDone }) {
  const [f, setF] = useState({ full_name: info.name && !info.name.includes("@") ? info.name : "", username: "", card_type: "personal", email: info.email || "", phone: "", photo: null, links: [{ label: "", url: "" }], template: "classic", accent: "#FF7000", language: info.language || "es", notes: "" });
  const [st, setSt] = useState({ business: { name: "" }, store_type: "products", store_name: "", store_description: "", logo: null, address: "", coverage_zone: "", payment_inside: ["stripe"], payment_outside: [], payment_notes: "", products: [emptyProduct()] });
  const [pr, setPr] = useState({ items: PRINTABLES.map((x) => x[0]), notes: "" });
  const [consent, setConsent] = useState(false); const [busy, setBusy] = useState(false); const [err, setErr] = useState(""); const [uname, setUname] = useState(null);
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  const setS = (k, v) => setSt((s) => ({ ...s, [k]: v }));
  const setP = (i, k, v) => setS("products", st.products.map((p, j) => (j === i ? { ...p, [k]: v } : p)));
  const filled = st.products.filter((p) => p.name.trim()).length;
  useEffect(() => {
    const u = f.username.replace(/^@/, "").trim(); if (!u) { setUname(null); return undefined; }
    const h = setTimeout(() => axios.get(`${API}/plans/username-check`, { params: { u } }).then((r) => setUname(r.data)).catch(() => setUname(null)), 450);
    return () => clearTimeout(h);
  }, [f.username]);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr("");
    const store = { ...st, logo: st.logo?.public_id || "", products: st.products.filter((p) => p.name.trim()).map((p) => ({ ...p, photo: p.photo?.public_id || "" })) };
    try { const r = await axios.post(`${API}/plans/orders/${orderId}/form`, { consent, form: { ...f, photo: f.photo?.public_id || "", links: f.links.filter((l) => l.url), store, printables: pr } }, { params: { t: token } }); onDone(r.data); }
    catch (e2) { setErr(errText(e2, t("No se pudo enviar el formulario.", "The form could not be submitted."))); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="space-y-7" data-testid="plan-form-c">
      <section className="space-y-4" data-testid="form-c-card-section"><h3 className="font-bold text-gray-900 flex items-center gap-2"><span className="w-6 h-6 rounded-full bg-[#fa632e] text-white text-xs grid place-items-center">1</span>{t("Tu perfil y tus B-Cards", "Your profile and B-Cards")}</h3>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label={t("Nombre completo *", "Full name *")}><Input required value={f.full_name} onChange={(e) => set("full_name", e.target.value)} className="mt-1.5 bg-white/80" data-testid="form-c-full-name" /></Field>
          <Field label={t("@usuario deseado", "Desired @username")} hint={uname ? (uname.available ? t("Disponible ✓", "Available ✓") : t("No disponible: elige otro", "Not available: choose another")) : t("3 a 30 letras, números, puntos o guiones bajos", "3–30 letters, numbers, dots or underscores")}>
            <div className="relative mt-1.5"><span className="absolute left-3 top-2.5 text-gray-400">@</span><Input value={f.username} onChange={(e) => set("username", e.target.value.replace(/^@/, ""))} className={`pl-7 bg-white/80 ${uname ? (uname.available ? "border-emerald-400" : "border-red-400") : ""}`} data-testid="form-c-username" /></div>
          </Field>
        </div>
        <Field label={t("Tipo de la primera tarjeta *", "Type of the first card *")} hint={t("Hasta 3 B-Cards: indica en las notas los otros tipos que quieres.", "Up to 3 B-Cards: list the other types you want in the notes.")}><Chips options={CARD_TYPES} value={f.card_type} onChange={(v) => set("card_type", v)} testId="form-c-type" /></Field>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label={t("Correo *", "Email *")}><Input type="email" required value={f.email} onChange={(e) => set("email", e.target.value)} className="mt-1.5 bg-white/80" data-testid="form-c-email" /></Field>
          <Field label={t("Teléfono / WhatsApp", "Phone / WhatsApp")}><Input value={f.phone} onChange={(e) => set("phone", e.target.value)} placeholder="+1 …" className="mt-1.5 bg-white/80" data-testid="form-c-phone" /></Field>
        </div>
        <FileField label={t("Foto o logo", "Photo or logo")} orderId={orderId} token={token} field="photo" value={f.photo} onChange={(v) => set("photo", v)} testId="form-c-photo" />
        <div className="space-y-2" data-testid="form-c-links">
          <span className="font-semibold text-gray-800 text-sm">{t("Enlaces de WhatsApp, redes y web", "WhatsApp, social and web links")}</span>
          {f.links.map((l, i) => (
            <div key={i} className="flex gap-2"><Input value={l.label} onChange={(e) => set("links", f.links.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} placeholder={t("Instagram, web…", "Instagram, website…")} className="w-32 bg-white/80" /><Input value={l.url} onChange={(e) => set("links", f.links.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} placeholder="https://…" className="flex-1 bg-white/80" data-testid={`form-c-link-${i}`} />{f.links.length > 1 && <Button type="button" variant="ghost" size="icon" onClick={() => set("links", f.links.filter((_, j) => j !== i))}><Trash2 className="w-4 h-4" /></Button>}</div>
          ))}
          {f.links.length < 12 && <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={() => set("links", [...f.links, { label: "", url: "" }])} data-testid="form-c-add-link"><Plus className="w-4 h-4 mr-1" />{t("Añadir enlace", "Add link")}</Button>}
        </div>
        <TemplatePicker value={f.template} onChange={(v) => set("template", v)} accent={f.accent} onAccent={(v) => set("accent", v)} />
        <Field label={t("Idioma de preferencia", "Preferred language")}><Chips options={[["es", "Español", "Spanish"], ["en", "Inglés", "English"]]} value={f.language} onChange={(v) => set("language", v)} testId="form-c-lang" /></Field>
      </section>
      <section className="space-y-4" data-testid="form-c-store-section"><h3 className="font-bold text-gray-900 flex items-center gap-2"><span className="w-6 h-6 rounded-full bg-[#0489D8] text-white text-xs grid place-items-center">2</span>{t("Tu tienda en el B-MALL", "Your B-MALL store")}</h3>
        <Field label={t("Tipo de tienda *", "Store type *")}><Chips options={STORE_TYPES} value={st.store_type} onChange={(v) => setS("store_type", v)} testId="form-c-store-type" /></Field>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label={t("Nombre de la tienda *", "Store name *")}><Input required value={st.store_name} onChange={(e) => setS("store_name", e.target.value)} className="mt-1.5 bg-white/80" data-testid="form-c-store-name" /></Field>
          <FileField label={t("Logo de la tienda", "Store logo")} orderId={orderId} token={token} field="logo" value={st.logo} onChange={(v) => setS("logo", v)} testId="form-c-logo" />
        </div>
        <Field label={t("Descripción de la tienda", "Store description")}><Textarea rows={3} value={st.store_description} onChange={(e) => setS("store_description", e.target.value)} className="mt-1.5 bg-white/80" data-testid="form-c-store-description" /></Field>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label={t("Nombre comercial del negocio", "Business trade name")}><Input value={st.business.name} onChange={(e) => setS("business", { name: e.target.value })} className="mt-1.5 bg-white/80" data-testid="form-c-business-name" /></Field>
          <Field label={t("Dirección (si aplica)", "Address (if applicable)")} hint={t("Con dirección, tu tienda tendrá pin en el mapa de BRUNO.", "With an address, your store gets a pin on the BRUNO map.")}><Input value={st.address} onChange={(e) => setS("address", e.target.value)} className="mt-1.5 bg-white/80" data-testid="form-c-address" /></Field>
          <Field label={t("Zona de cobertura (si aplica)", "Coverage area (if applicable)")}><Input value={st.coverage_zone} onChange={(e) => setS("coverage_zone", e.target.value)} placeholder={t("Ej. Bogotá norte, 10 km", "E.g. North Miami, 10 km")} className="mt-1.5 bg-white/80" data-testid="form-c-coverage" /></Field>
        </div>
        <Field label={t("Métodos de pago dentro de BRUNO", "Payment methods inside BRUNO")}><Chips multi options={PAY_IN} value={st.payment_inside} onChange={(v) => setS("payment_inside", v)} testId="form-c-pay-in" /></Field>
        <Field label={t("Métodos de pago fuera de BRUNO", "Payment methods outside BRUNO")}><Chips multi options={PAY_OUT} value={st.payment_outside} onChange={(v) => setS("payment_outside", v)} testId="form-c-pay-out" /></Field>
        <div className="space-y-3" data-testid="form-c-products">
          <div className="flex items-center justify-between"><span className="font-semibold text-gray-800 text-sm">{t("Productos (opcional, hasta 20)", "Products (optional, up to 20)")}</span><span className="text-xs font-semibold rounded-full bg-gray-100 px-2.5 py-1" data-testid="form-c-product-count">{filled} / {MAX}</span></div>
          {st.products.map((p, i) => (
            <div key={i} className="rounded-2xl border border-gray-200 bg-white/70 p-3 space-y-2" data-testid={`form-c-product-${i}`}>
              <div className="flex items-center justify-between"><span className="text-xs font-bold text-gray-500">#{i + 1}</span>{st.products.length > 1 && <Button type="button" variant="ghost" size="icon" onClick={() => setS("products", st.products.filter((_, j) => j !== i))} data-testid={`form-c-product-${i}-remove`}><Trash2 className="w-4 h-4" /></Button>}</div>
              <div className="grid sm:grid-cols-3 gap-2">
                <Input value={p.name} onChange={(e) => setP(i, "name", e.target.value)} placeholder={t("Nombre", "Name")} className="bg-white/80 sm:col-span-2" data-testid={`form-c-product-${i}-name`} />
                <Input value={p.price} onChange={(e) => setP(i, "price", e.target.value)} placeholder={t("Precio", "Price")} inputMode="decimal" className="bg-white/80" data-testid={`form-c-product-${i}-price`} />
              </div>
              <div className="grid sm:grid-cols-3 gap-2">
                <Input value={p.category} onChange={(e) => setP(i, "category", e.target.value)} placeholder={t("Categoría / grupo", "Category / group")} className="bg-white/80" />
                <Input value={p.description} onChange={(e) => setP(i, "description", e.target.value)} placeholder={t("Descripción", "Description")} className="bg-white/80 sm:col-span-2" />
              </div>
              <FileField label={t("Foto del producto", "Product photo")} orderId={orderId} token={token} field={`product_${i + 1}`} value={p.photo} onChange={(v) => setP(i, "photo", v)} testId={`form-c-product-${i}-photo`} />
            </div>
          ))}
          {st.products.length < MAX && <Button type="button" variant="outline" className="rounded-full" onClick={() => setS("products", [...st.products, emptyProduct()])} data-testid="form-c-add-product"><Plus className="w-4 h-4 mr-1" />{t("Añadir producto", "Add product")}</Button>}
        </div>
      </section>
      <section className="space-y-3" data-testid="form-c-printables-section"><h3 className="font-bold text-gray-900 flex items-center gap-2"><span className="w-6 h-6 rounded-full bg-[#B10E0E] text-white text-xs grid place-items-center">3</span>{t("Tus imprimibles", "Your printables")}</h3>
        <p className="text-xs text-gray-600">{t("Archivos en alta resolución listos para imprimir. Te los enviamos por correo y quedan descargables desde tu pedido en BRUNO.", "High-resolution print-ready files. We email them to you and they stay downloadable from your order in BRUNO.")}</p>
        <div className="grid sm:grid-cols-2 gap-2" data-testid="form-c-printables">
          {PRINTABLES.map(([v, es, en]) => { const on = pr.items.includes(v); return <label key={v} className={`flex items-center gap-2 rounded-2xl border px-3 py-2.5 text-sm cursor-pointer ${on ? "border-[#B10E0E] bg-red-50/60" : "border-gray-200 bg-white/70"}`} data-testid={`form-c-printable-${v}`}><input type="checkbox" checked={on} onChange={() => setPr({ ...pr, items: on ? pr.items.filter((x) => x !== v) : [...pr.items, v] })} />{t(es, en)}</label>; })}
        </div>
        <Field label={t("Indicaciones para los imprimibles", "Instructions for the printables")}><Textarea rows={2} value={pr.notes} onChange={(e) => setPr({ ...pr, notes: e.target.value })} className="mt-1.5 bg-white/80" placeholder={t("Tamaños, cantidad de QR, textos que deben llevar…", "Sizes, number of QR codes, texts they should include…")} data-testid="form-c-printables-notes" /></Field>
      </section>
      <Field label={t("Notas generales", "General notes")}><Textarea rows={3} value={f.notes} onChange={(e) => set("notes", e.target.value)} className="mt-1.5 bg-white/80" placeholder={t("Los otros tipos de tarjeta que quieres (hasta 3), colores, orden de la información…", "The other card types you want (up to 3), colors, information order…")} data-testid="form-c-notes" /></Field>
      <label className="flex items-start gap-2 text-xs text-gray-700" data-testid="form-consent"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5" data-testid="form-consent-check" /><span>{t("Autorizo el envío de estos datos y archivos a bruno@brunocard.com y su uso por OVC para crear mi perfil, mis B-Cards, mi tienda y mis imprimibles. Confirmo que tengo permiso para compartirlos. *", "I authorize sending this data and files to bruno@brunocard.com and their use by OVC to create my profile, B-Cards, store and printables. I confirm I have permission to share them. *")}</span></label>
      {err && <p className="text-sm text-red-600" data-testid="form-error">{err}</p>}
      <Button type="submit" disabled={busy || !consent} className="rounded-full h-12 px-6 bg-[#fa632e] hover:bg-[#e65a29]" data-testid="form-submit">{busy ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}{t("Enviar formulario", "Submit form")}</Button>
    </form>
  );
}

export default function PlanFormPage() {
  const { orderId } = useParams();
  const { token: jwt } = useAuth();
  const q = useMemo(() => new URLSearchParams(window.location.search), []);
  const token = q.get("t") || "";
  const [info, setInfo] = useState(null);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);
  const [, force] = useState(0);
  useEffect(() => { const on = () => force((n) => n + 1); window.addEventListener("bruno:service-lang", on); return () => window.removeEventListener("bruno:service-lang", on); }, []);
  const toggleLang = () => { try { localStorage.setItem("bruno-service-language", lang() === "en" ? "es" : "en"); } catch { /* ignore */ } window.dispatchEvent(new Event("bruno:service-lang")); };
  const langBtn = <button type="button" onClick={toggleLang} className="absolute top-4 right-5 text-[11px] font-semibold text-[#c84a17] underline underline-offset-2" data-testid="plan-form-lang-toggle">{lang() === "en" ? __t("Español") : "English"}</button>;
  useEffect(() => {
    axios.get(`${API}/plans/orders/${orderId}/form`, { params: token ? { t: token } : {}, ...auth(jwt) }).then((r) => setInfo(r.data)).catch((e) => setError({ code: e.response?.status, text: errText(e, t("No se pudo abrir el formulario.", "The form could not be opened.")) }));
  }, [orderId, token, jwt]);

  const shell = (child) => <div className="min-h-screen bg-[linear-gradient(160deg,#fff7f1,#ffffff_45%,#fff1e6)] px-4 py-8" data-testid="plan-form-page"><div className={`${glass} relative max-w-2xl mx-auto p-6 sm:p-8`}>{langBtn}{child}</div></div>;
  if (error) return shell(<div className="text-center py-6" data-testid="plan-form-locked"><Lock className="w-12 h-12 mx-auto text-amber-500 mb-3" /><h1 className="text-xl font-semibold text-gray-900 mb-2">{error.code === 402 ? t("El formulario se abre con el pago confirmado", "The form opens once payment is confirmed") : t("Formulario no disponible", "Form not available")}</h1><p className="text-sm text-gray-600">{error.text}</p><Button variant="outline" className="rounded-full mt-5" onClick={() => window.location.assign("/servicios/")} data-testid="plan-form-back">{t("Ir a los planes", "Go to the plans")}</Button></div>);
  if (!info) return shell(<div className="flex justify-center py-10"><Loader2 className="w-6 h-6 animate-spin text-[#fa632e]" /></div>);
  const planName = t(info.plan.name.es, info.plan.name.en);
  if (done || info.form_status === "submitted") return shell(<div className="text-center py-6" data-testid="plan-form-done"><CheckCircle2 className="w-14 h-14 mx-auto text-emerald-500 mb-3" /><h1 className="text-xl font-semibold text-gray-900 mb-2">{t("Formulario recibido", "Form received")}</h1><p className="text-sm text-gray-600">{t("Tu orden está PAGADA y con el formulario completo. Nuestro equipo creará tu " + (info.plan.id === "B" ? __t("perfil y tu tienda") : info.plan.id === "D" ? "perfil, tu tienda y su versión 3D" : info.plan.id === "C" ? "perfil, tus B-Cards, tu tienda y tus imprimibles" : __t("tarjeta")) + " y te avisará por correo cuando esté entregada.", "Your order is PAID with the form complete. Our team will create your " + (info.plan.id === "B" ? "profile and store" : info.plan.id === "D" ? "profile, store and its 3D version" : info.plan.id === "C" ? "profile, B-Cards, store and printables" : "card") + " and email you when it is delivered.")}</p><p className="text-[11px] text-gray-500 mt-4">{t("Referencia", "Reference")}: <span className="font-mono">{info.order_id}</span></p></div>);
  return shell(<>
    <div className="flex items-start gap-3 mb-5">
      <div className="w-10 h-10 rounded-full bg-[#fa632e]/10 grid place-items-center text-[#fa632e] shrink-0"><Sparkles className="w-5 h-5" /></div>
      <div className="min-w-0"><p className="text-xs uppercase tracking-wide text-gray-500">{planName} · <span className="text-emerald-700 font-bold" data-testid="plan-form-paid">{t("PAGADO", "PAID")}</span> · {info.amount_label}</p><h1 className="text-xl sm:text-2xl font-semibold text-gray-900 leading-tight">{t("Cuéntanos lo que necesitamos para crear tu " + (info.plan.id === "B" ? "tienda" : info.plan.id === "D" ? "tienda y su versión 3D" : info.plan.id === "C" ? "perfil, tus B-Cards, tu tienda y tus imprimibles" : __t("tarjeta")), "Tell us what we need to create your " + (info.plan.id === "B" ? "store" : info.plan.id === "D" ? "store and its 3D version" : info.plan.id === "C" ? "profile, B-Cards, store and printables" : "card"))}</h1><p className="text-xs text-gray-500 mt-1">{t("Referencia", "Reference")}: <span className="font-mono">{info.order_id}</span> · {info.email}</p></div>
    </div>
    {info.plan.id === "A" ? <FormA orderId={orderId} token={token} info={info} onDone={setDone} /> : info.plan.id === "C" ? <FormC orderId={orderId} token={token} info={info} onDone={setDone} /> : <FormB orderId={orderId} token={token} info={info} onDone={setDone} />}
  </>);
}
