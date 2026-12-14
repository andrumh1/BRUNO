import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import QRCode from "qrcode";
import { Check, Copy, HandCoins, Inbox, Loader2, QrCode, Send, Share2, X } from "lucide-react";
import { t as __t, numberLocale } from "@/contexts/LanguageContext";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { Input } from "@/components/ui/input";
import HandleInput from "@/components/auth/HandleInput";
import { detailMsg } from "@/hooks/useBrunoCheckout";
import { fmtOcto, usdOfA } from "@/components/octo/octoFormat";
import OctoCard3D from "./OctoCard3D";
import { API, CARD_THEME, CURS, amountText, headersOf, payLink } from "./bankUtils";

const STATUS = { pending: ["Pendiente", "bg-amber-500/15 text-amber-700 dark:text-amber-300"], paying: ["Pagando", "bg-sky-500/15 text-sky-700"], accepted: ["Pagada", "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"],
  declined: ["Rechazada", "bg-rose-500/15 text-rose-700"], cancelled: ["Cancelada", "bg-muted text-muted-foreground"], expired: ["Vencida", "bg-muted text-muted-foreground"] };

/** Animación de pago: la tarjeta se desliza y aparece el ✓ (se usa al transferir y al pagar solicitudes). */
export function PayFx({ cur, username, balance, label, onDone }) {
  useEffect(() => { const id = setTimeout(onDone, 1900); return () => clearTimeout(id); }, [onDone]);
  return createPortal(
    <div className="ob-payfx" onClick={onDone} data-testid="octo-payfx">
      <OctoCard3D cur={cur} username={username} balance={balance} size="md" interactive={false} flippable={false} />
      <div className="ob-payfx-ok"><i><Check className="w-9 h-9" /></i><span>{label}</span></div>
    </div>, document.body);
}

export function CardPicker({ value, onChange, balances, username, testPrefix = "octo-card-pick" }) {
  return (
    <div className="grid grid-cols-3 gap-2 [&>*]:min-w-0" role="radiogroup" aria-label={__t("Elige la tarjeta Octo")}>
      {CURS.map((c) => (
        <OctoCard3D key={c} cur={c} size="mini" username={username} balance={balances?.[c]} active={value === c} onClick={() => onChange(c)} testId={`${testPrefix}-${c}`} />
      ))}
    </div>
  );
}

function ReceivePanel({ username, balances }) {
  const [cur, setCur] = useState("A");
  const [amount, setAmount] = useState("");
  const [img, setImg] = useState("");
  const link = payLink(username, cur, amount ? (cur === "A" ? Number(amount).toFixed(2) : parseInt(amount, 10)) : null);
  useEffect(() => { QRCode.toDataURL(link, { margin: 1, width: 320, color: { dark: "#24170d", light: "#ffffff" } }).then(setImg).catch(() => setImg("")); }, [link]);
  const share = async () => { try { if (navigator.share) await navigator.share({ title: __t("Págame con Octo"), text: __t("Envíame {x} en BRUNO", { x: CARD_THEME[cur].name }), url: link }); else { await navigator.clipboard.writeText(link); brunoToast.success(__t("Enlace copiado")); } } catch { /* cancelado */ } };
  return (
    <section className="rounded-3xl border bg-card p-4 sm:p-5 space-y-3" data-testid="octo-receive">
      <p className="font-bold flex items-center gap-2"><QrCode className="w-4 h-4 text-primary" /> {__t("Recibir con QR")}</p>
      <p className="text-xs text-muted-foreground">{__t("Muestra este código o comparte el enlace: la otra persona abre «Transferir» con tus datos ya puestos y confirma ella misma.")}</p>
      <CardPicker value={cur} onChange={setCur} balances={balances} username={username} testPrefix="octo-receive-cur" />
      <Input type="number" min="0" step={cur === "A" ? "0.01" : "1"} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={cur === "A" ? __t("Monto en USD (opcional)") : __t("Cantidad (opcional)")} data-testid="octo-receive-amount" />
      <div className="flex flex-col sm:flex-row items-center gap-4">
        <div className="w-48 h-48 rounded-2xl bg-white p-2 shadow-inner border shrink-0 grid place-items-center">{img ? <img src={img} alt={__t("Código QR para pagarte")} className="w-full h-full" data-testid="octo-receive-qr" /> : <Loader2 className="w-6 h-6 animate-spin" />}</div>
        <div className="flex-1 min-w-0 w-full space-y-2">
          <p className="text-[11px] break-all rounded-xl bg-muted px-3 py-2">{link}</p>
          <div className="flex gap-2">
            <button onClick={() => { navigator.clipboard?.writeText(link); brunoToast.success(__t("Enlace copiado")); }} className="flex-1 h-10 rounded-full border text-sm font-semibold flex items-center justify-center gap-1.5"><Copy className="w-4 h-4" /> {__t("Copiar")}</button>
            <button onClick={share} className="flex-1 h-10 rounded-full bg-[#FF7000] text-white text-sm font-bold flex items-center justify-center gap-1.5"><Share2 className="w-4 h-4" /> {__t("Compartir")}</button>
          </div>
        </div>
      </div>
    </section>
  );
}

