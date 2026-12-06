import React, { useEffect, useState } from "react";
import axios from "axios";
import { Loader2, Minus, Plus, Wallet, X } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { useBrunoCheckout, fmtMoney } from "@/hooks/useBrunoCheckout";
import { t as __t } from "@/contexts/LanguageContext";
import { OCTO_SHORT, fmtOcto } from "@/components/octo/octoFormat";

// El nombre del regalo sigue la moneda de la pestaña: «Pulpo Dorado» (Oro) → «Pulpo Plateado» (Plata) → «Pulpo de Bronce» (Bronce). Precios y reparto no cambian.
const ADJ = { A: ["Dorado", "Dorada", "de Oro"], B: ["Plateado", "Plateada", "de Plata"], C: ["de Bronce", "de Bronce", "de Bronce"] };
export const giftNameFor = (name, cur) => {
  if (!name || !ADJ[cur]) return name || "";
  return name.replace(/\b(dorado|plateado|de bronce|de oro|de plata)\b/i, (w) => (/a$/i.test(w) && !/bronce|oro|plata/i.test(w) ? ADJ[cur][1] : /^de /i.test(w) ? ADJ[cur][2] : ADJ[cur][0])).replace(/\b(dorada|plateada)\b/i, ADJ[cur][1]);
};
const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

