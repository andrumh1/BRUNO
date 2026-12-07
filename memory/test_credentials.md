# Test Credentials - BRUNO App

## Main Test Account
- Email: newtest@bruno.com
- Password: Test1234!

## Cuenta oficial del dueño (Preview, creada 2026-06 con `python3 scripts/create_official_bruno.py <email> <pass>`; handle reservado)
- bruno@brunocard.com / Andru1101 → LOGIN con `@bruno` (id 4a377290-937b-4e43-8cca-10b4fa55bb09, role=admin, is_official=True → insignia «Oficial»; email_verified=False hasta confirmar el correo)
- Usuario nuevo de prueba del flujo de bienvenida: welcome3317 / Prueba1234! (recibió follow + mensaje de @bruno)

## Test Card ID
- d16c2745-e082-4b22-84f8-749beb5e33fd

## App URLs
- Frontend: https://premium-launch-13.preview.emergentagent.com
- Backend API: https://premium-launch-13.preview.emergentagent.com/api

## Viewer secundario (lives privados)
- viewer2@bruno.com / Test1234!  (creado 2026-06, para probar entrar a un live privado con código)
- viewer3@bruno.com, viewer4@bruno.com, viewer5@bruno.com / Test1234! (creados para probar agrupación de notificaciones)

## Tour tester (usuario nuevo, para ver el tour una sola vez)
- tourtest1@bruno.com / Test1234! (ya vio el tour en este navegador; registrar tourtestN nuevo para volver a verlo)

## Grupo de prueba
- chat id 655d23d2-b133-4188-a95c-bd8a777c04f4 "Equipo BRUNO" (admin newtest)

## Segunda cuenta (espectador de lives / pruebas con dos usuarios)
- Email: viewer2@bruno.com
- Password: Test1234!
- username: viewerdos · id: 3636b29b-ae7d-49c4-8a1e-2312500d0eeb

## Cuentas QA aisladas (auth / chats / llamadas) — creadas 2026-06
- A: testa@brunoqa.com / Prueba1234! → LOGIN con @usuario `testa.qa` (Identidad Etapa 1: el correo ya no inicia sesión)
- B: testb@brunoqa.com / Prueba1234! → LOGIN `testb.qa` (vendedor/creador con ledger de prueba y cuenta Connect test verificada)
- C: testc@brunoqa.com / Prueba1234! → LOGIN `testc.admin` (admin finanzas)
- Script de regresión: `cd /app/backend && python3 tests/test_auth_chat_isolation.py` (33 comprobaciones; necesita Origin en WS).
- Bloqueo: 5 fallos → 429 durante 15 min (por correo y por IP).
- Admin QA (finanzas /admin/money): testc@brunoqa.com / Prueba1234! (role=admin)
- Stripe: sandbox reclamable (Flow A) — claves en backend/.env (STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET). Connect NO activado hasta reclamar la cuenta. Test de monetización: `python3 tests/test_money.py` (24/24).

## Comprador QA con correo real entregable (recibos por email, Resend) — creado 2026-06
- delivered+brunoqa@resend.dev / Prueba1234! (id f113dac3-0932-45b6-812b-5ac241c5408d)
- Cupones de prueba del vendedor newtest: VERANO20 (20 %, 2 usos, caduca 31/12/2026), FIJO5 (5 USD, solo Marketplace)
- Producto de newtest para cotizar: 4334a391-d035-463c-b8cc-3e18e88aa833 (149.99 USD)

## Sesión web con cookie httpOnly (2026-06)
- Login web → cookie `bruno_session` (httpOnly, Secure, SameSite=Lax, path=/api) + token en memoria (no en localStorage). `POST /api/auth/session/restore` devuelve el token a partir de la cookie. Nativo (platform=native) sigue con Bearer en almacenamiento cifrado.
- Compra simulada QA del comprador delivered+brunoqa@resend.dev (vendedor testa@brunoqa.com) para /purchases y reenvío de recibo.

## Lives / PIN / créditos (2026-06)
- Host QA: testb@brunoqa.com / Prueba1234! · Espectador adulto: viewer2@bruno.com / Test1234! (birth_date 1990-05-05, saldo de créditos ~6 USD) · Menor: ninguno (usar un usuario nuevo y POST /api/users/me/birth-date con fecha reciente).
- Flujo live: POST /api/lives (status preparing) → POST /api/lives/{id}/start (live) → POST /heartbeat cada 20 s → POST /end. Privados: PIN en respuesta de creación (`access_code`, solo host); espectador POST /join {access_code}; 5 fallos → 429 15 min (colección pin_attempts).
- Créditos: GET /api/credits/wallet, /gifts, POST /api/credits/gift {live_id,gift_id,quantity}. Recarga: POST /api/money/checkout kind "credits" option c5|c10|c20|c50.

