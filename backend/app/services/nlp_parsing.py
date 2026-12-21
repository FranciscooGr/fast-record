"""
Parser determinista de movimientos en texto libre (funciones puras, solo stdlib).

Pipeline usado por ``nlp_service.analyze_hybrid_message``:
  normalizar → extraer_monto → detectar_tipo → detectar_categoria → construir_nota

Formato de montos argentino: "." o "," seguidos de exactamente 3 dígitos son
separadores de miles; un último grupo de 1–2 dígitos es decimal.
"""

import difflib
import re
import unicodedata

# ── Tablas ───────────────────────────────────────────────────────

RELLENO: set[str] = {
    "me", "se", "el", "la", "los", "las", "en", "de", "del", "por",
    "un", "una", "unos", "para", "con", "al",
}

# Verbos de gasto: raíz + terminación de conjugación completa (no prefijo
# suelto), para que "pagina", "pagare" o "gastronomia" no cuenten como verbo.
VERBOS_GASTO: tuple[str, ...] = ("gast", "pag", "compr", "carg", "pus")
_RE_VERBO_GASTO = re.compile(
    r"^(?:(?:gast|pagu|pag|compr|carg|cargu)"
    r"(?:e|o|a|as|an|amos|aron|aste|ando|ado|ada|ar|ue)"
    r"|pus(?:e|o|imos|ieron|iste))$"
)
# Un número seguido de estas palabras es una cantidad, no el monto
# ("3 cuotas de 2000" → 2000).
_CONTADORES: frozenset[str] = frozenset({"cuota", "cuotas", "pagos", "veces", "unidades", "x"})
# Formas canónicas para comparar por similitud.
_VERBOS_GASTO_CANON: tuple[str, ...] = (
    "gaste", "gasto", "pague", "pago", "compre", "cargue", "puse",
)

SENALES_INGRESO: dict[str, tuple[str, ...]] = {
    # Prefijos exactos de verbo.
    "prefijos": ("cobr", "recib", "ingres"),
    # Formas cerradas exactas (sum*/gan* nunca por similitud).
    "exactos": ("sume", "sumo", "sumame", "gane", "gano"),
    # Sustantivos (no se consumen: también definen la categoría).
    "sustantivos": (
        "sueldo", "salario", "aguinaldo", "venta", "ventas", "honorarios",
        "freelance",
    ),
    # Candidatos permitidos para similitud.
    "similitud": (
        "cobre", "recibi", "ingrese", "sueldo", "salario", "aguinaldo",
        "venta", "honorarios",
    ),
    # Verbos que forman señal multipalabra con "me" (o solos).
    "multipalabra": ("pagaron", "depositaron", "transfirieron"),
}

NUMEROS_PALABRA: dict[str, int] = {
    "uno": 1, "dos": 2, "tres": 3, "cuatro": 4, "cinco": 5, "seis": 6,
    "siete": 7, "ocho": 8, "nueve": 9, "diez": 10, "once": 11, "doce": 12,
    "trece": 13, "catorce": 14, "quince": 15, "dieciseis": 16,
    "diecisiete": 17, "dieciocho": 18, "diecinueve": 19, "veinte": 20,
    "veintiuno": 21, "veintidos": 22, "veintitres": 23, "veinticuatro": 24,
    "veinticinco": 25, "veintiseis": 26, "veintisiete": 27,
    "veintiocho": 28, "veintinueve": 29, "treinta": 30, "cuarenta": 40,
    "cincuenta": 50, "sesenta": 60, "setenta": 70, "ochenta": 80,
    "noventa": 90, "cien": 100, "ciento": 100, "doscientos": 200,
    "trescientos": 300, "cuatrocientos": 400, "quinientos": 500,
    "seiscientos": 600, "setecientos": 700, "ochocientos": 800,
    "novecientos": 900,
}

MULTIPLICADORES: dict[str, int] = {
    "k": 1_000, "mil": 1_000, "luca": 1_000, "lucas": 1_000,
    "m": 1_000_000, "palo": 1_000_000, "palos": 1_000_000,
    "millon": 1_000_000, "millones": 1_000_000,
}

_UN_UNA: set[str] = {"un", "una"}

