-- Recalcula las ventas por día de los pedidos anteriores a las columnas de completado (V39-V41),
-- para que "ayer" funcione desde el primer día. Solo toca pedidos con completado_at IS NULL, así que es
-- segura en una base que ya tiene ventas vivas; las ventas se insertan con ON CONFLICT DO NOTHING y el
-- acumulado diario se recalcula completo desde ventas_completadas. Zona del negocio: America/Guayaquil.

-- 1) Mesa: el cobro de una cuenta es su último pago; los pedidos LISTO se entregan en ese instante,
--    los ya ENTREGADO conservan su updated_at como entrega y completado_at es lo último de los dos.
UPDATE operaciones.pedidos p
   SET estado        = 'ENTREGADO',
       cobrado_at    = c.cobrado_at,
       entregado_at  = COALESCE(p.entregado_at,
                                CASE WHEN p.estado = 'LISTO' THEN c.cobrado_at ELSE p.updated_at END),
       completado_at = GREATEST(COALESCE(p.entregado_at,
                                         CASE WHEN p.estado = 'LISTO' THEN c.cobrado_at ELSE p.updated_at END),
                                c.cobrado_at)
  FROM (SELECT cuenta_id, MAX(created_at) AS cobrado_at
          FROM tesoreria.pagos
         GROUP BY cuenta_id) c
 WHERE p.cuenta_id = c.cuenta_id
   AND p.completado_at IS NULL
   AND p.estado IN ('LISTO', 'ENTREGADO');

-- 2) App: pedidos ENTREGADO con cobro; cobrado = pagado_at (o la creación del cobro), entrega = actualizado_at.
UPDATE comercial.pedidos_clientes pc
   SET cobrado_at    = COALESCE(c.pagado_at, c.created_at),
       entregado_at  = COALESCE(pc.entregado_at, pc.actualizado_at),
       completado_at = GREATEST(COALESCE(pc.entregado_at, pc.actualizado_at),
                                COALESCE(c.pagado_at, c.created_at))
  FROM tesoreria.cobros_pedido_app c
 WHERE c.pedido_cliente_id = pc.id
   AND pc.completado_at IS NULL
   AND pc.estado = 'ENTREGADO';

-- 3a) Ventas de mesa: suma de (precio_unitario + extras) * cantidad menos anulaciones APROBADAS.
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

-- 3b) Ventas de la app: el monto del cobro.
INSERT INTO tesoreria.ventas_completadas (origen, referencia, monto, completado_at, fecha)
SELECT 'APP', pc.codigo, c.monto, pc.completado_at,
       (pc.completado_at AT TIME ZONE 'America/Guayaquil')::date
  FROM comercial.pedidos_clientes pc
  JOIN tesoreria.cobros_pedido_app c ON c.pedido_cliente_id = pc.id
 WHERE pc.completado_at IS NOT NULL
ON CONFLICT (origen, referencia) DO NOTHING;

-- 4) Acumulado diario: se recalcula desde todas las ventas guardadas para que coincida con ellas.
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
