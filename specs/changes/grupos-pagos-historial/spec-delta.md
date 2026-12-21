# Spec delta — Pagos de liquidación e historial en grupos

## Requisitos

### Acceso y propiedad (sin cambios respecto de grupos)
- Endpoints nuevos bajo `/api/v1/grupos/{id}`: requieren JWT (sin token → 401); el dueño se
  deriva del JWT. Grupo ajeno o inexistente, o pago de otro grupo → 404 con el mismo mensaje
  (IDOR-safe). Las mutaciones tienen rate limit como el resto de grupos.

### Pagos
- `POST /grupos/{id}/pagos` `{ de_id, para_id, monto > 0 (2 decimales), fecha (opcional,
  default hoy, se permiten fechas futuras), nota (opcional, ≤ 100) }` → 201 con el detalle
  del grupo recalculado.
- `de_id` y `para_id` deben ser miembros del grupo; miembro de otro grupo o inexistente →
  422 "… no pertenece al grupo." (mismo tratamiento que `pagador_id` en gastos; no se crea).
- `de_id == para_id` → 422. `monto ≤ 0` o con más de 2 decimales → 422. `nota` > 100 → 422.
- No hay tope: un pago mayor a la deuda sugerida se acepta e invierte el balance.
- `DELETE /grupos/{id}/pagos/{pago_id}` → borra el pago y devuelve el detalle recalculado.
- Los pagos no se editan.
- Los pagos están en la moneda del grupo y no crean movimientos personales ni afectan saldo
  ni dashboard.

### Resumen y liquidación (siempre calculado, nunca persistido)
- Por miembro, además de `pagado`, `parte` y `balance`, se exponen `pagos_hechos` y
  `pagos_recibidos`.
- `balance = pagado - parte + pagos_hechos - pagos_recibidos` (en centavos enteros; la suma
  de balances sigue siendo 0 exacto).
- Las transferencias se recalculan sobre esos balances con el mismo algoritmo greedy
  (deudor mayor ↔ acreedor mayor, mínimo de ambos, empates por orden de alta).
- `total_gastado` sigue sumando solo gastos (los pagos no son gasto).
- Saldado: un grupo está saldado si tiene ≥ 1 gasto y no hay transferencias pendientes.

### Historial
- `GET /grupos/{id}` incluye `historial`: lista que mezcla gastos y pagos, ordenada por
  fecha descendente y, a igual fecha, por momento de creación descendente.
- Cada entrada indica tipo (`gasto` | `pago`), id, fecha y monto; gasto con pagador y
  descripción; pago con emisor, receptor y nota.

### Listado
- `GET /grupos` agrega `saldado: bool` por grupo.

### Integridad
- `DELETE /grupos/{id}/miembros/{miembro_id}`: si el miembro es emisor o receptor de algún
  pago → 409 con mensaje legible (misma regla que con gastos).
- `DELETE /grupos/{id}` borra también sus pagos.

### Frontend
- Pestañas del detalle: Saldar · Gastos · Personas · Historial.
- Saldar: cada transferencia sugerida tiene "Marcar como pagado", que abre un bottom sheet
  con emisor y receptor fijos, monto prellenado con el sugerido (editable para pago
  parcial), fecha (hoy) y nota opcional. Si el monto supera el sugerido se muestra un aviso
  no bloqueante: "Esto supera lo que debía; {para} pasará a deberle a {de}". Al confirmar,
  el resumen se recalcula.
- Historial: línea de tiempo con fecha; gastos como "Pepe pagó bifes BRL 2.000" y pagos como
  "Tomas le pagó BRL 700 a Pepe". Los pagos tienen acción de borrar (con confirmación).
- Listado: badge "Saldado" en los grupos saldados.
- Errores del backend se muestran; montos con la moneda del grupo; mismo estilo
  volt/cobalt/night.

## Criterios de aceptación
- [ ] Ejemplo base (3 miembros, balances Fran +599,99, Pepe +700, Tomas −1299,99):
  transferencias Tomas→Pepe 700 y Tomas→Fran 599,99.
- [ ] Registrar pago Tomas→Pepe 700 → solo queda Tomas→Fran 599,99; Pepe balance 0.
- [ ] Registrar pago parcial Tomas→Fran 300 → queda Tomas→Fran 299,99.
- [ ] Borrar ese pago de 300 → vuelve Tomas→Fran 599,99.
- [ ] Registrar Tomas→Fran 299,99 restante → sin transferencias; el listado muestra
  "Saldado". Un grupo sin gastos no se muestra saldado.
- [ ] Pago mayor a la deuda (ej. Tomas→Pepe 1000 con deuda 700) → aceptado; Pepe queda
  debiendo 300 y la suma de balances es 0.
- [ ] Pago con `de_id == para_id` → 422; monto ≤ 0 → 422; miembro de otro grupo → rechazado.
- [ ] Borrar miembro emisor o receptor de un pago → 409; tras borrar sus pagos y gastos → OK.
- [ ] Borrar un grupo con pagos lo elimina con todo.
- [ ] Usuario A recibe 404 al crear o borrar pagos en el grupo de B o al borrar un pago de
  otro grupo; sin token → 401.
- [ ] El historial mezcla gastos y pagos en orden descendente por fecha y alta.
- [ ] Ningún balance ni transferencia se persiste; los pagos no alteran saldo, movimientos
  ni dashboard.
- [ ] La migración aplica y revierte; solo modifica en tablas existentes el `ondelete` de las
  FKs hacia `grupo_miembros` (ver design).
- [ ] En la UI: "Marcar como pagado" prellena el monto, permite pago parcial, la pestaña
  Historial lista y permite borrar pagos, y el badge "Saldado" aparece en el listado.
