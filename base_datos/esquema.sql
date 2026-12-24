-- =====================================================================
-- TIZO OPS AGENT · ESQUEMA DE BASE DE DATOS (Supabase PostgreSQL)
--
-- Se ejecuta una sola vez sobre un proyecto de Supabase vacío.
-- Orden de ejecución: esquema.sql y después datos_demo.sql.
--
-- Principios:
--   * El backend (FastAPI) es el único que escribe; usa la clave de servidor.
--   * Las personas autenticadas solo pueden leer, y solo si su perfil
--     está activo (RLS).
--   * Los montos usan NUMERIC y las fechas TIMESTAMPTZ.
--   * Las operaciones que tocan varias tablas son funciones SQL, para que
--     se guarde todo o no se guarde nada.
-- =====================================================================

BEGIN;

-- =====================================================================
-- 1. PERSONAS
-- =====================================================================

-- Perfil operativo de cada cuenta de Supabase Auth.
-- Una cuenta nueva queda INACTIVA hasta que se activa a mano: así, aunque
-- el registro público esté abierto, nadie entra sin autorización.
CREATE TABLE public.perfiles (
    id UUID PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
    nombre_completo TEXT NOT NULL,
    -- analista: consulta y opera. consulta: solo lectura.
    rol TEXT NOT NULL DEFAULT 'consulta' CHECK (rol IN ('analista', 'consulta')),
    activo BOOLEAN NOT NULL DEFAULT FALSE,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Crea el perfil inactivo cuando nace una cuenta en Supabase Auth.
CREATE FUNCTION public.crear_perfil_inicial() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    INSERT INTO public.perfiles (id, nombre_completo)
    VALUES (
        NEW.id,
        COALESCE(NULLIF(NEW.raw_user_meta_data ->> 'nombre_completo', ''),
                 split_part(NEW.email, '@', 1), 'Sin nombre')
    );
    RETURN NEW;
END;
$$;

CREATE TRIGGER al_crear_cuenta
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.crear_perfil_inicial();

-- =====================================================================
-- 2. OPERACIÓN DE TIZO: comercios, órdenes, pagos, entregas y eventos
-- =====================================================================

CREATE TABLE public.comercios (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    codigo_comercio TEXT UNIQUE NOT NULL,
    nombre_comercio TEXT NOT NULL,
    pais TEXT NOT NULL CHECK (pais IN ('Nicaragua', 'Guatemala')),
    ciudad TEXT NOT NULL,
    estado_comercio TEXT NOT NULL DEFAULT 'activo'
        CHECK (estado_comercio IN ('activo', 'pausado', 'inactivo')),
    es_demostracion BOOLEAN NOT NULL DEFAULT FALSE,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.ordenes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    codigo_orden TEXT UNIQUE NOT NULL CHECK (codigo_orden ~ '^TZ-[0-9]{3,8}$'),
    comercio_id UUID NOT NULL REFERENCES public.comercios (id),
    resumen_pedido TEXT NOT NULL,
    estado_orden TEXT NOT NULL CHECK (estado_orden IN
        ('creada', 'en_preparacion', 'lista', 'en_camino', 'completada', 'cancelada')),
    -- Estado de pago que muestra la orden. El registro que manda es "pagos";
    -- si ambos difieren, las reglas lo señalan como inconsistencia.
    estado_pago TEXT NOT NULL CHECK (estado_pago IN
        ('pendiente', 'confirmado', 'rechazado', 'reembolsado')),
    monto_total NUMERIC(12, 2) NOT NULL CHECK (monto_total >= 0),
    moneda TEXT NOT NULL CHECK (moneda IN ('NIO', 'GTQ', 'USD')),
    es_demostracion BOOLEAN NOT NULL DEFAULT FALSE,
    fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Registro de transacciones con tarjeta. Nunca guarda datos de tarjeta.
CREATE TABLE public.pagos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    orden_id UUID NOT NULL REFERENCES public.ordenes (id) ON DELETE CASCADE,
    referencia_transaccion TEXT UNIQUE NOT NULL,
    metodo_pago TEXT NOT NULL DEFAULT 'tarjeta' CHECK (metodo_pago = 'tarjeta'),
    estado_pago TEXT NOT NULL CHECK (estado_pago IN
        ('pendiente', 'confirmado', 'rechazado', 'reembolsado')),
    monto NUMERIC(12, 2) NOT NULL CHECK (monto >= 0),
    moneda TEXT NOT NULL CHECK (moneda IN ('NIO', 'GTQ', 'USD')),
    fecha_registro TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    fecha_confirmacion TIMESTAMPTZ,
    CHECK (estado_pago <> 'confirmado' OR fecha_confirmacion IS NOT NULL)
);

-- Una orden tiene una sola entrega vigente.
CREATE TABLE public.entregas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    orden_id UUID UNIQUE NOT NULL REFERENCES public.ordenes (id) ON DELETE CASCADE,
    estado_entrega TEXT NOT NULL CHECK (estado_entrega IN
        ('sin_iniciar', 'pendiente_asignacion', 'asignada', 'en_ruta', 'entregada', 'fallida')),
    -- Código interno del repartidor, nunca su nombre ni su teléfono.
    repartidor_referencia TEXT,
    fecha_asignacion TIMESTAMPTZ,
    fecha_estimada TIMESTAMPTZ,
    fecha_entrega TIMESTAMPTZ,
    ultima_actualizacion TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (estado_entrega NOT IN ('asignada', 'en_ruta', 'entregada')
           OR repartidor_referencia IS NOT NULL),
    CHECK (estado_entrega <> 'entregada' OR fecha_entrega IS NOT NULL)
);

