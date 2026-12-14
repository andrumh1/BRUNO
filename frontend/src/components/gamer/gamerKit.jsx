/* Piezas compartidas de B-Gamer: tarjetas de juego, comunidad, live y reel; formulario para subir juegos; hoja inferior. */
import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Gamepad2, Users, Radio, Lock, Play, ExternalLink, X, Plus, Loader2, Eye, Heart } from "lucide-react";
import { t as __t } from "@/contexts/LanguageContext";

export const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
export const GREEN = "#22C55E";
export const GENRE_IDS = ["action", "shooter", "sports", "racing", "rpg", "strategy", "puzzle", "battle_royale", "indie", "other"];
export const GENRE_ES = { action: "Acción", shooter: "Disparos", sports: "Deportes", racing: "Carreras", rpg: "Rol (RPG)", strategy: "Estrategia", puzzle: "Puzzle", battle_royale: "Battle royale", indie: "Indie", other: "Otros" };
export const PLATFORM_ES = { mobile: "Móvil", pc: "PC", mac: "Mac", playstation: "PlayStation", xbox: "Xbox", switch: "Switch", web: "Web" };
export const KIND_ES = { niche: "Temática", game: "Juego", community: "Comunidad" };

export function Cover({ src, title, className = "" }) {
  return src ? <img src={src} alt="" loading="lazy" className={`object-cover ${className}`} />
    : <span className={`grid place-items-center bg-gradient-to-br from-emerald-500/40 via-emerald-900/40 to-black text-emerald-300 font-black ${className}`}>{(title || "G").slice(0, 2).toUpperCase()}</span>;
}

export function GameCard({ g }) {
  return (
    <Link to={`/gamer/game/${g.id}`} className="group rounded-2xl overflow-hidden bg-card/70 border border-border/50 hover:border-emerald-500/60 transition-colors flex flex-col" data-testid={`gamer-game-${g.id}`}>
      <div className="relative aspect-[4/3]"><Cover src={g.cover_url} title={g.title} className="absolute inset-0 w-full h-full" />
        <span className={`absolute top-2 left-2 rounded-full px-2 py-0.5 text-[10px] font-bold ${g.kind === "own" ? "bg-emerald-500 text-black" : "bg-black/70 text-white"}`}>{g.kind === "own" ? __t("Propio") : __t("Externo")}</span>
      </div>
      <div className="p-2.5 min-w-0">
        <p className="text-sm font-bold truncate">{g.title}</p>
        <p className="text-[11px] text-muted-foreground truncate">{__t(GENRE_ES[g.genre] || "Otros")}{g.platforms?.length ? ` · ${g.platforms.map((p) => PLATFORM_ES[p] || p).join(", ")}` : ""}</p>
      </div>
    </Link>
  );
}

export function CommunityCard({ c, onJoin, busy }) {
  return (
    <div className="rounded-2xl bg-card/70 border border-border/50 p-3 flex items-center gap-3" data-testid={`gamer-community-${c.id}`}>
      <Link to={`/gamer/c/${c.id}`} className="shrink-0"><Cover src={c.cover_url} title={c.name} className="w-12 h-12 rounded-xl" /></Link>
      <Link to={`/gamer/c/${c.id}`} className="min-w-0 flex-1">
        <p className="text-sm font-bold truncate flex items-center gap-1.5">{c.visibility === "private" && <Lock className="w-3.5 h-3.5 text-muted-foreground" />}{c.name}</p>
        <p className="text-[11px] text-muted-foreground truncate"><span className="text-emerald-400 font-semibold">{__t(KIND_ES[c.kind] || "Comunidad")}</span> · <Users className="inline w-3 h-3" /> {c.members_count}</p>
      </Link>
      {c.joined ? <span className="text-[11px] font-semibold text-emerald-400 shrink-0">{__t("Miembro")}</span>
        : onJoin && c.visibility !== "private" && <button type="button" onClick={() => onJoin(c)} disabled={busy} className="h-8 px-3 rounded-full bg-emerald-500 text-black text-xs font-bold shrink-0" data-testid={`gamer-join-${c.id}`}>{__t("Unirme")}</button>}
    </div>
  );
}

