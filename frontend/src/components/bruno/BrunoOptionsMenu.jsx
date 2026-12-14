/**
 * BrunoOptionsMenu — botón central de la barra (reemplaza al «+»): opciones BRUNO.
 *  - Publicar (abre el menú de publicar de siempre: historia, reel, publicación, estado, B-Live).
 *  - Las apps internas de BRUNO (B-Mall, B-Map, B-Card, B-Series, B-Live, HIVE, OctoCoins, B-oOK, B-Promotion…).
 *  - Organizar: cambiar el orden y elegir qué 2 apps van en la barra (donde hoy están B-Mall y B-Map).
 * Mismo diseño de vidrio que el menú de publicar; se cierra arrastrando hacia abajo (lib/swipeDismiss).
 */
import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { X, Plus, Pin, Check, LayoutGrid, Settings, Film, Search, Bell, User, ShoppingBag, Map as MapIcon } from "lucide-react";
import { BRUNO_APPS, APP_BY_ID, NAV_CAPABLE, getAppPrefs, setAppPrefs } from "@/lib/brunoApps";
import { useAuth } from "@/contexts/AuthContext";
import { t as __t } from "@/contexts/LanguageContext";

/* Identidad BRUNO: un solo acento (naranja) sobre mosaicos crema (claro) / grafito (oscuro).
   Las apps «Pronto» usan el mismo mosaico, apagado. */
/* Igual a la referencia: ícono suelto de trazo (sin caja), en el color del texto.
   HIVE conserva su logo a color. */
function AppIcon({ app, size = 27, muted = false }) {
  return (
    <span className={`grid place-items-center ${muted ? "text-foreground/60" : "text-foreground/90"}`} style={{ width: size, height: size }}>
      {app.logo
        ? <img src={app.logo} alt="" className="w-full h-full object-contain" />
        : <app.Icon className="w-full h-full" strokeWidth={1.5} />}
    </span>
  );
}

