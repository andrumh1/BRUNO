import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { Flame, Trophy, Lock, Check, Sparkles, ChevronRight, Swords, Medal, Gift, History, ListChecks } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { t as __t, dateLocale } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

// Metales Octo: Oro (A) · Plata (B) · Bronce (C)
export const METAL = {
  A: { name: "Oro", color: "#D4A017", soft: "rgba(212,160,23,0.14)" },
  B: { name: "Plata", color: "#A8B0BA", soft: "rgba(168,176,186,0.16)" },
  C: { name: "Bronce", color: "#C77B3A", soft: "rgba(199,123,58,0.15)" },
};

const OctoCoin = ({ cur, size = 18 }) => (
  <span className="inline-flex items-center justify-center rounded-full font-black shrink-0" style={{ width: size, height: size, fontSize: size * 0.5, background: `radial-gradient(circle at 30% 30%, #fff8 0, ${METAL[cur]?.color} 55%)`, color: "#3a2a12" }} aria-hidden>O</span>
);

export const RewardChip = ({ reward, comingSoon, solid }) => {
  if (!reward) return null;
  const m = METAL[reward.currency] || METAL.C;
  return (
    <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold whitespace-nowrap" style={solid ? { background: "#fff", color: "#3a2a12", border: `1px solid ${m.color}` } : { background: m.soft, color: m.color, border: `1px solid ${m.color}55` }} data-testid={`reward-chip-${reward.currency}`}>
      <OctoCoin cur={reward.currency} size={14} />
      {comingSoon ? `Octo ${__t(m.name)} · ${__t("Próximamente")}` : `${reward.amount.toLocaleString()} Octo ${__t(m.name)}`}
    </span>
  );
};

const EARN = [
  { action: "Check-in diario", points: 5, icon: "☀️" }, { action: "Crear publicación", points: 10, icon: "📝" },
  { action: "Recibir like", points: 2, icon: "❤️" }, { action: "Recibir comentario", points: 3, icon: "💬" },
  { action: "Nuevo seguidor", points: 5, icon: "👥" }, { action: "Compartir tarjeta", points: 15, icon: "💼" },
  { action: "Completar perfil", points: 50, icon: "✅" }, { action: "Primera tarjeta", points: 100, icon: "🎯" },
  { action: "Invitar amigo", points: 200, icon: "🎁" }, { action: "Racha 7 días", points: 50, icon: "🔥" },
  { action: "Racha 30 días", points: 200, icon: "⚡" },
];

const TABS = [
  { id: "ranks", label: "Rangos y medallas", Icon: Medal },
  { id: "positions", label: "Posiciones", Icon: Trophy },
  { id: "prizes", label: "Premios", Icon: Gift },
  { id: "earn", label: "Cómo ganar", Icon: ListChecks },
  { id: "history", label: "Historial", Icon: History },
];

const safeArr = (v) => (Array.isArray(v) ? v : []);