export function LiveCard({ l }) {
  return (
    <Link to={`/lives/${l.id}`} className="relative rounded-2xl overflow-hidden aspect-video bg-black border border-red-500/40 block" data-testid={`gamer-live-${l.id}`}>
      {l.cover_url ? <img src={l.cover_url} alt="" className="absolute inset-0 w-full h-full object-cover opacity-80" /> : <span className="absolute inset-0 bg-gradient-to-br from-emerald-900 to-black" />}
      <span className="absolute top-2 left-2 rounded-full bg-red-500 text-white text-[10px] font-bold px-2 py-0.5 flex items-center gap-1"><Radio className="w-3 h-3" />EN VIVO</span>
      <span className="absolute top-2 right-2 rounded-full bg-black/60 text-white text-[10px] px-2 py-0.5 flex items-center gap-1"><Eye className="w-3 h-3" />{l.viewer_count || 0}</span>
      <span className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/90 to-transparent text-white"><b className="block text-xs truncate">{l.title}</b><small className="text-[10px] opacity-80 truncate block">{l.host_name}{l.category_meta?.game ? ` · ${l.category_meta.game}` : ""}</small></span>
    </Link>
  );
}

export function ReelTile({ r }) {
  const m = (r.media || [])[0] || {};
  return (
    <Link to={`/post/${r.id}`} className="relative rounded-xl overflow-hidden aspect-[9/16] bg-black block" data-testid={`gamer-reel-${r.id}`}>
      {m.poster_url || m.type === "image" ? <img src={m.poster_url || m.url} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
        : m.url ? <video src={m.mp4_url || m.url} muted playsInline preload="metadata" className="absolute inset-0 w-full h-full object-cover" /> : <span className="absolute inset-0 bg-gradient-to-b from-emerald-900 to-black" />}
      <span className="absolute top-1.5 left-1.5 rounded-full bg-black/60 p-1"><Play className="w-3 h-3 text-white fill-white" /></span>
      <span className="absolute inset-x-0 bottom-0 p-1.5 bg-gradient-to-t from-black/90 to-transparent text-white text-[10px] leading-tight"><b className="block truncate">{r.author?.name || ""}</b><span className="line-clamp-2 opacity-90">{r.content}</span>{r.likes_count ? <span className="flex items-center gap-0.5 mt-0.5"><Heart className="w-2.5 h-2.5" />{r.likes_count}</span> : null}</span>
    </Link>
  );
}

/** Hoja inferior de B-Gamer (sigue la ley de BRUNO: se cierra deslizando hacia abajo). */
export function Sheet({ title, onClose, children, testid }) {
  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/55" onClick={onClose}>
      <div data-swipe-sheet="" onClick={(e) => e.stopPropagation()} className="w-full sm:max-w-lg max-h-[92dvh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] bg-background border border-border/60 p-4 pb-[calc(env(safe-area-inset-bottom,0px)+16px)]" data-testid={testid}>
        <div className="mx-auto w-10 h-1 rounded-full bg-foreground/20 mb-3" aria-hidden="true" />
        <div className="flex items-center justify-between mb-3"><h3 className="font-bold">{title}</h3><button type="button" onClick={onClose} className="w-8 h-8 rounded-full bg-muted grid place-items-center" aria-label={__t("Cerrar")} data-testid={testid ? `${testid}-close` : undefined}><X className="w-4 h-4" /></button></div>
        {children}
      </div>
    </div>
  );
}

const inp = "w-full h-11 rounded-2xl bg-card border border-border/60 px-3 text-sm";

