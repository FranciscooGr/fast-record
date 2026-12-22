# Design — Reportes comparativos

## Ubicación (archivos a crear/modificar)

Backend (`backend/app/`)

| Archivo | Cambio |
| --- | --- |
| `core/fechas.py` | nuevo: hora de Argentina, límites y agrupación por día |
| `services/reporte_mensual_service.py` | nuevo: cálculo del reporte mensual |
| `schemas/informes.py` | sumar `ReporteMensualResponse` y submodelos; los viejos no se tocan |
| `api/v1/endpoints/informes.py` | sumar `/me/reports/monthly`; marcar `/me/reports` con `deprecated=True` |
| `services/informes_service.py` | el reporte viejo pasa a usar `core/fechas` |
| `api/v1/endpoints/dashboard.py` | ídem `summary` |

Frontend (`frontend/src/`)

| Archivo | Cambio |
| --- | --- |
| `lib/fechas.ts` | nuevo: hoy en ART y operaciones sobre meses |
| `lib/money.ts` | sumar `formatMonto` (el formato actual, `$40,000.00`) |
| `hooks/useReporteMensual.ts` | nuevo; reemplaza a `useReportsData.ts`, que se borra |
| `components/reportes/*.tsx` | nuevos, uno por bloque (ver Frontend) |
| `components/PageLoadError.tsx` | nuevo: aviso si no se pudo descargar la página |
| `pages/DashboardReports.tsx` | reescrita: estado del mes y composición |
| `App.tsx` | carga diferida de Reportes |
| `pages/Dashboard.tsx` | hoy en ART y fix de `shiftDate` |

## Contratos API

### `GET /api/v1/users/me/reports/monthly?month=YYYY-MM` (nuevo)

JWT obligatorio, límite `30/minute` (navegar meses hace un request por mes; los 15 del
endpoint viejo quedan cortos).

- `month` opcional, patrón `^[0-9]{4}-(0[1-9]|1[0-2])$`. Omitido: mes actual ART.
- 422 por patrón (incluye vacío), mes futuro o anterior a `2000-01`.

```json
{
  "mes": "2026-12",
  "en_curso": true,
  "dia_corte": 21,
  "hay_comparacion": true,
  "balance": { "ingresos": 900000.0, "egresos": 410000.0, "neto": 490000.0 },
  "ritmo": {
    "mes_anterior": "2026-11",
    "acumulado_actual": [12000.0, 12000.0, 30500.0],
    "acumulado_anterior": [8000.0, 21000.0, 21000.0],
    "egresos_comparables": 455000.0,
    "diferencia": -45000.0
  },
  "meses": [
    { "mes": "2026-07", "ingresos": 0.0, "egresos": 0.0, "ahorro": null },
    { "mes": "2026-08", "ingresos": 800000.0, "egresos": 850000.0, "ahorro": -50000.0 }
  ],
  "cambios": {
    "subas": [{ "categoria": "Comida", "actual": 90000.0, "anterior": 60000.0, "diferencia": 30000.0 }],
    "bajas": [{ "categoria": "Ropa", "actual": 0.0, "anterior": 75000.0, "diferencia": -75000.0 }]
  },
  "hormiga": {
    "limite": 5000.0,
    "total": 52000.0,
    "cantidad": 19,
    "porcentaje": 12.68,
    "grupos": [{ "nombre": "Café", "cantidad": 14, "total": 38000.0 }],
    "resto": { "cantidad": 5, "total": 14000.0 }
  }
}
```

(Arrays recortados en el ejemplo.)

- `acumulado_actual`: índice `i` = día `i + 1`; siempre `dia_corte` elementos.
- `acumulado_anterior`: mes anterior completo; `[]` sin comparación.
- `egresos_comparables` y `diferencia`: `null` sin comparación. `diferencia` = mes elegido
  menos tramo comparable; negativa significa que gastó menos.
- `meses`: siempre 6, del más antiguo al elegido. `ahorro: null` significa sin movimientos.
- `cambios`: hasta 3 por lista, por valor absoluto de `diferencia` y luego por nombre.
  Listas vacías sin comparación.
- `hormiga.grupos`: hasta 5, por total descendente. `resto`: `null` si no sobran grupos.

