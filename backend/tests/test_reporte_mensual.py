"""
Tests del change reportes-comparativos.

Usan la Postgres local (backend/.env, docker localhost:5433): hacen falta
``timezone()`` y ``FILTER``. Cada test crea sus usuarios con sufijo único y los
borra al final. "Hoy" se fija parcheando ``app.core.fechas.ahora_utc``.
"""

import random
import uuid
from calendar import monthrange
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

import pytest
from sqlalchemy import delete

from app.core.limiter import limiter
from app.core.security import create_access_token
from app.db.session import AsyncSessionLocal
from app.main import app
from app.models.movement import Movement, TipoMovimiento
from app.models.user import User

MENSUAL = "/api/v1/users/me/reports/monthly"
VIEJO = "/api/v1/users/me/reports"
SUMMARY = "/api/v1/dashboard/summary"

ART = timezone(timedelta(hours=-3))
E, I = TipoMovimiento.EGRESO, TipoMovimiento.INGRESO


def art(anio, mes, dia, hora=12, minuto=0, segundo=0, micro=0) -> datetime:
    return datetime(anio, mes, dia, hora, minuto, segundo, micro, tzinfo=ART)


# ── Fixtures ────────────────────────────────────────────────────
@pytest.fixture(autouse=True)
def _no_rate_limit():
    prev = limiter.enabled
    limiter.enabled = False
    yield
    limiter.enabled = prev


@pytest.fixture
def fijar_hoy(monkeypatch):
    def _fijar(momento: datetime) -> None:
        utc = momento.astimezone(timezone.utc)
        monkeypatch.setattr("app.core.fechas.ahora_utc", lambda: utc)
    return _fijar


@pytest.fixture
async def crear_usuario():
    """Crea usuarios de test y al final borra solo esos (y sus movimientos)."""
    ids: list[int] = []

    async def _crear() -> User:
        tag = uuid.uuid4().hex
        async with AsyncSessionLocal() as db:
            user = User(nombre="T", apellido="", telefono=None,
                        email=f"rep-{tag}@test.local", google_sub=f"sub-rep-{tag}",
                        moneda_principal="ARS")
            db.add(user)
            await db.commit()
            await db.refresh(user)
        ids.append(user.id)
        return user

    yield _crear
    if ids:
        async with AsyncSessionLocal() as db:
            await db.execute(delete(Movement).where(Movement.usuario_id.in_(ids)))
            await db.execute(delete(User).where(User.id.in_(ids)))
            await db.commit()


@pytest.fixture
async def user(crear_usuario):
    return await crear_usuario()


async def cargar(user: User, *movs: tuple) -> None:
    """``(fecha, tipo, monto[, categoria[, nota]])``"""
    async with AsyncSessionLocal() as db:
        for fecha, tipo, monto, *resto in movs:
            db.add(Movement(
                usuario_id=user.id, tipo=tipo, monto=Decimal(str(monto)), fecha=fecha,
                categoria=resto[0] if resto else "Varios",
                nota=resto[1] if len(resto) > 1 else "algo",
            ))
        await db.commit()


def auth(user: User) -> dict:
    return {"Authorization": f"Bearer {create_access_token({'sub': str(user.id)})}"}


async def pedir(client, user, url=MENSUAL, **params) -> dict:
    r = await client.get(url, params=params, headers=auth(user))
    assert r.status_code == 200, r.text
    return r.json()


# ── Auth, aislamiento y validación de month ─────────────────────
async def test_sin_jwt_401(client):
    assert (await client.get(MENSUAL)).status_code == 401
    assert (await client.get(MENSUAL, params={"month": "abc"})).status_code == 401


