-- =====================================================================
-- TIZO OPS AGENT · DATOS DE DEMOSTRACIÓN
--
-- TODOS LOS DATOS SON FICTICIOS. No representan comercios, órdenes,
-- pagos ni repartidores reales de Tizo. Todos los comercios y las órdenes son
-- de Nicaragua, con montos en córdobas.
--
-- Se puede ejecutar cuantas veces haga falta: borra las órdenes de
-- demostración (con sus incidencias, análisis y decisiones) y las vuelve
-- a crear con horas relativas al momento actual. Conviene ejecutarlo justo
-- antes de una demostración, para que los retrasos sean creíbles.
-- No toca registros que no estén marcados con es_demostracion.
-- =====================================================================

BEGIN;

-- Limpieza limitada a los datos de demostración.
-- Las capturas quedan sin orden al borrarla, por eso se eliminan primero
-- las que pertenecen a una orden de demostración.
DELETE FROM public.incidencias WHERE orden_id IN (SELECT id FROM public.ordenes WHERE es_demostracion);
DELETE FROM public.capturas_operativas WHERE orden_id IN (SELECT id FROM public.ordenes WHERE es_demostracion);
DELETE FROM public.ordenes WHERE es_demostracion;
DELETE FROM public.comercios c
WHERE c.es_demostracion AND NOT EXISTS (SELECT 1 FROM public.ordenes o WHERE o.comercio_id = c.id);

-- Comercios ficticios de Nicaragua.
INSERT INTO public.comercios (codigo_comercio, nombre_comercio, pais, ciudad, es_demostracion) VALUES
    ('COM-001', 'Pulpería Doña Marta (demo)', 'Nicaragua', 'Managua', TRUE),
    ('COM-002', 'Electro Volcán (demo)', 'Nicaragua', 'León', TRUE),
    ('COM-003', 'Mercadito Los Mangos (demo)', 'Nicaragua', 'Masaya', TRUE),
    ('COM-004', 'Hogar El Malinche (demo)', 'Nicaragua', 'Granada', TRUE),
    ('COM-005', 'Cafetín El Pinar (demo)', 'Nicaragua', 'Estelí', TRUE),
    ('COM-006', 'Librería La Brisa (demo)', 'Nicaragua', 'Matagalpa', TRUE)
ON CONFLICT (codigo_comercio) DO NOTHING;

-- Órdenes. minutos = antigüedad de la orden respecto a ahora.
INSERT INTO public.ordenes
    (codigo_orden, comercio_id, resumen_pedido, estado_orden, estado_pago, monto_total, moneda,
     es_demostracion, fecha_creacion)
SELECT d.codigo, c.id, d.resumen, d.estado, d.pago, d.monto, 'NIO', TRUE,
       NOW() - make_interval(mins => d.minutos)
FROM (VALUES
    -- Escenario A: orden pagada y lista, sin repartidor.
    ('TZ-1024', 'COM-001', 'Canasta básica, 6 artículos', 'lista', 'confirmado', 1250.00, 95),
    -- Escenario C: entrega en ruta, retrasada y sin actualizaciones.
    ('TZ-1025', 'COM-002', 'Licuadora de 10 velocidades', 'en_camino', 'confirmado', 2890.50, 190),
    -- Escenario B: pago pendiente en el registro.
    ('TZ-1026', 'COM-003', 'Despensa semanal, 14 artículos', 'creada', 'pendiente', 1385.75, 70),
    -- Escenario D: orden entregada, sirve para evidencia de entrega.
    ('TZ-1027', 'COM-001', 'Paquete de limpieza para el hogar', 'completada', 'confirmado', 640.00, 300),
    -- Escenario B2: la orden dice "confirmado" y el registro de pagos no coincide.
    ('TZ-1028', 'COM-004', 'Juego de sábanas matrimonial', 'en_preparacion', 'confirmado', 1459.00, 55),
    -- Escenario E: el comercio reporta una incidencia.
    ('TZ-1029', 'COM-002', 'Ventilador de pedestal', 'en_preparacion', 'confirmado', 1799.00, 25),
    -- Orden sana: comprueba que el agente no marca todo como problema.
    ('TZ-1030', 'COM-005', 'Café molido y rosquillas', 'en_camino', 'confirmado', 428.50, 35),
    ('TZ-1031', 'COM-004', 'Lámpara de mesa', 'completada', 'confirmado', 975.00, 420),
    -- Escenario F: en ruta, a tiempo, pero sin noticias del repartidor.
    ('TZ-1032', 'COM-005', 'Cuajada, güirilas y crema', 'en_camino', 'confirmado', 365.00, 85),
    -- Escenario G: retraso de más de dos horas.
    ('TZ-1033', 'COM-003', 'Hamaca tejida a mano', 'en_camino', 'confirmado', 1650.00, 260),
    ('TZ-1034', 'COM-006', 'Paquete de útiles escolares', 'completada', 'confirmado', 890.00, 360),
    -- Orden cancelada y reembolsada: ya no necesita atención.
    ('TZ-1035', 'COM-006', 'Mochila escolar', 'cancelada', 'reembolsado', 720.00, 480)
) AS d (codigo, comercio, resumen, estado, pago, monto, minutos)
JOIN public.comercios c ON c.codigo_comercio = d.comercio;

