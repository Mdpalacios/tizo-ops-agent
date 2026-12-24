# Imagen de la API. Render la construye con render.yaml.
FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /servicio

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app

RUN useradd --system operador
USER operador

# Render indica el puerto en PORT; en local se usa 8000.
CMD ["sh", "-c", "exec uvicorn app.main:aplicacion --host 0.0.0.0 --port ${PORT:-8000}"]
