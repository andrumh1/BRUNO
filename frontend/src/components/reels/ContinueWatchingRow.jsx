/* "Continuar viendo": videos del historial privado dejados a medias.
 * variant "reels" = franja de burbujas de vidrio (tamaño Historias) sobre el feed; "profile" = fila en el perfil. */
import React, { useEffect, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { Play, X, History } from "lucide-react";
import { motion, useMotionValue, useTransform } from "framer-motion";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const fmt = (s) => { s = Math.max(0, Math.round(s || 0)); const m = Math.floor(s / 60); return `${m}:${String(s % 60).padStart(2, "0")}`; };
export const resumeHref = (item) => `/reels?id=${item.id}&t=${Math.max(0, Math.floor(item.resume_position || 0))}`;

export function useContinueWatching(token) {
  const [items, setItems] = useState(null);
  const headers = { Authorization: `Bearer ${token}` };
  const load = () => { if (!token) { setItems([]); return; } axios.get(`${API}/posts/continue-watching`, { headers }).then((r) => setItems(r.data || [])).catch(() => setItems([])); };
  useEffect(load, [token]); // eslint-disable-line
  useEffect(() => { const h = () => load(); window.addEventListener("bruno:watch-history-changed", h); return () => window.removeEventListener("bruno:watch-history-changed", h); }, [token]); // eslint-disable-line
  const remove = async (id) => { setItems((l) => (l || []).filter((x) => x.id !== id)); try { await axios.delete(`${API}/posts/${id}/progress`, { headers }); } catch { /* ignore */ } };
  return { items, remove, reload: load };
}

/* Burbuja de vidrio: miniatura circular estática + anillo de progreso + reflejo. */
function Bubble({ item, onOpen }) {
  const pct = Math.max(0, Math.min(100, item.resume_pct || 0));
  const R = 26, C = 2 * Math.PI * R;
  return (
    <button type="button" onClick={onOpen} className="shrink-0 flex flex-col items-center gap-1 w-[60px] active:scale-95 transition-transform" data-testid={`cw-open-${item.id}`} aria-label={`${__t("Continuar viendo")} ${fmt(item.resume_position)}`}>
      <span className="relative w-14 h-14 rounded-full grid place-items-center cw-bubble" data-testid={`cw-item-${item.id}`}>
        <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 56 56" aria-hidden>
          <circle cx="28" cy="28" r={R} fill="none" stroke="rgba(255,255,255,.22)" strokeWidth="2.5" />
          <circle cx="28" cy="28" r={R} fill="none" stroke="hsl(var(--primary))" strokeWidth="2.5" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - pct / 100)} data-testid={`cw-progress-${item.id}`} data-pct={pct} />
        </svg>
        <span className="relative w-[42px] h-[42px] rounded-full overflow-hidden bg-zinc-900 grid place-items-center">
          {item.thumbnail_url || item.poster_url ? <img src={item.thumbnail_url || item.poster_url} alt="" className="w-full h-full object-cover" draggable={false} /> : <Play className="w-4 h-4 text-white/80" />}
        </span>
        <span className="absolute inset-0 rounded-full pointer-events-none cw-gloss" />
      </span>
      <span className="text-[10px] font-semibold text-white/90 drop-shadow tabular-nums leading-none">{fmt(item.resume_position)}</span>
    </button>
  );
}

const Thumb = ({ item, onOpen, onRemove, dark, compact }) => (
  <div className={`relative shrink-0 ${compact ? "w-[72px]" : "w-24"}`} data-testid={`cw-item-${item.id}`}>
    <button type="button" onClick={onOpen} className={`block ${compact ? "w-[72px]" : "w-24"} aspect-[9/14] rounded-xl overflow-hidden bg-black relative text-left`} data-testid={`cw-open-${item.id}`}>
      {item.thumbnail_url ? <img src={item.thumbnail_url} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full bg-zinc-900" />}
      <span className="absolute inset-0 grid place-items-center"><span className={`${compact ? "w-7 h-7" : "w-8 h-8"} rounded-full bg-white/85 grid place-items-center`}><Play className="w-4 h-4 text-black fill-black ml-0.5" /></span></span>
      <span className="absolute left-1.5 bottom-2.5 text-[10px] font-semibold text-white drop-shadow">{fmt(item.resume_position)}{item.resume_duration ? ` / ${fmt(item.resume_duration)}` : ""}</span>
      <span className="absolute left-0 right-0 bottom-0 h-1 bg-white/25"><span className="block h-full bg-primary" style={{ width: `${item.resume_pct || 0}%` }} data-testid={`cw-progress-${item.id}`} /></span>
    </button>
    <button type="button" onClick={onRemove} className={`absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full grid place-items-center shadow ${dark ? "bg-black/70 text-white" : "bg-background text-foreground border"}`} aria-label={__t("Quitar")} data-testid={`cw-remove-${item.id}`}><X className="w-3 h-3" /></button>
    {item.user?.name && <p className={`mt-1 text-[10px] truncate ${dark ? "text-white/80" : "text-muted-foreground"}`}>@{item.user.username || item.user.name}</p>}
  </div>
);

export default function ContinueWatchingRow({ token, variant = "profile", visible = true, reveal }) {
  const navigate = useNavigate();
  const { items, remove } = useContinueWatching(token);
  const full = useMotionValue(1);
  const mv = reveal || full;
  const y = useTransform(mv, [0, 1], [-14, 0]);
  if (!items || items.length === 0) return null;
  const open = (item) => navigate(resumeHref(item));

  if (variant === "reels") {
    if (!visible) return null;
    return (
      <motion.div className="absolute right-0 z-20 pointer-events-none" style={{ left: 60, top: "calc(var(--safe-top, 0px) + 142px)", opacity: mv, y }} data-testid="continue-watching-reels">
        {/* La franja no detiene el gesto vertical del feed (touch-action: pan-x solo deja el desplazamiento horizontal al navegador). */}
        <div className="flex items-center gap-3 overflow-x-auto scrollbar-none pl-1 pr-3 py-1 pointer-events-auto" style={{ touchAction: "pan-x", WebkitOverflowScrolling: "touch" }} data-testid="continue-watching-strip">
          <span className="shrink-0 flex flex-col items-center gap-1 w-[60px]" aria-hidden>
            <span className="w-14 h-14 rounded-full grid place-items-center cw-bubble"><History className="w-5 h-5 text-white" /></span>
            <span className="text-[10px] font-semibold text-white/90 drop-shadow leading-none">{__t("Continuar")}</span>
          </span>
          {items.map((it) => <Bubble key={it.id} item={it} onOpen={() => open(it)} />)}
        </div>
      </motion.div>
    );
  }
  return (
    <section className="mb-5" data-testid="continue-watching-profile">
      <p className="text-sm font-semibold flex items-center gap-1.5 mb-2"><History className="w-4 h-4 text-primary" /> {__t("Continuar viendo")}</p>
      <div className="flex gap-2.5 overflow-x-auto pb-2 -mx-1 px-1 scrollbar-none" style={{ WebkitOverflowScrolling: "touch" }}>{items.map((it) => <Thumb key={it.id} item={it} compact onOpen={() => open(it)} onRemove={() => remove(it.id)} />)}</div>
    </section>
  );
}
