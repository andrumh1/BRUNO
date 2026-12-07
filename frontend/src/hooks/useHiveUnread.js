import { useEffect, useState } from "react";
import axios from "axios";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

// Respuestas llegadas desde HIVE sin leer: cada 45 s, al volver a la pestaña y con cada mensaje nuevo / lectura.
export function useHiveUnread(token) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!token) { setCount(0); return undefined; }
    let alive = true;
    const load = () => axios.get(`${API}/ovc/hive/unread`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => { if (alive) setCount(r.data?.count || 0); }).catch(() => {});
    load();
    const iv = setInterval(load, 45000);
    const onVis = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("bruno:chat-message", load);
    window.addEventListener("bruno:messages-read", load);
    return () => { alive = false; clearInterval(iv); document.removeEventListener("visibilitychange", onVis); window.removeEventListener("bruno:chat-message", load); window.removeEventListener("bruno:messages-read", load); };
  }, [token]);
  return count;
}
