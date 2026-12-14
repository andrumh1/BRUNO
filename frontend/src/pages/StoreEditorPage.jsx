/* Crear / editar una tienda del MALL (primera gratis, adicionales $20 vía Stripe) con colecciones; tipo Restaurante con cocina, horario, domicilios y enlaces. */
import BusinessSubcardsEntry from "@/components/cards/BusinessSubcardsEntry";
import React, { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import { ArrowLeft, Camera, Loader2, Plus, Trash2, MapPin, Store, Pencil, Check, X, Palette, ShieldCheck } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useBrunoCheckout } from "@/hooks/useBrunoCheckout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MallLocationPicker } from "@/components/mall/MallBuilding";
import BrunoLoader from "@/components/bruno/BrunoLoader";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";
import { STORE_KINDS } from "@/components/mall/mallCatalog";
import { HoursEditor, DeliveryZonesEditor, ExternalLinksEditor, SpecialHoursEditor, CouriersEditor, emptyHours } from "@/components/mall/RestaurantFields";

const API = process.env.REACT_APP_BACKEND_URL + "/api";
const detail = (e) => { const d = e?.response?.data?.detail; return typeof d === "string" ? d : d?.message; };

const ImagePick = ({ url, onChange, token, label, round = false, testid }) => {
  const ref = useRef(null); const [busy, setBusy] = useState(false);
  const pick = async (e) => {
    const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
    if (!f.type.startsWith("image/")) return brunoToast.error(__t("Solo imágenes"));
    if (f.size > 8 * 1024 * 1024) return brunoToast.error(__t("Máximo 8 MB"));
    setBusy(true);
    try { const fd = new FormData(); fd.append("file", f); const r = await axios.post(`${API}/upload/image`, fd, { headers: { Authorization: `Bearer ${token}` } }); onChange(r.data.url); }
    catch (err) { brunoToast.error(detail(err) || __t("No se pudo subir la imagen")); } finally { setBusy(false); }
  };
  return (
    <button type="button" onClick={() => ref.current?.click()} className={`relative overflow-hidden bg-muted border-2 border-dashed grid place-items-center hover:bg-muted/70 ${round ? "w-24 h-24 rounded-full" : "w-full h-28 rounded-2xl"}`} data-testid={testid}>
      {url ? <img src={url} alt="" className="w-full h-full object-cover" /> : <span className="text-xs text-muted-foreground flex flex-col items-center gap-1">{busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <Camera className="w-5 h-5" />}{label}</span>}
      <input ref={ref} type="file" accept="image/*" className="hidden" onChange={pick} />
    </button>
  );
};

