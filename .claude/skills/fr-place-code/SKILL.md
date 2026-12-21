---
name: fr-place-code
description: >
  Dónde va cada pieza de código en FastRecord (backend FastAPI / frontend React).
  Trigger: Al agregar un endpoint, service, modelo, schema, página, hook o componente.
---

## Backend (`backend/app/`)

| Qué | Dónde |
| --- | --- |
| Router / endpoint | `api/v1/endpoints/<dominio>.py` + registrarlo en `api/v1/router.py` |
| Dependencias (DB, usuario) | `api/v1/deps.py` (`get_db`) |
| Lógica de negocio / queries | `services/<dominio>_service.py` (async, recibe `AsyncSession`) |
| Modelo ORM | `models/<entidad>.py` + import en `models/__init__.py` → requiere migración (`fr-db-migration`) |
| Request/response Pydantic | `schemas/<dominio>.py` (los schemas de update chicos pueden quedar en el endpoint, como en `movimientos.py`) |
| Config / secretos | `core/config.py` (`Settings`) + `.env` |
| Rate limit | `core/limiter.py` (`@limiter.limit` en las operaciones destructivas) |
| WebSockets | `api/v1/websockets.py` |

Reglas:

- Los endpoints son finos: la lógica va en services.
- Acceso por `public_id`: resolver el usuario y filtrar cada query por `usuario_id`
  (IDOR → 404).
- El saldo nunca se persiste: siempre `SUM(CASE ...)`.
- Logging con `structlog` (`core/logging.py`), sin datos sensibles.

## Frontend (`frontend/src/`)

| Qué | Dónde |
| --- | --- |
| Pantalla / ruta | `pages/*.tsx` + la ruta en `App.tsx` |
| Fetch / estado remoto | `hooks/use*.ts` con SWR |
| UI reutilizable | `components/*.tsx` |
| Gráficos | Recharts |

Reglas: mobile first con Tailwind, tipar las respuestas de la API, sin lógica de
negocio duplicada (ningún cálculo de saldo en el cliente que contradiga al backend).
