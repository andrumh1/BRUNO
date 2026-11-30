import { useEffect, useState } from "react";

/** true cuando la media query se cumple (SSR-safe). */
export const useMediaQuery = (query) => {
  const [ok, setOk] = useState(() => (typeof window !== "undefined" && window.matchMedia ? window.matchMedia(query).matches : false));
  useEffect(() => {
    const mq = window.matchMedia(query);
    const h = (e) => setOk(e.matches);
    setOk(mq.matches); mq.addEventListener?.("change", h);
    return () => mq.removeEventListener?.("change", h);
  }, [query]);
  return ok;
};
