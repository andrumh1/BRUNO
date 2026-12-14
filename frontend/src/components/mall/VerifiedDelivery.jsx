/* Entrega verificada: el dinero del vendedor queda retenido hasta que el comprador confirma «recibido» (productos y pedidos de restaurante). */
import React, { useState } from "react";
import axios from "axios";
import { Camera, Loader2, ShieldCheck, Truck, CheckCircle2, XCircle, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const detail = (e) => e?.response?.data?.detail;
const fmtWhen = (iso) => { try { return new Date(iso).toLocaleString(undefined, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }); } catch { return iso; } };

const uploadPhoto = async (file, headers) => {
  const fd = new FormData(); fd.append("file", file);
  const r = await axios.post(`${API}/upload/image`, fd, { headers: { ...headers, "Content-Type": "multipart/form-data" } });
  return r.data.url || r.data.image_url;
};

export const VerifiedDeliveryPanel = ({ order, role, headers, onChange }) => {
  const vd = order.verified_delivery;
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [carrier, setCarrier] = useState("");
  const [tracking, setTracking] = useState("");
  const [reason, setReason] = useState("");
  const [rejecting, setRejecting] = useState(false);
  if (!vd?.applies) return null;
  const run = async (fn, ok) => { setBusy(true); try { await fn(); if (ok) brunoToast.success(ok); onChange?.(); } catch (e) { brunoToast.error(detail(e) || __t("No se pudo completar")); } finally { setBusy(false); } };
  const onEvidence = (e) => { const f = e.target.files?.[0]; if (!f) return; run(async () => { const url = await uploadPhoto(f, headers); await axios.post(`${API}/marketplace/orders/${order.id}/evidence`, { photo_url: url, note }, { headers }); }, __t("Foto enviada al comprador")); };
  const onShip = () => run(() => axios.post(`${API}/marketplace/orders/${order.id}/shipment`, { carrier: carrier || null, tracking_number: tracking || null }, { headers }), __t("Envío registrado"));
  const onConfirm = (ok) => run(() => axios.post(`${API}/marketplace/orders/${order.id}/confirm`, { ok, reason: ok ? null : reason, photos: [] }, { headers }), ok ? __t("¡Gracias! El pago se liberó al vendedor.") : __t("Reporte enviado. BRUNO revisará el caso."));
  const onCancel = () => run(() => axios.post(`${API}/marketplace/orders/${order.id}/cancel-no-evidence`, {}, { headers }), __t("Pedido cancelado y reembolsado"));
  const released = !!vd.released_at;
  return (
    <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/5 p-3 space-y-2 text-xs" data-testid={`vd-panel-${order.id}`} data-state={vd.state || "none"}>
      <p className="font-semibold text-sm flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300"><ShieldCheck className="w-4 h-4" />{__t("Entrega verificada")}
        <span className="ml-auto rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold" data-testid={`vd-state-${order.id}`}>{released ? __t("Dinero liberado") : __t(vd.state_label || "Dinero retenido")}</span>
      </p>
      <p className="text-muted-foreground">{role === "seller" ? __t("Tu dinero queda retenido hasta que el comprador confirme «recibido». Sube una foto del producto empacado y registra el envío.") : __t("El dinero del vendedor queda retenido hasta que confirmes que recibiste tu pedido.")}</p>
      {vd.evidence_photo && <a href={vd.evidence_photo} target="_blank" rel="noreferrer" className="flex items-center gap-2" data-testid={`vd-evidence-${order.id}`}><img src={vd.evidence_photo} alt="" className="w-12 h-12 rounded-lg object-cover border" /><span className="text-muted-foreground">{__t("Foto del vendedor")} · {fmtWhen(vd.evidence_at)}{vd.evidence_note ? ` · ${vd.evidence_note}` : ""}</span></a>}
      {vd.carrier || vd.tracking_number ? <p className="flex items-center gap-1"><Truck className="w-3.5 h-3.5" />{vd.carrier || __t("Envío")}{vd.tracking_number ? ` · ${__t("guía")} ${vd.tracking_number}` : ""}</p> : null}
      {vd.evidence_due_at && vd.state === "awaiting_evidence" && <p className="flex items-center gap-1 text-amber-700 dark:text-amber-300"><Clock className="w-3.5 h-3.5" />{__t("Plazo para la foto del vendedor")}: {fmtWhen(vd.evidence_due_at)}</p>}
      {vd.auto_release_at && <p className="flex items-center gap-1 text-muted-foreground"><Clock className="w-3.5 h-3.5" />{__t("Se libera automáticamente el")} {fmtWhen(vd.auto_release_at)} {__t("si no hay reclamo")}</p>}
      {role === "seller" && vd.seller_can_upload_photo && (
        <div className="flex flex-wrap items-center gap-2">
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={__t("Nota para el comprador (opcional)")} className="h-8 text-xs flex-1 min-w-[140px]" data-testid={`vd-note-${order.id}`} />
          <label className="inline-flex items-center gap-1 h-8 px-3 rounded-full bg-emerald-600 text-white font-semibold cursor-pointer hover:bg-emerald-700" data-testid={`vd-upload-${order.id}`}><Camera className="w-3.5 h-3.5" />{__t("Subir foto del pedido")}<input type="file" accept="image/*" className="hidden" onChange={onEvidence} disabled={busy} /></label>
        </div>
      )}
      {role === "seller" && vd.seller_can_ship && vd.state === "evidence_sent" && (
        <div className="flex flex-wrap items-center gap-2">
          <Input value={carrier} onChange={(e) => setCarrier(e.target.value)} placeholder={__t("Transportadora / mensajero")} className="h-8 text-xs flex-1 min-w-[120px]" data-testid={`vd-carrier-${order.id}`} />
          <Input value={tracking} onChange={(e) => setTracking(e.target.value)} placeholder={__t("Nº de guía")} className="h-8 text-xs w-32" data-testid={`vd-tracking-${order.id}`} />
          <Button size="sm" className="rounded-full h-8" onClick={onShip} disabled={busy} data-testid={`vd-ship-${order.id}`}><Truck className="w-3.5 h-3.5 mr-1" />{__t("Registrar envío")}</Button>
        </div>
      )}
      {role === "buyer" && vd.buyer_can_confirm && !rejecting && (
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" className="rounded-full h-8 bg-emerald-600 hover:bg-emerald-700" onClick={() => onConfirm(true)} disabled={busy} data-testid={`vd-confirm-${order.id}`}><CheckCircle2 className="w-3.5 h-3.5 mr-1" />{__t("Recibí mi pedido")}</Button>
          <Button size="sm" variant="outline" className="rounded-full h-8" onClick={() => setRejecting(true)} disabled={busy} data-testid={`vd-problem-${order.id}`}><XCircle className="w-3.5 h-3.5 mr-1" />{__t("Tengo un problema")}</Button>
        </div>
      )}
      {role === "buyer" && rejecting && (
        <div className="flex flex-wrap items-center gap-2">
          <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={__t("Cuéntanos qué pasó")} className="h-8 text-xs flex-1 min-w-[160px]" data-testid={`vd-reason-${order.id}`} />
          <Button size="sm" variant="destructive" className="rounded-full h-8" onClick={() => onConfirm(false)} disabled={busy || !reason.trim()} data-testid={`vd-report-${order.id}`}>{__t("Enviar reclamo")}</Button>
          <Button size="sm" variant="ghost" className="rounded-full h-8" onClick={() => setRejecting(false)}>{__t("Cancelar")}</Button>
        </div>
      )}
      {role === "buyer" && vd.buyer_can_cancel && <Button size="sm" variant="outline" className="rounded-full h-8 border-red-300 text-red-700" onClick={onCancel} disabled={busy} data-testid={`vd-cancel-${order.id}`}>{__t("Cancelar: el vendedor no envió la foto a tiempo")}</Button>}
      {busy && <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />}
    </div>
  );
};

