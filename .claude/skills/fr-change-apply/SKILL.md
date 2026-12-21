---
name: fr-change-apply
description: >
  Ejecuta un tasks.md aprobado, tarea por tarea, aplicando código real y marcando
  progreso. Trigger: Cuando fr-implementer toma un change aprobado.
---

1. Lee `design.md` + `tasks.md`; confirma que el usuario lo aprobó.
2. Por cada tarea, en orden:
   - lee el archivo antes de editarlo y sigue el estilo que ya tiene (type hints, async,
     Pydantic v2; componentes funcionales TSX + Tailwind)
   - aplica el cambio
   - marca `[x]`
3. Si la tarea es de migración o dependencias, frena y devuelve el comando.
4. Check rápido al final: `python -c "import app.main"` desde `backend/`, o `npx tsc -b`
   en `frontend/`.
5. Si el diseño no se puede aplicar tal cual, frena y reporta (no rediseñes por tu
   cuenta).
