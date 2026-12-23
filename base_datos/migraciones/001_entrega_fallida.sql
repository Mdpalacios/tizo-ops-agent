-- Para bases creadas con la versión anterior de esquema.sql.
BEGIN;
ALTER TABLE public.incidencias DROP CONSTRAINT incidencias_tipo_incidencia_check;
ALTER TABLE public.incidencias ADD CONSTRAINT incidencias_tipo_incidencia_check CHECK (tipo_incidencia IN
    ('orden_sin_repartidor', 'pago_pendiente', 'pago_inconsistente', 'entrega_retrasada',
     'entrega_sin_actualizacion', 'entrega_fallida', 'problema_comercio', 'problema_producto',
     'evidencia_entrega', 'otra'));
COMMIT;