-- Registro de pagos con tarjeta (sin ningún dato de tarjeta).
INSERT INTO public.pagos
    (orden_id, referencia_transaccion, estado_pago, monto, moneda, fecha_registro, fecha_confirmacion)
SELECT o.id, d.referencia, d.estado, d.monto, o.moneda, o.fecha_creacion + INTERVAL '1 minute',
       CASE WHEN d.estado = 'confirmado' THEN o.fecha_creacion + INTERVAL '2 minutes' END
FROM (VALUES
    ('TZ-1024', 'DEMO-PAG-7001', 'confirmado', 1250.00),
    ('TZ-1025', 'DEMO-PAG-7002', 'confirmado', 2890.50),
    ('TZ-1026', 'DEMO-PAG-7003', 'pendiente', 1385.75),
    ('TZ-1027', 'DEMO-PAG-7004', 'confirmado', 640.00),
    -- Diferencia deliberada: la orden es de 1459.00 y se registraron 1409.00.
    ('TZ-1028', 'DEMO-PAG-7005', 'confirmado', 1409.00),
    ('TZ-1029', 'DEMO-PAG-7006', 'confirmado', 1799.00),
    ('TZ-1030', 'DEMO-PAG-7007', 'confirmado', 428.50),
    ('TZ-1031', 'DEMO-PAG-7008', 'confirmado', 975.00),
    ('TZ-1032', 'DEMO-PAG-7009', 'confirmado', 365.00),
    ('TZ-1033', 'DEMO-PAG-7010', 'confirmado', 1650.00),
    ('TZ-1034', 'DEMO-PAG-7011', 'confirmado', 890.00),
    ('TZ-1035', 'DEMO-PAG-7012', 'reembolsado', 720.00)
) AS d (codigo, referencia, estado, monto)
JOIN public.ordenes o ON o.codigo_orden = d.codigo;

-- Entregas. Los valores en minutos son relativos a ahora (negativo = pasado).
INSERT INTO public.entregas
    (orden_id, estado_entrega, repartidor_referencia, fecha_asignacion, fecha_estimada,
     fecha_entrega, ultima_actualizacion)
SELECT o.id, d.estado, d.repartidor,
       NOW() + make_interval(mins => d.asignacion), NOW() + make_interval(mins => d.estimada),
       NOW() + make_interval(mins => d.entrega), NOW() + make_interval(mins => d.actualizacion)
FROM (VALUES
    ('TZ-1024', 'pendiente_asignacion', NULL, NULL::INT, -5, NULL::INT, -60),
    ('TZ-1025', 'en_ruta', 'REP-DEMO-07', -120, -50, NULL, -75),
    ('TZ-1026', 'sin_iniciar', NULL, NULL, NULL, NULL, -70),
    ('TZ-1027', 'entregada', 'REP-DEMO-03', -260, -200, -210, -210),
    ('TZ-1028', 'sin_iniciar', NULL, NULL, 60, NULL, -55),
    ('TZ-1029', 'sin_iniciar', NULL, NULL, 90, NULL, -25),
    ('TZ-1030', 'en_ruta', 'REP-DEMO-11', -20, 25, NULL, -4),
    ('TZ-1031', 'entregada', 'REP-DEMO-05', -380, -320, -335, -335),
    ('TZ-1032', 'en_ruta', 'REP-DEMO-14', -60, 15, NULL, -45),
    ('TZ-1033', 'en_ruta', 'REP-DEMO-09', -210, -135, NULL, -160),
    ('TZ-1034', 'entregada', 'REP-DEMO-12', -320, -270, -280, -280),
    ('TZ-1035', 'sin_iniciar', NULL, NULL, NULL, NULL, -465)
) AS d (codigo, estado, repartidor, asignacion, estimada, entrega, actualizacion)
JOIN public.ordenes o ON o.codigo_orden = d.codigo;

