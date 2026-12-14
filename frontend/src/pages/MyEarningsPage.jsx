import React, { useEffect, useRef, useState } from "react";
import axios from "axios";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Landmark, Loader2, AlertTriangle, CheckCircle2, ExternalLink, Wallet, ArrowDownToLine, Clock3, Undo2, Info, Receipt, Mail, FileDown, CalendarDays, Target, Pencil, Trophy } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { fmtMoney, detailMsg } from "@/hooks/useBrunoCheckout";
import { CouponsPanel } from "@/components/money/CouponsPanel";
import { t as __t, numberLocale } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const COUNTRIES = [["US", "Estados Unidos"], ["CA", "Canadá"], ["GB", "Reino Unido"], ["ES", "España"], ["DE", "Alemania"], ["FR", "Francia"], ["IT", "Italia"], ["PT", "Portugal"], ["NL", "Países Bajos"], ["CH", "Suiza"], ["MX", "México"], ["CO", "Colombia"], ["BR", "Brasil"], ["AR", "Argentina"]];
const SOURCES = [["all", "Todo"], ["marketplace", "MALL"], ["gift", "Regalos"], ["live_ticket", "Lives privados"], ["views", "Views"]];
export const downloadReceiptPdf = async (receipt, headers) => {
  const r = await axios.get(`${API}/earnings/receipts/${receipt.id}/pdf`, { headers, responseType: "blob" });
  const url = URL.createObjectURL(new Blob([r.data], { type: "application/pdf" }));
  const a = document.createElement("a"); a.href = url; a.download = `BRUNO-${receipt.number}.pdf`; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
};

export const downloadStatementPdf = async (st, headers) => {
  const r = await axios.get(`${API}/earnings/statements/${st.id}/pdf`, { headers, responseType: "blob" });
  const url = URL.createObjectURL(new Blob([r.data], { type: "application/pdf" }));
  const a = document.createElement("a"); a.href = url; a.download = `BRUNO-resumen-${st.period}.pdf`; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
};

// Anillo de meta mensual: progreso del neto ganado este mes frente a la meta fijada por el creador.
const GoalRing = ({ goal, cur, onSave }) => {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState("");
  const [saving, setSaving] = useState(false);
  const pct = goal.pct ?? 0;
  const R = 34, C = 2 * Math.PI * R;
  const save = async () => { setSaving(true); try { await onSave(Number(val)); setEditing(false); } finally { setSaving(false); } };
  return (
    <section className="rounded-3xl border border-border/60 p-4 flex items-center gap-4" data-testid="goal-ring" data-pct={goal.pct ?? ""} data-reached={goal.reached ? "1" : "0"}>
      <div className="relative w-[88px] h-[88px] shrink-0">
        <svg viewBox="0 0 88 88" className="w-full h-full -rotate-90">
          <circle cx="44" cy="44" r={R} fill="none" stroke="currentColor" className="text-foreground/10" strokeWidth="8" />
          <circle cx="44" cy="44" r={R} fill="none" stroke="currentColor" className={goal.reached ? "text-emerald-500" : "text-primary"} strokeWidth="8" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C - (C * (goal.goal_minor ? pct : 0)) / 100} style={{ transition: "stroke-dashoffset .8s ease" }} />
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center">{goal.goal_minor ? <span className="text-sm font-bold tabular-nums" data-testid="goal-pct">{pct}%</span> : <Target className="w-5 h-5 text-muted-foreground" />}</div>
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] uppercase tracking-wider text-muted-foreground flex items-center gap-1">{goal.reached ? <Trophy className="w-3 h-3 text-emerald-500" /> : <Target className="w-3 h-3" />} {__t("Meta del mes")}</p>
        {goal.goal_minor ? (
          <>
            <p className="text-lg font-bold tabular-nums" data-testid="goal-earned">{fmtMoney(goal.earned, cur)} <span className="text-xs font-normal text-muted-foreground">/ {fmtMoney(goal.goal, cur)}</span></p>
            <p className="text-[11px] text-muted-foreground">{goal.reached ? __t("¡Meta alcanzada! Sigue así.") : `${__t("Te faltan")} ${fmtMoney(goal.remaining, cur)} · ${goal.operations} ${__t("operaciones este mes")}`}</p>
          </>
        ) : <p className="text-sm text-muted-foreground">{__t("Fija una meta mensual y mira cómo se llena el anillo con cada venta, regalo o view.")} <span className="tabular-nums">({__t("este mes")}: {fmtMoney(goal.earned, cur)})</span></p>}
        {editing ? (
          <div className="flex gap-2 mt-2"><Input type="number" min={0} step="1" value={val} onChange={(e) => setVal(e.target.value)} placeholder="100" className="h-9 rounded-xl w-28" data-testid="goal-input" /><Button size="sm" className="rounded-full h-9" onClick={save} disabled={saving || val === ""} data-testid="goal-save-btn">{saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : __t("Guardar")}</Button><Button size="sm" variant="ghost" className="rounded-full h-9" onClick={() => setEditing(false)}>{__t("Cancelar")}</Button></div>
        ) : <button onClick={() => { setVal(goal.goal_minor ? String(goal.goal_minor / 100) : ""); setEditing(true); }} className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-primary" data-testid="goal-edit-btn"><Pencil className="w-3 h-3" /> {goal.goal_minor ? __t("Cambiar meta") : __t("Fijar meta")}</button>}
      </div>
    </section>
  );
};

