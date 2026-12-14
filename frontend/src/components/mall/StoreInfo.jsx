/* Pestaña «Información» del perfil de tienda: descripción, dirección, horarios, contacto, métodos de pago, domicilios y enlaces externos. */
import React from "react";
import { MapPin, Clock, Phone, Mail, Globe, MessageCircle, CreditCard, Bike, ExternalLink, Users, CalendarX, Store } from "lucide-react";
import { t as __t, dateLocale } from "@/contexts/LanguageContext";
import { DAY_LABELS } from "./RestaurantFields";
import { PAYMENT_LABELS } from "./mallCatalog";
import { StoreBMapMini } from "./StoreBMapMini";

const Row = ({ icon: Icon, label, children, testid }) => (
  <div className="flex items-start gap-3 py-3 border-b border-border/50 last:border-0" data-testid={testid}>
    <span className="w-8 h-8 rounded-xl bg-primary/10 text-primary grid place-items-center shrink-0"><Icon className="w-4 h-4" /></span>
    <div className="min-w-0 flex-1"><p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p><div className="text-sm break-words">{children}</div></div>
  </div>
);

export const StoreInfo = ({ store }) => {
  const tzNow = (() => { try { return new Date(new Date().toLocaleString("en-US", { timeZone: store.timezone || undefined })); } catch { return new Date(); } })();
  const todayKey = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"][tzNow.getDay()];
  const c = store.contact || {};
  const isRest = store.kind === "restaurant";
  const wa = c.whatsapp ? `https://wa.me/${c.whatsapp.replace(/[^0-9]/g, "")}` : null;
  const todayIso = `${tzNow.getFullYear()}-${String(tzNow.getMonth() + 1).padStart(2, "0")}-${String(tzNow.getDate()).padStart(2, "0")}`;
  const upcoming = (store.special_hours || []).filter((x) => x.date >= todayIso).slice(0, 6);
  const sp = store.special_today;
  const fmtDate = (d) => { const [y, m, dd] = d.split("-").map(Number); return new Date(y, m - 1, dd).toLocaleDateString(dateLocale(), { weekday: "short", day: "numeric", month: "short" }); };
  return (
    <div className="rounded-3xl border bg-card/70 backdrop-blur-md px-4" data-testid="store-info">
      {store.description && <Row icon={Users} label={__t("Sobre la tienda")}><p className="whitespace-pre-line">{store.description}</p>{store.owner?.name && <p className="text-xs text-muted-foreground mt-1">{__t("Responsable")}: {store.owner.name}{store.owner.username ? ` · @${store.owner.username}` : ""}</p>}</Row>}
      {(store.geo || store.address || store.location) && (
        <Row icon={MapPin} label={__t("Ubicación")} testid="store-info-address">
          <div className="mt-1.5"><StoreBMapMini store={store} height={170} compact /></div>
        </Row>
      )}
      {(store.hours || upcoming.length > 0) && (
        <Row icon={Clock} label={__t("Horario")} testid="store-info-hours">
          {sp && <p className="text-xs font-semibold text-amber-700 flex items-center gap-1 mb-1" data-testid="store-special-today"><CalendarX className="w-3.5 h-3.5" />{sp.closed ? __t("Hoy cerrado") : `${__t("Hoy horario especial")}: ${sp.ranges.map((r) => `${r.open}–${r.close}`).join(", ")}`}{sp.note ? ` · ${sp.note}` : ""}</p>}
          {store.hours && <p data-testid="store-hours-today" className="flex flex-wrap items-center gap-x-1"><b>{__t("Hoy")}:</b> <span>{sp ? (sp.closed ? __t("cerrado") : sp.ranges.map((r) => `${r.open}–${r.close}`).join(", ")) : (store.hours[todayKey] || []).length ? store.hours[todayKey].map((r) => `${r.open}–${r.close}`).join(", ") : __t("cerrado")}</span>{store.is_open !== null && store.is_open !== undefined && <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${store.is_open ? "bg-emerald-500 text-white" : "bg-black/70 text-white"}`}>{store.is_open ? __t("ABIERTO") : __t("CERRADO")}</span>}</p>}
          {store.hours && <ul className="mt-1.5 grid grid-cols-2 gap-x-4 text-xs text-muted-foreground">{Object.keys(DAY_LABELS).map((d) => <li key={d} className={d === todayKey ? "font-semibold text-foreground" : ""}>{__t(DAY_LABELS[d])}: {(store.hours[d] || []).length ? store.hours[d].map((r) => `${r.open}–${r.close}`).join(", ") : __t("cerrado")}</li>)}</ul>}
          {upcoming.length > 0 && (
            <div className="mt-2" data-testid="store-special-hours">
              <p className="text-[11px] font-semibold text-muted-foreground">{__t("Fechas especiales")}</p>
              <ul className="text-xs space-y-0.5 mt-0.5">{upcoming.map((x) => <li key={x.date} className="flex flex-wrap gap-x-1.5"><span className="capitalize font-medium">{fmtDate(x.date)}</span><span className={x.closed ? "text-amber-700" : ""}>{x.closed ? __t("cerrado") : x.ranges.map((r) => `${r.open}–${r.close}`).join(", ")}</span>{x.note && <span className="text-muted-foreground">· {x.note}</span>}</li>)}</ul>
            </div>
          )}
          {store.timezone && <p className="text-[10px] text-muted-foreground mt-1">{__t("Zona horaria")}: {store.timezone}</p>}
        </Row>
      )}
      {(c.phone || c.whatsapp || c.email || c.website) && (
        <Row icon={Phone} label={__t("Contacto")} testid="store-info-contact">
          <div className="flex flex-wrap gap-2 mt-0.5">
            {c.phone && <a href={`tel:${c.phone}`} className="inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold hover:bg-muted" data-testid="store-contact-phone"><Phone className="w-3.5 h-3.5" />{c.phone}</a>}
            {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold hover:bg-muted" data-testid="store-contact-whatsapp"><MessageCircle className="w-3.5 h-3.5" />WhatsApp</a>}
            {c.email && <a href={`mailto:${c.email}`} className="inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold hover:bg-muted" data-testid="store-contact-email"><Mail className="w-3.5 h-3.5" />{c.email}</a>}
            {c.website && <a href={c.website} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold hover:bg-muted" data-testid="store-contact-web"><Globe className="w-3.5 h-3.5" />{c.website.replace(/^https?:\/\//, "")}</a>}
          </div>
        </Row>
      )}
      {store.payment_methods?.length > 0 && (
        <Row icon={CreditCard} label={__t("Métodos de pago")} testid="store-info-payments"><div className="flex flex-wrap gap-1.5 mt-0.5">{store.payment_methods.map((m) => <span key={m} className="rounded-full bg-muted px-2.5 py-1 text-xs">{__t(PAYMENT_LABELS[m] || m)}</span>)}</div></Row>
      )}
      {isRest && (store.delivery_enabled || store.pickup_enabled) && (
        <Row icon={Bike} label={__t("Entrega de pedidos")} testid="store-delivery-zones">
          <div className="flex flex-wrap gap-1.5 mb-1">{store.pickup_enabled && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 text-emerald-700 px-2.5 py-1 text-[11px] font-semibold" data-testid="store-pickup"><Store className="w-3 h-3" />{__t("Recogida en el local")}</span>}{store.delivery_enabled && <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 text-primary px-2.5 py-1 text-[11px] font-semibold"><Bike className="w-3 h-3" />{__t("Domicilio")}</span>}</div>
          {store.delivery_coverage && <p>{store.delivery_coverage}</p>}
          {store.delivery_enabled && <div className="flex flex-wrap gap-1.5 mt-1">{(store.delivery_zones || []).map((z) => <span key={z.id} className="rounded-full bg-muted px-2.5 py-1 text-[11px]">{z.name} · {__t("envío")} ${z.fee}{z.min_order ? ` · ${__t("mín.")} $${z.min_order}` : ""}</span>)}</div>}
        </Row>
      )}
      {store.external_links?.length > 0 && (
        <Row icon={ExternalLink} label={isRest ? __t("Pedir también en") : __t("Enlaces")} testid="store-external-links">
          <div className="flex flex-wrap gap-2 mt-0.5">{store.external_links.map((l, i) => <a key={i} href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold hover:bg-muted" style={l.color ? { borderColor: l.color, color: l.color } : undefined} data-testid={`store-ext-link-${i}`}>{l.logo_url ? <img src={l.logo_url} alt="" className="w-3.5 h-3.5 rounded-sm object-contain" /> : <ExternalLink className="w-3.5 h-3.5" />}{l.name}</a>)}</div>
        </Row>
      )}
      {!store.description && !store.address && !store.location && !store.hours && !c.phone && !c.email && !c.website && !store.payment_methods?.length && <p className="py-6 text-center text-sm text-muted-foreground">{__t("Esta tienda aún no completó su información.")}</p>}
    </div>
  );
};

export default StoreInfo;
