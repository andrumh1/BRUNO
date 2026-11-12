/* Menciones @ compartidas: hook de autocompletado (pool local + búsqueda global) y texto con @usuario → perfil. */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { AtSign, UserCheck } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";

const API = process.env.REACT_APP_BACKEND_URL + "/api";
const AT_TAIL = /(^|\s)@([A-Za-z0-9_.]*)$/;
export const MENTION_SPLIT = /(@[A-Za-z][A-Za-z0-9_.]*)/g;

/** @ de una persona: su @usuario global o, para cuentas sin @, su nombre compactado en minúsculas (mismo criterio que el backend). */
export const handleOf = (u) => (u?.handle || "").toLowerCase() || (u?.username || u?.name || u?.display_name || "usuario").trim().replace(/\s+/g, "").toLowerCase();

/** Resuelve un @ a id con el mapa guardado en el comentario/mensaje (`mentions_map`) y, si no, con una lista de usuarios conocidos. */
export const resolverFor = (map, pool = []) => (h) => {
  const k = (h || "").toLowerCase();
  if (map && map[k]) return map[k];
  return (pool || []).find((u) => u && handleOf(u) === k)?.id || null;
};

const REAL_HANDLE = /^[a-z][a-z0-9_.]{2,19}$/;

/** Detecta "@abc" al final del texto, busca sugerencias (pool local primero, luego global) y devuelve cómo insertar. */
export function useMentionSuggest(text, token, pool = [], { excludeId } = {}) {
  const m = AT_TAIL.exec(text || "");
  const query = m ? m[2] : null;
  const [remote, setRemote] = useState([]);
  const picked = useRef([]); // [{id, handle}]
  useEffect(() => {
    if (query === null || !token || !query) { setRemote([]); return undefined; }
    const ctl = new AbortController();
    const t = setTimeout(() => {
      axios.get(`${API}/users/mention-search`, { params: { q: query, limit: 6 }, headers: { Authorization: `Bearer ${token}` }, signal: ctl.signal })
        .then((r) => setRemote(r.data || [])).catch(() => {});
    }, 160);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [query, token]);
  const results = useMemo(() => {
    if (query === null) return [];
    const q = query.toLowerCase();
    const local = (pool || []).filter((u) => u && u.id !== excludeId && (handleOf(u).includes(q) || (u.display_name || u.username || "").toLowerCase().includes(q)));
    const ids = new Set(local.map((u) => u.id));
    return [...local, ...(q ? remote : []).filter((u) => !ids.has(u.id) && u.id !== excludeId)].slice(0, 7);
  }, [query, pool, remote, excludeId]);
  const insert = (u, setText) => {
    const h = handleOf(u);
    setText((prev) => (prev || "").replace(AT_TAIL, `$1@${h} `));
    if (!picked.current.some((x) => x.id === u.id)) picked.current.push({ id: u.id, handle: h });
  };
  const present = (finalText) => picked.current.filter((x) => (finalText || "").toLowerCase().includes(`@${x.handle.toLowerCase()}`));
  const collect = (finalText) => present(finalText).map((x) => x.id);
  const collectMap = (finalText) => Object.fromEntries(present(finalText).map((x) => [x.handle.toLowerCase(), x.id]));
  const reset = () => { picked.current = []; };
  return { query, results, insert, collect, collectMap, reset };
}

/** Lista flotante de sugerencias (misma estética glass de BRUNO). */
export function MentionSuggestions({ results, onPick, testid = "mention-picker", className = "" }) {
  if (!results || results.length === 0) return null;
  return (
    <div className={`no-glass rounded-2xl border shadow-xl overflow-hidden ${className}`} style={{ background: "hsl(var(--card))" }} data-testid={testid}>
      <div className="max-h-60 overflow-y-auto">
      <p className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1"><AtSign className="w-3 h-3" /> {__t("Mencionar")}</p>
      {results.map((u) => (
        <button key={u.id} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => onPick(u)} className="w-full flex items-center gap-3 px-3 py-2 hover:bg-muted text-left" data-testid={`mention-option-${u.id}`}>
          {u.avatar_url ? <img src={u.avatar_url} alt="" className="w-8 h-8 rounded-full object-cover" /> : <span className="w-8 h-8 rounded-full bg-primary/15 text-primary font-bold text-xs flex items-center justify-center">{(u.display_name || u.name || u.username || "?")[0].toUpperCase()}</span>}
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium truncate">{u.display_name || u.name || u.username}</span>
            <span className="block text-[11px] text-muted-foreground truncate">@{handleOf(u)}</span>
          </span>
          {u.is_following && <UserCheck className="w-3.5 h-3.5 text-primary shrink-0" />}
        </button>
      ))}
      </div>
    </div>
  );
}

/** Texto con @usuario y #hashtag enlazados. `resolve(handle)` opcional devuelve un id de perfil conocido; si no, va a /@usuario. */
export function MentionText({ text, resolve, className = "", linkClass = "font-semibold text-primary hover:underline", hashtags = true }) {
  if (!text) return null;
  const parts = text.split(hashtags ? /(@[A-Za-z][A-Za-z0-9_.]*|#[\p{L}\p{N}_]+)/gu : MENTION_SPLIT);
  return (
    <span className={className}>
      {parts.map((part, i) => {
        if (part.startsWith("@") && part.length > 1) {
          const h = part.slice(1).replace(/\.+$/, "");
          const trail = part.slice(1 + h.length);
          const id = resolve?.(h);
          if (!id && !REAL_HANDLE.test(h)) return <React.Fragment key={`m-${i}`}>{part}</React.Fragment>;
          return (
            <React.Fragment key={`m-${i}`}>
              <Link to={id ? `/profile/${id}` : `/@${h}`} className={linkClass} onClick={(e) => e.stopPropagation()} data-testid={`mention-${h}`}>@{h}</Link>{trail}
            </React.Fragment>
          );
        }
        if (hashtags && part.startsWith("#") && part.length > 1) {
          return <Link key={`h-${i}`} to={`/hashtag/${part.slice(1)}`} className={linkClass} onClick={(e) => e.stopPropagation()} data-testid={`hashtag-${part.slice(1)}`}>{part}</Link>;
        }
        return <React.Fragment key={`t-${i}`}>{part}</React.Fragment>;
      })}
    </span>
  );
}
