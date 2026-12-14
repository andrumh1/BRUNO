/* Sincroniza la preferencia de idioma (auto | es | en) con la cuenta y aplica los cambios:
 *  - al iniciar sesión se aplica la preferencia guardada en el servidor (user_preferences.language);
 *  - cada cambio hecho en la app se guarda en el servidor (si hay sesión) junto con el idioma efectivo (language_resolved,
 *    para correos y notificaciones) y después se recarga la interfaz para que también las etiquetas de módulo cambien. */
import { useEffect, useRef } from "react";
import axios from "axios";
import { useAuth } from "@/contexts/AuthContext";
import { getGeoCountry, useLanguage, setLanguagePref, getLanguagePref, reloadForLanguage, LANGUAGE_PREFS } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function LanguageProfileSync() {
  const { token } = useAuth();
  const { language, pref } = useLanguage();
  const initial = useRef({ language, pref });
  const serverPref = useRef(null);

  useEffect(() => {
    serverPref.current = null;
    if (!token) return undefined;
    let cancelled = false;
    const auth = { headers: { Authorization: `Bearer ${token}` }, timeout: 10000 };
    axios.get(`${API}/settings/preferences`, auth)
      .then((r) => {
        if (cancelled) return;
        const p = r.data?.language;
        const userSet = !!r.data?.language_set_at; // solo una elección hecha por el usuario manda sobre el dispositivo
        if (LANGUAGE_PREFS.includes(p) && userSet) { serverPref.current = p; setLanguagePref(p); }
        else { serverPref.current = "unset"; if (getLanguagePref() !== "auto") axios.put(`${API}/settings/preferences`, { language: getLanguagePref(), language_resolved: language }, auth).catch(() => {}); }
        if (r.data?.language_resolved !== language) axios.put(`${API}/settings/preferences`, { language_resolved: language, country_resolved: getGeoCountry() || undefined }, auth).catch(() => {});
      })
      .catch(() => { if (!cancelled) serverPref.current = "unset"; });
    return () => { cancelled = true; };
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (language === initial.current.language && pref === initial.current.pref) return;
    initial.current = { language, pref };
    const needsSave = token && serverPref.current !== pref;
    if (!needsSave) { reloadForLanguage(); return; }
    serverPref.current = pref;
    axios.put(`${API}/settings/preferences`, { language: pref, language_resolved: language, country_resolved: getGeoCountry() || undefined }, { headers: { Authorization: `Bearer ${token}` }, timeout: 8000 })
      .catch(() => {})
      .finally(reloadForLanguage);
  }, [language, pref, token]);

  return null;
}
