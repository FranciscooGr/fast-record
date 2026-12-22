# Tasks — Reportes comparativos

Sin gates de migración ni de dependencias. Detalle de cada punto en `design.md`.

## Backend (`fr-implementer`)
- [x] 1. Crear `core/fechas.py`: `ahora_utc`, `hoy_ar`, `rango_dias`, helpers de mes y
      `dia_ar` para SQL (intervalo con `literal_column`).
- [x] 2. `dashboard/summary`: valores por defecto con `hoy_ar` y filtro `[inicio, fin)` con
      `rango_dias`. Misma respuesta.
- [x] 3. `informes_service` (reporte viejo): mismo helper; `dias_periodo` y período anterior
      calculados con las fechas, para que no cambien.
- [x] 4. Sumar a `schemas/informes.py` los modelos de `ReporteMensualResponse`.
- [x] 5. Crear `reporte_mensual_service.py` con la consulta por día y tipo: cabecera,
      acumulados, comparación y serie de 6 meses.
- [x] 6. Sumar la consulta por categoría y armar `cambios` (3 subas y 3 bajas).
- [x] 7. Sumar la consulta hormiga: normalización de notas, 5 grupos y `resto`. Mudar
      `GASTO_HORMIGA_LIMITE` a este service.
- [x] 8. Endpoint `GET /users/me/reports/monthly` con validación de `month`; marcar
      `/me/reports` como `deprecated`.

## Frontend (`fr-implementer`)
- [x] 9. Crear `lib/fechas.ts` y sumar `formatMonto` a `lib/money.ts`.
- [x] 10. `Dashboard.tsx`: "hoy" en ART (estado inicial, `isAtPresent`, cambio de período).
- [x] 11. `Dashboard.tsx`: fix de `shiftDate` en vista Mes (31/12 → noviembre; 31/1 →
      febrero).
- [x] 12. Crear `useReporteMensual` con los tipos del contrato.
- [x] 13. Crear `MesSelector`, `Bloque` y `ReportesSkeleton`.
- [x] 14. Crear `RitmoMes`: líneas, frase y estados sin comparación y sin gastos.
- [x] 15. Crear `IngresosVsGastos`: barras, lista por mes, "Sin datos", parcial y vacío.
- [x] 16. Crear `QueCambio`: subas, bajas y vacío.
- [x] 17. Crear `GastosHormiga`: total, cantidad, porcentaje, desglose, "Resto" y vacío.
- [x] 18. Reescribir `DashboardReports.tsx` con esos bloques; borrar `useReportsData.ts` y las
      secciones viejas.
- [x] 19. `App.tsx`: carga diferida de Reportes con `Suspense` y `PageLoadError`.
- [x] 20. `npm run lint` y `npx tsc -b` sin errores.

## Validación (`fr-validator`)
Antes de correr pytest, confirmar que `DATABASE_URL` apunta a la Postgres local: los tests
escriben en esa base.

- [ ] V1. Crear `tests/test_reporte_mensual.py` con sus fixtures (rate limit apagado,
      usuarios con sufijo único y limpieza) y el reloj fijado en `app.core.fechas.ahora_utc`.
- [ ] V2. Auth, aislamiento entre usuarios y validación de `month`.
- [ ] V3. Corte horario en el reporte mensual, `dashboard/summary` y el reporte viejo.
- [ ] V4. Tramo comparable, acumulados, serie de 6 meses y casos sin comparación.
- [ ] V5. `cambios` y `hormiga`: orden, topes, agrupación y sumas exactas.
- [ ] V6. Reporte viejo: mismas claves y `dias_periodo`. Sumar la ruta nueva a `PROTECTED` en
      `test_pwa_google_login.py`.
- [ ] V7. `pytest -v`, `npm run lint` y `npx tsc -b`.
- [ ] V8. Revisión visual a 320 y 360 px con los criterios de frontend del spec-delta.

## Gates manuales (los confirma el usuario)
- `npm run build`: comprobar que Recharts queda en un archivo aparte del de Inicio.
- Commit y push.
- Deploy: backend primero; frontend cuando la ruta nueva responda 401 sin token.
