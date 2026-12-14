import React, { useEffect, useState } from "react";
import { t as __t } from "@/contexts/LanguageContext";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Crown, Gift, Loader2, Medal, Trophy, Clock, Share2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { brunoToast } from "@/components/bruno/BrunoToast";
import ShareImageSheet from "@/components/bruno/ShareImageSheet";
import { renderRankingCard } from "@/lib/rankingShareImage";
import { OCTO_BRAND, OCTO_UNIT, fmtOcto } from "@/components/octo/octoFormat";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const BOARDS = [{ id: "all", label: "Todo lo recibido", hint: __t("regalos + likes, comentarios, guardados y views") }, { id: "gifts", label: "Solo regalos", hint: __t("lo que te regalan en tus lives") }];
const MEDAL = { 1: "text-amber-500", 2: "text-slate-400", 3: "text-orange-700" };
const fmtLeft = (s) => { const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60); return d > 0 ? `${d} d ${h} h` : h > 0 ? `${h} h ${m} min` : `${m} min`; };
const fmtScore = (n) => String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");

const Avatar = ({ u, size = "w-10 h-10" }) => (
  <div className={`${size} rounded-full bg-muted overflow-hidden grid place-items-center text-xs font-bold shrink-0`}>
    {u.avatar_url ? <img src={u.avatar_url} alt="" className="w-full h-full object-cover" /> : (u.username || "?").slice(0, 1).toUpperCase()}
  </div>
);

const Row = ({ it, isMe, prizeUnit }) => (
  <li className={`flex items-center gap-3 px-3 py-2.5 rounded-2xl ${isMe ? "bg-primary/10 ring-1 ring-primary/40" : it.rank <= 3 ? "bg-foreground/[0.03]" : ""}`} data-testid={`ranking-row-${it.rank}`}>
    <span className={`w-7 text-center font-black tabular-nums ${MEDAL[it.rank] || "text-muted-foreground"}`}>{it.rank <= 3 ? <Medal className="w-5 h-5 mx-auto" /> : it.rank}</span>
    <Avatar u={it} />
    <div className="min-w-0 flex-1">
      <p className="text-sm font-semibold truncate">{it.name || it.username || "Creador"} {isMe && <span className="text-[10px] text-primary font-bold ml-1">{__t("(tú)")}</span>}</p>
      <p className="text-[11px] text-muted-foreground truncate">@{it.username}</p>
    </div>
    <div className="text-right shrink-0">
      <p className="text-sm font-bold tabular-nums" data-testid={`ranking-score-${it.rank}`}>{fmtScore(it.score)} <span className="text-[10px] font-semibold text-muted-foreground">Octo</span></p>
      {it.prize > 0 && <p className="text-[10px] font-semibold text-amber-600" data-testid={`ranking-prize-${it.rank}`}>+{fmtOcto(it.prize, prizeUnit)}</p>}
    </div>
  </li>
);

