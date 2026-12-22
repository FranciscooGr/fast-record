"""
Fechas en hora de Argentina (ART).

Define a qué día y mes pertenece cada movimiento y qué día es hoy. Se usa un
offset fijo en vez de ``zoneinfo`` para no depender de ``tzdata``: si Argentina
volviera al horario de verano, hay que cambiar este módulo.
"""

from calendar import monthrange
from datetime import date, datetime, time, timedelta, timezone

from sqlalchemy import Date, cast, func, literal_column
from sqlalchemy.sql import ColumnElement

AR_OFFSET_HORAS = -3
AR_TZ = timezone(timedelta(hours=AR_OFFSET_HORAS))

# Va como literal y no como parámetro: con binds distintos en SELECT y GROUP BY
# Postgres rechaza la consulta. Y como INTERVAL, porque el offset en texto
# ('-03:00') usa la convención POSIX, con el signo invertido.
_AR_INTERVALO = literal_column(f"INTERVAL '{AR_OFFSET_HORAS} hours'")


def ahora_utc() -> datetime:
    """Único punto que lee el reloj (los tests lo parchean)."""
    return datetime.now(timezone.utc)


def hoy_ar() -> date:
    """Día actual en Argentina."""
    return ahora_utc().astimezone(AR_TZ).date()


def rango_dias(desde: date, hasta: date) -> tuple[datetime, datetime]:
    """Límites ``[inicio, fin)`` que cubren los días ART ``desde``..``hasta``."""
    if hasta == date.max:
        hasta -= timedelta(days=1)  # date.max + 1 día no existe
    inicio = datetime.combine(desde, time.min, tzinfo=AR_TZ)
    fin = datetime.combine(hasta + timedelta(days=1), time.min, tzinfo=AR_TZ)
    return inicio, fin


def primer_dia_mes(dia: date) -> date:
    return dia.replace(day=1)


def ultimo_dia_mes(dia: date) -> date:
    return dia.replace(day=monthrange(dia.year, dia.month)[1])


def sumar_meses(dia: date, meses: int) -> date:
    """Primer día del mes que está a ``meses`` meses del mes de ``dia``."""
    indice = dia.year * 12 + (dia.month - 1) + meses
    return date(indice // 12, indice % 12 + 1, 1)


def dia_ar(columna: ColumnElement[datetime]) -> ColumnElement[date]:
    """Expresión SQL con el día ART de una columna ``timestamptz``."""
    return cast(func.timezone(_AR_INTERVALO, columna), Date)
