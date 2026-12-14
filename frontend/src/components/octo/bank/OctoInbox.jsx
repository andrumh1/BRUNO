import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import { ArrowLeftRight, Bell, CheckCheck, Coins, Flame, Gift, HandCoins, Landmark, Loader2, Megaphone, ShoppingBag, Target, Trophy, X } from "lucide-react";
import { t as __t, numberLocale } from "@/contexts/LanguageContext";
import { API, CARD_THEME, headersOf } from "./bankUtils";

const ICON = { octo_transfer: ArrowLeftRight, octo_request: HandCoins, earnings_ready: Coins, connect_reminder: Landmark, points_level: Trophy, sale: ShoppingBag,
  octo_goal: Target, octo_goals: Target, octo_streak: Flame, octo_rank: Trophy, octo_weekly: Trophy, octo_prize: Gift, withdrawal: Landmark, payout: Landmark };
const TAG = { general: { label: "Octo", cur: null }, oro: { label: "Octo Oro", cur: "A" }, plata: { label: "Octo Plata", cur: "B" }, bronce: { label: "Octo Bronce", cur: "C" } };
const ago = (iso) => { const d = (Date.now() - new Date(iso).getTime()) / 1000; if (d < 60) return __t("ahora"); if (d < 3600) return `${Math.floor(d / 60)} min`; if (d < 86400) return `${Math.floor(d / 3600)} h`; return new Date(iso).toLocaleDateString(numberLocale(), { day: "numeric", month: "short" }); };

/** Campana de la Banca Octo: solo avisos de Octos y noticias de Octo (Oro, Plata y Bronce). */
export function useOctoInbox(token) {
  const [data, setData] = useState(null);
  const load = () => axios.get(`${API}/octo/bank/inbox`, { headers: headersOf(token) }).then((r) => setData(r.data)).catch(() => {});
  useEffect(() => { load(); const id = setInterval(load, 60000); return () => clearInterval(id); /* eslint-disable-next-line */ }, [token]);
  return [data, load];
}

export default function OctoInbox({ open, onClose, token, data, reload, onGo }) {
  const [tab, setTab] = useState("avisos");
  useEffect(() => { if (!open) return; const onKey = (e) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey); }, [open, onClose]);
  if (!open) return null;
  const markRead = async (scope) => { try { await axios.post(`${API}/octo/bank/inbox/read`, { scope }, { headers: headersOf(token) }); reload?.(); } catch { /* ignore */ } };
  const go = (url) => { markRead(tab); onClose(); onGo?.(url || "/octo"); };
  const avisos = data?.avisos || []; const news = data?.news || []; const u = data?.unread || {};
  return createPortal(
    <div className="fixed inset-0 z-[300] flex items-end sm:items-center sm:justify-center" style={{ paddingBottom: "var(--content-bottom, 0px)" }} onClick={onClose} data-testid="octo-inbox">
      <div className="absolute inset-0 bg-black/50" />
      <div className="relative w-full sm:max-w-md bg-background rounded-t-[28px] sm:rounded-3xl border flex flex-col max-h-[calc(85dvh-var(--content-bottom,0px))]" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 px-5 pt-5 pb-3">
          <Bell className="w-5 h-5 text-[#FF7000]" />
          <p className="font-bold flex-1">{__t("Notificaciones Octo")}</p>
          <button onClick={() => markRead("all")} className="h-8 px-3 rounded-full bg-muted text-xs font-semibold flex items-center gap-1" data-testid="octo-inbox-readall"><CheckCheck className="w-3.5 h-3.5" /> {__t("Marcar leídas")}</button>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-muted grid place-items-center" aria-label={__t("Cerrar")}><X className="w-4 h-4" /></button>
        </div>
        <div className="px-5 pb-2"><div className="flex gap-1 rounded-full bg-muted p-1">
          {[["avisos", "Tus Octos", u.avisos], ["news", "Noticias", u.news]].map(([k, l, n]) => (
            <button key={k} onClick={() => setTab(k)} className={`flex-1 h-8 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 ${tab === k ? "bg-[#FF7000] text-white" : "text-muted-foreground"}`} data-testid={`octo-inbox-tab-${k}`}>
              {__t(l)}{n > 0 && <span className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] grid place-items-center ${tab === k ? "bg-white text-[#FF7000]" : "bg-[#FF7000] text-white"}`}>{n}</span>}
            </button>))}
        </div></div>
        <div className="overflow-y-auto overscroll-contain px-3 pb-2 flex-1">
          {!data ? <div className="grid place-items-center py-12"><Loader2 className="w-5 h-5 animate-spin" /></div> : tab === "avisos" ? (
            <>
              {data.pending_requests > 0 && (
                <button onClick={() => go("/octo?tab=solicitudes")} className="w-full flex items-center gap-3 p-3 mb-1 rounded-2xl bg-[#FF7000]/10 text-left" data-testid="octo-inbox-requests">
                  <span className="w-10 h-10 rounded-2xl bg-[#FF7000] text-white grid place-items-center shrink-0"><HandCoins className="w-5 h-5" /></span>
                  <span className="flex-1 text-sm font-semibold">{__t("Tienes {n} solicitudes de pago por responder", { n: data.pending_requests })}</span>
                </button>)}
              {avisos.length === 0 && !data.pending_requests ? <p className="text-sm text-muted-foreground text-center py-10">{__t("Aún no tienes avisos de Octos.")}</p> : (
                <ul className="divide-y">{avisos.map((a) => { const Icon = ICON[a.type] || Coins; return (
                  <li key={a.id}><button onClick={() => go(a.url)} className="w-full flex items-start gap-3 px-2 py-3 text-left hover:bg-muted/50 rounded-xl" data-testid={`octo-inbox-item-${a.id}`}>
                    <span className="w-10 h-10 rounded-2xl bg-muted grid place-items-center shrink-0 text-[#FF7000]"><Icon className="w-5 h-5" /></span>
                    <span className="flex-1 min-w-0"><span className={`block text-sm ${a.read ? "" : "font-semibold"}`}>{a.title ? `${a.title} · ` : ""}{a.message}</span><span className="text-[11px] text-muted-foreground">{ago(a.created_at)}</span></span>
                    {!a.read && <span className="w-2 h-2 rounded-full bg-[#FF7000] mt-2 shrink-0" />}
                  </button></li>); })}</ul>)}
            </>
          ) : (
            <ul className="space-y-2 pt-1">{news.map((n) => { const tg = TAG[n.tag] || TAG.general; const th = tg.cur ? CARD_THEME[tg.cur] : null; return (
              <li key={n.id}><button onClick={() => go(n.url)} className="w-full text-left rounded-2xl border p-3 hover:bg-muted/40" data-testid={`octo-inbox-news-${n.id}`}>
                <span className="flex items-center gap-2 mb-1">
                  {th ? <span className="w-7 h-[18px] rounded-[4px] shadow-sm" style={{ background: th.bg }} /> : <Megaphone className="w-4 h-4 text-[#FF7000]" />}
                  <span className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">{__t(tg.label)}</span>
                  <span className="ml-auto text-[11px] text-muted-foreground">{ago(n.created_at)}</span>
                  {!n.read && <span className="w-2 h-2 rounded-full bg-[#FF7000]" />}
                </span>
                <span className="block text-sm font-bold">{__t(n.title)}</span>
                <span className="block text-xs text-muted-foreground mt-0.5">{__t(n.body)}</span>
              </button></li>); })}</ul>
          )}
        </div>
      </div>
    </div>, document.body);
}
