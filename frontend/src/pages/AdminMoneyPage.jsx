import React, { useEffect, useRef, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Loader2, Save, ShieldAlert, RefreshCw, AlertTriangle, CheckCircle2, Scale, Mail, FileDown, CalendarDays } from "lucide-react";
import { downloadReceiptPdf, downloadStatementPdf } from "@/pages/MyEarningsPage";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { fmtMoney, detailMsg } from "@/hooks/useBrunoCheckout";
import { t as __t, dateLocale, numberLocale } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const PCT = [["marketplace_pct", "Marketplace (sin tienda) · % BRUNO"], ["mall_products_pct", "MALL · Tiendas de productos · %"], ["mall_services_pct", "MALL · Oficinas de servicios · %"], ["mall_rentals_pct", "MALL · Arriendos · %"], ["mall_restaurant_pct", "MALL · Restaurantes · %"], ["gift_pct", "Regalos en vivo · % BRUNO"], ["live_ticket_pct", "Live privado · % BRUNO"]];
const NUM = [["stripe_fee_pct", "Tarifa Stripe estimada (%)", 0.1], ["stripe_fee_fixed_minor", "Tarifa Stripe fija (centavos)", 1], ["release_days", "Días hasta «disponible»", 1], ["min_withdrawal_minor", "Retiro mínimo (centavos)", 1], ["withdrawal_fee_minor", "Fee de retiro (centavos)", 1], ["coins_per_usd", "Octo Oro por 1 USD", 1], ["views_rate_per_1000_minor", "Pago por 1 000 views (centavos)", 1]];
const SRC = { marketplace: "MALL", gift: "Regalos", live_ticket: "Live privado", views: "Views", subscription: "Suscripciones", platform_sale: "Ventas propias", coins_sale: "Octo Oro", withdrawal_fee: "Fee retiro", refund: "Reembolsos", chargeback: "Contracargos", adjustment: __t("Ajustes") };

