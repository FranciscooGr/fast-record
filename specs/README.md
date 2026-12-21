# specs — SDD de FastRecord

Solo los cambios del **carril SDD** generan archivos acá. Los cambios chicos (carril
rápido, ver `CLAUDE.md`) no crean nada en `specs/`, salvo una actualización de
`business-decisions.md` si cambiaron una regla.

```
specs/
  business-decisions.md        # reglas de negocio vigentes (se crea con la primera)
  changes/<nombre>/            # change en curso
    proposal.md  spec-delta.md  design.md  tasks.md
  changes/archive/<nombre>/    # changes cerrados
  domains/<dominio>/spec.md    # spec vigente por dominio
```

Dominios: `movimientos`, `informes`, `dashboard`, `usuarios`, `bot-whatsapp`, `nlp`.

## Ciclo

1. `fr-specifier` → `proposal.md` + `spec-delta.md`
2. `fr-designer` → `design.md` + `tasks.md`
3. Aprobación explícita del usuario
4. `fr-implementer` → código, marca `[x]`
5. `fr-validator` → tests y checks; si da FAIL, vuelve al paso 4
6. Archivado → fusiona el delta en `domains/` y mueve el change a `archive/`

Nombres en kebab-case y concretos (`informe-export-pdf`, no `informes-v2`).
`domains/<dominio>/spec.md` se crea recién cuando se archiva el primer change de ese
dominio.
