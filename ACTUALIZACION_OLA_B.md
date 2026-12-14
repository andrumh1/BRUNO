# BRUNO · Ola B — Referencias visuales, B-ook completo y materiales

Actualización aditiva sobre lo ya publicado. No cambia contratos de API existentes, ni la base de datos, ni `.env`.

## Qué trae
- **Barra inferior**: el botón central es transparente como los demás íconos (logo BRUNO en contorno).
- **Menú de opciones**: igual a la referencia (íconos de línea, "Pronto", HIVE con su logo, Publicar).
- **Mapa**: maqueta crema isométrica, pines de vidrio naranja con ícono blanco, árboles 3D, cielo/luz, texturas de parque y agua, ficha de vidrio "Ver". El modo holograma sigue como opción.
- **B-Mall**: torre de mármol/acero con luces, cabinas de ascensor, plantas; fachadas de tienda por sector, tamaños e interiores; materiales PBR y HDRI; sombras y tono ACES; avatar inicial nuevo.
- **Personalizar tienda**: nueva pantalla `/mall/store/:storeId/space` (fachada, interior, tamaño, tipo, diseño).
- **B-ook** (app de lectura y publicación): libros, seriales, revistas, periódicos, investigación, manga, cómic y audiolibros; lector con papel por formato y "Pasar página"; NOVA (lectura en voz); reseñas, comentarios y respuestas, reportes y moderación; novedades; publicar por formato; ganancias y términos (comisión 10%).

## Backend (aditivo)
- Router nuevo `backend/routers/book.py` (prefijo `/api/book/...`), registrado en `server.py` con sus índices.
- `GET/PUT /api/mall/stores/{id}/space` (solo el dueño de la tienda) en `bmall_shop.py`; `/api/mall/world` incluye `space` por tienda.
- **Pagos de B-ook NO conectados**: una compra de pago responde 402 `payments_not_configured` y la app muestra "Pagos en activación". Las gratuitas se agregan a la biblioteca. No conectes pagos sin decisión previa (en Android lo digital va por Play Billing).

## Frontend
- Rutas nuevas `/book/*` (ver `App.js`) y `/mall/store/:storeId/space`.
- Assets nuevos: `public/assets/bruno-materials-1k/` (~11 MB, texturas + HDRI), `public/book/` (portadas, papeles), `public/mall/designs/`.
- `craco.config.js`: DefinePlugin deja fuera del build de producción el modo demo (`REACT_APP_DEMO`). No definas `REACT_APP_DEMO` ni `REACT_APP_DEMO_LIVE` en producción.
- Sin dependencias nuevas.

## Prompt para el agente de Emergent

```
Vas a aplicar la OLA B de BRUNO sobre el proyecto que YA ESTÁ PUBLICADO (brunocard.com + app Android com.brunocard.app). Es una actualización: no reinstales, no borres ni renombres nada, y no cambies la base de datos.

Reglas:
1. Guarda un punto de restauración antes de empezar.
2. Reemplaza/agrega SOLO los archivos del zip, en las mismas rutas. No toques .env, claves ni archivos que no vengan en el zip.
3. Backend aditivo: router nuevo backend/routers/book.py (ya registrado en server.py con índices) y endpoints GET/PUT /api/mall/stores/{id}/space. No cambies rutas ni modelos existentes.
4. No agregues dependencias. No definas REACT_APP_DEMO, REACT_APP_DEMO_LIVE ni REACT_APP_DIGITAL_IN_APP.
5. Los pagos de B-ook quedan sin conectar a propósito (402 payments_not_configured). No los "arregles".
6. Reinicia y verifica:
   - /api/mall/world responde y cada tienda trae "space".
   - Con un usuario dueño de tienda: GET y PUT /api/mall/stores/{id}/space; con otro usuario el PUT debe dar 403.
   - GET /api/book/discover responde; crear una publicación (POST /api/book/pubs), agregar capítulo, publicar, y verla en discover.
   - En la web: /map, /mall, /book, /mall/store/{id}/space cargan sin errores de consola.
7. Corre las pruebas existentes. Si algo que antes pasaba falla, detente y repórtalo.
8. Despliega servidor y web.
9. Android: sube versionCode por encima del que tiene Play Console, misma llave de firma, yarn native:aab con REACT_APP_BACKEND_URL de producción, y entrégame el .aab para "Prueba interna".
10. Dame la lista de cambios, el resultado de cada verificación y advertencias.
```