MAPEO_EGRESOS: dict[str, str] = {
    # Transporte
    "nafta": "Transporte", "ypf": "Transporte", "shell": "Transporte",
    "axion": "Transporte", "uber": "Transporte", "cabify": "Transporte",
    "didi": "Transporte", "sube": "Transporte", "peaje": "Transporte",
    "estacionamiento": "Transporte", "cochera": "Transporte",
    "taxi": "Transporte", "remis": "Transporte", "colectivo": "Transporte",
    "bondi": "Transporte", "tren": "Transporte", "subte": "Transporte",
    "combustible": "Transporte", "gasoil": "Transporte",
    # Supermercado
    "super": "Supermercado", "supermercado": "Supermercado",
    "coto": "Supermercado", "carrefour": "Supermercado",
    "dia": "Supermercado", "chango mas": "Supermercado",
    "changomas": "Supermercado", "jumbo": "Supermercado",
    "vea": "Supermercado", "disco": "Supermercado",
    "almacen": "Supermercado", "chino": "Supermercado",
    # Salud
    "farmacity": "Salud", "farmacia": "Salud", "remedios": "Salud",
    "medicamentos": "Salud", "medico": "Salud", "doctor": "Salud",
    "obra social": "Salud", "prepaga": "Salud", "dentista": "Salud",
    "odontologo": "Salud", "psicologo": "Salud",
    # Salidas
    "fiesta": "Salidas", "birra": "Salidas", "cerveza": "Salidas",
    "bar": "Salidas", "boliche": "Salidas", "previa": "Salidas",
    "fernet": "Salidas", "vino": "Salidas",
    # Entretenimiento
    "cine": "Entretenimiento", "cinemark": "Entretenimiento",
    "cinemarkhoyts": "Entretenimiento", "hoyts": "Entretenimiento",
    "netflix": "Entretenimiento", "spotify": "Entretenimiento",
    "disney": "Entretenimiento", "teatro": "Entretenimiento",
    "recital": "Entretenimiento", "juego": "Entretenimiento",
    "steam": "Entretenimiento",
    # Comida
    "comida": "Comida", "almuerzo": "Comida", "cena": "Comida",
    "delivery": "Comida", "rappi": "Comida", "pedidosya": "Comida",
    "pizza": "Comida", "helado": "Comida", "empanadas": "Comida",
    "hamburguesa": "Comida", "lomo": "Comida", "kiosco": "Comida",
    "kiosko": "Comida", "panaderia": "Comida", "carniceria": "Comida",
    "verduleria": "Comida", "cafe": "Comida", "desayuno": "Comida",
    "merienda": "Comida", "medialunas": "Comida", "sushi": "Comida",
    "asado": "Comida", "milanesa": "Comida", "milanesas": "Comida",
    "rotiseria": "Comida", "fiambreria": "Comida", "heladeria": "Comida",
    "mcdonalds": "Comida", "burger king": "Comida", "mostaza": "Comida",
    # Servicios
    "luz": "Servicios", "gas": "Servicios", "agua": "Servicios",
    "internet": "Servicios", "wifi": "Servicios", "telefono": "Servicios",
    "celular": "Servicios", "edenor": "Servicios", "edesur": "Servicios",
    "metrogas": "Servicios", "cable": "Servicios",
    # Hogar
    "alquiler": "Hogar", "expensas": "Hogar", "muebles": "Hogar",
    "ferreteria": "Hogar", "limpieza": "Hogar", "bazar": "Hogar",
    # Educación
    "universidad": "Educación", "facultad": "Educación",
    "curso": "Educación", "libro": "Educación", "libros": "Educación",
    "colegio": "Educación",
    # Ropa
    "ropa": "Ropa", "zapatillas": "Ropa", "remera": "Ropa",
    "pantalon": "Ropa", "campera": "Ropa", "zapatos": "Ropa",
    # Mascotas
    "veterinaria": "Mascotas", "veterinario": "Mascotas",
    "mascota": "Mascotas", "perro": "Mascotas", "gato": "Mascotas",
    # Regalos
    "regalo": "Regalos", "regalos": "Regalos", "cumple": "Regalos",
    "cumpleanos": "Regalos",
}

MAPEO_INGRESOS: dict[str, str] = {
    "sueldo": "Sueldo", "salario": "Sueldo", "aguinaldo": "Sueldo",
    "venta": "Ventas", "ventas": "Ventas",
}

_UMBRAL_SIMILITUD = 0.8
_MIN_LETRAS_SIMILITUD = 4

_RE_TOKEN = re.compile(r"\d+(?:[.,]\d+)*[a-z]*|[a-z]+")
_RE_NUMERICO = re.compile(r"^(\d+(?:[.,]\d+)*)([a-z]*)$")
_RE_SOLO_LETRAS = re.compile(r"^[a-z]+$")


# ── Normalización ────────────────────────────────────────────────

