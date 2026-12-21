"""
Tests del change gastos-compartidos-grupos.

Unit puros del servicio de liquidación + API contra la Postgres local
(backend/.env, docker localhost:5433). Cada test crea usuarios con tag
único y los borra (con sus grupos) al final. Rate limiter desactivado.
"""

import uuid
from decimal import Decimal

import pytest
from sqlalchemy import delete, func, select

from app.core.limiter import limiter
from app.core.security import create_access_token
from app.db.session import AsyncSessionLocal
from app.models.grupo import GastoCompartido, GastoParticipante, Grupo
from app.models.movement import Movement
from app.models.user import User
from app.services.liquidacion_service import GastoIn, MiembroIn, calcular_resumen

BASE = "/api/v1/grupos"


# ── Unit: liquidación ───────────────────────────────────────────
P, M, A, J = (MiembroIn(1, "Pepito"), MiembroIn(2, "Martín"),
              MiembroIn(3, "Ana"), MiembroIn(4, "Juan"))
TODOS = [P, M, A, J]


def _tr(res):
    return [(t.de, t.para, t.monto) for t in res.transferencias]


def _by(res, attr):
    return {m.nombre: getattr(m, attr) for m in res.miembros}


def test_liq_ejemplo_usuario():
    ids = (1, 2, 3, 4)
    r = calcular_resumen(TODOS, [GastoIn(1, "a", Decimal("5000"), 1, ids),
                                 GastoIn(2, "b", Decimal("9000"), 2, ids)])
    assert r.total_gastado == 14000
    assert set(_by(r, "parte").values()) == {3500}
    assert _by(r, "balance") == {"Pepito": 1500, "Martín": 5500, "Ana": -3500, "Juan": -3500}
    assert _tr(r) == [("Ana", "Martín", 3500), ("Juan", "Martín", 2000),
                      ("Juan", "Pepito", 1500)]


def test_liq_participacion_parcial():
    r = calcular_resumen(TODOS, [GastoIn(1, "coca", Decimal("4000"), 1, (1, 2, 3, 4)),
                                 GastoIn(2, "empanadas", Decimal("9000"), 2, (1, 2, 4))])
    assert _by(r, "parte") == {"Pepito": 4000, "Martín": 4000, "Ana": 1000, "Juan": 4000}
    assert _by(r, "balance") == {"Pepito": 0, "Martín": 5000, "Ana": -1000, "Juan": -4000}
    assert _tr(r) == [("Juan", "Martín", 4000), ("Ana", "Martín", 1000)]


def test_liq_pagador_no_participa():
    r = calcular_resumen(TODOS, [GastoIn(1, "x", Decimal("3000"), 1, (2, 3, 4))])
    assert _by(r, "parte") == {"Pepito": 0, "Martín": 1000, "Ana": 1000, "Juan": 1000}
    assert _by(r, "balance")["Pepito"] == 3000


def test_liq_varios_items_mismo_pagador():
    r = calcular_resumen(TODOS, [GastoIn(1, "coca", Decimal("100"), 1, (1, 2)),
                                 GastoIn(2, "pizza", Decimal("250.50"), 1, (1, 2))])
    p = r.miembros[0]
    assert [i.descripcion for i in p.items] == ["coca", "pizza"]
    assert p.pagado == 350.50


def test_liq_100_entre_3_redondeo():
    ms = TODOS[:3]
    r = calcular_resumen(ms, [GastoIn(1, "x", Decimal("100"), 1, (1, 2, 3))])
    partes = [m.parte for m in r.miembros]
    assert partes == [33.34, 33.33, 33.33]
    cents = [round(m.balance * 100) for m in r.miembros]
    assert sum(round(x * 100) for x in partes) == 10000
    assert sum(cents) == 0
    assert round(sum(t.monto for t in r.transferencias) * 100) == 6666
    assert _tr(r) == [("Martín", "Pepito", 33.33), ("Ana", "Pepito", 33.33)]


