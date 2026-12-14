/* Comunidad: varios reels a la vez en dos columnas, cada uno se reproduce solo (sin sonido) mientras está a la vista.
   Tocar uno lo abre a pantalla completa en Reels. Lives activos aparecen arriba con su insignia EN VIVO. */
import React, { useEffect, useRef, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { Loader2, Heart, Radio } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";
import { normalizeReel } from "@/components/reels/useReelsFeed";

const API = process.env.REACT_APP_BACKEND_URL + "/api";
const fmt = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : String(n || 0));

function Tile({ reel, onOpen, tall }) {
  const ref = useRef(null);
  const vid = useRef(null);
  useEffect(() => {
    const el = ref.current; if (!el || !reel.video_url) return undefined;
    const io = new IntersectionObserver(([e]) => {
      const v = vid.current; if (!v) return;
      if (e.intersectionRatio >= 0.6) v.play?.().catch(() => {}); else v.pause?.();
    }, { threshold: [0, 0.6, 1] });
    io.observe(el);
    return () => io.disconnect();
  }, [reel.video_url]);
  const poster = reel.poster_url || reel.thumbnail_url || reel.image_url || undefined;
  return (
    <button ref={ref} type="button" onClick={() => onOpen(reel)} className={`relative w-full overflow-hidden rounded-2xl bg-black/80 text-left ${tall ? "aspect-[9/15]" : "aspect-[9/12]"}`} data-testid={`community-reel-${reel.id}`}>
      {reel.video_url
        ? <video ref={vid} src={reel.video_url} poster={poster} muted loop playsInline preload="metadata" className="absolute inset-0 w-full h-full object-cover" />
        : poster ? <img src={poster} alt="" className="absolute inset-0 w-full h-full object-cover" loading="lazy" />
        : <div className="absolute inset-0 grid place-items-center p-3 bg-gradient-to-br from-[#FF7000] to-[#1E8BFF] text-white text-sm font-bold">{(reel.content || "").slice(0, 90)}</div>}
      <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/80 to-transparent">
        {reel.content && <p className="text-[11px] text-white font-semibold line-clamp-2">{reel.content}</p>}
        <div className="mt-1 flex items-center gap-1.5 text-[10px] text-white/85">
          <span className="w-4 h-4 rounded-full overflow-hidden bg-white/20 shrink-0">{reel.author?.avatar_url && <img src={reel.author.avatar_url} alt="" className="w-full h-full object-cover" />}</span>
          <span className="truncate flex-1">{reel.author?.name || reel.author_name || ""}</span>
          <Heart className="w-3 h-3" />{fmt(reel.likes_count)}
        </div>
      </div>
    </button>
  );
}

export default function ReelsCommunityGrid({ token, onClose }) {
  const navigate = useNavigate();
  const [items, setItems] = useState(null);
  const [lives, setLives] = useState([]);
  useEffect(() => {
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    axios.get(`${API}/posts/recommended-videos`, { params: { kind: "all", limit: 30, mode: "for_you" }, headers })
      .then((r) => setItems((Array.isArray(r.data) ? r.data : []).map((p) => normalizeReel(p)).filter((x) => x.video_url || x.image_url || x.poster_url)))
      .catch(() => setItems([]));
    axios.get(`${API}/lives`, { headers }).then((r) => { const d = r.data; setLives((Array.isArray(d) ? d : d?.lives || d?.items || []).slice(0, 6)); }).catch(() => {});
  }, [token]);
  const open = (r) => { onClose?.(); navigate(`/reels?id=${r.id}`); };
  if (items === null) return <div className="py-10 grid place-items-center"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
  const cols = [[], []];
  items.forEach((r, i) => cols[i % 2].push({ r, tall: (i % 4 === 0) || (i % 4 === 3) }));
  return (
    <div data-testid="reels-community-grid">
      {lives.length > 0 && (
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-3" data-testid="community-lives">
          {lives.map((l) => (
            <button key={l.id} type="button" onClick={() => { onClose?.(); navigate(`/lives/${l.id}`); }} className="shrink-0 w-28 aspect-[3/4] relative rounded-2xl overflow-hidden bg-gradient-to-br from-[#141416] to-[#2a2a30] text-left" data-testid={`community-live-${l.id}`}>
              {l.cover_url && <img src={l.cover_url} alt="" className="absolute inset-0 w-full h-full object-cover" />}
              <span className="absolute top-1.5 left-1.5 h-5 px-1.5 rounded-full bg-[#FF7000] text-white text-[9px] font-black inline-flex items-center gap-1"><Radio className="w-3 h-3" />{__t("EN VIVO")}</span>
              <span className="absolute inset-x-0 bottom-0 p-1.5 text-[10px] text-white font-semibold bg-gradient-to-t from-black/80 to-transparent line-clamp-2">{l.host_name}</span>
            </button>
          ))}
        </div>
      )}
      {items.length === 0 ? <p className="text-sm text-muted-foreground text-center py-10">{__t("Aún no hay reels de la comunidad")}</p> : (
        <div className="grid grid-cols-2 gap-2 pb-4">
          {cols.map((c, ci) => <div key={ci} className="flex flex-col gap-2">{c.map(({ r, tall }) => <Tile key={r._key || r.id} reel={r} tall={tall} onOpen={open} />)}</div>)}
        </div>
      )}
    </div>
  );
}