export default function BrunoOptionsMenu({ open, onClose, onPublish }) {
  const navigate = useNavigate();
  const { token } = useAuth();
  const [prefs, setPrefs] = useState(getAppPrefs);
  const [organize, setOrganize] = useState(false);
  const [soon, setSoon] = useState(null);
  useEffect(() => { if (open) { setPrefs(getAppPrefs()); setOrganize(false); setSoon(null); } }, [open]);

  const save = (next) => setPrefs(setAppPrefs(next, token));
  // ---- Organizar arrastrando: tocas una app, la arrastras y las demás se reacomodan en vivo; soltarla sobre la barra la fija ahí ----
  const [drag, setDrag] = useState(null);          // { id, x, y, over: 'nav0' | 'nav1' | null }
  const [draft, setDraft] = useState(null);        // orden mientras se arrastra
  const tileRefs = useRef({});
  const navRefs = useRef([]);
  const dragRef = useRef(null);
  const inside = (r, x, y) => r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  const startDrag = (e, id, from = "grid") => {
    if (!organize) return;
    e.preventDefault();
    const pt = { x: e.clientX, y: e.clientY };
    dragRef.current = { id, from, start: pt, moved: false, pointerId: e.pointerId };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  };
  const moveDrag = (e) => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId) return;
    const x = e.clientX; const y = e.clientY;
    if (!d.moved && Math.hypot(x - d.start.x, y - d.start.y) < 6) return;
    if (!d.moved) { d.moved = true; setDraft([...prefs.order]); try { navigator.vibrate?.(8); } catch { /* ignore */ } }
    const over = navRefs.current.findIndex((el) => inside(el?.getBoundingClientRect(), x, y));
    setDrag({ id: d.id, x, y, over: over >= 0 ? over : null });
    if (d.from !== "grid") return;
    // ¿sobre qué app está el dedo? → la arrastrada toma su lugar y las demás se corren
    setDraft((cur) => {
      const order = cur || [...prefs.order];
      const target = order.find((id) => id !== d.id && inside(tileRefs.current[id]?.getBoundingClientRect(), x, y));
      if (!target) return order;
      const next = order.filter((id) => id !== d.id);
      const ti = next.indexOf(target);
      const from = order.indexOf(d.id);
      next.splice(order.indexOf(target) > from ? ti + 1 : ti, 0, d.id);
      return next;
    });
  };
  const endDrag = (e) => {
    const d = dragRef.current;
    if (!d || (e && e.pointerId !== d.pointerId)) return;
    dragRef.current = null;
    const over = drag?.over;
    let next = { ...prefs, order: draft || prefs.order };
    if (d.moved && over != null) {
      if (d.from === "grid" && NAV_CAPABLE.includes(d.id)) {
        // soltar en la barra: ocupa ese lugar (si ya estaba en la barra, se intercambian)
        const nav = [...prefs.nav];
        const had = nav.indexOf(d.id);
        if (had >= 0) [nav[had], nav[over]] = [nav[over], nav[had]]; else nav[over] = d.id;
        next = { ...next, nav };
      } else if (d.from.startsWith("nav")) {
        const nav = [...prefs.nav];
        const i = Number(d.from.slice(3));
        [nav[i], nav[over]] = [nav[over], nav[i]];
        next = { ...next, nav };
      }
    }
    if (d.moved) save(next);
    setDrag(null);
    setDraft(null);
  };
  // siempre hay 2 apps en la barra: la que se fija reemplaza a la más antigua
  const togglePin = (id) => {
    if (!NAV_CAPABLE.includes(id) || prefs.nav.includes(id)) return;
    save({ ...prefs, nav: [prefs.nav[1], id] });
  };
  const openApp = async (app) => {
    if (organize) return;
    if (app.status !== "ready") { setSoon(app); return; }
    onClose?.();
    if (app.action === "hive") { const { openHiveApp } = await import("@/lib/hive"); openHiveApp(); return; }
    navigate(app.path);
  };

  const apps = (draft || prefs.order).map((id) => APP_BY_ID[id]).filter(Boolean);
  return (
    <AnimatePresence>
      {open && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[10500] bg-black/25 backdrop-blur-[6px]" onClick={onClose} data-testid="bruno-options-backdrop">
          <motion.div
            initial={{ y: "100%", opacity: 0.6 }} animate={{ y: 0, opacity: 1 }} exit={{ y: "100%", opacity: 0 }} transition={{ type: "spring", stiffness: 420, damping: 34 }}
            className="absolute inset-x-3 bottom-3 rounded-[28px] overflow-hidden border border-white/20 dark:border-white/10"
            style={{ background: "hsl(var(--card) / 0.94)", backdropFilter: "blur(28px) saturate(180%)", WebkitBackdropFilter: "blur(28px) saturate(180%)", boxShadow: "0 12px 40px -8px rgba(0,0,0,0.25), inset 0 1px 0 0 rgba(255,255,255,0.4)", paddingBottom: "calc(var(--safe-bottom) + 8px)", maxWidth: "480px", marginInline: "auto", left: 12, right: 12 }}
            onClick={(e) => e.stopPropagation()}
            data-swipe-sheet=""
            data-testid="bruno-options-sheet"
          >
            <div className="flex justify-center pt-2 pb-1"><div className="h-1 w-9 rounded-full bg-foreground/20" /></div>
            <div className="flex items-center justify-between px-4 pb-1">
              <button type="button" onClick={() => setOrganize((v) => !v)} aria-label={organize ? __t("Listo") : __t("Organizar")} title={organize ? __t("Listo") : __t("Organizar")} aria-pressed={organize} className={`w-9 h-9 -ml-1 rounded-full grid place-items-center active:opacity-60 transition ${organize ? "text-primary bg-primary/10" : "text-foreground/85"}`} data-testid="bruno-options-organize">
                {organize ? <Check className="w-[18px] h-[18px]" strokeWidth={2.2} /> : <LayoutGrid className="w-[18px] h-[18px]" strokeWidth={1.6} />}
              </button>
              <h2 className="text-[15px] font-semibold tracking-tight flex items-center gap-1.5 text-foreground"><img src="/bruno-icon.png" alt="" className="w-[22px] h-[22px]" />BRUNO</h2>
              <div className="flex items-center -mr-1">
                <button type="button" onClick={() => { onClose?.(); navigate("/settings"); }} className="grid place-items-center w-9 h-9 text-foreground/85 active:scale-90 transition-transform" aria-label={__t("Configuración")} title={__t("Configuración")} data-testid="bruno-options-settings"><Settings className="w-[19px] h-[19px]" strokeWidth={1.6} /></button>
              <button type="button" onClick={onClose} className="grid place-items-center w-9 h-9 text-foreground/85 active:scale-90 transition-transform" aria-label={__t("Cerrar")} data-testid="bruno-options-close"><X className="w-5 h-5" strokeWidth={1.6} /></button>
              </div>
            </div>

            <div className="px-4 pt-2 pb-4">
              {organize && (
                <div className="rounded-2xl bg-foreground/[0.05] p-3 text-[12px]" data-testid="bruno-options-nav-preview" data-no-swipe="">
                  <p className="font-semibold text-foreground mb-2.5">{__t("Tu barra de navegación")}</p>
                  {/* réplica de la barra real: los 2 lugares naranjas se cambian arrastrando una app hasta ahí */}
                  <div className="mx-auto max-w-[360px] flex items-center justify-between rounded-full border border-foreground/10 bg-background/80 px-3 h-[52px] shadow-[0_6px_20px_-8px_rgba(0,0,0,.35)]">
                    {["reels", "nav0", "nav1", "bruno", "search", "bell", "user"].map((k) => {
                      if (k === "nav0" || k === "nav1") {
                        const i2 = Number(k.slice(3));
                        const id = prefs.nav[i2];
                        const NavI = id === "mall" ? ShoppingBag : id === "map" ? MapIcon : APP_BY_ID[id]?.Icon;
                        const hot = drag?.over === i2;
                        return (
                          <motion.span key={k} ref={(el) => { navRefs.current[i2] = el; }}
                            onPointerDown={(e) => startDrag(e, id, `nav${i2}`)} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag}
                            animate={{ scale: hot ? 1.22 : 1 }} transition={{ type: "spring", stiffness: 500, damping: 26 }}
                            className={`relative w-10 h-10 rounded-full grid place-items-center cursor-grab touch-none select-none border-2 ${hot ? "border-primary bg-primary/20 text-primary" : "border-dashed border-primary/70 text-foreground"}`}
                            aria-label={`${__t("Lugar de la barra")} ${i2 + 1}: ${APP_BY_ID[id]?.name || ""}`} data-testid={`bruno-nav-slot-${i2}`}>
                            <AnimatePresence mode="popLayout" initial={false}>
                              <motion.span key={id} initial={{ scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.3, opacity: 0 }} className="grid place-items-center">
                                {APP_BY_ID[id]?.logo ? <img src={APP_BY_ID[id].logo} alt="" className="w-[22px] h-[22px] object-contain" /> : NavI && <NavI className="w-[22px] h-[22px]" strokeWidth={1.7} />}
                              </motion.span>
                            </AnimatePresence>
                            <span className="absolute -bottom-[18px] left-1/2 -translate-x-1/2 whitespace-nowrap text-[9.5px] font-semibold text-primary">{APP_BY_ID[id]?.name}</span>
                          </motion.span>
                        );
                      }
                      const Fixed = { reels: Film, search: Search, bell: Bell, user: User }[k];
                      return k === "bruno"
                        ? <span key={k} className="w-9 h-9 rounded-full grid place-items-center bg-foreground/[0.06]"><img src="/bruno-icon.png" alt="" className="w-[22px] h-[22px] opacity-80" /></span>
                        : <span key={k} className="w-8 h-8 grid place-items-center text-muted-foreground/60"><Fixed className="w-[21px] h-[21px]" strokeWidth={1.6} /></span>;
                    })}
                  </div>
                  <p className="mt-6 font-medium text-muted-foreground">{__t("Arrastra una app con el dedo hasta un lugar naranja de la barra para ponerla ahí. Arrastra las apps entre sí para cambiar su orden.")}</p>
                </div>
              )}
              <div className={`${organize ? "mt-5" : "mt-1"} grid grid-cols-4 gap-x-2 gap-y-5`} data-testid="bruno-options-apps" {...(organize ? { "data-no-swipe": "" } : {})}>
                {apps.map((app) => {
                  const muted = app.status !== "ready";
                  const pinned = prefs.nav.includes(app.id);
                  return (
                    <motion.div layout transition={{ type: "spring", stiffness: 520, damping: 38 }} key={app.id} ref={(el) => { tileRefs.current[app.id] = el; }}
                      onPointerDown={(e) => startDrag(e, app.id)} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag}
                      className={`flex flex-col items-center min-w-0 rounded-2xl ${organize ? "touch-none select-none cursor-grab py-1" : ""} ${drag?.id === app.id ? "opacity-30" : ""} ${organize && !drag ? "bruno-wiggle" : ""}`}>
                      <motion.button whileTap={{ scale: 0.92 }} type="button" onClick={() => openApp(app)} className="relative flex flex-col items-center gap-1.5 min-w-0 w-full" data-testid={`bruno-app-${app.id}`} aria-label={muted ? `${app.name} · ${__t("Pronto")}` : app.name}>
                        <span className="relative">
                          <AppIcon app={app} muted={muted} />
                          {pinned && !organize && <span className="absolute -top-2 -left-3.5 w-[15px] h-[15px] rounded-full bg-primary grid place-items-center"><Pin className="w-[9px] h-[9px] text-white" strokeWidth={2.4} /></span>}
                        </span>
                        <span className={`text-[12.5px] font-medium leading-tight text-center whitespace-nowrap ${muted ? "text-foreground/80" : "text-foreground/90"}`}>{app.name}</span>
                        {muted && <span className="-mt-1 text-[10.5px] text-muted-foreground">{__t("Pronto")}</span>}
                      </motion.button>
                      {organize && NAV_CAPABLE.includes(app.id) && (
                        <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={() => togglePin(app.id)} className={`mt-1.5 w-6 h-6 rounded-full grid place-items-center ${pinned ? "bg-primary text-white" : "bg-foreground/[0.07]"}`} aria-label={__t("Poner en la barra")} aria-pressed={pinned} data-testid={`bruno-app-pin-${app.id}`}><Pin className="w-3 h-3" /></button>
                      )}
                    </motion.div>
                  );
                })}
              </div>
              {drag && APP_BY_ID[drag.id] && createPortal(
                <div className="fixed z-[10600] pointer-events-none -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1 rounded-2xl bg-card/95 border border-primary/40 shadow-2xl px-3 py-2 scale-110" style={{ left: drag.x, top: drag.y }} data-testid="bruno-drag-ghost">
                  <AppIcon app={APP_BY_ID[drag.id]} size={30} /><span className="text-[12px] font-semibold">{APP_BY_ID[drag.id].name}</span>
                </div>, document.body)}
              {soon && <p className="mt-4 text-center text-[12px] font-medium text-muted-foreground" role="status">{soon.name} · {soon.soonInfo ? __t(soon.soonInfo) : __t("está en gestión y llegará pronto a BRUNO.")}{soon.soonInfo ? ` ${__t("Pronto en BRUNO.")}` : ""}</p>}
              {!organize && (
                <motion.button whileTap={{ scale: 0.98 }} type="button" onClick={() => { onClose?.(); onPublish?.(); }}
                  className="mt-5 w-full h-12 rounded-[14px] bg-transparent border-2 border-primary text-primary hover:bg-primary/10 flex items-center justify-center gap-2 text-[19px] font-bold" data-testid="bruno-options-publish">
                  <Plus className="w-[22px] h-[22px]" strokeWidth={2.6} />{__t("Publicar")}
                </motion.button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export { AppIcon, BRUNO_APPS };
