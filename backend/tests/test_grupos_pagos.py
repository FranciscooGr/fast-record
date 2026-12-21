"""
Tests del change grupos-pagos-historial.

Unit del cálculo con pagos + API contra la Postgres local (docker 5433).
Reutiliza fixtures/helpers de test_grupos (usuarios con tag y cleanup).
"""

from decimal import Decimal

from sqlalchemy import delete, func, select

from app.db.session import AsyncSessionLocal
from app.models.grupo import GastoCompartido, GastoParticipante, Grupo, GrupoMiembro, GrupoPago
from app.models.movement import Movement
from app.services.liquidacion_service import GastoIn, MiembroIn, PagoIn, calcular_resumen
from tests.test_grupos import (  # noqa: F401
    BASE,
    _auth,
    _gasto,
    _grupo,
    _mid,
    _no_rate_limit,
    _user,
    cleanup,
    tag,
)


def _tr(d):
    return [(t["de"], t["para"], t["monto"]) for t in d["resumen"]["transferencias"]]


def _bal(d):
    return {m["nombre"]: m["balance"] for m in d["resumen"]["miembros"]}


# ── Unit ────────────────────────────────────────────────────────
F, P, T = MiembroIn(1, "Fran"), MiembroIn(2, "Pepe"), MiembroIn(3, "Tomas")
GASTOS = [GastoIn(1, "coca", Decimal("1900"), 1, (1, 2, 3)),
          GastoIn(2, "bifes", Decimal("2000"), 2, (1, 2, 3))]


def _utr(r):
    return [(t.de, t.para, t.monto) for t in r.transferencias]


def test_liq_ejemplo_base_sin_pagos():
    r = calcular_resumen([F, P, T], GASTOS)
    assert {m.nombre: m.balance for m in r.miembros} == {"Fran": 599.99, "Pepe": 700, "Tomas": -1299.99}
    assert _utr(r) == [("Tomas", "Pepe", 700), ("Tomas", "Fran", 599.99)]


def test_liq_con_pagos():
    r = calcular_resumen([F, P, T], GASTOS, [PagoIn(1, 3, 2, Decimal("700"))])
    assert _utr(r) == [("Tomas", "Fran", 599.99)]
    pepe = next(m for m in r.miembros if m.nombre == "Pepe")
    tomas = next(m for m in r.miembros if m.nombre == "Tomas")
    assert pepe.balance == 0 and pepe.pagos_recibidos == 700 and tomas.pagos_hechos == 700
    assert r.total_gastado == 3900  # pagos no son gasto
    r = calcular_resumen([F, P, T], GASTOS, [PagoIn(1, 3, 2, Decimal("700")),
                                             PagoIn(2, 3, 1, Decimal("300"))])
    assert _utr(r) == [("Tomas", "Fran", 299.99)]
    # sobrepago invierte
    r = calcular_resumen([F, P, T], GASTOS, [PagoIn(1, 3, 2, Decimal("1000"))])
    assert _utr(r) == [("Pepe", "Fran", 300), ("Tomas", "Fran", 299.99)]
    assert sum(round(m.balance * 100) for m in r.miembros) == 0
    # pago con ids ajenos se ignora
    r = calcular_resumen([F, P, T], GASTOS, [PagoIn(9, 99, 98, Decimal("5"))])
    assert _utr(r) == [("Tomas", "Pepe", 700), ("Tomas", "Fran", 599.99)]


# ── API ─────────────────────────────────────────────────────────
async def _setup(client, h):
    gid, det = await _grupo(client, h, "BRL", ("Fran", "Pepe", "Tomas"))
    ids = {n: _mid(det, n) for n in ("Fran", "Pepe", "Tomas")}
    assert (await _gasto(client, h, gid, ids["Fran"], "1900", "coca")).status_code == 201
    r = await _gasto(client, h, gid, ids["Pepe"], "2000", "bifes")
    assert r.status_code == 201
    return gid, ids, r.json()


async def _pago(client, h, gid, de, para, monto, **kw):
    return await client.post(f"{BASE}/{gid}/pagos", headers=h,
                             json={"de_id": de, "para_id": para, "monto": monto, **kw})


