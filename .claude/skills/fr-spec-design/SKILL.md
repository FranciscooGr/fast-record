---
name: fr-spec-design
description: >
  Escribe design.md y tasks.md de un change SDD a partir de proposal + spec-delta.
  Trigger: Cuando fr-designer toma un change ya especificado.
---

1. Lee `proposal.md` + `spec-delta.md` y el código afectado. Usa `fr-place-code` y, si
   hay cambios de modelo, `fr-db-migration`.
2. `design.md`:

```markdown
# Design — <Nombre>
## Ubicación (archivos a crear/modificar)
## Contratos API (método, ruta /api/v1/..., request/response)
## Modelo de datos / migración (si aplica)
## Frontend (páginas, hooks SWR, componentes)
## Decisiones y alternativas descartadas
```

3. `tasks.md`: checklist ordenado (backend antes que frontend), con tareas chicas y
   verificables. Marca las que requieren gate manual (migración o dependencias). No
   incluyas tareas de tests: eso le toca a `fr-validator`.

No escribir código de la app.
