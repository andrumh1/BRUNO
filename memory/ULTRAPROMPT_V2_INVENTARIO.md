# ULTRAPROMPT v2 · Fase 0 — Inventario (2026-11-23)

Decisiones del dueño: US$5 pagables con Stripe **o** Octo Oro (equivalente validado en servidor) · interruptores ENCENDIDOS en Preview y APAGADOS por defecto en producción · orden Fase 3 = orden del prompt · Capacitor: el dueño valida con lista de pasos.

## A. Existe hoy y se REUTILIZA tal cual
| Área | Qué hay | Dónde |
|---|---|---|
| Tipos de tarjeta (gratis) | personal, empresarial, negocio, servicios, lugares, guardian, curriculum, mascotas, **oferta_trabajo, busqueda_personal, solicitud_servicio** (campos propios en TypeFieldsPanel) | `frontend/src/lib/cardDesign.js` CARD_TYPES · `backend/routers/cards.py` · `components/cards/builder/*` |
| Evento + Invitación (módulo «smart cards») | `events` con álbum colaborativo (fotos, reacciones, comentarios, cuota de almacenamiento), `event_invitations` con respuesta/acompañantes, conexiones entre tarjetas, checkout Stripe (US) / Wompi (CO), activación por webhook, `event_purchases`, ajustes comerciales editables por admin | `backend/routers/smart_cards.py` · `frontend/src/pages/events/*` · rutas `/events`, `/events/:id/manage`, `/e/:id`, `/e/:id/i/:iid`, `/admin/comercio` |
| Plantillas premium | 8 familias animadas (`PREMIUM_TEMPLATES`), US$3 (300 ¢) o 300 Octo Oro por tarjeta, licencias `premium_licenses`, regalo por chat, galería de ejemplos | `backend/utils/premium_templates.py` · `routers/premium_templates.py` · `components/cards/modules/PremiumBackground.jsx` · `/premium`, `/cards/examples` |
| Plantillas gratuitas | presets por tipo (PresetPicker + `applyPreset`) | `components/cards/builder/PresetPicker.jsx` |
| Servicio asistido US$30 | Plan A Tarjeta / Plan B Tienda, pago primero (Stripe link), formulario tras webhook, operadores, recordatorio 24 h | `routers/bruno_plans.py`, `bruno_plans_ops.py` · `/servicios/*`, `/admin/pedidos` |
| Pedidos admin | `service_requests` (flow=plan/service) en `/admin/pedidos`; `premium_licenses`, `event_purchases`, `store_orders`, `marketplace_orders` | `routers/bruno_orders.py` |
| Pagos | Stripe (clave test en entorno), verificación de webhook, `stripe_events` idempotente, `_stripe_verify`; Wompi CO para eventos; Octo `O.spend/O.credit` con `idem` | `routers/stripe_payments.py`, `bruno_orders.py`, `octo.py` |
| Octo (Oro/Plata/Bronce) | saldos, ledger, gasto idempotente, reembolso | `routers/octo.py` — **no se toca** |
| MALL | tiendas, productos, pedidos, carrito, PIUP, cupones de vendedor (`money.py /coupons`, ruta `/cupon/:id`) | `routers/mall*.py`, `store.py`, `money.py` |
| Rutas públicas + QR | `/c/:cardId`, `/@handle`, `/u/:username`, `/cards/:id/qr` (QRCodePage), `/t/:token` (transfer), `/n/:nfcId` | `App.js`, `pages/QRCodePage.jsx`, `ViewCardPage.jsx` |
| Permisos/roles | admin/superadmin, asesor, operador/produccion (planes), cash_collector; `get_current_user(_optional)` | `utils/security.py`, `bruno_packages.py`, `bruno_plans_ops.py` |
| Avisos | notificación interna `_notify_user`, push, correo Resend (`RESEND_API_KEY`) — **SMS solo verificación/recuperación** | `routers/notifications.py`, `bruno_service.py` |
| Idiomas | `__t("texto es")` + `src/i18n/en.json`; script `memory/patches/i18n_translate.py` para faltantes | `contexts/LanguageContext.js` |
| Capacitor | proyectos `android/`, `ios/`, `capacitor.config.json` | `frontend/` |
| Reducción de movimiento | 3 bloques `prefers-reduced-motion` en CSS; loader encadenado (una entrada por pantalla); hojas con arrastre global | `index.css`, `SheetDragGestures.jsx` |

## B. Se EXTIENDE
- **Catálogo/precios**: no existe US$3.99 en código. El precio de Evento vive en ajustes admin (`commerce_settings.smart_cards.activation`: Preview = US$9.99 / COP 39.900, pagos desactivados; producción puede tener otro valor). Fase 1: tarifario por tipo en servidor (US$5 / COP 20.000 Evento; Octo Oro equivalente), migración del documento de ajustes conservando historial, grandfathering de cards ya publicadas de tipos que pasan a ser de pago (oferta_trabajo, busqueda_personal, solicitud_servicio).
- **Evento/Invitación**: se integran al catálogo «Crear tarjeta» como tipos (reutilizando `events`/`event_invitations`); subtarjetas se montan sobre ese registro.
- **Empresa**: reutiliza tipo `empresarial`; **Negocio** su config comercial (sin US$5).
- **Pedidos admin**: nuevo flow `card_activation` en `service_requests` para que cada US$5 aparezca en `/admin/pedidos`.
- **Conexiones entre tarjetas** (`/smart/cards/{id}/connections`) → base para referencias de Antesala.
- **Cupones de vendedor** (`money.py`) → base de subtarjeta Cupón (canje con operador).
- **Álbum de evento** → ya cubre subida/autor/retirar; falta aprobación previa, PIN y descarga en lote.
- **Operadores** (`bruno_plans_ops`) → patrón para afiliaciones/permisos por acción.
- **PresetPicker/PremiumBackground** → plantillas base por tipo nuevo y animaciones más marcadas (Fase 6).

## C. FALTA (se crea)
1. Tarifario por tipo + checkout unificado US$5 (Stripe/Octo) + activación idempotente + derecho de publicación por tarjeta (`card_entitlements`).
2. Motor de subtarjetas (`subcards`: tipo, instancia, estado, condiciones, sede, destinatarios, resultados; transacciones/bloqueos para cupos y canjes; auditoría @usuario+fecha).
3. 80 flujos de Sección 3 (Negocio/Empresa/Evento/Invitación/Oferta/Búsqueda/Servicio) — reutilizando MALL, eventos, chat, cupones, reservas nuevas.
4. Antesala (tipo nuevo, referencias validadas sin ciclos, 10 subtarjetas, enlace + QR).
5. Afiliaciones/credenciales/permisos (`affiliations`, `credentials`, verificación QR, 9 permisos validados por acción/sede/vigencia).
6. Sección central «Plantillas» (ruta nueva) + plantillas base por tipo + premium más marcadas con versión estática automática.
7. Interruptores: `FEATURE_SUBCARDS`, `FEATURE_ANTESALA`, `FEATURE_AFFILIATIONS` (env; Preview=on, prod default=off) expuestos en `/api/features`.