const Collections = ({ storeId, collections, onChanged, token, isRest }) => {
  const [name, setName] = useState(""); const [subs, setSubs] = useState(""); const [editing, setEditing] = useState(null);
  const H = { headers: { Authorization: `Bearer ${token}` } };
  const add = async () => {
    if (!name.trim()) return;
    try { await axios.post(`${API}/mall/stores/${storeId}/collections`, { name: name.trim(), subcategories: subs.split(",").map((s) => s.trim()).filter(Boolean) }, H); setName(""); setSubs(""); onChanged(); brunoToast.success(isRest ? __t("Sección creada") : __t("Colección creada")); }
    catch (e) { brunoToast.error(detail(e) || __t("No se pudo crear")); }
  };
  const save = async (c) => {
    try { await axios.put(`${API}/mall/stores/${storeId}/collections/${c.id}`, { name: editing.name, description: c.description, subcategories: editing.subs.split(",").map((s) => s.trim()).filter(Boolean) }, H); setEditing(null); onChanged(); }
    catch (e) { brunoToast.error(detail(e) || __t("No se pudo guardar")); }
  };
  const del = async (c) => { if (!window.confirm(__t("¿Eliminar? Las publicaciones quedan sin grupo, no se borran."))) return; try { await axios.delete(`${API}/mall/stores/${storeId}/collections/${c.id}`, H); onChanged(); } catch { brunoToast.error(__t("No se pudo eliminar")); } };
  return (
    <div className="space-y-3" id="collections" data-testid="collections-editor">
      <div><h2 className="font-bold">{isRest ? __t("Secciones del menú") : __t("Grupos / colecciones")}</h2><p className="text-xs text-muted-foreground">{isRest ? __t("Ej.: Entradas, Platos fuertes, Bebidas, Postres.") : __t("Agrupa tus publicaciones (ej. «Colección verano») y define subcategorías internas separadas por coma.")}</p></div>
      {(collections || []).map((c) => (
        <div key={c.id} className="rounded-xl border p-3 flex items-start gap-2" data-testid={`collection-row-${c.id}`}>
          {editing?.id === c.id ? (
            <div className="flex-1 space-y-1.5"><Input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="h-8 text-sm" /><Input value={editing.subs} onChange={(e) => setEditing({ ...editing, subs: e.target.value })} placeholder={__t("Subcategorías, separadas por coma")} className="h-8 text-sm" /></div>
          ) : (
            <div className="flex-1 min-w-0"><p className="font-semibold text-sm truncate">{c.name}</p>{c.subcategories?.length > 0 && <p className="text-[11px] text-muted-foreground truncate">{c.subcategories.join(" · ")}</p>}</div>
          )}
          {editing?.id === c.id ? <><button type="button" onClick={() => save(c)} className="p-1 text-emerald-600"><Check className="w-4 h-4" /></button><button type="button" onClick={() => setEditing(null)} className="p-1"><X className="w-4 h-4" /></button></>
            : <><button type="button" onClick={() => setEditing({ id: c.id, name: c.name, subs: (c.subcategories || []).join(", ") })} className="p-1 text-muted-foreground"><Pencil className="w-4 h-4" /></button><button type="button" onClick={() => del(c)} className="p-1 text-destructive"><Trash2 className="w-4 h-4" /></button></>}
        </div>
      ))}
      <div className="rounded-xl border border-dashed p-3 space-y-2">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={isRest ? __t("Nueva sección (ej. Bebidas)") : __t("Nombre del grupo")} className="h-9 text-sm" data-testid="collection-name-input" />
        {!isRest && <Input value={subs} onChange={(e) => setSubs(e.target.value)} placeholder={__t("Subcategorías (opcional): Camisetas, Gorras")} className="h-9 text-sm" data-testid="collection-subs-input" />}
        <Button type="button" size="sm" className="rounded-full" onClick={add} data-testid="collection-add-btn"><Plus className="w-3.5 h-3.5 mr-1" />{__t("Agregar")}</Button>
      </div>
    </div>
  );
};

