# Tizo Ops Agent

> [!IMPORTANT]
> **PROYECTO NO OFICIAL.** No está afiliado a Tizo, ni cuenta con su respaldo, ni se conecta a sus sistemas. **Todos los datos son ficticios.**

Agente de inteligencia artificial para el analista de Operaciones de Tizo. Desde el celular, el analista toma una fotografía, describe lo que sucede y recibe un análisis contrastado con los registros de órdenes, pagos y entregas. El agente clasifica el problema, le asigna una prioridad y propone una acción. La persona la aprueba o la rechaza, y todo queda en el historial.

## Qué hace

- Captura con fotografía, descripción escrita o ambas.
- Lee etiquetas, comprobantes y evidencias de entrega.
- Consulta órdenes, comercios, pagos y entregas.
- Detecta órdenes sin repartidor, pagos pendientes o que no cuadran, y entregas retrasadas o sin noticias.
- Clasifica, prioriza y recomienda una acción justificada. No cancela, cobra ni reembolsa.
- Pide aprobación humana y conserva evidencias, análisis y decisiones.
- Automatiza avisos, seguimiento, resumen diario, informe semanal y aviso de fallas con n8n.
- Recibe reportes de campo por Telegram, que el analista revisa antes de convertirlos en incidencia.

## Cómo está armado

| Carpeta | Contenido | Se publica en |
|---|---|---|
| `frontend/` | Aplicación web instalable: Next.js, TypeScript y Tailwind | Vercel |
| `backend/` | API: FastAPI, reglas de operación y agente con Gemini | Render |
| `base_datos/` | Esquema y datos de demostración de PostgreSQL | Supabase |
| `automatizaciones/flujos/` | Seis flujos exportados | n8n |
| `documentacion/` | [Arquitectura](documentacion/arquitectura.md), [instrucciones de la IA](documentacion/instrucciones_ia.md) y [guía de usuario](documentacion/guia_usuario.md) | |

## Ejecutar en local

Necesitas Python 3.13, Node.js 22 o posterior, un proyecto de Supabase y una clave de la API de Gemini. La suscripción Google AI Pro no cubre la API, que tiene un nivel gratuito y otro de pago.

### 1. Base de datos

En el editor SQL de un proyecto **nuevo** de Supabase, ejecuta en este orden:

1. `base_datos/esquema.sql`, una sola vez. Crea tablas, funciones, permisos y el almacén privado de evidencias.
2. `base_datos/datos_demo.sql`. Puedes repetirlo: restablece las órdenes de demostración con horas relativas al momento actual.

**Si la base ya existía,** no repitas `esquema.sql`: ejecuta en orden los archivos de `base_datos/migraciones/` que todavía no hayas aplicado, antes de publicar el backend nuevo. Cada cambio futuro del esquema se agrega como una migración numerada y también en `esquema.sql`.

### 2. Cuenta del analista

1. En **Authentication > Users > Add user**, crea la cuenta con correo y contraseña, y márcala como confirmada.
2. Las cuentas nacen inactivas. Actívala en el editor SQL con el correo que usaste:

```sql
UPDATE public.perfiles SET nombre_completo = 'Tu nombre', rol = 'analista', activo = TRUE
WHERE id = (SELECT id FROM auth.users WHERE email = 'correo@ejemplo.com');
```

El rol `consulta` permite ver la información sin registrar ni decidir. Desactiva el registro público en la configuración de Authentication: la aplicación no lo usa.

### 3. Backend

