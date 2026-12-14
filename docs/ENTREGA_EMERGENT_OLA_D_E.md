# Entrega a Emergent — Olas D y E (13 dic 2026)

Base anterior entregada: **Ola C** (commit `6ed0de0`). Este paquete trae el repositorio **completo**: reemplaza el código de la app por esta versión, sin tocar datos, secretos ni configuración del servidor.

## Reglas de la entrega (obligatorias)
1. **Es una corrección y ampliación, no una reconstrucción.** Actualiza la interfaz sin dañar ni borrar lo ya publicado. No elimines funciones, rutas, pantallas ni campos.
2. **No toques** `.env`, secretos, llaves ni la base de datos. No hay migraciones destructivas. Solo se crean 3 índices nuevos (ver abajo), y se crean solos al arrancar.
3. **Sin cambios de API que rompan**: todo endpoint existente responde igual. Solo se **agregan** campos y rutas.
4. **Nunca** definas `REACT_APP_DEMO` ni `REACT_APP_DEMO_LIVE` en producción. La carpeta `frontend/src/demo/` solo se carga con esas variables.
5. `REACT_APP_DIGITAL_IN_APP` sigue **apagado**. En Android, los bienes digitales van por Google Play Billing.
6. App nativa (Capacitor `com.brunocard.app`): **misma llave de firma** y `versionCode` **mayor** que el publicado en Play.
7. Siguen **sin configurar** (decisiones pendientes del dueño, no las actives):
   - cobro de B-Promotion;
   - proveedor de SCAN3D;
   - entrega digital tras el pago;
   - compra y retiro de OctoCoins (más allá de lo que ya existe);
   - precio y cobro de las alas premium.

## Cómo verificar antes de publicar
```bash
# backend (con las dependencias del proyecto)
python -m pytest            # o los scripts de tests/ si los usan
# frontend
cd frontend && yarn install && yarn build   # debe compilar sin errores
```
Pruebas que corrieron en esta entrega:
- Banca Octo: 25/25 (analítica, extracto, impuestos, solicitudes pedir/aceptar sin doble cobro, saldo insuficiente, límites).
- Avatar premium: compra, ya comprado, sin doble cobro, revocación y reembolso Stripe.
- Mundo B-Mall y productos sueltos: OK.
- `test_bmall_shop`: 20/22. Las 2 fallas ya existían antes de esta entrega: son expectativas viejas del plan gratis.

## Índices nuevos (se crean al arrancar, `server.py`)
- `octo_requests`: `id` (único), `(payer_id, created_at)`, `(requester_id, status)`.

## Ola E — Banca Octo (nuevo)
Página `/octo` convertida en una app de banco, con las mismas funciones de antes organizadas en pestañas:
- **Tarjetas 3D por moneda**: Oro (dinero real), Plata y Bronce. Se inclinan con el dedo o el mouse, tienen brillo metálico y se voltean (el reverso muestra retirable, en espera y tope diario restante). El número de tarjeta es decorativo; no es un número bancario.
- **Pagar con la tarjeta**: al transferir se elige la tarjeta, no la moneda, y al confirmar hay una animación de pago. En el checkout, «Pagar parte con tu tarjeta Octo Plata».
- **Acciones**: Enviar, Pedir, Recibir (QR), Comprar Oro, Retirar, Extracto.
- **Movimientos**: buscador, filtros por tarjeta, por entradas/salidas y por categoría; agrupados por día; detalle con comprobante, «Repetir» y CSV.
- **Analítica** (7, 30 y 90 días, 1 año):
  - saldo actual, entradas y salidas comparadas con el periodo anterior, flujo neto y porcentaje ahorrado;
  - evolución del saldo, entradas contra salidas, en qué se va y de dónde viene;
  - con quién más mueves Octo.
- **Pedir y recibir**:
  - solicitudes de pago con notificación: quien la recibe paga o rechaza; quien la envía puede cancelar; vencen en 7 días;
  - QR o enlace para cobrar (abre «Transferir» con los datos puestos).
- **Reportes e impuestos**:
  - extracto mensual con saldo inicial y final por tarjeta, CSV y Imprimir/PDF;
  - resumen fiscal anual de Octo Oro (ingresos por fuente y por mes, retiros, comisiones), con calculadora «Plan de impuestos (estimado)» y CSV para el contador. Es informativo: no es asesoría tributaria.
- **Límites y seguridad**: tope diario usado y restante, mínimo, máximo por operación, desde qué monto se pide contraseña, estado de activación y consejos.