function RequestItem({ r, onPay, onDecline, onCancel, busy }) {
  const [st, cls] = STATUS[r.status] || [r.status, "bg-muted"];
  const th = CARD_THEME[r.currency];
  return (
    <li className="flex items-center gap-3 px-3 py-3" data-testid={`octo-req-${r.id}`}>
      <span className="w-12 h-8 rounded-md shadow shrink-0" style={{ background: th.bg }} title={__t(th.name)} />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold truncate">{r.incoming ? <>@{r.requester} {__t("te pide")}</> : <>{__t("Pediste a")} @{r.payer}</>}</p>
        <p className="text-[11px] text-muted-foreground truncate">{amountText(r.amount, r.currency)}{r.note ? ` · ${r.note}` : ""} · {new Date(r.created_at).toLocaleDateString(numberLocale(), { day: "numeric", month: "short" })}</p>
      </div>
      {r.status === "pending" && r.incoming ? (
        <div className="flex gap-1.5 shrink-0">
          <button onClick={() => onDecline(r)} disabled={busy} className="w-9 h-9 rounded-full bg-muted grid place-items-center" aria-label={__t("Rechazar")} data-testid={`octo-req-decline-${r.id}`}><X className="w-4 h-4" /></button>
          <button onClick={() => onPay(r)} disabled={busy} className="h-9 px-4 rounded-full bg-[#FF7000] text-white text-xs font-bold" data-testid={`octo-req-pay-${r.id}`}>{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : __t("Pagar")}</button>
        </div>
      ) : r.status === "pending" ? (
        <button onClick={() => onCancel(r)} className="h-8 px-3 rounded-full border text-xs font-semibold shrink-0" data-testid={`octo-req-cancel-${r.id}`}>{__t("Cancelar")}</button>
      ) : <span className={`text-[10px] font-bold rounded-full px-2 py-1 shrink-0 ${cls}`}>{__t(st)}</span>}
    </li>
  );
}

