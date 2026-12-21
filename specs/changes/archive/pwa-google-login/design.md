# Design — PWA con login de Google

## Ubicación (archivos a crear/modificar)

### Backend (`backend/app/`)
| Archivo | Cambio |
| --- | --- |
| `core/config.py` | `GOOGLE_CLIENT_ID: str = ""`; `ACCESS_TOKEN_EXPIRE_MINUTES` default = 10 años (`5_256_000`) |
| `core/security.py` | sin cambios de firma; `create_access_token({"sub": str(user.id)})` usa el default largo |
| `core/google_auth.py` (nuevo) | `verify_google_id_token(token) -> dict` con `google.oauth2.id_token.verify_oauth2_token(token, Request(), GOOGLE_CLIENT_ID)`; valida `iss` ∈ {`accounts.google.com`, `https://accounts.google.com`} y `email_verified`; cualquier error → `ValueError` (sin loguear el token). La llamada es bloqueante: envolver en `run_in_threadpool` |
| `api/v1/deps.py` | `oauth2_scheme = HTTPBearer(auto_error=True)` (o `OAuth2PasswordBearer(tokenUrl="/api/v1/auth/google")`); nuevo `get_current_user(token, db) -> User`: `verify_token` → `int(sub)` → `db.get(User, id)`; inexistente → 401. Nuevo helper `get_user_from_ws_token(token) -> User | None` para el WS |
| `schemas/auth.py` (nuevo) | `GoogleLoginRequest{id_token: str (max 4096)}`, `UsuarioPublico{nombre, apellido, email, moneda_principal}`, `TokenResponse{access_token, token_type="bearer", usuario}` |
| `schemas/movimientos.py` (nuevo) | `MovimientoCreateRequest{texto: str 1–500, strip}`, `MovimientoOut{id, tipo, monto, categoria, nota, fecha}` |
| `api/v1/endpoints/auth.py` (nuevo) | `POST /auth/google`, `@limiter.limit("10/minute")` |
| `api/v1/router.py` | registrar `auth_router` |
| `services/usuario_service.py` | `get_or_create_usuario_google(sub, email, nombre, apellido, db) -> User`. `get_or_create_usuario` (WhatsApp) sin cambios |
| `services/movimiento_service.py` | `crear_movimiento_desde_texto(usuario_id, texto, db) -> Movement` que llama a `analyze_hybrid_message` y lanza `MovimientoNoInterpretable` (excepción de dominio) si `tipo ∉ {INGRESO, EGRESO}` o `monto <= 0`; si no, delega en `crear_movimiento` (ya hace broadcast) |
| `api/v1/endpoints/dashboard.py` | `summary`: quitar `public_id`, usar `user: User = Depends(get_current_user)`; borrar `_resolve_user_by_public_id`. WS: ruta `/ws?token=<jwt>` |
| `api/v1/endpoints/informes.py` | ruta `/{public_id}/reports` → `/me/reports` con `get_current_user`; borrar `_resolve_user` |
| `api/v1/endpoints/movimientos.py` | quitar `public_id` y `_resolve_user` en PUT/DELETE/reset; agregar `POST ""` (201). Ojo orden: `/reset` sigue declarado antes de `/{movement_id}` |
| `models/user.py` | columnas nuevas + `telefono`/`apellido` nullable (ver migración) |
| `requirements.txt` | `google-auth>=2.x` (**gate manual**) |

### Frontend (`frontend/src/`)
| Archivo | Cambio |
| --- | --- |
| `index.html` | `<script src="https://accounts.google.com/gsi/client" async defer>`; meta `theme-color`, `apple-touch-icon` |
| `public/` | íconos PWA 192/512 (+ maskable) y `apple-touch-icon.png` |
| `vite.config.ts` | `VitePWA({ registerType: 'autoUpdate', manifest: {...}, workbox: { navigateFallbackDenylist: [/^\/api/], runtimeCaching: [] } })` (**gate manual** dep) |
| `lib/auth.ts` (nuevo) | `getToken/setToken/clearToken` (localStorage key `fr_token`), `getUsuario/setUsuario` |
| `lib/api.ts` (nuevo) | `API_URL`, `apiFetch(path, init)` que agrega `Authorization: Bearer`, y ante 401 hace `clearToken()` + `window.location.assign('/login')`; `ApiError` con `detail` del backend; `swrFetcher` |
| `types/google.d.ts` (nuevo) | tipos mínimos de `window.google.accounts.id` |
| `components/RequireAuth.tsx` (nuevo) | sin token → `<Navigate to="/login" />` |
| `components/GoogleSignInButton.tsx` (nuevo) | `google.accounts.id.initialize({ client_id: VITE_GOOGLE_CLIENT_ID, callback })` + `renderButton`; espera a que cargue el script |
| `components/QuickEntryInput.tsx` (nuevo) | input + submit → `POST /movimientos {texto}`; éxito: limpia y llama `onCreated()`; error: muestra `detail` |
| `pages/Login.tsx` | reemplazar instrucciones de WhatsApp por botón Google; con token ya guardado → `/` |
| `App.tsx` | `/login`, `/` (Dashboard) y `/reports` dentro de `RequireAuth`; `/d/*` y `*` → `<Navigate to="/" />` |
| `pages/Dashboard.tsx` | sin `useParams`; fetch con `apiFetch('/api/v1/dashboard/summary?...')`; reset con `apiFetch` sin `public_id`; WS `${WS_URL}/api/v1/dashboard/ws?token=...`, cierre 4401 → logout; montar `QuickEntryInput` con `onCreated={fetchDashboard}` |
| `pages/DashboardReports.tsx` | `useReportsData({startDate, endDate})` sin `publicId` |
| `hooks/useReportsData.ts` | key `/api/v1/users/me/reports?...`, fetcher = `swrFetcher` autenticado |
| `components/Navbar.tsx` | links a `/` y `/reports` (sin `useParams`); botón "Cerrar sesión" → `clearToken()` + `/login` |
| `.env.example` | `VITE_GOOGLE_CLIENT_ID=` |