async def test_aislamiento_entre_usuarios(client, crear_usuario, fijar_hoy):
    fijar_hoy(art(2026, 12, 21))
    a, b = await crear_usuario(), await crear_usuario()
    movs_a = [
        (art(2026, 12, 3), E, 1000, "Comida", "cafe"),
        (art(2026, 12, 4), I, 50000, "Sueldo", "sueldo"),
        (art(2026, 11, 3), E, 700, "Comida", "cafe"),
    ]
    await cargar(a, *movs_a)
    solo_a = await pedir(client, a)
    summary_a = await pedir(client, a, SUMMARY)
    viejo_a = await pedir(client, a, VIEJO)

    await cargar(
        b,
        (art(2026, 12, 3), E, 777, "Comida", "cafe"),
        (art(2026, 12, 5), E, 77777, "SecretoB", "nota-de-b"),
        (art(2026, 12, 5), I, 77777, "SecretoB", "nota-de-b"),
        (art(2026, 11, 5), E, 7777, "SecretoB", "nota-de-b"),
        (art(2026, 8, 5), I, 7777, "SecretoB", "nota-de-b"),
    )
    assert await pedir(client, a) == solo_a
    assert await pedir(client, a, SUMMARY) == summary_a
    assert await pedir(client, a, VIEJO) == viejo_a

    assert solo_a["balance"] == {"ingresos": 50000, "egresos": 1000, "neto": 49000}
    assert solo_a["ritmo"]["diferencia"] == 300
    assert [m["ahorro"] for m in solo_a["meses"]] == [None] * 4 + [-700, 49000]
    assert solo_a["cambios"]["subas"] == [
        {"categoria": "Comida", "actual": 1000, "anterior": 700, "diferencia": 300}]
    assert solo_a["hormiga"]["grupos"] == [{"nombre": "Cafe", "cantidad": 1, "total": 1000}]

    de_b = await pedir(client, b)
    assert de_b["balance"]["egresos"] == 78554


@pytest.mark.parametrize("month", [
    "2026-13", "2026-00", "2026-1", "abc", "", "1999-12", "2027-01", "0000-01", "9999-12",
    "2026-12-01", " 2026-12", "2026-12\n",
])
async def test_month_invalido_422(client, user, fijar_hoy, month):
    fijar_hoy(art(2026, 12, 21))
    r = await client.get(MENSUAL, params={"month": month}, headers=auth(user))
    assert r.status_code == 422


async def test_month_limites_validos(client, user, fijar_hoy):
    fijar_hoy(art(2026, 12, 21))
    actual = await pedir(client, user, month="2026-12")
    assert (actual["en_curso"], actual["dia_corte"]) == (True, 21)
    minimo = await pedir(client, user, month="2000-01")
    assert (minimo["en_curso"], minimo["dia_corte"]) == (False, 31)
    assert minimo["meses"][0]["mes"] == "1999-08"


async def test_mes_siguiente_es_futuro_segun_art(client, user, fijar_hoy):
    """A las 22:00 ART del 30/11 en UTC ya es diciembre, pero sigue siendo futuro."""
    fijar_hoy(art(2026, 11, 30, 22))
    r = await client.get(MENSUAL, params={"month": "2026-12"}, headers=auth(user))
    assert r.status_code == 422
    fijar_hoy(art(2026, 12, 1, 0))
    assert (await pedir(client, user, month="2026-12"))["dia_corte"] == 1


# ── Corte horario ───────────────────────────────────────────────
async def test_sin_month_a_las_22_del_30_11(client, user, fijar_hoy):
    fijar_hoy(art(2026, 11, 30, 22))
    r = await pedir(client, user)
    assert (r["mes"], r["dia_corte"], r["en_curso"]) == ("2026-11", 30, True)


async def test_summary_sin_fechas_a_las_22_del_30_11(client, user, fijar_hoy):
    fijar_hoy(art(2026, 11, 30, 22))
    r = await pedir(client, user, SUMMARY)
    assert r["periodo"] == {"start_date": "2026-11-01", "end_date": "2026-11-30"}