const SRC_LABEL = { marketplace: "Ventas MALL", gift: "Regalos en vivo", live_ticket: "Entradas a lives privados", views: __t("Views de video") };

const StatementCard = ({ st, open, onToggle, onPdf, busy }) => (
  <div className="rounded-2xl border border-border/60 p-3 text-sm" data-testid={`statement-${st.id}`} data-period={st.period}>
    <div className="flex items-center gap-2">
      <button onClick={onToggle} className="flex items-center gap-2 text-left min-w-0 flex-1" data-testid={`statement-toggle-${st.id}`}>
        <CalendarDays className="w-4 h-4 text-primary shrink-0" /><span className="font-semibold capitalize truncate">{st.period_label}</span>
        <span className="ml-auto font-bold tabular-nums shrink-0">{fmtMoney(st.earned_net, st.currency)}</span>
      </button>
      <Button size="sm" variant="outline" className="rounded-full h-8 px-2.5 shrink-0" onClick={onPdf} disabled={busy} data-testid={`statement-pdf-${st.id}`} title="PDF">{busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <><FileDown className="w-3.5 h-3.5 mr-1" /> PDF</>}</Button>
    </div>
    <p className="text-[11px] text-muted-foreground mt-0.5">{st.sent_at ? `${__t("Enviado por correo a")} ${st.email_to}` : st.send_error ? `${__t("Correo no enviado")}: ${st.send_error}` : __t("Pendiente de envío")}</p>
    {open && (
      <div className="mt-2 space-y-1 text-xs" data-testid={`statement-detail-${st.id}`}>
        {Object.entries(st.by_source).filter(([, v]) => v.count).map(([k, v]) => <div key={k} className="flex justify-between gap-3"><span className="text-muted-foreground">{__t(SRC_LABEL[k] || k)} · {v.count}</span><span className="tabular-nums">{__t("bruto")} {fmtMoney(v.gross, st.currency)} · {__t("neto")} <b>{fmtMoney(v.net, st.currency)}</b></span></div>)}
        {st.refunds.count > 0 && <div className="flex justify-between gap-3 text-destructive"><span>{__t("Reembolsos y contracargos")} · {st.refunds.count}</span><span className="tabular-nums">{fmtMoney(st.refunds.net, st.currency)}</span></div>}
        <div className="flex justify-between gap-3 pt-1 border-t border-border/40"><span className="text-muted-foreground">{__t("Retiros del mes")} · {st.withdrawals.length}</span><span className="tabular-nums">{fmtMoney(st.withdrawals_total, st.currency)}</span></div>
        <div className="flex justify-between gap-3"><span className="text-muted-foreground">{__t("Disponible al cierre")}</span><span className="tabular-nums font-semibold">{fmtMoney(st.closing.available, st.currency)}</span></div>
        <div className="flex justify-between gap-3"><span className="text-muted-foreground">{__t("Retirado hasta la fecha")}</span><span className="tabular-nums">{fmtMoney(st.closing.withdrawn_total, st.currency)}</span></div>
      </div>
    )}
  </div>
);

