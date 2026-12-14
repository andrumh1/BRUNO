/* Activación de Octo (cuenta bancaria confirmada) + metas diarias con su premio y el bono por cumplir todas, que crece con los días seguidos. */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { Landmark, CheckCircle2, Circle, Flame, Lock } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";

const API = process.env.REACT_APP_BACKEND_URL + "/api";
const UNIT = { A: "Oro", B: "Plata", C: "Bronce" };
const COLOR = { A: "#E7A93B", B: "#9AA4B2", C: "#B87333" };

export default function OctoGoalsCard({ token, compact = false }) {
  const navigate = useNavigate();
  const [g, setG] = useState(null);
  useEffect(() => {
    axios.get(`${API}/octo/goals`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => setG(r.data)).catch(() => setG(null));
  }, [token]);
  if (!g || !g.enabled) return null;
  const doneN = g.goals.filter((x) => x.done).length;
  return (
    <section className="rounded-3xl bg-card border border-border/60 p-4 space-y-3" data-testid="octo-goals-card">
      {!g.active && (
        <div className="rounded-2xl bg-[#FF7000]/10 border border-[#FF7000]/30 p-3 flex gap-3 items-start" data-testid="octo-activation-banner">
          <span className="w-9 h-9 rounded-full bg-[#FF7000] text-white grid place-items-center shrink-0"><Landmark className="w-4 h-4" /></span>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold">{__t("Activa tus Octo")}</p>
            <p className="text-xs text-muted-foreground">{__t("Confirma tu cuenta bancaria una sola vez y activas todo esto:")}</p>
            <ul className="mt-1.5 grid gap-1" data-testid="octo-unlocks">
              {(g.unlocks || []).map((u) => <li key={u.id} className="text-[11px] flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-[#FF7000] shrink-0" />{__t(u.label)}</li>)}
            </ul>
            <button type="button" onClick={() => navigate("/earnings?activate=octo")} className="mt-2 h-9 px-4 rounded-full bg-[#FF7000] text-white text-xs font-bold" data-testid="octo-activate-btn">{__t("Confirmar cuenta bancaria")}</button>
          </div>
        </div>
      )}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold">{__t("Metas de hoy")}</h3>
          <p className="text-[11px] text-muted-foreground">{doneN}/{g.goals.length} · {__t("se reinician a las 00:00 UTC")}</p>
        </div>
        <span className="h-7 px-2.5 rounded-full bg-[#FF7000]/12 text-[#FF7000] text-[11px] font-bold inline-flex items-center gap-1" data-testid="octo-goals-streak"><Flame className="w-3.5 h-3.5" />{g.all_streak} {__t("días")}</span>
      </div>
      {!compact && (
        <ul className="space-y-2">
          {g.goals.map((x) => (
            <li key={x.id} className="flex items-center gap-3" data-testid={`octo-goal-${x.id}`}>
              {x.done ? <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" /> : <Circle className="w-5 h-5 text-muted-foreground shrink-0" />}
              <div className="flex-1 min-w-0">
                <p className={`text-[13px] font-semibold ${x.done ? "text-muted-foreground line-through" : ""}`}>{__t(x.label)}</p>
                <div className="mt-1 h-1.5 rounded-full bg-foreground/10 overflow-hidden"><div className="h-full rounded-full bg-[#FF7000]" style={{ width: `${Math.round((x.progress / x.target) * 100)}%` }} /></div>
              </div>
              <span className="text-[11px] font-bold tabular-nums shrink-0 inline-flex items-center gap-1" style={{ color: COLOR[x.currency] }}>
                {!g.active && <Lock className="w-3 h-3" />}+{x.amount} {__t(UNIT[x.currency])}
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="rounded-2xl bg-foreground/[0.04] px-3 py-2 flex items-center justify-between" data-testid="octo-goals-bonus">
        <p className="text-[12px]"><b>{__t("Bono por cumplir todas")}</b><span className="block text-[11px] text-muted-foreground">{__t("Sube cada día seguido que las completes")}</span></p>
        <span className="text-sm font-black" style={{ color: COLOR[g.all_bonus.currency] }}>{g.all_paid_today ? "✓ " : ""}+{g.all_bonus.today} {__t(UNIT[g.all_bonus.currency])}</span>
      </div>
    </section>
  );
}
