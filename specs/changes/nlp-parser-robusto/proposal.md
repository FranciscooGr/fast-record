# NLP parser robusto

## Problema
`app/services/nlp_service.py` (100% regex, $0, sin LLM) interpreta mal o rechaza frases
comunes en español rioplatense. Lo verificamos probando el parser actual:

- **Crítico: guarda montos equivocados sin avisar** (el punto de miles se toma como decimal
  y los multiplicadores no se reconocen):
  - "gaste 2.000 en nafta" → 2, categoría "0 en nafta"
  - "gaste 15.000 en uber" → 15; "cobre 190.000" → 190
  - "gaste 1.500,50 en cafe" → 1.5
  - "cobre 1,5 millones" → 1.5, categoría "Millones"
  - "2 lucas en nafta" → 2
- **Rechazos**: errores de tipeo ("gate 2000 en super"), orden invertido ("nafta 2000",
  "en nafta 2000"), pronombres ("me gaste 3000 en birra", "me pagaron 50000",
  "me depositaron el sueldo 300000"), "$" ("gaste $2000 en nafta"), números en palabras
  ("gaste dos mil en nafta"), ingreso sin verbo ("venta 20000").
- **Categorías sucias**: "pague 1500 de la luz" → "La luz"; "gaste 2000 en el super" →
  "El super"; "2000 en nafta" → "En nafta"; "farmasia" → "Farmasia"; cada variante libre
  ("cafe con medialunas") crea una categoría nueva.
- **Notas automáticas** como "Gasto 2000.0 en Nafta" / "Ingreso 190000.0 de Sueldo" repiten
  el monto crudo y no aportan (el frontend ya las oculta).

## Alcance
1. Normalización del texto: minúsculas, sin tildes ni puntuación, sin "$", sin palabras de
   relleno (me, el, la, en, de, por, un, una...).
2. Montos en formato argentino: "2.000", "1.500,50", "15k", "13 mil", "2 lucas",
   "1 palo", "1,5 millones", "1,5M", y números en palabras ("dos mil", "quinientos",
   "mil quinientos"). Regla de ambigüedad definida (ver spec-delta).
3. Monto y categoría en cualquier orden.
4. Tolerancia a errores de tipeo con `difflib` (stdlib, sin dependencias nuevas) para verbos
   y palabras clave de categoría, con umbral y protección para palabras cortas.
5. Tipo por palabras clave en cualquier posición (cobré, me pagaron, depositaron, sueldo,
   venta...) → INGRESO; si no hay señal de ingreso → EGRESO.
6. Diccionario de categorías ampliado; lo desconocido va a "Otros" conservando el texto
   descriptivo del usuario como nota (no se crea una categoría por variante).
8. Tests de tabla (frase → tipo/monto/categoría) con todos los casos de arriba más los
   comportamientos actuales que deben seguir igual (cancelar, consulta, comprobante MP).

Se mantiene: forma del dict de `analyze_hybrid_message`, costo $0, determinismo, y que
desde texto solo se registran INGRESO/EGRESO (decisión de negocio vigente).

## No-objetivos
- Separar varios movimientos en una misma frase ("2000 nafta y 500 cafe"): cambia el
  contrato del endpoint. Futuro.
- Fallback a LLM (Gemini/Claude). Futuro.
- Corregir, reportar o revisar montos ya guardados mal (decisión del usuario: se ignoran).
- Renombrar o migrar categorías ya existentes (ej. "La luz"): quedan como están; el
  cambio solo afecta a movimientos nuevos.
- Cambios en frontend, modelos o migraciones.
- Cambiar el parser de comprobantes de Mercado Pago (solo se protege con tests).

## Áreas afectadas
- backend: `app/services/nlp_service.py`; consumidores sin cambios de contrato
  (`movimiento_service.crear_movimiento_desde_texto` → `POST /api/v1/movimientos`,
  `bot_service` → webhook WhatsApp); tests nuevos `tests/test_nlp_service.py`.
- frontend: n/a
- dominio: nlp, movimientos, bot-whatsapp

## Riesgos
- Tolerancia a tipeos puede generar falsos positivos (ej. "dia" ↔ "día" vs. palabras cortas);
  mitigado con umbral y largo mínimo.
