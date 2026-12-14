/**
 * /gamer — B-Gamer: comunidad gamer de BRUNO.
 * Inicio (lives + reels gamer) · En vivo (B-Live, categoría Gamers) · Reels gamer · Comunidades (nichos → juegos → comunidades)
 * · Juegos (propios y enlaces externos) · Arcade 3D · Estudio (proyector y grabador de pantalla).
 */
import React, { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import axios from "axios";
import { motion } from "framer-motion";
import { ArrowLeft, Gamepad2, Radio, Film, Users, Plus, Box, MonitorUp, Settings2, Search, Home } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { brunoToast } from "@/components/bruno/BrunoToast";
import ScreenStudio from "@/components/gamer/ScreenStudio";
import { API, GameCard, CommunityCard, LiveCard, ReelTile, GameForm, CommunityForm, Sheet, GENRE_ES, GENRE_IDS } from "@/components/gamer/gamerKit";
import { t as __t } from "@/contexts/LanguageContext";
import { useDiscoverShelves, DiscoverProvider, ShelfSlot } from "@/components/discover/FeedShelves";

const TABS = [
  ["home", "Inicio", Home], ["live", "En vivo", Radio], ["reels", "Reels", Film], ["communities", "Comunidades", Users],
  ["games", "Juegos", Gamepad2], ["arcade", "Arcade 3D", Box], ["studio", "Estudio", MonitorUp],
];

export default function GamerPage() {
  const discover = useDiscoverShelves("gamer");
  return <DiscoverProvider value={discover}><GamerPageInner /></DiscoverProvider>;
}

function GamerPageInner() {
  const navigate = useNavigate();
  const loc = useLocation();
  const { token, user } = useAuth();
  const H = token ? { headers: { Authorization: `Bearer ${token}` } } : {};
  const [tab, setTab] = useState(() => new URLSearchParams(loc.search).get("tab") || "home");
  useEffect(() => { const t = new URLSearchParams(loc.search).get("tab"); if (t) setTab(t); }, [loc.search]);
  const [feed, setFeed] = useState({ reels: [], lives: [] });
  const [games, setGames] = useState([]);
  const [mine, setMine] = useState([]);
  const [communities, setCommunities] = useState([]);
  const [myCommunities, setMyCommunities] = useState([]);
  const [genre, setGenre] = useState("");
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("");
  const [me, setMe] = useState(null);
  const [gameForm, setGameForm] = useState(false);
  const [comForm, setComForm] = useState(false);
  const [settings, setSettings] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    axios.get(`${API}/gamer/feed`).then((r) => setFeed({ reels: r.data.reels || [], lives: r.data.lives || [] })).catch(() => {});
    axios.get(`${API}/gamer/games`, { params: { genre: genre || undefined, q: q || undefined }, ...H }).then((r) => setGames(r.data.games || [])).catch(() => setGames([]));
    axios.get(`${API}/gamer/communities`, { params: { kind: kind || undefined, q: q || undefined, parent_id: kind ? undefined : "" }, ...H }).then((r) => setCommunities(r.data.communities || [])).catch(() => setCommunities([]));
    if (token) {
      axios.get(`${API}/gamer/games`, { params: { mine: true }, ...H }).then((r) => setMine(r.data.games || [])).catch(() => {});
      axios.get(`${API}/gamer/communities`, { params: { mine: true }, ...H }).then((r) => setMyCommunities(r.data.communities || [])).catch(() => {});
      axios.get(`${API}/gamer/me`, H).then((r) => setMe(r.data)).catch(() => {});
    }
  }, [token, genre, q, kind]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);

  const go = (k) => { setTab(k); navigate(`/gamer?tab=${k}`, { replace: true }); };
  const needLogin = () => { if (!token) { navigate("/login?next=/gamer"); return true; } return false; };
  const saveGame = async (g) => { const r = await axios.post(`${API}/gamer/games`, g, H); setGameForm(false); brunoToast.success(__t("Juego publicado en B-Gamer")); load(); navigate(`/gamer/game/${r.data.id}`); };
  const saveCommunity = async (c) => { const r = await axios.post(`${API}/gamer/communities`, c, H); setComForm(false); load(); navigate(`/gamer/c/${r.data.id}`); };
  const join = async (c) => { if (needLogin()) return; setBusy(true); try { await axios.post(`${API}/gamer/communities/${c.id}/join`, {}, H); brunoToast.success(__t("Te uniste a") + ` ${c.name}`); load(); } catch (e) { brunoToast.error(e?.response?.data?.detail || __t("No se pudo unir")); } finally { setBusy(false); } };
  const saveMe = async (patch) => { if (needLogin()) return; const r = await axios.put(`${API}/gamer/me`, patch, H); setMe(r.data); };
  const goLive = (game) => { if (needLogin()) return; navigate(`/lives/start?category=gamers${game ? `&game=${encodeURIComponent(game.title)}&game_id=${game.id}` : ""}&screen=1`); };

  return (
    <div className="min-h-screen bg-background text-foreground" style={{ paddingBottom: "calc(var(--content-bottom, 96px) + 16px)" }} data-testid="gamer-page">
      {/* encabezado neón */}
      <header className="sticky top-0 z-30 bg-background/85 backdrop-blur-xl border-b border-emerald-500/20">
        <div className="max-w-5xl mx-auto px-3 pt-2 pb-2 flex items-center gap-2">
          <button type="button" onClick={() => navigate(-1)} className="w-9 h-9 rounded-full grid place-items-center hover:bg-muted" aria-label={__t("Volver")}><ArrowLeft className="w-5 h-5" /></button>
          <span className="w-9 h-9 rounded-xl grid place-items-center bg-emerald-500 text-black shadow-[0_0_20px_rgba(34,197,94,.5)]"><Gamepad2 className="w-5 h-5" /></span>
          <div className="min-w-0 flex-1"><h1 className="font-black text-lg leading-none">B-Gamer</h1><p className="text-[11px] text-muted-foreground truncate">{__t("Comunidad gamer de BRUNO")}</p></div>
          {user && <button type="button" onClick={() => setSettings(true)} className="w-9 h-9 rounded-full bg-muted grid place-items-center" aria-label={__t("Ajustes de B-Gamer")} data-testid="gamer-settings"><Settings2 className="w-4 h-4" /></button>}
        </div>
        <nav className="max-w-5xl mx-auto px-2 pb-2 flex gap-1.5 overflow-x-auto no-scrollbar" role="tablist" aria-label="B-Gamer">
          {TABS.map(([k, l, Icon]) => <button type="button" key={k} role="tab" aria-selected={tab === k} onClick={() => go(k)} className={`shrink-0 h-9 px-3 rounded-full text-sm font-semibold flex items-center gap-1.5 transition-colors ${tab === k ? "bg-emerald-500 text-black" : "bg-muted/70 hover:bg-muted"}`} data-testid={`gamer-tab-${k}`}><Icon className="w-4 h-4" />{__t(l)}</button>)}
        </nav>
      </header>

      <main className="max-w-5xl mx-auto px-3 pt-3 space-y-5">
        {(tab === "home" || tab === "live") && (
          <section>
            <div className="flex items-center justify-between mb-2"><h2 className="font-bold flex items-center gap-2"><Radio className="w-4 h-4 text-red-500" />{__t("En vivo ahora")}</h2>
              <button type="button" onClick={() => goLive(null)} className="h-9 px-3 rounded-full bg-red-500 text-white text-sm font-bold flex items-center gap-1.5" data-testid="gamer-go-live"><Radio className="w-4 h-4" />{__t("Transmitir")}</button></div>
            {feed.lives.length ? <div className="grid grid-cols-2 md:grid-cols-3 gap-2">{feed.lives.map((l) => <LiveCard key={l.id} l={l} />)}</div>
              : <p className="text-sm text-muted-foreground rounded-2xl bg-muted/40 p-4">{__t("Nadie está transmitiendo partidas ahora. ¡Sé el primero!")}</p>}
            <p className="text-[11px] text-muted-foreground mt-1.5">{__t("Los directos de B-Gamer también aparecen en el listado de B-Live, marcados como Gamers.")}</p>
          </section>
        )}
        {tab === "home" && <ShelfSlot slot={0} />}
        {(tab === "home" || tab === "reels") && (
          <section>
            <div className="flex items-center justify-between mb-2"><h2 className="font-bold flex items-center gap-2"><Film className="w-4 h-4 text-emerald-400" />{__t("Reels gamer")}</h2>
              <button type="button" onClick={() => go("studio")} className="h-9 px-3 rounded-full bg-muted text-sm font-semibold flex items-center gap-1.5"><MonitorUp className="w-4 h-4" />{__t("Grabar pantalla")}</button></div>
            {feed.reels.length ? <div className="grid grid-cols-3 md:grid-cols-5 gap-1.5">{feed.reels.map((r) => <ReelTile key={r.id} r={r} />)}</div>
              : <p className="text-sm text-muted-foreground rounded-2xl bg-muted/40 p-4">{__t("Aquí solo salen videos y directos de gamers. Graba tu mejor jugada y publícala.")}</p>}
          </section>
        )}
        {tab === "home" && <ShelfSlot slot={1} count={2} />}
        {tab === "home" && myCommunities.length > 0 && (
          <section><h2 className="font-bold mb-2 flex items-center gap-2"><Users className="w-4 h-4 text-emerald-400" />{__t("Mis comunidades")}</h2>
            <div className="grid sm:grid-cols-2 gap-2">{myCommunities.slice(0, 6).map((c) => <CommunityCard key={c.id} c={c} />)}</div></section>
        )}

        {tab === "communities" && (
          <section className="space-y-3">
            <div className="flex gap-2">
              <label className="flex-1 h-10 rounded-full bg-muted/70 px-3 flex items-center gap-2"><Search className="w-4 h-4 text-muted-foreground" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={__t("Buscar comunidades o juegos")} className="bg-transparent outline-none text-sm flex-1 min-w-0" /></label>
              <button type="button" onClick={() => !needLogin() && setComForm(true)} className="h-10 px-4 rounded-full bg-emerald-500 text-black text-sm font-bold flex items-center gap-1.5 shrink-0" data-testid="gamer-new-community"><Plus className="w-4 h-4" />{__t("Crear")}</button>
            </div>
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar">{[["", "Todas"], ["niche", "Temáticas"], ["game", "Juegos"], ["community", "Comunidades"]].map(([k, l]) => <button type="button" key={k} onClick={() => setKind(k)} className={`shrink-0 h-8 px-3 rounded-full text-xs font-semibold ${kind === k ? "bg-emerald-500 text-black" : "bg-muted/70"}`}>{__t(l)}</button>)}</div>
            {myCommunities.length > 0 && !kind && !q && <><h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{__t("Mis comunidades")}</h3><div className="grid sm:grid-cols-2 gap-2">{myCommunities.map((c) => <CommunityCard key={`m${c.id}`} c={c} />)}</div></>}
            <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{__t("Descubre")}</h3>
            {communities.length ? <div className="grid sm:grid-cols-2 gap-2">{communities.map((c) => <CommunityCard key={c.id} c={c} onJoin={join} busy={busy} />)}</div>
              : <p className="text-sm text-muted-foreground rounded-2xl bg-muted/40 p-4">{__t("Aún no hay comunidades aquí. Crea la primera: una temática (ej. Shooters), y dentro, comunidades por juego o clan.")}</p>}
          </section>
        )}

        {tab === "games" && (
          <section className="space-y-3">
            <div className="flex gap-2">
              <label className="flex-1 h-10 rounded-full bg-muted/70 px-3 flex items-center gap-2"><Search className="w-4 h-4 text-muted-foreground" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={__t("Buscar juegos")} className="bg-transparent outline-none text-sm flex-1 min-w-0" /></label>
              <button type="button" onClick={() => !needLogin() && setGameForm(true)} className="h-10 px-4 rounded-full bg-emerald-500 text-black text-sm font-bold flex items-center gap-1.5 shrink-0" data-testid="gamer-new-game"><Plus className="w-4 h-4" />{__t("Subir juego")}</button>
            </div>
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar"><button type="button" onClick={() => setGenre("")} className={`shrink-0 h-8 px-3 rounded-full text-xs font-semibold ${!genre ? "bg-emerald-500 text-black" : "bg-muted/70"}`}>{__t("Todos")}</button>{GENRE_IDS.map((g) => <button type="button" key={g} onClick={() => setGenre(g)} className={`shrink-0 h-8 px-3 rounded-full text-xs font-semibold ${genre === g ? "bg-emerald-500 text-black" : "bg-muted/70"}`}>{__t(GENRE_ES[g])}</button>)}</div>
            {mine.length > 0 && !genre && !q && <><h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{__t("Mis juegos")}</h3><div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">{mine.map((g) => <GameCard key={`m${g.id}`} g={g} />)}</div></>}
            <h3 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{__t("Juegos de la comunidad")}</h3>
            {games.length ? <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">{games.map((g) => <GameCard key={g.id} g={g} />)}</div>
              : <p className="text-sm text-muted-foreground rounded-2xl bg-muted/40 p-4">{__t("Sube tus juegos propios o agrega enlaces a los juegos que juegas (Steam, Google Play, App Store, web).")}</p>}
          </section>
        )}

        {tab === "arcade" && (
          <section className="rounded-3xl overflow-hidden border border-emerald-500/30 bg-gradient-to-br from-emerald-950 via-black to-black p-6 text-center" data-testid="gamer-arcade-card">
            <motion.span initial={{ scale: 0.8 }} animate={{ scale: 1 }} className="inline-grid place-items-center w-16 h-16 rounded-2xl bg-emerald-500 text-black mb-3 shadow-[0_0_40px_rgba(34,197,94,.5)]"><Box className="w-8 h-8" /></motion.span>
            <h2 className="text-xl font-black text-white">B-Gamer Arcade 3D</h2>
            <p className="text-sm text-white/70 max-w-md mx-auto mt-1">{__t("Un piso tipo arcade: camina entre los locales de tus juegos y los de la comunidad, entra a cada juego, mira quién está en vivo y únete a su comunidad.")}</p>
            <button type="button" onClick={() => navigate("/gamer/arcade")} className="mt-4 h-11 px-6 rounded-full bg-emerald-500 text-black font-bold" data-testid="gamer-open-arcade">{__t("Entrar al Arcade")}</button>
          </section>
        )}

        {tab === "studio" && (
          <section>
            <h2 className="font-bold mb-2 flex items-center gap-2"><MonitorUp className="w-4 h-4 text-emerald-400" />{__t("Estudio: proyecta, graba y transmite")}</h2>
            {token ? <ScreenStudio token={token} games={mine} communities={myCommunities} onLive={() => goLive(null)} onPublished={() => { load(); go("reels"); }} />
              : <button type="button" onClick={needLogin} className="h-11 px-5 rounded-full bg-emerald-500 text-black font-bold">{__t("Entra para usar el estudio")}</button>}
          </section>
        )}
      </main>

      {gameForm && <GameForm onSubmit={saveGame} onClose={() => setGameForm(false)} />}
      {comForm && <CommunityForm onSubmit={saveCommunity} onClose={() => setComForm(false)} />}
      {settings && me && (
        <Sheet title={__t("Ajustes de B-Gamer")} onClose={() => setSettings(false)} testid="gamer-settings-sheet">
          {[["mall_floor", __t("B-Gamer como piso del B-Mall 3D"), __t("Aparece un piso más en el B-Mall con el Arcade de juegos (acceso directo).")],
            ["arcade_mall", __t("Puerta al B-Mall dentro del Arcade"), __t("En el Arcade 3D aparece un local que te lleva al B-Mall.")]].map(([k, l, d]) => (
            <button type="button" key={k} onClick={() => saveMe({ [k]: !me[k] })} className="w-full flex items-center gap-3 rounded-2xl p-3 hover:bg-muted/60 text-left" data-testid={`gamer-toggle-${k}`}>
              <span className="flex-1 min-w-0"><b className="block text-sm">{l}</b><small className="text-xs text-muted-foreground">{d}</small></span>
              <span className={`w-11 h-6 rounded-full shrink-0 transition-colors ${me[k] ? "bg-emerald-500" : "bg-muted"}`}><span className={`block w-5 h-5 mt-0.5 bg-white rounded-full shadow transition-transform ${me[k] ? "translate-x-5" : "translate-x-0.5"}`} /></span>
            </button>
          ))}
        </Sheet>
      )}
    </div>
  );
}
