# Gastos compartidos en grupos (fase 1)

## Problema
El usuario no tiene cómo registrar gastos compartidos con amigos (salidas, viajes) ni saber
quién le debe a quién. Hoy la app solo maneja movimientos personales.

## Alcance
- Grupos propios del usuario autenticado (JWT): nombre + una moneda elegida al crear
  (USD, ARS, BRL). El nombre se puede cambiar; la moneda solo mientras no haya gastos.
- Miembros como nombres de texto libre (sin cuenta), únicos en el grupo sin distinguir
  mayúsculas. El modelo deja lugar para vincular un miembro a un usuario real en el futuro
  (`usuario_id` opcional), sin implementarlo. Un miembro con gastos (como pagador o
  participante) no se puede borrar.
- Gastos del grupo: quién pagó (miembro), monto > 0, descripción y fecha. Cada gasto guarda
  sus **participantes** (quiénes lo comparten); por defecto, todos los miembros al momento
  de crearlo. Un miembro agregado después no entra en gastos anteriores. Se divide en
  partes iguales entre los participantes de ese gasto.
- Checklist de participación: en el detalle, por miembro, la lista de gastos con check
  para marcar/desmarcar si participa (ej. Lucía ✓ coca, ✗ empanadas). Un gasto conserva
  siempre ≥ 1 participante; el pagador puede no participar (pagó pero no consume).
- Resumen calculado (nunca persistido): total gastado, por miembro lo pagado (total + items),
  su parte y su balance neto; liquidación con compensación a nivel grupo (transferencias
  por emparejamiento greedy deudor mayor ↔ acreedor mayor).
- Frontend: pestaña "Grupos" en la navbar flotante inferior (pasa a 3 ítems), listado de
  grupos con total gastado, detalle del grupo y formularios para crear/renombrar/borrar
  grupo (borrar con confirmación aunque tenga gastos), agregar/quitar miembro,
  agregar/borrar gasto y checklist de participación. Mismo sistema visual volt/night.

## No-objetivos
- Miembros con cuenta, invitaciones o grupos compartidos entre usuarios.
- Divisiones desiguales (por monto o porcentaje); solo partes iguales entre participantes.
- Registrar pagos/liquidaciones realizadas.
- Carga por texto libre (NLP) de gastos de grupo.
- Integrar los gastos compartidos en movimientos personales, saldo o dashboard.
- Varias monedas por grupo o conversión entre monedas.
- Cambiar la moneda una vez que el grupo tiene gastos.
- Editar monto, descripción, fecha o pagador de un gasto (solo alta, baja y cambio de
  participantes en fase 1).

## Áreas afectadas
- backend: modelos nuevos (grupo, miembro, gasto compartido, participante) + migración
  Alembic; endpoints nuevos bajo `/api/v1/grupos`; servicio de cálculo de balances y
  liquidación.
- frontend: pestaña "Grupos" en la navbar inferior; páginas de listado y detalle de grupo;
  formularios de grupo, miembro y gasto; checklist de participación; hook SWR.
- dominio: grupos (nuevo dominio `grupos`)