### Existentes
- `GET /api/v1/users/me/reports`: mismos parámetros y claves, deprecado. Solo cambia el
  corte horario.
- `GET /api/v1/dashboard/summary`: mismo contrato. Solo cambia el corte horario.

## Backend

### `core/fechas.py`
- `AR_OFFSET_HORAS = -3` como única constante; de ahí salen `AR_TZ` (offset fijo) y el
  intervalo SQL.
- `ahora_utc()`: único punto que lee el reloj. Los tests parchean
  `app.core.fechas.ahora_utc`.
- `hoy_ar()`: `ahora_utc()` convertido a `AR_TZ`, solo la fecha.
- `rango_dias(desde, hasta)`: `[desde 00:00, hasta + 1 día 00:00)` con `AR_TZ`. Si `hasta`
  es `date.max`, usa el día previo, para que `end_date=9999-12-31` no pase a dar 500.
- Helpers de mes: primer día, último día, sumar meses.
- `dia_ar(columna)`: expresión SQL del día ART.

Dos trampas al escribir `dia_ar`:
- El offset va como `INTERVAL '-3 hours'`. Como texto (`AT TIME ZONE '-03:00'`) Postgres usa
  la convención POSIX, con el signo invertido.
- El intervalo va con `literal_column`, no como parámetro. Con parámetros, `SELECT` y
  `GROUP BY` reciben binds distintos y Postgres rechaza la consulta.

### `reporte_mensual_service.py`
Tres consultas por request, todas filtradas por `usuario_id`:

1. **Por día y tipo**: suma de montos desde el inicio del quinto mes previo hasta el fin del
   día de corte, `GROUP BY dia_ar(fecha), tipo`. Son 368 filas como máximo. De ahí salen en
   Python la cabecera, los dos acumulados, el tramo comparable y la serie de 6 meses.
2. **Por categoría**: solo egresos, `GROUP BY categoria`, con dos sumas filtradas (mes
   elegido hasta el corte y tramo comparable).
3. **Hormiga**: egresos `< 5000` del mes elegido, `GROUP BY nota, categoria`, suma y
   cantidad. La unión de variantes se hace en Python.

El mes elegido se corta en el día de corte en todos los bloques, así los totales coinciden
entre sí. Los montos se operan en `Decimal` y pasan a `float` al armar la respuesta. El log
lleva solo usuario y mes, sin montos.

**Grupos hormiga**
- Clave: nota en minúsculas, sin tildes (conserva la ñ) y con espacios colapsados.
- Es automática si está vacía, empieza con `comprobante mp:` o cumple el mismo patrón que
  `AUTO_NOTA` en `Dashboard.tsx`. En ese caso el nombre es la categoría, normalizada igual;
  si coincide con una nota ("comida" y "Comida"), es un solo grupo.
- Nombre visible: la variante más repetida (empate: mayor total, luego alfabético), con
  mayúscula inicial.

### Reporte viejo
`_build_period_filter` pasa a `< fin`. `dias_periodo` y el largo del período anterior se
calculan hoy restando los límites; con el fin exclusivo darían un día más. Hay que
calcularlos con `start_date` y `end_date` para no mover esos números.
`GASTO_HORMIGA_LIMITE` se muda al service nuevo y el viejo lo importa, para que la limpieza
futura sea solo borrar.

## Modelo de datos / migración
No aplica. `movements.usuario_id` y `movements.fecha` ya tienen índice.

## Frontend

### Fechas (`lib/fechas.ts`)
- `hoyAr()`: `YYYY-MM-DD` con `Intl.DateTimeFormat` y `America/Argentina/Buenos_Aires`.
- `hoyArDate()`: ese día como `Date` local a las 12:00, para `Dashboard`, que opera con
  `Date`. Al mediodía ningún cambio de hora del dispositivo corre el día.
- `sumarMeses`, `nombreMes` (largo y corto) sobre strings `YYYY-MM`, sin `Date`.
- En `Dashboard`, los tres `new Date()` que significan "hoy" pasan a `hoyArDate()`. En
  `shiftDate`, el caso mes parte del día 1.

