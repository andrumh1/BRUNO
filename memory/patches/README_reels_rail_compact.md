# Rail compacto de Reels (pendiente de aprobación de Andru)

Cambio pedido el 2026-11-08 (edición visual en `ReelItem` línea 287) y revertido el mismo día antes del
despliegue del bootstrap de admin, porque Andru no lo había aprobado para Live.

Qué hacía (`frontend/src/components/reels/ReelItem.jsx`):
- Rail derecho solo con Me gusta · Comentarios · Minimizar · Más (Guardar y Compartir quedan dentro de «Más», ya existen ahí).
- Botones de 36 px (`w-9 h-9`) en vez de 44 px (`w-11 h-11`), iconos 18 px, etiquetas 10 px, `gap-1`, avatar 36 px, disco de sonido 32 px.
- Gradiente derecho `w-24` → `w-16`; caption `right-20` → `right-14`.
- Etiqueta «PiP» → «Minimizar».

Para re-aplicar: `cd /app && git apply memory/patches/reels_rail_compact.patch`
