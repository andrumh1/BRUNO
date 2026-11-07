/* Sincroniza el idioma de interfaz con el perfil del usuario y aplica los cambios de idioma:
 *  - al iniciar sesión se aplica el idioma guardado en el servidor (user_preferences.language);
 *  - cada cambio hecho en la app se guarda en el servidor (si hay sesión) y después se recarga la interfaz
 *    para que también las etiquetas definidas como constantes de módulo queden en el idioma elegido. */
import { useEffect, useRef } from "react";
import axios from "axios";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage, setGlobalLanguage, reloadForLanguage, SUPPORTED_UI_LANGUAGES } from "@/contexts/LanguageContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function LanguageProfileSync() {
  const { token } = useAuth();
  const { language } = useLanguage();
  const initialLang = useRef(language);
  const serverLang = useRef(null);

  useEffect(() => {
    serverLang.current = null;
    if (!token) return undefined;
    let cancelled = false;
    axios.get(`${API}/settings/preferences`, { headers: { Authorization: `Bearer ${token}` }, timeout: 10000 })
      .then((r) => {
        if (cancelled) return;
        const lang = r.data?.language;
        if (SUPPORTED_UI_LANGUAGES.includes(lang)) { serverLang.current = lang; setGlobalLanguage(lang); }
        else serverLang.current = "unset";
      })
      .catch(() => { if (!cancelled) serverLang.current = "unset"; });
    return () => { cancelled = true; };
  }, [token]);

  useEffect(() => {
    if (language === initialLang.current) return;
    initialLang.current = language;
    const needsSave = token && serverLang.current !== language;
    if (!needsSave) { reloadForLanguage(); return; }
    serverLang.current = language;
    axios.put(`${API}/settings/preferences`, { language }, { headers: { Authorization: `Bearer ${token}` }, timeout: 8000 })
      .catch(() => {})
      .finally(reloadForLanguage);
  }, [language, token]);

  return null;
}
