"""Base común de los esquemas que viajan por la API."""

from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel


class EsquemaApi(BaseModel):
    """Python usa snake_case y el JSON de la API usa camelCase.

    La conversión ocurre aquí, en un solo lugar, para que los tipos de
    TypeScript y los de Pydantic coincidan sin traducciones manuales.
    """

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)
