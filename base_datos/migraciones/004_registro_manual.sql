-- Para bases creadas con la versión anterior de esquema.sql.
BEGIN;
ALTER TABLE public.incidencias DROP CONSTRAINT incidencias_origen_deteccion_check;
ALTER TABLE public.incidencias ADD CONSTRAINT incidencias_origen_deteccion_check
    CHECK (origen_deteccion IN ('captura', 'reglas', 'consulta', 'manual'));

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
REVOKE EXECUTE ON FUNCTION public.registrar_incidencia_manual(UUID, UUID, TEXT, TEXT, TEXT)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_incidencia_manual(UUID, UUID, TEXT, TEXT, TEXT) TO service_role;
COMMIT;
