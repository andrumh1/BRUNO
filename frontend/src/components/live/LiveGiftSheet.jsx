import React, { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { Loader2, Wallet, Crown, Swords, Mic, Video } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { useBrunoCheckout, fmtMoney } from "@/hooks/useBrunoCheckout";
import { t as __t } from "@/contexts/LanguageContext";
import { OCTO_SHORT, fmtOcto } from "@/components/octo/octoFormat";
import useDragToClose from "@/hooks/useDragToClose";

// El nombre del regalo sigue la moneda de la pestaña: «Pulpo Dorado» (Oro) → «Pulpo Plateado» (Plata) → «Pulpo de Bronce» (Bronce). Precios y reparto no cambian.
const ADJ = { A: ["Dorado", "Dorada", "de Oro"], B: ["Plateado", "Plateada", "de Plata"], C: ["de Bronce", "de Bronce", "de Bronce"] };
export const giftNameFor = (name, cur) => {
  if (!name || !ADJ[cur]) return name || "";
  return name.replace(/\b(dorado|plateado|de bronce|de oro|de plata)\b/i, (w) => (/a$/i.test(w) && !/bronce|oro|plata/i.test(w) ? ADJ[cur][1] : /^de /i.test(w) ? ADJ[cur][2] : ADJ[cur][0])).replace(/\b(dorada|plateada)\b/i, ADJ[cur][1]);
};
const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const CAT_LABEL = { populares: "Populares", animales: "Animales", flores: "Flores", galaxia: "Galaxia", objetos: "Objetos", fiesta: "Fiesta", bruno: "BRUNO", creador: "Del creador" };
const TIER_RING = { s: "", m: "ring-1 ring-white/15", l: "ring-1 ring-[#FFB067]/50", xl: "ring-1 ring-[#FF7000]/70", mega: "ring-2 ring-[#FFD23F]" };
const QTYS = [1, 5, 10, 99];

/** Regalos pagados con Octo Oro (100 Oro = 1 USD), Plata o Bronce: el creador recibe la misma moneda menos el corte de plataforma. Débito atómico en servidor.
 *  B-Live+: categorías, destinatario (anfitrión, invitados o rival de batalla) y combos (toca de nuevo para seguir enviando). */
export default function LiveGiftSheet({ liveId, onClose, onSent, initialRecipient = null }) {
  const { token } = useAuth();
  const headers = { Authorization: `Bearer ${token}` };
  const checkout = useBrunoCheckout();
  const drag = useDragToClose(onClose);
  const [catalog, setCatalog] = useState(null);
  const [wallet, setWallet] = useState(null);
  const [cur, setCur] = useState("A");
  const [sel, setSel] = useState(null);
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [topup, setTopup] = useState(false);
  const [cat, setCat] = useState("populares");
  const [to, setTo] = useState(initialRecipient);
  const [combo, setCombo] = useState(0);
  const comboTimer = useRef(null);

  const load = () => Promise.all([axios.get(`${API}/credits/gifts`, { params: { live_id: liveId } }), axios.get(`${API}/credits/wallet`, { headers })]).then(([g, w]) => { setCatalog(g.data); setWallet(w.data); }).catch(() => brunoToast.error(__t("No se pudo cargar el catálogo")));
  useEffect(() => { load(); return () => clearTimeout(comboTimer.current); /* eslint-disable-next-line */ }, []);

  const balances = wallet?.octo ? { A: wallet.octo.A.amount, B: wallet.octo.B.amount, C: wallet.octo.C.amount } : { A: wallet?.balance_minor ?? 0, B: 0, C: 0 };
  const priceOf = (g) => (g.prices ? g.prices[cur] : g.price_minor) * 1;
  const accepts = (g) => !g.custom || (g.accepted || []).includes(cur);
  useEffect(() => { if (sel && !accepts(sel)) setSel(null); /* eslint-disable-next-line */ }, [cur]);

  const recipients = catalog?.recipients || [];
  const canGet = (r) => r && r.octo_active !== false; // sin cuenta bancaria confirmada no puede recibir Octo
  const target = recipients.find((r) => r.id === to) || [recipients.find((r) => r.role === "host"), recipients.find(canGet)].find(canGet) || recipients.find((r) => r.role === "host") || null;
  const targetBlocked = !!target && !canGet(target);
  const cats = useMemo(() => {
    const base = (catalog?.categories || ["populares"]).filter((c) => c === "populares" || (catalog?.gifts || []).some((g) => g.category === c));
    return catalog?.custom?.length ? ["creador", ...base] : base;
  }, [catalog]);
  const list = useMemo(() => {
    if (!catalog) return [];
    if (cat === "creador") return catalog.custom || [];
    if (cat === "populares") {
      // una muestra de cada nivel, de más barato a más caro
      const by = {}; for (const g of catalog.gifts) (by[g.tier || "s"] = by[g.tier || "s"] || []).push(g);
      return [...(by.s || []).slice(0, 4), ...(by.m || []).slice(0, 4), ...(by.l || []).slice(0, 3), ...(by.xl || []).slice(0, 2), ...(by.mega || []).slice(0, 3)];
    }
    return catalog.gifts.filter((g) => g.category === cat);
  }, [catalog, cat]);

  const total = sel ? priceOf(sel) * qty : 0;
  const balance = balances[cur] ?? 0;
  const enough = total > 0 && balance >= total;

  const send = async () => {
    if (!sel || busy) return;
    setBusy(true);
    try {
      const r = await axios.post(`${API}/credits/gift`, { live_id: liveId, gift_id: sel.id, quantity: qty, currency: cur, ...(target && target.role !== "host" ? { to_user_id: target.id } : {}) }, { headers });
      setWallet((w) => ({ ...w, balance_minor: r.data.balance_minor, octo: w?.octo ? { ...w.octo, A: { ...w.octo.A, amount: r.data.balances.A }, B: { ...w.octo.B, amount: r.data.balances.B }, C: { ...w.octo.C, amount: r.data.balances.C } } : w?.octo }));
      if (!combo) brunoToast.success(`${__t("Enviaste")} ${sel.emoji || "🎁"} ${giftNameFor(sel.name, cur)} ×${qty}`, { description: `${fmtOcto(r.data.total, cur)} · ${__t("el creador recibe")} ${fmtOcto(r.data.creator_received, cur)} (${catalog?.creator_pct ?? 70} %)` });
      onSent?.(r.data);
      // combo: el botón queda latiendo 3 s para volver a enviar con un toque
      setCombo((c) => c + qty); clearTimeout(comboTimer.current); comboTimer.current = setTimeout(() => setCombo(0), 3000);
    } catch (e) {
      const d = e?.response?.data?.detail;
      setCombo(0);
      if (d?.code === "credits_required") { if (d.currency === "A") setTopup(true); brunoToast.error(`Saldo insuficiente en ${OCTO_SHORT[d.currency || cur]}`, { description: `Tienes ${fmtOcto(d.balance, d.currency || cur)} y necesitas ${fmtOcto(d.needed, d.currency || cur)}.` }); load(); }
      else brunoToast.error(typeof d === "string" ? d : d?.message || "No se pudo enviar el regalo");
    } finally { setBusy(false); }
  };
  const buyPack = (pack) => checkout.pay({ kind: "credits", ref_id: liveId, option: pack.id });

  return (
    <div className="fixed inset-0 z-[70] flex items-end" data-testid="live-gift-sheet" onClick={onClose}>
      <div className="relative w-full rounded-t-[26px] border-t border-white/10 bg-[#141416]/95 text-white backdrop-blur-xl flex flex-col max-h-[64vh]" style={{ paddingBottom: "calc(var(--safe-bottom) + 10px)", maxWidth: 560, marginInline: "auto" }} onClick={(e) => e.stopPropagation()} {...drag}>
        <div className="flex justify-center pt-2"><div className="h-1 w-9 rounded-full bg-white/25" /></div>
        {/* destinatario */}
        {recipients.length > 1 && (
          <div className="flex gap-2 px-3 pt-2 overflow-x-auto no-scrollbar" data-testid="gift-recipients">
            <span className="shrink-0 self-center text-[11px] text-white/60">{__t("Para")}</span>
            {recipients.map((r) => (
              <button key={r.id} onClick={() => canGet(r) ? setTo(r.id) : brunoToast.info(__t("Esta persona aún no activó sus Octo (falta confirmar su cuenta bancaria)"))} aria-disabled={!canGet(r)} className={`shrink-0 h-8 pl-1 pr-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 ${!canGet(r) ? "opacity-40 " : ""}${target?.id === r.id ? "bg-[#FF7000] text-white" : "bg-white/10"}`} data-testid={`gift-to-${r.id}`} aria-pressed={target?.id === r.id}>
                <span className="w-6 h-6 rounded-full bg-white/20 grid place-items-center">{r.role === "host" ? <Crown className="w-3.5 h-3.5" /> : r.role === "rival" ? <Swords className="w-3.5 h-3.5" /> : r.mode === "audio" ? <Mic className="w-3.5 h-3.5" /> : <Video className="w-3.5 h-3.5" />}</span>
                <span className="truncate max-w-[110px]">{r.name || "BRUNO"}</span>
              </button>
            ))}
          </div>
        )}
        {targetBlocked && <p className="mx-3 mt-2 rounded-xl bg-white/10 px-3 py-2 text-[11px] text-white/80" data-testid="gift-target-notice">🔒 {target?.name} · {__t("Esta persona aún no activó sus Octo (falta confirmar su cuenta bancaria)")}</p>}
        <div className="flex items-center gap-2 px-3 pt-2">
          <div className="flex gap-1 overflow-x-auto no-scrollbar" data-testid="gift-categories">
            {cats.map((c) => <button key={c} onClick={() => setCat(c)} className={`shrink-0 h-8 px-3 rounded-full text-xs font-bold ${cat === c ? "bg-white text-[#141416]" : "bg-white/10 text-white/80"}`} data-testid={`gift-cat-${c}`}>{__t(CAT_LABEL[c] || c)}</button>)}
          </div>
        </div>
        {!catalog ? <Loader2 className="w-5 h-5 animate-spin mx-auto my-8" /> : (
          <div className="overflow-y-auto no-scrollbar px-3 pt-2 grid grid-cols-4 gap-1.5 min-h-[180px]" data-testid="gift-catalog">
            {list.map((g) => (
              <button key={g.id} onClick={() => { setSel(g); setQty(1); setCombo(0); }} disabled={!accepts(g)} title={accepts(g) ? g.name : `Solo acepta ${(g.accepted || []).map((c) => OCTO_SHORT[c]).join(", ")}`}
                className={`relative h-[92px] rounded-2xl flex flex-col items-center justify-center gap-0.5 disabled:opacity-35 transition-transform active:scale-95 ${sel?.id === g.id ? "bg-[#FF7000]/25 ring-2 ring-[#FF7000]" : `bg-white/[0.06] ${TIER_RING[g.tier] || ""}`}`} data-testid={`gift-${g.id}`} aria-pressed={sel?.id === g.id}>
                {g.featured && <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 text-[8px] font-black bg-amber-400 text-black rounded-full px-1.5 leading-3" data-testid={`gift-featured-${g.id}`}>{__t("★ Destacado")}</span>}
                {(g.tier === "xl" || g.tier === "mega") && <span className="absolute top-1 right-1 text-[8px] font-black rounded-full px-1 leading-3 bg-gradient-to-r from-[#FF7000] to-[#FFD23F] text-black">{g.tier === "mega" ? "MEGA" : "XL"}</span>}
                {g.image_url ? <img src={g.image_url} alt="" className="w-9 h-9 object-contain" /> : <span className={`leading-none ${sel?.id === g.id ? "text-[34px]" : "text-3xl"}`}>{g.emoji}</span>}
                <span className="text-[10px] font-semibold leading-tight truncate max-w-full px-1 text-white/90" data-testid={`gift-name-${g.id}`}>{__t(giftNameFor(g.name, cur))}</span>
                <span className="text-[10px] font-bold text-amber-300 leading-4 inline-flex items-center gap-0.5" data-testid={`gift-price-${g.id}`}>{accepts(g) ? fmtOcto(priceOf(g), cur) : "—"}</span>
              </button>
            ))}
          </div>
        )}
        {/* barra inferior: moneda, saldo, cantidad y enviar */}
        <div className="px-3 pt-2 space-y-2">
          <div className="flex items-center gap-1.5" data-testid="gift-currency-switch">
            {["A", "B", "C"].map((c) => (
              <button key={c} onClick={() => setCur(c)} className={`h-8 px-2.5 rounded-full text-[11px] font-bold ${cur === c ? "bg-white text-[#141416]" : "bg-white/10 text-white/80"}`} data-testid={`gift-currency-${c}`} aria-pressed={cur === c}>
                {OCTO_SHORT[c].replace("Octo ", "")} <span className="font-normal opacity-70" data-testid={`gift-balance-${c}`}>{wallet ? fmtOcto(balances[c], c) : "…"}</span>
              </button>
            ))}
            <span className="ml-auto inline-flex items-center gap-1 text-[11px] font-semibold text-white/70" data-testid="gift-balance" title={cur === "A" && wallet ? fmtMoney(balance / 100) : ""}><Wallet className="w-3.5 h-3.5" /> {wallet ? fmtOcto(balance, cur) : "…"}</span>
            {cur === "A" && <button onClick={() => setTopup((t) => !t)} className="h-8 px-3 rounded-full bg-[#FF7000] text-white text-[11px] font-bold" data-testid="gift-topup-toggle">{__t("Recargar")}</button>}
          </div>
          {topup && wallet && cur === "A" && (
            <div className="grid grid-cols-4 gap-1.5" data-testid="gift-packs">
              {wallet.packs.map((p) => <button key={p.id} onClick={() => buyPack(p)} disabled={checkout.busy} className="h-12 rounded-xl bg-white/10 text-xs font-bold leading-tight" data-testid={`gift-pack-${p.id}`}>{fmtOcto(p.usd, "A")}<span className="block text-[9px] font-normal text-white/60">{fmtMoney(p.usd / 100)}</span></button>)}
              <p className="col-span-4 text-[10px] text-white/60">{__t("100 Octo Oro = 1 USD. Pago seguro con tarjeta (Stripe). Volverás a este live al terminar.")}</p>
            </div>
          )}
          {sel && (
            <div className="flex items-center gap-2" data-testid="gift-confirm-row">
              <div className="flex gap-1">{QTYS.map((n) => <button key={n} onClick={() => setQty(n)} className={`w-9 h-9 rounded-full text-[11px] font-black ${qty === n ? "bg-white text-[#141416]" : "bg-white/10"}`} data-testid={n === 1 ? "gift-qty" : `gift-qty-${n}`} aria-pressed={qty === n}>×{n}</button>)}</div>
              <div className="ml-auto text-right leading-tight"><p className="text-sm font-black" data-testid="gift-total">{fmtOcto(total, cur)}</p>{cur === "A" && <p className="text-[9px] text-white/60">{fmtMoney(total / 100)}</p>}</div>
              {targetBlocked && <span className="text-[11px] text-white/70 mr-2" data-testid="gift-target-inactive">{__t("Aún no activó sus Octo")}</span>}
              <button onClick={send} disabled={busy || !enough || targetBlocked} className={`relative h-11 min-w-[112px] px-4 rounded-full text-white text-sm font-black disabled:opacity-50 ${combo ? "bg-gradient-to-r from-[#FF7000] to-[#FFD23F] animate-pulse" : "bg-[#FF7000]"}`} data-testid="gift-send-btn">
                {busy && !combo ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : !enough ? `Sin ${OCTO_SHORT[cur]}` : combo ? `${__t("Combo")} ×${combo}` : __t("Enviar")}
              </button>
            </div>
          )}
          {catalog && <p className="text-[10px] text-white/50" data-testid="gift-split-note">{__t("El creador recibe el {pct} % en el mismo Octo con el que pagas (Oro, Plata o Bronce); BRUNO retiene el {fee} %. Cada regalo guarda el precio y la comisión del momento.").replace("{pct}", String(catalog.creator_pct ?? 100 - catalog.bruno_fee_pct)).replace("{fee}", String(catalog.bruno_fee_pct))}</p>}
        </div>
      </div>
    </div>
  );
}
