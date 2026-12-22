"""
Tests del change pwa-google-login.

Usan la Postgres local (backend/.env, docker localhost:5433). Mockean la
verificación de Google y el NLP (nunca se llama a Groq ni a Google).
Cada test crea sus usuarios con sufijo único y los borra al final.
"""

import uuid
from datetime import date, timedelta
from unittest.mock import AsyncMock, patch

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import delete, func, select
from starlette.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app.core.limiter import limiter
from app.core.security import create_access_token
from app.db.session import AsyncSessionLocal
from app.main import app
from app.models.movement import Movement, TipoMovimiento
from app.models.user import User

VERIFY = "app.core.google_auth.google_id_token.verify_oauth2_token"
NLP = "app.services.movimiento_service.analyze_hybrid_message"


# ── Fixtures ────────────────────────────────────────────────────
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
    """Borra usuarios (y sus movimientos) creados con este tag."""
    yield
    async with AsyncSessionLocal() as db:
        ids = (await db.execute(
            select(User.id).where(
                (User.google_sub.like(f"%{tag}%")) | (User.email.like(f"%{tag}%"))
            )
        )).scalars().all()
        if ids:
            await db.execute(delete(Movement).where(Movement.usuario_id.in_(ids)))
            await db.execute(delete(User).where(User.id.in_(ids)))
            await db.commit()


async def _make_user(tag: str, n: str) -> User:
    async with AsyncSessionLocal() as db:
        u = User(nombre="T", apellido="", telefono=None,
                 email=f"{n}-{tag}@test.local", google_sub=f"sub-{n}-{tag}",
                 moneda_principal="ARS")
        db.add(u)
        await db.commit()
        await db.refresh(u)
        return u


async def _make_movement(user_id: int, monto: float = 100) -> Movement:
    async with AsyncSessionLocal() as db:
        m = Movement(usuario_id=user_id, tipo=TipoMovimiento.EGRESO,
                     monto=monto, categoria="test", nota="n")
        db.add(m)
        await db.commit()
        await db.refresh(m)
        return m


async def _count_movements(user_id: int) -> int:
    async with AsyncSessionLocal() as db:
        return (await db.execute(
            select(func.count()).select_from(Movement).where(Movement.usuario_id == user_id)
        )).scalar_one()


def _auth(user: User) -> dict:
    return {"Authorization": f"Bearer {create_access_token({'sub': str(user.id)})}"}


def _claims(tag, n="a", **over):
    c = {"iss": "https://accounts.google.com", "sub": f"sub-{n}-{tag}",
         "email": f"{n}-{tag}@test.local", "email_verified": True,
         "given_name": "Ana", "family_name": "Gómez", "aud": "x"}
    c.update(over)
    return c


# ── POST /auth/google ───────────────────────────────────────────
async def test_google_login_valid_creates_user_and_returns_jwt(client, tag, cleanup):
    with patch(VERIFY, return_value=_claims(tag)):
        r = await client.post("/api/v1/auth/google", json={"id_token": "tok"})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["token_type"] == "bearer" and body["access_token"]
    assert body["usuario"] == {"nombre": "Ana", "apellido": "Gómez",
                               "email": f"a-{tag}@test.local", "moneda_principal": "ARS"}
    assert "id" not in body["usuario"] and "google_sub" not in str(body)

    async with AsyncSessionLocal() as db:
        u = (await db.execute(select(User).where(User.google_sub == f"sub-a-{tag}"))).scalar_one()
        assert u.telefono is None and u.email == f"a-{tag}@test.local"

    # El JWT emitido sirve para endpoints protegidos
    r2 = await client.get("/api/v1/dashboard/summary",
                          headers={"Authorization": f"Bearer {body['access_token']}"})
    assert r2.status_code == 200


async def test_google_login_second_time_same_user(client, tag, cleanup):
    with patch(VERIFY, return_value=_claims(tag)):
        await client.post("/api/v1/auth/google", json={"id_token": "tok"})
        await client.post("/api/v1/auth/google", json={"id_token": "tok"})
    async with AsyncSessionLocal() as db:
        n = (await db.execute(select(func.count()).select_from(User)
                              .where(User.google_sub == f"sub-a-{tag}"))).scalar_one()
    assert n == 1