API nueva (`backend/routers/octo_bank.py`, prefijo `/api/octo/bank`, acepta sesión nativa o SSO):
| Método | Ruta | Qué hace |
|---|---|---|
| GET | `/summary?days=` | Analítica del periodo (sobre el mismo historial que `/octo/history`) |
| GET | `/statement?month=AAAA-MM` | Extracto mensual |
| GET | `/tax?year=` | Resumen fiscal de Octo Oro |
| GET | `/contacts` | Personas recientes de tus transferencias |
| GET | `/limits` | Límites y seguridad |
| POST | `/requests` | Pedir Octo (`from_username`, `currency`, `amount`, `note`). Exige tener los Octo activados para recibir |
| GET | `/requests` | Solicitudes recibidas y enviadas |
| POST | `/requests/{id}/accept` | Paga con la **transferencia normal**: mismos topes, guardia antifraude, contraseña para montos altos e idempotencia. Una solicitud se paga una sola vez |
| POST | `/requests/{id}/decline` · `/cancel` | Rechazar (quien paga) · cancelar (quien pide) |

Las solicitudes **nunca mueven dinero solas**. Al aceptar se llama a `services.octo.transfer`.

## Ola D — resumen (detalle en `claude/actualizacion-ola-d.md` del proyecto)
- **B-ook**: lector con BRUNO IA, notas, lápiz y actividad.
- **Tarjetas de empleo**: legal por país.
- **Chats**: @+ en grupos.
- **Servicios**:
  - QR y NFC, sección «Lo nuevo»;
  - barra BRUNO en las páginas web;
  - botón para volver a BRUNO.
- **B-Mall 3D**:
  - almacenes rediseñados (mármol, pilastras, vitrinas, interiores Boutique/Galería/Estudio);
  - 50 o más locales por piso, lotes «EN RENTA» y gran inauguración de 5 minutos;
  - mismo tamaño por fuera y tamaño contratado por dentro;
  - paredes sólidas decoradas;
  - plaza central por piso (fuente, parque, café, arte);
  - calles con carros, rampa al sótano (solo autos) y peatones;
  - historias de los visitantes simulados (solo en el demo);
  - estantes esquineros de productos sueltos;
  - ascensor flotante;
  - cámara recordada que ya no atraviesa locales ni decoraciones;
  - los personajes rodean macetas y obstáculos y ya no giran sin parar;
  - el suelo exterior no parpadea.
- **Conexión 3D ↔ 2D**:
  - «Comprar ahora» del 3D abre el mismo pago que el 2D, solo para ese producto (`/mall/p/{id}?buy=1`);
  - un producto con color o talla dice «Elegir opción y comprar» (`has_options` en `/mall/world/...`);
  - el dueño ve «Administrar producto»;
  - las páginas de tienda y de producto tienen «Entrar en B-Mall 3D».
- **Avatares**: 9 cuerpos con 4 variaciones; premium a US$3 (Stripe, App Store o Google Play, SKU `bruno.avatar.body`). Para activarlo en tiendas:
  1. crear el consumible en App Store Connect y en Google Play;
  2. encender `native_store_billing`.
- **Pantallas**:
  - el editor de imagen ocupa la pantalla completa y sus botones siempre se ven;
  - la fila de íconos del perfil y la cabecera de precios ya no se salen en celulares angostos.

## Archivos
Ver `git diff --name-status 6ed0de0 HEAD`: 37 nuevos y 68 modificados. Lo principal:
- Backend:
  - `routers/octo_bank.py` (nuevo), `routers/bruno_world.py`, `routers/money.py`, `routers/store_billing.py`, `server.py`;
  - `services/avatar_bodies.py` (nuevo), `services/entitlements.py`, `services/store_billing.py`.
- Frontend:
  - `components/octo/bank/*` (nuevo), `pages/OctoWalletPage.jsx`;
  - `components/BrunoMall/*` (motor 3D), `pages/MallWorldPage.jsx`, `pages/ProductDetailPage.jsx`, `pages/MallStorePage.jsx`;
  - `components/ImageEditor.jsx`, `components/money/QuoteCard.jsx`;
  - `public/servicios/*`.

## Prompt sugerido para Emergent
> Actualiza BRUNO con el código de este paquete (Olas D y E). Es una corrección y ampliación sobre lo ya publicado: **no borres ni rehagas** pantallas, funciones, rutas ni datos; aplica los archivos tal cual. **No modifiques** `.env`, secretos ni la base de datos, y **no definas** `REACT_APP_DEMO` ni `REACT_APP_DEMO_LIVE`. Reinicia el backend para que se registre `/api/octo/bank/*` y se creen los índices de `octo_requests`. Compila el frontend; debe terminar sin errores. Para la app Android, usa la misma llave de firma y sube el `versionCode`. Después verifica:
> - `/octo`: tarjetas, Enviar con tarjeta, Pedir y recibir, Analítica, Reportes y Límites;
> - en `/mall`: 3D y 2D, «Comprar ahora» desde 3D y «Entrar en B-Mall 3D» desde una tienda;
> - el editor de imagen en un celular.
>
> No configures los cobros pendientes (B-Promotion, alas premium, SCAN3D, retiro de OctoCoins).