@pytest.mark.parametrize("momento,en_noviembre", [
    (art(2026, 11, 30, 21, 30), True),
    (art(2026, 11, 30, 23, 59, 59, 500000), True),
    (art(2026, 12, 1, 0), False),
    (art(2026, 11, 1, 0), True),
    (art(2026, 10, 31, 23, 59, 59, 500000), None),  # en ninguno de los dos
])
async def test_corte_horario_en_las_tres_rutas(client, user, fijar_hoy, momento, en_noviembre):
    fijar_hoy(art(2026, 12, 21))
    await cargar(user, (momento, E, 1234))
    nov = 1234 if en_noviembre else 0
    dic = 1234 if en_noviembre is False else 0

    r_nov = await pedir(client, user, month="2026-11")
    r_dic = await pedir(client, user, month="2026-12")
    assert (r_nov["balance"]["egresos"], r_dic["balance"]["egresos"]) == (nov, dic)
    assert (r_nov["hormiga"]["total"], r_dic["hormiga"]["total"]) == (nov, dic)
    assert r_dic["meses"][-2]["egresos"] == nov

    rango_nov = {"start_date": "2026-11-01", "end_date": "2026-11-30"}
    rango_dic = {"start_date": "2026-12-01", "end_date": "2026-12-31"}
    assert (await pedir(client, user, SUMMARY, **rango_nov))["egresos_totales"] == nov
    assert (await pedir(client, user, SUMMARY, **rango_dic))["egresos_totales"] == dic
    for rango, esperado in ((rango_nov, nov), (rango_dic, dic)):
        viejo = await pedir(client, user, VIEJO, **rango)
        assert viejo["balance_neto"]["egresos_total"] == esperado


async def test_dia_del_acumulado_es_art(client, user, fijar_hoy):
    fijar_hoy(art(2026, 12, 21))
    await cargar(user, (art(2026, 12, 5, 21, 30), E, 100), (art(2026, 12, 6, 0), E, 10))
    acumulado = (await pedir(client, user))["ritmo"]["acumulado_actual"]
    assert acumulado[3:7] == [0, 100, 110, 110]


async def test_fecha_maxima_no_rompe(client, user):
    await pedir(client, user, SUMMARY, start_date="2026-01-01", end_date="9999-12-31")
    await pedir(client, user, VIEJO, start_date="9999-12-01", end_date="9999-12-31")


# ── Tramo comparable y acumulados ───────────────────────────────
async def test_en_curso_no_compara_lo_posterior_al_corte(client, user, fijar_hoy):
    fijar_hoy(art(2026, 12, 21, 21, 30))
    await cargar(
        user,
        (art(2026, 11, 21, 23, 59), E, 1000, "Comida"),
        (art(2026, 11, 22, 0), E, 50, "Comida"),
        (art(2026, 11, 25), E, 9000, "Ropa"),
        (art(2026, 12, 21, 21, 30), E, 1500, "Comida"),
    )
    r = await pedir(client, user)
    assert r["dia_corte"] == 21 and r["hay_comparacion"] is True
    assert r["ritmo"]["egresos_comparables"] == 1000
    assert r["ritmo"]["diferencia"] == 500
    assert r["cambios"] == {
        "subas": [{"categoria": "Comida", "actual": 1500, "anterior": 1000, "diferencia": 500}],
        "bajas": [],
    }
    anterior = r["ritmo"]["acumulado_anterior"]
    assert len(anterior) == 30
    assert (anterior[20], anterior[21], anterior[24], anterior[29]) == (1000, 1050, 10050, 10050)
    assert len(r["ritmo"]["acumulado_actual"]) == 21


@pytest.mark.parametrize("dia", [28, 29, 30, 31])
async def test_marzo_en_curso_contra_febrero_completo(client, user, fijar_hoy, dia):
    fijar_hoy(art(2026, 3, dia))
    await cargar(user, (art(2026, 2, 28, 23, 30), E, 300), (art(2026, 1, 31), E, 9999),
                 (art(2026, 3, 1), E, 100))
    r = await pedir(client, user)
    assert r["dia_corte"] == dia
    assert r["ritmo"]["egresos_comparables"] == 300
    assert r["ritmo"]["diferencia"] == -200
    assert len(r["ritmo"]["acumulado_anterior"]) == 28
    assert len(r["ritmo"]["acumulado_actual"]) == dia


