# models package — importa todos los modelos para que las relaciones por
# nombre ("User", "Grupo", ...) se resuelvan sin importar el orden de import.
from app.models.user import User  # noqa: F401
from app.models.movement import Movement  # noqa: F401
from app.models.grupo import (  # noqa: F401
    GastoCompartido,
    GastoParticipante,
    Grupo,
    GrupoMiembro,
    GrupoPago,
)
