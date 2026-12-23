# Arquitectura

## Vista general

```mermaid
flowchart LR
    A[Celular del analista<br/>PWA en Vercel] -->|sesión| S[(Supabase<br/>Auth, PostgreSQL, Storage)]
    A -->|foto, texto, decisiones| F[FastAPI en Render]
    F -->|datos y evidencias| S
    F -->|visión y razonamiento| C[API de Gemini]
    F -->|nueva incidencia| N[n8n]
    N -->|seguimiento y resumen| F
```

Toda la lógica pasa por FastAPI. El navegador solo habla con Supabase para iniciar sesión, y n8n no toca la base de datos: decide cuándo ocurre algo, y la API decide qué ocurre. Así cada regla existe en un solo lugar.

## Recorrido de una captura

1. El celular envía la fotografía, la descripción o ambas a `POST /api/capturas`.
2. La API valida el contenido real de la fotografía, la guarda y pide a Gemini que la lea.
3. El analista corrige lo leído y elige la orden.
4. `POST /api/agente/analizar` consulta la orden, aplica las reglas y compara la fotografía con los registros.
5. El modelo recibe un JSON con los hechos verificados separados de lo reportado. Las salvaguardas revisan su respuesta.
6. El analista confirma con `POST /api/incidencias`. Hasta aquí no existía ninguna incidencia.
7. La API avisa a n8n, que entrega la notificación.
8. El analista aprueba o rechaza la recomendación. La decisión queda en la bitácora.

## Backend

| Módulo | Responsabilidad |
|---|---|
| `api/` | Endpoints y permisos |
| `servicios/` | Casos de uso |
| `reglas/` | Detección, comparación, códigos, archivos y salvaguardas. Sin IA ni red |
| `agentes/` | Contexto, instrucciones, análisis y asistente |
| `vision/` | Lectura de fotografías |
| `base_datos/` | Acceso a Supabase y evidencias |
| `esquemas/`, `modelos/` | Contratos Pydantic y catálogos |

## Base de datos

- **Operación:** `comercios`, `ordenes`, `pagos`, `entregas`, `eventos_orden`.
- **Agente:** `capturas_operativas`, `archivos_evidencia`, `analisis_ia`, `incidencias`, `recomendaciones`.
- **Control:** `perfiles`, `registro_acciones`, `notificaciones`, `reportes_operativos`.

Registrar una incidencia o decidir una recomendación modifica varias tablas. Eso ocurre en funciones SQL, para que se guarde todo o nada. La bitácora `registro_acciones` no admite ediciones.

Cada análisis conserva el contexto que recibió la IA, el modelo y la versión de las instrucciones: se puede reconstruir por qué se recomendó algo.

## Automatizaciones

| Flujo | Cuándo | Qué hace |
|---|---|---|
| 1. Aviso de nueva incidencia | Al registrarse una incidencia | La consulta, comprueba que no se haya notificado y entrega el aviso |
| 2. Seguimiento | Cada 2 horas | Detecta problemas nuevos y recuerda las incidencias sin avances |
| 3. Resumen diario | 7:00, hora de Managua | Genera el resumen con IA y elimina evidencias vencidas |

La API y n8n se identifican con la misma clave en la cabecera `X-Clave-Automatizacion`. Los avisos son idempotentes: si un flujo se repite, no hay duplicados.

## Reglas de detección

Los umbrales son supuestos para la demostración, porque Tizo no los ha publicado. Están juntos en `backend/app/reglas/deteccion.py`.

| Situación | Prioridad |
|---|---|
| Orden pagada, sin repartidor por 20 min | Media; alta desde 45 min |
| Pago pendiente por 30 min | Media |
| El registro de pagos no coincide con la orden | Alta |
| Entrega después de su hora estimada | Media; alta desde 30 min; crítica desde 120 min |
| Entrega sin noticias por 30 min | Media |
| Entrega fallida en una orden abierta | Alta; crítica si ya está pagada |

## Decisiones

- **Las reglas detectan y la IA interpreta.** Un retraso es una resta: no necesita un modelo. La IA aporta en lo que las reglas no pueden leer: una fotografía, una descripción o una contradicción.
- **La IA no puede bajar la prioridad de una regla,** aunque elija otro tipo de incidencia. Puede subirla si el contexto lo justifica.
- **Confirmar antes de registrar.** El analista ve el análisis completo antes de crear la incidencia.
- **Sin repetidos.** Una huella del contenido reconoce la misma captura y lleva a la incidencia existente.
- **Sin acciones irreversibles.** La lista de acciones es cerrada y no incluye cancelar, cobrar ni reembolsar.

## Límites conocidos

- La captura no graba ni transcribe voz: se dejó fuera para mantener la solución simple.
- Las órdenes son datos ficticios en Supabase. Usar las reales requiere una conexión con los sistemas de Tizo.
- Los avisos llegan dentro de la aplicación. No hay correo ni WhatsApp.
- Aprobar una recomendación registra la decisión, pero no ejecuta la acción: la hace una persona.
- Sin conexión, la aplicación lo indica y no guarda capturas para enviarlas después.
