# Contrato BRUNO → HIVE: aterrizar en la conversación exacta tras el SSO

**Para el equipo de HIVE (hivemsn.com).** BRUNO ya envía estos campos desde el 2026-12-07; hoy HIVE los ignora y aterriza en su bandeja. Cuando HIVE los honre, los accesos de BRUNO abrirán el hilo exacto sin ningún cambio en BRUNO.

## 1. Petición que hace BRUNO (ya en producción cuando el dueño publique)

```http
POST https://hivemsn.com/api/auth/bruno/start
Content-Type: application/json

{ "mode": "redirect", "return_to": "/", "open_handle": "@usuario" }
```

- `return_to` (opcional): ruta RELATIVA dentro de HIVE a la que navegar tras el callback. Validar: debe empezar por `/` y no por `//`; si no cumple, usar `/`.
- `open_handle` (opcional): `@usuario` de BRUNO cuyo hilo debe quedar abierto al aterrizar. Validar con `^@?[a-z0-9_.]{3,30}$`.

## 2. Qué debe hacer HIVE

1. **Backend `/api/auth/bruno/start`**: guardar `return_to` y `open_handle` junto al `state` (donde ya guarda `mode` y el PKCE verifier).
2. **Backend `/api/auth/bruno/callback`**: en la respuesta de éxito devolver también `return_to` y `open_handle` del registro del `state`.
3. **Frontend `/auth/callback`** (modo `redirect`): antes de navegar
   ```js
   if (data.open_handle) localStorage.setItem("hive_open_handle", data.open_handle);   // la bandeja ya lo lee y abre ese hilo
   navigate(data.return_to || "/", { replace: true });
   ```
   La bandeja de HIVE ya consume `localStorage.hive_open_handle` (busca el hilo 1:1 por handle y, si no existe, abre uno nuevo), así que no hace falta tocar la bandeja.

## 3. Qué hace BRUNO con cada acceso

| Acceso en BRUNO | `return_to` | `open_handle` |
|---|---|---|
| Barra principal, Mi perfil, lista de chats | `/` | — |
| Botón HIVE del encabezado de una conversación 1:1 | `/` | `@contacto` |
| «Escribir en HIVE» en el perfil de otro usuario | `/` | `@ese_usuario` |

## 4. Cómo probarlo

1. Con sesión en brunocard.com, abrir el perfil de otro usuario → botón HIVE («Escribir en HIVE»).
2. HIVE debe abrir ya logueado con el usuario de BRUNO y con el hilo de `@ese_usuario` seleccionado.
3. Repetir desde el encabezado de una conversación: mismo resultado con `@contacto`.