## Búsqueda global (2026-06)
- Datos semilla: tarjeta privada "Tarjeta Secreta Zanahoria" (newtest, is_public=false → NO debe aparecer); tarjeta pública de negocio "Panadería Doña Ñoña" (viewer3 → aparece en Tarjetas y Empresas); viewer4@bruno.com es cuenta PRIVADA con post "Xilófono privado…" (solo visible para sus seguidores); post antiguo público "Canción antigua del río Magdalena" (viewer3, 2026-01-05).
- Admin reindex: POST /api/search/admin/reindex (testc@brunoqa.com). Estado: GET /api/search/status.
- Historial de moderación: /admin/users (buscar usuario) y /admin/users/{id}/moderation (admin testc). Usuario con acción registrada: Prueba B (testb@brunoqa.com, id b1838f61-9fcf-4f4f-b4cb-2da82280dada).

## Videos largos / cupones / voz (2026-06)
- Videos largos semilla (newtest): 12b28791-edff-4be8-875d-f23742f6b758 (420 s, capítulos en descripción) y bdce489a-6f05-46b3-93c4-a0e70360bd64 (600 s). Ruta /video/:id. Feed: GET /api/posts/recommended-videos?kind=video&long=1.
- Progreso: POST/GET /api/posts/{id}/progress. Capítulos: PUT /api/posts/{id} {chapters:[{time,title}]} (solo dueño).
- Cupones: GET /api/money/coupons/stats (clics se cuentan al abrir GET /api/money/coupons/{id}/public).
- Serie semilla (newtest): 6ff8761f-215b-423d-a934-d0bd9a017824 "Curso BRUNO completo" (2 videos). Rutas /series/:id, /series/new, /video/:id?series=:sid. Capítulos IA: POST /api/posts/{id}/chapters/ai (422 en videos sin voz).
- Ejemplos de tarjetas: /cards/examples, /cards/examples/{type}?template=..., público /c/example-{type}?template&lang. API: /api/card-examples, /api/card-examples/coverage/report. Sin login.

## Servicio «Creamos tu tarjeta» · pedidos (2026-06)
- Admin (ve /admin/pedidos, concilia pagos, asigna rol): testc@brunoqa.com / Prueba1234!
- Rol «produccion» (ve /admin/pedidos y crea/envía tarjetas, NO concilia pagos): viewer3@bruno.com / Test1234!
- Cliente: newtest@bruno.com / Test1234! · Otra cuenta (switch_account): viewer2@bruno.com / Test1234!
- Correo de prueba entregable para pedidos: delivered@resend.dev (Emergent email acepta; otros dominios ficticios dan 422 undeliverable)
- Flujo QA por curl: bash /app/backend/tests/qa_order_flow.sh

## Paquetes «perfil completo + 3 tarjetas» · /asesores (2026-06)
- Asesor con permiso de cobro: viewer3@bruno.com / Test1234! (rol asesor + cash_collector)
- Admin (ve todos, reasigna, confirma efectivo): testc@brunoqa.com / Prueba1234!
- Cliente: newtest@bruno.com / Test1234! · Otra cuenta: viewer2@bruno.com / Test1234!
- Script QA: bash /app/backend/tests/qa_package_flow.sh · Asignar roles: POST /api/packages/staff {email, role: asesor|personal, cash_collector}

## Reels con video real (pruebas de sonido/rail) — 2026-11
- /reels?id=7de92257-1b73-41ce-98bc-77ab2a2fe8be · 6cffcfbd-bb35-4b61-9d9d-9a9d48a5c8db · 86bedd32-d5a3-4fdc-83ca-42c21284b0d2 (autor newtest)
- Preferencia de silencio: sessionStorage `bruno_video_muted` ("1" = silenciado)

## Live (brunocard.com) — cuenta QA
- testa@brunoqa.com / Prueba1234! (creada 2026-11-09 05:40 UTC solo para probar SSO HIVE en Live; borrable desde Ajustes → Zona de peligro). Ninguna otra cuenta QA existe en Live.

## Identidad única OVC · Etapa 1 (2026-06) — login ahora por @usuario o teléfono verificado
- Migrados (email login DESACTIVADO; entrar con identifier=@usuario): viewer2@bruno.com → @viewerdos / Test1234! · viewer3@bruno.com → @viewer.tres / Test1234! · testc@brunoqa.com (admin) → @testc.admin / Prueba1234!
- Legacy SIN @ (login por correo sigue funcionando; la UI fuerza /choose-username): newtest@bruno.com, testa@brunoqa.com, testb@brunoqa.com, viewer4/5@bruno.com.
- Nuevos: @idqa.ui372679 / Clave1234! · @idqa.ph4372613 / NuevaClave123 (teléfono +573004372613 VERIFICADO; sirve para login por teléfono y recuperación SMS).
- Twilio NO configurado en Preview: /auth/phone/start devuelve delivery:"unsent"; el admin lee el código en GET /api/auth/admin/otp/pending + POST /api/auth/admin/otp/{id}/reveal.
- Bloqueo: 5 fallos → 429 1 min, luego 5/15/60 (por identificador+IP).