CREATE TABLE public.eventos_orden (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    orden_id UUID NOT NULL REFERENCES public.ordenes (id) ON DELETE CASCADE,
    tipo_evento TEXT NOT NULL,
    descripcion TEXT NOT NULL,
    actor TEXT NOT NULL CHECK (actor IN ('sistema', 'comercio', 'cliente', 'repartidor', 'operaciones')),
    ocurrido_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =====================================================================
-- 3. ENTRADAS DEL AGENTE: capturas y archivos de evidencia
-- =====================================================================

CREATE TABLE public.capturas_operativas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL REFERENCES public.perfiles (id),
    orden_id UUID REFERENCES public.ordenes (id) ON DELETE SET NULL,
    tipo_captura TEXT NOT NULL CHECK (tipo_captura IN ('fotografia', 'texto', 'mixta')),
    estado_captura TEXT NOT NULL DEFAULT 'procesando'
        CHECK (estado_captura IN ('procesando', 'procesada', 'error')),
    codigo_orden_detectado TEXT,
    descripcion_operador TEXT,
    -- Salida validada del modelo de visión (OCR y descripción).
    datos_fotografia JSONB,
    -- SHA-256 del contenido enviado: evita procesar dos veces lo mismo.
    huella_contenido TEXT NOT NULL,
    detalle_error TEXT,
    -- Permite retomar una lectura que quedó a medias.
    procesando_desde TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (usuario_id, huella_contenido)
);

CREATE TABLE public.archivos_evidencia (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    captura_id UUID NOT NULL REFERENCES public.capturas_operativas (id) ON DELETE CASCADE,
    tipo_archivo TEXT NOT NULL CHECK (tipo_archivo = 'fotografia'),
    ruta_almacenamiento TEXT UNIQUE NOT NULL,
    tipo_mime TEXT NOT NULL,
    tamano_bytes INTEGER NOT NULL CHECK (tamano_bytes > 0),
    creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    -- Fecha en que la política de retención borró el archivo.
    eliminado_en TIMESTAMPTZ
);

-- =====================================================================
-- 4. SALIDAS DEL AGENTE: incidencias, análisis y recomendaciones
-- =====================================================================