/** Subir un juego: propio (jugable por enlace https) o externo (enlaces a tiendas/web). */
export function GameForm({ initial, onSubmit, onClose }) {
  const [f, setF] = useState(() => ({ title: "", kind: "own", genre: "indie", platforms: ["web"], description: "", cover_url: "", trailer_url: "", play_url: "", store_links: [{ label: "", url: "" }], ...(initial || {}) }));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErr("");
    try { await onSubmit({ ...f, store_links: f.store_links.filter((l) => l.url.trim()) }); }
    catch (e2) { setErr(e2?.response?.data?.detail || e2?.message || __t("No se pudo guardar")); }
    finally { setBusy(false); }
  };
  return (
    <Sheet title={initial ? __t("Editar juego") : __t("Subir un juego")} onClose={onClose} testid="gamer-game-form">
      <form onSubmit={submit} className="space-y-3">
        <div className="flex rounded-full bg-muted p-1 text-sm font-semibold" role="radiogroup">
          {[["own", __t("Juego propio")], ["external", __t("Enlace a juego externo")]].map(([k, l]) => <button type="button" key={k} role="radio" aria-checked={f.kind === k} onClick={() => set("kind", k)} className={`flex-1 h-9 rounded-full ${f.kind === k ? "bg-emerald-500 text-black" : ""}`} data-testid={`gamer-kind-${k}`}>{l}</button>)}
        </div>
        <input className={inp} value={f.title} onChange={(e) => set("title", e.target.value)} placeholder={__t("Nombre del juego")} maxLength={80} required data-testid="gamer-game-title" />
        <div className="grid grid-cols-2 gap-2">
          <select className={inp} value={f.genre} onChange={(e) => set("genre", e.target.value)} aria-label={__t("Género")}>{GENRE_IDS.map((g) => <option key={g} value={g}>{__t(GENRE_ES[g])}</option>)}</select>
          <input className={inp} value={f.cover_url} onChange={(e) => set("cover_url", e.target.value)} placeholder={__t("Portada (https://…)")} inputMode="url" />
        </div>
        <div className="flex flex-wrap gap-1.5">{Object.keys(PLATFORM_ES).map((p) => <button type="button" key={p} aria-pressed={f.platforms.includes(p)} onClick={() => set("platforms", f.platforms.includes(p) ? f.platforms.filter((x) => x !== p) : [...f.platforms, p])} className={`h-8 px-3 rounded-full text-xs font-semibold border ${f.platforms.includes(p) ? "bg-emerald-500 text-black border-emerald-500" : "border-border/60"}`}>{__t(PLATFORM_ES[p])}</button>)}</div>
        <textarea className={`${inp} h-20 py-2`} value={f.description} onChange={(e) => set("description", e.target.value)} placeholder={__t("De qué trata tu juego")} maxLength={600} />
        <input className={inp} value={f.play_url} onChange={(e) => set("play_url", e.target.value)} placeholder={f.kind === "own" ? __t("Enlace para jugar (https://… tu juego web, itch.io…)") : __t("Enlace para jugar en la web (opcional)")} inputMode="url" data-testid="gamer-game-play" />
        <input className={inp} value={f.trailer_url} onChange={(e) => set("trailer_url", e.target.value)} placeholder={__t("Tráiler (https://…)")} inputMode="url" />
        <div className="space-y-2">
          <p className="text-xs font-semibold text-muted-foreground">{__t("Dónde conseguirlo (Steam, Google Play, App Store, sitio oficial…)")}</p>
          {f.store_links.map((l, i) => (
            <div key={i} className="flex gap-2">
              <input className={`${inp} w-32 shrink-0`} value={l.label} onChange={(e) => set("store_links", f.store_links.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} placeholder={__t("Tienda")} maxLength={40} />
              <input className={inp} value={l.url} onChange={(e) => set("store_links", f.store_links.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} placeholder="https://…" inputMode="url" data-testid={`gamer-game-link-${i}`} />
            </div>
          ))}
          {f.store_links.length < 6 && <button type="button" onClick={() => set("store_links", [...f.store_links, { label: "", url: "" }])} className="text-xs font-semibold text-emerald-400 flex items-center gap-1"><Plus className="w-3.5 h-3.5" />{__t("Otro enlace")}</button>}
        </div>
        {err && <p className="text-sm text-red-400" role="alert">{err}</p>}
        <button type="submit" disabled={busy} className="w-full h-11 rounded-full bg-emerald-500 text-black font-bold flex items-center justify-center gap-2" data-testid="gamer-game-save">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Gamepad2 className="w-4 h-4" />}{initial ? __t("Guardar") : __t("Subir juego")}</button>
        <p className="text-[11px] text-muted-foreground">{__t("Cada juego crea su comunidad con chat propio en HIVE. Los juegos web se abren en un marco aislado por seguridad.")}</p>
      </form>
    </Sheet>
  );
}