def normalizar(texto: str) -> list[str]:
    """Minúsculas, sin tildes ni "$"/puntuación (salvo . , entre dígitos) → tokens."""
    sin_tildes = unicodedata.normalize("NFKD", texto.lower())
    sin_tildes = "".join(c for c in sin_tildes if not unicodedata.combining(c))
    return _RE_TOKEN.findall(sin_tildes)


# ── Montos ───────────────────────────────────────────────────────

def _parse_numero_ar(raw: str) -> float | None:
    """Parsea "2.000", "1,500", "1.500,50", "1,5", "99.90". None si es ambiguo."""
    grupos = re.split(r"[.,]", raw)
    if len(grupos) == 1:
        return float(raw)
    resto = grupos[1:]
    if all(len(g) == 3 for g in resto):
        return float("".join(grupos))
    if 1 <= len(resto[-1]) <= 2 and all(len(g) == 3 for g in resto[:-1]):
        return float(f"{''.join(grupos[:-1])}.{resto[-1]}")
    return None


def _monto_palabras(tokens: list[str], i: int) -> tuple[float, set[int]] | None:
    """Secuencia máxima de números en palabras desde ``i``."""
    total = 0
    actual = 0
    usados: set[int] = set()
    hubo_numero = False
    j = i
    while j < len(tokens):
        tok = tokens[j]
        if tok in NUMEROS_PALABRA:
            actual += NUMEROS_PALABRA[tok]
            hubo_numero = True
        elif tok in _UN_UNA and j + 1 < len(tokens) and tokens[j + 1] in MULTIPLICADORES \
                and tokens[j + 1] not in ("k", "m"):
            actual += 1
            hubo_numero = True
        elif tok == "y" and hubo_numero and j + 1 < len(tokens) \
                and tokens[j + 1] in NUMEROS_PALABRA and 0 < actual % 100 and actual % 10 == 0:
            pass
        elif hubo_numero and tok in MULTIPLICADORES and tok not in ("k", "m"):
            mult = MULTIPLICADORES[tok]
            if mult == 1_000:
                total += (actual or 1) * 1_000
            else:
                total = (total + actual or 1) * 1_000_000
            actual = 0
        elif tok == "mil" and not hubo_numero:
            total += 1_000
            hubo_numero = True
        else:
            break
        usados.add(j)
        j += 1
    valor = total + actual
    if not hubo_numero or valor <= 0:
        return None
    return float(valor), usados


def extraer_monto(tokens: list[str]) -> tuple[float, set[int]] | None:
    """Primer monto válido > 0 y los índices de tokens consumidos."""
    for i, tok in enumerate(tokens):
        m = _RE_NUMERICO.match(tok)
        if m and i + 1 < len(tokens) and tokens[i + 1] in _CONTADORES:
            continue
        if m:
            numero, sufijo = m.groups()
            if sufijo and sufijo not in MULTIPLICADORES:
                continue
            valor = _parse_numero_ar(numero)
            if valor is None:
                continue
            usados = {i}
            if sufijo:
                valor *= MULTIPLICADORES[sufijo]
            elif i + 1 < len(tokens) and tokens[i + 1] in MULTIPLICADORES:
                valor *= MULTIPLICADORES[tokens[i + 1]]
                usados.add(i + 1)
            valor = round(valor, 2)
            if valor > 0:
                return valor, usados
            continue
        if tok in NUMEROS_PALABRA or tok in _UN_UNA or tok == "mil":
            res = _monto_palabras(tokens, i)
            if res is not None:
                return res
    return None


# ── Similitud ────────────────────────────────────────────────────

def similar(token: str, candidatos: tuple[str, ...] | list[str]) -> str | None:
    """Mejor candidato con ratio ≥ 0.8; ambos deben tener ≥ 4 letras."""
    if len(token) < _MIN_LETRAS_SIMILITUD or not _RE_SOLO_LETRAS.match(token):
        return None
    mejor: str | None = None
    mejor_ratio = 0.0
    for cand in candidatos:
        if len(cand) < _MIN_LETRAS_SIMILITUD or " " in cand:
            continue
        ratio = difflib.SequenceMatcher(None, token, cand).ratio()
        if ratio >= _UMBRAL_SIMILITUD and ratio > mejor_ratio:
            mejor, mejor_ratio = cand, ratio
    return mejor


# ── Tipo ─────────────────────────────────────────────────────────

def _es_gasto_exacto(tok: str) -> bool:
    return bool(_RE_VERBO_GASTO.match(tok))


def _es_ingreso_exacto(tok: str) -> bool:
    return (
        tok.startswith(SENALES_INGRESO["prefijos"])
        or tok in SENALES_INGRESO["exactos"]
        or tok in SENALES_INGRESO["sustantivos"]
    )


