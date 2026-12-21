# Design — Pagos de liquidación e historial en grupos

## Modelo de datos (`backend/app/models/grupo.py`)
Nueva clase `GrupoPago` (tabla `grupo_pagos`):

| columna | tipo | notas |
|---|---|---|
| id | int PK autoincrement | |
| grupo_id | FK `grupos.id` ondelete CASCADE, index | |
| de_id | FK `grupo_miembros.id` ondelete CASCADE, index | emisor |
| para_id | FK `grupo_miembros.id` ondelete CASCADE, index | receptor |
| monto | Numeric(15,2) | `ck_grupo_pagos_monto_positive` (monto > 0) |
| fecha | Date | |
| nota | String(100) nullable | |
| creado_en | DateTime(tz), default `_now` | desempate del historial |

- `ck_grupo_pagos_distintos`: `de_id <> para_id`.
- `Grupo.pagos`: relationship `cascade="all, delete-orphan", passive_deletes=True`.
- Por qué CASCADE en las FKs a miembros: el borrado de un grupo cascadea a `grupo_miembros`
  y a `grupo_pagos` en el mismo statement; con NO ACTION falla según el orden (el mismo
  problema ya visto con `pagador_id`). La regla "miembro con pagos → 409" la hace el
  service, no la FK.

### Arreglo de FKs existentes (misma migración, recomendado)
`gastos_compartidos.pagador_id` y `gasto_participantes.miembro_id` pasan a
`ondelete="CASCADE"` (modelo + migración). El service sigue bloqueando el borrado de
miembros con gastos (409), así que no cambia el comportamiento de la API; solo permite que
borrar grupo/usuario a nivel DB funcione. `eliminar_grupo` puede conservar el borrado
manual de gastos como defensa (no estorba).

## Migración (`backend/app/db/migrations/versions/<rev>_grupo_pagos.py`)
- `down_revision = 'b98f5655a264'`.
- upgrade: `create_table('grupo_pagos', …)` + índices `ix_grupo_pagos_grupo_id`,
  `ix_grupo_pagos_de_id`, `ix_grupo_pagos_para_id`; luego, para cada FK existente,
  `drop_constraint(<nombre>, type_='foreignkey')` + `create_foreign_key(<mismo nombre>, …,
  ondelete='CASCADE')`. Nombres por convención de Postgres:
  `gastos_compartidos_pagador_id_fkey`, `gasto_participantes_miembro_id_fkey`
  (verificar con `\d` en la DB local antes de fijarlos).
- downgrade: recrear esas dos FKs sin ondelete, dropear índices y `grupo_pagos`.
- Autogenerate como base; revisar a mano (no detecta cambio de ondelete de forma fiable).

## Cálculo (`services/liquidacion_service.py`)
- Nuevo `@dataclass(frozen=True) PagoIn(id, de_id, para_id, monto: Decimal)`.
- `calcular_resumen(miembros, gastos, pagos: Sequence[PagoIn] = ())`.
- Centavos: `pagos_hechos[de] += c`, `pagos_recibidos[para] += c` (ignorando ids fuera de
  `miembros`). `balance = pagado - parte + pagos_hechos - pagos_recibidos`. Suma 0 exacta
  (cada pago suma y resta lo mismo). Greedy sin cambios. `total_gastado` solo gastos.
- `MiembroBalanceOut` agrega `pagos_hechos: float`, `pagos_recibidos: float`.

## Schemas (`schemas/grupos.py`)
- `PagoCreate` (`_STRIP`): `de_id: int`, `para_id: int`,
  `monto: Decimal = Field(gt=0, max_digits=15, decimal_places=2)`, `fecha: date | None`,
  `nota: str | None = Field(None, max_length=100)`; validator: nota vacía → None;
  `de_id == para_id` → ValueError ("El que paga y el que recibe deben ser distintos.") → 422.
- `HistorialItemOut`: `tipo: Literal["gasto","pago"]`, `id`, `fecha`, `monto: float`;
  gasto: `pagador_id`, `descripcion`; pago: `de_id`, `para_id`, `nota` (todos opcionales,
  `None` según tipo). Nombres los resuelve el frontend con `miembros`.
- `GrupoDetalleOut.historial: list[HistorialItemOut]`.
- `GrupoResumenOut.saldado: bool`.