async def test_febrero_bisiesto_en_el_tramo(client, user, fijar_hoy):
    fijar_hoy(art(2028, 3, 30))
    await cargar(user, (art(2028, 2, 29, 23), E, 300), (art(2028, 3, 1), E, 100))
    r = await pedir(client, user)
    assert r["ritmo"]["egresos_comparables"] == 300
    assert len(r["ritmo"]["acumulado_anterior"]) == 29


async def test_febrero_cerrado_contra_enero_completo(client, user, fijar_hoy):
    fijar_hoy(art(2026, 12, 21))
    await cargar(
        user, (art(2026, 1, 5), E, 100, "Comida"), (art(2026, 1, 29), E, 200, "Comida"),
        (art(2026, 1, 31, 23, 30), E, 400, "Ropa"), (art(2026, 2, 28, 23, 30), E, 1000, "Comida"),
    )
    r = await pedir(client, user, month="2026-02")
    assert (r["en_curso"], r["dia_corte"]) == (False, 28)
    assert r["ritmo"]["egresos_comparables"] == 700
    assert r["ritmo"]["diferencia"] == 300
    assert len(r["ritmo"]["acumulado_anterior"]) == 31
    assert r["cambios"]["bajas"] == [
        {"categoria": "Ropa", "actual": 0, "anterior": 400, "diferencia": -400}]
    assert r["cambios"]["subas"][0]["diferencia"] == 700


async def test_acumulado_coincide_con_cabecera_y_es_monotono(client, user, fijar_hoy):
    fijar_hoy(art(2026, 12, 21))
    await cargar(user, (art(2026, 12, 2), E, "0.10"), (art(2026, 12, 2), E, "0.20"),
                 (art(2026, 12, 9), E, "1234.56"), (art(2026, 12, 9), I, 9000))
    r = await pedir(client, user)
    acumulado = r["ritmo"]["acumulado_actual"]
    assert acumulado == [0] + [0.3] * 7 + [1234.86] * 13
    assert acumulado[-1] == r["balance"]["egresos"]


# ── Serie de 6 meses ────────────────────────────────────────────
async def test_serie_cruza_el_anio_y_marca_meses_vacios(client, user, fijar_hoy):
    fijar_hoy(art(2026, 12, 21))
    await cargar(
        user,
        (art(2025, 8, 31, 23, 59), E, 9999),  # fuera de la serie
        (art(2025, 9, 1, 0), E, 10),
        (art(2025, 11, 10), I, 500), (art(2025, 11, 10), E, 500),  # ahorro 0, con datos
        (art(2026, 1, 10), E, 800), (art(2026, 1, 10), I, 300),
        (art(2026, 2, 10), E, 1),
        (art(2026, 3, 1, 0), E, 9999),  # posterior al elegido
    )
    r = await pedir(client, user, month="2026-02")
    assert r["meses"] == [
        {"mes": "2025-09", "ingresos": 0, "egresos": 10, "ahorro": -10},
        {"mes": "2025-10", "ingresos": 0, "egresos": 0, "ahorro": None},
        {"mes": "2025-11", "ingresos": 500, "egresos": 500, "ahorro": 0},
        {"mes": "2025-12", "ingresos": 0, "egresos": 0, "ahorro": None},
        {"mes": "2026-01", "ingresos": 300, "egresos": 800, "ahorro": -500},
        {"mes": "2026-02", "ingresos": 0, "egresos": 1, "ahorro": -1},
    ]


