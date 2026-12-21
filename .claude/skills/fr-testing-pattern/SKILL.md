---
name: fr-testing-pattern
description: >
  Convenciones de tests de FastRecord: pytest async + httpx ASGITransport en el
  backend; lint + typecheck en el frontend. Trigger: Al escribir o correr tests.
---

## Backend

- `backend/tests/test_<dominio>.py`; `pytest.ini` con `asyncio_mode = auto` (los tests
  `async def` no necesitan decorador).
- Usa el fixture `client` de `tests/conftest.py` (`AsyncClient` + `ASGITransport`).
- Mockea las llamadas externas (WhatsApp, Groq/LLM, OCR) con `monkeypatch` o
  `unittest.mock.AsyncMock`; los tests nunca llaman a APIs reales.
- Cubre por endpoint o regla: el éxito, el error de validación o el 404, y la
  pertenencia (un `public_id` ajeno no ve ni modifica datos).
- Si el test necesita una DB real y no hay una disponible, márcalo como no verificado
  en el reporte; no lo des por bueno.
- Comandos: `pytest -q` y `pytest tests/test_x.py -q`.

## Frontend

- No hay test runner configurado: la verificación es `npm run lint` + `npx tsc -b`.
- Agregar vitest es una dependencia nueva, así que es un gate manual y un cambio SDD.
