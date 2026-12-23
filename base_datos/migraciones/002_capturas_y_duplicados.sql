-- Para bases creadas con la versión anterior de esquema.sql.
BEGIN;
ALTER TABLE public.capturas_operativas ADD COLUMN procesando_desde TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE OR REPLACE FUNCTION public.registrar_incidencia(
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

CREATE OR REPLACE FUNCTION public.crear_incidencia_automatica(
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
COMMIT;