async def test_flujo_pagos_ejemplo(client, tag, cleanup):
    h = _auth(await _user(tag, "a"))
    gid, ids, d = await _setup(client, h)
    F_, P_, T_ = ids["Fran"], ids["Pepe"], ids["Tomas"]
    assert _bal(d) == {"Fran": 599.99, "Pepe": 700, "Tomas": -1299.99}
    assert _tr(d) == [("Tomas", "Pepe", 700), ("Tomas", "Fran", 599.99)]
    assert (await client.get(BASE, headers=h)).json()[0]["saldado"] is False

    r = await _pago(client, h, gid, T_, P_, "700")
    assert r.status_code == 201, r.text
    d = r.json()
    assert _tr(d) == [("Tomas", "Fran", 599.99)] and _bal(d)["Pepe"] == 0
    assert d["resumen"]["total_gastado"] == 3900

    r = await _pago(client, h, gid, T_, F_, "300", nota="parcial")
    d = r.json()
    assert _tr(d) == [("Tomas", "Fran", 299.99)]
    p300 = next(i for i in d["historial"] if i["tipo"] == "pago" and i["monto"] == 300)
    assert p300["nota"] == "parcial" and p300["de_id"] == T_ and p300["para_id"] == F_

    r = await client.delete(f"{BASE}/{gid}/pagos/{p300['id']}", headers=h)
    assert r.status_code == 200 and _tr(r.json()) == [("Tomas", "Fran", 599.99)]
    assert (await client.delete(f"{BASE}/{gid}/pagos/{p300['id']}", headers=h)).status_code == 404

    d = (await _pago(client, h, gid, T_, F_, "599.99")).json()
    assert _tr(d) == []
    assert (await client.get(BASE, headers=h)).json()[0]["saldado"] is True

    # no persiste balances ni crea movimientos
    async with AsyncSessionLocal() as db:
        uid = (await db.execute(select(Grupo.usuario_id).where(Grupo.id == gid))).scalar_one()
        n = (await db.execute(select(func.count()).select_from(Movement)
                              .where(Movement.usuario_id == uid))).scalar_one()
        assert n == 0


async def test_sobrepago_invierte(client, tag, cleanup):
    h = _auth(await _user(tag, "a"))
    gid, ids, _ = await _setup(client, h)
    r = await _pago(client, h, gid, ids["Tomas"], ids["Pepe"], "1000")
    assert r.status_code == 201
    d = r.json()
    assert _bal(d)["Pepe"] == -300
    assert _tr(d) == [("Pepe", "Fran", 300), ("Tomas", "Fran", 299.99)]
    assert sum(round(b * 100) for b in _bal(d).values()) == 0


async def test_validaciones_pago(client, tag, cleanup):
    h = _auth(await _user(tag, "a"))
    gid, ids, _ = await _setup(client, h)
    T_, F_ = ids["Tomas"], ids["Fran"]
    assert (await _pago(client, h, gid, T_, T_, "1")).status_code == 422
    for m in ("0", "-5", "1.001"):
        assert (await _pago(client, h, gid, T_, F_, m)).status_code == 422, m
    assert (await _pago(client, h, gid, T_, F_, "1", nota="x" * 101)).status_code == 422
    assert (await _pago(client, h, gid, T_, F_, "1", nota="x" * 100)).status_code == 201
    assert (await _pago(client, h, gid, T_, F_, "1", fecha="2099-01-01")).status_code == 201
    # miembro de otro grupo: mismo status que pagador de otro grupo en gastos
    g2, d2 = await _grupo(client, h, "BRL", ("Otro",))
    otro = _mid(d2, "Otro")
    st_gasto = (await _gasto(client, h, gid, otro, "1")).status_code
    r1 = await _pago(client, h, gid, otro, F_, "1")
    r2 = await _pago(client, h, gid, T_, otro, "1")
    r3 = await _pago(client, h, gid, T_, 99999999, "1")
    assert r1.status_code == r2.status_code == r3.status_code == st_gasto == 422
    assert "no pertenece" in r1.json()["detail"] and "no pertenece" in r2.json()["detail"]
    pagos = [i for i in (await client.get(f"{BASE}/{gid}", headers=h)).json()["historial"]
             if i["tipo"] == "pago"]
    assert len(pagos) == 2


async def test_borrar_miembro_con_pagos_409(client, tag, cleanup):
    h = _auth(await _user(tag, "a"))
    gid, det = await _grupo(client, h, "BRL", ("A", "B", "C"))
    A, B, C = (_mid(det, n) for n in "ABC")
    r = await _pago(client, h, gid, A, B, "5")
    pid = next(i["id"] for i in r.json()["historial"] if i["tipo"] == "pago")
    for m in (A, B):
        r = await client.delete(f"{BASE}/{gid}/miembros/{m}", headers=h)
        assert r.status_code == 409 and "pagos" in r.json()["detail"]
    assert (await client.delete(f"{BASE}/{gid}/miembros/{C}", headers=h)).status_code == 200
    assert (await client.delete(f"{BASE}/{gid}/pagos/{pid}", headers=h)).status_code == 200
    assert (await client.delete(f"{BASE}/{gid}/miembros/{A}", headers=h)).status_code == 200
    # grupo sin gastos nunca saldado
    lst = {g["id"]: g for g in (await client.get(BASE, headers=h)).json()}
    assert lst[gid]["saldado"] is False


