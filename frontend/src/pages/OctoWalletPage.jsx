import React, { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowDownToLine, ArrowLeftRight, Coins, Loader2, Receipt, Sparkles, TrendingUp, Wallet, Eye, Heart, MessageCircle, Bookmark, ShoppingBag, Share2, UserPlus, Video, Check, X, Flame, Gift, Trophy, HelpCircle, FileText, Globe } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { useBrunoCheckout, detailMsg } from "@/hooks/useBrunoCheckout";
import { t as __t, numberLocale } from "@/contexts/LanguageContext";
import { OCTO_SHORT, OCTO_UNIT, octoHint, OCTO_BRAND, fmtOcto, usdOfA } from "@/components/octo/octoFormat";
import { OctoGuideSheet } from "@/components/octo/OctoGuideSheet";
import HandleInput from "@/components/auth/HandleInput";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const EVENT_ICON = { weekly_prize: Trophy, video_upload: Video, like_received: Heart, comment_received: MessageCircle, save_received: Bookmark, marketplace_purchase: ShoppingBag, marketplace_sale: ShoppingBag, product_share: Share2, referral: UserPlus, view_received: Eye, view_watched: Eye, streak: Flame };
const CUR_STYLE = { A: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30", B: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30", C: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30" };

const BalanceCard = ({ cur, data, accent }) => (
  <div className={`rounded-2xl border p-4 ${CUR_STYLE[cur]}`} data-testid={`octo-balance-${cur}`}>
    <p className="text-[11px] font-semibold uppercase tracking-wide opacity-80">{data?.name || OCTO_SHORT[cur]}</p>
    <p className="text-2xl font-black tabular-nums mt-1" data-testid={`octo-amount-${cur}`}>{fmtOcto(data?.amount, cur)}</p>
    {cur === "A" && <p className="text-xs font-medium" data-testid="octo-usd-A">≈ {usdOfA(data?.amount)}</p>}
    {cur === "A" && data && (data.pending > 0 || data.earned_available !== data.amount) && (
      <p className="text-[10px] opacity-80 mt-1" data-testid="octo-a-breakdown">{__t("Retirable")}: {usdOfA(data.withdrawable)}{data.pending > 0 ? ` · ${__t("en espera")}: ${usdOfA(data.pending)}` : ""}</p>
    )}
    <p className="text-[10px] opacity-70 mt-1 leading-snug">{octoHint(cur)}</p>
  </div>
);

const StreakCard = ({ streak }) => {
  const st = streak.config || {};
  const unit = __t(OCTO_UNIT[streak.currency] || "Plata");
  return (
    <div className="rounded-2xl border p-4 flex items-center gap-4 bg-orange-500/5 border-orange-500/30" data-testid="octo-streak">
      <div className="w-12 h-12 rounded-full grid place-items-center bg-orange-500/15 text-orange-600 shrink-0"><Flame className="w-6 h-6" /></div>
      <div className="min-w-0 flex-1">
        <p className="font-bold text-sm">{__t("Racha:")} <span data-testid="octo-streak-days">{streak.current}</span> {streak.current === 1 ? __t("día") : __t("días")} {__t("seguidos")} {streak.today_counted ? <span className="text-[10px] font-semibold text-emerald-600 ml-1" data-testid="octo-streak-today">{__t("· hoy ya cuenta")}</span> : <span className="text-[10px] font-semibold text-orange-600 ml-1" data-testid="octo-streak-pending">{__t("· interactúa hoy para no perderla")}</span>}</p>
        <p className="text-[11px] text-muted-foreground" data-testid="octo-streak-next">
          {streak.today_counted && streak.today_bonus > 0 ? `${__t("Hoy ganaste +{n} {unit}.", { n: streak.today_bonus, unit })} ` : ""}
          {streak.next_bonus > 0 ? __t("Mañana (día {d}): +{n} {unit}.", { d: streak.next_days, n: streak.next_bonus, unit }) : __t("Desde el día {d}: +{base} {unit}, sube +{step} por día hasta +{max}.", { d: st.start_day, base: st.base, unit, step: st.step, max: st.max })} {__t("Un día sin actividad la reinicia. Mejor racha:")} {streak.best}.
        </p>
      </div>
    </div>
  );
};

const TransferSheet = ({ open, onClose, balances, config, usedToday, onDone }) => {
  const { token } = useAuth();
  const [to, setTo] = useState("");
  const [cur, setCur] = useState("B");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [who, setWho] = useState(null);
  const [busy, setBusy] = useState(false);
  const idemRef = useRef(null);      // misma clave mientras no cambie lo que se envía → doble pulsación = UNA transferencia
  const sendingRef = useRef(false);  // guardia síncrona (el estado `busy` llega un tick tarde)
  useEffect(() => { idemRef.current = null; }, [to, cur, amount, note, open]);
  useEffect(() => { if (!open) return; const onKey = (e) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey); }, [open, onClose]);
  useEffect(() => {
    if (!open) return;
    const h = to.replace(/^@/, "").trim();
    if (h.length < 3) { setWho(null); return; }
    let alive = true;  // ignora respuestas tardías de un @ anterior
    const id = setTimeout(() => axios.get(`${API}/octo/resolve/${encodeURIComponent(h)}`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => { if (alive) setWho(r.data); }).catch(() => { if (alive) setWho({ missing: true }); }), 350);
    return () => { alive = false; clearTimeout(id); };
  }, [to, open, token]);
  if (!open) return null;
  const units = cur === "A" ? Math.round(parseFloat(amount || "0") * 100) : parseInt(amount || "0", 10);
  const cap = config?.transfer?.daily_caps?.[cur] ?? 0;
  const left = Math.max(0, cap - (usedToday?.[cur] || 0));
  const canSend = who && !who.missing && !who.is_self && units > 0 && units <= (balances?.[cur]?.amount || 0) && units <= left && !busy;
  const send = async () => {
    if (sendingRef.current) return;
    sendingRef.current = true;
    setBusy(true);
    if (!idemRef.current) idemRef.current = crypto.randomUUID();
    try {
      const r = await axios.post(`${API}/octo/transfer`, { to_username: who.username, currency: cur, amount: units, note: note || null, idem: idemRef.current }, { headers: { Authorization: `Bearer ${token}` } });
      if (r.data?.status === "pending") brunoToast.info(__t("Transferencia en proceso"), { description: "Se completará en unos segundos; revisa tu historial." });
      else if (r.data?.status === "duplicate") brunoToast.info(__t("Esa transferencia ya se había enviado"), { description: __t("No se descontó dos veces.") });
      else brunoToast.success(`Transferiste ${fmtOcto(units, cur)} a @${who.username}`);
      onDone?.(r.data); onClose();
    } catch (e) { brunoToast.error(detailMsg(e) || "No se pudo transferir"); onDone?.(); }
    finally { sendingRef.current = false; setBusy(false); }
  };
  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center sm:justify-center" data-testid="octo-transfer-sheet" onClick={onClose}>
      <div className="absolute inset-0 bg-black/50" />
      <div className="relative w-full sm:max-w-md bg-background rounded-t-[28px] sm:rounded-3xl border p-5 space-y-4 max-h-[92vh] overflow-y-auto" style={{ paddingBottom: "calc(var(--content-bottom, 0px) + 24px)" }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between"><p className="font-bold">{__t("Transferir Octo")}</p><button onClick={onClose} className="w-8 h-8 rounded-full bg-muted grid place-items-center" data-testid="octo-transfer-close"><X className="w-4 h-4" /></button></div>
        <p className="text-xs text-muted-foreground">{__t("Privada y sin corte: llega el mismo tipo de Octo que envías (Plata llega como Plata, Bronce como Bronce). No puedes transferirte a ti mismo.")}</p>
        <div className="grid grid-cols-3 gap-2">
          {["A", "B", "C"].map((c) => <button key={c} onClick={() => setCur(c)} className={`rounded-xl border p-2 text-left ${cur === c ? "border-primary bg-primary/5" : ""}`} data-testid={`octo-transfer-cur-${c}`}><span className="block text-[11px] font-semibold">{OCTO_SHORT[c]}</span><span className="block text-xs text-muted-foreground">{fmtOcto(balances?.[c]?.amount, c)}</span></button>)}
        </div>
        <div>
          <label className="text-xs font-medium">{__t("@usuario exacto")}</label>
          <HandleInput value={to} onChange={setTo} placeholder="usuario" data-testid="octo-transfer-to" />
          {who && !who.missing && <p className={`text-xs mt-1 flex items-center gap-1 ${who.is_self ? "text-destructive" : "text-emerald-600"}`} data-testid="octo-transfer-resolved">{who.is_self ? <><X className="w-3 h-3" /> {__t("Ese eres tú: no puedes transferirte a ti mismo")}</> : <><Check className="w-3 h-3" /> {who.name} · @{who.username}</>}</p>}
          {who?.missing && <p className="text-xs mt-1 text-destructive" data-testid="octo-transfer-missing">{__t("No existe ningún usuario con ese @")}</p>}
        </div>
        <div>
          <label className="text-xs font-medium">{__t("Cantidad")} {cur === "A" ? __t("(en USD; 1 USD = 100 Oro)") : `(${__t(OCTO_SHORT[cur])})`}</label>
          <Input type="number" min="0" step={cur === "A" ? "0.01" : "1"} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={cur === "A" ? "5.00" : "100"} data-testid="octo-transfer-amount" />
          <p className="text-[11px] text-muted-foreground mt-1">{__t("Tope diario restante")}: {fmtOcto(left, cur)}{cur === "A" ? ` (${usdOfA(left)})` : ""}</p>
          {units > (balances?.[cur]?.amount || 0) && <p className="text-[11px] text-destructive" data-testid="octo-transfer-insufficient">{__t("Supera tu saldo de")} {__t(OCTO_SHORT[cur])}</p>}
        </div>
        <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={140} placeholder={__t("Nota (opcional)")} data-testid="octo-transfer-note" />
        <Button className="w-full rounded-full" disabled={!canSend} onClick={send} data-testid="octo-transfer-send">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <><ArrowLeftRight className="w-4 h-4 mr-2" /> {__t("Transferir")} {units > 0 ? fmtOcto(units, cur) : ""}</>}</Button>
      </div>
    </div>
  );
};

