import React, { useEffect, useMemo, useRef, useState } from "react";
import OctoGoalsCard from "@/components/octo/OctoGoalsCard";
import axios from "axios";
import { useLocation, Link, useNavigate } from "react-router-dom";
import { BarChart3, Bell, HandCoins, Home, ListOrdered, QrCode, ShieldCheck } from "lucide-react";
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
import OctoCard3D from "@/components/octo/bank/OctoCard3D";
import OctoAnalytics from "@/components/octo/bank/OctoAnalytics";
import OctoMovements, { MoveRow } from "@/components/octo/bank/OctoMovements";
import OctoRequests, { CardPicker, PayFx } from "@/components/octo/bank/OctoRequests";
import OctoReports from "@/components/octo/bank/OctoReports";
import OctoLimits from "@/components/octo/bank/OctoLimits";
import { CARD_THEME } from "@/components/octo/bank/bankUtils";
import OctoInbox, { useOctoInbox } from "@/components/octo/bank/OctoInbox";
import OctoWelcomeGate from "@/components/octo/bank/OctoWelcomeGate";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const EVENT_ICON = { weekly_prize: Trophy, video_upload: Video, like_received: Heart, comment_received: MessageCircle, save_received: Bookmark, marketplace_purchase: ShoppingBag, marketplace_sale: ShoppingBag, product_share: Share2, referral: UserPlus, view_received: Eye, view_watched: Eye, streak: Flame };
const CUR_STYLE = { A: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30", B: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30", C: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30" };

const BalanceCard = ({ cur, data, accent }) => (
  <div className={`rounded-2xl border p-4 ${CUR_STYLE[cur]}`} data-testid={`octo-balance-${cur}`}>
    <p className="text-[11px] font-semibold uppercase tracking-wide opacity-80">{__t(data?.name || OCTO_SHORT[cur])}</p>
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

const TransferSheet = ({ open, onClose, balances, config, usedToday, onDone, prefill, username, onPaid }) => {
  const { token } = useAuth();
  const [to, setTo] = useState("");
  const [cur, setCur] = useState("B");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [who, setWho] = useState(null);
  const [busy, setBusy] = useState(false);
  const [needPass, setNeedPass] = useState(false); // transferencia alta: confirmar con contraseña
  const [pass, setPass] = useState("");
  // Datos preparados por BRUNO IA (o un enlace): el usuario revisa y confirma él mismo; nada se envía solo
  useEffect(() => { if (open && prefill) { if (prefill.to) setTo(prefill.to); if (["A", "B", "C"].includes(prefill.cur)) setCur(prefill.cur); if (prefill.amount) setAmount(String(prefill.amount)); } }, [open, prefill]);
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
      const r = await axios.post(`${API}/octo/transfer`, { to_username: who.username, currency: cur, amount: units, note: note || null, idem: idemRef.current, password: needPass ? pass : undefined }, { headers: { Authorization: `Bearer ${token}` } });
      setPass(""); setNeedPass(false);
      if (r.data?.status === "pending") brunoToast.info(__t("Transferencia en proceso"), { description: "Se completará en unos segundos; revisa tu historial." });
      else if (r.data?.status === "duplicate") brunoToast.info(__t("Esa transferencia ya se había enviado"), { description: __t("No se descontó dos veces.") });
      else { brunoToast.success(`Transferiste ${fmtOcto(units, cur)} a @${who.username}`); onPaid?.({ cur, label: `${__t("Enviaste")} ${fmtOcto(units, cur)} ${__t("a")} @${who.username}` }); }
      onDone?.(r.data); onClose();
    } catch (e) {
      const code = e?.response?.data?.detail?.code;
      if (code === "octo_confirm_required" || code === "octo_confirm_wrong") { setNeedPass(true); setPass(""); if (code === "octo_confirm_wrong") brunoToast.error(__t("Contraseña incorrecta")); }
      else brunoToast.error(detailMsg(e) || "No se pudo transferir");
      if (!code?.startsWith?.("octo_confirm")) onDone?.();
    }
    finally { sendingRef.current = false; setBusy(false); }
  };
  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center sm:justify-center" data-testid="octo-transfer-sheet" onClick={onClose}>
      <div className="absolute inset-0 bg-black/50" />
      <div className="relative w-full sm:max-w-md bg-background rounded-t-[28px] sm:rounded-3xl border p-5 space-y-4 max-h-[92vh] overflow-y-auto" style={{ paddingBottom: "calc(var(--content-bottom, 0px) + 24px)" }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between"><p className="font-bold">{__t("Transferir Octo")}</p><button onClick={onClose} className="w-8 h-8 rounded-full bg-muted grid place-items-center" data-testid="octo-transfer-close"><X className="w-4 h-4" /></button></div>
        <p className="text-xs text-muted-foreground">{__t("Privada y sin corte: llega el mismo tipo de Octo que envías (Plata llega como Plata, Bronce como Bronce). No puedes transferirte a ti mismo.")}</p>
        <div>
          <p className="text-[11px] font-semibold text-muted-foreground mb-1.5">{__t("Paga con tu tarjeta Octo")}</p>
          <CardPicker value={cur} onChange={setCur} balances={balances} username={username} testPrefix="octo-transfer-cur" />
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
        {needPass && (
          <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3 space-y-2" data-testid="octo-transfer-confirm">
            <p className="text-xs font-semibold">{__t("Por seguridad, confirma con tu contraseña las transferencias altas.")}</p>
            <Input type="password" autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder={__t("Tu contraseña")} data-testid="octo-transfer-password" />
          </div>
        )}
        <Button className="w-full rounded-full" disabled={!canSend || (needPass && !pass)} onClick={send} data-testid="octo-transfer-send">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <><ArrowLeftRight className="w-4 h-4 mr-2" /> {__t("Transferir")} {units > 0 ? fmtOcto(units, cur) : ""}</>}</Button>
      </div>
    </div>
  );
};