export function CommunityForm({ parent, onSubmit, onClose }) {
  const [f, setF] = useState({ name: "", kind: parent ? "community" : "niche", description: "", cover_url: "", visibility: "public", parent_id: parent?.id || null });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const submit = async (e) => { e.preventDefault(); setBusy(true); setErr(""); try { await onSubmit(f); } catch (e2) { setErr(e2?.response?.data?.detail || __t("No se pudo crear")); } finally { setBusy(false); } };
  return (
    <Sheet title={parent ? `${__t("Nueva comunidad en")} ${parent.name}` : __t("Crear comunidad")} onClose={onClose} testid="gamer-community-form">
      <form onSubmit={submit} className="space-y-3">
        {!parent && <div className="flex rounded-full bg-muted p-1 text-sm font-semibold">{[["niche", __t("Temática / nicho")], ["community", __t("Comunidad")]].map(([k, l]) => <button type="button" key={k} onClick={() => setF((x) => ({ ...x, kind: k }))} className={`flex-1 h-9 rounded-full ${f.kind === k ? "bg-emerald-500 text-black" : ""}`}>{l}</button>)}</div>}
        <input className={inp} value={f.name} onChange={(e) => setF((x) => ({ ...x, name: e.target.value }))} placeholder={__t("Nombre (ej. Shooters LATAM, Clan Norte)")} minLength={3} maxLength={60} required data-testid="gamer-community-name" />
        <textarea className={`${inp} h-20 py-2`} value={f.description} onChange={(e) => setF((x) => ({ ...x, description: e.target.value }))} placeholder={__t("De qué se habla aquí")} maxLength={500} />
        <input className={inp} value={f.cover_url} onChange={(e) => setF((x) => ({ ...x, cover_url: e.target.value }))} placeholder={__t("Portada (https://…)")} inputMode="url" />
        <div className="flex rounded-full bg-muted p-1 text-sm font-semibold">{[["public", __t("Pública")], ["private", __t("Privada (solo con enlace)")]].map(([k, l]) => <button type="button" key={k} onClick={() => setF((x) => ({ ...x, visibility: k }))} className={`flex-1 h-9 rounded-full ${f.visibility === k ? "bg-emerald-500 text-black" : ""}`}>{l}</button>)}</div>
        {err && <p className="text-sm text-red-400" role="alert">{err}</p>}
        <button type="submit" disabled={busy} className="w-full h-11 rounded-full bg-emerald-500 text-black font-bold" data-testid="gamer-community-save">{busy ? __t("Creando…") : __t("Crear comunidad")}</button>
      </form>
    </Sheet>
  );
}

export function StoreLinks({ links = [] }) {
  if (!links.length) return null;
  return <div className="flex flex-wrap gap-2">{links.map((l, i) => <a key={i} href={l.url} target="_blank" rel="noopener noreferrer" className="h-9 px-3 rounded-full bg-muted text-sm font-semibold flex items-center gap-1.5"><ExternalLink className="w-3.5 h-3.5" />{l.label}</a>)}</div>;
}