## Service (`services/grupo_service.py`)
- `_get_grupo`: `selectinload(Grupo.pagos)`.
- `PAGO_NO_ENCONTRADO = "Pago no encontrado."`, helper `_pago(grupo, pago_id)` → 404.
- `crear_pago`: grupo por ownership; `de_id`/`para_id` ∉ miembros →
  `GrupoInvalido("El que paga no pertenece al grupo.")` / `("El que recibe …")` (422, igual
  que pagador); `fecha or date.today()`; commit; log `pago_creado` (ids, sin montos ni nota);
  devuelve `_detalle`.
- `eliminar_pago`: `_pago` dentro del grupo (pago de otro grupo → 404); delete; log
  `pago_eliminado`.
- `eliminar_miembro`: además de gastos, `exists()` en `GrupoPago` con
  `de_id == m.id | para_id == m.id` → 409 "No se puede quitar a X: tiene pagos asociados."
  (mensaje de gastos se mantiene si aplica primero). El `except IntegrityError` deja de
  dispararse con CASCADE: el chequeo previo es la única barrera (aceptable, mono-usuario).
- `armar_detalle`: pasa `PagoIn` al cálculo; construye `historial` con gastos + pagos,
  `sorted(key=(fecha, creado_en, id), reverse=True)`.
- `listar_grupos`: `saldado = tiene_gastos and not transferencias`. Implementación: además
  de la query agregada actual, cargar los grupos del usuario con
  `selectinload(miembros, gastos.participantes, pagos)` y correr `calcular_resumen` por grupo
  (helper `_resumen(grupo)` compartido con `armar_detalle`). Volumen personal: aceptable.
  Alternativa descartada: SQL agregado (no replica el reparto del centavo).

## Endpoints (`api/v1/endpoints/grupos.py`)
- `POST /{grupo_id}/pagos` 201 → `GrupoDetalleOut`, `@limiter.limit("30/minute")`, `_run`.
- `DELETE /{grupo_id}/pagos/{pago_id}` → `GrupoDetalleOut`, mismo limit.
- Sin cambios en router.py (el router de grupos ya está montado).

## Frontend
- `hooks/useGrupos.ts`: tipos `HistorialItem`, `MiembroBalance.pagos_hechos/recibidos`,
  `GrupoDetalle.historial`, `GrupoResumen.saldado`; `NuevoPago { de_id, para_id, monto:
  string, fecha?, nota? }`; `crearPago(grupoId, pago)`, `eliminarPago(grupoId, pagoId)`.
- `components/grupos/PagoForm.tsx` (nuevo): props `grupo`, `transferencia`, `onUpdated`.
  Emisor → receptor fijos con `Avatar`; monto prellenado `transferencia.monto.toFixed(2)`
  (misma validación regex que `GastoForm`); fecha default hoy (`input type=date`); nota
  `maxLength=100`. Si `Number(monto) > transferencia.monto` → aviso no bloqueante
  "Esto supera lo que debía; {para} pasará a deberle a {de}". Botón "Confirmar pago".
- `pages/GrupoDetalle.tsx`:
  - `Tab` + `'historial'`, `TABS` con 4 entradas, tablist `grid-cols-4`.
  - Saldar: botón "Marcar como pagado" en cada transferencia → `setPagoSheet(t)`; `Sheet`
    "Registrar pago" con `<PagoForm key={…} … onUpdated={onUpdatedAndClose}>`. Estado
    vacío: si hay gastos, texto "Grupo saldado".
  - Personas: mostrar pagos hechos/recibidos en la línea de detalle si ≠ 0 (opcional, bajo).
  - Historial: línea de tiempo agrupada por fecha (`toLocaleDateString('es-AR')`); gasto
    "Pepe pagó bifes {fmt}", pago "Tomas le pagó {fmt} a Pepe" (+ nota); pagos con botón
    borrar → `ConfirmDialog` → `run('p-id', eliminarPago…)`. Vacío: mensaje cobalt-soft.
  - FAB: en historial se comporta como en saldar/gastos.
- `pages/Grupos.tsx`: badge "Saldado" (volt/night) junto al nombre si `g.saldado`.

## Seguridad
Ownership por `WHERE id AND usuario_id` vía `_get_grupo`; pago buscado dentro del grupo
cargado (IDOR → 404). Rate limit en mutaciones. Logs sin montos ni notas.
