# Movimientos — spec vigente

- El saldo se calcula siempre por agregación; nunca se persiste.
- `POST /api/v1/movimientos` recibe `{ "texto": string }` (1–500 chars):
  - Pasa por `analyze_hybrid_message`; si resulta INGRESO/EGRESO con monto > 0, crea el
    movimiento para el usuario del JWT → 201 con el movimiento creado, y dispara
    `update_dashboard`.
  - Texto no interpretable u otra intención (CANCELAR, consulta de saldo) → 422 con mensaje
    legible; no crea nada.
- `PUT /api/v1/movimientos/{id}`, `DELETE /api/v1/movimientos/{id}`,
  `DELETE /api/v1/movimientos/reset`: requieren JWT; movimiento ajeno o inexistente → 404
  (IDOR-safe); el reset solo afecta al usuario del token.
