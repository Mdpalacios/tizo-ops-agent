-- Para bases creadas con la versión anterior de esquema.sql.
BEGIN;
REVOKE UPDATE, DELETE, TRUNCATE ON public.registro_acciones FROM service_role;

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
REVOKE EXECUTE ON FUNCTION public.purgar_lecturas(UUID[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purgar_lecturas(UUID[]) TO service_role;
COMMIT;
