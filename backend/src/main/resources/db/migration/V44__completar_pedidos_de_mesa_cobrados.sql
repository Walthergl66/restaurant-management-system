-- Cobrar la cuenta de una mesa da por servidos sus pedidos: los que quedaron cobrados pero aún en
-- CONFIRMADO / EN_PREPARACION (regla anterior) pasan a ENTREGADO en el instante del cobro y se completan.
-- Luego se guardan sus ventas y se recalcula el acumulado diario. Zona del negocio: America/Guayaquil.
UPDATE operaciones.pedidos
   SET estado        = 'ENTREGADO',
       entregado_at  = cobrado_at,
       completado_at = cobrado_at
 WHERE cobrado_at IS NOT NULL
   AND completado_at IS NULL
   AND estado IN ('CONFIRMADO', 'EN_PREPARACION', 'LISTO');

INSERT INTO tesoreria.ventas_completadas (origen, referencia, monto, completado_at, fecha)
SELECT 'MESA', p.codigo, GREATEST(t.bruto - COALESCE(a.anulado, 0), 0), p.completado_at,
       (p.completado_at AT TIME ZONE 'America/Guayaquil')::date
  FROM operaciones.pedidos p
  JOIN (SELECT l.pedido_id,
               SUM((l.precio_unitario + COALESCE(e.extras, 0)) * l.cantidad) AS bruto
          FROM operaciones.pedido_lineas l
          LEFT JOIN (SELECT linea_id, SUM(precio) AS extras
                       FROM operaciones.pedido_linea_extras
                      GROUP BY linea_id) e ON e.linea_id = l.id
         GROUP BY l.pedido_id) t ON t.pedido_id = p.id
  LEFT JOIN (SELECT pedido_codigo, SUM(precio_unitario * cantidad) AS anulado
               FROM operaciones.anulaciones
              WHERE estado = 'APROBADA'
              GROUP BY pedido_codigo) a ON a.pedido_codigo = p.codigo
 WHERE p.completado_at IS NOT NULL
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
