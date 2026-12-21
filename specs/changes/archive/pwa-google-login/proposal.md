# PWA con login de Google

## Problema
Hoy la web app es un dashboard de solo lectura/edición al que se accede por link
(`/d/:publicId`). Todos los endpoints web (`/dashboard/summary`, `/dashboard/ws/{public_id}`,
`/users/{public_id}/reports`, `/movimientos/*?public_id=`) resuelven al usuario por
`public_id` sin autenticación: quien tenga el link ve y modifica la cuenta. La carga de
movimientos solo es posible por WhatsApp. `deps.get_current_user` y `core/security.py`
(JWT HS256) existen pero no se usan, y no hay endpoint de login.

## Alcance
1. PWA instalable: manifest + service worker (vite-plugin-pwa; dependencia nueva = gate manual).
2. Login con Google: el frontend obtiene un `id_token` con Google Identity Services y lo
   envía a `POST /api/v1/auth/google`; el backend lo valida con `google-auth` (aprobada),
   exige `aud` = nuestro client ID, busca o crea el usuario por `google_sub` y devuelve un
   JWT propio. Client ID por env (`GOOGLE_CLIENT_ID` backend, `VITE_GOOGLE_CLIENT_ID` frontend).
3. Carga de movimientos por texto libre desde la PWA ("café 2000"), usando el parser
   existente (`nlp_service.analyze_hybrid_message`) y guardando para el usuario autenticado.
4. Dashboard, informes y movimientos pasan a identificar al usuario por JWT.
5. Migración: columnas nuevas en `users` (`email`, `google_sub`, únicas) y `telefono`
   (hoy `NOT NULL UNIQUE`) pasa a nullable; `apellido` nullable o con default.
6. Se abandona el acceso web por `public_id` (rutas `/d/:publicId` y parámetros `public_id`).

## No-objetivos
- Grabación de voz, Telegram, cambios en el bot de WhatsApp, sync offline.
- Vincular usuarios existentes de WhatsApp con cuentas Google (no hay migración de cuentas).
- Refresh tokens / logout server-side.
- Intenciones distintas de INGRESO/EGRESO desde la PWA (cancelar, consultas de saldo).
- Cambios en `GET /usuarios/{telefono}` (legacy) y drop de la columna `public_id`.

## Decisiones (preguntas abiertas resueltas)
1. Sesión: JWT propio con `exp` muy largo (~10 años), en `localStorage`, sin refresh token.
   Riesgo aceptado: un token robado sigue válido hasta rotar `SECRET_KEY`.
2. WebSocket: autenticado con el JWT por query param (`?token=`). Aceptado.
3. Texto libre en la PWA: solo registra INGRESO/EGRESO; CANCELAR, consultas de saldo y
   textos no interpretables → 422 con mensaje claro. Se agregarán más adelante.
4. `GET /usuarios/{telefono}` (legacy): queda como está, fuera de alcance.
5. `public_id`: la columna se conserva sin uso web; no se dropea.

## Áreas afectadas
- backend: `api/v1/deps.py`, `core/security.py`, `core/config.py`, nuevo `endpoints/auth.py`,
  `endpoints/dashboard.py`, `endpoints/informes.py`, `endpoints/movimientos.py`,
  `services/usuario_service.py`, `services/movimiento_service.py`, `models/user.py`, migración Alembic
- frontend: `App.tsx` (rutas), `pages/Dashboard.tsx`, `pages/DashboardReports.tsx`,
  `hooks/useReportsData.ts`, `components/Navbar.tsx`, nueva página de login, input de carga,
  config Vite/PWA
- dominio: usuarios, movimientos, dashboard, informes, nlp
