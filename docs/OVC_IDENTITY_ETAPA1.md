# OVC · Identidad única — Etapa 1 (BRUNO como proveedor de identidad)

Estado: **Preview únicamente. NO publicado a Live.** Nada de esta etapa toca seeds, Reels, «Mis tarjetas», `/api/ovc/inbound` ni el SSO HIVE existente (solo se añaden claims).

## 1. @usuario global e inmutable
- Reglas (`backend/utils/handles.py`): minúsculas, 3–20, `[a-z0-9_.]`, empieza por letra, sin `..`, no termina en `.`, único sin distinguir mayúsculas (se guarda normalizado), reservados (`bruno, deal, meow, hive, octopus, ovc, admin, support, soporte, oficial, official, root, system, seguridad, security, ayuda, help, team, equipo`), **se elige una sola vez** (`username_set_at`).
- Índice único `uniq_username` (parcial) en `users.username`.
- API: `GET /api/auth/username/check?u=` · `GET /api/auth/username/suggest?name=` · `POST /api/auth/username/claim` (una vez; desactiva login por correo).
- Registro nuevo: `POST /api/auth/register` exige `username` (409 si ocupado/reservado, 400 si inválido).
- Cuentas existentes sin @: tras iniciar sesión (correo/Google) la app fuerza `/choose-username` (no saltable; `RequireUsername` en `App.js`). Tras elegir, `email_login_disabled=true`.
- Perfil público: `/@usuario` y `/u/usuario` → perfil. El @ aparece en perfil, tarjetas y chat (campo `username` del usuario).

## 2. Inicio de sesión (`POST /api/auth/login`)
- Body: `{ identifier, password, ... }` — `identifier` = `@usuario`, `usuario`, teléfono E.164 **verificado**, o correo (solo si la cuenta aún no tiene @). Compatibilidad: `email` sigue aceptado como alias de `identifier`.
- Error genérico siempre: `401 "Usuario o contraseña incorrectos"` (sin revelar existencia). Bloqueo progresivo `429` por identificador+IP: 5 fallos → 1 min → 5 → 15 → 60 (`utils/security.py`).
- Google: sin cambios; si la cuenta no tiene @ cae en `/choose-username` y después continúa al `next` (incluido `/sso/authorize?...`).
- Auditoría: colección `login_audit` (método, éxito, motivo, IP, UA, hash del identificador). Usuario: `GET /api/auth/login-history`. Admin: `GET /api/auth/admin/login-audit`.

## 3. Teléfono verificado (Twilio, cuenta del propietario)
- `GET/POST/DELETE /api/auth/phone`, `POST /api/auth/phone/start` (OTP 6 dígitos, 10 min, 5 intentos, hash en `phone_otps`), `POST /api/auth/phone/verify`. Índice único `uniq_verified_phone` (un teléfono verificado = una cuenta).
- Env (Secrets, nunca chat): `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` (o `TWILIO_MESSAGING_SERVICE_SID`).
- Si Twilio no está configurado o falla (trial caducado), la API responde `delivery:"unsent"` con el motivo real; el código queda en `phone_otps` y el admin puede revelarlo (`GET /api/auth/admin/otp/pending`, `POST /api/auth/admin/otp/{id}/reveal`) para verificación asistida. **No se simula envío.**

## 4. Recuperación
- `POST /api/auth/recovery/start { identifier, channel: email|sms }` — respuesta genérica; SMS solo con teléfono verificado (si no, `channel:"email_only"` y se envía correo). `POST /api/auth/recovery/verify-sms { identifier, code, new_password }` → cambia contraseña y revoca todas las sesiones.
- El flujo por correo existente (`/forgot-password`, `/reset-password?token=`) se mantiene.

## 5. OIDC / SSO (sin romper HIVE)
- Claims en ID token y `/api/sso/userinfo`: `sub, name, picture, username, email, email_verified, phone_number (solo verificado), phone_number_verified` según scopes `profile|handle|email|phone`.
- Nuevo scope `phone`. Discovery actualizado.
- Clientes registrados (`sso_clients`): `hive` (activo, intacto), `deal` y `meow` (**inactivos**, sin redirect URIs: no se inventan). Admin: `GET /api/sso/admin/clients`, `PATCH /api/sso/admin/clients/{id}` (redirect_uris exactas, scopes, active) y UI en Ajustes → Equipo BRUNO.
- Validación directa de credenciales para clientes **confidenciales, de primera parte y activos**: `POST /api/sso/credentials` (form: `client_id, client_secret, identifier, password, scope`), secreto en `SSO_{ID}_CLIENT_SECRET`; `identifier` = @usuario o teléfono verificado. Devuelve los mismos tokens que OIDC; mismo bloqueo progresivo y auditoría (`method: "client_credentials:<client_id>"`). Rechaza clientes públicos/inactivos. HIVE no lo usa (Authorization Code + PKCE).

## 6. Sesiones y protección
- `GET /api/auth/sessions` (familias de refresh por dispositivo, actual marcada) · `DELETE /api/auth/sessions/{family_id}` (revoca y cierra sesiones SSO derivadas). UI: Ajustes → Dispositivos y sesiones.
- Cookies: refresh en cookie `HttpOnly; Secure; SameSite=Lax` (ya existente) + comprobación de `Origin` en mutaciones autenticadas por cookie (`utils/security.py::_origin_ok`).

## 7. Botón oficial «Iniciar sesión con BRUNO»
`frontend/src/components/brand/BrunoLoginButton.jsx` (React) y CSS embebible `BRUNO_LOGIN_BUTTON_CSS` (burbuja ultra transparente, pill, blur 18px, texto `#2B2B2B`, variante oscura). Vista previa en Ajustes → Equipo BRUNO.

## 8. Datos que DEAL debe entregar para la Etapa 2 (no se activa nada sin esto)
1. Redirect URI exacta de callback (Live y Preview) y `post_logout_redirect_uri`.
2. Tipo de cliente: confidencial (servidor) → se crea `SSO_DEAL_CLIENT_SECRET` en Secrets; público (SPA/móvil) → solo Authorization Code + PKCE, **sin** validación directa de credenciales.
3. Scopes necesarios (`openid profile email phone handle offline_access`).
4. URL de backchannel logout (opcional) y URL de webhook de eventos (opcional).
5. Logo (URL https) y nombre visible para la pantalla de consentimiento.
6. Si usará `POST /api/sso/credentials` (solo confidencial): IP(s) de salida para lista blanca y volumen estimado (rate limit).
Mismos datos para MEOW.

## 9. Pruebas (Preview)
`backend/tests/test_identity_etapa1.py` (ejecutar en proceso propio: `pytest tests/test_identity_etapa1.py`) + `tests/test_sso_hive_whitelist.py`. Resultado y evidencias en el informe de la sesión.