@pytest.mark.parametrize("case", ["bad_sig_or_aud", "unverified", "bad_iss", "no_sub"])
async def test_google_login_invalid_returns_401(client, tag, cleanup, case):
    if case == "bad_sig_or_aud":
        # verify_oauth2_token lanza ValueError ante aud/firma/exp incorrectos
        p = patch(VERIFY, side_effect=ValueError("Token has wrong audience"))
    elif case == "unverified":
        p = patch(VERIFY, return_value=_claims(tag, email_verified=False))
    elif case == "bad_iss":
        p = patch(VERIFY, return_value=_claims(tag, iss="evil.com"))
    else:
        p = patch(VERIFY, return_value=_claims(tag, sub=""))
    with p:
        r = await client.post("/api/v1/auth/google", json={"id_token": "tok"})
    assert r.status_code == 401
    assert r.json() == {"detail": "Credenciales inválidas"}


async def test_google_login_passes_our_client_id_as_audience(client, tag, cleanup):
    from app.core.config import settings
    with patch(VERIFY, return_value=_claims(tag)) as m:
        await client.post("/api/v1/auth/google", json={"id_token": "tok"})
    assert m.call_args.args[2] == settings.GOOGLE_CLIENT_ID


async def test_google_login_existing_email_different_sub(tag, cleanup):
    """Edge case: email ya registrado con otro google_sub. No debería ser 500."""
    await _make_user(tag, "a")  # email a-{tag}, sub sub-a-{tag}
    async with AsyncClient(transport=ASGITransport(app=app, raise_app_exceptions=False),
                           base_url="http://test") as c:
        with patch(VERIFY, return_value=_claims(tag, sub=f"sub-other-{tag}")):
            r = await c.post("/api/v1/auth/google", json={"id_token": "tok"})
    assert r.status_code != 500, "IntegrityError por email único sin manejar"


# ── 401 sin token / token inválido ──────────────────────────────
PROTECTED = [
    ("GET", "/api/v1/dashboard/summary", None),
    ("GET", "/api/v1/users/me/reports", None),
    ("GET", "/api/v1/users/me/reports/monthly", None),
    ("POST", "/api/v1/movimientos", {"texto": "café 2000"}),
    ("PUT", "/api/v1/movimientos/1", {"monto": 10}),
    ("DELETE", "/api/v1/movimientos/1", None),
    ("DELETE", "/api/v1/movimientos/reset", None),
]


@pytest.mark.parametrize("method,url,body", PROTECTED)
@pytest.mark.parametrize("headers", [
    {},
    {"Authorization": "Bearer not-a-jwt"},
    {"Authorization": f"Bearer {create_access_token({'sub': '999999999'})}"},  # user inexistente
])
async def test_protected_endpoints_reject_without_valid_jwt(client, method, url, body, headers):
    r = await client.request(method, url, json=body, headers=headers)
    assert r.status_code == 401


async def test_public_id_routes_gone(client):
    r = await client.get("/api/v1/users/abc123/reports")
    assert r.status_code in (401, 404)  # "abc123" ya no es una ruta válida sin JWT
    r = await client.get("/api/v1/users/me/reports")
    assert r.status_code == 401


# ── Endpoints con JWT devuelven datos del usuario ───────────────
async def test_dashboard_and_reports_scoped_to_token_user(client, tag, cleanup):
    a = await _make_user(tag, "a")
    b = await _make_user(tag, "b")
    await _make_movement(a.id, 100)
    await _make_movement(b.id, 7777)
    start = (date.today() - timedelta(days=1)).isoformat()
    end = (date.today() + timedelta(days=1)).isoformat()
    q = f"?start_date={start}&end_date={end}"

    r = await client.get(f"/api/v1/dashboard/summary{q}", headers=_auth(a))
    assert r.status_code == 200, r.text
    assert "7777" not in r.text

    r = await client.get(f"/api/v1/users/me/reports{q}", headers=_auth(a))
    assert r.status_code == 200, r.text
    assert "7777" not in r.text


