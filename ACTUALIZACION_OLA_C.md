# BRUNO · Ola C: actualización de interfaz y corrección de errores (sobre lo ya publicado)

Base: lo entregado en la Ola B (commit `c0bf85d`). Esta ola **solo agrega y corrige**:
- No borra datos, colecciones ni archivos.
- No renombra rutas ni cambia contratos existentes.
- No toca `.env` ni secretos.
- No agrega dependencias.
- Las tarjetas, posts, tiendas, lives y saldos que ya existen siguen igual.

## Qué trae

**1. Idiomas y cámara**
- Idioma por país, con portugués y guaraní completos en app y servidor (`frontend/src/i18n/pt.json`, `gn.json`, `backend/i18n/pt.json`, `gn.json`).
- Cámara BRUNO nueva en todas las cámaras: Reels, Historias, chat, foto de perfil y B-Card, B-Live.
  - Motor en `public/bruno-camera/bc.js`.
  - Modelos MediaPipe en `public/bruno-camera/mediapipe/`. Deben servirse tal cual: `.wasm`, `.data`, `.binarypb` y `.tflite`.

**2. B-Live+**
- Duelo BRUNO entre lives y entre invitados.
- Multipantalla con hasta 8 invitados.
- Comentaristas de voz.
- Regalos v2 (43): celebración según el precio, regalos a invitados, ranking y niveles de fan.
- Productos en vivo y PiP.
- Router nuevo: `backend/routers/live_plus.py`.

**3. Reels → Comunidad**
- Reels en 2 columnas con reproducción automática.
- La hoja se desplaza por dentro y se cierra desde arriba.

**4. Octo**
- Activación con cuenta bancaria confirmada.
- Metas diarias con bono que crece con los días seguidos (`services/octo_goals.py`).
- Una sola confirmación bancaria activa: Octo, ventas del B-Mall, tienda confirmada al instante, entradas y retiros.
- BRUNO no guarda datos bancarios. Solo guarda una referencia privada al responsable.

**5. Precios por tipo de tarjeta**
- Invitación: US$30 / COP 120.000.
- Evento: US$20 / COP 80.000.
- Las demás tarjetas pagas siguen en US$5.
- **Las tarjetas ya activadas conservan su activación y no se les cobra de nuevo.**

**6. Invitación**
- 9 plantillas exclusivas con formato de invitación: sobre que se abre, cuenta regresiva, confirmación, calendario y mapa.
- Envíos ilimitados con enlace personal por invitado, que se confirma sin cuenta.
- Router nuevo: `backend/routers/card_invites.py`. Página: `/cards/:id/invites`.

**7. Evento**
- 8 plantillas dinámicas de evento, con «Acomodo del cartel» para ordenar u ocultar piezas.
- Campos nuevos: tipo de evento, precio, entradas, lineup.
- Publicar en Feed, B-Map y la cartelera del B-Mall.
- Router nuevo: `backend/routers/event_publish.py`. Página: `/cards/:id/publish`.

**8. Chats BRUNO ↔ HIVE**
- Hoja «Más en HIVE» en cada chat.
- Menú «+ Compartir en el chat» con las opciones de HIVE.
- Cabecera con correo, videollamada y llamada, y «ver B-Card».
- Indicador de sincronía y etiqueta «HIVE» en los mensajes que llegan desde HIVE.
- Detalle en la sección «Conexiones con HIVE».

**9. Otros**
- Botón flotante con ícono de cámara.
- B-Gamer (router `gamer.py`, estudio de pantalla Android).
- Agente BRUNO IA (`services/bruno_agent.py`).
- Seguridad: CORS cerrado y contraseña para transferencias Octo altas.
- Arreglos de pantallas que se caían con respuestas incompletas.

## Backend (todo aditivo)
**Routers nuevos.** Ya están registrados en `server.py`, con sus índices en el arranque:
- `live_plus.py`
- `card_invites.py`
- `event_publish.py`
- `gamer.py`

**Services nuevos:**
- `octo_goals.py`
- `bruno_agent.py`
- `locale_affinity.py`

**Colecciones nuevas** (se crean solas; no se migran ni se borran otras):
- `live_battles`, `fan_scores`, `live_gift_totals`
- `card_invites`
- `octo_goal_streaks`

