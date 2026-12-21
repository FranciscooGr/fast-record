# Design — Gastos compartidos en grupos (fase 1)

## Ubicación (archivos a crear/modificar)

Backend (`backend/app/`)
- Crear `models/grupo.py`: `Grupo`, `GrupoMiembro`, `GastoCompartido`, `GastoParticipante`.
- Modificar `models/user.py`: relación `grupos` (lazy por defecto, **no** `selectin`, para no
  cargar grupos en cada `get_current_user`).
- Modificar `db/migrations/env.py`: importar los modelos de `models/grupo.py`.
- Crear `db/migrations/versions/<rev>_grupos_gastos_compartidos.py` (autogenerate + ajustes).
- Crear `schemas/grupos.py`: requests y responses.
- Crear `services/grupo_service.py`: CRUD con ownership + excepciones de dominio.
- Crear `services/liquidacion_service.py`: cálculo puro (sin DB) de partes, balances y
  transferencias.
- Crear `api/v1/endpoints/grupos.py` (`APIRouter(prefix="/grupos", tags=["grupos"])`) y
  registrarlo en `api/v1/router.py`.

Frontend (`frontend/src/`)
- Modificar `components/Navbar.tsx`: 3 ítems (Inicio, Grupos, Reportes).
- Modificar `App.tsx`: rutas `/grupos` y `/grupos/:id` con `RequireAuth`.
- Crear `hooks/useGrupos.ts`: tipos + `useGrupos()`, `useGrupo(id)` y funciones de mutación.
- Crear `pages/Grupos.tsx` (listado) y `pages/GrupoDetalle.tsx` (detalle).
- Crear `components/grupos/`: `NuevoGrupoForm.tsx`, `GrupoAjustes.tsx`, `MiembroForm.tsx`,
  `GastoForm.tsx`, `LiquidacionCard.tsx`, `MiembroDesglose.tsx`,
  `ParticipacionChecklist.tsx`, `ConfirmDialog.tsx`.
- Crear `lib/money.ts`: `formatMoney(monto, moneda)` con `Intl.NumberFormat('es-AR', { style: 'currency', currency })`.

## Contratos API

Todos bajo `/api/v1/grupos`, con `Depends(get_current_user)`. Mutaciones con
`@limiter.limit("30/minute")` (y `request: Request` en la firma). 404 uniforme:
`"Grupo no encontrado."` / `"Miembro no encontrado."` / `"Gasto no encontrado."`.

| Método | Ruta | Body | OK | Errores |
| --- | --- | --- | --- | --- |
| POST | `/grupos` | `GrupoCreate` | 201 `GrupoOut` | 422 |
| GET | `/grupos` | — | 200 `list[GrupoResumenOut]` | |
| GET | `/grupos/{grupo_id}` | — | 200 `GrupoDetalleOut` | 404 |
| PUT | `/grupos/{grupo_id}` | `GrupoUpdate` | 200 `GrupoDetalleOut` | 404, 409 (moneda con gastos), 422 |
| DELETE | `/grupos/{grupo_id}` | — | 200 `{message, deleted_id}` | 404 |
| POST | `/grupos/{grupo_id}/miembros` | `MiembroCreate` | 201 `GrupoDetalleOut` | 404, 409 duplicado |
| DELETE | `/grupos/{grupo_id}/miembros/{miembro_id}` | — | 200 `GrupoDetalleOut` | 404, 409 con gastos |
| POST | `/grupos/{grupo_id}/gastos` | `GastoCreate` | 201 `GrupoDetalleOut` | 404, 422 (pagador ajeno, sin miembros) |
| DELETE | `/grupos/{grupo_id}/gastos/{gasto_id}` | — | 200 `GrupoDetalleOut` | 404 |
| PUT | `/grupos/{grupo_id}/gastos/{gasto_id}/participantes/{miembro_id}` | — | 200 `GrupoDetalleOut` | 404 |
| DELETE | `/grupos/{grupo_id}/gastos/{gasto_id}/participantes/{miembro_id}` | — | 200 `GrupoDetalleOut` | 404, 422 último participante |

