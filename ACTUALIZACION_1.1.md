# BRUNO · Actualización 1.1.0 (sin romper lo publicado)

Esta versión **se suma** a lo que ya está publicado:
- No borra funciones.
- No cambia direcciones (rutas) de la API ni datos existentes.
- No pide permisos nuevos en Android.

La app de Google Play que la gente ya tiene instalada (versión anterior) sigue funcionando contra el servidor nuevo.

---

## 1. Cómo se publica (orden recomendado)

1. **Servidor (Emergent / nube)**: se despliega primero. Es compatible con la app vieja, así que nadie nota el cambio.
2. **Web (brunocard.com)**: se actualiza en el mismo despliegue. Los usuarios web ven la versión nueva al recargar.
3. **App de Google Play**: se compila un AAB nuevo y se sube como **actualización** de la misma app.
   - `applicationId` sigue siendo `com.brunocard.app`, con la **misma llave de firma**.
   - `versionCode` va en `2` y `versionName` en `1.1.0` (`frontend/android/app/build.gradle`).
   - Si en Play Console la versión publicada ya tiene un versionCode mayor, usa ese número **+ 1**.
   - Súbela primero a **Prueba interna**. Después pásala a **Producción** con lanzamiento gradual (20 % → 100 %).

## 2. Por qué no afecta lo publicado

| Cambio | Qué pasa con la app vieja instalada |
| --- | --- |
| Rutas nuevas de API (`/api/mall/plan`, `/api/mall/saved-stores…`, `/api/mall/scans…`, `/api/mall/world…`, `/api/map/…`) | La app vieja no las llama. Verifiqué que ninguna choca ni queda tapada por una ruta existente (916 rutas cargadas). |
| Productos: campos nuevos opcionales (`product_kind`, `digital_*`, `model_3d`) | Si no se envían, el producto queda «físico», como siempre. |
| Carrito: grupo «digital» | Solo aparece si alguien compra productos digitales. La app vieja igual puede pagar: el servidor ignora el tipo de entrega en lo digital. |
| QR de B-Card: ahora usa el enlace corto `/l/…` | El enlace corto ya existía y abre la misma tarjeta. |
| Límite de productos por plan (20 / 100 / 250 / 500 / ilimitado) | **Apagado por defecto** (`BMALL_ENFORCE_CATALOG_LIMIT=0`), para no frenar a vendedores que ya tengan más de 20 productos. Se activa cuando decidas, poniendo `1`. |
| Colecciones nuevas en Mongo (`mall_saved_stores`, `mall_scans`) | Se crean solas. Al iniciar solo se agregan índices; no se modifican datos. |
| Archivos de la demo | No entran en la web ni en la app: `yarn build` los quita (`scripts/strip-demo.js`). |

## 3. Regla de Google Play para productos digitales (importante)

Google Play exige su propio sistema de cobro para vender **contenido digital** dentro de una app instalada desde Play.
- Los productos **físicos** pueden seguir cobrándose como hoy.
- Por eso, en la **app de Android** los productos digitales del B-Mall se ven, pero **no se compran**. Aparece el mensaje «Los productos digitales no se pueden comprar en la app».
- En **brunocard.com** se compran normal.
- Cuando el cobro de Google Play (o un programa permitido en tu país) esté listo, se habilita compilando con `REACT_APP_DIGITAL_IN_APP=1` (`frontend/src/lib/storePolicy.js`).
- Lo mismo aplica a los planes B-Mall 3D Plus si algún día se cobran dentro de la app.

## 4. Variables nuevas (opcionales)

| Variable | Dónde | Valor por defecto | Para qué |
| --- | --- | --- | --- |
| `BMALL_ENFORCE_CATALOG_LIMIT` | backend | `0` | `1` activa los límites de productos por plan |
| `SCAN3D_API_URL`, `SCAN3D_API_KEY` | backend | vacío | Servicio de reconstrucción 3D con IA. Sin ellas se publica la vista 360° con las fotos. |
| `REACT_APP_DIGITAL_IN_APP` | frontend (build) | vacío | `1` permite comprar productos digitales dentro de la app nativa |

No se tocan `.env` existentes, claves ni la base de datos.

## 5. Pruebas antes de subir a Producción

- **Backend**: la prueba `tests/test_bmall_shop.py` cubre 22 casos:
  - Productos físicos y digitales.
  - Límites de plan.
  - Escaneo con ángulos faltantes y retomas.
  - Carrito físico + digital.
  - Guardar tienda / Mi B-Mall.
