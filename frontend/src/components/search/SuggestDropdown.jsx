/* Estándar compartido de sugerencias en vivo (buscador global, B-Mall y B-Map):
 *  · sugerencias mientras se escribe (sin Enter), agrupadas por tipo en el mismo orden;
 *  · la X limpia texto Y resultados (lo hace el buscador que lo usa con `onClear`);
 *  · tocar una sugerencia abre el destino o rellena la consulta (según `onPick`). */
import React, { useEffect, useRef, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { Search, Store, MapPin, Radio, Hash, CreditCard, ShoppingBag, Clapperboard, User } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export const SUGGEST_GROUP_LABEL = { user: "Personas", card: "B-Cards", store: "Tiendas", product: "Productos", place: "Lugares", live: "Lives", series: "B-Series", hashtag: "Hashtags", video: "Videos", post: "Publicaciones" };
const ICON = { user: User, card: CreditCard, store: Store, product: ShoppingBag, place: MapPin, live: Radio, series: Clapperboard, hashtag: Hash };

/** Sugerencias en vivo con debounce (300 ms). `scope`: global | mall | map. */
export function useLiveSuggest(q, { scope = "global", token, minLen = 2 } = {}) {
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(false);
  const seq = useRef(0);
  useEffect(() => {
    const text = (q || "").trim();
    if (text.length < minLen) { setGroups([]); setLoading(false); return undefined; }
    const my = ++seq.current;
    setLoading(true);
    const id = setTimeout(async () => {
      try {
        const r = await axios.get(`${API}/search/suggest`, { params: { q: text, scope, grouped: true }, headers: token ? { Authorization: `Bearer ${token}` } : {} });
        if (my === seq.current) setGroups(r.data?.groups || []);
      } catch { if (my === seq.current) setGroups([]); }
      finally { if (my === seq.current) setLoading(false); }
    }, 300);
    return () => clearTimeout(id);
  }, [q, scope, token, minLen]);
  const clear = () => { seq.current += 1; setGroups([]); setLoading(false); };
  return { groups, loading, clear, hasAny: groups.some((g) => g.items.length > 0) };
}

/** Lista agrupada de sugerencias. `onPick(item)` decide qué hacer; por defecto navega a `item.url`. */
export function SuggestDropdown({ groups, onPick, testid = "live-suggestions", className = "" }) {
  const navigate = useNavigate();
  if (!groups?.length) return null;
  const pick = (it) => { if (onPick) onPick(it); else if (it.url) navigate(it.url); };
  return (
    <div className={`rounded-2xl border border-border/50 overflow-hidden shadow-lg ${className}`} style={{ background: "hsl(var(--background))" }} data-testid={testid}>
      {groups.map((g) => {
        const Icon = ICON[g.kind] || Search;
        return (
          <div key={g.kind} data-testid={`${testid}-group-${g.kind}`}>
            <p className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground flex items-center gap-1.5"><Icon className="w-3 h-3" />{__t(SUGGEST_GROUP_LABEL[g.kind] || g.kind)}</p>
            {g.items.map((it) => (
              <button key={`${g.kind}-${it.id}`} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(it)} className="w-full flex items-center gap-3 px-3 py-2 text-left hover:bg-foreground/[0.05] active:bg-foreground/[0.08]" data-testid={`${testid}-item-${g.kind}-${it.id}`}>
                <div className="w-8 h-8 rounded-full bg-foreground/[0.06] overflow-hidden grid place-items-center shrink-0">{it.avatar ? <img src={it.avatar} alt="" className="w-full h-full object-cover" /> : <Icon className="w-3.5 h-3.5 text-muted-foreground" />}</div>
                <div className="min-w-0"><p className="text-sm truncate">{it.label}</p>{it.sub && <p className="text-[11px] text-muted-foreground truncate">{it.sub}</p>}</div>
              </button>
            ))}
          </div>
        );
      })}
    </div>
  );
}