Copia `.env.example` como `backend/.env` y complétalo. La clave de Gemini se crea en [Google AI Studio](https://aistudio.google.com/api-keys). Si falta una variable obligatoria, el servicio no arranca y dice cuál es.

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
uvicorn app.main:aplicacion --reload
```

La documentación de la API queda en `http://localhost:8000/docs`.

### 4. Frontend

Copia la última sección de `.env.example` como `frontend/.env.local` y complétala.

```bash
cd frontend
npm install
npm run dev
```

Abre `http://localhost:3000`. El navegador solo permite la cámara en `localhost` o con HTTPS: para probar desde el celular usa la versión publicada.

## Publicar

El orden importa, porque cada servicio necesita la dirección del anterior.

1. **Supabase.** Sigue los pasos 1 y 2 de la sección anterior.
2. **Vercel.** Importa el repositorio con `frontend` como directorio raíz. Agrega las tres variables `NEXT_PUBLIC_…`. La del backend se completa después del paso 3, con la que asigne Render; luego vuelve a desplegar.
3. **Render.** En **New > Blueprint**, elige el repositorio. Render lee `render.yaml` y pide las claves de Supabase y Gemini, la dirección de Vercel (`ORIGENES_PERMITIDOS`) y la del webhook (`N8N_URL`). Comprueba que `/api/salud` responda.
4. **n8n.**
   - Crea una credencial **Header Auth** con el nombre de cabecera `X-Clave-Automatizacion` y el valor de `N8N_CLAVE_WEBHOOK` que generó Render.
   - Importa los archivos de `automatizaciones/flujos/` y elige esa credencial en el webhook y en cada nodo HTTP.
   - En el nodo **Configuración** de cada flujo, escribe la dirección que asignó Render.
   - Activa los flujos. La dirección de producción del webhook es el valor de `N8N_URL`.

### Flujos 4 a 6

- **4, aviso de fallas.** Crea la credencial de Telegram y escribe tu Chat ID. En cada uno de los demás flujos, abre **⋯ > Settings > Error workflow** y elige este. Solo se dispara con ejecuciones automáticas, no con las manuales.
- **5, informe semanal.** Crea una hoja de Google con los encabezados `fecha, ordenesActivas, ordenesConAlerta, incidenciasAbiertas, recomendacionesPendientes, criticas, altas`. Escribe su ID y el destinatario, y conecta Google Sheets y Gmail.
- **6, reportes de campo.**
  1. En **Authentication > Users**, crea una cuenta para los reportes y **no la actives**.
  2. Copia su ID en la variable `USUARIO_REPORTES_ID` de Render.
  3. En el flujo, escribe en **Restrict to Chat IDs** los remitentes autorizados. No lo dejes vacío.
  - Los reportes aparecen en **Capturar** durante 7 días y nunca crean una incidencia solos.

En el plan gratuito de Render el servicio se duerme cuando no recibe visitas y la primera petición tarda. Abre la aplicación un minuto antes de una demostración.

## Pruebas

```bash
cd backend
ruff check .
python -m pytest
python -m pruebas.evaluar_agente   # Gemini real, consume cuota

cd ../frontend
npm run lint
npm test
npm run build
```

- GitHub Actions ejecuta todo lo anterior, incluidas las de integración, salvo `evaluar_agente`.
- Las pruebas de reglas no necesitan red.
- Las de integración usan un Supabase **local** y se omiten si no está. Requieren `psql`, y se activan con `PRUEBAS_SUPABASE_URL`, `PRUEBAS_SUPABASE_CLAVE` y `PRUEBAS_BASE_DATOS`. Usan un doble de Gemini, que nunca se ejecuta en la aplicación.
- `evaluar_agente` mide la calidad de la IA con ocho casos, entre ellos una orden sana, una que no existe y una instrucción escondida.

## Si algo falla

| Síntoma | Qué revisar |
|---|---|
| Entra, pero la aplicación dice que la cuenta no está activa | El `UPDATE` del paso 2 |
| La aplicación no conecta con el servidor | `ORIGENES_PERMITIDOS` debe ser la dirección de Vercel exacta, sin barra final |
| «La clave de Gemini no es válida» o límite de uso | `GEMINI_API_KEY` en Render y la cuota en Google AI Studio |
| No llegan avisos | Que el flujo 1 esté activo, `N8N_URL` y la credencial. El historial muestra los avisos fallidos |
| La cámara no abre | El permiso del navegador y que la dirección use HTTPS |

## Seguridad

- Las claves viven solo en Render y n8n. El navegador recibe únicamente la clave pública de Supabase.
- Las evidencias están en un almacén privado y se ven con enlaces temporales. Se eliminan a los 90 días (`DIAS_RETENCION_EVIDENCIAS`).
- Los números que parecen tarjetas se ocultan en los textos antes de guardarlos o analizarlos. La fotografía original se conserva tal como se tomó y se envía a Gemini: evita fotografiar tarjetas. Con datos reales usa el nivel de pago de Gemini.
- El backend solo puede agregar entradas a la bitácora; no puede editarlas ni borrarlas.
- Cada cuenta puede hacer 20 solicitudes a la IA por minuto.