CREATE TABLE public.incidencias (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    orden_id UUID REFERENCES public.ordenes (id) ON DELETE CASCADE,
    captura_id UUID UNIQUE REFERENCES public.capturas_operativas (id) ON DELETE SET NULL,
    tipo_incidencia TEXT NOT NULL CHECK (tipo_incidencia IN
        ('orden_sin_repartidor', 'pago_pendiente', 'pago_inconsistente', 'entrega_retrasada',
         'entrega_sin_actualizacion', 'entrega_fallida', 'problema_comercio', 'problema_producto',
         'evidencia_entrega', 'otra')),
    nivel_prioridad TEXT NOT NULL CHECK (nivel_prioridad IN ('critica', 'alta', 'media', 'baja')),
    descripcion TEXT NOT NULL,
    estado_incidencia TEXT NOT NULL DEFAULT 'pendiente'
        CHECK (estado_incidencia IN ('pendiente', 'en_seguimiento', 'resuelta', 'descartada')),
    origen_deteccion TEXT NOT NULL CHECK (origen_deteccion IN ('captura', 'reglas', 'consulta', 'manual')),
    nota_resolucion TEXT,
    creada_por UUID REFERENCES public.perfiles (id),
    creada_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    actualizada_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    -- Marcas de n8n: impiden repetir avisos.
    notificada_en TIMESTAMPTZ,
    ultimo_recordatorio_en TIMESTAMPTZ,
    CHECK (estado_incidencia NOT IN ('resuelta', 'descartada') OR nota_resolucion IS NOT NULL)
);

-- La detección automática no duplica: una incidencia abierta por orden y tipo.
CREATE UNIQUE INDEX incidencia_automatica_abierta
    ON public.incidencias (orden_id, tipo_incidencia)
    WHERE origen_deteccion = 'reglas' AND estado_incidencia IN ('pendiente', 'en_seguimiento');