## Monetización Stripe (test) — 2026-06
- Criterios de aceptación: `cd /app/backend && python3 tests/test_ledger_acceptance.py` (51/51; crea cobros reales en Stripe test con pm_card_bypassPending y limpia el ledger QA de testb al inicio).
- Admin finanzas: /admin/money con testc.admin. Mis ingresos: /earnings con testb.qa. Premium (Billing): /premium.
- Identificadores de login: testa.qa / testb.qa / testc.admin (password Prueba1234!).
- testb (testb.qa) correo cambiado a delivered+testb@resend.dev (entregable en sandbox Resend) para probar recibos de retiro. Test: `python3 tests/test_withdrawal_receipts.py` (20/20; hace una venta y un retiro reales en Stripe test cada ejecución).

## Aislamiento de cuentas (2026-06)
- Script: `cd /app/backend && python3 tests/test_ownership_isolation.py` (52 checks; crea 2 usuarios iso.a.*/iso.b.* @brunoqa.com, Prueba1234!, y limpia su contenido al final).
- Perfil con tarjeta pública para pruebas de visita: viewer.tres (id 720cfd5d-85fd-4c20-b167-bb91d16df904) → "Panadería Doña Ñoña"; visitante sin tarjetas: viewerdos (id 3636b29b-ae7d-49c4-8a1e-2312500d0eeb).
- Endpoint público de tarjetas por perfil: GET /api/users/{user_id}/cards.

## Autenticación consolidada (2026-06)
- Suites: `cd /app/backend && python3 -m pytest tests/test_auth_consolidation.py -q -p no:cacheprovider` (10 pruebas del encargo, in-process con SSO_ENABLED=true; crea y borra sus usuarios qa.*.<tag>@brunoqa.com) · `python3 tests/test_cards_likes_views.py` (pruebas 11-16, crea y borra sus propios usuarios @brunoqa.com).
- Login por @: viewerdos / Test1234! · testa.qa (testa@brunoqa.com ya no entra por correo: tiene @).
- Usuario legado para migración: crear con `python3 /app/tests/make_legacy_qa_user.py` (registra y quita el @).
- Deep link de reel: /reels?id=<postId> o /reels/<postId> (redirige).

## Identidad/sesiones/DEAL (2026-06)
- Suite: `cd /app/backend && python3 -m pytest tests/test_identity_sessions_deal.py -q -p no:cacheprovider` (pruebas 1-9; crea/borra qa.*2.<tag>@brunoqa.com; usa SSO_DEAL_CLIENT_SECRET efímero en proceso).
- Cuenta legada sin @ para UI: `python3 /app/tests/make_legacy_qa_user.py` → entra con correo → forzada a /choose-username.
- Regla: correo + contraseña correcta en cuenta con @ → 403 use_username (UI prellena el @). Cualquier API con cuenta sin @ → 403 username_required.
- viewerdos: sus 145 sesiones QA acumuladas fueron revocadas (quedan las nuevas).

## Marketplace QA (2026-06)
- Producto demo con variantes (dueño testb.qa): /marketplace/bbc71ebc-c4bc-4458-9b7c-00d541214ffa (Negro/Blanco × M/L, Negro/M stock 5, Blanco/L agotado, preparación 3 días)
- Chat testa↔testb: a29112dd-966c-4dcd-b218-974b520a65c7
- Regresión marketplace: `cd /app/backend && python3 tests/test_marketplace_buy_flow.py` (53 comprobaciones; login por @usuario testa.qa / testb.qa)

## MALL · Fase 1C (perfil de tienda, Tienda confirmada, plantillas, mapa) — creado 2026-06
- Dueño de tienda CONFIRMADA: login `vitrinac1795379595` / Prueba1234! (email_verified=True) → tienda "Vitrina Confirmable 1795379595" id dd5d19e8-c385-4ae9-b02c-43aa34a516ab, @vitrina.c1795379595, plantilla editorial, pin en Bogotá (4.67,-74.05). Producto 1c32153d-c770-481c-9403-5fe7ddd2cdfd.
- Otro usuario (tienda de servicios SIN confirmar, cobertura 12 km, Medellín): login `otrac1795379595` / Prueba1234! → tienda id 9861cdc6-e80e-47bf-9bd3-d4db03b3a398
- Admin que aprueba/rechaza confirmaciones: `testc.admin` / Prueba1234! → /admin/mall
- Rutas: /mall/store/:id (perfil con pestañas) · /mall/store/@handle · /mall/card/store/:id (tarjeta pública) · /mall/store/:id/design (dueño) · /mall/store/:id/edit (dueño; incluye «Tienda confirmada» solicitud) · /admin/mall

