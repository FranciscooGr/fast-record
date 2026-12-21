---
name: fr-business-decisions
description: >
  Actualiza specs/business-decisions.md cuando un cambio (rápido o SDD) introduce o
  modifica reglas de negocio. Trigger: Al cerrar cualquier cambio con impacto funcional.
---

Qué registrar: validaciones de negocio, reglas de categorización/NLP, cálculo de
saldo/informes/métricas (gastos hormiga, top categorías, crecimiento), comportamiento
del bot de WhatsApp, borrado/reset de datos, acceso y pertenencia de los datos.

Qué no registrar: refactors, estilos, nombres de variables, infraestructura o deploy.

Pasos:

1. Lee `specs/business-decisions.md` (créalo con una sección H2 por dominio si no
   existe).
2. Agrega o actualiza entradas; borra las que quedaron obsoletas. No dupliques.
3. Formato de cada entrada:

```markdown
### <Regla corta>
Una o dos oraciones, sin referencias a archivos ni a líneas de código.
```

4. Si no hubo cambio de reglas, no toques el archivo.
