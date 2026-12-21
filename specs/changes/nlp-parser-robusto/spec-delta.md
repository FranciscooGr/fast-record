# Spec delta — NLP parser robusto

## Requisitos

### Contrato (sin cambios)
- `analyze_hybrid_message(texto)` devuelve siempre el mismo dict:
  `tipo, monto, categoria, nota, proveedor_usado, confianza`.
- `tipo` ∈ {INGRESO, EGRESO, CANCELAR, CONSULTA, DESCONOCIDO}. Desde texto libre en la app
  solo se persisten INGRESO/EGRESO con monto > 0 (sin cambios en `POST /movimientos`).
- Determinista, sin llamadas externas, sin dependencias nuevas.
- Prioridad conservada: cancelar → comprobante MP → consulta → movimiento → DESCONOCIDO.

### Normalización
- Se ignoran mayúsculas, tildes, signos de puntuación (salvo `.` y `,` dentro de números),
  "$" y palabras de relleno (me, se, el, la, los, las, en, de, del, por, un, una, unos, para).

### Montos (formato argentino)
- Punto seguido de **exactamente 3 dígitos** = separador de miles: "2.000" = 2000,
  "1.234.567" = 1234567.
- Coma seguida de **exactamente 3 dígitos** (y no más) = separador de miles, igual que el
  punto: "1,500" = 1500, "190,000" = 190000, "1,500,000" = 1500000 (enmienda del usuario).
- Coma seguida de 1–2 dígitos = decimal: "1.500,50" = 1500.50; "1500,50" = 1500.50; "1,5" = 1.5.
- Punto seguido de 1–2 dígitos = decimal: "1.5" = 1.5, "99.90" = 99.90.
- Multiplicadores (con o sin espacio): `k`, `mil`, `luca(s)` → ×1.000; `palo(s)`,
  `millon(es)`, `M` → ×1.000.000. "1,5 millones" = 1500000; "2 lucas" = 2000; "15k" = 15000.
- Números en palabras hasta millones: "dos mil" = 2000, "quinientos" = 500,
  "mil quinientos" = 1500, "un palo" = 1000000.
- Si hay más de un monto en la frase, se toma el primero. Sin monto válido > 0 → DESCONOCIDO.
- El resultado nunca puede ser menor que lo escrito por un separador de miles mal leído
  (ningún caso de la tabla puede dar 2 para "2.000").

### Orden y tipo
- Monto y categoría pueden venir en cualquier orden y con o sin verbo
  ("nafta 2000", "en nafta 2000", "2000 nafta", "gaste 2000 en nafta").
- INGRESO si aparece, en cualquier posición, alguna señal de ingreso: verbos (cobr*,
  recib*, gan*, ingres*, sum*, "me pagaron", "me depositaron", "me transfirieron") o
  sustantivos (sueldo, salario, aguinaldo, venta, honorarios, freelance). Si no → EGRESO.
- Un verbo de gasto con "me" adelante ("me gaste") sigue siendo EGRESO; "me pagaron" es
  INGRESO (la señal de ingreso multipalabra gana sobre el verbo de gasto suelto).

### Tolerancia a tipeos
- Verbos y palabras clave de categoría se comparan con similitud (`difflib`), umbral
  **≥ 0.8**, solo para palabras de **≥ 4 letras**; palabras más cortas requieren
  coincidencia exacta. Ej.: "gate" → gaste, "farmasia" → farmacia, "supermecado" →
  supermercado.

### Categorías
- Diccionario ampliado (canónicas: Transporte, Supermercado, Comida, Salidas,
  Entretenimiento, Salud, Servicios, Hogar, Educación, Ropa, Mascotas, Regalos, Otros;
  ingresos: Sueldo, Ventas, Ingreso).
- Coincidencia por palabra clave en cualquier parte del texto restante (no por string
  completo): "de la luz" → Servicios, "en el super" → Supermercado.
- EGRESO sin palabra clave reconocida → "Otros". INGRESO sin palabra clave → "Ingreso".
- Nunca se crea una categoría a partir de texto libre del usuario.

