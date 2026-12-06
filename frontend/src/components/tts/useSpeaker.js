import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";

const API = process.env.REACT_APP_BACKEND_URL + "/api";
// Tope de espera: el borde de producción corta a ~45 s sin respuesta; antes de eso avisamos y permitimos reintentar.
export const TTS_TIMEOUT_MS = 25000;
// Un solo reproductor para toda la app: al empezar uno, el anterior (cargando o sonando) se detiene.
let current = null;
let seq = 0;
const stopCurrent = () => {
  if (!current) return;
  const c = current; current = null;
  try { c.abort?.abort(); } catch { /* ignore */ }
  try { c.audio?.pause(); } catch { /* ignore */ }
  c.onStop?.();
};

/** useSpeaker — reproduce voz generada por BRUNO (POST → MP3). `speak(req)` siempre arranca; `toggle(req)` detiene si este botón ya suena/carga. */
export default function useSpeaker() {
  const { token } = useAuth();
  const [state, setState] = useState("idle"); // idle | loading | playing
  const mine = useRef(null);

  useEffect(() => () => { if (mine.current && current === mine.current) stopCurrent(); }, []);

  const stop = useCallback(() => { if (mine.current && current === mine.current) stopCurrent(); mine.current = null; setState("idle"); }, []);

  const speak = useCallback(async ({ text, path = "/ai/speak", body, query = "" }) => {
    stopCurrent();
    const id = ++seq;
    const abort = new AbortController();
    let url = null; let timedOut = false;
    const entry = { abort, audio: null, onStop: () => { if (url) URL.revokeObjectURL(url); if (mine.current === entry) { mine.current = null; setState("idle"); } } };
    mine.current = entry; current = entry;
    setState("loading");
    const timer = setTimeout(() => { timedOut = true; try { abort.abort(); } catch { /* ignore */ } }, TTS_TIMEOUT_MS);
    try {
      const res = await fetch(`${API}${path}${query}`, { method: "POST", signal: abort.signal, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json" }, body: JSON.stringify(body || { text }) });
      if (!res.ok) throw new Error(`tts_${res.status}`);
      const blob = await res.blob();
      clearTimeout(timer);
      if (id !== seq || current !== entry) return false; // cancelado o superado por otro
      if (!blob || blob.size < 200 || !/audio|octet/.test(blob.type || "audio")) throw new Error("tts_empty");
      url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      entry.audio = audio;
      audio.onended = () => { if (current === entry) current = null; entry.onStop(); };
      audio.onerror = () => { if (current === entry) current = null; entry.onStop(); };
      await audio.play();
      if (current !== entry) { audio.pause(); return false; }
      setState("playing");
      return true;
    } catch (e) {
      clearTimeout(timer);
      if (current === entry) current = null;
      entry.onStop();
      if (e?.name === "AbortError" && !timedOut) return false;
      if (timedOut) throw new Error("tts_timeout");
      throw e;
    }
  }, [token]);

  const toggle = useCallback(async (req) => { if (state !== "idle") { stop(); return false; } return speak(req); }, [state, stop, speak]);

  return { speak, toggle, stop, state, speaking: state === "playing", loading: state === "loading" };
}