// Ranking semanal de creadores por Octo recibido (semana ISO UTC); el top 3 de la tabla con premio recibe Plata al cerrar la semana.
export default function RankingPage() {
  const { token, user } = useAuth();
  const navigate = useNavigate();
  const [board, setBoard] = useState("all");
  const [week, setWeek] = useState("current");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!token) return;
    let alive = true;  // ignora respuestas tardías al cambiar de tabla/semana
    setLoading(true);
    axios.get(`${API}/octo/ranking`, { params: { board, week }, headers: { Authorization: `Bearer ${token}` } }).then((r) => { if (alive) setData(r.data); }).catch(() => { if (alive) brunoToast.error(__t("No se pudo cargar el ranking")); }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [token, board, week]);
  const weekWord = week === "current" ? __t("esta semana") : "esa semana";
  const me = data?.me;
  const prizeUnit = data?.prize_currency || "B";
  const [shareOpen, setShareOpen] = useState(false);
  const myPrize = me?.rank && data?.prize_board === board && data?.prizes?.[me.rank - 1] ? fmtOcto(data.prizes[me.rank - 1], prizeUnit) : null;
  const renderShare = async ({ format = "story", bgColor, phrase, withRef } = {}) => {
    const link = withRef ? withRef(`${window.location.origin}/ranking`) : `${window.location.origin}/ranking`;
    const blob = await renderRankingCard({ ...me, name: me.name || user?.name, username: me.username || user?.username, avatar_url: me.avatar_url }, { week: data.week, isCurrent: !!data.is_current, boardLabel: BOARDS.find((b) => b.id === board)?.label || "", participants: data.participants, prize: myPrize }, { format, bgColor, phrase, url: link });
    const text = me.rank ? `Voy #${me.rank} en el ranking semanal Octo de BRUNO con ${fmtScore(me.score)} Octo 🏆` : `Estoy en el ranking semanal Octo de BRUNO`;
    return { blob, name: `bruno-ranking-${data.week}-${format}.png`, text, link, label: "Ranking semanal", targetId: `ranking-${data.week}` };
  };
  return (
    <div className="min-h-screen bg-background" style={{ paddingBottom: "calc(var(--content-bottom) + 1rem)" }} data-testid="ranking-page">
      <div className="sticky top-0 z-30 bg-background/90 backdrop-blur border-b">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center gap-3">
          <button onClick={() => navigate(-1)} className="w-9 h-9 rounded-full hover:bg-muted grid place-items-center" aria-label={__t("Volver")} data-testid="ranking-back"><ArrowLeft className="w-5 h-5" /></button>
          <h1 className="font-bold text-lg flex items-center gap-2"><Trophy className="w-5 h-5 text-amber-500" /> {__t("Ranking semanal")}</h1>
          <span className="ml-auto text-[10px] text-muted-foreground">{OCTO_BRAND}</span>
        </div>
      </div>
      <div className="max-w-2xl mx-auto px-4 py-5 space-y-4">
        <div className="flex gap-1 rounded-full bg-muted p-1" data-testid="ranking-boards">
          {BOARDS.map((b) => <button key={b.id} onClick={() => setBoard(b.id)} className={`flex-1 h-9 rounded-full text-xs font-semibold transition-colors ${board === b.id ? "bg-background shadow" : "text-muted-foreground"}`} aria-pressed={board === b.id} data-testid={`ranking-board-${b.id}`}>{__t(b.label)}</button>)}
        </div>
        <div className="flex items-center gap-2 text-xs">
          <button onClick={() => setWeek("current")} className={`h-7 px-3 rounded-full border ${week === "current" ? "bg-foreground text-background" : ""}`} data-testid="ranking-week-current">{__t("Esta semana")}</button>
          <button onClick={() => setWeek("last")} className={`h-7 px-3 rounded-full border ${week === "last" ? "bg-foreground text-background" : ""}`} data-testid="ranking-week-last">{__t("Semana pasada")}</button>
          {data && <span className="ml-auto text-muted-foreground inline-flex items-center gap-1" data-testid="ranking-countdown"><Clock className="w-3.5 h-3.5" /> {data.is_current ? `${__t("Cierra en")} ${fmtLeft(data.seconds_to_close)}` : `${__t("Semana")}${data.week ? ` ${data.week}` : ""} · ${__t("cerrada")}`}</span>}
        </div>
        {data && (
          <div className="rounded-2xl border p-4 bg-amber-500/5 border-amber-500/30 flex items-start gap-3" data-testid="ranking-prizes">
            <Crown className="w-6 h-6 text-amber-500 shrink-0 mt-0.5" />
            <div className="text-xs">
              <p className="font-semibold text-sm">{__t("Premios al cerrar la semana (lunes 00:00 UTC)")}</p>
              <p className="text-muted-foreground">{(data.prizes || []).map((p, i) => `#${i + 1} +${fmtOcto(p, prizeUnit)}`).join(" · ")} — {data.prize_board === board ? __t("en esta tabla.") : `se reparten en la tabla «${BOARDS.find((b) => b.id === data.prize_board)?.label}».`} {__t("Aquí cuenta:")} {BOARDS.find((b) => b.id === board)?.hint}{__t(". Oro, Plata y Bronce suman 1:1.")}</p>
            </div>
          </div>
        )}
        {loading || !data ? <div className="grid place-items-center py-16"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div> : (
          <>
            {me && (
              <div className="rounded-2xl border p-3 flex items-center gap-3" data-testid="ranking-me">
                <Avatar u={me} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{me.in_test_account ? __t("Fuera de la tabla (cuenta de prueba)") : `Tu posición: ${me.rank ? `#${me.rank}` : `sin puntos ${weekWord}`}`}</p>
                  <p className="text-[11px] text-muted-foreground">{fmtScore(me.score)} Octo recibidos {weekWord} · {data.participants} {data.participants === 1 ? "creador" : "creadores"} {__t("en el ranking")}</p>
                </div>
                {!me.in_test_account && (
                  <Button size="sm" variant="outline" className="rounded-full shrink-0" onClick={() => setShareOpen(true)} data-testid="ranking-share-btn" aria-label={__t("Compartir mi puesto")}>
                    <Share2 className="w-4 h-4 sm:mr-1.5" /><span className="hidden sm:inline">{__t("Compartir")}</span>
                  </Button>
                )}
              </div>
            )}
            {me && <ShareImageSheet open={shareOpen} onClose={() => setShareOpen(false)} title={__t("Mi puesto en el ranking")} defaultColor="#FF7000" defaultPhrase={me.rank && me.rank <= 3 ? __t("¡Gracias por cada Octo! 🐙") : __t("Sígueme y sube conmigo en el ranking 🐙")} render={renderShare} kind="ranking" />}
            {!(data.items || []).length ? <p className="text-sm text-muted-foreground text-center py-10" data-testid="ranking-empty">{week === "current" ? __t("Aún nadie ha recibido Octo esta semana. ¡Sé el primero!") : __t("Nadie recibió Octo esa semana.")}</p> : (
              <ul className="space-y-1" data-testid="ranking-list">{(data.items || []).map((it) => <Row key={it.id} it={it} isMe={it.id === user?.id} prizeUnit={prizeUnit} />)}</ul>
            )}
            {data.history?.length > 0 && (
              <section className="pt-2" data-testid="ranking-history">
                <p className="text-xs font-semibold text-muted-foreground mb-2">{__t("Ganadores de semanas anteriores")}</p>
                <ul className="space-y-2">
                  {(data.history || []).map((h) => (
                    <li key={h.week} className="rounded-2xl border p-3 text-xs" data-testid={`ranking-history-${h.week}`}>
                      <p className="font-semibold mb-1">Semana {h.week} · {h.participants} creadores</p>
                      {!(h.winners || []).length ? <p className="text-muted-foreground">{__t("Sin premios esa semana.")}</p> : (h.winners || []).map((w) => <p key={w.rank} className="text-muted-foreground">#{w.rank} @{w.username} · {fmtScore(w.score)} Octo · +{fmtOcto(w.prize, prizeUnit)}</p>)}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="rounded-full" onClick={() => navigate("/octo")} data-testid="ranking-wallet-link">{__t("Mi billetera")}</Button>
              <Button variant="outline" className="rounded-full" onClick={() => navigate("/my-gifts")} data-testid="ranking-gifts-link"><Gift className="w-4 h-4 mr-1" /> {__t("Mis regalos")}</Button>
            </div>
            <p className="text-[11px] text-muted-foreground">{__t("Cuenta el Octo recibido de otras personas en")} {OCTO_UNIT.A}, {OCTO_UNIT.B} o {OCTO_UNIT.C}{__t(". Las cuentas de prueba no participan.")}</p>
          </>
        )}
      </div>
    </div>
  );
}
