# CLAUDE.md — FastRecord

Reglas operativas, comandos reales y flujo de trabajo con IA del repo.

## Snapshot

- `backend/`: FastAPI async + SQLAlchemy 2 (async) + PostgreSQL + Alembic.
  - `app/api/v1/endpoints/*`: routers (registrados en `app/api/v1/router.py`).
  - `app/services/*`: lógica de negocio (NLP, bot WhatsApp, informes, movimientos...).
  - `app/models/*`: modelos SQLAlchemy. `app/schemas/*`: Pydantic.
  - `app/core/*`: config (`pydantic-settings`), seguridad JWT, rate limit, logging.
  - `app/db/migrations/`: Alembic.
  - `tests/`: pytest + httpx `ASGITransport`.
- `frontend/`: React 19 + Vite + TypeScript + Tailwind + Recharts + SWR (PWA mobile first).
- Sin monorepo tool: cada lado tiene sus propios comandos.

## Reglas Críticas

- **Nunca persistir saldo/balance** (ni sinónimos). Se calcula siempre por agregación
  sobre movimientos.
- Backend y frontend no se mezclan: el frontend solo consume la API (`/api/v1/...`) por
  contratos JSON.
- Endpoints con datos de usuario: verificar pertenencia (IDOR-safe, 404 si no es suyo).
- Mobile first en UI.
- Sin secretos en código ni en logs; config solo por `app/core/config.py` + `.env`.

## Flujo De Trabajo (harness `fr-*`)

El rol por defecto es `fr-leader`. Antes de tocar código clasifica el pedido
(detalle en la skill `fr-change-harness`):

- **Carril rápido**: cambios chicos. Sin carpeta de specs ni subagentes: plan de 2-3
  líneas en el chat, implementar directo, correr el check que corresponda y listo.
  Se usa cuando se cumple todo esto:
  - toca 1 lado (backend o frontend), ~3 archivos como mucho
  - no hay migración, cambio de auth/JWT, variables de entorno ni dependencias nuevas
  - no rompe el contrato de un endpoint que ya existe
- **Carril SDD completo**: el resto (features, endpoints nuevos, cambios de modelo,
  backend + frontend juntos, NLP/LLM, webhook WhatsApp, auth). Pasos:
  `fr-specifier → fr-designer → aprobación humana → fr-implementer → fr-validator → menú`.

Si tienes dudas entre los dos carriles, pregunta en una línea. El usuario puede forzar
cualquiera de los dos ("hacelo rápido" / "pasalo por SDD").

Gates manuales (confirmación explícita antes de ejecutar):

- `alembic upgrade head` / `alembic revision --autogenerate`
- instalar/quitar dependencias (`pip install`, `npm install <pkg>`)
- `npm run build`
- commit / push

## Comandos Reales

```bash
# backend (desde backend/, con venv activo)
uvicorn app.main:app --reload --port 8000   # Swagger en /docs
pytest -v
alembic upgrade head                        # gate manual

# frontend (desde frontend/)
npm run dev       # http://localhost:5173
npm run lint
npx tsc -b        # typecheck sin build
npm run build     # gate manual
```

## Deploy

- Frontend: Vercel (`https://fast-record.vercel.app`), root `frontend/`, SPA rewrite en
  `frontend/vercel.json`. `VITE_API_URL` se configura en Vercel y se aplica en build
  (cambiarla requiere redeploy).
- Backend: Render, con `backend/dockerfile` (Python 3.13 + Tesseract, uvicorn en el
  puerto 10000). Secretos/env en el panel de Render.
- Las migraciones Alembic NO corren en el deploy: tras un cambio de modelo hay que
  correr `alembic upgrade head` contra la DB de producción (gate manual).
- Un origen nuevo de frontend se tiene que agregar al CORS de `backend/app/main.py`.

## Assets De IA

- Agentes: `.claude/agents/fr-{leader,specifier,designer,implementer,validator}.md`
- Skills de proceso: `fr-change-harness`, `fr-spec-propose`, `fr-spec-design`,
  `fr-change-apply`, `fr-change-verify`, `fr-change-archive`, `fr-business-decisions`
- Skills técnicas: `fr-place-code`, `fr-db-migration`, `fr-testing-pattern`
- Convención de specs: `specs/README.md`
- Este harness de proyecto reemplaza al harness global (`explorer/implementer/reviewer`)
  en este repo.
