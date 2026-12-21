# Design — NLP parser robusto

## Ubicación (archivos a crear/modificar)
- Crear `backend/app/services/nlp_parsing.py`: funciones puras (stdlib: `re`,
  `unicodedata`, `difflib`), sin logging de texto del usuario más allá de lo actual.
  - `normalizar(texto) -> list[str]`: minúsculas, sin tildes (`unicodedata` NFKD), sin
    "$" ni puntuación salvo `.`/`,` entre dígitos; tokeniza. **No** quita relleno todavía
    (hace falta "un" para "un palo").
  - `extraer_monto(tokens) -> tuple[float, set[int]] | None`: primer monto válido > 0 y
    los índices de tokens consumidos (número + multiplicador).
  - `detectar_tipo(tokens) -> tuple[str, set[int]]`: "INGRESO"/"EGRESO" + índices de
    verbos/señales consumidos.
  - `detectar_categoria(tokens, tipo) -> str`: canónica, nunca texto libre.
  - `construir_nota(tokens, consumidos) -> str`.
  - Tablas: `MAPEO_EGRESOS`, `MAPEO_INGRESOS`, `RELLENO`, `VERBOS_GASTO`,
    `SENALES_INGRESO`, `NUMEROS_PALABRA`, `MULTIPLICADORES`.
- Modificar `backend/app/services/nlp_service.py`:
  - Se conservan intactos: `_CANCEL_KEYWORDS`, `_RE_CANCEL_PHRASE`, `_QUERY_KEYWORDS`,
    `_try_parse_pdf_receipt` (y su `_normalizar_categoria` con su `_MAPEO_CATEGORIAS`
    actual, para no cambiar el comportamiento del comprobante), `_build_result`.
  - `analyze_hybrid_message`: misma firma `async (texto: str) -> dict`, mismo dict. El
    orden: `cleaned = strip().lower()` (sin el pre-reemplazo `mil`/`k` actual, que pasa a
    `extraer_monto`) → cancelar → comprobante MP → consulta → **parser nuevo** →
    DESCONOCIDO. Se eliminan Fast Path 2/3/4 y sus regex.
- Sin cambios en `movimiento_service.py`, `bot_service.py`, endpoints, modelos, frontend.

## Contratos API
Sin cambios. `POST /api/v1/movimientos` y el webhook consumen el mismo dict
(`tipo, monto, categoria, nota, proveedor_usado="regex_local", confianza`).
Confianza: 1.0 si hubo match exacto de verbo/categoría, 0.8 si intervino similitud
o la categoría cayó en Otros/Ingreso (informativo, nadie la consume hoy).

## Algoritmo del parser nuevo
1. `tokens = normalizar(cleaned)`.
2. `extraer_monto`: recorre tokens y toma el primero que sea monto:
   - Numérico `\d+([.,]\d+)*` (con sufijo opcional `k|m` pegado):
     - (enmienda) `.` y `,` se tratan igual como separador: si **todos** los grupos tras
       un separador tienen exactamente 3 dígitos → miles ("2.000", "1.234.567", "1,500",
       "190,000", "1,500,000").
     - si el **último** grupo tiene 1–2 dígitos → ese separador es decimal y los grupos
       anteriores deben ser de 3 dígitos ("1.500,50", "1500,50", "1,5", "1.5", "99.90").
     - otro formato → token no válido, se sigue buscando.
     - multiplicador pegado (`15k`, `1,5m`) o como token siguiente (`mil`, `k`,
       `luca(s)`, `palo(s)`, `millon(es)`, `m`).
   - En palabras: secuencia máxima de `NUMEROS_PALABRA` (uno..nueve, diez..diecinueve,
     veinte..veintinueve, treinta..noventa con "y", cien/ciento, doscientos..novecientos,
     mil, millon/millones) + `luca(s)`/`palo(s)`. "un/una" solo cuenta si lo sigue un
     multiplicador ("un palo", "una luca"); si no, es relleno.
   - Sin monto > 0 → DESCONOCIDO (no hay mínimo: 1.5 es válido).
3. `detectar_tipo` sobre tokens no consumidos:
   - Primero multipalabra de ingreso: "me pagaron", "me depositaron", "me
     transfirieron" (y "pagaron/depositaron/transfirieron" solos) → INGRESO.
   - Luego señales de ingreso por token: prefijos exactos `cobr`, `recib`, `ingres` y
     sustantivos `sueldo, salario, aguinaldo, venta(s), honorarios, freelance`.
     `sum*` y `gan*` **solo exactos** sobre formas cerradas (`sume, sumo, sumame, gane,
     gano`): nunca por similitud, para que "super", "gas", "gaste" no colisionen.
   - Verbos de gasto: prefijos `gast, pag, compr, carg, pus` (exactos) o similitud
     contra formas canónicas (`gaste, gasto, pague, pago, compre, cargue, puse`).
   - Sin señal de ingreso → EGRESO.
4. Similitud (`difflib.SequenceMatcher.ratio`, umbral ≥ 0.8) solo si el token tiene
   ≥ 4 letras **y** el candidato también; candidatos de ingreso por similitud solo
   `cobre, recibi, ingrese, sueldo, salario, aguinaldo, venta, honorarios`. Se prueba
   primero exacto, luego similitud. Ej.: "gate"→gaste (0.89), "farmasia"→farmacia.
5. `detectar_categoria`: se quitan tokens consumidos y `RELLENO` (me, se, el, la, los,
   las, en, de, del, por, un, una, unos, para, con, al). Se busca por bigramas
   ("obra social", "burger king", "chango mas") y luego por token, en el mapeo del tipo:
   - EGRESO → `MAPEO_EGRESOS` (actual ampliado: Ropa, Mascotas, Regalos, Hogar, etc.);
     sin match → "Otros".
   - INGRESO → `MAPEO_INGRESOS` (sueldo/salario/aguinaldo→Sueldo, venta(s)→Ventas,
     resto→Ingreso).
   - El valor siempre sale del mapeo: "La luz" es imposible por construcción ("la" es
     relleno y "luz" es match exacto → Servicios).
6. `construir_nota`: tokens no consumidos (sin monto, verbo ni señal), quitando relleno
   **solo al inicio y al final**; se conserva el orden y el relleno interno ("cafe con
   medialunas", "pizza con amigos", "cosa rara", "luz"). Vacía si no queda texto (no se
   usa el nombre de categoría como fallback: el spec pide vacía). Texto normalizado (sin
   tildes, minúsculas).
7. Regresión: "nafta", "hola", "gaste en nafta" → sin monto → DESCONOCIDO.

## Modelo de datos / migración
No aplica.

## Frontend
No aplica.

## Decisiones y alternativas descartadas
- Módulo aparte de funciones puras: testeable sin async ni DB; `nlp_service` queda como
  orquestador. Descartado reescribir todo en una regex gigante (frágil).
- `sum*`/`gan*` exactos: con similitud "super"/"gaste"/"gas" podían leerse como ingreso.
- Comprobante MP sin tocar (incluida su categoría capitalizada): fuera de alcance.
- Descartado `rapidfuzz`/LLM: dependencia nueva o costo; `difflib` alcanza.
- Enmienda del usuario: coma + exactamente 3 dígitos = miles ("1,500" = 1500), igual que
  el punto; coma + 1–2 dígitos sigue siendo decimal.