def test_liq_balances_suman_cero_casos_raros():
    r = calcular_resumen(TODOS, [GastoIn(1, "a", Decimal("10.01"), 2, (1, 3, 4)),
                                 GastoIn(2, "b", Decimal("0.05"), 3, (1, 2, 3, 4)),
                                 GastoIn(3, "c", Decimal("999.99"), 4, (2, 3))])
    assert sum(round(m.balance * 100) for m in r.miembros) == 0
    assert round(sum(m.parte for m in r.miembros) * 100) == round(r.total_gastado * 100)


def test_liq_vacio():
    r = calcular_resumen([], [])
    assert r.total_gastado == 0 and r.transferencias == []
    r = calcular_resumen(TODOS, [])
    assert r.total_gastado == 0 and r.transferencias == []


# ── API fixtures ────────────────────────────────────────────────
@pytest.fixture(autouse=True)
def _no_rate_limit():
    prev = limiter.enabled
    limiter.enabled = False
    yield
    limiter.enabled = prev


@pytest.fixture
def tag():
    return uuid.uuid4().hex[:10]


@pytest.fixture
async def cleanup(tag):
    yield
    async with AsyncSessionLocal() as db:
        ids = (await db.execute(
            select(User.id).where(User.email.like(f"%{tag}%")))).scalars().all()
        if ids:
            gids = select(Grupo.id).where(Grupo.usuario_id.in_(ids))
            gastos = select(GastoCompartido.id).where(GastoCompartido.grupo_id.in_(gids))
            await db.execute(delete(GastoParticipante).where(GastoParticipante.gasto_id.in_(gastos)))
            await db.execute(delete(GastoCompartido).where(GastoCompartido.grupo_id.in_(gids)))
            await db.execute(delete(Grupo).where(Grupo.usuario_id.in_(ids)))
            await db.execute(delete(User).where(User.id.in_(ids)))
            await db.commit()


async def _user(tag, n):
    async with AsyncSessionLocal() as db:
        u = User(nombre="T", apellido="", telefono=None, email=f"{n}-{tag}@test.local",
                 google_sub=f"sub-{n}-{tag}", moneda_principal="ARS")
        db.add(u)
        await db.commit()
        await db.refresh(u)
        return u


def _auth(u):
    return {"Authorization": f"Bearer {create_access_token({'sub': str(u.id)})}"}


async def _grupo(client, h, moneda="ARS", miembros=()):
    r = await client.post(BASE, json={"nombre": "Viaje", "moneda": moneda}, headers=h)
    assert r.status_code == 201, r.text
    gid = r.json()["id"]
    det = None
    for n in miembros:
        r = await client.post(f"{BASE}/{gid}/miembros", json={"nombre": n}, headers=h)
        assert r.status_code == 201, r.text
        det = r.json()
    return gid, det


def _mid(det, nombre):
    return next(m["id"] for m in det["miembros"] if m["nombre"] == nombre)


async def _gasto(client, h, gid, pagador, monto, desc="g"):
    r = await client.post(f"{BASE}/{gid}/gastos", headers=h,
                          json={"pagador_id": pagador, "monto": monto, "descripcion": desc})
    return r


# ── API: grupos ─────────────────────────────────────────────────
@pytest.mark.parametrize("moneda", ["USD", "ARS", "BRL"])
async def test_crear_grupo_monedas(client, tag, cleanup, moneda):
    u = await _user(tag, "a")
    r = await client.post(BASE, json={"nombre": "G", "moneda": moneda}, headers=_auth(u))
    assert r.status_code == 201 and r.json()["moneda"] == moneda
    lst = (await client.get(BASE, headers=_auth(u))).json()
    assert lst[0]["cantidad_miembros"] == 0 and lst[0]["total_gastado"] == 0


async def test_crear_grupo_moneda_invalida(client, tag, cleanup):
    u = await _user(tag, "a")
    r = await client.post(BASE, json={"nombre": "G", "moneda": "EUR"}, headers=_auth(u))
    assert r.status_code == 422


async def test_sin_token_401(client):
    assert (await client.get(BASE)).status_code == 401
    assert (await client.post(BASE, json={"nombre": "G", "moneda": "ARS"})).status_code == 401
    assert (await client.get(f"{BASE}/1")).status_code == 401
    assert (await client.delete(f"{BASE}/1")).status_code == 401
    r = await client.get(BASE, headers={"Authorization": "Bearer basura"})
    assert r.status_code == 401


