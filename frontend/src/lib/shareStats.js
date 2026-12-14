import { useEffect } from "react";
import axios from "axios";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

/* Registra un escaneo de QR/enlace compartido cuando la URL trae ?ref=… (una vez por sesión y ref). */
export function useShareHit(target) {
  useEffect(() => {
    try {
      const ref = new URLSearchParams(window.location.search).get("ref");
      if (!ref) return;
      const key = `bruno_hit_${ref}`;
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
      axios.post(`${API}/share-stats/hit`, { ref, referrer: document.referrer || "", target }).catch(() => {});
    } catch { /* ignore */ }
  }, [target]);
}

// Ref corto (7 caracteres) para que el enlace compartido no se alargue; casi imposible que se repita.
export const newShareRef = () => { const a = "abcdefghjkmnpqrstuvwxyz23456789"; let r = ""; const b = (window.crypto?.getRandomValues?.(new Uint8Array(7))) || Array.from({ length: 7 }, () => Math.floor(Math.random() * 256)); for (let i = 0; i < 7; i++) r += a[b[i] % a.length]; return r; };
export const withRef = (url, ref) => `${url}${url.includes("?") ? "&" : "?"}ref=${ref}`;

export const NETWORK_LABELS = { instagram: "Instagram", facebook: "Facebook", whatsapp: "WhatsApp", telegram: "Telegram", x: "X", linkedin: "LinkedIn", tiktok: "TikTok", snapchat: "Snapchat", bruno: "BRUNO", qr: "Cámara / QR", web: "Web" };
