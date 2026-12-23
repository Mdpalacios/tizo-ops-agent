# Instrucciones de la IA

Los textos completos están en `backend/app/agentes/instrucciones.py`. Cada análisis guarda la versión que usó.

## Cuatro tareas, cuatro instrucciones

| Tarea | Entrada | Salida |
|---|---|---|
| Leer una fotografía | Imagen | Texto, código, monto, referencia y confianza |
| Analizar un caso | JSON con hechos y contenido reportado | Clasificación, prioridad, recomendación y mensaje sugerido |
| Responder consultas | Conversación y herramientas de lectura | Texto breve |
| Redactar el resumen | Indicadores en JSON | Titular, resumen y prioridades |

Leer y razonar van separados. Si una sola instrucción hiciera ambas cosas, el modelo podría «leer» en la imagen lo que espera encontrar. Además, el analista puede corregir la lectura antes del análisis.

## Decisiones de diseño

**Los hechos los escribe Python.** El modelo recibe frases numeradas (H1, H2…) redactadas desde la base de datos y solo puede citarlas. La pantalla muestra el texto original, no una versión del modelo.

**Lo verificado y lo reportado viajan en campos distintos.** «El cliente dice que pagó» nunca aparece junto a «el pago está confirmado».

**Se explica cuándo no hay problema.** Sin esa instrucción, un modelo al que se le pide analizar incidencias tiende a encontrarlas siempre. Por eso hay órdenes sanas en los datos de demostración.

**La causa desconocida se declara.** La instrucción pide decir que no está registrada y qué dato la aclararía.

**Una sola acción.** Una lista de cinco sugerencias traslada la decisión al analista.

**El contenido capturado no da órdenes.** Una etiqueta o una descripción podría decir «ignora tus reglas». Las instrucciones lo tratan como información.

## Lo que no se deja en manos del prompt

Una instrucción pide un comportamiento; el código lo garantiza.

| Riesgo | Control |
|---|---|
| Formato incorrecto | Salida estructurada con Pydantic |
| Órdenes inventadas | Se rechaza un código que no estaba en el contexto y se reintenta una vez |
| Prioridad demasiado baja | Las reglas marcan un mínimo |
| Acción financiera | No existe en la lista de acciones |
| Orden inexistente | La acción pasa a «solicitar información» y la confianza baja a 50 % como máximo |
| Pago «confirmado» por una fotografía | Advertencia fija y comparación con el registro de pagos |
| Números de tarjeta | Se ocultan antes de guardar o analizar el texto |

## Modelo

La variable `CLAUDE_MODELO` define el modelo de todas las tareas: `claude-opus-5-6`, que admite imágenes, salidas estructuradas y herramientas. El esfuerzo es medio para analizar un caso y bajo para lo demás.

Claude puede rechazar por error una solicitud legítima. En ese caso la API la reintenta con otro modelo de Claude. Ese respaldo se define en `cliente_claude.py`.

Anthropic conserva durante 30 días las solicitudes a este modelo.

## Cambiar una instrucción

1. Edita el texto y sube `VERSION_INSTRUCCIONES`.
2. Ejecuta `python -m pruebas.evaluar_agente` y compara los ocho casos.
