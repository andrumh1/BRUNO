import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import { ArrowDownLeft, ArrowUpRight, Copy, Download, Loader2, RotateCcw, Search, Send, X } from "lucide-react";
import { t as __t, numberLocale } from "@/contexts/LanguageContext";
import { brunoToast } from "@/components/bruno/BrunoToast";
import { fmtOcto, usdOfA } from "@/components/octo/octoFormat";
import { API, CARD_THEME, CATEGORY, CURS, amountText, categoryOf, dayLabel, downloadCSV, headersOf } from "./bankUtils";

const STATUS = { pending: "En espera", processing: "Procesando", transferred: "Transferido", available: "Disponible", paid: "Pagado" };

export function MoveRow({ h, onOpen }) {
  const th = CARD_THEME[h.currency] || CARD_THEME.A;
  const cat = categoryOf(h.kind, h.amount);
  const pos = h.amount > 0;
  return (
    <li>
      <button type="button" onClick={() => onOpen?.(h)} className="w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-muted/50 transition-colors" data-testid={`octo-move-${h.id}`}>
        <span className="relative w-10 h-10 shrink-0 rounded-2xl grid place-items-center" style={{ background: `${CATEGORY[cat]?.color}1a`, color: CATEGORY[cat]?.color }}>
          {pos ? <ArrowDownLeft className="w-[18px] h-[18px]" /> : <ArrowUpRight className="w-[18px] h-[18px]" />}
          <span className="absolute -bottom-1 -right-1 w-5 h-3.5 rounded-[4px] border border-white/70 shadow" style={{ background: th.bg }} title={__t(th.name)} data-testid={`octo-move-cur-${h.id}`} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{h.concept}</span>
          <span className="block text-[11px] text-muted-foreground truncate">{__t(CATEGORY[cat]?.label)} · {new Date(h.created_at).toLocaleTimeString(numberLocale(), { hour: "2-digit", minute: "2-digit" })}{h.status && STATUS[h.status] && h.status !== "available" && h.status !== "paid" ? ` · ${__t(STATUS[h.status])}` : ""}</span>
        </span>
        <span className="text-right shrink-0">
          <span className={`block text-sm font-black tabular-nums ${pos ? "text-emerald-600" : h.amount < 0 ? "text-foreground" : "text-muted-foreground"}`} data-testid={`octo-move-amount-${h.id}`}>{pos ? "+" : ""}{fmtOcto(h.amount, h.currency)}</span>
          {h.currency === "A" && <span className="block text-[10px] text-muted-foreground tabular-nums">{usdOfA(h.amount)}</span>}
        </span>
      </button>
    </li>
  );
}

