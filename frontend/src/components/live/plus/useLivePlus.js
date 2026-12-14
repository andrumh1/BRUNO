/* eslint-disable react-hooks/exhaustive-deps */
/* B-Live+: estado compartido por anfitrión y espectadores — batalla, distribución de pantallas, productos fijados,
   invitaciones (batalla o invitado) y mega regalos de otros lives. Escucha los mensajes del WebSocket del live
   que useLiveRTC reenvía como «bruno:live-ws». */
import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";

const API = process.env.REACT_APP_BACKEND_URL + "/api";

export function useLivePlus({ liveId, token, live, enabled = true }) {
  const [battle, setBattle] = useState(null);
  const [layout, setLayout] = useState(live?.layout || { mode: "auto" });
  const [maxGuests, setMaxGuests] = useState(live?.max_guests || 8);
  const [products, setProducts] = useState([]);
  const [battleInvite, setBattleInvite] = useState(null);
  const [guestInvite, setGuestInvite] = useState(null);
  const [megaBanner, setMegaBanner] = useState(null);
  const [skew, setSkew] = useState(0); // reloj del servidor − reloj local (para el contador de la batalla)
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const megaTimer = useRef(null);

  const applyBattle = useCallback((b) => {
    if (b?.server_now) setSkew(new Date(b.server_now).getTime() - Date.now());
    setBattle(b || null);
  }, []);

  useEffect(() => { if (live?.layout) setLayout(live.layout); if (live?.max_guests) setMaxGuests(live.max_guests); }, [live?.layout?.mode, live?.layout?.focus_id, live?.max_guests]);

  // Estado inicial al entrar
  useEffect(() => {
    if (!enabled || !liveId) return;
    axios.get(`${API}/lives/${liveId}/battle`).then((r) => applyBattle(r.data?.battle)).catch(() => {});
    axios.get(`${API}/lives/${liveId}/products`).then((r) => setProducts(Array.isArray(r.data) ? r.data : [])).catch(() => {});
  }, [enabled, liveId]);

  useEffect(() => {
    if (!enabled) return undefined;
    const on = (e) => {
      const { liveId: lid, msg } = e.detail || {};
      if (lid !== liveId || !msg) return;
      switch (msg.type) {
        case "battle": case "battle_score": applyBattle(msg.battle); if (msg.battle?.status !== "pending") setBattleInvite(null); break;
        case "battle_invite": setBattleInvite({ ...msg.battle, from: msg.from, receivedAt: Date.now() }); break;
        case "battle_declined": setBattleInvite(null); window.dispatchEvent(new CustomEvent("bruno:battle-declined", { detail: msg })); break;
        case "layout": setLayout(msg.layout || { mode: "auto" }); if (msg.max_guests) setMaxGuests(msg.max_guests); break;
        case "products": setProducts(msg.products || []); break;
        case "guest_invite": setGuestInvite({ mode: msg.mode, host_name: msg.host_name }); break;
        case "mega_gift": clearTimeout(megaTimer.current); setMegaBanner(msg.gift); megaTimer.current = setTimeout(() => setMegaBanner(null), 9000); break;
        default: break;
      }
    };
    window.addEventListener("bruno:live-ws", on);
    return () => { window.removeEventListener("bruno:live-ws", on); clearTimeout(megaTimer.current); };
  }, [enabled, liveId]);

  // Si el temporizador terminó y no llegó el resultado (red), lo pedimos al servidor
  useEffect(() => {
    if (!battle || battle.status !== "active") return undefined;
    const ms = new Date(battle.ends_at).getTime() - (Date.now() + skew) + 1500;
    const t = setTimeout(() => axios.get(`${API}/lives/${liveId}/battle`).then((r) => applyBattle(r.data?.battle)).catch(() => {}), Math.max(500, ms));
    return () => clearTimeout(t);
  }, [battle?.id, battle?.status, battle?.ends_at]);

  // El resultado se muestra RESULT_SECONDS y luego se limpia
  useEffect(() => {
    if (!battle || battle.status !== "ended") return undefined;
    const end = new Date(battle.ended_at || Date.now()).getTime() + (battle.result_seconds || 30) * 1000;
    const t = setTimeout(() => setBattle((b) => (b?.id === battle.id && b.status === "ended" ? null : b)), Math.max(1000, end - (Date.now() + skew)));
    return () => clearTimeout(t);
  }, [battle?.id, battle?.status]);

  const post = (path, body) => axios.post(`${API}${path}`, body || {}, { headers });
  return {
    battle, setBattle: applyBattle, skew, layout, setLayoutLocal: setLayout, maxGuests, products, setProducts,
    battleInvite, setBattleInvite, guestInvite, setGuestInvite, megaBanner, setMegaBanner,
    startBattle: (body) => post(`/lives/${liveId}/battle`, body).then((r) => { applyBattle(r.data); return r.data; }),
    respondBattle: (id, accept) => post(`/battles/${id}/respond`, { accept }).then((r) => { setBattleInvite(null); if (r.data?.status) applyBattle(r.data); return r.data; }),
    endBattle: (id) => post(`/battles/${id}/end`).then((r) => { if (r.data?.status) applyBattle(r.data); return r.data; }),
    setLayout: (body) => post(`/lives/${liveId}/layout`, body).then((r) => { setLayout(r.data.layout); if (r.data.max_guests) setMaxGuests(r.data.max_guests); return r.data; }),
    pinProducts: (ids) => post(`/lives/${liveId}/products`, { product_ids: ids }).then((r) => { setProducts(r.data); return r.data; }),
  };
}

/** Segundos que faltan (con el reloj del servidor) — se actualiza cada 250 ms. */
export function useCountdown(endsAt, skew = 0) {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (!endsAt) { setLeft(0); return undefined; }
    const tick = () => setLeft(Math.max(0, Math.ceil((new Date(endsAt).getTime() - (Date.now() + skew)) / 1000)));
    tick(); const id = setInterval(tick, 250); return () => clearInterval(id);
  }, [endsAt, skew]);
  return left;
}

export const fmtClock = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
export const fmtPts = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${(n / 1e3).toFixed(1)}K` : Number(n || 0).toLocaleString("es-CO"));
