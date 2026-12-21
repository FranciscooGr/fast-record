# Spec delta — PWA con login de Google

## Requisitos

### PWA
- La app expone un manifest válido (nombre, íconos, `display: standalone`, `start_url`) y
  registra un service worker; es instalable en Chrome/Android y iOS (Agregar a inicio).
- El service worker solo cachea el shell estático; las llamadas a `/api/*` no se cachean.

### Autenticación
- `POST /api/v1/auth/google` recibe `{ "id_token": string }`.
  - Valida firma, expiración, `iss` de Google y `aud == GOOGLE_CLIENT_ID`; exige `email_verified`.
  - Token inválido → 401 sin detalle del motivo. Rate limited.
  - Busca usuario por `google_sub`; si no existe lo crea con `email`, `nombre`/`apellido`
    del token (defaults si faltan), `moneda_principal = ARS`, sin `telefono`.
  - Responde `{ access_token, token_type: "bearer", usuario: { nombre, apellido, email, moneda_principal } }`.
    No expone `id` interno ni `google_sub`.
- El JWT propio lleva `sub` = id del usuario y `exp` (~10 años, sesión "para siempre", sin
  refresh token); firmado con `SECRET_KEY`. Riesgo aceptado: un token robado sigue válido
  hasta rotar `SECRET_KEY`.
- `google_sub` y `email` son únicos. `telefono` deja de ser obligatorio (usuarios Google no lo tienen);
  sigue único cuando existe. Los usuarios de WhatsApp existentes no se modifican.
- Ni tokens de Google ni JWT se escriben en logs.

### Endpoints autenticados
Todos requieren `Authorization: Bearer <jwt>`; sin token o inválido → 401. El usuario se
deriva solo del JWT; ningún endpoint acepta `public_id` ni id de usuario por parámetro.
- `GET /api/v1/dashboard/summary?start_date&end_date` — misma respuesta que hoy.
- `GET /api/v1/users/me/reports` (reemplaza `/users/{public_id}/reports`) — misma respuesta que hoy.
- `PUT /api/v1/movimientos/{id}`, `DELETE /api/v1/movimientos/{id}`, `DELETE /api/v1/movimientos/reset`
  — mismo comportamiento; movimiento ajeno o inexistente → 404 (IDOR-safe).
- WebSocket del dashboard `/api/v1/dashboard/ws?token=<jwt>` (JWT por query param, decidido);
  sin token o inválido → cierre 4401.
- `POST /api/v1/movimientos` recibe `{ "texto": string }` (1–500 chars):
  - Pasa el texto por `analyze_hybrid_message`; si resulta INGRESO/EGRESO con monto > 0,
    crea el movimiento para el usuario del JWT y responde 201 con el movimiento creado.
  - Si no se puede interpretar o es otra intención (CANCELAR, consulta de saldo) → 422 con
    mensaje legible; no crea nada. Esas intenciones se agregarán más adelante (decidido).
  - Dispara la notificación `update_dashboard` como hoy.
- El saldo sigue calculándose siempre por agregación; no se persiste.
- Fuera de alcance (decidido): `GET /usuarios/{telefono}` queda igual; la columna `public_id`
  se conserva sin uso web (no se dropea).

### Frontend
- Sin sesión, la app muestra la pantalla de login con el botón de Google.
- Tras login, guarda el JWT y navega al dashboard (`/`), y reportes (`/reports`).
- Con JWT expirado/401, limpia la sesión y vuelve al login. Hay opción de cerrar sesión.
- El dashboard incluye un input de texto para cargar movimientos; tras éxito el dashboard
  se refresca y el input se limpia; en error muestra el mensaje del backend.
- Las rutas `/d/:publicId` dejan de existir (redirigen al login/dashboard).

## Criterios de aceptación
- [ ] Lighthouse/Chrome reconoce la app como instalable (manifest + SW registrados).
- [ ] `POST /auth/google` con id_token válido de nuestro client ID devuelve JWT; con otro `aud`, expirado o firma inválida → 401.
- [ ] Primer login crea un usuario con `google_sub` y `email` y sin `telefono`; el segundo login devuelve el mismo usuario.
- [ ] La migración aplica y revierte; usuarios existentes quedan intactos.
- [ ] Dashboard, informes, PUT/DELETE/reset de movimientos devuelven 401 sin token y solo datos del usuario del JWT con token.
- [ ] Usuario A no puede editar/borrar un movimiento de B (404).
- [ ] Los endpoints ya no aceptan `public_id`; `/dashboard/ws/{public_id}` ya no conecta.
- [ ] `POST /movimientos {"texto":"café 2000"}` crea un EGRESO de 2000 para el usuario autenticado y el dashboard se actualiza.
- [ ] `POST /movimientos` con texto no interpretable → 422 y no crea movimiento.
- [ ] Ningún log contiene id_token ni JWT.
- [ ] El bot de WhatsApp sigue funcionando sin cambios (tests existentes pasan).
- [ ] Login Google con un email ya registrado bajo otra cuenta (otro `google_sub`) → 409 "El email ya está asociado a otra cuenta"; no se vinculan cuentas.
