import React, { useEffect, useState } from "react";
import axios from "axios";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Calculator, Download, FileText, Landmark, Loader2, Printer, Receipt } from "lucide-react";
import { t as __t, numberLocale } from "@/contexts/LanguageContext";
import { fmtOcto, usdOfA } from "@/components/octo/octoFormat";
import { API, CARD_THEME, CATEGORY, CURS, downloadCSV, headersOf, monthLabel } from "./bankUtils";

function Statement({ token }) {
  const [month, setMonth] = useState("");
  const [d, setD] = useState(null);
  useEffect(() => {
    let alive = true; setD(null);
    axios.get(`${API}/octo/bank/statement`, { params: month ? { month } : {}, headers: headersOf(token) }).then((r) => { if (alive) { setD(r.data); if (!month) setMonth(r.data.month); } }).catch(() => alive && setD({ error: true }));
    return () => { alive = false; };
  }, [month, token]);
  const csv = () => downloadCSV(`extracto-octo-${d.month}.csv`, [
    [`${__t("Extracto Octo")} · ${monthLabel(d.month)} · @${d.username || ""}`], [],
    [__t("Tarjeta Octo"), __t("Saldo inicial"), __t("Entradas"), __t("Salidas"), __t("Saldo final")],
    ...CURS.map((c) => [CARD_THEME[c].name, d.opening[c], d.totals[c].in, d.totals[c].out, d.closing[c]]), [],
    [__t("Fecha"), __t("Tarjeta Octo"), __t("Concepto"), __t("Categoría"), __t("Monto"), "USD", __t("Referencia")],
    ...d.movements.map((h) => [new Date(h.created_at).toISOString(), CARD_THEME[h.currency]?.name, h.concept, CATEGORY[h.category]?.label, h.amount, h.currency === "A" ? (h.amount / 100).toFixed(2) : "", h.ref?.transfer_id || h.id]),
  ]);
  return (
    <section className="rounded-3xl border bg-card p-4 sm:p-5 space-y-3 ob-print" data-testid="octo-statement">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-bold flex items-center gap-2"><FileText className="w-4 h-4 text-primary" /> {__t("Extracto mensual")}</p>
        {d?.months && <select value={month} onChange={(e) => setMonth(e.target.value)} className="ml-auto h-9 rounded-full border bg-background px-3 text-sm font-semibold capitalize ob-noprint" data-testid="octo-statement-month">{d.months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}</select>}
      </div>
      {!d ? <div className="grid place-items-center py-10"><Loader2 className="w-5 h-5 animate-spin" /></div> : d.error ? <p className="text-sm text-destructive">{__t("No se pudo cargar el extracto")}</p> : (
        <>
          <p className="text-xs text-muted-foreground capitalize">{monthLabel(d.month)} · @{d.username} · {__t("generado")} {new Date(d.generated_at).toLocaleString(numberLocale())}</p>
          <div className="overflow-x-auto -mx-1 px-1">
            <table className="w-full text-sm min-w-[460px]">
              <thead><tr className="text-[11px] text-muted-foreground text-left"><th className="py-1.5 font-semibold">{__t("Tarjeta Octo")}</th><th className="text-right font-semibold">{__t("Saldo inicial")}</th><th className="text-right font-semibold">{__t("Entradas")}</th><th className="text-right font-semibold">{__t("Salidas")}</th><th className="text-right font-semibold">{__t("Saldo final")}</th></tr></thead>
              <tbody className="divide-y">{CURS.map((c) => (
                <tr key={c} data-testid={`octo-statement-row-${c}`}>
                  <td className="py-2"><span className="inline-flex items-center gap-2 font-semibold"><span className="w-7 h-[18px] rounded-[4px]" style={{ background: CARD_THEME[c].bg }} />{__t(CARD_THEME[c].name)}</span></td>
                  <td className="text-right tabular-nums">{fmtOcto(d.opening[c], c)}</td>
                  <td className="text-right tabular-nums text-emerald-600">+{fmtOcto(d.totals[c].in, c)}</td>
                  <td className="text-right tabular-nums">-{fmtOcto(d.totals[c].out, c)}</td>
                  <td className="text-right tabular-nums font-black">{fmtOcto(d.closing[c], c)}{c === "A" && <span className="block text-[10px] text-muted-foreground font-semibold">{usdOfA(d.closing[c])}</span>}</td>
                </tr>))}</tbody>
            </table>
          </div>
          <details className="rounded-2xl border" open={d.movements.length <= 12}>
            <summary className="px-3 py-2 text-sm font-semibold cursor-pointer">{d.movements.length} {__t("movimientos del mes")}</summary>
            <ul className="divide-y text-xs max-h-80 overflow-y-auto">{d.movements.map((h) => (
              <li key={`${h.source}-${h.id}`} className="flex items-center gap-2 px-3 py-1.5"><span className="w-5 h-3.5 rounded-[3px] shrink-0" style={{ background: CARD_THEME[h.currency]?.bg }} /><span className="w-20 shrink-0 text-muted-foreground tabular-nums">{new Date(h.created_at).toLocaleDateString(numberLocale(), { day: "2-digit", month: "2-digit" })}</span><span className="flex-1 min-w-0 truncate">{h.concept}</span><b className={`tabular-nums ${h.amount > 0 ? "text-emerald-600" : ""}`}>{h.amount > 0 ? "+" : ""}{fmtOcto(h.amount, h.currency)}</b></li>))}</ul>
          </details>
          <div className="flex gap-2 ob-noprint">
            <button onClick={csv} className="flex-1 h-10 rounded-full border text-sm font-semibold flex items-center justify-center gap-1.5" data-testid="octo-statement-csv"><Download className="w-4 h-4" /> CSV / Excel</button>
            <button onClick={() => window.print()} className="flex-1 h-10 rounded-full bg-[#FF7000] text-white text-sm font-bold flex items-center justify-center gap-1.5" data-testid="octo-statement-print"><Printer className="w-4 h-4" /> {__t("Imprimir / PDF")}</button>
          </div>
        </>
      )}
    </section>
  );
}

