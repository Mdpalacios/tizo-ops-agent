"""Los catálogos se escriben en SQL, Python y TypeScript: aquí se comprueba que coincidan."""

import re
from pathlib import Path

import pytest

from app.modelos.catalogos import EstadoIncidencia, NivelPrioridad, TipoIncidencia

RAIZ = Path(__file__).resolve().parents[2]


def leer(ruta: str) -> str:
    return (RAIZ / ruta).read_text(encoding="utf-8")


@pytest.mark.parametrize("columna, catalogo", [
    ("tipo_incidencia", TipoIncidencia), ("nivel_prioridad", NivelPrioridad),
    ("estado_incidencia", EstadoIncidencia),
])
def test_sql_coincide_con_python(columna, catalogo):
    tabla = leer("base_datos/esquema.sql").split("CREATE TABLE public.incidencias (")[1].split("\n);")[0]
    valores = re.search(rf"CHECK \({columna} IN\s*\(([^)]*)\)", tabla).group(1)
    assert set(re.findall(r"'(\w+)'", valores)) == set(catalogo)


@pytest.mark.parametrize("nombre, catalogo", [
    ("TipoIncidencia", TipoIncidencia), ("NivelPrioridad", NivelPrioridad),
])
def test_typescript_coincide_con_python(nombre, catalogo):
    tipo = re.search(rf"export type {nombre} =([^;]*);", leer("frontend/types/operacion.ts")).group(1)
    assert set(re.findall(r'"(\w+)"', tipo)) == set(catalogo)
