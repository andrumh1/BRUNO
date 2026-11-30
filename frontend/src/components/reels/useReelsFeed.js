import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";

const API = process.env.REACT_APP_BACKEND_URL + "/api";
const PAGE = 12;
const EXCLUDE_MAX = 80; // solo los últimos vistos viajan en la URL; el servidor ya conoce el historial del usuario
export const VALID_VIEW_PCT = 50; // ≥50 % visto = vista válida (los bucles no suman)

const anonId = () => { try { let a = localStorage.getItem("bruno-anon-id"); if (!a) { a = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem("bruno-anon-id", a); } return a; } catch { return undefined; } };

export const normalizeReel = (post, mediaIndex = 0) => {
  const allMedia = post.media || [];
  const firstMedia = allMedia[mediaIndex] || allMedia[0] || {};
  const firstAttach = (post.attachments || [])[0] || {};
  const url = firstMedia.url || firstMedia.secure_url || firstAttach.url || post.media_url || post.image_url;
  const isVideo = firstMedia.type === "video" || /\.(mp4|webm|mov|m4v|ogv)(\?|$)/i.test(url || "");
  const kind = isVideo ? "video" : url ? "image" : "text";
  return {
    ...post,
    kind,
    video_url: isVideo ? url : post.video_url || null,
    mp4_url: firstMedia.mp4_url || firstAttach.mp4_url || post.mp4_url || null,
    hls_url: firstMedia.hls_url || post.hls_url || null,
    duration: firstMedia.duration || post.duration || null,
    f_auto_url: firstMedia.f_auto_url || null,
    original_url: firstMedia.original_url || null,
    poster_url: firstMedia.poster_url || firstAttach.poster_url || post.poster_url || post.thumbnail_url || null,
    image_url: !isVideo ? url : post.image_url || post.thumbnail_url || null,
    thumbnail_url: post.thumbnail_url || firstMedia.poster_url || (!isVideo ? url : null),
    audio_name: post.audio?.name || post.audio_name || post.music?.title || null,
    sound_source_id: post.audio?.source_post_id || post.id,
    author: {
      id: post.user?.id || post.user_id || post.author?.id,
      name: post.user?.display_name || post.user?.name || post.author?.name,
      username: post.user?.username || post.user?.name || post.author?.name,
      avatar_url: post.user?.avatar_url || post.author?.avatar_url,
    },
    series: post.series || null,
    media_index: mediaIndex,
    group_total: allMedia.filter((m) => (m || {}).type === "video").length,
    _key: mediaIndex ? `${post.id}@${mediaIndex}` : undefined,
  };
};

/** Publicación en grupo: un reel virtual por cada video (empezando por el tocado, luego el resto en orden). Comparten id, likes y comentarios. */
export const expandGroup = (post, startIndex = 0) => {
  const idxs = (post.media || []).map((m, i) => ((m || {}).type === "video" ? i : -1)).filter((i) => i >= 0);
  if (idxs.length <= 1) return [normalizeReel(post, idxs[0] || 0)];
  const ordered = idxs.includes(startIndex) ? [startIndex, ...idxs.filter((i) => i !== startIndex)] : idxs;
  return ordered.map((i) => ({ ...normalizeReel(post, i), _key: `${post.id}@${i}`, group_pos: idxs.indexOf(i) + 1, group_total: idxs.length }));
};

/**
 * useReelsFeed — infinite, algorithmic reels feed with dedupe + history.
 *  mode: "for_you" | "following" | { userId }  (profile mode = chronological)
 */
/* Caché en memoria del feed (por modo) para volver exactamente al mismo video al salir a un perfil/comentarios. */
const FEED_CACHE = new Map();
const CACHE_TTL = 15 * 60 * 1000;
// El feed personalizado (likes, guardados, "siguiendo") nunca sobrevive a un cambio de cuenta.
try { window.addEventListener("bruno:account-changed", () => FEED_CACHE.clear()); } catch { /* SSR/test */ }
export const rememberFeedPosition = (key, index) => { const c = FEED_CACHE.get(key); if (c) { c.index = index; c.at = Date.now(); } };
export const feedCacheKey = (mode, profileUserId) => `${mode}|${profileUserId || ""}`;

