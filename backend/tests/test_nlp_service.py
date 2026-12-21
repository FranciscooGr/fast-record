"""Unit tests puros (sin DB) del parser NLP — change nlp-parser-robusto."""

import pytest

from app.services import nlp_parsing as p
from app.services.nlp_service import analyze_hybrid_message

CLAVES = {"tipo", "monto", "categoria", "nota", "proveedor_usado", "confianza"}

# (frase, tipo, monto, categoria, nota | None)
TABLA = [
    ("gaste 2.000 en nafta", "EGRESO", 2000, "Transporte", None),
    ("gaste 15.000 en uber", "EGRESO", 15000, "Transporte", None),
    ("cobre 190.000", "INGRESO", 190000, "Ingreso", None),
    ("cobre 190,000", "INGRESO", 190000, "Ingreso", None),
    ("gaste 1,500 en nafta", "EGRESO", 1500, "Transporte", None),
    ("gaste 1.500,50 en cafe", "EGRESO", 1500.50, "Comida", None),
    ("cobre 1,5 millones", "INGRESO", 1500000, "Ingreso", None),
    ("2 lucas en nafta", "EGRESO", 2000, "Transporte", None),
    ("gaste 15k en uber", "EGRESO", 15000, "Transporte", None),
    ("gaste 13 mil en super", "EGRESO", 13000, "Supermercado", None),
    ("1,5M sueldo", "INGRESO", 1500000, "Sueldo", None),
    ("gate 2000 en super", "EGRESO", 2000, "Supermercado", None),
    ("nafta 2000", "EGRESO", 2000, "Transporte", None),
    ("en nafta 2000", "EGRESO", 2000, "Transporte", None),
    ("me gaste 3000 en birra", "EGRESO", 3000, "Salidas", None),
    ("me pagaron 50000", "INGRESO", 50000, "Ingreso", None),
    ("me depositaron el sueldo 300000", "INGRESO", 300000, "Sueldo", None),
    ("gaste $2000 en nafta", "EGRESO", 2000, "Transporte", None),
    ("gaste dos mil en nafta", "EGRESO", 2000, "Transporte", None),
    ("venta 20000", "INGRESO", 20000, "Ventas", None),
    ("pague 1500 de la luz", "EGRESO", 1500, "Servicios", None),
    ("gaste 2000 en el super", "EGRESO", 2000, "Supermercado", None),
    ("2000 en nafta", "EGRESO", 2000, "Transporte", None),
    ("3000 farmasia", "EGRESO", 3000, "Salud", None),
    ("gaste 2500 en cafe con medialunas", "EGRESO", 2500, "Comida", "cafe con medialunas"),
    ("4000 cosa rara", "EGRESO", 4000, "Otros", "cosa rara"),
    ("1.5 nafta", "EGRESO", 1.5, "Transporte", None),
    ("Pagué 1500 de pizza con amigos", "EGRESO", 1500, "Comida", None),
]

CANONICAS = {
    "Transporte", "Supermercado", "Comida", "Salidas", "Entretenimiento", "Salud",
    "Servicios", "Hogar", "Educación", "Ropa", "Mascotas", "Regalos", "Otros",
    "Sueldo", "Ventas", "Ingreso",
}


@pytest.mark.parametrize("frase,tipo,monto,categoria,nota", TABLA)
async def test_tabla_aceptacion(frase, tipo, monto, categoria, nota):
    r = await analyze_hybrid_message(frase)
    assert set(r) == CLAVES
    assert r["tipo"] == tipo
    assert r["monto"] == pytest.approx(monto)
    assert r["categoria"] == categoria
    assert r["categoria"] in CANONICAS
    assert r["proveedor_usado"] == "regex_local"
    if nota is not None:
        assert r["nota"] == nota
    # nunca notas autogeneradas tipo "Gasto 2000.0 en Nafta"
    assert not r["nota"].lower().startswith(("gasto ", "ingreso "))


@pytest.mark.parametrize("frase", ["cancelar", "deshacer", "borra el ultimo"])
async def test_regresion_cancelar(frase):
    r = await analyze_hybrid_message(frase)
    assert r["tipo"] == "CANCELAR"
    assert r["nota"] == "cancelar_ultimo"


@pytest.mark.parametrize("frase", ["saldo", "cuánto tengo"])
async def test_regresion_consulta(frase):
    r = await analyze_hybrid_message(frase)
    assert r["tipo"] == "CONSULTA"


async def test_regresion_comprobante_mp():
    texto = "Comprobante de pago\nTítulo: Supermercado Coto\nTotal $ 18.055,50\n"
    r = await analyze_hybrid_message(texto)
    assert r["tipo"] == "EGRESO"
    assert r["monto"] == pytest.approx(18055.50)
    assert r["proveedor_usado"] == "regex_pdf"


@pytest.mark.parametrize("frase", ["hola", "gaste en nafta", "nafta", "", "   "])
async def test_desconocido_sin_monto(frase):
    r = await analyze_hybrid_message(frase)
    assert r["tipo"] == "DESCONOCIDO"
    assert r["monto"] == 0.0


# ── Helpers de nlp_parsing ───────────────────────────────────────

def test_normalizar():
    assert p.normalizar("Pagué $2.000, en Café!") == ["pague", "2.000", "en", "cafe"]
    assert p.normalizar("1.500,50") == ["1.500,50"]


