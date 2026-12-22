# Spec delta — Reportes comparativos

## Definiciones
- **Hora de Argentina (ART)**: `America/Argentina/Buenos_Aires`. Define a qué día y mes
  pertenece cada movimiento y qué día es hoy.
- **Mes en curso**: el mes elegido es el actual en ART. **Mes cerrado**: cualquier anterior.
- **Día de corte**: en un mes en curso, hoy; en uno cerrado, su último día.
- **Tramo comparable del mes anterior**:
  - mes en curso: del día 1 al día de corte, o al último día del mes anterior si es más corto;
  - mes cerrado: el mes anterior completo.
- **Hay comparación** si el mes elegido tiene al menos un egreso y el tramo comparable del
  mes anterior también.

## Requisitos

### API
- Endpoint nuevo: `GET /api/v1/users/me/reports/monthly?month=YYYY-MM`. Requiere JWT y usa
  solo datos del usuario del token.
- Sin `month`, usa el mes actual en ART.
- `month` con formato o mes inválido, futuro, o anterior a `2000-01` → 422.
- La respuesta cubre la cabecera y los cuatro bloques, e indica mes, día de corte y si hay
  comparación. No incluye top de categorías, mayor crecimiento, tasa de ahorro ni gasto
  promedio diario.
- `GET /api/v1/users/me/reports` conserva parámetros y forma de respuesta, y figura como
  deprecado en la documentación de la API.
- Todo se calcula por agregación de movimientos; ningún saldo ni acumulado se persiste.

### Hora de Argentina (Reportes e Inicio)
- Un día va de 00:00 ART inclusive a 00:00 ART del día siguiente, exclusive.
- `GET /api/v1/dashboard/summary` conserva parámetros y forma de respuesta. Interpreta
  `start_date` y `end_date` como días ART y sus valores por defecto usan el hoy de ART. Lo
  mismo vale para `GET /api/v1/users/me/reports`.
- En el frontend, el día y el mes actuales se toman en ART, no en la zona del dispositivo.

### Navegación por mes en Inicio
- "Anterior" y "siguiente" llevan siempre al mes calendario contiguo, sea cual sea el día de
  partida.

### Cabecera
- Selector de mes con anterior y siguiente; "siguiente" está deshabilitado en el mes actual.
- Muestra balance neto (ingresos − egresos), ingresos y egresos del mes elegido.
- Usa `PageHero` con la misma altura que las otras pestañas, y `FitAmount` para el balance.

### Bloque 1: "¿Cómo vengo este mes?"
- Línea de egresos acumulados por día del mes elegido, del día 1 al de corte. Los días sin
  gastos mantienen el acumulado anterior.
- Si hay comparación, se suma la línea del mes anterior completo, distinguible de la otra
  sin depender solo del color.
- Si hay comparación, una frase da la diferencia en pesos contra el tramo comparable:
  - en curso: "Al día 21 llevás $X menos que en noviembre" (o "más");
  - cerrado: "En noviembre gastaste $X menos que en octubre" (o "más");
  - diferencia cero: dice que es lo mismo, sin "más" ni "menos".
- Con egresos pero sin comparación: solo la línea propia y un texto que aclara que todavía
  no hay un mes anterior con qué comparar.
- Sin egresos en el mes elegido: "No hay gastos registrados en <mes>", sin comparación.

### Bloque 2: "Ingresos vs. gastos"
- Barras de ingresos y egresos de 6 meses consecutivos, del más antiguo al elegido.
- Muestra el ahorro en pesos de cada mes (ingresos − egresos), que puede ser negativo.
- Un mes sin movimientos conserva su lugar en la serie y dice "Sin datos", no ahorro $0.
- Si el mes elegido está en curso, se indica que es parcial.
- Si ninguno de los 5 meses previos tiene movimientos, muestra el estado vacío.

### Bloque 3: "Qué cambió"
- Compara egresos por categoría entre el mes elegido, hasta el día de corte, y el tramo
  comparable. Nunca incluye ingresos, aunque compartan nombre de categoría.
- Muestra hasta 3 categorías que más subieron y hasta 3 que más bajaron, ordenadas por
  diferencia en pesos. Las que no cambiaron no aparecen.
- Si hay comparación, una categoría presente en un solo mes cuenta con su monto completo
  como suba o baja.
- Sin comparación, muestra el estado vacío.

### Bloque 4: "Gastos hormiga"
- Egresos del mes elegido con monto menor a $5.000 (5.000 exacto no cuenta).
- Muestra total, cantidad y porcentaje sobre el total de egresos del mes.
- Desglosa en qué se van, con cantidad de veces y total ("Café: 14 veces, $38.000"):
  - agrupa por la nota, sin distinguir mayúsculas, tildes ni espacios sobrantes;
  - si la nota está vacía o es automática ("Gasto 5000.0 en Ropa", "Comprobante MP: ..."),
    usa la categoría;
  - muestra los 5 grupos de mayor total y junta los demás en "Resto". Las filas suman
    exactamente el total y la cantidad del bloque.
- Sin gastos hormiga, lo dice en forma neutra, sin elogios.

