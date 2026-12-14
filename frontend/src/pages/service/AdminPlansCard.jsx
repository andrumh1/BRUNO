/* Panel admin · Planes $30: Payment Links de Stripe (generar / editar) y resumen de órdenes de servicio por plan. */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link2, RefreshCw, Sparkles, Store, CreditCard, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { API, auth } from "./serviceApi";
import { t as __t } from "@/contexts/LanguageContext";

export const PLAN_BADGE = { A: ["Plan A · B-Card", "bg-orange-50 text-orange-700 border-orange-200"], B: ["Plan B · Tienda B-MALL", "bg-sky-50 text-sky-700 border-sky-200"], D: ["Plan D · B-Mall 3D $50", "bg-violet-50 text-violet-700 border-violet-200"], C: ["Plan C · BRUNO Total $80", "bg-red-50 text-red-800 border-red-200"] };
export const PlanBadge = ({ plan }) => plan ? <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${PLAN_BADGE[plan]?.[1] || ""}`} data-testid={`plan-badge-${plan}`}>{PLAN_BADGE[plan]?.[0] || plan}</span> : null;
export const FORM_LABEL = { pending: ["Formulario pendiente", "bg-amber-50 text-amber-800 border-amber-200"], submitted: ["Formulario recibido", "bg-emerald-50 text-emerald-700 border-emerald-200"] };
export const FormBadge = ({ status }) => status ? <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${FORM_LABEL[status]?.[1] || ""}`} data-testid={`form-badge-${status}`}>{__t(FORM_LABEL[status]?.[0] || status)}</span> : null;

export const AdminPlansCard = ({ token, admin }) => {
  const [data, setData] = useState(null);
  const [edit, setEdit] = useState({ A: "", B: "", C: "" });
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const load = () => axios.get(`${API}/plans/admin`, auth(token)).then((r) => { setData(r.data); setEdit({ A: r.data.plans.A.payment_link_url || "", B: r.data.plans.B.payment_link_url || "", C: r.data.plans.C?.payment_link_url || "" }); }).catch(() => setData(null));
  useEffect(() => { if (token && admin) load(); }, [token, admin]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!admin) return null;
  const generate = async () => {
    setBusy(true);
    try { const r = await axios.post(`${API}/plans/admin/generate`, {}, auth(token)); setData(r.data); setEdit({ A: r.data.plans.A.payment_link_url || "", B: r.data.plans.B.payment_link_url || "", C: r.data.plans.C?.payment_link_url || "" }); brunoToast.success(__t("Enlaces de pago creados en Stripe")); }
    catch (e) { const d = e.response?.data?.detail ?? e.response?.data; brunoToast.error(typeof d === "string" ? d : d?.error || __t("No se pudieron generar los enlaces"), { duration: 9000 }); }
    finally { setBusy(false); }
  };
  const save = async () => {
    setBusy(true);
    try { const r = await axios.put(`${API}/plans/admin`, edit, auth(token)); setData(r.data); brunoToast.success(__t("Enlaces guardados")); }
    catch (e) { const d = e.response?.data?.detail ?? e.response?.data; brunoToast.error(typeof d === "string" ? d : d?.error || __t("No se pudieron guardar")); } finally { setBusy(false); }
  };
  return (
    <div className="rounded-2xl border border-border bg-card p-4 mb-4" data-testid="admin-plans-card">
      <button type="button" className="w-full flex items-center gap-2 text-left" onClick={() => setOpen((o) => !o)} data-testid="admin-plans-toggle">
        <CreditCard className="w-4 h-4 text-primary" /><h2 className="text-sm font-bold flex-1">{__t("Planes de servicio ($30 · $30 · $50) · enlaces de pago de Stripe")}</h2>
        {data && <span className="text-[11px] text-muted-foreground">{__t("Stripe")}: {data.stripe_mode}</span>}
        <span className="text-xs text-muted-foreground">{open ? "−" : "+"}</span>
      </button>
      {open && data && (
        <div className="mt-4 space-y-3">
          {data.note && <p className="text-xs rounded-xl bg-amber-50 border border-amber-200 text-amber-900 p-2" data-testid="admin-plans-note">{data.note}</p>}
          {["A", "B", "C"].filter((p) => data.plans[p]).map((p) => (
            <div key={p} className="rounded-xl border border-border/60 p-3 space-y-2" data-testid={`admin-plan-${p}`}>
              <div className="flex items-center gap-2 text-sm font-semibold">{p === "A" ? <Sparkles className="w-4 h-4 text-orange-500" /> : p === "C" ? <Sparkles className="w-4 h-4 text-red-700" /> : <Store className="w-4 h-4 text-sky-600" />}{data.plans[p].name.es} <span className="text-xs text-muted-foreground font-normal">· US$ {data.plans[p].price_usd} · {data.plans[p].landing}</span>
                <a href={data.plans[p].landing} target="_blank" rel="noopener noreferrer" className="ml-auto text-xs text-primary inline-flex items-center gap-1" data-testid={`admin-plan-${p}-landing`}><ExternalLink className="w-3 h-3" />{__t("Ver página")}</a></div>
              <div className="flex gap-2 items-center">
                <Link2 className="w-4 h-4 text-muted-foreground shrink-0" />
                <Input value={edit[p]} onChange={(e) => setEdit({ ...edit, [p]: e.target.value })} placeholder="https://buy.stripe.com/…" className="h-9 text-xs font-mono" data-testid={`admin-plan-${p}-link`} />
              </div>
              <p className="text-[11px] text-muted-foreground">{data.plans[p].payment_link_url ? `${__t("Modo")}: ${data.plans[p].mode || "—"} · ${__t("origen")}: ${data.plans[p].source || "—"} · ${(data.plans[p].updated_at || "").slice(0, 16)}` : __t("Sin Payment Link: el botón de pago usa Stripe Checkout con el mismo precio y la misma verificación.")}</p>
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" className="rounded-full" disabled={busy} onClick={generate} data-testid="admin-plans-generate"><RefreshCw className={`w-4 h-4 mr-1 ${busy ? "animate-spin" : ""}`} />{__t("Generar enlaces en Stripe")}</Button>
            <Button size="sm" variant="outline" className="rounded-full" disabled={busy} onClick={save} data-testid="admin-plans-save">{__t("Guardar enlaces")}</Button>
          </div>
          <p className="text-[11px] text-muted-foreground">{__t("Los enlaces se crean con la cuenta Stripe del entorno (en Preview: prueba; en producción: Live). No se modifican los webhooks existentes.")}</p>
        </div>
      )}
    </div>
  );
};