Las mutaciones sobre un grupo devuelven el detalle recalculado para que el frontend haga
`mutate(data, { revalidate: false })` sin un GET extra.

Schemas (`schemas/grupos.py`, Pydantic v2, `model_config = {"str_strip_whitespace": True}`)
- `Moneda = Literal["USD", "ARS", "BRL"]`.
- `GrupoCreate { nombre: str (1–100), moneda: Moneda }`.
- `GrupoUpdate { nombre: str | None (1–100), moneda: Moneda | None }` (al menos uno, si no 422).
- `MiembroCreate { nombre: str (1–60) }`.
- `GastoCreate { pagador_id: int, monto: Decimal (gt=0, max_digits=15, decimal_places=2),
  descripcion: str (1–100), fecha: date | None }`.
- `GrupoOut { id, nombre, moneda }`; `GrupoResumenOut` = `GrupoOut` + `cantidad_miembros: int,
  total_gastado: float`.
- `MiembroOut { id, nombre }` (no expone `usuario_id`).
- `GastoOut { id, descripcion, monto: float, fecha: date, pagador_id, participantes_ids: list[int] }`.
- `ItemOut { gasto_id, descripcion, monto: float }`.
- `MiembroBalanceOut { miembro_id, nombre, pagado, items: list[ItemOut], parte, balance }`.
- `TransferenciaOut { de_id, de, para_id, para, monto }`.
- `ResumenOut { total_gastado, miembros: list[MiembroBalanceOut], transferencias: list[TransferenciaOut] }`.
- `GrupoDetalleOut` = `GrupoOut` + `puede_cambiar_moneda: bool, miembros, gastos, resumen`.

Montos en la respuesta como `float` (igual que movimientos), derivados de centavos / 100.

## Modelo de datos / migración

`grupos`
- `id` PK, `usuario_id` FK `users.id` ON DELETE CASCADE, not null, index.
- `nombre` String(100) not null; `moneda` String(3) not null +
  `CheckConstraint("moneda IN ('USD','ARS','BRL')", name="ck_grupos_moneda")`
  (sin ENUM de Postgres: evita el manejo de tipos en Alembic).
- `creado_en` DateTime(tz) default now.

`grupo_miembros`
- `id` PK (el orden de alta = `id` ascendente), `grupo_id` FK `grupos.id` ON DELETE CASCADE, index.
- `nombre` String(60) not null (guardado ya sin espacios extremos).
- `usuario_id` FK `users.id` ON DELETE SET NULL, **nullable**, sin uso en fase 1.
- `creado_en` DateTime(tz) default now.
- Índice único funcional `uq_grupo_miembros_grupo_nombre` sobre `(grupo_id, lower(nombre))`
  (autogenerate no lo detecta: agregarlo a mano con `op.create_index(..., [sa.text(...)], unique=True)`).

`gastos_compartidos`
- `id` PK, `grupo_id` FK `grupos.id` ON DELETE CASCADE, index.
- `pagador_id` FK `grupo_miembros.id` (NO ACTION), not null, index.
- `monto` Numeric(15,2) not null + `CheckConstraint("monto > 0", name="ck_gastos_compartidos_monto_positive")`.
- `descripcion` String(100) not null; `fecha` Date not null; `creado_en` DateTime(tz) default now.

`gasto_participantes`
- PK compuesta `(gasto_id, miembro_id)`.
- `gasto_id` FK `gastos_compartidos.id` ON DELETE CASCADE; `miembro_id` FK `grupo_miembros.id`
  (NO ACTION), index.

Notas
- FKs a miembros con NO ACTION (no RESTRICT): al borrar un grupo, Postgres evalúa al final
  de la sentencia y el CASCADE de gastos/participantes deja todo consistente. Para borrar
  un miembro, el service chequea antes y responde 409; la FK es defensa en profundidad.