- **Con la app VIEJA instalada contra el servidor nuevo**: iniciar sesión, feed, chat, B-Card, QR, mapa, mall en lista, carrito y pagar un producto físico.
- **Con la app NUEVA (prueba interna)**: los mismos pasos, más estos:
  - Mall 3D: entrar a una tienda y abrir la ficha de un producto físico y de uno digital (el digital sin botón de compra).
  - Guardar tienda y abrirla desde Mi B-Mall.
  - Sonidos.
  - Cámara del escaneo 3D.

## 6. Si algo falla (volver atrás)

- Servidor y web: en Emergent, vuelve al despliegue anterior. Los datos nuevos no estorban a la versión vieja.
- Google Play: detén el lanzamiento gradual. Quien no actualizó sigue con la versión anterior.

---

## 7. Prompt para el agente de Emergent

Copia y pega esto en Emergent junto con el zip:

```
Vas a aplicar la ACTUALIZACIÓN 1.1.0 de BRUNO sobre el proyecto que YA ESTÁ PUBLICADO (web brunocard.com + app Android en Google Play, applicationId com.brunocard.app). Es una actualización: no reinstales, no borres ni renombres nada, y no cambies la base de datos.

Reglas:
1. Antes de tocar nada, guarda un punto de restauración del estado actual.
2. Reemplaza/agrega SOLO los archivos que vienen en el zip, en las mismas rutas. No toques .env, claves, ni archivos que no vengan en el zip.
3. No cambies rutas de API existentes ni modelos existentes. Los cambios del backend son aditivos: router nuevo backend/routers/bmall_shop.py (ya registrado en server.py), campos opcionales en productos, grupo "digital" en el carrito e índices nuevos en mall_saved_stores y mall_scans.
4. No agregues dependencias nuevas: no hacen falta (backend usa httpx, ya está en requirements; frontend usa three y maplibre-gl, ya están en package.json).
5. Variables: deja BMALL_ENFORCE_CATALOG_LIMIT sin definir (o en 0). No definas REACT_APP_DIGITAL_IN_APP.
6. Reinicia backend y frontend, y verifica:
   - GET /api/health (o la ruta de salud que exista) responde.
   - GET /api/mall/world responde con stores y floors.
   - Con un usuario de prueba: GET /api/mall/plan, POST y DELETE /api/mall/saved-stores/{id} de una tienda activa, y crear un producto físico y uno digital en su tienda (POST /api/marketplace/products con product_kind "digital" y digital_includes).
   - Agregar ambos al carrito y revisar que /api/marketplace/cart/summary trae un grupo "shop" y otro "digital".
   - El QR de una B-Card pública (GET /api/cards/{id}/qr) devuelve card_url con /l/ y ese enlace abre la tarjeta.
7. Corre las pruebas existentes del proyecto. Si alguna que antes pasaba ahora falla, detente y repórtalo sin "arreglarlo" cambiando contratos.
8. Despliega servidor y web.
9. App Android: en frontend/android/app/build.gradle deja versionName "1.1.0" y versionCode 2. Si Play Console ya tiene un versionCode mayor, usa ese número + 1. Compila el AAB firmado con la MISMA llave de siempre (yarn native:aab, con REACT_APP_BACKEND_URL de producción) y entrégame el .aab para subirlo a "Prueba interna" en Play Console.
10. Al terminar, dame una lista de lo que cambió, el resultado de cada verificación y cualquier advertencia.
```

---

## 8. Notas de la versión para Google Play («Novedades», máx. 500 caracteres)

**Español**
```
Novedades de BRUNO 1.1
• B-Mall 3D renovado: recorre el centro comercial y entra a tiendas con repisas, mostrador y luces.
• Fichas de producto con vista 360°, y carrito que separa lo físico de lo digital.
• Guarda tiendas en Mi B-Mall y vuelve cuando quieras.
• Nuevo mapa con tu ubicación en tiempo real y lugares cerca.
• Sonidos de BRUNO para mensajes y avisos (puedes apagarlos en Ajustes).
• Comparte tu B-Card con enlace corto y botón Copiar enlace.
• Mejoras de diseño y rendimiento.
```

**English**
```
What's new in BRUNO 1.1
• Redesigned B-Mall 3D: walk the mall and step into stores with shelves, a counter and lighting.
• Product pages with a 360° view, and a cart that separates physical and digital items.
• Save stores to My B-Mall and come back anytime.
• New map with your live location and places nearby.
• BRUNO sounds for messages and alerts (turn them off in Settings).
• Share your B-Card with a short link and a Copy link button.
• Design and performance improvements.
```