### Nota
- La nota es el texto descriptivo del usuario sin monto ni verbo ni relleno inicial
  (ej. "gaste 2500 en cafe con medialunas" → nota "cafe con medialunas"); vacía si no
  queda texto. No se generan notas tipo "Gasto 2000.0 en Nafta".
- Comprobante MP, cancelar y consulta mantienen sus notas actuales.

## Criterios de aceptación
Tabla mínima en `tests/test_nlp_service.py` (parametrizada):

| Frase | tipo | monto | categoría |
|---|---|---|---|
| gaste 2.000 en nafta | EGRESO | 2000 | Transporte |
| gaste 15.000 en uber | EGRESO | 15000 | Transporte |
| cobre 190.000 | INGRESO | 190000 | Ingreso |
| cobre 190,000 | INGRESO | 190000 | Ingreso |
| gaste 1,500 en nafta | EGRESO | 1500 | Transporte |
| gaste 1.500,50 en cafe | EGRESO | 1500.50 | Comida |
| cobre 1,5 millones | INGRESO | 1500000 | Ingreso |
| 2 lucas en nafta | EGRESO | 2000 | Transporte |
| gaste 15k en uber | EGRESO | 15000 | Transporte |
| gaste 13 mil en super | EGRESO | 13000 | Supermercado |
| 1,5M sueldo | INGRESO | 1500000 | Sueldo |
| gate 2000 en super | EGRESO | 2000 | Supermercado |
| nafta 2000 | EGRESO | 2000 | Transporte |
| en nafta 2000 | EGRESO | 2000 | Transporte |
| me gaste 3000 en birra | EGRESO | 3000 | Salidas |
| me pagaron 50000 | INGRESO | 50000 | Ingreso |
| me depositaron el sueldo 300000 | INGRESO | 300000 | Sueldo |
| gaste $2000 en nafta | EGRESO | 2000 | Transporte |
| gaste dos mil en nafta | EGRESO | 2000 | Transporte |
| venta 20000 | INGRESO | 20000 | Ventas |
| pague 1500 de la luz | EGRESO | 1500 | Servicios |
| gaste 2000 en el super | EGRESO | 2000 | Supermercado |
| 2000 en nafta | EGRESO | 2000 | Transporte |
| 3000 farmasia | EGRESO | 3000 | Salud |
| gaste 2500 en cafe con medialunas | EGRESO | 2500 | Comida (nota "cafe con medialunas") |
| 4000 cosa rara | EGRESO | 4000 | Otros (nota "cosa rara") |
| 1.5 nafta | EGRESO | 1.5 | Transporte |
| Pagué 1500 de pizza con amigos | EGRESO | 1500 | Comida |

- [x] Todas las filas de la tabla pasan.
- [x] Regresión: "cancelar", "deshacer", "borra el ultimo" → CANCELAR; "saldo",
      "cuánto tengo" → CONSULTA; texto de comprobante MP ("comprobante de pago ... $ 18.055,50")
      → EGRESO 18055.50 con `proveedor_usado="regex_pdf"`.
- [x] "hola", "gaste en nafta" (sin monto), "nafta" → DESCONOCIDO.
- [x] Ninguna palabra corta (< 4 letras) se corrige por similitud (ej. "bar" no matchea "gas").
- [x] `POST /api/v1/movimientos` y el bot WhatsApp siguen funcionando sin cambios de código
      en sus consumidores; `pytest -v` en verde.
- [x] Ningún resultado genera categoría nueva a partir de texto libre.

- [x] "pague 1500 de la luz" da categoría exactamente "Servicios" (nunca "La luz"): los
      artículos/relleno se descartan antes de buscar la palabra clave.

## Decisiones (usuario)
- Montos ya guardados mal: se ignoran (sin corrección ni reporte). No-objetivo.
- Categorías existentes sucias (ej. "La luz") quedan como están; solo cambian los
  movimientos nuevos.
- Sin monto mínimo: "1.5 nafta" → 1.5.
- Listas canónicas confirmadas: egresos Transporte, Supermercado, Comida, Salidas,
  Entretenimiento, Salud, Servicios, Hogar, Educación, Ropa, Mascotas, Regalos, Otros;
  ingresos Sueldo, Ventas, Ingreso.
