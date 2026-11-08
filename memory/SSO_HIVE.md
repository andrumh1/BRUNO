# BRUNO ID — SSO del OVC Universe (OAuth 2.0 Authorization Code + PKCE / OpenID Connect)

**URL base de la API de BRUNO (para HIVE):** `https://brunocard.com/api`
**Issuer OIDC:** `https://brunocard.com/api/sso`
**Preview (pruebas):** `https://premium-launch-13.preview.emergentagent.com/api` (issuer `…/api/sso`)

Todo el SSO vive detrás de la bandera `SSO_ENABLED` (si es `false`, los endpoints `/api/sso/*` responden 404 y nada más cambia).

## Endpoints

| Uso | Método y ruta |
|---|---|
| Descubrimiento OIDC | `GET /api/sso/.well-known/openid-configuration` |
| Claves públicas (JWKS, con `kid`) | `GET /api/sso/.well-known/jwks.json` |
| Autorización (pantalla BRUNO) | `GET https://brunocard.com/sso/authorize?client_id&redirect_uri&state&code_challenge&code_challenge_method=S256&scope&nonce[&prompt=none|consent]` (también `GET /api/sso/authorize` redirige aquí) |
| Intercambio de código / refresh | `POST /api/sso/token` (form: `grant_type=authorization_code|refresh_token`, `client_id`, `code`, `redirect_uri`, `code_verifier`, `refresh_token`) |
| Revocar refresh token | `POST /api/sso/revoke` (form: `token`, `client_id`) |
| Perfil del usuario | `GET /api/sso/userinfo` (Bearer access_token) |
| Comprobación de sesión (cada 60 s / al volver a la pestaña) | `GET /api/sso/session` (Bearer) → `{active, user_id, sid, handle}`; `401` ⇒ cerrar sesión en la app |
| Logout único | `GET /api/sso/logout?client_id&post_logout_redirect_uri&state[&id_token_hint]` |
| @usuario global | `GET /api/sso/handle/check?handle=…` · `POST /api/sso/handle/claim` `{handle}` (Bearer, scope `profile`, solo si aún no tiene) |
| Chat (scope `chat:read`) | `GET /api/sso/chat/conversations` · `GET /api/sso/chat/conversations/{id}/messages?limit&before=<iso>` · `GET /api/sso/chat/presence?user_ids=a,b` |
| Chat (scope `chat:write`) | `POST /api/sso/chat/conversations?participant_id=` · `POST /api/sso/chat/groups` · `POST /api/sso/chat/conversations/{id}/messages` `{content, message_type: text|audio|video_note|image|file|location|card, attachments[], reply_to_id, idempotency_key}` · `POST …/read` · `POST …/typing?is_typing=` · `DELETE …/messages/{mid}` · `POST /api/sso/chat/attachments` (multipart `file`) |
| Bruno IA (scope `ai:read`) | `GET /api/sso/ai/conversations` |
| Ruta inversa (HIVE → BRUNO) | `POST /api/sso/chat/inbound` firmado HMAC (ver abajo) |
| Apps conectadas (usuario BRUNO) | `GET /api/sso/connected-apps` · `DELETE /api/sso/connected-apps/{client_id}` · `POST /api/sso/connected-apps/logout-all` (UI: Configuración › Apps conectadas) |
| Admin | `GET/POST /api/sso/admin/clients` · `PATCH /api/sso/admin/clients/{client_id}` · `POST /api/sso/admin/keys/rotate` · `GET /api/sso/admin/audit` |

Scopes: `openid profile email handle chat:read chat:write ai:read offline_access`.

## Tokens
- `access_token`: JWT **RS256**, 15 min, claims `iss, sub (user_id estable), aud=azp=client_id, scope, sid, jti, iat, exp`, header `kid`. Validar firma con JWKS (`jwks_uri`), `iss` y `aud`.
- `id_token` (si scope `openid`): `sub, handle, preferred_username, name, picture, email, email_verified, locale, nonce, auth_time, sid`.
- `refresh_token`: opaco, **rotativo**, 30 días; la reutilización de uno ya rotado revoca toda la familia y cierra la sesión.
- Código de autorización: un solo uso, **60 s**, ligado a `client_id`, `redirect_uri` y `code_challenge`.