export function useReelsFeed({ token, viewerId = null, authReady = true, mode, profileUserId, initialReelId, seriesId, initialMediaIndex = 0 }) {
  // La caché y la carga son POR ESPECTADOR: los flags is_liked/is_bookmarked pertenecen a quien mira. Nunca se sirve un feed
  // anónimo (o de otra cuenta) a un usuario con sesión, ni se pide el feed antes de saber quién es.
  const cacheKey = `${feedCacheKey(mode, profileUserId || seriesId)}|${viewerId || "anon"}`;
  const cached = !initialReelId && FEED_CACHE.get(cacheKey);
  const fresh = cached && Date.now() - cached.at < CACHE_TTL && cached.reels.length > 0;
  const [reels, setReels] = useState(fresh ? cached.reels : []);
  const [loading, setLoading] = useState(!fresh);
  const [loadingMore, setLoadingMore] = useState(false);
  const [done, setDone] = useState(fresh ? cached.done : false);
  const seenRef = useRef(fresh ? new Set(cached.seen) : new Set());
  const seedRef = useRef(fresh ? cached.seed : Math.floor(Math.random() * 1e9));
  const restoredIndex = fresh ? cached.index : 0;

  useEffect(() => {
    if (loading) return;
    FEED_CACHE.set(cacheKey, { reels, seen: [...seenRef.current], seed: seedRef.current, done, index: FEED_CACHE.get(cacheKey)?.index || 0, at: Date.now() });
  }, [reels, done, loading, cacheKey]);
  const headers = token ? { Authorization: `Bearer ${token}` } : {};

  const cycleRef = useRef(0); // nº de "vueltas" al reciclar contenido ya visto (claves únicas por vuelta)
  const orderRef = useRef([]); // ids en el orden mostrado (incluye reciclados) → el servidor evita repetir lo más reciente
  const fetchPage = useCallback(async (reset = false) => {
    if (reset) orderRef.current = [];
    const exclude = reset ? [] : orderRef.current.slice(-EXCLUDE_MAX);
    const url = profileUserId
      ? `${API}/posts?user_id=${profileUserId}&media_only=true&limit=60`
      : seriesId
        ? `${API}/series/${seriesId}/play`
      : mode === "long"
        ? `${API}/posts/recommended-videos?kind=video&long=1&limit=${PAGE}&mode=for_you&seed=${seedRef.current}&exclude=${exclude.join(",")}`
        : `${API}/posts/recommended-videos?kind=all&limit=${PAGE}&mode=${mode}&seed=${seedRef.current}&exclude=${exclude.join(",")}`;
    const res = await axios.get(url, { headers }).catch(() => ({ data: [] }));
    let list = (Array.isArray(res.data) ? res.data : [])
      .map(normalizeReel)
      .filter((r) => r.video_url || r.image_url || (r.content || "").trim() || r.card_id);
    if (profileUserId) list.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
    // Ya vistos en esta sesión (marcados `recycled` por el servidor o fuera de la ventana de exclude): vuelven con clave por vuelta.
    const recycled = reset ? [] : list.filter((r) => seenRef.current.has(r.id));
    list = list.filter((r) => reset || !seenRef.current.has(r.id));
    list.forEach((r) => seenRef.current.add(r.id));
    if (recycled.length) { cycleRef.current += 1; recycled.forEach((r) => list.push({ ...r, recycled: true, _key: `${r.id}#${cycleRef.current}` })); }
    orderRef.current.push(...list.map((r) => r.id));
    return list;
  }, [token, mode, profileUserId, seriesId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Clave de la última carga: si el feed vino de caché y la clave no cambió, no refetch (seguro ante StrictMode).
  const depsKey = `${cacheKey}|${initialReelId || ""}|${initialMediaIndex || 0}`;
  const fetchedKey = useRef(fresh ? depsKey : null);
  const inflight = useRef(null); // { key, promise } → una misma primera página se reutiliza si el efecto se re-ejecuta
  useEffect(() => {
    if (!authReady) return; // sesión aún resolviéndose: esperar para no cargar el feed como anónimo
    if (fetchedKey.current === depsKey) return;
    fetchedKey.current = depsKey;
    let cancelled = false, completed = false;
    if (!inflight.current || inflight.current.key !== depsKey) {
      seenRef.current = new Set();
      seedRef.current = Math.floor(Math.random() * 1e9);
      inflight.current = { key: depsKey, promise: fetchPage(true) };
    }
    setLoading(true); setDone(false);
    (async () => {
      const first = await inflight.current.promise;
      if (cancelled) return;
      inflight.current = null;
      // Deep-link: make sure the requested reel is first (si es un grupo con varios videos, primero circulan los del grupo)
      if (initialReelId && !first.some((r) => r.id === initialReelId)) {
        const raw = await axios.get(`${API}/posts/${initialReelId}`, { headers }).then((r) => r.data).catch(() => null);
        if (raw) { first.unshift(...expandGroup(raw, initialMediaIndex)); seenRef.current.add(raw.id); }
      } else if (initialReelId && !seriesId) {
        const idx = first.findIndex((r) => r.id === initialReelId);
        if (idx >= 0) { const [hit] = first.splice(idx, 1); first.unshift(...expandGroup(hit, initialMediaIndex)); }
      }
      setReels(first);
      setDone(profileUserId || seriesId ? true : first.length === 0);
      setLoading(false);
      completed = true;
    })();
    return () => { cancelled = true; if (!completed) fetchedKey.current = null; };
  }, [fetchPage, initialReelId, profileUserId, authReady, depsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadingRef = useRef(false);
  const emptyRounds = useRef(0);
  const loadMore = useCallback(async () => {
    if (loadingRef.current || loadingMore || done || profileUserId || seriesId) return;
    loadingRef.current = true;
    setLoadingMore(true);
    const more = await fetchPage(false);
    // Dedupe contra lo que ya está en pantalla (los reciclados llevan _key propia); si no llega nada, se reintenta en el próximo gesto
    setReels((prev) => { const keys = new Set(prev.map((r) => r._key || r.id)); const recent = new Set(prev.slice(-PAGE * 2).map((r) => r.id)); return [...prev, ...more.filter((r) => !keys.has(r._key || r.id) && !(r._key && recent.has(r.id)))]; });
    if (more.length === 0) { emptyRounds.current += 1; if (emptyRounds.current >= 3) setDone(true); } else emptyRounds.current = 0;
    setLoadingMore(false);
    loadingRef.current = false;
  }, [fetchPage, loadingMore, done, profileUserId]);

  // Impresión: el reel pasó por pantalla (señal "ya visto" para no repetirlo pronto). No suma vistas.
  const trackView = useCallback((id) => {
    axios.post(`${API}/posts/${id}/view`, { kind: "impression", anon_id: token ? undefined : anonId() }, { headers }).catch(() => {});
    try {
      const h = JSON.parse(localStorage.getItem("bruno-reels-history") || "[]").filter((x) => x !== id);
      h.unshift(id);
      localStorage.setItem("bruno-reels-history", JSON.stringify(h.slice(0, 200)));
    } catch (_) { /* ignore */ }
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  // Vista válida: ≥50 % visto en esta activación (el servidor descarta re-visionados en <10 min)
  const trackValidView = useCallback((id, pct, watchedS, duration) => {
    axios.post(`${API}/posts/${id}/view`, { kind: "valid", watched_pct: Math.round(pct), watched_s: watchedS, duration, anon_id: token ? undefined : anonId() }, { headers }).catch(() => {});
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  const patchReel = useCallback((id, patch) => {
    setReels((prev) => prev.map((r) => (r.id === id ? { ...r, ...(typeof patch === "function" ? patch(r) : patch) } : r)));
  }, []);

  const removeReel = useCallback((id) => setReels((prev) => prev.filter((r) => r.id !== id)), []);
  const removeByAuthor = useCallback((uid) => setReels((prev) => prev.filter((r) => (r.author?.id || r.user_id) !== uid)), []);
  return { reels, loading, loadingMore, done, loadMore, trackView, trackValidView, patchReel, removeReel, removeByAuthor, restoredIndex, cacheKey };
}