CREATE TABLE public.analisis_ia (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    -- Vacío mientras la persona no confirma el registro de la incidencia.
    incidencia_id UUID REFERENCES public.incidencias (id) ON DELETE CASCADE,
    captura_id UUID REFERENCES public.capturas_operativas (id) ON DELETE SET NULL,
    orden_id UUID REFERENCES public.ordenes (id) ON DELETE CASCADE,
    solicitado_por UUID REFERENCES public.perfiles (id),
    resumen_analisis TEXT NOT NULL,
    justificacion TEXT NOT NULL,
    nivel_confianza NUMERIC(5, 4) NOT NULL CHECK (nivel_confianza BETWEEN 0 AND 1),
    modelo_utilizado TEXT NOT NULL,
    version_instrucciones TEXT NOT NULL,
    requiere_revision BOOLEAN NOT NULL DEFAULT TRUE,
    -- Resultado completo ya validado por Pydantic y por las salvaguardas.
    resultado_validado JSONB NOT NULL,
    -- Contexto exacto que recibió el modelo, para poder auditar.
    contexto_enviado JSONB NOT NULL,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.recomendaciones (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    incidencia_id UUID NOT NULL REFERENCES public.incidencias (id) ON DELETE CASCADE,
    analisis_id UUID UNIQUE NOT NULL REFERENCES public.analisis_ia (id) ON DELETE CASCADE,
    tipo_accion TEXT NOT NULL,
    accion_recomendada TEXT NOT NULL,
    justificacion TEXT NOT NULL,
    destinatario_mensaje TEXT,
    mensaje_sugerido TEXT,
    estado_recomendacion TEXT NOT NULL DEFAULT 'pendiente'
        CHECK (estado_recomendacion IN ('pendiente', 'aprobada', 'rechazada')),
    decidida_por UUID REFERENCES public.perfiles (id),
    decidida_en TIMESTAMPTZ,
    comentario_decision TEXT,
    creada_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK ((estado_recomendacion = 'pendiente') = (decidida_en IS NULL)),
    CHECK (estado_recomendacion <> 'rechazada' OR comentario_decision IS NOT NULL)
);

-- =====================================================================
-- 5. AUDITORÍA Y AUTOMATIZACIONES
-- =====================================================================

-- Bitácora: cada decisión humana, análisis y ejecución de n8n.
CREATE TABLE public.registro_acciones (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID REFERENCES public.perfiles (id),
    origen TEXT NOT NULL CHECK (origen IN ('persona', 'n8n', 'sistema')),
    tipo_accion TEXT NOT NULL,
    incidencia_id UUID REFERENCES public.incidencias (id) ON DELETE CASCADE,
    orden_id UUID REFERENCES public.ordenes (id) ON DELETE CASCADE,
    detalle JSONB NOT NULL DEFAULT '{}'::JSONB,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (origen <> 'persona' OR usuario_id IS NOT NULL)
);

-- La bitácora es de solo inserción: no se edita.
CREATE FUNCTION public.impedir_edicion_registro() RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
    RAISE EXCEPTION 'registro_acciones es de solo inserción';
END;
$$;

CREATE TRIGGER registro_inmutable
    BEFORE UPDATE ON public.registro_acciones
    FOR EACH ROW EXECUTE FUNCTION public.impedir_edicion_registro();

-- Avisos que n8n entrega al equipo dentro de la aplicación.
CREATE TABLE public.notificaciones (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    incidencia_id UUID REFERENCES public.incidencias (id) ON DELETE CASCADE,
    tipo_notificacion TEXT NOT NULL CHECK (tipo_notificacion IN
        ('nueva_incidencia', 'recordatorio', 'resumen_operativo')),
    titulo TEXT NOT NULL,
    mensaje TEXT NOT NULL,
    leida_en TIMESTAMPTZ,
    creada_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Resúmenes operativos que genera el flujo 3 de n8n.
CREATE TABLE public.reportes_operativos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    titular TEXT NOT NULL,
    resumen TEXT NOT NULL,
    prioridades JSONB NOT NULL,
    indicadores JSONB NOT NULL,
    modelo_utilizado TEXT NOT NULL,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =====================================================================
-- 6. ÍNDICES (consultas frecuentes y claves foráneas)
-- =====================================================================

CREATE INDEX ON public.ordenes (estado_orden, fecha_creacion DESC);
CREATE INDEX ON public.ordenes (comercio_id);
CREATE INDEX ON public.pagos (orden_id);
CREATE INDEX ON public.eventos_orden (orden_id, ocurrido_en DESC);
CREATE INDEX ON public.archivos_evidencia (captura_id);
CREATE INDEX ON public.incidencias (estado_incidencia, creada_en DESC);
CREATE INDEX ON public.incidencias (orden_id);
CREATE INDEX ON public.analisis_ia (incidencia_id);
CREATE INDEX ON public.analisis_ia (captura_id);
CREATE INDEX ON public.recomendaciones (incidencia_id);
CREATE INDEX ON public.recomendaciones (estado_recomendacion, creada_en DESC);
CREATE INDEX ON public.registro_acciones (creado_en DESC);
CREATE INDEX ON public.registro_acciones (incidencia_id, creado_en DESC);
CREATE INDEX ON public.notificaciones (creada_en DESC);

-- =====================================================================
-- 7. FUNCIONES TRANSACCIONALES (solo las ejecuta el backend)
-- =====================================================================

-- Convierte un análisis ya guardado en incidencia + recomendación.
-- Es idempotente: si el análisis (o su captura) ya tiene incidencia,
-- devuelve la existente sin crear otra.
CREATE FUNCTION public.registrar_incidencia(
    p_analisis_id UUID, p_usuario_id UUID,
    p_tipo_incidencia TEXT, p_nivel_prioridad TEXT, p_descripcion TEXT
) RETURNS TABLE (id_incidencia UUID, es_nueva BOOLEAN)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    v_analisis public.analisis_ia;
    v_incidencia_id UUID;
BEGIN
    SELECT * INTO v_analisis FROM public.analisis_ia WHERE id = p_analisis_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'El análisis no existe' USING ERRCODE = 'P0002';
    END IF;
    IF v_analisis.incidencia_id IS NOT NULL THEN
        RETURN QUERY SELECT v_analisis.incidencia_id, FALSE;
        RETURN;
    END IF;

    -- Bloquear la orden impide que dos registros a la vez dupliquen la incidencia.
    PERFORM 1 FROM public.ordenes WHERE id = v_analisis.orden_id FOR UPDATE;

    SELECT i.id INTO v_incidencia_id FROM public.incidencias i
    WHERE i.captura_id = v_analisis.captura_id;
    IF v_incidencia_id IS NOT NULL THEN
        RETURN QUERY SELECT v_incidencia_id, FALSE;
        RETURN;
    END IF;

    -- Ya hay una incidencia abierta del mismo tipo en la orden: el análisis se
    -- suma a ella. «otra» no se une, porque agrupa problemas sin relación.
    SELECT i.id INTO v_incidencia_id FROM public.incidencias i
    WHERE i.orden_id = v_analisis.orden_id AND i.tipo_incidencia = p_tipo_incidencia
      AND p_tipo_incidencia <> 'otra' AND i.estado_incidencia IN ('pendiente', 'en_seguimiento')
    ORDER BY i.creada_en LIMIT 1 FOR UPDATE;
    IF v_incidencia_id IS NOT NULL THEN
        UPDATE public.incidencias SET
            captura_id = COALESCE(captura_id, v_analisis.captura_id),
            -- La prioridad solo sube.
            nivel_prioridad = CASE
                WHEN array_position(ARRAY['critica', 'alta', 'media', 'baja'], p_nivel_prioridad)
                   < array_position(ARRAY['critica', 'alta', 'media', 'baja'], nivel_prioridad)
                THEN p_nivel_prioridad ELSE nivel_prioridad END,
            actualizada_en = NOW()
        WHERE id = v_incidencia_id;
        PERFORM public.vincular_analisis(p_analisis_id, v_incidencia_id);
        INSERT INTO public.registro_acciones
            (usuario_id, origen, tipo_accion, incidencia_id, orden_id, detalle)
        VALUES (p_usuario_id, 'persona', 'analisis_vinculado', v_incidencia_id, v_analisis.orden_id,
                jsonb_build_object('resumen', p_descripcion));
        RETURN QUERY SELECT v_incidencia_id, FALSE;
        RETURN;
    END IF;

    -- Dos análisis de la misma captura terminan en una sola incidencia:
    -- la captura es única y el conflicto lo resuelve la base de datos.
    INSERT INTO public.incidencias
        (orden_id, captura_id, tipo_incidencia, nivel_prioridad, descripcion,
         origen_deteccion, creada_por)
    VALUES
        (v_analisis.orden_id, v_analisis.captura_id, p_tipo_incidencia, p_nivel_prioridad,
         p_descripcion,
         CASE WHEN v_analisis.captura_id IS NULL THEN 'consulta' ELSE 'captura' END,
         p_usuario_id)
    ON CONFLICT (captura_id) DO NOTHING
    RETURNING id INTO v_incidencia_id;

    IF v_incidencia_id IS NULL THEN
        SELECT i.id INTO v_incidencia_id FROM public.incidencias i
        WHERE i.captura_id = v_analisis.captura_id;
        RETURN QUERY SELECT v_incidencia_id, FALSE;
        RETURN;
    END IF;

    PERFORM public.vincular_analisis(p_analisis_id, v_incidencia_id);
    INSERT INTO public.registro_acciones
        (usuario_id, origen, tipo_accion, incidencia_id, orden_id, detalle)
    VALUES (p_usuario_id, 'persona', 'incidencia_registrada', v_incidencia_id, v_analisis.orden_id,
            jsonb_build_object(
                'tipoIncidencia', p_tipo_incidencia, 'nivelPrioridad', p_nivel_prioridad,
                'tipoSugeridoIa', v_analisis.resultado_validado ->> 'tipo_incidencia',
                'prioridadSugeridaIa', v_analisis.resultado_validado ->> 'nivel_prioridad'));
    RETURN QUERY SELECT v_incidencia_id, TRUE;
END;
$$;

-- Une un análisis con su incidencia y crea la recomendación pendiente.
CREATE FUNCTION public.vincular_analisis(p_analisis_id UUID, p_incidencia_id UUID) RETURNS VOID
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
    UPDATE public.analisis_ia SET incidencia_id = p_incidencia_id WHERE id = p_analisis_id;
    INSERT INTO public.recomendaciones
        (incidencia_id, analisis_id, tipo_accion, accion_recomendada, justificacion,
         destinatario_mensaje, mensaje_sugerido)
    SELECT p_incidencia_id, a.id,
           a.resultado_validado ->> 'tipo_accion',
           a.resultado_validado ->> 'recomendacion',
           a.justificacion,
           a.resultado_validado ->> 'destinatario_mensaje',
           a.resultado_validado ->> 'mensaje_sugerido'
    FROM public.analisis_ia a WHERE a.id = p_analisis_id
    ON CONFLICT (analisis_id) DO NOTHING;
END;
$$;

-- Registra la decisión humana sobre una recomendación.
-- Solo se decide una vez; una segunda decisión devuelve error.
CREATE FUNCTION public.decidir_recomendacion(
    p_recomendacion_id UUID, p_usuario_id UUID, p_decision TEXT, p_comentario TEXT
) RETURNS UUID
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    v_recomendacion public.recomendaciones;
    v_orden_id UUID;
BEGIN
    IF p_decision NOT IN ('aprobada', 'rechazada') THEN
        RAISE EXCEPTION 'Decisión no válida' USING ERRCODE = '22023';
    END IF;
    SELECT * INTO v_recomendacion FROM public.recomendaciones
    WHERE id = p_recomendacion_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'La recomendación no existe' USING ERRCODE = 'P0002';
    END IF;
    IF v_recomendacion.estado_recomendacion <> 'pendiente' THEN
        RAISE EXCEPTION 'La recomendación ya fue decidida' USING ERRCODE = '23505';
    END IF;

    UPDATE public.recomendaciones
    SET estado_recomendacion = p_decision, decidida_por = p_usuario_id,
        decidida_en = NOW(), comentario_decision = NULLIF(p_comentario, '')
    WHERE id = p_recomendacion_id;

    -- Aprobar pone la incidencia en seguimiento. Rechazar no la cierra.
    UPDATE public.incidencias
    SET estado_incidencia = CASE
            WHEN p_decision = 'aprobada' AND estado_incidencia = 'pendiente' THEN 'en_seguimiento'
            ELSE estado_incidencia END,
        actualizada_en = NOW()
    WHERE id = v_recomendacion.incidencia_id
    RETURNING orden_id INTO v_orden_id;

    INSERT INTO public.registro_acciones
        (usuario_id, origen, tipo_accion, incidencia_id, orden_id, detalle)
    VALUES (p_usuario_id, 'persona', 'recomendacion_' || p_decision,
            v_recomendacion.incidencia_id, v_orden_id,
            jsonb_build_object('accion', v_recomendacion.accion_recomendada,
                               'comentario', NULLIF(p_comentario, '')));
    RETURN v_recomendacion.incidencia_id;
END;
$$;

-- Incidencia creada por las reglas. Devuelve NULL si ya había una abierta.
CREATE FUNCTION public.crear_incidencia_automatica(
    p_orden_id UUID, p_tipo_incidencia TEXT, p_nivel_prioridad TEXT, p_descripcion TEXT,
    p_origen TEXT, p_usuario_id UUID
) RETURNS UUID
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    v_incidencia_id UUID;
BEGIN
    PERFORM 1 FROM public.ordenes WHERE id = p_orden_id FOR UPDATE;
    IF EXISTS (SELECT 1 FROM public.incidencias
               WHERE orden_id = p_orden_id AND tipo_incidencia = p_tipo_incidencia
                 AND estado_incidencia IN ('pendiente', 'en_seguimiento')) THEN
        RETURN NULL;
    END IF;
    INSERT INTO public.incidencias
        (orden_id, tipo_incidencia, nivel_prioridad, descripcion, origen_deteccion)
    VALUES (p_orden_id, p_tipo_incidencia, p_nivel_prioridad, p_descripcion, 'reglas')
    ON CONFLICT (orden_id, tipo_incidencia)
        WHERE origen_deteccion = 'reglas' AND estado_incidencia IN ('pendiente', 'en_seguimiento')
        DO NOTHING
    RETURNING id INTO v_incidencia_id;
    IF v_incidencia_id IS NOT NULL THEN
        INSERT INTO public.registro_acciones
            (usuario_id, origen, tipo_accion, incidencia_id, orden_id, detalle)
        VALUES (p_usuario_id, p_origen, 'incidencia_detectada', v_incidencia_id, p_orden_id,
                jsonb_build_object('tipoIncidencia', p_tipo_incidencia,
                                   'nivelPrioridad', p_nivel_prioridad));
    END IF;
    RETURN v_incidencia_id;
END;
$$;

-- Incidencia registrada por una persona sin análisis de IA.
CREATE FUNCTION public.registrar_incidencia_manual(
    p_usuario_id UUID, p_orden_id UUID, p_tipo_incidencia TEXT, p_nivel_prioridad TEXT, p_descripcion TEXT
) RETURNS TABLE (id_incidencia UUID, es_nueva BOOLEAN)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    v_incidencia_id UUID;
BEGIN
    PERFORM 1 FROM public.ordenes WHERE id = p_orden_id FOR UPDATE;
    SELECT i.id INTO v_incidencia_id FROM public.incidencias i
    WHERE i.orden_id = p_orden_id AND i.tipo_incidencia = p_tipo_incidencia
      AND p_tipo_incidencia <> 'otra' AND i.estado_incidencia IN ('pendiente', 'en_seguimiento')
    ORDER BY i.creada_en LIMIT 1;
    IF v_incidencia_id IS NOT NULL THEN
        RETURN QUERY SELECT v_incidencia_id, FALSE;
        RETURN;
    END IF;

    INSERT INTO public.incidencias
        (orden_id, tipo_incidencia, nivel_prioridad, descripcion, origen_deteccion, creada_por)
    VALUES (p_orden_id, p_tipo_incidencia, p_nivel_prioridad, p_descripcion, 'manual', p_usuario_id)
    RETURNING id INTO v_incidencia_id;
    INSERT INTO public.registro_acciones
        (usuario_id, origen, tipo_accion, incidencia_id, orden_id, detalle)
    VALUES (p_usuario_id, 'persona', 'incidencia_registrada', v_incidencia_id, p_orden_id,
            jsonb_build_object('tipoIncidencia', p_tipo_incidencia, 'nivelPrioridad', p_nivel_prioridad));
    RETURN QUERY SELECT v_incidencia_id, TRUE;
END;
$$;

-- Aviso de n8n sobre una incidencia. Devuelve FALSE si ya se había dado:
--   * nueva_incidencia: una sola vez.
--   * recordatorio: como máximo uno cada p_horas_minimas.
CREATE FUNCTION public.registrar_aviso(
    p_incidencia_id UUID, p_tipo TEXT, p_titulo TEXT, p_mensaje TEXT, p_horas_minimas INTEGER
) RETURNS BOOLEAN
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    v_orden_id UUID;
BEGIN
    IF p_tipo = 'nueva_incidencia' THEN
        UPDATE public.incidencias SET notificada_en = NOW()
        WHERE id = p_incidencia_id AND notificada_en IS NULL
        RETURNING orden_id INTO v_orden_id;
    ELSE
        UPDATE public.incidencias SET ultimo_recordatorio_en = NOW()
        WHERE id = p_incidencia_id
          AND estado_incidencia IN ('pendiente', 'en_seguimiento')
          AND (ultimo_recordatorio_en IS NULL
               OR ultimo_recordatorio_en <= NOW() - make_interval(hours => p_horas_minimas))
        RETURNING orden_id INTO v_orden_id;
    END IF;
    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;

    INSERT INTO public.notificaciones (incidencia_id, tipo_notificacion, titulo, mensaje)
    VALUES (p_incidencia_id, p_tipo, p_titulo, p_mensaje);
    INSERT INTO public.registro_acciones (origen, tipo_accion, incidencia_id, orden_id, detalle)
    VALUES ('n8n', 'aviso_' || p_tipo, p_incidencia_id, v_orden_id,
            jsonb_build_object('titulo', p_titulo));
    RETURN TRUE;
END;
$$;

-- Borra lo leído de las fotografías que la retención elimina.
CREATE FUNCTION public.purgar_lecturas(p_capturas UUID[]) RETURNS VOID
LANGUAGE sql SET search_path = '' AS $$
    UPDATE public.capturas_operativas
    SET datos_fotografia = datos_fotografia
        || '{"texto_extraido": "", "descripcion_visual": "", "referencia_visible": null}'::JSONB
    WHERE id = ANY (p_capturas) AND datos_fotografia IS NOT NULL;
    UPDATE public.analisis_ia
    SET contexto_enviado = contexto_enviado #- '{contenido_reportado,lectura_fotografia}'
    WHERE captura_id = ANY (p_capturas);
$$;

-- Nadie salvo el backend puede ejecutar estas funciones.
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;

-- =====================================================================
-- 8. SEGURIDAD A NIVEL DE FILA (RLS)
-- =====================================================================

-- Indica si quien consulta tiene un perfil activo.
CREATE FUNCTION public.tiene_perfil_activo() RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.perfiles WHERE id = (SELECT auth.uid()) AND activo
    );
$$;
REVOKE EXECUTE ON FUNCTION public.tiene_perfil_activo() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.tiene_perfil_activo() TO authenticated, service_role;

-- Todas las tablas: lectura para perfiles activos; ninguna escritura
-- directa. La clave de servidor del backend no pasa por RLS.
DO $$
DECLARE
    v_tabla TEXT;
BEGIN
    FOREACH v_tabla IN ARRAY ARRAY[
        'comercios', 'ordenes', 'pagos', 'entregas', 'eventos_orden', 'capturas_operativas',
        'archivos_evidencia', 'incidencias', 'analisis_ia', 'recomendaciones',
        'registro_acciones', 'notificaciones', 'reportes_operativos'
    ] LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', v_tabla);
        EXECUTE format(
            'CREATE POLICY lectura_perfil_activo ON public.%I FOR SELECT TO authenticated
             USING ((SELECT public.tiene_perfil_activo()))', v_tabla);
        EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', v_tabla);
        EXECUTE format('GRANT SELECT ON public.%I TO authenticated', v_tabla);
        EXECUTE format('GRANT ALL ON public.%I TO service_role', v_tabla);
    END LOOP;
END;
$$;

-- La bitácora solo admite inserciones, también para la clave de servidor.
REVOKE UPDATE, DELETE, TRUNCATE ON public.registro_acciones FROM service_role;

-- Cada persona solo ve su propio perfil.
ALTER TABLE public.perfiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY lectura_perfil_propio ON public.perfiles FOR SELECT TO authenticated
    USING (id = (SELECT auth.uid()));
REVOKE ALL ON public.perfiles FROM anon, authenticated;
GRANT SELECT ON public.perfiles TO authenticated;
GRANT ALL ON public.perfiles TO service_role;

-- =====================================================================
-- 9. ALMACENAMIENTO DE EVIDENCIAS
-- =====================================================================

-- Bucket privado: se accede con enlaces temporales que firma el backend.
-- Sin políticas en storage.objects, ninguna persona lo lee directamente.
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('evidencias', 'evidencias', FALSE, 15728640)
ON CONFLICT (id) DO NOTHING;

COMMIT;
