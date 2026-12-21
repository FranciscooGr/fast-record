# Tasks — PWA con login de Google

Leyenda: **[GATE]** = requiere acción manual del usuario.

## Backend
- [x] 1. **[GATE]** Agregar `google-auth` a `backend/requirements.txt` e instalar (`pip install -r requirements.txt`).
- [x] 2. `core/config.py`: `GOOGLE_CLIENT_ID`; `ACCESS_TOKEN_EXPIRE_MINUTES` default 10 años. Agregar `GOOGLE_CLIENT_ID=` a `.env.example`. **[GATE]** cargar el valor real en `.env`/entorno de deploy. _(código listo; pendiente: valor real de GOOGLE_CLIENT_ID en `.env` y en deploy)_
- [x] 3. `models/user.py`: `email`, `google_sub` (nullable, unique, index); `telefono` y `apellido` nullable; `__repr__` solo con `id`.
- [x] 4. **[GATE]** `cd backend && alembic revision --autogenerate -m "users google auth"`; revisar unique/índices, `alter_column` y `downgrade` (nota sobre usuarios Google).
- [x] 5. **[GATE]** `alembic upgrade head`.
- [x] 6. `core/google_auth.py`: `verify_google_id_token` (aud, iss, email_verified; en threadpool; sin loguear tokens).
- [x] 7. `services/usuario_service.py`: `get_or_create_usuario_google` (busca por `google_sub`; crea con defaults; sin teléfono).
- [x] 8. `schemas/auth.py` + `api/v1/endpoints/auth.py` (`POST /auth/google`, rate limit, 401 genérico) + registrar en `router.py`.
- [x] 9. `api/v1/deps.py`: `get_current_user -> User` (Bearer) y helper de WS por token.
- [x] 10. `dashboard.py`: `summary` con `get_current_user`; WS en `/ws?token=` con cierre 4401; borrar resolución por `public_id`.
- [x] 11. `informes.py`: ruta `/users/me/reports` con `get_current_user`.
- [x] 12. `movimientos.py`: PUT/DELETE/reset con `get_current_user`, sin `public_id`.
- [x] 13. `services/movimiento_service.py`: `crear_movimiento_desde_texto` + `MovimientoNoInterpretable`; `schemas/movimientos.py`; `POST /movimientos` (201 / 422, rate limit).
- [x] 14. Revisar logs: ningún log con id_token, JWT ni URL del WS con query.

## Frontend
- [x] 15. **[GATE]** `cd frontend && npm i -D vite-plugin-pwa`.
- [x] 16. Íconos PWA en `public/`, `index.html` (script GIS, theme-color, apple-touch-icon), `vite.config.ts` con `VitePWA` (manifest standalone, `/api` excluido de cache).
- [x] 17. `.env.example` con `VITE_GOOGLE_CLIENT_ID`. **[GATE]** cargar valor real en `.env` local y en Vercel; agregar el origen de la app a "Authorized JavaScript origins" del client en Google Cloud Console. _(código listo; pendiente: valor real en `frontend/.env` y Vercel + origins en Google Cloud Console)_
- [x] 18. `lib/auth.ts`, `lib/api.ts` (`apiFetch`, `swrFetcher`, logout en 401), `types/google.d.ts`.
- [x] 19. `components/GoogleSignInButton.tsx` + reescribir `pages/Login.tsx` (POST `/auth/google`, guardar sesión, navegar a `/`).
- [x] 20. `components/RequireAuth.tsx` + rutas en `App.tsx` (`/`, `/reports`, `/login`; `/d/*` → `/`).
- [x] 21. `pages/Dashboard.tsx`: `apiFetch` para summary/reset, WS con `?token=` y 4401 → logout.
- [x] 22. `components/QuickEntryInput.tsx` y montarlo en Dashboard (refresca y limpia en éxito; muestra `detail` en error).
- [x] 23. `hooks/useReportsData.ts` y `pages/DashboardReports.tsx` a `/users/me/reports` sin `publicId`.
- [x] 24. `components/Navbar.tsx`: links `/` y `/reports`, botón cerrar sesión.
- [ ] 25. `npm run build` sin errores de tipos. _(no ejecutado por indicación; `npx tsc -b` y `npm run lint` pasan)_