# ── Sin comparación ─────────────────────────────────────────────
@pytest.mark.parametrize("previos", [
    [],
    [(art(2026, 11, 5), I, 5000)],
    [(art(2026, 11, 22, 0), E, 5000)],
])
async def test_sin_egresos_comparables_no_hay_comparacion(client, user, fijar_hoy, previos):
    fijar_hoy(art(2026, 12, 21))
    await cargar(user, (art(2026, 12, 3), E, 1000), *previos)
    r = await pedir(client, user)
    assert r["hay_comparacion"] is False
    assert r["ritmo"]["diferencia"] is None and r["ritmo"]["egresos_comparables"] is None
    assert r["ritmo"]["acumulado_anterior"] == []
    assert r["cambios"] == {"subas": [], "bajas": []}
    assert r["ritmo"]["acumulado_actual"][-1] == 1000


async def test_mes_sin_egresos(client, user, fijar_hoy):
    fijar_hoy(art(2026, 12, 21))
    await cargar(user, (art(2026, 11, 3), E, 1000), (art(2026, 12, 3), I, 1000))
    r = await pedir(client, user)
    assert r["hay_comparacion"] is False
    assert r["cambios"] == {"subas": [], "bajas": []}
    h = r["hormiga"]
    assert (h["total"], h["cantidad"], h["porcentaje"], h["grupos"], h["resto"]) == (0, 0, 0, [], None)


async def test_usuario_sin_movimientos(client, user, fijar_hoy):
    fijar_hoy(art(2026, 12, 21))
    r = await pedir(client, user)
    assert r["balance"] == {"ingresos": 0, "egresos": 0, "neto": 0}
    assert r["ritmo"]["acumulado_actual"] == [0] * 21
    assert all(m["ahorro"] is None for m in r["meses"]) and len(r["meses"]) == 6


# ── Qué cambió ──────────────────────────────────────────────────
async def test_cambios_ignora_ingresos_de_igual_categoria(client, user, fijar_hoy):
    fijar_hoy(art(2026, 12, 21))
    await cargar(
        user, (art(2026, 11, 3), E, 100, "Regalos"), (art(2026, 12, 3), E, 150, "Regalos"),
        (art(2026, 11, 3), I, 90000, "Regalos"), (art(2026, 12, 3), I, 10, "Regalos"),
        (art(2026, 12, 3), I, 10, "SoloIngreso"),
    )
    assert (await pedir(client, user))["cambios"] == {
        "subas": [{"categoria": "Regalos", "actual": 150, "anterior": 100, "diferencia": 50}],
        "bajas": [],
    }


async def test_cambios_top_3_ordenado(client, user, fijar_hoy):
    fijar_hoy(art(2026, 12, 21))
    pares = {"S1": (0, 40), "S2": (10, 500), "S3": (100, 120), "S4": (5, 305),
             "B1": (900, 0), "B2": (50, 40), "B3": (300, 100), "B4": (70, 20), "Igual": (33, 33)}
    movs = []
    for categoria, (antes, ahora) in pares.items():
        if antes:
            movs.append((art(2026, 11, 4), E, antes, categoria))
        if ahora:
            movs.append((art(2026, 12, 4), E, ahora, categoria))
    await cargar(user, *movs)
    cambios = (await pedir(client, user))["cambios"]
    assert [(c["categoria"], c["diferencia"]) for c in cambios["subas"]] == [
        ("S2", 490), ("S4", 300), ("S1", 40)]
    assert [(c["categoria"], c["diferencia"]) for c in cambios["bajas"]] == [
        ("B1", -900), ("B3", -200), ("B4", -50)]
    assert cambios["bajas"][0]["actual"] == 0


async def test_cambios_empate_por_nombre(client, user, fijar_hoy):
    fijar_hoy(art(2026, 12, 21))
    await cargar(user, (art(2026, 11, 4), E, 1, "Base"), (art(2026, 12, 4), E, 1, "Base"),
                 *[(art(2026, 12, 4), E, 50, c) for c in ("D", "B", "C", "A")])
    assert [c["categoria"] for c in (await pedir(client, user))["cambios"]["subas"]] == ["A", "B", "C"]


