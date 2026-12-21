# Decisiones de negocio

## Movimientos

### Saldo siempre calculado
El saldo nunca se guarda: se calcula sumando ingresos y restando egresos de los movimientos.

### Carga por texto desde la app
Desde la app solo se registran ingresos y egresos escritos en texto libre; cancelar o
consultar saldo por texto todavía no está soportado.

## Usuarios

### Acceso solo con Google
La app web se usa solo iniciando sesión con Google; el acceso por link con identificador
público quedó abandonado.

### Sin vinculación de cuentas
Los usuarios previos de WhatsApp no se vinculan con cuentas de Google. Un email ya
registrado con otra cuenta de Google no puede volver a usarse.

### Sesión permanente
La sesión no vence en la práctica (unos 10 años); para invalidar todas las sesiones hay que
rotar la clave de firma.
