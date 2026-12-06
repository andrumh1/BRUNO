# RCA — BRUNO «Escuchar tarjeta» se queda en «Generando voz…» en producción

**Deployment:** premium-launch-13 (brunocard.com) · run activo `ac29bd0b-bab3-43ba-b7a8-7fe0a662b46e`
**Modo:** SOLO LECTURA (no se desplegó, reinició ni escribió código/manifiesto).
**Endpoint:** `POST /api/ai/speak/card/{card_id}?lang=es|en` → `routers/ai.py:speak_card` → `services/tts.py:synthesize` → `emergentintegrations OpenAITextToSpeech`.

## Respuestas directas a QA

### (1) ¿Existe EMERGENT_LLM_KEY en producción?
**SÍ, presente y NO vacía** en el run activo (`list_secrets`: `EMERGENT_LLM_KEY` → `is_empty:false`).
➡️ La rama de error **500 «La voz de BRUNO no está configurada»** queda **descartada**.

### (2) Logs del backend (speak/tts/502/5xx/timeouts)
- Ventana máxima de la herramienta de logs = **24 h** (1440 min). QA probó el **2026-12-04** (~48 h antes del análisis), **fuera de la ventana**, por lo que **no puedo recuperar el histórico de 72 h solicitado**.
- En las últimas 24 h **no hay ninguna invocación a `/api/ai/speak*`** en los logs (solo `GET /api/ai/models` → 200). No hay líneas con `tts`, `OpenAITextToSpeech`, `voz`, `502`, `500`, `timeout`.
- No se observan 5xx recientes relacionados. La ausencia de logs = no hubo tráfico a speak en 24 h, **no** es prueba de comportamiento.

### (3) ¿Timeout de ingress/proxy que corta a los ~45 s? ¿Qué recibe el cliente?
- **nginx dentro del pod NO es el que corta**: `nginx.conf` para `location /api` tiene `proxy_read_timeout 86400;` (24 h). Por tanto el corte a ~45 s ocurre **aguas arriba del pod**.
- El **frontend es Cloudflare** (`frontend_type: cloudflare`): estáticos en R2 y `/api` proxyado por el worker de Cloudflare hacia el backend k8s. El recorte a ~45 s se produce en la **capa de borde (Cloudflare worker / ingress)**, que yo **no puedo inspeccionar ni configurar** (infra de plataforma).
- Qué ve el cliente cuando se corta: la conexión se termina en el borde sin cuerpo de error útil (típicamente un 5xx/524 de borde o corte de socket). El código de la app (502/500) **nunca llega** porque el backend sigue esperando al proveedor; el frontend se queda en «Generando voz…» indefinidamente.

### (4) curl desde el pod (`localhost:8001`)
**No es ejecutable con mis herramientas.** Solo dispongo de un sandbox eph aislado (código fuente en `/app/scratch`), **sin los secretos de producción, sin acceso al proxy de integración (INTEGRATION_PROXY_URL) y sin la BD en vivo**. Ahí `speak_card` fallaría por falta de Mongo/clave y no reproduce la latencia real del proveedor TTS en prod. Por eso **no puedo medir código/tiempo reales** del endpoint en el pod de producción.

## Hallazgos de código (revisados en sandbox)
- `services/tts.py:synthesize` llama a `OpenAITextToSpeech.generate_speech` vía `asyncio.gather` **SIN timeout del lado servidor**. Si el proveedor/proxy de integración se ralentiza o se cuelga, **toda la petición HTTP queda colgada** (nginx la tolera 86400 s) hasta que el borde la corta.
- La tarjeta `9584e0a0…` es **pública y válida** (`is_public:true`, `is_draft:false`) → se descartan 403/404. El guion generado es corto (~1 bloque, < CHUNK), por lo que la generación debería tardar ~5 s como en Preview; un cuelgue de ~45 s apunta a **latencia/bloqueo del proveedor TTS vía el proxy de integración en prod**, no al tamaño del texto.
- **Caché por pod**: `CACHE_DIR=/tmp/bruno_tts_cache` es local a cada réplica y hay **2 réplicas** (tier_1) → baja tasa de acierto de caché entre réplicas (no causa el cuelgue, pero impide mitigarlo con caché).
- Bug menor (no es la causa): `card_script` lee `s.get("platform")` pero los `social_links` usan la clave `type` → la frase de redes sociales nunca se arma.

## Causa raíz probable
Petición de síntesis de voz **larga y síncrona sin timeout de servidor**, servida a través del **borde Cloudflare** (frontend cloudflare). La llamada al proveedor TTS (emergentintegrations vía INTEGRATION_PROXY_URL) tarda mucho más en producción que en Preview; como no hay timeout, la petición queda colgada y **el borde Cloudflare la corta a ~45 s sin devolver un error de aplicación**, dejando el botón en «Generando voz…». En Preview funciona en ~5 s porque la petición va **directa al backend** (sin el borde Cloudflare) y la latencia del proveedor es baja.

**No confirmado / pendiente de observación** (fuera de mi alcance de herramientas): el valor exacto del tiempo de generación del proveedor en prod y el límite exacto del borde Cloudflare/ingress. Requiere captura en vivo (DevTools) y verificación de la config del borde por soporte.

## Correcciones sugeridas
1. **Código (E1):** envolver la llamada al proveedor en `asyncio.wait_for(...)` con un timeout razonable (p.ej. 20–25 s) para devolver un **502/504 limpio** en lugar de colgar; y/o cambiar a un patrón **asíncrono (202 + polling / pre-generación y caché de audio de tarjeta)** para que una síntesis larga no viaje en una sola petición HTTP sujeta al timeout del borde. Considerar **caché compartida** entre réplicas (hoy `/tmp` es por pod). Corregir el bug menor `platform`→`type` en `card_script`.
2. **Plataforma (soporte Emergent):** el corte a ~45 s ocurre **aguas arriba del pod** (nginx in-pod = 86400 s); verificar/ampliar el timeout del **worker/ingress de Cloudflare** para `/api` en apps con frontend cloudflare, y revisar la latencia del **proxy de integración** para OpenAI TTS en producción.
3. **Usuario/QA (verificación en vivo):** reproducir en el navegador y **capturar en DevTools el status y body exactos** de `POST /api/ai/speak/card/...` cuando se corta (para confirmar si es 524/corte de borde vs. 502 de app), ya que la ventana de logs del backend no cubre 72 h.
