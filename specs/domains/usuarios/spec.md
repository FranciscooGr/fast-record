# Usuarios y autenticación — spec vigente

## Login con Google
- `POST /api/v1/auth/google` recibe `{ "id_token": string }`.
  - Valida firma, expiración, `iss` de Google, `aud == GOOGLE_CLIENT_ID` y `email_verified`.
  - Token inválido → 401 sin detalle del motivo. Rate limited.
  - Busca usuario por `google_sub`; si no existe lo crea con `email`, `nombre`/`apellido`
    del token (defaults si faltan), `moneda_principal = ARS`, sin `telefono`.
  - Email ya registrado bajo otro `google_sub` → 409 "El email ya está asociado a otra
    cuenta". No se vinculan cuentas.
  - Responde `{ access_token, token_type: "bearer", usuario: { nombre, apellido, email, moneda_principal } }`;
    no expone `id` interno ni `google_sub`.

## Sesión
- JWT propio con `sub` = id del usuario y `exp` ~10 años (sesión "para siempre", sin
  refresh token), firmado con `SECRET_KEY`. Riesgo aceptado: un token robado sigue válido
  hasta rotar `SECRET_KEY`.
- Todos los endpoints web requieren `Authorization: Bearer <jwt>`; sin token o inválido → 401.
  El usuario se deriva solo del JWT; ningún endpoint web acepta `public_id` ni id de usuario.
- Ni tokens de Google ni JWT se escriben en logs.

## Modelo
- `google_sub` y `email` únicos (nullable para usuarios de WhatsApp).
- `telefono` opcional, único cuando existe. `apellido` opcional.
- `public_id` se conserva sin uso web.
- `GET /usuarios/{telefono}` (legado del bot) sigue sin cambios.