def detectar_tipo(
    tokens: list[str], consumidos: set[int] | None = None
) -> tuple[str, set[int], bool]:
    """Devuelve (tipo, índices de verbos consumidos, usó_similitud)."""
    excluidos = consumidos or set()
    libres = [i for i in range(len(tokens)) if i not in excluidos]
    usados: set[int] = set()
    es_ingreso = False
    fuzzy = False

    # 1. Multipalabra de ingreso ("me pagaron", "depositaron", ...).
    for i in libres:
        if tokens[i] in SENALES_INGRESO["multipalabra"]:
            es_ingreso = True
            usados.add(i)
            if i > 0 and tokens[i - 1] == "me" and i - 1 not in excluidos:
                usados.add(i - 1)

    sustantivos = set(SENALES_INGRESO["sustantivos"])
    categorias = set(MAPEO_EGRESOS) | set(MAPEO_INGRESOS)
    gasto_exacto: set[int] = set()
    ingreso_sustantivo = False
    for i in libres:
        if i in usados:
            continue
        tok = tokens[i]
        # 2. Señales de ingreso exactas.
        if _es_ingreso_exacto(tok):
            if tok in sustantivos:
                # "venta"/"sueldo" solos indican ingreso, pero un verbo de
                # gasto explícito les gana ("gaste 2000 en venta de garage").
                ingreso_sustantivo = True
            else:
                es_ingreso = True
                usados.add(i)
        # 3. Verbos de gasto exactos.
        elif _es_gasto_exacto(tok):
            gasto_exacto.add(i)
            usados.add(i)

    # Similitud: solo tokens sin match exacto y que no son palabra clave.
    for i in libres:
        if i in usados or tokens[i] in categorias or tokens[i] in RELLENO:
            continue
        tok = tokens[i]
        cand = similar(tok, SENALES_INGRESO["similitud"])
        if cand is not None:
            es_ingreso = True
            fuzzy = True
            if cand not in sustantivos:
                usados.add(i)
            continue
        if similar(tok, _VERBOS_GASTO_CANON) is not None:
            fuzzy = True
            usados.add(i)

    if ingreso_sustantivo and not gasto_exacto:
        es_ingreso = True
    return ("INGRESO" if es_ingreso else "EGRESO"), usados, fuzzy


# ── Categoría ────────────────────────────────────────────────────

def detectar_categoria(
    tokens: list[str], tipo: str, consumidos: set[int] | None = None
) -> tuple[str, bool]:
    """Devuelve (categoría canónica, exacta). Nunca texto libre."""
    excluidos = consumidos or set()
    mapeo = MAPEO_INGRESOS if tipo == "INGRESO" else MAPEO_EGRESOS
    fallback = "Ingreso" if tipo == "INGRESO" else "Otros"
    restantes = [
        tokens[i] for i in range(len(tokens))
        if i not in excluidos and tokens[i] not in RELLENO
    ]

    for a, b in zip(restantes, restantes[1:]):
        if f"{a} {b}" in mapeo:
            return mapeo[f"{a} {b}"], True
    for tok in restantes:
        if tok in mapeo:
            return mapeo[tok], True
    for tok in restantes:
        cand = similar(tok, tuple(mapeo))
        if cand is not None:
            return mapeo[cand], False
    return fallback, False


# ── Nota ─────────────────────────────────────────────────────────

def construir_nota(tokens: list[str], consumidos: set[int]) -> str:
    """Remanente sin monto/verbos, recortando relleno solo en los bordes."""
    resto = [t for i, t in enumerate(tokens) if i not in consumidos]
    while resto and resto[0] in RELLENO:
        resto.pop(0)
    while resto and resto[-1] in RELLENO:
        resto.pop()
    return " ".join(resto)


# ── Orquestación ─────────────────────────────────────────────────

def parsear_movimiento(texto: str) -> dict | None:
    """Parsea un movimiento. None si no hay monto válido > 0."""
    tokens = normalizar(texto)
    monto_res = extraer_monto(tokens)
    if monto_res is None:
        return None
    monto, idx_monto = monto_res
    tipo, idx_tipo, fuzzy_tipo = detectar_tipo(tokens, idx_monto)
    consumidos = idx_monto | idx_tipo
    categoria, exacta = detectar_categoria(tokens, tipo, consumidos)
    nota = construir_nota(tokens, consumidos)
    confianza = 1.0 if exacta and not fuzzy_tipo else 0.8
    return {
        "tipo": tipo,
        "monto": monto,
        "categoria": categoria,
        "nota": nota,
        "confianza": confianza,
    }
