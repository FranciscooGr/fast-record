# Pagos de liquidación e historial en grupos

## Problema
Hoy un grupo (change `gastos-compartidos-grupos`) solo calcula quién le debe a quién a partir
de gastos y participaciones. No hay forma de registrar que alguien ya pagó (total o
parcialmente): las transferencias sugeridas no cambian nunca y el usuario no sabe si el grupo
quedó saldado ni ve una línea de tiempo de lo ocurrido.

## Alcance
- Pagos dentro de un grupo: de miembro A a miembro B (A ≠ B, ambos del grupo), monto > 0
  (2 decimales, se calcula en centavos), fecha (default hoy) y nota opcional.
- Los balances incluyen los pagos:
  `balance = pagado_en_gastos - parte + pagos_hechos - pagos_recibidos`.
  Las transferencias sugeridas se recalculan con el mismo greedy determinista actual
  (deudor mayor ↔ acreedor mayor, empates por orden de alta, centavos enteros). Nada se
  persiste salvo los pagos.
- Pagos parciales permitidos; pagos mayores a la deuda sugerida permitidos sin tope
  (invierten balances; el frontend muestra un aviso no bloqueante).
- Fechas futuras permitidas; nota opcional de hasta 100 caracteres.

## Decisiones (preguntas abiertas resueltas)
1. Sin tope de monto. Si monto > sugerido, aviso no bloqueante en el sheet:
   "Esto supera lo que debía; X pasará a deberle a Y".
2. `de_id`/`para_id` de otro grupo o inexistente → 422 "… no pertenece al grupo.", igual que
   `pagador_id` en gastos.
3. `nota` ≤ 100 caracteres.
4. Historial: fecha desc; a igual fecha, el creado más recientemente primero.
5. Fechas futuras permitidas.
- Deshacer: borrar un pago (solo el dueño del grupo).
- Historial: línea de tiempo cronológica (más reciente primero) que mezcla gastos y pagos.
- Estado "Saldado" en el listado cuando el grupo tiene gastos y no quedan transferencias.
- Reglas de integridad: miembro con pagos (como emisor o receptor) no se puede borrar (409);
  borrar el grupo borra sus pagos.
- Frontend: botón "Marcar como pagado" por transferencia en Saldar (bottom sheet con monto
  prellenado y editable), nueva pestaña "Historial" (Saldar · Gastos · Personas · Historial),
  badge "Saldado" en el listado. Mismo estilo volt/cobalt/night.

## No-objetivos
- Editar pagos (solo alta y baja).
- Medios de pago, integraciones, comprobantes o notificaciones.
- Multimoneda o conversión.
- Ajuste de equidad rotando el centavo sobrante (change aparte).
- Crear movimientos personales a partir de pagos o afectar saldo/dashboard.
- Paginación o filtros del historial.

## Áreas afectadas
- backend: modelo nuevo de pago de grupo + migración Alembic; endpoints
  `POST/DELETE /api/v1/grupos/{id}/pagos`; `liquidacion_service` (pagos en el balance);
  `grupo_service` (alta/baja de pago, regla de borrado de miembro, historial, estado
  saldado); schemas de detalle y listado.
- frontend: `GrupoDetalle.tsx` (acción en Saldar, pestaña Historial, bottom sheet de pago),
  `Grupos.tsx` (badge Saldado), `useGrupos.ts`, componentes en `components/grupos/`.
- dominio: grupos