## Login por @usuario (regla SSO vigente)
- Las cuentas con @ deben entrar con su handle: viewer2 → `@viewerdos` / Test1234!, viewer3 → `@viewer.tres` / Test1234!, dueño → `@bruno` / Andru1101. newtest@bruno.com no tiene @ (no puede crear tarjetas).
- QA premium: @viewerdos tiene saldo Octo Oro de pruebas (sembrado en Preview) para comprar plantillas premium (300 Oro).

## Planes $30 (Preview)
- Operador (rol «operador» asignado por admin): @viewer.tres / Test1234! (viewer3@bruno.com) → ve /admin/pedidos sin finanzas
- Simular pago confirmado de un plan: `cd /app/backend && python3 tests/plan_sim_paid.py A|B [email] [es|en]` → imprime FORM_URL

## Tarjetas v2 (2026-11-29)
- Tarjetas QA de @viewerdos: b74c7ca6-81f1-4cd0-8adf-1129ad14b129 (solicitud_servicio activada con Octo, 1 subtarjeta presupuesto), 1b1a10c4-c187-493b-bfc6-39840219b92b (evento, borrador sin activar).
- Pytest: `REACT_APP_BACKEND_URL=<preview> python3 -m pytest backend/tests/test_cards_v2_activation_subcards.py`

## Fase 5 QA (afiliaciones)
- Negocio b8aefd68-4cc9-40fc-a8e3-188bfa460e4e (@viewerdos) tiene subtarjetas publicadas: membresia «Club QA» (niveles Plata 0 / Oro 100 / Diamante 300, 10 pts/visita, 5 pts por cada 1.000) y afiliados «Afiliados QA» (10 % por venta, hold 0 días).
- Empresarial QA Empresa Fase5: 60d91155-8552-48d1-81e1-5027c39cf1c1 (@viewerdos, activada con derecho QA) con subtarjeta afiliaciones 50453ea0-7e93-4557-9500-9ae27d8e3e42 («Equipo y sedes», roles Empleado/Sede/Aliado, directorio público, acepta solicitudes). Afiliado activo: tarjeta «QA Personal testa» 91d4d982-e990-4407-96e0-07179e0716b8 de @testa.qa (rol Aliado, permiso avisos).
- Afiliado de prueba: testa@brunoqa.com → login `@testa.qa` / Prueba1234! (tiene enlace AFF y una comisión pagada). viewer3@bruno.com / Test1234! (login con su @usuario; ver respuesta use_username).

## Comunidades Fase 1 (2026-12-06)
- Creador: @viewerdos / Test1234! (id 3636b29b-ae7d-49c4-8a1e-2312500d0eeb) · Seguidor antiguo (Fundador+Fiel+Top fan, sigue desde hace 400 días): @viewer.tres / Test1234! (id 720cfd5d-85fd-4c20-b167-bb91d16df904) · Admin moderación: testc.admin / Prueba1234! (/admin/reports, /admin/comunidad)
- Script QA: `cd /app/backend && python3 tests/qa_community.py` (67 checks; registra una cuenta nueva qa.comm.<tag>@brunoqa.com por corrida para límites <24h; restaura palabras prohibidas al final)
- Reel QA con comentarios: /reels/15ef2597-1935-42cd-b5c6-552ab43ab44c (de @viewerdos) · B-Card con sección de comentarios: /c/b74c7ca6-81f1-4cd0-8adf-1129ad14b129
- Fase 2 (2026-12-06): grupo demo /g/551c5140-78ff-4e3b-b20b-1258cd9ea101 (dueño @viewerdos, con aprobación; @viewer.tres pendiente). Script QA: `python3 tests/qa_groups.py` (45 checks; baja temporalmente groups_min_followers a 1 y lo restaura a 100).

## Cuentas QA en PRODUCCIÓN (brunocard.com) — creadas 2026-12-07 para la prueba en vivo del SSO HIVE (borrables desde admin)
- @qa_bruno_sso / QaHive-2026!x  (email qa_bruno_sso@qa.brunocard.com)
- @qa_bruno_sso2 / QaHive-2026!x (email qa_bruno_sso2@qa.brunocard.com) · chat directo entre ambas: b67b0aa4-a57b-4fa5-8645-2dfcc6b8cedc
- Script: cd /app/backend && QA_PASS='QaHive-2026!x' LIVE_BASE=https://brunocard.com python3 tests/live_hive_sso.py
