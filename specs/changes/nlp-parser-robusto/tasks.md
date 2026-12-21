# Tasks — NLP parser robusto

Sin gates manuales (sin migración, sin dependencias, sin frontend).

- [x] 1. Crear `backend/app/services/nlp_parsing.py` con las tablas (`RELLENO`,
      `VERBOS_GASTO`, `SENALES_INGRESO`, `NUMEROS_PALABRA`, `MULTIPLICADORES`,
      `MAPEO_EGRESOS` ampliado con las 13 canónicas, `MAPEO_INGRESOS`).
- [x] 2. `normalizar(texto)`: minúsculas, sin tildes, sin "$"/puntuación salvo `.`/`,`
      entre dígitos, tokens.
- [x] 3. `extraer_monto(tokens)`: formato argentino, multiplicadores pegados/separados,
      números en palabras, "un/una" solo con multiplicador; devuelve monto + índices.
- [x] 4. Helper de similitud (`difflib`, ≥ 0.8, ambos ≥ 4 letras); `sum*`/`gan*` solo
      exactos.
- [x] 5. `detectar_tipo(tokens)`: multipalabra de ingreso → señales de ingreso → verbos
      de gasto → default EGRESO.
- [x] 6. `detectar_categoria(tokens, tipo)`: quitar consumidos + relleno, bigramas y
      luego tokens; fallback "Otros"/"Ingreso"; nunca texto libre.
- [x] 7. `construir_nota(tokens, consumidos)`: remanente con relleno recortado solo en
      bordes; vacía si no queda nada.
- [x] 8. En `nlp_service.analyze_hybrid_message`: quitar pre-reemplazo `mil`/`k` y Fast
      Paths 2/3/4; tras cancelar → MP → consulta, llamar al parser nuevo; mantener
      firma, dict, `proveedor_usado="regex_local"` y DESCONOCIDO actual. Actualizar
      docstring del módulo.
- [x] 9. Verificar a mano (sin escribir tests) que `movimiento_service` y `bot_service`
      no requieren cambios y que `pytest -v` existente sigue verde.

Nota para `fr-validator`: tabla parametrizada en `backend/tests/test_nlp_service.py`
(unitaria, sin DB) con todas las filas y regresiones del spec-delta.