### Datos
`useReporteMensual(mes)` usa una clave SWR por mes, sin `keepPreviousData`: al cambiar de mes
se ve el esqueleto y no datos de otro. "Reintentar" llama a `mutate()`, no recarga la página,
así no se pierde el mes elegido.

### Componentes (`components/reportes/`)

| Componente | Contenido |
| --- | --- |
| `MesSelector` | anterior / nombre / siguiente, con el estilo de `PeriodSelector`; topes en `2000-01` y el mes actual |
| `Bloque` | sección con título, ícono y subtítulo |
| `RitmoMes` | bloque 1: `LineChart` y frase comparativa |
| `IngresosVsGastos` | bloque 2: `BarChart` y lista por mes |
| `QueCambio` | bloque 3: listas de subas y bajas, sin gráfico |
| `GastosHormiga` | bloque 4: totales y desglose |
| `ReportesSkeleton` | carga del contenido; también es el fallback de `Suspense`, no importa Recharts |

`DashboardReports` mantiene hero y selector visibles durante la carga y el error, para poder
cambiar de mes igual. Los textos y sus casos (más, menos, igual, sin comparación, sin gastos)
se arman en cada bloque a partir de los números.

### Gráficos
- **Líneas**: mes elegido en `night`, continua y gruesa; mes anterior en `cobalt`, punteada y
  fina. Leyenda con el nombre del mes y la muestra del trazo.
- **Barras**: egresos en `night` pleno; ingresos en `volt` con borde `night`. El borde da el
  contraste que `volt` no tiene sobre el fondo claro.
- **Mes en curso**: marcado como parcial en el eje y en la lista.
- **320 px** (280 útiles): alto fijo, ancho fluido, eje Y compacto ("120k"), pocas marcas en
  el eje de días, meses abreviados. Sin animaciones.
- **Texto**: en el bloque 2, la lista por mes (ahorro arriba; ingresos y egresos debajo) está
  siempre visible. En el bloque 1, el gráfico es `role="img"` con `aria-label` que da el
  acumulado de cada mes, además de la frase. Se apaga `accessibilityLayer` de Recharts para
  no dejar un foco dentro de la imagen.
- **Subas y bajas**: flecha, signo y texto, no solo color.

### Carga diferida
`App.tsx` importa Reportes con `lazy` y `Suspense`. Si la descarga falla, se resuelve con
`PageLoadError` (botón de recargar y `Navbar`). Hace falta porque, tras un deploy, una pestaña
vieja pide un archivo que ya no existe y sin esto quedaría la pantalla en blanco.

## Deploy
1. Backend en Render. Comprobar que `/users/me/reports/monthly` sin token da 401 y no 404.
2. Frontend en Vercel.

Para volver atrás alcanza con revertir el frontend. Sin migración ni variables nuevas.

## Tests: entorno
- `conftest.py` solo define `client`; no hay base de test. Los tests escriben en la DB de
  `DATABASE_URL` (`backend/.env`), que según `test_pwa_google_login.py` es la Postgres local
  en `localhost:5433`. **Antes de correr pytest, confirmar que apunta a local.**
- El apagado del rate limit y la limpieza de usuarios viven en `test_pwa_google_login.py`, no
  en `conftest.py`. El archivo nuevo necesita los suyos.
- Hace falta Postgres: `timezone()` y `FILTER` no se pueden probar igual en SQLite.

## Decisiones y alternativas descartadas
- **Offset fijo en vez de `zoneinfo`**: evita sumar `tzdata` (Windows y algunas imágenes no
  lo traen). Si Argentina volviera al horario de verano, hay que cambiar el helper.
- **Ruta nueva en vez de cambiar la vieja**: las PWA cacheadas siguen andando. Costo: código
  duplicado hasta la limpieza.
- **Service aparte en vez de ampliar `informes_service`**: deja la limpieza en borrar un
  archivo.
- **Agrupar por día y sumar meses en Python**: evita una segunda consulta por mes.
- **Normalizar notas en Python**: en SQL haría falta la extensión `unaccent`, o sea una
  migración.
- **Números en la API, textos en el frontend**: la redacción cambia sin tocar el backend.

## Tarea futura (fuera de este change)
Borrar `GET /users/me/reports`, `informes_service.py` y sus schemas cuando los logs de Render
no muestren uso.