/** Insignia de disponibilidad: lee p.stock_status (única fuente). */
export const StockBadge = ({ status, className = "", testid }) => {
  if (!status) return null;
  const tone = { sold: "bg-black/70 text-white", paused: "bg-amber-500/90 text-white", unavailable: "bg-black/60 text-white", soldout_today: "bg-red-600 text-white", out: "bg-red-600 text-white", low: "bg-amber-500 text-white", in_stock: "bg-emerald-600 text-white", unlimited: "bg-emerald-600/90 text-white" }[status.state] || "bg-muted text-foreground";
  const text = status.label && (status.state === "low" || status.state === "in_stock") && status.qty != null ? `${status.qty} ${status.qty === 1 ? __t("disponible") : __t("disponibles")}` : __t(status.label || "");
  if (!text) return null;
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${tone} ${className}`} data-testid={testid} data-state={status.state}>{text}</span>;
};

export const VerifiedDeliveryNote = ({ listingType, className = "" }) => {
  if (!["product", "restaurant", "dish"].includes(listingType || "product")) return null;
  return <p className={`inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-300 ${className}`} data-testid="verified-delivery-note"><ShieldCheck className="w-3.5 h-3.5" />{__t("Entrega verificada: el pago se libera al vendedor cuando confirmas «recibido».")}</p>;
};
