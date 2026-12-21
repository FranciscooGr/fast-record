---
name: fr-spec-propose
description: >
  Escribe proposal.md y spec-delta.md de un change SDD en specs/changes/<nombre>/.
  Trigger: Cuando fr-specifier arranca un change nuevo.
---

1. Elige un nombre en kebab-case que describa el cambio (ej. `informe-export-pdf`).
   Verifica que no exista en `specs/changes/` ni en `archive/`.
2. `proposal.md`:

```markdown
# <Nombre>
## Problema
## Alcance
## No-objetivos
## Áreas afectadas
- backend: <endpoints/services/models | n/a>
- frontend: <páginas/hooks/componentes | n/a>
- dominio: <movimientos | informes | usuarios | bot-whatsapp | nlp | dashboard>
```

3. `spec-delta.md`, con comportamiento observable (sin detalles de implementación):

```markdown
# Spec delta — <Nombre>
## Requisitos
- <contrato, regla de negocio o comportamiento visible>
## Criterios de aceptación
- [ ] <verificable>
```

Reglas: no tocar código. Respetar las reglas de `CLAUDE.md` (saldo calculado,
IDOR-safe). Si falta información, preguntar.