export default function OctoRequests({ token, username, balances, onChanged, prefill }) {
  const H = headersOf(token);
  const [data, setData] = useState(null);
  const [from, setFrom] = useState("");
  const [cur, setCur] = useState("B");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [payBusy, setPayBusy] = useState(null);
  const [confirm, setConfirm] = useState(null); // {r} → pide contraseña para montos altos
  const [pass, setPass] = useState("");
  const [fx, setFx] = useState(null);
  const idem = useRef({});
  const load = useCallback(() => axios.get(`${API}/octo/bank/requests`, { headers: H }).then((r) => setData(r.data)).catch(() => setData({ incoming: [], outgoing: [] })), [token]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (prefill?.from) setFrom(prefill.from); if (prefill?.cur) setCur(prefill.cur); }, [prefill]);
  const units = cur === "A" ? Math.round(parseFloat(amount || "0") * 100) : parseInt(amount || "0", 10);
  const ask = async () => {
    if (sending) return; setSending(true);
    try {
      await axios.post(`${API}/octo/bank/requests`, { from_username: from.replace(/^@/, ""), currency: cur, amount: units, note: note || null }, { headers: H });
      brunoToast.success(__t("Solicitud enviada a @{u}", { u: from.replace(/^@/, "") }), { description: __t("Le llegó una notificación para pagarte.") });
      setFrom(""); setAmount(""); setNote(""); load();
    } catch (e) { brunoToast.error(detailMsg(e) || __t("No se pudo enviar la solicitud")); }
    finally { setSending(false); }
  };
  const pay = async (r, password) => {
    setPayBusy(r.id);
    idem.current[r.id] = idem.current[r.id] || crypto.randomUUID();
    try {
      await axios.post(`${API}/octo/bank/requests/${r.id}/accept`, { idem: idem.current[r.id], password: password || undefined }, { headers: H });
      setConfirm(null); setPass("");
      setFx({ cur: r.currency, label: `${__t("Pagaste")} ${amountText(r.amount, r.currency)} ${__t("a")} @${r.requester}` });
      load(); onChanged?.();
    } catch (e) {
      const code = e?.response?.data?.detail?.code;
      if (code === "octo_confirm_required" || code === "octo_confirm_wrong") { setConfirm(r); if (code === "octo_confirm_wrong") brunoToast.error(__t("Contraseña incorrecta")); }
      else brunoToast.error(detailMsg(e) || __t("No se pudo pagar"));
    } finally { setPayBusy(null); }
  };
  const decline = async (r) => { try { await axios.post(`${API}/octo/bank/requests/${r.id}/decline`, {}, { headers: H }); load(); } catch (e) { brunoToast.error(detailMsg(e) || "Error"); } };
  const cancel = async (r) => { try { await axios.post(`${API}/octo/bank/requests/${r.id}/cancel`, {}, { headers: H }); load(); } catch (e) { brunoToast.error(detailMsg(e) || "Error"); } };
  const inc = data?.incoming || []; const out = data?.outgoing || [];
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start [&>*]:min-w-0" data-testid="octo-requests">
      <div className="space-y-4">
        <section className="rounded-3xl border bg-card p-4 sm:p-5 space-y-3" data-testid="octo-request-form">
          <p className="font-bold flex items-center gap-2"><HandCoins className="w-4 h-4 text-primary" /> {__t("Pedir Octo")}</p>
          <p className="text-xs text-muted-foreground">{__t("La otra persona recibe tu solicitud y decide si paga. No se mueve nada hasta que ella confirme.")}</p>
          <HandleInput value={from} onChange={setFrom} placeholder="usuario" data-testid="octo-request-from" />
          <CardPicker value={cur} onChange={setCur} balances={balances} username={username} testPrefix="octo-request-cur" />
          <Input type="number" min="0" step={cur === "A" ? "0.01" : "1"} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={cur === "A" ? __t("Monto en USD") : __t("Cantidad")} data-testid="octo-request-amount" />
          <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={140} placeholder={__t("¿Para qué es? (opcional)")} data-testid="octo-request-note" />
          <button onClick={ask} disabled={sending || !from.replace(/^@/, "").trim() || units <= 0} className="w-full h-11 rounded-full bg-[#FF7000] text-white font-bold disabled:opacity-50 flex items-center justify-center gap-2" data-testid="octo-request-send">
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Send className="w-4 h-4" /> {__t("Enviar solicitud")}{units > 0 ? ` · ${cur === "A" ? usdOfA(units) : fmtOcto(units, cur)}` : ""}</>}
          </button>
        </section>
        <ReceivePanel username={username} balances={balances} />
      </div>
      <div className="space-y-4">
        <section className="rounded-3xl border bg-card overflow-hidden" data-testid="octo-req-incoming">
          <p className="font-bold px-4 pt-4 pb-2 flex items-center gap-2"><Inbox className="w-4 h-4 text-primary" /> {__t("Te piden")} {data?.pending_incoming > 0 && <span className="ml-1 text-[11px] rounded-full bg-[#FF7000] text-white px-2 py-0.5">{data.pending_incoming}</span>}</p>
          {!data ? <div className="grid place-items-center py-8"><Loader2 className="w-5 h-5 animate-spin" /></div> : inc.length === 0 ? <p className="text-xs text-muted-foreground px-4 pb-5">{__t("Nadie te ha pedido Octo.")}</p>
            : <ul className="divide-y">{inc.map((r) => <RequestItem key={r.id} r={r} onPay={(x) => pay(x)} onDecline={decline} onCancel={cancel} busy={payBusy === r.id} />)}</ul>}
        </section>
        <section className="rounded-3xl border bg-card overflow-hidden" data-testid="octo-req-outgoing">
          <p className="font-bold px-4 pt-4 pb-2 flex items-center gap-2"><Send className="w-4 h-4 text-primary" /> {__t("Tus solicitudes")}</p>
          {!data ? null : out.length === 0 ? <p className="text-xs text-muted-foreground px-4 pb-5">{__t("Aún no has pedido Octo.")}</p>
            : <ul className="divide-y">{out.map((r) => <RequestItem key={r.id} r={r} onPay={pay} onDecline={decline} onCancel={cancel} />)}</ul>}
        </section>
      </div>
      {confirm && createPortal(
        <div className="fixed inset-0 z-[300] grid place-items-center p-4" onClick={() => setConfirm(null)} data-testid="octo-req-confirm">
          <div className="absolute inset-0 bg-black/50" />
          <div className="relative w-full max-w-sm bg-background rounded-3xl border p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <p className="font-bold">{__t("Confirma el pago")}</p>
            <p className="text-sm">{amountText(confirm.amount, confirm.currency)} → @{confirm.requester}</p>
            <p className="text-xs text-muted-foreground">{__t("Por seguridad, confirma con tu contraseña las transferencias altas.")}</p>
            <Input type="password" autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder={__t("Tu contraseña")} data-testid="octo-req-password" />
            <button onClick={() => pay(confirm, pass)} disabled={!pass || payBusy} className="w-full h-11 rounded-full bg-[#FF7000] text-white font-bold disabled:opacity-50">{payBusy ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : __t("Pagar")}</button>
          </div>
        </div>, document.body)}
      {fx && <PayFx cur={fx.cur} username={username} balance={balances?.[fx.cur]} label={fx.label} onDone={() => setFx(null)} />}
    </div>
  );
}