`event_publish` se guarda dentro de `cards`. El catálogo de regalos solo **agrega** los regalos nuevos y nunca cambia los precios existentes.

**Configuración en BD con valores por defecto:**
- Octo: `activation.required = true` y `daily_goals`. Se ajustan en `/admin/octo` sin código.
- Precios: `commerce_settings.card_pricing.types`. Se ajustan en `PUT /api/card-activation/admin/pricing` con `types`.

**Productos de tienda nativa nuevos** (los IDs se pueden cambiar con variables de entorno):

| Producto | ID | Variables de entorno |
|---|---|---|
| Invitación | `bruno.activation.invitation` | `APPLE_IAP_PRODUCT_INVITATION`, `GOOGLE_PLAY_PRODUCT_INVITATION` |
| Evento | `bruno.activation.event` | `APPLE_IAP_PRODUCT_EVENT`, `GOOGLE_PLAY_PRODUCT_EVENT` |

## Conexiones con HIVE (hivemsn.com)
- **Inicio de sesión:** `lib/hive.js` envía a `POST https://hivemsn.com/api/auth/bruno/start` los campos `mode: "redirect"`, `return_to`, `open_handle` y, ahora también, `open_chat_id` y `open_action`. `open_action` puede ser `video`, `call`, `voice`, `stickers`, `mail`, `octo`, `bcard` o `attach`.
- **`GET /api/ovc/hive/link?chat_id&action`** devuelve `url` (con `?action=`), `mode` (`conversation`, `inbox_hint` o `inbox`), `synced`, `handle` y `return_to`. Una acción desconocida se ignora.
- **Sin cambios:**
  - `GET /api/ovc/hive/status` y `GET /api/ovc/hive/unread`.
  - `POST /api/ovc/inbound` (firmado).
  - API SSO de chat `/api/sso/chat/*` (lectura con `chat:read`; la escritura sigue detrás de `HIVE_CHAT_SYNC_ENABLED`).
  - Relay saliente `hive_outbox`.
- **Mensajes desde HIVE:** se identifican con `source_app: "hive"` o `via_app: "hive"`. BRUNO los etiqueta «HIVE» y los cuenta en `/api/ovc/hive/unread`.
- **Del lado de HIVE** (cuando se aplique su prompt): leer `open_chat_id` y `open_action` al aterrizar desde BRUNO, abrir ese hilo y lanzar la función pedida. Mientras no lo haga, HIVE aterriza en su bandeja y nada se rompe.

## Prompt para el agente de Emergent