async def test_borrar_grupo_con_pagos(client, tag, cleanup):
    h = _auth(await _user(tag, "a"))
    gid, ids, _ = await _setup(client, h)
    await _pago(client, h, gid, ids["Tomas"], ids["Pepe"], "700")
    assert (await client.delete(f"{BASE}/{gid}", headers=h)).status_code == 200
    async with AsyncSessionLocal() as db:
        for model in (GrupoPago, GrupoMiembro, GastoCompartido):
            assert (await db.scalars(select(model).where(model.grupo_id == gid))).all() == []
        assert await db.get(Grupo, gid) is None


async def test_db_delete_grupo_cascade(client, tag, cleanup):
    """Un DELETE SQL directo del grupo funciona gracias a las FKs ON DELETE CASCADE."""
    h = _auth(await _user(tag, "a"))
    gid, ids, d = await _setup(client, h)
    await _pago(client, h, gid, ids["Tomas"], ids["Pepe"], "700")
    gasto_ids = [g["id"] for g in d["gastos"]]
    async with AsyncSessionLocal() as db:
        await db.execute(delete(Grupo).where(Grupo.id == gid))
        await db.commit()
    async with AsyncSessionLocal() as db:
        assert (await db.scalars(select(GrupoPago).where(GrupoPago.grupo_id == gid))).all() == []
        assert (await db.scalars(select(GrupoMiembro).where(GrupoMiembro.grupo_id == gid))).all() == []
        assert (await db.scalars(select(GastoCompartido).where(GastoCompartido.grupo_id == gid))).all() == []
        assert (await db.scalars(select(GastoParticipante)
                                 .where(GastoParticipante.gasto_id.in_(gasto_ids)))).all() == []


async def test_historial_orden(client, tag, cleanup):
    h = _auth(await _user(tag, "a"))
    gid, det = await _grupo(client, h, "BRL", ("A", "B"))
    A, B = _mid(det, "A"), _mid(det, "B")
    await client.post(f"{BASE}/{gid}/gastos", headers=h,
                      json={"pagador_id": A, "monto": "10", "descripcion": "viejo", "fecha": "2026-01-01"})
    await _pago(client, h, gid, B, A, "1", fecha="2026-03-01")
    await client.post(f"{BASE}/{gid}/gastos", headers=h,
                      json={"pagador_id": B, "monto": "20", "descripcion": "mismo-dia", "fecha": "2026-03-01"})
    await _pago(client, h, gid, A, B, "2", fecha="2026-03-01")
    r = await _pago(client, h, gid, B, A, "3", fecha="2026-02-01")
    hist = r.json()["historial"]
    assert [(i["tipo"], i["monto"]) for i in hist] == [
        ("pago", 2), ("gasto", 20), ("pago", 1), ("pago", 3), ("gasto", 10)]
    g = next(i for i in hist if i["tipo"] == "gasto" and i["monto"] == 20)
    assert g["pagador_id"] == B and g["descripcion"] == "mismo-dia" and g["de_id"] is None
    p = hist[0]
    assert p["de_id"] == A and p["para_id"] == B and p["descripcion"] is None
    assert (await client.get(f"{BASE}/{gid}", headers=h)).json()["historial"] == hist


async def test_idor_y_auth_pagos(client, tag, cleanup):
    ha = _auth(await _user(tag, "a"))
    hb = _auth(await _user(tag, "b"))
    gid, ids, _ = await _setup(client, ha)
    T_, P_ = ids["Tomas"], ids["Pepe"]
    r = await _pago(client, ha, gid, T_, P_, "700")
    pid = next(i["id"] for i in r.json()["historial"] if i["tipo"] == "pago")
    msg = (await client.get(f"{BASE}/99999999", headers=hb)).json()["detail"]
    r = await _pago(client, hb, gid, T_, P_, "1")
    assert r.status_code == 404 and r.json()["detail"] == msg
    r = await client.delete(f"{BASE}/{gid}/pagos/{pid}", headers=hb)
    assert r.status_code == 404 and r.json()["detail"] == msg
    # pago de otro grupo (mismo dueño) -> 404
    g2, _ = await _grupo(client, ha, "BRL", ("X",))
    assert (await client.delete(f"{BASE}/{g2}/pagos/{pid}", headers=ha)).status_code == 404
    # sin token
    assert (await client.post(f"{BASE}/{gid}/pagos",
                              json={"de_id": T_, "para_id": P_, "monto": "1"})).status_code == 401
    assert (await client.delete(f"{BASE}/{gid}/pagos/{pid}")).status_code == 401
    # nada cambió
    d = (await client.get(f"{BASE}/{gid}", headers=ha)).json()
    assert [i["id"] for i in d["historial"] if i["tipo"] == "pago"] == [pid]