const TABS = [["inicio", "Mi Wallet", Wallet], ["movimientos", "Movimientos", ListOrdered], ["metas", "Metas y guía", Sparkles], ["analitica", "Analítica", BarChart3], ["solicitudes", "Pedir y recibir", HandCoins], ["reportes", "Reportes e impuestos", FileText], ["limites", "Límites y seguridad", ShieldCheck]];

export default function OctoWalletPage() {
  const { token } = useAuth();
  const navigate = useNavigate();
  const checkout = useBrunoCheckout();
  const [data, setData] = useState(null);
  const [transfer, setTransfer] = useState(false);
  const loc = useLocation();
  const prefill = React.useMemo(() => { const q = new URLSearchParams(loc.search); const to = (q.get("send") || "").replace(/^@/, ""); return to ? { to, cur: (q.get("cur") || "").toUpperCase(), amount: parseFloat(q.get("amount") || "") || null } : null; }, [loc.search]);
  const [sendPrefill, setSendPrefill] = useState(null);
  useEffect(() => { if (prefill) { setSendPrefill(prefill); setTransfer(true); } }, [prefill]);
  const [buy, setBuy] = useState(false);
  const [guide, setGuide] = useState(false);
  const [cur, setCur] = useState("A");
  const [payFx, setPayFx] = useState(null);
  const [reqPrefill, setReqPrefill] = useState(null);
  const [pendingReq, setPendingReq] = useState(0);
  const [inbox, reloadInbox] = useOctoInbox(token);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [termsOk, setTermsOk] = useState(false);
  const tabFromUrl = new URLSearchParams(loc.search).get("tab");
  const [tab, setTabState] = useState(TABS.some((t) => t[0] === tabFromUrl) ? tabFromUrl : "inicio");
  const tabsRef = useRef(null);
  const setTab = (t) => { setTabState(t); requestAnimationFrame(() => tabsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })); };
  const headers = useMemo(() => ({ Authorization: `Bearer ${token}` }), [token]);
  const load = () => axios.get(`${API}/octo/wallet?limit=80`, { headers }).then((r) => setData(r.data)).catch(() => brunoToast.error(__t("No se pudo cargar la billetera")));
  useEffect(() => { load(); axios.get(`${API}/octo/bank/requests`, { headers }).then((r) => setPendingReq(r.data?.pending_incoming || 0)).catch(() => {}); /* eslint-disable-next-line */ }, []);
  const carRef = useRef(null);
  const pickCard = (c) => { setCur(c); const el = carRef.current?.querySelector(`[data-card="${c}"]`); el?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" }); };
  const onCarScroll = () => { const box = carRef.current; if (!box || window.innerWidth >= 1024) return; const mid = box.scrollLeft + box.clientWidth / 2; let best = cur, dist = Infinity; box.querySelectorAll("[data-card]").forEach((el) => { const d = Math.abs(el.offsetLeft + el.clientWidth / 2 - mid); if (d < dist) { dist = d; best = el.dataset.card; } }); if (best !== cur) setCur(best); };
  const openSend = (to, c, units) => { setSendPrefill({ to: to || "", cur: c || cur, amount: units ? (c === "A" ? units / 100 : units) : null }); setTransfer(true); };
  const openRequest = (from, c) => { setReqPrefill({ from, cur: c || cur, k: Date.now() }); setTab("solicitudes"); };

  if (!data) return <div className="grid place-items-center py-24"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
  const gate = !termsOk && <OctoWelcomeGate token={token} config={data.config} onAccepted={() => setTermsOk(true)} onExit={() => (window.history.length > 1 ? navigate(-1) : navigate("/my-profile"))} />;
  const { balances, history, config, earned_today: today, packs, transfer_used_today: used, streak } = data;
  const username = data.username || "";
  const A = balances.A || {};
  const backOf = (c) => c === "A" ? (
    <><span>{__t("Retirable")}: {usdOfA(A.withdrawable)}</span><span>{__t("En espera")}: {usdOfA(A.pending)}</span><span>{__t("Tope diario restante")}: {usdOfA(Math.max(0, (config?.transfer?.daily_caps?.A || 0) - (used?.A || 0)))}</span></>
  ) : (<><span>{octoHint(c)}</span><span>{__t("Tope diario restante")}: {fmtOcto(Math.max(0, (config?.transfer?.daily_caps?.[c] || 0) - (used?.[c] || 0)), c)}</span></>);
  const actions = [
    ["Enviar", ArrowLeftRight, () => openSend("", cur), "octo-transfer-btn"], ["Pedir", HandCoins, () => setTab("solicitudes"), "octo-request-btn"],
    ["Recibir", QrCode, () => { setTab("solicitudes"); setTimeout(() => document.querySelector('[data-testid="octo-receive"]')?.scrollIntoView({ behavior: "smooth", block: "center" }), 350); }, "octo-receive-btn"],
    ["Comprar Oro", Coins, () => { setTab("inicio"); setBuy(true); setTimeout(() => document.querySelector('[data-testid="octo-packs"]')?.scrollIntoView({ behavior: "smooth", block: "center" }), 250); }, "octo-buy-btn"],
    ["Retirar", ArrowDownToLine, () => navigate("/earnings"), "octo-withdraw-btn"], ["Extracto", FileText, () => setTab("reportes"), "octo-statement-btn"],
  ];

  return (
    <div className="min-h-screen bg-background" style={{ paddingBottom: "calc(var(--content-bottom) + 1rem)" }}>
      {gate}
      <div className="sticky top-0 z-30 bg-background/90 backdrop-blur border-b">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center gap-3">
          <button onClick={() => navigate(-1)} className="w-9 h-9 rounded-full hover:bg-muted grid place-items-center" aria-label={__t("Volver")} data-testid="octo-back"><ArrowLeft className="w-5 h-5" /></button>
          <h1 className="font-bold text-lg flex items-center gap-2 min-w-0"><Wallet className="w-5 h-5 text-primary shrink-0" /> <span className="truncate">{__t("Mi Wallet")} <span className="text-muted-foreground font-medium text-sm">· {__t("Banca")} {OCTO_BRAND}</span></span></h1>
          <button onClick={() => setInboxOpen(true)} className="ml-auto relative w-9 h-9 rounded-full hover:bg-muted grid place-items-center" aria-label={__t("Notificaciones Octo")} title={__t("Notificaciones Octo")} data-testid="octo-req-bell"><Bell className="w-5 h-5" />{(inbox?.unread?.total || 0) > 0 && <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF7000] text-white text-[10px] font-black grid place-items-center" data-testid="octo-bell-count">{inbox.unread.total > 99 ? "99+" : inbox.unread.total}</span>}</button>
          <button onClick={() => setGuide(true)} className="w-9 h-9 rounded-full hover:bg-muted grid place-items-center text-primary" aria-label={__t("¿Qué es Octo?")} title={__t("¿Qué es Octo?")} data-testid="octo-guide-btn"><HelpCircle className="w-5 h-5" /></button>
          {username && <span className="hidden sm:inline text-xs text-muted-foreground">@{username}</span>}
        </div>
      </div>

      {/* portada: saldo total + tarjetas 3D */}
      <div className="relative overflow-hidden">
        <div className="absolute inset-0 -z-10" style={{ background: "radial-gradient(120% 80% at 50% -10%, rgba(255,112,0,.22), transparent 60%), radial-gradient(60% 50% at 100% 30%, rgba(212,166,58,.18), transparent 70%)" }} />
        <div className="max-w-6xl mx-auto px-4 pt-5">
          <p className="text-xs font-semibold text-muted-foreground">{__t("Hola")}{username ? `, @${username}` : ""} 👋</p>
          <div className="flex flex-wrap items-end gap-x-3 gap-y-1">
            <p className="text-3xl sm:text-4xl font-black tabular-nums tracking-tight" data-testid="octo-total-usd">{usdOfA(A.amount)}</p>
            <p className="text-xs text-muted-foreground pb-1.5">{__t("en Octo Oro · dinero real")}{A.pending > 0 ? ` · ${usdOfA(A.pending)} ${__t("en espera")}` : ""}</p>
          </div>
          <div ref={carRef} onScroll={onCarScroll} className="ob-carousel mt-2" data-testid="octo-balances">
            {["A", "B", "C"].map((c) => (
              <div key={c} data-card={c} className="grid place-items-center">
                <OctoCard3D cur={c} balance={balances[c]} username={username} active={cur === c} back={backOf(c)} />
              </div>
            ))}
          </div>
          <div className="flex justify-center gap-1.5 lg:hidden -mt-2 mb-1">{["A", "B", "C"].map((c) => <button key={c} onClick={() => pickCard(c)} aria-label={__t(CARD_THEME[c].name)} className={`h-1.5 rounded-full transition-all ${cur === c ? "w-6 bg-[#FF7000]" : "w-1.5 bg-muted-foreground/30"}`} />)}</div>
          <p className="text-center text-[11px] text-muted-foreground">{__t("Toca una tarjeta Octo para ver el reverso · desliza para cambiar")}</p>

          <div className="grid grid-cols-3 sm:grid-cols-6 gap-3 sm:gap-4 py-4 max-w-3xl mx-auto" data-testid="octo-actions">
            {actions.map(([l, Icon, fn, tid]) => (
              <button key={tid} onClick={fn} className="ob-action" data-testid={tid}>
                <span className={tid === "octo-transfer-btn" ? "bg-[#FF7000] text-white shadow-lg shadow-orange-500/30" : "bg-card border shadow-sm text-[#FF7000]"}><Icon className="w-5 h-5" /></span>
                <span className="truncate max-w-full">{__t(l)}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 space-y-5">
        <div ref={tabsRef} className="sticky top-14 z-20 -mx-4 px-4 py-2 bg-background/90 backdrop-blur scroll-mt-14">
          <div className="ob-tabs bg-muted" role="tablist" data-testid="octo-tabs">
            {TABS.map(([k, l, Icon]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`ob-tab ${tab === k ? "is-on" : "text-muted-foreground"}`} data-testid={`octo-tab-${k}`}><Icon className="w-4 h-4" />{__t(l)}{k === "solicitudes" && pendingReq > 0 && <span className="ml-0.5 text-[10px] rounded-full bg-white/90 text-[#FF7000] px-1.5">{pendingReq}</span>}</button>)}
          </div>
        </div>

        {tab === "inicio" && (
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-5 items-start [&>*]:min-w-0">
            <div className="space-y-5 min-w-0">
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
              <button type="button" onClick={() => setTab("metas")} className="w-full rounded-2xl border bg-card px-4 py-3 flex items-center gap-3 text-left hover:shadow transition" data-testid="octo-metas-shortcut">
                <span className="w-9 h-9 rounded-xl bg-[#FF7000]/15 text-[#FF7000] grid place-items-center shrink-0"><Sparkles className="w-5 h-5" /></span>
                <span className="min-w-0 flex-1"><span className="block font-bold text-sm">{__t("Metas y guía")}</span><span className="block text-xs text-muted-foreground truncate">{__t("Metas de hoy, racha, activar Octo y cómo ganar")}{streak?.current ? ` · ${__t("racha")} ${streak.current}` : ""}</span></span>
                <span className="text-[#FF7000] font-bold">→</span>
              </button>
              <section className="space-y-2">
                <div className="flex items-center"><p className="font-bold text-sm">{__t("Últimos movimientos")}</p><button onClick={() => setTab("movimientos")} className="ml-auto text-xs font-bold text-[#FF7000]" data-testid="octo-see-all">{__t("Ver todos")} →</button></div>
                {history.length === 0 ? <p className="text-sm text-muted-foreground text-center py-8 rounded-2xl border" data-testid="octo-history-empty">{__t("Aún no hay movimientos.")}</p>
                  : <ul className="divide-y rounded-2xl border bg-card overflow-hidden" data-testid="octo-history-recent">{history.slice(0, 6).map((h) => <MoveRow key={`${h.source}-${h.id}`} h={h} onOpen={() => setTab("movimientos")} />)}</ul>}
              </section>
            </div>
            <aside className="space-y-4 min-w-0">
              <div className="rounded-2xl border p-2 grid grid-cols-2 gap-1" data-testid="octo-links">
                <Button variant="ghost" className="rounded-full justify-start" onClick={() => navigate("/my-gifts")} data-testid="octo-my-gifts-link"><Gift className="w-4 h-4 mr-2" /> {__t("Mis regalos")}</Button>
                <Button variant="ghost" className="rounded-full justify-start" onClick={() => navigate("/ranking")} data-testid="octo-ranking-link"><Trophy className="w-4 h-4 mr-2 text-amber-500" /> {__t("Ranking")}</Button>
                <Button variant="ghost" className="rounded-full justify-start" onClick={() => setGuide(true)} data-testid="octo-guide-link"><HelpCircle className="w-4 h-4 mr-2 text-primary" /> {__t("¿Qué es Octo?")}</Button>
                <Button variant="ghost" className="rounded-full justify-start" onClick={() => navigate("/octocoins")} data-testid="octo-info-page-link"><Globe className="w-4 h-4 mr-2 text-primary" /> {__t("Dudas sobre Octo")}</Button>
                <Button variant="ghost" className="rounded-full justify-start" onClick={() => navigate("/octo/terminos")} data-testid="octo-terms-link"><FileText className="w-4 h-4 mr-2" /> {__t("Términos de Octo")}</Button>
                <Button variant="ghost" className="rounded-full justify-start" onClick={() => navigate("/purchases")} data-testid="octo-purchases-link"><Receipt className="w-4 h-4 mr-2" /> {__t("Mis compras")}</Button>
              </div>
            </aside>
          </div>
        )}
        {tab === "metas" && (
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-5 items-start [&>*]:min-w-0" data-testid="octo-metas">
            <div className="space-y-5 min-w-0">
              <OctoGoalsCard token={token} />
              {streak && <StreakCard streak={streak} />}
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
            </div>
            <aside className="space-y-4 min-w-0">
              <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-3" data-testid="octo-balance-detail">
                {["A", "B", "C"].map((c) => <BalanceCard key={c} cur={c} data={balances[c]} />)}
              </div>
            </aside>
          </div>
        )}
        {tab === "movimientos" && <OctoMovements token={token} initial={history} onRepeat={openSend} onSendTo={(u, c) => openSend(u, c)} />}
        {tab === "analitica" && <OctoAnalytics token={token} cur={cur} setCur={pickCard} onSendTo={(u, c) => openSend(u, c)} />}
        {tab === "solicitudes" && <OctoRequests token={token} username={username} balances={balances} onChanged={() => { load(); reloadInbox(); axios.get(`${API}/octo/bank/requests`, { headers }).then((r) => setPendingReq(r.data?.pending_incoming || 0)).catch(() => {}); }} prefill={reqPrefill} />}
        {tab === "reportes" && <OctoReports token={token} />}
        {tab === "limites" && <OctoLimits token={token} />}
      </div>
      <TransferSheet open={transfer} onClose={() => setTransfer(false)} balances={balances} config={config} usedToday={used} onDone={load} prefill={sendPrefill} username={username} onPaid={setPayFx} />
      <OctoInbox open={inboxOpen} onClose={() => setInboxOpen(false)} token={token} data={inbox} reload={reloadInbox} onGo={(url) => { const m = /^\/octo(?:\?tab=([a-z]+))?/.exec(url || ""); if (m) { if (m[1]) setTab(m[1]); } else navigate(url); }} />
      <OctoGuideSheet open={guide} onClose={() => setGuide(false)} config={config} />
      {payFx && <PayFx cur={payFx.cur} username={username} balance={balances[payFx.cur]} label={payFx.label} onDone={() => setPayFx(null)} />}
    </div>
  );
}
