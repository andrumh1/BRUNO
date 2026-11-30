/* Panel admin del MALL: solicitudes de «Tienda confirmada» (aprobar / rechazar) e integridad tienda↔dueño. Solo administradores. */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Loader2, ShieldCheck, ShieldX, BadgeCheck, ExternalLink, Store } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t, numberLocale } from "@/contexts/LanguageContext";
import { DeliveryPartnersAdmin } from "@/components/mall/DeliveryPartnersAdmin";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const detail = (e) => { const d = e?.response?.data?.detail; return typeof d === "string" ? d : d?.message; };

const Row = ({ s, headers, onDone }) => {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(null);
  const c = s.confirmation || {};
  const review = async (action) => {
    setBusy(action);
    try { await axios.post(`${API}/mall/admin/confirmations/${s.id}`, { action, note }, { headers }); brunoToast.success(action === "approve" ? __t("Tienda confirmada") : __t("Solicitud rechazada")); onDone(); }
    catch (e) { brunoToast.error(detail(e) || __t("No se pudo procesar")); } finally { setBusy(null); }
  };
  return (
    <div className="rounded-2xl border bg-card/70 backdrop-blur p-4 space-y-2" data-testid={`confirmation-row-${s.id}`}>
      <div className="flex items-start gap-3">
        <div className="w-11 h-11 rounded-xl bg-muted overflow-hidden grid place-items-center shrink-0">{s.logo_url ? <img src={s.logo_url} alt="" className="w-full h-full object-cover" /> : <Store className="w-5 h-5 text-primary" />}</div>
        <div className="min-w-0 flex-1">
          <p className="font-bold text-sm flex items-center gap-1.5 min-w-0"><span className="truncate min-w-0">{s.name}</span>{s.is_confirmed && <BadgeCheck className="w-4 h-4 text-sky-500 shrink-0" />}</p>
          <p className="text-[11px] text-muted-foreground truncate">@{s.handle} · {s.kind_label} · {s.location || __t("sin ciudad")}</p>
          <p className="text-[11px] text-muted-foreground break-words">{__t("Dueño")}: {s.owner?.name} {s.owner?.username ? `(@${s.owner.username})` : ""} · {s.owner?.email}</p>
          <p className="text-[11px] flex flex-wrap gap-x-2"><span className={s.owner?.email_verified ? "text-emerald-600" : "text-muted-foreground"}>{s.owner?.email_verified ? "✓" : "✗"} {__t("correo")}</span><span className={s.owner?.phone_verified ? "text-emerald-600" : "text-muted-foreground"}>{s.owner?.phone_verified ? "✓" : "✗"} {__t("teléfono")}</span></p>
        </div>
        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold shrink-0 ${c.status === "pending" ? "bg-amber-500/15 text-amber-700" : c.status === "approved" ? "bg-emerald-500/15 text-emerald-700" : "bg-red-500/15 text-red-700"}`} data-testid={`confirmation-status-${s.id}`}>{c.status === "pending" ? __t("Pendiente") : c.status === "approved" ? __t("Aprobada") : __t("Rechazada")}</span>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
        <div><dt className="text-muted-foreground">{__t("Nombre legal")}</dt><dd className="font-medium">{c.legal_name || "—"}</dd></div>
        <div><dt className="text-muted-foreground">{__t("Responsable")}</dt><dd className="font-medium">{c.responsible || "—"}</dd></div>
        <div><dt className="text-muted-foreground">{__t("NIT / ID fiscal")}</dt><dd className="font-medium">{c.tax_id || "—"}</dd></div>
        <div><dt className="text-muted-foreground">{__t("Solicitada")}</dt><dd className="font-medium">{c.requested_at ? new Date(c.requested_at).toLocaleString(numberLocale()) : "—"}</dd></div>
        <div className="col-span-2"><dt className="text-muted-foreground">{__t("Dirección")}</dt><dd className="font-medium">{c.address || "—"}</dd></div>
        <div><dt className="text-muted-foreground">{__t("Teléfono")}</dt><dd className="font-medium">{c.contact_phone || "—"}</dd></div>
        <div><dt className="text-muted-foreground">{__t("Correo")}</dt><dd className="font-medium">{c.contact_email || "—"}</dd></div>
        {c.notes && <div className="col-span-2"><dt className="text-muted-foreground">{__t("Notas del dueño")}</dt><dd>{c.notes}</dd></div>}
        {c.review_note && <div className="col-span-2"><dt className="text-muted-foreground">{__t("Nota de revisión")}</dt><dd>{c.review_note}</dd></div>}
      </dl>
      <div className="flex flex-wrap gap-2 items-center pt-1">
        <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={__t("Nota (opcional, la ve el dueño)")} className="h-9 text-xs flex-1 min-w-[160px]" data-testid={`confirmation-note-${s.id}`} />
        {c.status !== "approved" && <Button size="sm" className="rounded-full h-9" onClick={() => review("approve")} disabled={!!busy} data-testid={`confirmation-approve-${s.id}`}>{busy === "approve" ? <Loader2 className="w-4 h-4 animate-spin" /> : <><ShieldCheck className="w-4 h-4 mr-1" />{__t("Aprobar")}</>}</Button>}
        {c.status !== "rejected" && <Button size="sm" variant="outline" className="rounded-full h-9 text-destructive" onClick={() => review("reject")} disabled={!!busy} data-testid={`confirmation-reject-${s.id}`}>{busy === "reject" ? <Loader2 className="w-4 h-4 animate-spin" /> : <><ShieldX className="w-4 h-4 mr-1" />{__t("Rechazar")}</>}</Button>}
        <a href={`/mall/store/${s.id}`} target="_blank" rel="noreferrer" className="ml-auto inline-flex items-center gap-1 text-xs text-primary"><ExternalLink className="w-3.5 h-3.5" />{__t("Ver tienda")}</a>
      </div>
    </div>
  );
};

export default function AdminMallPage() {
  const navigate = useNavigate();
  const { token } = useAuth();
  const headers = { Authorization: `Bearer ${token}` };
  const [status, setStatus] = useState("pending");
  const [data, setData] = useState(null);
  const [integrity, setIntegrity] = useState(null);
  const [denied, setDenied] = useState(false);
  const load = () => {
    axios.get(`${API}/mall/admin/confirmations`, { headers, params: { status } }).then((r) => setData(r.data)).catch((e) => { if (e?.response?.status === 403) setDenied(true); });
    axios.get(`${API}/mall/admin/integrity`, { headers }).then((r) => setIntegrity(r.data)).catch(() => {});
  };
  useEffect(() => { if (!token) navigate("/login"); else load(); }, [token, status]); // eslint-disable-line react-hooks/exhaustive-deps
  if (denied) return <div className="min-h-screen grid place-items-center p-6 text-center text-sm text-muted-foreground" data-testid="admin-mall-denied">{__t("Solo administración")}</div>;
  return (
    <div className="min-h-screen bg-background pb-24" data-testid="admin-mall-page">
      <div className="sticky top-0 z-30 bg-background/90 backdrop-blur border-b"><div className="max-w-3xl mx-auto px-4 py-3 flex items-center gap-3"><Button variant="ghost" size="icon" onClick={() => navigate("/admin/money")}><ArrowLeft className="w-5 h-5" /></Button><h1 className="text-lg font-bold flex-1 flex items-center gap-2"><BadgeCheck className="w-5 h-5 text-sky-500" />{__t("MALL · Tiendas confirmadas")}</h1>{data && <span className="text-xs rounded-full bg-amber-500/15 text-amber-700 px-2 py-0.5 font-semibold" data-testid="admin-mall-pending-count">{data.pending_total} {__t("pendientes")}</span>}</div></div>
      <div className="max-w-3xl mx-auto px-4 py-5 space-y-4">
        <p className="text-xs text-muted-foreground">{__t("La insignia «Tienda confirmada» es informativa: aprueba solo negocios con datos completos y contacto verificado. No cambia comisiones ni el flujo de dinero.")}</p>
        {integrity && <div className={`rounded-xl border p-3 text-xs ${integrity.ok ? "border-emerald-400/50 bg-emerald-500/5" : "border-red-400/60 bg-red-500/5"}`} data-testid="admin-mall-integrity">{integrity.ok ? `✓ ${__t("Integridad OK: ninguna publicación apunta a una tienda de otro dueño")} (${integrity.checked_stores} ${__t("tiendas")})` : `✗ ${integrity.mismatches.length} ${__t("publicaciones apuntan a una tienda ajena")}`}</div>}
        <div className="flex gap-2">{[["pending", "Pendientes"], ["approved", "Aprobadas"], ["rejected", "Rechazadas"], ["all", "Todas"]].map(([id, l]) => <button key={id} onClick={() => { setStatus(id); setData(null); }} className={`px-3 h-8 rounded-full text-xs font-semibold ${status === id ? "bg-primary text-white" : "bg-muted"}`} data-testid={`admin-mall-tab-${id}`}>{__t(l)}</button>)}</div>
        {!data ? <Loader2 className="w-6 h-6 animate-spin text-primary mx-auto" /> : data.stores.length === 0 ? <p className="text-sm text-muted-foreground text-center py-10">{__t("Sin solicitudes en esta vista.")}</p> : data.stores.map((s) => <Row key={s.id} s={s} headers={headers} onDone={load} />)}
        <div className="border-t pt-5"><DeliveryPartnersAdmin headers={headers} /></div>
        <p className="text-[11px] text-muted-foreground">{__t("Comisiones del MALL por tipo de tienda: se editan en")} <button className="text-primary font-semibold" onClick={() => navigate("/admin/money")} data-testid="admin-mall-fees-link">/admin/money</button>.</p>
      </div>
    </div>
  );
}
