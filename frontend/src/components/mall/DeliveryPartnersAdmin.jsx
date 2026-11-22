/* Admin · Plataformas de domicilio del MALL: Uber Eats, Rappi, DiDi Food… y empresas locales de domicilios que BRUNO habilite. Los restaurantes eligen de aquí. */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { Bike, Plus, Loader2, Power } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";

const API = process.env.REACT_APP_BACKEND_URL + "/api";
const EMPTY = { name: "", type: "platform", url_hint: "", color: "#FF6A00", country: "", phone: "" };

export const DeliveryPartnersAdmin = ({ headers }) => {
  const [list, setList] = useState(null);
  const [f, setF] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const load = () => axios.get(`${API}/mall/delivery-partners`, { headers, params: { include_inactive: true } }).then((r) => setList(r.data.partners)).catch(() => setList([]));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async (body) => {
    setBusy(true);
    try { await axios.post(`${API}/mall/admin/delivery-partners`, body, { headers }); setF(EMPTY); load(); brunoToast.success(body.type === "courier" ? __t("Empresa de domicilios guardada") : __t("Plataforma guardada")); }
    catch (e) { const d = e?.response?.data?.detail; brunoToast.error((typeof d === "string" ? d : d?.message) || __t("No se pudo guardar")); }
    finally { setBusy(false); }
  };
  return (
    <section className="space-y-3" data-testid="admin-delivery-partners">
      <div><h2 className="font-bold text-sm flex items-center gap-2"><Bike className="w-4 h-4 text-primary" />{__t("Plataformas de domicilio")}</h2><p className="text-xs text-muted-foreground">{__t("Los restaurantes pueden enlazar su menú en estas plataformas («Pedir también en»). Aquí se agregan empresas locales de entregas cuando existan acuerdos.")}</p></div>
      {!list ? <Loader2 className="w-5 h-5 animate-spin text-primary" /> : (
        <ul className="rounded-2xl border divide-y">{list.map((p) => (
          <li key={p.id} className="flex items-center gap-2 px-3 py-2 text-sm" data-testid={`partner-row-${p.id}`}>
            <span className="w-3 h-3 rounded-full shrink-0" style={{ background: p.color || "#999" }} />
            <span className="flex-1 min-w-0 truncate"><b>{p.name}</b> <span className="text-xs text-muted-foreground">· {p.type === "courier" ? __t("domicilios locales") : __t("plataforma")}{p.country ? ` · ${p.country}` : ""}{p.phone ? ` · ${p.phone}` : ""}{!p.active ? ` · ${__t("inactiva")}` : ""}</span></span>
            <Button size="sm" variant={p.active ? "outline" : "default"} className="rounded-full h-7 text-xs" disabled={busy} onClick={() => save({ ...p, active: !p.active })} data-testid={`partner-toggle-${p.id}`}><Power className="w-3 h-3 mr-1" />{p.active ? __t("Desactivar") : __t("Activar")}</Button>
          </li>
        ))}</ul>
      )}
      <div className="rounded-2xl border bg-card/70 p-3 space-y-2" data-testid="partner-form">
        <p className="text-xs font-semibold">{__t("Agregar plataforma o empresa local")}</p>
        <div className="grid grid-cols-2 gap-2">
          <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder={__t("Nombre (ej. Mensajeros Urbanos)")} data-testid="partner-name" />
          <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} className="h-10 rounded-md border bg-background px-2 text-sm" data-testid="partner-type"><option value="platform">{__t("Plataforma de pedidos")}</option><option value="courier">{__t("Empresa local de domicilios")}</option></select>
          <Input value={f.url_hint} onChange={(e) => setF({ ...f, url_hint: e.target.value })} placeholder="https://…" data-testid="partner-url" />
          <Input value={f.country} onChange={(e) => setF({ ...f, country: e.target.value })} placeholder={__t("País / ciudad (opcional)")} data-testid="partner-country" />
          {f.type === "courier" && <Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder={__t("Teléfono de la empresa (opcional)")} data-testid="partner-phone" />}
          <label className="flex items-center gap-2 text-xs"><span>{__t("Color")}</span><input type="color" value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })} className="h-8 w-12 rounded" data-testid="partner-color" /></label>
        </div>
        <Button size="sm" className="rounded-full" disabled={busy || f.name.trim().length < 2} onClick={() => save({ ...f, url_hint: f.url_hint || null, country: f.country || null, phone: f.phone || null })} data-testid="partner-save">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Plus className="w-4 h-4 mr-1" />{__t("Agregar")}</>}</Button>
      </div>
    </section>
  );
};

export default DeliveryPartnersAdmin;
