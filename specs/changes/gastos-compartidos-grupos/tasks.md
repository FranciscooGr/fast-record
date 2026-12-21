# Tasks — Gastos compartidos en grupos (fase 1)

## Backend
- [x] 1. `models/grupo.py`: `Grupo`, `GrupoMiembro` (con `usuario_id` nullable),
  `GastoCompartido`, `GastoParticipante` según design (FKs, CHECKs, relaciones con
  `passive_deletes`). Relación `User.grupos` sin `selectin`.
- [x] 2. `db/migrations/env.py`: importar los modelos nuevos.
- [x] 3. **GATE MANUAL** (DB local docker): `cd backend && alembic revision --autogenerate -m "grupos gastos compartidos"`.
- [x] 4. Revisar la migración: CHECKs, ON DELETE, PK compuesta, agregar a mano el índice único
  `(grupo_id, lower(nombre))` y el `downgrade()` en orden inverso. No debe tocar `users`/`movements`.
- [x] 5. **GATE MANUAL**: `alembic upgrade head` en local; probar `alembic downgrade -1` y volver a `upgrade head`.
- [x] 6. `schemas/grupos.py` con todos los requests/responses del design.
- [x] 7. `services/liquidacion_service.py`: `calcular_resumen` puro en centavos con desempate por orden de alta.
- [x] 8. `services/grupo_service.py`: excepciones de dominio, `_get_grupo` con ownership,
  CRUD de grupo (rename; moneda → 409 con gastos), miembros (duplicado → 409, borrar con gastos → 409),
  gastos (pagador del grupo, participantes = miembros actuales), participación
  (`FOR UPDATE`, último → 422) y `armar_detalle`.
- [x] 9. `api/v1/endpoints/grupos.py`: 11 endpoints finos con `get_current_user`, rate limit en
  mutaciones y traducción de excepciones a 404/409/422.
- [x] 10. Registrar el router en `api/v1/router.py`.

## Frontend
- [x] 11. `lib/money.ts` con `formatMoney`.
- [x] 12. `hooks/useGrupos.ts`: tipos, `useGrupos`, `useGrupo`, funciones de mutación.
- [x] 13. `components/Navbar.tsx`: 3 ítems (Inicio, Grupos, Reportes), ajustar padding.
- [x] 14. `App.tsx`: rutas `/grupos` y `/grupos/:id` con `RequireAuth`.
- [x] 15. `pages/Grupos.tsx` + `components/grupos/NuevoGrupoForm.tsx` (listado, estado vacío, crear).
- [x] 16. `components/grupos/ConfirmDialog.tsx` y `GrupoAjustes.tsx` (renombrar, moneda solo sin gastos, borrar con confirmación).
- [x] 17. `components/grupos/LiquidacionCard.tsx` y `MiembroDesglose.tsx` (con quitar miembro).
- [x] 18. `components/grupos/ParticipacionChecklist.tsx` (toggle, estado enviando, error 422).
- [x] 19. `components/grupos/MiembroForm.tsx` y `GastoForm.tsx` + lista de gastos con borrar.
- [x] 20. `pages/GrupoDetalle.tsx` integrando todo con `mutate` del detalle y del listado.
- [ ] 21. `npm run build` / lint sin errores.

## Gates manuales
- Migración local: tareas 3 y 5 (docker).
- Migración en producción (Neon): `alembic upgrade head` contra Neon, más adelante y aparte.
- Dependencias: ninguna nueva (`lucide-react`, `swr` ya están).