async def test_miembro_duplicado_409(client, tag, cleanup):
    u = await _user(tag, "a")
    h = _auth(u)
    gid, _ = await _grupo(client, h, miembros=["Ana"])
    r = await client.post(f"{BASE}/{gid}/miembros", json={"nombre": "ana "}, headers=h)
    assert r.status_code == 409


async def test_flujo_ejemplo_usuario_api(client, tag, cleanup):
    u = await _user(tag, "a")
    h = _auth(u)
    gid, det = await _grupo(client, h, miembros=["Pepito", "Martín", "Ana", "Juan"])
    ids = {n: _mid(det, n) for n in ["Pepito", "Martín", "Ana", "Juan"]}
    assert (await _gasto(client, h, gid, ids["Pepito"], 5000, "coca")).status_code == 201
    r = await _gasto(client, h, gid, ids["Martín"], 9000, "empanadas")
    assert r.status_code == 201
    det = r.json()
    for g in det["gastos"]:
        assert sorted(g["participantes_ids"]) == sorted(ids.values())
    tr = [(t["de"], t["para"], t["monto"]) for t in det["resumen"]["transferencias"]]
    assert tr == [("Ana", "Martín", 3500), ("Juan", "Martín", 2000), ("Juan", "Pepito", 1500)]
    assert det["resumen"]["total_gastado"] == 14000
    # monto <= 0
    assert (await _gasto(client, h, gid, ids["Ana"], 0)).status_code == 422
    assert (await _gasto(client, h, gid, ids["Ana"], -5)).status_code == 422
    # no crea movimientos personales
    async with AsyncSessionLocal() as db:
        n = (await db.execute(select(func.count()).select_from(Movement)
                              .where(Movement.usuario_id == u.id))).scalar_one()
    assert n == 0


async def test_miembro_nuevo_no_entra_en_gastos_previos(client, tag, cleanup):
    u = await _user(tag, "a")
    h = _auth(u)
    gid, det = await _grupo(client, h, miembros=["A", "B"])
    await _gasto(client, h, gid, _mid(det, "A"), 100)
    r = await client.post(f"{BASE}/{gid}/miembros", json={"nombre": "C"}, headers=h)
    det = r.json()
    c = _mid(det, "C")
    assert c not in det["gastos"][0]["participantes_ids"]
    assert len(det["gastos"][0]["participantes_ids"]) == 2


async def test_toggle_participantes_y_ultimo_422(client, tag, cleanup):
    u = await _user(tag, "a")
    h = _auth(u)
    gid, det = await _grupo(client, h, miembros=["A", "B"])
    a, b = _mid(det, "A"), _mid(det, "B")
    gasto = (await _gasto(client, h, gid, a, 3000)).json()["gastos"][0]["id"]
    url = f"{BASE}/{gid}/gastos/{gasto}/participantes"
    r = await client.delete(f"{url}/{a}", headers=h)  # pagador no consume
    assert r.status_code == 200
    bal = {m["nombre"]: m["balance"] for m in r.json()["resumen"]["miembros"]}
    assert bal == {"A": 3000, "B": -3000}
    assert (await client.delete(f"{url}/{a}", headers=h)).status_code == 200  # idempotente
    r = await client.delete(f"{url}/{b}", headers=h)
    assert r.status_code == 422
    det = (await client.get(f"{BASE}/{gid}", headers=h)).json()
    assert det["gastos"][0]["participantes_ids"] == [b]
    assert (await client.put(f"{url}/{a}", headers=h)).status_code == 200
    r = await client.put(f"{url}/{a}", headers=h)  # idempotente
    assert r.status_code == 200 and sorted(r.json()["gastos"][0]["participantes_ids"]) == sorted([a, b])


async def test_borrar_miembro_con_gastos_409_sin_gastos_ok(client, tag, cleanup):
    u = await _user(tag, "a")
    h = _auth(u)
    gid, det = await _grupo(client, h, miembros=["A", "B", "C"])
    a, b = _mid(det, "A"), _mid(det, "B")
    await _gasto(client, h, gid, a, 100)
    assert (await client.delete(f"{BASE}/{gid}/miembros/{a}", headers=h)).status_code == 409
    assert (await client.delete(f"{BASE}/{gid}/miembros/{b}", headers=h)).status_code == 409
    r = await client.post(f"{BASE}/{gid}/miembros", json={"nombre": "D"}, headers=h)
    d = _mid(r.json(), "D")
    r = await client.delete(f"{BASE}/{gid}/miembros/{d}", headers=h)
    assert r.status_code == 200 and all(m["id"] != d for m in r.json()["miembros"])