@pytest.mark.parametrize("texto,esperado", [
    ("2.000", 2000), ("1.234.567", 1234567), ("1.500,50", 1500.50), ("1,500", 1500),
    ("190,000", 190000), ("1,500,000", 1500000), ("1500,50", 1500.50), ("1,5", 1.5),
    ("1.5", 1.5), ("99.90", 99.90), ("15k", 15000), ("15 k", 15000), ("13 mil", 13000),
    ("2 lucas", 2000), ("1,5M", 1500000), ("1,5 millones", 1500000),
    ("un palo", 1000000), ("dos mil", 2000), ("quinientos", 500),
    ("mil quinientos", 1500), ("2 palos", 2000000),
])
def test_extraer_monto(texto, esperado):
    res = p.extraer_monto(p.normalizar(texto))
    assert res is not None
    assert res[0] == pytest.approx(esperado)


def test_extraer_monto_toma_el_primero():
    assert p.extraer_monto(p.normalizar("2000 y 3000"))[0] == 2000


@pytest.mark.parametrize("texto", ["nafta", "0", "hola"])
def test_extraer_monto_sin_monto(texto):
    assert p.extraer_monto(p.normalizar(texto)) is None


@pytest.mark.parametrize("texto,tipo", [
    ("gaste 2000 en super", "EGRESO"),
    ("2000 gas", "EGRESO"),
    ("gaste 2000", "EGRESO"),
    ("me gaste 2000", "EGRESO"),
    ("me pagaron 2000", "INGRESO"),
    ("cobre 2000", "INGRESO"),
    ("recibi 2000", "INGRESO"),
    ("gane 2000", "INGRESO"),
    ("sume 2000", "INGRESO"),
    ("2000 aguinaldo", "INGRESO"),
    ("2000 honorarios", "INGRESO"),
    ("2000 freelance", "INGRESO"),
    ("me transfirieron 2000", "INGRESO"),
    ("2000 superrr", "EGRESO"),
])
def test_detectar_tipo(texto, tipo):
    toks = p.normalizar(texto)
    _, idx = p.extraer_monto(toks)
    assert p.detectar_tipo(toks, idx)[0] == tipo


def test_similar_umbral_y_palabras_cortas():
    assert p.similar("gate", ("gaste",)) == "gaste"
    assert p.similar("farmasia", ("farmacia",)) == "farmacia"
    assert p.similar("supermecado", ("supermercado",)) == "supermercado"
    # < 4 letras: nunca por similitud
    assert p.similar("bar", ("gas", "bar")) is None
    assert p.similar("gas", ("gasto", "gaste")) is None
    assert p.similar("sup", ("super",)) is None
    # bajo el umbral
    assert p.similar("perro", ("pago",)) is None


async def test_bar_no_matchea_gas():
    r = await analyze_hybrid_message("2000 bar")
    assert r["categoria"] == "Salidas"


def test_categoria_nunca_texto_libre():
    toks = p.normalizar("4000 zzzz qwerty")
    assert p.detectar_categoria(toks, "EGRESO", {0})[0] == "Otros"
    assert p.detectar_categoria(p.normalizar("cobre 100 qwerty"), "INGRESO", {0, 1})[0] == "Ingreso"


# ── Adversariales dentro de spec ────────────────────────────────

@pytest.mark.parametrize("frase,tipo,monto,categoria", [
    ("GASTÉ 2.000.000 EN NAFTA!!", "EGRESO", 2000000, "Transporte"),
    ("pague 500 de gas", "EGRESO", 500, "Servicios"),
    ("cobre mil quinientos", "INGRESO", 1500, "Ingreso"),
    ("supermecado 2000", "EGRESO", 2000, "Supermercado"),
    ("gaste 2 lucas en la farmacia", "EGRESO", 2000, "Salud"),
])
async def test_adversarial_en_spec(frase, tipo, monto, categoria):
    r = await analyze_hybrid_message(frase)
    assert (r["tipo"], r["monto"], r["categoria"]) == (tipo, pytest.approx(monto), categoria)


# ── Casos borde corregidos tras la validación ───────────────────
@pytest.mark.parametrize(
    "texto, tipo, monto, categoria",
    [
        ("pague 3 cuotas de 2000", "EGRESO", 2000.0, "Otros"),
        ("gaste 2000 en venta de garage", "EGRESO", 2000.0, "Otros"),
        ("pague 2000 en pagina web", "EGRESO", 2000.0, "Otros"),
        ("gastronomia 3000", "EGRESO", 3000.0, "Otros"),
        ("venta 20000", "INGRESO", 20000.0, "Ventas"),
        ("sueldo 300000", "INGRESO", 300000.0, "Sueldo"),
        ("puse 3000 de nafta", "EGRESO", 3000.0, "Transporte"),
    ],
)
def test_casos_borde_post_validacion(texto, tipo, monto, categoria):
    r = p.parsear_movimiento(texto)
    assert r is not None
    assert (r["tipo"], r["monto"], r["categoria"]) == (tipo, monto, categoria)


def test_pagina_no_se_consume_como_verbo():
    r = p.parsear_movimiento("pague 2000 en pagina web")
    assert r is not None and "pagina" in r["nota"]