## Contratos API (prefijo `/api/v1`)

| Método | Ruta | Auth | Request | Response |
| --- | --- | --- | --- | --- |
| POST | `/auth/google` | no (10/min) | `{id_token}` | 200 `{access_token, token_type:"bearer", usuario:{nombre, apellido, email, moneda_principal}}`; 401 `{"detail":"Credenciales inválidas"}` |
| GET | `/dashboard/summary?start_date&end_date` | Bearer | — | igual que hoy |
| WS | `/dashboard/ws?token=<jwt>` | query | — | sin token/inválido/usuario inexistente → `close(4401)` antes de `accept` |
| GET | `/users/me/reports?start_date&end_date` | Bearer | — | `InformesResponse` (igual que hoy) |
| POST | `/movimientos` | Bearer (30/min) | `{texto}` 1–500 | 201 `{message, movimiento: MovimientoOut}`; 422 `{"detail":"No pude interpretar el movimiento. Probá con algo como 'café 2000' o 'cobré 5000 sueldo'."}` (también para CANCELAR/consultas: `"Desde la app por ahora solo se pueden registrar ingresos y gastos."`) |
| PUT | `/movimientos/{id}` | Bearer | igual que hoy | igual; ajeno/inexistente → 404 |
| DELETE | `/movimientos/{id}` | Bearer | — | igual; ajeno/inexistente → 404 |
| DELETE | `/movimientos/reset` | Bearer | — | igual |

- Sin token o JWT inválido en endpoints HTTP → 401 (`WWW-Authenticate: Bearer`).
- `/usuarios/{telefono}` (legacy) no se toca.

## Modelo de datos / migración

`users`:
| Columna | Antes | Después |
| --- | --- | --- |
| `email` | — | `String(255)`, nullable, `unique`, index |
| `google_sub` | — | `String(255)`, nullable, `unique`, index |
| `telefono` | `NOT NULL UNIQUE` | nullable, sigue `UNIQUE` (Postgres admite múltiples NULL) |
| `apellido` | `NOT NULL` | nullable (Google puede no traer `family_name`; se guarda `""` si falta) |
| `public_id` | — | sin cambios (queda sin uso en web; el bot sigue generándolo) |

- Columnas nuevas nullable: no hace falta backfill; usuarios WhatsApp quedan intactos.
- `__repr__` no debe exponer email/telefono completo (usar solo `id`).
- Flujo: editar `models/user.py` → **gate** `alembic revision --autogenerate -m "users google auth"` → revisar que incluya los dos unique constraints/índices y los `alter_column nullable` (y el `downgrade` revirtiendo: el downgrade de `telefono NOT NULL` falla si existen usuarios Google; documentarlo en el docstring de la migración — revertir requiere borrar antes esos usuarios) → **gate** `alembic upgrade head`.
- Sin columnas de saldo.

## Frontend
- Sesión: JWT + `usuario` en `localStorage`. `RequireAuth` decide por presencia del token; la validez la resuelve el backend (401 → logout global en `apiFetch`).
- Dashboard sigue con su fetch manual (no se migra a SWR en este change, para acotar); reportes sigue con SWR.
- GIS por `<script>`, sin dependencia npm. One Tap opcional, no requerido.
- Service worker: solo precache del shell (build de Vite). `/api/*` excluido del navigate fallback y sin runtime caching. El WS no pasa por el SW.
- Mobile first: `QuickEntryInput` arriba del dashboard, `inputMode="text"`, `enterKeyHint="send"`, botón deshabilitado mientras envía.

## Decisiones y alternativas descartadas
1. **Sesión "para siempre"** (decidido por el usuario): JWT HS256 con `exp` ≈ 10 años, en `localStorage`, sin refresh token ni revocación. **Riesgo aceptado**: un token robado (XSS, dispositivo compartido) queda válido hasta que se rote `SECRET_KEY` (que invalida a todos). Mitigación: sin `dangerouslySetInnerHTML`, CSP posible a futuro. Descartado: cookie httpOnly + refresh (más complejo; queda para después).
2. **WS con JWT por query param** (aceptado): los navegadores no permiten headers en `WebSocket`. Riesgo: el token puede quedar en logs de acceso del proxy/uvicorn; no loguear la URL del WS en la app. Descartado: subprotocol header / ticket de un solo uso.
3. **Carga por texto solo INGRESO/EGRESO**: `CANCELAR`, consultas de saldo y `DESCONOCIDO` → 422 con mensaje claro, sin efectos. Se agregarán más intenciones después.
4. **`GET /usuarios/{telefono}` legacy**: fuera de alcance, queda igual.
5. **`public_id`**: la columna se conserva sin uso web; no se dropea. Consecuencia: el bot de WhatsApp sigue enviando links `/d/{public_id}` que ahora redirigen a login (no-objetivo tocar el bot; sus usuarios no tienen cuenta Google vinculada).
6. Validación de `id_token` con `google-auth` (no a mano con `python-jose` + JWKS): maneja caché de certificados y `iss`/`aud`/`exp`.
7. Lógica de interpretación en `movimiento_service`, no en el endpoint (endpoints finos). El endpoint traduce `MovimientoNoInterpretable` → 422.
8. `get_current_user` devuelve `User` (no el payload dict), para que ningún endpoint reciba ids por parámetro.
