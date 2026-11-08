/* ProfileTabs — pestañas de perfil adaptativas y fijas al desplazarse.
 * Regla: si TODOS los nombres caben en el ancho real del contenedor se muestran icono + nombre;
 * si no, se ocultan los nombres de TODAS las pestañas (solo iconos). Medición real (ResizeObserver),
 * independiente del dispositivo, del idioma y de la escala de texto. */
import React, { useLayoutEffect, useRef, useState } from "react";

export default function ProfileTabs({ tabs, active, onChange, top = "calc(var(--safe-top, 0px) + 56px)", testidPrefix = "tab" }) {
  const wrapRef = useRef(null);
  const measureRef = useRef(null);
  const [iconsOnly, setIconsOnly] = useState(false);

  useLayoutEffect(() => {
    const wrap = wrapRef.current, meas = measureRef.current;
    if (!wrap || !meas) return;
    const check = () => {
      const perTab = wrap.clientWidth / Math.max(1, tabs.length);
      const widest = Math.max(0, ...[...meas.querySelectorAll('[data-tab-label]')].map((el) => el.getBoundingClientRect().width));
      // icono 20 + separación 8 + nombre + 8 px de aire a cada lado
      setIconsOnly(20 + 8 + widest + 16 > perTab);
    };
    check();
    const ro = new ResizeObserver(check);
    ro.observe(wrap);
    if (document.fonts?.ready) document.fonts.ready.then(check).catch(() => {});
    return () => ro.disconnect();
  }, [tabs]);

  return (
    <div ref={wrapRef} className="sticky z-20 border-b border-border/40 bg-background/70 backdrop-blur-xl supports-[backdrop-filter]:bg-background/60" style={{ top }} role="tablist" data-testid="profile-tabs" data-icons-only={iconsOnly ? "true" : "false"}>
      <div ref={measureRef} aria-hidden className="absolute -z-10 opacity-0 pointer-events-none whitespace-nowrap text-sm font-medium flex gap-0">
        {tabs.map((t) => <span key={t.id} data-tab-label className="inline-block">{t.label}</span>)}
      </div>
      <div className="flex">
        {tabs.map((t) => {
          const Icon = t.icon; const isActive = active === t.id;
          return (
            <button
              key={t.id} type="button" role="tab" aria-selected={isActive} aria-label={t.label} title={t.label}
              onClick={() => onChange(t.id)}
              className={`flex-1 min-h-[48px] py-2.5 flex items-center justify-center gap-2 border-b-2 transition-colors active:scale-95 ${isActive ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
              data-testid={t.testid || `${testidPrefix}-${t.id}`}
            >
              <Icon className="w-5 h-5 shrink-0" />
              {!iconsOnly && <span className="text-sm font-medium whitespace-nowrap">{t.label}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
