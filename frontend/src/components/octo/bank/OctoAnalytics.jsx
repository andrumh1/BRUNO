import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDownLeft, ArrowUpRight, Loader2, Send, TrendingDown, TrendingUp, Users } from "lucide-react";
import { t as __t, numberLocale } from "@/contexts/LanguageContext";
import { fmtOcto } from "@/components/octo/octoFormat";
import { API, CARD_THEME, CATEGORY, CURS, headersOf, pct, shortAmount } from "./bankUtils";

const PERIODS = [7, 30, 90, 365];

function Kpi({ label, value, sub, tone = "", icon: Icon }) {
  return (
    <div className="rounded-2xl border bg-card p-3 sm:p-4 min-w-0">
      <p className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1.5 truncate">{Icon && <Icon className={`w-3.5 h-3.5 ${tone}`} />}{label}</p>
      <p className={`text-lg sm:text-xl font-black tabular-nums mt-1 truncate ${tone}`}>{value}</p>
      {sub && <p className="text-[11px] text-muted-foreground truncate">{sub}</p>}
    </div>
  );
}

export default function OctoAnalytics({ token, cur, setCur, onSendTo }) {
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    let alive = true; setData(null); setErr(false);
    axios.get(`${API}/octo/bank/summary`, { params: { days }, headers: headersOf(token) }).then((r) => alive && setData(r.data)).catch(() => alive && setErr(true));
    return () => { alive = false; };
  }, [days, token]);
  const th = CARD_THEME[cur];
  const fmtAxis = (n) => (cur === "A" ? `$${Math.round(n / 100)}` : n >= 1000 ? `${Math.round(n / 100) / 10}k` : String(n));
  const series = useMemo(() => {
    const s = data?.series?.[cur] || [];
    if (s.length <= 92) return s;
    const wk = []; for (let i = 0; i < s.length; i += 7) { const ch = s.slice(i, i + 7); wk.push({ date: ch[0].date, in: ch.reduce((a, b) => a + b.in, 0), out: ch.reduce((a, b) => a + b.out, 0), balance: ch[ch.length - 1].balance }); }
    return wk;
  }, [data, cur]);
  const dateTick = (d) => new Date(d + "T12:00:00").toLocaleDateString(numberLocale(), days > 92 ? { month: "short" } : { day: "numeric", month: "short" });
  const tot = data?.totals?.[cur]; const prev = data?.previous?.[cur];
  const cats = (data?.categories?.[cur] || []).filter((c) => c.amount !== 0);
  const outCats = cats.filter((c) => c.amount < 0).map((c) => ({ ...c, value: -c.amount }));
  const inCats = cats.filter((c) => c.amount > 0).map((c) => ({ ...c, value: c.amount }));
  const people = (data?.counterparts || []).filter((p) => p.currency === cur);
  const tip = ({ active, payload, label }) => (active && payload?.length ? (
    <div className="rounded-xl border bg-background/95 backdrop-blur px-3 py-2 text-xs shadow-lg">
      <p className="font-semibold mb-1">{dateTick(label)}</p>
      {payload.map((p) => <p key={p.dataKey} style={{ color: p.color }}>{p.name}: <b>{shortAmount(p.value, cur)}</b></p>)}
    </div>) : null);

  return (
    <div className="space-y-4" data-testid="octo-analytics">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1 rounded-full bg-muted p-1" data-testid="octo-an-cur">
          {CURS.map((c) => <button key={c} onClick={() => setCur(c)} className={`h-8 px-3 rounded-full text-xs font-bold ${cur === c ? "bg-background shadow" : "text-muted-foreground"}`} style={cur === c ? { color: CARD_THEME[c].accent } : undefined}>{__t(CARD_THEME[c].name)}</button>)}
        </div>
        <div className="flex gap-1 rounded-full bg-muted p-1 ml-auto" data-testid="octo-an-period">
          {PERIODS.map((d) => <button key={d} onClick={() => setDays(d)} className={`h-8 px-3 rounded-full text-xs font-bold ${days === d ? "bg-[#FF7000] text-white" : "text-muted-foreground"}`}>{d === 365 ? __t("1 año") : `${d} ${__t("días")}`}</button>)}
        </div>
      </div>
      {err && <p className="text-sm text-destructive">{__t("No se pudo cargar la analítica")}</p>}
      {!data && !err && <div className="grid place-items-center py-16"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>}
      {data && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
            <Kpi label={__t("Saldo actual")} value={shortAmount(data.balances[cur], cur)} sub={cur === "A" ? fmtOcto(data.balances[cur], cur) : __t(th.sub)} />
            <Kpi label={__t("Entradas")} icon={ArrowDownLeft} tone="text-emerald-600" value={`+${shortAmount(tot.in, cur)}`} sub={pct(tot.in, prev.in) != null ? `${pct(tot.in, prev.in) >= 0 ? "▲" : "▼"} ${Math.abs(pct(tot.in, prev.in))}% ${__t("vs. periodo anterior")}` : `${tot.count} ${__t("movimientos")}`} />
            <Kpi label={__t("Salidas")} icon={ArrowUpRight} tone="text-rose-600" value={`-${shortAmount(tot.out, cur)}`} sub={pct(tot.out, prev.out) != null ? `${pct(tot.out, prev.out) >= 0 ? "▲" : "▼"} ${Math.abs(pct(tot.out, prev.out))}% ${__t("vs. periodo anterior")}` : __t("en el periodo")} />
            <Kpi label={__t("Flujo neto")} icon={tot.net >= 0 ? TrendingUp : TrendingDown} tone={tot.net >= 0 ? "text-emerald-600" : "text-rose-600"} value={`${tot.net >= 0 ? "+" : "-"}${shortAmount(Math.abs(tot.net), cur)}`} sub={tot.in ? `${__t("Ahorras")} ${Math.max(0, Math.round((tot.net / tot.in) * 100))}% ${__t("de lo que entra")}` : __t("sin entradas")} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 [&>*]:min-w-0">
            <section className="rounded-2xl border bg-card p-3 sm:p-4" data-testid="octo-an-balance">
              <p className="text-sm font-bold">{__t("Evolución del saldo")}</p>
              <div className="h-52 sm:h-60 mt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={series} margin={{ top: 6, right: 6, left: -14, bottom: 0 }}>
                    <defs><linearGradient id={`obg${cur}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={th.chart} stopOpacity={0.55} /><stop offset="1" stopColor={th.chart} stopOpacity={0.02} /></linearGradient></defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.08} vertical={false} />
                    <XAxis dataKey="date" tickFormatter={dateTick} tick={{ fontSize: 10 }} minTickGap={24} axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={fmtAxis} tick={{ fontSize: 10 }} width={46} axisLine={false} tickLine={false} />
                    <Tooltip content={tip} />
                    <Area type="monotone" dataKey="balance" name={__t("Saldo")} stroke={th.accent} strokeWidth={2.5} fill={`url(#obg${cur})`} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>
            <section className="rounded-2xl border bg-card p-3 sm:p-4" data-testid="octo-an-flow">
              <p className="text-sm font-bold">{__t("Entradas y salidas")}</p>
              <div className="h-52 sm:h-60 mt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={series} margin={{ top: 6, right: 6, left: -14, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.08} vertical={false} />
                    <XAxis dataKey="date" tickFormatter={dateTick} tick={{ fontSize: 10 }} minTickGap={24} axisLine={false} tickLine={false} />
                    <YAxis tickFormatter={fmtAxis} tick={{ fontSize: 10 }} width={46} axisLine={false} tickLine={false} />
                    <Tooltip content={tip} cursor={{ fill: "rgba(255,112,0,.06)" }} />
                    <Bar dataKey="in" name={__t("Entradas")} fill="#16a34a" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="out" name={__t("Salidas")} fill="#FF7000" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 [&>*]:min-w-0">
            {[[__t("¿En qué se va?"), outCats, "octo-an-out"], [__t("¿De dónde viene?"), inCats, "octo-an-in"]].map(([title, list, tid]) => (
              <section key={tid} className="rounded-2xl border bg-card p-3 sm:p-4" data-testid={tid}>
                <p className="text-sm font-bold">{title}</p>
                {list.length === 0 ? <p className="text-xs text-muted-foreground py-8 text-center">{__t("Sin movimientos en este periodo")}</p> : (
                  <div className="flex items-center gap-3 mt-2">
                    <div className="w-32 h-32 sm:w-36 sm:h-36 shrink-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart><Pie data={list} dataKey="value" nameKey="label" innerRadius="58%" outerRadius="100%" paddingAngle={2} stroke="none">
                          {list.map((c) => <Cell key={c.key} fill={CATEGORY[c.key]?.color || "#a8a29e"} />)}
                        </Pie></PieChart>
                      </ResponsiveContainer>
                    </div>
                    <ul className="flex-1 min-w-0 space-y-1.5">
                      {list.slice(0, 6).map((c) => { const total = list.reduce((a, b) => a + b.value, 0); return (
                        <li key={c.key} className="text-xs">
                          <div className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: CATEGORY[c.key]?.color }} /><span className="flex-1 min-w-0 truncate">{__t(CATEGORY[c.key]?.label || c.label)}</span><b className="tabular-nums">{shortAmount(c.value, cur)}</b></div>
                          <div className="h-1 rounded-full bg-muted mt-1 overflow-hidden"><div className="h-full rounded-full" style={{ width: `${Math.round((c.value / total) * 100)}%`, background: CATEGORY[c.key]?.color }} /></div>
                        </li>); })}
                    </ul>
                  </div>
                )}
              </section>
            ))}
          </div>

          <section className="rounded-2xl border bg-card p-3 sm:p-4" data-testid="octo-an-people">
            <p className="text-sm font-bold flex items-center gap-2"><Users className="w-4 h-4 text-primary" /> {__t("Con quién más mueves")} {__t(th.name)}</p>
            {people.length === 0 ? <p className="text-xs text-muted-foreground py-6 text-center">{__t("Aún no tienes transferencias en este periodo")}</p> : (
              <ul className="mt-2 divide-y">
                {people.map((p) => (
                  <li key={p.username} className="flex items-center gap-3 py-2">
                    <span className="w-9 h-9 rounded-full bg-[#FF7000]/10 text-[#FF7000] grid place-items-center font-black text-sm shrink-0">{p.username.slice(0, 1).toUpperCase()}</span>
                    <div className="flex-1 min-w-0"><p className="text-sm font-semibold truncate">@{p.username}</p><p className="text-[11px] text-muted-foreground">{p.count} {__t("movimientos")} · {__t("enviado")} {shortAmount(p.sent, cur)} · {__t("recibido")} {shortAmount(p.received, cur)}</p></div>
                    <button onClick={() => onSendTo?.(p.username, cur)} className="h-8 px-3 rounded-full bg-muted text-xs font-bold flex items-center gap-1 shrink-0"><Send className="w-3.5 h-3.5" /> {__t("Enviar")}</button>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {data.truncated && <p className="text-[11px] text-muted-foreground">{__t("Se analizaron tus {n} movimientos más recientes.", { n: data.analyzed })}</p>}
        </>
      )}
    </div>
  );
}
