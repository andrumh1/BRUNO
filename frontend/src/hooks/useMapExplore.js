/* Mapa limpio: nada al abrir; sugerencias cercanas discretas (≤8, ~5 km), resultados solo al buscar/elegir categoría,
 * "Guardados" bajo demanda. Consultas por área visible con agrupación por zoom; se cancelan las peticiones obsoletas. */
import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
export const NEARBY_RADIUS_M = 5000;
export const NEARBY_LIMIT = 8;

export function useMapExplore({ mapRef, token, forceUnclustered = false }) {
  const [mode, setMode] = useState("clean"); // clean | nearby | search | saved
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(null);
  const [origin, setOrigin] = useState(null); // {lat,lng,source: gps|map|manual}
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const ctl = useRef(null);
  const seq = useRef(0);

  const begin = () => { ctl.current?.abort(); ctl.current = new AbortController(); seq.current += 1; setLoading(true); return { signal: ctl.current.signal, id: seq.current }; };
  const finish = (id, data) => { if (id !== seq.current) return; setItems(data.items || []); setTotal(data.total ?? (data.items || []).length); setLoading(false); };
  const fail = (id, e) => { if (id !== seq.current || axios.isCancel?.(e) || e?.name === "CanceledError") return; setItems([]); setTotal(0); setLoading(false); };

  const bbox = useCallback(() => {
    const map = mapRef.current;
    const b = map?.getBounds?.();
    if (!b) return null;
    const ne = b.getNorthEast(), sw = b.getSouthWest();
    return { min_lat: sw.lat(), max_lat: ne.lat(), min_lng: sw.lng(), max_lng: ne.lng(), zoom: forceUnclustered ? 18 : (map.getZoom?.() ?? 14) };
  }, [mapRef, forceUnclustered]);

  const loadNearby = useCallback((o) => {
    const { signal, id } = begin();
    axios.get(`${API}/map/nearby`, { params: { lat: o.lat, lng: o.lng, radius_m: NEARBY_RADIUS_M, limit: NEARBY_LIMIT }, signal })
      .then((r) => finish(id, r.data)).catch((e) => fail(id, e));
  }, []);

  const loadSearch = useCallback((q, cat) => {
    const b = bbox();
    if (!b) return;
    const { signal, id } = begin();
    axios.get(`${API}/map/explore`, { params: { ...b, q: q || undefined, category: cat || undefined }, signal })
      .then((r) => finish(id, r.data)).catch((e) => fail(id, e));
  }, [bbox]);

  const loadSaved = useCallback(() => {
    if (!token) return;
    const { signal, id } = begin();
    axios.get(`${API}/map/saved`, { headers: { Authorization: `Bearer ${token}` }, signal }).then((r) => finish(id, r.data)).catch((e) => fail(id, e));
  }, [token]);

  const search = (q, cat = null) => {
    const text = (q || "").trim();
    setQuery(text); setCategory(cat);
    if (!text && !cat) { clear(); return; }
    setMode("search"); loadSearch(text, cat);
  };
  const showSaved = () => { setQuery(""); setCategory(null); setMode("saved"); loadSaved(); };
  const showNearby = (o) => { const at = o || origin; setQuery(""); setCategory(null); setMode("nearby"); if (at) loadNearby(at); };
  const clear = () => { ctl.current?.abort(); seq.current += 1; setQuery(""); setCategory(null); setMode(origin ? "nearby" : "clean"); setLoading(false); if (origin) { loadNearby(origin); mapRef.current?.panTo?.({ lat: origin.lat, lng: origin.lng }); } else setItems([]); };

  // Primer origen (GPS o centro del mapa) → sugerencias discretas
  const setOriginAndSuggest = useCallback((o) => { setOrigin(o); if (mode === "clean" || mode === "nearby") { setMode("nearby"); loadNearby(o); } }, [mode, loadNearby]);

  // En modo búsqueda, recargar al mover/zoom (idle, con debounce)
  const idleTimer = useRef(null);
  const onIdle = useCallback(() => {
    if (mode !== "search") return;
    clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(() => loadSearch(query, category), 350);
  }, [mode, query, category, loadSearch]);
  useEffect(() => () => { clearTimeout(idleTimer.current); ctl.current?.abort(); }, []);

  const markers = items.filter((i) => i.kind !== "cluster");
  const clusters = items.filter((i) => i.kind === "cluster");
  return { mode, query, category, origin, items, markers, clusters, total, loading, search, showSaved, showNearby, clear, setOriginAndSuggest, onIdle };
}
