---
name: fr-change-archive
description: >
  Fusiona el spec-delta de un change verificado en specs/domains/<dominio>/spec.md y
  mueve el folder a specs/changes/archive/. Trigger: El usuario elige "archivar".
---

1. Solo si `fr-validator` dio PASS.
2. Si no existe `specs/domains/<dominio>/spec.md`, créalo a partir del spec-delta,
   redactado como estado actual. Si ya existe, fusiona el delta: agrega, actualiza o
   quita requisitos para que quede como "verdad actual" y no como changelog.
3. Mueve `specs/changes/<nombre>/` a `specs/changes/archive/<nombre>/` sin modificarlo.
4. Carga `fr-business-decisions`.
5. Si aparece una contradicción con requisitos existentes, frena y pregunta.
