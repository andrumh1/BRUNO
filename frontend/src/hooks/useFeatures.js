import { useEffect, useState } from "react";
import axios from "axios";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const EMPTY = { paid_cards: false, subcards: false, antesala: false, affiliations: false, native_store_billing: false };
let cache = null;
let inflight = null;
const listeners = new Set();

export async function loadFeatures(force = false) {
  if (cache && !force) return cache;
  if (!inflight) {
    inflight = axios.get(`${API}/features`).then((r) => { cache = { ...EMPTY, ...r.data }; listeners.forEach((fn) => fn(cache)); return cache; }).catch(() => cache || EMPTY).finally(() => { inflight = null; });
  }
  return inflight;
}

/** Interruptores por módulo (servidor manda). Mientras carga devuelve todo apagado: nada nuevo aparece hasta confirmarse. */
export function useFeatures() {
  const [flags, setFlags] = useState(cache || EMPTY);
  useEffect(() => { listeners.add(setFlags); loadFeatures(); return () => listeners.delete(setFlags); }, []);
  return flags;
}
