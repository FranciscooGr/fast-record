---
name: fr-db-migration
description: >
  Cambios de modelo SQLAlchemy + migraciones Alembic en FastRecord.
  Trigger: Al tocar backend/app/models/* o necesitar una migración.
---

- Las migraciones viven en `backend/app/db/migrations/versions/` (`alembic.ini` →
  `script_location = app/db/migrations`).
- Flujo:
  1. Editar el modelo en `app/models/` (SQLAlchemy 2, `Mapped[...]`).
  2. **Gate manual**: pedirle al usuario
     `cd backend && alembic revision --autogenerate -m "<desc>"`.
  3. Revisar la migración generada (autogenerate puede omitir enums, defaults e
     índices).
  4. **Gate manual**: `alembic upgrade head`.
- Nunca agregar columnas o tablas de saldo/balance.
- Columnas nuevas en tablas con datos: nullable o con `server_default`.
- Un cambio de modelo siempre cae en el carril SDD.