export default function StoreEditorPage() {
  const { storeId } = useParams();
  const isEdit = !!storeId;
  const navigate = useNavigate();
  const { token } = useAuth();
  const { pay, busy: paying } = useBrunoCheckout();
  const [cat, setCat] = useState(null);
  const [categories, setCategories] = useState([]);
  const [store, setStore] = useState(null);
  const [mine, setMine] = useState(null);
  const [saving, setSaving] = useState(false);
  const [geoBusy, setGeoBusy] = useState(false);
  const [f, setF] = useState({ name: "", handle: "", description: "", logo_url: "", banner_url: "", kind: "products", category: "", location_city: "", location_country: "", address: "", show_on_map: false, geo: null, coverage_radius_km: "",
    cuisine: "", hours: null, special_hours: [], pickup_enabled: true, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Bogota", delivery_enabled: false, delivery_coverage: "", delivery_zones: [], external_links: [], couriers: [],
    contact: { phone: "", whatsapp: "", email: "", website: "" }, payment_methods: ["bruno"], floor: null, aisle: null });
  const H = { headers: { Authorization: `Bearer ${token}` } };
  const isRest = f.kind === "restaurant";
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));

  useEffect(() => { if (!token) navigate("/login"); }, [token, navigate]);
  useEffect(() => {
    axios.get(`${API}/mall/catalog`).then((r) => { setCat(r.data); setCategories(r.data.categories || []); });
    if (token) axios.get(`${API}/mall/my-stores`, H).then((r) => setMine(r.data)).catch(() => setMine({ stores: [] }));
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  const loadStore = () => axios.get(`${API}/mall/stores/${storeId}`, H).then((r) => {
    const s = r.data; if (!s.is_owner) return navigate(`/mall/store/${storeId}`);
    setStore(s);
    setF({ name: s.name || "", handle: s.handle || "", description: s.description || "", logo_url: s.logo_url || "", banner_url: s.banner_url || "", kind: s.kind || "products", category: s.category || "", location_city: s.location_city || "", location_country: s.location_country || "", address: s.address || "", show_on_map: !!s.show_on_map, geo: s.geo || null, coverage_radius_km: s.coverage_radius_km || "",
      cuisine: s.cuisine || "", hours: s.hours || null, special_hours: s.special_hours || [], pickup_enabled: s.pickup_enabled !== false, timezone: s.timezone || "America/Bogota", delivery_enabled: !!s.delivery_enabled, delivery_coverage: s.delivery_coverage || "", delivery_zones: s.delivery_zones || [], external_links: s.external_links || [], couriers: s.couriers || [],
      contact: { phone: "", whatsapp: "", email: "", website: "", ...(s.contact || {}) }, payment_methods: s.payment_methods || [], floor: s.floor || null, aisle: s.aisle || null });
  }).catch(() => navigate("/mall/my-stores"));
  useEffect(() => { if (isEdit && token) loadStore(); }, [isEdit, storeId, token]); // eslint-disable-line react-hooks/exhaustive-deps

  const geocode = async () => {
    const q = [f.address, f.location_city, f.location_country].filter(Boolean).join(", "); if (!q) return brunoToast.error(__t("Escribe la ciudad primero"));
    setGeoBusy(true);
    try { const r = await axios.get(`${API}/places/geocode`, { params: { q, limit: 1 } }); const hit = r.data.results?.[0]; if (!hit) return brunoToast.error(__t("No encontramos esa ubicación")); set("geo", { lat: hit.lat, lng: hit.lng }); set("show_on_map", true); brunoToast.success(`${__t("Ubicado")}: ${hit.display_name?.slice(0, 60)}`); }
    catch { brunoToast.error(__t("No se pudo ubicar")); } finally { setGeoBusy(false); }
  };
  const submit = async (e) => {
    e.preventDefault();
    if (!f.name.trim() || !f.category) return brunoToast.error(__t("Nombre y categoría principal son obligatorios"));
    if (isRest && f.hours === null) return brunoToast.error(__t("Define el horario de atención"));
    setSaving(true);
    const contact = Object.fromEntries(Object.entries(f.contact || {}).map(([k, v]) => [k, (v || "").trim() || null]));
    const body = { ...f, handle: f.handle.trim() || null, logo_url: f.logo_url || null, banner_url: f.banner_url || null, description: f.description || null, cuisine: f.cuisine || null, delivery_coverage: f.delivery_coverage || null,
      coverage_radius_km: f.kind === "services" && f.coverage_radius_km ? Number(f.coverage_radius_km) : null, contact,
      delivery_zones: f.delivery_zones.map((z) => ({ ...z, fee: Number(z.fee || 0), min_order: Number(z.min_order || 0) })), hours: isRest ? (f.hours || emptyHours()) : f.hours };
    try {
      if (isEdit) { await axios.put(`${API}/mall/stores/${storeId}`, body, H); brunoToast.success(__t("Tienda guardada")); navigate(`/mall/store/${storeId}`); }
      else {
        const r = await axios.post(`${API}/mall/stores`, body, H);
        if (r.data.payment_required) { brunoToast.info(__t("Tu tienda adicional cuesta $20: completa el pago para activarla")); navigate(`/mall/store/${r.data.id}/edit`); }
        else if (new URLSearchParams(window.location.search).get("from") === "chooser") { brunoToast.success(__t("¡Tienda creada! Ahora agrega tus productos")); navigate("/mall?chooser=1"); } // vuelve al «+»: aparece la tienda con sus opciones
        else { brunoToast.success(__t("¡Tienda creada! Ahora agrega grupos y publicaciones")); navigate(`/mall/store/${r.data.id}/edit#collections`); }
      }
    } catch (err) { brunoToast.error(detail(err) || __t("No se pudo guardar la tienda")); } finally { setSaving(false); }
  };

  if (!cat || (isEdit && !store)) return <BrunoLoader />;
  const extraFee = !isEdit && mine && mine.stores.length > 0;
  return (
    <div className="min-h-screen bg-background pb-24">
      <div className="sticky top-0 z-30 bg-background/95 backdrop-blur border-b"><div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-3"><Button variant="ghost" size="icon" onClick={() => navigate(-1)}><ArrowLeft className="w-5 h-5" /></Button><h1 className="text-lg font-bold flex items-center gap-2"><Store className="w-5 h-5 text-primary" />{isEdit ? __t("Editar tienda") : __t("Crear tienda en el MALL")}</h1></div></div>
      <form onSubmit={submit} className="max-w-2xl mx-auto px-4 py-6 space-y-6">
        {extraFee && <div className="rounded-xl border border-amber-400/50 bg-amber-50 dark:bg-amber-950/20 p-3 text-xs" data-testid="extra-store-notice">{__t("Ya tienes una tienda (la primera es gratis). Cada tienda adicional cuesta")} <b>${cat.extra_store_usd}</b>: {__t("se paga en BRUNO con Stripe y se activa al confirmarse el pago.")}</div>}
        {isEdit && store.status === "pending_payment" && (
          <div className="rounded-xl border border-amber-400/60 bg-amber-50 dark:bg-amber-950/20 p-4 space-y-2" data-testid="store-pay-box">
            <p className="font-semibold text-sm">{__t("Tienda pendiente de pago")}</p><p className="text-xs text-muted-foreground">{__t("Solo tú la ves. Actívala pagando")} ${cat.extra_store_usd} USD.</p>
            <Button type="button" className="rounded-full" disabled={paying} onClick={() => pay({ kind: "mall_store", ref_id: store.id })} data-testid="store-pay-btn">{paying ? <Loader2 className="w-4 h-4 animate-spin" /> : `${__t("Pagar")} $${cat.extra_store_usd} ${__t("y activar")}`}</Button>
          </div>
        )}
        <div className="flex items-start gap-4">
          <ImagePick url={f.logo_url} onChange={(u) => set("logo_url", u)} token={token} label={__t("Logo")} round testid="store-logo-pick" />
          <div className="flex-1"><ImagePick url={f.banner_url} onChange={(u) => set("banner_url", u)} token={token} label={isRest ? __t("Foto de portada") : __t("Portada (opcional)")} testid="store-banner-pick" /></div>
        </div>
        <div><label className="text-sm font-medium mb-1.5 block">{__t("Nombre")} *</label><Input value={f.name} onChange={(e) => set("name", e.target.value)} maxLength={60} data-testid="store-name-input" /></div>
        <div><label className="text-sm font-medium mb-1.5 block">{__t("@ de la tienda")}</label><div className="relative"><span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">@</span><Input value={f.handle} onChange={(e) => set("handle", e.target.value.toLowerCase().replace(/[^a-z0-9._]/g, ""))} maxLength={30} placeholder={isEdit ? store.handle : __t("se genera del nombre si lo dejas vacío")} className="pl-7" data-testid="store-handle-input" /></div><p className="text-[11px] text-muted-foreground mt-1">{__t("Identifica tu tienda en su perfil y en su tarjeta (3–30 caracteres: letras, números, punto o guion bajo).")}</p></div>
        <div>
          <label className="text-sm font-medium mb-1.5 block">{__t("Tipo de tienda")}</label>
          <div className="grid grid-cols-2 gap-2">{[...STORE_KINDS, { id: "restaurant", name: "Restaurante" }].map((k) => <button type="button" key={k.id} onClick={() => { set("kind", k.id); if (k.id === "restaurant") { set("category", "food"); if (!f.hours) set("hours", emptyHours()); } }} className={`p-3 rounded-xl text-sm text-left font-medium ${f.kind === k.id ? "bg-primary text-white" : "bg-muted hover:bg-muted/80"}`} data-testid={`store-kind-${k.id}`}>{k.id === "restaurant" ? "🍽️ " : ""}{__t(k.name)}</button>)}</div>
        </div>
        {isRest && (
          <div><label className="text-sm font-medium mb-1.5 block">{__t("Tipo de cocina")}</label>
            <select value={f.cuisine} onChange={(e) => set("cuisine", e.target.value)} className="w-full p-2 rounded-lg bg-muted border-0 text-sm capitalize" data-testid="store-cuisine-select"><option value="">{__t("Elegir…")}</option>{cat.cuisines.map((c) => <option key={c} value={c}>{c}</option>)}</select>
          </div>
        )}
        <div>
          <label className="text-sm font-medium mb-1.5 block">{__t("Categoría principal")} *</label>
          <div className="grid grid-cols-2 gap-2">{categories.map((c) => <button type="button" key={c.id} onClick={() => set("category", c.id)} className={`p-2.5 rounded-xl text-sm text-left flex items-center gap-2 ${f.category === c.id ? "bg-primary text-white" : "bg-muted hover:bg-muted/80"}`} data-testid={`store-category-${c.id}`}><span>{c.icon}</span><span className="truncate">{c.name}</span></button>)}</div>
        </div>
        <MallLocationPicker kind={f.kind} category={f.category} value={{ floor: f.floor, aisle: f.aisle }} onChange={(v) => setF((p) => ({ ...p, floor: v?.floor || null, aisle: v?.aisle || null }))} />
        <div className="rounded-xl border border-primary/30 bg-primary/5 p-3 text-xs" data-testid="store-fee-note">
          <p className="font-semibold text-sm">{__t("Comisión B-MALL: 2.5 % por venta")}</p>
          <p className="text-muted-foreground mt-0.5">{__t("Recibes el 97.5 % del precio (antes de la tarifa de la pasarela). Ejemplo: vendes a $100 → BRUNO retiene $2.50 y tú recibes $97.50.")}</p>
        </div>
        <div><label className="text-sm font-medium mb-1.5 block">{__t("Descripción")}</label><textarea value={f.description} onChange={(e) => set("description", e.target.value)} rows={3} maxLength={600} className="w-full p-3 bg-muted rounded-lg resize-none text-sm" data-testid="store-description-input" /></div>
        <div className="space-y-2">
          <label className="text-sm font-medium block">{__t("Ubicación")}</label>
          {isRest && <Input value={f.address} onChange={(e) => set("address", e.target.value)} placeholder={__t("Dirección del local")} data-testid="store-address-input" />}
          <div className="grid grid-cols-2 gap-2"><Input value={f.location_city} onChange={(e) => set("location_city", e.target.value)} placeholder={__t("Ciudad")} data-testid="store-city-input" /><Input value={f.location_country} onChange={(e) => set("location_country", e.target.value)} placeholder={__t("País")} data-testid="store-country-input" /></div>
          {!isRest && <Input value={f.address} onChange={(e) => set("address", e.target.value)} placeholder={__t("Dirección (opcional, se muestra en Información y en el mapa)")} data-testid="store-address-input" />}
          <div className="flex items-center justify-between rounded-xl bg-muted/50 p-3">
            <div className="text-xs"><p className="font-medium flex items-center gap-1"><MapPin className="w-3.5 h-3.5" />{__t("Mostrar en el mapa de BRUNO")}</p><p className="text-muted-foreground">{f.geo ? `${f.geo.lat.toFixed(4)}, ${f.geo.lng.toFixed(4)}` : __t("Opcional: ubica tu tienda para que aparezca en el mapa con su pin")}</p></div>
            <div className="flex items-center gap-2">
              <Button type="button" size="sm" variant="outline" className="rounded-full h-8" onClick={geocode} disabled={geoBusy} data-testid="store-geocode-btn">{geoBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : __t("Ubicar")}</Button>
              <button type="button" onClick={() => set("show_on_map", !f.show_on_map)} disabled={!f.geo} className={`w-11 h-6 rounded-full transition-colors ${f.show_on_map && f.geo ? "bg-primary" : "bg-gray-300"} disabled:opacity-50`} data-testid="store-map-toggle"><span className={`block w-5 h-5 bg-white rounded-full shadow-sm transition-transform ${f.show_on_map && f.geo ? "translate-x-5" : "translate-x-0.5"}`} /></button>
            </div>
          </div>
        </div>
        {f.kind === "services" && (
          <div className="rounded-xl bg-muted/50 p-3 flex items-center justify-between gap-3" data-testid="store-coverage-radius-box">
            <div className="text-xs"><p className="font-medium">{__t("Zona de cobertura (km)")}</p><p className="text-muted-foreground">{__t("En el mapa se mostrará tu zona en vez de un solo punto.")}</p></div>
            <Input type="number" min="0" max="300" step="1" value={f.coverage_radius_km} onChange={(e) => set("coverage_radius_km", e.target.value)} placeholder="10" className="w-24 h-9 text-sm" data-testid="store-coverage-radius-input" />
          </div>
        )}
        {!isRest && (
          <div>
            <div className="flex items-center justify-between mb-1.5"><label className="text-sm font-medium">{__t("Horario de atención (opcional)")}</label><button type="button" onClick={() => set("hours", f.hours ? null : emptyHours())} className={`w-11 h-6 rounded-full transition-colors ${f.hours ? "bg-primary" : "bg-gray-300"}`} data-testid="store-hours-toggle"><span className={`block w-5 h-5 bg-white rounded-full shadow-sm transition-transform ${f.hours ? "translate-x-5" : "translate-x-0.5"}`} /></button></div>
            {f.hours && <><HoursEditor hours={f.hours} onChange={(h) => set("hours", h)} /><p className="text-[11px] text-muted-foreground mt-1">{__t("Zona horaria")}: {f.timezone}</p></>}
            {f.hours && <div className="mt-3"><label className="text-sm font-medium mb-1.5 block">{__t("Fechas especiales (festivos y cierres)")}</label><SpecialHoursEditor items={f.special_hours} onChange={(v) => set("special_hours", v)} /></div>}
          </div>
        )}
        <div className="space-y-2" data-testid="store-contact-box">
          <label className="text-sm font-medium block">{__t("Contacto (pestaña Información)")}</label>
          <div className="grid grid-cols-2 gap-2">
            <Input value={f.contact.phone} onChange={(e) => set("contact", { ...f.contact, phone: e.target.value })} placeholder={__t("Teléfono")} data-testid="store-contact-phone" />
            <Input value={f.contact.whatsapp} onChange={(e) => set("contact", { ...f.contact, whatsapp: e.target.value })} placeholder="WhatsApp" data-testid="store-contact-whatsapp" />
            <Input value={f.contact.email} onChange={(e) => set("contact", { ...f.contact, email: e.target.value })} placeholder={__t("Correo")} type="email" data-testid="store-contact-email" />
            <Input value={f.contact.website} onChange={(e) => set("contact", { ...f.contact, website: e.target.value })} placeholder="https://…" data-testid="store-contact-website" />
          </div>
        </div>
        <div data-testid="store-payments-box">
          <label className="text-sm font-medium mb-1.5 block">{__t("Métodos de pago que aceptas")}</label>
          <div className="flex flex-wrap gap-2">{(cat.payment_methods || []).map((m) => { const on = f.payment_methods.includes(m.id); return <button type="button" key={m.id} onClick={() => set("payment_methods", on ? f.payment_methods.filter((x) => x !== m.id) : [...f.payment_methods, m.id])} className={`px-3 py-1.5 rounded-full text-xs font-semibold ${on ? "bg-primary text-white" : "bg-muted hover:bg-muted/80"}`} data-testid={`store-pay-${m.id}`}>{__t(m.name)}</button>; })}</div>
          <p className="text-[11px] text-muted-foreground mt-1">{__t("Informativo para tus clientes. Las compras dentro de BRUNO siguen pasando por el pago seguro.")}</p>
        </div>
        {isRest && (<>
          <div><label className="text-sm font-medium mb-1.5 block">{__t("Horario de atención")} *</label><HoursEditor hours={f.hours} onChange={(h) => set("hours", h)} /><p className="text-[11px] text-muted-foreground mt-1">{__t("Zona horaria")}: {f.timezone}</p></div>
          <div><label className="text-sm font-medium mb-1.5 block">{__t("Fechas especiales (festivos y cierres)")}</label><SpecialHoursEditor items={f.special_hours} onChange={(v) => set("special_hours", v)} /></div>
          <div className="rounded-xl bg-muted/50 p-3 flex items-center justify-between" data-testid="store-pickup-box"><div><p className="text-sm font-medium">{__t("Recogida en el local")}</p><p className="text-[11px] text-muted-foreground">{__t("El cliente paga en BRUNO y recoge su pedido en tu dirección")}</p></div><button type="button" onClick={() => set("pickup_enabled", !f.pickup_enabled)} className={`w-11 h-6 rounded-full transition-colors ${f.pickup_enabled ? "bg-primary" : "bg-gray-300"}`} data-testid="store-pickup-toggle"><span className={`block w-5 h-5 bg-white rounded-full shadow-sm transition-transform ${f.pickup_enabled ? "translate-x-5" : "translate-x-0.5"}`} /></button></div>
          <div className="rounded-xl bg-muted/50 p-3 space-y-3">
            <div className="flex items-center justify-between"><div><p className="text-sm font-medium">{__t("Domicilios")}</p><p className="text-[11px] text-muted-foreground">{__t("Zonas con costo de envío y pedido mínimo")}</p></div><button type="button" onClick={() => set("delivery_enabled", !f.delivery_enabled)} className={`w-11 h-6 rounded-full transition-colors ${f.delivery_enabled ? "bg-primary" : "bg-gray-300"}`} data-testid="store-delivery-toggle"><span className={`block w-5 h-5 bg-white rounded-full shadow-sm transition-transform ${f.delivery_enabled ? "translate-x-5" : "translate-x-0.5"}`} /></button></div>
            {f.delivery_enabled && <><Input value={f.delivery_coverage} onChange={(e) => set("delivery_coverage", e.target.value)} placeholder={__t("Zona de cobertura (ej. Chapinero y Teusaquillo)")} data-testid="store-coverage-input" /><DeliveryZonesEditor zones={f.delivery_zones} onChange={(z) => set("delivery_zones", z)} /></>}
          </div>
        </>)}
        <div><label className="text-sm font-medium mb-1.5 block">{isRest ? __t("Pedir también en: Uber Eats, Rappi, DiDi Food y otras plataformas") : __t("Enlaces externos (opcional)")}</label><ExternalLinksEditor links={f.external_links} onChange={(l) => set("external_links", l)} /></div>
        {f.kind !== "services" && <div><label className="text-sm font-medium mb-1.5 block">{isRest ? __t("Mensajeros y empresas locales de domicilio") : __t("Mensajeros para tus envíos (opcional)")}</label><CouriersEditor items={f.couriers} onChange={(v) => set("couriers", v)} /></div>}
        <Button type="submit" className="w-full rounded-full" size="lg" disabled={saving} data-testid="store-submit-btn">{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : isEdit ? __t("Guardar cambios") : extraFee ? `${__t("Crear tienda")} · $${cat.extra_store_usd}` : __t("Crear tienda gratis")}</Button>
      </form>
      {isEdit && <div className="max-w-2xl mx-auto px-4 pb-6"><Collections storeId={storeId} collections={store.collections} onChanged={loadStore} token={token} isRest={isRest} /></div>}
      {isEdit && <div className="max-w-2xl mx-auto px-4 pb-6"><BusinessSubcardsEntry /></div>}
      {isEdit && (
        <div className="max-w-2xl mx-auto px-4 pb-10 space-y-6">
          <div className="rounded-2xl border p-4 flex items-center justify-between gap-3" data-testid="store-design-box">
            <div className="text-sm"><p className="font-semibold flex items-center gap-1.5"><Palette className="w-4 h-4 text-primary" />{__t("Diseño del perfil y la tarjeta")}</p><p className="text-xs text-muted-foreground">{__t("Plantilla")}: <b className="capitalize">{store.design?.preset || "modern"}</b> · {__t("acento")} <span className="inline-block w-3 h-3 rounded-full align-middle border" style={{ backgroundColor: store.design?.accent || "#FF7000" }} /></p></div>
            <Button type="button" variant="outline" className="rounded-full shrink-0" onClick={() => navigate(`/mall/store/${storeId}/design`)} data-testid="store-design-link">{__t("Cambiar")}</Button>
          </div>
          <ConfirmationBox store={store} token={token} onChanged={loadStore} />
        </div>
      )}
    </div>
  );
}

const ConfirmationBox = ({ store, token, onChanged }) => {
  const c = store.confirmation || { status: "none" };
  const [f, setF] = useState({ legal_name: c.legal_name || "", responsible: c.responsible || "", tax_id: c.tax_id || "", address: c.address || store.address || "", contact_phone: c.contact_phone || store.contact?.phone || "", contact_email: c.contact_email || store.contact?.email || "", notes: "" });
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try { await axios.post(`${API}/mall/stores/${store.id}/confirmation`, { ...f, legal_name: f.legal_name || null, responsible: f.responsible || null, tax_id: f.tax_id || null, contact_phone: f.contact_phone || null, contact_email: f.contact_email || null, notes: f.notes || null }, { headers: { Authorization: `Bearer ${token}` } }).then((r) => { brunoToast.success(r.data?.instant ? __t("¡Tienda confirmada al instante! Tu cuenta bancaria ya está verificada.") : __t("Solicitud enviada: un admin de BRUNO la revisará")); }); onChanged(); }
    catch (e) { brunoToast.error(detail(e) || __t("No se pudo enviar la solicitud")); } finally { setBusy(false); }
  };
  return (
    <div className="rounded-2xl border p-4 space-y-3" id="confirmation" data-testid="store-confirmation-box">
      <div className="flex items-center justify-between gap-2">
        <div><p className="font-semibold text-sm flex items-center gap-1.5"><ShieldCheck className="w-4 h-4 text-sky-500" />{__t("Tienda confirmada")}</p><p className="text-xs text-muted-foreground">{__t("Insignia informativa que verifica los datos de tu negocio. No cambia comisiones ni el flujo de dinero.")}</p></div>
        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold shrink-0 ${store.is_confirmed ? "bg-sky-500/15 text-sky-700" : c.status === "pending" ? "bg-amber-500/15 text-amber-700" : c.status === "rejected" ? "bg-red-500/15 text-red-700" : "bg-muted text-muted-foreground"}`} data-testid="store-confirmation-status">{store.is_confirmed ? __t("Confirmada") : c.status === "pending" ? __t("En revisión") : c.status === "rejected" ? __t("Rechazada") : __t("Sin solicitar")}</span>
      </div>
      {c.status === "rejected" && c.review_note && <p className="text-xs rounded-lg bg-red-500/5 border border-red-400/40 p-2">{__t("Motivo")}: {c.review_note}</p>}
      {!store.is_confirmed && c.status !== "pending" && (
        <div className="space-y-2">
          <a href="/earnings?activate=octo" className="block rounded-xl bg-[#FF7000]/10 border border-[#FF7000]/30 p-2.5 text-xs" data-testid="store-confirm-bank-hint">⚡ {__t("Con tu cuenta bancaria confirmada la insignia se aprueba al instante, sin esperar revisión, y cobras tus ventas directo a tu banco.")}</a>
          <div className="grid grid-cols-2 gap-2">
            {[["legal_name", "Nombre legal del negocio", "confirm-legal-name", ""], ["responsible", "Persona responsable", "confirm-responsible", ""], ["tax_id", "NIT / ID fiscal (opcional)", "confirm-tax-id", ""], ["contact_phone", "Teléfono de contacto", "confirm-phone", ""], ["address", "Dirección completa", "confirm-address", "col-span-2"], ["contact_email", "Correo de contacto", "confirm-email", "col-span-2"]].map(([k, label, tid, cls]) => (
              <label key={k} className={`block ${cls}`}><span className="text-[11px] text-muted-foreground mb-1 block">{__t(label)}</span><Input value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} placeholder={__t(label)} data-testid={tid} /></label>
            ))}
          </div>
          <p className="text-[11px] text-muted-foreground">{__t("Requisitos: nombre legal o responsable, dirección y un contacto verificado (correo o teléfono verificados en tu cuenta).")}</p>
          <Button type="button" className="rounded-full" onClick={send} disabled={busy || store.status !== "active"} data-testid="confirm-submit">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : __t("Solicitar confirmación")}</Button>
        </div>
      )}
    </div>
  );
};
