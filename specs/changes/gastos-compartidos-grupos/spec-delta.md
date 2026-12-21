# Spec delta — Gastos compartidos en grupos (fase 1)

## Requisitos

### Acceso y propiedad
- Todos los endpoints de `/api/v1/grupos` requieren `Authorization: Bearer <jwt>`; sin token
  o inválido → 401. El dueño se deriva solo del JWT; ningún endpoint acepta id de usuario.
- Un grupo solo es visible y modificable por su dueño. Grupo, miembro o gasto ajeno o
  inexistente → 404 con el mismo mensaje (IDOR-safe). Un miembro o gasto de otro grupo
  usado en la URL o en el body → 404/422, nunca se mezclan datos entre grupos.
- Las mutaciones están limitadas por rate limit, como en movimientos.

### Grupos
- `POST /grupos` `{ nombre (1–100), moneda: "USD" | "ARS" | "BRL" }` → 201 con el grupo.
- `GET /grupos` → grupos del usuario con `id, nombre, moneda, cantidad_miembros, total_gastado`.
- `GET /grupos/{id}` → detalle: datos del grupo, miembros, gastos (más recientes primero,
  cada uno con sus participantes) y el resumen calculado (ver abajo).
- `PUT /grupos/{id}` permite cambiar `nombre`; `moneda` solo si el grupo no tiene gastos,
  si tiene → 409.
- `DELETE /grupos/{id}` borra el grupo con sus miembros, gastos y participaciones, aunque
  tenga gastos (el frontend pide confirmación).

### Miembros
- `POST /grupos/{id}/miembros` `{ nombre (1–60) }` → 201. Nombres únicos dentro del grupo
  (sin distinguir mayúsculas ni espacios extremos); duplicado → 409.
- `DELETE /grupos/{id}/miembros/{miembro_id}`: si el miembro es pagador o participante de
  algún gasto → 409 con mensaje legible; si no, se borra.
- El miembro es un nombre libre sin cuenta; el modelo admite a futuro un vínculo opcional a
  un usuario, sin exponerlo en esta fase.
- Un miembro nuevo no se agrega a los gastos ya existentes.

### Gastos
- `POST /grupos/{id}/gastos` `{ pagador_id, monto > 0 (2 decimales), descripcion (1–100),
  fecha (opcional, default hoy) }` → 201. `pagador_id` debe ser miembro del grupo. Los
  participantes iniciales son todos los miembros actuales del grupo.
- `DELETE /grupos/{id}/gastos/{gasto_id}` → borra el gasto y sus participaciones.
- No se edita monto, descripción, fecha ni pagador en esta fase.
- Todos los montos están en la moneda del grupo. Un miembro puede tener muchos gastos.
- Los gastos de grupo no crean movimientos personales ni afectan saldo ni dashboard.

### Participación
- `PUT /grupos/{id}/gastos/{gasto_id}/participantes/{miembro_id}` marca al miembro como
  participante (idempotente). `DELETE` en la misma ruta lo desmarca (idempotente si ya no
  participaba).
- Desmarcar al último participante de un gasto → 422; el gasto conserva ≥ 1 participante.
- El pagador puede no participar (pagó pero no consume).
- Gasto o miembro de otro grupo → 404.

### Resumen y liquidación (siempre calculado, nunca persistido)
- `total_gastado` = suma de los gastos del grupo.
- Cada gasto se divide en partes iguales entre **sus participantes**.
- Por miembro: `pagado` (total), lista de sus gastos pagados, `parte` (suma de lo que le
  corresponde en los gastos donde participa) y `balance = pagado - parte` (positivo = le
  deben, negativo = debe).
- Redondeo: los cálculos se hacen en centavos enteros; el sobrante de cada gasto se
  reparte de a 1 centavo entre sus participantes por orden de alta, de modo que la suma de
  partes = total y la suma de balances = 0 exacto.
- Liquidación con compensación a nivel grupo: se empareja repetidamente al mayor deudor con
  el mayor acreedor, transfiriendo el mínimo de ambos montos, hasta saldar. Empates se
  resuelven por orden de alta del miembro.
- Cada transferencia se expresa como `{ de, para, monto }` (ej. "Juan → Martín 2.000").
- Grupo sin miembros o sin gastos → total 0 y sin transferencias.

### Frontend
- La navbar flotante inferior suma la pestaña "Grupos" (3 ítems).
- Listado: grupos con nombre, moneda y total gastado; acción para crear grupo (nombre +
  moneda USD/ARS/BRL). Estado vacío con llamada a crear el primero.
- Detalle: total gastado, resumen de deudas ("Juan → Martín $ 2.000"), desglose por
  miembro (pagado, items, parte, balance), checklist de participación por miembro y lista
  de gastos.
- Formularios para renombrar el grupo, cambiar moneda (solo sin gastos), borrar grupo (con
  confirmación), agregar/quitar miembro y agregar/borrar gasto (pagador elegido de los
  miembros). Tras cada cambio el detalle se recalcula; los errores del backend se muestran.
- Montos formateados con la moneda del grupo. Mismo sistema visual volt/night.

## Criterios de aceptación
- [ ] Ejemplo del usuario: grupo con Pepito, Martín, Ana y Juan (alta en ese orden), todos
  participan; Pepito paga 5000 y Martín 9000 → total 14000, parte 3500 c/u; balances
  +1500, +5500, -3500, -3500; transferencias exactamente: Ana→Martín 3500,
  Juan→Martín 2000, Juan→Pepito 1500.
- [ ] Participación parcial: mismo grupo; Pepito paga "coca" 4000 (participan los 4) y
  Martín paga "empanadas" 9000 con Ana desmarcada → partes Pepito 4000, Martín 4000,
  Ana 1000, Juan 4000; balances 0, +5000, -1000, -4000; transferencias exactamente:
  Juan→Martín 4000, Ana→Martín 1000.
- [ ] Pagador que no participa: Pepito paga 3000 y se desmarca → parte 1000 para Martín,
  Ana y Juan; Pepito +3000.
- [ ] Desmarcar al último participante de un gasto → 422 y el gasto no cambia.
- [ ] Un miembro agregado después de un gasto no figura como participante de ese gasto.
- [ ] Un miembro con varios gastos ("coca", "pizza") muestra ambos items y su pagado suma.
- [ ] 100 entre 3 participantes: partes 33,34 / 33,33 / 33,33 (por orden de alta), suman
  100,00 exacto, balances suman 0 y las transferencias cierran sin residuo.
- [ ] Usuario A recibe 404 al leer, editar o borrar grupo, miembro, gasto o participación de B.
- [ ] Endpoints de grupos sin token → 401.
- [ ] Crear grupo con moneda distinta de USD/ARS/BRL → 422; monto ≤ 0 → 422.
- [ ] Gasto con `pagador_id` de otro grupo → rechazado, no se crea.
- [ ] Cambiar moneda de un grupo con gastos → 409; sin gastos → OK. Renombrar → OK.
- [ ] Borrar miembro pagador o participante de algún gasto → 409; sin gastos → se borra.
- [ ] Miembro duplicado en el mismo grupo ("ana" vs "Ana ") → 409.
- [ ] Borrar un grupo con gastos lo elimina con todo; el frontend pide confirmación antes.
- [ ] Ningún balance ni transferencia se guarda en base; los gastos de grupo no alteran
  saldo, movimientos ni dashboard.
- [ ] La migración aplica y revierte sin tocar tablas existentes.
- [ ] La navbar muestra "Grupos" y desde ahí se crea un grupo, se agregan miembros y gastos,
  se marca/desmarca participación y se ve el resumen de deudas.
