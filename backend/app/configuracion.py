"""Configuración del backend, leída de variables de entorno.

Si falta una variable obligatoria la aplicación no arranca y el mensaje dice
cuál es. Así un despliegue incompleto se nota de inmediato.
"""

from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Configuracion(BaseSettings):
    """Variables de entorno del servicio. Ver .env.example en la raíz."""

    model_config = SettingsConfigDict(env_file=(".env", "../.env"), extra="ignore")

    entorno: str = "desarrollo"
    nombre_aplicacion: str = "Tizo Ops Agent"
    origenes_permitidos: str = "http://localhost:3000"

    supabase_url: str = Field(min_length=1)
    supabase_clave_servidor: str = Field(min_length=1)
    bucket_evidencias: str = "evidencias"

    gemini_api_key: str = Field(min_length=1)
    gemini_modelo: str = Field(min_length=1)

    # URL completa del webhook de n8n. Vacía = no se avisa a n8n.
    n8n_url: str = ""
    # Clave compartida: el backend la envía a n8n y n8n la envía al backend.
    n8n_clave_webhook: str = Field(min_length=24)

    # Cuenta inactiva que figura como autora de los reportes de campo. Vacía = no se reciben.
    usuario_reportes_id: str = ""

    dias_retencion_evidencias: int = Field(default=90, ge=1)

    @property
    def lista_origenes(self) -> list[str]:
        """Orígenes web autorizados a llamar a la API."""
        return [origen.strip().rstrip("/") for origen in self.origenes_permitidos.split(",") if origen.strip()]


@lru_cache
def obtener_configuracion() -> Configuracion:
    """Devuelve la configuración; se lee una sola vez por proceso."""
    return Configuracion()