async def test_moneda_rename_y_borrado(client, tag, cleanup):
    u = await _user(tag, "a")
    h = _auth(u)
    gid, det = await _grupo(client, h, miembros=["A"])
    r = await client.put(f"{BASE}/{gid}", json={"moneda": "USD"}, headers=h)
    assert r.status_code == 200 and r.json()["moneda"] == "USD"
    await _gasto(client, h, gid, _mid(det, "A"), 10)
    assert (await client.put(f"{BASE}/{gid}", json={"moneda": "BRL"}, headers=h)).status_code == 409
    r = await client.put(f"{BASE}/{gid}", json={"nombre": "Nuevo"}, headers=h)
    assert r.status_code == 200 and r.json()["nombre"] == "Nuevo"
    r = await client.delete(f"{BASE}/{gid}", headers=h)
    assert r.status_code == 200 and r.json()["deleted_id"] == gid
    assert (await client.get(f"{BASE}/{gid}", headers=h)).status_code == 404


async def test_pagador_de_otro_grupo_rechazado(client, tag, cleanup):
    u = await _user(tag, "a")
    h = _auth(u)
    g1, d1 = await _grupo(client, h, miembros=["A"])
    g2, d2 = await _grupo(client, h, miembros=["X"])
    r = await _gasto(client, h, g1, _mid(d2, "X"), 100)
    assert r.status_code in (404, 422)
    assert (await client.get(f"{BASE}/{g1}", headers=h)).json()["gastos"] == []
    # miembro de otro grupo como participante
    gasto = (await _gasto(client, h, g1, _mid(d1, "A"), 100)).json()["gastos"][0]["id"]
    r = await client.put(f"{BASE}/{g1}/gastos/{gasto}/participantes/{_mid(d2, 'X')}", headers=h)
    assert r.status_code == 404


async def test_idor_otro_usuario_404(client, tag, cleanup):
    a, b = await _user(tag, "a"), await _user(tag, "b")
    ha, hb = _auth(a), _auth(b)
    gid, det = await _grupo(client, ha, miembros=["A", "B"])
    m = _mid(det, "A")
    gasto = (await _gasto(client, ha, gid, m, 100)).json()["gastos"][0]["id"]
    calls = [
        client.get(f"{BASE}/{gid}", headers=hb),
        client.put(f"{BASE}/{gid}", json={"nombre": "x"}, headers=hb),
        client.post(f"{BASE}/{gid}/miembros", json={"nombre": "Z"}, headers=hb),
        client.delete(f"{BASE}/{gid}/miembros/{m}", headers=hb),
        client.post(f"{BASE}/{gid}/gastos", headers=hb,
                    json={"pagador_id": m, "monto": 1, "descripcion": "x"}),
        client.delete(f"{BASE}/{gid}/gastos/{gasto}", headers=hb),
        client.put(f"{BASE}/{gid}/gastos/{gasto}/participantes/{m}", headers=hb),
        client.delete(f"{BASE}/{gid}/gastos/{gasto}/participantes/{m}", headers=hb),
        client.delete(f"{BASE}/{gid}", headers=hb),
    ]
    msgs = set()
    for c in calls:
        r = await c
        assert r.status_code == 404, r.text
        msgs.add(r.json()["detail"])
    assert (await client.get(f"{BASE}/99999999", headers=hb)).json()["detail"] in msgs
    assert (await client.get(BASE, headers=hb)).json() == []
    # B no alteró nada
    det = (await client.get(f"{BASE}/{gid}", headers=ha)).json()
    assert det["nombre"] == "Viaje" and len(det["miembros"]) == 2 and len(det["gastos"]) == 1
    assert sorted(det["gastos"][0]["participantes_ids"]) == sorted(x["id"] for x in det["miembros"])
