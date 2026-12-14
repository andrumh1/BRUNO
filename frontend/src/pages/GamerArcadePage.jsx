/**
 * /gamer/arcade — B-Gamer Arcade 3D: un piso tipo arcade con el mismo motor del B-Mall 3D.
 * Cada juego es un local (pasillos por género). Caminas, ves cuáles están EN VIVO, entras al juego (su página: jugar,
 * comunidad, lives y reels) y, si lo activaste, hay una puerta que te lleva al B-Mall.
 * Mismas funciones del B-Mall: avatar, 1ª/3ª persona, velocidad x1–x3, flotar, mapa del piso, gente en vivo y chat «Di algo».
 */
import React, { useEffect, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { Gamepad2, Plus } from "lucide-react";
import BrunoMall, { createMallApi, STRINGS_ES, STRINGS_PT, STRINGS_GN } from "@/components/BrunoMall";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeProvider";
import { useLanguage, t as __t } from "@/contexts/LanguageContext";
import "@/components/BrunoMap/bruno-app-theme.css";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const ARCADE_ES = {
  ...STRINGS_ES,
  search: "Busca juegos", stores: (n) => `${n} ${n === 1 ? "juego" : "juegos"}`, allStores: "Todos los juegos", allStoresShort: "Juegos",
  exploreFloors: "B-Gamer Arcade", enterFloor: "Entrar al Arcade", enterNamed: (n) => `Entrar a ${n}`, enterStore: "Entrar al juego",
  tabs: { mall: "Arcade 3D" }, walkHint: "Camina con el joystick o tocando el piso · arrastra para mirar · toca un local para entrar al juego", mapTitle: "Mapa del Arcade", mapHint: "Toca un juego para llegar ya", weCreate: "Sube tu juego",
};

const ARCADE_PT = {
  ...STRINGS_PT,
  search: "Busque jogos", stores: (n) => `${n} ${n === 1 ? "jogo" : "jogos"}`, allStores: "Todos os jogos", allStoresShort: "Jogos",
  exploreFloors: "B-Gamer Arcade", enterFloor: "Entrar no Arcade", enterNamed: (n) => `Entrar em ${n}`, enterStore: "Entrar no jogo",
  tabs: { mall: "Arcade 3D" }, walkHint: "Caminhe com o joystick ou tocando no chão · arraste para olhar · toque numa loja para entrar no jogo", mapTitle: "Mapa do Arcade", mapHint: "Toque num jogo para chegar já", weCreate: "Envie seu jogo",
};

const ARCADE_GN = {
  ...STRINGS_GN,
  search: "Eheka ñembosarái", stores: (n) => `${n} ñembosarái`, allStores: "Opaite ñembosarái", allStoresShort: "Ñembosarái",
  exploreFloors: "B-Gamer Arcade", enterFloor: "Eike Arcade-pe", enterNamed: (n) => `Eike ${n}-pe`, enterStore: "Eike ñembosaráipe",
  tabs: { mall: "Arcade 3D" }, walkHint: "Eguata joystick reheve térã epokóvo yvy · embosyry rema'ẽ hag̃ua · epoko peteĩ mba'e róga reike hag̃ua ñembosaráipe", mapTitle: "Arcade mapa", mapHint: "Epoko peteĩ ñembosarái reg̃uahẽ hag̃ua ko'ag̃aite", weCreate: "Emondo nde ñembosarái",
};

export default function GamerArcadePage() {
  const navigate = useNavigate();
  const { user, token } = useAuth();
  const { resolved } = useTheme();
  const { language } = useLanguage();
  const apiRef = useRef(null);
  const H = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
  const api = useMemo(() => createMallApi({
    fetchMall: () => axios.get(`${API}/gamer/arcade`, H).then((r) => r.data),
    fetchStoreProducts: async () => [],
  }), [token]); // eslint-disable-line react-hooks/exhaustive-deps
  const self = useMemo(() => (user ? { name: (user.name || user.username || "").split(" ")[0], photo: user.avatar_url || "" } : undefined), [user]);
  useEffect(() => { document.documentElement.dataset.world = "1"; return () => { delete document.documentElement.dataset.world; }; }, []);

  // entrar a un juego = su página de B-Gamer; la puerta del B-Mall lleva al B-Mall 3D
  const pick = (s) => {
    const raw = s?.raw || {};
    if (raw.is_door) { navigate("/mall"); return true; }
    if (raw.game_id) { navigate(`/gamer/game/${raw.game_id}`); return true; }
    return false;
  };
  const barBtn = "w-9 h-9 rounded-full grid place-items-center hover:bg-foreground/10";
  return (
    <div className="fixed inset-x-0 top-0 z-0 bruno-mall-host bruno-arcade" style={{ bottom: "var(--nav-reserve, 64px)" }} data-testid="gamer-arcade-page">
      <BrunoMall
        api={api}
        theme={resolved === "dark" ? "dark" : "light"}
        strings={{ es: ARCADE_ES, pt: ARCADE_PT, gn: ARCADE_GN }[language] || { tabs: { mall: "Arcade 3D" }, search: "Search games", exploreFloors: "B-Gamer Arcade" }}
        onPickStore={pick}
        onBack={() => (window.history.length > 1 ? navigate(-1) : navigate("/gamer"))}
        barExtra={<>
          <button type="button" className={barBtn} onClick={() => navigate("/gamer")} aria-label="B-Gamer" title="B-Gamer" data-testid="arcade-home"><Gamepad2 className="w-[18px] h-[18px]" /></button>
          {user && <button type="button" className={barBtn} onClick={() => navigate("/gamer?tab=games")} aria-label={__t("Subir juego")} title={__t("Subir juego")}><Plus className="w-[18px] h-[18px]" /></button>}
        </>}
        onCreateStore={() => navigate("/gamer?tab=games")}
        self={self}
        demoCrowd={process.env.REACT_APP_DEMO === "1" ? ["Ana", "Leo", "Kim", "Sofía"] : undefined}
        onOpenProfile={(person) => person?.id && navigate(`/profile/${person.id}`)}
        onSaveAvatar={(style) => token && axios.put(`${API}/mall/avatar`, style, H).catch(() => {})}
        apiRef={apiRef}
      />
    </div>
  );
}