# ── Gastos hormiga ──────────────────────────────────────────────
async def test_hormiga_limite_estricto(client, user, fijar_hoy):
    fijar_hoy(art(2026, 12, 21))
    await cargar(user, (art(2026, 12, 3), E, "4999.99"), (art(2026, 12, 3), E, "5000.00"),
                 (art(2026, 12, 3), E, "5000.01"), (art(2026, 12, 3), I, 10))
    h = (await pedir(client, user))["hormiga"]
    assert (h["limite"], h["total"], h["cantidad"]) == (5000, 4999.99, 1)


async def test_hormiga_porcentaje_sobre_egresos(client, user, fijar_hoy):
    fijar_hoy(art(2026, 12, 21))
    await cargar(user, (art(2026, 12, 3), E, 2000), (art(2026, 12, 3), E, 8000),
                 (art(2026, 12, 3), I, 100000))
    assert (await pedir(client, user))["hormiga"]["porcentaje"] == 20


async def test_hormiga_agrupa_variantes_y_notas_automaticas(client, user, fijar_hoy):
    fijar_hoy(art(2026, 12, 21))
    dia = art(2026, 12, 3)
    await cargar(
        user,
        (dia, E, 100, "Comida", "Café"), (dia, E, 100, "Bebidas", "cafe"),
        (dia, E, 100, "Comida", " CAFÉ "),
        (dia, E, 10, "Ropa", None), (dia, E, 10, "Ropa", "   "),
        (dia, E, 10, "Ropa", "Gasto 5000.0 en Ropa"),
        (dia, E, 10, "Ropa", "Comprobante MP: $10.00 en Ropa"), (dia, E, 10, "Otra", "ropa"),
        (dia, E, 7, "X", "pan  de   caña"), (dia, E, 3, "X", "Pan de cana"),
    )
    h = (await pedir(client, user))["hormiga"]
    grupos = {g["nombre"].lower(): (g["cantidad"], g["total"]) for g in h["grupos"]}
    assert (h["grupos"][0]["cantidad"], h["grupos"][0]["total"]) == (3, 300)
    assert h["grupos"][0]["nombre"].lower() in ("café", "cafe")
    assert grupos["ropa"] == (5, 50)
    assert grupos["pan de caña"] == (1, 7) and grupos["pan de cana"] == (1, 3)
    assert (h["cantidad"], h["total"], h["resto"]) == (10, 360, None)


async def test_hormiga_cinco_grupos_y_resto(client, user, fijar_hoy):
    fijar_hoy(art(2026, 12, 21))
    montos = {"a": "700.10", "b": "600.20", "c": "500.30", "d": "400.40", "e": "300.50",
              "f": "200.60", "g": "100.70"}
    await cargar(user, *[(art(2026, 12, 3), E, m, "X", n) for n, m in montos.items()],
                 (art(2026, 12, 3), E, "0.01", "X", "g"))
    h = (await pedir(client, user))["hormiga"]
    assert [g["nombre"] for g in h["grupos"]] == ["A", "B", "C", "D", "E"]
    assert h["resto"] == {"cantidad": 3, "total": 301.31}
    filas = h["grupos"] + [h["resto"]]
    assert sum(Decimal(str(f["total"])) for f in filas) == Decimal(str(h["total"])) == Decimal("2802.81")
    assert sum(f["cantidad"] for f in filas) == h["cantidad"] == 8


# ── Forma de las respuestas ─────────────────────────────────────
async def test_respuesta_sin_metricas_eliminadas(client, user, fijar_hoy):
    fijar_hoy(art(2026, 12, 21))
    r = await pedir(client, user)
    assert set(r) == {"mes", "en_curso", "dia_corte", "hay_comparacion", "balance",
                      "ritmo", "meses", "cambios", "hormiga"}