// Admin: parámetros de monetización (editables), ingresos de BRUNO vs. saldos de usuarios, cobertura Stripe, conciliación y libro contable.
export default function AdminMoneyPage() {
  const { token } = useAuth();
  const navigate = useNavigate();
  const [ov, setOv] = useState(null);
  const [cfg, setCfg] = useState({});
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");
  const [forbidden, setForbidden] = useState(false);
  const touched = useRef(false);
  const [stmts, setStmts] = useState(null);
  const [reminders, setReminders] = useState(null);
  const [period, setPeriod] = useState("");
  const headers = { Authorization: `Bearer ${token}` };

  // El formulario solo se rellena desde el servidor si el admin no lo ha tocado (una respuesta tardía no pisa lo que está editando).
  const load = () => axios.get(`${API}/earnings/admin/overview`, { headers }).then((r) => { setOv(r.data); if (!touched.current) setCfg(r.data.config); }).catch((e) => { if (e?.response?.status === 403) setForbidden(true); });
  const loadStmts = () => axios.get(`${API}/earnings/admin/statements`, { headers }).then((r) => { setStmts(r.data); setPeriod((p) => p || r.data.previous_period); }).catch(() => {});
  const loadReminders = () => axios.get(`${API}/earnings/admin/onboarding-reminders`, { headers }).then((r) => setReminders(r.data)).catch(() => {});
  useEffect(() => { if (token) { load(); loadStmts(); loadReminders(); } /* eslint-disable-next-line */ }, [token]);
  const runReminders = async (userId) => {
    setBusy(userId ? `rem-${userId}` : "rem");
    try { const r = await axios.post(`${API}/earnings/admin/onboarding-reminders/run${userId ? `?user_id=${userId}&force=true` : ""}`, {}, { headers }); brunoToast.success(__t("Recordatorios"), { description: `${r.data.sent} ${__t("enviados")} · ${r.data.skipped} ${__t("omitidos (cadencia/máximo)")} · ${r.data.stopped} ${__t("completados")}` }); loadReminders(); }
    catch (e) { brunoToast.error(detailMsg(e) || __t("No se pudo ejecutar")); }
    finally { setBusy(""); }
  };
  const stPdf = async (st) => { setBusy(`stpdf-${st.id}`); try { await downloadStatementPdf(st, headers); } catch (e) { brunoToast.error(__t("No se pudo descargar el PDF")); } finally { setBusy(""); } };
  const sendStatements = async () => {
    if (!window.confirm(`${__t("¿Enviar el resumen mensual de")} ${period} ${__t("a todos los creadores? Los ya enviados se omiten.")}`)) return;
    setBusy("stmts");
    try { const r = await axios.post(`${API}/earnings/admin/statements/send?period=${period}`, {}, { headers }); brunoToast.success(`${__t("Resúmenes")} ${period}`, { description: `${r.data.sent} ${__t("enviados")} · ${r.data.skipped_existing} ${__t("ya enviados")} · ${r.data.no_activity} ${__t("sin actividad")} · ${r.data.errors} ${__t("errores")}` }); loadStmts(); }
    catch (e) { brunoToast.error(detailMsg(e) || __t("No se pudo enviar")); }
    finally { setBusy(""); }
  };
  const resendStatement = async (st) => {
    setBusy(`st-${st.id}`);
    try { await axios.post(`${API}/earnings/admin/statements/send?period=${st.period}&user_id=${st.user_id}&resend=true`, {}, { headers }); brunoToast.success(`${__t("Resumen reenviado a")} ${st.email_to}`); loadStmts(); }
    catch (e) { brunoToast.error(detailMsg(e) || __t("No se pudo reenviar")); }
    finally { setBusy(""); }
  };
  const pdf = async (rc) => { setBusy(`pdf-${rc.id}`); try { await downloadReceiptPdf(rc, headers); } catch (e) { brunoToast.error(__t("No se pudo descargar el PDF")); } finally { setBusy(""); } };
  const edit = (patch) => { touched.current = true; setCfg((c) => ({ ...c, ...patch })); };

  const save = async () => {
    setBusy("save");
    try { await axios.put(`${API}/earnings/admin/config`, { ...cfg, note }, { headers }); brunoToast.success(__t("Configuración guardada"), { description: __t("Las operaciones anteriores conservan sus porcentajes.") }); setNote(""); touched.current = false; load(); }
    catch (e) { brunoToast.error(detailMsg(e) || __t("No se pudo guardar")); }
    finally { setBusy(""); }
  };
  const reconcile = async () => { setBusy("rec"); try { const r = await axios.post(`${API}/earnings/admin/reconcile?days=2`, {}, { headers }); brunoToast.success(`${__t("Conciliación")}: ${r.data.differences.length} ${__t("diferencias")}`); load(); } catch (e) { brunoToast.error(detailMsg(e) || "Error"); } finally { setBusy(""); } };
  const settle = async () => { setBusy("views"); try { const r = await axios.post(`${API}/earnings/admin/settle-views`, {}, { headers }); brunoToast.success(`${__t("Views liquidados")}: ${r.data.entries_created} ${__t("asientos")}`); load(); } catch (e) { brunoToast.error(detailMsg(e) || "Error"); } finally { setBusy(""); } };
  const resendReceipt = async (rc) => {
    setBusy(`rc-${rc.id}`);
    try { const r = await axios.post(`${API}/earnings/admin/receipts/${rc.id}/resend`, {}, { headers }); brunoToast.success(`${__t("Recibo reenviado")} ${r.data.number}`, { description: `${__t("a")} ${r.data.email_to} · ${__t("envíos")}: ${r.data.resend_count + 1}` }); load(); }
    catch (e) { brunoToast.error(detailMsg(e) || __t("No se pudo reenviar")); }
    finally { setBusy(""); }
  };
  const ensureReceipt = async (wdId) => {
    setBusy(`rc-${wdId}`);
    try { const r = await axios.post(`${API}/earnings/admin/withdrawals/${wdId}/receipt`, {}, { headers }); brunoToast.success(`${__t("Recibo")} ${r.data.number}`, { description: r.data.sent_at ? `${__t("enviado a")} ${r.data.email_to}` : r.data.send_error || "" }); load(); }
    catch (e) { brunoToast.error(detailMsg(e) || __t("No se pudo generar")); }
    finally { setBusy(""); }
  };
  const refund = async (orderId) => {
    if (!window.confirm(__t("¿Reembolsar íntegramente esta operación? Se registrará una entrada negativa ligada a la original."))) return;
    setBusy(`refund-${orderId}`);
    try { await axios.post(`${API}/money/refund`, { ledger_id: orderId, reason: "admin" }, { headers }); brunoToast.success(__t("Reembolso enviado a Stripe")); load(); }
    catch (e) { brunoToast.error(detailMsg(e) || __t("No se pudo reembolsar")); }
    finally { setBusy(""); }
  };

  if (forbidden) return <div className="min-h-screen grid place-items-center text-center p-6"><div><ShieldAlert className="w-8 h-8 mx-auto text-destructive" /><p className="mt-2 font-semibold" data-testid="admin-money-forbidden">{__t("Solo administradores autorizados")}</p></div></div>;
  if (!ov) return <div className="min-h-screen grid place-items-center"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
  const cur = ov.currency;
  const rec = ov.last_reconciliation;
  const stripeAvail = ov.stripe_balance?.available?.usd ?? null;

  return (
    <div className="min-h-screen bg-background" data-testid="admin-money-page">
      <header className="sticky top-0 z-20 bg-background/80 backdrop-blur-xl border-b border-border/60" style={{ paddingTop: "var(--safe-top)" }}>
        <div className="h-14 px-3 flex items-center gap-2"><Button variant="ghost" size="icon" onClick={() => navigate(-1)}><ArrowLeft className="w-5 h-5" /></Button><h1 className="text-base font-bold">{__t("Finanzas BRUNO")}</h1><Button variant="outline" size="sm" className="rounded-full h-7 text-xs" onClick={() => navigate("/admin/octo")} data-testid="admin-octo-link">Octo</Button><span className="ml-auto text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 font-bold uppercase" data-testid="admin-mode-badge">{ov.mode === "test" ? __t("Modo prueba") : "LIVE"}</span></div>
      </header>
      <div className="max-w-4xl mx-auto px-4 pt-4 space-y-5">
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
          <div className="rounded-2xl border border-border/60 p-3" data-testid="admin-platform-net"><p className="text-[11px] uppercase tracking-wider text-muted-foreground">{__t("Ingreso neto BRUNO")}</p><p className="font-bold text-emerald-700 tabular-nums text-lg">{fmtMoney(ov.platform.net_total, cur)}</p><p className="text-[10px] text-muted-foreground">{__t("comisiones + ventas propias + suscripciones − Stripe")}</p></div>
          <div className="rounded-2xl border border-border/60 p-3" data-testid="admin-liabilities"><p className="text-[11px] uppercase tracking-wider text-muted-foreground">{__t("Debido a usuarios")}</p><p className="font-bold tabular-nums text-lg">{fmtMoney(ov.liabilities.total, cur)}</p><p className="text-[10px] text-muted-foreground">{fmtMoney(ov.liabilities.available, cur)} {__t("disponible")} · {fmtMoney(ov.liabilities.pending, cur)} {__t("en espera")}</p></div>
          <div className="rounded-2xl border border-border/60 p-3" data-testid="admin-stripe-balance"><p className="text-[11px] uppercase tracking-wider text-muted-foreground">{__t("Saldo Stripe BRUNO")}</p>{ov.stripe_error ? <p className="text-xs text-destructive">{ov.stripe_error}</p> : <><p className="font-bold tabular-nums text-lg">{stripeAvail != null ? fmtMoney(stripeAvail, "usd") : "—"}</p><p className="text-[10px] text-muted-foreground">{__t("pendiente")} {fmtMoney(ov.stripe_balance?.pending?.usd || 0, "usd")}</p></>}</div>
          <div className={`rounded-2xl border p-3 ${stripeAvail != null && stripeAvail < ov.liabilities.total ? "border-destructive/50 bg-destructive/5" : "border-border/60"}`} data-testid="admin-coverage"><p className="text-[11px] uppercase tracking-wider text-muted-foreground flex items-center gap-1"><Scale className="w-3 h-3" /> {__t("Cobertura")}</p><p className="font-bold text-lg">{stripeAvail == null ? "—" : stripeAvail >= ov.liabilities.total ? __t("OK") : __t("Insuficiente")}</p><p className="text-[10px] text-muted-foreground">{ov.connected_accounts.total} {__t("cuentas conectadas")} · {ov.connected_accounts.ready} {__t("listas")}</p></div>
        </section>

        <section className="rounded-3xl border border-border/60 p-4 space-y-3" data-testid="admin-config">
          <h2 className="text-sm font-bold">{__t("Parámetros de monetización")}</h2>
          <p className="text-[11px] text-muted-foreground">{__t("Todo configurable; cada operación congela los valores del momento. Importes en centavos.")}</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {PCT.map(([k, l]) => <label key={k} className="text-xs"><span className="text-muted-foreground">{__t(l)}</span><Input type="number" min={0} max={60} step={0.5} value={cfg[k] ?? ""} onChange={(e) => edit({ [k]: Number(e.target.value) })} className="mt-1 h-10 rounded-xl" data-testid={`cfg-${k}`} /></label>)}
            {NUM.map(([k, l, st]) => <label key={k} className="text-xs"><span className="text-muted-foreground">{__t(l)}</span><Input type="number" min={0} step={st} value={cfg[k] ?? ""} onChange={(e) => edit({ [k]: Number(e.target.value) })} className="mt-1 h-10 rounded-xl" data-testid={`cfg-${k}`} /></label>)}
            <label className="text-xs"><span className="text-muted-foreground">{__t("Tarifa Stripe la paga")}</span><select value={cfg.stripe_fee_paid_by || "seller"} onChange={(e) => edit({ stripe_fee_paid_by: e.target.value })} className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm" data-testid="cfg-stripe_fee_paid_by"><option value="seller">{__t("Vendedor / creador")}</option><option value="bruno">BRUNO</option></select></label>
            <label className="text-xs"><span className="text-muted-foreground">{__t("Reembolso ya retirado")}</span><select value={cfg.refund_policy || "negative_balance"} onChange={(e) => edit({ refund_policy: e.target.value })} className="mt-1 h-10 w-full rounded-xl border bg-background px-3 text-sm" data-testid="cfg-refund_policy"><option value="negative_balance">{__t("Saldo negativo a compensar")}</option><option value="reverse_transfer">{__t("Revertir transferencia Stripe")}</option></select></label>
          </div>
          <div className="flex gap-2"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={__t("Motivo del cambio (opcional)")} className="h-10 rounded-xl" data-testid="cfg-note" /><Button className="rounded-full" onClick={save} disabled={busy === "save"} data-testid="cfg-save-btn">{busy === "save" ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Save className="w-4 h-4 mr-1" /> {__t("Guardar")}</>}</Button></div>
        </section>

        <section className="rounded-3xl border border-border/60 p-4 space-y-2" data-testid="admin-reconciliation">
          <div className="flex items-center gap-2 flex-wrap"><h2 className="text-sm font-bold">{__t("Conciliación diaria con Stripe")}</h2><div className="ml-auto flex gap-2"><Button size="sm" variant="outline" className="rounded-full" onClick={settle} disabled={busy === "views"} data-testid="settle-views-btn">{busy === "views" ? <Loader2 className="w-3 h-3 animate-spin" /> : __t("Liquidar views ahora")}</Button><Button size="sm" variant="outline" className="rounded-full" onClick={reconcile} disabled={busy === "rec"} data-testid="reconcile-btn"><RefreshCw className={`w-3.5 h-3.5 mr-1 ${busy === "rec" ? "animate-spin" : ""}`} /> {__t("Conciliar ahora")}</Button></div></div>
          {!rec ? <p className="text-xs text-muted-foreground">{__t("Sin ejecuciones todavía. Se ejecuta automáticamente cada día a las 4:00 UTC.")}</p> : (
            <div className="text-xs space-y-1" data-testid="reconciliation-report">
              <p className="flex items-center gap-1.5">{rec.differences.length === 0 && rec.coverage_ok ? <CheckCircle2 className="w-4 h-4 text-emerald-500" /> : <AlertTriangle className="w-4 h-4 text-amber-500" />}{new Date(rec.run_at).toLocaleString(numberLocale())} · {rec.checked.charges} {__t("cobros")} · {rec.checked.refunds} {__t("reembolsos")} · {rec.checked.transfers} {__t("transferencias")} · {rec.differences.length} {__t("diferencias")} · {__t("cobertura")} {rec.coverage_ok ? "OK" : __t("insuficiente")}</p>
              {rec.differences.slice(0, 10).map((d, i) => <p key={i} className="text-amber-700 font-mono truncate" data-testid={`rec-diff-${i}`}>{JSON.stringify(d)}</p>)}
              <p className="text-muted-foreground">{__t("Solo informa: ninguna diferencia se corrige automáticamente.")}</p>
            </div>
          )}
        </section>

        <section className="rounded-3xl border border-border/60 p-4" data-testid="admin-by-source">
          <h2 className="text-sm font-bold mb-2">{__t("Por fuente")}</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            {Object.entries(ov.by_source).sort().map(([k, v]) => { const [who, s] = k.split(":"); return <div key={k} className="rounded-xl bg-foreground/[0.04] p-2"><p className="text-muted-foreground">{who === "platform" ? "BRUNO" : __t("Usuarios")} · {SRC[s] || s}</p><p className={`font-bold tabular-nums ${v.net < 0 ? "text-destructive" : ""}`}>{fmtMoney(v.net, cur)}</p><p className="text-[10px] text-muted-foreground">{v.count} · {__t("bruto")} {fmtMoney(v.gross, cur)}{v.stripe_fee ? ` · Stripe ${fmtMoney(v.stripe_fee, cur)}` : ""}</p></div>; })}
          </div>
        </section>

        {ov.withdrawals.length > 0 && <section data-testid="admin-withdrawals"><h2 className="text-sm font-bold mb-2">{__t("Retiros y recibos")}</h2><div className="space-y-1">{ov.withdrawals.map((w) => { const rc = w.receipt_id ? ov.receipts?.[w.receipt_id] : null; return (
          <div key={w.id} className="flex items-center gap-2 text-xs py-1.5 border-b border-border/40" data-testid={`admin-withdrawal-${w.id}`}>
            <div className="min-w-0 flex-1"><p className="truncate">{new Date(w.created_at).toLocaleString(numberLocale())} · {w.user_id.slice(0, 8)} · {w.status}{w.transfer_id ? ` · ${w.transfer_id}` : ""}{w.error ? ` · ${w.error}` : ""}</p>
              {w.status === "transferred" && <p className="text-muted-foreground truncate" data-testid={`admin-receipt-status-${w.id}`}>{rc ? `${rc.number} · ${rc.sent_at ? `${__t("enviado a")} ${rc.email_to}` : rc.send_error ? `${__t("no enviado")}: ${rc.send_error}` : __t("sin enviar")}${rc.resend_count ? ` · ${__t("reenvíos")}: ${rc.resend_count}` : ""} · ${__t("acumulado")} ${fmtMoney(rc.cumulative_withdrawn, cur)}` : __t("sin recibo")}</p>}</div>
            <span className="font-semibold tabular-nums shrink-0">{fmtMoney(w.transferred, cur)} <span className="text-muted-foreground">(+{fmtMoney(w.fee, cur)} fee)</span></span>
            {rc && <Button size="sm" variant="ghost" className="rounded-full h-7 px-2 shrink-0" onClick={() => pdf(rc)} disabled={busy === `pdf-${rc.id}`} data-testid={`admin-receipt-pdf-${w.id}`} title="PDF">{busy === `pdf-${rc.id}` ? <Loader2 className="w-3 h-3 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}</Button>}
            {w.status === "transferred" && (rc ? <Button size="sm" variant="outline" className="rounded-full h-7 px-2.5 shrink-0" onClick={() => resendReceipt(rc)} disabled={busy === `rc-${rc.id}`} data-testid={`resend-receipt-${w.id}`}>{busy === `rc-${rc.id}` ? <Loader2 className="w-3 h-3 animate-spin" /> : <><Mail className="w-3 h-3 mr-1" /> {__t("Reenviar")}</>}</Button>
              : <Button size="sm" variant="outline" className="rounded-full h-7 px-2.5 shrink-0" onClick={() => ensureReceipt(w.id)} disabled={busy === `rc-${w.id}`} data-testid={`ensure-receipt-${w.id}`}>{busy === `rc-${w.id}` ? <Loader2 className="w-3 h-3 animate-spin" /> : __t("Generar recibo")}</Button>)}
          </div>); })}</div></section>}

        <section className="rounded-3xl border border-border/60 p-4 space-y-2" data-testid="admin-statements">
          <div className="flex items-center gap-2 flex-wrap"><h2 className="text-sm font-bold flex items-center gap-1.5"><CalendarDays className="w-4 h-4" /> {__t("Resúmenes mensuales de ingresos")}</h2>
            <div className="ml-auto flex items-center gap-2"><Input type="month" value={period} onChange={(e) => setPeriod(e.target.value)} className="h-9 w-40 rounded-xl" data-testid="statements-period" /><Button size="sm" className="rounded-full" onClick={sendStatements} disabled={busy === "stmts" || !period} data-testid="statements-send-btn">{busy === "stmts" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <><Mail className="w-3.5 h-3.5 mr-1" /> {__t("Enviar a creadores")}</>}</Button></div></div>
          <p className="text-[11px] text-muted-foreground">{__t("Se envían automáticamente el día 1 de cada mes (mes anterior) a cada creador con actividad o saldo; un resumen por creador y mes, nunca duplicado.")}</p>
          {stmts?.runs?.length > 0 && <p className="text-xs text-muted-foreground" data-testid="statements-last-run">{__t("Última ejecución")}: {new Date(stmts.runs[0].run_at).toLocaleString(numberLocale())} · {stmts.runs[0].period} · {stmts.runs[0].sent} {__t("enviados")} · {stmts.runs[0].skipped_existing} {__t("ya enviados")} · {stmts.runs[0].errors} {__t("errores")}</p>}
          <div className="space-y-1">{(stmts?.statements || []).slice(0, 30).map((st) => <div key={st.id} className="flex items-center gap-2 text-xs py-1.5 border-b border-border/40" data-testid={`admin-statement-${st.id}`}><span className="truncate flex-1">{st.period} · {st.user_id.slice(0, 8)} · {st.email_to} · {st.sent_at ? `${__t("enviado")} ${new Date(st.sent_at).toLocaleDateString(dateLocale())}` : st.send_error ? `${__t("error")}: ${st.send_error}` : __t("sin enviar")}{st.resend_count ? ` · ${__t("reenvíos")}: ${st.resend_count}` : ""} · {st.lang}</span><span className="font-semibold tabular-nums shrink-0">{fmtMoney(st.earned_net, st.currency)}</span><Button size="sm" variant="ghost" className="rounded-full h-7 px-2 shrink-0" onClick={() => stPdf(st)} disabled={busy === `stpdf-${st.id}`} data-testid={`admin-statement-pdf-${st.id}`} title="PDF">{busy === `stpdf-${st.id}` ? <Loader2 className="w-3 h-3 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}</Button><Button size="sm" variant="outline" className="rounded-full h-7 px-2.5 shrink-0" onClick={() => resendStatement(st)} disabled={busy === `st-${st.id}`} data-testid={`resend-statement-${st.id}`}>{busy === `st-${st.id}` ? <Loader2 className="w-3 h-3 animate-spin" /> : __t("Reenviar")}</Button></div>)}</div>
        </section>

        <section className="rounded-3xl border border-border/60 p-4 space-y-2" data-testid="admin-reminders">
          <div className="flex items-center gap-2 flex-wrap"><h2 className="text-sm font-bold">{__t("Ingresos sin cuenta de cobros")}</h2><span className="text-[11px] text-muted-foreground">{reminders ? `${reminders.pending_users.length} ${__t("creadores")} · ${__t("cada")} ${reminders.config.onboarding_reminder_days} ${__t("días, máx.")} ${reminders.config.onboarding_reminder_max}` : ""}</span>
            <Button size="sm" variant="outline" className="ml-auto rounded-full" onClick={() => runReminders()} disabled={busy === "rem"} data-testid="reminders-run-btn">{busy === "rem" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <><Mail className="w-3.5 h-3.5 mr-1" /> {__t("Recordar ahora")}</>}</Button></div>
          <p className="text-[11px] text-muted-foreground">{__t("Recordatorio automático diario (in-app, push y correo) a quien tiene saldo y no ha completado su cuenta Stripe; se detiene al activarla. Cadencia y máximo editables arriba (onboarding_reminder_days / max).")}</p>
          <div className="space-y-1">{(reminders?.pending_users || []).slice(0, 20).map((u) => { const rem = (reminders.reminders || []).find((x) => x.user_id === u.user_id); return (
            <div key={u.user_id} className="flex items-center gap-2 text-xs py-1.5 border-b border-border/40" data-testid={`reminder-user-${u.user_id}`}><span className="truncate flex-1">{u.name || u.user_id.slice(0, 8)} · {u.email || __t("sin correo")} · {u.has_account ? __t("alta incompleta") : __t("sin cuenta")}{rem ? ` · ${rem.count} ${__t("recordatorios")} · ${__t("último")} ${new Date(rem.last_sent_at).toLocaleDateString(dateLocale())}` : ""}</span><span className="font-semibold tabular-nums shrink-0">{fmtMoney(u.owed, cur)}</span><Button size="sm" variant="outline" className="rounded-full h-7 px-2.5 shrink-0" onClick={() => runReminders(u.user_id)} disabled={busy === `rem-${u.user_id}`} data-testid={`remind-now-${u.user_id}`}>{busy === `rem-${u.user_id}` ? <Loader2 className="w-3 h-3 animate-spin" /> : __t("Recordar")}</Button></div>); })}
            {reminders && reminders.pending_users.length === 0 && <p className="text-xs text-muted-foreground">{__t("Todos los creadores con saldo tienen su cuenta de cobros lista.")}</p>}</div>
        </section>

        <div className="flex gap-2 flex-wrap">
          <Button variant="outline" className="rounded-full" onClick={() => navigate("/admin/reports")} data-testid="admin-reports-link">{__t("Reportes y moderación")}</Button>
          <Button variant="outline" className="rounded-full" onClick={() => navigate("/admin/piup")} data-testid="admin-piup-link">PIUP · OVC</Button>
          <Button variant="outline" className="rounded-full" onClick={() => navigate("/admin/mall")} data-testid="admin-mall-link">{__t("MALL · Tiendas confirmadas")}</Button>
          <Button variant="outline" className="rounded-full" onClick={() => navigate("/admin/rendimiento")} data-testid="admin-perf-link">{__t("Rendimiento")}</Button>
        </div>

        <section data-testid="admin-ledger">
          <h2 className="text-sm font-bold mb-2">{__t("Libro contable (últimos 100)")}</h2>
          <div className="space-y-2">{ov.recent.map((e) => (
            <div key={e.id} className="rounded-2xl border border-border/60 p-3 text-xs flex items-center gap-3" data-testid={`ledger-${e.id}`}>
              <div className="min-w-0 flex-1"><p className="font-medium text-sm truncate">{e.name || e.source_label}</p><p className="text-muted-foreground">{e.user_id === "platform" ? "BRUNO" : e.user_id.slice(0, 8)} · {e.source_label} · {e.status} · {new Date(e.date).toLocaleString(numberLocale())}</p><p className="text-muted-foreground">{__t("Bruto")} {fmtMoney(e.gross, e.currency)} · BRUNO {fmtMoney(e.bruno_fee, e.currency)}{e.fee_pct != null ? ` (${e.fee_pct} %)` : ""} · Stripe {fmtMoney(e.stripe_fee, e.currency)}</p></div>
              <p className={`font-bold tabular-nums shrink-0 ${e.net < 0 ? "text-destructive" : ""}`}>{fmtMoney(e.net, e.currency)}</p>
              {e.user_id === "platform" && ["marketplace", "live_ticket", "platform_sale"].includes(e.source) && e.ref?.order_id && e.net > 0 && <Button size="sm" variant="outline" className="rounded-full" onClick={() => refund(e.ref.order_id)} disabled={busy === `refund-${e.ref.order_id}`} data-testid={`refund-btn-${e.id}`}>{busy === `refund-${e.ref.order_id}` ? <Loader2 className="w-3 h-3 animate-spin" /> : __t("Reembolsar")}</Button>}
            </div>))}</div>
        </section>
        <div style={{ height: "var(--content-bottom)" }} />
      </div>
    </div>
  );
}
