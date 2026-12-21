# Tasks — Pagos de liquidación e historial en grupos

## Backend
- [x] T1 Modelo `GrupoPago` + `Grupo.pagos` en `backend/app/models/grupo.py`; cambiar
  `pagador_id` y `GastoParticipante.miembro_id` a `ondelete="CASCADE"`. Exportar en
  `app/models/__init__.py` (y `migrations/env.py` si importa modelos explícitamente).
- [x] T2 Migración `<rev>_grupo_pagos.py` (down_revision `b98f5655a264`): tabla, checks,
  índices y recreación de las 2 FKs existentes con CASCADE; downgrade simétrico. Verificar
  nombres de FK en la DB local. **Gate manual**: `alembic upgrade head` / `downgrade -1` /
  `upgrade head` en docker local; Neon producción después.
- [x] T3 `liquidacion_service.py`: `PagoIn`, parámetro `pagos`, `pagos_hechos/recibidos`,
  nueva fórmula de balance.
- [x] T4 `schemas/grupos.py`: `PagoCreate`, `HistorialItemOut`, campos nuevos en
  `MiembroBalanceOut`, `GrupoDetalleOut.historial`, `GrupoResumenOut.saldado`.
- [x] T5 `grupo_service.py`: selectinload pagos, `crear_pago`, `eliminar_pago`, 409 por
  pagos en `eliminar_miembro`, historial en `armar_detalle`, helper `_resumen`, `saldado`
  en `listar_grupos`.
- [x] T6 Endpoints `POST /grupos/{id}/pagos` y `DELETE /grupos/{id}/pagos/{pago_id}` con
  rate limit y `_run`.

## Frontend
- [x] T7 `hooks/useGrupos.ts`: tipos nuevos, `crearPago`, `eliminarPago`.
- [x] T8 `components/grupos/PagoForm.tsx` con monto prellenado y aviso no bloqueante.
- [x] T9 `pages/GrupoDetalle.tsx`: pestaña Historial (4 tabs), "Marcar como pagado" + Sheet,
  borrar pago con `ConfirmDialog`, estado "Grupo saldado".
- [x] T10 `pages/Grupos.tsx`: badge "Saldado".

## Verificación
- [ ] T11 `ruff`/`mypy` (si aplica) en backend, `npm run lint` + `npm run build` en frontend;
  recorrer los criterios de aceptación manualmente contra la DB local.
