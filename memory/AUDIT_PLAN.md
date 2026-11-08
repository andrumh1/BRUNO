# Auditoría integral BRUNO (10 puntos) — estado (2026-11)
Regla: todo en preview, NO publicar. Verificar cada punto (testing agent) antes de marcarlo.
Decisiones usuario: traducción posts con Emergent LLM key (opción propia clave después); cámara: rediseño vista+controles + flujo galería + al deslizar hacia arriba dentro de la cámara → 2 galerías (teléfono y BRUNO); captura nativa con plugin Capacitor (documentar, no probable aquí).

| # | Punto | Estado |
|---|-------|--------|
| 5 | Pestañas perfil solo-iconos adaptativo + sticky | pendiente |
| 6 | Continuar viendo −25 % (perfil) | pendiente |
| 7 | Reels pestaña por defecto en perfiles | pendiente |
| 8 | Perfil público alineación Android | pendiente |
| 9 | Buscador usuarios/hashtags real | pendiente |
| 2 | Sombreado superior | pendiente |
| 1 | i18n barrido + traducir posts | pendiente |
| 10 | Cámara | pendiente |
| 3/4 | Estabilidad + rendimiento (medir) | pendiente |

## Avance (sesión 1)
- 5/6/7/8 hechos (ProfileTabs.jsx nuevo; ContinueWatchingRow compact; UserProfilePage default "media"=Reels, header flex-wrap, textos i18n).
- 9 hecho: index_hashtags deriva de contenido + legacy sin visibility; index_user al registrar / editar perfil; verificado por curl (people/hashtags, parcial, acentos).
- 1: 1660 textos traducidos vía LLM (en.json 2899 claves) y envueltos con t()/__t(); corregidos 4 falsos positivos del script (ReelItem, CardsExplorer x2, BannerCarousel); 80 archivos renombrados t→__t. Traducción de posts: prompt + post-proceso que restaura #hashtags; botón en reels; etiquetas i18n.
- 10: visor a pantalla completa, controles sobre degradado, burbujas de vidrio, CameraGallerySheet (deslizar arriba → Teléfono/BRUNO), selección única de galería confirma al instante. Captura nativa con plugin: PENDIENTE (documentar).
- 2 (sombreado) y 3/4 (estabilidad/rendimiento): pendientes; faltan capturas del usuario para el sombreado.
