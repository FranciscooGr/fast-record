# Reportes comparativos

## Problema
`/reports` repite lo que ya muestra Inicio (balance y categorías del período) y no responde
cómo viene el usuario respecto de antes: la sección de tendencias es un cartel "en
construcción" y "Mayor crecimiento" mezcla ingresos con egresos.

Además, Reportes e Inicio cortan días y meses en UTC. Un gasto cargado a las 21:30 de
Argentina del último día del mes aparece en el mes siguiente.

## Alcance
- Selector de mes en Reportes (sin meses futuros), en lugar del rango libre de fechas.
- Cabecera con balance neto, ingresos y egresos del mes.
- Cuatro bloques: "¿Cómo vengo este mes?", "Ingresos vs. gastos", "Qué cambió" y
  "Gastos hormiga".
- Estados vacíos honestos cuando no hay con qué comparar.
- Corte de días y meses en hora de Argentina en Reportes y en Inicio, incluido "hoy".
- Endpoint nuevo para el reporte mensual; el actual queda deprecado, con la misma forma.
- Fix en Inicio: desde un día 29 a 31, "anterior" y "siguiente" pueden caer en el mes
  equivocado (desde el 31/12, "anterior" vuelve al 1/12).
- Se eliminan de la pantalla: top 3 categorías, mayor crecimiento, tarjetas de tasa de ahorro y gasto
  diario, y el cartel "Gráfico en construcción".

## No-objetivos
- Límite de gasto hormiga configurable.
- Cambios de moneda o de formato de montos.
- Tortas y proyección de fin de mes.
- Migraciones y dependencias npm nuevas.
- WhatsApp.
- Zona horaria por usuario: es siempre la de Argentina.
- Fechas por defecto de gastos y pagos de Grupos.
- Borrar `GET /api/v1/users/me/reports`: queda para un change futuro, cuando ya no haya PWA
  viejas consultándolo.

## Áreas afectadas
- backend: `GET /api/v1/users/me/reports/monthly` (nuevo), `GET /api/v1/users/me/reports`
  (deprecado) y `GET /api/v1/dashboard/summary` (mismo contrato en ambos, cambia el corte
  horario), services y schemas de informes
- frontend: `DashboardReports`, `useReportsData`, `App` (carga diferida de Reportes),
  `Dashboard` (qué día es "hoy" y navegación entre meses)
- dominio: informes, dashboard

## Riesgos
- **Versiones cruzadas**: Vercel y Render despliegan por separado y la PWA cachea el shell.
  Por eso el reporte mensual va en una ruta nueva y la vieja sigue respondiendo. El backend
  se despliega primero; si no, Reportes da error hasta que esté.
- **Números que se mueven**: al corregir el corte horario, algunos movimientos nocturnos
  cambian de día o de mes en Inicio y Reportes. Es el efecto buscado; no se modifican datos.
