-- Un pedido de la app cobrado cuenta como venta en el instante del cobro, esté o no entregado.
-- Completa los ya cobrados, guarda sus ventas y recalcula el acumulado diario. Zona: America/Guayaquil.
UPDATE comercial.pedidos_clientes
   SET completado_at = GREATEST(COALESCE(entregado_at, cobrado_at), cobrado_at)
 WHERE cobrado_at IS NOT NULL
   AND completado_at IS NULL
   AND estado NOT IN ('BORRADOR', 'ANULADO');

INSERT INTO tesoreria.ventas_completadas (origen, referencia, monto, completado_at, fecha)
SELECT 'APP', pc.codigo, c.monto, pc.completado_at,
       (pc.completado_at AT TIME ZONE 'America/Guayaquil')::date
  FROM comercial.pedidos_clientes pc
  JOIN tesoreria.cobros_pedido_app c ON c.pedido_cliente_id = pc.id
 WHERE pc.completado_at IS NOT NULL
ON CONFLICT (origen, referencia) DO NOTHING;

INSERT INTO tesoreria.ventas_dia (fecha, total, total_mesa, total_app, numero_pedidos, actualizado_at)
SELECT fecha,
       SUM(monto),
       COALESCE(SUM(monto) FILTER (WHERE origen = 'MESA'), 0),
       COALESCE(SUM(monto) FILTER (WHERE origen = 'APP'), 0),
       COUNT(*),
       now()
  FROM tesoreria.ventas_completadas
 GROUP BY fecha
ON CONFLICT (fecha) DO UPDATE
   SET total          = EXCLUDED.total,
       total_mesa     = EXCLUDED.total_mesa,
       total_app      = EXCLUDED.total_app,
       numero_pedidos = EXCLUDED.numero_pedidos,
       actualizado_at = EXCLUDED.actualizado_at;
