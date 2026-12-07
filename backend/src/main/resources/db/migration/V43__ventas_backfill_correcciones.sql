-- Correcciones del recálculo de ventas de V42 (que ya está aplicada y no se edita).
--  a) Domicilio en efectivo: V42 tomó pagado_at como cobro, pero pagado_at es la rendición a caja.
--     El cobro ocurre al entregar (creación del cobro POR_RENDIR) y la rendición no mueve la venta.
--  b) Pedidos ENTREGADO sin entregado_at nunca se completaban al cobrarse después del despliegue.
--  c) Pedidos de cuentas/cobros ya pagados con cobrado_at NULL (en cocina, listos o enviados al aplicar
--     V42) nunca se completaban al entregarse, y las anulaciones seguían permitidas en esas cuentas.
-- Luego completa lo que quedó entregado y cobrado, guarda sus ventas y recalcula ventas_dia.
-- Zona del negocio: America/Guayaquil (fija aquí, igual que V42, sin importar APP_ZONA_HORARIA).

-- a) Domicilio en efectivo recalculado por V42 con la rendición: el cobro es la creación del cobro.
--    Solo filas que V42 escribió (cobrado_at = pagado_at); las vivas guardan el instante de la entrega.
WITH corregidos AS (
    UPDATE comercial.pedidos_clientes pc
       SET cobrado_at    = c.created_at,
           completado_at = GREATEST(pc.entregado_at, c.created_at)
      FROM tesoreria.cobros_pedido_app c
     WHERE c.pedido_cliente_id = pc.id
       AND c.repartidor_id IS NOT NULL
       AND c.pagado_at IS NOT NULL
       AND pc.cobrado_at = c.pagado_at
       AND pc.completado_at IS NOT NULL
       AND pc.entregado_at IS NOT NULL
    RETURNING pc.codigo, pc.completado_at
)
UPDATE tesoreria.ventas_completadas v
   SET completado_at = co.completado_at,
       fecha         = (co.completado_at AT TIME ZONE 'America/Guayaquil')::date
  FROM corregidos co
 WHERE v.origen = 'APP'
   AND v.referencia = co.codigo;

-- b) Entregados sin instante de entrega: se usa su última actualización.
UPDATE operaciones.pedidos
   SET entregado_at = updated_at
 WHERE estado = 'ENTREGADO'
   AND entregado_at IS NULL;

UPDATE comercial.pedidos_clientes
   SET entregado_at = actualizado_at
 WHERE estado = 'ENTREGADO'
   AND entregado_at IS NULL;

-- c) Mesa: todo pedido vivo de una cuenta con pagos está cobrado (el último pago de la cuenta).
UPDATE operaciones.pedidos p
   SET cobrado_at = c.cobrado_at
  FROM (SELECT cuenta_id, MAX(created_at) AS cobrado_at
          FROM tesoreria.pagos
         GROUP BY cuenta_id) c
 WHERE p.cuenta_id = c.cuenta_id
   AND p.cobrado_at IS NULL
   AND p.estado NOT IN ('BORRADOR', 'ANULADO');

--    App: todo pedido vivo con cobro está cobrado. Contra entrega cuenta la creación del cobro; en caja, pagado_at.
UPDATE comercial.pedidos_clientes pc
   SET cobrado_at = CASE WHEN c.repartidor_id IS NOT NULL THEN c.created_at
                         ELSE COALESCE(c.pagado_at, c.created_at) END
  FROM tesoreria.cobros_pedido_app c
 WHERE c.pedido_cliente_id = pc.id
   AND pc.cobrado_at IS NULL
   AND pc.estado NOT IN ('BORRADOR', 'ANULADO');

-- d) Completa lo entregado y cobrado: lo último de los dos instantes.
UPDATE operaciones.pedidos
   SET completado_at = GREATEST(entregado_at, cobrado_at)
 WHERE completado_at IS NULL
   AND entregado_at IS NOT NULL
   AND cobrado_at IS NOT NULL;

UPDATE comercial.pedidos_clientes
   SET completado_at = GREATEST(entregado_at, cobrado_at)
 WHERE completado_at IS NULL
   AND entregado_at IS NOT NULL
   AND cobrado_at IS NOT NULL;

-- e) Ventas de los recién completados (misma fórmula que V42; las existentes no cambian).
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

INSERT INTO tesoreria.ventas_completadas (origen, referencia, monto, completado_at, fecha)
SELECT 'APP', pc.codigo, c.monto, pc.completado_at,
       (pc.completado_at AT TIME ZONE 'America/Guayaquil')::date
  FROM comercial.pedidos_clientes pc
  JOIN tesoreria.cobros_pedido_app c ON c.pedido_cliente_id = pc.id
 WHERE pc.completado_at IS NOT NULL
ON CONFLICT (origen, referencia) DO NOTHING;

-- f) Acumulado diario recalculado desde todas las ventas; un día que quedó sin ventas se elimina.
DELETE FROM tesoreria.ventas_dia d
 WHERE NOT EXISTS (SELECT 1 FROM tesoreria.ventas_completadas v WHERE v.fecha = d.fecha);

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
