"""users google auth

Agrega login con Google a ``users``:
  - ``email`` y ``google_sub`` (nullable, unique, index).
  - ``telefono`` y ``apellido`` pasan a nullable (usuarios Google no tienen teléfono).

Reconciliación de drift (idempotente): la migración inicial no incluía
``users.public_id`` (+ índice único) ni el índice ``ix_movements_fecha``, aunque el
modelo sí los declara. Se crean con ``IF NOT EXISTS`` para que esta revisión funcione
tanto en bases que ya los tienen como en las que no. El downgrade NO los elimina
(no pertenecen a este cambio).

DOWNGRADE: volver ``telefono`` a NOT NULL falla si existen usuarios creados por Google
(``telefono IS NULL``). Revertir requiere borrar antes esos usuarios (y sus movimientos).

Revision ID: 11ff1d7df372
Revises: 5093928fec60
Create Date: 2026-12-20 21:42:16.661023
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '11ff1d7df372'
down_revision: Union[str, None] = '5093928fec60'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # ── Drift previo (idempotente) ──────────────────────────────
    op.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS public_id VARCHAR(8)")
    op.execute(
        "CREATE UNIQUE INDEX IF NOT EXISTS ix_users_public_id ON users (public_id)"
    )
    op.execute("CREATE INDEX IF NOT EXISTS ix_movements_fecha ON movements (fecha)")

    # ── Google auth ─────────────────────────────────────────────
    op.add_column('users', sa.Column('email', sa.String(length=255), nullable=True))
    op.add_column('users', sa.Column('google_sub', sa.String(length=255), nullable=True))
    op.alter_column('users', 'apellido',
               existing_type=sa.VARCHAR(length=100),
               nullable=True)
    op.alter_column('users', 'telefono',
               existing_type=sa.VARCHAR(length=20),
               nullable=True)
    op.create_index(op.f('ix_users_email'), 'users', ['email'], unique=True)
    op.create_index(op.f('ix_users_google_sub'), 'users', ['google_sub'], unique=True)


def downgrade() -> None:
    op.drop_index(op.f('ix_users_google_sub'), table_name='users')
    op.drop_index(op.f('ix_users_email'), table_name='users')
    # Falla si hay usuarios Google (telefono NULL): borrarlos antes.
    op.alter_column('users', 'telefono',
               existing_type=sa.VARCHAR(length=20),
               nullable=False)
    op.execute("UPDATE users SET apellido = '' WHERE apellido IS NULL")
    op.alter_column('users', 'apellido',
               existing_type=sa.VARCHAR(length=100),
               nullable=False)
    op.drop_column('users', 'google_sub')
    op.drop_column('users', 'email')