-- Historial de eventos.
INSERT INTO public.eventos_orden (orden_id, tipo_evento, descripcion, actor, ocurrido_en)
SELECT o.id, d.tipo, d.descripcion, d.actor, NOW() + make_interval(mins => d.minutos)
FROM (VALUES
    ('TZ-1024', 'orden_creada', 'El cliente realizó la compra.', 'cliente', -95),
    ('TZ-1024', 'pago_confirmado', 'Pago con tarjeta confirmado.', 'sistema', -93),
    ('TZ-1024', 'pedido_listo', 'El comercio marcó el pedido como listo para recoger.', 'comercio', -60),
    ('TZ-1025', 'orden_creada', 'El cliente realizó la compra.', 'cliente', -190),
    ('TZ-1025', 'pago_confirmado', 'Pago con tarjeta confirmado.', 'sistema', -188),
    ('TZ-1025', 'repartidor_asignado', 'Se asignó el repartidor REP-DEMO-07.', 'sistema', -120),
    ('TZ-1025', 'pedido_recogido', 'El repartidor recogió el pedido en el comercio.', 'repartidor', -75),
    ('TZ-1026', 'orden_creada', 'El cliente realizó la compra.', 'cliente', -70),
    ('TZ-1026', 'pago_iniciado', 'Transacción iniciada, sin confirmación.', 'sistema', -69),
    ('TZ-1027', 'orden_creada', 'El cliente realizó la compra.', 'cliente', -300),
    ('TZ-1027', 'pago_confirmado', 'Pago con tarjeta confirmado.', 'sistema', -298),
    ('TZ-1027', 'pedido_entregado', 'El repartidor marcó el pedido como entregado.', 'repartidor', -210),
    ('TZ-1028', 'orden_creada', 'El cliente realizó la compra.', 'cliente', -55),
    ('TZ-1028', 'pago_confirmado', 'Se registró una transacción por 1409.00 NIO.', 'sistema', -53),
    ('TZ-1029', 'orden_creada', 'El cliente realizó la compra.', 'cliente', -25),
    ('TZ-1029', 'pago_confirmado', 'Pago con tarjeta confirmado.', 'sistema', -23),
    ('TZ-1029', 'preparacion_iniciada', 'El comercio inició la preparación.', 'comercio', -15),
    ('TZ-1030', 'orden_creada', 'El cliente realizó la compra.', 'cliente', -35),
    ('TZ-1030', 'pedido_recogido', 'El repartidor recogió el pedido en el comercio.', 'repartidor', -4),
    ('TZ-1031', 'orden_creada', 'El cliente realizó la compra.', 'cliente', -420),
    ('TZ-1031', 'pedido_entregado', 'El repartidor marcó el pedido como entregado.', 'repartidor', -335),
    ('TZ-1032', 'orden_creada', 'El cliente realizó la compra.', 'cliente', -85),
    ('TZ-1032', 'pago_confirmado', 'Pago con tarjeta confirmado.', 'sistema', -83),
    ('TZ-1032', 'pedido_recogido', 'El repartidor recogió el pedido en el comercio.', 'repartidor', -45),
    ('TZ-1033', 'orden_creada', 'El cliente realizó la compra.', 'cliente', -260),
    ('TZ-1033', 'pago_confirmado', 'Pago con tarjeta confirmado.', 'sistema', -258),
    ('TZ-1033', 'repartidor_asignado', 'Se asignó el repartidor REP-DEMO-09.', 'sistema', -210),
    ('TZ-1033', 'pedido_recogido', 'El repartidor recogió el pedido en el comercio.', 'repartidor', -160),
    ('TZ-1034', 'orden_creada', 'El cliente realizó la compra.', 'cliente', -360),
    ('TZ-1034', 'pedido_entregado', 'El repartidor marcó el pedido como entregado.', 'repartidor', -280),
    ('TZ-1035', 'orden_creada', 'El cliente realizó la compra.', 'cliente', -480),
    ('TZ-1035', 'orden_cancelada', 'El cliente canceló antes de la preparación.', 'cliente', -470),
    ('TZ-1035', 'pago_reembolsado', 'Se registró el reembolso de la transacción.', 'sistema', -465)
) AS d (codigo, tipo, descripcion, actor, minutos)
JOIN public.ordenes o ON o.codigo_orden = d.codigo;

COMMIT;
