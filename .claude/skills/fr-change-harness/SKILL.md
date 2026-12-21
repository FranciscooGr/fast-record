---
name: fr-change-harness
description: >
  Clasificador y flujo de cambios de FastRecord: carril rápido (cambio chico, directo,
  sin specs) o SDD completo (specify, design, aprobación, implement, verify, menú).
  Trigger: Cualquier pedido para crear o modificar funcionalidad, endpoints, UI, modelo
  de datos, NLP/bot o integraciones.
---

## 1. Clasificar (siempre, en 1 línea al usuario)

Responde primero con `Carril: rápido` o `Carril: SDD` y el motivo en pocas palabras.

**Carril rápido**: se tienen que cumplir TODAS estas condiciones:

- toca un solo lado (backend o frontend) y ~3 archivos como mucho
- no hay modelo/migración Alembic, auth/JWT, variables de entorno ni dependencias nuevas
- no rompe el contrato de un endpoint existente (agregar un campo opcional está bien)
- es fácil de revisar sin una spec (fixes, ajustes de UI, textos, estilos, cálculos
  puntuales, un filtro nuevo)

**Carril SDD**: si se cumple CUALQUIERA de estas:

- feature nueva o endpoint nuevo
- cambio coordinado de backend + frontend
- modelo de datos / migración
- auth, seguridad, rate limit, webhook WhatsApp, parsing NLP/LLM
- más de ~3 archivos o una decisión de arquitectura
- el usuario pide spec/plan/SDD

Si es ambiguo, pregunta. El usuario siempre puede forzar un carril.

## 2. Carril rápido

1. Lee solo los archivos afectados.
2. Plan de 2-3 bullets en el chat; si no es obvio, espera el OK.
3. Implementa directo (sin subagentes ni `specs/changes/`).
4. Check mínimo:
   - backend: `pytest tests/<archivo relevante> -q` (o `pytest -q` si es transversal)
   - frontend: `npm run lint` y `npx tsc -b`
5. Si cambió una regla de negocio → `fr-business-decisions`.
6. Cierra con un resumen de 2 líneas. Sin menú post-build y sin commit salvo que lo
   pida el usuario.

Si aparece algo del listado de SDD durante el trabajo, frena y avisa:
"Esto creció, conviene pasarlo por SDD".

## 3. Carril SDD

1. **Intake**: revisa si ya existe `specs/changes/<similar>`.
2. **Specify** → `fr-specifier` (`proposal.md` + `spec-delta.md`).
3. **Design** → `fr-designer` (`design.md` + `tasks.md`).
4. **Gate humano**:
   `Spec y diseño listos en specs/changes/<nombre>/. Revísalo y dime "aprobado" para implementar, o pídeme cambios.`
5. **Implement** → `fr-implementer`.
6. **Gates manuales**: formato
   `Necesito que ejecutes este comando. Cuando termine seguimos:` + el comando.
7. **Verify** → `fr-validator`. Si da FAIL, vuelve a implementer con el detalle; si el
   fallo viene del diseño, vuelve a designer.
8. **Menú post-build** (ver `fr-leader`): archivar (`fr-change-archive` +
   `fr-business-decisions`), commit, seguir o cerrar.

Para ahorrar tokens en SDD: en changes medianos, specifier y designer se pueden
correr en una sola invocación (que escriba los 4 archivos) si el usuario lo acepta.

## Anti-patrones

- Pasar un cambio chico por SDD (gasta tokens de más).
- Implementar un cambio grande sin el folder del change o sin aprobación.
- Marcar tareas `[x]` sin haberlas aplicado.
