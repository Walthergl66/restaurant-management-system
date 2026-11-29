-- =====================================================================
-- Domicilio: estado ENVIADO, PIN de entrega y cierre de los entregados.
--
--  - Nuevo estado ENVIADO (solo domicilio): cocina o mesero lo envían para
--    entrega y el repartidor puede tomarlo.
--  - PIN de 4 dígitos que solo conoce el cliente (se lo dice al repartidor)
--    y contador de intentos fallidos (se bloquea al llegar a 5).
--  - Datos existentes: los domicilios que el repartidor ya entregó seguían en
--    LISTO porque nada cerraba el pedido; pasan a ENTREGADO. A los domicilios
--    en curso se les genera un PIN para que puedan entregarse.
--
-- Idempotente: puede reaplicarse sin cambiar el resultado.
-- =====================================================================

ALTER TABLE comercial.pedidos_clientes
    DROP CONSTRAINT IF EXISTS pedidos_clientes_estado_check;

ALTER TABLE comercial.pedidos_clientes
    ADD CONSTRAINT pedidos_clientes_estado_check
    CHECK (estado IN ('BORRADOR', 'CONFIRMADO', 'EN_PREPARACION', 'LISTO',
                      'ENVIADO', 'ENTREGADO', 'ANULADO'));

ALTER TABLE comercial.pedidos_clientes
    ADD COLUMN IF NOT EXISTS pin_entrega  VARCHAR(4),
    ADD COLUMN IF NOT EXISTS intentos_pin INTEGER NOT NULL DEFAULT 0;

ALTER TABLE comercial.pedidos_clientes
    DROP CONSTRAINT IF EXISTS pedidos_clientes_pin_entrega_check;

ALTER TABLE comercial.pedidos_clientes
    ADD CONSTRAINT pedidos_clientes_pin_entrega_check
    CHECK (pin_entrega IS NULL OR pin_entrega ~ '^[0-9]{4}$');

ALTER TABLE comercial.pedidos_clientes
    DROP CONSTRAINT IF EXISTS pedidos_clientes_intentos_pin_check;

ALTER TABLE comercial.pedidos_clientes
    ADD CONSTRAINT pedidos_clientes_intentos_pin_check
    CHECK (intentos_pin >= 0);

-- Domicilios ya entregados por el repartidor: cerrar el pedido.
UPDATE comercial.pedidos_clientes p
SET estado = 'ENTREGADO'
WHERE p.metodo_entrega = 'DOMICILIO'
  AND p.estado = 'LISTO'
  AND EXISTS (SELECT 1
              FROM delivery.asignaciones a
              JOIN delivery.paradas pa ON pa.asignacion_id = a.id
              WHERE a.pedido_cliente_id = p.id
                AND pa.estado = 'ENTREGADA');

-- Domicilios en curso sin PIN: generarles uno.
UPDATE comercial.pedidos_clientes
SET pin_entrega = lpad((floor(random() * 10000))::int::text, 4, '0')
WHERE metodo_entrega = 'DOMICILIO'
  AND estado IN ('CONFIRMADO', 'EN_PREPARACION', 'LISTO')
  AND pin_entrega IS NULL;
