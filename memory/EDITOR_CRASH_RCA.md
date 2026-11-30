# Editor /cards/:id/edit — pantalla en blanco en iPhone/WKWebView + borrador (2026-11-29)

## Diagnóstico (reproducido en Playwright WebKit · iPhone 14 emulado · DPR 3)
- Síntoma real: «A problem repeatedly occurred» en `brunocard.com/cards/<id>/edit` → WebKit mata el WebContent por memoria (jetsam), no es un error JS.
- Medición ANTES (tarjeta premium `gold` + 3 videos de galería): pico **1.68 GB** RSS y crecimiento 0.75 → 1.5 GB al recorrer las pestañas 2 veces; crash reproducido a los 5–8 s en varias corridas.
- Causas (en orden de peso):
  1. Pestaña **Diseño**: `PresetPicker` montaba 20–21 `CardRenderer` completos (plantillas gratis + premium) con `backdrop-filter`, sombras, `will-change`, animaciones premium, canvas de partículas y video de fondo **cada una**. Cada capa compuesta a DPR 3 ≈ 8–10 MB → cientos de capas.
  2. Vista previa del editor siempre montada (también en móvil, oculta con CSS) con el fondo premium animado (canvas + video) y galería de videos → decodificadores activos aunque no se vieran.
  3. Cualquier excepción de un panel tumbaba toda la página (sin error boundary) y la recarga volvía al paso 0 (sin posición ni borrador).
- Ruido no causal: 401/CORS de `/api/calls/pending`, `/api/chats`, `/api/settings/preferences` (polling global) — no relacionados.

## Corrección
- Miniaturas «lite» (`ScaledPreview` + `.card-lite` en index.css): sin backdrop-filter/sombras/animaciones/filter, sin video/canvas, montaje perezoso (IntersectionObserver) y `CardRenderer thumb` (fondo + cabecera + 2 bloques).
- Previsualización: en móvil solo en la hoja «Vista previa» (no montada de fondo); máximo un video activo; `__premiumStatic` apaga canvas/video fuera de la vista.
- `EditorErrorBoundary` por panel y por página (Reintentar sin perder el formulario) + `POST /api/client-errors` (card_id, step, action) — `GET /api/client-errors/admin` para revisar.
- Borrador: `PUT /cards/{id}/draft` (copia de trabajo separada; la pública sigue igual), `POST /cards/{id}/draft/publish` («Actualizar»), `DELETE /cards/{id}/draft` (descartar). Autosave 1.2 s + copia local 30 días (`bruno_card_backup_*`) + posición (`bruno_editor_pos_*`). Hook `useCardBuilder`.
- Subidas: `UploadRetry` en el sitio; `shrinkForEditor` sin blob: URL y `ImageEditor.toBlob` (funcionan sin red).
- Medición DESPUÉS (misma tarjeta, 3 vueltas con vista previa premium abierta en cada una): pico **1.06–1.1 GB**, sin crash, `editor_remounts = 0`; pestaña Diseño aislada: +61 MB (antes +280). El RSS sube ~90 MB por vuelta en WebKit headless (GC perezoso; cae al cambiar de pestaña), vigilar en dispositivo real.

## Herramientas
- `tests_e2e/webkit_editor.py <card_id> <rondas>` — memoria/crash por pestaña (RSS suma TODOS los WebProcess: no correr dos a la vez).
- `tests_e2e/webkit_isolate.py` — aislar factores visuales.
- `tests_e2e/webkit_acceptance.py` — 20 criterios de aceptación (recarga por paso, copia local, público vs borrador, descartar, sin red, subida, error boundary, badge). ~25 min (WebKit headless en este pod es lento: 40–60 s por carga de página; no es el app).
- Gancho QA: `localStorage.bruno_debug_throw = "<tab>"` provoca un fallo controlado en esa pestaña.