export default function OctoWalletPage() {
  const { token } = useAuth();
  const navigate = useNavigate();
  const checkout = useBrunoCheckout();
  const [data, setData] = useState(null);
  const [filter, setFilter] = useState("all");
  const [transfer, setTransfer] = useState(false);
  const [buy, setBuy] = useState(false);
  const [guide, setGuide] = useState(false);
  const headers = useMemo(() => ({ Authorization: `Bearer ${token}` }), [token]);
  const load = () => axios.get(`${API}/octo/wallet?limit=80`, { headers }).then((r) => setData(r.data)).catch(() => brunoToast.error(__t("No se pudo cargar la billetera")));
  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  if (!data) return <div className="grid place-items-center py-24"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
  const { balances, history, config, earned_today: today, packs, transfer_used_today: used, streak } = data;
  const items = filter === "all" ? history : history.filter((h) => h.currency === filter);

  return (
    <div className="min-h-screen bg-background" style={{ paddingBottom: "calc(var(--content-bottom) + 1rem)" }}>
      <div className="sticky top-0 z-30 bg-background/90 backdrop-blur border-b">
        <div className="max-w-3xl mx-auto px-4 h-14 flex items-center gap-3">
          <button onClick={() => navigate(-1)} className="w-9 h-9 rounded-full hover:bg-muted grid place-items-center" aria-label="Volver" data-testid="octo-back"><ArrowLeft className="w-5 h-5" /></button>
          <h1 className="font-bold text-lg flex items-center gap-2"><Wallet className="w-5 h-5 text-primary" /> {__t("Billetera")} {OCTO_BRAND}</h1>
          <button onClick={() => setGuide(true)} className="ml-auto w-9 h-9 rounded-full hover:bg-muted grid place-items-center text-primary" aria-label={__t("¿Qué es Octo?")} title={__t("¿Qué es Octo?")} data-testid="octo-guide-btn"><HelpCircle className="w-5 h-5" /></button>
          {data.username && <span className="text-xs text-muted-foreground">@{data.username}</span>}
        </div>
      </div>
      <div className="max-w-3xl mx-auto px-4 py-5 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3" data-testid="octo-balances">
          {["A", "B", "C"].map((c) => <BalanceCard key={c} cur={c} data={balances[c]} />)}
        </div>

        <div className="flex flex-wrap gap-2" data-testid="octo-actions">
          <Button className="rounded-full" onClick={() => setBuy((b) => !b)} data-testid="octo-buy-btn"><Coins className="w-4 h-4 mr-2" /> {__t("Comprar Octo Oro")}</Button>
          <Button variant="outline" className="rounded-full" onClick={() => setTransfer(true)} data-testid="octo-transfer-btn"><ArrowLeftRight className="w-4 h-4 mr-2" /> {__t("Transferir")}</Button>
          <Button variant="outline" className="rounded-full" onClick={() => navigate("/earnings")} data-testid="octo-withdraw-btn"><ArrowDownToLine className="w-4 h-4 mr-2" /> {__t("Retirar")} <span className="ml-1 text-[10px] text-muted-foreground">{__t("(solo Oro)")}</span></Button>
          <Button variant="ghost" className="rounded-full" onClick={() => navigate("/my-gifts")} data-testid="octo-my-gifts-link"><Gift className="w-4 h-4 mr-2" /> {__t("Mis regalos")}</Button>
          <Button variant="ghost" className="rounded-full" onClick={() => navigate("/ranking")} data-testid="octo-ranking-link"><Trophy className="w-4 h-4 mr-2 text-amber-500" /> {__t("Ranking")}</Button>
          <Button variant="ghost" className="rounded-full" onClick={() => setGuide(true)} data-testid="octo-guide-link"><HelpCircle className="w-4 h-4 mr-2 text-primary" /> {__t("¿Qué es Octo?")}</Button>
          <Button variant="ghost" className="rounded-full" onClick={() => navigate("/octocoins")} data-testid="octo-info-page-link"><Globe className="w-4 h-4 mr-2 text-primary" /> Octocoins</Button>
          <Button variant="ghost" className="rounded-full" onClick={() => navigate("/octo/terminos")} data-testid="octo-terms-link"><FileText className="w-4 h-4 mr-2" /> {__t("Términos de Octo")}</Button>
          <Button variant="ghost" className="rounded-full ml-auto" onClick={() => navigate("/purchases")} data-testid="octo-purchases-link"><Receipt className="w-4 h-4 mr-2" /> {__t("Mis compras")}</Button>
        </div>
        {streak && <StreakCard streak={streak} />}
        {buy && (
          <div className="rounded-2xl border p-4" data-testid="octo-packs">
            <p className="text-sm font-semibold mb-2">{__t("Comprar Octo Oro con tarjeta (Stripe)")}</p>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {packs.map((p) => <button key={p.id} onClick={() => checkout.pay({ kind: "credits", ref_id: "wallet", option: p.id })} disabled={checkout.busy} className="h-14 rounded-xl bg-muted hover:bg-muted/70 text-sm font-bold leading-tight" data-testid={`octo-pack-${p.id}`}>{fmtOcto(p.octo_a, "A")}<span className="block text-[11px] font-normal text-muted-foreground">{usdOfA(p.usd)}</span></button>)}
            </div>
            <p className="text-[11px] text-muted-foreground mt-2">{__t("100 Octo Oro = 1 USD. Lo que compras se gasta en regalos, plantillas y transferencias; lo que ganas vendiendo también se puede retirar a banco.")}</p>
            <p className="text-[11px] text-muted-foreground mt-1" data-testid="octo-buy-terms-notice">{__t("Al comprar aceptas los")} <Link to="/octo/terminos" className="text-primary font-semibold hover:underline" data-testid="octo-buy-terms-link">{__t("Términos de Octo")}</Link>.</p>
          </div>
        )}

        <section className="rounded-2xl border p-4 space-y-3" data-testid="octo-earn-table">
          <div className="flex items-center gap-2"><Sparkles className="w-4 h-4 text-primary" /><p className="font-semibold text-sm">{__t("Cómo ganar")} {OCTO_BRAND}</p></div>
          <ul className="grid sm:grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
            {Object.entries(config.earn).map(([ev, r]) => { const Icon = EVENT_ICON[ev] || TrendingUp; const got = today?.[ev] || 0; return (
              <li key={ev} className="flex items-center gap-2 min-w-0" data-testid={`octo-earn-${ev}`}>
                <Icon className="w-4 h-4 text-muted-foreground shrink-0" />
                <span className="flex-1 min-w-0 truncate" title={r.label}>{r.label}</span>
                <span className={`text-xs font-semibold rounded-full border px-2 py-0.5 shrink-0 whitespace-nowrap ${CUR_STYLE[r.currency]}`}>+{fmtOcto(r.amount, r.currency)}</span>
                {r.max_per_day != null && <span className="text-[10px] text-muted-foreground tabular-nums w-14 text-right" title={__t("veces hoy / tope diario")} data-testid={`octo-earn-today-${ev}`}>{got}/{r.max_per_day}</span>}
              </li>); })}
          </ul>
          <p className="text-[11px] text-muted-foreground">{__t("Las views válidas son las de siempre: ≥50 % reproducido y una por persona cada 30 min. Los topes diarios se reinician a las {reset}. Octo Plata y Octo Bronce se usan dentro de BRUNO; solo Octo Oro es dinero.", { reset: config.day_reset || "00:00 UTC" })}</p>
        </section>

        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <p className="font-semibold text-sm">{__t("Movimientos")}</p>
            <div className="ml-auto flex gap-1" data-testid="octo-history-filter">
              {["all", "A", "B", "C"].map((f) => <button key={f} onClick={() => setFilter(f)} className={`h-7 px-2.5 rounded-full text-xs font-semibold ${filter === f ? "bg-primary text-primary-foreground" : "bg-muted"}`} data-testid={`octo-filter-${f}`}>{f === "all" ? __t("Todos") : __t(OCTO_UNIT[f])}</button>)}
            </div>
          </div>
          {items.length === 0 ? <p className="text-sm text-muted-foreground text-center py-10" data-testid="octo-history-empty">{__t("Aún no hay movimientos.")}</p> : (
            <ul className="divide-y rounded-2xl border" data-testid="octo-history">
              {items.map((h) => (
                <li key={`${h.source}-${h.id}`} className="flex items-center gap-3 px-3 py-2.5 text-sm" data-testid={`octo-move-${h.id}`}>
                  <span className={`w-12 h-9 shrink-0 rounded-full grid place-items-center text-[9px] font-black border ${CUR_STYLE[h.currency]}`} data-testid={`octo-move-cur-${h.id}`}>{__t(OCTO_UNIT[h.currency] || h.currency)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{h.concept}</p>
                    <p className="text-[11px] text-muted-foreground">{new Date(h.created_at).toLocaleString(numberLocale())}{h.status && h.status !== "available" && h.status !== "paid" ? ` · ${h.status}` : ""}</p>
                  </div>
                  <span className={`font-bold tabular-nums ${h.amount > 0 ? "text-emerald-600" : h.amount < 0 ? "text-foreground" : "text-muted-foreground"}`} data-testid={`octo-move-amount-${h.id}`}>{h.amount > 0 ? "+" : ""}{fmtOcto(h.amount, h.currency)}{h.currency === "A" && h.amount !== 0 ? <span className="block text-[10px] font-normal text-muted-foreground text-right">{usdOfA(Math.abs(h.amount))}</span> : null}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <TransferSheet open={transfer} onClose={() => setTransfer(false)} balances={balances} config={config} usedToday={used} onDone={load} />
      <OctoGuideSheet open={guide} onClose={() => setGuide(false)} config={config} />
    </div>
  );
}