export function MoveDetail({ h, onClose, onRepeat, onRequest }) {
  if (!h) return null;
  const th = CARD_THEME[h.currency] || CARD_THEME.A;
  const cat = categoryOf(h.kind, h.amount);
  const who = h.kind === "transfer_out" ? h.ref?.to_username : h.kind === "transfer_in" ? h.ref?.from_username : null;
  const rows = [[__t("Tarjeta Octo"), __t(th.name)], [__t("Categoría"), __t(CATEGORY[cat]?.label)], [__t("Fecha"), new Date(h.created_at).toLocaleString(numberLocale())],
    who && [h.amount < 0 ? __t("Para") : __t("De"), `@${who}`], h.status && [__t("Estado"), __t(STATUS[h.status] || h.status)], [__t("Referencia"), h.ref?.transfer_id || h.ref?.order_id || h.id]].filter(Boolean);
  return createPortal(
    <div className="fixed inset-0 z-[300] flex items-end sm:items-center sm:justify-center" style={{ paddingBottom: "var(--content-bottom, 0px)" }} onClick={onClose} data-testid="octo-move-detail">
      <div className="absolute inset-0 bg-black/50" />
      <div className="relative w-full sm:max-w-md bg-background rounded-t-[28px] sm:rounded-3xl border p-5 space-y-4 max-h-[calc(90dvh-var(--content-bottom,0px))] overflow-y-auto" style={{ paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-3">
          <span className="w-14 h-9 rounded-lg shadow shrink-0" style={{ background: th.bg }} />
          <div className="flex-1 min-w-0"><p className="font-bold truncate">{h.concept}</p><p className="text-xs text-muted-foreground">{__t(CATEGORY[cat]?.label)}</p></div>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-muted grid place-items-center shrink-0" aria-label={__t("Cerrar")}><X className="w-4 h-4" /></button>
        </div>
        <p className={`text-3xl font-black tabular-nums text-center ${h.amount > 0 ? "text-emerald-600" : ""}`}>{h.amount > 0 ? "+" : ""}{amountText(h.amount, h.currency)}</p>
        <dl className="rounded-2xl border divide-y text-sm">
          {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-3 px-3 py-2"><dt className="text-muted-foreground">{k}</dt><dd className="font-semibold text-right break-all">{v}</dd></div>)}
        </dl>
        <div className="flex gap-2">
          <button onClick={() => { navigator.clipboard?.writeText(`${h.concept} · ${amountText(h.amount, h.currency)} · ${new Date(h.created_at).toLocaleString(numberLocale())} · ${h.ref?.transfer_id || h.id}`); brunoToast.success(__t("Comprobante copiado")); }} className="flex-1 h-10 rounded-full bg-muted text-sm font-semibold flex items-center justify-center gap-1.5"><Copy className="w-4 h-4" /> {__t("Comprobante")}</button>
          {who && h.amount < 0 && <button onClick={() => { onRepeat?.(who, h.currency, Math.abs(h.amount)); onClose(); }} className="flex-1 h-10 rounded-full bg-[#FF7000] text-white text-sm font-bold flex items-center justify-center gap-1.5"><RotateCcw className="w-4 h-4" /> {__t("Repetir")}</button>}
          {who && h.amount > 0 && <button onClick={() => { onRequest?.(who, h.currency); onClose(); }} className="flex-1 h-10 rounded-full bg-[#FF7000] text-white text-sm font-bold flex items-center justify-center gap-1.5"><Send className="w-4 h-4" /> {__t("Enviarle")}</button>}
        </div>
      </div>
    </div>, document.body);
}

export default function OctoMovements({ token, initial = [], cur: curProp = "all", onRepeat, onSendTo }) {
  const [rows, setRows] = useState(initial);
  const [loading, setLoading] = useState(true);
  const [cur, setCur] = useState(curProp);
  const [cat, setCat] = useState("all");
  const [dir, setDir] = useState("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(null);
  useEffect(() => { setCur(curProp); }, [curProp]);
  useEffect(() => {
    let alive = true;
    axios.get(`${API}/octo/history`, { params: { limit: 300 }, headers: headersOf(token) }).then((r) => alive && Array.isArray(r.data) && setRows(r.data)).catch(() => {}).finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [token]);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return rows.filter((h) => (cur === "all" || h.currency === cur) && (dir === "all" || (dir === "in" ? h.amount > 0 : h.amount < 0)) && (cat === "all" || categoryOf(h.kind, h.amount) === cat)
      && (!s || `${h.concept} ${h.ref?.to_username || ""} ${h.ref?.from_username || ""}`.toLowerCase().includes(s)));
  }, [rows, cur, cat, dir, q]);
  const groups = useMemo(() => { const g = []; let last = ""; for (const h of list) { const k = new Date(h.created_at).toDateString(); if (k !== last) { g.push({ key: k, label: dayLabel(h.created_at), items: [] }); last = k; } g[g.length - 1].items.push(h); } return g; }, [list]);
  const cats = useMemo(() => [...new Set(rows.map((h) => categoryOf(h.kind, h.amount)))], [rows]);
  const exportCsv = () => downloadCSV(`octo-movimientos-${new Date().toISOString().slice(0, 10)}.csv`, [
    [__t("Fecha"), __t("Tarjeta Octo"), __t("Concepto"), __t("Categoría"), __t("Monto"), "USD", __t("Estado"), __t("Referencia")],
    ...list.map((h) => [new Date(h.created_at).toISOString(), CARD_THEME[h.currency]?.name, h.concept, CATEGORY[categoryOf(h.kind, h.amount)]?.label, h.amount, h.currency === "A" ? (h.amount / 100).toFixed(2) : "", h.status || "", h.ref?.transfer_id || h.id]),
  ]);
  return (
    <div className="space-y-3" data-testid="octo-movements">
      <div className="flex gap-2">
        <label className="flex-1 min-w-0 h-10 rounded-full bg-muted flex items-center gap-2 px-3"><Search className="w-4 h-4 text-muted-foreground shrink-0" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={__t("Buscar concepto o @usuario")} className="bg-transparent outline-none text-sm flex-1 min-w-0" data-testid="octo-move-search" /></label>
        <button onClick={exportCsv} className="h-10 px-3 rounded-full border text-sm font-semibold flex items-center gap-1.5 shrink-0" data-testid="octo-move-csv"><Download className="w-4 h-4" /><span className="hidden sm:inline">CSV</span></button>
      </div>
      <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1" style={{ scrollbarWidth: "none" }} data-testid="octo-history-filter">
        {["all", ...CURS].map((f) => <button key={f} onClick={() => setCur(f)} className={`h-8 px-3 rounded-full text-xs font-bold shrink-0 flex items-center gap-1.5 ${cur === f ? "bg-[#FF7000] text-white" : "bg-muted"}`} data-testid={`octo-filter-${f}`}>{f !== "all" && <span className="w-4 h-3 rounded-[3px]" style={{ background: CARD_THEME[f].bg }} />}{f === "all" ? __t("Todas") : __t(CARD_THEME[f].name)}</button>)}
        <span className="w-px bg-border shrink-0 mx-1" />
        {[["all", "Todo"], ["in", "Entradas"], ["out", "Salidas"]].map(([k, l]) => <button key={k} onClick={() => setDir(k)} className={`h-8 px-3 rounded-full text-xs font-bold shrink-0 ${dir === k ? "bg-foreground text-background" : "bg-muted"}`}>{__t(l)}</button>)}
      </div>
      {cats.length > 1 && (
        <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1" style={{ scrollbarWidth: "none" }}>
          <button onClick={() => setCat("all")} className={`h-7 px-2.5 rounded-full text-[11px] font-semibold shrink-0 border ${cat === "all" ? "border-[#FF7000] text-[#FF7000]" : ""}`}>{__t("Todas las categorías")}</button>
          {cats.map((k) => <button key={k} onClick={() => setCat(k)} className={`h-7 px-2.5 rounded-full text-[11px] font-semibold shrink-0 border flex items-center gap-1 ${cat === k ? "border-[#FF7000] text-[#FF7000]" : ""}`}><span className="w-2 h-2 rounded-full" style={{ background: CATEGORY[k]?.color }} />{__t(CATEGORY[k]?.label)}</button>)}
        </div>
      )}
      {loading && rows.length === 0 ? <div className="grid place-items-center py-12"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
        : list.length === 0 ? <p className="text-sm text-muted-foreground text-center py-10" data-testid="octo-history-empty">{rows.length ? __t("Ningún movimiento coincide con los filtros.") : __t("Aún no hay movimientos.")}</p>
        : (
          <div className="space-y-3" data-testid="octo-history">
            {groups.map((g) => (
              <section key={g.key}>
                <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground px-1 mb-1 first-letter:uppercase">{g.label}</p>
                <ul className="divide-y rounded-2xl border bg-card overflow-hidden">{g.items.map((h) => <MoveRow key={`${h.source}-${h.id}`} h={h} onOpen={setOpen} />)}</ul>
              </section>
            ))}
          </div>
        )}
      {open && <MoveDetail h={open} onClose={() => setOpen(null)} onRepeat={onRepeat} onRequest={onSendTo} />}
    </div>
  );
}
