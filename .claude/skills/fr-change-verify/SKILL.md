---
name: fr-change-verify
description: >
  Verifica un change implementado contra sus criterios de aceptación con tests y checks
  reales. Trigger: Cuando fr-validator toma un change con todas las tareas en [x].
---

1. Revisa que todas las tareas de `tasks.md` estén en `[x]`.
2. Escribe tests nuevos según `fr-testing-pattern` (no modifiques tests de
   funcionalidad que no tenga relación con el change).
3. Corre, en este orden:
   - `cd backend && pytest -q`
   - `cd frontend && npm run lint && npx tsc -b` (solo si se tocó el frontend)
4. Contrasta cada criterio de `spec-delta.md`: ✅ / ❌ / no verificable (y por qué).
5. Reporta PASS o FAIL. En caso de FAIL, indica qué test o comando falló y el error
   resumido.