# ── IDOR ────────────────────────────────────────────────────────
async def test_idor_update_delete_other_users_movement_404(client, tag, cleanup):
    a = await _make_user(tag, "a")
    b = await _make_user(tag, "b")
    mb = await _make_movement(b.id, 500)

    r = await client.put(f"/api/v1/movimientos/{mb.id}", json={"monto": 1}, headers=_auth(a))
    assert r.status_code == 404
    r = await client.delete(f"/api/v1/movimientos/{mb.id}", headers=_auth(a))
    assert r.status_code == 404
    assert await _count_movements(b.id) == 1

    # Reset de A no toca a B
    r = await client.delete("/api/v1/movimientos/reset", headers=_auth(a))
    assert r.status_code == 200
    assert await _count_movements(b.id) == 1

    # El dueño sí puede
    r = await client.put(f"/api/v1/movimientos/{mb.id}", json={"monto": 1}, headers=_auth(b))
    assert r.status_code == 200
    r = await client.delete(f"/api/v1/movimientos/{mb.id}", headers=_auth(b))
    assert r.status_code == 200


# ── POST /movimientos {texto} ───────────────────────────────────
@pytest.mark.parametrize("tipo", ["EGRESO", "INGRESO"])
async def test_create_from_text_ok(client, tag, cleanup, tipo):
    a = await _make_user(tag, "a")
    nlp = {"tipo": tipo, "monto": 2000, "categoria": "comida", "nota": "café"}
    with patch(NLP, new_callable=AsyncMock, return_value=nlp), \
         patch("app.services.movimiento_service.manager.broadcast", new_callable=AsyncMock) as bc:
        r = await client.post("/api/v1/movimientos", json={"texto": "café 2000"}, headers=_auth(a))
    assert r.status_code == 201, r.text
    mov = r.json()["movimiento"]
    assert mov["tipo"] == tipo and mov["monto"] == 2000
    assert await _count_movements(a.id) == 1
    bc.assert_awaited_once_with(a.id, "update_dashboard")


@pytest.mark.parametrize("nlp", [
    {"tipo": "CANCELAR"},
    {"tipo": "CONSULTA_SALDO"},
    {"tipo": "DESCONOCIDO"},
    {},
    {"tipo": "EGRESO", "monto": 0},
    {"tipo": "EGRESO", "monto": "abc"},
])
async def test_create_from_text_not_interpretable_422(client, tag, cleanup, nlp):
    a = await _make_user(tag, "a")
    with patch(NLP, new_callable=AsyncMock, return_value=nlp):
        r = await client.post("/api/v1/movimientos", json={"texto": "algo"}, headers=_auth(a))
    assert r.status_code == 422
    assert isinstance(r.json()["detail"], str)
    assert await _count_movements(a.id) == 0


@pytest.mark.parametrize("texto", ["", "   ", "x" * 501])
async def test_create_from_text_validation(client, tag, cleanup, texto):
    a = await _make_user(tag, "a")
    with patch(NLP, new_callable=AsyncMock) as m:
        r = await client.post("/api/v1/movimientos", json={"texto": texto}, headers=_auth(a))
    assert r.status_code == 422
    m.assert_not_awaited()


# ── WebSocket ───────────────────────────────────────────────────
@pytest.mark.parametrize("url", [
    "/api/v1/dashboard/ws",
    "/api/v1/dashboard/ws?token=garbage",
    f"/api/v1/dashboard/ws?token={create_access_token({'sub': '999999999'})}",
])
def test_ws_rejects_bad_token(url):
    with TestClient(app) as tc:
        with pytest.raises(WebSocketDisconnect) as exc:
            with tc.websocket_connect(url) as ws:
                ws.receive_text()
    assert exc.value.code == 4401


def test_ws_old_public_id_route_gone():
    with TestClient(app) as tc:
        with pytest.raises(Exception):
            with tc.websocket_connect("/api/v1/dashboard/ws/somepublicid") as ws:
                ws.receive_text()