### Tiempo y estados
- Al cambiar de mes nunca se ven datos de un mes bajo el nombre de otro.
- Se mantienen los estados de carga y de error con reintento.

## Criterios de aceptación

### Backend (pytest, con "hoy" fijado)
Salvo que se aclare otra ruta, se refieren a `/users/me/reports/monthly`.
- [ ] Sin JWT → 401.
- [ ] `/users/me/reports` sigue respondiendo 200 con las mismas claves que antes, y
      `dias_periodo` sigue siendo 30 sin fechas.
- [ ] Con movimientos de A y B en ambos meses, la respuesta de A no refleja nada de B en
      ningún bloque.
- [ ] `month=2026-13`, `2026-1`, `abc`, vacío, `1999-12` y el mes siguiente al actual → 422.
      Mes actual y `2000-01` → 200.
- [ ] Sin `month` a las 22:00 ART del 30/11 (ya 1/12 en UTC) → devuelve noviembre, corte 30.
- [ ] Un egreso del 30/11 a las 21:30 ART cuenta en noviembre y no en diciembre, en Reportes
      y en `dashboard/summary`.
- [ ] Un egreso del 30/11 a las 23:59:59.5 ART cuenta en noviembre; uno del 1/12 a las 00:00
      ART, en diciembre.
- [ ] `dashboard/summary` sin fechas a las 22:00 ART del 30/11 → período 1/11 a 30/11.
- [ ] Mes en curso, hoy 21/12: un egreso del 25/11 no entra en la diferencia ni en "Qué
      cambió", pero sí en la línea completa de noviembre.
- [ ] Mes en curso, hoy 30/3: el tramo comparable es febrero completo (28 días), sin error.
- [ ] Mes cerrado febrero (28) contra enero (31): compara ambos completos, incluidos los
      egresos del 29 al 31 de enero.
- [ ] El acumulado del día de corte coincide con los egresos de la cabecera.
- [ ] La serie tiene siempre 6 meses consecutivos, cruza bien el año (febrero 2026 empieza en
      septiembre 2025) e identifica los meses sin movimientos.
- [ ] Una categoría con el mismo nombre en ingresos y egresos solo compara los egresos.
- [ ] Con 4 subas, 4 bajas y 1 sin cambio: devuelve las 3 mayores de cada lado, ordenadas.
- [ ] Sin egresos en el tramo comparable (sin movimientos, solo ingresos, o solo egresos
      posteriores al corte) → no hay comparación ni diferencia.
- [ ] Mes elegido sin egresos → no hay comparación, hormiga en 0 y porcentaje 0, sin error.
- [ ] Hormiga: 4.999,99 cuenta y 5.000 no. Con egresos de 2.000 y 8.000 e ingresos de
      100.000, el porcentaje es 20.
- [ ] Desglose: notas "Café", "cafe" y " CAFÉ " forman un grupo de 3 veces; una nota vacía o
      automática usa la categoría; con 7 grupos hay 5 filas más "Resto", y todo suma el total.
- [ ] La respuesta no incluye las métricas eliminadas.

### Frontend (a ojo, anchos de 320 y 360 px)
- [ ] No quedan el rango de fechas, las tarjetas y secciones eliminadas ni el cartel.
- [ ] "Siguiente" está deshabilitado en el mes actual. Con fecha 31/12, "anterior" lleva a
      noviembre, tanto en Reportes como en Inicio (vista Mes).
- [ ] El hero mide lo mismo en las tres pestañas y un balance de 9 cifras no desborda.
- [ ] La frase del bloque 1 coincide con el mes y el sentido de la diferencia, en un mes en
      curso y en uno cerrado.
- [ ] Los gráficos se leen sin scroll horizontal, y las líneas se distinguen en escala de
      grises.
- [ ] La información de cada gráfico también está en texto, accesible a lectores de pantalla.
- [ ] Un usuario con gastos solo en el mes actual ve su línea y los hormiga; los bloques 2 y
      3 muestran su estado vacío, sin comparaciones ni elogios.
- [ ] Un usuario sin movimientos ve estados vacíos en los cuatro bloques, sin errores.
- [ ] Con el dispositivo en otra zona horaria, Inicio y Reportes abren en el día y mes de ART.
- [ ] `npm run lint` y `npx tsc -b` sin errores.

## Supuestos (a confirmar)
1. El desglose hormiga agrupa por nota y no por categoría: el parser guarda "café" con
   categoría Comida, así que por categoría nunca aparecería "Café". Notas distintas
   ("cafe", "cafe con medialunas") quedan separadas.
2. El desglose muestra 5 grupos más "Resto"; "Qué cambió", hasta 3 subas y 3 bajas.
3. El ahorro se muestra solo en pesos, sin porcentaje.
4. "Sin mes anterior" significa sin egresos en el tramo comparable. Si el usuario empezó a
   mitad del mes anterior, igual se compara con lo que haya.
5. Hoy cuenta como día completo en la comparación, aunque no haya terminado.
6. Se quitan los mensajes de impacto hormiga ("¡buen control!"): sus umbrales estaban
   pensados sobre ingresos.
7. Los montos conservan el formato actual de la app ($40,000.00), aunque los ejemplos usen
   $40.000.
8. El mes mínimo aceptado es `2000-01`.