/** Regalos pagados con Octo Oro (100 Oro = 1 USD), Plata o Bronce: el creador recibe la misma moneda menos el corte de plataforma. Débito atómico en servidor. */
export default function LiveGiftSheet({ liveId, onClose, onSent }) {
  const { token } = useAuth();
  const headers = { Authorization: `Bearer ${token}` };
  const checkout = useBrunoCheckout();
  const [catalog, setCatalog] = useState(null);
  const [wallet, setWallet] = useState(null);
  const [cur, setCur] = useState("A");
  const [sel, setSel] = useState(null);
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [topup, setTopup] = useState(false);

  const load = () => Promise.all([axios.get(`${API}/credits/gifts`, { params: { live_id: liveId } }), axios.get(`${API}/credits/wallet`, { headers })]).then(([g, w]) => { setCatalog(g.data); setWallet(w.data); }).catch(() => brunoToast.error(__t("No se pudo cargar el catálogo")));
  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  const balances = wallet?.octo ? { A: wallet.octo.A.amount, B: wallet.octo.B.amount, C: wallet.octo.C.amount } : { A: wallet?.balance_minor ?? 0, B: 0, C: 0 };
  const priceOf = (g) => (g.prices ? g.prices[cur] : g.price_minor) * 1;
  const accepts = (g) => !g.custom || (g.accepted || []).includes(cur);
  useEffect(() => { if (sel && !accepts(sel)) setSel(null); /* eslint-disable-next-line */ }, [cur]);
  const GiftTile = ({ g }) => (
    <button key={g.id} onClick={() => { setSel(g); setQty(1); }} disabled={!accepts(g)} title={accepts(g) ? g.name : `Solo acepta ${(g.accepted || []).map((c) => OCTO_SHORT[c]).join(", ")}`} className={`relative h-[74px] rounded-2xl flex flex-col items-center justify-center gap-0.5 disabled:opacity-35 ${sel?.id === g.id ? "bg-primary/20 ring-2 ring-primary" : g.featured ? "bg-amber-500/15 ring-1 ring-amber-400/60" : "bg-foreground/[0.05]"}`} data-testid={`gift-${g.id}`} aria-pressed={sel?.id === g.id}>
      {g.featured && <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 text-[8px] font-black bg-amber-400 text-black rounded-full px-1.5 leading-3" data-testid={`gift-featured-${g.id}`}>{__t("★ Destacado")}</span>}
      {g.image_url ? <img src={g.image_url} alt="" className="w-8 h-8 object-contain" /> : <span className="text-2xl leading-none">{g.emoji}</span>}
      <span className="text-[10px] font-semibold leading-tight truncate max-w-full px-1" data-testid={`gift-name-${g.id}`}>{giftNameFor(g.name, cur)}</span>
      <span className="text-[10px] font-bold text-foreground/90 bg-background/70 rounded-full px-1.5 leading-4" data-testid={`gift-price-${g.id}`}>{accepts(g) ? fmtOcto(priceOf(g), cur) : "—"}</span>
    </button>
  );
  const total = sel ? priceOf(sel) * qty : 0;
  const balance = balances[cur] ?? 0;
  const enough = total > 0 && balance >= total;

  const send = async () => {
    if (!sel || busy) return;
    setBusy(true);
    try {
      const r = await axios.post(`${API}/credits/gift`, { live_id: liveId, gift_id: sel.id, quantity: qty, currency: cur }, { headers });
      setWallet((w) => ({ ...w, balance_minor: r.data.balance_minor, octo: w?.octo ? { ...w.octo, A: { ...w.octo.A, amount: r.data.balances.A }, B: { ...w.octo.B, amount: r.data.balances.B }, C: { ...w.octo.C, amount: r.data.balances.C } } : w?.octo }));
      brunoToast.success(`${__t("Enviaste")} ${sel.emoji || "🎁"} ${giftNameFor(sel.name, cur)} ×${qty}`, { description: `${fmtOcto(r.data.total, cur)} · ${__t("el creador recibe")} ${fmtOcto(r.data.creator_received, cur)} (${catalog?.creator_pct ?? 70} %)` });
      onSent?.(r.data); setSel(null); setQty(1);
    } catch (e) {
      const d = e?.response?.data?.detail;
      if (d?.code === "credits_required") { if (d.currency === "A") setTopup(true); brunoToast.error(`Saldo insuficiente en ${OCTO_SHORT[d.currency || cur]}`, { description: `Tienes ${fmtOcto(d.balance, d.currency || cur)} y necesitas ${fmtOcto(d.needed, d.currency || cur)}.` }); load(); }
      else brunoToast.error(typeof d === "string" ? d : d?.message || "No se pudo enviar el regalo");
    } finally { setBusy(false); }
  };
  const buyPack = (pack) => checkout.pay({ kind: "credits", ref_id: liveId, option: pack.id });

  return (
    <div className="absolute inset-0 z-[70] flex items-end" data-testid="live-gift-sheet" onClick={onClose}>
      <div className="absolute inset-0 bg-black/40" />
      <div className="relative w-full bruno-glass rounded-t-[28px] border-t p-4 space-y-3 max-h-[78vh] flex flex-col" style={{ paddingBottom: "calc(var(--safe-bottom) + 12px)" }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2">
          <p className="font-bold text-sm">{__t("Regalos")}</p>
          <span className="ml-auto inline-flex items-center gap-1 text-xs font-semibold rounded-full bg-primary/10 text-primary px-2.5 h-7" data-testid="gift-balance" title={cur === "A" && wallet ? fmtMoney(balance / 100) : ""}><Wallet className="w-3.5 h-3.5" /> {wallet ? fmtOcto(balance, cur) : "…"}</span>
          {cur === "A" && <button onClick={() => setTopup((t) => !t)} className="h-7 px-2.5 rounded-full bg-foreground/[0.06] text-xs font-semibold" data-testid="gift-topup-toggle">{__t("Recargar")}</button>}
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-foreground/[0.06] grid place-items-center" aria-label={__t("Cerrar")} data-testid="gift-close"><X className="w-4 h-4" /></button>
        </div>
        <div className="grid grid-cols-3 gap-1.5" data-testid="gift-currency-switch">
          {["A", "B", "C"].map((c) => (
            <button key={c} onClick={() => setCur(c)} className={`h-11 rounded-xl text-left px-2.5 leading-tight ${cur === c ? "bg-primary/15 ring-2 ring-primary" : "bg-foreground/[0.05]"}`} data-testid={`gift-currency-${c}`} aria-pressed={cur === c}>
              <span className="block text-[10px] font-semibold">{OCTO_SHORT[c]} <span className="font-normal text-muted-foreground">· {c === "A" ? "dinero" : c === "B" ? __t("interacción") : "views"}</span></span>
              <span className="block text-xs font-bold" data-testid={`gift-balance-${c}`}>{wallet ? fmtOcto(balances[c], c) : "…"}</span>
            </button>
          ))}
        </div>
        {topup && wallet && cur === "A" && (
          <div className="grid grid-cols-4 gap-1.5" data-testid="gift-packs">
            {wallet.packs.map((p) => <button key={p.id} onClick={() => buyPack(p)} disabled={checkout.busy} className="h-12 rounded-xl bg-foreground/[0.06] text-xs font-bold leading-tight" data-testid={`gift-pack-${p.id}`}>{fmtOcto(p.usd, "A")}<span className="block text-[9px] font-normal text-muted-foreground">{fmtMoney(p.usd / 100)}</span></button>)}
            <p className="col-span-4 text-[10px] text-muted-foreground">100 Octo Oro = 1 USD. Pago seguro con tarjeta (Stripe). Volverás a este live al terminar.</p>
          </div>
        )}
        {!catalog ? <Loader2 className="w-5 h-5 animate-spin mx-auto" /> : (
          <div className="overflow-y-auto no-scrollbar space-y-2" data-testid="gift-catalog">
            {catalog.custom?.length > 0 && (
              <div data-testid="gift-custom-section">
                <p className="text-[10px] font-semibold text-foreground/80 mb-1">{__t("★ Regalos de @")}{catalog.host?.username || "creador"}</p>
                <div className="grid grid-cols-4 gap-1.5">{catalog.custom.map((g) => <GiftTile key={g.id} g={g} />)}</div>
              </div>
            )}
            <div className="grid grid-cols-4 gap-1.5">{catalog.gifts.map((g) => <GiftTile key={g.id} g={g} />)}</div>
          </div>
        )}
        {sel && (
          <div className="rounded-2xl bg-foreground/[0.05] p-3 flex items-center gap-3" data-testid="gift-confirm-row">
            {sel.image_url ? <img src={sel.image_url} alt="" className="w-8 h-8 object-contain" /> : <span className="text-2xl">{sel.emoji}</span>}
            <div className="flex items-center gap-1">
              <button onClick={() => setQty((q) => Math.max(1, q - 1))} className="w-8 h-8 rounded-full bg-foreground/[0.08] grid place-items-center" aria-label={__t("Menos")} data-testid="gift-qty-minus"><Minus className="w-4 h-4" /></button>
              <span className="w-7 text-center text-sm font-bold" data-testid="gift-qty">{qty}</span>
              <button onClick={() => setQty((q) => Math.min(50, q + 1))} className="w-8 h-8 rounded-full bg-foreground/[0.08] grid place-items-center" aria-label={__t("Más")} data-testid="gift-qty-plus"><Plus className="w-4 h-4" /></button>
            </div>
            <div className="ml-auto text-right leading-tight"><p className="text-[10px] text-muted-foreground">{__t("Total")}</p><p className="text-sm font-bold" data-testid="gift-total">{fmtOcto(total, cur)}</p>{cur === "A" && <p className="text-[9px] text-muted-foreground">{fmtMoney(total / 100)}</p>}</div>
            <button onClick={send} disabled={busy || !enough} className="h-10 px-4 rounded-full bg-primary text-white text-xs font-bold disabled:opacity-50" data-testid="gift-send-btn">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : enough ? __t("Confirmar y enviar") : `Sin ${OCTO_SHORT[cur]} suficiente`}</button>
          </div>
        )}
        {catalog && <p className="text-[10px] text-muted-foreground" data-testid="gift-split-note">{__t("El creador recibe el {pct} % en el mismo Octo con el que pagas (Oro, Plata o Bronce); BRUNO retiene el {fee} %. Cada regalo guarda el precio y la comisión del momento.").replace("{pct}", String(catalog.creator_pct ?? 100 - catalog.bruno_fee_pct)).replace("{fee}", String(catalog.bruno_fee_pct))}</p>}
      </div>
    </div>
  );
}