## Flujo HIVE (ejemplo)
1. HIVE genera `code_verifier` (43–128 chars), `code_challenge = BASE64URL(SHA256(verifier))`, `state`, `nonce`.
2. Redirige a `https://brunocard.com/sso/authorize?client_id=hive&redirect_uri=<exacta>&state=…&code_challenge=…&code_challenge_method=S256&scope=openid%20profile%20email%20handle%20chat:read%20chat:write&nonce=…`.
   - Sin sesión BRUNO → login normal → vuelve solo. Con consentimiento previo → entra sin pantalla (SSO silencioso). `prompt=none` devuelve `error=login_required|consent_required` sin UI.
3. BRUNO redirige a `redirect_uri?code=…&state=…` (nunca tokens en la URL). HIVE verifica `state`.
4. `POST /api/sso/token` con `code`, `code_verifier`, `redirect_uri`, `client_id=hive` → tokens.
5. `GET /api/sso/userinfo` → si `handle` es `null`, HIVE pide un @ y lo reserva con `POST /api/sso/handle/claim`.
6. Cada 60 s y al volver a la pestaña: `GET /api/sso/session`. `401` o `active:false` ⇒ HIVE cierra sesión y vuelve a `/sso/authorize` (si cambió la cuenta en BRUNO, entrará con la nueva).
7. Logout: `GET https://brunocard.com/api/sso/logout?client_id=hive&post_logout_redirect_uri=<registrada>`.

## Webhooks (BRUNO → HIVE)
Se activan al definir `SSO_HIVE_WEBHOOK_URL`. Eventos: `message.created, message.updated, message.deleted, message.read, conversation.created, call.incoming (solo señalización), session.logout, consent.revoked`.
Cabeceras: `X-Bruno-Event`, `X-Bruno-Delivery` (id idempotente), `X-Bruno-Signature: t=<unix>,v1=HEX(HMAC_SHA256(secret, "<t>.<body>"))`. Reintentos 1 s, 5 s, 30 s, 2 min, 10 min. Solo se envían eventos de usuarios con consentimiento vigente (`for_user_ids`).
**Ruta inversa:** HIVE firma igual (`X-Bruno-Signature`) y llama a `POST /api/sso/chat/inbound` `{client_id:"hive", user_id, chat_id|participant_id, content, message_type, attachments, idempotency_key}`; el mensaje aparece en tiempo real en el chat de BRUNO.

## Registrar una app cliente nueva
`POST /api/sso/admin/clients` (admin BRUNO): `{client_id, name, redirect_uris:[https exactas], scopes:[...], active, allow_silent, confidential, webhook_url, frontchannel_logout_uri}`. Plantillas ya creadas (inactivas): `deal, meow, octopus, workops, brunolito`; activar con `PATCH /api/sso/admin/clients/{id}` `{active:true, redirect_uris:[…]}`. Las `redirect_uri` son lista blanca **exacta** (sin comodines).

## Variables de entorno (sin valores)
`SSO_ENABLED`, `SSO_JWT_KID`, `SSO_JWT_PRIVATE_KEY_B64` (PEM PKCS8 en base64), `SSO_PUBLIC_BASE` (opcional, p.ej. `https://brunocard.com`), `SSO_HIVE_REDIRECT_URIS` (lista separada por comas), `SSO_HIVE_WEBHOOK_URL`, `SSO_WEBHOOK_SECRET_HIVE`, `SSO_HIVE_CLIENT_SECRET` (solo si el cliente se marca `confidential`). Para otras apps: `SSO_<APP>_REDIRECT_URIS`, `SSO_<APP>_WEBHOOK_URL`, `SSO_WEBHOOK_SECRET_<APP>`.
Rotación: `POST /api/sso/admin/keys/rotate` crea un `kid` nuevo; la clave anterior permanece en JWKS 7 días.

## Seguridad aplicada
PKCE S256 obligatorio · `state` obligatorio · `redirect_uri` exacta · códigos hash + un solo uso + 60 s · refresh rotativo con detección de replay · CSRF en consentimiento (`rid` + `csrf` ligados al usuario, 10 min) · rate limiting por IP en `/sso/*` · `X-Frame-Options: DENY` + `frame-ancestors 'none'` + frame-busting en la pantalla · tokens BRUNO (HS256) rechazados en endpoints SSO y viceversa · auditoría en `sso_audit` · revocación por usuario desde Configuración › Apps conectadas · logout BRUNO cierra las sesiones SSO del dispositivo.