const STATUS = { pending: ["En espera", "text-amber-600 bg-amber-500/10"], available: ["Disponible", "text-emerald-700 bg-emerald-500/10"], withdrawn: ["Retirado", "text-muted-foreground bg-foreground/[0.06]"] };

const Stat = ({ label, value, hint, testId, tone = "", icon: Icon }) => (
  <div className={`rounded-2xl border border-border/60 p-3.5 ${tone}`} data-testid={testId}>
    <p className="text-[11px] uppercase tracking-wider text-muted-foreground flex items-center gap-1">{Icon && <Icon className="w-3 h-3" />}{label}</p>
    <p className="text-lg font-bold mt-1 tabular-nums">{value}</p>
    {hint && <p className="text-[10px] text-muted-foreground mt-0.5 leading-tight">{hint}</p>}
  </div>
);

const Row = ({ r }) => {
  const [lbl, cls] = STATUS[r.status] || [r.status, ""];
  const neg = r.net < 0;
  return (
    <div className="rounded-2xl border border-border/60 p-3 text-sm flex items-center gap-3" data-testid={`ledger-row-${r.id}`} data-status={r.status} data-source={r.source}>
      <div className={`w-9 h-9 rounded-xl grid place-items-center shrink-0 ${neg ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"}`}>{neg ? <Undo2 className="w-4 h-4" /> : r.status === "withdrawn" ? <ArrowDownToLine className="w-4 h-4" /> : r.status === "pending" ? <Clock3 className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}</div>
      <div className="min-w-0 flex-1">
        <p className="font-medium truncate">{r.name || r.source_label}</p>
        <p className="text-[11px] text-muted-foreground">{r.source_label} · {new Date(r.date).toLocaleString(numberLocale())}</p>
        {r.gross > 0 && <p className="text-[11px] text-muted-foreground">Bruto {fmtMoney(r.gross, r.currency)}{r.bruno_fee ? ` · BRUNO ${fmtMoney(r.bruno_fee, r.currency)}${r.fee_pct != null ? ` (${r.fee_pct} %)` : ""}` : ""}{r.stripe_fee ? ` · Stripe ${fmtMoney(r.stripe_fee, r.currency)}` : ""}</p>}
      </div>
      <div className="text-right shrink-0">
        <p className={`font-bold tabular-nums ${neg ? "text-destructive" : ""}`}>{neg ? "−" : "+"}{fmtMoney(Math.abs(r.net), r.currency)}</p>
        <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${cls}`}>{lbl}</span>
        {r.receipt_number && <p className="text-[9px] text-muted-foreground mt-0.5" data-testid={`row-receipt-${r.id}`}>{r.receipt_number}</p>}
      </div>
    </div>
  );
};

// "Mis ingresos": libro contable inmutable (en espera → disponible → retirado), cuenta de cobros Stripe y retiro.
export default function MyEarningsPage() {
  const { token } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [sum, setSum] = useState(null);
  const [rows, setRows] = useState([]);
  const [source, setSource] = useState("all");
  const [country, setCountry] = useState("US");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState("");
  const [openReceipt, setOpenReceipt] = useState(null);
  const [statements, setStatements] = useState([]);
  const [openStatement, setOpenStatement] = useState(null);
  const reqSeq = useRef(0);
  const headers = { Authorization: `Bearer ${token}` };

  const load = () => axios.get(`${API}/earnings/summary`, { headers }).then((r) => setSum({ fees: {}, by_source: {}, withdrawals: [], ...(r.data || {}), fees: { ...(r.data?.fees || {}) }, by_source: { ...(r.data?.by_source || {}) }, withdrawals: Array.isArray(r.data?.withdrawals) ? r.data.withdrawals : [] })).catch(() => brunoToast.error(__t("No se pudieron cargar tus ingresos")));
  // Solo la última petición de historial puede pintar filas (evita que una respuesta tardía de "Todo" pise el filtro activo).
  const loadRows = (s) => { const seq = ++reqSeq.current; return axios.get(`${API}/earnings/history`, { headers, params: { source: s, limit: 100 } }).then((r) => { if (seq === reqSeq.current) setRows(Array.isArray(r.data?.rows) ? r.data.rows : []); }).catch(() => {}); };
  useEffect(() => { if (token) { load(); axios.get(`${API}/earnings/statements`, { headers }).then((r) => setStatements(Array.isArray(r.data) ? r.data : (r.data?.items || []))).catch(() => {}); } /* eslint-disable-next-line */ }, [token]);
  useEffect(() => { if (token) loadRows(source); /* eslint-disable-next-line */ }, [token, source]);
  useEffect(() => {
    const c = params.get("connect");
    if (!c) return;
    if (c === "return") brunoToast.success(__t("Datos enviados a Stripe"), { description: __t("Comprobamos tu cuenta automáticamente; si falta algo te lo indicamos aquí.") });
    if (c === "refresh") brunoToast.info(__t("El enlace de Stripe caducó. Pulsa «Conectar cuenta» o «Completar datos» para abrir uno nuevo."));
    window.history.replaceState(null, "", window.location.pathname);  // una sola vez: recargar no repite el aviso
    /* eslint-disable-next-line */ }, []);

  // Mensaje humano: JSON del servidor (ya en el idioma del usuario) o, si la respuesta no es nuestra (CDN/HTML/red), el aviso claro con reintento.
  const connectErrorMsg = (e) => { const d = e?.response?.data?.detail; const m = d && typeof d === "object" && typeof d.message === "string" ? d.message : null; return m || __t("No pudimos abrir la conexión con Stripe. Inténtalo de nuevo en unos minutos."); };
  const onboard = async () => {
    setBusy("onboard");
    try {
      const r = await axios.post(`${API}/earnings/connect/onboard`, { country, origin_url: window.location.origin }, { headers, timeout: 45000 });
      if (!r.data?.url || !/^https:\/\//.test(r.data.url)) throw new Error("no_url");
      window.location.href = r.data.url;
    } catch (e) {
      brunoToast.error(connectErrorMsg(e), { description: e?.response?.status === 409 ? undefined : __t("Tus ingresos siguen guardados «en espera»."), action: { label: __t("Reintentar"), onClick: () => onboard() } });
      setBusy("");
    }
  };
  const pdf = async (rc) => { setBusy(`pdf-${rc.id}`); try { await downloadReceiptPdf(rc, headers); } catch (e) { brunoToast.error(__t("No se pudo descargar el PDF")); } finally { setBusy(""); } };
  const stPdf = async (st) => { setBusy(`stpdf-${st.id}`); try { await downloadStatementPdf(st, headers); } catch (e) { brunoToast.error(__t("No se pudo descargar el PDF")); } finally { setBusy(""); } };
  const saveGoal = async (goal) => { try { const r = await axios.put(`${API}/earnings/goal`, { goal }, { headers }); setSum((s) => ({ ...s, goal: r.data })); brunoToast.success(goal > 0 ? `${__t("Meta del mes")}: ${fmtMoney(r.data.goal, sum.currency)}` : __t("Meta eliminada")); } catch (e) { brunoToast.error(detailMsg(e) || __t("No se pudo guardar la meta")); } };
  const dashboard = async () => { try { const r = await axios.post(`${API}/earnings/connect/dashboard`, {}, { headers }); window.open(r.data.url, "_blank"); } catch (e) { brunoToast.error(detailMsg(e) || __t("No disponible")); } };
  const withdraw = async () => {
    setBusy("withdraw");
    try {
      const r = await axios.post(`${API}/earnings/withdraw`, amount ? { amount: Number(amount) } : {}, { headers });
      brunoToast.success(__t("Retiro enviado"), { description: `${fmtMoney(r.data.transferred, sum.currency)} transferidos a tu cuenta Stripe (fee ${fmtMoney(r.data.fee, sum.currency)}).${r.data.receipt?.sent_at ? ` Recibo ${r.data.receipt.number} enviado a ${r.data.receipt.email_to}.` : ""}` });
      setAmount(""); load(); loadRows(source);
    } catch (e) { brunoToast.error(detailMsg(e) || __t("No se pudo retirar")); }
    finally { setBusy(""); }
  };

  if (!sum) return <div className="min-h-screen grid place-items-center"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
  const acct = sum.account || {};
  const cur = sum.currency;

  return (
    <div className="min-h-screen bg-background" data-testid="earnings-page">
      <header className="sticky top-0 z-20 bg-background/80 backdrop-blur-xl border-b border-border/60" style={{ paddingTop: "var(--safe-top)" }}>
        <div className="h-14 px-3 flex items-center gap-2"><Button variant="ghost" size="icon" onClick={() => navigate(-1)} data-testid="earnings-back"><ArrowLeft className="w-5 h-5" /></Button><h1 className="text-base font-bold">{__t("Mis ingresos")}</h1><Link to="/octo" className="ml-2 text-xs font-semibold text-primary" data-testid="earnings-octo-link">{__t("Billetera Octo")} →</Link>{sum.mode === "test" && <span className="ml-auto text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 font-bold uppercase" data-testid="earnings-test-badge">{__t("Modo prueba")}</span>}</div>
      </header>
      <div className="max-w-3xl mx-auto px-4 pt-4 space-y-5">
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Stat label={__t("Ganado")} value={fmtMoney(sum.earned, cur)} hint={sum.reversed ? `${__t("Reembolsos")}: ${fmtMoney(sum.reversed, cur)}` : __t("Total histórico neto")} testId="stat-earned" />
          <Stat label={__t("En espera")} value={fmtMoney(sum.on_hold, cur)} hint={acct.ready ? (sum.release_days ? `${__t("Disponible a los")} ${sum.release_days} ${__t("días")}` : __t("Se libera al confirmarse el pago")) : __t("Conecta tu cuenta para liberarlo")} testId="stat-on-hold" icon={Clock3} />
          <Stat label={__t("Disponible")} value={fmtMoney(sum.available, cur)} hint={`${__t("Retiro mínimo")} ${fmtMoney(sum.min_withdrawal, cur)} · fee ${fmtMoney(sum.withdrawal_fee, cur)}`} testId="stat-available" tone="bg-emerald-500/5 border-emerald-500/30" icon={Wallet} />
          <Stat label={__t("Retirado")} value={fmtMoney(sum.withdrawn, cur)} hint={__t("Transferido a tu cuenta Stripe")} testId="stat-withdrawn" icon={ArrowDownToLine} />
        </section>

        {sum.goal && <GoalRing goal={sum.goal} cur={cur} onSave={saveGoal} />}

        {params.get("activate") === "octo" && !acct.ready && <div className="rounded-2xl bg-[#FF7000]/10 border border-[#FF7000]/30 p-3 text-xs" data-testid="earnings-octo-activate"><b className="block text-sm">{__t("Activa tus Octo")}</b>{__t("Confirma tu cuenta bancaria aquí abajo, una sola vez. Activa tus Octo y metas diarias, los regalos de tus lives, las ventas y tiendas del B-Mall (confirmadas al instante), el cobro de entradas y los retiros.")}<span className="block mt-1.5 opacity-80" data-testid="earnings-privacy-note">🔒 {__t("Tus datos (nombre, dirección y banco) los guarda el procesador de pagos, cifrados. BRUNO no los ve ni los muestra a nadie: solo sabe que tu cuenta está verificada y quién es el responsable si la ley lo exige.")}</span></div>}
        <section className="rounded-3xl border border-border/60 p-4 space-y-3" data-testid="earnings-account" data-connected={acct.connected ? "1" : "0"} data-ready={acct.ready ? "1" : "0"}>
          <div className="flex items-center gap-3"><div className={`w-11 h-11 rounded-2xl grid place-items-center ${acct.ready ? "bg-emerald-500/15 text-emerald-600" : "bg-amber-500/15 text-amber-600"}`}><Landmark className="w-5 h-5" /></div>
            <div className="min-w-0 flex-1"><p className="font-semibold text-sm">{__t("Cuenta de cobros (Stripe)")}</p>
              <p className="text-xs text-muted-foreground" data-testid="earnings-account-status">{acct.ready ? `${__t("Activa")} · ${acct.country} · ${(acct.currency || "").toUpperCase()}` : acct.connected ? __t("Alta incompleta: Stripe necesita más datos antes de poder pagarte.") : __t("Sin conectar. Tus ingresos se acumulan «en espera» hasta que la actives.")}</p></div></div>
          {!acct.connected && (
            <div className="flex gap-2 items-center">
              <select value={country} onChange={(e) => setCountry(e.target.value)} className="h-10 rounded-xl border bg-background px-3 text-sm flex-1" data-testid="earnings-country-select">{COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select>
              <Button className="rounded-full" onClick={onboard} disabled={busy === "onboard"} data-testid="earnings-connect-btn">{busy === "onboard" ? <Loader2 className="w-4 h-4 animate-spin" /> : __t("Conectar cuenta")}</Button>
            </div>
          )}
          {acct.connected && (acct.requirements_due || []).length > 0 && <div className="flex items-start gap-2 text-xs text-amber-700 bg-amber-500/10 rounded-xl p-2.5" data-testid="earnings-requirements"><AlertTriangle className="w-4 h-4 shrink-0" /><span>{__t("Stripe pide")}: {acct.requirements_due.join(", ")}</span></div>}
          {acct.connected && <div className="flex gap-2 flex-wrap">{!acct.ready && <Button variant="outline" size="sm" className="rounded-full" onClick={onboard} data-testid="earnings-continue-onboarding">{__t("Completar datos")}</Button>}<Button variant="ghost" size="sm" className="rounded-full" onClick={dashboard} data-testid="earnings-stripe-dashboard"><ExternalLink className="w-4 h-4 mr-1" /> {__t("Identidad y banco (Stripe)")}</Button></div>}
          <p className="text-[11px] text-muted-foreground flex gap-1.5"><Info className="w-3.5 h-3.5 shrink-0 mt-0.5" /><span>{__t("BRUNO nunca guarda tus datos bancarios: Stripe verifica tu identidad y custodia tu cuenta. La transferencia real ocurre cuando retiras.")}</span></p>
        </section>

        {acct.ready && (
          <section className="rounded-3xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-2" data-testid="withdraw-box">
            <p className="font-semibold text-sm">{__t("Retirar saldo disponible")}</p>
            <div className="flex gap-2 items-center">
              <Input type="number" min={sum.min_withdrawal} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={`${__t("Todo")} (${fmtMoney(sum.available, cur)})`} className="h-10 rounded-xl" data-testid="withdraw-amount" />
              <Button className="rounded-full" onClick={withdraw} disabled={busy === "withdraw" || !sum.can_withdraw} data-testid="withdraw-btn">{busy === "withdraw" ? <Loader2 className="w-4 h-4 animate-spin" /> : <><ArrowDownToLine className="w-4 h-4 mr-1" /> {__t("Retirar")}</>}</Button>
            </div>
            <p className="text-[11px] text-muted-foreground">{__t("Mínimo")} {fmtMoney(sum.min_withdrawal, cur)} · {__t("fee de retiro")} {fmtMoney(sum.withdrawal_fee, cur)} · {__t("recibes el importe menos el fee en tu cuenta Stripe; Stripe lo envía a tu banco.")}</p>
          </section>
        )}

        <section className="rounded-3xl border border-border/60 p-4" data-testid="earnings-fees">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">{__t("Cómo se reparte")}</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-sm">
            {[[__t("MALL"), `${100 - (sum.fees?.marketplace_pct ?? 0)} %`, sum.by_source?.marketplace], [__t("Regalos"), `${100 - (sum.fees?.gift_pct ?? 0)} %`, sum.by_source?.gift], [__t("Live privado"), `${100 - (sum.fees?.live_ticket_pct ?? 0)} %`, sum.by_source?.live_ticket], [__t("Views"), "Octo Bronce por cada view válida", sum.by_source?.views]].map(([l, v, s]) => (
              <div key={l}><p className="text-[11px] text-muted-foreground">{l} · {__t("recibes")} {v}</p><p className="tabular-nums font-semibold">{s ? fmtMoney(s.net, cur) : "—"}</p></div>
            ))}
          </div>
          <p className="text-[11px] text-muted-foreground mt-2">{sum.fees.stripe_fee_paid_by === "seller" ? __t("La tarifa de procesamiento de Stripe se descuenta de tu parte.") : __t("BRUNO absorbe la tarifa de procesamiento de Stripe.")} Lo ya ganado por views sigue aquí como Octo Oro; las views nuevas acreditan Octo Bronce en tu <Link to="/octo" className="underline">{__t("Billetera Octo")}</Link>.</p>
        </section>

        <section data-testid="earnings-rows">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar mb-2">{SOURCES.map(([k, l]) => <button key={k} onClick={() => setSource(k)} className={`h-8 px-3 rounded-full text-xs font-semibold shrink-0 ${source === k ? "bg-primary text-primary-foreground" : "bg-foreground/[0.06]"}`} data-testid={`source-filter-${k}`}>{__t(l)}</button>)}</div>
          {rows.length === 0 && <p className="text-sm text-muted-foreground" data-testid="earnings-empty">{__t("Aún no tienes ingresos aquí. Cuando vendas, recibas regalos, cobres entradas o tus videos generen views aparecerán en esta lista.")}</p>}
          <div className="space-y-2">{rows.map((r) => <Row key={r.id} r={r} />)}</div>
        </section>

        {sum.withdrawals?.length > 0 && <section data-testid="earnings-withdrawals"><h2 className="text-sm font-bold mb-2">{__t("Retiros y recibos")}</h2>{sum.withdrawals.map((w) => { const rc = (sum.receipts || []).find((x) => x.withdrawal_id === w.id); return (
          <div key={w.id} className="rounded-2xl border border-border/60 p-3 text-sm space-y-1.5" data-testid={`withdrawal-${w.id}`} data-receipt={rc ? rc.number : ""}>
            <div className="flex items-center justify-between gap-2"><span className="flex items-center gap-2 min-w-0">{w.status === "transferred" ? <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" /> : w.status === "failed" ? <AlertTriangle className="w-4 h-4 text-destructive shrink-0" /> : <Loader2 className="w-4 h-4 text-muted-foreground shrink-0" />}<span className="truncate">{new Date(w.created_at).toLocaleString(numberLocale())} · {w.status === "transferred" ? __t("transferido") : w.status === "failed" ? __t("fallido (sin recibo)") : w.status}{w.error ? ` · ${w.error}` : ""}</span></span><span className="font-semibold tabular-nums shrink-0">{fmtMoney(w.transferred, cur)} <span className="text-[10px] text-muted-foreground">(fee {fmtMoney(w.fee, cur)})</span></span></div>
            {rc && <button onClick={() => setOpenReceipt(openReceipt === rc.id ? null : rc.id)} className="w-full flex items-center gap-2 text-[11px] text-muted-foreground rounded-xl bg-foreground/[0.04] px-2.5 py-1.5" data-testid={`receipt-toggle-${rc.id}`}><Receipt className="w-3.5 h-3.5 shrink-0" /><span className="font-semibold">{rc.number}</span><span className="truncate">· {rc.sent_at ? `${__t("enviado a")} ${rc.email_to}` : rc.send_error ? `${__t("correo no enviado")}: ${rc.send_error}` : __t("pendiente de envío")}</span>{rc.resend_count > 0 && <span className="ml-auto shrink-0 flex items-center gap-1"><Mail className="w-3 h-3" /> ×{rc.resend_count + 1}</span>}</button>}
            {rc && openReceipt === rc.id && (
              <div className="rounded-xl border border-border/60 p-3 text-xs space-y-1" data-testid={`receipt-detail-${rc.id}`}>
                {[[__t("Retiro solicitado"), fmtMoney(rc.amount, cur)], [__t("Fee de retiro"), `−${fmtMoney(rc.fee, cur)}`], [__t("Transferido a tu cuenta"), fmtMoney(rc.transferred, cur)], [__t("Total retirado hasta la fecha"), fmtMoney(rc.cumulative_withdrawn, cur)], [__t("Fecha y hora"), new Date(rc.transferred_at).toLocaleString(numberLocale())], [__t("Id de transferencia Stripe"), rc.transfer_id]].map(([l, v]) => <div key={l} className={`flex gap-3 ${l.includes("Stripe") ? "flex-col gap-0" : "justify-between"}`}><span className="text-muted-foreground">{l}</span><span className={`font-semibold tabular-nums ${l.includes("Stripe") ? "font-mono text-[10px] break-all" : "text-right"}`}>{v}</span></div>)}
                <div className="flex justify-end pt-1"><Button size="sm" variant="outline" className="rounded-full h-8" onClick={() => pdf(rc)} disabled={busy === `pdf-${rc.id}`} data-testid={`receipt-pdf-${rc.id}`}>{busy === `pdf-${rc.id}` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <><FileDown className="w-3.5 h-3.5 mr-1" /> {__t("Descargar PDF")}</>}</Button></div>
                <p className="text-muted-foreground pt-1">{__t("Ingresos incluidos")}: {rc.entries.length}</p>
                {rc.entries.slice(0, 8).map((e) => <div key={e.id} className="flex justify-between gap-3 text-[11px]"><span className="truncate">{e.name || e.source}</span><span className="tabular-nums shrink-0">{fmtMoney(e.net_minor / 100, cur)}</span></div>)}
                {rc.entries.length > 8 && <p className="text-[10px] text-muted-foreground">… {__t("y")} {rc.entries.length - 8} {__t("más")}</p>}
              </div>
            )}
          </div>); })}</section>}
        {statements.length > 0 && <section data-testid="earnings-statements"><h2 className="text-sm font-bold mb-2">{__t("Resúmenes mensuales")}</h2><div className="space-y-2">{statements.map((st) => <StatementCard key={st.id} st={st} open={openStatement === st.id} onToggle={() => setOpenStatement(openStatement === st.id ? null : st.id)} onPdf={() => stPdf(st)} busy={busy === `stpdf-${st.id}`} />)}</div></section>}
        <CouponsPanel token={token} />
        <div style={{ height: "var(--content-bottom)" }} />
      </div>
    </div>
  );
}