async def test_reporte_viejo_mismas_claves_y_dias(client, user, fijar_hoy):
    fijar_hoy(art(2026, 11, 30, 22))
    await cargar(user, (art(2026, 11, 30, 21, 30), E, 3000), (art(2026, 10, 31, 0), E, 6000),
                 (art(2026, 10, 30, 12), E, 100))
    r = await pedir(client, user, VIEJO)
    assert set(r) == {"ok", "balance_neto", "tasa_ahorro", "gasto_promedio_diario",
                      "top_categorias", "gastos_hormiga", "mayor_crecimiento", "periodo"}
    assert r["gasto_promedio_diario"] == {"promedio": 300, "dias_periodo": 30}
    assert r["periodo"] == {"start_date": "2026-10-31", "end_date": "2026-11-30"}
    # Período anterior: los 30 días previos (1/10 a 30/10) → 100 a 9000
    assert r["mayor_crecimiento"]["porcentaje"] == 8900


def test_openapi_marca_solo_el_viejo_como_deprecado():
    paths = app.openapi()["paths"]
    assert paths[VIEJO]["get"]["deprecated"] is True
    assert "deprecated" not in paths[MENSUAL]["get"]


# ── Consistencia entre rutas ────────────────────────────────────
async def test_reporte_coincide_con_summary_y_con_calculo_propio(client, user, fijar_hoy):
    """Datos al azar (semilla fija), con muchas horas cerca de los cortes."""
    fijar_hoy(art(2026, 12, 21, 23))
    rnd = random.Random(7)
    base = art(2026, 6, 1, 0)
    fin = art(2026, 12, 21, 23)
    movs = []
    for _ in range(400):
        dia = base + timedelta(days=rnd.randrange((fin - base).days + 1))
        fecha = min(dia + timedelta(hours=rnd.choice([0, 1, 12, 20, 21, 22, 23]), minutes=rnd.randrange(60)), fin)
        movs.append((fecha, rnd.choice([E, E, E, I]), Decimal(rnd.randrange(1, 900000)) / 100,
                     rnd.choice(["Comida", "Ropa", "Transporte", "Salud"]), rnd.choice(["café", "Cafe", None, "pan"])))
    await cargar(user, *movs)

    def suma(tipo, anio, mes, hasta=31, filtro=lambda m: True):
        return float(sum((m[2] for m in movs if m[1] == tipo and filtro(m)
                          and (m[0].year, m[0].month) == (anio, mes) and m[0].day <= hasta), Decimal(0)))

    for mes in range(7, 13):
        r = await pedir(client, user, month=f"2026-{mes:02d}")
        ultimo = monthrange(2026, mes)[1]
        s = await pedir(client, user, SUMMARY, start_date=date(2026, mes, 1).isoformat(),
                        end_date=date(2026, mes, ultimo).isoformat())
        assert r["balance"]["ingresos"] == s["ingresos_totales"] == suma(I, 2026, mes)
        assert r["balance"]["egresos"] == s["egresos_totales"] == suma(E, 2026, mes)
        assert r["balance"]["neto"] == pytest.approx(s["saldo_periodo"], abs=0.005)
        assert r["meses"][-1]["egresos"] == r["balance"]["egresos"] == r["ritmo"]["acumulado_actual"][-1]

        corte = 21 if mes == 12 else 31
        comparable = suma(E, 2026, mes - 1, corte)
        assert r["ritmo"]["egresos_comparables"] == comparable
        actual_cat = {c["name"]: c["value"] for c in s["gastos_por_categoria"]}
        for c in r["cambios"]["subas"] + r["cambios"]["bajas"]:
            assert c["actual"] == actual_cat.get(c["categoria"], 0)
            assert c["anterior"] == suma(E, 2026, mes - 1, corte, lambda m: m[3] == c["categoria"])
        assert r["hormiga"]["total"] == suma(E, 2026, mes, filtro=lambda m: m[2] < 5000)
        for i, m in enumerate(r["meses"]):
            if mes - 5 + i >= 6:
                assert m["egresos"] == suma(E, 2026, mes - 5 + i)
