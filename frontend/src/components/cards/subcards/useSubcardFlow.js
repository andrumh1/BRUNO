/* Identidad del visitante para las subtarjetas: cuenta BRUNO (token) o invitado con nombre y teléfono (guardado en este dispositivo). */
import { useCallback, useState } from "react";
import axios from "axios";
import { useAuth } from "@/contexts/AuthContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const GUEST_KEY = "bruno_subcard_guest";

export const readGuest = () => { try { return JSON.parse(localStorage.getItem(GUEST_KEY) || "null"); } catch { return null; } };
const newKey = () => { const a = new Uint8Array(16); crypto.getRandomValues(a); return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join(""); };
export const saveGuest = (g) => { const v = { ...g, key: g.key || readGuest()?.key || newKey() }; try { localStorage.setItem(GUEST_KEY, JSON.stringify(v)); } catch { /* ignore */ } return v; };

export const useSubcardFlow = (subcard) => {
  const { user, token } = useAuth();
  const [guest, setGuest] = useState(readGuest());
  const [busy, setBusy] = useState(false);
  const auth = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
  const needsIdentity = !user && !guest;

  const act = useCallback(async (type, payload = {}, g = guest) => {
    setBusy(true);
    try {
      const aff = (() => { try { return sessionStorage.getItem(`bruno_aff_${subcard.card_id || ""}`) || sessionStorage.getItem("bruno_aff"); } catch { return null; } })();
      const body = { type, payload: { ...(aff && type !== "click" ? { aff } : {}), ...payload }, ...(user ? {} : g ? { guest: g } : {}) };
      const { data } = await axios.post(`${API}/subcard-flows/${subcard.id}/act`, body, auth);
      return data;
    } finally { setBusy(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subcard?.id, token, user, guest]);

  const mine = useCallback(async () => {
    if (!user && !guest?.phone) return [];
    const { data } = await axios.get(`${API}/subcard-flows/${subcard.id}/me`, { ...auth, params: user ? {} : { phone: guest.phone, key: guest.key } });
    return data.items || [];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subcard?.id, token, user, guest]);

  const cancel = useCallback(async (entryId) => {
    const { data } = await axios.post(`${API}/subcard-flows/entries/${entryId}/cancel`, user ? {} : { phone: guest?.phone, key: guest?.key }, auth);
    return data;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, user, guest]);

  const identify = (g) => { const v = saveGuest(g); setGuest(v); return v; };
  return { user, token, guest, needsIdentity, identify, act, mine, cancel, busy };
};