- Relaciones ORM: `Grupo.miembros` (order_by id), `Grupo.gastos`, `GastoCompartido.participantes`
  con `cascade="all, delete-orphan"` y `passive_deletes=True`. Cargar con `selectinload`
  explícito en las queries (async: nada de lazy load implícito).
- Ninguna columna de balance/parte/total. Tablas nuevas, sin tocar `users`/`movements`.
- `downgrade()` dropea en orden inverso: participantes, gastos, miembros (con índice), grupos.

## Servicios

`grupo_service.py` (async, recibe `AsyncSession`, `usuario_id` del JWT)
- Excepciones: `GrupoNoEncontrado(mensaje)` → 404, `ConflictoGrupo(mensaje)` → 409,
  `GrupoInvalido(mensaje)` → 422. El endpoint las traduce a `HTTPException`.
- `_get_grupo(db, grupo_id, usuario_id, for_update=False)`: `WHERE id = :g AND usuario_id = :u`
  con `selectinload(miembros, gastos→participantes)`; si no → `GrupoNoEncontrado`.
- Miembros y gastos se resuelven siempre **dentro** del grupo cargado
  (`WHERE id = :m AND grupo_id = :g`), nunca por id suelto.
- `crear_grupo`, `listar_grupos` (una query con `count(distinct miembro)` y `coalesce(sum(monto),0)`
  vía subqueries/joins agregados), `obtener_detalle`, `actualizar_grupo` (moneda con gastos → 409),
  `eliminar_grupo`.
- `agregar_miembro`: precheck `lower(nombre)` → 409; además capturar `IntegrityError` del
  índice único (carrera) → 409.
- `eliminar_miembro`: si existe gasto con `pagador_id = m` o participación con `miembro_id = m` → 409
  `"No se puede quitar a <nombre>: tiene gastos asociados."`.
- `crear_gasto`: pagador debe pertenecer al grupo (si no → 422); grupo sin miembros → 422;
  participantes = todos los miembros actuales; `fecha` default `date.today()`.
- `eliminar_gasto`.
- `agregar_participante` (idempotente) / `quitar_participante`: bloquear el gasto con
  `SELECT ... FOR UPDATE` antes de contar; si es el último → 422
  `"El gasto debe tener al menos un participante."`; si no participaba, no-op.
- `armar_detalle(grupo) -> GrupoDetalleOut`: arma miembros, gastos (orden `fecha desc, id desc`)
  y llama a `calcular_resumen`.
- Logging `structlog` con ids (sin nombres ni montos).

`liquidacion_service.py` (puro, sin DB, fácil de testear)

```
calcular_resumen(miembros_ordenados, gastos) -> ResumenOut
1. Todo en centavos int: c = int(monto * 100) (Decimal, ya validado a 2 decimales).
2. Por gasto: P = participantes ordenados por id de miembro; base, resto = divmod(c, len(P));
   parte[p] += base + (1 si índice(p) < resto). pagado[pagador] += c; items[pagador].append(gasto).
3. balance[m] = pagado[m] - parte[m]  (suma = 0 exacto por construcción).
4. Liquidación greedy:
   deudores  = {m: -balance} con balance < 0; acreedores = {m: balance} con balance > 0
   mientras ambos no vacíos:
     d = max(deudores,   key=(monto desc, orden de alta asc))
     a = max(acreedores, key=(monto desc, orden de alta asc))
     x = min(deudores[d], acreedores[a]); emitir (d → a, x)
     restar x; quitar el que quede en 0
5. Convertir a float (/100) al serializar. total_gastado = sum(c).
```

Verificación con el ejemplo: balances P +1500, M +5500, A -3500, J -3500 → Ana (empate con
Juan, alta anterior) → Martín 3500; Juan → Martín 2000; Juan → Pepito 1500. Caso parcial:
M +5000, A -1000, J -4000 → Juan → Martín 4000; Ana → Martín 1000.

