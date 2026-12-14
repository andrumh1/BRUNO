import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { KeyRound, Loader2, ShieldCheck, ShieldAlert, Timer, Gauge } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";
import { API, CARD_THEME, CURS, headersOf, shortAmount } from "./bankUtils";

export default function OctoLimits({ token }) {
  const [d, setD] = useState(null);
  useEffect(() => { axios.get(`${API}/octo/bank/limits`, { headers: headersOf(token) }).then((r) => setD(r.data)).catch(() => setD({ error: true })); }, [token]);
  if (!d) return <div className="grid place-items-center py-12"><Loader2 className="w-5 h-5 animate-spin" /></div>;
  if (d.error) return <p className="text-sm text-destructive">{__t("No se pudieron cargar tus límites")}</p>;
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start [&>*]:min-w-0" data-testid="octo-limits">
      <section className="rounded-3xl border bg-card p-4 sm:p-5 space-y-4">
        <p className="font-bold flex items-center gap-2"><Gauge className="w-4 h-4 text-primary" /> {__t("Tope diario de envío")}</p>
        {CURS.map((c) => { const l = d.limits[c]; const p = l.daily_cap ? Math.min(100, Math.round((l.used_today / l.daily_cap) * 100)) : 0; return (
          <div key={c} data-testid={`octo-limit-${c}`}>
            <div className="flex items-center gap-2 text-sm"><span className="w-8 h-5 rounded-[4px] shadow-sm" style={{ background: CARD_THEME[c].bg }} /><b className="flex-1">{__t(CARD_THEME[c].name)}</b><span className="tabular-nums text-xs text-muted-foreground">{shortAmount(l.used_today, c)} / {shortAmount(l.daily_cap, c)}</span></div>
            <div className="h-2.5 rounded-full bg-muted mt-1.5 overflow-hidden"><div className="h-full rounded-full transition-all" style={{ width: `${p}%`, background: p > 85 ? "#ef4444" : "#FF7000" }} /></div>
            <p className="text-[11px] text-muted-foreground mt-1">{__t("Te quedan")} <b>{shortAmount(l.left_today, c)}</b> {__t("hoy")} · {__t("mínimo por envío")} {shortAmount(l.min, c)}{l.single_max ? ` · ${__t("máximo por operación")} ${shortAmount(l.single_max, c)}` : ""}</p>
          </div>); })}
        <p className="text-[11px] text-muted-foreground flex items-center gap-1.5"><Timer className="w-3.5 h-3.5" /> {__t("Los topes se reinician cada día a las {reset}.", { reset: d.day_reset || "00:00" })}</p>
      </section>
      <section className="rounded-3xl border bg-card p-4 sm:p-5 space-y-3">
        <p className="font-bold flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-emerald-600" /> {__t("Seguridad de tu cuenta")}</p>
        <div className={`rounded-2xl p-3 flex items-start gap-3 ${d.active ? "bg-emerald-500/10" : "bg-amber-500/10"}`} data-testid="octo-limit-active">
          {d.active ? <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" /> : <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0" />}
          <div className="text-sm"><b>{d.active ? __t("Cuenta activada") : __t("Cuenta sin activar")}</b><p className="text-xs text-muted-foreground">{d.active ? __t("Tu cuenta bancaria está confirmada: puedes comprar, recibir, ganar y retirar.") : __t("Confirma tu cuenta bancaria para comprar, recibir y ganar Octo.")}</p>
            {!d.active && <Link to="/earnings" className="text-xs font-bold text-[#FF7000]">{__t("Activar ahora")} →</Link>}</div>
        </div>
        <ul className="space-y-2 text-sm">
          <li className="flex gap-3"><KeyRound className="w-4 h-4 text-primary shrink-0 mt-0.5" /><span>{__t("Te pedimos tu contraseña desde")} {CURS.map((c) => shortAmount(d.limits[c].confirm_over, c)).join(" · ")}.</span></li>
          <li className="flex gap-3"><ShieldAlert className="w-4 h-4 text-primary shrink-0 mt-0.5" /><span>{__t("Si haces muchos envíos seguidos ({n} en {m} min), pausamos un momento para protegerte.", { n: d.burst.max, m: d.burst.window_min })}</span></li>
          <li className="flex gap-3"><ShieldCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" /><span>{__t("Cada envío se cobra una sola vez aunque toques dos veces, y las solicitudes solo se pagan cuando tú confirmas.")}</span></li>
          <li className="flex gap-3"><ShieldAlert className="w-4 h-4 text-primary shrink-0 mt-0.5" /><span>{__t("BRUNO nunca te pedirá tu contraseña por chat ni por llamada.")}</span></li>
        </ul>
      </section>
    </div>
  );
}
