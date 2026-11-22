import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";

const API = process.env.REACT_APP_BACKEND_URL + "/api";
// Un solo reproductor para toda la app: al empezar uno, el anterior se detiene.
let current = null;
const listeners = new Set();
const stopCurrent = () => { if (current) { try { current.audio.pause(); } catch { /* ignore */ } current.onStop?.(); current = null; } };

/** useSpeaker — reproduce voz generada por BRUNO (POST → MP3). `speak({ text })` o `speak({ path, body })`. */
export default function useSpeaker() {
  const { token } = useAuth();
  const [state, setState] = useState("idle"); // idle | loading | playing
  const mine = useRef(null);

  useEffect(() => { const l = () => {}; listeners.add(l); return () => { listeners.delete(l); if (mine.current && current === mine.current) stopCurrent(); }; }, []);

  const stop = useCallback(() => { if (mine.current && current === mine.current) stopCurrent(); mine.current = null; setState("idle"); }, []);

  const speak = useCallback(async ({ text, path = "/ai/speak", body, query = "" }) => {
    if (state !== "idle") { stop(); return; }
    stopCurrent();
    setState("loading");
    try {
      const res = await fetch(`${API}${path}${query}`, { method: "POST", headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json" }, body: JSON.stringify(body || { text }) });
      if (!res.ok) throw new Error(`tts_${res.status}`);
      const url = URL.createObjectURL(await res.blob());
      const audio = new Audio(url);
      const entry = { audio, onStop: () => { URL.revokeObjectURL(url); setState("idle"); } };
      mine.current = entry; current = entry;
      audio.onended = () => { if (current === entry) { current = null; } entry.onStop(); };
      audio.onerror = () => { if (current === entry) current = null; entry.onStop(); };
      await audio.play();
      setState("playing");
      return true;
    } catch (e) {
      setState("idle");
      throw e;
    }
  }, [state, stop, token]);

  return { speak, stop, state, speaking: state === "playing", loading: state === "loading" };
}
