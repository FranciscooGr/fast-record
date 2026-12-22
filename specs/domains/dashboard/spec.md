# Dashboard, informes y PWA — spec vigente

## API
- `GET /api/v1/dashboard/summary?start_date&end_date` — requiere JWT; solo datos del usuario.
- `GET /api/v1/users/me/reports` — requiere JWT; solo datos del usuario.
- WebSocket `/api/v1/dashboard/ws?token=<jwt>`; sin token o inválido → cierre 4401.
  Riesgo aceptado: el token puede quedar en access logs.

## Frontend (PWA)
- Manifest + service worker: instalable; el SW cachea solo el shell, nunca `/api/*`.
- En celular, si no está instalada, Inicio ofrece agregarla a la pantalla de inicio
  (instalador nativo, o pasos manuales en iOS). Al cerrarlo no vuelve a aparecer solo en
  ese dispositivo; queda "Instalar app" en el menú de perfil.
- Sin sesión muestra el login con botón de Google; tras login guarda el JWT
  (`localStorage`) y navega a `/` (dashboard) y `/reports`.
- Ante 401 limpia la sesión y vuelve al login. Hay botón de cerrar sesión.
- El dashboard incluye un input de texto para cargar movimientos; tras éxito refresca y
  limpia el input; en error muestra el mensaje del backend.
- Las rutas `/d/:publicId` ya no existen (redirigen).