function Taxes({ token }) {
  const [year, setYear] = useState(null);
  const [d, setD] = useState(null);
  const [rate, setRate] = useState(() => { try { return Number(localStorage.getItem("octo_tax_rate")) || 10; } catch { return 10; } });
  useEffect(() => {
    let alive = true; setD(null);
    axios.get(`${API}/octo/bank/tax`, { params: year ? { year } : {}, headers: headersOf(token) }).then((r) => { if (alive) { setD(r.data); if (!year) setYear(r.data.year); } }).catch(() => alive && setD({ error: true }));
    return () => { alive = false; };
  }, [year, token]);
  useEffect(() => { try { localStorage.setItem("octo_tax_rate", String(rate)); } catch { /* ignore */ } }, [rate]);
  if (!d) return <section className="rounded-3xl border bg-card p-5 grid place-items-center"><Loader2 className="w-5 h-5 animate-spin" /></section>;
  if (d.error) return <section className="rounded-3xl border bg-card p-5 text-sm text-destructive">{__t("No se pudo cargar el resumen fiscal")}</section>;
  const t = d.totals;
  const reserve = Math.round((t.income * rate) / 100);
  const monthTick = (m) => new Date(`${m}-15T12:00:00`).toLocaleDateString(numberLocale(), { month: "short" });
  const csv = () => downloadCSV(`resumen-fiscal-octo-${d.year}.csv`, [
    [`${__t("Resumen fiscal Octo Oro")} ${d.year} (USD)`], [],
    [__t("Ingresos"), (t.income / 100).toFixed(2)], [__t("Retiros a banco"), (t.withdrawn / 100).toFixed(2)], [__t("Comisiones"), (t.fees / 100).toFixed(2)], [__t("Recargas"), (t.topups / 100).toFixed(2)],
    [__t("Gastado en BRUNO"), (t.spent / 100).toFixed(2)], [__t("Transferencias recibidas"), (t.transfers_in / 100).toFixed(2)], [__t("Transferencias enviadas"), (t.transfers_out / 100).toFixed(2)], [], [__t("Mes"), __t("Ingresos"), __t("Retiros")],
    ...d.monthly.map((m) => [m.month, (m.income / 100).toFixed(2), (m.withdrawn / 100).toFixed(2)]), [], [__t("Fuente"), "USD"], ...d.sources.map((s) => [s.label, (s.amount / 100).toFixed(2)]), [], [d.notice],
  ]);
  const tiles = [[__t("Ingresos del año"), t.income, "text-emerald-600"], [__t("Retirado a banco"), t.withdrawn, ""], [__t("Comisiones pagadas"), t.fees, "text-rose-600"], [__t("Gastado en BRUNO"), t.spent, ""]];
  return (
    <section className="rounded-3xl border bg-card p-4 sm:p-5 space-y-4" data-testid="octo-tax">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-bold flex items-center gap-2"><Landmark className="w-4 h-4 text-primary" /> {__t("Impuestos · Octo Oro")}</p>
        <select value={year || ""} onChange={(e) => setYear(Number(e.target.value))} className="ml-auto h-9 rounded-full border bg-background px-3 text-sm font-semibold" data-testid="octo-tax-year">{d.years.map((y) => <option key={y} value={y}>{y}</option>)}</select>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">{tiles.map(([l, v, tone]) => <div key={l} className="rounded-2xl bg-muted/60 p-3 min-w-0"><p className="text-[11px] text-muted-foreground truncate">{l}</p><p className={`text-lg font-black tabular-nums truncate ${tone}`}>{usdOfA(v)}</p></div>)}</div>
      <div className="h-48">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={d.monthly} margin={{ top: 4, right: 4, left: -16, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.08} vertical={false} />
            <XAxis dataKey="month" tickFormatter={monthTick} tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
            <YAxis tickFormatter={(n) => `$${Math.round(n / 100)}`} tick={{ fontSize: 10 }} width={44} axisLine={false} tickLine={false} />
            <Tooltip formatter={(v) => usdOfA(v)} labelFormatter={monthTick} />
            <Bar dataKey="income" name={__t("Ingresos")} fill="#D4A63A" radius={[4, 4, 0, 0]} />
            <Bar dataKey="withdrawn" name={__t("Retiros")} fill="#FF7000" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      {d.sources.length > 0 && (
        <div><p className="text-xs font-bold mb-1.5 flex items-center gap-1.5"><Receipt className="w-3.5 h-3.5" /> {__t("Ingresos por fuente")}</p>
          <ul className="rounded-2xl border divide-y text-sm">{d.sources.map((s) => <li key={s.label} className="flex justify-between gap-3 px-3 py-2"><span className="truncate">{s.label}</span><b className="tabular-nums">{usdOfA(s.amount)}</b></li>)}</ul></div>
      )}
      <div className="rounded-2xl border border-[#FF7000]/40 bg-[#FF7000]/5 p-3 sm:p-4 space-y-2" data-testid="octo-tax-plan">
        <p className="text-sm font-bold flex items-center gap-2"><Calculator className="w-4 h-4 text-[#FF7000]" /> {__t("Plan de impuestos (estimado)")}</p>
        <p className="text-xs text-muted-foreground">{__t("Elige el porcentaje que crees que te corresponde y te decimos cuánto conviene apartar. Es solo una guía.")}</p>
        <div className="flex items-center gap-3">
          <input type="range" min="0" max="45" step="1" value={rate} onChange={(e) => setRate(Number(e.target.value))} className="flex-1 accent-[#FF7000]" data-testid="octo-tax-rate" />
          <b className="w-12 text-right tabular-nums">{rate}%</b>
        </div>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-xl bg-background p-2.5"><p className="text-[11px] text-muted-foreground">{__t("Apartar este año")}</p><p className="font-black tabular-nums text-[#FF7000]" data-testid="octo-tax-reserve">{usdOfA(reserve)}</p></div>
          <div className="rounded-xl bg-background p-2.5"><p className="text-[11px] text-muted-foreground">{__t("Por mes (promedio)")}</p><p className="font-black tabular-nums">{usdOfA(Math.round(reserve / 12))}</p></div>
        </div>
      </div>
      <p className="text-[11px] text-muted-foreground leading-relaxed">{__t(d.notice)} {__t("BRUNO no es asesor tributario ni presenta declaraciones por ti.")}</p>
      <button onClick={csv} className="w-full h-10 rounded-full border text-sm font-semibold flex items-center justify-center gap-1.5" data-testid="octo-tax-csv"><Download className="w-4 h-4" /> {__t("Descargar resumen para tu contador")}</button>
    </section>
  );
}

export default function OctoReports({ token }) {
  return <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start [&>*]:min-w-0" data-testid="octo-reports"><Statement token={token} /><Taxes token={token} /></div>;
}