## Frontend

- Navbar: `NAV_LINKS` = Inicio (`/`, Home), Grupos (`/grupos`, `Users`, matchEnd false),
  Reportes (`/reports`, BarChart3). Reducir padding a `px-4` para que entren 3 ítems en
  360 px.
- `hooks/useGrupos.ts`: tipos espejo de los schemas; `useGrupos()` → SWR key
  `/api/v1/grupos`; `useGrupo(id)` → `/api/v1/grupos/${id}`; ambos con `swrFetcher` y
  `revalidateOnFocus: false`. Mutaciones (`crearGrupo`, `actualizarGrupo`, `eliminarGrupo`,
  `agregarMiembro`, `quitarMiembro`, `crearGasto`, `eliminarGasto`, `setParticipacion(gastoId,
  miembroId, participa)`) usan `apiFetch`, devuelven `GrupoDetalle` y el caller hace
  `mutate(detalle, { revalidate: false })` + `globalMutate('/api/v1/grupos')` para el listado.
- `pages/Grupos.tsx`: layout como Dashboard (`min-h-screen bg-surface pb-32`, header con
  `ProfileMenu`, `Navbar`). Lista de tarjetas (nombre en `font-display`, moneda, miembros,
  total con `formatMoney`), link a `/grupos/:id`. Estado vacío con CTA. `NuevoGrupoForm`
  (nombre + selector USD/ARS/BRL), al crear navega al detalle.
- `pages/GrupoDetalle.tsx`, secciones en orden:
  1. Header: nombre, moneda, total gastado (bloque `bg-night text-volt`, `font-display`).
     `GrupoAjustes`: renombrar; moneda deshabilitada si `!puede_cambiar_moneda`; borrar grupo
     con `ConfirmDialog` ("Se borrarán N gastos").
  2. `LiquidacionCard`: transferencias "Juan → Martín $ 2.000" o "Todo saldado".
  3. `MiembroDesglose`: por miembro pagado, items, parte y balance (verde/rojo según signo);
     botón quitar (muestra el 409 del backend).
  4. `ParticipacionChecklist`: por miembro, lista de gastos con checkbox
     (`checked = gasto.participantes_ids.includes(miembro.id)`); al togglear llama
     `setParticipacion`, deshabilita el check mientras se envía y muestra el 422 si era el
     último. Sin cálculo en el cliente: los números vienen del resumen.
  5. `MiembroForm` y `GastoForm` (pagador = select de miembros, monto, descripción, fecha
     opcional; deshabilitado si no hay miembros), lista de gastos con borrar.
- Errores: `ApiError.detail` en un texto inline debajo del form que falló.
- Montos: siempre `formatMoney(valor, grupo.moneda)`.

## Decisiones y alternativas descartadas

- Participantes explícitos por gasto (tabla puente) en vez de "todos los miembros actuales":
  permite el checklist y evita que un miembro nuevo cambie gastos viejos.
- Centavos enteros + reparto del resto por orden de alta: exacto y determinístico. Descartado
  `Decimal` con quantize por miembro (deja residuos a corregir).
- Greedy mayor deudor ↔ mayor acreedor: simple y reproduce el ejemplo del usuario; el mínimo
  global de transferencias es NP-difícil y no aporta en grupos chicos.
- Moneda como `String(3)` + CHECK en vez de ENUM Postgres: migraciones más simples.
- Resumen calculado en cada GET/mutación, nunca persistido (regla de saldo del proyecto).
- Mutaciones devuelven el detalle completo: un roundtrip menos y una sola fuente de verdad
  para los números.
- `usuario_id` nullable en miembros ahora para no migrar datos cuando lleguen las cuentas;
  no se expone en la API.
- Borrar grupo con gastos permitido (cascade) con confirmación en el frontend; borrar miembro
  con gastos bloqueado (409) para no alterar balances en silencio.