/** Puntos, rangos, medallas y posiciones conectados con los Octo (premios en Bronce, Plata y, poco a poco, Oro). */
const PointsHub = ({ CheckIn, fmtText = (x) => x }) => {
  const { token, user } = useAuth();
  const [points, setPoints] = useState(null);
  const [board, setBoard] = useState(null);
  const [history, setHistory] = useState([]);
  const [rw, setRw] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("ranks");

  const load = useCallback(async () => {
    if (!token) return;
    const h = { headers: { Authorization: `Bearer ${token}` } };
    // cada parte carga por separado: si una falla, el resto de la página sigue funcionando
    const [p, l, hi, r] = await Promise.allSettled([
      axios.get(`${API}/points/me`, h), axios.get(`${API}/points/leaderboard`, h), axios.get(`${API}/points/history`, h), axios.get(`${API}/points/rewards`, h),
    ]);
    if (p.status === "fulfilled") setPoints(p.value.data);
    if (l.status === "fulfilled") setBoard(l.value.data);
    if (hi.status === "fulfilled") setHistory(safeArr(hi.value.data));
    if (r.status === "fulfilled") setRw(r.value.data);
    setLoading(false);
  }, [token]);
  useEffect(() => { load(); }, [load]);

  if (!user) return <div className="flex items-center justify-center min-h-[60vh]"><p className="text-muted-foreground">{__t("Inicia sesión para ver tus puntos")}</p></div>;
  if (loading) return <div className="flex items-center justify-center min-h-[60vh]"><div className="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full" /></div>;

  const total = Number(points?.total_points ?? rw?.total_points ?? 0);
  const levels = safeArr(rw?.levels);
  const curLevel = points?.level?.name ? points.level : levels.filter((l) => l.reached).slice(-1)[0] || levels[0] || { level: 1, name: "Novato", badge: "🌱", min_points: 0 };
  const nextLevel = points?.next_level || levels.find((l) => !l.reached) || null;
  const curMin = Number(curLevel.min_points ?? curLevel.min ?? 0);
  const nextMin = Number(nextLevel?.min_points ?? nextLevel?.min ?? 0);
  const progress = nextLevel ? Math.min(100, Math.max(0, ((total - curMin) / Math.max(1, nextMin - curMin)) * 100)) : 100;
  const toNext = nextLevel ? Math.max(0, nextMin - total) : 0;
  const nextReward = nextLevel && levels.find((l) => l.level === nextLevel.level);
  const wallet = rw?.wallet;
  const comps = safeArr(rw?.competitions);
  const weekly = safeArr(rw?.weekly_ranking?.prizes);
  const lb = safeArr(board?.leaderboard);

  return (
    <div className="max-w-2xl mx-auto p-4 pb-24 space-y-4" data-testid="points-hub">
      {/* Rango actual */}
      <div className="bg-gradient-to-br from-primary via-primary/90 to-primary/70 rounded-3xl p-5 text-white relative overflow-hidden">
        <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full -translate-y-1/2 translate-x-1/2" />
        <div className="relative z-10">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-white/75 text-xs">{__t("Rango")} {curLevel.level || ""}</p>
              <h2 className="text-2xl font-bold flex items-center gap-2 truncate"><span className="text-3xl">{curLevel.badge}</span>{__t(curLevel.name)}</h2>
            </div>
            <div className="text-right">
              <p className="text-white/75 text-xs">{__t("Puntos")}</p>
              <p className="text-3xl font-bold tabular-nums" data-testid="points-total">{total.toLocaleString()}</p>
            </div>
          </div>
          {nextLevel && (
            <div className="mt-3">
              <div className="flex justify-between text-xs text-white/80 mb-1"><span>{__t("Hacia")} {nextLevel.badge} {__t(nextLevel.name)}</span><span>{toNext.toLocaleString()} {__t("pts restantes")}</span></div>
              <div className="h-2 bg-white/20 rounded-full overflow-hidden"><div className="h-full bg-white rounded-full transition-all duration-500" style={{ width: `${progress}%` }} /></div>
              {nextReward?.reward && <p className="mt-2 text-xs text-white/90 flex items-center gap-1.5 flex-wrap">{__t("Al subir ganas")} <RewardChip solid reward={nextReward.reward} comingSoon={nextReward.coming_soon} /></p>}
            </div>
          )}
          <div className="flex items-center gap-4 mt-3 pt-3 border-t border-white/20 text-sm">
            <span className="flex items-center gap-1.5"><Flame className="w-4 h-4 text-orange-200" />{Number(points?.streak_days || 0)} {__t("días")}</span>
            {board?.my_rank && <span className="flex items-center gap-1.5"><Trophy className="w-4 h-4 text-yellow-200" />#{board.my_rank}</span>}
          </div>
        </div>
      </div>

      {/* Billetera Octo: los premios llegan aquí */}
      <Link to="/octo" className="flex items-center gap-2 rounded-2xl border bg-card px-3 py-2.5" data-testid="points-octo-wallet">
        <span className="text-xs font-semibold text-muted-foreground mr-1">{__t("Tus Octo")}</span>
        {["A", "B", "C"].map((c) => (
          <span key={c} className="flex items-center gap-1 text-sm font-bold tabular-nums" style={{ color: METAL[c].color }}>
            <OctoCoin cur={c} />{Number(wallet?.[c]?.amount || 0).toLocaleString()}
          </span>
        ))}
        <ChevronRight className="w-4 h-4 ml-auto text-muted-foreground" />
      </Link>

      {CheckIn && <CheckIn onCheckIn={load} />}

      <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1" role="tablist">
        {TABS.map(({ id, label, Icon }) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold border transition-colors ${tab === id ? "bg-primary text-white border-primary" : "bg-card text-muted-foreground"}`} data-testid={`points-tab-${id}`}>
            <Icon className="w-3.5 h-3.5" />{__t(label)}
          </button>
        ))}
      </div>

      {tab === "ranks" && (
        <div className="space-y-2" data-testid="points-ranks">
          <p className="text-xs text-muted-foreground">{__t("Cada rango es una medalla. Al alcanzarla recibes su premio en Octo una sola vez, directo a tu billetera.")}</p>
          {levels.length === 0 && <p className="text-sm text-muted-foreground py-6 text-center">{__t("No pudimos cargar los rangos. Intenta de nuevo.")}</p>}
          {levels.map((l) => (
            <div key={l.level} className={`flex items-center gap-3 rounded-2xl border p-3 ${l.reached ? "bg-card" : "bg-muted/30 opacity-80"}`} data-testid={`rank-${l.level}`}>
              <div className={`w-12 h-12 rounded-full flex items-center justify-center text-2xl shrink-0 ${l.reached ? "bg-primary/15 ring-2 ring-primary/50" : "bg-muted grayscale"}`}>{l.badge}</div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm">{__t(l.name)} <span className="text-xs text-muted-foreground font-normal">· {Number(l.min_points).toLocaleString()} pts</span></p>
                <div className="mt-1"><RewardChip reward={l.reward} comingSoon={l.coming_soon} /></div>
              </div>
              <span className="text-xs font-semibold shrink-0">
                {l.claimed ? <span className="inline-flex items-center gap-1 text-emerald-500"><Check className="w-4 h-4" />{__t("Cobrado")}</span>
                  : l.reached ? <span className="inline-flex items-center gap-1 text-primary"><Sparkles className="w-4 h-4" />{l.coming_soon || !l.reward ? __t("Alcanzado") : __t("Acreditando…")}</span>
                  : <span className="inline-flex items-center gap-1 text-muted-foreground"><Lock className="w-3.5 h-3.5" />{Math.max(0, l.min_points - total).toLocaleString()} pts</span>}
              </span>
            </div>
          ))}
        </div>
      )}

      {tab === "positions" && (
        <div className="space-y-3" data-testid="points-positions">
          <Link to="/ranking" className="flex items-center gap-3 rounded-2xl border p-3" style={{ background: METAL.B.soft, borderColor: `${METAL.B.color}66` }} data-testid="points-weekly-link">
            <Trophy className="w-6 h-6 shrink-0" style={{ color: METAL.A.color }} />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold">{__t("Ranking semanal Octo")}</p>
              <p className="text-xs text-muted-foreground truncate">{weekly.length ? weekly.map((w) => `#${w.rank} ${w.label}`).join(" · ") : __t("Top de creadores de la semana")}</p>
            </div>
            <ChevronRight className="w-4 h-4 text-muted-foreground" />
          </Link>
          <h3 className="text-sm font-semibold">{__t("Posiciones por puntos")}</h3>
          {lb.length === 0 ? <p className="text-sm text-muted-foreground text-center py-6">{__t("Aún no hay posiciones. ¡Sé el primero!")}</p> : lb.map((u, i) => (
            <div key={u.user_id || i} className={`flex items-center gap-3 p-3 rounded-2xl ${i < 3 ? "border" : "bg-muted/40"}`} style={i < 3 ? { background: METAL[["A", "B", "C"][i]].soft, borderColor: `${METAL[["A", "B", "C"][i]].color}55` } : undefined}>
              <div className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm shrink-0" style={i < 3 ? { background: METAL[["A", "B", "C"][i]].color, color: "#fff" } : undefined}>{u.rank || i + 1}</div>
              <div className="w-10 h-10 rounded-full bg-muted overflow-hidden shrink-0">{u.avatar_url ? <img src={u.avatar_url} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-lg">{u.level?.badge}</div>}</div>
              <div className="flex-1 min-w-0"><p className="font-medium truncate text-sm">{u.username}</p><p className="text-xs text-muted-foreground">{u.level?.badge} {__t(u.level?.name || "")}</p></div>
              <div className="text-right"><p className="font-bold text-primary tabular-nums">{Number(u.total_points || 0).toLocaleString()}</p>{u.streak_days > 0 && <p className="text-xs text-orange-500 flex items-center gap-1 justify-end"><Flame className="w-3 h-3" />{u.streak_days}</p>}</div>
            </div>
          ))}
        </div>
      )}

      {tab === "prizes" && (
        <div className="space-y-4" data-testid="points-prizes">
          <section>
            <h3 className="text-sm font-semibold mb-2 flex items-center gap-1.5"><Swords className="w-4 h-4 text-primary" />{__t("Competencias")}</h3>
            {comps.length === 0 ? (
              <div className="rounded-2xl border border-dashed p-4 text-center" data-testid="competitions-empty">
                <p className="text-sm font-medium">{__t("Pronto: competencias con premios en Octo")}</p>
                <p className="text-xs text-muted-foreground mt-1">{__t("BRUNO y la comunidad crearán competencias con premios en Octo Bronce, Plata y Oro. Aparecerán aquí.")}</p>
              </div>
            ) : comps.map((c) => (
              <div key={c.id} className="rounded-2xl border p-3 mb-2" data-testid={`competition-${c.id}`}>
                <p className="font-semibold text-sm">{c.title}</p>
                {c.description && <p className="text-xs text-muted-foreground mt-0.5">{c.description}</p>}
                <div className="flex flex-wrap gap-1.5 mt-2">{safeArr(c.prizes).map((p, i) => <RewardChip key={i} reward={p} />)}</div>
                {c.ends_at && <p className="text-[11px] text-muted-foreground mt-1.5">{__t("Termina")} {new Date(c.ends_at).toLocaleDateString(dateLocale(), { day: "numeric", month: "short" })}{c.created_by_name ? ` · ${__t("por")} ${c.created_by_name}` : ""}</p>}
              </div>
            ))}
          </section>
          <section>
            <h3 className="text-sm font-semibold mb-2">{__t("Premios por rango")}</h3>
            <div className="flex flex-wrap gap-1.5">{levels.filter((l) => l.reward).map((l) => <span key={l.level} className="inline-flex items-center gap-1 text-xs">{l.badge}<RewardChip reward={l.reward} comingSoon={l.coming_soon} /></span>)}</div>
          </section>
          {weekly.length > 0 && (
            <section>
              <h3 className="text-sm font-semibold mb-2">{__t("Ranking semanal")}</h3>
              <div className="flex flex-wrap gap-2">{weekly.map((w) => <span key={w.rank} className="rounded-full border px-2.5 py-1 text-xs font-semibold">#{w.rank} · {w.label}</span>)}</div>
            </section>
          )}
        </div>
      )}

      {tab === "earn" && (
        <div className="space-y-2">
          <h3 className="font-semibold text-sm">{__t("Gana puntos con estas acciones:")}</h3>
          {EARN.map((it, i) => (
            <div key={i} className="flex items-center justify-between p-3 bg-muted/50 rounded-xl"><div className="flex items-center gap-3"><span className="text-xl">{it.icon}</span><span className="text-sm">{__t(it.action)}</span></div><span className="text-sm font-bold text-primary">+{it.points}</span></div>
          ))}
        </div>
      )}

      {tab === "history" && (
        <div className="space-y-2">
          {history.length === 0 ? <p className="text-center text-muted-foreground py-8">{__t("Aún no tienes transacciones de puntos")}</p> : history.map((tx, i) => (
            <div key={tx.id || i} className="flex items-center justify-between p-3 bg-muted/50 rounded-xl">
              <div><p className="text-sm font-medium">{fmtText(tx.description)}</p><p className="text-xs text-muted-foreground">{tx.created_at ? new Date(tx.created_at).toLocaleDateString(dateLocale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : ""}</p></div>
              <span className={`font-bold ${tx.points > 0 ? "text-green-500" : "text-red-500"}`}>{tx.points > 0 ? "+" : ""}{tx.points}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default PointsHub;