```
Vas a aplicar la OLA C de BRUNO sobre el proyecto que YA ESTÁ PUBLICADO (brunocard.com + app Android com.brunocard.app).
Es una ACTUALIZACIÓN DE INTERFAZ Y CORRECCIÓN DE ERRORES: no reinstales, no borres, no renombres ni migres nada. Los usuarios,
sus B-Cards, posts, reels, tiendas, lives, chats, saldos Octo y compras deben quedar EXACTAMENTE como están.

REGLAS
1. Antes de nada, crea un punto de restauración / respaldo del código y de la base de datos.
2. Copia los archivos del zip en las MISMAS rutas (reemplaza o agrega). No borres archivos que no vengan en el zip.
   No toques .env, claves, ni la configuración de despliegue.
3. No agregues ni actualices dependencias (package.json y requirements.txt no cambian).
4. Backend 100 % aditivo:
   - Routers nuevos ya registrados en server.py: live_plus.py, card_invites.py, event_publish.py, gamer.py
     (+ services octo_goals.py, bruno_agent.py, locale_affinity.py). Sus índices se crean al arrancar.
   - Colecciones nuevas que se crean solas: live_battles, fan_scores, live_gift_totals, card_invites, octo_goal_streaks.
   - NO ejecutes scripts de migración, NO borres colecciones, NO cambies modelos ni rutas existentes.
   - El catálogo de regalos solo AGREGA los nuevos; no cambies precios de regalos existentes.
5. NO definas REACT_APP_DEMO, REACT_APP_DEMO_LIVE ni REACT_APP_DIGITAL_IN_APP en producción. La carpeta src/demo no entra al build.
6. Sirve los modelos de cámara en frontend/public/bruno-camera/mediapipe/ tal cual (.wasm, .data, .binarypb, .tflite).
   Si el hosting filtra extensiones, permítelas (o pon Content-Type application/octet-stream).
7. Precios por tipo: Invitación US$30, Evento US$20; el resto de tarjetas pagas sigue en US$5.
   Las tarjetas que ya tienen activación (card_entitlements activos) NO se tocan ni se vuelven a cobrar.
8. Octo: la regla "activar con cuenta bancaria confirmada" (activation.required) y las metas diarias vienen con valores por defecto
   en la configuración Octo. No cambies saldos existentes. Antes de desplegar, cuéntame cuántos usuarios con regalos/ventas
   recibidos en los últimos 30 días NO tienen cuenta de cobros confirmada (connected_accounts con payouts_enabled o transfers_active),
   porque desde esta versión no podrán recibir regalos hasta confirmarla. Si son muchos, pregúntame antes de desplegar
   (se puede apagar temporalmente con activation.required=false en /admin/octo, sin código).
9. HIVE (hivemsn.com) — mantén intactas estas conexiones:
   - POST https://hivemsn.com/api/auth/bruno/start: BRUNO ahora envía además open_chat_id y open_action
     (video|call|voice|stickers|mail|octo|bcard|attach). Es compatible: si HIVE aún no los lee, aterriza en su bandeja.
   - GET /api/ovc/hive/link?chat_id&action (nuevo parámetro action), /api/ovc/hive/status, /api/ovc/hive/unread,
     POST /api/ovc/inbound (firma HMAC), /api/sso/chat/* y el relay hive_outbox: NO cambies su forma ni sus secretos.
   - No cambies HIVE_CHAT_SYNC_ENABLED ni las variables del relay; deja su valor actual.
10. Reinicia y VERIFICA (dame el resultado de cada punto):
   a) Arranque sin errores; GET /api/health (o la raíz) responde.
   b) Las B-Cards existentes abren igual en /c/{id} (prueba 3 de distinto tipo) y su diseño no cambió.
   c) GET /api/card-activation/catalog?market=US → invitacion 3000 y evento 2000 (usd_minor); empresarial 500.
   d) Con una tarjeta Invitación de prueba activada: POST /api/card-invites/{id}/guests {"guests":[{"name":"Prueba","seats":2}]}
      → 201 con url /c/{id}?inv=…; GET /api/card-invites/open/{token} responde sin sesión; POST …/rsvp {"rsvp":"yes"} → ok.
   e) Con una tarjeta Evento de prueba: POST /api/event-publish/{id} {"mall":true} y GET /api/events/board?where=mall la lista.
   f) GET /api/octo/goals y /api/octo/activation con un usuario → responden; saldos de /api/octo/wallet iguales a antes.
   g) GET /api/credits/gifts?live_id=… trae categories y recipients; los regalos antiguos conservan su precio.
   h) GET /api/ovc/hive/link?chat_id=…&action=video (usuario participante) → url con action=video; con action=hack se ignora.
   i) En la web: /feed, /reels, /lives, /chat, /octo, /mall, /map, /cards/examples y un live abren sin errores de consola;
      en un chat, el botón HIVE abre «Más en HIVE» y el «+» muestra «Compartir en el chat».
11. Corre las pruebas existentes. Si algo que antes pasaba ahora falla, DETENTE y repórtalo antes de desplegar.
12. Despliega servidor y web.
13. Android: el código nativo trae el estudio de pantalla de B-Gamer (servicio en primer plano mediaProjection: permisos
    FOREGROUND_SERVICE, FOREGROUND_SERVICE_MEDIA_PROJECTION y POST_NOTIFICATIONS ya en el AndroidManifest). En Play Console
    declara el tipo de servicio en primer plano "mediaProjection" con su video de uso. Sube versionCode por encima del de
    Play Console, MISMA llave de firma, yarn native:aab con REACT_APP_BACKEND_URL de producción, y entrégame el .aab para
    "Prueba interna". Crea en Play Console y App Store los productos bruno.activation.invitation (US$30) y
    bruno.activation.event (US$20); hasta que existan, las compras dentro de la app de esos dos tipos no aparecerán.
14. Entrégame: lista de cambios aplicados, resultado de cada verificación, el número del punto 8 y cualquier advertencia.
```
